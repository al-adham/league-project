/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Dark minimalism: near-black with a blue undertone, deep-navy panels,
        // hairline blue-gray borders, electric-blue accent. The page body
        // carries a fixed near-black → deep-blue gradient (see index.css);
        // `ink` is its top stop so solid-ink chrome blends into it.
        ink: "#0A0E1A", // page background (top of the body gradient)
        surface: "#0E1526", // cards / panels
        surfaceAlt: "#131C33", // zebra rows / subtle wells
        paper: "#F2F4F8", // primary text (near-white)
        muted: "#8B94AD", // secondary text / hairline label
        line: "#232D47", // hairline borders

        // Electric-blue interactive emphasis.
        accent: "#3B82F6",
        teal: "#3B82F6",
        yellow: "#FBBF24", // amber (status only), brightened for dark
        orange: "#F87171", // danger / loss, brightened for dark
        acid: "#34D399", // live / win signal, brightened for dark

        // Functional status — brightened so it reads on dark surfaces.
        status: {
          pending: "#FBBF24",
          accepted: "#3B82F6",
          active: "#3B82F6",
          completed: "#34D399",
          disputed: "#F87171",
          declined: "#4A5570",
          cancelled: "#4A5570",
        },
      },
      fontFamily: {
        // Helvetica everywhere — the yeezy statement. Arial is the Windows
        // fallback (visually near-identical); system-ui backs it up.
        display: ["'Helvetica Neue'", "Helvetica", "Arial", "system-ui", "sans-serif"],
        sans: ["'Helvetica Neue'", "Helvetica", "Arial", "system-ui", "sans-serif"],
        mono: ["'Helvetica Neue'", "Helvetica", "Arial", "system-ui", "sans-serif"],
      },
      borderRadius: {
        none: "0",
      },
      boxShadow: {
        hard: "none",
        "hard-teal": "none",
        "hard-orange": "none",
        "hard-yellow": "none",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        glitch: {
          "0%,100%": { transform: "translate(0)", clipPath: "inset(0 0 0 0)" },
          "20%": { transform: "translate(-2px,1px)", clipPath: "inset(20% 0 40% 0)" },
          "40%": { transform: "translate(2px,-1px)", clipPath: "inset(60% 0 10% 0)" },
          "60%": { transform: "translate(-1px,0)", clipPath: "inset(10% 0 70% 0)" },
          "80%": { transform: "translate(1px,1px)", clipPath: "inset(45% 0 35% 0)" },
        },
        flicker: {
          "0%,100%": { opacity: "1" },
          "48%": { opacity: "1" },
          "50%": { opacity: "0.4" },
          "52%": { opacity: "1" },
          "70%": { opacity: "0.85" },
        },
        scan: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.4s ease-in-out infinite",
        glitch: "glitch 0.3s steps(2) infinite",
        flicker: "flicker 3s steps(1) infinite",
        scan: "scan 6s linear infinite",
      },
    },
  },
  plugins: [],
};
