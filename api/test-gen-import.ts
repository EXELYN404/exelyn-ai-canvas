import { buildExcelBuffer } from "./office/generator";

export default async function handler(req: any, res: any) {
  try {
    const buf = await buildExcelBuffer("t.xlsx", [{ sheetName: "S1", rows: [["a", 1]] }]);
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: true, size: (buf as any).length || 0 }));
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err?.message, stack: (err?.stack || "").slice(0, 500) }));
  }
}
