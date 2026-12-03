import { useTranslation } from "react-i18next";
import { Check, Cloud, Code2, MonitorPlay } from "lucide-react";
import { I18nKey } from "#/i18n/declaration";
import { useSandboxMode } from "#/context/sandbox-mode-context";
import type { SandboxMode } from "#/stores/sandbox-mode-store";
import { cn } from "#/utils/utils";

interface SandboxOption {
  mode: SandboxMode;
  labelKey: I18nKey;
  badgeKey: I18nKey;
  hintKey: I18nKey;
  Icon: typeof Cloud;
  accentClassName: string;
}

const OPTIONS: SandboxOption[] = [
  {
    mode: "sandpack",
    labelKey: I18nKey.SANDBOX_MODE$SANDPACK,
    badgeKey: I18nKey.SANDBOX_MODE$UNLIMITED,
    hintKey: I18nKey.SANDBOX_MODE$SANDPACK_HINT,
    Icon: Code2,
    accentClassName: "text-success",
  },
  {
    mode: "e2b",
    labelKey: I18nKey.SANDBOX_MODE$E2B,
    badgeKey: I18nKey.SANDBOX_MODE$LIMITED,
    hintKey: I18nKey.SANDBOX_MODE$E2B_HINT,
    Icon: Cloud,
    accentClassName: "text-warning",
  },
  {
    mode: "local_preview",
    labelKey: I18nKey.SANDBOX_MODE$LOCAL_PREVIEW_MODE,
    badgeKey: I18nKey.SANDBOX_MODE$LOCAL,
    hintKey: I18nKey.SANDBOX_MODE$LOCAL_PREVIEW_HINT,
    Icon: MonitorPlay,
    accentClassName: "text-muted",
  },
];

/** Execution-environment picker that lives in Settings, not the composer. */
export function SandboxModeSettings() {
  const { t } = useTranslation("openhands");
  const { mode, setMode } = useSandboxMode();

  return (
    <section
      data-testid="sandbox-mode-settings"
      className="border-t border-border pt-6 mt-2"
    >
      <h3 className="text-lg font-medium">{t(I18nKey.SANDBOX_MODE$LABEL)}</h3>
      <p className="mb-4 mt-2 text-sm leading-5 text-tertiary-light">
        {t(I18nKey.SANDBOX_MODE$SETTINGS_HINT)}
      </p>
      <div
        role="radiogroup"
        aria-label={t(I18nKey.SANDBOX_MODE$ARIA)}
        className="grid gap-3 sm:grid-cols-3"
      >
        {OPTIONS.map((option) => {
          const isSelected = option.mode === mode;
          return (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-testid={`sandbox-mode-setting-${option.mode}`}
              onClick={() => setMode(option.mode)}
              className={cn(
                "relative flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-colors",
                "backdrop-blur-md",
                isSelected
                  ? "border-accent/50 bg-accent/10 shadow-sm"
                  : "border-border/60 bg-surface/40 hover:border-border hover:bg-surface-raised/60",
              )}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl border border-border/60 bg-surface/60",
                    option.accentClassName,
                  )}
                  aria-hidden
                >
                  <option.Icon className="size-4" />
                </span>
                <Check
                  className={cn(
                    "size-4 text-accent",
                    !isSelected && "invisible",
                  )}
                  aria-hidden
                />
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium text-content">
                  {t(option.labelKey)}
                </span>
                <span className="rounded-full border border-border/60 px-1.5 py-0.5 text-3xs font-semibold uppercase tracking-wide text-muted">
                  {t(option.badgeKey)}
                </span>
              </span>
              <span className="text-xs leading-5 text-muted">
                {t(option.hintKey)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
