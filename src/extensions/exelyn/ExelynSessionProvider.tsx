import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  takePendingGithubProviderToken,
  type ExelynSession,
} from "./supabase-auth";
import { isSupabaseConfigured } from "./config";
import { ExelynGithub } from "./github";
import { useExelynGithubRepoStore } from "./github-repo-store";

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

  // Selections belong to the signed-in account: never leak them to the next
  // user of the same browser.
  const previousUserId = useRef<string | null>(null);
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (previousUserId.current && previousUserId.current !== userId) {
      useExelynGithubRepoStore.getState().reset();
    }
    previousUserId.current = userId;
  }, [userId]);

  useEffect(() => {
    const unsubscribe = onSessionChange(setSession);
    void initExelynSession()
      .then((nextSession) => {
        setSession(nextSession);
        const providerToken = takePendingGithubProviderToken();
        if (nextSession && providerToken) {
          // The backend stores the GitHub token against this Supabase user;
          // after this the browser no longer holds it.
          void ExelynGithub.connect(
            nextSession.accessToken,
            providerToken,
          ).catch(() => undefined);
        }
      })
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

/** For shared UI that must also render outside the EXELYN session provider. */
export function useOptionalExelynSession(): ExelynSessionContextValue | null {
  return useContext(ExelynSessionContext);
}
