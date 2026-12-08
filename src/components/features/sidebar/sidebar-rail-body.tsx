import React from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  Factory,
  History,
  KeyRound,
  MessageCircle,
  Plus,
  Server,
  Settings,
  FolderKanban,
  X,
} from "lucide-react";
import { OpenHandsLogoButton } from "#/components/shared/buttons/openhands-logo-button";
import { NavigationLink } from "#/components/shared/navigation-link";
import { hasAutomationInterface } from "#/manifests/automation-interface";
import {
  CUSTOMIZE_PATH,
  usePinnedHomeRoute,
} from "#/hooks/use-pinned-home-route";
import { SidebarCollapsedIconSlot } from "./sidebar-collapsed-icon-slot";
import { SidebarNavLink } from "./sidebar-nav-link";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";
import { StyledTooltip } from "#/components/shared/buttons/styled-tooltip";
import { BackendSelector } from "#/components/features/backends/backend-selector";
import { BackendStatusDot } from "#/components/features/backends/backend-status-dot";
import { CommandMenuTrigger } from "#/components/features/command-menu/command-menu-trigger";
import { SidebarConversationList } from "./sidebar-conversation-list";
import {
  SIDEBAR_COLLAPSE_TOGGLE_OVERLAY_CLASS,
  SIDEBAR_COLLAPSED_LOGO_WRAPPER_CLASS,
  SIDEBAR_ICON_BUTTON_CLASS,
  SIDEBAR_ICON_SLOT_CLASS,
  sidebarHeaderRowClassName,
  sidebarNavLabelClassName,
  sidebarNavListClassName,
  sidebarNavRowClassName,
} from "./sidebar-layout";
import { useCanvasExtensionsRuntime } from "#/components/features/canvas-extensions/canvas-extensions-runtime";
import { useFactoriesSupported } from "#/hooks/query/use-factories";
import { FACTORIES_PATH } from "#/constants/factories";
import { useFactoryContext } from "#/hooks/use-factory-context";
import { CanvasExtensionIcon } from "#/components/features/canvas-extensions/canvas-extension-icon";
import { useProjectsEnabled } from "#/hooks/query/use-projects";
import { useProjectView } from "#/hooks/query/use-conversation-project";
import { NEW_PROJECT_PATH, PROJECTS_PATH } from "#/utils/project-paths";
import { useNavigation } from "#/context/navigation-context";
import { ExelynAccountTile } from "#/extensions/exelyn/ExelynAccountTile";
import { useHomeLauncherModeStore } from "#/stores/home-launcher-mode-store";

const ICON_SIZE = 18;
const SIDEBAR_LOGO_SIZE = 26;

export interface SidebarRailBodyProps {
  collapsed: boolean;
  showCollapseToggle: boolean;
  showMobileCloseButton?: boolean;
  onCloseMobile?: () => void;
  collapseToggleLabel: string;
  onCollapse: () => void;
  onExpand: () => void;
  showCollapsedExpandButton: boolean;
  isExtensionsActive: boolean;
  currentPath: string;
  activeBackendHealth: { isConnected: boolean | null } | undefined;
  collapsedBackendPopoverOpen: boolean;
  setCollapsedBackendPopoverOpen: (open: boolean) => void;
  collapsedBackendPopoverRef: React.RefObject<HTMLDivElement | null>;
  collapsedBackendCloseTimer: React.MutableRefObject<ReturnType<
    typeof setTimeout
  > | null>;
  onOpenAddBackend: () => void;
  onOpenManageBackends: () => void;
}

