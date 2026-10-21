import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

// The small icon in the browser tab.
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a0e2a",
          borderRadius: 14,
        }}
      >
        <svg width="34" height="34" viewBox="0 0 100 100">
          <polygon points="26,10 26,90 92,50" fill="#ffc933" />
        </svg>
      </div>
    ),
    size
  );
}
