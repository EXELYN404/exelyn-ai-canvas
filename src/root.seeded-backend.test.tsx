import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getRegisteredBackends,
  setActiveSelection,
  setRegisteredBackends,
} from "#/api/backend-registry/active-store";
import { __resetHealthStoreForTests } from "#/api/backend-registry/health-store";
import { ONBOARDING_COMPLETED_STORAGE_KEY } from "#/components/features/onboarding/use-onboarding-completion";
import { ActiveBackendProvider } from "#/contexts/active-backend-context";
import { ExelynSessionProvider } from "#/extensions/exelyn";
import App from "#/root";

// The seeded backend below is unreachable, so bootstrap must land on the
// recovery screen — the same state a browser hits after the deployment moves
// its backend host.
vi.mock("#/hooks/query/use-config", () => ({
  useConfig: () => ({
    isPending: false,
    isLoading: false,
    error: Object.assign(new Error("backend down"), {
      name: "AgentServerUnavailableError",
    }),
  }),
}));

vi.mock("#/components/features/backends/manage-backends-modal", () => ({
  ManageBackendsModal: () => <div data-testid="manage-backends-modal" />,
}));

const staleSeededBackend = {
  id: "default-local",
  name: "Local",
  host: "https://retired-host.example",
  apiKey: "retired-key",
  kind: "local" as const,
};

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        path: "/",
        Component: App,
        children: [
          {
            path: "conversations",
            element: <div data-testid="app-outlet-content" />,
          },
        ],
      },
    ],
    { initialEntries: ["/conversations"] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <ExelynSessionProvider>
        <ActiveBackendProvider>
          <RouterProvider router={router} />
        </ActiveBackendProvider>
      </ExelynSessionProvider>
    </QueryClientProvider>,
  );
}

describe("App root — stale seeded backend", () => {
  beforeEach(() => {
    localStorage.clear();
    __resetHealthStoreForTests();
    vi.stubEnv("VITE_BACKEND_BASE_URL", "https://live-backend.example");
    vi.stubEnv("VITE_SESSION_API_KEY", "live-key");
    localStorage.setItem(ONBOARDING_COMPLETED_STORAGE_KEY, "1");
    setRegisteredBackends([staleSeededBackend]);
    setActiveSelection({ backendId: staleSeededBackend.id });
  });

  afterEach(() => {
    setActiveSelection(null);
    setRegisteredBackends([]);
    localStorage.clear();
    __resetHealthStoreForTests();
    vi.unstubAllEnvs();
  });

  it("adopts the launcher's current backend when the seeded entry fails", async () => {
    renderApp();

    await screen.findByTestId("manage-backends-modal");

    expect(getRegisteredBackends()).toEqual([
      expect.objectContaining({
        id: "default-local",
        host: "https://live-backend.example",
        apiKey: "live-key",
        launcherManaged: true,
      }),
    ]);
  });

  it("leaves a backend the user detached from the launcher alone", async () => {
    setRegisteredBackends([{ ...staleSeededBackend, launcherManaged: false }]);
    renderApp();

    await screen.findByTestId("manage-backends-modal");

    expect(getRegisteredBackends()).toEqual([
      expect.objectContaining({
        host: "https://retired-host.example",
        apiKey: "retired-key",
        launcherManaged: false,
      }),
    ]);
  });
});
