import { cva, type VariantProps } from "class-variance-authority";
import { stripOpenHandsLink } from "#/extensions/exelyn/branding";
import { cn } from "#/utils/utils";

const helpLinkVariants = cva("", {
  variants: {
    size: {
      default: "text-xs",
      settings: "text-sm text-muted font-normal leading-5.5",
    },
    linkColor: {
      default: "",
      white: "text-contrast",
    },
  },
  defaultVariants: {
    size: "default",
    linkColor: "default",
  },
});

interface HelpLinkProps extends VariantProps<typeof helpLinkVariants> {
  testId: string;
  text: string;
  linkText: string;
  /** Omitted when the upstream docs link was removed; the text renders plain. */
  href?: string;
  suffix?: string;
  /** Optional second link rendered after the suffix. */
  suffixLinkText?: string;
  suffixLinkHref?: string;
  /** Trailing text rendered after the second link (e.g. a period). */
  trailing?: string;
  className?: string;
  linkTextClassName?: string;
  suffixClassName?: string;
}

export function HelpLink({
  testId,
  text,
  linkText,
  href,
  suffix,
  suffixLinkText,
  suffixLinkHref,
  trailing,
  size,
  linkColor,
  className,
  linkTextClassName,
  suffixClassName,
}: HelpLinkProps) {
  const safeHref = stripOpenHandsLink(href);
  const safeSuffixHref = stripOpenHandsLink(suffixLinkHref);
  const linkClass = cn(
    "underline underline-offset-2",
    helpLinkVariants({ size, linkColor }),
    linkTextClassName,
  );
  const plainClass = cn(
    helpLinkVariants({ size, linkColor }),
    linkTextClassName,
  );

  return (
    <p
      data-testid={testId}
      className={cn(helpLinkVariants({ size }), className)}
    >
      {text}{" "}
      {safeHref ? (
        <a
          href={safeHref}
          rel="noreferrer noopener"
          target="_blank"
          className={linkClass}
        >
          {linkText}
        </a>
      ) : (
        <span className={plainClass}>{linkText}</span>
      )}
      {suffix && <span className={suffixClassName}>{suffix}</span>}
      {suffixLinkText ? (
        <>
          {" "}
          {safeSuffixHref ? (
            <a
              href={safeSuffixHref}
              rel="noreferrer noopener"
              target="_blank"
              className={linkClass}
            >
              {suffixLinkText}
            </a>
          ) : (
            <span className={plainClass}>{suffixLinkText}</span>
          )}
          {trailing}
        </>
      ) : null}
    </p>
  );
}
