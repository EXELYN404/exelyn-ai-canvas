import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import AgentProfilesService from "#/api/agent-profiles-service/agent-profiles-service.api";
import {
  CHAT_AGENT_PERSONA,
  CHAT_AGENT_PROFILE_NAME,
  ensureChatAgentProfile,
  resetChatAgentProfileCache,
} from "#/extensions/exelyn/chat-agent-profile";

const defaultProfile = {
  schema_version: 4,
  agent_kind: "openhands",
  id: "default-id",
  name: "default",
  revision: 0,
  mcp_server_refs: null,
  secret_refs: null,
  integration_refs: null,
  sandbox: null,
  llm_profile_ref: "default",
  agent: "CodeActAgent",
  tools: null,
  persona: null,
  system_message_suffix: null,
  disabled_skills: [],
  public_skills: null,
  condenser: {
    condenser_kind: "llm_summarizing",
    enabled: true,
    max_size: 240,
  },
  verification: {
    critic_enabled: false,
    critic_mode: "finish_and_message",
    enable_iterative_refinement: false,
    critic_threshold: 0.6,
    max_refinement_iterations: 3,
    critic_server_url: null,
    critic_model_name: null,
  },
  enable_classify_and_switch_llm_tool: false,
  meta_profile_ref: null,
  tool_concurrency_limit: 1,
} as const;

function createClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

describe("ensureChatAgentProfile", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetChatAgentProfileCache();
  });

  it("reuses an existing chat profile without writing one", async () => {
    vi.spyOn(AgentProfilesService, "listProfiles").mockResolvedValue({
      active_agent_profile_id: null,
      profiles: [
        {
          id: "chat-id",
          name: CHAT_AGENT_PROFILE_NAME,
          agent_kind: "openhands",
          revision: 0,
          llm_profile_ref: "default",
          mcp_server_refs: [],
        },
      ],
    });
    const save = vi.spyOn(AgentProfilesService, "saveProfile");

    await expect(
      ensureChatAgentProfile(createClient(), "backend-1", null),
    ).resolves.toBe("chat-id");
    expect(save).not.toHaveBeenCalled();
  });

  it("creates a tool-free, branded profile from the default one", async () => {
    const list = vi
      .spyOn(AgentProfilesService, "listProfiles")
      .mockResolvedValueOnce({ active_agent_profile_id: null, profiles: [] })
      .mockResolvedValueOnce({
        active_agent_profile_id: "chat-id",
        profiles: [
          {
            id: "chat-id",
            name: CHAT_AGENT_PROFILE_NAME,
            agent_kind: "openhands",
            revision: 0,
            llm_profile_ref: "default",
            mcp_server_refs: [],
          },
        ],
      });
    vi.spyOn(AgentProfilesService, "getProfile").mockResolvedValue({
      name: "default",
      profile: defaultProfile as never,
    });
    const save = vi
      .spyOn(AgentProfilesService, "saveProfile")
      .mockResolvedValue({ name: CHAT_AGENT_PROFILE_NAME, message: "saved" });

    await expect(
      ensureChatAgentProfile(createClient(), "backend-1", null),
    ).resolves.toBe("chat-id");

    expect(save).toHaveBeenCalledWith(CHAT_AGENT_PROFILE_NAME, {
      agent_kind: "openhands",
      agent: "CodeActAgent",
      llm_profile_ref: "default",
      mcp_server_refs: [],
      tools: [],
      public_skills: [],
      disabled_skills: [],
      persona: CHAT_AGENT_PERSONA,
      system_message_suffix:
        "Chat mode: reply conversationally in one short message and do not call tools.",
      condenser: {
        condenser_kind: "llm_summarizing",
        enabled: false,
        max_size: 240,
      },
      verification: defaultProfile.verification,
      tool_concurrency_limit: 1,
      enable_classify_and_switch_llm_tool: false,
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("shares one resolution between concurrent callers", async () => {
    const list = vi
      .spyOn(AgentProfilesService, "listProfiles")
      .mockResolvedValue({
        active_agent_profile_id: null,
        profiles: [
          {
            id: "chat-id",
            name: CHAT_AGENT_PROFILE_NAME,
            agent_kind: "openhands",
            revision: 0,
            llm_profile_ref: "default",
            mcp_server_refs: [],
          },
        ],
      });
    const client = createClient();

    const resolved = await Promise.all([
      ensureChatAgentProfile(client, "backend-1", null),
      ensureChatAgentProfile(client, "backend-1", null),
    ]);

    expect(resolved).toEqual(["chat-id", "chat-id"]);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("falls back to a normal launch when the default profile is not an OpenHands agent", async () => {
    vi.spyOn(AgentProfilesService, "listProfiles").mockResolvedValue({
      active_agent_profile_id: null,
      profiles: [],
    });
    vi.spyOn(AgentProfilesService, "getProfile").mockResolvedValue({
      name: "default",
      profile: { ...defaultProfile, agent_kind: "acp" } as never,
    });
    const save = vi.spyOn(AgentProfilesService, "saveProfile");

    await expect(
      ensureChatAgentProfile(createClient(), "backend-1", null),
    ).resolves.toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});
