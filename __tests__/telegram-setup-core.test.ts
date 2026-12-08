import { describe, expect, it } from "vitest";
import {
  combineChatIds,
  isTelegramBotToken,
  maskTelegramToken,
  normalizeChatIds,
  removeChatIds,
  telegramWebhookUrl,
} from "../lib/telegram/core";

const VALID_TOKEN = "123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ012345";

describe("telegram setup helpers", () => {
  it("accepts a BotFather token and rejects malformed values", () => {
    expect(isTelegramBotToken(VALID_TOKEN)).toBe(true);
    expect(isTelegramBotToken("not-a-token")).toBe(false);
    expect(isTelegramBotToken("123:short")).toBe(false);
  });

  it("masks the secret while keeping the bot id", () => {
    expect(maskTelegramToken(VALID_TOKEN)).toBe("123456789:ABCd…2345");
  });

  it("normalizes chat ids and reports invalid entries", () => {
    expect(normalizeChatIds(" 123, -100123, 123, abc ")).toEqual({
      value: "123,-100123",
      invalid: ["abc"],
    });
  });

  it("merges a new id into the existing allowlist", () => {
    expect(combineChatIds("8872161019", "123, -100123")).toBe(
      "8872161019,123,-100123",
    );
    expect(combineChatIds("8872161019,123", "123,456")).toBe(
      "8872161019,123,456",
    );
  });

  it("removes one id while keeping the rest", () => {
    expect(removeChatIds("8872161019,123,456", "123")).toBe("8872161019,456");
    expect(removeChatIds("8872161019", "8872161019")).toBe("");
  });

  it("builds an encoded webhook URL", () => {
    expect(telegramWebhookUrl("https://example.com/", "abc def")).toBe(
      "https://example.com/api/telegram/webhook?setup=abc%20def",
    );
  });
});
