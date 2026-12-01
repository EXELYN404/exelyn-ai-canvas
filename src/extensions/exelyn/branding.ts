/** The website/product name. Distinct from {@link PRODUCT_MODEL_LABEL}. */
export const PRODUCT_BRAND_NAME = "EXELYN AI";

/**
 * The only model label the product exposes. Upstream routing ids (LiteLLM,
 * Kilo, provider slugs) stay server-side; every surface renders this instead.
 */
export const PRODUCT_MODEL_LABEL = "EXELYN-1P";

/** Model label for a routed model: EXELYN never shows upstream ids. */
export function brandModelLabel(
  model: string | null | undefined,
): string | null {
  if (!model) return null;
  return PRODUCT_MODEL_LABEL;
}

/** The seeded default profile is the EXELYN-1P one; keep its id, brand the label. */
export function brandProfileName(name: string | null | undefined): string {
  if (!name) return "";
  return name === "default" ? PRODUCT_MODEL_LABEL : name;
}
