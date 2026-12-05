import { buildExcelBuffer, buildWordBuffer } from "../../lib/office/generator";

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
    const fileName =
      body.fileName?.trim() || (type === "word" ? "document.docx" : "workbook.xlsx");

    let buffer: Buffer;
    let contentType: string;
    let downloadName: string;

    if (type === "word") {
      buffer = await buildWordBuffer(fileName, body.title ?? "", body.sections ?? []);
      contentType =
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      downloadName = fileName.endsWith(".docx") ? fileName : `${fileName}.docx`;
    } else {
      const sheets = (body.sheets ?? []).map((s) => ({
        sheetName: s.sheetName || "Sheet1",
        rows: s.rows ?? [],
      }));
      buffer = await buildExcelBuffer(fileName, sheets);
      contentType =
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      downloadName = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
    }

    const base64 = buffer.toString("base64");
    const base64url = base64
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const origin = `https://${req.headers.host}`;
    const params = new URLSearchParams({
      data: base64url,
      name: downloadName,
      type: contentType,
    });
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
            ? (body.sheets ?? []).reduce(
                (acc, s) => acc + (s.rows?.length ?? 0),
                0,
              )
            : (body.sections ?? []).length,
        preview:
          type === "excel"
            ? (body.sheets ?? []).map((s) => ({
                sheetName: s.sheetName || "Sheet1",
                rows: (s.rows ?? []).slice(0, 20),
              }))
            : { title: body.title ?? "", sections: body.sections ?? [] },
      }),
    );
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: "Internal error",
        message: err?.message || String(err),
        stack: (err?.stack || "").slice(0, 1000),
      }),
    );
  }
}
