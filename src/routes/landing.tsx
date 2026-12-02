import { redirect } from "react-router";

import LandingPage from "#/extensions/exelyn/landing/LandingPage";
import { isSupabaseConfigured } from "#/extensions/exelyn/config";
import { getSession } from "#/extensions/exelyn/supabase-auth";
import { readPinnedHomeRoute } from "#/hooks/use-pinned-home-route";

/**
 * A signed-in user with a pinned home page keeps their old landing behavior.
 * Signed-out visitors always see the marketing page.
 */
export const clientLoader = () => {
  if (!isSupabaseConfigured || getSession()) {
    const pinnedRoute = readPinnedHomeRoute();
    if (pinnedRoute) return redirect(pinnedRoute);
  }
  return null;
};

export default function LandingRoute() {
  return <LandingPage />;
}
