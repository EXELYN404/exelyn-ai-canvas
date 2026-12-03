import { http, HttpResponse } from "msw";

// Block the PostHog ingestion endpoints so mock-mode builds never send
// analytics events.
export const ANALYTICS_HANDLERS = [
  http.post("https://us.i.posthog.com/*", async () =>
    HttpResponse.json(null, { status: 200 }),
  ),
];
