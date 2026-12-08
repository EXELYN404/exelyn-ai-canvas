import React from "react";
import { useEventStore } from "#/stores/use-event-store";
import { eventsToMarkdown } from "#/utils/transcript-export";
import { saveConversation } from "./history-store";
import { isSupabaseConfigured } from "./config";

/**
 * Mirror the conversation the user is looking at into Supabase.
 *
 * The agent server's own history lives inside the backend sandbox, and that
 * sandbox can still be lost (an explicit stop, a backend failure, a switch to
 * another backend). This keeps a readable copy in the account so `/history` can
 * still show the thread afterwards.
 */

/** The transcript has to stay unchanged this long before it is written. */
const SAVE_SETTLE_MS = 1_000;

/**
 * Tool output is the bulk of an event stream and is rarely what a reader wants
 * back, so the snapshot keeps the conversation and drops the detail bodies.
 */
const INCLUDE_TOOL_DETAILS = false;

interface ExelynHistorySyncProps {
  conversationId: string;
  title?: string | null;
}

export function ExelynHistorySync({
  conversationId,
  title,
}: ExelynHistorySyncProps) {
  const events = useEventStore((state) => state.events);
  const loadedConversationId = useEventStore(
    (state) => state.loadedConversationId,
  );
  const lastSaved = React.useRef<string | null>(null);
  const flushRef = React.useRef<() => void>(() => {});
  const persistRef = React.useRef<() => void>(() => {});

  // A new conversation must not inherit the previous one's "already saved" mark.
  React.useEffect(() => {
    lastSaved.current = null;
  }, [conversationId]);

  const persist = React.useCallback(() => {
    if (!isSupabaseConfigured) return;
    if (!conversationId || loadedConversationId !== conversationId) return;
    if (events.length === 0) return;

    let transcript: string;
    try {
      transcript = eventsToMarkdown(events, {
        includeToolDetails: INCLUDE_TOOL_DETAILS,
        includeTimestamps: true,
        title,
      });
    } catch {
      // Runtime events can be older than the local schema; a snapshot is not
      // worth breaking the open conversation over.
      return;
    }
    if (!transcript.trim() || transcript === lastSaved.current) return;

    lastSaved.current = transcript;
    void saveConversation({
      id: conversationId,
      title: title?.trim() || "Untitled",
      backendId: null,
      messages: [
        { kind: "transcript", format: "markdown", content: transcript },
      ],
      updatedAt: new Date().toISOString(),
    }).catch(() => {
      // Sandbox history is still the primary copy; let the next edit retry.
      lastSaved.current = null;
    });
  }, [conversationId, events, loadedConversationId, title]);

  React.useEffect(() => {
    flushRef.current = persist;
    persistRef.current = persist;
    const timer = window.setTimeout(persist, SAVE_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [persist]);

  // A long stream never settles, so checkpoint it periodically as well.
  React.useEffect(() => {
    const timer = window.setInterval(() => persistRef.current(), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  // Switching conversations or leaving the route must not wait for the timer.
  React.useEffect(() => () => flushRef.current(), [conversationId]);

  return null;
}
