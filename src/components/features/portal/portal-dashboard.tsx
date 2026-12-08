import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useExelynSession } from "#/extensions/exelyn/ExelynSessionProvider";
import {
  createPortalKey,
  getPortalConfig,
  listPortalKeys,
  revokePortalKey,
  type PortalConfigResponse,
  type PortalKeyRecord,
  type PortalUsage,
} from "#/extensions/exelyn/portal-api";
import { BrandButton } from "#/components/features/settings/brand-button";
import { I18nKey } from "#/i18n/declaration";
import { settingsLikeMainScrollClassName } from "#/utils/settings-like-page-layout-classes";
import { cn } from "#/utils/utils";
import {
  displayErrorToast,
  displaySuccessToast,
} from "#/utils/custom-toast-handlers";

type ClientTab = "agent" | "opencode" | "kilo";

function formatDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[var(--exelyn-glass-border)] bg-[var(--exelyn-glass)] p-5 shadow-[var(--exelyn-glow)] sm:p-6",
        className,
      )}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
        aria-hidden
      />
      {children}
    </section>
  );
}

function CodeBlock({
  label,
  value,
  copied,
  onCopy,
  testId,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
  testId: string;
}) {
  const { t } = useTranslation("openhands");
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-tertiary-light">{label}</span>
        <button
          type="button"
          onClick={onCopy}
          data-testid={`${testId}-copy`}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition hover:bg-white/5 hover:text-white"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? t(I18nKey.PORTAL$COPIED_SHORT) : t(I18nKey.PORTAL$COPY)}
        </button>
      </div>
      <pre
        data-testid={testId}
        className="max-h-64 overflow-auto rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[11.5px] leading-5 text-tertiary-light"
      >
        <code>{value}</code>
      </pre>
    </div>
  );
}

