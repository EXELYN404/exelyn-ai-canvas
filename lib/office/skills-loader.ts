import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SKILL_ROOTS = [
  join(process.cwd(), "skills", "office-generator"),
  join(process.cwd(), "repo", "skills", "office-generator"),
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

export function loadOfficeSkillsPrompt(): string {
  const skill = readSkill("SKILL.md");
  const excel = readSkill("excel-architect.md");
  const docx = readSkill("doc-drafter.md");

  const parts = [
    "You are EXELYN AI with Direct Office Document Generator enabled.",
    "When the user asks for a spreadsheet, financial report, data table, proposal, official letter, or structured document, call generate_excel_file or generate_word_doc immediately — no external login or API key required.",
    "",
    "## Office generator rules",
    skill ? extractHeadingsAndRules(skill).slice(0, 4000) : "- Generate real .xlsx/.docx files and return download URLs.",
    "",
    "## Excel (xlsx) standards",
    excel ? extractHeadingsAndRules(excel).slice(0, 4000) : "- Use English Excel formulas (=SUM, =AVERAGE, =IF, =COUNTA), numeric types, styled headers, auto-width columns.",
    "",
    "## Word (docx) standards",
    docx ? extractHeadingsAndRules(docx).slice(0, 4000) : "- Use structured headings, paragraphs, and bullet points.",
  ];
  return parts.join("\n");
}
