import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { BrowserSnapshot } from "./browser-snapshot";
import { BrowserChromeBar } from "./browser-chrome-bar";
import { EmptyBrowserMessage } from "./empty-browser-message";
import { useBrowserStore } from "#/stores/browser-store";

export function BrowserPanel() {
  const { t } = useTranslation("openhands");
  const { url, liveUrl, screenshotSrc } = useBrowserStore();
  const displayUrl = liveUrl || url;
  const hasPage = Boolean(liveUrl || screenshotSrc);

  const imgSrc = screenshotSrc?.startsWith("data:image/png;base64,")
    ? screenshotSrc
    : `data:image/png;base64,${screenshotSrc ?? ""}`;

  return (
    <div className="flex h-full min-h-0 w-full flex-col text-muted">
      <BrowserChromeBar url={displayUrl} hasPage={hasPage} />
      <div
        className={`flex min-h-0 flex-1 flex-col bg-canvas-base ${
          liveUrl ? "overflow-hidden" : "overflow-y-auto scrollbar-hide"
        }`}
      >
        {liveUrl ? (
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
