import * as React from 'react';
import { cn } from '@/lib/utils';

export interface MainContentProps {
  children: React.ReactNode;
  className?: string;
}

export function MainContent({ children, className }: MainContentProps) {
  return (
    <main className={cn('flex-1 px-4 py-6 sm:px-6 lg:px-8', className)}>
      <div className="mx-auto w-full max-w-7xl space-y-6">{children}</div>
    </main>
  );
}
