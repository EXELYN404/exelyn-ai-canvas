import { PRODUCT_MODEL_LABEL } from "#/extensions/exelyn/branding";

export const FREE_MODEL_BADGE_LABEL = "Free";

/** Suffix appended to a display name for a DB-flagged free EXELYN AI model. */
export const FREE_MODEL_SUFFIX = " (free)";

/**
 * Set of free ``provider/model`` ids. The frontend no longer hardcodes which
 * EXELYN AI models are free — the set is sourced from the backend model list
 * (DB-driven), the same channel that carries `verified`. See
 * {@link useFreeModels}. Callers that lack the set treat every model as paid.
 */
export type FreeModelSet = ReadonlySet<string>;

const EMPTY_FREE_MODELS: FreeModelSet = new Set<string>();

/**
 * Whether a model id routes through the EXELYN AI provider (the `openhands/`
 * prefix). On cloud the EXELYN AI provider is backed by a server-minted LLM
 * key rather than a user-supplied one, so callers use this to hide the inline
 * API key / base URL inputs and strip those fields from the save payload.
 */
export const isOpenHandsProviderModel = (
  model: string | null | undefined,
): boolean => Boolean(model?.startsWith("openhands/"));

export const isFreeOpenHandsModel = (
  model: string | null | undefined,
  freeModels: FreeModelSet = EMPTY_FREE_MODELS,
): boolean => Boolean(model && freeModels.has(model));

/**
 * Every routed model renders as the product label: upstream ids (provider
 * slugs, LiteLLM routes, Kilo names) never reach the UI. The only remaining
 * signal is the free suffix, which still comes from the backend `freeModels`
 * set.
 */
function brandModel(
  model: string | null | undefined,
  freeModels: FreeModelSet,
): string | null {
  if (!model) return null;
  const label = PRODUCT_MODEL_LABEL;
  return isFreeOpenHandsModel(model, freeModels)
    ? `${label}${FREE_MODEL_SUFFIX}`
    : label;
}

export function formatModelNameForDisplay(
  model: string | null | undefined,
  freeModels: FreeModelSet = EMPTY_FREE_MODELS,
): string | null {
  return brandModel(model, freeModels);
}

/** Native (EXELYN AI-kind) model string for a conversation chip. */
export function formatNativeModelName(
  model: string | null | undefined,
  freeModels: FreeModelSet = EMPTY_FREE_MODELS,
): string | null {
  return brandModel(model, freeModels);
}

/** Display label for the LLM-profile picker sub-line. */
export function formatModelPillLabel(
  model: string | null | undefined,
  freeModels: FreeModelSet = EMPTY_FREE_MODELS,
): string | null {
  return brandModel(model, freeModels);
}
