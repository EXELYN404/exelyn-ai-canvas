import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "test-utils";
import { SandboxModeProvider } from "#/context/sandbox-mode-context";
import { SandboxModeSwitcher } from "#/components/features/chat/components/sandbox-mode-switcher";
import { useSandboxModeStore } from "#/stores/sandbox-mode-store";

function renderSwitcher() {
  return renderWithProviders(
    <SandboxModeProvider>
      <SandboxModeSwitcher />
    </SandboxModeProvider>,
  );
}

describe("SandboxModeSwitcher", () => {
  beforeEach(() => {
    localStorage.clear();
    useSandboxModeStore.setState({ mode: "sandpack", scope: "anonymous" });
  });

  it("defaults to the unlimited local Sandpack environment", () => {
    renderSwitcher();

    expect(screen.getByTestId("sandbox-mode-switcher")).toHaveTextContent(
      "SANDBOX_MODE$SANDPACK",
    );
    expect(screen.getByTestId("sandbox-mode-switcher")).toHaveTextContent(
      "SANDBOX_MODE$UNLIMITED",
    );
  });

  it("switches the execution environment from the menu", () => {
    renderSwitcher();

    fireEvent.click(screen.getByTestId("sandbox-mode-switcher"));
    fireEvent.click(screen.getByTestId("sandbox-mode-option-e2b"));

    expect(useSandboxModeStore.getState().mode).toBe("e2b");
    expect(screen.getByTestId("sandbox-mode-switcher")).toHaveTextContent(
      "SANDBOX_MODE$E2B",
    );
  });

  it("switches to the local dev-server preview", () => {
    renderSwitcher();

    fireEvent.click(screen.getByTestId("sandbox-mode-switcher"));
    fireEvent.click(screen.getByTestId("sandbox-mode-option-local_preview"));

    expect(useSandboxModeStore.getState().mode).toBe("local_preview");
    expect(screen.getByTestId("sandbox-mode-switcher")).toHaveTextContent(
      "SANDBOX_MODE$LOCAL_PREVIEW_MODE",
    );
  });
});
