import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { chatInputIconButtonClassName } from "#/utils/form-control-classes";
import { cn } from "#/utils/utils";

export interface ChatMagicPromptButtonProps {
  onClick: () => void;
  disabled?: boolean;
}

export function ChatMagicPromptButton({
  onClick,
  disabled = false,
}: ChatMagicPromptButtonProps) {
  const { t } = useTranslation("openhands");
  const label = t(I18nKey.CHAT_INTERFACE$MAGIC_PROMPT);

  return (
    <button
      type="button"
      className={cn(
        chatInputIconButtonClassName,
        "shrink-0 size-8",
        disabled && "cursor-not-allowed text-text-subtle",
      )}
      aria-label={label}
      title={label}
      data-testid="magic-prompt-button"
      onClick={onClick}
      disabled={disabled}
    >
      <Sparkles className="size-4" aria-hidden />
    </button>
  );
}
