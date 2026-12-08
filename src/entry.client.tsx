/**
 * By default, Remix will handle hydrating your app on the client for you.
 * You are free to delete this file if you'd like to, but if you ever want it revealed again, you can run `npx remix reveal` ✨
 * For more information, see https://remix.run/file-conventions/entry.client
 */

import "./utils/abort-signal-polyfill";
import { HydratedRouter } from "react-router/dom";
import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import {
  AgentServerUIProviders,
  DEFAULT_AGENT_SERVER_ANALYTICS,
} from "./components/providers";
import { installMarsWebBridge } from "./api/mars/mars-web-bridge";
import { waitForI18n } from "./i18n";
import { shouldStartMockWorker } from "./mocks/should-start-mock-worker";
import { withBasePathSlash } from "./utils/base-path-url";
import { ExelynSessionProvider } from "./extensions/exelyn";
import { applyExelynAppShellClass } from "./extensions/exelyn/app-shell";
import { SandboxModeProvider } from "./context/sandbox-mode-context";
import { installTransientRetry } from "./api/transient-retry";
import { ONBOARDING_COMPLETED_STORAGE_KEY } from "./components/features/onboarding/use-onboarding-completion";

// Sign-in lands on the bare base path; the router only matches it with a
// trailing slash, so add the slash before hydrating.
const slashedUrl = withBasePathSlash(window.location, import.meta.env.BASE_URL);
if (slashedUrl) {
  window.history.replaceState(window.history.state, "", slashedUrl);
}

installTransientRetry();
applyExelynAppShellClass();

// EXELYN AI ships with the default LLM already configured server-side, so the
// first-run setup flow is redundant: it stays available in Settings only.
try {
  window.localStorage.setItem(ONBOARDING_COMPLETED_STORAGE_KEY, "1");
} catch {
  // Private mode without storage keeps the modal; nothing to do here.
}

async function prepareApp() {
  // DigitalOcean Managed Agents in the browser: present only when the server
  // this page came from hosts the MARS bridge (scripts/mars-web-bridge.mjs).
  // Must settle before render — the UI reads `window.marsBridge` synchronously.
  // i18n is capped so a slow locale request never holds the first paint; the
  // instance keeps loading and re-renders translated text when it lands.
  await Promise.all([
    Promise.race([
      waitForI18n().catch(() => null),
      new Promise((resolve) => setTimeout(resolve, 400)),
    ]),
    installMarsWebBridge(),
  ]);

  if (shouldStartMockWorker()) {
    const { worker } = await import("./mocks/browser");

    await worker.start({
      onUnhandledFrame: "bypass",
    });
  }

  if (import.meta.env.DEV) {
    const { installPendingChatPreview } =
      await import("./dev/seed-pending-chat-preview");
    installPendingChatPreview();
  }
}

prepareApp().then(() =>
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <AgentServerUIProviders
          analytics={DEFAULT_AGENT_SERVER_ANALYTICS}
          withStyleRoot={false}
        >
          <ExelynSessionProvider>
            <SandboxModeProvider>
              <HydratedRouter />
            </SandboxModeProvider>
          </ExelynSessionProvider>
        </AgentServerUIProviders>
      </StrictMode>,
    );
  }),
);
