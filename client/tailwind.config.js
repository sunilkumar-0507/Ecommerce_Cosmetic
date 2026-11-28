/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: { DEFAULT: '#F7F3EC', deep: '#EFE8DC', card: '#FBF9F5' },
        forest: { DEFAULT: '#1F3A2E', soft: '#2F4A3A', ink: '#16291F' },
        charcoal: '#2A2A28',
        sage: { DEFAULT: '#A3B18A', soft: '#DCE3D2', wash: '#EEF0E6' },
        moss: '#6E8B6B',
        clay: { DEFAULT: '#B5643C', dark: '#97502E', soft: '#F3E3D7' },
        line: '#E3DCCF',
        mist: '#5F645C',
      },
      fontFamily: {
        serif: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Manrope', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      maxWidth: { site: '1320px' },
      boxShadow: { soft: '0 1px 2px rgba(31,58,46,.04), 0 8px 24px -12px rgba(31,58,46,.18)' },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'slide-in': { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'rise': { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
      animation: {
        shimmer: 'shimmer 1.4s infinite',
        'slide-in': 'slide-in .28s cubic-bezier(.2,.8,.2,1)',
        'fade-in': 'fade-in .2s ease-out',
        rise: 'rise .35s ease-out both',
      },
    },
  },
  plugins: [],
};
