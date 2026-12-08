import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { History } from "lucide-react";
import { I18nKey } from "#/i18n/declaration";
import { formatTimeDelta } from "#/utils/format-time-delta";
import { useDirectChatHistory } from "#/extensions/exelyn/use-direct-chat-history";
import { cn } from "#/utils/utils";

const VISIBLE_LIMIT = 6;

/** Recent sandbox-free chats, kept in the account and readable on any device. */
export function DirectChatHistorySection() {
  const { t } = useTranslation("openhands");
  const location = useLocation();
  const { sessions, isLoading } = useDirectChatHistory();
  if (isLoading && sessions.length === 0) return null;
  if (sessions.length === 0) return null;

  const activeId =
    location.pathname === "/chat"
      ? new URLSearchParams(location.search).get("s")
      : null;
  const visible = sessions.slice(0, VISIBLE_LIMIT);

  return (
    <section
      data-testid="direct-chat-history-section"
      className="flex shrink-0 flex-col gap-1 px-2 pb-2"
    >
      <div className="flex items-center justify-between px-1.5">
        <span className="text-2xs font-medium uppercase tracking-wide text-muted">
          {t(I18nKey.HOME$MODE_CHAT)}
        </span>
        <Link
          to="/history"
          data-testid="direct-chat-history-all"
          className="text-2xs text-muted underline-offset-2 hover:text-content hover:underline"
        >
          {t(I18nKey.SIDEBAR$HISTORY)}
        </Link>
      </div>
      <div className="flex max-h-52 flex-col overflow-y-auto">
        {visible.map((session) => {
          const active = session.id === activeId;
          return (
            <Link
              key={session.id}
              to={`/chat?s=${session.id}`}
              data-testid={`direct-chat-history-row-${session.id}`}
              className={cn(
                "flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-xs",
                active
                  ? "bg-surface-raised text-content"
                  : "text-text-secondary hover:bg-surface-raised hover:text-content",
              )}
            >
              <History className="size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{session.title}</span>
              <span className="shrink-0 text-2xs text-text-tertiary">
                {formatTimeDelta(new Date(session.updatedAt))}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
