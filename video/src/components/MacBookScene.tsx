import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
} from "remotion";
import {COLORS, EASE_IN_OUT, FPS, clamp, seg} from "../theme";
import {MacBook} from "./MacBook";

function cameraAt(frame: number) {
  let scale = 1;
  let x = 0;
  let y = 0;

  if (frame >= 600 && frame < 760) {
    const t = seg(frame, 600, 760, 0, 1, EASE_IN_OUT);
    scale = 1 + 1.4 * t;
    x = 144 * t;
    y = -184 * t;
  } else if (frame >= 760 && frame < 1140) {
    const t = seg(frame, 760, 1140, 0, 1, EASE_IN_OUT);
    scale = 2.4 + 0.05 * t;
    x = 144;
    y = -184 - 6 * t;
  } else if (frame >= 1140 && frame < 1280) {
    const t = seg(frame, 1140, 1280, 0, 1, EASE_IN_OUT);
    scale = 2.45 - 1.23 * t;
    x = 144 * (1 - t);
    y = -190 * (1 - t);
  } else if (frame >= 1280 && frame < 1660) {
    scale = 1.22;
  } else if (frame >= 1660 && frame < 1760) {
    const t = seg(frame, 1660, 1760, 0, 1, EASE_IN_OUT);
    scale = 1.22 + 0.43 * t;
    x = 99 * t;
    y = -120 * t;
  } else if (frame >= 1760 && frame < 1860) {
    scale = 1.65;
    x = 99;
    y = -120;
  } else if (frame >= 1860 && frame < 1980) {
    const t = seg(frame, 1860, 1980, 0, 1, EASE_IN_OUT);
    scale = 1.65 + 0.7 * t;
    x = 99 - 779 * t;
    y = -120 + 100 * t;
  } else if (frame >= 1980 && frame < 2400) {
    const t = seg(frame, 1980, 2400, 0, 1, EASE_IN_OUT);
    scale = 2.35 + 0.03 * t;
    x = -680;
    y = -20;
  } else if (frame >= 2400 && frame < 2560) {
    const t = seg(frame, 2400, 2560, 0, 1, EASE_IN_OUT);
    scale = 2.38 - 1.13 * t;
    x = -680 * (1 - t);
    y = -20 * (1 - t);
  } else if (frame >= 2560) {
    scale = 1.25;
  }

  return {scale, x, y};
}

export const MacBookScene = () => {
  const frame = useCurrentFrame();
  if (frame < 316 || frame > 2926) {
    return null;
  }

  const opacity = interpolate(
    frame,
    [316, 350, 2868, 2924],
    [0, 1, 1, 0],
    clamp,
  );
  const enter = spring({
    frame: frame - 316,
    fps: FPS,
    config: {damping: 18, stiffness: 82, mass: 1.05},
  });
  const entranceScale = interpolate(enter, [0, 1], [0.82, 1]);
  const entranceY = interpolate(enter, [0, 1], [132, 0]);
  const rotateX = interpolate(enter, [0, 1], [18, 0]);
  const rotateY = interpolate(enter, [0, 1], [-12, 0]);
  const camera = cameraAt(frame);

  return (
    <AbsoluteFill style={{opacity}}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 1180,
          height: 820,
          transform: "translate(-50%, -50%)",
          background:
            "radial-gradient(ellipse, rgba(167,139,250,0.18) 0%, rgba(96,165,250,0.08) 40%, transparent 70%)",
          filter: "blur(46px)",
        }}
      />

      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "74%",
          width: 1120,
          height: 260,
          transform: "translate(-50%, -50%)",
          background:
            "radial-gradient(ellipse, rgba(167,139,250,0.17) 0%, rgba(96,165,250,0.06) 45%, transparent 72%)",
          filter: "blur(42px)",
        }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          perspective: 2200,
          perspectiveOrigin: "50% 50%",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
            transformOrigin: "50% 50%",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: `translate(-50%, -50%) translateY(${entranceY}px) scale(${entranceScale}) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`,
              transformStyle: "preserve-3d",
            }}
          >
            <MacBook />
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: "50%",
          bottom: 96,
          transform: "translateX(-50%)",
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 13px",
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,0.1)",
          background: "rgba(8,8,10,0.55)",
          backdropFilter: "blur(14px)",
          color: COLORS.muted,
          fontSize: 14,
          letterSpacing: 0.3,
          opacity: interpolate(
            frame,
            [420, 500, 2360, 2420],
            [0, 1, 1, 0],
            clamp,
          ),
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: COLORS.green,
            boxShadow: `0 0 8px ${COLORS.green}`,
          }}
        />
        EXELYN AI · live build
      </div>
    </AbsoluteFill>
  );
};
