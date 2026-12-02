import {useCurrentFrame} from "remotion";
import {COLORS, EASE_IN_OUT, seg} from "../theme";
import {Lock, Refresh} from "./Icons";
import {LandingPreview} from "./LandingPreview";

const BrowserCursor = ({x, y, opacity}: {x: number; y: number; opacity: number}) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: 24,
      height: 24,
      opacity,
      transform: "scale(1.15)",
      transformOrigin: "top left",
      filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.65))",
      pointerEvents: "none",
    }}
  >
    <svg width="24" height="24" viewBox="0 0 24 24">
      <path
        d="M5 3L19.5 12.2L12.4 13.6L9.2 20.4L5 3Z"
        fill="#ffffff"
        stroke="#111114"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  </div>
);

export const PreviewView = () => {
  const frame = useCurrentFrame();
  const scroll = seg(frame, 2520, 2900, 0, -310, EASE_IN_OUT);
  const cursorY = seg(frame, 2500, 2900, 470, 356, EASE_IN_OUT);
  const cursorOpacity =
    frame < 2492 ? 0 : frame > 2890 ? Math.max(0, (2910 - frame) / 20) : 1;

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#08080b",
      }}
    >
      <div
        style={{
          height: 34,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 9,
          padding: "0 11px",
          borderBottom: `1px solid ${COLORS.border}`,
          background: "#0d0d12",
        }}
      >
        <div style={{display: "flex", gap: 5}}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: "#ff5f57",
            }}
          />
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: "#febc2e",
            }}
          />
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: "#28c840",
            }}
          />
        </div>
        <span style={{fontSize: 11, color: COLORS.dim, lineHeight: 1}}>
          ‹
        </span>
        <span style={{fontSize: 11, color: COLORS.dim, lineHeight: 1}}>
          ›
        </span>
        <div
          style={{
            flex: 1,
            height: 21,
            borderRadius: 6,
            background: "#08080b",
            border: `1px solid ${COLORS.border}`,
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "0 8px",
            margin: "0 6px",
          }}
        >
          <Lock size={7} color={COLORS.green} />
          <span style={{fontSize: 6.6, color: COLORS.textSoft}}>
            localhost:3000
          </span>
          <span
            style={{
              marginLeft: "auto",
              fontSize: 6,
              color: COLORS.dim,
            }}
          >
            Preview
          </span>
        </div>
        <Refresh size={9} color={COLORS.dim} />
      </div>

      <div style={{position: "relative", flex: 1, overflow: "hidden"}}>
        <LandingPreview scroll={scroll} />
        <BrowserCursor
          x={700}
          y={cursorY}
          opacity={cursorOpacity}
        />
        <div
          style={{
            position: "absolute",
            right: 13,
            top: 13,
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "4px 8px",
            borderRadius: 999,
            border: "1px solid rgba(52,211,153,0.25)",
            background: "rgba(52,211,153,0.08)",
            color: COLORS.green,
            fontSize: 6.2,
            fontWeight: 600,
            backdropFilter: "blur(10px)",
          }}
        >
          <span
            style={{
              width: 4,
              height: 4,
              borderRadius: 999,
              background: COLORS.green,
              boxShadow: `0 0 7px ${COLORS.green}`,
            }}
          />
          Live preview
        </div>
      </div>
    </div>
  );
};
