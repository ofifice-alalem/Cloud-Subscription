import { AlertTriangle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './Dialog';

export interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
  onConfirm: () => void;
}

export function ConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  variant = 'default',
  onConfirm,
}: ConfirmationDialogProps) {
  const isDestructive = variant === 'destructive';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-w-md',
          isDestructive && 'border-t-destructive'
        )}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-base font-bold">
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-control border',
                isDestructive
                  ? 'border-destructive/40 bg-destructive-subtle text-[hsl(var(--status-error))]'
                  : 'border-primary/40 bg-primary-subtle text-primary'
              )}
            >
              {isDestructive ? (
                <AlertTriangle className="h-4 w-4" strokeWidth={1.9} />
              ) : (
                <Info className="h-4 w-4" strokeWidth={1.9} />
              )}
            </span>
            <span>{title}</span>
          </DialogTitle>
        </DialogHeader>

        <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
          {description}
        </DialogDescription>

        <DialogFooter className="grid grid-cols-12 gap-3 border-t border-border pt-5 sm:justify-stretch">
          <Button
            type="button"
            variant={isDestructive ? 'destructive' : 'default'}
            className="col-span-8 h-12 text-sm font-semibold"
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="col-span-4 h-12 text-sm font-medium"
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
