import { apiRequest } from '@/lib/api';
import type {
  ActivationRequestRecord,
  IssueActivationCodePayload,
} from '@/types/activation-request';

export interface LocalSubmitActivationPayload {
  deviceId: string;
  phone: string;
  clientName?: string;
}

export interface LocalActivationStatusResponse {
  id: number;
  status: ActivationRequestRecord['status'];
  domain: string | null;
  pairingCode: string | null;
  expiresAt: string | null;
  clientId: number | null;
  subscriptionId: number | null;
}

export interface LocalConfirmActivationResponse {
  clientId: number;
  clientName: string;
  subscriptionId: number;
  domain: string;
  activationCode: string;
  deviceId: string;
  bindingStatus: 'bound';
}

export const activationRequestsApi = {
  list(): Promise<ActivationRequestRecord[]> {
    return apiRequest<ActivationRequestRecord[]>('/api/activation-requests');
  },

  issueCode(id: number, payload: IssueActivationCodePayload): Promise<ActivationRequestRecord> {
    return apiRequest<ActivationRequestRecord>(`/api/activation-requests/${id}/issue-code`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  reject(id: number): Promise<{ id: number; status: string }> {
    return apiRequest<{ id: number; status: string }>(`/api/activation-requests/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  submitFromLocal(payload: LocalSubmitActivationPayload): Promise<ActivationRequestRecord> {
    return apiRequest<ActivationRequestRecord>('/api/local/activation-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getLocalStatus(id: number, deviceId: string): Promise<LocalActivationStatusResponse> {
    const qs = new URLSearchParams({ deviceId }).toString();
    return apiRequest<LocalActivationStatusResponse>(
      `/api/local/activation-requests/${id}?${qs}`
    );
  },

  confirmFromLocal(
    id: number,
    payload: { deviceId: string; pairingCode: string }
  ): Promise<LocalConfirmActivationResponse> {
    return apiRequest<LocalConfirmActivationResponse>(
      `/api/local/activation-requests/${id}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
};
