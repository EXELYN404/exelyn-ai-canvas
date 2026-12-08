import { describe, expect, it } from "vitest";
import {
  PORTAL_DEFAULT_MONTHLY_LIMIT,
  generatePortalKey,
  generateUserCode,
  hashPortalKey,
  isPortalKey,
  maskPortalKey,
  normalizeUserCode,
  parseMonthlyLimit,
  requestOrigin,
} from "../lib/portal/core";

describe("EXELYN Portal core", () => {
  it("generates sk-exelyn keys with 48 random hex characters", () => {
    const first = generatePortalKey();
    const second = generatePortalKey();

    expect(first).toMatch(/^sk-exelyn-[0-9a-f]{48}$/);
    expect(isPortalKey(first)).toBe(true);
    expect(first).not.toBe(second);
  });

  it("hashes keys without keeping the plaintext", () => {
    const key = "sk-exelyn-" + "a".repeat(48);
    const hash = hashPortalKey(key);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashPortalKey(key));
    expect(hash).not.toContain(key);
  });

  it("masks a key for the dashboard table", () => {
    const key = `sk-exelyn-7f8a${"a".repeat(40)}0d1e`;
    expect(maskPortalKey(key)).toBe("sk-exelyn-7f8a••••••••0d1e");
  });

  it("normalizes the short device code users type", () => {
    expect(generateUserCode()).toMatch(/^EXLN-[A-Z2-9]{4}$/);
    expect(normalizeUserCode("exln-8492")).toBe("EXLN-8492");
    expect(normalizeUserCode("8492")).toBe("EXLN-8492");
    expect(normalizeUserCode("EXLN 84 92")).toBe("EXLN-8492");
    expect(normalizeUserCode("toolong")).toBeNull();
  });

  it("parses the monthly request limit", () => {
    expect(parseMonthlyLimit(undefined)).toBe(PORTAL_DEFAULT_MONTHLY_LIMIT);
    expect(parseMonthlyLimit("250")).toBe(250);
    expect(parseMonthlyLimit("0")).toBe(0);
    expect(parseMonthlyLimit("bad")).toBe(PORTAL_DEFAULT_MONTHLY_LIMIT);
  });

  it("builds the public origin from proxy headers", () => {
    expect(
      requestOrigin({
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "exelyn-ai-cloud.vercel.app",
        },
      }),
    ).toBe("https://exelyn-ai-cloud.vercel.app");
    expect(requestOrigin({ headers: {} })).toBe(
      "https://exelyn-ai-cloud.vercel.app",
    );
  });
});
