import type {
  SandpackFiles,
  SandpackPredefinedTemplate,
} from "@codesandbox/sandpack-react";
import type { OHEvent } from "#/stores/use-event-store";
import { toFilesTabPath } from "#/utils/path-utils";

export type SandpackFileMap = Record<string, { code: string }>;

const FILE_OBSERVATION_KINDS = new Set([
  "FileEditorObservation",
  "StrReplaceEditorObservation",
  "PlanningFileEditorObservation",
]);

const BINARY_FILE_EXTENSION =
  /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|woff2?|ttf|otf|eot|mp[34]|wav|ogg|webm|mov|avi|pdf|zip|gz|tar|7z|rar|docx?|xlsx?|pptx?|sqlite|db|wasm|so|dylib|dll|exe)$/i;

const IGNORED_PATH_SEGMENTS = new Set([
  ".git",
  ".openhands",
  "node_modules",
  ".next",
  "dist",
  "build",
  ".venv",
  "__pycache__",
]);

const KNOWN_WORKSPACE_ROOTS = [
  "/workspace/project",
  "/vercel/sandbox",
  "/home/user",
  "/home/oai/share",
  "/app",
];

const MAX_SANDPACK_FILES = 250;
const MAX_FILE_BYTES = 300_000;

interface FileObservation {
  observation?: {
    kind?: string;
    path?: string;
    command?: string | null;
    new_content?: string | null;
  };
}

interface FileAction {
  action?: {
    kind?: string;
    path?: string;
    command?: string | null;
    file_text?: string | null;
  };
}

