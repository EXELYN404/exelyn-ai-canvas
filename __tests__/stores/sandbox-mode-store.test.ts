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

  it("lands on Sandpack when the stored choice is the retired e2b mode", () => {
    localStorage.setItem("exelyn.sandbox-mode.v1:user-a", "e2b");

    useSandboxModeStore.getState().setScope("user-a");

    expect(useSandboxModeStore.getState().mode).toBe("sandpack");
  });
});
