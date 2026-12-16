import type {
  CommandDeliveredResponseData,
  CommandExecutedResponseData,
  CommandExecutionRequest,
  LocalAuthHeaders,
  LocalProtocolEnvelope,
  LocalProtocolErrorResponse,
  PendingCommandsResponseData,
  SimulatorHttpExchange,
  SubscriptionSyncResponseData,
  WanCheckResponseData,
} from '@/types/local-protocol';

export interface LocalProtocolCallResult<T> {
  exchange: SimulatorHttpExchange;
  envelope: LocalProtocolEnvelope<T> | null;
  error: LocalProtocolErrorResponse | null;
}

function buildHeaders(auth: LocalAuthHeaders, includeContentType: boolean): Record<string, string> {
  return {
    'X-Domain': auth.domain.trim(),
    'X-Activation-Code': auth.activationCode.trim(),
    'X-Device-Id': auth.deviceId.trim(),
    ...(includeContentType ? { 'Content-Type': 'application/json' } : {}),
  };
}

async function callLocalEndpoint<T>(
  method: 'GET' | 'POST',
  endpoint: string,
  auth: LocalAuthHeaders,
  body?: unknown
): Promise<LocalProtocolCallResult<T>> {
  const headers = buildHeaders(auth, method === 'POST');
  const timestamp = new Date().toISOString();

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method,
      headers,
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
    });
  } catch {
    const errorPayload: LocalProtocolErrorResponse = {
      status: 'error',
      errorCode: 'NETWORK_UNAVAILABLE',
      message: 'تعذر الاتصال بخادم السحابة.',
    };
    return {
      exchange: {
        timestamp,
        method,
        endpoint,
        headers,
        requestBody: method === 'POST' ? (body ?? {}) : undefined,
        httpStatus: null,
        responseBody: errorPayload,
        ok: false,
      },
      envelope: null,
      error: errorPayload,
    };
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  const isEndpointMissing = response.status === 404 && !parsed;
  const fallbackError: LocalProtocolErrorResponse = isEndpointMissing
    ? {
        status: 'error',
        errorCode: 'ENDPOINT_NOT_IMPLEMENTED',
        message: `نقطة النهاية (${endpoint}) غير متوفرة حالياً على الخادم.`,
      }
    : {
        status: 'error',
        errorCode: `HTTP_${response.status}`,
        message: `استجابة غير متوقعة من الخادم (${response.status}).`,
      };

  if (!response.ok) {
    const errBody =
      parsed && typeof parsed === 'object' && 'status' in parsed
        ? (parsed as LocalProtocolErrorResponse)
        : fallbackError;

    return {
      exchange: {
        timestamp,
        method,
        endpoint,
        headers,
        requestBody: method === 'POST' ? (body ?? {}) : undefined,
        httpStatus: response.status,
        responseBody: errBody,
        ok: false,
      },
      envelope: null,
      error: errBody,
    };
  }

  const envelope = parsed as LocalProtocolEnvelope<T>;
  return {
    exchange: {
      timestamp,
      method,
      endpoint,
      headers,
      requestBody: method === 'POST' ? (body ?? {}) : undefined,
      httpStatus: response.status,
      responseBody: envelope,
      ok: true,
    },
    envelope,
    error: null,
  };
}

export const localProtocolApi = {
  syncSubscription(auth: LocalAuthHeaders) {
    return callLocalEndpoint<SubscriptionSyncResponseData>(
      'POST',
      '/api/local/subscription/sync',
      auth,
      {}
    );
  },

  wanCheck(auth: LocalAuthHeaders) {
    return callLocalEndpoint<WanCheckResponseData>('POST', '/api/local/wan-check', auth, {});
  },

  pollPendingCommands(auth: LocalAuthHeaders) {
    return callLocalEndpoint<PendingCommandsResponseData>(
      'GET',
      '/api/local/commands/pending',
      auth
    );
  },

  acknowledgeDelivered(auth: LocalAuthHeaders, commandId: number, receivedAt: string) {
    return callLocalEndpoint<CommandDeliveredResponseData>(
      'POST',
      `/api/local/commands/${commandId}/delivered`,
      auth,
      { receivedAt }
    );
  },

  reportExecuted(auth: LocalAuthHeaders, commandId: number, payload: CommandExecutionRequest) {
    return callLocalEndpoint<CommandExecutedResponseData>(
      'POST',
      `/api/local/commands/${commandId}/executed`,
      auth,
      payload
    );
  },
};
