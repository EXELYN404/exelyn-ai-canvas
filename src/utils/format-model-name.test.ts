import { describe, expect, it } from "vitest";
import { formatModelPillLabel } from "./format-model-name";

describe("formatModelPillLabel", () => {
  it("never exposes the upstream model id", () => {
    expect(formatModelPillLabel("openhands/deepseek-v4-flash")).toBe(
      "EXELYN-1P",
    );
    expect(formatModelPillLabel("openai/kilo-auto/free")).toBe("EXELYN-1P");
  });

  it("keeps the free suffix only when the backend marks the model free", () => {
    expect(
      formatModelPillLabel(
        "openhands/deepseek-v4-flash",
        new Set(["openhands/deepseek-v4-flash"]),
      ),
    ).toBe("EXELYN-1P (free)");
  });

  it("returns null when there is no model", () => {
    expect(formatModelPillLabel(null)).toBeNull();
  });
});
