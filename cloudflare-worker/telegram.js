/**
 * Telegram webhook for the EXELYN control plane.
 *
 * Telegram posts updates here; the Worker acknowledges immediately and does
 * the agent turn in `waitUntil`. The platform keeps `waitUntil` alive for about
 * 30 seconds, so long tasks return a "still working" message and the user can
 * collect the answer with `/status`.
 *
 * For unlimited turn time, run the long-polling bot in telegram-bot/bot.mjs.
 */

import {
  AgentApi,
  chunkMarkdown,
  isAllowedChat,
  markdownToTelegramHtml,
  parseCommand,
  telegramCommandHelp,
  wantsAgent,
} from "./telegram-core.mjs";

const CHAT_SYSTEM_PROMPT = [
  "Nama kamu EXELYN AI. Jangan menyebut dirimu sebagai ChatGPT, OpenAI, atau model lain.",
  "Kamu adalah asisten AI yang ramah, cepat, dan ringkas.",
  "Jawab langsung dalam bahasa yang sama dengan pengguna, maksimal tiga paragraf pendek kecuali diminta detail.",
  "Jangan mengarang fakta; jika tidak tahu, katakan tidak tahu.",
  "Untuk tugas yang perlu membuat atau mengubah file, menjalankan perintah, debugging, testing, deploy, atau mengakses workspace, jelaskan singkat bahwa tugas itu akan dikerjakan dalam mode agent.",
].join(" ");

// Warm isolates keep a short per-chat history; a cold start simply begins a
// new context. The agent path keeps its own durable conversation.
const chatHistory = new Map();
const MAX_CHAT_HISTORY_MESSAGES = 10;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function telegram(env, method, params) {
  const response = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(params),
    },
  );
  const data = await response.json().catch(() => null);
  if (!data || !data.ok) {
    throw new Error(
      `Telegram ${method}: ${(data && data.description) || response.status}`,
    );
  }
  return data.result;
}

async function sendText(env, chatId, text) {
  const chunks = chunkMarkdown(String(text || "").trim() || "(kosong)");
  for (const chunk of chunks) {
    try {
      await telegram(env, "sendMessage", {
        chat_id: chatId,
        text: markdownToTelegramHtml(chunk),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      });
    } catch {
      await telegram(env, "sendMessage", {
        chat_id: chatId,
        text: chunk,
        disable_web_page_preview: true,
      });
    }
  }
}

async function sendStatus(env, chatId, text) {
  try {
    const result = await telegram(env, "sendMessage", {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    });
    return result && result.message_id ? result.message_id : null;
  } catch {
    return null;
  }
}

async function deleteMessage(env, chatId, messageId) {
  if (!messageId) return;
  await telegram(env, "deleteMessage", {
    chat_id: chatId,
    message_id: messageId,
  }).catch(() => {});
}

/**
 * Direct OpenAI-compatible completion through the EXELYN LLM proxy. This is
 * the sub-second path: no sandbox, no agent loop, no conversation create.
 */
