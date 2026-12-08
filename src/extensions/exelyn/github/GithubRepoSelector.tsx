import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Lock, Search, X } from "lucide-react";
import { LoadingSpinner } from "#/components/shared/loading-spinner";
import { useOptionalExelynSession } from "../ExelynSessionProvider";
import { describeGithubError, ExelynGithub } from "../github";
import type {
  ExelynGithubBranch,
  ExelynGithubRepo,
  ExelynGithubRepoSelection,
} from "../github-api";
import { buildRepoContext } from "../github-context";
import { useExelynGithubRepoStore } from "../github-repo-store";
import { signInWithGitHub } from "../supabase-auth";
import { GithubIcon } from "../landing/GithubIcon";

interface ActiveRepository {
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  branch: string;
}

interface WorkingRepository {
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
}

interface GithubRepoSelectorProps {
  variant?: "home" | "icon";
  conversationId?: string;
  /** Shown before the backend answers, e.g. the conversation's repo tag. */
  initialRepository?: ActiveRepository | null;
  /** Fired after the selection is saved; conversations are cloned first. */
  onSelected?: (
    selection: ExelynGithubRepoSelection,
    context: string,
  ) => void | Promise<void>;
  /** Fired when the user clears the selection. */
  onCleared?: () => void | Promise<void>;
}

function useDebounced(value: string, delay = 300): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function RepoListSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-3" data-testid="github-repo-loading">
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          className="flex animate-pulse flex-col gap-1.5 rounded-lg border border-border/60 p-2.5"
        >
          <div className="h-3 w-2/3 rounded bg-surface-raised" />
          <div className="h-2 w-1/2 rounded bg-surface-raised" />
        </div>
      ))}
    </div>
  );
}

