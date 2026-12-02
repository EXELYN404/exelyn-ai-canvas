import type {CSSProperties} from "react";

type IconProps = {
  size?: number;
  color?: string;
  style?: CSSProperties;
};

const svg = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const Plus = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const Message = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
  </svg>
);

export const Settings = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
  </svg>
);

export const FileIcon = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
  </svg>
);

export const Code = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="m8 6-6 6 6 6M16 6l6 6-6 6" />
  </svg>
);

export const Terminal = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="m4 17 6-6-6-6M12 19h8" />
  </svg>
);

export const Globe = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
  </svg>
);

export const Check = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

export const ArrowUp = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M12 19V5M5 12l7-7 7 7" />
  </svg>
);

export const Search = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </svg>
);

export const Folder = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

export const ChevronDown = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const Lock = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

export const Refresh = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6" />
  </svg>
);

export const Sparkles = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <path d="M19 16v4M17 18h4" />
  </svg>
);

export const Play = ({size = 12, color = "currentColor", style}: IconProps) => (
  <svg {...svg(size)} style={{color, ...style}}>
    <path d="M8 5v14l11-7z" />
  </svg>
);

export const Dot = ({size = 8, color = "currentColor", style}: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 8 8" style={{color, ...style}}>
    <circle cx="4" cy="4" r="3.2" fill="currentColor" />
  </svg>
);

export const Spinner = ({
  size = 12,
  color = "currentColor",
  style,
}: IconProps) => (
  <svg
    {...svg(size)}
    style={{color, animation: "none", ...style}}
  >
    <path d="M12 3a9 9 0 1 0 9 9" />
  </svg>
);
