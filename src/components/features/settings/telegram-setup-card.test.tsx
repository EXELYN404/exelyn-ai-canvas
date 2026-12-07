import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TelegramSetupCard } from "./telegram-setup-card";

const sessionState = vi.hoisted(() => ({
  session: { user: { id: "user-1" } } as { user: { id: string } } | null,
  ready: true,
  configured: true,
}));

const api = vi.hoisted(() => ({
  getTelegramSetup: vi.fn(),
  connectTelegram: vi.fn(),
  saveTelegramAllowlist: vi.fn(),
  disconnectTelegram: vi.fn(),
}));

vi.mock("#/extensions/exelyn", () => ({
  useExelynSession: () => ({
    session: sessionState.session,
    ready: sessionState.ready,
    configured: sessionState.configured,
    signIn: vi.fn(),
    signInWithPassword: vi.fn(),
    signUpWithPassword: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock("#/extensions/exelyn/telegram-api", () => api);

vi.mock("#/utils/custom-toast-handlers", () => ({
  displaySuccessToast: vi.fn(),
  displayErrorToast: vi.fn(),
}));

// The shared setup mock creates a new `t` on every render, which would retrigger
// the card's load effect. Keep `t` stable for this component test.
vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  const t = (key: string) => key;
  return {
    ...actual,
    useTranslation: () => ({
      t,
      i18n: { language: "en", exists: () => false },
    }),
  };
});

const CONNECTED_STATE = {
  connected: true,
  botUsername: "exelyn_bot",
  webhookUrl:
    "https://exelyn-ai-cloud.vercel.app/api/telegram/webhook?setup=abc",
  allowedChatIds: "123",
  tokenHint: "123456789:ABCd…2345",
};

function renderCard() {
  return render(
    <MemoryRouter>
      <TelegramSetupCard />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionState.session = { user: { id: "user-1" } };
  sessionState.ready = true;
  sessionState.configured = true;
  api.getTelegramSetup.mockResolvedValue({ connected: false });
  api.connectTelegram.mockResolvedValue(CONNECTED_STATE);
  api.saveTelegramAllowlist.mockResolvedValue(CONNECTED_STATE);
  api.disconnectTelegram.mockResolvedValue({ connected: false });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("TelegramSetupCard", () => {
  it("shows the BotFather step and the disconnected badge", async () => {
    renderCard();

    expect(
      await screen.findByText("TELEGRAM$STEP_1_TITLE"),
    ).toBeInTheDocument();
    expect(screen.getByText("TELEGRAM$BOTFATHER").closest("a")).toHaveAttribute(
      "href",
      "https://t.me/BotFather",
    );
    expect(screen.getByTestId("telegram-status-badge")).toHaveTextContent(
      "TELEGRAM$STATUS_DISCONNECTED",
    );
  });

  it("connects a bot token and renders the webhook", async () => {
    renderCard();

    fireEvent.change(await screen.findByTestId("telegram-bot-token"), {
      target: { value: "123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ012345" },
    });
    fireEvent.click(screen.getByTestId("telegram-connect-button"));

    await waitFor(() =>
      expect(api.connectTelegram).toHaveBeenCalledWith(
        "123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ012345",
        "",
      ),
    );
    expect(await screen.findByTestId("telegram-webhook-url")).toHaveValue(
      CONNECTED_STATE.webhookUrl,
    );
    expect(screen.getByText("@exelyn_bot")).toBeInTheDocument();
  });

  it("saves allowed chat ids", async () => {
    api.getTelegramSetup.mockResolvedValue(CONNECTED_STATE);
    renderCard();

    fireEvent.change(
      await screen.findByTestId("telegram-allowlist-connected"),
      {
        target: { value: "123, 456" },
      },
    );
    fireEvent.click(screen.getByTestId("telegram-save-allowlist"));

    await waitFor(() =>
      expect(api.saveTelegramAllowlist).toHaveBeenCalledWith("123, 456"),
    );
  });

  it("asks signed-out users to sign in", () => {
    sessionState.session = null;
    renderCard();

    expect(screen.getByText("TELEGRAM$SIGN_IN_PROMPT")).toBeInTheDocument();
    expect(screen.getByTestId("telegram-sign-in")).toBeInTheDocument();
    expect(screen.queryByTestId("telegram-bot-token")).not.toBeInTheDocument();
  });
});
