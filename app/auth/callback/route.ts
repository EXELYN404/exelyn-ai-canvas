// Adapted handler (Web Request/Response). In this React Router project, OAuth
// redirect completion happens client-side via completeOAuthRedirect; this route
// exists for compatibility with the requested Next.js-style path.
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/conversations";
  // Redirect back to the app; client-side completes the session.
  const redirect = new URL(next, url.origin);
  if (code) redirect.searchParams.set("code", code);
  return Response.redirect(redirect.toString(), 302);
}
