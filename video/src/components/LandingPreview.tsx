import type {CSSProperties} from "react";
import {Img, staticFile} from "remotion";
import {COLORS, FONT, MONO} from "../theme";
import {Code, Globe, Play, Sparkles} from "./Icons";

const gradientText: CSSProperties = {
  background: "linear-gradient(90deg,#ffffff 0%,#c4b5fd 48%,#7dd3fc 100%)",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
};

const features = [
  {
    icon: Sparkles,
    title: "Agentic coding",
    desc: "Dari prompt ke kode, otomatis.",
  },
  {
    icon: Code,
    title: "Live preview",
    desc: "Lihat hasilnya secara langsung.",
  },
  {
    icon: Globe,
    title: "Deploy anywhere",
    desc: "Vercel, Netlify, atau server sendiri.",
  },
];

const stats = [
  {value: "38s", label: "Build time"},
  {value: "100", label: "Lighthouse"},
  {value: "0", label: "Config"},
];

export const LandingPreview = ({scroll}: {scroll: number}) => (
  <div
    style={{
      width: 900,
      background: COLORS.bg,
      color: COLORS.text,
      fontFamily: FONT,
      overflow: "hidden",
      position: "relative",
    }}
  >
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: -190,
        width: 640,
        height: 380,
        transform: "translateX(-50%)",
        background:
          "radial-gradient(ellipse, rgba(167,139,250,0.22) 0%, rgba(96,165,250,0.08) 45%, transparent 72%)",
        filter: "blur(26px)",
      }}
    />

    <div
      style={{
        transform: `translateY(${scroll}px)`,
        position: "relative",
      }}
    >
      <nav
        style={{
          height: 54,
          padding: "0 34px",
          display: "flex",
          alignItems: "center",
          gap: 26,
          borderBottom: `1px solid ${COLORS.border}`,
          background: "rgba(8,8,10,0.82)",
          backdropFilter: "blur(18px)",
        }}
      >
        <div style={{display: "flex", alignItems: "center", gap: 8}}>
          <Img
            src={staticFile("exelyn-icon.svg")}
            style={{width: 20, height: 20}}
          />
          <span
            style={{fontSize: 12, fontWeight: 800, letterSpacing: 0.2}}
          >
            EXELYN AI
          </span>
        </div>
        <div
          style={{
            display: "flex",
            gap: 18,
            fontSize: 8.5,
            color: COLORS.muted,
          }}
        >
          <span>Product</span>
          <span>Docs</span>
          <span>Pricing</span>
          <span>Changelog</span>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span style={{fontSize: 8.5, color: COLORS.muted}}>Sign in</span>
          <span
            style={{
              fontSize: 8,
              fontWeight: 800,
              color: "#0b0b0f",
              background: "#ffffff",
              borderRadius: 999,
              padding: "7px 13px",
            }}
          >
            Coba Gratis
          </span>
        </div>
      </nav>

      <section
        style={{
          padding: "44px 34px 32px",
          textAlign: "center",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "5px 10px",
            borderRadius: 999,
            border: "1px solid rgba(167,139,250,0.28)",
            background: "rgba(167,139,250,0.08)",
            fontSize: 6.8,
            letterSpacing: 1.4,
            color: "#c4b5fd",
            textTransform: "uppercase",
            fontWeight: 700,
          }}
        >
          <Sparkles size={8} /> Free · Open source
        </div>
        <h1
          style={{
            margin: "16px auto 0",
            maxWidth: 620,
            fontSize: 43,
            lineHeight: 1.02,
            letterSpacing: -1.9,
            fontWeight: 800,
          }}
        >
          Build websites with <span style={gradientText}>an AI agent.</span>
        </h1>
        <p
          style={{
            margin: "14px auto 0",
            maxWidth: 500,
            fontSize: 11,
            lineHeight: 1.6,
            color: COLORS.muted,
          }}
        >
          EXELYN AI membangun, menjalankan, dan mem-preview aplikasi Anda
          secara langsung. Gratis, tanpa kartu kredit.
        </p>
        <div
          style={{
            marginTop: 20,
            display: "flex",
            justifyContent: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: "#ffffff",
              color: "#0b0b0f",
              borderRadius: 999,
              padding: "9px 16px",
              fontSize: 9,
              fontWeight: 800,
              boxShadow: "0 0 28px rgba(255,255,255,0.16)",
            }}
          >
            Mulai Gratis <span style={{fontSize: 11}}>→</span>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              border: "1px solid rgba(255,255,255,0.16)",
              background: "rgba(255,255,255,0.04)",
              borderRadius: 999,
              padding: "9px 16px",
              fontSize: 9,
              color: COLORS.textSoft,
            }}
          >
            <Play size={8} /> Lihat Demo
          </div>
        </div>
        <div style={{marginTop: 12, fontSize: 6.8, color: COLORS.dim}}>
          Gratis selamanya · Tanpa kartu kredit · Open source
        </div>
      </section>

      <section style={{padding: "0 34px", display: "flex", gap: 12}}>
        {features.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.title}
              style={{
                flex: 1,
                padding: "13px",
                borderRadius: 14,
                border: `1px solid ${COLORS.border}`,
                background: "rgba(255,255,255,0.035)",
                backdropFilter: "blur(16px)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)",
              }}
            >
              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 8,
                  background: "rgba(167,139,250,0.12)",
                  display: "grid",
                  placeItems: "center",
                  color: COLORS.accent,
                }}
              >
                <Icon size={13} />
              </div>
              <div
                style={{marginTop: 9, fontSize: 9.5, fontWeight: 700}}
              >
                {feature.title}
              </div>
              <div
                style={{
                  marginTop: 4,
                  fontSize: 7.2,
                  lineHeight: 1.5,
                  color: COLORS.muted,
                }}
              >
                {feature.desc}
              </div>
            </div>
          );
        })}
      </section>

      <section style={{padding: "16px 34px 0"}}>
        <div
          style={{
            display: "flex",
            gap: 14,
            padding: 16,
            borderRadius: 18,
            border: `1px solid ${COLORS.border}`,
            background:
              "linear-gradient(135deg, rgba(167,139,250,0.08), rgba(96,165,250,0.04) 40%, rgba(255,255,255,0.02))",
            backdropFilter: "blur(20px)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.4)",
          }}
        >
          <div
            style={{
              flex: 1.25,
              borderRadius: 10,
              background: "#08080b",
              border: `1px solid ${COLORS.border}`,
              padding: "10px 12px",
              fontFamily: MONO,
              fontSize: 7,
              lineHeight: 1.8,
            }}
          >
            <div style={{color: COLORS.green}}>➜ exelyn build</div>
            <div style={{color: COLORS.textSoft}}>
              ◇ Planning structure...
            </div>
            <div style={{color: COLORS.textSoft}}>
              ◇ Writing 38 files...
            </div>
            <div style={{color: COLORS.green}}>✓ Ready in 12.4s</div>
            <div style={{color: COLORS.blue}}>
              → https://exelyn-ai-cloud.vercel.app
            </div>
          </div>
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 10,
            }}
          >
            {stats.map((stat) => (
              <div
                key={stat.label}
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 8,
                  borderBottom: `1px solid ${COLORS.border}`,
                  paddingBottom: 7,
                }}
              >
                <span
                  style={{
                    fontSize: 18,
                    fontWeight: 800,
                    letterSpacing: -0.6,
                  }}
                >
                  {stat.value}
                </span>
                <span style={{fontSize: 7, color: COLORS.muted}}>
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer
        style={{
          marginTop: 20,
          padding: "14px 34px",
          borderTop: `1px solid ${COLORS.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 6.8,
          color: COLORS.dim,
        }}
      >
        <span>Dibangun dengan EXELYN AI</span>
        <span>exelyn-ai-cloud.vercel.app</span>
      </footer>
    </div>
  </div>
);
