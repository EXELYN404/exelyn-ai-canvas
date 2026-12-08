import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowUp, MessageCircle, Square, SquarePen } from "lucide-react";
import { MarkdownRenderer } from "#/components/features/markdown/markdown-renderer";
import { SidebarMobileMenuToggle } from "#/components/features/sidebar/sidebar-mobile-menu-toggle";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";
import { streamDirectChat } from "#/extensions/exelyn/direct-chat-api";
import { PRODUCT_BRAND_NAME } from "#/extensions/exelyn/branding";
import {
  appendDirectChatMessage,
  createDirectChatSession,
  getDirectChatSession,
  readDirectChatSessions,
  saveDirectChatSession,
  updateDirectChatMessage,
  writeDirectChatSessions,
  type DirectChatMessage,
  type DirectChatSession,
} from "#/extensions/exelyn/direct-chat-store";
import {
  getDirectChatSessionRemote,
  loadDirectChatSessions,
  queueDirectChatSessionSave,
} from "#/extensions/exelyn/direct-chat-cloud";

function messageId(): string {
  return `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function TypingDots() {
  return (
    <span
      data-testid="direct-chat-typing"
      className="inline-flex items-center gap-1 py-1"
      aria-label="…"
    >
      <span className="size-1.5 animate-bounce rounded-full bg-text-tertiary [animation-delay:-0.2s]" />
      <span className="size-1.5 animate-bounce rounded-full bg-text-tertiary [animation-delay:-0.1s]" />
      <span className="size-1.5 animate-bounce rounded-full bg-text-tertiary" />
    </span>
  );
}

const MAX_CONTEXT_MESSAGES = 20;

export function DirectChat() {
  const { t } = useTranslation("openhands");
  const navigate = useNavigate();
  const location = useLocation();
  const [session, setSession] = useState<DirectChatSession | null>(null);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bootedRef = useRef(false);
  const sessionRef = useRef<DirectChatSession | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  // Persist the account copy, not just the browser cache. A partial answer is
  // flushed while it streams so closing the app does not drop the reply.
  const persistSession = useCallback((next: DirectChatSession) => {
    saveDirectChatSession(next);
    queueDirectChatSessionSave(next);
  }, []);

  useEffect(() => {
    if (!isStreaming) return;
    const timer = window.setInterval(() => {
      const current = sessionRef.current;
      if (current && current.messages.length > 0) persistSession(current);
    }, 3_000);
    return () => window.clearInterval(timer);
  }, [isStreaming, persistSession]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [session?.messages]);

  const updateAssistant = useCallback(
    (assistantId: string, content: string, pending: boolean) => {
      setSession((previous) => {
        if (!previous) return previous;
        const next: DirectChatSession = {
          ...previous,
          messages: previous.messages.map((message) =>
            message.id === assistantId
              ? { ...message, content, pending }
              : message,
          ),
          updatedAt: Date.now(),
        };
        sessionRef.current = next;
        return next;
      });
    },
    [],
  );

  const sendToSession = useCallback(
    async (baseSession: DirectChatSession, rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      setError(null);
      setIsStreaming(true);
      const userMessage: DirectChatMessage = {
        id: messageId(),
        role: "user",
        content: text,
        createdAt: Date.now(),
      };
      let current = appendDirectChatMessage(baseSession.id, userMessage) ?? {
        ...baseSession,
        messages: [...baseSession.messages, userMessage],
        updatedAt: Date.now(),
      };

      const assistantMessage: DirectChatMessage = {
        id: messageId(),
        role: "assistant",
        content: "",
        createdAt: Date.now(),
        pending: true,
      };
      current = appendDirectChatMessage(current.id, assistantMessage) ?? {
        ...current,
        messages: [...current.messages, assistantMessage],
        updatedAt: Date.now(),
      };
      setSession(current);
      sessionRef.current = current;
      persistSession(current);

      const turns = current.messages
        .filter(
          (message) =>
            message.id !== assistantMessage.id &&
            !message.pending &&
            message.content.trim(),
        )
        .map((message) => ({ role: message.role, content: message.content }))
        .slice(-MAX_CONTEXT_MESSAGES);

      const controller = new AbortController();
      abortRef.current = controller;
      let received = "";

      try {
        const full = await streamDirectChat(
          turns,
          (delta) => {
            received += delta;
            updateAssistant(assistantMessage.id, received, true);
          },
          controller.signal,
        );
        const finalContent = (full || received).trim();
        const finalSession = updateDirectChatMessage(
          current.id,
          assistantMessage.id,
          {
            content: finalContent,
            pending: false,
          },
        ) ?? {
          ...current,
          messages: current.messages.map((message) =>
            message.id === assistantMessage.id
              ? { ...message, content: finalContent, pending: false }
              : message,
          ),
          updatedAt: Date.now(),
        };
        setSession(finalSession);
        sessionRef.current = finalSession;
        persistSession(finalSession);
        if (!finalContent)
          setError(t(I18nKey.CHAT_INTERFACE$MESSAGE_SEND_FAILED));
      } catch (caught) {
        if (controller.signal.aborted) {
          const partial = received.trim();
          const stoppedSession =
            updateDirectChatMessage(current.id, assistantMessage.id, {
              content: partial,
              pending: false,
            }) ?? current;
          setSession(stoppedSession);
          sessionRef.current = stoppedSession;
          persistSession(stoppedSession);
          return;
        }
        setError(
          caught instanceof Error
            ? caught.message
            : t(I18nKey.CHAT_INTERFACE$MESSAGE_SEND_FAILED),
        );
        const failedSession =
          updateDirectChatMessage(current.id, assistantMessage.id, {
            content: "",
            pending: false,
          }) ?? current;
        setSession(failedSession);
        sessionRef.current = failedSession;
        persistSession(failedSession);
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [persistSession, t, updateAssistant],
  );

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    const params = new URLSearchParams(location.search);
    const requestedId = params.get("s");
    const state = location.state as { initialMessage?: unknown } | null;
    const initialMessage =
      typeof state?.initialMessage === "string"
        ? state.initialMessage.trim()
        : "";
    let cancelled = false;

    const applySession = (next: DirectChatSession) => {
      if (cancelled) return;
      setSession(next);
      sessionRef.current = next;
      if (next.id !== requestedId) {
        navigate(`/chat?s=${next.id}`, {
          replace: true,
          state: location.state,
        });
      }
      if (initialMessage) void sendToSession(next, initialMessage);
    };

    void (async () => {
      let next: DirectChatSession | null = requestedId
        ? getDirectChatSession(requestedId)
        : (readDirectChatSessions()[0] ?? null);

      // A link from another device, the sidebar, or /history can name a chat
      // this browser has never cached.
      if (!next && requestedId) {
        next = await getDirectChatSessionRemote(requestedId).catch(() => null);
        if (next) writeDirectChatSessions([next, ...readDirectChatSessions()]);
      }

      if (initialMessage) next = createDirectChatSession();
      if (!next) next = createDirectChatSession();
      applySession(next);

      if (initialMessage) return;

      // Reconcile with the account copy on every boot so a chat written on
      // another device wins over a stale local cache.
      const merged = await loadDirectChatSessions().catch(() => []);
      if (cancelled) return;
      const current = sessionRef.current;
      if (!current) return;
      const fresher = merged.find((item) => item.id === current.id);
      if (fresher && fresher.updatedAt > current.updatedAt) {
        setSession(fresher);
        sessionRef.current = fresher;
        return;
      }
      // A new device starts with an empty shell; replace it with the latest
      // real account chat instead of making the user think history vanished.
      if (current.messages.length === 0) {
        const latest = merged.find(
          (item) => item.id !== current.id && item.messages.length > 0,
        );
        if (latest) applySession(latest);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Boot exactly once per mounted chat route; later navigation is handled by
    // the header actions.
  }, []);

  const handleSend = () => {
    if (!session || isStreaming) return;
    const text = input.trim();
    if (!text) return;
    setInput("");
    void sendToSession(session, text);
    inputRef.current?.focus();
  };

  const startNewChat = () => {
    abortRef.current?.abort();
    const next = createDirectChatSession();
    setSession(next);
    sessionRef.current = next;
    setInput("");
    setError(null);
    navigate(`/chat?s=${next.id}`, { replace: true });
    inputRef.current?.focus();
  };

  const messages = session?.messages ?? [];
  const hasMessages = messages.length > 0;

  return (
    <div
      data-testid="direct-chat"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-canvas-base"
    >
      <header className="grid h-14 shrink-0 grid-cols-3 items-center border-b border-white/5 bg-canvas-base px-2">
        <div className="flex justify-start md:hidden">
          <SidebarMobileMenuToggle />
        </div>
        <h1 className="truncate text-center text-sm-plus font-semibold text-content">
          {PRODUCT_BRAND_NAME}
        </h1>
        <div className="flex justify-end">
          <button
            type="button"
            data-testid="direct-chat-new"
            aria-label={t(I18nKey.SIDEBAR$NEW_CHAT)}
            onClick={startNewChat}
            className="flex size-10 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-surface-raised hover:text-content"
          >
            <SquarePen className="size-4.5" aria-hidden />
          </button>
        </div>
      </header>

      <div
        ref={scrollRef}
        data-testid="direct-chat-messages"
        className="custom-scrollbar-always min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"
      >
        {hasMessages ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "flex w-full",
                  message.role === "user" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "message-word-break max-w-4/5 text-sm-plus leading-7",
                    message.role === "user"
                      ? "rounded-3xl bg-cool-grey-800 px-4 py-2.5 text-content"
                      : "max-w-full px-0 text-content",
                  )}
                >
                  {message.role === "assistant" ? (
                    message.content ? (
                      <MarkdownRenderer
                        content={message.content}
                        includeStandard
                      />
                    ) : message.pending ? (
                      <TypingDots />
                    ) : null
                  ) : (
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="flex size-12 items-center justify-center rounded-3xl bg-surface-raised text-text-secondary">
              <MessageCircle className="size-5" aria-hidden />
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-white/5 bg-canvas-base px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-2 sm:px-4">
        {error ? (
          <p role="alert" className="mb-2 text-xs text-status-error">
            {error}
          </p>
        ) : null}
        <div className="mx-auto flex w-full max-w-3xl items-end gap-1.5 rounded-3xl border border-white/10 bg-cool-grey-800 p-1.5 pl-4 shadow-[0_10px_30px_-20px_rgba(0,0,0,0.9)] focus-within:border-white/20">
          <textarea
            ref={inputRef}
            data-testid="direct-chat-input"
            value={input}
            rows={1}
            placeholder={t(I18nKey.HOME$CHAT_PROMPT_PLACEHOLDER)}
            enterKeyHint="send"
            autoComplete="off"
            onChange={(event) => setInput(event.target.value)}
            onFocus={() => {
              requestAnimationFrame(() =>
                inputRef.current?.scrollIntoView({ block: "nearest" }),
              );
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                handleSend();
              }
            }}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-0 py-2 text-sm-plus leading-6 text-content outline-none placeholder:text-text-secondary"
          />
          {isStreaming ? (
            <button
              type="button"
              data-testid="direct-chat-stop"
              aria-label={t(I18nKey.BUTTON$STOP)}
              onClick={() => abortRef.current?.abort()}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-contrast text-contrast-foreground hover:opacity-90"
            >
              <Square className="size-3.5" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              data-testid="direct-chat-send"
              aria-label={t(I18nKey.CHAT_INTERFACE$TOOLTIP_SEND_MESSAGE)}
              disabled={!input.trim()}
              onClick={handleSend}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-contrast text-contrast-foreground disabled:cursor-not-allowed disabled:bg-surface-raised disabled:text-text-tertiary"
            >
              <ArrowUp className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
