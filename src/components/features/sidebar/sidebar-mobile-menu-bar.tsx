import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import {
  mobileTopBarIconButtonClassName,
  mobileTopBarIconClassName,
} from "#/utils/mobile-top-bar-icon-button-classes";
import { useNavigation } from "#/context/navigation-context";
import { PRODUCT_BRAND_NAME } from "#/extensions/exelyn/branding";
import {
  getMobileTopBarState,
  getMobileTopBarTitleKey,
} from "#/utils/mobile-section-nav";
import { SidebarMobileMenuToggle } from "./sidebar-mobile-menu-toggle";

const LITERAL_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/history", title: "History" },
  { prefix: "/automations", title: "Automations" },
  { prefix: "/launch", title: "Launch" },
  { prefix: "/oauth", title: "Verify" },
];

export function SidebarMobileMenuBar() {
  const { t } = useTranslation("openhands");
  const { currentPath, navigate } = useNavigation();
  const topBar = getMobileTopBarState(currentPath);
  const titleKey = getMobileTopBarTitleKey(currentPath);
  const literalTitle = LITERAL_TITLES.find(
    ({ prefix }) =>
      currentPath === prefix || currentPath.startsWith(`${prefix}/`),
  )?.title;
  const title = titleKey ? t(titleKey) : (literalTitle ?? PRODUCT_BRAND_NAME);
  const isBack = topBar.mode === "back" && Boolean(topBar.backTo);

  return (
    <header
      className="flex h-14 shrink-0 items-center gap-1 border-b border-border/70 bg-canvas-base/90 px-2 backdrop-blur-xl md:hidden"
      aria-label={t(I18nKey.SIDEBAR$NAVIGATION_LABEL)}
    >
      {isBack ? (
        <button
          type="button"
          data-testid="sidebar-mobile-back-button"
          onClick={() => navigate(topBar.backTo!)}
          aria-label={t(topBar.backLabelKey ?? I18nKey.COMMON$BACK)}
          className={`${mobileTopBarIconButtonClassName} size-10 p-0 text-contrast`}
        >
          <ChevronLeft
            size={22}
            className={mobileTopBarIconClassName}
            aria-hidden
            strokeWidth={2}
          />
        </button>
      ) : (
        <SidebarMobileMenuToggle />
      )}
      <h1
        data-testid="sidebar-mobile-title"
        className="min-w-0 flex-1 truncate px-1 text-[15px] font-semibold tracking-[-0.01em] text-content"
      >
        {title}
      </h1>
    </header>
  );
}
