import {
  buildCommandCanonicalPayload,
  buildEndpointCanonicalPayload,
  maskActivationCode,
  verifyEd25519Signature,
  type SignatureVerificationResult,
} from '@/lib/protocol-crypto';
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
  verification?: SignatureVerificationResult;
  commandVerifications?: Record<number, SignatureVerificationResult>;
}

function buildRealHeaders(
  auth: LocalAuthHeaders,
  includeContentType: boolean
): Record<string, string> {
  return {
    'X-Domain': auth.domain.trim(),
    'X-Activation-Code': auth.activationCode.trim(),
    'X-Device-Id': auth.deviceId.trim(),
    ...(includeContentType ? { 'Content-Type': 'application/json' } : {}),
  };
}

function buildMaskedHeaders(
  auth: LocalAuthHeaders,
  includeContentType: boolean
): Record<string, string> {
  return {
    'X-Domain': auth.domain.trim(),
    'X-Activation-Code': maskActivationCode(auth.activationCode),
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
  const realHeaders = buildRealHeaders(auth, method === 'POST');
  const displayHeaders = buildMaskedHeaders(auth, method === 'POST');
  const timestamp = new Date().toISOString();

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method,
      headers: realHeaders,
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
        headers: displayHeaders,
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
        headers: displayHeaders,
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
      headers: displayHeaders,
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
  async syncSubscription(
    auth: LocalAuthHeaders
  ): Promise<LocalProtocolCallResult<SubscriptionSyncResponseData>> {
    const result = await callLocalEndpoint<SubscriptionSyncResponseData>(
      'POST',
      '/api/local/subscription/sync',
      auth,
      {}
    );
    if (!result.envelope) return result;

    const verification = await verifyEd25519Signature(
      buildEndpointCanonicalPayload('/api/local/subscription/sync', result.envelope),
      result.envelope.signature,
      result.envelope.algorithm,
      result.envelope.keyId
    );
    return { ...result, verification };
  },

  async wanCheck(auth: LocalAuthHeaders): Promise<LocalProtocolCallResult<WanCheckResponseData>> {
    const result = await callLocalEndpoint<WanCheckResponseData>(
      'POST',
      '/api/local/wan-check',
      auth,
      {}
    );
    if (!result.envelope) return result;

    const verification = await verifyEd25519Signature(
      buildEndpointCanonicalPayload('/api/local/wan-check', result.envelope),
      result.envelope.signature,
      result.envelope.algorithm,
      result.envelope.keyId
    );
    return { ...result, verification };
  },

  async pollPendingCommands(
    auth: LocalAuthHeaders
  ): Promise<LocalProtocolCallResult<PendingCommandsResponseData>> {
    const result = await callLocalEndpoint<PendingCommandsResponseData>(
      'GET',
      '/api/local/commands/pending',
      auth
    );
    if (!result.envelope) return result;

    const commandVerifications: Record<number, SignatureVerificationResult> = {};
    for (const command of result.envelope.data.commands) {
      commandVerifications[command.commandId] = await verifyEd25519Signature(
        buildCommandCanonicalPayload(command),
        command.signature,
        command.algorithm,
        command.keyId
      );
    }

    const allVerified = Object.values(commandVerifications).every((v) => v.verified);
    const firstFailure = Object.values(commandVerifications).find((v) => !v.verified);

    return {
      ...result,
      verification: allVerified
        ? { verified: true }
        : (firstFailure ?? { verified: false, reason: 'INVALID_SIGNATURE' }),
      commandVerifications,
    };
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
