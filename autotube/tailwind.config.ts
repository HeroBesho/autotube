import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cobalt: { DEFAULT: "#d91e2b", deep: "#a8121d", soft: "#ff5a36" },
        ink: { DEFAULT: "#0b0606", raised: "#1a0b0b", line: "#4a1b1b" },
        paper: "#fff4e8",
        tally: "#FFC933",
        live: "#FF4545",
        mist: "#d8b8ae",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "system-ui", "sans-serif"],
        sans: ['"Instrument Sans"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        slate: "0 0 0 1px rgba(255,255,255,0.06), 0 18px 40px -18px rgba(10,2,2,0.7)",
      },
    },
  },
  plugins: [],
};

export default config;
