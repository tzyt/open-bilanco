/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        ink: {
          DEFAULT: "#0F172A",
          secondary: "#475569",
          muted: "#64748B",
          subtle: "#94A3B8",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          subtle: "#F8FAFC",
          hover: "#F1F5F9",
        },
        line: {
          DEFAULT: "#E2E8F0",
          strong: "#CBD5E1",
        },
        brand: {
          DEFAULT: "#0072B2",
          dark: "#035388",
          light: "#56B4E9",
          soft: "#EFF8FF",
        },
        positive: {
          DEFAULT: "#009E73",
          dark: "#007B5A",
          soft: "#ECFDF5",
        },
        negative: {
          DEFAULT: "#D55E00",
          soft: "#FFF7ED",
        },
      },
    },
  },
  plugins: [],
};
