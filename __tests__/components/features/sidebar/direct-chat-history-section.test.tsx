import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { DirectChatHistorySection } from "#/components/features/sidebar/direct-chat-history-section";
import { useDirectChatHistory } from "#/extensions/exelyn/use-direct-chat-history";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("#/extensions/exelyn/use-direct-chat-history", () => ({
  useDirectChatHistory: vi.fn(),
}));

const historyMock = vi.mocked(useDirectChatHistory);

describe("DirectChatHistorySection", () => {
  it("links recent account chats to their chat route", () => {
    historyMock.mockReturnValue({
      sessions: [
        {
          id: "chat-1",
          title: "Rencana penelitian",
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
        },
      ],
      isLoading: false,
      refresh: vi.fn(),
      remove: vi.fn(),
    });

    render(
      <MemoryRouter>
        <DirectChatHistorySection />
      </MemoryRouter>,
    );

    expect(screen.getByText("Rencana penelitian")).toBeInTheDocument();
    expect(
      screen.getByTestId("direct-chat-history-row-chat-1"),
    ).toHaveAttribute("href", "/chat?s=chat-1");
  });

  it("hides itself when the account has no chats", () => {
    historyMock.mockReturnValue({
      sessions: [],
      isLoading: false,
      refresh: vi.fn(),
      remove: vi.fn(),
    });

    const { container } = render(
      <MemoryRouter>
        <DirectChatHistorySection />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
