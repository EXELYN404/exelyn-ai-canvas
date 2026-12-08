import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { DirectChat } from "#/components/features/direct-chat/direct-chat";
import { readDirectChatSessions } from "#/extensions/exelyn/direct-chat-store";
import { streamDirectChat } from "#/extensions/exelyn/direct-chat-api";
import {
  getDirectChatSessionRemote,
  loadDirectChatSessions,
  queueDirectChatSessionSave,
} from "#/extensions/exelyn/direct-chat-cloud";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("#/components/features/sidebar/sidebar-mobile-menu-toggle", () => ({
  SidebarMobileMenuToggle: () => null,
}));

vi.mock("#/components/features/markdown/markdown-renderer", () => ({
  MarkdownRenderer: ({ content }: { content?: string }) => <div>{content}</div>,
}));

vi.mock("#/extensions/exelyn/direct-chat-api", () => ({
  streamDirectChat: vi.fn(),
}));

vi.mock("#/extensions/exelyn/direct-chat-cloud", () => ({
  getDirectChatSessionRemote: vi.fn(async () => null),
  loadDirectChatSessions: vi.fn(async () => []),
  queueDirectChatSessionSave: vi.fn(),
}));

const streamMock = vi.mocked(streamDirectChat);
const queueSaveMock = vi.mocked(queueDirectChatSessionSave);
const remoteSessionMock = vi.mocked(getDirectChatSessionRemote);
const loadRemoteMock = vi.mocked(loadDirectChatSessions);

function renderChat(entry = "/chat") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/chat" element={<DirectChat />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("DirectChat", () => {
  beforeEach(() => {
    localStorage.clear();
    streamMock.mockReset();
    queueSaveMock.mockClear();
    remoteSessionMock.mockReset();
    remoteSessionMock.mockResolvedValue(null);
    loadRemoteMock.mockReset();
    loadRemoteMock.mockResolvedValue([]);
    streamMock.mockImplementation(async (_messages, onDelta) => {
      onDelta("Hai! Ada yang bisa dibantu?");
      return "Hai! Ada yang bisa dibantu?";
    });
  });

  it("streams a reply and persists the session", async () => {
    renderChat();
    const user = userEvent.setup();

    await user.type(screen.getByTestId("direct-chat-input"), "Halo");
    await user.click(screen.getByTestId("direct-chat-send"));

    expect(
      await screen.findByText("Hai! Ada yang bisa dibantu?"),
    ).toBeInTheDocument();

    const sessions = readDirectChatSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].messages.map((message) => message.content)).toEqual([
      "Halo",
      "Hai! Ada yang bisa dibantu?",
    ]);
    expect(sessions[0].title).toBe("Halo");
    expect(queueSaveMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: "Halo",
        messages: expect.arrayContaining([
          expect.objectContaining({ content: "Hai! Ada yang bisa dibantu?" }),
        ]),
      }),
    );
  });

  it("restores the transcript from the session id in the URL", async () => {
    const first = renderChat();
    const user = userEvent.setup();
    await user.type(screen.getByTestId("direct-chat-input"), "Halo");
    await user.click(screen.getByTestId("direct-chat-send"));
    await screen.findByText("Hai! Ada yang bisa dibantu?");
    const sessionId = readDirectChatSessions()[0].id;
    first.unmount();

    renderChat(`/chat?s=${sessionId}`);

    expect(await screen.findByText("Halo")).toBeInTheDocument();
    expect(
      await screen.findByText("Hai! Ada yang bisa dibantu?"),
    ).toBeInTheDocument();
  });

  it("opens a chat that exists only in the account copy", async () => {
    remoteSessionMock.mockResolvedValue({
      id: "chat-remote",
      title: "Dari akun",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [
        {
          id: "remote-message",
          role: "user",
          content: "Halo dari akun",
          createdAt: Date.now(),
        },
      ],
    });

    renderChat("/chat?s=chat-remote");

    expect(await screen.findByText("Halo dari akun")).toBeInTheDocument();
  });

  it("replaces an empty shell with the latest account chat", async () => {
    loadRemoteMock.mockResolvedValue([
      {
        id: "chat-latest",
        title: "Chat terbaru",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [
          {
            id: "latest-message",
            role: "user",
            content: "Jangan hilang",
            createdAt: Date.now(),
          },
        ],
      },
    ]);

    renderChat();

    expect(await screen.findByText("Jangan hilang")).toBeInTheDocument();
  });

  it("starts a new chat without deleting earlier sessions", async () => {
    renderChat();
    const user = userEvent.setup();
    await user.type(screen.getByTestId("direct-chat-input"), "Halo");
    await user.click(screen.getByTestId("direct-chat-send"));
    await screen.findByText("Hai! Ada yang bisa dibantu?");

    await user.click(screen.getByTestId("direct-chat-new"));

    await waitFor(() => expect(readDirectChatSessions()).toHaveLength(2));
    expect(screen.queryByText("Halo")).not.toBeInTheDocument();
  });
});
