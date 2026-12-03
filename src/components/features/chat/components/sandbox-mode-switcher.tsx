import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Cloud, Code2, MonitorPlay } from "lucide-react";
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
  badgeClassName: string;
}

const OPTIONS: SandboxOption[] = [
  {
    mode: "sandpack",
    labelKey: I18nKey.SANDBOX_MODE$SANDPACK,
    badgeKey: I18nKey.SANDBOX_MODE$UNLIMITED,
    hintKey: I18nKey.SANDBOX_MODE$SANDPACK_HINT,
    Icon: Code2,
    badgeClassName:
      "border-success/20 bg-success-soft text-success-soft-foreground",
  },
  {
    mode: "e2b",
    labelKey: I18nKey.SANDBOX_MODE$E2B,
    badgeKey: I18nKey.SANDBOX_MODE$LIMITED,
    hintKey: I18nKey.SANDBOX_MODE$E2B_HINT,
    Icon: Cloud,
    badgeClassName:
      "border-warning/20 bg-warning-soft text-warning-soft-foreground",
  },
  {
    mode: "local_preview",
    labelKey: I18nKey.SANDBOX_MODE$LOCAL_PREVIEW_MODE,
    badgeKey: I18nKey.SANDBOX_MODE$LOCAL,
    hintKey: I18nKey.SANDBOX_MODE$LOCAL_PREVIEW_HINT,
    Icon: MonitorPlay,
    badgeClassName: "border-border bg-surface-raised text-muted",
  },
];

export function SandboxModeSwitcher() {
  const { t } = useTranslation("openhands");
  const { mode, setMode } = useSandboxMode();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selected = OPTIONS.find((option) => option.mode === mode) ?? OPTIONS[0];

  useEffect(() => {
    if (!open) return undefined;

    const onMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        data-testid="sandbox-mode-switcher"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t(I18nKey.SANDBOX_MODE$ARIA)}
        onClick={() => setOpen((next) => !next)}
        className={cn(
          "group inline-flex max-w-full items-center gap-2 rounded-full border border-border/80 bg-surface/70 py-1 pl-1 pr-2.5 text-sm shadow-sm backdrop-blur-md transition-colors",
          "hover:border-border-subtle hover:bg-surface-raised/80",
        )}
      >
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full border",
            selected.badgeClassName,
          )}
          aria-hidden
        >
          <selected.Icon className="size-3.5" />
        </span>
        <span className="hidden text-2xs font-medium uppercase tracking-wide text-muted sm:inline">
          {t(I18nKey.SANDBOX_MODE$LABEL)}
        </span>
        <span className="truncate text-sm font-medium text-content">
          {t(selected.labelKey)}
        </span>
        <span
          className={cn(
            "hidden shrink-0 rounded-full border px-1.5 py-0.5 text-3xs font-semibold uppercase tracking-wide sm:inline",
            selected.badgeClassName,
          )}
        >
          {t(selected.badgeKey)}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          role="menu"
          data-testid="sandbox-mode-menu"
          className="absolute bottom-full left-0 z-50 mb-2 w-88 max-w-full rounded-2xl border border-border/80 bg-surface/95 p-1.5 shadow-2xl backdrop-blur-xl"
        >
          <div className="px-2.5 pb-1.5 pt-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {t(I18nKey.SANDBOX_MODE$LABEL)}
            </p>
          </div>
          {OPTIONS.map((option) => {
            const isSelected = option.mode === mode;
            return (
              <button
                key={option.mode}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                data-testid={`sandbox-mode-option-${option.mode}`}
                onClick={() => {
                  setMode(option.mode);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-2.5 text-left transition-colors",
                  isSelected
                    ? "border-border-subtle bg-interactive-hover"
                    : "border-transparent hover:bg-interactive-hover",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
                    option.badgeClassName,
                  )}
                  aria-hidden
                >
                  <option.Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-content">
                      {t(option.labelKey)}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-1.5 py-0.5 text-3xs font-semibold uppercase tracking-wide",
                        option.badgeClassName,
                      )}
                    >
                      {t(option.badgeKey)}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted">
                    {t(option.hintKey)}
                  </span>
                </span>
                <Check
                  className={cn(
                    "mt-1 size-4 shrink-0 text-success",
                    !isSelected && "invisible",
                  )}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
