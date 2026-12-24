import { BindingStatus, SubscriptionStatus } from '@prisma/client';
import type { ValidationResult } from './client.validator';

export interface CreateSubscriptionInput {
  subscription: {
    domain: string;
    activationCode: string;
    activationExpiresAt?: Date | null;
    deviceId?: string | null;
    bindingStatus?: BindingStatus;
    status?: SubscriptionStatus;
    startsAt?: Date;
    expiresAt?: Date | null;
  };
  package: {
    name: string;
    lanEnabled: boolean;
    maxLanDevices: number;
    wanEnabled: boolean;
    checkIntervalMinutes: number;
    aiAssistantEnabled: boolean;
    aiAssistantExpiresAt: Date | null;
    isActive: boolean;
  };
}

export interface UpdateSubscriptionInput {
  subscription: {
    domain?: string;
    activationCode?: string;
    activationExpiresAt?: Date | null;
    deviceId?: string | null;
    bindingStatus?: BindingStatus;
    status?: SubscriptionStatus;
    startsAt?: Date;
    expiresAt?: Date | null;
  };
  package: {
    name?: string;
    lanEnabled?: boolean;
    maxLanDevices?: number;
    wanEnabled?: boolean;
    checkIntervalMinutes?: number;
    aiAssistantEnabled?: boolean;
    aiAssistantExpiresAt?: Date | null;
    isActive?: boolean;
  };
}

const PROTECTED_FIELDS = new Set([
  'id',
  'clientId',
  'client_id',
  'packageId',
  'package_id',
  'lastVerifiedAt',
  'last_verified_at',
  'createdAt',
  'created_at',
  'updatedAt',
  'updated_at',
]);

const VALID_SUBSCRIPTION_STATUSES = new Set<string>(Object.values(SubscriptionStatus));
const VALID_BINDING_STATUSES = new Set<string>(Object.values(BindingStatus));

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkProtectedFields(
  body: Record<string, unknown>,
  errors: Record<string, string>
): void {
  for (const key of Object.keys(body)) {
    if (PROTECTED_FIELDS.has(key)) {
      errors[key] = `${key} is managed by the system and cannot be provided`;
    }
  }
}

function parseRequiredString(
  raw: unknown,
  field: string,
  maxLength: number,
  errors: Record<string, string>
): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    errors[field] = `${field} is required and must be a non-empty string`;
    return '';
  }
  const trimmed = raw.trim();
  if (trimmed.length > maxLength) {
    errors[field] = `${field} must not exceed ${maxLength} characters`;
    return '';
  }
  return trimmed;
}

function parseOptionalNullableString(
  raw: unknown,
  field: string,
  maxLength: number,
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
  if (trimmed.length > maxLength) {
    errors[field] = `${field} must not exceed ${maxLength} characters`;
    return undefined;
  }
  return trimmed;
}

function parseDateValue(
  raw: unknown,
  field: string,
  required: boolean,
  errors: Record<string, string>,
  allowNull = false
): Date | null | undefined {
  if (raw === undefined) {
    if (required) errors[field] = `${field} is required`;
    return undefined;
  }
  if (raw === null) {
    if (allowNull && !required) return null;
    errors[field] = `${field} must be a valid ISO date string`;
    return undefined;
  }
  if (typeof raw !== 'string' || !raw.trim()) {
    if (allowNull && !required && typeof raw === 'string') return null;
    errors[field] = `${field} must be a valid ISO date string`;
    return undefined;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    errors[field] = `${field} must be a valid ISO date string`;
    return undefined;
  }
  return parsed;
}

function parseBooleanValue(
  raw: unknown,
  field: string,
  errors: Record<string, string>
): boolean | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'boolean') {
    errors[field] = `${field} must be a boolean`;
    return undefined;
  }
  return raw;
}

function parseNonNegativeInt(
  raw: unknown,
  field: string,
  minValue: number,
  errors: Record<string, string>
): number | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < minValue) {
    errors[field] = `${field} must be an integer >= ${minValue}`;
    return undefined;
  }
  return raw;
}

