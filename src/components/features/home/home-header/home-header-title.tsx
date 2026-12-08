import { useTranslation } from "react-i18next";
import { ExelynWordmark } from "#/components/shared/exelyn-logo";
import { Typography } from "#/ui/typography";
import { I18nKey } from "#/i18n/declaration";

export function HomeHeaderTitle() {
  const { t } = useTranslation("openhands");

  return (
    <div className="flex w-full flex-col items-center gap-2 py-1 sm:gap-3 sm:py-2">
      <div className="hidden items-center justify-center pb-1 sm:flex">
        <ExelynWordmark markSize={30} />
      </div>
      <Typography.H1 className="w-full text-center text-[26px] leading-[1.15] tracking-[-0.03em] text-balance sm:text-title sm:leading-tight">
        {t(I18nKey.HOME$WHAT_TO_WORK_ON)}
      </Typography.H1>
      <p
        data-testid="home-header-subtitle"
        className="max-w-sm text-center text-[13px] leading-5 text-text-tertiary sm:text-base"
      >
        {t(I18nKey.HOME$ENGINEERING_TASKS_SUBHEADER)}
      </p>
    </div>
  );
}
