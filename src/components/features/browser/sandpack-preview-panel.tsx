import { useMemo } from "react";
import {
  SandpackPreview,
  SandpackProvider,
  type SandpackPredefinedTemplate,
} from "@codesandbox/sandpack-react";
import { sandpackDark } from "@codesandbox/sandpack-themes";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { I18nKey } from "#/i18n/declaration";
import { useSandpackProject } from "#/hooks/use-sandpack-project";

export function SandpackPreviewPanel() {
  const { t } = useTranslation("openhands");
  const { files, template, isStarter } = useSandpackProject();
  const fileCount = Object.keys(files).length;

  const options = useMemo(
    () => ({
      autorun: true,
      autoReload: true,
      recompileMode: "delayed" as const,
      recompileDelay: 250,
      initMode: "immediate" as const,
    }),
    [],
  );

  return (
    <div
      data-testid="sandpack-preview"
      className="relative h-full min-h-0 w-full overflow-hidden bg-canvas-base"
      style={{ minHeight: 240 }}
    >
      <div className="pointer-events-none absolute left-2 top-2 z-10 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/55 px-2.5 py-1 text-2xs font-medium text-white/80 shadow-lg backdrop-blur-md">
        <Sparkles className="size-3 text-success" aria-hidden />
        <span>{t(I18nKey.SANDBOX_MODE$LOCAL_PREVIEW)}</span>
        <span className="text-white/35">·</span>
        <span className="text-white/55">
          {t(I18nKey.SANDBOX_MODE$FILES_COUNT, { count: fileCount })}
        </span>
        {isStarter ? (
          <span className="ml-0.5 rounded-full bg-white/10 px-1.5 py-0.5 text-3xs text-white/60">
            {t(I18nKey.SANDBOX_MODE$STARTER)}
          </span>
        ) : null}
      </div>
      <SandpackProvider
        template={template as SandpackPredefinedTemplate}
        files={files}
        theme={sandpackDark}
        options={options}
        className="sandpack-preview-fill h-full w-full"
        style={{ height: "100%", width: "100%" }}
      >
        <SandpackPreview
          className="sandpack-preview-fill h-full w-full"
          style={{ height: "100%", width: "100%" }}
          showNavigator={false}
          showOpenInCodeSandbox={false}
          showOpenNewtab={false}
          showRefreshButton
          showSandpackErrorOverlay
        />
      </SandpackProvider>
    </div>
  );
}
