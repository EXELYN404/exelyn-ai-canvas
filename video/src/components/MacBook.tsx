import {COLORS} from "../theme";
import {AppWindow, SCREEN_H, SCREEN_W} from "./AppWindow";

export const MacBook = () => (
  <div
    style={{
      position: "relative",
      width: 940,
      height: SCREEN_H + 76,
    }}
  >
    <div
      style={{
        position: "absolute",
        left: 20,
        top: 0,
        width: SCREEN_W,
        height: SCREEN_H,
        borderRadius: 28,
        background: "#08080a",
        border: "10px solid #1c1c21",
        boxSizing: "content-box",
        boxShadow:
          "0 50px 140px rgba(0,0,0,0.82), 0 0 0 1px rgba(255,255,255,0.08) inset, 0 0 90px rgba(167,139,250,0.13)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 18,
          overflow: "hidden",
          background: COLORS.bgSoft,
        }}
      >
        <AppWindow />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(120deg, rgba(255,255,255,0.075) 0%, transparent 28%, transparent 72%, rgba(255,255,255,0.035) 100%)",
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: "50%",
            transform: "translateX(-50%)",
            width: 92,
            height: 7,
            background: "#08080a",
            borderBottomLeftRadius: 6,
            borderBottomRightRadius: 6,
            boxShadow: "0 1px 0 rgba(255,255,255,0.06)",
          }}
        />
      </div>
      <div
        style={{
          position: "absolute",
          top: 7,
          left: "50%",
          transform: "translateX(-50%)",
          width: 5,
          height: 5,
          borderRadius: 999,
          background: "#2a2a31",
        }}
      />
    </div>

    <div
      style={{
        position: "absolute",
        left: 0,
        top: SCREEN_H + 12,
        width: 940,
        height: 28,
        borderRadius: "0 0 26px 26px",
        background:
          "linear-gradient(180deg,#2c2c33 0%,#141418 55%,#0b0b0e 100%)",
        boxShadow:
          "0 26px 50px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,255,255,0.18)",
      }}
    />
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: SCREEN_H + 12,
        transform: "translateX(-50%)",
        width: 150,
        height: 9,
        borderRadius: "0 0 12px 12px",
        background: "#08080a",
      }}
    />
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: SCREEN_H + 13,
        transform: "translateX(-50%)",
        width: 70,
        height: 3,
        borderRadius: "0 0 6px 6px",
        background: "#1a1a1f",
      }}
    />
  </div>
);
