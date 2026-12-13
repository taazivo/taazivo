import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        heading: ["var(--font-heading)"],
        sans: ["var(--font-body)"],
      },
      fontSize: {
        hero: ["var(--text-hero)", { lineHeight: "var(--line-heading)" }],
        page: ["var(--text-page)", { lineHeight: "var(--line-heading)" }],
        section: ["var(--text-section)", { lineHeight: "var(--line-heading)" }],
        subheading: ["var(--text-subheading)", { lineHeight: "1.25" }],
        body: ["var(--text-body)", { lineHeight: "var(--line-body)" }],
        product: ["var(--text-product)", { lineHeight: "1.5" }],
        price: ["var(--text-price)", { lineHeight: "1.25" }],
        button: ["var(--text-button)", { lineHeight: "1.5" }],
        navbar: ["var(--text-navbar)", { lineHeight: "1.5" }],
      },
    },
  },
  plugins: [],
};

export default config;
