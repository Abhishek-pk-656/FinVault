import type { Config } from 'tailwindcss';
import finvaultPreset from '../../packages/ui/src/tailwind-preset';

const config: Config = {
  darkMode: 'class',
  presets: [finvaultPreset as unknown as Partial<Config>],
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-jakarta)', '"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-spline-mono)', '"Spline Sans Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
