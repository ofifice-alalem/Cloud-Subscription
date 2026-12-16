import { apiRequest } from '@/lib/api';
import type {
  RemoteCommandRecord,
  RemoteCommandsListResult,
  RemoteCommandStatus,
} from '@/types/remote-command';

export interface ListRemoteCommandsParams {
  search?: string;
  status?: 'all' | RemoteCommandStatus;
  page?: number;
  pageSize?: number;
}

export const remoteCommandsApi = {
  list(
    params: ListRemoteCommandsParams = {},
    options?: { signal?: AbortSignal }
  ): Promise<RemoteCommandsListResult> {
    const query = new URLSearchParams();
    if (params.search && params.search.trim()) {
      query.set('search', params.search.trim());
    }
    if (params.status && params.status !== 'all') {
      query.set('status', params.status);
    }
    if (params.page !== undefined) {
      query.set('page', String(params.page));
    }
    if (params.pageSize !== undefined) {
      query.set('pageSize', String(params.pageSize));
    }

    const qs = query.toString();
    return apiRequest<RemoteCommandsListResult>(
      qs ? `/api/remote-commands?${qs}` : '/api/remote-commands',
      options?.signal ? { signal: options.signal } : undefined
    );
  },

  getById(commandId: number, options?: { signal?: AbortSignal }): Promise<RemoteCommandRecord> {
    return apiRequest<RemoteCommandRecord>(
      `/api/remote-commands/${commandId}`,
      options?.signal ? { signal: options.signal } : undefined
    );
  },
};
