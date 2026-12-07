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
} from "./telegram-core.mjs";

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
  await sendText(env, chatId, "⏳ Sedang memproses…");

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
    intervalMs: 2500,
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
          "Kirim pesan biasa dan saya akan mengerjakannya di sandbox.",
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
  if (command) {
    await handleCommand(env, api, message, command.command);
    return;
  }
  await runTurn(env, api, message);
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
