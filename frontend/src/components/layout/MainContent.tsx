import * as React from 'react';
import { cn } from '@/lib/utils';

export interface MainContentProps {
  children: React.ReactNode;
  className?: string;
}

export function MainContent({ children, className }: MainContentProps) {
  return (
    <main className={cn('min-h-0 flex-1 px-3 pb-3 pt-1 sm:px-5 sm:pb-5', className)}>
      <div className="h-full w-full overflow-y-auto rounded-card border border-border/80 bg-card p-5 shadow-xs sm:p-6 dark:bg-card/85">
        <div className="mx-auto w-full max-w-[1440px] space-y-6">{children}</div>
      </div>
    </main>
  );
}
