import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type StatVisualMode = 'wave' | 'dots' | 'area' | 'line';

export interface StatCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  trend?: {
    value: string;
    tone?: 'positive' | 'negative' | 'neutral';
  };
  sparkline?: number[];
  visual?: StatVisualMode;
  className?: string;
}

const trendToneMap = {
  positive: 'bg-success-subtle text-success-subtle-foreground',
  negative: 'bg-destructive-subtle text-destructive-subtle-foreground',
  neutral: 'bg-secondary text-secondary-foreground',
} as const;

export function StatCard({
  label,
  value,
  description,
  icon,
  badge,
  trend,
  sparkline,
  visual = 'line',
  className,
}: StatCardProps) {
  const uid = React.useId().replace(/:/g, '');

  const coords = React.useMemo(() => {
    const pts = sparkline && sparkline.length >= 2 ? sparkline : [42, 55, 48, 66, 60, 78, 86];
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const range = max - min || 1;
    return pts.map((v, i) => ({
      x: (i / (pts.length - 1)) * 100,
      y: 34 - ((v - min) / range) * 28,
    }));
  }, [sparkline]);

  const polyPoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  const smoothPath = React.useMemo(() => {
    if (coords.length < 2) return '';
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[i];
      const p1 = coords[i + 1];
      const mx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${mx} ${p0.y.toFixed(1)}, ${mx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  }, [coords]);

  return (
    <Card className={cn('overflow-hidden transition-colors hover:border-foreground/20', className)}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {badge ?? (icon && <span className="shrink-0 text-muted-foreground">{icon}</span>)}
        </div>

        <p className="mt-2.5 text-3xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </p>

        {(description || trend) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm">
            {trend && (
              <span
                className={cn(
                  'inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold tabular-nums',
                  trendToneMap[trend.tone ?? 'neutral']
                )}
              >
                {trend.value}
              </span>
            )}
            {description && <span className="text-muted-foreground">{description}</span>}
          </div>
        )}

        {(sparkline || visual === 'dots') && (
          <div className="mt-4 h-10 w-full">
            {visual === 'dots' && (
              <div
                aria-hidden="true"
                className="grid h-full grid-cols-12 items-center gap-1.5 opacity-85"
              >
                {Array.from({ length: 36 }).map((_, i) => (
                  <span
                    key={i}
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      i % 5 === 0
                        ? 'bg-chart-3'
                        : i % 3 === 0
                          ? 'bg-chart-2/80'
                          : 'bg-chart-1/40'
                    )}
                  />
                ))}
              </div>
            )}

            {visual === 'wave' && (
              <svg aria-hidden="true" viewBox="0 0 100 38" preserveAspectRatio="none" className="h-full w-full">
                <defs>
                  <linearGradient id={`wave-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="hsl(var(--chart-2))" stopOpacity="0.45" />
                    <stop offset="50%" stopColor="hsl(var(--chart-1))" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="hsl(var(--chart-3))" stopOpacity="0.45" />
                  </linearGradient>
                  <linearGradient id={`waveStroke-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="hsl(var(--chart-2))" />
                    <stop offset="50%" stopColor="hsl(var(--chart-1))" />
                    <stop offset="100%" stopColor="hsl(var(--chart-3))" />
                  </linearGradient>
                </defs>
                <path d={`${smoothPath} L 100 38 L 0 38 Z`} fill={`url(#wave-${uid})`} />
                <path
                  d={smoothPath}
                  fill="none"
                  stroke={`url(#waveStroke-${uid})`}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            )}

            {visual === 'area' && (
              <svg aria-hidden="true" viewBox="0 0 100 38" preserveAspectRatio="none" className="h-full w-full">
                <defs>
                  <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--chart-4))" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="hsl(var(--chart-4))" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={`${smoothPath} L 100 38 L 0 38 Z`} fill={`url(#area-${uid})`} />
                <path
                  d={smoothPath}
                  fill="none"
                  stroke="hsl(var(--chart-4))"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            )}

            {visual === 'line' && (
              <svg aria-hidden="true" viewBox="0 0 100 38" preserveAspectRatio="none" className="h-full w-full overflow-visible">
                <polyline
                  fill="none"
                  stroke="hsl(var(--chart-2))"
                  strokeWidth="1.6"
                  strokeDasharray="2 2"
                  points={polyPoints}
                />
                {coords.map((c, idx) => (
                  <circle
                    key={idx}
                    cx={c.x}
                    cy={c.y}
                    r="1.9"
                    fill="hsl(var(--chart-3))"
                  />
                ))}
              </svg>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
