import { RemoteCommandStatus } from '@prisma/client';

export interface ListRemoteCommandsQuery {
  search: string;
  status?: RemoteCommandStatus;
  page: number;
  pageSize: number;
}

export type QueryValidationResult<T> =
  | { valid: true; data: T }
  | { valid: false; message: string; errors: Record<string, string> };

const VALID_STATUSES = new Set<string>(Object.values(RemoteCommandStatus));
const MAX_PAGE_SIZE = 100;

export function parsePositiveIntId(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

export function validateListRemoteCommandsQuery(
  query: Record<string, unknown>
): QueryValidationResult<ListRemoteCommandsQuery> {
  const errors: Record<string, string> = {};

  let search = '';
  if (query.search !== undefined) {
    if (typeof query.search !== 'string') {
      errors.search = 'search must be a string';
    } else {
      search = query.search.trim();
    }
  }

  let status: RemoteCommandStatus | undefined;
  if (query.status !== undefined) {
    if (typeof query.status !== 'string') {
      errors.status = 'status must be a string';
    } else {
      const trimmedStatus = query.status.trim();
      if (trimmedStatus !== '') {
        if (!VALID_STATUSES.has(trimmedStatus)) {
          errors.status = 'status must be one of: pending, delivered, executed, failed';
        } else {
          status = trimmedStatus as RemoteCommandStatus;
        }
      }
    }
  }

  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    const parsedPage = parsePositiveIntId(String(query.page));
    if (parsedPage === null) {
      errors.page = 'page must be a positive integer';
    } else {
      page = parsedPage;
    }
  }

  let pageSize = 10;
  if (query.pageSize !== undefined && query.pageSize !== '') {
    const parsedSize = parsePositiveIntId(String(query.pageSize));
    if (parsedSize === null || parsedSize > MAX_PAGE_SIZE) {
      errors.pageSize = `pageSize must be a positive integer between 1 and ${MAX_PAGE_SIZE}`;
    } else {
      pageSize = parsedSize;
    }
  }

  if (Object.keys(errors).length > 0) {
    return {
      valid: false,
      message: 'Validation failed',
      errors,
    };
  }

  return {
    valid: true,
    data: {
      search,
      status,
      page,
      pageSize,
    },
  };
}
