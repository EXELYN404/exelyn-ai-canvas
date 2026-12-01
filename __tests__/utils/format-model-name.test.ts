import { describe, expect, it } from "vitest";
import {
  FREE_MODEL_SUFFIX,
  formatModelNameForDisplay,
  formatNativeModelName,
  isFreeOpenHandsModel,
} from "#/utils/format-model-name";

// DB-driven free set (sourced from the backend model list).
const FREE_MODELS = new Set([
  "openhands/glm-5.2",
  "openhands/deepseek-v4-flash",
  "openhands/minimax-m2.7",
]);

describe("model display labels", () => {
  it("renders the product label for every routed id", () => {
    expect(formatNativeModelName("anthropic/claude-sonnet-4-5-20250929")).toBe(
      "EXELYN-1P",
    );
    expect(formatNativeModelName("litellm_proxy/openai/gpt-4o")).toBe(
      "EXELYN-1P",
    );
    expect(formatModelNameForDisplay("openai/kilo-auto/free")).toBe("EXELYN-1P");
  });

  it("treats no model as free without a free-models set", () => {
    expect(formatModelNameForDisplay("openhands/glm-5.2")).toBe("EXELYN-1P");
    expect(isFreeOpenHandsModel("openhands/glm-5.2")).toBe(false);
  });

  it("labels only DB-flagged EXELYN-1P free-model routes as free", () => {
    for (const fullModel of FREE_MODELS) {
      expect(formatModelNameForDisplay(fullModel, FREE_MODELS)).toBe(
        `EXELYN-1P${FREE_MODEL_SUFFIX}`,
      );
      expect(isFreeOpenHandsModel(fullModel, FREE_MODELS)).toBe(true);
    }

    expect(formatModelNameForDisplay("openai/glm-5.2", FREE_MODELS)).toBe(
      "EXELYN-1P",
    );
    expect(isFreeOpenHandsModel("openai/glm-5.2", FREE_MODELS)).toBe(false);
  });

  it("keeps the free suffix on native conversation chips", () => {
    expect(formatNativeModelName("openhands/glm-5.2", FREE_MODELS)).toBe(
      `EXELYN-1P${FREE_MODEL_SUFFIX}`,
    );
    expect(
      formatNativeModelName("openhands/deepseek-v4-flash", FREE_MODELS),
    ).toBe(`EXELYN-1P${FREE_MODEL_SUFFIX}`);
  });

  it("returns null for empty / nullish input", () => {
    expect(formatNativeModelName("")).toBeNull();
    expect(formatNativeModelName(null)).toBeNull();
    expect(formatNativeModelName(undefined)).toBeNull();
    expect(formatModelNameForDisplay("")).toBeNull();
  });
});