export function validateCreateSubscriptionInput(
  body: unknown
): ValidationResult<CreateSubscriptionInput> {
  if (!isPlainObject(body)) {
    return {
      valid: false,
      message: 'Request body must be a JSON object',
      errors: { body: 'Invalid JSON object' },
    };
  }

  const errors: Record<string, string> = {};
  checkProtectedFields(body, errors);

  const domain = parseRequiredString(body.domain, 'domain', 255, errors);
  const activationCode = parseRequiredString(body.activationCode, 'activationCode', 128, errors);
  const activationExpiresAt = parseDateValue(
    body.activationExpiresAt,
    'activationExpiresAt',
    false,
    errors,
    true
  );
  const deviceId = parseOptionalNullableString(body.deviceId, 'deviceId', 191, errors);
  const startsAt = parseDateValue(body.startsAt, 'startsAt', false, errors) ?? undefined;
  const wanEnabled = parseBooleanValue(body.wanEnabled, 'wanEnabled', errors) ?? false;
  const expiresAt = parseDateValue(body.expiresAt, 'expiresAt', wanEnabled, errors, !wanEnabled);

  let status: SubscriptionStatus | undefined;
  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !VALID_SUBSCRIPTION_STATUSES.has(body.status)) {
      errors.status = `status must be one of: ${Array.from(VALID_SUBSCRIPTION_STATUSES).join(', ')}`;
    } else {
      status = body.status as SubscriptionStatus;
    }
  }

  let bindingStatus: BindingStatus | undefined;
  if (body.bindingStatus !== undefined) {
    if (typeof body.bindingStatus !== 'string' || !VALID_BINDING_STATUSES.has(body.bindingStatus)) {
      errors.bindingStatus = `bindingStatus must be one of: ${Array.from(VALID_BINDING_STATUSES).join(', ')}`;
    } else {
      bindingStatus = body.bindingStatus as BindingStatus;
    }
  }

  const packageName =
    body.packageName !== undefined
      ? parseRequiredString(body.packageName, 'packageName', 191, errors)
      : 'اشتراك العميل';

  const lanEnabled = parseBooleanValue(body.lanEnabled, 'lanEnabled', errors) ?? true;
  const maxLanDevices = parseNonNegativeInt(body.maxLanDevices, 'maxLanDevices', 0, errors) ?? 0;
  const checkIntervalMinutes =
    parseNonNegativeInt(body.checkIntervalMinutes, 'checkIntervalMinutes', 1, errors) ?? 60;
  const aiAssistantEnabled =
    parseBooleanValue(body.aiAssistantEnabled, 'aiAssistantEnabled', errors) ?? false;
  const aiAssistantExpiresAt =
    parseDateValue(
      body.aiAssistantExpiresAt,
      'aiAssistantExpiresAt',
      aiAssistantEnabled,
      errors,
      !aiAssistantEnabled
    ) ?? null;
  const isActive = parseBooleanValue(body.isActive, 'isActive', errors) ?? true;

  if (Object.keys(errors).length > 0) {
    return { valid: false, message: 'Validation failed', errors };
  }

  return {
    valid: true,
    data: {
      subscription: {
        domain,
        activationCode,
        ...(activationExpiresAt !== undefined ? { activationExpiresAt } : {}),
        ...(deviceId !== undefined ? { deviceId } : {}),
        ...(bindingStatus !== undefined ? { bindingStatus } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(startsAt !== undefined ? { startsAt } : {}),
        ...(expiresAt !== undefined ? { expiresAt } : {}),
      },
      package: {
        name: packageName,
        lanEnabled,
        maxLanDevices,
        wanEnabled,
        checkIntervalMinutes,
        aiAssistantEnabled,
        aiAssistantExpiresAt,
        isActive,
      },
    },
  };
}

