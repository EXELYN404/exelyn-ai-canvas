import React from "react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "#/extensions/exelyn/config";
import {
  listConversations,
  type StoredConversation,
} from "#/extensions/exelyn/history-store";
import { settingsLikeMainScrollClassName } from "#/utils/settings-like-page-layout-classes";

/**
 * Read-only view of the conversation snapshots kept in Supabase.
 *
 * The agent server's own list disappears with the sandbox that held it; this
 * page reads the account copy instead, so a thread can still be read after the
 * sandbox is gone.
 */

const COPY = {
  title: "Saved history",
  description:
    "Snapshots of your conversations kept in your account. They stay readable after the sandbox that ran them is gone.",
  loading: "Loading saved history…",
  empty:
    "No saved conversations yet. Open a conversation and a copy is written here once it settles.",
  unavailable: "Supabase is not configured, so cloud history is off.",
  failed: "Could not load saved history.",
  updated: "Updated",
  open: "Open in Canvas",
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

function SavedConversation({
  conversation,
}: {
  conversation: StoredConversation;
}) {
  const [isOpen, setIsOpen] = React.useState(false);
  const updated = new Date(conversation.updatedAt);
  return (
    <li
      data-testid="saved-conversation"
      className="rounded-lg border border-control bg-base-secondary"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-contrast/5"
      >
        <span className="text-sm font-medium text-foreground">
          {conversation.title}
        </span>
        <span className="text-xs text-muted">
          {COPY.updated} ·{" "}
          {Number.isNaN(updated.getTime())
            ? conversation.updatedAt
            : updated.toLocaleString()}
        </span>
      </button>
      {isOpen ? (
        <div className="border-t border-control px-4 py-3">
          <Link
            to={`/conversations/${conversation.id}`}
            className="text-xs font-medium text-foreground underline"
          >
            {COPY.open}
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
  const [conversations, setConversations] = React.useState<
    StoredConversation[] | null
  >(null);
  const [hasFailed, setHasFailed] = React.useState(false);

  React.useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    listConversations()
      .then((rows) => {
        if (!cancelled) setConversations(rows);
      })
      .catch(() => {
        if (cancelled) return;
        setHasFailed(true);
        setConversations([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  let body: React.ReactNode;
  if (!isSupabaseConfigured) {
    body = <p className="text-sm text-muted">{COPY.unavailable}</p>;
  } else if (hasFailed) {
    body = <p className="text-sm text-danger">{COPY.failed}</p>;
  } else if (conversations === null) {
    body = <p className="text-sm text-muted">{COPY.loading}</p>;
  } else if (conversations.length === 0) {
    body = <p className="text-sm text-muted">{COPY.empty}</p>;
  } else {
    body = (
      <ul className="flex flex-col gap-2" data-testid="saved-history-list">
        {conversations.map((conversation) => (
          <SavedConversation
            key={conversation.id}
            conversation={conversation}
          />
        ))}
      </ul>
    );
  }

  return (
    <div data-testid="saved-history-page" className="flex h-full">
      <main className={settingsLikeMainScrollClassName}>
        <div className="mx-auto flex w-full min-w-0 max-w-200 flex-col gap-6">
          <div className="min-w-0 space-y-1">
            <h1 className="max-md:hidden text-xl font-medium leading-6 text-foreground">
              {COPY.title}
            </h1>
            <p className="max-w-2xl text-sm text-muted">{COPY.description}</p>
          </div>
          {body}
        </div>
      </main>
    </div>
  );
}
