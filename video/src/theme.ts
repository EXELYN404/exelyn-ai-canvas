import {Easing, interpolate} from "remotion";
import {loadFont} from "@remotion/google-fonts/Inter";

const inter = loadFont("normal", {
  weights: ["400", "500", "600", "700", "800", "900"],
  subsets: ["latin"],
});

export const FONT = `${inter.fontFamily}, "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
export const MONO =
  '"SFMono-Regular", "JetBrains Mono", "Cascadia Code", Consolas, "Liberation Mono", monospace';

export const FPS = 60;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const DURATION = 54 * FPS;

export const COLORS = {
  bg: "#08080a",
  bgSoft: "#0b0b0f",
  panel: "#0d0d12",
  panel2: "#111118",
  panel3: "#15151d",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.14)",
  text: "#f4f4f5",
  textSoft: "#d4d4d8",
  muted: "#9a9aa6",
  dim: "#6b6b78",
  accent: "#a78bfa",
  accentSoft: "rgba(167,139,250,0.16)",
  blue: "#60a5fa",
  cyan: "#67e8f9",
  green: "#34d399",
  amber: "#fbbf24",
  pink: "#f0abfc",
  white: "#ffffff",
} as const;

export const EASE = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

export const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

export function seg(
  frame: number,
  start: number,
  end: number,
  from: number,
  to: number,
  easing = EASE,
) {
  return interpolate(frame, [start, end], [from, to], {...clamp, easing});
}
