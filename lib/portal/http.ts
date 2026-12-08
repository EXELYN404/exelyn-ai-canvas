import { parseMonthlyLimit } from "./core.js";

export function applyPortalCors(res: any): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET,POST,PATCH,DELETE,OPTIONS",
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "authorization,content-type,openai-beta",
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "x-exelyn-provider,x-exelyn-model,x-exelyn-quota-used,x-exelyn-quota-limit",
  );
}

export function portalJson(res: any, status: number, body: unknown): void {
  applyPortalCors(res);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export function openAiError(
  res: any,
  status: number,
  message: string,
  type = "invalid_request_error",
  code?: string,
): void {
  portalJson(res, status, {
    error: {
      message,
      type,
      ...(code ? { code } : {}),
    },
  });
}

export function readPortalBody(req: any): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (Buffer.isBuffer(req.body)) {
    try {
      return JSON.parse(req.body.toString("utf8")) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return req.body as Record<string, unknown>;
}

export function portalQuery(req: any, name: string): string {
  const direct = req?.query?.[name];
  if (typeof direct === "string" && direct) return direct;
  try {
    return (
      new URL(String(req?.url ?? ""), "http://localhost").searchParams.get(
        name,
      ) ?? ""
    );
  } catch {
    return "";
  }
}

export function portalMonthlyLimit(): number {
  return parseMonthlyLimit(process.env.PORTAL_MONTHLY_REQUEST_LIMIT);
}

export function currentPeriod(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
