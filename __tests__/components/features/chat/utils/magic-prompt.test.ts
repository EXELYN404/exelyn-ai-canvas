import { describe, expect, it } from "vitest";
import {
  buildMagicPrompt,
  detectMagicPromptLanguage,
  detectMagicPromptProjectType,
  detectMagicPromptStyle,
} from "#/components/features/chat/utils/magic-prompt";

describe("magic prompt", () => {
  it("expands an English brief into a structured design brief", () => {
    const result = buildMagicPrompt(
      "Build a modern SaaS landing page for a developer tool",
    );

    expect(result.language).toBe("en");
    expect(result.projectType).toBe("saas");
    expect(result.style).toBe("modern");
    expect(result.alreadyDetailed).toBe(false);
    expect(result.prompt).toContain(
      "Build a modern SaaS landing page for a developer tool",
    );
    expect(result.prompt).toContain("## Anti-AI-slop checklist");
    expect(result.prompt).toContain("## Technical requirements");
    expect(result.prompt).toContain("WCAG 2.2 AA");
    expect(result.prompt).toContain("SaaS marketing site");
  });

  it("answers an Indonesian brief in Indonesian and keeps its domain", () => {
    const result = buildMagicPrompt(
      "buatkan website modern untuk toko online sepatu",
    );

    expect(result.language).toBe("id");
    expect(result.projectType).toBe("ecommerce");
    expect(result.prompt).toContain("## Checklist anti-AI-slop");
    expect(result.prompt).toContain("## Struktur halaman wajib");
    expect(result.prompt).toContain("toko online");
  });

  it("detects a style and project type from a short phrase", () => {
    expect(detectMagicPromptLanguage("Build a dark dashboard")).toBe("en");
    expect(detectMagicPromptProjectType("Build a dark dashboard")).toBe(
      "dashboard",
    );
    expect(detectMagicPromptStyle("Build a dark dashboard")).toBe("dark");
    expect(detectMagicPromptProjectType("undangan pernikahan elegan")).toBe(
      "event",
    );
    expect(detectMagicPromptStyle("undangan pernikahan elegan")).toBe("luxury");
  });

  it("leaves an already expanded brief untouched", () => {
    const first = buildMagicPrompt("buatkan landing page untuk startup");
    const second = buildMagicPrompt(first.prompt);

    expect(second.alreadyDetailed).toBe(true);
    expect(second.prompt).toBe(first.prompt);
  });

  it("returns an empty brief unchanged", () => {
    const result = buildMagicPrompt("   ");

    expect(result.prompt).toBe("");
    expect(result.alreadyDetailed).toBe(false);
  });
});
