import {Img, staticFile} from "remotion";
import {COLORS} from "../theme";
import {Message, Plus, Search, Settings} from "./Icons";

const chats = ["Landing page SaaS", "Portfolio dark", "Dashboard analytics"];

export const Sidebar = () => (
  <div
    style={{
      width: 190,
      height: "100%",
      flexShrink: 0,
      background: "#0a0a0e",
      borderRight: `1px solid ${COLORS.border}`,
      padding: "13px 11px",
      display: "flex",
      flexDirection: "column",
      gap: 10,
      boxSizing: "border-box",
    }}
  >
    <div style={{display: "flex", alignItems: "center", gap: 7}}>
      <Img
        src={staticFile("exelyn-icon.svg")}
        style={{width: 19, height: 19}}
      />
      <span
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: 0.5,
          color: COLORS.text,
        }}
      >
        EXELYN AI
      </span>
      <span
        style={{
          marginLeft: "auto",
          fontSize: 6.5,
          fontWeight: 600,
          color: COLORS.accent,
          border: "1px solid rgba(167,139,250,0.3)",
          background: "rgba(167,139,250,0.1)",
          borderRadius: 999,
          padding: "2px 5px",
        }}
      >
        FREE
      </span>
    </div>

    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "7px 8px",
        borderRadius: 8,
        border: `1px solid ${COLORS.border}`,
        background: "rgba(255,255,255,0.04)",
        color: COLORS.textSoft,
        fontSize: 8.5,
        fontWeight: 600,
      }}
    >
      <Plus size={11} />
      New Chat
    </div>

    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        padding: "5px 7px",
        borderRadius: 6,
        background: "rgba(255,255,255,0.03)",
        color: COLORS.dim,
        fontSize: 7.5,
      }}
    >
      <Search size={9} />
      Search
    </div>

    <div
      style={{
        fontSize: 6.5,
        color: COLORS.dim,
        letterSpacing: 1.2,
        textTransform: "uppercase",
        marginTop: 2,
      }}
    >
      Recent
    </div>

    {chats.map((chat, index) => (
      <div
        key={chat}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "6px 7px",
          borderRadius: 6,
          background:
            index === 0 ? "rgba(167,139,250,0.13)" : "transparent",
          color: index === 0 ? COLORS.text : COLORS.muted,
          fontSize: 7.6,
          border:
            index === 0
              ? "1px solid rgba(167,139,250,0.18)"
              : "1px solid transparent",
        }}
      >
        <Message size={9} />
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {chat}
        </span>
      </div>
    ))}

    <div
      style={{
        marginTop: "auto",
        borderTop: `1px solid ${COLORS.border}`,
        paddingTop: 9,
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      <div
        style={{
          width: 19,
          height: 19,
          borderRadius: 999,
          background: "linear-gradient(135deg,#a78bfa,#60a5fa)",
          display: "grid",
          placeItems: "center",
          fontSize: 8,
          fontWeight: 800,
          color: "#0b0b0f",
        }}
      >
        U
      </div>
      <div style={{minWidth: 0}}>
        <div style={{fontSize: 7.4, color: COLORS.textSoft}}>
          user@exelyn.ai
        </div>
        <div style={{fontSize: 6.4, color: COLORS.dim}}>Free plan</div>
      </div>
      <Settings size={10} style={{marginLeft: "auto", color: COLORS.dim}} />
    </div>
  </div>
);
