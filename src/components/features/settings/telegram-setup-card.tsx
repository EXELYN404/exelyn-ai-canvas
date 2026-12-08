import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useExelynSession } from "#/extensions/exelyn";
import {
  connectTelegram,
  disconnectTelegram,
  getTelegramSetup,
  saveTelegramAllowlist,
  type TelegramSetupState,
} from "#/extensions/exelyn/telegram-api";
import { I18nKey } from "#/i18n/declaration";
import { BrandButton } from "./brand-button";
import { SettingsInput } from "./settings-input";
import { TelegramLogo } from "./telegram-logo";
import { cn } from "#/utils/utils";
import {
  statusToneBadgeClassName,
  statusToneBannerClassName,
} from "#/utils/status-tone-classes";
import { formControlSettingsFieldClassName } from "#/utils/form-control-classes";
import {
  displayErrorToast,
  displaySuccessToast,
} from "#/utils/custom-toast-handlers";

function TelegramStatusBadge({ connected }: { connected: boolean }) {
  const { t } = useTranslation("openhands");
  return (
    <span
      data-testid="telegram-status-badge"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
        connected
          ? `border-success/40 ${statusToneBadgeClassName.success}`
          : "border-border bg-base-secondary text-muted",
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {connected
        ? t(I18nKey.TELEGRAM$STATUS_CONNECTED)
        : t(I18nKey.TELEGRAM$STATUS_DISCONNECTED)}
    </span>
  );
}

function Step({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-base-secondary/40 p-4">
      <p className="text-sm font-medium text-white">
        <span className="mr-2 text-muted">{number}</span>
        {title}
      </p>
      <div className="mt-1 text-sm leading-5 text-tertiary-light">
        {children}
      </div>
    </div>
  );
}

