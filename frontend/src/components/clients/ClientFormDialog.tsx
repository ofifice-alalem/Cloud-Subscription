import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/overlays';
import type { Client, ClientFormValues } from '@/types/client';
import { ClientForm } from './ClientForm';

export interface ClientFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client | null;
  isSubmitting?: boolean;
  serverErrors?: Record<string, string>;
  apiError?: string | null;
  onSubmit: (values: ClientFormValues) => void | Promise<void>;
}

export function ClientFormDialog({
  open,
  onOpenChange,
  client,
  isSubmitting = false,
  serverErrors,
  apiError,
  onSubmit,
}: ClientFormDialogProps) {
  const isEdit = Boolean(client);

  const initialValues = React.useMemo<Partial<ClientFormValues> | undefined>(
    () =>
      client
        ? {
            name: client.name,
            phone: client.phone ?? '',
            email: client.email ?? '',
            status: client.status,
            notes: client.notes ?? '',
          }
        : undefined,
    [client]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader className="space-y-0 text-start">
          <DialogTitle className="text-lg font-semibold leading-none tracking-[-0.01em]">
            {isEdit ? 'تعديل بيانات العميل' : 'إضافة عميل جديد'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {isEdit
              ? 'قم بتحديث بيانات العميل وحالته الإدارية.'
              : 'أدخل البيانات الأساسية لتسجيل عميل جديد في النظام.'}
          </DialogDescription>
        </DialogHeader>
        <ClientForm
          initialValues={initialValues}
          submitLabel={isEdit ? 'حفظ التعديلات' : 'إضافة العميل'}
          isSubmitting={isSubmitting}
          serverErrors={serverErrors}
          apiError={apiError}
          onSubmit={onSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
