import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-overlay/50 backdrop-blur-[4px] transition-opacity data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:duration-200 data-[state=closed]:duration-150',
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(
  (
    {
      className,
      children,
      onOpenAutoFocus,
      onPointerDownOutside,
      onInteractOutside,
      onFocusOutside,
      ...props
    },
    ref
  ) => {
  const isInsideDatePickerPopup = (target: EventTarget | null) =>
    target instanceof Element && Boolean(target.closest('[data-datepicker-popup="true"]'));

  const childArray = React.Children.toArray(children);
  const headerChildren = childArray.filter(
    (child) => React.isValidElement(child) && child.type === DialogHeader
  );
  const bodyChildren = childArray.filter(
    (child) => !(React.isValidElement(child) && child.type === DialogHeader)
  );
  const hasHeader = headerChildren.length > 0;

  const closeButton = (
    <DialogPrimitive.Close
      aria-label="إغلاق النافذة"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control border border-border bg-transparent text-muted-foreground transition-colors hover:border-primary hover:bg-primary-subtle hover:text-primary-subtle-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <X className="h-4 w-4" />
    </DialogPrimitive.Close>
  );

  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
        <DialogPrimitive.Content
          ref={ref}
          dir="rtl"
          onOpenAutoFocus={(e) => {
            if (onOpenAutoFocus) {
              onOpenAutoFocus(e);
              return;
            }
            e.preventDefault();
            (e.currentTarget as HTMLElement)?.focus({ preventScroll: true });
          }}
          onPointerDownOutside={(e) => {
            if (isInsideDatePickerPopup(e.target)) {
              e.preventDefault();
              return;
            }
            onPointerDownOutside?.(e);
          }}
          onInteractOutside={(e) => {
            if (isInsideDatePickerPopup(e.target)) {
              e.preventDefault();
              return;
            }
            onInteractOutside?.(e);
          }}
          onFocusOutside={(e) => {
            if (isInsideDatePickerPopup(e.target)) {
              e.preventDefault();
              return;
            }
            onFocusOutside?.(e);
          }}
          className={cn(
            'glass-modal pointer-events-auto relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-card border-t-2 border-t-primary p-0 outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-[0.98] data-[state=open]:zoom-in-[0.98] data-[state=open]:duration-200 data-[state=closed]:duration-150',
            className
          )}
          {...props}
        >
          {hasHeader ? (
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-6 py-4">
              <div className="min-w-0 flex-1">{headerChildren}</div>
              {closeButton}
            </div>
          ) : (
            <div className="flex shrink-0 justify-end px-6 pt-5">{closeButton}</div>
          )}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {bodyChildren}
          </div>
        </DialogPrimitive.Content>
      </div>
    </DialogPrimitive.Portal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col space-y-1.5 text-start', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-lg font-bold leading-snug tracking-tight text-foreground', className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm leading-relaxed text-muted-foreground', className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;
