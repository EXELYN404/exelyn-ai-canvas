import {Img, interpolate, staticFile, useCurrentFrame} from "remotion";
import {clamp} from "../theme";

type LogoMarkProps = {
  size?: number;
  sweepAt?: number;
  sweepDuration?: number;
  glow?: number;
};

export const LogoMark = ({
  size = 180,
  sweepAt = 60,
  sweepDuration = 80,
  glow = 0.26,
}: LogoMarkProps) => {
  const frame = useCurrentFrame();
  const sweep = interpolate(
    frame,
    [sweepAt, sweepAt + sweepDuration],
    [-70, 140],
    clamp,
  );

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.22,
        background: "linear-gradient(155deg, #121218 0%, #08080a 62%)",
        border: "1px solid rgba(255,255,255,0.14)",
        boxShadow: `0 0 ${size * 0.55}px rgba(167,139,250,${glow}), 0 30px 80px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.1)`,
        position: "relative",
        overflow: "hidden",
        display: "grid",
        placeItems: "center",
      }}
    >
      <Img
        src={staticFile("exelyn-icon.svg")}
        style={{width: size * 0.64, height: size * 0.64}}
      />
      <div
        style={{
          position: "absolute",
          top: "-24%",
          left: `${sweep}%`,
          width: "34%",
          height: "148%",
          background:
            "linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)",
          transform: "rotate(18deg)",
          filter: "blur(9px)",
          opacity: 0.6,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: size * 0.22,
          boxShadow: "inset 0 0 48px rgba(167,139,250,0.14)",
        }}
      />
    </div>
  );
};
