import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ExelynGithubRepoSelection } from "./github-api";

/**
 * The GitHub repository context the user picked. Home keeps one selection for
 * the next conversation; a conversation keeps its own so switching away and
 * back preserves it even before the backend answers.
 */
interface ExelynGithubRepoState {
  homeSelection: ExelynGithubRepoSelection | null;
  conversationSelections: Record<string, ExelynGithubRepoSelection>;
  setHomeSelection: (selection: ExelynGithubRepoSelection | null) => void;
  setConversationSelection: (
    conversationId: string,
    selection: ExelynGithubRepoSelection | null,
  ) => void;
  reset: () => void;
}

export const useExelynGithubRepoStore = create<ExelynGithubRepoState>()(
  persist(
    (set) => ({
      homeSelection: null,
      conversationSelections: {},
      setHomeSelection: (selection) => set({ homeSelection: selection }),
      setConversationSelection: (conversationId, selection) =>
        set((state) => {
          const conversationSelections = { ...state.conversationSelections };
          if (selection) conversationSelections[conversationId] = selection;
          else delete conversationSelections[conversationId];
          return { conversationSelections };
        }),
      reset: () => set({ homeSelection: null, conversationSelections: {} }),
    }),
    {
      name: "exelyn.github.repo.v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        homeSelection: state.homeSelection,
        conversationSelections: state.conversationSelections,
      }),
    },
  ),
);