export function GithubRepoSelector({
  variant = "home",
  conversationId,
  initialRepository = null,
  onSelected,
  onCleared,
}: GithubRepoSelectorProps) {
  const exelynSession = useOptionalExelynSession();
  const session = exelynSession?.session ?? null;
  const ready = exelynSession?.ready ?? false;
  const configured = exelynSession?.configured ?? false;
  const homeSelection = useExelynGithubRepoStore(
    (state) => state.homeSelection,
  );
  const setHomeSelection = useExelynGithubRepoStore(
    (state) => state.setHomeSelection,
  );
  const storedSelection = useExelynGithubRepoStore((state) =>
    conversationId ? state.conversationSelections[conversationId] : null,
  );
  const setConversationSelection = useExelynGithubRepoStore(
    (state) => state.setConversationSelection,
  );

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [workingRepo, setWorkingRepo] = useState<WorkingRepository | null>(
    null,
  );
  const [isCloning, setIsCloning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const active: ActiveRepository | null = conversationId
    ? (storedSelection ?? initialRepository)
    : homeSelection;

  const sessionQuery = useQuery({
    queryKey: ["exelyn", "github", "session", session?.user.id ?? null],
    queryFn: () => ExelynGithub.session(),
    enabled: isOpen && !!session,
    staleTime: 30_000,
    retry: false,
  });

  const remoteConversation = useQuery({
    queryKey: ["exelyn", "github", "conversation", conversationId],
    queryFn: () => ExelynGithub.conversationSelection(conversationId as string),
    enabled: Boolean(conversationId) && isOpen && !storedSelection,
    retry: false,
  });

  useEffect(() => {
    const repository = remoteConversation.data?.repository;
    const branch = remoteConversation.data?.branch;
    if (conversationId && repository && branch && !storedSelection) {
      setConversationSelection(conversationId, {
        owner: repository.owner,
        name: repository.name,
        fullName: repository.full_name,
        defaultBranch: repository.default_branch,
        branch,
      });
    }
  }, [
    conversationId,
    remoteConversation.data,
    setConversationSelection,
    storedSelection,
  ]);

  const debouncedQuery = useDebounced(query);
  const reposQuery = useQuery({
    queryKey: [
      "exelyn",
      "github",
      "repos",
      sessionQuery.data?.login ?? null,
      debouncedQuery,
    ],
    queryFn: () => ExelynGithub.listRepos(debouncedQuery),
    enabled: isOpen && !!sessionQuery.data?.connected && !workingRepo,
    staleTime: 60_000,
    retry: false,
  });

  const branchesQuery = useQuery({
    queryKey: [
      "exelyn",
      "github",
      "branches",
      workingRepo?.fullName ?? null,
      workingRepo?.owner ?? null,
      workingRepo?.name ?? null,
    ],
    queryFn: () =>
      ExelynGithub.listBranches(
        workingRepo?.owner as string,
        workingRepo?.name as string,
      ),
    enabled: isOpen && !!workingRepo,
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    searchRef.current?.focus();
    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !sessionQuery.data?.connected) return;
    const queryError = reposQuery.error ?? branchesQuery.error;
    if (queryError) setError(describeGithubError(queryError));
  }, [
    isOpen,
    sessionQuery.data?.connected,
    reposQuery.error,
    branchesQuery.error,
  ]);

  const branches = useMemo(() => {
    const items = branchesQuery.data?.items ?? [];
    const defaultBranch = workingRepo?.defaultBranch;
    return [...items].sort((a, b) => {
      if (a.name === defaultBranch) return -1;
      if (b.name === defaultBranch) return 1;
      if (a.name === "main" || a.name === "master") return -1;
      if (b.name === "main" || b.name === "master") return 1;
      return a.name.localeCompare(b.name);
    });
  }, [branchesQuery.data?.items, workingRepo?.defaultBranch]);

  const resetPanel = () => {
    setQuery("");
    setWorkingRepo(null);
    setError(null);
    setIsCloning(false);
  };

  const toggleOpen = () => {
    setIsOpen((open) => {
      if (!open) {
        resetPanel();
        if (active) {
          setWorkingRepo({
            owner: active.owner,
            name: active.name,
            fullName: active.fullName,
            defaultBranch: active.defaultBranch,
          });
        }
      }
      return !open;
    });
  };

  const chooseRepository = (repo: ExelynGithubRepo) => {
    setError(null);
    setWorkingRepo({
      owner: repo.owner.login,
      name: repo.name,
      fullName: repo.full_name,
      defaultBranch: repo.default_branch || "main",
    });
  };

  const confirmBranch = async (branch: ExelynGithubBranch) => {
    if (!workingRepo || isCloning) return;
    setError(null);
    setIsCloning(true);
    try {
      const selection: ExelynGithubRepoSelection = {
        owner: workingRepo.owner,
        name: workingRepo.name,
        fullName: workingRepo.fullName,
        defaultBranch: workingRepo.defaultBranch,
        branch: branch.name,
      };

      if (conversationId) {
        // The conversation workspace cannot be swapped, so clone now: the
        // agent receives the checkout path in the context message.
        const clone = await ExelynGithub.clone(selection);
        selection.workingDir = clone.working_dir;
      }

      const tree = await ExelynGithub.tree(
        selection.owner,
        selection.name,
        selection.branch,
      ).catch(() => null);
      const context = buildRepoContext(
        selection,
        (tree?.items ?? [])
          .filter((entry) => entry.type === "blob")
          .map((entry) => entry.path),
      );

      if (conversationId) {
        await ExelynGithub.saveConversationSelection(
          conversationId,
          selection,
        ).catch(() => undefined);
        setConversationSelection(conversationId, selection);
      } else {
        // Home clones right before the launch, when the branch is final.
        setHomeSelection(selection);
      }

      await onSelected?.(selection, context);
      setIsOpen(false);
      resetPanel();
    } catch (cloneError) {
      setError(describeGithubError(cloneError));
    } finally {
      setIsCloning(false);
    }
  };

  const clearSelection = async () => {
    if (conversationId) {
      setConversationSelection(conversationId, null);
      await ExelynGithub.clearConversationSelection(conversationId).catch(
        () => undefined,
      );
    } else {
      setHomeSelection(null);
    }
    await onCleared?.();
  };

  const connectGithub = () => {
    signInWithGitHub(window.location.pathname + window.location.search);
  };

  if (!configured) return null;

  const connected = sessionQuery.data?.connected === true;
  const login = sessionQuery.data?.login;
  const triggerLabel = active
    ? `${active.fullName} · ${active.branch}`
    : "Pilih repositori";

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      {variant === "home" ? (
        active ? (
          <span
            className="flex max-w-[11rem] items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-contrast sm:max-w-80"
            data-testid="github-repo-pill"
          >
            <GithubIcon size={14} className="shrink-0 text-text-secondary" />
            <button
              type="button"
              onClick={toggleOpen}
              className="max-w-24 truncate font-medium sm:max-w-56"
              title={triggerLabel}
              data-testid="github-repo-trigger"
            >
              {active.fullName}
            </button>
            <span className="hidden shrink-0 rounded-full bg-surface-raised px-1.5 py-0.5 text-[10px] text-text-secondary sm:inline">
              {active.branch}
            </span>
            <button
              type="button"
              onClick={() => void clearSelection()}
              aria-label="Hapus pilihan repositori GitHub"
              title="Hapus pilihan repositori GitHub"
              data-testid="github-repo-clear"
              className="flex size-4 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-raised hover:text-contrast"
            >
              <X size={11} />
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={toggleOpen}
            aria-expanded={isOpen}
            aria-label="Pilih repositori GitHub"
            title="Pilih repositori GitHub"
            data-testid="github-repo-trigger"
            className="flex size-9 items-center justify-center gap-1.5 rounded-full border border-border bg-surface p-0 text-xs text-text-secondary transition hover:border-border hover:text-contrast sm:size-auto sm:px-2.5 sm:py-1"
          >
            <GithubIcon size={13} />
            <span className="hidden sm:inline">Pilih repositori</span>
          </button>
        )
      ) : (
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={isOpen}
          aria-label={
            active
              ? `Konteks GitHub: ${active.fullName} pada branch ${active.branch}`
              : "Pilih repositori GitHub"
          }
          title={active ? `GitHub: ${triggerLabel}` : "Pilih repositori GitHub"}
          data-testid="github-repo-trigger"
          className="flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2 text-xs text-text-secondary transition hover:border-border hover:text-contrast"
        >
          <GithubIcon size={13} />
          {active ? (
            <>
              <span className="max-w-40 truncate text-[11px] text-contrast">
                {active.fullName}
              </span>
              <span className="rounded-full bg-surface-raised px-1.5 py-0.5 text-[10px]">
                {active.branch}
              </span>
            </>
          ) : null}
        </button>
      )}

      {isOpen ? (
        <div
          role="dialog"
          aria-label="Pilih repositori GitHub"
          data-testid="github-repo-popover"
          className="absolute bottom-full left-0 z-50 mb-2 flex w-96 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-contrast">
                Repositori GitHub
              </p>
              {connected && login ? (
                <p className="truncate text-[10px] text-text-secondary">
                  Masuk sebagai @{login}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Tutup pemilih repositori"
              title="Tutup pemilih repositori"
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-raised hover:text-contrast"
            >
              <X size={13} />
            </button>
          </div>

          {!ready || sessionQuery.isLoading ? (
            <div className="flex items-center justify-center py-10">
              <LoadingSpinner size="small" />
            </div>
          ) : !session ? (
            <div className="flex flex-col gap-3 p-4 text-xs text-text-secondary">
              <p>Masuk dulu untuk menghubungkan repositori GitHub.</p>
              <a
                href="/login"
                className="self-start rounded-lg bg-contrast px-3 py-1.5 text-xs font-medium text-contrast-foreground"
              >
                Masuk
              </a>
            </div>
          ) : sessionQuery.error || sessionQuery.data?.connected === false ? (
            <div className="flex flex-col gap-3 p-4 text-xs text-text-secondary">
              <p>
                Akun GitHub belum terhubung. Hubungkan untuk melihat repositori
                public dan private tanpa memasukkan token manual.
              </p>
              <button
                type="button"
                onClick={connectGithub}
                className="self-start rounded-lg bg-contrast px-3 py-1.5 text-xs font-medium text-contrast-foreground"
                data-testid="github-connect"
              >
                Hubungkan Akun GitHub
              </button>
            </div>
          ) : workingRepo ? (
            <div className="flex min-h-0 flex-col">
              <div className="flex items-center gap-2 px-3 py-2">
                <button
                  type="button"
                  onClick={() => {
                    setWorkingRepo(null);
                    setError(null);
                  }}
                  className="text-[11px] text-text-secondary hover:text-contrast"
                >
                  ‹ Repositori
                </button>
                <span className="min-w-0 truncate text-[11px] font-medium text-contrast">
                  {workingRepo.fullName}
                </span>
              </div>
              <div className="custom-scrollbar-always max-h-72 overflow-y-auto border-t border-border">
                {branchesQuery.isLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <LoadingSpinner size="small" />
                  </div>
                ) : branchesQuery.error ? (
                  <p className="p-3 text-xs text-feedback-error">
                    {describeGithubError(branchesQuery.error)}
                  </p>
                ) : branches.length === 0 ? (
                  <p className="p-3 text-xs text-text-secondary">
                    Tidak ada branch.
                  </p>
                ) : (
                  <ul className="flex flex-col p-1">
                    {branches.map((branch) => (
                      <li key={branch.name}>
                        <button
                          type="button"
                          disabled={isCloning}
                          onClick={() => void confirmBranch(branch)}
                          data-testid={`github-branch-${branch.name}`}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-contrast hover:bg-surface-raised disabled:opacity-60"
                        >
                          <span className="min-w-0 truncate">
                            {branch.name}
                          </span>
                          {branch.name === workingRepo.defaultBranch ? (
                            <span className="shrink-0 rounded-full bg-surface-raised px-1.5 py-0.5 text-[10px] text-text-secondary">
                              default
                            </span>
                          ) : null}
                          {isCloning ? (
                            <Loader2
                              size={12}
                              className="shrink-0 animate-spin text-text-secondary"
                            />
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-col">
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <Search size={13} className="shrink-0 text-text-secondary" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setError(null);
                  }}
                  placeholder="Cari repositori…"
                  aria-label="Cari repositori GitHub"
                  data-testid="github-repo-search"
                  className="w-full bg-transparent text-xs text-contrast outline-none placeholder:text-text-secondary"
                />
              </div>
              <div className="custom-scrollbar-always max-h-80 overflow-y-auto">
                {reposQuery.isLoading ? (
                  <RepoListSkeleton />
                ) : reposQuery.error ? (
                  <p className="p-3 text-xs text-feedback-error">
                    {describeGithubError(reposQuery.error)}
                  </p>
                ) : (reposQuery.data?.items.length ?? 0) === 0 ? (
                  <p className="p-3 text-xs text-text-secondary">
                    Repositori tidak ditemukan.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-0.5 p-1">
                    {reposQuery.data?.items.map((repo) => (
                      <li key={repo.id}>
                        <button
                          type="button"
                          onClick={() => chooseRepository(repo)}
                          data-testid={`github-repo-${repo.full_name}`}
                          className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left hover:bg-surface-raised"
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-contrast">
                            <span className="min-w-0 truncate">
                              {repo.full_name}
                            </span>
                            {repo.private ? (
                              <Lock
                                size={10}
                                className="shrink-0 text-text-secondary"
                                aria-label="Privat"
                              />
                            ) : null}
                          </span>
                          {repo.description ? (
                            <span className="line-clamp-1 text-[10px] text-text-secondary">
                              {repo.description}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {reposQuery.data?.has_more ? (
                <p className="border-t border-border px-3 py-1.5 text-[10px] text-text-secondary">
                  Menampilkan sebagian hasil. Ketik untuk mempersempit.
                </p>
              ) : null}
            </div>
          )}

          {error ? (
            <p
              role="alert"
              data-testid="github-repo-error"
              className="border-t border-border px-3 py-2 text-[11px] text-feedback-error"
            >
              {error}
              {error.includes("Hubungkan ulang") ? (
                <button
                  type="button"
                  onClick={connectGithub}
                  className="ml-2 underline"
                >
                  Hubungkan ulang
                </button>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
