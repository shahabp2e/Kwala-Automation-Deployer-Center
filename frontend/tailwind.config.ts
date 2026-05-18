import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        kwala: {
          purple: '#6B3FA0',
          'purple-dark': '#4B2D7A',
          'purple-light': '#8B5CF6',
          bg: '#0F0A1A',
          card: '#1A1035',
          border: '#2D1F4E',
          sidebar: '#120C2A',
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      }
    }
  },
  plugins: [],
};

export default config;
