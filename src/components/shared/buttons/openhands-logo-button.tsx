import { useTranslation } from "react-i18next";
import { ExelynMark } from "#/components/shared/exelyn-logo";
import { PRODUCT_BRAND_NAME } from "#/extensions/exelyn/branding";
import { NavigationLink } from "#/components/shared/navigation-link";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";

const DEFAULT_LOGO_SIZE = 30;

export type OpenHandsLogoButtonProps = {
  className?: string;
  /** Applied to the root `<svg>` (e.g. `max-w-none` so Tailwind preflight doesn’t clamp wide marks inside a narrow flex slot). */
  logoClassName?: string;
  logoWidth?: number;
  logoHeight?: number;
  /** Render the product name beside the mark (expanded rail). */
  showLabel?: boolean;
};

export function OpenHandsLogoButton({
  className,
  logoClassName,
  logoWidth = DEFAULT_LOGO_SIZE,
  logoHeight = DEFAULT_LOGO_SIZE,
  showLabel = false,
}: OpenHandsLogoButtonProps = {}) {
  const { t } = useTranslation("openhands");

  const ariaLabel = t(I18nKey.BRANDING$OPENHANDS_LOGO);

  return (
    <NavigationLink
      to="/conversations"
      aria-label={ariaLabel}
      className={cn(className)}
    >
      <span className="inline-flex min-w-0 items-center gap-2">
        <ExelynMark
          size={Math.min(logoWidth, logoHeight)}
          className={cn("text-contrast", logoClassName)}
        />
        {showLabel ? (
          <span className="truncate text-sm font-semibold tracking-wide text-contrast">
            {PRODUCT_BRAND_NAME}
          </span>
        ) : null}
      </span>
    </NavigationLink>
  );
}
