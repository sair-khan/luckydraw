/** @type {import('tailwindcss').Config} */
/**
 * AURORA LUXE design tokens.
 *
 * `slate` is re-mapped to a deep midnight-navy scale, so every existing `bg-slate-*`,
 * `text-slate-*` and `border-slate-*` class across the app picks up the new look automatically.
 * `brand` is the electric-violet scale, `amber` stays as the gold "prize" accent.
 */
export default {
  content: { relative: true, files: ['./index.html', './src/**/*.{js,jsx}'] },
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // The slate scale reads CSS variables (set in src/index.css) so the whole app can switch between
        // the dark theme (default) and the light theme just by toggling the `light` class on <html>.
        slate: {
          50: 'rgb(var(--slate-50) / <alpha-value>)',
          100: 'rgb(var(--slate-100) / <alpha-value>)',
          200: 'rgb(var(--slate-200) / <alpha-value>)',
          300: 'rgb(var(--slate-300) / <alpha-value>)',
          400: 'rgb(var(--slate-400) / <alpha-value>)',
          500: 'rgb(var(--slate-500) / <alpha-value>)',
          600: 'rgb(var(--slate-600) / <alpha-value>)',
          700: 'rgb(var(--slate-700) / <alpha-value>)',
          800: 'rgb(var(--slate-800) / <alpha-value>)',
          900: 'rgb(var(--slate-900) / <alpha-value>)',
          950: 'rgb(var(--slate-950) / <alpha-value>)',
        },
        brand: {
          50: '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
          800: '#5b21b6',
          900: '#4c1d95',
        },
      },
      boxShadow: {
        glow: '0 0 36px -6px rgba(139, 92, 246, 0.55)',
        glowGold: '0 0 40px -5px rgba(251, 191, 36, 0.65)',
        soft: '0 18px 40px -18px rgba(2, 4, 20, 0.85)',
        glass: '0 1px 0 0 rgba(255,255,255,0.06) inset, 0 20px 40px -24px rgba(2, 4, 20, 0.9)',
      },
      backgroundImage: {
        'aurora-gradient': 'linear-gradient(135deg, #7c3aed 0%, #6366f1 55%, #38bdf8 120%)',
        'aurora-text': 'linear-gradient(100deg, #c4b5fd 0%, #a5b4fc 45%, #7dd3fc 100%)',
      },
      keyframes: {
        pop: {
          '0%': { transform: 'scale(0.6)', opacity: '0' },
          '60%': { transform: 'scale(1.12)', opacity: '1' },
          '100%': { transform: 'scale(1)' },
        },
        flicker: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-3px)' },
        },
        slideUp: {
          '0%': { transform: 'translateY(12px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        pageIn: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        modalIn: {
          '0%': { opacity: '0', transform: 'translateY(16px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        pulseRing: {
          '0%': { boxShadow: '0 0 0 0 rgba(139, 92, 246, 0.55)' },
          '100%': { boxShadow: '0 0 0 26px rgba(139, 92, 246, 0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        drift: {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(3%, -4%, 0) scale(1.08)' },
        },
        confetti: {
          '0%': { transform: 'translate3d(0,-10vh,0) rotate(0deg)', opacity: '1' },
          '100%': { transform: 'translate3d(var(--dx, 0), 85vh, 0) rotate(720deg)', opacity: '0' },
        },
        winnerGlow: {
          '0%, 100%': { boxShadow: '0 0 30px -6px rgba(251, 191, 36, 0.45)' },
          '50%': { boxShadow: '0 0 60px 0 rgba(251, 191, 36, 0.7)' },
        },
      },
      animation: {
        pop: 'pop 0.45s ease-out both',
        flicker: 'flicker 0.12s linear infinite',
        slideUp: 'slideUp 0.35s ease-out both',
        slideDown: 'slideDown 0.25s ease-out both',
        fadeIn: 'fadeIn 0.25s ease-out both',
        pageIn: 'pageIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) both',
        modalIn: 'modalIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both',
        pulseRing: 'pulseRing 1.6s ease-out infinite',
        float: 'float 6s ease-in-out infinite',
        shimmer: 'shimmer 1.8s linear infinite',
        drift: 'drift 16s ease-in-out infinite',
        confetti: 'confetti 3.2s ease-in forwards',
        winnerGlow: 'winnerGlow 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
