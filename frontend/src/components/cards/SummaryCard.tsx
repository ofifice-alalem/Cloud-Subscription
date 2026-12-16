import * as React from 'react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface SummaryMetric {
  label: string;
  value: React.ReactNode;
}

export interface SummaryCardProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  metrics: SummaryMetric[];
  footer?: React.ReactNode;
  className?: string;
}

export function SummaryCard({
  title,
  subtitle,
  badge,
  metrics,
  footer,
  className,
}: SummaryCardProps) {
  return (
    <Card className={cn(className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-4">
        <div className="space-y-1">
          <CardTitle>{title}</CardTitle>
          {subtitle && <p className="text-[13px] text-muted-foreground">{subtitle}</p>}
        </div>
        {badge}
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 divide-x divide-x-reverse divide-border sm:grid-cols-3">
          {metrics.map((metric, idx) => (
            <div key={idx} className="px-3 first:ps-0 last:pe-0">
              <p className="text-[13px] text-muted-foreground">{metric.label}</p>
              <p className="mt-1 text-xl font-bold text-foreground tabular-nums">{metric.value}</p>
            </div>
          ))}
        </div>
      </CardContent>
      {footer && <CardFooter className="border-t pt-4">{footer}</CardFooter>}
    </Card>
  );
}
