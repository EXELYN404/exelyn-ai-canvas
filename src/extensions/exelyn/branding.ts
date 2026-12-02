/** The website/product name shown in titles, logos and UI copy. */
export const PRODUCT_BRAND_NAME = "EXELYN AI";

const UPSTREAM_BRAND_HOSTS = /(^|\.)(openhands\.dev|all-hands\.dev)$/i;

/**
 * Drop links to the upstream product's sites. Callers render the link text as
 * plain text instead, so no OpenHands URL reaches the UI.
 */
export function stripOpenHandsLink(
  href: string | undefined,
): string | undefined {
  if (!href) return undefined;
  try {
    const url = new URL(href, "https://exelyn.invalid");
    if (UPSTREAM_BRAND_HOSTS.test(url.hostname)) return undefined;
  } catch {
    return href;
  }
  return href;
}

/**
 * Display name for the seeded default profile. The profile id stays
 * `default`; only the label is branded.
 */
export function brandProfileName(name: string | null | undefined): string {
  if (!name) return "";
  return name === "default" ? PRODUCT_BRAND_NAME : name;
}
