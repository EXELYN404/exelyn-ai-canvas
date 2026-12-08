import React from "react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "#/extensions/exelyn/config";
import {
  deleteConversation,
  listConversations,
  type StoredConversation,
} from "#/extensions/exelyn/history-store";
import { DIRECT_CHAT_BACKEND_ID } from "#/extensions/exelyn/direct-chat-cloud";
import { useDirectChatHistory } from "#/extensions/exelyn/use-direct-chat-history";
import { MarkdownRenderer } from "#/components/features/markdown/markdown-renderer";
import { settingsLikeMainScrollClassName } from "#/utils/settings-like-page-layout-classes";

/**
 * Account history: both sandbox-free Chat transcripts and snapshots of agent
 * conversations. The account copy survives cache clears, device switches, and
 * a lost sandbox; rows leave only when the user deletes them.
 */

const COPY = {
  title: "Your history",
  description:
    "Chats and agent conversations stored in your account. They stay readable after a cache clear, a device switch, or a lost sandbox. Only you can delete them.",
  loading: "Loading history…",
  emptyChats: "No chats yet. Start one from Chat mode.",
  emptyConversations:
    "No agent conversation snapshots yet. Open a conversation and a copy is written here.",
  unavailable: "Supabase is not configured, so account history is off.",
  failed: "Could not load saved conversations.",
  updated: "Updated",
  openChat: "Open chat",
  openConversation: "Open conversation",
  delete: "Delete",
  chats: "Chats",
  conversations: "Agent conversations",
};

/** Flatten stored snapshots (a markdown transcript, or plain strings) to text. */
function transcriptText(messages: unknown[]): string {
  return messages
    .map((message) => {
      if (typeof message === "string") return message;
      if (message && typeof message === "object") {
        const candidate = message as { content?: unknown };
        if (typeof candidate.content === "string") return candidate.content;
      }
      return "";
    })
    .filter(Boolean)
    .join("\n\n");
}

function updatedLabel(updatedAt: string | number): string {
  const updated = new Date(updatedAt);
  return Number.isNaN(updated.getTime())
    ? String(updatedAt)
    : updated.toLocaleString();
}

