import { Fragment, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";
import type { HomeLauncherMode } from "#/stores/home-launcher-mode-store";

export type { HomeLauncherMode };

interface HomeLauncherModeToggleProps {
  mode: HomeLauncherMode;
  onChange: (mode: HomeLauncherMode) => void;
}

const PILL_TRANSITION = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.55,
} as const;

function CodeBracketsIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
      aria-hidden
    >
      <motion.g
        animate={active ? { x: [0, -1.5, 0] } : { x: 0 }}
        transition={
          active ? { duration: 0.38, ease: "easeInOut" } : { duration: 0.15 }
        }
      >
        <path d="m8 6-6 6 6 6" />
      </motion.g>
      <motion.g
        animate={active ? { x: [0, 1.5, 0] } : { x: 0 }}
        transition={
          active ? { duration: 0.38, ease: "easeInOut" } : { duration: 0.15 }
        }
      >
        <path d="m16 18 6-6-6-6" />
      </motion.g>
    </svg>
  );
}

function ChatBubbleIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
      aria-hidden
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      {[0, 1, 2].map((dot) => (
        <motion.circle
          key={dot}
          cx={8.5 + dot * 3.5}
          cy="12"
          r="0.9"
          fill="currentColor"
          stroke="none"
          animate={active ? { opacity: [1, 0.25, 1] } : { opacity: 1 }}
          transition={
            active
              ? {
                  duration: 1.1,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: dot * 0.15,
                }
              : { duration: 0.15 }
          }
        />
      ))}
    </svg>
  );
}

export function HomeLauncherModeToggle({
  mode,
  onChange,
}: HomeLauncherModeToggleProps) {
  const { t } = useTranslation("openhands");
  const reduceMotion = useReducedMotion();
  const disableAnimation = reduceMotion || import.meta.env.MODE === "test";

  const options: Array<{
    value: HomeLauncherMode;
    label: string;
    icon: (active: boolean) => ReactNode;
  }> = [
    {
      value: "agent",
      label: t(I18nKey.HOME$MODE_AGENT),
      icon: (active) => (
        <CodeBracketsIcon active={active && !disableAnimation} />
      ),
    },
    {
      value: "chat",
      label: t(I18nKey.HOME$MODE_CHAT),
      icon: (active) => <ChatBubbleIcon active={active && !disableAnimation} />,
    },
  ];

  return (
    <div className="flex w-full justify-center">
      <LayoutGroup id="home-launch-mode">
        <div
          role="radiogroup"
          aria-label={t(I18nKey.HOME$MODE_TOGGLE_LABEL)}
          data-testid="home-launcher-mode-toggle"
          className="inline-flex items-center rounded-full bg-surface-raised p-1 text-sm font-medium"
        >
          {options.map((option, index) => {
            const isActive = option.value === mode;
            return (
              <Fragment key={option.value}>
                {index > 0 && (
                  <span
                    aria-hidden
                    className="mx-1 h-4 w-px shrink-0 bg-border"
                  />
                )}
                <button
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  data-testid={`home-launcher-mode-${option.value}`}
                  onClick={() => onChange(option.value)}
                  className={cn(
                    "relative inline-flex items-center gap-2 rounded-full px-5 py-2",
                    "cursor-pointer transition-colors",
                    // @spec HL-001 — Labels on the hover pill use the theme's high-emphasis ink
                    isActive
                      ? "text-contrast"
                      : "text-muted hover:text-contrast",
                    disableAnimation && isActive && "bg-interactive-hover",
                  )}
                >
                  {!disableAnimation && isActive ? (
                    <motion.span
                      layoutId="home-launch-mode-pill"
                      className="absolute inset-0 rounded-full bg-interactive-hover"
                      transition={PILL_TRANSITION}
                    />
                  ) : null}
                  <span className="relative z-10 inline-flex size-4 shrink-0 items-center justify-center">
                    {option.icon(isActive)}
                  </span>
                  <span className="relative z-10">{option.label}</span>
                </button>
              </Fragment>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
}
