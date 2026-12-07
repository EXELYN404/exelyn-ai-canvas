#!/usr/bin/env node
/**
 * EXELYN AI — Telegram bot (long polling).
 *
 * No dependencies: Node 20+ ships fetch. Start it with:
 *   TELEGRAM_BOT_TOKEN=... EXELYN_BACKEND_URL=... EXELYN_SESSION_API_KEY=... \
 *     node telegram-bot/bot.mjs
 *
 * The bot maps one agent-server conversation to each Telegram chat. The mapping
 * is persisted in telegram-bot/.state.json and can always be recovered from the
 * `telegramchat` conversation tag on the server.
 */

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AgentApi,
  chunkMarkdown,
  isAllowedChat,
  markdownToTelegramHtml,
  parseCommand,
  sleep,
  telegramCommandHelp,
} from "../cloudflare-worker/telegram-core.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const STATE_FILE = join(HERE, ".state.json");

async function loadEnvFile(path) {
  try {
    const text = await readFile(path, "utf8");
    for (const rawLine of text.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#") || !line.includes("=")) continue;
      const index = line.indexOf("=");
      const key = line.slice(0, index).trim();
      let value = line.slice(index + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    /* file is optional */
  }
}

await loadEnvFile(join(HERE, ".env"));
await loadEnvFile(join(HERE, "..", ".env"));

const TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const BACKEND = process.env.EXELYN_BACKEND_URL || "";
const API_KEY = process.env.EXELYN_SESSION_API_KEY || "";
const ALLOWED = (process.env.TELEGRAM_ALLOWED_CHAT_IDS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const WORKING_DIR = process.env.TELEGRAM_WORKING_DIR || "/workspace/project";
const PROFILE = process.env.TELEGRAM_AGENT_PROFILE || "default";
const TURN_TIMEOUT_MS = Number(process.env.TELEGRAM_TURN_TIMEOUT_MS || 900000);
const PROGRESS_AFTER_MS = Number(process.env.TELEGRAM_PROGRESS_AFTER_MS || 60000);

if (!TOKEN) {
  console.error("TELEGRAM_BOT_TOKEN wajib diisi.");
  process.exit(1);
}
if (!BACKEND) {
  console.error(
    "EXELYN_BACKEND_URL wajib diisi (mis. https://exelyn-control.exelynbooks.workers.dev).",
  );
  process.exit(1);
}

const api = new AgentApi({
  baseUrl: BACKEND,
  apiKey: API_KEY,
  workingDir: WORKING_DIR,
  profileName: PROFILE,
});

const queues = new Map();
let running = true;

async function loadState() {
  try {
    const data = JSON.parse(await readFile(STATE_FILE, "utf8"));
    for (const [chatId, conversationId] of Object.entries(data.chats || {})) {
      if (conversationId) api.conversations.set(String(chatId), conversationId);
    }
  } catch {
    /* first run */
  }
}

async function saveState() {
  const chats = {};
  for (const [chatId, conversationId] of api.conversations.entries()) {
    chats[chatId] = conversationId;
  }
  try {
    await writeFile(STATE_FILE, JSON.stringify({ chats }, null, 2));
  } catch (error) {
    console.error("state save failed:", error.message);
  }
}

async function tg(method, params = {}) {
  const response = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(70000),
  });
  const data = await response.json().catch(() => null);
  if (!data || !data.ok) {
    throw new Error(
      `Telegram ${method} gagal: ${(data && data.description) || response.status}`,
    );
  }
  return data.result;
}

async function sendText(chatId, text, replyTo) {
  const chunks = chunkMarkdown(String(text || "").trim() || "(kosong)");
  for (const chunk of chunks) {
    const extra = replyTo ? { reply_to_message_id: replyTo } : {};
    try {
      await tg("sendMessage", {
        chat_id: chatId,
        text: markdownToTelegramHtml(chunk),
        parse_mode: "HTML",
        disable_web_page_preview: true,
        ...extra,
      });
    } catch {
      await tg("sendMessage", {
        chat_id: chatId,
        text: chunk,
        disable_web_page_preview: true,
        ...extra,
      });
    }
  }
}

function startTyping(chatId) {
  let active = true;
  const loop = (async () => {
    while (active) {
      await tg("sendChatAction", { chat_id: chatId, action: "typing" }).catch(
        () => {},
      );
      await sleep(4500);
    }
  })();
  return () => {
    active = false;
    void loop;
  };
}

function enqueue(chatId, task) {
  const key = String(chatId);
  const previous = queues.get(key) || Promise.resolve();
  const next = previous.then(task, task);
  queues.set(
    key,
    next.catch(() => {}),
  );
  return next;
}

async function ensureConversation(chatId) {
  const conversation = await api.ensureConversation(chatId);
  await saveState();
  return conversation;
}

async function runTurn(message) {
  const chatId = message.chat.id;
  const text = (message.text || message.caption || "").trim();
  if (!text) {
    await sendText(chatId, "Saat ini saya hanya bisa membaca pesan teks.");
    return;
  }

  const stopTyping = startTyping(chatId);
  let notified = false;
  try {
    let conversation = await ensureConversation(chatId);
    try {
      await api.sendMessage(conversation.id, text);
    } catch (error) {
      if (!/404|not found/i.test(error.message)) throw error;
      api.forget(chatId);
      conversation = await ensureConversation(chatId);
      await api.sendMessage(conversation.id, text);
    }

    const startedAt = Date.now();
    const status = await api.waitForTurn(conversation.id, {
      timeoutMs: TURN_TIMEOUT_MS,
      intervalMs: 3000,
      onTick: (current) => {
        if (
          !notified &&
          !["finished", "error", "stuck", "stopped"].includes(current) &&
          Date.now() - startedAt > PROGRESS_AFTER_MS
        ) {
          notified = true;
          sendText(
            chatId,
            "⏳ Masih bekerja. Ketik /status kapan saja untuk cek hasilnya.",
          ).catch(() => {});
        }
      },
    });

    if (status === "timeout") {
      await sendText(
        chatId,
        "⏳ Tugasnya masih berjalan. Ketik /status nanti untuk mengambil hasil akhirnya.",
      );
      return;
    }
    if (status === "error" || status === "stuck") {
      await sendText(
        chatId,
        status === "stuck"
          ? "⚠️ Agen berhenti karena macet. Coba pecah tugasnya menjadi lebih kecil."
          : "⚠️ Agen mengalami error. Coba lagi atau cek percakapan di Canvas.",
      );
      return;
    }

    const reply = await api.finalResponse(conversation.id).catch(() => "");
    await sendText(
      chatId,
      reply && reply.trim() ? reply : "✅ Selesai, tetapi tidak ada teks balasan.",
      message.message_id,
    );
  } catch (error) {
    console.error("turn failed:", error.message);
    await sendText(chatId, `❌ ${error.message || "Terjadi kesalahan"}`).catch(
      () => {},
    );
  } finally {
    stopTyping();
  }
}

async function handleCommand(message, command) {
  const chatId = message.chat.id;
  switch (command) {
    case "start":
      await sendText(
        chatId,
        [
          "👋 *EXELYN AI* siap membantu.",
          "",
          "Kirim pesan biasa dan saya akan mengerjakannya di sandbox.",
          "",
          telegramCommandHelp(),
        ].join("\n"),
      );
      return true;
    case "help":
      await sendText(chatId, telegramCommandHelp());
      return true;
    case "id":
      await sendText(chatId, `Chat id: \`${chatId}\``);
      return true;
    case "new": {
      const stopTyping = startTyping(chatId);
      try {
        const conversation = await api.createConversation(chatId);
        await saveState();
        await sendText(
          chatId,
          `🆕 Percakapan baru dibuat.\n\`${conversation.id}\``,
        );
      } catch (error) {
        await sendText(chatId, `❌ ${error.message}`);
      } finally {
        stopTyping();
      }
      return true;
    }
    case "status": {
      const conversationId =
        api.conversations.get(String(chatId)) ||
        (await api.findConversation(chatId).catch(() => null))?.id;
      if (!conversationId) {
        await sendText(chatId, "Belum ada percakapan. Kirim pesan dulu.");
        return true;
      }
      try {
        const info = await api.getConversation(conversationId);
        const status = String(info.execution_status || "").toLowerCase();
        if (["finished", "error", "stuck", "stopped"].includes(status)) {
          const reply = await api.finalResponse(conversationId).catch(() => "");
          await sendText(
            chatId,
            reply && reply.trim()
              ? reply
              : `Status: ${status}. Tidak ada teks balasan.`,
          );
        } else {
          await sendText(chatId, `⏳ Status: ${status || "menyiapkan"}`);
        }
      } catch (error) {
        await sendText(chatId, `❌ ${error.message}`);
      }
      return true;
    }
    case "stop": {
      const conversationId =
        api.conversations.get(String(chatId)) ||
        (await api.findConversation(chatId).catch(() => null))?.id;
      if (!conversationId) {
        await sendText(chatId, "Tidak ada tugas yang berjalan.");
        return true;
      }
      try {
        await api.interrupt(conversationId);
        await sendText(chatId, "⏹️ Permintaan berhenti dikirim.");
      } catch (error) {
        await sendText(chatId, `❌ ${error.message}`);
      }
      return true;
    }
    default:
      await sendText(
        chatId,
        `Perintah /${command} tidak dikenal.\n\n${telegramCommandHelp()}`,
      );
      return true;
  }
}

async function handleMessage(message) {
  if (!message || !message.chat) return;
  if (message.from && message.from.is_bot) return;

  const chatId = message.chat.id;
  const text = (message.text || message.caption || "").trim();
  const command = parseCommand(text);
  if (command && command.command === "id") {
    await handleCommand(message, "id");
    return;
  }
  if (!isAllowedChat(chatId, ALLOWED)) {
    await sendText(
      chatId,
      `🔒 Bot ini privat.\nChat id kamu: \`${chatId}\`\nTambahkan ke TELEGRAM_ALLOWED_CHAT_IDS lalu restart bot.`,
    );
    return;
  }

  if (command) {
    await handleCommand(message, command.command);
    return;
  }
  await runTurn(message);
}

async function pollLoop() {
  let offset = 0;
  console.log("EXELYN Telegram bot berjalan. Tekan Ctrl+C untuk berhenti.");
  while (running) {
    try {
      const updates = await tg("getUpdates", {
        offset,
        timeout: 50,
        allowed_updates: ["message"],
      });
      for (const update of updates) {
        offset = update.update_id + 1;
        const message = update.message;
        if (!message) continue;
        enqueue(message.chat.id, () => handleMessage(message)).catch((error) => {
          console.error("update failed:", error.message);
        });
      }
    } catch (error) {
      if (!running) break;
      console.error("polling error:", error.message);
      await sleep(3000);
    }
  }
}

async function shutdown() {
  running = false;
  await saveState();
  console.log("State disimpan. Sampai jumpa.");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await loadState();
await tg("setMyCommands", {
  commands: [
    { command: "start", description: "Mulai dan tampilkan bantuan" },
    { command: "new", description: "Percakapan baru" },
    { command: "status", description: "Cek status tugas terakhir" },
    { command: "stop", description: "Hentikan tugas" },
    { command: "help", description: "Bantuan" },
  ],
}).catch(() => {});
await pollLoop();
