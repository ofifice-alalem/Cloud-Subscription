import * as React from 'react';
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/forms';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { ClientFormValues, ClientStatus } from '@/types/client';

export interface ClientFormProps {
  initialValues?: Partial<ClientFormValues>;
  submitLabel?: string;
  isSubmitting?: boolean;
  serverErrors?: Record<string, string>;
  apiError?: string | null;
  onSubmit: (values: ClientFormValues) => void | Promise<void>;
  onCancel?: () => void;
}

interface FormErrors {
  name?: string;
  phone?: string;
  email?: string;
  status?: string;
  notes?: string;
}

const defaultValues: ClientFormValues = {
  name: '',
  phone: '',
  email: '',
  status: 'active',
  notes: '',
};

export function ClientForm({
  initialValues,
  submitLabel = 'حفظ',
  isSubmitting = false,
  serverErrors,
  apiError,
  onSubmit,
  onCancel,
}: ClientFormProps) {
  const [values, setValues] = React.useState<ClientFormValues>({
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

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!values.name.trim()) {
      nextErrors.name = 'اسم العميل مطلوب.';
    }

    if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      nextErrors.email = 'صيغة البريد الإلكتروني غير صحيحة.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;

    await onSubmit({
      name: values.name.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      status: values.status,
      notes: values.notes.trim(),
    });
  };

  const nameError = errors.name ?? serverErrors?.name;
  const phoneError = errors.phone ?? serverErrors?.phone;
  const emailError = errors.email ?? serverErrors?.email;
  const statusError = errors.status ?? serverErrors?.status;
  const notesError = errors.notes ?? serverErrors?.notes;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {apiError && (
        <Alert variant="destructive">
          <AlertDescription>{apiError}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Input
          id="client-name"
          aria-label="اسم العميل"
          value={values.name}
          onChange={(e) => {
            setValues((prev) => ({ ...prev, name: e.target.value }));
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          placeholder="اسم العميل أو المحل *"
          disabled={isSubmitting}
        />
        {nameError && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {nameError}
          </p>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Input
            id="client-phone"
            type="tel"
            dir="ltr"
            aria-label="رقم الهاتف"
            className="text-end font-mono text-xs tabular-nums"
            value={values.phone}
            onChange={(e) => setValues((prev) => ({ ...prev, phone: e.target.value }))}
            placeholder="رقم الهاتف (0910000000)"
            disabled={isSubmitting}
          />
          {phoneError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {phoneError}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Input
            id="client-email"
            type="email"
            dir="ltr"
            aria-label="البريد الإلكتروني"
            className="text-end font-mono text-xs"
            value={values.email}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, email: e.target.value }));
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            placeholder="البريد الإلكتروني (client@example.com)"
            disabled={isSubmitting}
          />
          {emailError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {emailError}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Select
          value={values.status}
          onValueChange={(value) => setValues((prev) => ({ ...prev, status: value as ClientStatus }))}
          disabled={isSubmitting}
        >
          <SelectTrigger id="client-status" aria-label="الحالة">
            <SelectValue placeholder="الحالة *" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">نشط</SelectItem>
            <SelectItem value="suspended">موقوف</SelectItem>
          </SelectContent>
        </Select>
        {statusError && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {statusError}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Textarea
          id="client-notes"
          aria-label="ملاحظات"
          rows={3}
          value={values.notes}
          onChange={(e) => setValues((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="ملاحظات إدارية حول العميل (اختياري)"
          disabled={isSubmitting}
        />
        {notesError && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {notesError}
          </p>
        )}
      </div>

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