export async function chatCompletion(env, messages) {
  const base = String(
    env.LLM_PROXY_BASE_URL || "https://exelyn-coarena-proxy.vercel.app/api/v1",
  ).replace(/\/+$/, "");
  const key = env.LLM_PROXY_KEY || "";
  if (!key) throw new Error("LLM proxy belum dikonfigurasi");

  const timeoutMs = Number(env.TELEGRAM_CHAT_TIMEOUT_MS || 12000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: env.TELEGRAM_CHAT_MODEL || env.LLM_MODEL || "openai/exelyn-v2",
        messages,
        max_tokens: Number(env.TELEGRAM_CHAT_MAX_TOKENS || 800),
        temperature: 0.5,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `LLM ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
      );
    }
    const data = await response.json();
    const content =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content;
    return typeof content === "string" ? content.trim() : "";
  } finally {
    clearTimeout(timer);
  }
}

async function runChat(env, chatId, text) {
  const key = String(chatId);
  const history = chatHistory.get(key) || [];
  const messages = [
    { role: "system", content: CHAT_SYSTEM_PROMPT },
    ...history,
    { role: "user", content: text },
  ];
  try {
    const reply = await chatCompletion(env, messages);
    if (!reply) throw new Error("model mengembalikan jawaban kosong");
    await sendText(env, chatId, reply);
    chatHistory.set(
      key,
      [
        ...history,
        { role: "user", content: text },
        { role: "assistant", content: reply },
      ].slice(-MAX_CHAT_HISTORY_MESSAGES),
    );
  } catch (error) {
    console.error("telegram fast chat failed:", error && error.message);
    await sendText(
      env,
      chatId,
      `⚠️ Chat cepat gagal: ${(error && error.message) || "tidak diketahui"}\n\nCoba lagi sebentar, atau ketik /agent <tugas> untuk mode agent.`,
    );
  }
}

function allowedChats(env) {
  return String(env.TELEGRAM_ALLOWED_CHAT_IDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function makeApi(env, origin) {
  return new AgentApi({
    baseUrl: origin,
    apiKey: env.CONTROL_API_KEY || "",
    workingDir: env.TELEGRAM_WORKING_DIR || "/workspace/project",
    profileName: env.TELEGRAM_AGENT_PROFILE || "default",
  });
}

async function runTurn(env, api, message) {
  const chatId = message.chat.id;
  const text = (message.text || message.caption || "").trim();
  if (!text) {
    await sendText(env, chatId, "Saat ini saya hanya bisa membaca pesan teks.");
    return;
  }

  const timeoutMs = Number(env.TELEGRAM_TURN_TIMEOUT_MS || 20000);
  const statusMessageId = await sendStatus(env, chatId, "⏳ Sedang memproses…");
  try {
    let conversation = await api.ensureConversation(chatId);
    try {
      await api.sendMessage(conversation.id, text);
    } catch (error) {
      if (!/404|not found/i.test(error.message)) throw error;
      api.forget(chatId);
      conversation = await api.ensureConversation(chatId);
      await api.sendMessage(conversation.id, text);
    }

    const status = await api.waitForTurn(conversation.id, {
      timeoutMs,
      intervalMs: 1000,
    });

    if (status === "timeout") {
      await sendText(
        env,
        chatId,
        "⏳ Tugasnya masih berjalan. Ketik /status nanti untuk mengambil hasil akhirnya.",
      );
      return;
    }
    if (status === "error" || status === "stuck") {
      await sendText(
        env,
        chatId,
        status === "stuck"
          ? "⚠️ Agen berhenti karena macet."
          : "⚠️ Agen mengalami error.",
      );
      return;
    }

    const reply = await api.finalResponse(conversation.id).catch(() => "");
    await sendText(
      env,
      chatId,
      reply && reply.trim()
        ? reply
        : "✅ Selesai, tetapi tidak ada teks balasan.",
    );
  } finally {
    await deleteMessage(env, chatId, statusMessageId);
  }
}

async function handleCommand(env, api, message, command) {
  const chatId = message.chat.id;
  switch (command) {
    case "start":
      await sendText(
        env,
        chatId,
        [
          "👋 EXELYN AI siap membantu.",
          "",
          "Pesan biasa dijawab cepat. Tugas coding otomatis masuk mode agent.",
          "",
          telegramCommandHelp(),
        ].join("\n"),
      );
      return;
    case "help":
      await sendText(env, chatId, telegramCommandHelp());
      return;
    case "id":
      await sendText(env, chatId, `Chat id: ${chatId}`);
      return;
    case "new": {
      const conversation = await api.createConversation(chatId);
      await sendText(
        env,
        chatId,
        `🆕 Percakapan baru dibuat: ${conversation.id}`,
      );
      return;
    }
    case "status": {
      const conversation =
        (await api.findConversation(chatId).catch(() => null)) || null;
      if (!conversation) {
        await sendText(env, chatId, "Belum ada percakapan. Kirim pesan dulu.");
        return;
      }
      const info = await api.getConversation(conversation.id);
      const status = String(info.execution_status || "").toLowerCase();
      if (["finished", "error", "stuck", "stopped"].includes(status)) {
        const reply = await api.finalResponse(conversation.id).catch(() => "");
        await sendText(
          env,
          chatId,
          reply && reply.trim()
            ? reply
            : `Status: ${status}. Tidak ada teks balasan.`,
        );
      } else {
        await sendText(env, chatId, `⏳ Status: ${status || "menyiapkan"}`);
      }
      return;
    }
    case "stop": {
      const conversation = await api.findConversation(chatId).catch(() => null);
      if (!conversation) {
        await sendText(env, chatId, "Tidak ada tugas yang berjalan.");
        return;
      }
      await api.interrupt(conversation.id);
      await sendText(env, chatId, "⏹️ Permintaan berhenti dikirim.");
      return;
    }
    default:
      await sendText(
        env,
        chatId,
        `Perintah /${command} tidak dikenal.\n\n${telegramCommandHelp()}`,
      );
  }
}

async function processMessage(env, origin, message) {
  if (message.from && message.from.is_bot) return;
  const chatId = message.chat.id;
  const text = (message.text || message.caption || "").trim();
  const command = parseCommand(text);

  if (command && command.command === "id") {
    await sendText(env, chatId, `Chat id: \`${chatId}\``);
    return;
  }
  if (!isAllowedChat(chatId, allowedChats(env))) {
    await sendText(
      env,
      chatId,
      `🔒 Bot ini privat.\nChat id kamu: \`${chatId}\`\nTambahkan ID ini di Settings → Integrations → Telegram, lalu simpan.`,
    );
    return;
  }

  const api = makeApi(env, origin);
  if (command && (command.command === "agent" || command.command === "chat")) {
    if (!command.args) {
      await sendText(env, chatId, `Gunakan /${command.command} <pesan>.`);
      return;
    }
    if (command.command === "agent") {
      await runTurn(env, api, { ...message, text: command.args });
    } else {
      await runChat(env, chatId, command.args);
    }
    return;
  }
  if (command) {
    await handleCommand(env, api, message, command.command);
    return;
  }
  if (wantsAgent(text)) {
    await runTurn(env, api, message);
  } else {
    await runChat(env, chatId, text);
  }
}

export async function handleTelegram(request, env, ctx) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    return json({ ok: false, error: "telegram is not configured" }, 503);
  }
  if (!env.TELEGRAM_WEBHOOK_SECRET) {
    return json({ ok: false, error: "webhook secret is not configured" }, 503);
  }
  const supplied = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (supplied !== env.TELEGRAM_WEBHOOK_SECRET) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let update;
  try {
    update = await request.json();
  } catch {
    return json({ ok: false, error: "invalid json" }, 400);
  }

  const message = update && update.message;
  if (message && message.chat) {
    const origin = new URL(request.url).origin;
    ctx.waitUntil(
      processMessage(env, origin, message).catch((error) => {
        console.error("telegram update failed:", error && error.message);
      }),
    );
  }
  return json({ ok: true });
}
