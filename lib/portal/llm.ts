function envValue(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value) return value;
  }
  return "";
}

export function portalLlmBaseUrl(): string {
  return envValue("LLM_PROXY_BASE_URL", "EXELYN_LLM_PROXY_BASE_URL").replace(
    /\/+$/,
    "",
  );
}

export function portalLlmKey(): string {
  return envValue("LLM_PROXY_KEY", "EXELYN_LLM_PROXY_KEY");
}

export function portalLlmConfigured(): boolean {
  return Boolean(portalLlmBaseUrl() && portalLlmKey());
}

export interface PortalModel {
  id: string;
  object?: string;
  owned_by?: string;
  upstream?: string;
  created?: number;
}

/**
 * Ask the existing EXELYN LLM proxy for its model catalog. The proxy owns the
 * provider aliases, fallbacks, and Coarena mapping; Portal must never invent a
 * second hard-coded list.
 */
export async function fetchPortalModels(): Promise<PortalModel[]> {
  const base = portalLlmBaseUrl();
  const key = portalLlmKey();
  if (!base || !key) throw new Error("llm_proxy_not_configured");
  const response = await fetch(`${base}/models`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) throw new Error(`llm_models_${response.status}`);
  const data = (await response.json().catch(() => null)) as {
    data?: unknown;
  } | null;
  if (!Array.isArray(data?.data)) throw new Error("llm_models_invalid");
  return data.data
    .filter(
      (item): item is PortalModel =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as PortalModel).id === "string",
    )
    .map((item) => ({
      id: item.id,
      object: "model",
      owned_by: "exelyn",
      ...(item.upstream ? { upstream: item.upstream } : {}),
      ...(typeof item.created === "number" ? { created: item.created } : {}),
    }));
}
