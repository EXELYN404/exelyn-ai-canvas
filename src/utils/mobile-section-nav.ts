import { I18nKey } from "#/i18n/declaration";

const SETTINGS_PREFIX = "/settings";
const CUSTOMIZE_HUB = "/customize";
const EXTENSIONS_DETAIL_PATHS = ["/skills", "/mcp", "/plugins"] as const;
// Exact match only: /extensions/:name/* routes are extension pages, which are
// rail-level destinations rather than Customize details.
const APPS_MANAGEMENT_PATH = "/apps";

export type MobileTopBarMode = "menu" | "back";

export interface MobileTopBarState {
  mode: MobileTopBarMode;
  backTo?: string;
  backLabelKey?: I18nKey;
}

const TITLE_BY_PREFIX: Array<{ prefix: string; titleKey: I18nKey }> = [
  { prefix: SETTINGS_PREFIX, titleKey: I18nKey.SETTINGS$TITLE },
  { prefix: CUSTOMIZE_HUB, titleKey: I18nKey.NAV$CUSTOMIZE },
  { prefix: "/skills", titleKey: I18nKey.NAV$CUSTOMIZE },
  { prefix: "/mcp", titleKey: I18nKey.NAV$CUSTOMIZE },
  { prefix: "/plugins", titleKey: I18nKey.NAV$CUSTOMIZE },
  { prefix: APPS_MANAGEMENT_PATH, titleKey: I18nKey.NAV$CUSTOMIZE },
  { prefix: "/projects", titleKey: I18nKey.PROJECTS$TITLE },
  { prefix: "/factories", titleKey: I18nKey.FACTORIES$NAV_LABEL },
  { prefix: "/conversations", titleKey: I18nKey.SIDEBAR$NEW_CHAT },
  { prefix: "/chat", titleKey: I18nKey.HOME$MODE_CHAT },
];

/** The mobile top bar names the destination; pages keep their own body copy. */
export function getMobileTopBarTitleKey(pathname: string): I18nKey | null {
  const match = TITLE_BY_PREFIX.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return match?.titleKey ?? null;
}

export function getMobileTopBarState(pathname: string): MobileTopBarState {
  if (pathname === SETTINGS_PREFIX) {
    return { mode: "menu" };
  }

  if (
    pathname.startsWith(`${SETTINGS_PREFIX}/`) &&
    pathname.length > SETTINGS_PREFIX.length
  ) {
    return {
      mode: "back",
      backTo: SETTINGS_PREFIX,
      backLabelKey: I18nKey.SETTINGS$TITLE,
    };
  }

  if (pathname === CUSTOMIZE_HUB) {
    return { mode: "menu" };
  }

  if (
    pathname === APPS_MANAGEMENT_PATH ||
    EXTENSIONS_DETAIL_PATHS.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    )
  ) {
    return {
      mode: "back",
      backTo: CUSTOMIZE_HUB,
      backLabelKey: I18nKey.NAV$CUSTOMIZE,
    };
  }

  return { mode: "menu" };
}
