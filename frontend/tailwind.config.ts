import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 900: "#101827", 800: "#172338", 700: "#1f2f4a", 600: "#2a3d5e" },
        brand: { DEFAULT: "#F59E0B", bright: "#FF9F1C" },
        ink: { DEFAULT: "#F3F4F6", muted: "#9CA3AF" },
        ok: "#22C55E",
        bad: "#EF4444",
      },
      fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(0,0,0,.3), 0 8px 24px -12px rgba(0,0,0,.45)" },
    },
  },
  plugins: [],
};
export default config;
