import { useParams } from "react-router";
import { useUserConversation } from "#/hooks/query/use-user-conversation";
import { useConversationStateStore } from "#/stores/conversation-state-store";
import type { ExecutionStatus } from "#/types/agent-server/core/base/common";

/**
 * The live execution status wins over the one persisted with the conversation,
 * because the store is updated by the event stream while the query is cached.
 */
export function useConversationExecutionStatus(): ExecutionStatus | null {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { data: conversation } = useUserConversation(conversationId ?? null);
  const liveExecutionStatus = useConversationStateStore((state) =>
    conversationId
      ? (state.executionStatusByConversation[conversationId] ?? null)
      : null,
  );

  return liveExecutionStatus ?? conversation?.execution_status ?? null;
}
