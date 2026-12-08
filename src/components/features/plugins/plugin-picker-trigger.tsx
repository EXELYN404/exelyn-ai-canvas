import { useTranslation } from "react-i18next";
import PuzzleIcon from "#/icons/u-puzzle-piece.svg?react";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";
import {
  formControlBorderClassName,
  formControlSurfaceClassName,
  formControlTransitionClassName,
} from "#/utils/form-control-classes";

interface PluginPickerTriggerProps {
  /** Number of currently-attached plugins, shown as a badge when > 0. */
  count: number;
  onClick: () => void;
  disabled?: boolean;
}

/** Pill button that opens the plugin picker; mirrors `OpenLauncherButton`. */
export function PluginPickerTrigger({
  count,
  onClick,
  disabled = false,
}: PluginPickerTriggerProps) {
  const { t } = useTranslation("openhands");

  return (
    <button
      type="button"
      data-testid="open-plugin-picker"
      onClick={onClick}
      disabled={disabled}
      aria-label={t(I18nKey.PLUGINS$PICKER_TRIGGER)}
      title={t(I18nKey.PLUGINS$PICKER_TRIGGER)}
      className={cn(
        "relative flex flex-row items-center gap-2 rounded-full text-contrast",
        "size-9 justify-center p-0 sm:h-auto sm:w-auto sm:justify-start sm:px-2.5 sm:py-1",
        formControlBorderClassName,
        formControlSurfaceClassName,
        formControlTransitionClassName,
        disabled
          ? "cursor-not-allowed opacity-50"
          : "cursor-pointer hover:bg-surface-raised",
      )}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        <PuzzleIcon width={16} height={16} className="shrink-0" aria-hidden />
      </span>
      <span className="hidden text-sm font-normal leading-5 sm:inline">
        {t(I18nKey.PLUGINS$PICKER_TRIGGER)}
      </span>
      {count > 0 ? (
        <span
          data-testid="plugin-picker-count"
          className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-contrast px-1 text-2xs font-semibold leading-none text-contrast-foreground sm:static"
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}
