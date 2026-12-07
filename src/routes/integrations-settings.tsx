import { useTranslation } from "react-i18next";
import { FileSpreadsheet } from "lucide-react";
import { TelegramSetupCard } from "#/components/features/settings/telegram-setup-card";
import { I18nKey } from "#/i18n/declaration";

export default function IntegrationsSettingsScreen() {
  const { t } = useTranslation("openhands");
  return (
    <div className="flex flex-col gap-6">
      <TelegramSetupCard />

      <section className="relative overflow-hidden rounded-2xl border border-[var(--exelyn-glass-border)] bg-[var(--exelyn-glass)] p-5 shadow-[var(--exelyn-glow)] sm:p-6">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
          aria-hidden
        />
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-status-success/10 ring-1 ring-status-success/20">
            <FileSpreadsheet
              className="size-5 text-status-success"
              aria-hidden
            />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-medium text-white">
              {t(I18nKey.TELEGRAM$OFFICE_TITLE)}
            </h3>
            <p className="mt-1 text-sm leading-5 text-tertiary-light">
              {t(I18nKey.TELEGRAM$OFFICE_BODY)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
