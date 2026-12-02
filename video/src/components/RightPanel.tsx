import {useCurrentFrame} from "remotion";
import {COLORS} from "../theme";
import {CodeView} from "./CodeView";
import {PreviewView} from "./PreviewView";
import {TerminalView} from "./TerminalView";
import {
  ChevronDown,
  Code,
  FileIcon,
  Folder,
  Globe,
  Terminal,
} from "./Icons";

const tabs = [
  {id: "files", label: "Files", icon: Folder},
  {id: "code", label: "Code", icon: Code},
  {id: "terminal", label: "Terminal", icon: Terminal},
  {id: "preview", label: "Preview", icon: Globe},
] as const;

type TabId = (typeof tabs)[number]["id"];

function activeTab(frame: number): TabId {
  if (frame >= 2500) {
    return "preview";
  }
  if (frame >= 2220) {
    return "terminal";
  }
  if (frame >= 1980) {
    return "code";
  }
  return "files";
}

const files = [
  {name: "app", depth: 0, folder: true, open: true},
  {name: "page.tsx", depth: 1, folder: false, active: true},
  {name: "globals.css", depth: 1, folder: false},
  {name: "layout.tsx", depth: 1, folder: false},
  {name: "components", depth: 0, folder: true, open: true},
  {name: "GlassCard.tsx", depth: 1, folder: false},
  {name: "Hero.tsx", depth: 1, folder: false},
  {name: "public", depth: 0, folder: true},
  {name: "exelyn.svg", depth: 1, folder: false},
  {name: "package.json", depth: 0, folder: false},
];

const FilesView = () => (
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
        gap: 4,
        padding: "0 8px",
        borderBottom: `1px solid ${COLORS.border}`,
        background: "#0d0d12",
        fontSize: 6.4,
        color: COLORS.textSoft,
      }}
    >
      <ChevronDown size={7} /> Explorer
      <span style={{marginLeft: "auto", color: COLORS.dim, fontSize: 6}}>
        EXELYN-AI
      </span>
    </div>
    <div style={{flex: 1, padding: "7px 0", overflow: "hidden"}}>
      {files.map((file) => (
        <div
          key={file.name}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            height: 18,
            paddingLeft: 8 + file.depth * 10,
            paddingRight: 8,
            background: file.active
              ? "rgba(167,139,250,0.12)"
              : "transparent",
            borderLeft: file.active
              ? `1px solid ${COLORS.accent}`
              : "1px solid transparent",
            color: file.active
              ? COLORS.text
              : file.folder
                ? COLORS.textSoft
                : COLORS.muted,
            fontSize: 6.6,
          }}
        >
          {file.folder ? (
            <>
              <ChevronDown
                size={6}
                style={{opacity: file.open ? 1 : 0.3}}
              />
              <Folder size={8} color={COLORS.blue} />
            </>
          ) : (
            <>
              <span style={{width: 6}} />
              <FileIcon
                size={8}
                color={file.name.endsWith(".css") ? COLORS.pink : COLORS.blue}
              />
            </>
          )}
          <span>{file.name}</span>
          {file.active ? (
            <span
              style={{
                marginLeft: "auto",
                width: 4,
                height: 4,
                borderRadius: 999,
                background: COLORS.accent,
              }}
            />
          ) : null}
        </div>
      ))}
    </div>
    <div
      style={{
        borderTop: `1px solid ${COLORS.border}`,
        padding: "6px 8px",
        fontSize: 6.2,
        color: COLORS.dim,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 3,
        }}
      >
        <span>Changes</span>
        <span style={{color: COLORS.green}}>3</span>
      </div>
      <div style={{display: "flex", gap: 8}}>
        <span style={{color: COLORS.green}}>M page.tsx</span>
        <span style={{color: COLORS.green}}>A globals.css</span>
      </div>
    </div>
  </div>
);

export const RightPanel = ({expanded}: {expanded: number}) => {
  const frame = useCurrentFrame();
  const tab = activeTab(frame);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: COLORS.panel,
        position: "relative",
      }}
    >
      <div
        style={{
          height: 27,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          borderBottom: `1px solid ${COLORS.border}`,
          background: "#0d0d12",
          padding: "0 6px",
          gap: 2,
        }}
      >
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <div
              key={item.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 3,
                height: "100%",
                padding: "0 7px",
                fontSize: 6.3,
                color: active ? COLORS.text : COLORS.dim,
                borderTop: active
                  ? `1px solid ${COLORS.accent}`
                  : "1px solid transparent",
                background: active ? "#0b0b10" : "transparent",
                opacity: expanded > 0.6 && item.id !== "preview" ? 0.35 : 1,
              }}
            >
              <Icon
                size={8}
                color={active ? COLORS.accent : COLORS.dim}
              />
              {item.label}
            </div>
          );
        })}
        <div
          style={{
            marginLeft: "auto",
            fontSize: 6,
            color: COLORS.dim,
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <span
            style={{
              width: 4,
              height: 4,
              borderRadius: 999,
              background: COLORS.green,
            }}
          />
          dev
        </div>
      </div>

      <div style={{flex: 1, minHeight: 0}}>
        {tab === "files" ? <FilesView /> : null}
        {tab === "code" ? <CodeView /> : null}
        {tab === "terminal" ? <TerminalView /> : null}
        {tab === "preview" ? <PreviewView /> : null}
      </div>
    </div>
  );
};
