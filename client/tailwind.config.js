/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Brand
        violet: {
          50:  '#F3EEFF',
          100: '#E9DDFF',
          200: '#D4BBFF',
          300: '#B99AFC',
          400: '#9B72F7',
          500: '#7C3AED',
          600: '#6D28D9',
          700: '#5B21B6',
          800: '#4C1D95',
          900: '#3B1575',
        },
        // App surface
        surface: {
          bg:     '#FAFAFC',
          card:   '#FFFFFF',
          border: '#ECEAF3',
        },
        // Text
        ink: {
          DEFAULT: '#1B1730',
          muted:   '#6B6785',
          faint:   '#A09BBF',
        },
        // Status
        status: {
          completed: '#7C3AED',
          skipped:   '#D97706',
          missed:    '#E11D48',
          pending:   '#9CA3AF',
        },
        // Heatmap
        hm: {
          rest:  '#E5E7EB',
          zero:  '#FFE4E6',
          low:   '#DDD6FE',
          mid:   '#A78BFA',
          high:  '#7C3AED',
          top:   '#5B21B6',
        },
      },
      borderRadius: {
        card: '12px',
        'card-lg': '16px',
      },
      boxShadow: {
        card: '0 1px 4px 0 rgba(27,23,48,0.06), 0 0 0 1px rgba(236,234,243,0.8)',
        'card-hover': '0 4px 16px 0 rgba(27,23,48,0.10), 0 0 0 1px rgba(236,234,243,0.8)',
        'card-active': '0 0 0 2px #7C3AED',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.2s ease-out',
        'pop': 'pop 0.15s ease-out',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        slideUp: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        pop: { '0%,100%': { transform: 'scale(1)' }, '50%': { transform: 'scale(1.1)' } },
      },
      spacing: {
        '18': '4.5rem',
        '22': '5.5rem',
      },
    },
  },
  plugins: [],
}
