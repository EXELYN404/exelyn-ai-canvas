export const config = { maxDuration: 60 };

import {
  applyCors,
  authorized,
  models,
  sendJson,
  upstreamModel,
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
  sendJson(res, {
    object: "list",
    data: models.map((id) => ({
      id,
      object: "model",
      owned_by: "exelyn",
      upstream: upstreamModel(id),
    })),
  });
}
