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
  activationExpiresAt?: string | null;
  deviceId: string | null;
  status: SubscriptionStatus;
  startsAt?: string;
  expiresAt: string | null;
  lanEnabled: boolean;
  maxLanDevices: number;
  wanEnabled: boolean;
  checkIntervalMinutes: number;
  aiAssistantEnabled: boolean;
  aiAssistantExpiresAt: string | null;
}

export type UpdateSubscriptionPayload = Partial<CreateSubscriptionPayload> & {
  bindingStatus?: BindingStatus;
};

export interface ManualKillSwitchResponse {
  commandId: number;
  subscriptionId: number;
  clientId: number;
  subscriptionStatus?: SubscriptionStatus;
  commandType: 'kill_switch';
  status: 'pending' | 'delivered' | 'executed' | 'failed';
  payload: Record<string, unknown>;
  createdAt: string;
}

function toIsoDate(dateInput: string): string {
  return new Date(dateInput).toISOString();
}

function toActivationExpiresAt(expiryMinutes?: string): string | null | undefined {
  if (!expiryMinutes || expiryMinutes === 'keep') return undefined;
  if (expiryMinutes === 'clear') return null;
  const minutes = Number(expiryMinutes);
  if (!Number.isFinite(minutes) || minutes <= 0) return undefined;
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

function toPayload(values: SubscriptionFormValues): CreateSubscriptionPayload {
  const activationExpiresAt = toActivationExpiresAt(values.activationExpiryMinutes);
  return {
    domain: values.domain.trim(),
    activationCode: values.activationCode.trim(),
    ...(activationExpiresAt !== undefined ? { activationExpiresAt } : {}),
    deviceId: values.deviceId.trim() || null,
    status: values.status,
    ...(values.startsAt ? { startsAt: toIsoDate(values.startsAt) } : {}),
    expiresAt: values.expiresAt ? toIsoDate(values.expiresAt) : null,
    lanEnabled: values.lanEnabled,
    maxLanDevices: values.maxLanDevices,
    wanEnabled: values.wanEnabled,
    checkIntervalMinutes: values.checkIntervalMinutes,
    aiAssistantEnabled: values.aiAssistantEnabled,
    aiAssistantExpiresAt: values.aiAssistantExpiresAt
      ? toIsoDate(values.aiAssistantExpiresAt)
      : null,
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

  patch(clientId: number, payload: UpdateSubscriptionPayload): Promise<Subscription> {
    return apiRequest<Subscription>(`/api/clients/${clientId}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  triggerKillSwitch(clientId: number, reason?: string): Promise<ManualKillSwitchResponse> {
    return apiRequest<ManualKillSwitchResponse>(
      `/api/clients/${clientId}/subscription/kill-switch`,
      {
        method: 'POST',
        body: JSON.stringify(reason ? { reason } : {}),
      }
    );
  },
};
