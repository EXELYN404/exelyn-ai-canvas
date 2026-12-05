export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const params = url.searchParams;
  const data = params.get("data");
  const name = params.get("name") || "file.bin";
  const type =
    params.get("type") ||
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (!data) {
    return new Response(JSON.stringify({ error: "Missing data" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let b64 = data.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  let buffer: Buffer;
  try {
    buffer = Buffer.from(b64, "base64");
  } catch {
    return new Response(JSON.stringify({ error: "Invalid data" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, "_");

  return new Response(buffer as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "no-store",
    },
  });
}
