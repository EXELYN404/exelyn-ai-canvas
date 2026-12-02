import type { ExelynGithubRepoSelection } from "./github-api";

const MAX_PATHS = 300;
const MAX_CHARS = 12_000;

/**
 * The system-prompt block that tells the agent which repository backs this
 * conversation. The checkout is local, so the agent reads real files instead
 * of guessing from the tree; the tree is orientation only.
 */
export function buildRepoContext(
  selection: ExelynGithubRepoSelection,
  paths: string[],
): string {
  const listed = paths.slice(0, MAX_PATHS);
  const lines = [
    "<GITHUB_REPOSITORY>",
    `Repository: ${selection.fullName}`,
    `Branch: ${selection.branch}`,
    selection.workingDir
      ? `Local checkout: ${selection.workingDir}`
      : "The repository checkout is available on the local filesystem.",
    "Read the actual files with the file tools and run commands with the terminal to inspect or change this repository.",
  ];
  if (listed.length > 0) {
    lines.push(
      `Tracked files (${listed.length} of ${paths.length}):`,
      ...listed.map((path) => `- ${path}`),
    );
    if (paths.length > listed.length) {
      lines.push("… (tree truncated)");
    }
  }
  lines.push("</GITHUB_REPOSITORY>");
  const text = lines.join("\n");
  if (text.length <= MAX_CHARS) return text;
  const closing = "\n…\n</GITHUB_REPOSITORY>";
  return `${text.slice(0, MAX_CHARS - closing.length)}${closing}`;
}
