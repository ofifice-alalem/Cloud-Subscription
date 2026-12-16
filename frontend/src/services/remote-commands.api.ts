import type {
  RemoteCommandDetailsResult,
  RemoteCommandsListResult,
  RemoteCommandStatus,
} from '@/types/remote-command';

export interface ListRemoteCommandsParams {
  search?: string;
  status?: 'all' | RemoteCommandStatus;
  page?: number;
  pageSize?: number;
}

/**
 * Backend administrative endpoints for listing and inspecting remote commands
 * are not implemented yet (only /api/local/* protocol endpoints exist).
 * Keep this flag false until the administrative backend API is added.
 */
export const REMOTE_COMMANDS_ADMIN_API_AVAILABLE = false;

const UNAVAILABLE_MESSAGE =
  'واجهة برمجة التطبيقات الإدارية لعرض سجل الأوامر عن بُعد وتفاصيلها غير متوفرة حالياً في الخادم الخلفي.';

export const remoteCommandsApi = {
  async list(params: ListRemoteCommandsParams = {}): Promise<RemoteCommandsListResult> {
    return {
      available: REMOTE_COMMANDS_ADMIN_API_AVAILABLE,
      commands: [],
      stats: null,
      total: 0,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      unavailableReason: UNAVAILABLE_MESSAGE,
    };
  },

  async getById(_commandId: number): Promise<RemoteCommandDetailsResult> {
    return {
      available: REMOTE_COMMANDS_ADMIN_API_AVAILABLE,
      command: null,
      unavailableReason: UNAVAILABLE_MESSAGE,
    };
  },
};
