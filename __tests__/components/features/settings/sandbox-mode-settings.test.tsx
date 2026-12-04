import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "test-utils";
import { SandboxModeProvider } from "#/context/sandbox-mode-context";
import { SandboxModeSettings } from "#/components/features/settings/app-settings/sandbox-mode-settings";
import { useSandboxModeStore } from "#/stores/sandbox-mode-store";

function renderSettings() {
  return renderWithProviders(
    <SandboxModeProvider>
      <SandboxModeSettings />
    </SandboxModeProvider>,
  );
}

describe("SandboxModeSettings", () => {
  beforeEach(() => {
    localStorage.clear();
    useSandboxModeStore.setState({ mode: "sandpack", scope: "anonymous" });
  });

  it("starts on the unlimited local Sandpack environment", () => {
    renderSettings();

    expect(screen.getByTestId("sandbox-mode-setting-sandpack")).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("no longer offers the retired cloud-sandbox environment", () => {
    renderSettings();

    expect(screen.queryByTestId("sandbox-mode-setting-e2b")).toBeNull();
  });

  it("switches to the local dev-server preview", () => {
    renderSettings();

    fireEvent.click(screen.getByTestId("sandbox-mode-setting-local_preview"));

    expect(useSandboxModeStore.getState().mode).toBe("local_preview");
  });
});
