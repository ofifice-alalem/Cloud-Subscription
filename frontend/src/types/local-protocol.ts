import type { BindingStatus, SubscriptionStatus } from './subscription';

export type RemoteCommandType = 'sync_package' | 'kill_switch';

export type RemoteCommandStatus = 'pending' | 'delivered' | 'executed' | 'failed';

export type WanCheckDenialReason =
  | 'ACTIVE'
  | 'WAN_DISABLED'
  | 'SUBSCRIPTION_EXPIRED'
  | 'SUBSCRIPTION_SUSPENDED'
  | 'CLIENT_SUSPENDED';

export interface LocalAuthHeaders {
  domain: string;
  activationCode: string;
  deviceId: string;
}

export interface SyncPackagePayload {
  subscriptionId: number;
  clientId: number;
  status: SubscriptionStatus;
  startsAt: string;
  expiresAt: string | null;
  lan: {
    enabled: boolean;
    maxDevices: number;
  };
  wan: {
    enabled: boolean;
    checkIntervalMinutes: number;
  };
  aiAssistant?: {
    enabled: boolean;
    expiresAt: string | null;
  };
}

export interface KillSwitchPayload {
  subscriptionId: number;
  clientId: number;
  reason: string;
  issuedAt: string;
}

export interface SignedRemoteCommand {
  commandId: number;
  type: RemoteCommandType;
  status: RemoteCommandStatus;
  createdAt: string;
  serverTime: string;
  algorithm: 'Ed25519';
  keyId: string;
  payload: SyncPackagePayload | KillSwitchPayload;
  signature: string;
}

export interface SubscriptionSyncResponseData {
  subscription: {
    id: number;
    clientId: number;
    status: SubscriptionStatus;
    bindingStatus: BindingStatus;
    startsAt: string;
    expiresAt: string | null;
    lan: {
      enabled: boolean;
      maxDevices: number;
    };
    wan: {
      enabled: boolean;
      checkIntervalMinutes: number;
    };
    aiAssistant?: {
      enabled: boolean;
      expiresAt: string | null;
    };
  };
  pendingCommandsCount: number;
}

export interface WanCheckResponseData {
  allowed: boolean;
  reason: WanCheckDenialReason;
  validUntil: string | null;
  subscription: {
    id: number;
    status: SubscriptionStatus;
    expiresAt: string | null;
    wanEnabled: boolean;
    checkIntervalMinutes: number;
  };
  pendingCommandsCount: number;
}

export interface PendingCommandsResponseData {
  commands: SignedRemoteCommand[];
}

export interface CommandDeliveredResponseData {
  commandId: number;
  status: 'delivered';
  deliveredAt: string;
}

export interface CommandExecutionRequest {
  status: 'executed' | 'failed';
  executedAt: string;
  result:
    | {
        success: true;
        message: string;
      }
    | {
        success: false;
        errorCode: string;
        message: string;
      };
}

export interface CommandExecutedResponseData {
  commandId: number;
  status: 'executed' | 'failed';
  executedAt: string;
}

export interface LocalProtocolEnvelope<T> {
  status: 'ok';
  serverTime: string;
  nextCheckAt?: string;
  algorithm?: 'Ed25519';
  keyId?: string;
  signature?: string;
  data: T;
}

export interface LocalProtocolErrorResponse {
  status: 'error';
  errorCode?: string;
  message: string;
}

export interface SimulatorHttpExchange {
  timestamp: string;
  method: 'GET' | 'POST';
  endpoint: string;
  headers: Record<string, string>;
  requestBody?: unknown;
  httpStatus: number | null;
  responseBody: unknown;
  ok: boolean;
}

export type CommunicationLogKind =
  | 'request'
  | 'response'
  | 'command'
  | 'delivered'
  | 'executed'
  | 'error';

export interface CommunicationLogEntry {
  id: string;
  timestamp: string;
  kind: CommunicationLogKind;
  title: string;
  detail: string;
  httpStatus?: number | null;
}
