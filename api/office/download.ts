export default async function handler(req: any, res: any) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  const url = new URL(req.url, `https://${req.headers.host}`);
  const params = url.searchParams;
  const data = params.get("data");
  const name = params.get("name") || "file.bin";
  const type =
    params.get("type") ||
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (!data) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Missing data" }));
    return;
  }

  let b64 = data.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  let buffer: Buffer;
  try {
    buffer = Buffer.from(b64, "base64");
  } catch {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Invalid data" }));
    return;
  }

  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, "_");

  res.statusCode = 200;
  res.setHeader("Content-Type", type);
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  res.setHeader("Content-Length", String(buffer.length));
  res.setHeader("Cache-Control", "no-store");
  res.end(buffer);
}
