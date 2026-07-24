/* eslint-disable @typescript-eslint/no-require-imports */
/** @type {import('tailwindcss').Config} */
// Tokens miroir de src/app/globals.css (web) — cf CLAUDE.md §4 GOD MODE V3.
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: "#0A0A0F",
        "background-soft": "#14141C",
        foreground: "#F5F5FA",
        muted: "rgba(245,245,250,0.6)",
        border: "rgba(255,255,255,0.06)",
        surface: "rgba(255,255,255,0.03)",
        primary: "#10B981",
        secondary: "#06B6D4",
      },
    },
  },
  plugins: [],
};
