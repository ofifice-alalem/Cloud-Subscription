import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/overlays';
import type {
  Subscription,
  SubscriptionClientOption,
  SubscriptionFormValues,
} from '@/types/subscription';
import { SubscriptionForm } from './SubscriptionForm';

export interface SubscriptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription?: Subscription | null;
  clients?: SubscriptionClientOption[];
  isSubmitting?: boolean;
  serverErrors?: Record<string, string>;
  apiError?: string | null;
  onSubmit: (values: SubscriptionFormValues) => void | Promise<void>;
}

function toDateInputValue(iso?: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function SubscriptionFormDialog({
  open,
  onOpenChange,
  subscription,
  clients = [],
  isSubmitting = false,
  serverErrors,
  apiError,
  onSubmit,
}: SubscriptionFormDialogProps) {
  const isEdit = Boolean(subscription);

  const initialValues = React.useMemo<Partial<SubscriptionFormValues> | undefined>(
    () =>
      subscription
        ? {
            clientId: String(subscription.clientId),
            domain: subscription.domain,
            activationCode: subscription.activationCode,
            deviceId: subscription.deviceId ?? '',
            status: subscription.status,
            startsAt: toDateInputValue(subscription.startsAt),
            expiresAt: toDateInputValue(subscription.expiresAt),
            lanEnabled: subscription.lanEnabled,
            maxLanDevices: subscription.maxLanDevices,
            wanEnabled: subscription.wanEnabled,
            checkIntervalMinutes: subscription.checkIntervalMinutes,
            aiAssistantEnabled: subscription.aiAssistantEnabled,
            aiAssistantExpiresAt: toDateInputValue(subscription.aiAssistantExpiresAt),
          }
        : undefined,
    [subscription]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'تعديل بيانات الاشتراك' : 'إضافة اشتراك جديد'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'تحديث بيانات الاشتراك وإعدادات خدمتي LAN وWAN للعميل.'
              : 'إنشاء اشتراك واحد للعميل وتحديد إعدادات خدمتي LAN وWAN بشكل مستقل.'}
          </DialogDescription>
        </DialogHeader>
        <SubscriptionForm
          mode={isEdit ? 'edit' : 'create'}
          clients={clients}
          initialValues={initialValues}
          submitLabel={isEdit ? 'حفظ التعديلات' : 'إضافة الاشتراك'}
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