export function validateUpdateSubscriptionInput(
  body: unknown
): ValidationResult<UpdateSubscriptionInput> {
  if (!isPlainObject(body)) {
    return {
      valid: false,
      message: 'Request body must be a JSON object',
      errors: { body: 'Invalid JSON object' },
    };
  }

  const errors: Record<string, string> = {};
  checkProtectedFields(body, errors);

  const subscriptionData: UpdateSubscriptionInput['subscription'] = {};
  const packageData: UpdateSubscriptionInput['package'] = {};

  if (body.domain !== undefined) {
    subscriptionData.domain = parseRequiredString(body.domain, 'domain', 255, errors);
  }
  if (body.activationCode !== undefined) {
    subscriptionData.activationCode = parseRequiredString(
      body.activationCode,
      'activationCode',
      128,
      errors
    );
  }

  const activationExpiresAt = parseDateValue(
    body.activationExpiresAt,
    'activationExpiresAt',
    false,
    errors,
    true
  );
  if (activationExpiresAt !== undefined) {
    subscriptionData.activationExpiresAt = activationExpiresAt;
  }

  const deviceId = parseOptionalNullableString(body.deviceId, 'deviceId', 191, errors);
  if (deviceId !== undefined) subscriptionData.deviceId = deviceId;

  const startsAt = parseDateValue(body.startsAt, 'startsAt', false, errors);
  if (startsAt !== undefined && startsAt !== null) subscriptionData.startsAt = startsAt;

  const expiresAt = parseDateValue(body.expiresAt, 'expiresAt', false, errors, true);
  if (expiresAt !== undefined) subscriptionData.expiresAt = expiresAt;

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !VALID_SUBSCRIPTION_STATUSES.has(body.status)) {
      errors.status = `status must be one of: ${Array.from(VALID_SUBSCRIPTION_STATUSES).join(', ')}`;
    } else {
      subscriptionData.status = body.status as SubscriptionStatus;
    }
  }

  if (body.bindingStatus !== undefined) {
    if (typeof body.bindingStatus !== 'string' || !VALID_BINDING_STATUSES.has(body.bindingStatus)) {
      errors.bindingStatus = `bindingStatus must be one of: ${Array.from(VALID_BINDING_STATUSES).join(', ')}`;
    } else {
      subscriptionData.bindingStatus = body.bindingStatus as BindingStatus;
    }
  }

  if (body.packageName !== undefined) {
    packageData.name = parseRequiredString(body.packageName, 'packageName', 191, errors);
  }

  const lanEnabled = parseBooleanValue(body.lanEnabled, 'lanEnabled', errors);
  if (lanEnabled !== undefined) packageData.lanEnabled = lanEnabled;

  const maxLanDevices = parseNonNegativeInt(body.maxLanDevices, 'maxLanDevices', 0, errors);
  if (maxLanDevices !== undefined) packageData.maxLanDevices = maxLanDevices;

  const wanEnabled = parseBooleanValue(body.wanEnabled, 'wanEnabled', errors);
  if (wanEnabled !== undefined) packageData.wanEnabled = wanEnabled;

  const checkIntervalMinutes = parseNonNegativeInt(
    body.checkIntervalMinutes,
    'checkIntervalMinutes',
    1,
    errors
  );
  if (checkIntervalMinutes !== undefined) packageData.checkIntervalMinutes = checkIntervalMinutes;

  const aiAssistantEnabled = parseBooleanValue(
    body.aiAssistantEnabled,
    'aiAssistantEnabled',
    errors
  );
  if (aiAssistantEnabled !== undefined) packageData.aiAssistantEnabled = aiAssistantEnabled;

  const aiAssistantExpiresAt = parseDateValue(
    body.aiAssistantExpiresAt,
    'aiAssistantExpiresAt',
    false,
    errors,
    true
  );
  if (aiAssistantExpiresAt !== undefined) {
    packageData.aiAssistantExpiresAt = aiAssistantExpiresAt;
  }

  const isActive = parseBooleanValue(body.isActive, 'isActive', errors);
  if (isActive !== undefined) packageData.isActive = isActive;

  const hasUpdates =
    Object.keys(subscriptionData).length > 0 || Object.keys(packageData).length > 0;

  if (Object.keys(errors).length === 0 && !hasUpdates) {
    errors.body = 'At least one updatable subscription or service field is required';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, message: 'Validation failed', errors };
  }

  return {
    valid: true,
    data: {
      subscription: subscriptionData,
      package: packageData,
    },
  };
}
