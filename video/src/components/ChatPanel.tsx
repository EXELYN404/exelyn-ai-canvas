import {
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
} from "remotion";
import {COLORS, FPS, clamp} from "../theme";
import {
  ArrowUp,
  Check,
  ChevronDown,
  Code,
  FileIcon,
  Sparkles,
  Spinner,
} from "./Icons";
import {TypingText} from "./TypingText";

const PROMPT =
  "buatkan website landing page SaaS modern style dark hitam putih glassmorphism bernama EXELYN AI";

const REPLY =
  "Halo! Saya adalah EXELYN AI, asisten AI coding yang siap membantu Anda membangun aplikasi dan website secara gratis. Ada yang bisa saya bantu hari ini?";

const UserMessage = ({at, text}: {at: number; text: string}) => {
  const frame = useCurrentFrame();
  if (frame < at) {
    return null;
  }
  const enter = spring({
    frame: frame - at,
    fps: FPS,
    config: {damping: 16, stiffness: 120, mass: 0.7},
  });
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "flex-end",
        opacity: enter,
        transform: `translateY(${(1 - enter) * 8}px)`,
      }}
    >
      <div
        style={{
          maxWidth: "86%",
          padding: "6px 8px",
          borderRadius: "10px 10px 3px 10px",
          background:
            "linear-gradient(135deg, rgba(167,139,250,0.95), rgba(96,165,250,0.88))",
          color: "#0b0b0f",
          fontSize: 7.9,
          lineHeight: 1.45,
          fontWeight: 600,
        }}
      >
        {text}
      </div>
    </div>
  );
};

const AssistantMessage = ({
  at,
  end,
  text,
}: {
  at: number;
  end: number;
  text: string;
}) => {
  const frame = useCurrentFrame();
  if (frame < at) {
    return null;
  }
  const enter = spring({
    frame: frame - at,
    fps: FPS,
    config: {damping: 18, stiffness: 110, mass: 0.8},
  });
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        alignItems: "flex-start",
        opacity: enter,
        transform: `translateY(${(1 - enter) * 8}px)`,
      }}
    >
      <div
        style={{
          width: 16,
          height: 16,
          flexShrink: 0,
          borderRadius: 999,
          background: "#111118",
          border: `1px solid ${COLORS.borderStrong}`,
          display: "grid",
          placeItems: "center",
          boxShadow: "0 0 12px rgba(167,139,250,0.2)",
        }}
      >
        <Img
          src={staticFile("exelyn-icon.svg")}
          style={{width: 10, height: 10}}
        />
      </div>
      <div
        style={{
          maxWidth: "88%",
          padding: "6px 8px",
          borderRadius: "10px 10px 10px 3px",
          background: "rgba(255,255,255,0.045)",
          border: `1px solid ${COLORS.border}`,
          color: COLORS.textSoft,
          fontSize: 7.8,
          lineHeight: 1.55,
        }}
      >
        <TypingText
          text={text}
          start={at + 6}
          end={end}
          sound={false}
          caret={frame < end}
        />
      </div>
    </div>
  );
};

const toolRows = [
  {at: 1684, label: "Sedang berpikir & merancang struktur...", kind: "think"},
  {at: 1760, label: "Membuat file app/page.tsx & globals.css...", kind: "file"},
  {at: 1836, label: "Menulis kode komponen Glassmorphism...", kind: "code"},
] as const;

