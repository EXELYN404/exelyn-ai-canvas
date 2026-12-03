export type BackendKind = "local" | "cloud";
export type BackendAuthMode = "api-key" | "cookie";

export interface Backend {
  id: string;
  name: string;
  host: string;
  apiKey: string;
  kind: BackendKind;
  authMode?: BackendAuthMode;
  /** Changes whenever connection credentials change, invalidating keyed data. */
  connectionRevision?: number;
  /**
   * Set on the seeded `default-local` entry while the deployment launcher
   * still owns its connection details. The launcher rewrites `host` and
   * `apiKey` when it changes its backend URL (for example when a deployment
   * moves off a retired host); editing either field detaches the entry.
   */
  launcherManaged?: boolean;
  /**
   * Set when `host` reaches a DigitalOcean MARS session — the loopback end
   * of a port-forward tunnel (or the web server's proxy for it). The far end is an
   * ordinary agent-server, so the backend stays `kind: "local"`; this only
   * lets the Managed Agents screen and connection lifecycle recognise it.
   */
  marsSessionId?: string;
  /** The MARS agent config the session was launched from, when known. */
  marsConfigId?: string;
}

export interface BackendSelection {
  backendId: string;
  orgId?: string | null;
}

export interface ResolvedActiveBackend {
  backend: Backend;
  orgId: string | null;
}
