import { LogOut } from "lucide-react";

import { useOptionalExelynSession } from "./ExelynSessionProvider";

/**
 * Account chip for the EXELYN Supabase session. Renders nothing when the
 * deployment runs without Supabase, so local/upstream builds keep their
 * existing sidebar.
 */
export function ExelynAccountTile() {
  const exelynSession = useOptionalExelynSession();
  if (!exelynSession?.configured || !exelynSession.session) return null;
  const { session, signOut } = exelynSession;

  const label = session.user.name || session.user.email || "Signed in";
  const initial = label.trim().charAt(0)?.toUpperCase() ?? "?";

  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
      <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-700 text-[10px] font-semibold text-zinc-100">
        {session.user.avatarUrl ? (
          <img
            src={session.user.avatarUrl}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          initial
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-medium text-zinc-200">
          {label}
        </span>
        {session.user.email && session.user.email !== label ? (
          <span className="block truncate text-[9.5px] text-zinc-500">
            {session.user.email}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        onClick={() => void signOut()}
        aria-label="Sign out"
        title="Sign out"
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-100"
      >
        <LogOut size={13} />
      </button>
    </div>
  );
}
