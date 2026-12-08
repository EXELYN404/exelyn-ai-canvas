/**
 * Shared Telegram bridge logic for EXELYN AI.
 *
 * This module is deliberately dependency-free and runtime-neutral: the
 * long-polling Node bot and the Cloudflare Worker webhook both import it.
 * It talks to the agent-server REST contract that the Canvas already uses:
 *   POST /api/conversations
 *   POST /api/conversations/{id}/events
 *   GET  /api/conversations/{id}
 *   GET  /api/conversations/{id}/agent_final_response
 */

export const TELEGRAM_CHAT_TAG = "telegramchat";
export const TERMINAL_STATUSES = ["finished", "error", "stuck", "stopped"];
const TERMINAL = new Set(TERMINAL_STATUSES);
const DEFAULT_WORKING_DIR = "/workspace/project";

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isTerminal(status) {
  return TERMINAL.has(String(status || "").toLowerCase());
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Convert the agent's Markdown-ish reply to the small HTML subset Telegram
 * accepts. Fenced blocks become <pre>, inline code <code>, **bold** <b>.
 */
export function markdownToTelegramHtml(source) {
  const codeBlocks = [];
  let text = String(source || "").replace(/\r\n/g, "\n");
  text = text.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, (_match, code) => {
    codeBlocks.push(String(code).replace(/\n$/, ""));
    return `\u0000CB${codeBlocks.length - 1}\u0000`;
  });

  let html = escapeHtml(text);
  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
  html = html.replace(
    /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2">$1</a>',
  );
  html = html.replace(/^\s*#{1,6}\s+(.+)$/gm, "<b>$1</b>");
  html = html.replace(/\u0000CB(\d+)\u0000/g, (_match, index) => {
    return `<pre>${escapeHtml(codeBlocks[Number(index)])}</pre>`;
  });
  return html;
}

/**
 * Split a reply into Telegram-sized chunks. A boundary inside a fenced code
 * block closes the fence and reopens it in the next chunk so each message is
 * valid on its own.
 */
export function chunkMarkdown(source, max = 3800) {
  const limit = Math.max(256, Number(max) || 3800);
  const lines = String(source || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const chunks = [];
  let buffer = "";
  let inFence = false;

  const flush = () => {
    const trimmed = buffer.replace(/^\n+|\n+$/g, "");
    if (trimmed) chunks.push(trimmed);
    buffer = "";
  };

  for (const line of lines) {
    const isFence = /^\s*```/.test(line);
    const next = buffer ? `${buffer}\n${line}` : line;

    if (next.length > limit) {
      if (inFence) {
        buffer += "\n```";
        flush();
        buffer = "```";
      } else {
        flush();
      }
      let rest = line;
      while (rest.length > limit) {
        const room = Math.max(1, limit - buffer.length - 1);
        buffer = buffer
          ? `${buffer}\n${rest.slice(0, room)}`
          : rest.slice(0, room);
        if (inFence) buffer += "\n```";
        flush();
        if (inFence) buffer = "```";
        rest = rest.slice(room);
      }
      buffer = buffer ? `${buffer}\n${rest}` : rest;
    } else {
      buffer = next;
    }

    if (isFence) inFence = !inFence;
  }

  flush();
  return chunks.length > 0 ? chunks : [""];
}

