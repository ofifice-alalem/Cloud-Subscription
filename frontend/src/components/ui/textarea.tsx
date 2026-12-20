import * as React from 'react';
import { cn } from '@/lib/utils';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[88px] w-full rounded-control border border-border/60 border-b-input bg-transparent px-3 py-2.5 text-sm text-foreground transition-colors placeholder:text-muted-foreground/75 hover:border-border/85 hover:border-b-foreground/55 focus-visible:border-primary/50 focus-visible:border-b-primary focus-visible:bg-primary/[0.03] focus-visible:outline-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = 'Textarea';
