import { ApiError, apiRequest } from '@/lib/api';
import type {
  BindingStatus,
  Subscription,
  SubscriptionFormValues,
  SubscriptionStatus,
} from '@/types/subscription';

export interface CreateSubscriptionPayload {
  domain: string;
  activationCode: string;
  deviceId: string | null;
  status: SubscriptionStatus;
  startsAt?: string;
  expiresAt: string | null;
  lanEnabled: boolean;
  maxLanDevices: number;
  wanEnabled: boolean;
  checkIntervalMinutes: number;
}

export type UpdateSubscriptionPayload = Partial<CreateSubscriptionPayload> & {
  bindingStatus?: BindingStatus;
};

function toIsoDate(dateInput: string): string {
  return new Date(dateInput).toISOString();
}

function toPayload(values: SubscriptionFormValues): CreateSubscriptionPayload {
  return {
    domain: values.domain.trim(),
    activationCode: values.activationCode.trim(),
    deviceId: values.deviceId.trim() || null,
    status: values.status,
    ...(values.startsAt ? { startsAt: toIsoDate(values.startsAt) } : {}),
    expiresAt: values.expiresAt ? toIsoDate(values.expiresAt) : null,
    lanEnabled: values.lanEnabled,
    maxLanDevices: values.maxLanDevices,
    wanEnabled: values.wanEnabled,
    checkIntervalMinutes: values.checkIntervalMinutes,
  };
}

export const subscriptionsApi = {
  getByClientId(clientId: number): Promise<Subscription> {
    return apiRequest<Subscription>(`/api/clients/${clientId}/subscription`);
  },

  async findByClientId(clientId: number): Promise<Subscription | null> {
    try {
      return await subscriptionsApi.getByClientId(clientId);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  },

  create(clientId: number, values: SubscriptionFormValues): Promise<Subscription> {
    return apiRequest<Subscription>(`/api/clients/${clientId}/subscription`, {
      method: 'POST',
      body: JSON.stringify(toPayload(values)),
    });
  },

  update(clientId: number, values: SubscriptionFormValues): Promise<Subscription> {
    const payload: UpdateSubscriptionPayload = toPayload(values);
    return apiRequest<Subscription>(`/api/clients/${clientId}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
