import { useCallback, useEffect, useRef, useState } from "react";
import {
  DIRECT_CHAT_STORAGE_EVENT,
  deleteDirectChatSession,
  readDirectChatSessions,
  type DirectChatSession,
} from "./direct-chat-store";
import {
  deleteDirectChatSessionRemote,
  listDirectChatSessionsRemote,
  mergeDirectChatSessions,
  queueNewerLocalSessions,
} from "./direct-chat-cloud";

/**
 * Reads the account copy plus the local cache. Local changes update the list
 * immediately; the network merge fills in chats written on another device.
 */
export function useDirectChatHistory() {
  const [sessions, setSessions] = useState<DirectChatSession[]>(() =>
    readDirectChatSessions(),
  );
  const [isLoading, setIsLoading] = useState(true);
  const remoteRef = useRef<DirectChatSession[]>([]);

  const refresh = useCallback(async () => {
    const local = readDirectChatSessions();
    setSessions(local);
    try {
      const remote = await listDirectChatSessionsRemote();
      remoteRef.current = remote;
      queueNewerLocalSessions(local, remote);
      setSessions(mergeDirectChatSessions(local, remote));
    } catch {
      // The local cache is still usable while the account copy is unreachable.
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onLocalChange = () =>
      setSessions(
        mergeDirectChatSessions(readDirectChatSessions(), remoteRef.current),
      );
    window.addEventListener(DIRECT_CHAT_STORAGE_EVENT, onLocalChange);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener(DIRECT_CHAT_STORAGE_EVENT, onLocalChange);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);

  const remove = useCallback(async (id: string) => {
    deleteDirectChatSession(id);
    remoteRef.current = remoteRef.current.filter((item) => item.id !== id);
    setSessions((current) => current.filter((item) => item.id !== id));
    try {
      await deleteDirectChatSessionRemote(id);
    } catch {
      // The row may already be gone, or the device may be offline. The local
      // cache is cleared now and the next refresh reconciles the account copy.
    }
  }, []);

  return { sessions, isLoading, refresh, remove };
}
