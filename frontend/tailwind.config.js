/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8F1E7',
        panel: '#FFF9F0',
        inset: '#F1E5D5',
        line: '#D8C2A8',
        paper: '#302017',
        copy: '#482513',
        muted: '#78685A',
        honey: '#B88952',
        brass: '#482513',
        sage: '#2E6F40',
        'sage-soft': '#EAF4EC',
        'sage-line': '#B7D7C0',
        espresso: '#482513',
        coffee: '#754321',
        champagne: '#D9B98C',
        ivory: '#F8F1E7',
        beige: '#F1E5D5',
        cream: '#FFF9F0',
      },
    },
  },
  plugins: [],
}
