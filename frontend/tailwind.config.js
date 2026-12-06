/** @type {import('tailwindcss').Config} */

/*
 * Notecraft theme. Colours are channel triplets declared in index.css, so the
 * `/50` opacity modifier works and dark mode only re-points the variables.
 */
const withAlpha = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: withAlpha('paper'),
        side: withAlpha('side'),
        float: withAlpha('float'),
        line: withAlpha('line'),
        ink: {
          DEFAULT: withAlpha('ink'),
          strong: withAlpha('ink-strong'),
          muted: withAlpha('ink-muted'),
          faint: withAlpha('ink-faint'),
        },
        hover: 'rgb(var(--hover) / var(--hover-alpha))',
        accent: { DEFAULT: '#2383e2', hover: '#0077d4', soft: 'rgb(35 131 226 / .14)' },
        danger: '#eb5757',
      },
      fontFamily: {
        sans: ['Inter Variable', 'ui-sans-serif', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Helvetica', 'Arial', 'sans-serif'],
        mono: ['SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        serif: ['Lyon-Text', 'Georgia', 'ui-serif', 'serif'],
      },
      boxShadow: {
        menu: 'rgba(15,15,15,.05) 0 0 0 1px, rgba(15,15,15,.1) 0 3px 6px, rgba(15,15,15,.2) 0 9px 24px',
        card: 'rgba(15,15,15,.1) 0 0 0 1px, rgba(15,15,15,.1) 0 2px 4px',
        dialog: 'rgba(15,15,15,.05) 0 0 0 1px, rgba(15,15,15,.1) 0 5px 10px, rgba(15,15,15,.2) 0 15px 40px',
      },
      animation: {
        'fade-in': 'fadeIn .12s ease-out',
        'pop-in': 'popIn .14s cubic-bezier(.16,1,.3,1)',
        'slide-in': 'slideIn .2s cubic-bezier(.16,1,.3,1)',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        popIn: { from: { opacity: '0', transform: 'scale(.98)' }, to: { opacity: '1', transform: 'scale(1)' } },
        slideIn: { from: { transform: 'translateX(24px)', opacity: '0' }, to: { transform: 'translateX(0)', opacity: '1' } },
      },
    },
  },
  plugins: [],
};
