import { beforeEach, describe, expect, it } from "vitest";

import {
  applyExelynAppShellClass,
  isExelynAppShell,
  isExelynAppShellActive,
  withExelynAppShell,
} from "../../../src/extensions/exelyn/app-shell";

describe("exelyn app shell", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/");
    document.documentElement.className = "";
  });

  it("recognizes the app marker and persists it for later routes", () => {
    expect(isExelynAppShell("?app=1")).toBe(true);
    expect(isExelynAppShell("?app=0")).toBe(false);
    expect(isExelynAppShellActive()).toBe(true);
  });

  it("keeps the marker when building auth links", () => {
    expect(withExelynAppShell("/login")).toBe("/login?app=1");
    expect(withExelynAppShell("/login?next=%2Fchat")).toBe(
      "/login?next=%2Fchat&app=1",
    );
  });

  it("adds the reduced-effects class only inside the app shell", () => {
    applyExelynAppShellClass();
    expect(
      document.documentElement.classList.contains("exelyn-app-shell"),
    ).toBe(false);

    window.history.replaceState({}, "", "/login?app=1");
    applyExelynAppShellClass();
    expect(
      document.documentElement.classList.contains("exelyn-app-shell"),
    ).toBe(true);
  });
});
