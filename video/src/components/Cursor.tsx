import {interpolate, useCurrentFrame} from "remotion";
import {EASE_IN_OUT, clamp} from "../theme";

type Point = {f: number; x: number; y: number};

const POINTS: Point[] = [
  {f: 600, x: 640, y: 430},
  {f: 648, x: 392, y: 520},
  {f: 704, x: 392, y: 520},
  {f: 728, x: 560, y: 520},
  {f: 760, x: 612, y: 462},
  {f: 1206, x: 612, y: 462},
  {f: 1278, x: 392, y: 520},
  {f: 1300, x: 392, y: 520},
  {f: 1598, x: 560, y: 520},
  {f: 1640, x: 610, y: 468},
];

const CLICKS = [650, 730, 1282, 1602];

function positionAt(frame: number) {
  if (frame <= POINTS[0].f) {
    return {x: POINTS[0].x, y: POINTS[0].y};
  }
  for (let i = 0; i < POINTS.length - 1; i += 1) {
    const a = POINTS[i];
    const b = POINTS[i + 1];
    if (frame >= a.f && frame <= b.f) {
      const t = interpolate(frame, [a.f, b.f], [0, 1], {
        ...clamp,
        easing: EASE_IN_OUT,
      });
      return {x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t};
    }
  }
  const last = POINTS[POINTS.length - 1];
  return {x: last.x, y: last.y};
}

export const Cursor = () => {
  const frame = useCurrentFrame();
  if (frame < 596 || frame > 1680) {
    return null;
  }

  const {x, y} = positionAt(frame);
  const opacity = interpolate(
    frame,
    [596, 620, 1652, 1680],
    [0, 1, 1, 0],
    clamp,
  );
  const click = Math.max(
    0,
    ...CLICKS.map((f) => 1 - Math.abs(frame - f) / 9),
  );
  const press = click * 0.12;

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 24,
        height: 24,
        opacity,
        transform: `translate(-3px, -2px) scale(${1 - press})`,
        transformOrigin: "top left",
        zIndex: 50,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: -11,
          top: -11,
          width: 26,
          height: 26,
          borderRadius: 999,
          border: "2px solid rgba(255,255,255,0.8)",
          opacity: click * 0.7,
          transform: `scale(${1 + click * 1.5})`,
        }}
      />
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        style={{filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.65))"}}
      >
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
};
