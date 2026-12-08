import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { NavigationLink } from "#/components/shared/navigation-link";
import { cn } from "#/utils/utils";
import { I18nKey } from "#/i18n/declaration";
import { SettingsNavRenderedItem } from "#/hooks/use-settings-nav-items";
import { AgentCanvasUpdateCard } from "#/components/features/settings/agent-canvas-update-card";
import { BackendSyncedSettingsBadge } from "#/components/features/settings/backend-synced-settings-badge";
import { CloudSettingsLink } from "#/components/features/settings/cloud-settings-link";
import { IntegrationsSettingsLink } from "#/components/features/settings/integrations-settings-link";

interface SettingsMobileHubProps {
  navigationItems: SettingsNavRenderedItem[];
}

export function SettingsMobileHub({ navigationItems }: SettingsMobileHubProps) {
  const { t } = useTranslation("openhands");

  const navItems = navigationItems.filter(
    (item): item is Extract<SettingsNavRenderedItem, { type: "item" }> =>
      item.type === "item",
  );

  return (
    <div
      data-testid="settings-mobile-hub"
      className="flex flex-col gap-4 py-1 lg:hidden"
    >
      <nav
        aria-label={t(I18nKey.SETTINGS$TITLE)}
        className="overflow-hidden rounded-2xl border border-border/70 bg-surface/40"
      >
        {navItems.map((renderedItem, index) => (
          <NavigationLink
            key={renderedItem.item.to}
            to={renderedItem.item.to}
            end
            data-testid={`sidebar-settings-${renderedItem.item.to}`}
            className={({ isActive }) =>
              cn(
                "flex min-h-14 items-center gap-3 px-3.5 text-[15px] transition-colors",
                index > 0 && "border-t border-border/50",
                isActive
                  ? "bg-surface-raised text-content"
                  : "text-content hover:bg-surface-raised/70",
              )
            }
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-raised text-text-secondary">
              {renderedItem.item.icon}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {t(renderedItem.item.text as I18nKey)}
            </span>
            <ChevronRight
              className="size-4 shrink-0 text-text-tertiary"
              aria-hidden
            />
          </NavigationLink>
        ))}
        <div className="border-t border-border/50 px-2 py-1">
          <IntegrationsSettingsLink />
          <CloudSettingsLink />
        </div>
      </nav>
      <AgentCanvasUpdateCard />
      <div className="pt-1">
        <BackendSyncedSettingsBadge />
      </div>
    </div>
  );
}
