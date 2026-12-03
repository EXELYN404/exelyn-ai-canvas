import { beforeEach, describe, expect, it } from "vitest";
import { useSandboxModeStore } from "#/stores/sandbox-mode-store";

describe("sandbox-mode-store", () => {
  beforeEach(() => {
    localStorage.clear();
    useSandboxModeStore.setState({ mode: "sandpack", scope: "anonymous" });
  });

  it("defaults a fresh account to Sandpack", () => {
    useSandboxModeStore.getState().setScope("user-a");

    expect(useSandboxModeStore.getState().mode).toBe("sandpack");
  });

  it("restores the local dev-server preview mode", () => {
    const store = useSandboxModeStore.getState();
    store.setScope("user-a");
    store.setMode("local_preview");

    store.setScope("user-b");
    store.setScope("user-a");

    expect(useSandboxModeStore.getState().mode).toBe("local_preview");
  });

  it("keeps a chosen mode per account and restores it on return", () => {
    const store = useSandboxModeStore.getState();
    store.setScope("user-a");
    store.setMode("e2b");

    store.setScope("user-b");
    expect(useSandboxModeStore.getState().mode).toBe("sandpack");

    store.setScope("user-a");
    expect(useSandboxModeStore.getState().mode).toBe("e2b");
  });
});