export function SidebarRailBody({
  collapsed,
  showCollapseToggle,
  showMobileCloseButton = false,
  onCloseMobile,
  collapseToggleLabel,
  onCollapse,
  onExpand,
  showCollapsedExpandButton,
  isExtensionsActive,
  currentPath,
  activeBackendHealth,
  collapsedBackendPopoverOpen,
  setCollapsedBackendPopoverOpen,
  collapsedBackendPopoverRef,
  collapsedBackendCloseTimer,
  onOpenAddBackend,
  onOpenManageBackends,
}: SidebarRailBodyProps) {
  const { t } = useTranslation("openhands");
  const setLauncherMode = useHomeLauncherModeStore((state) => state.setMode);
  const launcherMode = useHomeLauncherModeStore((state) => state.mode);
  const projectsEnabled = useProjectsEnabled();
  const inProject = useProjectView() !== undefined;
  const { navigate } = useNavigation();
  const { pages: canvasExtensionPages } = useCanvasExtensionsRuntime();
  const backendCloseTimerRef = collapsedBackendCloseTimer;
  const { isPinnedRoute, togglePinnedRoute } = usePinnedHomeRoute();
  const [, setBackendMenuOpen] = React.useState(false);
  const { isSupported: isFactoriesSupported } = useFactoriesSupported();
  // Setup and detail pages opened from a factory keep Factories selected.
  const inFactoryFlow = useFactoryContext() !== null && isFactoriesSupported;

  const buildPinAction = (path: string, testId: string) => {
    const pinned = isPinnedRoute(path);
    return {
      pinned,
      onToggle: () => togglePinnedRoute(path),
      label: pinned
        ? t(I18nKey.SIDEBAR$UNPIN_AS_HOME)
        : t(I18nKey.SIDEBAR$PIN_AS_HOME),
      testId,
    };
  };

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col">
      <div className={sidebarHeaderRowClassName(collapsed)}>
        <div
          className={cn(
            collapsed && showCollapseToggle
              ? SIDEBAR_COLLAPSED_LOGO_WRAPPER_CLASS
              : "flex min-w-0 shrink-0 items-center",
          )}
        >
          <div
            className={cn(
              collapsed &&
                showCollapseToggle &&
                "flex h-full w-full items-center justify-start pl-2.5 transition-opacity duration-150",
              collapsed && showCollapsedExpandButton && "opacity-0",
            )}
          >
            <OpenHandsLogoButton
              logoWidth={SIDEBAR_LOGO_SIZE}
              logoHeight={SIDEBAR_LOGO_SIZE}
              logoClassName="max-w-none"
              showLabel={!collapsed}
              className={cn(
                collapsed
                  ? SIDEBAR_ICON_SLOT_CLASS
                  : "flex h-9 min-w-0 items-center",
                "overflow-visible",
              )}
            />
          </div>
          {collapsed && showCollapseToggle ? (
            <button
              type="button"
              data-testid="sidebar-collapse-toggle"
              aria-pressed={collapsed}
              aria-label={collapseToggleLabel}
              onClick={onExpand}
              className={cn(
                SIDEBAR_COLLAPSE_TOGGLE_OVERLAY_CLASS,
                showCollapsedExpandButton
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none",
              )}
            >
              <ChevronRight width={14} height={14} />
            </button>
          ) : null}
        </div>
        {!collapsed && showCollapseToggle ? (
          <button
            type="button"
            data-testid="sidebar-collapse-toggle"
            aria-pressed={collapsed}
            aria-label={collapseToggleLabel}
            onClick={onCollapse}
            className={cn(
              "hidden md:inline-flex ml-auto",
              SIDEBAR_ICON_BUTTON_CLASS,
              "text-muted hover:text-contrast hover:bg-surface-raised",
            )}
          >
            <ChevronLeft width={14} height={14} />
          </button>
        ) : null}
        {!collapsed && showMobileCloseButton ? (
          <button
            type="button"
            data-testid="sidebar-mobile-drawer-close"
            onClick={onCloseMobile}
            aria-label={t(I18nKey.SIDEBAR$CLOSE_MENU)}
            className={cn(
              "inline-flex ml-auto",
              SIDEBAR_ICON_BUTTON_CLASS,
              "text-muted hover:text-contrast hover:bg-surface-raised",
            )}
          >
            <X width={16} height={16} />
          </button>
        ) : null}
      </div>

      {!collapsed ? (
        <div
          aria-hidden
          className="mx-2.5 mb-1 h-px bg-linear-to-r from-contrast/20 via-border/50 to-transparent"
        />
      ) : null}

      <nav className={sidebarNavListClassName(collapsed)}>
        {inProject ? (
          // A project has the sidebar to itself: the app's navigation gives
          // way to one row that leads back out to all projects.
          <SidebarNavLink
            to={PROJECTS_PATH}
            end
            label={t(I18nKey.PROJECTS$ALL_PROJECTS)}
            testId="sidebar-projects-link"
            collapsed={collapsed}
            icon={<ChevronLeft width={ICON_SIZE} height={ICON_SIZE} />}
          />
        ) : (
          <>
            <CommandMenuTrigger collapsed={collapsed} />
            <SidebarNavLink
              to="/conversations"
              end
              label={t(I18nKey.SIDEBAR$NEW_CHAT)}
              testId="sidebar-conversations-link"
              collapsed={collapsed}
              forceInactive={
                launcherMode === "chat" || currentPath.startsWith("/chat")
              }
              onActivate={() => setLauncherMode("agent")}
              icon={<Plus width={ICON_SIZE} height={ICON_SIZE} />}
            />
            <SidebarNavLink
              to="/chat"
              label={t(I18nKey.HOME$MODE_CHAT)}
              testId="sidebar-chat-link"
              collapsed={collapsed}
              forceActive={launcherMode === "chat"}
              forceInactive={
                launcherMode !== "chat" && !currentPath.startsWith("/chat")
              }
              onActivate={() => setLauncherMode("chat")}
              icon={<MessageCircle width={ICON_SIZE} height={ICON_SIZE} />}
            />
            <SidebarNavLink
              to="/history"
              label={t(I18nKey.SIDEBAR$HISTORY)}
              testId="sidebar-history-link"
              collapsed={collapsed}
              icon={<History width={ICON_SIZE} height={ICON_SIZE} />}
            />
            <SidebarNavLink
              to="/dashboard/portal"
              label={t(I18nKey.SIDEBAR$PORTAL)}
              testId="sidebar-portal-link"
              collapsed={collapsed}
              icon={<KeyRound width={ICON_SIZE} height={ICON_SIZE} />}
            />
            <SidebarNavLink
              to={CUSTOMIZE_PATH}
              label={t(I18nKey.NAV$CUSTOMIZE)}
              testId="sidebar-skills-link"
              collapsed={collapsed}
              forceActive={isExtensionsActive}
              pinAction={buildPinAction(
                CUSTOMIZE_PATH,
                "sidebar-pin-home-toggle-customize",
              )}
              icon={
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width={ICON_SIZE}
                  height={ICON_SIZE}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z" />
                  <path d="m7 16.5-4.74-2.85" />
                  <path d="m7 16.5 5-3" />
                  <path d="M7 16.5v5.17" />
                  <path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z" />
                  <path d="m17 16.5-5-3" />
                  <path d="m17 16.5 4.74-2.85" />
                  <path d="m17 16.5v5.17" />
                  <path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z" />
                  <path d="M12 8 7.26 5.15" />
                  <path d="m12 8 4.74-2.85" />
                  <path d="M12 13.5V8" />
                </svg>
              }
            />
            {projectsEnabled && (
              <SidebarNavLink
                to={PROJECTS_PATH}
                label={t(I18nKey.PROJECTS$TITLE)}
                testId="sidebar-projects-link"
                collapsed={collapsed}
                icon={<FolderKanban width={ICON_SIZE} height={ICON_SIZE} />}
                addAction={{
                  label: t(I18nKey.PROJECTS$NEW),
                  testId: "sidebar-new-project",
                  onClick: () => navigate(NEW_PROJECT_PATH),
                }}
              />
            )}
            {hasAutomationInterface() && isFactoriesSupported && (
              <SidebarNavLink
                to={FACTORIES_PATH}
                label={t(I18nKey.FACTORIES$NAV_LABEL)}
                testId="sidebar-factories-link"
                collapsed={collapsed}
                forceActive={inFactoryFlow}
                icon={<Factory width={ICON_SIZE} height={ICON_SIZE} />}
              />
            )}
            {canvasExtensionPages.map((page) => (
              <SidebarNavLink
                key={`${page.extension.name}:${page.contribution.id}`}
                to={page.href}
                label={page.contribution.nav_label || page.contribution.title}
                testId={`sidebar-canvas-extension-${page.extension.name}-${page.contribution.id}`}
                collapsed={collapsed}
                icon={
                  <CanvasExtensionIcon
                    extension={page.extension}
                    size={ICON_SIZE}
                  />
                }
              />
            ))}
          </>
        )}
      </nav>

      <SidebarConversationList collapsed={collapsed} />

      {collapsed && showCollapseToggle ? (
        <nav
          className={cn(
            sidebarNavListClassName(collapsed),
            "mt-auto pb-2 cursor-pointer",
          )}
        >
          <StyledTooltip
            content={t(I18nKey.SIDEBAR$SETTINGS)}
            placement="right"
          >
            <NavigationLink
              to="/settings"
              data-testid="collapsed-settings-link"
              aria-label={t(I18nKey.SIDEBAR$SETTINGS)}
              className={sidebarNavRowClassName({ collapsed: true })}
            >
              <SidebarCollapsedIconSlot
                active={currentPath.startsWith("/settings")}
              >
                <Settings width={ICON_SIZE} height={ICON_SIZE} />
              </SidebarCollapsedIconSlot>
              <span className={sidebarNavLabelClassName(true)}>
                {t(I18nKey.SIDEBAR$SETTINGS)}
              </span>
            </NavigationLink>
          </StyledTooltip>
          <div
            className="relative"
            ref={collapsedBackendPopoverRef}
            onMouseEnter={() => {
              if (backendCloseTimerRef.current) {
                clearTimeout(backendCloseTimerRef.current);
                backendCloseTimerRef.current = null;
              }
              setCollapsedBackendPopoverOpen(true);
            }}
            onMouseLeave={() => {
              backendCloseTimerRef.current = setTimeout(
                () => setCollapsedBackendPopoverOpen(false),
                150,
              );
            }}
          >
            <button
              type="button"
              data-testid="collapsed-backend-selector-link"
              aria-label={t(I18nKey.BACKEND$MANAGE)}
              aria-expanded={collapsedBackendPopoverOpen}
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onMouseUp={(event) => event.stopPropagation()}
              className={cn(
                sidebarNavRowClassName({ collapsed: true }),
                "relative",
              )}
            >
              <SidebarCollapsedIconSlot active={collapsedBackendPopoverOpen}>
                <span className="relative inline-flex size-4.5 shrink-0 items-center justify-center">
                  <BackendStatusDot
                    isConnected={activeBackendHealth?.isConnected ?? null}
                    className="absolute -left-0.5 -top-0.5 z-1 pointer-events-none"
                  />
                  <Server width={ICON_SIZE} height={ICON_SIZE} />
                </span>
              </SidebarCollapsedIconSlot>
              <span className={sidebarNavLabelClassName(true)}>
                {t(I18nKey.BACKEND$MANAGE)}
              </span>
            </button>
            {collapsedBackendPopoverOpen ? (
              <div
                className="absolute bottom-[-4px] left-full pl-2.5 z-40 w-68"
                onClick={(event) => event.stopPropagation()}
              >
                <BackendSelector
                  sidebarCollapsed={collapsed}
                  hideTrigger
                  defaultOpen
                  openUpward
                  onSelectOption={() => setCollapsedBackendPopoverOpen(false)}
                  onOpenAddBackend={onOpenAddBackend}
                  onOpenManageBackends={onOpenManageBackends}
                />
              </div>
            ) : null}
          </div>
        </nav>
      ) : null}

      {!collapsed ? (
        <>
          <div className="mr-2.5 mt-1 flex shrink-0 flex-col items-stretch gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <ExelynAccountTile />
            <BackendSelector
              sidebarCollapsed={collapsed}
              openUpward
              onMenuOpenChange={setBackendMenuOpen}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
