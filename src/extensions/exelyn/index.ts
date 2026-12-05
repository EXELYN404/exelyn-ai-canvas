export {
  ExelynSessionProvider,
  useExelynSession,
} from "./ExelynSessionProvider";
export {
  completeOAuthRedirect,
  describeAuthError,
  getAccessToken,
  getSession,
  initExelynSession,
  onSessionChange,
  refreshSession,
  signInWithGitHub,
  signInWithMicrosoft,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  type ExelynSession,
  type ExelynUser,
} from "./supabase-auth";
export {
  deleteConversation,
  listConversations,
  loadSettings,
  saveConversation,
  saveSettings,
  type StoredConversation,
} from "./history-store";
export { ExelynHistorySync } from "./history-sync";
export {
  EXELYN_BACKEND_URL,
  EXELYN_SESSION_API_KEY,
  EXELYN_SUPABASE_ANON_KEY,
  EXELYN_SUPABASE_URL,
  isSupabaseConfigured,
} from "./config";
