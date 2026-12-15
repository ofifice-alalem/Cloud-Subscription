import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon?: React.ReactNode;
  trend?: {
    value: string;
    tone?: 'positive' | 'negative' | 'neutral';
  };
  className?: string;
}

const trendToneMap = {
  positive: 'text-success-subtle-foreground',
  negative: 'text-destructive-subtle-foreground',
  neutral: 'text-muted-foreground',
} as const;

export function StatCard({
  label,
  value,
  description,
  icon,
  trend,
  className,
}: StatCardProps) {
  return (
    <Card className={cn('transition-colors hover:border-foreground/20', className)}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
          {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
        </div>
        <p className="mt-2.5 text-3xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </p>
        {(description || trend) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
            {trend && (
              <span className={cn('font-semibold tabular-nums', trendToneMap[trend.tone ?? 'neutral'])}>
                {trend.value}
              </span>
            )}
            {description && <span className="text-muted-foreground">{description}</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
