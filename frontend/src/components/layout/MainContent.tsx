import * as React from 'react';
import { cn } from '@/lib/utils';
import { Footer } from './Footer';

export interface MainContentProps {
  children: React.ReactNode;
  brandTitle?: string;
  hideFooter?: boolean;
  className?: string;
}

export function MainContent({ children, brandTitle, hideFooter = false, className }: MainContentProps) {
  return (
    <main
      className={cn(
        'flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-contain px-5 pt-7 sm:px-8 sm:pt-9',
        hideFooter && 'pb-7 sm:pb-9',
        className
      )}
    >
      <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 pb-10">{children}</div>
      {!hideFooter && <Footer brandTitle={brandTitle} />}
    </main>
  );
}
