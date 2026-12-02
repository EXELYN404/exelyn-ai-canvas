const SGR_RESET = "\x1b[39m";
// The escape byte is what the pattern exists to match.
// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*m/;

// 256-colour slots picked to sit next to the monochrome UI: greys for chrome,
// muted greens/reds/ambers for meaning, cyan for paths.
const INK = {
  hunk: 110,
  diffMeta: 244,
  added: 114,
  removed: 174,
  error: 174,
  warning: 179,
  success: 114,
  path: 110,
  url: 111,
  string: 108,
  number: 180,
  flag: 140,
  comment: 244,
} as const;

const ink = (slot: number, text: string) =>
  `\x1b[38;5;${slot}m${text}${SGR_RESET}`;

const DIFF_HEADER_RE = /^\s*(?:diff --git |index |@@ )/;
const DIFF_META_RE = /^(?:\+\+\+ |--- )/;
const ERROR_RE =
  /\b(?:ERROR|Error|error|FAILED|Failed|failed|FATAL|Traceback|Exception|exception|panicked)\b/;
const WARNING_RE = /\b(?:WARN|Warn|warn|WARNING|Warning|warning|deprecated)\b/;
const SUCCESS_RE =
  /\b(?:PASS|Pass|passed|Passed|SUCCESS|Success|success|done|Done|OK|✔|✓)\b/;
const COMMENT_RE = /^\s*(?:#|\/\/|--\s)/;

const TOKEN_RE = new RegExp(
  [
    "(?<url>https?://[^\\s)\"'`]+)",
    "(?<str>\"[^\"\\n]{1,200}\"|'[^'\\n]{1,200}')",
    "(?<flag>(?<=\\s)--?[A-Za-z][\\w-]*)",
    "(?<path>(?:[\\w.@~-]+/)+[\\w.@-]*(?:\\.[A-Za-z0-9]{1,6})?|[\\w-]+\\.(?:tsx?|jsx?|mjs|cjs|json|mdx?|py|css|scss|ya?ml|toml|sh|rs|go|java|rb|lock|txt|env))",
    "(?<num>\\b\\d+(?:\\.\\d+)?(?:ms|s|kB|KB|MB|GB|px|%)?\\b)",
  ].join("|"),
  "g",
);

function colorizeTokens(line: string): string {
  return line.replace(TOKEN_RE, (match, ...args) => {
    const groups = args.at(-1) as Record<string, string | undefined>;
    if (groups.url) return ink(INK.url, match);
    if (groups.str) return ink(INK.string, match);
    if (groups.flag) return ink(INK.flag, match);
    if (groups.path) return ink(INK.path, match);
    if (groups.num) return ink(INK.number, match);
    return match;
  });
}

function colorizeLine(line: string): string {
  if (!line || ANSI_RE.test(line)) return line;
  if (DIFF_HEADER_RE.test(line)) return ink(INK.hunk, line);
  if (DIFF_META_RE.test(line)) return ink(INK.diffMeta, line);
  if (line.startsWith("+")) return ink(INK.added, line);
  if (line.startsWith("-")) return ink(INK.removed, line);
  if (ERROR_RE.test(line)) return ink(INK.error, line);
  if (WARNING_RE.test(line)) return ink(INK.warning, line);
  if (SUCCESS_RE.test(line)) return ink(INK.success, line);
  if (COMMENT_RE.test(line)) return ink(INK.comment, line);
  return colorizeTokens(line);
}

/**
 * Paints agent terminal output. The stream is plain text (no ANSI from the
 * runtime), so meaning is inferred per line: diffs, diagnostics, comments,
 * then paths/URLs/flags/numbers token by token. Lines that already carry
 * colour are passed through untouched.
 */
export function colorizeTerminalOutput(text: string): string {
  if (!text) return text;
  return text.split("\n").map(colorizeLine).join("\n");
}
