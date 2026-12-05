import { Client } from "@microsoft/microsoft-graph-client";
import * as ExcelJS from "exceljs";
import { Document, Packer, Paragraph, HeadingLevel } from "docx";
import { getValidM365Token } from "./auth";

async function graphClient(userId: string): Promise<Client> {
  const token = await getValidM365Token(userId);
  return Client.init({
    authProvider: (done) => done(null, token),
  });
}

async function ensureWorkspaceFolder(userId: string): Promise<void> {
  const client = await graphClient(userId);
  try {
    await client.api("/me/drive/root/children").post({
      name: "EXELYN_Workspace",
      folder: {},
      "@microsoft.graph.conflictBehavior": "fail",
    });
  } catch {
    // Folder likely already exists.
  }
}

async function uploadToOneDrive(
  userId: string,
  fileName: string,
  content: Buffer | Uint8Array,
  contentType: string,
): Promise<{ id: string; webUrl: string }> {
  await ensureWorkspaceFolder(userId);
  const client = await graphClient(userId);
  const res = await client
    .api(`/me/drive/root:/EXELYN_Workspace/${encodeURIComponent(fileName)}:/content`)
    .header("Content-Type", contentType)
    .put(content);
  return { id: res.id, webUrl: res.webUrl };
}

export interface ExcelRow {
  // Each cell may be a primitive value or a formula string starting with "=".
  [key: string]: unknown;
}

export async function createExcelFile(
  userId: string,
  fileName: string,
  sheetName: string,
  rows: unknown[][],
): Promise<{ webUrl: string; itemId: string }> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName || "Sheet1");
  for (const row of rows ?? []) {
    const excelRow = sheet.addRow(row);
    // Allow formula strings.
    row.forEach((cell, idx) => {
      if (typeof cell === "string" && cell.startsWith("=")) {
        excelRow.getCell(idx + 1).value = { formula: cell.slice(1) } as any;
      }
    });
  }
  const buffer = (await workbook.xlsx.writeBuffer()) as ArrayBuffer;
  const { id, webUrl } = await uploadToOneDrive(
    userId,
    fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`,
    Buffer.from(buffer),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  return { webUrl, itemId: id };
}

export async function updateExcelRange(
  userId: string,
  itemId: string,
  sheetName: string,
  range: string,
  values: unknown[][],
): Promise<void> {
  const client = await graphClient(userId);
  await client
    .api(
      `/me/drive/items/${itemId}/workbook/worksheets/${encodeURIComponent(
        sheetName,
      )}/range(address='${range}')`,
    )
    .patch({ values });
}

export interface WordSection {
  heading?: string;
  text?: string;
}

export async function createWordDoc(
  userId: string,
  fileName: string,
  title: string,
  sections: WordSection[],
): Promise<{ webUrl: string; itemId: string }> {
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
      children.push(new Paragraph({ text: section.text }));
    }
  }
  const doc = new Document({ sections: [{ children }] });
  const buffer = await Packer.toBuffer(doc);
  const { id, webUrl } = await uploadToOneDrive(
    userId,
    fileName.endsWith(".docx") ? fileName : `${fileName}.docx`,
    buffer,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  return { webUrl, itemId: id };
}

export async function searchDriveFiles(
  userId: string,
  query: string,
): Promise<unknown[]> {
  const client = await graphClient(userId);
  const res = await client.api(`/me/drive/root/search(q='${query}')`).get();
  return res?.value ?? [];
}

export async function sendOutlookEmail(
  userId: string,
  to: string,
  subject: string,
  body: string,
): Promise<void> {
  const client = await graphClient(userId);
  await client.api("/me/sendMail").post({
    message: {
      subject,
      body: { contentType: "HTML", content: body },
      toRecipients: [{ emailAddress: { address: to } }],
    },
    saveToSentItems: true,
  });
}

export async function createCalendarEvent(
  userId: string,
  subject: string,
  startTime: string,
  endTime: string,
): Promise<void> {
  const client = await graphClient(userId);
  await client.api("/me/events").post({
    subject,
    start: { dateTime: startTime, timeZone: "UTC" },
    end: { dateTime: endTime, timeZone: "UTC" },
  });
}
