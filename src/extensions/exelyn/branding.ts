/** The website/product name shown in titles, logos and UI copy. */
export const PRODUCT_BRAND_NAME = "EXELYN AI";

const UPSTREAM_BRAND_HOSTS = /(^|\.)(openhands\.dev|all-hands\.dev)$/i;

/** Whether a backend host belongs to the upstream product. */
export function isUpstreamBrandHost(host: string | null | undefined): boolean {
  if (!host) return false;
  try {
    const url = new URL(
      host.includes("://") ? host : `https://${host}`,
      "https://exelyn.invalid",
    );
    return UPSTREAM_BRAND_HOSTS.test(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Drop links to the upstream product's sites. Callers render the link text as
 * plain text instead, so no OpenHands URL reaches the UI.
 */
export function stripOpenHandsLink(
  href: string | undefined,
): string | undefined {
  if (!href) return undefined;
  if (isUpstreamBrandHost(href)) return undefined;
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
