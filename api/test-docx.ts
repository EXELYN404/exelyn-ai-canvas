import { Document, Packer, Paragraph, HeadingLevel, TextRun } from "docx";

export default async function handler(req: any, res: any) {
  try {
    const children = [new Paragraph({ text: "Hello", heading: HeadingLevel.HEADING_1 })];
    const doc = new Document({ sections: [{ children }] });
    const buf = await Packer.toBuffer(doc);
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: true, size: (buf as any).length || 0 }));
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err?.message, stack: (err?.stack || "").slice(0, 500) }));
  }
}
