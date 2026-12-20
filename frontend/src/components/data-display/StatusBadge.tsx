import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  MinusCircle,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatusType = 'active' | 'pending' | 'inactive' | 'warning' | 'error' | 'info';

const statusConfig: Record<
  StatusType,
  {
    textClass: string;
    dotClass: string;
    icon: LucideIcon;
    defaultLabel: string;
  }
> = {
  active: {
    textClass: 'text-[hsl(var(--status-active))]',
    dotClass: 'bg-[hsl(var(--status-active))]',
    icon: CheckCircle2,
    defaultLabel: 'نشط',
  },
  pending: {
    textClass: 'text-[hsl(var(--status-warning))]',
    dotClass: 'bg-[hsl(var(--status-warning))]',
    icon: Clock,
    defaultLabel: 'قيد المراجعة',
  },
  inactive: {
    textClass: 'text-muted-foreground',
    dotClass: 'bg-muted-foreground',
    icon: MinusCircle,
    defaultLabel: 'غير نشط',
  },
  warning: {
    textClass: 'text-[hsl(var(--status-warning))]',
    dotClass: 'bg-[hsl(var(--status-warning))]',
    icon: AlertTriangle,
    defaultLabel: 'تنبيه',
  },
  error: {
    textClass: 'text-[hsl(var(--status-error))]',
    dotClass: 'bg-[hsl(var(--status-error))]',
    icon: XCircle,
    defaultLabel: 'متوقف',
  },
  info: {
    textClass: 'text-[hsl(var(--status-info))]',
    dotClass: 'bg-[hsl(var(--status-info))]',
    icon: Info,
    defaultLabel: 'معلومة',
  },
};

export interface StatusBadgeProps {
  status: StatusType;
  label?: string;
  showDot?: boolean;
  showIcon?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  label,
  showDot = false,
  showIcon = true,
  className,
}: StatusBadgeProps) {
  const config = statusConfig[status];
  const Icon = config.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold leading-none',
        config.textClass,
        className
      )}
    >
      {showIcon && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
      {!showIcon && showDot && (
        <span aria-hidden="true" className={cn('h-1.5 w-1.5 shrink-0', config.dotClass)} />
      )}
      <span>{label ?? config.defaultLabel}</span>
    </span>
  );
}