/** Workspace/VM path -> a leading-slash Sandpack path, or null to skip it. */
export function toSandpackPath(rawPath: string): string | null {
  let path = toFilesTabPath(rawPath).replace(/\\/g, "/").replace(/^\.\//, "");
  if (!path) return null;

  for (const root of KNOWN_WORKSPACE_ROOTS) {
    if (path === root) return null;
    if (path.startsWith(`${root}/`)) {
      path = path.slice(root.length + 1);
      break;
    }
  }

  path = path.replace(/^\/+/, "");
  if (!path || path.startsWith("..")) return null;
  if (path.split("/").some((segment) => IGNORED_PATH_SEGMENTS.has(segment))) {
    return null;
  }
  if (BINARY_FILE_EXTENSION.test(path)) return null;
  return `/${path}`;
}

function withFile(
  files: SandpackFileMap,
  rawPath: string,
  content: string,
): SandpackFileMap {
  const path = toSandpackPath(rawPath);
  if (!path) return files;
  if (content.length > MAX_FILE_BYTES) return files;
  if (!(path in files) && Object.keys(files).length >= MAX_SANDPACK_FILES) {
    return files;
  }
  return { ...files, [path]: { code: content } };
}

/**
 * Rebuild the latest version of every text file the agent wrote. Observations
 * are ordered by the event store, so a later edit wins over an earlier one.
 */
export function collectSandpackFiles(
  events: readonly OHEvent[],
): SandpackFileMap {
  let files: SandpackFileMap = {};

  for (const event of events) {
    const observation = (event as FileObservation).observation;
    if (
      observation &&
      typeof observation.kind === "string" &&
      FILE_OBSERVATION_KINDS.has(observation.kind) &&
      observation.command !== "view" &&
      typeof observation.path === "string" &&
      typeof observation.new_content === "string"
    ) {
      files = withFile(files, observation.path, observation.new_content);
      continue;
    }

    const action = (event as FileAction).action;
    if (
      action?.kind === "FileEditorAction" &&
      action.command === "create" &&
      typeof action.path === "string" &&
      typeof action.file_text === "string"
    ) {
      files = withFile(files, action.path, action.file_text);
    }
  }

  return files;
}

function parsePackageJson(files: SandpackFileMap): Record<string, unknown> {
  const packageFile = files["/package.json"];
  if (!packageFile) return {};
  try {
    const parsed: unknown = JSON.parse(packageFile.code);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function dependenciesOf(packageJson: Record<string, unknown>): string[] {
  const result: string[] = [];
  for (const key of ["dependencies", "devDependencies"]) {
    const value = packageJson[key];
    if (value && typeof value === "object") {
      result.push(...Object.keys(value));
    }
  }
  return result;
}

function hasFile(files: SandpackFileMap, suffix: string): boolean {
  return Object.keys(files).some((path) => path.endsWith(suffix));
}

/**
 * Pick the Sandpack runtime that can actually execute the generated project.
 * A package manifest wins over file sniffing; a bare index.html stays static.
 */
export function chooseSandpackTemplate(
  files: SandpackFileMap,
): SandpackPredefinedTemplate {
  if (Object.keys(files).length === 0) return "static";

  const dependencies = dependenciesOf(parsePackageJson(files));
  const has = (name: string) => dependencies.includes(name);
  const hasTs =
    hasFile(files, ".tsx") ||
    hasFile(files, ".ts") ||
    "/tsconfig.json" in files;
  const hasVite = has("vite") || hasFile(files, "vite.config.ts");

  if (has("next")) return "nextjs";
  if (has("astro")) return "astro";
  if (has("@angular/core")) return "angular";
  if (has("vue")) {
    if (hasVite) return hasTs ? "vite-vue-ts" : "vite-vue";
    return hasTs ? "vue-ts" : "vue";
  }
  if (has("svelte")) {
    return hasVite ? (hasTs ? "vite-svelte-ts" : "vite-svelte") : "svelte";
  }
  if (has("react") || has("react-dom")) {
    if (hasVite) return hasTs ? "vite-react-ts" : "vite-react";
    return hasTs ? "react-ts" : "react";
  }
  if (has("preact")) return hasTs ? "vite-preact-ts" : "vite-preact";
  if (hasVite) return hasTs ? "vanilla-ts" : "vite";

  if (hasFile(files, ".tsx")) return "vite-react-ts";
  if (hasFile(files, ".jsx")) return "vite-react";
  if (hasFile(files, ".vue")) return hasTs ? "vite-vue-ts" : "vite-vue";
  if (hasFile(files, ".svelte")) {
    return hasTs ? "vite-svelte-ts" : "vite-svelte";
  }
  if (hasFile(files, ".ts")) return "vanilla-ts";
  return "static";
}

export const SANDPACK_STARTER_FILES: SandpackFiles = {
  "/index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>EXELYN AI — Sandpack Local</title>
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <main class="card">
      <span class="eyebrow">SANDPACK LOCAL</span>
      <h1>Your preview lives here.</h1>
      <p>
        Ask EXELYN AI to build something. Files written by the agent appear in
        this preview automatically — no server, no cold starts.
      </p>
      <div class="pills">
        <span>Browser-only</span>
        <span>Instant reload</span>
        <span>Unlimited</span>
      </div>
    </main>
    <script src="/script.js"></script>
  </body>
</html>`,
  "/styles.css": `:root {
  color-scheme: dark;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
* { box-sizing: border-box; }
body {
  min-height: 100vh;
  margin: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  background:
    radial-gradient(circle at 20% 0%, rgba(94, 234, 212, 0.16), transparent 40%),
    radial-gradient(circle at 80% 100%, rgba(129, 140, 248, 0.18), transparent 45%),
    #08090d;
  color: #f4f4f5;
}
.card {
  width: min(620px, 100%);
  padding: clamp(28px, 7vw, 56px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 28px;
  background: rgba(18, 20, 27, 0.72);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(18px);
}
.eyebrow {
  display: inline-block;
  padding: 6px 10px;
  border: 1px solid rgba(94, 234, 212, 0.28);
  border-radius: 999px;
  color: #5eead4;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
h1 {
  margin: 22px 0 12px;
  font-size: clamp(34px, 6vw, 58px);
  line-height: 0.98;
  letter-spacing: -0.045em;
}
p { max-width: 46ch; margin: 0; color: #a1a1aa; line-height: 1.65; }
.pills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 28px; }
.pills span {
  padding: 7px 11px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  color: #d4d4d8;
  font-size: 12px;
}`,
  "/script.js": `document.querySelector(".card")?.animate(
  [
    { opacity: 0, transform: "translateY(12px) scale(0.98)" },
    { opacity: 1, transform: "translateY(0) scale(1)" },
  ],
  { duration: 500, easing: "cubic-bezier(.2,.8,.2,1)" },
);`,
};
