import { useCallback, useMemo, useRef } from "react";
import { CustomChatInput } from "./custom-chat-input";
import { useBtwInterceptor } from "#/hooks/chat/use-btw-interceptor";
import { useGoalInterceptor } from "#/hooks/chat/use-goal-interceptor";
import { useModelInterceptor } from "#/hooks/chat/use-model-interceptor";
import { usePlanModeInterceptor } from "#/hooks/chat/use-plan-mode-interceptor";
import { useChatAttachmentUpload } from "#/hooks/chat/use-chat-attachment-upload";
import { AgentState } from "#/types/agent-state";
import { useActiveConversation } from "#/hooks/query/use-active-conversation";
import { useOptionalConversationId } from "#/hooks/use-conversation-id";
import { GitControlBar } from "./git-control-bar";
import { GithubRepoSelector } from "#/extensions/exelyn/github/GithubRepoSelector";
import { useUpdateConversationRepository } from "#/hooks/mutation/use-update-conversation-repository";
import { useSendMessage } from "#/hooks/use-send-message";
import { useActiveBackend } from "#/contexts/active-backend-context";
import { displayErrorToast } from "#/utils/custom-toast-handlers";
import { useConversationStore } from "#/stores/conversation-store";
import { useAgentState } from "#/hooks/use-agent-state";
import { useSubConversationTaskPolling } from "#/hooks/query/use-sub-conversation-task-polling";
import { partitionImagesForUpload } from "#/components/features/chat/utils/chat-input.utils";
import { isTaskPolling } from "#/utils/utils";
import { setConversationState } from "#/utils/conversation-local-storage";

interface InteractiveChatBoxProps {
  onSubmit: (message: string, images: File[], files: File[]) => void;
  disabled?: boolean;
  hasStartedConversation?: boolean;
  showGitControlBar?: boolean;
  placeholder?: string;
  /** Whether the composer saves and restores a draft; see CustomChatInput. */
  persistDraft?: boolean;
}

export function InteractiveChatBox({
  onSubmit,
  disabled = false,
  hasStartedConversation,
  showGitControlBar = true,
  placeholder,
  persistDraft = true,
}: InteractiveChatBoxProps) {
  const {
    images,
    files,
    imagesMarkedUploadAsFile,
    clearAllFiles,
    subConversationTaskId,
  } = useConversationStore();
  const { curAgentState } = useAgentState();
  const { data: conversation } = useActiveConversation();
  const { conversationId: routeConversationId } = useOptionalConversationId();
  const conversationId = routeConversationId ?? conversation?.id ?? null;

  const { backend } = useActiveBackend();
  const { mutate: updateRepository } = useUpdateConversationRepository();
  const { send } = useSendMessage();
  const initialRepository = useMemo(() => {
    const fullName = conversation?.selected_repository;
    if (!fullName?.includes("/")) return null;
    const [owner, name] = fullName.split("/", 2);
    const branch = conversation?.selected_branch || "main";
    return { owner, name, fullName, defaultBranch: branch, branch };
  }, [conversation?.selected_repository, conversation?.selected_branch]);

  const { taskStatus: subConversationTaskStatus } =
    useSubConversationTaskPolling(
      subConversationTaskId,
      conversation?.id || null,
    );

  const { handleUpload } = useChatAttachmentUpload();

  // Set when a submission reaches the agent rather than a slash-command handler.
  const sentToAgentRef = useRef(false);
  const handleAfterGoal = useBtwInterceptor(conversationId, (message) => {
    sentToAgentRef.current = true;
    const { imagesToEmbed, imagesAsFiles } = partitionImagesForUpload(
      images,
      imagesMarkedUploadAsFile,
    );
    onSubmit(message, imagesToEmbed, [...files, ...imagesAsFiles]);
    clearAllFiles();
  });
  const handleAfterPlanMode = usePlanModeInterceptor(
    conversationId,
    curAgentState,
    handleAfterGoal,
  );
  const handleAfterModel = useGoalInterceptor(
    conversationId,
    handleAfterPlanMode,
  );
  const handleInterceptedSubmit = useModelInterceptor(
    conversationId,
    handleAfterModel,
  );
  const handleSubmit = useCallback(
    (message: string) => {
      sentToAgentRef.current = false;
      handleInterceptedSubmit(message);
      // A sent message's saved draft is cleared when the agent echoes it back.
      // A command handled here (such as /model) is never echoed, so clear its
      // draft now, or the cleared composer would restore it on return.
      if (!sentToAgentRef.current && persistDraft && routeConversationId) {
        setConversationState(routeConversationId, { draftMessage: null });
      }
    },
    [handleInterceptedSubmit, persistDraft, routeConversationId],
  );

  const handleSuggestionsClick = (suggestion: string) => {
    handleSubmit(suggestion);
  };

  const isDisabled =
    disabled ||
    curAgentState === AgentState.AWAITING_USER_CONFIRMATION ||
    isTaskPolling(subConversationTaskStatus);

  return (
    <div data-testid="interactive-chat-box">
      <CustomChatInput
        disabled={isDisabled}
        isNewConversationPending={disabled}
        hasStartedConversation={hasStartedConversation}
        placeholder={placeholder}
        persistDraft={persistDraft}
        onSubmit={handleSubmit}
        onFilesPaste={handleUpload}
      />
      {showGitControlBar ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 pb-3">
          {backend.kind === "local" && conversationId ? (
            <GithubRepoSelector
              variant="icon"
              conversationId={conversationId}
              initialRepository={initialRepository}
              onSelected={async (selection, context) => {
                updateRepository({
                  conversationId,
                  repository: selection.fullName,
                  branch: selection.branch,
                  gitProvider: "github",
                });
                // The current workspace cannot be swapped in place, so hand
                // the agent the checkout path and tree as a visible turn.
                try {
                  await send({
                    action: "message",
                    args: {
                      content: `Konteks repositori ${selection.fullName} (branch ${selection.branch}) diperbarui.\n\n${context}`,
                    },
                  });
                } catch (error) {
                  displayErrorToast(
                    error instanceof Error
                      ? error.message
                      : "Gagal mengirim konteks repositori ke agen.",
                  );
                }
              }}
              onCleared={() =>
                updateRepository({
                  conversationId,
                  repository: null,
                  branch: null,
                  gitProvider: null,
                })
              }
            />
          ) : null}
          <div
            className="flex min-w-0 items-center"
            data-testid="chat-git-control-bar"
          >
            <GitControlBar onSuggestionsClick={handleSuggestionsClick} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
