import { describe, expect, it } from "vitest";
import type { OHEvent } from "#/stores/use-event-store";
import {
  chooseSandpackTemplate,
  collectSandpackFiles,
  toSandpackPath,
} from "#/utils/sandpack-files";

function observation(
  path: string,
  newContent: string,
  command = "create",
): OHEvent {
  return {
    id: `${path}-${command}`,
    timestamp: "2026-01-01T00:00:00.000Z",
    source: "environment",
    observation: {
      kind: "FileEditorObservation",
      command,
      path,
      new_content: newContent,
    },
  } as unknown as OHEvent;
}

describe("toSandpackPath", () => {
  it("turns VM and workspace paths into root-relative Sandpack paths", () => {
    expect(toSandpackPath("/workspace/project/src/App.tsx")).toBe(
      "/src/App.tsx",
    );
    expect(toSandpackPath("/vercel/sandbox/index.html")).toBe("/index.html");
    expect(toSandpackPath("src/styles.css")).toBe("/src/styles.css");
  });

  it("skips dependency, cache, and binary files", () => {
    expect(
      toSandpackPath("/workspace/project/node_modules/react/index.js"),
    ).toBe(null);
    expect(toSandpackPath("/workspace/project/public/logo.png")).toBe(null);
  });
});

describe("collectSandpackFiles", () => {
  it("keeps the latest agent-written content for each file", () => {
    const files = collectSandpackFiles([
      observation("/workspace/project/index.html", "<h1>One</h1>"),
      observation(
        "/workspace/project/index.html",
        "<h1>Two</h1>",
        "str_replace",
      ),
      observation("/workspace/project/styles.css", "body { color: red; }"),
    ]);

    expect(files).toEqual({
      "/index.html": { code: "<h1>Two</h1>" },
      "/styles.css": { code: "body { color: red; }" },
    });
  });

  it("ignores read-only view observations", () => {
    const files = collectSandpackFiles([
      observation("/workspace/project/index.html", "<h1>One</h1>", "view"),
    ]);

    expect(files).toEqual({});
  });
});

describe("chooseSandpackTemplate", () => {
  it("uses the Vite React runtime for a generated React project", () => {
    const files = {
      "/package.json": {
        code: JSON.stringify({
          dependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
          devDependencies: { vite: "^7.0.0", typescript: "^5.0.0" },
        }),
      },
      "/src/App.tsx": {
        code: "export default function App() { return null; }",
      },
      "/index.html": { code: '<div id="root"></div>' },
    };

    expect(chooseSandpackTemplate(files)).toBe("vite-react-ts");
  });

  it("keeps a plain static site static", () => {
    expect(
      chooseSandpackTemplate({
        "/index.html": { code: "<h1>Hello</h1>" },
        "/styles.css": { code: "h1 { color: red; }" },
      }),
    ).toBe("static");
  });
});
