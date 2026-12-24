import * as React from 'react';
import { Check, Copy, Search, Sparkles } from 'lucide-react';
import {
  DatePicker,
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
import { cn } from '@/lib/utils';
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
  aiAssistantExpiresAt?: string;
  maxLanDevices?: string;
  checkIntervalMinutes?: string;
}

const defaultValues: SubscriptionFormValues = {
  clientId: '',
  domain: '',
  activationCode: '',
  activationExpiryMinutes: '15',
  deviceId: '',
  status: 'active',
  startsAt: '',
  expiresAt: '',
  lanEnabled: true,
  maxLanDevices: 0,
  wanEnabled: false,
  checkIntervalMinutes: 60,
  aiAssistantEnabled: false,
  aiAssistantExpiresAt: '',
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
  const [clientSearch, setClientSearch] = React.useState('');
  const [intervalUnit, setIntervalUnit] = React.useState<'minutes' | 'hours'>(() => {
    const mins = initialValues?.checkIntervalMinutes ?? defaultValues.checkIntervalMinutes;
    return mins >= 60 && mins % 60 === 0 ? 'hours' : 'minutes';
  });

  React.useEffect(() => {
    const nextValues = {
      ...defaultValues,
      ...initialValues,
    };
    setValues(nextValues);
    setErrors({});
    setClientSearch('');
    setIntervalUnit(
      nextValues.checkIntervalMinutes >= 60 && nextValues.checkIntervalMinutes % 60 === 0
        ? 'hours'
        : 'minutes'
    );
  }, [initialValues]);

  const selectableClients = React.useMemo(() => {
    if (mode === 'edit') return clients;
    return clients.filter((client) => !client.hasSubscription);
  }, [clients, mode]);

  const filteredClients = React.useMemo(() => {
    const query = clientSearch.trim().toLowerCase();
    if (!query) return selectableClients;
    return selectableClients.filter((client) => client.name.toLowerCase().includes(query));
  }, [selectableClients, clientSearch]);

  const selectedClientName = React.useMemo(() => {
    if (!values.clientId) return '';
    return clients.find((c) => String(c.id) === values.clientId)?.name ?? '';
  }, [clients, values.clientId]);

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
    if (values.wanEnabled && !values.expiresAt) {
      nextErrors.expiresAt = 'تاريخ الانتهاء مطلوب عند تفعيل خدمة WAN.';
    }
    if (values.aiAssistantEnabled && !values.aiAssistantExpiresAt) {
      nextErrors.aiAssistantExpiresAt = 'تاريخ الانتهاء مطلوب عند تفعيل خدمة المساعد الذكي.';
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
    <form onSubmit={handleSubmit} noValidate className="space-y-8">
      {apiError && (
        <Alert variant="destructive">
          <AlertDescription>{apiError}</AlertDescription>
        </Alert>
      )}

      {/* General Information */}
      <section className="space-y-5">

        <FormField
          id="subscription-client-search"
          label="العميل"
          required={mode === 'create'}
          error={errors.clientId ?? serverErrors?.clientId}
          description={
            mode === 'create' && selectableClients.length === 0
              ? 'لا يوجد عملاء متاحون بدون اشتراك حالياً.'
              : 'يمتلك كل عميل اشتراكاً واحداً فقط.'
          }
        >
          {mode === 'edit' ? (
            <Input
              id="subscription-client-search"
              value={selectedClientName || `عميل #${values.clientId}`}
              disabled
            />
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="subscription-client-search"
                  type="search"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="ابحث عن العميل بالاسم..."
                  className="ps-9"
                  disabled={isSubmitting || selectableClients.length === 0}
                />
              </div>

              {selectableClients.length > 0 && (
                <div
                  role="listbox"
                  aria-label="قائمة العملاء المتاحين"
                  className="max-h-36 overflow-y-auto rounded-control border bg-background p-1"
                >
                  {filteredClients.length === 0 ? (
                    <p className="px-3 py-2 text-center text-xs text-muted-foreground">
                      لا توجد نتائج مطابقة للبحث.
                    </p>
                  ) : (
                    filteredClients.map((client) => {
                      const isSelected = String(client.id) === values.clientId;
                      return (
                        <button
                          key={client.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={isSubmitting}
                          onClick={() => {
                            setValues((prev) => ({ ...prev, clientId: String(client.id) }));
                            if (errors.clientId) {
                              setErrors((prev) => ({ ...prev, clientId: undefined }));
                            }
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-sm px-3 py-2 text-start text-sm transition-colors',
                            isSelected
                              ? 'bg-primary-subtle font-medium text-primary-subtle-foreground'
                              : 'text-foreground hover:bg-muted/60'
                          )}
                        >
                          <span>{client.name}</span>
                          {isSelected && <Check className="h-4 w-4 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
        </FormField>

        <div className={cn('grid gap-4', mode === 'create' && 'sm:grid-cols-2')}>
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
            <div className="flex flex-nowrap items-center gap-2">
              <Input
                id="subscription-activation-code"
                dir="ltr"
                className="min-w-0 flex-1 text-end font-mono"
                value={values.activationCode}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, activationCode: e.target.value }));
                  if (errors.activationCode) {
                    setErrors((prev) => ({ ...prev, activationCode: undefined }));
                  }
                }}
                placeholder="ACT-XXXX-XXXX-XXXX"
                disabled={isSubmitting}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 shrink-0 px-3"
                disabled={isSubmitting}
                onClick={() => {
                  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
                  const bytes = new Uint8Array(12);
                  crypto.getRandomValues(bytes);
                  const part = (offset: number) =>
                    Array.from(bytes.slice(offset, offset + 4))
                      .map((b) => chars[b % chars.length])
                      .join('');
                  const generated = `ACT-${part(0)}-${part(4)}-${part(8)}`;
                  setValues((prev) => ({ ...prev, activationCode: generated }));
                  if (errors.activationCode) {
                    setErrors((prev) => ({ ...prev, activationCode: undefined }));
                  }
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>توليد كود</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10 shrink-0"
                disabled={isSubmitting || !values.activationCode.trim()}
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(values.activationCode.trim());
                  }
                }}
                aria-label="نسخ كود التفعيل"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </FormField>
        </div>

        <FormField
          id="subscription-activation-expiry"
          label="صلاحية كود التفعيل المؤقت"
          description="تُطبَّق قبل أول ربط للجهاز فقط؛ بعد نجاح الربط يصبح الاشتراك دائماً."
          error={serverErrors?.activationExpiresAt}
        >
          <Select
            value={values.activationExpiryMinutes || (mode === 'create' ? '15' : 'keep')}
            onValueChange={(value) =>
              setValues((prev) => ({ ...prev, activationExpiryMinutes: value }))
            }
            disabled={isSubmitting}
          >
            <SelectTrigger id="subscription-activation-expiry">
              <SelectValue placeholder="الإبقاء على الحالة الحالية" />
            </SelectTrigger>
            <SelectContent>
              {mode === 'edit' ? (
                <SelectItem value="keep">الإبقاء على الصلاحية الحالية</SelectItem>
              ) : null}
              <SelectItem value="10">10 دقائق</SelectItem>
              <SelectItem value="15">15 دقيقة (موصى به)</SelectItem>
              <SelectItem value="30">30 دقيقة</SelectItem>
              <SelectItem value="60">ساعة واحدة</SelectItem>
              <SelectItem value="clear">بدون انتهاء مؤقت (دائم)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-3">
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
              placeholder="اختياري"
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

          <FormField id="subscription-starts-at" label="تاريخ البداية" error={serverErrors?.startsAt}>
            <DatePicker
              id="subscription-starts-at"
              aria-label="تاريخ البداية"
              value={values.startsAt}
              onChange={(nextValue) => setValues((prev) => ({ ...prev, startsAt: nextValue }))}
              disabled={isSubmitting}
            />
          </FormField>
        </div>
      </section>

      {/* Independent Services — side-by-side on wide screens in create mode */}
      <div className={cn('grid gap-8 border-t border-border pt-7', mode === 'create' && 'lg:grid-cols-2 lg:gap-12')}>
      {/* LAN Service */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-start">
              <span
                dir="ltr"
                className="inline-block font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-info"
              >
                LAN SERVICE
              </span>
            </p>
            <Label htmlFor="subscription-lan-enabled" className="text-base font-semibold">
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
      <section className={cn('space-y-5', mode === 'create' ? 'border-t border-border pt-7 lg:border-s lg:border-t-0 lg:ps-10 lg:pt-0' : 'border-t border-border pt-7')}>
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-start">
              <span
                dir="ltr"
                className="inline-block font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-primary"
              >
                WAN SERVICE
              </span>
            </p>
            <Label htmlFor="subscription-wan-enabled" className="text-base font-semibold">
              خدمة الربط الخارجي (WAN)
            </Label>
            <p className="text-xs text-muted-foreground">
              تفعيل أو إيقاف الوصول السحابي عبر الإنترنت بشكل مستقل.
            </p>
          </div>
          <Switch
            id="subscription-wan-enabled"
            checked={values.wanEnabled}
            onCheckedChange={(checked) => {
              setValues((prev) => ({ ...prev, wanEnabled: checked }));
              if (!checked && errors.expiresAt) {
                setErrors((prev) => ({ ...prev, expiresAt: undefined }));
              }
            }}
            disabled={isSubmitting}
          />
        </div>

        <div className={cn('grid gap-4', mode === 'create' && 'sm:grid-cols-2')}>
          <FormField
            id="subscription-expires-at"
            label="تاريخ الانتهاء (لخدمة WAN)"
            required={values.wanEnabled}
            error={errors.expiresAt ?? serverErrors?.expiresAt}
            description={
              !values.wanEnabled ? 'يُطلب تاريخ الانتهاء فقط عند تفعيل خدمة WAN.' : undefined
            }
          >
            <DatePicker
              id="subscription-expires-at"
              aria-label="تاريخ الانتهاء"
              value={values.expiresAt}
              onChange={(nextValue) => {
                setValues((prev) => ({ ...prev, expiresAt: nextValue }));
                if (errors.expiresAt) setErrors((prev) => ({ ...prev, expiresAt: undefined }));
              }}
              disabled={isSubmitting || !values.wanEnabled}
            />
          </FormField>

          <FormField
            id="subscription-check-interval"
            label={intervalUnit === 'hours' ? 'مدة الفحص الدوري (بالساعات)' : 'مدة الفحص الدوري (بالدقائق)'}
            error={errors.checkIntervalMinutes ?? serverErrors?.checkIntervalMinutes}
            description={
              intervalUnit === 'hours'
                ? `تُحفظ كـ ${values.checkIntervalMinutes} دقيقة`
                : undefined
            }
          >
            <div className="flex gap-2">
              <Input
                id="subscription-check-interval"
                type="number"
                min={1}
                dir="ltr"
                className="flex-1 text-end"
                value={
                  intervalUnit === 'hours'
                    ? Math.max(1, Math.round(values.checkIntervalMinutes / 60))
                    : values.checkIntervalMinutes
                }
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  const numeric = Number.isNaN(parsed) ? 1 : Math.trunc(parsed);
                  const minutesValue = intervalUnit === 'hours' ? numeric * 60 : numeric;
                  setValues((prev) => ({
                    ...prev,
                    checkIntervalMinutes: minutesValue,
                  }));
                  if (errors.checkIntervalMinutes) {
                    setErrors((prev) => ({ ...prev, checkIntervalMinutes: undefined }));
                  }
                }}
                disabled={isSubmitting}
              />
              <Select
                value={intervalUnit}
                onValueChange={(nextUnit) => {
                  const unit = nextUnit as 'minutes' | 'hours';
                  if (unit === intervalUnit) return;
                  if (unit === 'hours') {
                    const hours = Math.max(1, Math.round(values.checkIntervalMinutes / 60));
                    setValues((prev) => ({ ...prev, checkIntervalMinutes: hours * 60 }));
                  }
                  setIntervalUnit(unit);
                }}
                disabled={isSubmitting}
              >
                <SelectTrigger aria-label="وحدة مدة الفحص" className="w-28 shrink-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="minutes">دقيقة</SelectItem>
                  <SelectItem value="hours">ساعة</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </FormField>
        </div>
      </section>
      </div>

      {/* AI Assistant Service — independent expiration date, works offline on localhost/LAN */}
      <section className="space-y-5 border-t border-border pt-7">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-start">
              <span
                dir="ltr"
                className="inline-block font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-success"
              >
                AI ASSISTANT
              </span>
            </p>
            <Label htmlFor="subscription-ai-enabled" className="text-base font-semibold">
              خدمة المساعد الذكي (AI Assistant)
            </Label>
            <p className="text-xs text-muted-foreground">
              مدة اشتراك مستقلة عن خدمة WAN، وتعمل محلياً دون إنترنت حتى تاريخ الانتهاء المحدد.
            </p>
          </div>
          <Switch
            id="subscription-ai-enabled"
            checked={values.aiAssistantEnabled}
            onCheckedChange={(checked) => {
              setValues((prev) => ({ ...prev, aiAssistantEnabled: checked }));
              if (!checked && errors.aiAssistantExpiresAt) {
                setErrors((prev) => ({ ...prev, aiAssistantExpiresAt: undefined }));
              }
            }}
            disabled={isSubmitting}
          />
        </div>

        <FormField
          id="subscription-ai-expires-at"
          label="تاريخ انتهاء المساعد الذكي"
          required={values.aiAssistantEnabled}
          error={errors.aiAssistantExpiresAt ?? serverErrors?.aiAssistantExpiresAt}
          description={
            !values.aiAssistantEnabled
              ? 'يُطلب تاريخ الانتهاء فقط عند تفعيل خدمة المساعد الذكي.'
              : 'مستقل تماماً عن تاريخ انتهاء خدمة WAN.'
          }
        >
          <DatePicker
            id="subscription-ai-expires-at"
            aria-label="تاريخ انتهاء المساعد الذكي"
            value={values.aiAssistantExpiresAt}
            onChange={(nextValue) => {
              setValues((prev) => ({ ...prev, aiAssistantExpiresAt: nextValue }));
              if (errors.aiAssistantExpiresAt) {
                setErrors((prev) => ({ ...prev, aiAssistantExpiresAt: undefined }));
              }
            }}
            disabled={isSubmitting || !values.aiAssistantEnabled}
          />
        </FormField>
      </section>

      <div
        className={
          onCancel
            ? 'grid grid-cols-12 gap-3 border-t border-border pt-6'
            : 'grid grid-cols-1 border-t border-border pt-6'
        }
      >
        <Button
          type="submit"
          size="lg"
          isLoading={isSubmitting}
          className={
            onCancel
              ? 'col-span-8 h-12 w-full text-sm font-semibold tracking-[0.02em]'
              : 'h-12 w-full text-sm font-semibold tracking-[0.02em]'
          }
        >
          {submitLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
            className="col-span-4 h-12 w-full border-primary-border text-sm text-muted-foreground hover:border-primary hover:bg-primary-subtle/40 hover:text-foreground"
          >
            إلغاء
          </Button>
        )}
      </div>
    </form>
  );
}
