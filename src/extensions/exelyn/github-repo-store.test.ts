import { beforeEach, describe, expect, it } from "vitest";
import { useExelynGithubRepoStore } from "./github-repo-store";
import type { ExelynGithubRepoSelection } from "./github-api";

const selection: ExelynGithubRepoSelection = {
  owner: "exelyn",
  name: "canvas",
  fullName: "exelyn/canvas",
  defaultBranch: "main",
  branch: "main",
};

describe("useExelynGithubRepoStore", () => {
  beforeEach(() => {
    useExelynGithubRepoStore.setState({
      homeSelection: null,
      conversationSelections: {},
    });
  });

  it("keeps the home pick until it is cleared", () => {
    const { setHomeSelection } = useExelynGithubRepoStore.getState();

    setHomeSelection(selection);
    expect(useExelynGithubRepoStore.getState().homeSelection).toEqual(
      selection,
    );

    setHomeSelection(null);
    expect(useExelynGithubRepoStore.getState().homeSelection).toBeNull();
  });

  it("scopes selections per conversation and drops only the cleared one", () => {
    const { setConversationSelection } = useExelynGithubRepoStore.getState();

    setConversationSelection("conversation-a", selection);
    setConversationSelection("conversation-b", { ...selection, branch: "dev" });

    expect(
      useExelynGithubRepoStore.getState().conversationSelections[
        "conversation-a"
      ],
    ).toEqual(selection);

    setConversationSelection("conversation-a", null);

    const remaining =
      useExelynGithubRepoStore.getState().conversationSelections;
    expect(remaining["conversation-a"]).toBeUndefined();
    expect(remaining["conversation-b"]?.branch).toBe("dev");
  });

  it("clears every selection together for a new account", () => {
    const { setHomeSelection, setConversationSelection, reset } =
      useExelynGithubRepoStore.getState();

    setHomeSelection(selection);
    setConversationSelection("conversation-a", selection);
    reset();

    expect(useExelynGithubRepoStore.getState()).toMatchObject({
      homeSelection: null,
      conversationSelections: {},
    });
  });
});
