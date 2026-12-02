import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  getSession,
  initExelynSession,
  onSessionChange,
  signInWithGitHub,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  type ExelynSession,
} from "./supabase-auth";
import { isSupabaseConfigured } from "./config";

interface ExelynSessionContextValue {
  session: ExelynSession | null;
  ready: boolean;
  configured: boolean;
  signIn: () => void;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signUpWithPassword: (
    email: string,
    password: string,
    name?: string,
  ) => Promise<void>;
  signOut: () => Promise<void>;
}

const ExelynSessionContext = createContext<ExelynSessionContextValue | null>(
  null,
);

/**
 * Holds the Supabase session for the whole canvas. Mounted above the router so
 * every route — and the history store — sees the same signed-in user.
 */
export function ExelynSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ExelynSession | null>(() =>
    getSession(),
  );
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    const unsubscribe = onSessionChange(setSession);
    void initExelynSession()
      .then(setSession)
      .finally(() => setReady(true));
    return () => {
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(() => signInWithGitHub(), []);
  const value = useMemo<ExelynSessionContextValue>(
    () => ({
      session,
      ready,
      configured: isSupabaseConfigured,
      signIn,
      signInWithPassword: async (email, password) => {
        await signInWithPassword(email, password);
      },
      signUpWithPassword: async (email, password, name) => {
        await signUpWithPassword(email, password, name);
      },
      signOut,
    }),
    [session, ready, signIn],
  );

  return (
    <ExelynSessionContext.Provider value={value}>
      {children}
    </ExelynSessionContext.Provider>
  );
}

export function useExelynSession(): ExelynSessionContextValue {
  const value = useContext(ExelynSessionContext);
  if (!value) {
    throw new Error(
      "useExelynSession must be used inside ExelynSessionProvider",
    );
  }
  return value;
}
