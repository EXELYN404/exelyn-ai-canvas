import React from "react";
import { useTranslation } from "react-i18next";
import { M365LinkButton } from "#/components/M365LinkButton";
import { I18nKey } from "#/i18n/declaration";

export default function IntegrationsSettingsScreen() {
  const { t } = useTranslation("openhands");
  return (
    <div className="flex flex-col gap-6">
      <h3 className="text-lg font-medium">
        {t(I18nKey.SETTINGS$INTEGRATIONS_TITLE)}
      </h3>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded-md border border-border p-4">
          <div>
            <p className="font-medium">Microsoft 365</p>
            <p className="text-sm text-tertiary-light">
              {t(I18nKey.SETTINGS$PAGE_INTEGRATIONS_SUBLINE)}
            </p>
          </div>
          <M365LinkButton />
        </div>
      </div>
    </div>
  );
}
