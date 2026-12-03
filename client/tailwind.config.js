/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 50: '#eef2f9', 100: '#d9e1f0', 200: '#b3c3e0', 600: '#1c3763', 700: '#142a4d', 800: '#0f2140', 900: '#0a1730', 950: '#060e20' },
        gold: { 50: '#fbf7ec', 100: '#f5ecd0', 300: '#e3c97e', 400: '#d4b25a', 500: '#c9a24b', 600: '#b0862f', 700: '#8a6623' },
        paper: '#f5f6f8',
      },
      fontFamily: { serif: ['"Playfair Display"', 'Georgia', 'serif'], sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(10,23,48,.06), 0 8px 24px -8px rgba(10,23,48,.12)', lift: '0 12px 32px -8px rgba(10,23,48,.28)' },
      keyframes: { fadeUp: { '0%': { opacity: 0, transform: 'translateY(12px)' }, '100%': { opacity: 1, transform: 'none' } } },
      animation: { fadeUp: 'fadeUp .5s ease both' },
    },
  },
  plugins: [],
};
