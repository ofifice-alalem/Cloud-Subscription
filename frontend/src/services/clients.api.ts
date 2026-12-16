import { apiRequest } from '@/lib/api';
import type { Client, ClientFormValues } from '@/types/client';

export interface CreateClientPayload {
  name: string;
  phone: string | null;
  email: string | null;
  status: ClientFormValues['status'];
  notes: string | null;
}

export type UpdateClientPayload = Partial<CreateClientPayload>;

function toPayload(values: ClientFormValues): CreateClientPayload {
  return {
    name: values.name.trim(),
    phone: values.phone.trim() || null,
    email: values.email.trim() || null,
    status: values.status,
    notes: values.notes.trim() || null,
  };
}

export const clientsApi = {
  list(): Promise<Client[]> {
    return apiRequest<Client[]>('/api/clients');
  },

  getById(id: number): Promise<Client> {
    return apiRequest<Client>(`/api/clients/${id}`);
  },

  create(values: ClientFormValues): Promise<Client> {
    return apiRequest<Client>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(toPayload(values)),
    });
  },

  update(id: number, values: ClientFormValues): Promise<Client> {
    const payload: UpdateClientPayload = toPayload(values);
    return apiRequest<Client>(`/api/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
