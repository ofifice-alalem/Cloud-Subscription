export type ClientStatus = 'active' | 'suspended';

export type SubscriptionStatus = 'active' | 'expired' | 'suspended';

/**
 * Mirrors the Client subscription summary needed by the Client Details view.
 * Each client has one subscription containing independent LAN and WAN service settings.
 */
export interface ClientSubscriptionSummary {
  id: number;
  status: SubscriptionStatus;
  expiresAt: string | null;
  lanEnabled: boolean;
  maxLanDevices: number;
  wanEnabled: boolean;
}

/**
 * Mirrors the Prisma Client model in backend/prisma/schema.prisma.
 */
export interface Client {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  status: ClientStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  subscription?: ClientSubscriptionSummary | null;
}

export interface ClientFormValues {
  name: string;
  phone: string;
  email: string;
  status: ClientStatus;
  notes: string;
}
