/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#050505',
        panel: '#141414',
        inset: '#232323',
        line: '#383838',
        paper: '#f5f5f5',
        copy: '#d8d8d8',
        muted: '#aeaeae',
        honey: '#ff6276',
        brass: '#ea0027',
        ember: '#320a11',
      },
    },
  },
  plugins: [],
}
