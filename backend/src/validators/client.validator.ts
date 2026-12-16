import { ClientStatus } from '@prisma/client';

export interface CreateClientData {
  name: string;
  phone?: string | null;
  email?: string | null;
  status?: ClientStatus;
  notes?: string | null;
}

export interface UpdateClientData {
  name?: string;
  phone?: string | null;
  email?: string | null;
  status?: ClientStatus;
  notes?: string | null;
}

export type ValidationResult<T> =
  | { valid: true; data: T }
  | { valid: false; message: string; errors: Record<string, string> };

const DB_MANAGED_FIELDS = new Set(['id', 'createdAt', 'updatedAt', 'created_at', 'updated_at']);
const VALID_STATUSES = new Set<string>(Object.values(ClientStatus));
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeOptionalString(
  raw: unknown,
  field: string,
  maxLength: number | null,
  errors: Record<string, string>
): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== 'string') {
    errors[field] = `${field} must be a string or null`;
    return undefined;
  }

  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (maxLength !== null && trimmed.length > maxLength) {
    errors[field] = `${field} must not exceed ${maxLength} characters`;
    return undefined;
  }

  return trimmed;
}

export function parseClientId(rawId: unknown): number | null {
  if (typeof rawId !== 'string' || !/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

function checkProtectedFields(
  body: Record<string, unknown>,
  errors: Record<string, string>
): void {
  for (const key of Object.keys(body)) {
    if (DB_MANAGED_FIELDS.has(key)) {
      errors[key] = `${key} is managed by the database and cannot be provided`;
    }
  }
}

export function validateCreateClientInput(body: unknown): ValidationResult<CreateClientData> {
  if (!isPlainObject(body)) {
    return {
      valid: false,
      message: 'Request body must be a JSON object',
      errors: { body: 'Invalid JSON object' },
    };
  }

  const errors: Record<string, string> = {};
  checkProtectedFields(body, errors);

  let name = '';
  if (typeof body.name !== 'string' || !body.name.trim()) {
    errors.name = 'name is required and must be a non-empty string';
  } else {
    const trimmedName = body.name.trim();
    if (trimmedName.length > 191) {
      errors.name = 'name must not exceed 191 characters';
    } else {
      name = trimmedName;
    }
  }

  const phone = normalizeOptionalString(body.phone, 'phone', 50, errors);
  const email = normalizeOptionalString(body.email, 'email', 191, errors);
  if (email && !EMAIL_REGEX.test(email)) {
    errors.email = 'email format is invalid';
  }

  let status: ClientStatus | undefined;
  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !VALID_STATUSES.has(body.status)) {
      errors.status = `status must be one of: ${Array.from(VALID_STATUSES).join(', ')}`;
    } else {
      status = body.status as ClientStatus;
    }
  }

  const notes = normalizeOptionalString(body.notes, 'notes', null, errors);

  if (Object.keys(errors).length > 0) {
    return { valid: false, message: 'Validation failed', errors };
  }

  return {
    valid: true,
    data: {
      name,
      ...(phone !== undefined ? { phone } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
  };
}

export function validateUpdateClientInput(body: unknown): ValidationResult<UpdateClientData> {
  if (!isPlainObject(body)) {
    return {
      valid: false,
      message: 'Request body must be a JSON object',
      errors: { body: 'Invalid JSON object' },
    };
  }

  const errors: Record<string, string> = {};
  checkProtectedFields(body, errors);

  const data: UpdateClientData = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      errors.name = 'name must be a non-empty string';
    } else {
      const trimmedName = body.name.trim();
      if (trimmedName.length > 191) {
        errors.name = 'name must not exceed 191 characters';
      } else {
        data.name = trimmedName;
      }
    }
  }

  const phone = normalizeOptionalString(body.phone, 'phone', 50, errors);
  if (phone !== undefined) data.phone = phone;

  const email = normalizeOptionalString(body.email, 'email', 191, errors);
  if (email !== undefined) {
    if (email && !EMAIL_REGEX.test(email)) {
      errors.email = 'email format is invalid';
    } else {
      data.email = email;
    }
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !VALID_STATUSES.has(body.status)) {
      errors.status = `status must be one of: ${Array.from(VALID_STATUSES).join(', ')}`;
    } else {
      data.status = body.status as ClientStatus;
    }
  }

  const notes = normalizeOptionalString(body.notes, 'notes', null, errors);
  if (notes !== undefined) data.notes = notes;

  if (Object.keys(errors).length === 0 && Object.keys(data).length === 0) {
    errors.body = 'At least one updatable field (name, phone, email, status, notes) is required';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, message: 'Validation failed', errors };
  }

  return { valid: true, data };
}
