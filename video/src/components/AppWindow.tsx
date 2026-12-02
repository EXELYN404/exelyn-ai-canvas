import {useCurrentFrame} from "remotion";
import {COLORS, EASE_IN_OUT, seg} from "../theme";
import {ChatPanel} from "./ChatPanel";
import {Cursor} from "./Cursor";
import {RightPanel} from "./RightPanel";
import {Sidebar} from "./Sidebar";

export const SCREEN_W = 900;
export const SCREEN_H = 562;

export const AppWindow = () => {
  const frame = useCurrentFrame();
  const expand = seg(frame, 2400, 2540, 0, 1, EASE_IN_OUT);
  const hideChrome = seg(frame, 2400, 2500, 1, 0, EASE_IN_OUT);
  const rightWidth = 310 + expand * (SCREEN_W - 310);

  return (
    <div
      style={{
        position: "relative",
        width: SCREEN_W,
        height: SCREEN_H,
        background: COLORS.bgSoft,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          width: SCREEN_W,
          height: SCREEN_H,
          opacity: hideChrome,
        }}
      >
        <Sidebar />
        <ChatPanel />
        <div style={{width: 310, flexShrink: 0}} />
      </div>

      <div
        style={{
          position: "absolute",
          right: 0,
          top: 0,
          bottom: 0,
          width: rightWidth,
          overflow: "hidden",
          borderLeft: `1px solid ${COLORS.border}`,
          boxShadow:
            expand > 0.02 ? "-30px 0 70px rgba(0,0,0,0.45)" : "none",
        }}
      >
        <RightPanel expanded={expand} />
      </div>

      <Cursor />

      <div
        style={{
          position: "absolute",
          inset: 0,
          boxShadow: "inset 0 0 70px rgba(0,0,0,0.55)",
          pointerEvents: "none",
        }}
      />
    </div>
  );
};
