/*
 * EXELYN AI — Lite client.
 *
 * A dependency-free chat surface for low-RAM Android devices. It talks to the
 * same agent-server contract as the full Canvas: create a conversation, send a
 * message event, poll the run, then read the final response. No React, Monaco,
 * Sandpack, or WebSocket bundle is loaded here.
 */
(function () {
  "use strict";

  var TERMINAL = { finished: 1, error: 1, stuck: 1, stopped: 1 };
  var LS = {
    backend: "exelyn-lite-backend",
    key: "exelyn-lite-key",
    dir: "exelyn-lite-dir",
    conv: "exelyn-lite-conversation",
    profile: "exelyn-lite-profile",
  };

  var state = {
    backend: "",
    key: "",
    workingDir: "",
    conversationId: null,
    profileId: null,
    busy: false,
    polling: false,
    pollTimer: null,
    agentTexts: {},
    events: [],
    lastStatus: "",
  };

  function $(id) {
    return document.getElementById(id);
  }

  function fetchWithTimeout(url, options, ms) {
    var opts = Object.assign({}, options || {});
    var controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (controller) controller.abort();
    }, ms);
    if (controller) opts.signal = controller.signal;

    var timeout = new Promise(function (_, reject) {
      setTimeout(function () {
        reject(new Error("Waktu habis"));
      }, ms);
    });

    return Promise.race([fetch(url, opts), timeout]).then(
      function (response) {
        clearTimeout(timer);
        return response;
      },
      function (error) {
        clearTimeout(timer);
        throw error;
      },
    );
  }

  function normalizeBackend(value) {
    var raw = String(value || "").trim().replace(/\/+$/, "");
    if (!raw) return "";
    if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
    return raw;
  }

  function storageGet(key) {
    try {
      return localStorage.getItem(key) || "";
    } catch (error) {
      return "";
    }
  }

  function storageSet(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch (error) {
      /* private mode */
    }
  }

  function canvasBackend() {
    try {
      var list = JSON.parse(storageGet("openhands-backends") || "[]");
      var selection = JSON.parse(
        storageGet("openhands-active-backend") || "null",
      );
      if (!Array.isArray(list) || list.length === 0) return null;
      var activeId = selection && selection.backendId;
      var active =
        list.filter(function (entry) {
          return entry && entry.id === activeId;
        })[0] || list[0];
      if (!active || !active.host) return null;
      return { backend: active.host, key: active.apiKey || "" };
    } catch (error) {
      return null;
    }
  }

  function readConfig() {
    var params = new URLSearchParams(location.search);
    var queryBackend = normalizeBackend(params.get("backend"));
    var queryKey = params.get("key") || "";
    var queryDir = params.get("dir") || "";

    if (queryBackend) {
      state.backend = queryBackend;
      state.key = queryKey;
      state.workingDir = queryDir;
      storageSet(LS.backend, state.backend);
      storageSet(LS.key, state.key);
      storageSet(LS.dir, state.workingDir);
      history.replaceState(null, "", location.pathname + location.hash);
      return;
    }

    state.backend = normalizeBackend(storageGet(LS.backend));
    state.key = storageGet(LS.key);
    state.workingDir = storageGet(LS.dir);

    if (!state.backend) {
      var seeded = canvasBackend();
      if (seeded) {
        state.backend = normalizeBackend(seeded.backend);
        state.key = seeded.key;
      }
    }

    state.conversationId = storageGet(LS.conv) || null;
    state.profileId = storageGet(LS.profile) || null;
  }

  function apiPath(path) {
    return state.backend + path;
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
    if (typeof payload === "string" && payload.trim()) {
      return payload.slice(0, 300);
    }
    return "Permintaan gagal (" + status + ")";
  }

  async function api(path, options) {
    var opts = options || {};
    var headers = {};
    if (state.key) headers["x-session-api-key"] = state.key;
    if (opts.body !== undefined) headers["content-type"] = "application/json";

    var response = await fetchWithTimeout(
      apiPath(path),
      {
        method: opts.method || "GET",
        headers: headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      },
      opts.timeout || 120000,
    );

    var text = await response.text();
    var payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch (error) {
        payload = text;
      }
    }
    if (!response.ok) {
      throw new Error(errorText(payload, response.status));
    }
    return payload;
  }

  function setConnection(mode) {
    var dot = $("conn");
    dot.className = "conn" + (mode ? " " + mode : "");
    dot.title =
      mode === "online"
        ? "Terhubung"
        : mode === "offline"
          ? "Tidak terhubung"
          : "Menyambungkan…";
  }

  function toast(message, isError) {
    var node = $("toast");
    node.textContent = message;
    node.className = "toast" + (isError ? " error" : "");
    node.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () {
      node.hidden = true;
    }, isError ? 6000 : 2600);
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function inlineFormat(text) {
    return text
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(
        /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
      );
  }

  function renderMarkdown(source) {
    var text = String(source || "").replace(/\r\n/g, "\n");
    var blocks = [];
    var token = "\u0000CODEBLOCK" + Date.now() + "\u0000";

    text = text.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, function (_, code) {
      blocks.push(code.replace(/\n$/, ""));
      return token + (blocks.length - 1) + "\u0000";
    });

    var html = escapeHtml(text);
    html = inlineFormat(html);
    html = html.replace(/\n/g, "<br>");

    html = html.replace(
      new RegExp(escapeHtml(token) + "(\\d+)\\u0000", "g"),
      function (_, index) {
        return "<pre><code>" + escapeHtml(blocks[Number(index)]) + "</code></pre>";
      },
    );

    return html;
  }

  function contentText(content) {
    if (!Array.isArray(content)) return "";
    var parts = [];
    for (var i = 0; i < content.length; i += 1) {
      var item = content[i];
      if (item && item.type === "text" && typeof item.text === "string") {
        parts.push(item.text);
      }
    }
    return parts.join("\n").trim();
  }

  function scrollToBottom() {
    var transcript = $("transcript");
    transcript.scrollTop = transcript.scrollHeight;
  }

  function makeBubble(kind, text) {
    var row = document.createElement("div");
    row.className = "msg " + kind;
    var bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = renderMarkdown(text);
    row.appendChild(bubble);
    return row;
  }

  function clearTranscript() {
    state.events = [];
    state.agentTexts = {};
    $("messages").innerHTML = "";
    showEmpty(true);
  }

  function showEmpty(show) {
    var empty = $("empty");
    if (empty) empty.hidden = !show;
  }

  function renderEvents(events) {
    var messages = $("messages");
    var ordered = events.slice().sort(function (a, b) {
      return String(a.timestamp || "").localeCompare(String(b.timestamp || ""));
    });

    var nodes = [];
    var seenAgent = {};
    var latestAction = "";

    for (var i = 0; i < ordered.length; i += 1) {
      var event = ordered[i] || {};
      if (event.action && event.tool_name) {
        latestAction = event.tool_name;
      }
      var message = event.llm_message;
      if (!message) continue;
      var text = contentText(message.content);
      if (!text) continue;

      if (message.role === "user") {
        nodes.push(makeBubble("user", text));
      } else if (message.role === "assistant" && event.source !== "user") {
        var key = text.slice(0, 160);
        if (seenAgent[key]) continue;
        seenAgent[key] = true;
        state.agentTexts[key] = true;
        nodes.push(makeBubble("agent", text));
      }
    }

    messages.innerHTML = "";
    for (var n = 0; n < nodes.length; n += 1) messages.appendChild(nodes[n]);
    showEmpty(nodes.length === 0);
    scrollToBottom();
    return latestAction;
  }

  async function refreshTranscript() {
    if (!state.conversationId) return "";
    var page = await api(
      "/api/conversations/" +
        encodeURIComponent(state.conversationId) +
        "/events/search?limit=60&sort_order=TIMESTAMP_DESC",
      { timeout: 30000 },
    );
    var items = page && Array.isArray(page.items) ? page.items : [];
    state.events = items;
    return renderEvents(items);
  }

  async function ensureAgentProfile() {
    if (state.profileId) return state.profileId;
    var list = await api("/api/agent-profiles", { timeout: 30000 }).catch(
      function () {
        return null;
      },
    );
    var profiles = list && Array.isArray(list.profiles) ? list.profiles : [];
    var profile = null;
    for (var i = 0; i < profiles.length; i += 1) {
      if (profiles[i] && profiles[i].name === "default") {
        profile = profiles[i];
        break;
      }
    }
    if (!profile) profile = profiles[0] || null;

    if (!profile) {
      await api("/api/agent-profiles/default", {
        method: "POST",
        body: { agent_kind: "openhands", llm_profile_ref: "default" },
        timeout: 30000,
      }).catch(function () {
        return null;
      });
      list = await api("/api/agent-profiles", { timeout: 30000 }).catch(
        function () {
          return null;
        },
      );
      profiles = list && Array.isArray(list.profiles) ? list.profiles : [];
      profile = profiles[0] || null;
    }

    state.profileId = profile && profile.id ? profile.id : null;
    storageSet(LS.profile, state.profileId || "");
    return state.profileId;
  }

  async function createConversation(initialText) {
    var profileId = await ensureAgentProfile();
    var body = {
      workspace: {
        kind: "LocalWorkspace",
        working_dir: state.workingDir || "/workspace/project",
      },
      confirmation_policy: { kind: "NeverConfirm" },
      max_iterations: 80,
      stuck_detection: true,
      autotitle: true,
      worktree: false,
    };
    if (profileId) body.agent_profile_id = profileId;
    if (initialText) {
      body.initial_message = {
        role: "user",
        content: [{ type: "text", text: initialText }],
        run: true,
      };
    }

    var info = await api("/api/conversations", {
      method: "POST",
      body: body,
      timeout: 180000,
    });
    state.conversationId = info && info.id ? info.id : null;
    storageSet(LS.conv, state.conversationId || "");
    return info;
  }

  async function sendMessage(text) {
    if (!state.conversationId) {
      await createConversation(text);
      return;
    }
    await api(
      "/api/conversations/" +
        encodeURIComponent(state.conversationId) +
        "/events",
      {
        method: "POST",
        body: {
          role: "user",
          content: [{ type: "text", text: text }],
          run: true,
        },
        timeout: 180000,
      },
    );
  }

  function setWorking(active, label) {
    var node = $("working");
    node.hidden = !active;
    if (label) $("workingText").textContent = label;
  }

  function stopPolling() {
    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollTimer = null;
    state.polling = false;
  }

  async function finishTurn(status) {
    state.busy = false;
    setWorking(false);
    if (status === "error" || status === "stuck") {
      var reason =
        status === "stuck" ? "Agen berhenti karena macet." : "Terjadi kesalahan pada agen.";
      $("messages").appendChild(makeBubble("agent", reason));
      scrollToBottom();
    }
    try {
      var final = await api(
        "/api/conversations/" +
          encodeURIComponent(state.conversationId) +
          "/agent_final_response",
        { timeout: 30000 },
      );
      var text =
        typeof final === "string"
          ? final
          : final && (final.response || final.content)
            ? final.response || final.content
            : "";
      if (typeof text === "string" && text.trim()) {
        var key = text.trim().slice(0, 160);
        if (!state.agentTexts[key]) {
          state.agentTexts[key] = true;
          $("messages").appendChild(makeBubble("agent", text));
          scrollToBottom();
        }
      }
    } catch (error) {
      /* the transcript already carries the last message */
    }
    loadHistory();
  }

  async function tick() {
    if (!state.conversationId || state.polling) return;
    state.polling = true;
    try {
      var info = await api(
        "/api/conversations/" + encodeURIComponent(state.conversationId),
        { timeout: 30000 },
      );
      var status = String((info && info.execution_status) || "").toLowerCase();
      state.lastStatus = status;
      var action = await refreshTranscript();
      if (state.busy) {
        setWorking(true, action ? "Menjalankan " + action + "…" : "Berpikir…");
      }
      if (TERMINAL[status]) {
        stopPolling();
        await finishTurn(status);
      }
    } catch (error) {
      if (state.busy) setWorking(true, "Menyambung ulang…");
    } finally {
      state.polling = false;
    }
  }

  function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(tick, 2500);
    tick();
  }

  async function submit(text) {
    if (state.busy) return;
    var trimmed = String(text || "").trim();
    if (!trimmed) return;

    if (!state.backend) {
      openSettings("Atur URL backend terlebih dahulu.");
      return;
    }

    state.busy = true;
    setWorking(true, "Mengirim…");
    showEmpty(false);
    $("messages").appendChild(makeBubble("user", trimmed));
    scrollToBottom();
    $("input").value = "";
    resizeInput();

    try {
      await sendMessage(trimmed);
      setWorking(true, "Berpikir…");
      startPolling();
    } catch (error) {
      state.busy = false;
      setWorking(false);
      toast(error.message || "Gagal mengirim", true);
    }
  }

  function resizeInput() {
    var input = $("input");
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 132) + "px";
  }

  async function checkConnection() {
    if (!state.backend) {
      setConnection("");
      return false;
    }
    try {
      var response = await fetchWithTimeout(
        apiPath("/server_info"),
        {},
        15000,
      );
      if (!response.ok) throw new Error("status " + response.status);
      setConnection("online");
      return true;
    } catch (error) {
      setConnection("offline");
      return false;
    }
  }

  async function loadHistory() {
    if (!state.backend) return;
    var list = $("history");
    try {
      var page = await api(
        "/api/conversations/search?limit=30&sort_order=UPDATED_AT_DESC",
        { timeout: 30000 },
      );
      var items = page && Array.isArray(page.items) ? page.items : [];
      list.innerHTML = "";
      if (items.length === 0) {
        var empty = document.createElement("p");
        empty.className = "hint";
        empty.textContent = "Belum ada percakapan.";
        list.appendChild(empty);
        return;
      }
      items.forEach(function (item) {
        var button = document.createElement("button");
        button.type = "button";
        button.className =
          "history-item" +
          (item.id === state.conversationId ? " active" : "");
        var title = document.createElement("span");
        title.className = "title";
        title.textContent = item.title || "Percakapan baru";
        var meta = document.createElement("span");
        meta.className = "meta";
        meta.textContent = statusLabel(item.execution_status, item.updated_at);
        button.appendChild(title);
        button.appendChild(meta);
        button.addEventListener("click", function () {
          openConversation(item.id);
        });
        list.appendChild(button);
      });
    } catch (error) {
      list.innerHTML = "";
      var failed = document.createElement("p");
      failed.className = "hint";
      failed.textContent = "Riwayat tidak tersedia.";
      list.appendChild(failed);
    }
  }

  function statusLabel(status, updatedAt) {
    var labels = {
      finished: "Selesai",
      error: "Gagal",
      stuck: "Macet",
      stopped: "Dihentikan",
      running: "Berjalan",
      idle: "Siap",
    };
    var label = labels[String(status || "").toLowerCase()] || "Siap";
    if (!updatedAt) return label;
    try {
      return (
        label +
        " · " +
        new Date(updatedAt).toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    } catch (error) {
      return label;
    }
  }

  async function openConversation(id) {
    stopPolling();
    state.busy = false;
    setWorking(false);
    state.conversationId = id;
    storageSet(LS.conv, id);
    closeDrawer();
    clearTranscript();
    try {
      var info = await api("/api/conversations/" + encodeURIComponent(id), {
        timeout: 30000,
      });
      await refreshTranscript();
      var status = String((info && info.execution_status) || "").toLowerCase();
      if (status && !TERMINAL[status] && status !== "idle") {
        state.busy = true;
        startPolling();
      }
    } catch (error) {
      toast(error.message || "Gagal memuat percakapan", true);
    }
  }

  function newChat() {
    stopPolling();
    state.busy = false;
    state.conversationId = null;
    storageSet(LS.conv, "");
    setWorking(false);
    clearTranscript();
    closeDrawer();
    $("input").focus();
  }

  async function stopRun() {
    if (!state.conversationId) return;
    try {
      await api(
        "/api/conversations/" +
          encodeURIComponent(state.conversationId) +
          "/interrupt",
        { method: "POST", body: {}, timeout: 30000 },
      );
      toast("Permintaan berhenti dikirim");
    } catch (error) {
      toast(error.message || "Gagal menghentikan", true);
    }
  }

  function openDrawer() {
    $("drawerBackdrop").hidden = false;
    $("drawer").hidden = false;
    loadHistory();
  }

  function closeDrawer() {
    $("drawerBackdrop").hidden = true;
    $("drawer").hidden = true;
  }

  function openSettings(message) {
    $("backendUrl").value = state.backend;
    $("sessionKey").value = state.key;
    $("workingDir").value = state.workingDir;
    $("settingsHint").textContent = message || "";
    $("settingsBackdrop").hidden = false;
    $("settings").hidden = false;
  }

  function closeSettings() {
    $("settingsBackdrop").hidden = true;
    $("settings").hidden = true;
  }

  async function saveSettings() {
    state.backend = normalizeBackend($("backendUrl").value);
    state.key = $("sessionKey").value.trim();
    state.workingDir = $("workingDir").value.trim();
    storageSet(LS.backend, state.backend);
    storageSet(LS.key, state.key);
    storageSet(LS.dir, state.workingDir);
    state.profileId = null;
    storageSet(LS.profile, "");
    closeSettings();
    var ok = await checkConnection();
    toast(ok ? "Terhubung" : "Belum bisa terhubung", !ok);
    if (ok) loadHistory();
  }

  async function testSettings() {
    var url = normalizeBackend($("backendUrl").value);
    var hint = $("settingsHint");
    hint.textContent = "Menguji…";
    try {
      var response = await fetchWithTimeout(
        url + "/server_info",
        {},
        15000,
      );
      if (!response.ok) throw new Error("status " + response.status);
      hint.textContent = "OK — server merespons.";
    } catch (error) {
      hint.textContent = "Gagal: " + (error.message || "tidak terjangkau");
    }
  }

  function bind() {
    $("composer").addEventListener("submit", function (event) {
      event.preventDefault();
      submit($("input").value);
    });

    $("input").addEventListener("input", resizeInput);
    $("input").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submit($("input").value);
      }
    });

    $("newBtn").addEventListener("click", newChat);
    $("menuBtn").addEventListener("click", openDrawer);
    $("drawerClose").addEventListener("click", closeDrawer);
    $("drawerBackdrop").addEventListener("click", closeDrawer);
    $("settingsBtn").addEventListener("click", function () {
      openSettings("");
    });
    $("settingsClose").addEventListener("click", closeSettings);
    $("settingsBackdrop").addEventListener("click", closeSettings);
    $("saveBtn").addEventListener("click", saveSettings);
    $("testBtn").addEventListener("click", testSettings);
    $("stopBtn").addEventListener("click", stopRun);

    $("suggestions").addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (button) submit(button.textContent);
    });

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && state.busy) startPolling();
    });
  }

  async function boot() {
    readConfig();
    bind();
    resizeInput();
    if (!state.backend) {
      openSettings("Masukkan URL backend dan session key EXELYN.");
      return;
    }
    var ok = await checkConnection();
    if (!ok) {
      openSettings("Backend tidak merespons. Periksa URL dan key.");
      return;
    }
    loadHistory();
    if (state.conversationId) {
      openConversation(state.conversationId);
    } else {
      clearTranscript();
    }
  }

  window.EXELYN_BACK = function () {
    if (!$("settings").hidden) {
      closeSettings();
      return true;
    }
    if (!$("drawer").hidden) {
      closeDrawer();
      return true;
    }
    return false;
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
