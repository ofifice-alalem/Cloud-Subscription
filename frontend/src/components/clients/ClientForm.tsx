import * as React from 'react';
import {
  FormField,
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
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {apiError && (
        <Alert variant="destructive">
          <AlertDescription>{apiError}</AlertDescription>
        </Alert>
      )}

      <FormField id="client-name" label="اسم العميل" required error={nameError}>
        <Input
          id="client-name"
          value={values.name}
          onChange={(e) => {
            setValues((prev) => ({ ...prev, name: e.target.value }));
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          placeholder="أدخل اسم العميل أو المحل"
          disabled={isSubmitting}
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="client-phone" label="رقم الهاتف" error={phoneError}>
          <Input
            id="client-phone"
            type="tel"
            dir="ltr"
            className="text-end"
            value={values.phone}
            onChange={(e) => setValues((prev) => ({ ...prev, phone: e.target.value }))}
            placeholder="0910000000"
            disabled={isSubmitting}
          />
        </FormField>

        <FormField id="client-email" label="البريد الإلكتروني" error={emailError}>
          <Input
            id="client-email"
            type="email"
            dir="ltr"
            className="text-end"
            value={values.email}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, email: e.target.value }));
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            placeholder="client@example.com"
            disabled={isSubmitting}
          />
        </FormField>
      </div>

      <FormField id="client-status" label="الحالة" required error={statusError}>
        <Select
          value={values.status}
          onValueChange={(value) => setValues((prev) => ({ ...prev, status: value as ClientStatus }))}
          disabled={isSubmitting}
        >
          <SelectTrigger id="client-status">
            <SelectValue placeholder="اختر الحالة" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">نشط</SelectItem>
            <SelectItem value="suspended">موقوف</SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <FormField id="client-notes" label="ملاحظات" error={notesError}>
        <Textarea
          id="client-notes"
          rows={3}
          value={values.notes}
          onChange={(e) => setValues((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="ملاحظات إدارية حول العميل (اختياري)"
          disabled={isSubmitting}
        />
      </FormField>

      <div
        className={
          onCancel
            ? 'grid grid-cols-2 gap-3 border-t border-border pt-4'
            : 'grid grid-cols-1 border-t border-border pt-4'
        }
      >
        <Button type="submit" isLoading={isSubmitting} className="w-full">
          {submitLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-full"
          >
            إلغاء
          </Button>
        )}
      </div>
    </form>
  );
}
