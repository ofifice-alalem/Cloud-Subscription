import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface InfoItem {
  label: string;
  value: React.ReactNode;
}

export interface InfoCardProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  status?: React.ReactNode;
  items: InfoItem[];
  className?: string;
}

export function InfoCard({
  title,
  description,
  icon,
  status,
  items,
  className,
}: InfoCardProps) {
  return (
    <Card className={cn(className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="flex items-start gap-2.5">
          {icon && <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>}
          <div className="space-y-1">
            <CardTitle>{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
        </div>
        {status}
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border text-sm">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-muted-foreground">{item.label}</dt>
              <dd className="font-medium text-foreground">{item.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
