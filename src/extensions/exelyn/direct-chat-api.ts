import { getAccessToken } from "./supabase-auth";

export interface DirectChatTurn {
  role: "user" | "assistant";
  content: string;
}

interface StreamDelta {
  choices?: Array<{
    delta?: { content?: unknown };
    message?: { content?: unknown };
  }>;
}

function deltaText(payload: StreamDelta): string {
  const choice = payload.choices?.[0];
  const content = choice?.delta?.content ?? choice?.message?.content;
  return typeof content === "string" ? content : "";
}

async function errorFromResponse(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  try {
    const parsed = JSON.parse(text) as { error?: unknown };
    if (typeof parsed.error === "string") return parsed.error;
  } catch {
    // Fall through to the raw body.
  }
  return text.slice(0, 200) || `HTTP ${response.status}`;
}

/**
 * Streams a direct completion from `/api/chat/completion`. The API route keeps
 * the LLM proxy key server-side; this function only needs the user session.
 */
export async function streamDirectChat(
  messages: DirectChatTurn[],
  onDelta: (text: string) => void,
  signal: AbortSignal,
): Promise<string> {
  const token = await getAccessToken();
  // This is Canvas's own same-origin LLM bridge, not an Agent Server endpoint.
  // eslint-disable-next-line local/no-direct-agent-server-fetch
  const response = await fetch("/api/chat/completion", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ messages }),
    signal,
  });

  if (!response.ok) {
    throw new Error(await errorFromResponse(response));
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const data = (await response.json()) as {
      content?: unknown;
      error?: unknown;
    };
    if (typeof data.error === "string") throw new Error(data.error);
    const content = typeof data.content === "string" ? data.content : "";
    if (content) onDelta(content);
    return content;
  }

  if (!response.body) throw new Error("Respons chat kosong.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";

  const consumeLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const data = trimmed.slice("data:".length).trim();
    if (!data || data === "[DONE]") return;
    try {
      const text = deltaText(JSON.parse(data) as StreamDelta);
      if (text) {
        content += text;
        onDelta(text);
      }
    } catch {
      // A keepalive or partial vendor frame; the next chunk completes it.
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) consumeLine(line);
  }
  buffer += decoder.decode();
  if (buffer) consumeLine(buffer);

  return content;
}
