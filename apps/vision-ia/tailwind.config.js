/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta oficial — Black & Electric Blue
        background: '#05070D',
        surface: '#111827',
        primary: '#005BFF',
        secondary: '#00A8FF',
        text: '#EAF4FF',
        // Aliases de compatibilidade
        void: '#05070D',
        abyss: '#05070D',
        panel: '#111827',
        raised: '#111827',
        line: 'rgba(0, 168, 255, 0.24)',
        mist: 'rgba(234, 244, 255, 0.68)',
        neon: '#00A8FF',
        pulse: '#005BFF',
        lime: '#EAF4FF',
      },
      fontFamily: {
        display: ['"Space Grotesk Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Inter Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 40px -12px rgba(0, 168, 255, 0.45)',
        'glow-lg': '0 0 90px -20px rgba(0, 91, 255, 0.4)',
        'electric-glow': '0 0 50px -12px rgba(0, 168, 255, 0.45)',
        'violet-glow': '0 0 50px -12px rgba(0, 91, 255, 0.45)',
        inset: 'inset 0 1px 0 0 rgba(234,244,255,0.05)',
      },
      backgroundImage: {
        'grid-fade':
          'linear-gradient(to right, rgba(0,168,255,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,168,255,0.07) 1px, transparent 1px)',
        'radial-fade': 'radial-gradient(ellipse at center, rgba(0,168,255,0.14), transparent 65%)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-12px)' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translate3d(0,0,0)' },
          '50%': { transform: 'translate3d(0,-22px,0)' },
        },
        scanline: {
          '0%': { transform: 'translateY(-10%)', opacity: '0' },
          '12%': { opacity: '0.7' },
          '88%': { opacity: '0.7' },
          '100%': { transform: 'translateY(1000%)', opacity: '0' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.85)', opacity: '0.7' },
          '100%': { transform: 'scale(1.7)', opacity: '0' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'gradient-pan': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        'spin-slow': {
          to: { transform: 'rotate(360deg)' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.3' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'float-slow': 'float-slow 9s ease-in-out infinite',
        scanline: 'scanline 5s linear infinite',
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 2.4s linear infinite',
        marquee: 'marquee 32s linear infinite',
        'gradient-pan': 'gradient-pan 8s ease infinite',
        'spin-slow': 'spin-slow 18s linear infinite',
        blink: 'blink 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
