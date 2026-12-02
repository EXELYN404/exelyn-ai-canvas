import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
} from "remotion";
import {COLORS, FPS, clamp} from "../theme";
import {Globe} from "./Icons";
import {LogoMark} from "./Logo";

export const Outro = () => {
  const frame = useCurrentFrame();
  if (frame < 2918) {
    return null;
  }

  const opacity = interpolate(
    frame,
    [2918, 2988, 3206, 3240],
    [0, 1, 1, 0],
    clamp,
  );
  const logoIn = spring({
    frame: frame - 2938,
    fps: FPS,
    config: {damping: 16, stiffness: 90, mass: 1},
  });
  const textIn = spring({
    frame: frame - 2972,
    fps: FPS,
    config: {damping: 18, stiffness: 100, mass: 1},
  });
  const badgeIn = spring({
    frame: frame - 3010,
    fps: FPS,
    config: {damping: 18, stiffness: 100, mass: 1},
  });

  return (
    <AbsoluteFill
      style={{
        opacity,
        justifyContent: "center",
        alignItems: "center",
        paddingBottom: 30,
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 920,
          height: 920,
          borderRadius: 999,
          background:
            "radial-gradient(circle, rgba(167,139,250,0.17) 0%, rgba(96,165,250,0.06) 45%, transparent 68%)",
          filter: "blur(52px)",
        }}
      />

      <div
        style={{
          opacity: logoIn,
          transform: `scale(${0.8 + logoIn * 0.2}) translateY(${(1 - logoIn) * 22}px)`,
        }}
      >
        <LogoMark size={188} sweepAt={3024} sweepDuration={92} />
      </div>

      <div
        style={{
          marginTop: 42,
          textAlign: "center",
          opacity: textIn,
          transform: `translateY(${(1 - textIn) * 22}px)`,
        }}
      >
        <div
          style={{
            fontSize: 74,
            lineHeight: 0.98,
            fontWeight: 800,
            letterSpacing: -3.2,
            color: COLORS.text,
            textShadow: "0 0 46px rgba(167,139,250,0.22)",
          }}
        >
          EXELYN AI
        </div>
        <div
          style={{
            marginTop: 14,
            fontSize: 25,
            color: COLORS.muted,
            fontWeight: 500,
          }}
        >
          Website AI Coding Agent Gratis
        </div>
      </div>

      <div
        style={{
          marginTop: 44,
          opacity: badgeIn,
          transform: `translateY(${(1 - badgeIn) * 18}px)`,
          padding: "18px 26px",
          borderRadius: 24,
          border: "1px solid rgba(255,255,255,0.16)",
          background:
            "linear-gradient(145deg, rgba(255,255,255,0.09), rgba(255,255,255,0.03))",
          backdropFilter: "blur(20px)",
          boxShadow:
            "0 26px 70px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.14)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 10,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 11,
            fontSize: 23,
            color: COLORS.text,
            fontWeight: 600,
          }}
        >
          <Globe size={19} color={COLORS.accent} />
          exelyn-ai-cloud.vercel.app
          <span style={{color: COLORS.accent, fontSize: 20}}>↗</span>
        </div>
        <div
          style={{
            fontSize: 19,
            fontWeight: 700,
            color: COLORS.accent,
            letterSpacing: 0.2,
          }}
        >
          Coba Sekarang — Gratis
        </div>
      </div>

      <div
        style={{
          marginTop: 34,
          display: "flex",
          gap: 12,
          opacity: badgeIn * 0.9,
        }}
      >
        {["Free", "Open source", "No credit card"].map((item) => (
          <div
            key={item}
            style={{
              padding: "7px 13px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.1)",
              background: "rgba(255,255,255,0.03)",
              fontSize: 14,
              color: COLORS.muted,
              letterSpacing: 0.4,
            }}
          >
            {item}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