export function PortalDashboard() {
  const { t } = useTranslation("openhands");
  const { session, ready, configured } = useExelynSession();
  const [keys, setKeys] = useState<PortalKeyRecord[]>([]);
  const [usage, setUsage] = useState<PortalUsage | null>(null);
  const [config, setConfig] = useState<PortalConfigResponse | null>(null);
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [generatedKeyId, setGeneratedKeyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<"generate" | "revoke" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ClientTab>("agent");
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError(null);
    const [keysResult, configResult] = await Promise.allSettled([
      listPortalKeys(session.accessToken),
      getPortalConfig(session.accessToken),
    ]);
    if (keysResult.status === "fulfilled") {
      setKeys(keysResult.value.keys);
      setUsage(keysResult.value.usage);
    } else {
      setError(t(I18nKey.PORTAL$ERROR));
    }
    if (configResult.status === "fulfilled") {
      setConfig(configResult.value);
      setUsage(configResult.value.usage);
    }
    setLoading(false);
  }, [session, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const baseUrl = config?.base_url ?? `${origin}/api/v1`;
  const modelId = config?.default_model ?? config?.models[0]?.id ?? "";
  const token = generatedKey ?? "sk-exelyn-...";

  const snippets = useMemo(() => {
    const openCode = {
      baseURL: baseUrl,
      apiKey: token,
      ...(modelId ? { model: modelId } : {}),
    };
    const kilo = {
      baseUrl,
      apiKey: token,
      ...(modelId ? { model: modelId } : {}),
    };
    return {
      agentConnect: generatedKey
        ? `exelyn connect ${generatedKey}`
        : t(I18nKey.PORTAL$TOKEN_REQUIRED),
      agentLogin: "exelyn auth login",
      opencode: JSON.stringify(openCode, null, 2),
      kilo: JSON.stringify(kilo, null, 2),
    };
  }, [baseUrl, generatedKey, modelId, t, token]);

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1500);
      displaySuccessToast(t(I18nKey.PORTAL$COPIED));
    } catch {
      displayErrorToast(t(I18nKey.PORTAL$COPY_FAILED));
    }
  };

  const handleGenerate = async () => {
    if (!session) return;
    setBusy("generate");
    setError(null);
    try {
      const result = await createPortalKey(
        session.accessToken,
        `EXELYN ${new Date().toLocaleDateString()}`,
      );
      setGeneratedKey(result.key);
      setGeneratedKeyId(result.record.id);
      setKeys((current) => [result.record, ...current]);
      setUsage(result.usage);
      displaySuccessToast(t(I18nKey.PORTAL$GENERATED));
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : t(I18nKey.PORTAL$ERROR);
      setError(message);
      displayErrorToast(message);
    } finally {
      setBusy(null);
    }
  };

  const handleRevoke = async (record: PortalKeyRecord) => {
    if (!session) return;
    if (!window.confirm(t(I18nKey.PORTAL$CONFIRM_REVOKE))) return;
    setBusy("revoke");
    setError(null);
    try {
      await revokePortalKey(session.accessToken, record.id);
      setKeys((current) => current.filter((row) => row.id !== record.id));
      if (generatedKeyId === record.id) {
        setGeneratedKey(null);
        setGeneratedKeyId(null);
      }
      displaySuccessToast(t(I18nKey.PORTAL$REVOKED));
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : t(I18nKey.PORTAL$ERROR);
      setError(message);
      displayErrorToast(message);
    } finally {
      setBusy(null);
    }
  };

  if (!configured) {
    return (
      <main className={settingsLikeMainScrollClassName}>
        <p className="text-sm text-muted">{t(I18nKey.PORTAL$NOT_CONFIGURED)}</p>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className={settingsLikeMainScrollClassName}>
        <p className="text-sm text-muted">{t(I18nKey.PORTAL$LOADING)}</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className={settingsLikeMainScrollClassName}>
        <div className="mx-auto w-full max-w-200">
          <Card>
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                <KeyRound className="size-5 text-tertiary-light" aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="text-xl font-medium text-white">
                  {t(I18nKey.PORTAL$SIGN_IN)}
                </h1>
                <p className="mt-1 text-sm text-tertiary-light">
                  {t(I18nKey.PORTAL$SIGN_IN_BODY)}
                </p>
                <Link
                  to="/login?next=/dashboard/portal"
                  className="mt-4 inline-flex"
                >
                  <BrandButton type="button" variant="primary">
                    {t(I18nKey.PORTAL$SIGN_IN_BUTTON)}
                  </BrandButton>
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </main>
    );
  }

  const usageValue =
    usage && usage.limit > 0
      ? t(I18nKey.PORTAL$USAGE_VALUE, {
          used: usage.request_count,
          limit: usage.limit,
        })
      : t(I18nKey.PORTAL$UNLIMITED);

  const tabs: Array<{ id: ClientTab; label: string }> = [
    { id: "agent", label: t(I18nKey.PORTAL$CLIENT_AGENT) },
    { id: "opencode", label: t(I18nKey.PORTAL$CLIENT_OPENCODE) },
    { id: "kilo", label: t(I18nKey.PORTAL$CLIENT_KILO) },
  ];

  return (
    <main className={settingsLikeMainScrollClassName}>
      <div className="mx-auto flex w-full min-w-0 max-w-200 flex-col gap-6">
        <header className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-medium leading-6 text-foreground">
              {t(I18nKey.PORTAL$TITLE)}
            </h1>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-muted">
              {t(I18nKey.PORTAL$OPENAI_COMPATIBLE)}
            </span>
          </div>
          <p className="max-w-2xl text-sm text-muted">
            {t(I18nKey.PORTAL$SUBTITLE)}
          </p>
        </header>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-danger/20 bg-danger/[0.07] px-3 py-2 text-sm text-danger"
          >
            {error}
          </p>
        ) : null}

        <Card>
          <div className="flex flex-wrap items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
              <Sparkles className="size-5 text-tertiary-light" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-medium text-white">
                {t(I18nKey.PORTAL$QUICK_TITLE)}
              </h2>
              <p className="mt-1 text-sm leading-5 text-tertiary-light">
                {t(I18nKey.PORTAL$QUICK_BODY)}
              </p>
            </div>
            <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:items-end">
              <BrandButton
                testId="portal-generate-key"
                type="button"
                variant="primary"
                className="w-full sm:w-auto"
                isDisabled={busy !== null}
                onClick={handleGenerate}
                startContent={
                  busy === "generate" ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <KeyRound className="size-4" />
                  )
                }
              >
                {busy === "generate"
                  ? t(I18nKey.PORTAL$GENERATING)
                  : t(I18nKey.PORTAL$GENERATE)}
              </BrandButton>
              <span className="text-[10.5px] text-muted">
                {usageValue} · {usage?.period ?? ""}
              </span>
            </div>
          </div>

          <div className="mt-5 grid gap-4">
            <div className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-tertiary-light">
                  {t(I18nKey.PORTAL$BASE_URL)}
                </span>
                <button
                  type="button"
                  onClick={() => copy("base", baseUrl)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition hover:bg-white/5 hover:text-white"
                >
                  {copied === "base" ? <Check size={12} /> : <Copy size={12} />}
                  {copied === "base"
                    ? t(I18nKey.PORTAL$COPIED_SHORT)
                    : t(I18nKey.PORTAL$COPY)}
                </button>
              </div>
              <code className="mt-1 block break-all font-mono text-xs text-tertiary-light">
                {baseUrl}
              </code>
            </div>

            {generatedKey ? (
              <div className="rounded-xl border border-markdown-alert-warning/20 bg-markdown-alert-warning/[0.06] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-markdown-alert-warning">
                    {t(I18nKey.PORTAL$TOKEN_ONCE)}
                  </span>
                  <button
                    type="button"
                    onClick={() => copy("token", generatedKey)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-markdown-alert-warning/80 transition hover:bg-markdown-alert-warning/10 hover:text-markdown-alert-warning"
                  >
                    {copied === "token" ? (
                      <Check size={12} />
                    ) : (
                      <Copy size={12} />
                    )}
                    {copied === "token"
                      ? t(I18nKey.PORTAL$COPIED_SHORT)
                      : t(I18nKey.PORTAL$COPY)}
                  </button>
                </div>
                <code
                  data-testid="portal-generated-token"
                  className="mt-1 block break-all font-mono text-xs text-markdown-alert-warning"
                >
                  {generatedKey}
                </code>
              </div>
            ) : (
              <p className="text-xs text-muted">
                {t(I18nKey.PORTAL$TOKEN_REQUIRED)}
              </p>
            )}

            <div className="flex flex-wrap gap-1.5">
              {tabs.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  data-testid={`portal-tab-${entry.id}`}
                  onClick={() => setTab(entry.id)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                    tab === entry.id
                      ? "border-white/20 bg-white/10 text-white"
                      : "border-white/10 bg-transparent text-muted hover:bg-white/5 hover:text-foreground",
                  )}
                >
                  {entry.label}
                </button>
              ))}
            </div>

            {tab === "agent" ? (
              <div className="grid gap-3">
                <CodeBlock
                  label={t(I18nKey.PORTAL$AGENT_CONNECT)}
                  value={snippets.agentConnect}
                  copied={copied === "agent"}
                  onCopy={() => copy("agent", snippets.agentConnect)}
                  testId="portal-snippet-agent"
                />
                <CodeBlock
                  label={t(I18nKey.PORTAL$AGENT_LOGIN)}
                  value={snippets.agentLogin}
                  copied={copied === "agent-login"}
                  onCopy={() => copy("agent-login", snippets.agentLogin)}
                  testId="portal-snippet-agent-login"
                />
              </div>
            ) : null}
            {tab === "opencode" ? (
              <CodeBlock
                label={t(I18nKey.PORTAL$CLIENT_OPENCODE)}
                value={snippets.opencode}
                copied={copied === "opencode"}
                onCopy={() => copy("opencode", snippets.opencode)}
                testId="portal-snippet-opencode"
              />
            ) : null}
            {tab === "kilo" ? (
              <CodeBlock
                label={t(I18nKey.PORTAL$CLIENT_KILO)}
                value={snippets.kilo}
                copied={copied === "kilo"}
                onCopy={() => copy("kilo", snippets.kilo)}
                testId="portal-snippet-kilo"
              />
            ) : null}
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
              <MonitorSmartphone
                className="size-5 text-tertiary-light"
                aria-hidden
              />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-medium text-white">
                {t(I18nKey.PORTAL$DEVICE_TITLE)}
              </h2>
              <p className="mt-1 text-sm leading-5 text-tertiary-light">
                {t(I18nKey.PORTAL$DEVICE_BODY)}
              </p>
            </div>
            <Link to="/connect" className="w-full sm:w-auto">
              <BrandButton
                type="button"
                variant="secondary"
                className="w-full sm:w-auto"
                startContent={<ExternalLink className="size-4" />}
              >
                {t(I18nKey.PORTAL$OPEN_CONNECT)}
              </BrandButton>
            </Link>
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-medium text-white">
                {t(I18nKey.PORTAL$KEYS_TITLE)}
              </h2>
              <p className="mt-1 text-sm leading-5 text-tertiary-light">
                {t(I18nKey.PORTAL$KEYS_BODY)}
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-muted">
              {usageValue}
            </span>
          </div>

          {loading && keys.length === 0 ? (
            <p className="mt-5 text-sm text-muted">
              {t(I18nKey.PORTAL$LOADING)}
            </p>
          ) : keys.length === 0 ? (
            <p className="mt-5 text-sm text-muted">
              {t(I18nKey.PORTAL$KEYS_EMPTY)}
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-160 text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.12em] text-muted">
                    <th className="pb-2 pr-4 font-medium">
                      {t(I18nKey.PORTAL$KEY_NAME)}
                    </th>
                    <th className="pb-2 pr-4 font-medium">
                      {t(I18nKey.PORTAL$KEY_PREFIX)}
                    </th>
                    <th className="pb-2 pr-4 font-medium">
                      {t(I18nKey.PORTAL$CREATED)}
                    </th>
                    <th className="pb-2 pr-4 font-medium">
                      {t(I18nKey.PORTAL$LAST_USED)}
                    </th>
                    <th className="pb-2 text-right font-medium">
                      {t(I18nKey.PORTAL$REVOKE)}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((record) => (
                    <tr
                      key={record.id}
                      data-testid={`portal-key-row-${record.id}`}
                      className="border-b border-white/[0.06] last:border-0"
                    >
                      <td className="py-3 pr-4 text-foreground">
                        {record.name}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted">
                        {record.key_prefix}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted">
                        {formatDate(record.created_at)}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted">
                        {record.last_used_at
                          ? formatDate(record.last_used_at)
                          : t(I18nKey.PORTAL$NEVER)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          data-testid={`portal-revoke-${record.id}`}
                          disabled={busy !== null}
                          onClick={() => void handleRevoke(record)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-danger transition hover:bg-danger/10 disabled:opacity-50"
                        >
                          <Trash2 size={12} />
                          {busy === "revoke"
                            ? t(I18nKey.PORTAL$REVOKING)
                            : t(I18nKey.PORTAL$REVOKE)}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <p className="flex items-start gap-2 text-xs leading-5 text-muted">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t(I18nKey.PORTAL$PRIVACY)}
        </p>
      </div>
    </main>
  );
}
