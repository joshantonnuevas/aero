/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        baby: "rgb(var(--baby) / <alpha-value>)",
        sky: "rgb(var(--sky) / <alpha-value>)",
        ocean: "rgb(var(--ocean) / <alpha-value>)",
        ice: "rgb(var(--ice) / <alpha-value>)",
        silver: "rgb(var(--silver) / <alpha-value>)",
        navy: "rgb(var(--navy) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
      },
      fontFamily: {
        ui: ['"Trebuchet MS"', "Tahoma", "Verdana", "Segoe UI", "sans-serif"],
        brand: ["Orbitron", '"Trebuchet MS"', "sans-serif"],
        lcd: ["VT323", "Consolas", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 0 rgba(255,255,255,.9) inset, 0 10px 30px -12px rgba(38,61,80,.35), 0 2px 6px -2px rgba(38,61,80,.18)",
        gloss: "inset 0 1px 0 rgba(255,255,255,.95), inset 0 -2px 4px rgba(38,61,80,.12), 0 2px 5px rgba(38,61,80,.25)",
        lcd: "inset 0 2px 6px rgba(38,61,80,.35), inset 0 -1px 0 rgba(255,255,255,.6)",
      },
    },
  },
  plugins: [],
};
