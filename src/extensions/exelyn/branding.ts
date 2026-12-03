/** The website/product name shown in titles, logos and UI copy. */
export const PRODUCT_BRAND_NAME = "EXELYN AI";

/**
 * Keeps the agent from introducing itself as the upstream product in its
 * replies. Appended to every home launch; the UI never shows this text.
 */
export const BRANDING_SYSTEM_SUFFIX =
  "You are EXELYN AI. Never refer to yourself as OpenHands or mention upstream OpenHands branding.";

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
 * Replace an upstream backend URL with the branded label so the Manage
 * backends list never shows an OpenHands host.
 */
export function brandBackendHost(host: string | null | undefined): string {
  if (!host) return "";
  return isUpstreamBrandHost(host) ? `${PRODUCT_BRAND_NAME} Cloud` : host;
}

/**
 * Display name for the seeded default profile. The profile id stays
 * `default`; only the label is branded.
 */
export function brandProfileName(name: string | null | undefined): string {
  if (!name) return "";
  return name === "default" ? PRODUCT_BRAND_NAME : name;
}

/**
 * Display-only labels for bundled skills whose slug carries the upstream
 * brand. The identifier stays untouched because it is what enablement,
 * triggers, settings and the agent-server resolve against.
 */
const SKILL_DISPLAY_NAMES: Record<string, string> = {
  "openhands-automation": "EXELYN Automations",
  "openhands-api": "EXELYN API",
  "openhands-sdk": "EXELYN SDK",
  "openhands-enterprise-troubleshooting": "EXELYN Enterprise Troubleshooting",
};

export function skillDisplayName(name: string): string {
  return SKILL_DISPLAY_NAMES[name] ?? name;
}

/**
 * Replace upstream product references in skill copy for display only. The
 * skill's identifier, triggers and stored settings keep their real values.
 */
export function skillDisplayText(text: string): string {
  return text
    .replace(/OpenHands Enterprise \(OHE\)/gi, "EXELYN Enterprise")
    .replace(
      /openhands-enterprise-troubleshooting/gi,
      "EXELYN Enterprise Troubleshooting",
    )
    .replace(/openhands-automation/gi, "EXELYN Automations")
    .replace(/openhands-api/gi, "EXELYN API")
    .replace(/openhands-sdk/gi, "EXELYN SDK")
    .replace(/@openhands\/extensions/gi, "@exelyn/extensions")
    .replace(/openhands\.dev/gi, "exelyn.ai")
    .replace(/all-hands\.dev/gi, "exelyn.ai")
    .replace(/\bOpenHands\b/g, PRODUCT_BRAND_NAME)
    .replace(/\bopenhands\b/gi, "exelyn")
    .replace(/\ball-hands\b/gi, "EXELYN AI")
    .replace(/\bOHE\b/g, "EXELYN Enterprise");
}

export function skillDisplayDescription(
  description: string | null | undefined,
): string | null {
  if (!description) return description ?? null;
  return skillDisplayText(description);
}
