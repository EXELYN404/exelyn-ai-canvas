import { describe, expect, it } from "vitest";
import {
  skillDisplayDescription,
  skillDisplayName,
  skillDisplayText,
} from "./branding";

describe("skillDisplayName", () => {
  it("brands upstream skill slugs and leaves other names alone", () => {
    expect(skillDisplayName("openhands-automation")).toBe("EXELYN Automations");
    expect(skillDisplayName("openhands-api")).toBe("EXELYN API");
    expect(skillDisplayName("openhands-sdk")).toBe("EXELYN SDK");
    expect(skillDisplayName("openhands-enterprise-troubleshooting")).toBe(
      "EXELYN Enterprise Troubleshooting",
    );
    expect(skillDisplayName("deno")).toBe("deno");
  });
});

describe("skillDisplayText", () => {
  it("replaces upstream product references in display copy", () => {
    expect(skillDisplayText("events in OpenHands Cloud")).toBe(
      "events in EXELYN AI Cloud",
    );
    expect(skillDisplayText("run openhands-automation on openhands.dev")).toBe(
      "run EXELYN Automations on exelyn.ai",
    );
    expect(skillDisplayText("OpenHands Enterprise (OHE)")).toBe(
      "EXELYN Enterprise",
    );
    expect(skillDisplayText("/Users/test/.openhands/cache")).toBe(
      "/Users/test/.exelyn/cache",
    );
  });
});

describe("skillDisplayDescription", () => {
  it("brands present descriptions and preserves missing ones", () => {
    expect(skillDisplayDescription(null)).toBeNull();
    expect(skillDisplayDescription("OpenHands Cloud")).toBe("EXELYN AI Cloud");
  });
});
