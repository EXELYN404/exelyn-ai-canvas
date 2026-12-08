import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Check,
  KeyRound,
  LoaderCircle,
  MonitorSmartphone,
  ShieldCheck,
  X,
} from "lucide-react";
import { useExelynSession } from "#/extensions/exelyn/ExelynSessionProvider";
import {
  approveDeviceCode,
  lookupDeviceCode,
  normalizeDeviceCode,
  type DeviceCodeInfo,
} from "#/extensions/exelyn/portal-api";
import { I18nKey } from "#/i18n/declaration";
import { buildAgentCanvasPath } from "#/utils/base-path";
import "#/extensions/exelyn/landing/landing.css";

/* eslint-disable shadcn/no-unknown-classes -- exelyn-landing, glass-panel-strong, and sheen are defined in landing.css. */

type Busy = "lookup" | "approve" | "deny" | null;
type Result = "approved" | "denied" | null;

function formatExpiry(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function PortalConnect() {
  const { t } = useTranslation("openhands");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { session, ready, configured } = useExelynSession();
  const initialCode = searchParams.get("code") ?? "";
  const [userCode, setUserCode] = useState(initialCode.toUpperCase());
  const [device, setDevice] = useState<DeviceCodeInfo | null>(null);
  const [result, setResult] = useState<Result>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  const lookup = useCallback(
    async (raw: string) => {
      const normalized = normalizeDeviceCode(raw);
      if (!normalized) {
        setError(t(I18nKey.CONNECT$NOT_FOUND));
        return;
      }
      setBusy("lookup");
      setError(null);
      setResult(null);
      try {
        const info = await lookupDeviceCode(normalized);
        setUserCode(normalized);
        setDevice(info);
        if (info.status === "expired") {
          setError(t(I18nKey.CONNECT$EXPIRED));
        } else if (info.status === "approved") {
          setResult("approved");
        } else if (info.status === "denied") {
          setResult("denied");
        }
      } catch {
        setDevice(null);
        setError(t(I18nKey.CONNECT$NOT_FOUND));
      } finally {
        setBusy(null);
      }
    },
    [t],
  );

  useEffect(() => {
    if (initialCode) void lookup(initialCode);
  }, [initialCode, lookup]);

  useEffect(() => {
    if (!ready || !configured || session) return;
    const next = `/connect${
      initialCode ? `?code=${encodeURIComponent(initialCode)}` : ""
    }`;
    navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true });
  }, [configured, initialCode, navigate, ready, session]);

  const handleLookup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void lookup(userCode);
  };

  const handleDecision = async (action: "approve" | "deny") => {
    if (!session || !device) return;
    setBusy(action);
    setError(null);
    try {
      const response = await approveDeviceCode(
        session.accessToken,
        device.user_code,
        action,
      );
      setResult(response.status);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : t(I18nKey.CONNECT$ERROR);
      setError(
        message === "expired_token"
          ? t(I18nKey.CONNECT$EXPIRED)
          : message === "access_denied"
            ? t(I18nKey.CONNECT$DENIED_BODY)
            : t(I18nKey.CONNECT$ERROR),
      );
    } finally {
      setBusy(null);
    }
  };

  const account = session?.user.email || session?.user.name || "";

  return (
    <div className="exelyn-landing relative flex min-h-dvh overflow-y-auto bg-background px-4 py-4 text-foreground sm:py-5">
      <div className="pointer-events-none fixed inset-0 z-[1]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_-8%,rgba(255,255,255,0.1),transparent_60%)]" />
        <div className="exelyn-grid absolute inset-0 opacity-45" />
        <div className="absolute left-1/2 top-16 h-[380px] w-[560px] -translate-x-1/2 rounded-full bg-white/[0.035] blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img
              src={buildAgentCanvasPath("/exelyn-logo.svg")}
              alt={t(I18nKey.PORTAL$TITLE)}
              width={180}
              height={40}
              className="h-8 w-auto"
            />
          </Link>
          <Link
            to="/"
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-muted transition hover:border-white/20 hover:text-foreground"
          >
            <ArrowLeft size={12} /> {t(I18nKey.CONNECT$BACK)}
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="glass-panel-strong relative w-full max-w-[520px] overflow-hidden rounded-[26px] p-5 sm:p-6">
            <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />
            <div className="relative">
              {!configured ? (
                <p className="text-sm text-muted">
                  {t(I18nKey.CONNECT$NOT_CONFIGURED)}
                </p>
              ) : !ready ? (
                <p className="flex items-center gap-2 text-sm text-muted">
                  <LoaderCircle className="size-4 animate-spin" />
                  {t(I18nKey.CONNECT$LOADING)}
                </p>
              ) : !session ? (
                <div>
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                    <KeyRound className="size-5 text-tertiary-light" />
                  </div>
                  <h1 className="mt-4 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-white">
                    {t(I18nKey.CONNECT$SIGN_IN)}
                  </h1>
                  <p className="mt-1.5 text-sm leading-5 text-muted">
                    {t(I18nKey.CONNECT$SIGN_IN_BODY)}
                  </p>
                  <Link
                    to={`/login?next=${encodeURIComponent(
                      `/connect${
                        initialCode
                          ? `?code=${encodeURIComponent(initialCode)}`
                          : ""
                      }`,
                    )}`}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black"
                  >
                    {t(I18nKey.CONNECT$SIGN_IN_BUTTON)}
                  </Link>
                </div>
              ) : result === "approved" ? (
                <div data-testid="connect-success">
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-status-success/10 ring-1 ring-status-success/25">
                    <Check className="size-5 text-status-success" />
                  </div>
                  <h1 className="mt-4 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-white">
                    {t(I18nKey.CONNECT$SUCCESS_TITLE)}
                  </h1>
                  <p className="mt-1.5 text-sm leading-5 text-muted">
                    {t(I18nKey.CONNECT$SUCCESS_BODY)}
                  </p>
                  <div className="mt-4 rounded-xl border border-white/10 bg-black/20 px-3 py-2 font-mono text-xs text-muted">
                    {device?.user_code ?? userCode}
                  </div>
                  <Link
                    to="/dashboard/portal"
                    className="mt-4 inline-flex text-sm text-tertiary-light underline underline-offset-4 hover:text-white"
                  >
                    {t(I18nKey.CONNECT$OPEN_PORTAL)}
                  </Link>
                </div>
              ) : result === "denied" ? (
                <div data-testid="connect-denied">
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-danger/10 ring-1 ring-danger/25">
                    <X className="size-5 text-danger" />
                  </div>
                  <h1 className="mt-4 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-white">
                    {t(I18nKey.CONNECT$DENIED_TITLE)}
                  </h1>
                  <p className="mt-1.5 text-sm leading-5 text-muted">
                    {t(I18nKey.CONNECT$DENIED_BODY)}
                  </p>
                </div>
              ) : (
                <div>
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                    <MonitorSmartphone className="size-5 text-tertiary-light" />
                  </div>
                  <div className="mt-4 text-[9.5px] font-medium uppercase tracking-[0.18em] text-muted">
                    {t(I18nKey.PORTAL$TITLE)}
                  </div>
                  <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-white">
                    {t(I18nKey.CONNECT$TITLE)}
                  </h1>
                  <p className="mt-1.5 text-sm leading-5 text-muted">
                    {t(I18nKey.CONNECT$SUBTITLE)}
                  </p>

                  {error ? (
                    <div
                      role="alert"
                      className="mt-3 rounded-xl border border-danger/20 bg-danger/[0.07] px-3 py-2 text-[12px] leading-5 text-danger"
                    >
                      {error}
                    </div>
                  ) : null}

                  {!device || device.status === "expired" ? (
                    <form onSubmit={handleLookup} className="mt-4 space-y-2.5">
                      <label className="block">
                        <span className="mb-1 block text-[10.5px] font-medium text-muted">
                          {t(I18nKey.CONNECT$CODE_LABEL)}
                        </span>
                        <input
                          data-testid="connect-code-input"
                          value={userCode}
                          onChange={(event) =>
                            setUserCode(event.target.value.toUpperCase())
                          }
                          placeholder={t(I18nKey.CONNECT$CODE_PLACEHOLDER)}
                          autoComplete="one-time-code"
                          className="w-full rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 font-mono text-base tracking-[0.18em] text-foreground outline-none transition placeholder:text-muted focus:border-white/25 focus:bg-white/[0.05] focus:ring-4 focus:ring-white/[0.04]"
                        />
                      </label>
                      <button
                        type="submit"
                        data-testid="connect-lookup"
                        disabled={busy !== null}
                        className="sheen flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busy === "lookup" ? (
                          <LoaderCircle className="size-4 animate-spin" />
                        ) : null}
                        {t(I18nKey.CONNECT$LOOKUP)}
                      </button>
                    </form>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[10px] uppercase tracking-[0.14em] text-muted">
                            {t(I18nKey.CONNECT$CODE_LABEL)}
                          </span>
                          <span className="font-mono text-sm tracking-[0.14em] text-foreground">
                            {device.user_code}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                          <span className="text-[10px] uppercase tracking-[0.14em] text-muted">
                            {t(I18nKey.CONNECT$CLIENT)}
                          </span>
                          <span className="text-sm text-foreground">
                            {device.client_name}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                          <span className="text-[10px] uppercase tracking-[0.14em] text-muted">
                            {t(I18nKey.CONNECT$ACCOUNT)}
                          </span>
                          <span className="truncate text-sm text-foreground">
                            {account}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                          <span className="text-[10px] uppercase tracking-[0.14em] text-muted">
                            {t(I18nKey.CONNECT$EXPIRES)}
                          </span>
                          <span className="text-xs text-muted">
                            {formatExpiry(device.expires_at)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid="connect-approve"
                        disabled={busy !== null}
                        onClick={() => void handleDecision("approve")}
                        className="sheen flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busy === "approve" ? (
                          <LoaderCircle className="size-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="size-4" />
                        )}
                        {busy === "approve"
                          ? t(I18nKey.CONNECT$APPROVING)
                          : t(I18nKey.CONNECT$APPROVE)}
                      </button>
                      <button
                        type="button"
                        data-testid="connect-deny"
                        disabled={busy !== null}
                        onClick={() => void handleDecision("deny")}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-4 py-2.5 text-sm font-medium text-tertiary-light transition hover:border-white/20 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busy === "deny" ? (
                          <LoaderCircle className="size-4 animate-spin" />
                        ) : (
                          <X className="size-4" />
                        )}
                        {busy === "deny"
                          ? t(I18nKey.CONNECT$DENYING)
                          : t(I18nKey.CONNECT$DENY)}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
