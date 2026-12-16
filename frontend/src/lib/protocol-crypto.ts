import type {
  LocalProtocolEnvelope,
  RemoteCommandStatus,
  SignedRemoteCommand,
} from '@/types/local-protocol';

export interface SignatureVerificationResult {
  verified: boolean;
  reason?:
    | 'MISSING_SIGNATURE'
    | 'UNSUPPORTED_ALGORITHM'
    | 'MISSING_KEY_ID'
    | 'PUBLIC_KEY_NOT_CONFIGURED'
    | 'INVALID_SIGNATURE';
  message?: string;
}

/**
 * Masks an activation code for safe UI display and logging without altering the real credential.
 */
export function maskActivationCode(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return '****';
  if (trimmed.length <= 4) return '****';
  const suffix = trimmed.slice(-4);
  const dashIdx = trimmed.indexOf('-');
  if (dashIdx > 0 && dashIdx < trimmed.length - 5) {
    return `${trimmed.slice(0, dashIdx + 1)}****-${suffix}`;
  }
  return `****${suffix}`;
}

/**
 * Deterministic RFC 8785 (JCS) JSON canonicalization.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Non-finite numbers are not allowed in RFC 8785 JCS');
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => (item === undefined ? 'null' : canonicalizeJson(item)));
    return `[${items.join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    const entries = keys.map((key) => `${JSON.stringify(key)}:${canonicalizeJson(record[key])}`);
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

function decodeBase64(base64: string): Uint8Array {
  const normalized = base64.replace(/-/g, '+').replace(/_/g, '/').trim();
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parsePublicKeyBytes(publicKey: string): { format: 'spki' | 'raw'; bytes: Uint8Array } {
  const trimmed = publicKey.trim();
  if (trimmed.includes('BEGIN PUBLIC KEY')) {
    const body = trimmed
      .replace(/-----BEGIN PUBLIC KEY-----/g, '')
      .replace(/-----END PUBLIC KEY-----/g, '')
      .replace(/\s+/g, '');
    return { format: 'spki', bytes: decodeBase64(body) };
  }
  const bytes = decodeBase64(trimmed);
  return {
    format: bytes.length === 32 ? 'raw' : 'spki',
    bytes,
  };
}

export function getConfiguredPublicKeys(): Record<string, string> {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  const map: Record<string, string> = {};

  if (env.VITE_CLOUD_PUBLIC_KEYS) {
    try {
      const parsed = JSON.parse(env.VITE_CLOUD_PUBLIC_KEYS) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim()) {
          map[k] = v.trim();
        }
      }
    } catch {
      // Ignore malformed JSON env map; missing keys will fail verification safely
    }
  }

  if (env.VITE_CLOUD_PUBLIC_KEY && env.VITE_CLOUD_PUBLIC_KEY.trim()) {
    const keyId = env.VITE_CLOUD_PUBLIC_KEY_ID?.trim() || 'k1';
    map[keyId] = env.VITE_CLOUD_PUBLIC_KEY.trim();
  }

  return map;
}

export function buildEndpointCanonicalPayload<T>(
  endpoint: '/api/local/subscription/sync' | '/api/local/wan-check',
  envelope: LocalProtocolEnvelope<T>
): Record<string, unknown> {
  return {
    algorithm: envelope.algorithm,
    data: envelope.data,
    endpoint,
    keyId: envelope.keyId,
    ...(envelope.nextCheckAt !== undefined ? { nextCheckAt: envelope.nextCheckAt } : {}),
    serverTime: envelope.serverTime,
  };
}

export function buildCommandCanonicalPayload(command: SignedRemoteCommand): Record<string, unknown> {
  return {
    algorithm: command.algorithm,
    commandId: command.commandId,
    createdAt: command.createdAt,
    keyId: command.keyId,
    payload: command.payload,
    serverTime: command.serverTime,
    subscriptionId: command.payload.subscriptionId,
    type: command.type,
  };
}

export async function verifyEd25519Signature(
  canonicalTarget: unknown,
  signatureBase64: string | undefined,
  algorithm: string | undefined,
  keyId: string | undefined,
  keyMap?: Record<string, string>
): Promise<SignatureVerificationResult> {
  if (algorithm !== 'Ed25519') {
    return {
      verified: false,
      reason: 'UNSUPPORTED_ALGORITHM',
      message: `خوارزمية التوقيع غير مدعومة أو مفقودة (${algorithm ?? 'none'}).`,
    };
  }

  if (!keyId || !keyId.trim()) {
    return {
      verified: false,
      reason: 'MISSING_KEY_ID',
      message: 'معرّف المفتاح (keyId) مفقود في الاستجابة.',
    };
  }

  if (!signatureBase64 || !signatureBase64.trim()) {
    return {
      verified: false,
      reason: 'MISSING_SIGNATURE',
      message: 'التوقيع الرقمي (signature) مفقود في الاستجابة.',
    };
  }

  const keys = keyMap ?? getConfiguredPublicKeys();
  const configuredKey = keys[keyId];
  if (!configuredKey) {
    return {
      verified: false,
      reason: 'PUBLIC_KEY_NOT_CONFIGURED',
      message: `المفتاح العام للسحابة للمعرّف "${keyId}" غير مهيأ (VITE_CLOUD_PUBLIC_KEY).`,
    };
  }

  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      return {
        verified: false,
        reason: 'INVALID_SIGNATURE',
        message: 'واجهة التشفير Web Crypto غير متوفرة في هذا المتصفح.',
      };
    }

    const { format, bytes } = parsePublicKeyBytes(configuredKey);
    const keyBytes = new Uint8Array(bytes);
    const cryptoKey = await subtle.importKey(format, keyBytes, { name: 'Ed25519' }, false, [
      'verify',
    ]);

    const signatureBytes = new Uint8Array(decodeBase64(signatureBase64));
    const messageBytes = new TextEncoder().encode(canonicalizeJson(canonicalTarget));

    const isValid = await subtle.verify('Ed25519', cryptoKey, signatureBytes, messageBytes);
    if (!isValid) {
      return {
        verified: false,
        reason: 'INVALID_SIGNATURE',
        message: 'فشل التحقق من التوقيع الرقمي Ed25519 — الاستجابة غير موثوقة.',
      };
    }

    return { verified: true };
  } catch {
    return {
      verified: false,
      reason: 'INVALID_SIGNATURE',
      message: 'تعذر التحقق من صحة التوقيع الرقمي Ed25519.',
    };
  }
}

export function canAcknowledgeDelivery(status: RemoteCommandStatus): boolean {
  return status === 'pending';
}

export function canSimulateExecution(status: RemoteCommandStatus): boolean {
  return status === 'delivered';
}
