import { PRODUCT_BRAND_NAME } from "#/extensions/exelyn/branding";
import { cn } from "#/utils/utils";

export const EXELYN_MARK_PATHS = [
  { d: "M26 20L52 40L26 58V20Z", fill: "#FFFFFF" },
  { d: "M94 20L68 40L94 58V20Z", fill: "#A1A1AA" },
  { d: "M52 40H68L60 66L52 40Z", fill: "#FFFFFF" },
  { d: "M26 58L52 40L60 66L36 82L26 58Z", fill: "#D4D4D8" },
  { d: "M94 58L68 40L60 66L84 82L94 58Z", fill: "#FFFFFF" },
  { d: "M36 82L60 66L84 82L60 102L36 82Z", fill: "#71717A" },
  { d: "M54 74H66L60 83L54 74Z", fill: "#FFFFFF" },
];

// Flat greys stand in for the four paper shades when the mark has to inherit
// the surrounding text colour (chips, tiles, buttons).
const MONO_OPACITY = [1, 0.65, 1, 0.8, 1, 0.45, 1];

export const EXELYN_MARK_VIEWBOX = "0 0 120 120";

interface ExelynMarkProps {
  /** Rendered edge length in px; the mark is square. */
  size?: number;
  mono?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function ExelynMark({
  size = 24,
  mono = false,
  className,
  "data-testid": testId,
}: ExelynMarkProps) {
  return (
    <svg
      viewBox={EXELYN_MARK_VIEWBOX}
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      data-testid={testId}
      aria-hidden="true"
    >
      {EXELYN_MARK_PATHS.map((path, index) => (
        <path
          key={path.d}
          d={path.d}
          fill={mono ? "currentColor" : path.fill}
          opacity={mono ? MONO_OPACITY[index] : undefined}
        />
      ))}
    </svg>
  );
}

interface ExelynWordmarkProps {
  markSize?: number;
  className?: string;
  textClassName?: string;
  accentClassName?: string;
}

/** Mark + product-name lockup, sized in `em` so callers only pick `markSize`. */
export function ExelynWordmark({
  markSize = 22,
  className,
  textClassName,
  accentClassName,
}: ExelynWordmarkProps) {
  const [wordmark, ...rest] = PRODUCT_BRAND_NAME.split(" ");
  const suffix = rest.length > 0 ? ` ${rest.join(" ")}` : "";

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <ExelynMark size={markSize} />
      <span className="text-[0.95rem] tracking-[0.16em] whitespace-nowrap">
        <span className={cn("font-extrabold text-contrast", textClassName)}>
          {wordmark}
        </span>
        <span className={cn("font-light text-muted", accentClassName)}>
          {suffix}
        </span>
      </span>
    </span>
  );
}
