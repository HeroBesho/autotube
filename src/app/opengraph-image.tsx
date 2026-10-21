import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";

export const alt = `${BRAND.name}: ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The picture that shows when the site is shared in chats and social posts.
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #2038ff 0%, #6a2bd9 100%)",
          color: "#f4f5ff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", fontSize: 40, fontWeight: 800 }}>{BRAND.name}</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 700 }}>
            <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.0 }}>Your channel posts while you&apos;re away.</div>
            <div style={{ display: "flex", marginTop: 28, fontSize: 30, color: "#dfe3ff" }}>
              AI videos, checked for safety and uploaded to YouTube on autopilot.
            </div>
          </div>
          <div
            style={{
              display: "flex",
              width: 280,
              height: 280,
              borderRadius: 56,
              background: "#0a0e2a",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="130" height="130" viewBox="0 0 100 100">
              <polygon points="28,12 28,88 90,50" fill="#ffc933" />
            </svg>
          </div>
        </div>
      </div>
    ),
    size
  );
}
