import type { ColorThemeDefinition } from "../types";
import { openhandsDeepsea } from "./openhands-deepsea";

/**
 * EXELYN obsidian: near-black liquid glass with emerald/cyan accents.
 *
 * The cool-grey scale is remapped so every Canvas surface (shell, panels,
 * inputs, editor) lands in the obsidian range without touching component
 * styles; the accent tokens carry the brand. HeroUI channels are inherited
 * from the DeepSea theme with their lightness compressed toward black.
 */
const compressLightness = (hsl: string): string => {
  const parts = hsl.trim().split(/\s+/);
  if (parts.length !== 3) return hsl;
  const [h, s, l] = parts;
  const lightness = Math.max(2, Math.min(96, Number.parseFloat(l) * 0.82));
  return `${h} ${s} ${lightness.toFixed(2)}%`;
};

const heroui = Object.fromEntries(
  Object.entries(openhandsDeepsea.heroui).map(([name, value]) => [
    name,
    compressLightness(value),
  ]),
);

export const exelynObsidian: ColorThemeDefinition = {
  label: "EXELYN-Obsidian",
  appearance: "dark",
  scale: {
    "--cool-grey-50": "#F2F7F5",
    "--cool-grey-100": "#E2EDE9",
    "--cool-grey-200": "#C4D8D2",
    "--cool-grey-300": "#9BB5AF",
    "--cool-grey-400": "#6F8A85",
    "--cool-grey-500": "#516763",
    "--cool-grey-600": "#3B4C49",
    "--cool-grey-700": "#2A3735",
    "--cool-grey-800": "#1B2322",
    "--cool-grey-900": "#121718",
    "--cool-grey-925": "#0C1011",
    "--cool-grey-950": "#07080B",
    "--cool-grey-975": "#040507",
  },
  heroui,
  tokens: {
    "--oh-color-base": "#07080B",
    "--oh-color-base-secondary": "#0C1011",
    "--oh-color-primary": "#34D399",
    "--oh-color-basic": "#0C1011",
    "--oh-color-content": "#E2EDE9",
    "--oh-color-danger": "#F87171",
    "--oh-color-success": "#34D399",
    "--oh-color-tertiary": "#22D3EE",
    "--oh-color-tertiary-light": "#67E8F9",
    "--oh-color-logo": "#34D399",
  },
};
