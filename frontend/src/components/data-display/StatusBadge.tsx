import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type StatusType = 'active' | 'pending' | 'inactive' | 'warning' | 'error' | 'info';

const statusConfig: Record<
  StatusType,
  {
    variant: 'success' | 'warning' | 'secondary' | 'destructive' | 'info';
    dotClass: string;
    defaultLabel: string;
  }
> = {
  active: { variant: 'success', dotClass: 'bg-success', defaultLabel: 'نشط' },
  pending: { variant: 'warning', dotClass: 'bg-warning', defaultLabel: 'قيد المراجعة' },
  inactive: { variant: 'secondary', dotClass: 'bg-muted-foreground', defaultLabel: 'غير نشط' },
  warning: { variant: 'warning', dotClass: 'bg-warning', defaultLabel: 'تنبيه' },
  error: { variant: 'destructive', dotClass: 'bg-destructive', defaultLabel: 'متوقف' },
  info: { variant: 'info', dotClass: 'bg-info', defaultLabel: 'معلومة' },
};

export interface StatusBadgeProps {
  status: StatusType;
  label?: string;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({ status, label, showDot = true, className }: StatusBadgeProps) {
  const config = statusConfig[status];
  return (
    <Badge variant={config.variant} className={className}>
      {showDot && <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', config.dotClass)} />}
      <span>{label ?? config.defaultLabel}</span>
    </Badge>
  );
}
