export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const DEFAULT_ACCENT = '#ff167b';

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'magenta', name: 'ماجنتا سايبر', hex: '#ff167b' },
  { id: 'cyan', name: 'سماوي كهربائي', hex: '#0284c7' },
  { id: 'blue', name: 'أزرق ملكي', hex: '#2563eb' },
  { id: 'indigo', name: 'نيلي عميق', hex: '#4f46e5' },
  { id: 'violet', name: 'بنفسجي', hex: '#7c3aed' },
  { id: 'emerald', name: 'زمردي', hex: '#059669' },
  { id: 'amber', name: 'كهرماني', hex: '#d97706' },
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function hexToHsl(hex: string): HslColor {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;

  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return { h: 221, s: 83, l: 53 };
  }

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export interface GeneratedPalette {
  primary: string;
  primaryHover: string;
  primarySubtle: string;
  primarySubtleForeground: string;
  primaryBorder: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  canvasGlow: string;
}

export function generateAccentPalette(hex: string, isDark: boolean): GeneratedPalette {
  const { h, s, l } = hexToHsl(hex);
  const sat = clamp(s, 35, 95);
  const baseL = isDark ? clamp(l, 48, 58) : clamp(l, 42, 54);
  const hoverL = clamp(baseL - 7, 32, 48);

  const h2 = (h + 26) % 360;
  const h3 = (h + 334) % 360;
  const h4 = (h + 150) % 360;

  return {
    primary: `${h} ${sat}% ${baseL}%`,
    primaryHover: `${h} ${sat}% ${hoverL}%`,
    primarySubtle: isDark ? `${h} ${Math.min(sat, 55)}% 18%` : `${h} ${Math.min(sat + 10, 95)}% 95%`,
    primarySubtleForeground: isDark ? `${h} 90% 84%` : `${h} ${sat}% 36%`,
    primaryBorder: isDark ? `${h} ${Math.min(sat, 50)}% 28%` : `${h} ${Math.min(sat, 82)}% 84%`,
    chart1: `${h} ${sat}% ${baseL}%`,
    chart2: `${h2} ${Math.min(sat, 82)}% ${clamp(baseL + 6, 48, 66)}%`,
    chart3: `${h3} ${Math.min(sat + 4, 88)}% ${clamp(baseL + 2, 46, 62)}%`,
    chart4: `${h4} ${Math.min(sat, 70)}% ${clamp(baseL - 2, 42, 56)}%`,
    canvasGlow: isDark
      ? `radial-gradient(950px circle at 15% 0%, hsl(${h} 90% 54% / 0.22), transparent 55%), radial-gradient(800px circle at 85% 5%, hsl(${h2} 80% 58% / 0.15), transparent 55%), radial-gradient(700px circle at 50% 60%, hsl(${h3} 85% 45% / 0.08), transparent 65%)`
      : `radial-gradient(900px circle at 50% -10%, hsl(${h} ${sat}% 53% / 0.06), transparent 70%)`,
  };
}
