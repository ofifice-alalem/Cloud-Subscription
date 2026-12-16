import crypto, { type KeyObject } from 'node:crypto';
import canonicalize from 'canonicalize';

export class SigningConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SigningConfigurationError';
  }
}

export interface SignedEndpointPayload<T> {
  endpoint: '/api/local/subscription/sync' | '/api/local/wan-check';
  serverTime: string;
  nextCheckAt?: string;
  data: T;
}

export interface CommandToSign {
  commandId: number;
  type: 'sync_package' | 'kill_switch';
  status: string;
  subscriptionId: number;
  createdAt: string;
  payload: unknown;
}

function loadSigningCredentials(): { keyId: string; privateKey: KeyObject } {
  const keyId = (process.env.CLOUD_SIGNING_KEY_ID || '').trim();
  const rawPem = (process.env.CLOUD_SIGNING_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();

  if (!keyId || !rawPem) {
    throw new SigningConfigurationError(
      'Cloud signing credentials are missing (CLOUD_SIGNING_KEY_ID / CLOUD_SIGNING_PRIVATE_KEY)'
    );
  }

  let privateKey: KeyObject;
  try {
    privateKey = crypto.createPrivateKey(rawPem);
  } catch {
    throw new SigningConfigurationError('Cloud signing private key is invalid');
  }

  if (privateKey.asymmetricKeyType !== 'ed25519') {
    throw new SigningConfigurationError('Cloud signing private key must be Ed25519');
  }

  return { keyId, privateKey };
}

function canonicalizeOrThrow(target: unknown): string {
  const result = canonicalize(target);
  if (typeof result !== 'string') {
    throw new Error('Failed to canonicalize payload according to RFC 8785');
  }
  return result;
}

function signCanonical(canonicalJson: string, privateKey: KeyObject): string {
  return crypto.sign(null, Buffer.from(canonicalJson, 'utf8'), privateKey).toString('base64');
}

export function signEndpointResponse<T>(input: SignedEndpointPayload<T>) {
  const { keyId, privateKey } = loadSigningCredentials();

  const canonicalTarget: Record<string, unknown> = {
    algorithm: 'Ed25519',
    data: input.data,
    endpoint: input.endpoint,
    keyId,
    ...(input.nextCheckAt !== undefined ? { nextCheckAt: input.nextCheckAt } : {}),
    serverTime: input.serverTime,
  };

  const canonicalJson = canonicalizeOrThrow(canonicalTarget);
  const signature = signCanonical(canonicalJson, privateKey);

  return {
    status: 'ok' as const,
    serverTime: input.serverTime,
    ...(input.nextCheckAt !== undefined ? { nextCheckAt: input.nextCheckAt } : {}),
    algorithm: 'Ed25519' as const,
    keyId,
    signature,
    data: input.data,
  };
}

export function signCommandEnvelope(command: CommandToSign, serverTime: string) {
  const { keyId, privateKey } = loadSigningCredentials();

  const canonicalTarget = {
    algorithm: 'Ed25519',
    commandId: command.commandId,
    createdAt: command.createdAt,
    keyId,
    payload: command.payload,
    serverTime,
    subscriptionId: command.subscriptionId,
    type: command.type,
  };

  const canonicalJson = canonicalizeOrThrow(canonicalTarget);
  const signature = signCanonical(canonicalJson, privateKey);

  return {
    commandId: command.commandId,
    subscriptionId: command.subscriptionId,
    type: command.type,
    status: command.status,
    createdAt: command.createdAt,
    serverTime,
    algorithm: 'Ed25519' as const,
    keyId,
    payload: command.payload,
    signature,
  };
}
