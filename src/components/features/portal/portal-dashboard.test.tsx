import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortalDashboard } from "./portal-dashboard";

const sessionState = vi.hoisted(() => ({
  session: {
    accessToken: "session-token",
    user: { id: "user-1", email: "user@example.com", name: null },
  },
  ready: true,
  configured: true,
}));

const api = vi.hoisted(() => ({
  listPortalKeys: vi.fn(),
  createPortalKey: vi.fn(),
  revokePortalKey: vi.fn(),
  getPortalConfig: vi.fn(),
}));

vi.mock("#/extensions/exelyn/ExelynSessionProvider", () => ({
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

vi.mock("#/extensions/exelyn/portal-api", () => api);

vi.mock("#/utils/custom-toast-handlers", () => ({
  displaySuccessToast: vi.fn(),
  displayErrorToast: vi.fn(),
}));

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

const USAGE = { period: "2026-12", request_count: 4, limit: 2000 };
const CONFIG = {
  base_url: "https://exelyn-ai-cloud.vercel.app/api/v1",
  models: [{ id: "openai/exelyn-v2", object: "model" }],
  default_model: "openai/exelyn-v2",
  models_error: false,
  usage: USAGE,
};
const RECORD = {
  id: "key-1",
  name: "EXELYN AGENT CLI",
  key_prefix: "sk-exelyn-7f8a••••••••0d1e",
  last_used_at: null,
  created_at: "2026-12-08T10:00:00.000Z",
  is_active: true,
};
const PLAINTEXT = `sk-exelyn-7f8a${"a".repeat(40)}0d1e`;

function renderDashboard() {
  return render(
    <MemoryRouter>
      <PortalDashboard />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionState.session = {
    accessToken: "session-token",
    user: { id: "user-1", email: "user@example.com", name: null },
  };
  sessionState.ready = true;
  sessionState.configured = true;
  api.listPortalKeys.mockResolvedValue({ keys: [], usage: USAGE });
  api.getPortalConfig.mockResolvedValue(CONFIG);
  api.createPortalKey.mockResolvedValue({
    key: PLAINTEXT,
    record: RECORD,
    usage: USAGE,
  });
  api.revokePortalKey.mockResolvedValue(undefined);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("PortalDashboard", () => {
  it("generates a token and builds the EXELYN AGENT snippet", async () => {
    renderDashboard();

    fireEvent.click(await screen.findByTestId("portal-generate-key"));

    expect(
      await screen.findByTestId("portal-generated-token"),
    ).toHaveTextContent(PLAINTEXT);
    expect(screen.getByTestId("portal-snippet-agent")).toHaveTextContent(
      `exelyn connect ${PLAINTEXT}`,
    );
    expect(api.createPortalKey).toHaveBeenCalledWith(
      "session-token",
      expect.stringContaining("EXELYN"),
    );
  });

  it("switches to OpenCode config with the proxy model", async () => {
    renderDashboard();

    fireEvent.click(await screen.findByTestId("portal-tab-opencode"));

    const snippet = screen.getByTestId("portal-snippet-opencode");
    expect(snippet).toHaveTextContent(
      '"baseURL": "https://exelyn-ai-cloud.vercel.app/api/v1"',
    );
    expect(snippet).toHaveTextContent('"model": "openai/exelyn-v2"');
  });

  it("revokes a key from the account table", async () => {
    api.listPortalKeys.mockResolvedValue({ keys: [RECORD], usage: USAGE });
    renderDashboard();

    fireEvent.click(await screen.findByTestId(`portal-revoke-${RECORD.id}`));

    await waitFor(() =>
      expect(api.revokePortalKey).toHaveBeenCalledWith(
        "session-token",
        RECORD.id,
      ),
    );
    expect(
      screen.queryByTestId(`portal-key-row-${RECORD.id}`),
    ).not.toBeInTheDocument();
  });
});
