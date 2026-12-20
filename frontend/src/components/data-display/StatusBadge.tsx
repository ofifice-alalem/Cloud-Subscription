import { cn } from '@/lib/utils';

export type StatusType = 'active' | 'pending' | 'inactive' | 'warning' | 'error' | 'info';

const statusConfig: Record<
  StatusType,
  {
    textClass: string;
    dotClass: string;
    defaultLabel: string;
  }
> = {
  active: { textClass: 'text-success', dotClass: 'bg-success', defaultLabel: 'نشط' },
  pending: { textClass: 'text-warning', dotClass: 'bg-warning', defaultLabel: 'قيد المراجعة' },
  inactive: { textClass: 'text-muted-foreground', dotClass: 'bg-muted-foreground/60', defaultLabel: 'غير نشط' },
  warning: { textClass: 'text-warning', dotClass: 'bg-warning', defaultLabel: 'تنبيه' },
  error: { textClass: 'text-destructive', dotClass: 'bg-destructive', defaultLabel: 'متوقف' },
  info: { textClass: 'text-info', dotClass: 'bg-info', defaultLabel: 'معلومة' },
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
    <span
      className={cn(
        'inline-flex items-center gap-2 whitespace-nowrap text-xs font-semibold tracking-[0.02em]',
        config.textClass,
        className
      )}
    >
      {showDot && <span aria-hidden="true" className={cn('h-1.5 w-1.5 shrink-0', config.dotClass)} />}
      <span>{label ?? config.defaultLabel}</span>
    </span>
  );
}
