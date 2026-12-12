import { ImageResponse } from "next/og";
import { APP_NAME, APP_TAGLINE } from "@/lib/app";

export const alt = `${APP_NAME} — ${APP_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          background: "linear-gradient(135deg, #08080c 0%, #1a1030 55%, #2a0f3d 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #8b5cf6, #ec4899, #fb923c)",
            }}
          />
          <div style={{ fontSize: "32px", fontWeight: 700 }}>{APP_NAME}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: "74px", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-2px" }}>
            {APP_TAGLINE}
          </div>
          <div style={{ fontSize: "30px", color: "#c4b5fd" }}>
            SeeDance · Magi · Minimax · Seedream · NanoBanana · GPT Image · HappyWan
          </div>
        </div>
        <div style={{ display: "flex", fontSize: "24px", color: "#a1a1aa" }}>
          Infinite canvas · Asset library · Credits and billing
        </div>
      </div>
    ),
    { ...size },
  );
}
