import {useCurrentFrame} from "remotion";
import {COLORS, MONO, seg} from "../theme";
import {ChevronDown, FileIcon} from "./Icons";

const CODE = [
  "export default function Page() {",
  "  return (",
  '    <main className="min-h-screen bg-black text-white">',
  '      <nav className="flex items-center justify-between px-8 py-6">',
  '        <span className="text-xl font-semibold">EXELYN AI</span>',
  '        <button className="rounded-full bg-white px-5 py-2 text-black">',
  "          Coba Gratis",
  "        </button>",
  "      </nav>",
  '      <section className="mx-auto max-w-4xl px-8 py-28 text-center">',
  '        <span className="rounded-full border border-white/10 px-4 py-2 text-xs">',
  "          FREE · OPEN SOURCE",
  "        </span>",
  '        <h1 className="mt-8 text-6xl font-bold tracking-tight">',
  "          Build websites with an AI agent.",
  "        </h1>",
  '        <p className="mt-6 text-lg text-white/60">',
  "          EXELYN AI membangun, menjalankan, dan mem-preview",
  "          aplikasi Anda secara langsung.",
  "        </p>",
  '        <div className="mt-10 flex justify-center gap-4">',
  '          <button className="rounded-full bg-white px-7 py-3 text-black">',
  "            Mulai Gratis",
  "          </button>",
  '          <button className="rounded-full border border-white/15 px-7 py-3">',
  "            Lihat Demo",
  "          </button>",
  "        </div>",
  "      </section>",
  "    </main>",
  "  );",
  "}",
];

const TOKEN =
  /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\/.*$|<\/?[A-Za-z][\w.]*|\b(?:export|default|function|return|const|let|if|else|import|from|true|false|null)\b|\b[A-Z][A-Za-z0-9_]*\b|\d+(?:\.\d+)?)/g;

function highlight(line: string) {
  return line.split(TOKEN).map((part, index) => {
    if (!part) {
      return null;
    }
    let color: string = COLORS.textSoft;
    if (/^["'`]/.test(part)) {
      color = "#a5f3a0";
    } else if (/^\/\//.test(part)) {
      color = COLORS.dim;
    } else if (/^<\/?[A-Za-z]/.test(part)) {
      color = COLORS.blue;
    } else if (
      /^(export|default|function|return|const|let|if|else|import|from|true|false|null)$/.test(
        part,
      )
    ) {
      color = COLORS.accent;
    } else if (/^className$/.test(part)) {
      color = COLORS.cyan;
    } else if (/^[A-Z]/.test(part)) {
      color = COLORS.pink;
    } else if (/^\d/.test(part)) {
      color = COLORS.amber;
    }
    return (
      <span key={index} style={{color}}>
        {part}
      </span>
    );
  });
}

export const CodeView = () => {
  const frame = useCurrentFrame();
  const shown = Math.floor(seg(frame, 1980, 2216, 0, CODE.length));
  const activeLine = Math.max(0, Math.min(shown, CODE.length) - 1);

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#0b0b10",
      }}
    >
      <div
        style={{
          height: 25,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          borderBottom: `1px solid ${COLORS.border}`,
          background: "#0d0d12",
        }}
      >
        <div
          style={{
            height: "100%",
            display: "flex",
            alignItems: "center",
            gap: 4,
            padding: "0 8px",
            borderRight: `1px solid ${COLORS.border}`,
            borderTop: `1px solid ${COLORS.accent}`,
            background: "#0b0b10",
            fontSize: 6.4,
            color: COLORS.textSoft,
          }}
        >
          <FileIcon size={8} color={COLORS.blue} />
          app/page.tsx
        </div>
        <div
          style={{
            height: "100%",
            display: "flex",
            alignItems: "center",
            gap: 4,
            padding: "0 8px",
            fontSize: 6.4,
            color: COLORS.dim,
          }}
        >
          <FileIcon size={8} />
          globals.css
        </div>
        <div
          style={{
            marginLeft: "auto",
            paddingRight: 8,
            fontSize: 6,
            color: COLORS.dim,
            display: "flex",
            alignItems: "center",
            gap: 3,
          }}
        >
          TypeScript React <ChevronDown size={7} />
        </div>
      </div>

      <div
        style={{
          flex: 1,
          overflow: "hidden",
          padding: "7px 0",
          fontFamily: MONO,
          fontSize: 6.35,
          lineHeight: 1.52,
        }}
      >
        {CODE.slice(0, shown).map((line, index) => (
          <div
            key={index}
            style={{
              display: "flex",
              whiteSpace: "pre",
              background:
                index === activeLine
                  ? "rgba(167,139,250,0.07)"
                  : "transparent",
              borderLeft:
                index === activeLine
                  ? `1px solid ${COLORS.accent}`
                  : "1px solid transparent",
            }}
          >
            <span
              style={{
                width: 24,
                flexShrink: 0,
                textAlign: "right",
                paddingRight: 7,
                color: index === activeLine ? COLORS.muted : "#3f3f4a",
                userSelect: "none",
              }}
            >
              {index + 1}
            </span>
            <span style={{color: COLORS.textSoft}}>
              {highlight(line)}
              {index === activeLine ? (
                <span
                  style={{
                    display: "inline-block",
                    width: 1.4,
                    height: 8,
                    marginLeft: 1,
                    background: COLORS.accent,
                    verticalAlign: "-1px",
                  }}
                />
              ) : null}
            </span>
          </div>
        ))}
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
        <span style={{color: COLORS.green}}>●</span> TypeScript
        <span>UTF-8</span>
        <span style={{marginLeft: "auto"}}>
          Ln {Math.max(1, shown)}, Col 8
        </span>
      </div>
    </div>
  );
};
