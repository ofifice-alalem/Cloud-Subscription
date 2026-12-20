import * as React from 'react';
import { cn } from '@/lib/utils';

export interface MainContentProps {
  children: React.ReactNode;
  className?: string;
}

export function MainContent({ children, className }: MainContentProps) {
  return (
    <main
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-8 sm:py-8',
        className
      )}
    >
      <div className="mx-auto w-full max-w-[1440px] space-y-6">{children}</div>
    </main>
  );
}
