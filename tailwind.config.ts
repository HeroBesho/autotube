import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cobalt: { DEFAULT: "#2038FF", deep: "#1428C8", soft: "#4C60FF" },
        ink: { DEFAULT: "#0A0E2A", raised: "#121740", line: "#232A63" },
        paper: "#F4F5FF",
        tally: "#FFC933",
        live: "#FF4545",
        mist: "#9AA3D6",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "system-ui", "sans-serif"],
        sans: ['"Instrument Sans"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        slate: "0 0 0 1px rgba(255,255,255,0.06), 0 18px 40px -18px rgba(5,8,40,0.7)",
      },
    },
  },
  plugins: [],
};

export default config;
