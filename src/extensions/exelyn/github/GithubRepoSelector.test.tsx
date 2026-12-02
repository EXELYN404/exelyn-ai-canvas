import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GithubRepoSelector } from "./GithubRepoSelector";
import { useExelynGithubRepoStore } from "../github-repo-store";
import type { ExelynGithubRepoSelection } from "../github-api";

const mocks = vi.hoisted(() => ({
  session: null as null | { user: { id: string } },
  sessionInfo: vi.fn(),
  listRepos: vi.fn(),
  listBranches: vi.fn(),
  clone: vi.fn(),
  tree: vi.fn(),
  saveConversationSelection: vi.fn(),
  clearConversationSelection: vi.fn(),
  conversationSelection: vi.fn(),
  signInWithGitHub: vi.fn(),
}));

vi.mock("../ExelynSessionProvider", () => ({
  useOptionalExelynSession: () => ({
    session: mocks.session,
    ready: true,
    configured: true,
  }),
}));

vi.mock("../github", () => ({
  ExelynGithub: {
    session: mocks.sessionInfo,
    listRepos: mocks.listRepos,
    listBranches: mocks.listBranches,
    clone: mocks.clone,
    tree: mocks.tree,
    saveConversationSelection: mocks.saveConversationSelection,
    clearConversationSelection: mocks.clearConversationSelection,
    conversationSelection: mocks.conversationSelection,
  },
  describeGithubError: (error: unknown) =>
    error instanceof Error ? error.message : "GitHub error",
}));

vi.mock("../supabase-auth", () => ({
  signInWithGitHub: mocks.signInWithGitHub,
}));

const repository = {
  id: 7,
  name: "canvas",
  full_name: "exelyn/canvas",
  owner: { login: "exelyn", avatar_url: null },
  private: false,
  default_branch: "main",
  description: "Agent Canvas",
  updated_at: "2026-01-01T00:00:00Z",
  html_url: "https://github.com/exelyn/canvas",
  language: "TypeScript",
};

const renderSelector = (
  onSelected = vi.fn(),
  onCleared = vi.fn(),
  conversationId?: string,
) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <GithubRepoSelector
        conversationId={conversationId}
        onSelected={onSelected}
        onCleared={onCleared}
      />
    </QueryClientProvider>,
  );
  return { onSelected, onCleared };
};

describe("GithubRepoSelector", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session = { user: { id: "user-1" } };
    useExelynGithubRepoStore.setState({
      homeSelection: null,
      conversationSelections: {},
    });
    mocks.sessionInfo.mockResolvedValue({
      connected: true,
      login: "exelyn",
      avatar_url: null,
      scopes: ["repo"],
    });
    mocks.listRepos.mockResolvedValue({
      items: [repository],
      total: 1,
      has_more: false,
    });
    mocks.listBranches.mockResolvedValue({
      items: [{ name: "main", protected: true, sha: "abc" }],
    });
    mocks.clone.mockResolvedValue({
      working_dir: "/tmp/exelyn-repos/exelyn__canvas__abc",
      full_name: "exelyn/canvas",
      branch: "main",
    });
    mocks.tree.mockResolvedValue({
      items: [
        { path: "src", type: "tree", size: null },
        { path: "src/app.tsx", type: "blob", size: 10 },
      ],
      truncated: false,
    });
    mocks.saveConversationSelection.mockResolvedValue(undefined);
    mocks.clearConversationSelection.mockResolvedValue({
      repository: null,
      branch: null,
    });
  });

  it("asks the user to connect GitHub when no provider token is stored", async () => {
    mocks.sessionInfo.mockResolvedValue({ connected: false, login: null });
    renderSelector();

    fireEvent.click(screen.getByTestId("github-repo-trigger"));

    expect(await screen.findByTestId("github-connect")).toBeInTheDocument();
  });

  it("stores the chosen branch for home and builds the repository context", async () => {
    const { onSelected } = renderSelector();

    fireEvent.click(screen.getByTestId("github-repo-trigger"));
    fireEvent.click(await screen.findByTestId("github-repo-exelyn/canvas"));
    fireEvent.click(await screen.findByTestId("github-branch-main"));

    await waitFor(() => expect(onSelected).toHaveBeenCalledTimes(1));
    const [selection, context] = onSelected.mock.calls[0] as [
      ExelynGithubRepoSelection,
      string,
    ];
    expect(selection).toMatchObject({
      fullName: "exelyn/canvas",
      branch: "main",
    });
    expect(selection.workingDir).toBeUndefined();
    expect(mocks.clone).not.toHaveBeenCalled();
    expect(context).toContain("Repository: exelyn/canvas");
    expect(context).toContain("- src/app.tsx");
    expect(useExelynGithubRepoStore.getState().homeSelection).toEqual(
      selection,
    );
  });

  it("clones the chosen branch for a conversation before handing over context", async () => {
    const { onSelected } = renderSelector(vi.fn(), vi.fn(), "conversation-1");

    fireEvent.click(screen.getByTestId("github-repo-trigger"));
    fireEvent.click(await screen.findByTestId("github-repo-exelyn/canvas"));
    fireEvent.click(await screen.findByTestId("github-branch-main"));

    await waitFor(() => expect(onSelected).toHaveBeenCalledTimes(1));
    const [selection] = onSelected.mock.calls[0] as [
      ExelynGithubRepoSelection,
      string,
    ];
    expect(selection).toMatchObject({
      fullName: "exelyn/canvas",
      branch: "main",
      workingDir: "/tmp/exelyn-repos/exelyn__canvas__abc",
    });
    expect(mocks.clone).toHaveBeenCalledTimes(1);
    expect(mocks.saveConversationSelection).toHaveBeenCalledWith(
      "conversation-1",
      selection,
    );
  });

  it("clears the stored conversation selection on the server too", async () => {
    const selection: ExelynGithubRepoSelection = {
      owner: "exelyn",
      name: "canvas",
      fullName: "exelyn/canvas",
      defaultBranch: "main",
      branch: "main",
    };
    useExelynGithubRepoStore.setState({
      conversationSelections: { "conversation-1": selection },
    });
    const { onCleared } = renderSelector(vi.fn(), vi.fn(), "conversation-1");

    fireEvent.click(screen.getByTestId("github-repo-clear"));

    await waitFor(() => expect(onCleared).toHaveBeenCalledTimes(1));
    expect(mocks.clearConversationSelection).toHaveBeenCalledWith(
      "conversation-1",
    );
    expect(
      useExelynGithubRepoStore.getState().conversationSelections[
        "conversation-1"
      ],
    ).toBeUndefined();
  });

  it("shows a stored selection and clears it", async () => {
    const selection: ExelynGithubRepoSelection = {
      owner: "exelyn",
      name: "canvas",
      fullName: "exelyn/canvas",
      defaultBranch: "main",
      branch: "dev",
    };
    useExelynGithubRepoStore.setState({ homeSelection: selection });
    const { onCleared } = renderSelector();

    expect(screen.getByTestId("github-repo-trigger")).toHaveTextContent(
      "exelyn/canvas",
    );
    expect(screen.getByText("dev")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("github-repo-clear"));

    await waitFor(() => expect(onCleared).toHaveBeenCalledTimes(1));
    expect(useExelynGithubRepoStore.getState().homeSelection).toBeNull();
  });
});
