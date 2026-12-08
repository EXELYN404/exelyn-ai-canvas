import {
  sessionActivityKey,
  useSessionActivityStore,
} from "#/stores/session-activity-store";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import AgentServerConversationService from "#/api/conversation-service/agent-server-conversation-service.api";
import type { ConversationDeletionScope } from "#/api/conversation-service/agent-server-conversation-service.api";
import { clearConversationLocalStorage } from "#/utils/conversation-local-storage";
import { deleteConversation as deleteSavedConversation } from "#/extensions/exelyn/history-store";

export const useDeleteConversation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (variables: {
      conversationId: string;
      deletionScope?: ConversationDeletionScope;
      broken?: boolean;
    }) => {
      const scope =
        variables.deletionScope ??
        AgentServerConversationService.createConversationDeletionScope();
      const result = await AgentServerConversationService.deleteConversation(
        variables.conversationId,
        scope,
        ...(variables.broken ? [{ broken: true }] : []),
      );
      useSessionActivityStore
        .getState()
        .remove(
          sessionActivityKey(
            scope.backend.id,
            scope.orgId,
            variables.conversationId,
          ),
        );
      return result;
    },
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: ["user", "conversations"] });
      const previousConversations = queryClient.getQueryData([
        "user",
        "conversations",
      ]);

      queryClient.setQueryData(
        ["user", "conversations"],
        (old: { conversation_id: string }[] | undefined) =>
          old?.filter(
            (conv) => conv.conversation_id !== variables.conversationId,
          ),
      );

      return { previousConversations };
    },

    onSuccess: (_, variables) => {
      clearConversationLocalStorage(variables.conversationId);
      // An explicit delete must also remove the account snapshot; otherwise
      // /history would keep showing a conversation the user just deleted.
      void deleteSavedConversation(variables.conversationId).catch(
        () => undefined,
      );
    },

    onError: (err, variables, context) => {
      if (context?.previousConversations) {
        queryClient.setQueryData(
          ["user", "conversations"],
          context.previousConversations,
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["user", "conversations"] });
      // Mirror useCreateConversation: cloud surfaces in-flight
      // conversations via useStartTasks, so invalidate that key too so the
      // panel refreshes regardless of whether the deleted item was a ready
      // conversation or a still-provisioning start task.
      queryClient.invalidateQueries({ queryKey: ["start-tasks"] });
    },
  });
};
