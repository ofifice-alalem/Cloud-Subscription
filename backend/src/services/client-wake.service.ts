const DEFAULT_WAKE_TIMEOUT_MS = 3500;
const MAX_WAKE_TIMEOUT_MS = 8000;

const HOSTNAME_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;

const SKIPPED_TLDS = [
  '.test',
  '.example',
  '.invalid',
  '.localhost',
  '.local',
  '.internal',
  '.lan',
  '.home.arpa',
];

export interface WakeClientOptions {
  bindingStatus?: string | null;
  timeoutMs?: number;
}

export interface WakeClientResult {
  attempted: boolean;
  ok: boolean;
  statusCode?: number;
  skippedReason?: string;
}

export function normalizeWakeDomain(rawDomain: string | null | undefined): string {
  return (rawDomain ?? '').trim().toLowerCase();
}

export function shouldSkipWakeDomain(rawDomain: string | null | undefined): boolean {
  const domain = normalizeWakeDomain(rawDomain);
  if (!domain || domain.length > 253) {
    return true;
  }

  if (!HOSTNAME_REGEX.test(domain)) {
    return true;
  }

  if (IPV4_REGEX.test(domain)) {
    return true;
  }

  for (const suffix of SKIPPED_TLDS) {
    if (domain.endsWith(suffix)) {
      return true;
    }
  }

  return false;
}

function isWakeDisabledByEnv(): boolean {
  if (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)) {
    return true;
  }

  if (process.env.CLIENT_WAKE_ENABLED === 'false') {
    return true;
  }

  return false;
}

function resolveTimeoutMs(override?: number): number {
  const parsed = override ?? Number(process.env.CLIENT_WAKE_TIMEOUT_MS ?? DEFAULT_WAKE_TIMEOUT_MS);
  if (!Number.isFinite(parsed) || parsed < 500) {
    return DEFAULT_WAKE_TIMEOUT_MS;
  }
  return Math.min(Math.floor(parsed), MAX_WAKE_TIMEOUT_MS);
}

/**
 * Sends a lightweight, untrusted wake-up ping (`POST https://<domain>/cloud/wake`)
 * to prompt an online local installation to immediately pull Ed25519-signed pending
 * commands from `/api/local/commands/pending`.
 *
 * Security: carries NO trusted command payload; the local system still fetches,
 * verifies Ed25519 signatures, checks replay/clock skew, and acknowledges commands
 * over the standard pull protocol.
 *
 * Reliability: bounded timeout, redirects disabled (SSRF protection), and all
 * network errors are swallowed so offline clients fall back seamlessly to
 * periodic polling / WAN checks.
 */
export async function wakeLocalClient(
  domain: string | null | undefined,
  options: WakeClientOptions = {}
): Promise<WakeClientResult> {
  if (isWakeDisabledByEnv()) {
    return { attempted: false, ok: false, skippedReason: 'disabled' };
  }

  if (options.bindingStatus && options.bindingStatus !== 'bound') {
    return { attempted: false, ok: false, skippedReason: 'unbound' };
  }

  const normalized = normalizeWakeDomain(domain);
  if (shouldSkipWakeDomain(normalized)) {
    return { attempted: false, ok: false, skippedReason: 'invalid_or_local_domain' };
  }

  const timeoutMs = resolveTimeoutMs(options.timeoutMs);
  const url = `https://${normalized}/cloud/wake`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'Cloud-Subscription-Wake/1.0',
      },
      body: '{}',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      console.warn(`[ClientWake] Wake ping to ${normalized} returned HTTP ${response.status}`);
    }

    return {
      attempted: true,
      ok: response.ok,
      statusCode: response.status,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.warn(`[ClientWake] Wake ping to ${normalized} did not complete: ${message}`);
    return {
      attempted: true,
      ok: false,
    };
  }
}

/**
 * Fire-and-forget variant used in batch/background paths (such as automatic expiration)
 * where callers should never wait on outbound HTTP calls.
 */
export function notifyLocalClientWake(
  domain: string | null | undefined,
  options: WakeClientOptions = {}
): void {
  void wakeLocalClient(domain, options);
}