function DirectChatRow({
  id,
  title,
  updatedAt,
  messages,
  onDelete,
}: {
  id: string;
  title: string;
  updatedAt: number;
  messages: Array<{ id: string; role: string; content: string }>;
  onDelete: () => void;
}) {
  const [isOpen, setIsOpen] = React.useState(false);
  return (
    <li
      data-testid="saved-chat"
      className="rounded-lg border border-control bg-base-secondary"
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
          className="flex min-w-0 flex-1 flex-col gap-1 px-4 py-3 text-left hover:bg-contrast/5"
        >
          <span className="truncate text-sm font-medium text-foreground">
            {title}
          </span>
          <span className="text-xs text-muted">
            {COPY.updated} · {updatedLabel(updatedAt)}
          </span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="m-2 shrink-0 rounded-md px-2 py-1 text-xs text-danger hover:bg-danger/10"
        >
          {COPY.delete}
        </button>
      </div>
      {isOpen ? (
        <div className="border-t border-control px-4 py-3">
          <Link
            to={`/chat?s=${id}`}
            className="text-xs font-medium text-foreground underline"
          >
            {COPY.openChat}
          </Link>
          <div className="mt-3 flex max-h-100 flex-col gap-3 overflow-auto">
            {messages.map((message) => (
              <div key={message.id} className="min-w-0">
                <p className="text-2xs font-medium uppercase tracking-wide text-muted">
                  {message.role}
                </p>
                {message.role === "assistant" ? (
                  <MarkdownRenderer content={message.content} />
                ) : (
                  <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-muted">
                    {message.content}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </li>
  );
}

function SavedConversation({
  conversation,
  onDelete,
}: {
  conversation: StoredConversation;
  onDelete: () => void;
}) {
  const [isOpen, setIsOpen] = React.useState(false);
  return (
    <li
      data-testid="saved-conversation"
      className="rounded-lg border border-control bg-base-secondary"
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
          className="flex min-w-0 flex-1 flex-col gap-1 px-4 py-3 text-left hover:bg-contrast/5"
        >
          <span className="truncate text-sm font-medium text-foreground">
            {conversation.title}
          </span>
          <span className="text-xs text-muted">
            {COPY.updated} · {updatedLabel(conversation.updatedAt)}
          </span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="m-2 shrink-0 rounded-md px-2 py-1 text-xs text-danger hover:bg-danger/10"
        >
          {COPY.delete}
        </button>
      </div>
      {isOpen ? (
        <div className="border-t border-control px-4 py-3">
          <Link
            to={`/conversations/${conversation.id}`}
            className="text-xs font-medium text-foreground underline"
          >
            {COPY.openConversation}
          </Link>
          <pre className="mt-3 max-h-100 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-muted">
            {transcriptText(conversation.messages)}
          </pre>
        </div>
      ) : null}
    </li>
  );
}

export default function SavedHistoryPage() {
  const {
    sessions: chats,
    isLoading: chatsLoading,
    remove: removeChat,
  } = useDirectChatHistory();
  const [conversations, setConversations] = React.useState<
    StoredConversation[] | null
  >(null);
  const [hasFailed, setHasFailed] = React.useState(false);

  const loadConversations = React.useCallback(() => {
    if (!isSupabaseConfigured) return;
    listConversations()
      .then((rows) =>
        setConversations(
          rows.filter((row) => row.backendId !== DIRECT_CHAT_BACKEND_ID),
        ),
      )
      .catch(() => {
        setHasFailed(true);
        setConversations([]);
      });
  }, []);

  React.useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const confirmDelete = (title: string) =>
    window.confirm(
      `Delete "${title}" from your account? This cannot be undone.`,
    );

  const deleteChat = (id: string, title: string) => {
    if (!confirmDelete(title)) return;
    void removeChat(id);
  };

  const deleteSnapshot = async (id: string, title: string) => {
    if (!confirmDelete(title)) return;
    setConversations((current) =>
      current ? current.filter((row) => row.id !== id) : current,
    );
    try {
      await deleteConversation(id);
    } catch {
      loadConversations();
    }
  };

  let conversationsBody: React.ReactNode;
  if (!isSupabaseConfigured) {
    conversationsBody = (
      <p className="text-sm text-muted">{COPY.unavailable}</p>
    );
  } else if (hasFailed) {
    conversationsBody = <p className="text-sm text-danger">{COPY.failed}</p>;
  } else if (conversations === null) {
    conversationsBody = <p className="text-sm text-muted">{COPY.loading}</p>;
  } else if (conversations.length === 0) {
    conversationsBody = (
      <p className="text-sm text-muted">{COPY.emptyConversations}</p>
    );
  } else {
    conversationsBody = (
      <ul className="flex flex-col gap-2" data-testid="saved-history-list">
        {conversations.map((conversation) => (
          <SavedConversation
            key={conversation.id}
            conversation={conversation}
            onDelete={() =>
              void deleteSnapshot(conversation.id, conversation.title)
            }
          />
        ))}
      </ul>
    );
  }

  return (
    <div data-testid="saved-history-page" className="flex h-full">
      <main className={settingsLikeMainScrollClassName}>
        <div className="mx-auto flex w-full min-w-0 max-w-200 flex-col gap-8">
          <div className="min-w-0 space-y-1">
            <h1 className="max-md:hidden text-xl font-medium leading-6 text-foreground">
              {COPY.title}
            </h1>
            <p className="max-w-2xl text-sm text-muted">{COPY.description}</p>
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-foreground">
              {COPY.chats}
            </h2>
            {chatsLoading && chats.length === 0 ? (
              <p className="text-sm text-muted">{COPY.loading}</p>
            ) : chats.length === 0 ? (
              <p className="text-sm text-muted">{COPY.emptyChats}</p>
            ) : (
              <ul
                className="flex flex-col gap-2"
                data-testid="saved-chats-list"
              >
                {chats.map((chat) => (
                  <DirectChatRow
                    key={chat.id}
                    id={chat.id}
                    title={chat.title}
                    updatedAt={chat.updatedAt}
                    messages={chat.messages}
                    onDelete={() => deleteChat(chat.id, chat.title)}
                  />
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-foreground">
              {COPY.conversations}
            </h2>
            {conversationsBody}
          </section>
        </div>
      </main>
    </div>
  );
}
