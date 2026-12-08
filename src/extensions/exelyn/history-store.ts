import {
  EXELYN_SUPABASE_ANON_KEY,
  EXELYN_SUPABASE_URL,
  isSupabaseConfigured,
} from "./config";
import { getAccessToken } from "./supabase-auth";

/**
 * Conversation history and workspace settings in Supabase Postgres.
 *
 * Rows are scoped by `user_id` and guarded by RLS (see
 * supabase/migrations/0001_exelyn_workspace.sql), so the anon key is enough to
 * read only the signed-in user's own data.
 */
export interface StoredConversation {
  id: string;
  title: string;
  backendId: string | null;
  messages: unknown[];
  updatedAt: string;
}

const table = (name: string) => `${EXELYN_SUPABASE_URL}/rest/v1/${name}`;

// A delete can race the unmount flush of the conversation it just removed.
const deletedConversationIds = new Set<string>();

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAccessToken();
  if (!token) throw new Error("Not signed in");
  return {
    apikey: EXELYN_SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

export async function saveConversation(
  conversation: StoredConversation,
): Promise<void> {
  if (!isSupabaseConfigured) return;
  if (deletedConversationIds.has(conversation.id)) return;
  const token = await getAccessToken();
  if (!token) throw new Error("Not signed in");
  const response = await fetch(table("exelyn_conversations"), {
    method: "POST",
    headers: {
      ...(await authHeaders()),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([
      {
        id: conversation.id,
        title: conversation.title,
        backend_id: conversation.backendId,
        messages: conversation.messages,
        updated_at: new Date().toISOString(),
      },
    ]),
  });
  if (!response.ok) {
    throw new Error(`Supabase history write failed (${response.status})`);
  }
}

export async function listConversations(): Promise<StoredConversation[]> {
  if (!isSupabaseConfigured) return [];
  const response = await fetch(
    `${table("exelyn_conversations")}?select=id,title,backend_id,messages,updated_at&order=updated_at.desc&limit=100`,
    { headers: await authHeaders() },
  );
  if (!response.ok) return [];
  const rows = (await response.json()) as Array<{
    id: string;
    title: string;
    backend_id: string | null;
    messages: unknown[];
    updated_at: string;
  }>;
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    backendId: row.backend_id,
    messages: row.messages,
    updatedAt: row.updated_at,
  }));
}

export async function deleteConversation(id: string): Promise<void> {
  deletedConversationIds.add(id);
  if (!isSupabaseConfigured) return;
  await fetch(
    `${table("exelyn_conversations")}?id=eq.${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: await authHeaders(),
    },
  );
}

export async function saveSettings(settings: Record<string, unknown>) {
  if (!isSupabaseConfigured) return;
  await fetch(table("exelyn_settings"), {
    method: "POST",
    headers: {
      ...(await authHeaders()),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([{ settings, updated_at: new Date().toISOString() }]),
  });
}

export async function loadSettings(): Promise<Record<string, unknown> | null> {
  if (!isSupabaseConfigured) return null;
  const response = await fetch(
    `${table("exelyn_settings")}?select=settings&limit=1`,
    { headers: await authHeaders() },
  );
  if (!response.ok) return null;
  const rows = (await response.json()) as Array<{
    settings: Record<string, unknown>;
  }>;
  return rows[0]?.settings ?? null;
}
