import * as React from 'react';
import { cn } from '@/lib/utils';

export interface MainContentProps {
  children: React.ReactNode;
  className?: string;
}

export function MainContent({ children, className }: MainContentProps) {
  return (
    <main className={cn('min-h-0 flex-1 px-3 pb-3 pt-1 sm:px-5 sm:pb-5', className)}>
      <div className="h-full w-full overflow-hidden rounded-card border border-border/80 bg-card/85 py-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.75),0_4px_20px_-4px_rgba(15,23,42,0.06)] backdrop-blur-md sm:py-4 dark:border-white/[0.1] dark:bg-card/75 dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_12px_32px_-8px_rgba(0,0,0,0.45)]">
        <div className="h-full w-full overflow-y-auto px-5 py-2 sm:px-6">
          <div className="mx-auto w-full max-w-[1440px] space-y-6">{children}</div>
        </div>
      </div>
    </main>
  );
}
