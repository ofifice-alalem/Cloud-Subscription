import { cn } from '@/lib/utils';

export interface JsonViewerProps {
  title?: string;
  value: unknown;
  emptyText?: string;
  className?: string;
}

export function JsonViewer({
  title,
  value,
  emptyText = 'لا توجد بيانات بعد.',
  className,
}: JsonViewerProps) {
  const formatted =
    value === undefined || value === null
      ? emptyText
      : typeof value === 'string'
        ? value
        : JSON.stringify(value, null, 2);

  return (
    <div className={cn('space-y-1.5', className)}>
      {title && <p className="text-xs font-semibold text-muted-foreground">{title}</p>}
      <pre
        dir="ltr"
        className="max-h-72 overflow-auto rounded-control border border-border/80 bg-muted/40 p-3.5 text-start font-mono text-xs leading-relaxed text-foreground"
      >
        {formatted}
      </pre>
    </div>
  );
}
