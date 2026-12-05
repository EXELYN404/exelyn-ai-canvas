// Loads M365 agent skill instructions and converts them into a system-prompt
// snippet that can be injected into the EXELYN AI agent when a user is linked
// to Microsoft 365. Runs server-side only.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SKILL_ROOTS = [
  join(process.cwd(), "skills", "microsoft-365"),
  join(process.cwd(), "repo", "skills", "microsoft-365"),
];

function readSkill(relativePath: string): string {
  for (const root of SKILL_ROOTS) {
    const full = join(root, relativePath);
    if (existsSync(full)) {
      try {
        return readFileSync(full, "utf8");
      } catch {
        // ignore
      }
    }
  }
  return "";
}

function extractHeadingsAndRules(markdown: string): string {
  // Keep headings and bullet rules, drop large code blocks.
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let inCode = false;
  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (/^#{1,3}\s/.test(line) || /^[-*]\s/.test(line)) {
      out.push(line);
    }
  }
  return out.join("\n");
}

export function loadM365SkillsPrompt(): string {
  const xlsx = readSkill("xlsx/SKILL.md");
  const docx = readSkill("docx/SKILL.md");
  const msgraph = readSkill("msgraph-sdk/SKILL.md");

  const parts = [
    "You are EXELYN AI with Microsoft 365 integration enabled.",
    "Follow these rules when creating or editing Office documents:",
    "",
    "## Excel (xlsx) rules",
    xlsx ? extractHeadingsAndRules(xlsx).slice(0, 4000) : "- Use formulas starting with = for computed cells.",
    "",
    "## Word (docx) rules",
    docx ? extractHeadingsAndRules(docx).slice(0, 4000) : "- Use structured headings and sections.",
    "",
    "## Microsoft Graph workflow rules",
    msgraph ? extractHeadingsAndRules(msgraph).slice(0, 4000) : "- Prefer Graph API endpoints; refresh tokens automatically.",
    "",
    "Proactively offer to create Excel/Word files in the user's OneDrive EXELYN_Workspace folder, send emails, and create calendar events when relevant.",
  ];
  return parts.join("\n");
}
