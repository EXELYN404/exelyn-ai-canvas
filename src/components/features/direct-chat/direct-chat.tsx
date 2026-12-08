import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowUp, Clock3, MessageCircle, Plus, Square } from "lucide-react";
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
  type DirectChatMessage,
  type DirectChatSession,
} from "#/extensions/exelyn/direct-chat-store";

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
  const [history, setHistory] = useState<DirectChatSession[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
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

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [session?.messages]);

  const refreshHistory = useCallback(() => {
    setHistory(readDirectChatSessions());
  }, []);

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
      refreshHistory();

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
        saveDirectChatSession(finalSession);
        refreshHistory();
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
          saveDirectChatSession(stoppedSession);
          refreshHistory();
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
        saveDirectChatSession(failedSession);
        refreshHistory();
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [refreshHistory, t, updateAssistant],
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

    let next: DirectChatSession | null = requestedId
      ? getDirectChatSession(requestedId)
      : null;
    if (initialMessage) {
      next = createDirectChatSession();
    } else if (!next) {
      next = readDirectChatSessions()[0] ?? createDirectChatSession();
    }

    setSession(next);
    sessionRef.current = next;
    refreshHistory();
    if (next.id !== requestedId) {
      navigate(`/chat?s=${next.id}`, { replace: true, state: location.state });
    }
    if (initialMessage) void sendToSession(next, initialMessage);
    // Boot exactly once per mounted chat route; later navigation is handled by
    // the header and history actions.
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
    setHistoryOpen(false);
    refreshHistory();
    navigate(`/chat?s=${next.id}`, { replace: true });
    inputRef.current?.focus();
  };

  const openSession = (sessionId: string) => {
    if (sessionId === sessionRef.current?.id) {
      setHistoryOpen(false);
      return;
    }
    abortRef.current?.abort();
    const next = getDirectChatSession(sessionId);
    if (!next) return;
    setSession(next);
    sessionRef.current = next;
    setError(null);
    setHistoryOpen(false);
    navigate(`/chat?s=${sessionId}`, { replace: true });
  };

  const messages = session?.messages ?? [];
  const hasMessages = messages.length > 0;

  return (
    <div
      data-testid="direct-chat"
      className="relative flex h-full min-h-0 flex-col overflow-hidden bg-canvas-base"
    >
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border/70 bg-canvas-base/90 px-2 backdrop-blur-xl">
        <div className="md:hidden">
          <SidebarMobileMenuToggle />
        </div>
        <div className="min-w-0 flex-1 pl-1">
          <h1 className="truncate text-sm font-semibold text-content">
            {PRODUCT_BRAND_NAME}
          </h1>
          <p className="truncate text-2xs text-text-secondary">
            {t(I18nKey.HOME$MODE_CHAT)}
          </p>
        </div>
        <button
          type="button"
          data-testid="direct-chat-history"
          aria-label={t(I18nKey.COMMON$MOST_RECENT)}
          aria-expanded={historyOpen}
          onClick={() => {
            refreshHistory();
            setHistoryOpen((open) => !open);
          }}
          className="flex size-10 items-center justify-center rounded-full text-text-secondary hover:bg-tertiary hover:text-content"
        >
          <Clock3 className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          data-testid="direct-chat-new"
          aria-label={t(I18nKey.SIDEBAR$NEW_CHAT)}
          onClick={startNewChat}
          className="flex size-10 items-center justify-center rounded-full text-text-secondary hover:bg-tertiary hover:text-content"
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </header>

      {historyOpen ? (
        <div
          data-testid="direct-chat-history-panel"
          className="absolute inset-x-0 top-14 z-20 max-h-[60%] overflow-y-auto border-b border-border bg-canvas-base p-2 shadow-xl"
        >
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-xs font-medium text-text-secondary">
              {t(I18nKey.COMMON$MOST_RECENT)}
            </span>
            <button
              type="button"
              onClick={startNewChat}
              className="flex items-center gap-1 rounded-full px-2 py-1 text-xs text-content hover:bg-tertiary"
            >
              <Plus className="size-3.5" aria-hidden />
              {t(I18nKey.SIDEBAR$NEW_CHAT)}
            </button>
          </div>
          {history.length > 0 ? (
            <div className="flex flex-col">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`direct-chat-history-item-${item.id}`}
                  onClick={() => openSession(item.id)}
                  className={cn(
                    "truncate rounded-lg px-2 py-2 text-left text-sm hover:bg-tertiary",
                    item.id === session?.id
                      ? "bg-tertiary text-content"
                      : "text-text-secondary",
                  )}
                >
                  {item.title}
                </button>
              ))}
            </div>
          ) : (
            <p className="px-2 py-3 text-xs text-text-secondary">
              {t(I18nKey.CONVERSATION$NO_HISTORY_AVAILABLE)}
            </p>
          )}
        </div>
      ) : null}

      <div
        ref={scrollRef}
        data-testid="direct-chat-messages"
        className="custom-scrollbar-always min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4"
      >
        {hasMessages ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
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
                    "max-w-[85%] break-words rounded-2xl px-4 py-2.5 text-sm-plus leading-6 sm:text-sm",
                    message.role === "user"
                      ? "bg-surface-raised text-content"
                      : "max-w-full text-content",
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
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-tertiary text-content">
              <MessageCircle className="size-5" aria-hidden />
            </div>
            <h2 className="text-xl font-semibold text-content">
              {PRODUCT_BRAND_NAME}
            </h2>
            <p className="max-w-sm text-sm text-text-secondary">
              {t(I18nKey.HOME$CHAT_PROMPT_PLACEHOLDER)}
            </p>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border/60 bg-canvas-base px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-2 sm:p-3">
        {error ? (
          <p role="alert" className="mb-2 text-xs text-status-error">
            {error}
          </p>
        ) : null}
        <div className="mx-auto flex w-full max-w-3xl items-end gap-1.5 rounded-[26px] border border-border/80 bg-surface p-1.5 pl-3 shadow-[0_10px_30px_-20px_rgba(0,0,0,0.9)]">
          <textarea
            ref={inputRef}
            data-testid="direct-chat-input"
            value={input}
            rows={1}
            placeholder={t(I18nKey.HOME$CHAT_PROMPT_PLACEHOLDER)}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                handleSend();
              }
            }}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-0 py-2 text-sm-plus leading-5 text-content outline-none placeholder:text-text-secondary"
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
