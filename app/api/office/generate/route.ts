import { buildExcelBuffer, buildWordBuffer } from "lib/office/generator";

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

const supabaseUrl = (): string =>
  (process.env.NEXT_PUBLIC_SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    "").replace(/\/$/, "");

const serviceRoleKey = (): string => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

async function uploadToSupabaseStorage(
  path: string,
  buffer: Buffer,
  contentType: string,
): Promise<string | null> {
  const url = supabaseUrl();
  const key = serviceRoleKey();
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/storage/v1/object/generated-docs/${path}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": contentType,
        "x-upsert": "true",
      },
      body: buffer as unknown as BodyInit,
    });
    if (!res.ok) return null;
    return `${url}/storage/v1/object/public/generated-docs/${path}`;
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: GenerateBody;
  try {
    body = (await request.json()) as GenerateBody;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const type = body.type === "word" ? "word" : "excel";
  const fileName =
    body.fileName?.trim() ||
    (type === "word" ? "document.docx" : "workbook.xlsx");

  let buffer: Buffer;
  let contentType: string;
  let downloadName: string;

  if (type === "word") {
    buffer = await buildWordBuffer(
      fileName,
      body.title ?? "",
      body.sections ?? [],
    );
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

  const safeName = downloadName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${Date.now()}-${safeName}`;
  const downloadUrl = await uploadToSupabaseStorage(
    storagePath,
    buffer,
    contentType,
  );

  const finalUrl =
    downloadUrl ??
    `data:${contentType};base64,${buffer.toString("base64")}`;

  return new Response(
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
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}
