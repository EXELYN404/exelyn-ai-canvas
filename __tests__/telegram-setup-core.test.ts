import { describe, expect, it } from "vitest";
import {
  isTelegramBotToken,
  maskTelegramToken,
  normalizeChatIds,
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

  it("builds an encoded webhook URL", () => {
    expect(telegramWebhookUrl("https://example.com/", "abc def")).toBe(
      "https://example.com/api/telegram/webhook?setup=abc%20def",
    );
  });
});
