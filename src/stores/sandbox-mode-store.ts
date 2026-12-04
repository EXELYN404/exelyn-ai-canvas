import { create } from "zustand";

export type SandboxMode = "sandpack" | "local_preview";

export const DEFAULT_SANDBOX_MODE: SandboxMode = "sandpack";

const STORAGE_PREFIX = "exelyn.sandbox-mode.v1";
const ANONYMOUS_SCOPE = "anonymous";

function storageKey(scope: string): string {
  return `${STORAGE_PREFIX}:${scope}`;
}

function isSandboxMode(value: unknown): value is SandboxMode {
  return value === "sandpack" || value === "local_preview";
}

function readStoredMode(scope: string): SandboxMode {
  try {
    const value = window.localStorage.getItem(storageKey(scope));
    // A stored "e2b" from before the cloud sandbox was retired is no longer a
    // valid mode, so it falls back to the Sandpack default.
    return isSandboxMode(value) ? value : DEFAULT_SANDBOX_MODE;
  } catch {
    return DEFAULT_SANDBOX_MODE;
  }
}

function persistMode(scope: string, mode: SandboxMode): void {
  try {
    window.localStorage.setItem(storageKey(scope), mode);
  } catch {
    // Private mode: the selection lives for the tab only.
  }
}

interface SandboxModeState {
  mode: SandboxMode;
  scope: string;
  setMode: (mode: SandboxMode) => void;
  /** Re-read the stored choice when the signed-in account changes. */
  setScope: (scope: string | null) => void;
}

/**
 * Single owner for the execution-environment choice. Durable per signed-in
 * account: a fresh account has no stored entry and lands on Sandpack.
 */
export const useSandboxModeStore = create<SandboxModeState>((set, get) => ({
  mode: readStoredMode(ANONYMOUS_SCOPE),
  scope: ANONYMOUS_SCOPE,
  setMode: (mode) => {
    persistMode(get().scope, mode);
    set({ mode });
  },
  setScope: (scope) => {
    const nextScope = scope?.trim() || ANONYMOUS_SCOPE;
    set({ scope: nextScope, mode: readStoredMode(nextScope) });
  },
}));

export function getSandboxMode(): SandboxMode {
  return useSandboxModeStore.getState().mode;
}
