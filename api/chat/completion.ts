/**
 * Direct, sandbox-free chat completion for the web/app Chat mode.
 *
 * The browser calls this same-origin route, so the LLM proxy key never reaches
 * the client. The route streams the upstream OpenAI-compatible SSE response
 * straight through, which makes the first token appear without waiting for a
 * conversation or agent runtime.
 */

import {
  isServerSupabaseConfigured,
  requireUser,
} from "../../lib/supabase/server.js";

export const config = { maxDuration: 30 };

const SYSTEM_PROMPT =
  "You are EXELYN AI, a friendly and fast assistant. Answer the user's message directly in chat with clear, concise prose. Use the user's language. Never mention OpenHands or any upstream product. Do not use tools, run commands, or edit files.";

type ChatRole = "system" | "user" | "assistant";
interface ChatMessage {
  role: ChatRole;
  content: string;
}

function json(res: any, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function envValue(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value) return value;
  }
  return "";
}

function parseBody(req: any): unknown {
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return req.body ?? null;
}

function normalizeMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value)) return null;
  const messages: ChatMessage[] = [];
  for (const item of value.slice(-40)) {
    if (!item || typeof item !== "object") continue;
    const message = item as { role?: unknown; content?: unknown };
    if (
      (message.role !== "user" &&
        message.role !== "assistant" &&
        message.role !== "system") ||
      typeof message.content !== "string"
    ) {
      continue;
    }
    const content = message.content.trim();
    if (!content) continue;
    messages.push({ role: message.role, content: content.slice(0, 12000) });
  }
  return messages.length > 0 ? messages : null;
}

function upstreamError(status: number, detail: string): string {
  if (status === 429) return "Terlalu banyak permintaan. Coba lagi sebentar.";
  if (status === 401 || status === 403) return "Kunci LLM tidak valid.";
  return detail ? `LLM ${status}: ${detail.slice(0, 200)}` : `LLM ${status}`;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    json(res, 405, { error: "Method not allowed" });
    return;
  }

  if (isServerSupabaseConfigured()) {
    const user = await requireUser(req);
    if (!user) {
      json(res, 401, { error: "Sesi tidak valid. Silakan masuk lagi." });
      return;
    }
  }

  const body = parseBody(req) as { messages?: unknown } | null;
  const messages = normalizeMessages(body?.messages);
  if (!messages) {
    json(res, 400, { error: "Pesan tidak valid." });
    return;
  }

  const base = envValue(
    "LLM_PROXY_BASE_URL",
    "EXELYN_LLM_PROXY_BASE_URL",
  ).replace(/\/+$/, "");
  const key = envValue("LLM_PROXY_KEY", "EXELYN_LLM_PROXY_KEY");
  if (!base || !key) {
    json(res, 503, { error: "LLM proxy belum dikonfigurasi." });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28_000);
  const abort = () => controller.abort();
  res.on?.("close", () => {
    if (!res.writableEnded) abort();
  });

  try {
    const upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: envValue("WEB_CHAT_MODEL", "LLM_MODEL") || "openai/exelyn-v2",
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        max_tokens: Number(envValue("WEB_CHAT_MAX_TOKENS") || "700"),
        temperature: 0.5,
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      json(res, upstream.status === 429 ? 429 : 502, {
        error: upstreamError(upstream.status, detail),
      });
      return;
    }

    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.includes("text/event-stream") || !upstream.body) {
      const data = (await upstream.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      } | null;
      const content = data?.choices?.[0]?.message?.content;
      json(res, 200, {
        content: typeof content === "string" ? content.trim() : "",
      });
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(decoder.decode(value, { stream: true }));
    }
    res.end();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (res.headersSent) {
      res.end();
    } else {
      json(res, 504, { error: `LLM timeout: ${message.slice(0, 160)}` });
    }
  } finally {
    clearTimeout(timer);
  }
}
