// LiteLLM keeps the upstream ids; EXELYN AI is what the product shows.
const BRANDED_MODELS: Record<string, string> = {
  "openai/kilo-auto/free": "EXELYN AI",
  "kilo-auto/free": "EXELYN AI",
  "openai/exelyn-auto/free": "EXELYN AI",
};

/** Model label for EXELYN-branded routes, or null when the model is not ours. */
export function brandModelLabel(model: string | null | undefined): string | null {
  if (!model) return null;
  return BRANDED_MODELS[model] ?? null;
}

/** The seeded default profile is the EXELYN AI one; keep its id, brand the label. */
export function brandProfileName(name: string | null | undefined): string {
  if (!name) return "";
  return name === "default" ? "EXELYN AI" : name;
}