export function parseCommand(text) {
  const match = /^\/([a-zA-Z0-9_]+)(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/.exec(
    String(text || "").trim(),
  );
  if (!match) return null;
  return {
    command: match[1].toLowerCase(),
    args: (match[2] || "").trim(),
  };
}

const EXPLAIN_QUESTION =
  /^(?:tolong\s+)?(?:apa|apakah|bagaimana|gimana|kenapa|mengapa|jelaskan|ceritakan|siapa|kapan|di ?mana|berapa|what|who|why|how|when|where)\b/i;
const DIRECT_ACTION =
  /^(?:tolong\s+|coba\s+|please\s+|bisa\s+tolong\s+|bisakah\s+)?(?:buat|bikin|tambah|ubah|edit|hapus|perbaiki|fix|debug|jalankan|run|install|deploy|commit|push|pull|clone|refactor|implement|migrasi|tulis|baca|buka|cari|analisa|review|cek|periksa|download|upload|generate|build|compile|setup|konfigurasi)\b/i;
const AGENT_ACTION =
  /\b(?:buat(?:kan)?|bikin(?:kan)?|tambah(?:kan)?|ubah|edit|hapus|perbaiki|fix|debug|uji|test|jalankan|run|install|pasang|deploy|commit|push|pull|clone|refactor|implement(?:asi)?|migrasi|migration|tulis|baca|buka|cari|analisa|analisis|review|cek|periksa|download|upload|generate|build|compile|setup|konfigurasi|configure|scrape|crawl|render|optimize|optimasi)\b/i;
const AGENT_OBJECT =
  /\b(?:file|folder|direktori|repo(?:sitory)?|kode|code|script|skrip|terminal|shell|bash|workspace|sandbox|browser|halaman|website|web|aplikasi|app|api|database|sql|excel|xlsx|docx|pdf|office|github|git|npm|pip|python|node|docker|error|bug|stack ?trace|test|unit test|playwright|screenshot|gambar|image|video|audio|telegram|webhook|pr|pull request|branch|commit|server|backend|frontend|css|html|typescript|javascript|react|next|vite|deploy|domain|hosting)\b/i;
const FILE_PATH =
  /(?:^|\s)(?!(?:https?:\/\/|www\.))(?:\.{0,2}\/|[\w.-]+\/)[\w./-]+|\b[\w-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|json|md|css|html|yml|yaml|sql|sh|env|toml|xml)\b/i;
const STACK_TRACE =
  /\b(?:TypeError|ReferenceError|SyntaxError|RangeError|Error:|Traceback|at\s+\S+\s*\()/;

/**
 * Decide whether a Telegram message needs the sandbox agent or can be answered
 * by a direct chat completion. This is intentionally conservative: a wrong
 * "chat" answer is cheap and fast, while a wrong "agent" answer pays a cold
 * sandbox start. Users can force either side with /agent and /chat.
 */
export function wantsAgent(text) {
  const source = String(text || "").trim();
  if (!source) return false;
  if (EXPLAIN_QUESTION.test(source) && !DIRECT_ACTION.test(source)) {
    return false;
  }
  if (source.startsWith("```") || /`[^`\n]+`/.test(source)) return true;
  if (FILE_PATH.test(source)) return true;
  if (STACK_TRACE.test(source)) return true;
  if (!AGENT_ACTION.test(source)) return false;
  return AGENT_OBJECT.test(source);
}

export function isAllowedChat(chatId, allowed) {
  if (!allowed || allowed.length === 0) return false;
  const id = String(chatId);
  return allowed.map((entry) => String(entry).trim()).includes(id);
}

function normalizeBaseUrl(value) {
  const raw = String(value || "")
    .trim()
    .replace(/\/+$/, "");
  if (!raw) return "";
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

function errorText(payload, status) {
  if (payload && typeof payload === "object") {
    if (typeof payload.detail === "string") return payload.detail;
    if (payload.detail && typeof payload.detail === "object") {
      return payload.detail.message || JSON.stringify(payload.detail);
    }
    if (typeof payload.error === "string") return payload.error;
    if (typeof payload.message === "string") return payload.message;
  }
  if (typeof payload === "string" && payload.trim())
    return payload.slice(0, 400);
  return `Permintaan gagal (${status})`;
}

/**
 * Thin REST client for one agent-server (or the control-plane Worker that
 * proxies it). Conversations created here are tagged with the Telegram chat id
 * so a restarted bot can find them again without a database.
 */
export class AgentApi {
  constructor({
    baseUrl,
    apiKey,
    workingDir,
    profileName = "default",
    fetchImpl = fetch,
  }) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.apiKey = apiKey || "";
    this.workingDir = workingDir || DEFAULT_WORKING_DIR;
    this.profileName = profileName || "default";
    this.fetchImpl = fetchImpl;
    this.conversations = new Map();
    this.profileId = undefined;
    if (!this.baseUrl) throw new Error("EXELYN backend URL is required");
  }

  async request(path, { method = "GET", body, timeoutMs = 120000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = {};
      if (this.apiKey) headers["x-session-api-key"] = this.apiKey;
      if (body !== undefined) headers["content-type"] = "application/json";

      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await response.text();
      let payload = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = text;
        }
      }
      if (!response.ok) throw new Error(errorText(payload, response.status));
      return payload;
    } finally {
      clearTimeout(timer);
    }
  }

  async agentProfileId() {
    if (this.profileId !== undefined) return this.profileId;

    let list = await this.request("/api/agent-profiles", {
      timeoutMs: 30000,
    }).catch(() => null);
    let profiles = list && Array.isArray(list.profiles) ? list.profiles : [];
    let profile =
      profiles.find((entry) => entry && entry.name === this.profileName) ||
      profiles.find((entry) => entry && entry.name === "default") ||
      profiles[0] ||
      null;

    if (!profile) {
      await this.request("/api/agent-profiles/default", {
        method: "POST",
        body: { agent_kind: "openhands", llm_profile_ref: "default" },
        timeoutMs: 30000,
      }).catch(() => null);
      list = await this.request("/api/agent-profiles", {
        timeoutMs: 30000,
      }).catch(() => null);
      profiles = list && Array.isArray(list.profiles) ? list.profiles : [];
      profile = profiles[0] || null;
    }

    this.profileId = profile && profile.id ? profile.id : null;
    return this.profileId;
  }

  async findConversation(chatId) {
    const page = await this.request(
      "/api/conversations/search?limit=100&sort_order=UPDATED_AT_DESC",
      { timeoutMs: 30000 },
    );
    const items = page && Array.isArray(page.items) ? page.items : [];
    const tag = String(chatId);
    return (
      items.find(
        (item) => item && item.tags && item.tags[TELEGRAM_CHAT_TAG] === tag,
      ) || null
    );
  }

  async createConversation(chatId) {
    const profileId = await this.agentProfileId();
    const body = {
      workspace: { kind: "LocalWorkspace", working_dir: this.workingDir },
      confirmation_policy: { kind: "NeverConfirm" },
      max_iterations: 100,
      stuck_detection: true,
      autotitle: true,
      worktree: false,
      tags: { [TELEGRAM_CHAT_TAG]: String(chatId) },
    };
    if (profileId) body.agent_profile_id = profileId;

    const info = await this.request("/api/conversations", {
      method: "POST",
      body,
      timeoutMs: 180000,
    });
    if (!info || !info.id)
      throw new Error("Agent server tidak mengembalikan id percakapan");
    this.conversations.set(String(chatId), info.id);
    return info;
  }

  async ensureConversation(chatId) {
    const cached = this.conversations.get(String(chatId));
    if (cached) return { id: cached };

    const existing = await this.findConversation(chatId).catch(() => null);
    if (existing && existing.id) {
      this.conversations.set(String(chatId), existing.id);
      return existing;
    }
    return this.createConversation(chatId);
  }

  forget(chatId) {
    this.conversations.delete(String(chatId));
  }

  async sendMessage(conversationId, text) {
    await this.request(
      `/api/conversations/${encodeURIComponent(conversationId)}/events`,
      {
        method: "POST",
        body: {
          role: "user",
          content: [{ type: "text", text: String(text) }],
          run: true,
        },
        timeoutMs: 180000,
      },
    );
  }

  async getConversation(conversationId) {
    return this.request(
      `/api/conversations/${encodeURIComponent(conversationId)}`,
      { timeoutMs: 30000 },
    );
  }

  async finalResponse(conversationId) {
    const payload = await this.request(
      `/api/conversations/${encodeURIComponent(conversationId)}/agent_final_response`,
      { timeoutMs: 30000 },
    );
    if (typeof payload === "string") return payload;
    if (payload && typeof payload.response === "string")
      return payload.response;
    if (payload && typeof payload.content === "string") return payload.content;
    return "";
  }

  async interrupt(conversationId) {
    await this.request(
      `/api/conversations/${encodeURIComponent(conversationId)}/interrupt`,
      { method: "POST", body: {}, timeoutMs: 30000 },
    );
  }

  async waitForTurn(
    conversationId,
    { timeoutMs = 900000, intervalMs = 3000, onTick } = {},
  ) {
    const deadline = Date.now() + timeoutMs;
    let status = "";
    while (Date.now() < deadline) {
      const info = await this.getConversation(conversationId);
      status = String((info && info.execution_status) || "").toLowerCase();
      if (onTick) onTick(status, info);
      if (isTerminal(status)) return status;
      await sleep(intervalMs);
    }
    return "timeout";
  }
}

export function telegramCommandHelp() {
  return [
    "/start — mulai dan tampilkan bantuan",
    "/new — mulai percakapan baru",
    "/status — cek status tugas terakhir",
    "/stop — hentikan tugas yang sedang berjalan",
    "/id — tampilkan chat id ini",
    "/agent <tugas> — paksa mode agent (sandbox/tools)",
    "/chat <pesan> — paksa jawaban cepat tanpa sandbox",
    "/help — bantuan",
  ].join("\n");
}
