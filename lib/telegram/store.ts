import { serviceFetch } from "../supabase/server.js";

export interface TelegramSetupRow {
  id: string;
  user_id: string;
  setup_id: string;
  bot_id: number | null;
  bot_username: string | null;
  bot_token: string;
  webhook_secret: string;
  allowed_chat_ids: string;
  working_dir: string;
  agent_profile: string;
  created_at: string;
  updated_at: string;
}

export type TelegramSetupInput = Omit<
  TelegramSetupRow,
  "id" | "created_at" | "updated_at"
>;

async function firstRow(response: Response): Promise<TelegramSetupRow | null> {
  if (!response.ok) return null;
  const rows = (await response.json().catch(() => [])) as TelegramSetupRow[];
  return rows[0] ?? null;
}

export async function getTelegramSetupByUser(
  userId: string,
): Promise<TelegramSetupRow | null> {
  const response = await serviceFetch(
    `/exelyn_telegram_setups?user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
  );
  return firstRow(response);
}

export async function getTelegramSetupById(
  setupId: string,
): Promise<TelegramSetupRow | null> {
  const response = await serviceFetch(
    `/exelyn_telegram_setups?setup_id=eq.${encodeURIComponent(setupId)}&select=*&limit=1`,
  );
  return firstRow(response);
}

export async function saveTelegramSetup(
  input: TelegramSetupInput,
): Promise<TelegramSetupRow | null> {
  const response = await serviceFetch(
    "/exelyn_telegram_setups?on_conflict=user_id",
    {
      method: "POST",
      headers: {
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify([input]),
    },
  );
  return firstRow(response);
}

export async function updateTelegramAllowlist(
  userId: string,
  allowedChatIds: string,
): Promise<TelegramSetupRow | null> {
  const response = await serviceFetch(
    `/exelyn_telegram_setups?user_id=eq.${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        allowed_chat_ids: allowedChatIds,
        updated_at: new Date().toISOString(),
      }),
    },
  );
  return firstRow(response);
}

export async function deleteTelegramSetup(userId: string): Promise<void> {
  await serviceFetch(
    `/exelyn_telegram_setups?user_id=eq.${encodeURIComponent(userId)}`,
    { method: "DELETE" },
  );
}
