import * as React from 'react';
import { DEFAULT_ACCENT, generateAccentPalette } from '@/lib/theme-colors';

export type Theme = 'light' | 'dark';
export type VisualTheme = 'modern' | 'legacy';

const COLOR_MODE_KEY = 'cloud-subscription-theme';
const VISUAL_THEME_KEY = 'cloud-subscription-visual-theme';
const ACCENT_COLOR_KEY = 'cloud-subscription-accent-color-v2';

const THEME_STYLE_PROPS = [
  '--primary',
  '--primary-hover',
  '--primary-foreground',
  '--primary-subtle',
  '--primary-subtle-foreground',
  '--primary-border',
  '--ring',
  '--sidebar-primary',
  '--sidebar-primary-foreground',
  '--sidebar-ring',
  '--chart-1',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--canvas-glow',
] as const;

export function useTheme() {
  const [theme, setTheme] = React.useState<Theme>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = window.localStorage.getItem(COLOR_MODE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [visualTheme, setVisualTheme] = React.useState<VisualTheme>(() => {
    if (typeof window === 'undefined') return 'modern';
    const saved = window.localStorage.getItem(VISUAL_THEME_KEY);
    return saved === 'legacy' || saved === 'modern' ? saved : 'modern';
  });

  const [accentColor, setAccentColor] = React.useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_ACCENT;
    return window.localStorage.getItem(ACCENT_COLOR_KEY) || DEFAULT_ACCENT;
  });

  React.useEffect(() => {
    const root = document.documentElement;
    const isDark = theme === 'dark';

    root.classList.toggle('dark', isDark);
    root.setAttribute('data-visual-theme', visualTheme);

    // Let globals.css remain the single source of truth when using the default MIRAGE palette
    if (accentColor.toLowerCase() === DEFAULT_ACCENT.toLowerCase()) {
      for (const prop of THEME_STYLE_PROPS) {
        root.style.removeProperty(prop);
      }
    } else {
      const palette = generateAccentPalette(accentColor, isDark);
      root.style.setProperty('--primary', palette.primary);
      root.style.setProperty('--primary-hover', palette.primaryHover);
      root.style.setProperty('--primary-foreground', isDark ? '334 69% 5%' : '0 0% 100%');
      root.style.setProperty('--primary-subtle', palette.primarySubtle);
      root.style.setProperty('--primary-subtle-foreground', palette.primarySubtleForeground);
      root.style.setProperty('--primary-border', palette.primaryBorder);
      root.style.setProperty('--ring', palette.primary);
      root.style.setProperty('--sidebar-primary', palette.primary);
      root.style.setProperty('--sidebar-primary-foreground', isDark ? '334 69% 5%' : '0 0% 100%');
      root.style.setProperty('--sidebar-ring', palette.primary);
      root.style.setProperty('--chart-1', palette.chart1);
      root.style.setProperty('--chart-2', palette.chart2);
      root.style.setProperty('--chart-3', palette.chart3);
      root.style.setProperty('--chart-4', palette.chart4);
      root.style.setProperty('--canvas-glow', palette.canvasGlow);
    }

    window.localStorage.setItem(COLOR_MODE_KEY, theme);
    window.localStorage.setItem(VISUAL_THEME_KEY, visualTheme);
    window.localStorage.setItem(ACCENT_COLOR_KEY, accentColor);
  }, [theme, visualTheme, accentColor]);

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return {
    theme,
    setTheme,
    toggleTheme,
    visualTheme,
    setVisualTheme,
    accentColor,
    setAccentColor,
  };
}
