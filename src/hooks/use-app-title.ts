import { useMatch, useParams } from "react-router";
import { useUserConversation } from "#/hooks/query/use-user-conversation";
import {
  selectCanvasExtensionPage,
  useCanvasExtensionsRuntime,
} from "#/components/features/canvas-extensions/canvas-extensions-runtime";

const APP_TITLE = "EXELYN-1P";

/**
 * The tab title carries no status marker: agent state is shown by the animated
 * favicon (see `use-status-favicon.ts`) instead of a text emoji.
 */
export const useAppTitle = () => {
  const appRoute = useMatch("/extensions/:extensionName/*");
  const { pages } = useCanvasExtensionsRuntime();
  const appPage = selectCanvasExtensionPage(
    pages,
    appRoute?.params.extensionName ?? "",
    appRoute?.params["*"] ?? "",
  );
  const { conversationId } = useParams<{ conversationId: string }>();
  const { data: conversation } = useUserConversation(conversationId ?? null);

  const conversationTitle = conversation?.title;
  const baseTitle =
    conversationId && conversationTitle
      ? `${conversationTitle} | ${APP_TITLE}`
      : APP_TITLE;

  if (!conversationId) {
    return appPage ? `${appPage.contribution.title} | ${APP_TITLE}` : baseTitle;
  }

  return baseTitle;
};
