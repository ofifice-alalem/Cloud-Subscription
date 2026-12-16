import type {
  KillSwitchPayload,
  RemoteCommandStatus,
  RemoteCommandType,
  SyncPackagePayload,
} from './local-protocol';

export type { RemoteCommandStatus, RemoteCommandType };

export interface RemoteCommandLogItem {
  id: number;
  eventType: string;
  status: 'success' | 'failed' | 'rejected';
  message: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface RemoteCommandRecord {
  id: number;
  subscriptionId: number;
  clientId: number;
  clientName: string;
  domain: string;
  commandType: RemoteCommandType;
  status: RemoteCommandStatus;
  payload: SyncPackagePayload | KillSwitchPayload | Record<string, unknown>;
  errorMessage: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  executedAt: string | null;
  createdAt: string;
  logs?: RemoteCommandLogItem[];
}

export interface RemoteCommandSummaryStats {
  total: number;
  pending: number;
  executed: number;
  failed: number;
}

export interface RemoteCommandsListResult {
  available: boolean;
  commands: RemoteCommandRecord[];
  stats: RemoteCommandSummaryStats | null;
  total: number;
  page: number;
  pageSize: number;
  unavailableReason?: string;
}

export interface RemoteCommandDetailsResult {
  available: boolean;
  command: RemoteCommandRecord | null;
  unavailableReason?: string;
}
