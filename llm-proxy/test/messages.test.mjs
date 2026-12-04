import test from "node:test";
import assert from "node:assert/strict";

import {
  requestBodyFor,
  sanitizeToolMessages,
} from "../api/v1/_shared.js";

function roles(messages) {
  return messages.map((message) => message.role);
}

test("a tool result that answers no assistant call is replayed as user text", () => {
  const messages = [
    { role: "user", content: "check the repo" },
    { role: "assistant", content: "Looking now." },
    {
      role: "tool",
      tool_call_id: "call_orphan",
      name: "bash",
      content: "remote: Repository not found.",
    },
  ];

  const repaired = sanitizeToolMessages(messages);

  assert.deepEqual(roles(repaired), ["user", "assistant", "user"]);
  assert.match(repaired[2].content, /Repository not found/);
  assert.equal(repaired[2].tool_call_id, undefined);
});

test("an interrupted tool call is answered with a synthetic result", () => {
  const messages = [
    { role: "user", content: "run both checks" },
    {
      role: "assistant",
      content: null,
      tool_calls: [{ id: "call_a" }, { id: "call_b" }],
    },
    { role: "tool", tool_call_id: "call_a", content: "ok" },
  ];

  const repaired = sanitizeToolMessages(messages);

  assert.deepEqual(roles(repaired), ["user", "assistant", "tool", "tool"]);
  assert.equal(repaired[2].tool_call_id, "call_a");
  assert.equal(repaired[3].tool_call_id, "call_b");
  assert.match(repaired[3].content, /interrupted/);
});

test("a blank assistant message between the call and its result is dropped", () => {
  const messages = [
    { role: "user", content: "list files" },
    {
      role: "assistant",
      content: null,
      tool_calls: [{ id: "call_a" }],
    },
    { role: "assistant", content: "   " },
    { role: "tool", tool_call_id: "call_a", content: "a.txt" },
  ];

  const repaired = sanitizeToolMessages(messages);

  assert.deepEqual(roles(repaired), ["user", "assistant", "tool"]);
  assert.equal(repaired[2].tool_call_id, "call_a");
});

test("a duplicate answer to the same tool call does not break the contract", () => {
  const messages = [
    { role: "user", content: "list files" },
    {
      role: "assistant",
      content: null,
      tool_calls: [{ id: "call_a" }],
    },
    { role: "tool", tool_call_id: "call_a", content: "a.txt" },
    { role: "tool", tool_call_id: "call_a", content: "a.txt again" },
  ];

  const repaired = sanitizeToolMessages(messages);

  assert.deepEqual(roles(repaired), ["user", "assistant", "tool", "user"]);
  assert.match(repaired[3].content, /a\.txt again/);
});

test("a valid history is left untouched", () => {
  const messages = [
    { role: "system", content: "be brief" },
    { role: "user", content: "list files" },
    {
      role: "assistant",
      content: null,
      tool_calls: [{ id: "call_a" }],
    },
    { role: "tool", tool_call_id: "call_a", content: "a.txt" },
    { role: "assistant", content: "One file: a.txt" },
  ];

  assert.deepEqual(sanitizeToolMessages(messages), messages);
});

test("requestBodyFor repairs messages without mutating the caller payload", () => {
  const payload = {
    model: "openai/exelyn-v2",
    messages: [
      { role: "user", content: "check the repo" },
      { role: "assistant", content: "Looking now." },
      { role: "tool", tool_call_id: "call_orphan", content: "denied" },
    ],
    stream: true,
  };
  const attempt = { provider: "kilo", base: "https://example.test", key: "k", model: "kilo-auto/free", coarena: false };

  const body = requestBodyFor(attempt, payload);

  assert.deepEqual(roles(body.messages), ["user", "assistant", "user"]);
  assert.deepEqual(roles(payload.messages), ["user", "assistant", "tool"]);
  assert.equal(body.model, "kilo-auto/free");
  assert.equal(body.stream, true);
});
