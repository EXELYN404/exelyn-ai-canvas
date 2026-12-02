import {interpolate, useCurrentFrame} from "remotion";
import {COLORS, MONO, clamp} from "../theme";
import {Check, Plus, Terminal} from "./Icons";

const LINES = [
  {at: 2226, text: "$ npm run dev", color: COLORS.textSoft},
  {at: 2258, text: "▲ Next.js 15.1.0", color: COLORS.muted},
  {at: 2288, text: "  - Local:   http://localhost:3000", color: COLORS.textSoft},
  {at: 2316, text: "  - Network: http://192.168.1.12:3000", color: COLORS.dim},
  {at: 2344, text: "✓ Ready in 1.8s", color: COLORS.green},
];

export const TerminalView = () => {
  const frame = useCurrentFrame();
  const ready = interpolate(frame, [2350, 2386], [0, 1], clamp);
  const blink = Math.floor(frame / 16) % 2 === 0;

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
          height: 25,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "0 8px",
          borderBottom: `1px solid ${COLORS.border}`,
          background: "#0d0d12",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            fontSize: 6.4,
            color: COLORS.textSoft,
            borderTop: `1px solid ${COLORS.green}`,
            height: "100%",
            paddingTop: 1,
          }}
        >
          <Terminal size={8} color={COLORS.green} />
          TERMINAL
        </div>
        <Plus size={8} color={COLORS.dim} />
        <div
          style={{
            marginLeft: "auto",
            fontSize: 6,
            color: COLORS.dim,
          }}
        >
          zsh · 80×24
        </div>
      </div>

      <div
        style={{
          flex: 1,
          padding: "10px 10px",
          fontFamily: MONO,
          fontSize: 6.5,
          lineHeight: 1.85,
        }}
      >
        {LINES.map((line) => {
          if (frame < line.at) {
            return null;
          }
          return (
            <div key={line.text} style={{color: line.color}}>
              {line.text}
            </div>
          );
        })}
        {frame >= 2352 ? (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              marginTop: 5,
              padding: "3px 7px",
              borderRadius: 999,
              border: "1px solid rgba(52,211,153,0.28)",
              background: "rgba(52,211,153,0.09)",
              color: COLORS.green,
              fontSize: 6.2,
              opacity: ready,
              boxShadow: "0 0 18px rgba(52,211,153,0.12)",
            }}
          >
            <Check size={8} />
            Ready on http://localhost:3000
          </div>
        ) : null}
        <div style={{marginTop: 8, color: COLORS.dim}}>
          <span style={{color: COLORS.green}}>➜</span> exelyn-ai{" "}
          <span style={{color: COLORS.blue}}>git:(main)</span>{" "}
          <span
            style={{
              display: "inline-block",
              width: 4,
              height: 8,
              background: COLORS.textSoft,
              verticalAlign: "-1px",
              opacity: blink ? 0.9 : 0.15,
            }}
          />
        </div>
      </div>

      <div
        style={{
          height: 18,
          flexShrink: 0,
          borderTop: `1px solid ${COLORS.border}`,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 8px",
          fontSize: 5.8,
          color: COLORS.dim,
          background: "#0a0a0e",
        }}
      >
        <span style={{color: COLORS.green}}>●</span> dev server
        <span style={{marginLeft: "auto"}}>node 22 · pnpm</span>
      </div>
    </div>
  );
};
