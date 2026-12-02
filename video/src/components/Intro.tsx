import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
} from "remotion";
import {COLORS, FPS, clamp} from "../theme";
import {LogoMark} from "./Logo";

const pill: React.CSSProperties = {
  padding: "9px 16px",
  borderRadius: 999,
  border: "1px solid rgba(255,255,255,0.12)",
  background: "rgba(255,255,255,0.045)",
  color: COLORS.textSoft,
  fontSize: 15,
  fontWeight: 600,
  letterSpacing: 1.6,
  textTransform: "uppercase",
};

export const Intro = () => {
  const frame = useCurrentFrame();
  if (frame > 336) {
    return null;
  }

  const opacity = interpolate(frame, [0, 22, 290, 316], [0, 1, 1, 0], clamp);
  const logoIn = spring({
    frame: frame - 6,
    fps: FPS,
    config: {damping: 16, stiffness: 90, mass: 1},
  });
  const titleIn = spring({
    frame: frame - 40,
    fps: FPS,
    config: {damping: 18, stiffness: 100, mass: 1},
  });
  const subIn = spring({
    frame: frame - 64,
    fps: FPS,
    config: {damping: 18, stiffness: 100, mass: 1},
  });
  const badgeIn = spring({
    frame: frame - 92,
    fps: FPS,
    config: {damping: 18, stiffness: 100, mass: 1},
  });

  return (
    <AbsoluteFill
      style={{
        opacity,
        justifyContent: "center",
        alignItems: "center",
        paddingBottom: 40,
      }}
    >
      <div
        style={{
          transform: `translateY(${(1 - logoIn) * 46}px) scale(${0.7 + logoIn * 0.3})`,
          opacity: logoIn,
        }}
      >
        <LogoMark size={208} sweepAt={66} sweepDuration={74} />
      </div>

      <div
        style={{
          marginTop: 46,
          opacity: titleIn,
          transform: `translateY(${(1 - titleIn) * 26}px)`,
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontSize: 78,
            lineHeight: 0.98,
            fontWeight: 800,
            letterSpacing: -3.4,
            color: COLORS.text,
            textShadow: "0 0 46px rgba(167,139,250,0.24)",
          }}
        >
          EXELYN AI
        </div>
        <div
          style={{
            marginTop: 18,
            fontSize: 29,
            lineHeight: 1.3,
            color: COLORS.muted,
            fontWeight: 500,
            letterSpacing: 0.1,
          }}
        >
          Website AI Coding Agent Gratis
        </div>
      </div>

      <div
        style={{
          marginTop: 38,
          display: "flex",
          gap: 12,
          opacity: badgeIn,
          transform: `translateY(${(1 - badgeIn) * 14}px)`,
        }}
      >
        <div style={pill}>Free</div>
        <div style={pill}>Open source</div>
        <div style={pill}>Agentic</div>
      </div>
    </AbsoluteFill>
  );
};
