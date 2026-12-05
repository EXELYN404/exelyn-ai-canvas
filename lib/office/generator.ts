import ExcelJS from "exceljs";
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from "docx";

export interface ExcelSheet {
  sheetName: string;
  rows: unknown[][];
}

export interface WordSection {
  heading?: string;
  text?: string;
  bullets?: string[];
}

export async function buildExcelBuffer(
  fileName: string,
  sheets: ExcelSheet[],
): Promise<Buffer> {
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
    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4F46E5" },
    };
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

export async function buildWordBuffer(
  fileName: string,
  title: string,
  sections: WordSection[],
): Promise<Buffer> {
  const children: Paragraph[] = [];
  if (title) {
    children.push(
      new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
    );
  }
  for (const section of sections ?? []) {
    if (section.heading) {
      children.push(
        new Paragraph({ text: section.heading, heading: HeadingLevel.HEADING_2 }),
      );
    }
    if (section.text) {
      children.push(new Paragraph({ children: [new TextRun(section.text)] }));
    }
    if (section.bullets && section.bullets.length) {
      for (const b of section.bullets) {
        children.push(
          new Paragraph({ text: b, bullet: { level: 0 } }),
        );
      }
    }
  }
  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}
