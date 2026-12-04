import { lazy, Suspense, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { BrowserSnapshot } from "./browser-snapshot";
import { BrowserChromeBar } from "./browser-chrome-bar";
import { EmptyBrowserMessage } from "./empty-browser-message";
import { useBrowserStore } from "#/stores/browser-store";
import { useSandboxMode } from "#/context/sandbox-mode-context";
import { LoadingSpinner } from "#/components/shared/loading-spinner";
import { touchPreview } from "#/api/preview-service";

const SandpackPreviewPanel = lazy(() =>
  import("./sandpack-preview-panel").then((module) => ({
    default: module.SandpackPreviewPanel,
  })),
);

export function BrowserPanel() {
  const { t } = useTranslation("openhands");
  const { mode } = useSandboxMode();
  const { url, liveUrl, screenshotSrc } = useBrowserStore();
  const isSandpack = mode === "sandpack";
  const displayUrl = isSandpack
    ? t(I18nKey.SANDBOX_MODE$SANDPACK)
    : liveUrl || url;
  const hasPage = isSandpack || Boolean(liveUrl || screenshotSrc);

  useEffect(() => {
    if (isSandpack || !liveUrl) return undefined;
    const timer = window.setInterval(() => void touchPreview(), 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [isSandpack, liveUrl]);

  const imgSrc = screenshotSrc?.startsWith("data:image/png;base64,")
    ? screenshotSrc
    : `data:image/png;base64,${screenshotSrc ?? ""}`;

  return (
    <div className="flex h-full min-h-0 w-full flex-col text-muted">
      <BrowserChromeBar url={displayUrl} hasPage={hasPage} />
      <div
        className={`flex min-h-0 flex-1 flex-col bg-canvas-base ${
          liveUrl || isSandpack
            ? "overflow-hidden"
            : "overflow-y-auto scrollbar-hide"
        }`}
      >
        {isSandpack ? (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <LoadingSpinner size="large" />
              </div>
            }
          >
            <SandpackPreviewPanel />
          </Suspense>
        ) : liveUrl ? (
          <iframe
            key={liveUrl}
            src={liveUrl}
            title={t(I18nKey.COMMON$BROWSER)}
            className="block h-full w-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
            referrerPolicy="no-referrer"
            data-testid="browser-live-preview"
          />
        ) : screenshotSrc ? (
          <BrowserSnapshot src={imgSrc} />
        ) : (
          <EmptyBrowserMessage />
        )}
      </div>
    </div>
  );
}
