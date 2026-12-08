import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useExelynSession } from "#/extensions/exelyn";
import {
  addTelegramChatIds,
  connectTelegram,
  disconnectTelegram,
  getTelegramSetup,
  removeTelegramChatId,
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

const CHAT_ID_PATTERN = /^-?\d{1,20}$/;

function splitChatIds(value: string | undefined): string[] {
  return String(value ?? "")
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseAllowedChatIds(value: string | undefined): string[] {
  return Array.from(new Set(splitChatIds(value))).slice(0, 100);
}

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

function AllowedChatIdsEditor({
  ids,
  draft,
  onDraftChange,
  onAdd,
  onRemove,
  busy,
  label,
  placeholder,
  hint,
  emptyLabel,
  addLabel,
  removeLabel,
}: {
  ids: string[];
  draft: string;
  onDraftChange: (value: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  busy: boolean;
  label: string;
  placeholder: string;
  hint: string;
  emptyLabel: string;
  addLabel: string;
  removeLabel: (id: string) => string;
}) {
  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {ids.length === 0 ? (
          <p className="text-xs text-muted">{emptyLabel}</p>
        ) : (
          ids.map((id) => (
            <span
              key={id}
              data-testid={`telegram-allowlist-chip-${id}`}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-base-secondary px-2.5 py-1 font-mono text-xs text-tertiary-light"
            >
              {id}
              <button
                type="button"
                data-testid={`telegram-allowlist-remove-${id}`}
                aria-label={removeLabel(id)}
                disabled={busy}
                className="rounded-full px-1 text-muted hover:text-danger disabled:opacity-50"
                onClick={() => onRemove(id)}
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>
      <label className="flex flex-col gap-2">
        <span className="text-sm">{label}</span>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            data-testid="telegram-allowlist-input"
            type="text"
            value={draft}
            placeholder={placeholder}
            disabled={busy}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onAdd();
              }
            }}
            className={cn(formControlSettingsFieldClassName, "min-w-0 flex-1")}
          />
          <BrandButton
            testId="telegram-allowlist-add"
            type="button"
            variant="secondary"
            className="w-full shrink-0 sm:w-auto"
            isDisabled={busy || !draft.trim()}
            onClick={onAdd}
          >
            {addLabel}
          </BrandButton>
        </div>
        <span className="text-xs text-muted">{hint}</span>
      </label>
    </div>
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
  const [allowedChatIds, setAllowedChatIds] = useState<string[]>([]);
  const [chatIdDraft, setChatIdDraft] = useState("");
  const [showTokenForm, setShowTokenForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyState = (next: TelegramSetupState) => {
    setState(next);
    setAllowedChatIds(parseAllowedChatIds(next.allowedChatIds));
  };

  useEffect(() => {
    if (!session) {
      setState(null);
      setAllowedChatIds([]);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    getTelegramSetup()
      .then((next) => {
        if (cancelled) return;
        applyState(next);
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
      const next = await connectTelegram(
        token.trim(),
        allowedChatIds.join(","),
      );
      applyState(next);
      setChatIdDraft("");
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

  const handleAddChatIds = async () => {
    const candidates = splitChatIds(chatIdDraft);
    if (candidates.length === 0) return;
    const invalid = candidates.filter((id) => !CHAT_ID_PATTERN.test(id));
    if (invalid.length > 0) {
      setError(
        t(I18nKey.TELEGRAM$ERROR_INVALID_CHAT_ID, {
          ids: invalid.join(", "),
        }),
      );
      return;
    }
    const fresh = Array.from(new Set(candidates)).filter(
      (id) => !allowedChatIds.includes(id),
    );
    setError(null);
    if (fresh.length === 0) {
      setChatIdDraft("");
      return;
    }

    const nextIds = [...allowedChatIds, ...fresh].slice(0, 100);
    if (!connected) {
      setAllowedChatIds(nextIds);
      setChatIdDraft("");
      return;
    }

    setBusy(true);
    try {
      applyState(await addTelegramChatIds(fresh));
      setChatIdDraft("");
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

  const handleRemoveChatId = async (chatId: string) => {
    setError(null);
    if (!connected) {
      setAllowedChatIds((ids) => ids.filter((id) => id !== chatId));
      return;
    }
    setBusy(true);
    try {
      applyState(await removeTelegramChatId(chatId));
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
      setAllowedChatIds([]);
      setChatIdDraft("");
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

            <AllowedChatIdsEditor
              ids={allowedChatIds}
              draft={chatIdDraft}
              onDraftChange={setChatIdDraft}
              onAdd={handleAddChatIds}
              onRemove={handleRemoveChatId}
              busy={busy}
              label={t(I18nKey.TELEGRAM$ALLOWLIST_LABEL)}
              placeholder={t(I18nKey.TELEGRAM$ADD_CHAT_ID_PLACEHOLDER)}
              hint={t(I18nKey.TELEGRAM$ALLOWLIST_HINT)}
              emptyLabel={t(I18nKey.TELEGRAM$NO_CHAT_IDS)}
              addLabel={t(I18nKey.TELEGRAM$ADD)}
              removeLabel={(id) => t(I18nKey.TELEGRAM$REMOVE_CHAT_ID, { id })}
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
              <AllowedChatIdsEditor
                ids={allowedChatIds}
                draft={chatIdDraft}
                onDraftChange={setChatIdDraft}
                onAdd={handleAddChatIds}
                onRemove={handleRemoveChatId}
                busy={busy}
                label={t(I18nKey.TELEGRAM$ALLOWLIST_LABEL)}
                placeholder={t(I18nKey.TELEGRAM$ADD_CHAT_ID_PLACEHOLDER)}
                hint={t(I18nKey.TELEGRAM$ALLOWLIST_CONNECTED_HINT)}
                emptyLabel={t(I18nKey.TELEGRAM$NO_CHAT_IDS)}
                addLabel={t(I18nKey.TELEGRAM$ADD)}
                removeLabel={(id) => t(I18nKey.TELEGRAM$REMOVE_CHAT_ID, { id })}
              />
              <div className="mt-3 flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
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
