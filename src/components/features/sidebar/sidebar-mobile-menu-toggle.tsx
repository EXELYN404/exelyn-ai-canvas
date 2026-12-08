import { useTranslation } from "react-i18next";
import { Menu } from "lucide-react";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";
import { mobileTopBarIconButtonClassName } from "#/utils/mobile-top-bar-icon-button-classes";
import { useSidebarMobileNav } from "./sidebar-mobile-nav-context";

export function SidebarMobileMenuToggle() {
  const { t } = useTranslation("openhands");
  const { isOpen, toggle, toggleButtonRef } = useSidebarMobileNav();

  return (
    <button
      ref={toggleButtonRef}
      type="button"
      data-testid="sidebar-mobile-menu-toggle"
      onClick={toggle}
      aria-expanded={isOpen}
      aria-label={
        isOpen ? t(I18nKey.SIDEBAR$CLOSE_MENU) : t(I18nKey.SIDEBAR$OPEN_MENU)
      }
      className={cn(
        mobileTopBarIconButtonClassName,
        "size-10 p-0 text-contrast",
      )}
    >
      <Menu className="size-5" strokeWidth={2} aria-hidden />
    </button>
  );
}
