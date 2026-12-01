import { useTranslation } from "react-i18next";
import OpenHandsLogo from "#/assets/branding/openhands-logo.svg?react";
import { Typography } from "#/ui/typography";
import { I18nKey } from "#/i18n/declaration";

export function HomeHeaderTitle() {
  const { t } = useTranslation("openhands");

  return (
    <div className="flex w-full flex-col items-center gap-3 py-2">
      <div className="flex items-center justify-center gap-2 pb-1">
        <OpenHandsLogo
          className="h-6 w-6 shrink-0 text-foreground"
          aria-hidden
        />
        <span className="text-[0.95rem] font-semibold tracking-[0.16em] text-foreground">
          EXELYN
        </span>
        <span className="text-[0.95rem] font-light tracking-[0.16em] text-foreground/60">
          AI
        </span>
      </div>
      <Typography.H1 className="w-full text-center leading-tight text-balance">
        {t(I18nKey.HOME$WHAT_TO_WORK_ON)}
      </Typography.H1>
      <p
        data-testid="home-header-subtitle"
        className="text-center text-text-tertiary"
      >
        {t(I18nKey.HOME$ENGINEERING_TASKS_SUBHEADER)}
      </p>
    </div>
  );
}
