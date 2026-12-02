/** The website/product name shown in titles, logos and UI copy. */
export const PRODUCT_BRAND_NAME = "EXELYN AI";

/**
 * Display name for the seeded default profile. The profile id stays
 * `default`; only the label is branded.
 */
export function brandProfileName(name: string | null | undefined): string {
  if (!name) return "";
  return name === "default" ? PRODUCT_BRAND_NAME : name;
}
