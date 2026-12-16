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
  previousPayload?: SyncPackagePayload | Record<string, unknown> | null;
  errorMessage: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  executedAt: string | null;
  createdAt: string;
  client?: {
    id: number;
    name: string;
    status: string;
  };
  subscription?: {
    id: number;
    domain: string;
    status: string;
  };
  logs?: RemoteCommandLogItem[];
}

export interface RemoteCommandSummaryStats {
  total: number;
  pending: number;
  executed: number;
  failed: number;
}

export interface RemoteCommandsListResult {
  commands: RemoteCommandRecord[];
  stats: RemoteCommandSummaryStats;
  total: number;
  page: number;
  pageSize: number;
}
