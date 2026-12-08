import { redirect } from "react-router";

import LandingPage from "#/extensions/exelyn/landing/LandingPage";
import { isSupabaseConfigured } from "#/extensions/exelyn/config";
import {
  isExelynAppShell,
  withExelynAppShell,
} from "#/extensions/exelyn/app-shell";
import { getSession } from "#/extensions/exelyn/supabase-auth";
import { readPinnedHomeRoute } from "#/hooks/use-pinned-home-route";

/**
 * A signed-in user with a pinned home page keeps their old landing behavior.
 * Signed-out visitors see the marketing page, except inside the Android app,
 * which goes straight to sign-in (or the workspace when already signed in).
 */
export const clientLoader = ({ request }: { request: Request }) => {
  const appShell = isExelynAppShell(new URL(request.url).search);

  if (appShell) {
    return getSession()
      ? redirect("/conversations")
      : redirect(withExelynAppShell("/login"));
  }

  if (!isSupabaseConfigured || getSession()) {
    const pinnedRoute = readPinnedHomeRoute();
    if (pinnedRoute) return redirect(pinnedRoute);
  }
  return null;
};

export default function LandingRoute() {
  return <LandingPage />;
}
