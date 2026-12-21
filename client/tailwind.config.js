/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          emerald: '#10b981',
          navy: '#0f172a',
          slate: '#1e293b',
        },
      },
    },
  },
  plugins: [],
};
