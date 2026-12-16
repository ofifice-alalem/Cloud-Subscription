import * as React from 'react';
import {
  FormField,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/forms';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type {
  SubscriptionClientOption,
  SubscriptionFormValues,
  SubscriptionStatus,
} from '@/types/subscription';

export interface SubscriptionFormProps {
  mode: 'create' | 'edit';
  clients?: SubscriptionClientOption[];
  initialValues?: Partial<SubscriptionFormValues>;
  submitLabel?: string;
  isSubmitting?: boolean;
  serverErrors?: Record<string, string>;
  apiError?: string | null;
  onSubmit: (values: SubscriptionFormValues) => void | Promise<void>;
  onCancel?: () => void;
}

interface FormErrors {
  clientId?: string;
  domain?: string;
  activationCode?: string;
  expiresAt?: string;
  maxLanDevices?: string;
  checkIntervalMinutes?: string;
}

const defaultValues: SubscriptionFormValues = {
  clientId: '',
  domain: '',
  activationCode: '',
  deviceId: '',
  status: 'active',
  startsAt: '',
  expiresAt: '',
  lanEnabled: true,
  maxLanDevices: 0,
  wanEnabled: false,
  checkIntervalMinutes: 60,
};

export function SubscriptionForm({
  mode,
  clients = [],
  initialValues,
  submitLabel = 'حفظ',
  isSubmitting = false,
  serverErrors,
  apiError,
  onSubmit,
  onCancel,
}: SubscriptionFormProps) {
  const [values, setValues] = React.useState<SubscriptionFormValues>({
    ...defaultValues,
    ...initialValues,
  });
  const [errors, setErrors] = React.useState<FormErrors>({});

  React.useEffect(() => {
    setValues({
      ...defaultValues,
      ...initialValues,
    });
    setErrors({});
  }, [initialValues]);

  const selectableClients = React.useMemo(() => {
    if (mode === 'edit') return clients;
    return clients.filter((client) => !client.hasSubscription);
  }, [clients, mode]);

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};

    if (mode === 'create' && !values.clientId) {
      nextErrors.clientId = 'يرجى اختيار العميل.';
    }
    if (!values.domain.trim()) {
      nextErrors.domain = 'الدومين مطلوب.';
    }
    if (!values.activationCode.trim()) {
      nextErrors.activationCode = 'كود التفعيل مطلوب.';
    }
    if (!values.expiresAt) {
      nextErrors.expiresAt = 'تاريخ الانتهاء مطلوب.';
    }
    if (!Number.isInteger(values.maxLanDevices) || values.maxLanDevices < 0) {
      nextErrors.maxLanDevices = 'يجب أن يكون الحد الأقصى لأجهزة LAN رقماً صحيحاً (0 أو أكثر).';
    }
    if (!Number.isInteger(values.checkIntervalMinutes) || values.checkIntervalMinutes < 1) {
      nextErrors.checkIntervalMinutes = 'يجب أن تكون مدة الفحص الدوري دقيقة واحدة على الأقل.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;

    await onSubmit({
      ...values,
      domain: values.domain.trim(),
      activationCode: values.activationCode.trim(),
      deviceId: values.deviceId.trim(),
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {apiError && (
        <Alert variant="destructive">
          <AlertDescription>{apiError}</AlertDescription>
        </Alert>
      )}

      {/* General Information */}
      <section className="space-y-4 rounded-card border bg-muted/20 p-4">
        <h3 className="text-sm font-semibold text-foreground">المعلومات العامة</h3>

        <FormField
          id="subscription-client"
          label="العميل"
          required={mode === 'create'}
          error={errors.clientId ?? serverErrors?.clientId}
          description={
            mode === 'create' && selectableClients.length === 0
              ? 'لا يوجد عملاء متاحون بدون اشتراك حالياً.'
              : 'يمتلك كل عميل اشتراكاً واحداً فقط.'
          }
        >
          <Select
            value={values.clientId}
            onValueChange={(value) => {
              setValues((prev) => ({ ...prev, clientId: value }));
              if (errors.clientId) setErrors((prev) => ({ ...prev, clientId: undefined }));
            }}
            disabled={isSubmitting || mode === 'edit' || selectableClients.length === 0}
          >
            <SelectTrigger id="subscription-client">
              <SelectValue placeholder="اختر العميل" />
            </SelectTrigger>
            <SelectContent>
              {selectableClients.map((client) => (
                <SelectItem key={client.id} value={String(client.id)}>
                  {client.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="subscription-domain"
            label="الدومين"
            required
            error={errors.domain ?? serverErrors?.domain}
          >
            <Input
              id="subscription-domain"
              dir="ltr"
              className="text-end"
              value={values.domain}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, domain: e.target.value }));
                if (errors.domain) setErrors((prev) => ({ ...prev, domain: undefined }));
              }}
              placeholder="shop.example.com"
              disabled={isSubmitting}
            />
          </FormField>

          <FormField
            id="subscription-activation-code"
            label="كود التفعيل"
            required
            error={errors.activationCode ?? serverErrors?.activationCode}
          >
            <Input
              id="subscription-activation-code"
              dir="ltr"
              className="text-end"
              value={values.activationCode}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, activationCode: e.target.value }));
                if (errors.activationCode) {
                  setErrors((prev) => ({ ...prev, activationCode: undefined }));
                }
              }}
              placeholder="ACT-XXXX-XXXX"
              disabled={isSubmitting}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="subscription-device-id"
            label="معرّف الجهاز"
            error={serverErrors?.deviceId}
          >
            <Input
              id="subscription-device-id"
              dir="ltr"
              className="text-end"
              value={values.deviceId}
              onChange={(e) => setValues((prev) => ({ ...prev, deviceId: e.target.value }))}
              placeholder="اختياري — يُربط بالجهاز لاحقاً"
              disabled={isSubmitting}
            />
          </FormField>

          <FormField
            id="subscription-status"
            label="حالة الاشتراك"
            required
            error={serverErrors?.status}
          >
            <Select
              value={values.status}
              onValueChange={(value) =>
                setValues((prev) => ({ ...prev, status: value as SubscriptionStatus }))
              }
              disabled={isSubmitting}
            >
              <SelectTrigger id="subscription-status">
                <SelectValue placeholder="اختر الحالة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">نشط</SelectItem>
                <SelectItem value="expired">منتهي</SelectItem>
                <SelectItem value="suspended">موقوف</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="subscription-starts-at" label="تاريخ البداية" error={serverErrors?.startsAt}>
            <Input
              id="subscription-starts-at"
              type="date"
              dir="ltr"
              className="text-end"
              value={values.startsAt}
              onChange={(e) => setValues((prev) => ({ ...prev, startsAt: e.target.value }))}
              disabled={isSubmitting}
            />
          </FormField>

          <FormField
            id="subscription-expires-at"
            label="تاريخ الانتهاء"
            required
            error={errors.expiresAt ?? serverErrors?.expiresAt}
          >
            <Input
              id="subscription-expires-at"
              type="date"
              dir="ltr"
              className="text-end"
              value={values.expiresAt}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, expiresAt: e.target.value }));
                if (errors.expiresAt) setErrors((prev) => ({ ...prev, expiresAt: undefined }));
              }}
              disabled={isSubmitting}
            />
          </FormField>
        </div>
      </section>

      {/* LAN Service */}
      <section className="space-y-4 rounded-card border bg-muted/20 p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="subscription-lan-enabled" className="text-sm font-semibold">
              خدمة الشبكة المحلية (LAN)
            </Label>
            <p className="text-xs text-muted-foreground">
              تفعيل أو إيقاف عمل المنظومة على الشبكة المحلية بشكل مستقل.
            </p>
          </div>
          <Switch
            id="subscription-lan-enabled"
            checked={values.lanEnabled}
            onCheckedChange={(checked) => setValues((prev) => ({ ...prev, lanEnabled: checked }))}
            disabled={isSubmitting}
          />
        </div>

        <FormField
          id="subscription-max-lan-devices"
          label="الحد الأقصى لأجهزة LAN"
          error={errors.maxLanDevices ?? serverErrors?.maxLanDevices}
        >
          <Input
            id="subscription-max-lan-devices"
            type="number"
            min={0}
            dir="ltr"
            className="text-end"
            value={values.maxLanDevices}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              setValues((prev) => ({
                ...prev,
                maxLanDevices: Number.isNaN(parsed) ? 0 : Math.trunc(parsed),
              }));
              if (errors.maxLanDevices) {
                setErrors((prev) => ({ ...prev, maxLanDevices: undefined }));
              }
            }}
            disabled={isSubmitting}
          />
        </FormField>
      </section>

      {/* WAN Service */}
      <section className="space-y-4 rounded-card border bg-muted/20 p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="subscription-wan-enabled" className="text-sm font-semibold">
              خدمة الربط الخارجي (WAN)
            </Label>
            <p className="text-xs text-muted-foreground">
              تفعيل أو إيقاف الوصول السحابي عبر الإنترنت بشكل مستقل.
            </p>
          </div>
          <Switch
            id="subscription-wan-enabled"
            checked={values.wanEnabled}
            onCheckedChange={(checked) => setValues((prev) => ({ ...prev, wanEnabled: checked }))}
            disabled={isSubmitting}
          />
        </div>

        <FormField
          id="subscription-check-interval"
          label="مدة الفحص الدوري (بالدقائق)"
          error={errors.checkIntervalMinutes ?? serverErrors?.checkIntervalMinutes}
        >
          <Input
            id="subscription-check-interval"
            type="number"
            min={1}
            dir="ltr"
            className="text-end"
            value={values.checkIntervalMinutes}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              setValues((prev) => ({
                ...prev,
                checkIntervalMinutes: Number.isNaN(parsed) ? 1 : Math.trunc(parsed),
              }));
              if (errors.checkIntervalMinutes) {
                setErrors((prev) => ({ ...prev, checkIntervalMinutes: undefined }));
              }
            }}
            disabled={isSubmitting}
          />
        </FormField>
      </section>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            إلغاء
          </Button>
        )}
        <Button type="submit" isLoading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
