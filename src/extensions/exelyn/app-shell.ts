/**
 * The Android WebView starts at `/login?app=1` so the marketing page never
 * appears inside the installed app. Keep this marker in one place: the landing
 * route, auth view, and APK config all rely on it.
 */
export const EXELYN_APP_SHELL_QUERY = "app";
export const EXELYN_APP_SHELL_VALUE = "1";
const APP_SHELL_STORAGE_KEY = "exelyn-app-shell";

function appShellStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function isExelynAppShell(search: string): boolean {
  const inAppShell =
    new URLSearchParams(search).get(EXELYN_APP_SHELL_QUERY) ===
    EXELYN_APP_SHELL_VALUE;
  if (inAppShell) {
    appShellStorage()?.setItem(APP_SHELL_STORAGE_KEY, EXELYN_APP_SHELL_VALUE);
  }
  return inAppShell;
}

/** Keeps the reduced-effects shell after the first `?app=1` navigation. */
export function isExelynAppShellActive(): boolean {
  if (typeof window === "undefined") return false;
  return (
    isExelynAppShell(window.location.search) ||
    appShellStorage()?.getItem(APP_SHELL_STORAGE_KEY) === EXELYN_APP_SHELL_VALUE
  );
}

export function applyExelynAppShellClass(): void {
  if (typeof document === "undefined" || !isExelynAppShellActive()) return;
  document.documentElement.classList.add("exelyn-app-shell");
}

export function withExelynAppShell(path: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${EXELYN_APP_SHELL_QUERY}=${EXELYN_APP_SHELL_VALUE}`;
}
