import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortalConnect } from "./portal-connect";

const sessionState = vi.hoisted(() => ({
  session: {
    accessToken: "session-token",
    user: { id: "user-1", email: "user@example.com", name: null },
  },
  ready: true,
  configured: true,
}));

const api = vi.hoisted(() => ({
  lookupDeviceCode: vi.fn(),
  approveDeviceCode: vi.fn(),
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

vi.mock("#/extensions/exelyn/portal-api", () => ({
  ...api,
  normalizeDeviceCode: (value: string) => {
    const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const body = compact.startsWith("EXLN") ? compact.slice(4) : compact;
    return /^[A-Z0-9]{4}$/.test(body) ? `EXLN-${body}` : null;
  },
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

const DEVICE = {
  user_code: "EXLN-8492",
  client_name: "EXELYN AGENT",
  status: "pending" as const,
  expires_at: "2099-01-01T00:00:00.000Z",
};

function renderConnect() {
  return render(
    <MemoryRouter initialEntries={["/connect?code=EXLN-8492"]}>
      <PortalConnect />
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
  api.lookupDeviceCode.mockResolvedValue(DEVICE);
  api.approveDeviceCode.mockResolvedValue({ status: "approved" });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("PortalConnect", () => {
  it("approves a device code and shows the success message", async () => {
    renderConnect();

    expect(await screen.findByText("EXLN-8492")).toBeInTheDocument();
    expect(screen.getByText("EXELYN AGENT")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("connect-approve"));

    await waitFor(() =>
      expect(api.approveDeviceCode).toHaveBeenCalledWith(
        "session-token",
        "EXLN-8492",
        "approve",
      ),
    );
    expect(await screen.findByTestId("connect-success")).toBeInTheDocument();
  });

  it("denies a device code without creating a key", async () => {
    api.approveDeviceCode.mockResolvedValue({ status: "denied" });
    renderConnect();

    fireEvent.click(await screen.findByTestId("connect-deny"));

    await waitFor(() =>
      expect(api.approveDeviceCode).toHaveBeenCalledWith(
        "session-token",
        "EXLN-8492",
        "deny",
      ),
    );
    expect(await screen.findByTestId("connect-denied")).toBeInTheDocument();
  });
});
