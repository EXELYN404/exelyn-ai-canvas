import ExcelJS from "exceljs";

export default async function handler(req: any, res: any) {
  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sheet1");
    ws.addRow(["Name", "Age"]);
    ws.addRow(["Alice", 30]);
    const buf = await wb.xlsx.writeBuffer();
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: true, size: (buf as any).length || 0 }));
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err?.message, stack: (err?.stack || "").slice(0, 500) }));
  }
}
