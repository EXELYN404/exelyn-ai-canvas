import { describe, expect, it } from "vitest";
import { colorizeTerminalOutput } from "#/utils/terminal-syntax";

const stripAnsi = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, "");

describe("colorizeTerminalOutput", () => {
  it("returns empty input untouched", () => {
    expect(colorizeTerminalOutput("")).toBe("");
  });

  it("leaves text without anything to paint uncoloured", () => {
    expect(colorizeTerminalOutput("npm run build")).toBe("npm run build");
  });

  it("keeps the visible text intact while adding colour", () => {
    const input = [
      "diff --git a/src/app.ts b/src/app.ts",
      "--- a/src/app.ts",
      "+++ b/src/app.ts",
      "@@ -1,3 +1,3 @@",
      "-const port = 3000;",
      "+const port = 4000;",
      "error: cannot find module",
      "warning: unused import",
      "All tests passed",
      "# a comment",
    ].join("\n");

    const output = colorizeTerminalOutput(input);

    expect(stripAnsi(output)).toBe(input);
    expect(output).not.toBe(input);
    expect(output.split("\n").every((line) => line.includes("\x1b[38;5;"))).toBe(
      true,
    );
  });

  it("paints paths, urls, flags, numbers and strings", () => {
    const output = colorizeTerminalOutput(
      'run --config ./scripts/build.ts and open https://example.com/x "value" in 12ms',
    );

    expect(stripAnsi(output)).toBe(
      'run --config ./scripts/build.ts and open https://example.com/x "value" in 12ms',
    );
    expect(output).toContain("\x1b[38;5;110m./scripts/build.ts");
    expect(output).toContain("\x1b[38;5;111mhttps://example.com/x");
    expect(output).toContain("\x1b[38;5;140m--config");
    expect(output).toContain("\x1b[38;5;180m12ms");
    expect(output).toContain("\x1b[38;5;108m\"value\"");
  });

  it("does not repaint output that already carries ANSI colour", () => {
    const coloured = "\x1b[31mred line\x1b[0m";

    expect(colorizeTerminalOutput(coloured)).toBe(coloured);
  });
});
