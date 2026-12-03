import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useOptionalExelynSession } from "#/extensions/exelyn/ExelynSessionProvider";
import {
  DEFAULT_SANDBOX_MODE,
  useSandboxModeStore,
  type SandboxMode,
} from "#/stores/sandbox-mode-store";

export interface SandboxModeContextValue {
  mode: SandboxMode;
  isSandpack: boolean;
  isE2B: boolean;
  isLocalPreview: boolean;
  setMode: (mode: SandboxMode) => void;
}

const SandboxModeContext = createContext<SandboxModeContextValue | null>(null);

/**
 * Keeps the execution-mode store scoped to the signed-in Supabase user.
 * Without a session (embedded canvas / tests) it stays anonymous and Sandpack.
 */
export function SandboxModeProvider({ children }: { children: ReactNode }) {
  const session = useOptionalExelynSession();
  const userId = session?.session?.user.id ?? null;
  const mode = useSandboxModeStore((state) => state.mode);
  const setMode = useSandboxModeStore((state) => state.setMode);

  useEffect(() => {
    useSandboxModeStore.getState().setScope(userId);
  }, [userId]);

  const value = useMemo<SandboxModeContextValue>(
    () => ({
      mode,
      isSandpack: mode === "sandpack",
      isE2B: mode === "e2b",
      isLocalPreview: mode === "local_preview",
      setMode,
    }),
    [mode, setMode],
  );

  return (
    <SandboxModeContext.Provider value={value}>
      {children}
    </SandboxModeContext.Provider>
  );
}

export function useSandboxMode(): SandboxModeContextValue {
  const context = useContext(SandboxModeContext);
  const storeMode = useSandboxModeStore((state) => state.mode);
  const storeSetMode = useSandboxModeStore((state) => state.setMode);

  if (context) return context;
  return {
    mode: storeMode ?? DEFAULT_SANDBOX_MODE,
    isSandpack: storeMode === "sandpack",
    isE2B: storeMode === "e2b",
    isLocalPreview: storeMode === "local_preview",
    setMode: storeSetMode,
  };
}