export function TelegramSetupCard() {
  const { t } = useTranslation("openhands");
  const { session, ready, configured } = useExelynSession();
  const navigate = useNavigate();
  const [state, setState] = useState<TelegramSetupState | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [allowlist, setAllowlist] = useState("");
  const [showTokenForm, setShowTokenForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) {
      setState(null);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    getTelegramSetup()
      .then((next) => {
        if (cancelled) return;
        setState(next);
        setAllowlist(next.allowedChatIds ?? "");
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(
          cause instanceof Error
            ? cause.message
            : t(I18nKey.TELEGRAM$ERROR_LOAD),
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session, t]);

  const connected = Boolean(state?.connected);
  const botUsername = state?.botUsername || "telegram-bot";

  const handleConnect = async () => {
    if (!token.trim()) {
      setError(t(I18nKey.TELEGRAM$ERROR_TOKEN_REQUIRED));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await connectTelegram(token.trim(), allowlist);
      setState(next);
      setAllowlist(next.allowedChatIds ?? "");
      setToken("");
      setShowTokenForm(false);
      displaySuccessToast(
        next.botUsername
          ? t(I18nKey.TELEGRAM$SUCCESS_CONNECTED, {
              username: next.botUsername,
            })
          : t(I18nKey.TELEGRAM$SUCCESS_CONNECTED_GENERIC),
      );
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : t(I18nKey.TELEGRAM$ERROR_CONNECT);
      setError(message);
      displayErrorToast(message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAllowlist = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await saveTelegramAllowlist(allowlist);
      setState(next);
      setAllowlist(next.allowedChatIds ?? "");
      displaySuccessToast(t(I18nKey.TELEGRAM$SUCCESS_ALLOWLIST));
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : t(I18nKey.TELEGRAM$ERROR_ALLOWLIST);
      setError(message);
      displayErrorToast(message);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm(t(I18nKey.TELEGRAM$CONFIRM_DISCONNECT))) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await disconnectTelegram();
      setState({ connected: false });
      setAllowlist("");
      setToken("");
      displaySuccessToast(t(I18nKey.TELEGRAM$SUCCESS_DISCONNECTED));
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : t(I18nKey.TELEGRAM$ERROR_DISCONNECT);
      setError(message);
      displayErrorToast(message);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(state?.webhookUrl ?? "");
      displaySuccessToast(t(I18nKey.TELEGRAM$SUCCESS_COPIED));
    } catch {
      displayErrorToast(t(I18nKey.TELEGRAM$ERROR_COPY));
    }
  };

  return (
    <section
      data-testid="telegram-setup-card"
      className="relative overflow-hidden rounded-2xl border border-[var(--exelyn-glass-border)] bg-[var(--exelyn-glass)] p-5 shadow-[var(--exelyn-glow)] sm:p-6"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
        aria-hidden
      />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-telegram/10 ring-1 ring-telegram/25">
          <TelegramLogo className="size-9" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-medium text-white">
              {t(I18nKey.TELEGRAM$TITLE)}
            </h3>
            {configured && session ? (
              <TelegramStatusBadge connected={connected} />
            ) : null}
          </div>
          <p className="mt-1 text-sm leading-5 text-tertiary-light">
            {t(I18nKey.TELEGRAM$SUBTITLE)}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        {!configured ? (
          <p className="rounded-xl border border-border bg-base-secondary/40 p-4 text-sm text-tertiary-light">
            {t(I18nKey.TELEGRAM$NOT_CONFIGURED)}
          </p>
        ) : null}

        {configured && !ready ? (
          <p className="text-sm text-tertiary-light">
            {t(I18nKey.TELEGRAM$LOADING_SESSION)}
          </p>
        ) : null}

        {configured && ready && !session ? (
          <div className="rounded-xl border border-border bg-base-secondary/40 p-4">
            <p className="text-sm text-tertiary-light">
              {t(I18nKey.TELEGRAM$SIGN_IN_PROMPT)}
            </p>
            <BrandButton
              testId="telegram-sign-in"
              type="button"
              variant="primary"
              className="mt-3"
              onClick={() => navigate("/login?next=/settings/integrations")}
            >
              {t(I18nKey.TELEGRAM$SIGN_IN)}
            </BrandButton>
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className={cn(
              "rounded-lg px-3 py-2 text-sm",
              statusToneBannerClassName.danger,
            )}
          >
            {error}
          </p>
        ) : null}

        {configured && session && loading && !state ? (
          <p className="text-sm text-tertiary-light">
            {t(I18nKey.TELEGRAM$LOADING_STATUS)}
          </p>
        ) : null}

        {configured && session && !loading && !connected ? (
          <div className="grid gap-3">
            <Step number="1" title={t(I18nKey.TELEGRAM$STEP_1_TITLE)}>
              {t(I18nKey.TELEGRAM$STEP_1_PREFIX)}{" "}
              <a
                className="text-telegram-light hover:underline"
                href="https://t.me/BotFather"
                target="_blank"
                rel="noreferrer"
              >
                {t(I18nKey.TELEGRAM$BOTFATHER)}
              </a>
              {t(I18nKey.TELEGRAM$STEP_1_SUFFIX)}
            </Step>

            <SettingsInput
              testId="telegram-bot-token"
              label={t(I18nKey.TELEGRAM$BOT_TOKEN_LABEL)}
              type="password"
              value={token}
              onChange={setToken}
              placeholder={t(I18nKey.TELEGRAM$BOT_TOKEN_PLACEHOLDER)}
              hint={t(I18nKey.TELEGRAM$BOT_TOKEN_HINT)}
            />

            <SettingsInput
              testId="telegram-allowlist"
              label={t(I18nKey.TELEGRAM$ALLOWLIST_LABEL)}
              type="text"
              value={allowlist}
              onChange={setAllowlist}
              placeholder={t(I18nKey.TELEGRAM$ALLOWLIST_PLACEHOLDER)}
              hint={t(I18nKey.TELEGRAM$ALLOWLIST_HINT)}
            />

            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
              <BrandButton
                testId="telegram-connect-button"
                type="button"
                variant="primary"
                className="w-full sm:w-auto"
                isDisabled={busy || !token.trim()}
                onClick={handleConnect}
                startContent={<TelegramLogo className="size-4" />}
              >
                {busy
                  ? t(I18nKey.TELEGRAM$CONNECTING)
                  : t(I18nKey.TELEGRAM$CONNECT)}
              </BrandButton>
              <span className="text-xs text-muted">
                {t(I18nKey.TELEGRAM$CONNECT_NOTE)}
              </span>
            </div>
          </div>
        ) : null}

        {configured && session && connected ? (
          <div className="grid gap-4">
            <div className="grid gap-3 rounded-xl border border-border bg-base-secondary/40 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted">
                  {t(I18nKey.TELEGRAM$BOT_LABEL)}
                </p>
                <p className="mt-1 text-sm text-white">{`@${botUsername}`}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted">
                  {t(I18nKey.TELEGRAM$TOKEN_LABEL)}
                </p>
                <p className="mt-1 font-mono text-sm text-tertiary-light">
                  {state?.tokenHint}
                </p>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-white">
                {t(I18nKey.TELEGRAM$WEBHOOK)}
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  data-testid="telegram-webhook-url"
                  readOnly
                  value={state?.webhookUrl ?? ""}
                  aria-label={t(I18nKey.TELEGRAM$WEBHOOK_ARIA)}
                  className={cn(
                    formControlSettingsFieldClassName,
                    "min-w-0 flex-1 font-mono text-xs",
                  )}
                />
                <BrandButton
                  type="button"
                  variant="secondary"
                  className="w-full shrink-0 sm:w-auto"
                  onClick={handleCopyWebhook}
                >
                  {t(I18nKey.TELEGRAM$COPY)}
                </BrandButton>
              </div>
              <p className="mt-2 text-xs text-muted">
                {t(I18nKey.TELEGRAM$WEBHOOK_NOTE)}
              </p>
            </div>

            <div>
              <SettingsInput
                testId="telegram-allowlist-connected"
                label={t(I18nKey.TELEGRAM$ALLOWLIST_LABEL)}
                type="text"
                value={allowlist}
                onChange={setAllowlist}
                hint={t(I18nKey.TELEGRAM$ALLOWLIST_CONNECTED_HINT)}
              />
              <div className="mt-2 flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <BrandButton
                  testId="telegram-save-allowlist"
                  type="button"
                  variant="secondary"
                  className="w-full sm:w-auto"
                  isDisabled={busy}
                  onClick={handleSaveAllowlist}
                >
                  {t(I18nKey.TELEGRAM$SAVE_CHAT_IDS)}
                </BrandButton>
                <BrandButton
                  testId="telegram-disconnect"
                  type="button"
                  variant="ghost-danger"
                  className="w-full sm:w-auto"
                  isDisabled={busy}
                  onClick={handleDisconnect}
                >
                  {t(I18nKey.TELEGRAM$DISCONNECT)}
                </BrandButton>
              </div>
            </div>

            {state?.webhook ? (
              <div className="rounded-xl border border-border bg-base-secondary/40 p-4 text-sm">
                {state.webhook.lastErrorMessage ? (
                  <p className="text-danger">
                    {t(I18nKey.TELEGRAM$WEBHOOK_ERROR, {
                      message: state.webhook.lastErrorMessage,
                    })}
                  </p>
                ) : state.webhook.pendingUpdateCount > 0 ? (
                  <p className="text-warning">
                    {t(I18nKey.TELEGRAM$PENDING_UPDATES, {
                      count: state.webhook.pendingUpdateCount,
                    })}
                  </p>
                ) : (
                  <p className="text-status-success">
                    {t(I18nKey.TELEGRAM$WEBHOOK_ACTIVE)}
                  </p>
                )}
              </div>
            ) : null}

            <div className="rounded-xl border border-border bg-base-secondary/40 p-4 text-sm text-tertiary-light">
              <p className="font-medium text-white">
                {t(I18nKey.TELEGRAM$USAGE_TITLE)}
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>
                  {t(I18nKey.TELEGRAM$USAGE_STEP_1, {
                    username: state?.botUsername ?? "",
                  })}
                </li>
                <li>{t(I18nKey.TELEGRAM$USAGE_STEP_2)}</li>
                <li>{t(I18nKey.TELEGRAM$USAGE_STEP_3)}</li>
              </ol>
            </div>

            <div>
              <button
                type="button"
                className="text-xs text-muted underline hover:text-white"
                onClick={() => setShowTokenForm((value) => !value)}
              >
                {showTokenForm
                  ? t(I18nKey.TELEGRAM$CLOSE)
                  : t(I18nKey.TELEGRAM$CHANGE_TOKEN)}
              </button>
              {showTokenForm ? (
                <div className="mt-3 grid gap-3">
                  <SettingsInput
                    testId="telegram-new-token"
                    label={t(I18nKey.TELEGRAM$NEW_TOKEN_LABEL)}
                    type="password"
                    value={token}
                    onChange={setToken}
                    placeholder={t(I18nKey.TELEGRAM$BOT_TOKEN_PLACEHOLDER)}
                  />
                  <BrandButton
                    type="button"
                    variant="secondary"
                    isDisabled={busy || !token.trim()}
                    onClick={handleConnect}
                  >
                    {busy
                      ? t(I18nKey.TELEGRAM$SAVING)
                      : t(I18nKey.TELEGRAM$SAVE_TOKEN)}
                  </BrandButton>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <p className="text-xs leading-5 text-muted">
          {t(I18nKey.TELEGRAM$PRIVACY_NOTE)}
        </p>
      </div>
    </section>
  );
}
