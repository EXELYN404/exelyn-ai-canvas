import { useEffect } from "react";
import { useParams } from "react-router";
import { useConversationExecutionStatus } from "#/hooks/use-conversation-execution-status";
import { EXELYN_MARK_PATHS } from "#/components/shared/exelyn-logo";
import { ExecutionStatus } from "#/types/agent-server/core/base/common";

type Visual = "running" | "idle" | "error" | "paused" | "unknown";

const INK: Record<Visual, string> = {
  running: "#34D399",
  idle: "#34D399",
  error: "#F87171",
  paused: "#71717A",
  unknown: "#52525B",
};

const visualFor = (status: ExecutionStatus | null | undefined): Visual => {
  switch (status) {
    case ExecutionStatus.RUNNING:
      return "running";
    case ExecutionStatus.IDLE:
    case ExecutionStatus.WAITING_FOR_CONFIRMATION:
    case ExecutionStatus.FINISHED:
      return "idle";
    case ExecutionStatus.ERROR:
    case ExecutionStatus.STUCK:
      return "error";
    case ExecutionStatus.PAUSED:
      return "paused";
    default:
      return "unknown";
  }
};

const SIZE = 64;
const PAINT_MS = 90;
const PULSE_MS = 2600;
const RING_MS = 1800;

function drawIcon(
  context: CanvasRenderingContext2D,
  visual: Visual,
  elapsed: number,
) {
  const ctx = context;
  ctx.clearRect(0, 0, SIZE, SIZE);

  const tile = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  tile.addColorStop(0, "#141417");
  tile.addColorStop(1, "#050507");
  ctx.fillStyle = tile;
  ctx.beginPath();
  ctx.roundRect(1, 1, SIZE - 2, SIZE - 2, 14);
  ctx.fill();
  ctx.strokeStyle = "#3F3F46";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.translate(SIZE * 0.07, SIZE * 0.06);
  const scale = (SIZE * 0.86) / 120;
  ctx.scale(scale, scale);
  EXELYN_MARK_PATHS.forEach(({ d, fill }) => {
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(d));
  });
  ctx.restore();

  const cx = SIZE - 14;
  const cy = SIZE - 14;
  const ink = INK[visual];

  if (visual === "running") {
    const progress = (elapsed % RING_MS) / RING_MS;
    ctx.globalAlpha = (1 - progress) * 0.45;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5 + progress * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Matches Tailwind's animate-pulse curve: 1 → 0.5 → 1 over ~2.6s.
  ctx.globalAlpha =
    visual === "running"
      ? 0.75 + 0.25 * Math.cos((elapsed / PULSE_MS) * Math.PI * 2)
      : 1;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "#09090B";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 7.2, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Paints the mark plus a status indicator into the tab favicon. A tab can only
 * hold an image, so the indicator is drawn on a canvas — the browser-tab
 * equivalent of the sidebar's animated status dot.
 */
export function useStatusFavicon() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const visual = visualFor(useConversationExecutionStatus());

  useEffect(() => {
    if (typeof document === "undefined" || !conversationId) return;

    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const existing =
      document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const link =
      existing ??
      document.head.appendChild(
        Object.assign(document.createElement("link"), { rel: "icon" }),
      );
    const previousHref = link.getAttribute("href");
    const previousType = link.getAttribute("type");
    link.type = "image/png";

    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const animate = visual === "running" && !reducedMotion;

    let frame = 0;
    let lastPaint = -PAINT_MS;
    const startedAt = performance.now();

    const paint = (now: number) => {
      if (now - lastPaint >= PAINT_MS) {
        drawIcon(ctx, visual, now - startedAt);
        link.href = canvas.toDataURL("image/png");
        lastPaint = now;
      }
      if (animate) frame = requestAnimationFrame(paint);
    };

    paint(performance.now());

    return () => {
      cancelAnimationFrame(frame);
      if (previousHref) {
        link.href = previousHref;
        if (previousType) link.type = previousType;
      }
    };
  }, [conversationId, visual]);
}