const ToolCalls = () => {
  const frame = useCurrentFrame();
  return (
    <div style={{display: "flex", flexDirection: "column", gap: 5}}>
      {toolRows.map((row, index) => {
        if (frame < row.at) {
          return null;
        }
        const done = frame > row.at + 74;
        const enter = spring({
          frame: frame - row.at,
          fps: FPS,
          config: {damping: 18, stiffness: 130, mass: 0.7},
        });
        return (
          <div
            key={row.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 7px",
              borderRadius: 7,
              background: "rgba(255,255,255,0.035)",
              border: `1px solid ${COLORS.border}`,
              opacity: enter,
              transform: `translateY(${(1 - enter) * 6}px)`,
            }}
          >
            <div
              style={{
                width: 15,
                height: 15,
                borderRadius: 5,
                display: "grid",
                placeItems: "center",
                background:
                  index === 2
                    ? "rgba(96,165,250,0.14)"
                    : "rgba(167,139,250,0.14)",
                color: index === 2 ? COLORS.blue : COLORS.accent,
              }}
            >
              {done ? (
                <Check size={9} color={COLORS.green} />
              ) : row.kind === "think" ? (
                <Spinner
                  size={10}
                  style={{transform: `rotate(${frame * 7}deg)`}}
                />
              ) : row.kind === "file" ? (
                <FileIcon size={9} />
              ) : (
                <Code size={9} />
              )}
            </div>
            <span style={{fontSize: 7.2, color: COLORS.textSoft}}>
              {row.label}
            </span>
            <span
              style={{
                marginLeft: "auto",
                fontSize: 6.2,
                color: done ? COLORS.green : COLORS.dim,
              }}
            >
              {done ? "selesai" : "proses"}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const Composer = () => {
  const frame = useCurrentFrame();
  const showHalo = frame >= 660 && frame < 738;
  const showPrompt = frame >= 1290 && frame < 1608;
  const hasText = showHalo || showPrompt;
  const sendClick = Math.max(
    0,
    1 - Math.abs(frame - 730) / 7,
    1 - Math.abs(frame - 1600) / 7,
  );

  return (
    <div
      style={{
        padding: "9px 12px 11px",
        borderTop: `1px solid ${COLORS.border}`,
        background: "#0a0a0e",
      }}
    >
      <div
        style={{
          position: "relative",
          minHeight: 40,
          borderRadius: 11,
          border: `1px solid ${hasText ? "rgba(167,139,250,0.45)" : COLORS.borderStrong}`,
          background: "#0d0d12",
          boxShadow: hasText
            ? "0 0 0 3px rgba(167,139,250,0.08), 0 0 24px rgba(167,139,250,0.12)"
            : "none",
          padding: "9px 38px 9px 10px",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
        }}
      >
        <div
          style={{
            fontSize: 8.2,
            lineHeight: 1.45,
            color: hasText ? COLORS.text : COLORS.dim,
            width: "100%",
          }}
        >
          {showHalo ? (
            <TypingText
              text="halo"
              start={660}
              end={722}
              soundVolume={0.13}
            />
          ) : showPrompt ? (
            <TypingText
              text={PROMPT}
              start={1290}
              end={1590}
              soundVolume={0.11}
            />
          ) : (
            "What do you want to build?"
          )}
        </div>
        <div
          style={{
            position: "absolute",
            right: 8,
            top: "50%",
            width: 25,
            height: 25,
            marginTop: -12.5,
            borderRadius: 999,
            background: hasText ? COLORS.white : "rgba(255,255,255,0.1)",
            display: "grid",
            placeItems: "center",
            transform: `scale(${1 - sendClick * 0.12})`,
            boxShadow: hasText
              ? "0 0 18px rgba(255,255,255,0.28)"
              : "none",
          }}
        >
          <ArrowUp
            size={13}
            color={hasText ? "#0b0b0f" : COLORS.muted}
          />
        </div>
      </div>
      <div
        style={{
          marginTop: 5,
          fontSize: 6.2,
          color: COLORS.dim,
          textAlign: "center",
        }}
      >
        EXELYN AI can make mistakes. Check important info.
      </div>
    </div>
  );
};

export const ChatPanel = () => {
  const frame = useCurrentFrame();
  const headerGlow = interpolate(
    frame,
    [1680, 1760, 2320],
    [0, 1, 0.35],
    clamp,
  );

  return (
    <div
      style={{
        width: 400,
        height: "100%",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        background: "#0b0b0f",
        borderRight: `1px solid ${COLORS.border}`,
      }}
    >
      <div
        style={{
          height: 35,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 7,
          padding: "0 12px",
          borderBottom: `1px solid ${COLORS.border}`,
          background: "rgba(255,255,255,0.015)",
        }}
      >
        <div
          style={{
            width: 19,
            height: 19,
            borderRadius: 999,
            background: "#121218",
            border: `1px solid ${COLORS.borderStrong}`,
            display: "grid",
            placeItems: "center",
            boxShadow: `0 0 14px rgba(167,139,250,${0.16 + headerGlow * 0.22})`,
          }}
        >
          <Img
            src={staticFile("exelyn-icon.svg")}
            style={{width: 12, height: 12}}
          />
        </div>
        <div>
          <div
            style={{
              fontSize: 8.8,
              fontWeight: 700,
              color: COLORS.text,
              letterSpacing: 0.1,
            }}
          >
            EXELYN AI
          </div>
          <div
            style={{
              fontSize: 6.2,
              color: COLORS.green,
              display: "flex",
              alignItems: "center",
              gap: 3,
            }}
          >
            <span
              style={{
                width: 4,
                height: 4,
                borderRadius: 999,
                background: COLORS.green,
                boxShadow: `0 0 6px ${COLORS.green}`,
              }}
            />
            Online
          </div>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 4,
            fontSize: 6.8,
            color: COLORS.muted,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 999,
            padding: "3px 7px",
            background: "rgba(255,255,255,0.025)",
          }}
        >
          <Sparkles size={8} color={COLORS.accent} />
          Kilo Auto · Free
          <ChevronDown size={8} />
        </div>
      </div>

      <div style={{position: "relative", flex: 1, overflow: "hidden"}}>
        <div
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            bottom: 8,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <UserMessage at={724} text="halo" />
          <AssistantMessage at={760} end={1046} text={REPLY} />
          <UserMessage at={1612} text={PROMPT} />
          <ToolCalls />
        </div>
      </div>

      <Composer />
    </div>
  );
};
