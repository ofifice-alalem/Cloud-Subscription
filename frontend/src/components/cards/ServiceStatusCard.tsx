import * as React from 'react';
import { StatusBadge } from '@/components/data-display/StatusBadge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface ServiceMetricItem {
  label: string;
  value: React.ReactNode;
}

export interface ServiceStatusCardProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  enabled: boolean;
  enabledLabel?: string;
  disabledLabel?: string;
  metrics: ServiceMetricItem[];
  footer?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function ServiceStatusCard({
  title,
  description,
  icon,
  enabled,
  enabledLabel = 'مفعّلة',
  disabledLabel = 'معطّلة',
  metrics,
  footer,
  actions,
  className,
}: ServiceStatusCardProps) {
  return (
    <Card
      className={cn(
        'flex flex-col justify-between transition-colors',
        enabled ? 'border-border/90' : 'border-border/60 opacity-90',
        className
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-4">
        <div className="flex items-start gap-3">
          {icon && (
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-control border',
                enabled
                  ? 'border-primary-border bg-primary-subtle text-primary-subtle-foreground'
                  : 'border-border bg-muted text-muted-foreground'
              )}
            >
              {icon}
            </div>
          )}
          <div className="space-y-1">
            <CardTitle className="text-base">{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <StatusBadge
            status={enabled ? 'active' : 'inactive'}
            label={enabled ? enabledLabel : disabledLabel}
          />
          {actions}
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2">
          {metrics.map((metric, idx) => (
            <div
              key={idx}
              className="rounded-control border border-border/70 bg-muted/30 px-3.5 py-2.5"
            >
              <p className="text-xs text-muted-foreground">{metric.label}</p>
              <div className="mt-1 text-sm font-semibold text-foreground">{metric.value}</div>
            </div>
          ))}
        </div>
      </CardContent>

      {footer && <CardFooter className="border-t pt-3.5">{footer}</CardFooter>}
    </Card>
  );
}
