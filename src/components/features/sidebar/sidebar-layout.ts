import { cn } from "#/utils/utils";

/** Nav rows and side nav links — hover color/background snap instantly (no fade). */
export const navInteractiveTransitionClassName =
  "transition-none motion-reduce:transition-none";

/** Expanded sidebar icon tile beside labels (matches 40px nav rows). */
export const SIDEBAR_ICON_SLOT_CLASS =
  "flex size-7 shrink-0 items-center justify-center rounded-lg border border-transparent bg-surface/40 transition-colors group-hover:border-border/60 group-hover:bg-surface-raised/70";

/** Collapsed rail: 40px-tall hit target; width follows the row (full rail). */
export const SIDEBAR_COLLAPSED_ICON_SLOT_CLASS =
  "relative h-10 min-h-10 max-h-10 w-full shrink-0";

export function sidebarHeaderRowClassName(collapsed: boolean): string {
  return cn(
    "flex h-12 min-h-12 shrink-0 items-center w-full",
    collapsed ? "px-0" : "gap-2 pl-2.5 pr-2.5",
  );
}

export const SIDEBAR_ROW_INTERACTIVE_CLASS = {
  // Real liquid glass: a frosted translucent pill with an inner top highlight
  // and a soft shadow, instead of a thin outline that only resembles glass.
  // The brand accent stays off the nav so the selected row reads as glass.
  active:
    "relative bg-white/[0.07] text-contrast font-normal backdrop-blur-md border border-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_3px_rgba(0,0,0,0.3)] before:absolute before:left-1 before:top-1/2 before:h-5 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-contrast/60",
  idle: "text-muted hover:text-contrast hover:bg-surface-raised/70",
} as const;

export function sidebarNavListClassName(collapsed: boolean): string {
  return cn(
    "flex flex-col gap-1 w-full shrink-0 items-stretch",
    !collapsed && "pr-2.5",
  );
}

export function sidebarNavRowClassName(options?: {
  indent?: boolean;
  collapsed?: boolean;
}): string {
  const { indent = false, collapsed = false } = options ?? {};
  return cn(
    "flex h-10 min-h-10 min-w-0 items-center rounded-xl",
    navInteractiveTransitionClassName,
    "text-sm leading-5 w-full",
    collapsed
      ? "group gap-0 px-0 overflow-visible bg-transparent hover:bg-transparent"
      : "group gap-2.5 px-2 overflow-hidden",
    indent && !collapsed && "pl-7",
  );
}

export function sidebarCollapsedIconBgClassName(active: boolean): string {
  return cn(
    "pointer-events-none absolute inset-0 z-0 rounded-xl",
    navInteractiveTransitionClassName,
    active
      ? "bg-surface-raised"
      : "bg-transparent group-hover:bg-surface-raised",
  );
}

/** Matches expanded row `px-2.5` + 18px icon column alignment. */
export function sidebarCollapsedIconGlyphClassName(active: boolean): string {
  return cn(
    // Full width inside the 36px-tall slot; `pl-2.5` aligns with expanded `px-2.5` rows.
    // Do not set a narrow `w-4.5` here — with horizontal padding it shrinks the glyph.
    "relative z-1 flex h-full w-full items-center justify-start pl-2.5 [&_svg]:shrink-0",
    active
      ? "text-contrast font-normal"
      : "text-muted group-hover:text-contrast",
  );
}

export function sidebarNavLabelClassName(collapsed: boolean): string {
  if (collapsed) {
    return "sr-only";
  }
  return "min-w-0 truncate";
}

export const SIDEBAR_ICON_BUTTON_CLASS = cn(
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
  navInteractiveTransitionClassName,
  "cursor-pointer",
);

/** Logo + expand overlay when the desktop rail is collapsed. */
export const SIDEBAR_COLLAPSED_LOGO_WRAPPER_CLASS = cn(
  "relative hidden md:block shrink-0 overflow-visible",
  SIDEBAR_COLLAPSED_ICON_SLOT_CLASS,
);

export const SIDEBAR_COLLAPSE_TOGGLE_OVERLAY_CLASS = cn(
  "absolute left-1/2 top-1/2 hidden h-7 w-7 -translate-x-1/2 -translate-y-1/2 md:inline-flex",
  "items-center justify-center rounded-md",
  navInteractiveTransitionClassName,
  "cursor-pointer",
  "text-muted hover:text-contrast hover:bg-surface-raised",
);

/** Expanded desktop sidebar width, adjustable by dragging its right edge. */
export const SIDEBAR_WIDTH_STORAGE_KEY = "openhands-sidebar-width";
export const SIDEBAR_DEFAULT_WIDTH_PX = 300;
export const SIDEBAR_MIN_WIDTH_PX = 240;
export const SIDEBAR_MAX_WIDTH_PX = 560;
export const SIDEBAR_RESIZE_HANDLE_TEST_ID = "sidebar-resize-handle";
