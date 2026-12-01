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
    "--cool-grey-50": "#FAFAFA",
    "--cool-grey-100": "#F4F4F5",
    "--cool-grey-200": "#E4E4E7",
    "--cool-grey-300": "#D4D4D8",
    "--cool-grey-400": "#A1A1AA",
    "--cool-grey-500": "#71717A",
    "--cool-grey-600": "#52525B",
    "--cool-grey-700": "#3F3F46",
    "--cool-grey-800": "#1F1F23",
    "--cool-grey-900": "#141417",
    "--cool-grey-925": "#121215",
    "--cool-grey-950": "#09090B",
    "--cool-grey-975": "#050507",
  },
  heroui,
  tokens: {
    "--oh-color-base": "#09090B",
    "--oh-color-base-secondary": "#121215",
    "--oh-color-primary": "#34D399",
    "--oh-color-basic": "#121215",
    "--oh-color-content": "#F4F4F5",
    "--oh-color-danger": "#F87171",
    "--oh-color-success": "#34D399",
    "--oh-color-tertiary": "#22D3EE",
    "--oh-color-tertiary-light": "#67E8F9",
    "--oh-color-logo": "#34D399",
  },
};
