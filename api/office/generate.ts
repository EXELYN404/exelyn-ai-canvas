import ExcelJS from "exceljs";
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from "docx";

interface ExcelSheetInput {
  sheetName?: string;
  rows?: unknown[][];
}

interface WordSectionInput {
  heading?: string;
  text?: string;
  bullets?: string[];
}

interface GenerateBody {
  type?: "excel" | "word";
  fileName?: string;
  sheets?: ExcelSheetInput[];
  title?: string;
  sections?: WordSectionInput[];
}

function readBody(req: any): Promise<any> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk: any) => {
      data += chunk;
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

async function buildExcelBuffer(sheets: ExcelSheetInput[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "EXELYN AI";
  workbook.created = new Date();
  const sheetList = sheets && sheets.length ? sheets : [{ sheetName: "Sheet1", rows: [] }];
  for (const s of sheetList) {
    const sheet = workbook.addWorksheet(s.sheetName || "Sheet1");
    const rows = s.rows ?? [];
    for (const row of rows) {
      const excelRow = sheet.addRow(row ?? []);
      (row ?? []).forEach((cell, idx) => {
        if (typeof cell === "string" && cell.startsWith("=")) {
          excelRow.getCell(idx + 1).value = { formula: cell.slice(1) } as ExcelJS.CellValue;
        }
      });
    }
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
    header.alignment = { vertical: "middle", horizontal: "center" };
    sheet.columns.forEach((col) => {
      let max = 12;
      col.eachCell?.({ includeEmpty: false }, (cell) => {
        const len = cell.value ? String(cell.value).length : 0;
        if (len > max) max = Math.min(len + 2, 40);
      });
      col.width = max;
    });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function buildWordBuffer(title: string, sections: WordSectionInput[]): Promise<Buffer> {
  const children: Paragraph[] = [];
  if (title) {
    children.push(new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }));
  }
  for (const section of sections ?? []) {
    if (section.heading) {
      children.push(new Paragraph({ text: section.heading, heading: HeadingLevel.HEADING_2 }));
    }
    if (section.text) {
      children.push(new Paragraph({ children: [new TextRun(section.text)] }));
    }
    if (section.bullets && section.bullets.length) {
      for (const b of section.bullets) {
        children.push(new Paragraph({ text: b, bullet: { level: 0 } }));
      }
    }
  }
  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}

export default async function handler(req: any, res: any) {
  try {
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Method not allowed" }));
      return;
    }

    let body: GenerateBody;
    try {
      body = (await readBody(req)) as GenerateBody;
    } catch {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Invalid JSON" }));
      return;
    }

    const type = body.type === "word" ? "word" : "excel";
    const fileName = body.fileName?.trim() || (type === "word" ? "document.docx" : "workbook.xlsx");

    let buffer: Buffer;
    let contentType: string;
    let downloadName: string;

    if (type === "word") {
      buffer = await buildWordBuffer(body.title ?? "", body.sections ?? []);
      contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      downloadName = fileName.endsWith(".docx") ? fileName : `${fileName}.docx`;
    } else {
      const sheets = (body.sheets ?? []).map((s) => ({ sheetName: s.sheetName || "Sheet1", rows: s.rows ?? [] }));
      buffer = await buildExcelBuffer(sheets);
      contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      downloadName = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
    }

    const base64 = buffer.toString("base64");
    const base64url = base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const origin = `https://${req.headers.host}`;
    const params = new URLSearchParams({ data: base64url, name: downloadName, type: contentType });
    const finalUrl = `${origin}/api/office/download?${params.toString()}`;

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        downloadUrl: finalUrl,
        fileName: downloadName,
        size: buffer.length,
        rowCount:
          type === "excel"
            ? (body.sheets ?? []).reduce((acc, s) => acc + (s.rows?.length ?? 0), 0)
            : (body.sections ?? []).length,
        preview:
          type === "excel"
            ? (body.sheets ?? []).map((s) => ({ sheetName: s.sheetName || "Sheet1", rows: (s.rows ?? []).slice(0, 20) }))
            : { title: body.title ?? "", sections: body.sections ?? [] },
      }),
    );
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Internal error", message: err?.message || String(err) }));
  }
}
