/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Storefront palette: white, near-black ink and a hot-pink accent.
      // Legacy token names are kept so every existing screen picks up the new look.
      colors: {
        ivory: { DEFAULT: '#FFFFFF', deep: '#F4F4F6', card: '#FFFFFF' },
        forest: { DEFAULT: '#111111', soft: '#2E2E33', ink: '#000000' },
        charcoal: '#1F1F23',
        sage: { DEFAULT: '#F4A6C4', soft: '#FCE4EE', wash: '#FFF2F7' },
        moss: '#D81B72',
        clay: { DEFAULT: '#E8217A', dark: '#B8135C', soft: '#FDE3EE' },
        pink: { DEFAULT: '#E8217A', dark: '#C2145F', light: '#F7B8CE', wash: '#FFF0F6', nav: '#F08BB4' },
        orange: { DEFAULT: '#FF7A00', dark: '#E06A00' },
        lime: '#DDF53A',
        royal: '#1F3BE0',
        tan: '#E2A178',
        okgreen: { DEFAULT: '#2E9D4F', wash: '#E3F6E8' },
        line: '#E6E6EA',
        mist: '#6B6B73',
      },
      fontFamily: {
        serif: ['Poppins', 'system-ui', 'sans-serif'],
        sans: ['Poppins', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      maxWidth: { site: '1320px' },
      boxShadow: { soft: '0 1px 2px rgba(0,0,0,.04), 0 8px 24px -12px rgba(0,0,0,.18)', card: '0 2px 10px rgba(0,0,0,.06)', pink: '0 6px 18px -6px rgba(232,33,122,.55)' },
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
