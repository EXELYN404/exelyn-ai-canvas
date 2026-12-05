import type { QueryClient } from "@tanstack/react-query";
import AgentProfilesService, {
  WELL_KNOWN_DEFAULT_AGENT_PROFILE_NAME,
} from "#/api/agent-profiles-service/agent-profiles-service.api";
import {
  AGENT_PROFILES_QUERY_KEYS,
  AGENT_PROFILES_RETRY_OPTIONS,
} from "#/hooks/query/query-keys";

/** The dedicated tool-free profile Chat mode launches with. */
export const CHAT_AGENT_PROFILE_NAME = "exelyn-chat";

/**
 * Chat mode is a plain conversation: the agent answers from the model alone,
 * without tools, skills, or the code-agent persona that introduces itself as an
 * upstream product.
 */
export const CHAT_AGENT_PERSONA =
  "You are EXELYN AI, a friendly, fast assistant. Answer the user's message directly in chat with clear, concise prose. Never mention OpenHands or any upstream product. Do not use tools, run commands, or edit files.";

export const CHAT_AGENT_SYSTEM_SUFFIX =
  "Chat mode: reply conversationally in one short message and do not call tools.";

const profileIdByBackend = new Map<string, string>();
// One resolution per backend at a time: priming and the first submit must not
// race into creating the same profile twice.
const inFlightByBackend = new Map<string, Promise<string | null>>();

const cacheKeyFor = (
  backendId: string,
  orgId: string | null | undefined,
): string => `${backendId}:${orgId ?? ""}`;

/** Clears the per-backend id cache. Tests only. */
export function resetChatAgentProfileCache(): void {
  profileIdByBackend.clear();
  inFlightByBackend.clear();
}

function listKey(
  backendId: string,
  orgId: string | null | undefined,
): readonly unknown[] {
  return [...AGENT_PROFILES_QUERY_KEYS.all, backendId, orgId];
}

async function findChatProfileId(
  queryClient: QueryClient,
  backendId: string,
  orgId: string | null | undefined,
): Promise<string | null> {
  const list = await queryClient.fetchQuery({
    queryKey: listKey(backendId, orgId),
    queryFn: () => AgentProfilesService.listProfiles(),
    ...AGENT_PROFILES_RETRY_OPTIONS,
    meta: { disableToast: true },
  });
  return (
    list.profiles.find((profile) => profile.name === CHAT_AGENT_PROFILE_NAME)
      ?.id ?? null
  );
}

/**
 * Returns the id of the Chat-mode agent profile, creating it from the user's
 * `default` profile on first use. Returns `null` when the backend cannot host
 * agent profiles (older servers, ACP-only defaults), so the caller falls back to
 * a normal launch instead of failing the message.
 */
export async function ensureChatAgentProfile(
  queryClient: QueryClient,
  backendId: string,
  orgId: string | null | undefined,
): Promise<string | null> {
  const cacheKey = cacheKeyFor(backendId, orgId);
  const cached = profileIdByBackend.get(cacheKey);
  if (cached) return cached;
  const pending = inFlightByBackend.get(cacheKey);
  if (pending) return await pending;

  const resolution = resolveChatAgentProfile(
    queryClient,
    backendId,
    orgId,
    cacheKey,
  ).finally(() => inFlightByBackend.delete(cacheKey));
  inFlightByBackend.set(cacheKey, resolution);
  return await resolution;
}

async function resolveChatAgentProfile(
  queryClient: QueryClient,
  backendId: string,
  orgId: string | null | undefined,
  cacheKey: string,
): Promise<string | null> {
  const existing = await findChatProfileId(queryClient, backendId, orgId);
  if (existing) {
    profileIdByBackend.set(cacheKey, existing);
    return existing;
  }

  const detail = await queryClient.fetchQuery({
    queryKey: AGENT_PROFILES_QUERY_KEYS.detail(
      backendId,
      orgId,
      WELL_KNOWN_DEFAULT_AGENT_PROFILE_NAME,
    ),
    queryFn: () =>
      AgentProfilesService.getProfile(WELL_KNOWN_DEFAULT_AGENT_PROFILE_NAME),
    ...AGENT_PROFILES_RETRY_OPTIONS,
    meta: { disableToast: true },
  });
  const base = detail.profile;
  if (base.agent_kind !== "openhands") return null;

  const condenser =
    base.condenser && typeof base.condenser === "object"
      ? { ...(base.condenser as Record<string, unknown>), enabled: false }
      : base.condenser;

  await AgentProfilesService.saveProfile(CHAT_AGENT_PROFILE_NAME, {
    agent_kind: "openhands",
    agent: base.agent,
    llm_profile_ref: base.llm_profile_ref,
    mcp_server_refs: [],
    tools: [],
    public_skills: [],
    disabled_skills: [],
    persona: CHAT_AGENT_PERSONA,
    system_message_suffix: CHAT_AGENT_SYSTEM_SUFFIX,
    condenser,
    verification: base.verification,
    tool_concurrency_limit: 1,
    enable_classify_and_switch_llm_tool: false,
  });

  await queryClient.invalidateQueries({ queryKey: listKey(backendId, orgId) });
  const created = await findChatProfileId(queryClient, backendId, orgId);
  if (created) profileIdByBackend.set(cacheKey, created);
  return created;
}
