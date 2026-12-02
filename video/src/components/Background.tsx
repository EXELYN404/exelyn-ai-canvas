import {AbsoluteFill, useCurrentFrame} from "remotion";
import {COLORS} from "../theme";

const NOISE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E")`;

export const Background = () => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 170) * 34;
  const drift2 = Math.cos(frame / 210) * 46;

  return (
    <AbsoluteFill style={{backgroundColor: COLORS.bg, overflow: "hidden"}}>
      <div
        style={{
          position: "absolute",
          inset: "-18%",
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.038) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.038) 1px, transparent 1px)",
          backgroundSize: "78px 78px",
          maskImage:
            "radial-gradient(circle at 50% 44%, black 0%, transparent 72%)",
          WebkitMaskImage:
            "radial-gradient(circle at 50% 44%, black 0%, transparent 72%)",
          opacity: 0.7,
          transform: `translate(${drift * 0.35}px, ${drift2 * 0.25}px)`,
        }}
      />

      <div
        style={{
          position: "absolute",
          width: 980,
          height: 980,
          left: -360 + drift,
          top: -320 + drift2 * 0.4,
          background:
            "radial-gradient(circle, rgba(139,92,246,0.26) 0%, rgba(139,92,246,0.08) 42%, transparent 68%)",
          filter: "blur(30px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 1100,
          height: 1100,
          right: -460 - drift2 * 0.5,
          bottom: -380 + drift * 0.3,
          background:
            "radial-gradient(circle, rgba(96,165,250,0.2) 0%, rgba(96,165,250,0.06) 45%, transparent 70%)",
          filter: "blur(36px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 720,
          height: 720,
          left: 260 + drift2 * 0.6,
          top: 620 + drift * 0.5,
          background:
            "radial-gradient(circle, rgba(255,255,255,0.07) 0%, transparent 65%)",
          filter: "blur(28px)",
        }}
      />

      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "31%",
          height: 1,
          background:
            "linear-gradient(90deg, transparent, rgba(167,139,250,0.22), rgba(96,165,250,0.16), transparent)",
          opacity: 0.65,
        }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          background: NOISE,
          opacity: 0.045,
          mixBlendMode: "overlay",
        }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 50% 46%, transparent 32%, rgba(0,0,0,0.55) 78%, rgba(0,0,0,0.86) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
