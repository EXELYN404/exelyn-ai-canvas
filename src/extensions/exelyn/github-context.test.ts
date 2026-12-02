import { describe, expect, it } from "vitest";
import { buildRepoContext } from "./github-context";
import type { ExelynGithubRepoSelection } from "./github-api";

const repository: ExelynGithubRepoSelection = {
  owner: "exelyn",
  name: "canvas",
  fullName: "exelyn/canvas",
  defaultBranch: "main",
  branch: "main",
  workingDir: "/tmp/exelyn-repos/exelyn__canvas__abc",
};

describe("buildRepoContext", () => {
  it("names the repository, branch and local checkout", () => {
    const context = buildRepoContext(repository, ["src/app.tsx", "README.md"]);

    expect(context).toContain("Repository: exelyn/canvas");
    expect(context).toContain("Branch: main");
    expect(context).toContain(
      "Local checkout: /tmp/exelyn-repos/exelyn__canvas__abc",
    );
    expect(context).toContain("- src/app.tsx");
    expect(context).toContain("- README.md");
  });

  it("caps the listed files and says the tree was truncated", () => {
    const paths = Array.from(
      { length: 350 },
      (_, index) => `src/file-${index}.ts`,
    );
    const context = buildRepoContext(repository, paths);

    expect(context).toContain("Tracked files (300 of 350):");
    expect(context).toContain("- src/file-299.ts");
    expect(context).not.toContain("- src/file-300.ts");
    expect(context).toContain("tree truncated");
  });

  it("keeps the block within the character budget", () => {
    const paths = Array.from(
      { length: 300 },
      (_, index) =>
        `directory/${"nested/".repeat(5)}file-${index}-${"x".repeat(60)}.ts`,
    );

    const context = buildRepoContext(repository, paths);

    expect(context.length).toBeLessThanOrEqual(12_010);
    expect(context.endsWith("…\n</GITHUB_REPOSITORY>")).toBe(true);
  });
});
