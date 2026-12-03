import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "test-utils";
import { ChatMagicPromptButton } from "#/components/features/chat/chat-magic-prompt-button";

describe("ChatMagicPromptButton", () => {
  it("expands the prompt when clicked", () => {
    const onClick = vi.fn();
    renderWithProviders(<ChatMagicPromptButton onClick={onClick} />);

    fireEvent.click(screen.getByTestId("magic-prompt-button"));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not fire while disabled", () => {
    const onClick = vi.fn();
    renderWithProviders(<ChatMagicPromptButton onClick={onClick} disabled />);

    fireEvent.click(screen.getByTestId("magic-prompt-button"));

    expect(onClick).not.toHaveBeenCalled();
  });
});
