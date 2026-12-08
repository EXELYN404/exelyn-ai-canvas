type AbortSignalStatics = {
  timeout?: (milliseconds: number) => AbortSignal;
  any?: (signals: AbortSignal[]) => AbortSignal;
};

function timeoutReason(): DOMException | Error {
  if (typeof DOMException === "function") {
    return new DOMException("The operation timed out.", "TimeoutError");
  }
  const error = new Error("The operation timed out.");
  error.name = "TimeoutError";
  return error;
}

/**
 * Android System WebView before Chrome 103/116 lacks `AbortSignal.timeout`
 * and `AbortSignal.any`, which the Agent Server client uses for every request.
 * Install the small spec-compatible subset those callers need.
 */
export function installAbortSignalPolyfill(): void {
  if (typeof AbortSignal === "undefined") {
    return;
  }
  const statics = AbortSignal as unknown as AbortSignalStatics;

  if (typeof statics.timeout !== "function") {
    statics.timeout = (milliseconds: number) => {
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort(timeoutReason());
      }, milliseconds);
      controller.signal.addEventListener("abort", () => clearTimeout(timer), {
        once: true,
      });
      return controller.signal;
    };
  }

  if (typeof statics.any !== "function") {
    statics.any = (signals: AbortSignal[]) => {
      const controller = new AbortController();
      const listeners: Array<{ signal: AbortSignal; abort: () => void }> = [];
      for (const signal of signals) {
        if (signal.aborted) {
          controller.abort(signal.reason);
          break;
        }
        const abort = () => controller.abort(signal.reason);
        listeners.push({ signal, abort });
        signal.addEventListener("abort", abort, { once: true });
      }
      controller.signal.addEventListener(
        "abort",
        () => {
          for (const { signal, abort } of listeners) {
            signal.removeEventListener("abort", abort);
          }
        },
        { once: true },
      );
      return controller.signal;
    };
  }
}

installAbortSignalPolyfill();
