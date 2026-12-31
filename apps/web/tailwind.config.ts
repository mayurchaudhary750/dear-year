import path from 'node:path';
import type { Config } from 'tailwindcss';

const config: Config = {
  content: [path.join(__dirname, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        subtle: 'var(--bg-subtle)',
        sidebar: 'var(--bg-sidebar)',
        muted: {
          DEFAULT: 'var(--bg-muted)',
          foreground: 'var(--text-muted)',
        },
        border: {
          DEFAULT: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        ink: {
          DEFAULT: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          mid: 'var(--accent-mid)',
          soft: 'var(--accent-soft)',
          foreground: '#FCFBF7',
          'soft-ink': '#193D2E',
        },
        ribbon: {
          DEFAULT: 'var(--ribbon)',
          soft: 'var(--ribbon-soft)',
          ink: '#8E3B23',
        },
        forest: {
          DEFAULT: 'var(--bg-forest)',
          ink: 'var(--forest-ink)',
          muted: 'var(--forest-muted)',
          rule: 'var(--forest-rule)',
        },
        danger: {
          DEFAULT: 'var(--danger)',
          soft: 'var(--danger-soft)',
          'soft-ink': '#822721',
        },
        warning: {
          DEFAULT: 'var(--warning)',
          soft: 'var(--warning-soft)',
          'soft-ink': '#6F440B',
        },
        info: {
          DEFAULT: 'var(--info)',
          soft: 'var(--info-soft)',
          'soft-ink': '#20425A',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'Times New Roman', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        card: '14px',
        control: '9px',
        cell: '2.5px',
      },
      boxShadow: {
        popover: '0 14px 40px -12px rgba(24, 23, 19, 0.10)',
        card: '0 1px 0 rgba(24, 23, 19, 0.03)',
        sheet: '0 24px 60px -28px rgba(24, 23, 19, 0.18), 0 1px 2px rgba(24, 23, 19, 0.04)',
      },
      maxWidth: {
        app: '1140px',
        marketing: '1120px',
        prose: '64ch',
      },
    },
  },
  plugins: [],
};

export default config;
