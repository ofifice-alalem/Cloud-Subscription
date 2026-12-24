export type ActivationRequestStatus =
  | 'pending'
  | 'code_issued'
  | 'completed'
  | 'expired'
  | 'rejected';

export interface ActivationRequestRecord {
  id: number;
  deviceId: string;
  deviceLast4: string;
  phone: string;
  clientName: string | null;
  domain: string | null;
  pairingCode: string | null;
  expiresAt: string | null;
  status: ActivationRequestStatus;
  lanEnabled: boolean;
  maxLanDevices: number;
  wanEnabled: boolean;
  checkIntervalMinutes: number;
  aiAssistantEnabled: boolean;
  aiAssistantExpiresAt: string | null;
  subscriptionExpiresAt: string | null;
  clientId: number | null;
  subscriptionId: number | null;
  createdAt: string;
}

export interface IssueActivationCodePayload {
  clientName?: string;
  domain: string;
  expiryMinutes: number;
  lanEnabled: boolean;
  maxLanDevices: number;
  wanEnabled: boolean;
  checkIntervalMinutes: number;
  aiAssistantEnabled?: boolean;
  aiAssistantExpiresAt?: string | null;
}
