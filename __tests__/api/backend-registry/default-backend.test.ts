import { describe, expect, it } from "vitest";
import {
  makeDefaultLocalBackend,
  SEEDED_DEFAULT_BACKEND_ID,
  shouldAdoptLauncherBackend,
} from "#/api/backend-registry/default-backend";
import type { Backend } from "#/api/backend-registry/types";

const launcherBackend: Backend = {
  id: SEEDED_DEFAULT_BACKEND_ID,
  name: "Local",
  host: "https://live-backend.example",
  apiKey: "live-key",
  kind: "local",
  launcherManaged: true,
};

describe("shouldAdoptLauncherBackend", () => {
  it("adopts the launcher host for a stale seeded entry", () => {
    const staleSeededBackend: Backend = {
      id: SEEDED_DEFAULT_BACKEND_ID,
      name: "Local",
      host: "https://retired-host.example",
      apiKey: "retired-key",
      kind: "local",
    };

    expect(
      shouldAdoptLauncherBackend(staleSeededBackend, launcherBackend),
    ).toBe(true);
  });

  it("leaves an entry the user detached from the launcher alone", () => {
    const detachedBackend: Backend = {
      id: SEEDED_DEFAULT_BACKEND_ID,
      name: "My own backend",
      host: "https://mine.example",
      apiKey: "my-key",
      kind: "local",
      launcherManaged: false,
    };

    expect(shouldAdoptLauncherBackend(detachedBackend, launcherBackend)).toBe(
      false,
    );
  });

  it("does nothing when the seeded entry already matches the launcher", () => {
    expect(
      shouldAdoptLauncherBackend(
        { ...launcherBackend, launcherManaged: undefined },
        launcherBackend,
      ),
    ).toBe(false);
  });

  it("ignores backends outside the seeded slot", () => {
    expect(
      shouldAdoptLauncherBackend(
        { ...launcherBackend, id: "custom-local" },
        launcherBackend,
      ),
    ).toBe(false);
  });

  it("ignores cloud backends", () => {
    expect(
      shouldAdoptLauncherBackend(
        { ...launcherBackend, kind: "cloud" },
        launcherBackend,
      ),
    ).toBe(false);
  });

  it("does nothing when the launcher provides no backend", () => {
    expect(shouldAdoptLauncherBackend(launcherBackend, null)).toBe(false);
  });

  it("builds a launcher-managed default backend from the environment", () => {
    expect(makeDefaultLocalBackend()).toMatchObject({
      id: SEEDED_DEFAULT_BACKEND_ID,
      launcherManaged: true,
    });
  });
});
