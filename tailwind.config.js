/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        eclipse: {
          bg: '#050a18', // Deepest Navy/Black
          card: 'rgba(30, 41, 59, 0.7)',
          accent: '#8b5cf6', // Violet
          highlight: '#34d399', // Emerald for moves
          gold: '#fbbf24', // Amber for charged
          text: '#f1f5f9', // Slate 100
        }
      },
      fontFamily: {
        sans: ['Outfit', 'Inter', 'sans-serif'],
      },
      backdropBlur: {
        xs: '2px',
      }
    },
  },
  plugins: [],
}
