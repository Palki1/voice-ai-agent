/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f7ff',
          100: '#e0effe',
          200: '#b9ddfd',
          300: '#7cc2fb',
          400: '#36a3f6',
          500: '#0c87e8',
          600: '#026bc7',
          700: '#0355a1',
          800: '#074884',
          900: '#0c3d6e',
          950: '#082749',
        }
      }
    },
  },
  plugins: [],
}
