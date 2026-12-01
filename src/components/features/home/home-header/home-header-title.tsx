import { useTranslation } from "react-i18next";
import { ExelynWordmark } from "#/components/shared/exelyn-logo";
import { Typography } from "#/ui/typography";
import { I18nKey } from "#/i18n/declaration";

export function HomeHeaderTitle() {
  const { t } = useTranslation("openhands");

  return (
    <div className="flex w-full flex-col items-center gap-3 py-2">
      <div className="flex items-center justify-center pb-1">
        <ExelynWordmark markSize={26} />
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
