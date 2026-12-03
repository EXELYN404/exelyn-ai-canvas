import type { Backend } from "#/api/backend-registry/types";
import { isUpstreamBrandHost } from "#/extensions/exelyn/branding";

/**
 * The cloud instance's Settings > Integrations page. `org` is consumed by the
 * cloud settings loader so the page opens on the org that is active here
 * instead of the cloud's last-used org. Returns null for upstream hosts so the
 * canvas never navigates into the upstream product.
 */
export function cloudIntegrationsUrl(
  backend: Pick<Backend, "host">,
  orgId?: string | null,
): string | null {
  if (isUpstreamBrandHost(backend.host)) return null;
  const orgQuery = orgId ? `?org=${encodeURIComponent(orgId)}` : "";
  return `${backend.host.replace(/\/+$/, "")}/settings/integrations${orgQuery}`;
}
