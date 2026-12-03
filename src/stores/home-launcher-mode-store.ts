import { create } from "zustand";

export type HomeLauncherMode = "agent" | "chat";

interface HomeLauncherModeState {
  mode: HomeLauncherMode;
  setMode: (mode: HomeLauncherMode) => void;
}

/** The home launcher mode, shared so the sidebar can open Chat directly. */
export const useHomeLauncherModeStore = create<HomeLauncherModeState>()(
  (set) => ({
    mode: "agent",
    setMode: (mode) => set({ mode }),
  }),
);
