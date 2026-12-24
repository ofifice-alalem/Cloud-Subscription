export type SubscriptionStatus = 'active' | 'expired' | 'suspended';

export type BindingStatus = 'unbound' | 'bound' | 'mismatch';

/**
 * Mirrors the Subscription + client-owned Package fields in SUBSCRIPTIONS_API_SPEC.md.
 */
export interface Subscription {
  id: number;
  clientId: number;
  clientName?: string;
  clientEmail?: string | null;
  clientStatus?: 'active' | 'suspended';
  packageId: number;
  packageName: string;
  domain: string;
  activationCode: string;
  activationExpiresAt?: string | null;
  deviceId: string | null;
  bindingStatus: BindingStatus;
  status: SubscriptionStatus;
  startsAt: string;
  expiresAt: string | null;
  lastVerifiedAt: string | null;
  lastCommandReceivedAt?: string | null;
  lastSyncedAt?: string | null;
  lanEnabled: boolean;
  maxLanDevices: number;
  wanEnabled: boolean;
  checkIntervalMinutes: number;
  aiAssistantEnabled: boolean;
  aiAssistantExpiresAt: string | null;
  isActive: boolean;
  lastCommand?: {
    id: number;
    commandType: 'sync_package' | 'kill_switch';
    status: 'pending' | 'delivered' | 'executed' | 'failed';
    errorMessage: string | null;
    createdAt: string;
    deliveredAt?: string | null;
    executedAt: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionClientOption {
  id: number;
  name: string;
  hasSubscription?: boolean;
}

export interface SubscriptionFormValues {
  clientId: string;
  domain: string;
  activationCode: string;
  activationExpiryMinutes?: string;
  deviceId: string;
  status: SubscriptionStatus;
  startsAt: string;
  expiresAt: string;
  lanEnabled: boolean;
  maxLanDevices: number;
  wanEnabled: boolean;
  checkIntervalMinutes: number;
  aiAssistantEnabled: boolean;
  aiAssistantExpiresAt: string;
}
