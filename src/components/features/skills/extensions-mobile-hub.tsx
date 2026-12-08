import { useTranslation } from "react-i18next";
import { ChevronRight, ExternalLink } from "lucide-react";
import { I18nKey } from "#/i18n/declaration";
import { NavigationLink } from "#/components/shared/navigation-link";
import { BackendSyncedSettingsBadge } from "#/components/features/settings/backend-synced-settings-badge";
import { useActiveBackendContext } from "#/contexts/active-backend-context";
import { isNoBackend } from "#/api/backend-registry/active-store";
import { useCloudMcpSettingsUrl } from "#/hooks/use-cloud-mcp-settings-url";
import { useCanvasExtensionsSupported } from "#/hooks/query/use-canvas-extensions";
import { cn } from "#/utils/utils";
import { EXTENSIONS_NAV_ITEMS } from "./extensions-navigation";

/**
 * The Skills item points to a cloud-hosted page; so does the MCP Servers item
 * on an EXELYN AI Enterprise instance with organization MCP servers on.
 */
const CLOUD_LINKED_EXTENSION_PATH = "/skills";
/**
 * Backend-installed artifacts are not available on Cloud backends yet. Apps
 * are, on an instance that serves organization-approved Apps.
 */
const CLOUD_HIDDEN_EXTENSION_PATHS = new Set(["/plugins", "/apps"]);

export function ExtensionsMobileHub() {
  const { t } = useTranslation("openhands");
  const { active } = useActiveBackendContext();
  const { backend } = active;
  const isCloudBackend = !isNoBackend(backend) && backend.kind === "cloud";
  const { url: cloudMcpSettingsUrl } = useCloudMcpSettingsUrl();
  const { isSupported: areAppsSupported } = useCanvasExtensionsSupported();

  return (
    <div
      data-testid="extensions-mobile-hub"
      className="flex flex-col gap-4 px-4 py-3 lg:hidden"
    >
      <nav className="overflow-hidden rounded-2xl border border-border/70 bg-surface/40">
        {EXTENSIONS_NAV_ITEMS.filter(
          (item) =>
            !(CLOUD_HIDDEN_EXTENSION_PATHS.has(item.to) && isCloudBackend) ||
            (item.to === "/apps" && areAppsSupported),
        ).map((item) => {
          const isCloudSkillsLink =
            item.to === CLOUD_LINKED_EXTENSION_PATH && isCloudBackend;
          let externalUrl: string | null = null;
          if (isCloudSkillsLink) {
            externalUrl = `${backend.host.replace(/\/+$/, "")}/settings/skills`;
          } else if (item.to === "/mcp") {
            externalUrl = cloudMcpSettingsUrl;
          }
          if (externalUrl) {
            return (
              <a
                key={item.to}
                data-testid={`sidebar-extensions-${item.to}`}
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-14 items-center gap-3 px-3.5 text-sm-plus text-content transition-colors hover:bg-surface-raised/70"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-raised text-text-secondary">
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {isCloudSkillsLink
                    ? t(I18nKey.SIDEBAR$SKILLS_AND_PLUGINS_CLOUD_LINK)
                    : item.label}
                </span>
                <ExternalLink
                  className="size-4 shrink-0 text-text-tertiary"
                  aria-hidden
                />
              </a>
            );
          }

          return (
            <NavigationLink
              key={item.to}
              to={item.to}
              end={item.end}
              data-testid={`sidebar-extensions-${item.to}`}
              className={({ isActive }) =>
                cn(
                  "flex min-h-14 items-center gap-3 border-t border-border/50 px-3.5 text-sm-plus transition-colors",
                  isActive
                    ? "bg-surface-raised text-content"
                    : "text-content hover:bg-surface-raised/70",
                  item.comingSoon && "pointer-events-none opacity-50",
                )
              }
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-raised text-text-secondary">
                {item.icon}
              </span>
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              <ChevronRight
                className="size-4 shrink-0 text-text-tertiary"
                aria-hidden
              />
            </NavigationLink>
          );
        })}
      </nav>
      <div className="pt-1">
        <BackendSyncedSettingsBadge />
      </div>
    </div>
  );
}
