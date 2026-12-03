export const config = { maxDuration: 60 };

import {
  COARENA_BASE,
  COARENA_KEYS,
  applyCors,
  authorized,
  readJson,
  relayUpstream,
  sendJson,
} from "./_shared.js";

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    applyCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (!authorized(req)) {
    sendJson(res, { error: { message: "unauthorized" } }, 401);
    return;
  }
  if (!COARENA_KEYS.length) {
    sendJson(res, { error: { message: "COARENA_API_KEY is not set" } }, 503);
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, { error: { message: "method not allowed" } }, 405);
    return;
  }

  let payload;
  try {
    payload = await readJson(req);
  } catch {
    sendJson(res, { error: { message: "invalid json" } }, 400);
    return;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    sendJson(res, { error: { message: "body must be a JSON object" } }, 400);
    return;
  }
  const body = {};
  for (const key of ["request_id", "id", "rating", "note", "tags"]) {
    if (key in payload) body[key] = payload[key];
  }
  if (!body.request_id && !body.id) {
    sendJson(res, { error: { message: "request_id is required" } }, 400);
    return;
  }

  let upstream;
  try {
    upstream = await fetch(`${COARENA_BASE}/feedback`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${COARENA_KEYS[0]}`,
        "Content-Type": "application/json",
        "Accept-Encoding": "identity",
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    sendJson(res, { error: { message: `coarena unreachable: ${error}` } }, 502);
    return;
  }
  relayUpstream(res, upstream);
}
