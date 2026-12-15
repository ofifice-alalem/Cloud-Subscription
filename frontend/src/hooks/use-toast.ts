import * as React from 'react';

export type ToastVariant = 'default' | 'success' | 'warning' | 'destructive' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
}

type Listener = (toasts: ToastItem[]) => void;

let memoryToasts: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) {
    listener(memoryToasts);
  }
}

export function toast({
  title,
  description,
  variant = 'default',
  duration = 4000,
}: Omit<ToastItem, 'id'> & { duration?: number }) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  memoryToasts = [...memoryToasts, { id, title, description, variant }];
  emit();

  if (duration > 0) {
    setTimeout(() => {
      dismissToast(id);
    }, duration);
  }

  return id;
}

export function dismissToast(id: string) {
  memoryToasts = memoryToasts.filter((t) => t.id !== id);
  emit();
}

export function useToast() {
  const [toasts, setToasts] = React.useState<ToastItem[]>(memoryToasts);

  React.useEffect(() => {
    listeners.add(setToasts);
    return () => {
      listeners.delete(setToasts);
    };
  }, []);

  return {
    toasts,
    toast,
    dismiss: dismissToast,
  };
}
