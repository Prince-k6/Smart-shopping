/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#111625',
        panel: '#1a2031',
        inset: '#21283a',
        line: '#434757',
        paper: '#f6efdd',
        copy: '#d1d0cb',
        muted: '#acaeba',
        honey: '#f2cf77',
        brass: '#71562b',
      },
    },
  },
  plugins: [],
}
