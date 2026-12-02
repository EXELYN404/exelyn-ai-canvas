import {
  ExelynGithubError,
  clearGithubSession,
  cloneGithubRepo,
  deleteGithubConversationSelection,
  getGithubConversationSelection,
  getGithubSession,
  getGithubTree,
  listGithubBranches,
  listGithubRepos,
  saveGithubConversationSelection,
  saveGithubToken,
  type ExelynGithubConversationSelection,
  type ExelynGithubRepoSelection,
} from "./github-api";
import { getAccessToken } from "./supabase-auth";

async function requireAccessToken(): Promise<string> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new ExelynGithubError(
      "Sesi login tidak ditemukan. Masuk lagi untuk menghubungkan GitHub.",
      401,
      "not_authenticated",
    );
  }
  return accessToken;
}

/** A short, actionable sentence for a failed GitHub or clone request. */
export function describeGithubError(error: unknown): string {
  if (error instanceof ExelynGithubError) {
    switch (error.code) {
      case "not_authenticated":
        return "Sesi login sudah berakhir. Silakan masuk lagi.";
      case "github_not_connected":
        return "Hubungkan akun GitHub dulu untuk melihat repositori.";
      case "github_token_invalid":
        return "Token GitHub sudah tidak berlaku. Hubungkan ulang akun GitHub.";
      case "github_rate_limited":
        return error.resetAt
          ? `Batas API GitHub tercapai. Coba lagi setelah ${new Date(
              error.resetAt * 1000,
            ).toLocaleTimeString("id-ID")}.`
          : "Batas API GitHub tercapai. Coba lagi beberapa menit lagi.";
      case "github_forbidden":
        return "Akses repositori ditolak. Setujui izin `repo` saat menghubungkan GitHub.";
      case "github_unreachable":
        return "Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.";
      case "clone_failed":
        return "Gagal mengunduh repositori. Pastikan akses dan branch masih tersedia.";
      default:
        return error.message;
    }
  }
  return error instanceof Error
    ? error.message
    : "Terjadi kesalahan. Coba lagi.";
}

export const ExelynGithub = {
  async session() {
    return getGithubSession(await requireAccessToken());
  },

  /** Hands the OAuth provider token to the backend once; it is never stored here. */
  async connect(accessToken: string, providerToken: string) {
    return saveGithubToken(accessToken, providerToken);
  },

  async disconnect() {
    await clearGithubSession(await requireAccessToken());
  },

  async listRepos(query = "", page = 1) {
    return listGithubRepos(await requireAccessToken(), query, page);
  },

  async listBranches(owner: string, repo: string) {
    return listGithubBranches(await requireAccessToken(), owner, repo);
  },

  async tree(owner: string, repo: string, branch: string) {
    return getGithubTree(await requireAccessToken(), owner, repo, branch);
  },

  async clone(selection: ExelynGithubRepoSelection) {
    return cloneGithubRepo(await requireAccessToken(), selection);
  },

  async conversationSelection(
    conversationId: string,
  ): Promise<ExelynGithubConversationSelection> {
    return getGithubConversationSelection(
      await requireAccessToken(),
      conversationId,
    );
  },

  async saveConversationSelection(
    conversationId: string,
    selection: ExelynGithubRepoSelection,
  ) {
    return saveGithubConversationSelection(
      await requireAccessToken(),
      conversationId,
      selection,
    );
  },

  async clearConversationSelection(conversationId: string) {
    return deleteGithubConversationSelection(
      await requireAccessToken(),
      conversationId,
    );
  },
};
