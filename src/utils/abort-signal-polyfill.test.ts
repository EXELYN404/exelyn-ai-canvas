import { afterEach, describe, expect, it } from "vitest";
import { installAbortSignalPolyfill } from "./abort-signal-polyfill";

const statics = AbortSignal as unknown as {
  timeout?: (milliseconds: number) => AbortSignal;
  any?: (signals: AbortSignal[]) => AbortSignal;
};

const originalTimeout = statics.timeout;
const originalAny = statics.any;

afterEach(() => {
  statics.timeout = originalTimeout;
  statics.any = originalAny;
});

describe("installAbortSignalPolyfill", () => {
  it("adds AbortSignal.timeout with a TimeoutError reason", async () => {
    statics.timeout = undefined;
    installAbortSignalPolyfill();

    const signal = AbortSignal.timeout(0);
    await new Promise<void>((resolve) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });

    expect(signal.aborted).toBe(true);
    expect((signal.reason as DOMException).name).toBe("TimeoutError");
  });

  it("adds AbortSignal.any that follows the first aborted signal", () => {
    statics.any = undefined;
    installAbortSignalPolyfill();

    const first = new AbortController();
    const second = new AbortController();
    const combined = AbortSignal.any([first.signal, second.signal]);
    second.abort(new DOMException("stop", "AbortError"));

    expect(combined.aborted).toBe(true);
    expect((combined.reason as DOMException).name).toBe("AbortError");
  });
});
