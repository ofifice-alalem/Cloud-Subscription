import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  buildCommandCanonicalPayload,
  buildEndpointCanonicalPayload,
  canAcknowledgeDelivery,
  canSimulateExecution,
  canonicalizeJson,
  maskActivationCode,
  verifyEd25519Signature,
} from '../src/lib/protocol-crypto.ts';
import type {
  LocalProtocolEnvelope,
  SignedRemoteCommand,
  WanCheckResponseData,
} from '../src/types/local-protocol.ts';

test('canonicalizeJson follows RFC 8785 key sorting, preserves null, and omits undefined', () => {
  const input = {
    z: 10,
    a: { d: null, b: 'ok', c: undefined },
    m: [true, undefined, 'x'],
  };
  assert.equal(canonicalizeJson(input), '{"a":{"b":"ok","d":null},"m":[true,null,"x"],"z":10}');
});

test('maskActivationCode hides raw activation code while preserving short hint', () => {
  assert.equal(maskActivationCode('ACT-SHOP1-9F3A'), 'ACT-****-9F3A');
  assert.equal(maskActivationCode('SECRET1234'), '****1234');
  assert.equal(maskActivationCode('ABC'), '****');
});

test('command lifecycle helpers allow execution only from delivered state', () => {
  assert.equal(canAcknowledgeDelivery('pending'), true);
  assert.equal(canAcknowledgeDelivery('delivered'), false);
  assert.equal(canAcknowledgeDelivery('executed'), false);
  assert.equal(canAcknowledgeDelivery('failed'), false);

  assert.equal(canSimulateExecution('pending'), false);
  assert.equal(canSimulateExecution('delivered'), true);
  assert.equal(canSimulateExecution('executed'), false);
  assert.equal(canSimulateExecution('failed'), false);
});

test('verifyEd25519Signature verifies valid endpoint and command signatures and rejects tampering', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const keyMap = { k1: publicPem };

  const wanEnvelope: LocalProtocolEnvelope<WanCheckResponseData> = {
    status: 'ok',
    serverTime: '2026-12-16T13:00:00.000Z',
    nextCheckAt: '2026-12-16T14:00:00.000Z',
    algorithm: 'Ed25519',
    keyId: 'k1',
    data: {
      allowed: true,
      reason: 'ACTIVE',
      validUntil: '2026-12-16T14:00:00.000Z',
      subscription: {
        id: 10,
        status: 'active',
        expiresAt: '2027-12-31T23:59:59.000Z',
        wanEnabled: true,
        checkIntervalMinutes: 60,
      },
      pendingCommandsCount: 0,
    },
  };

  const canonicalEndpoint = canonicalizeJson(
    buildEndpointCanonicalPayload('/api/local/wan-check', wanEnvelope)
  );
  const validEndpointSig = crypto
    .sign(null, Buffer.from(canonicalEndpoint, 'utf8'), privateKey)
    .toString('base64');

  const okRes = await verifyEd25519Signature(
    buildEndpointCanonicalPayload('/api/local/wan-check', wanEnvelope),
    validEndpointSig,
    wanEnvelope.algorithm,
    wanEnvelope.keyId,
    keyMap
  );
  assert.equal(okRes.verified, true);

  const tamperedEnvelope: LocalProtocolEnvelope<WanCheckResponseData> = {
    ...wanEnvelope,
    data: { ...wanEnvelope.data, allowed: false },
  };
  const tamperedRes = await verifyEd25519Signature(
    buildEndpointCanonicalPayload('/api/local/wan-check', tamperedEnvelope),
    validEndpointSig,
    tamperedEnvelope.algorithm,
    tamperedEnvelope.keyId,
    keyMap
  );
  assert.equal(tamperedRes.verified, false);
  assert.equal(tamperedRes.reason, 'INVALID_SIGNATURE');

  const unconfiguredKeyRes = await verifyEd25519Signature(
    buildEndpointCanonicalPayload('/api/local/wan-check', wanEnvelope),
    validEndpointSig,
    wanEnvelope.algorithm,
    'k99',
    keyMap
  );
  assert.equal(unconfiguredKeyRes.verified, false);
  assert.equal(unconfiguredKeyRes.reason, 'PUBLIC_KEY_NOT_CONFIGURED');

  const command: SignedRemoteCommand = {
    commandId: 125,
    type: 'sync_package',
    status: 'pending',
    createdAt: '2026-12-16T13:00:00.000Z',
    serverTime: '2026-12-16T13:00:02.000Z',
    algorithm: 'Ed25519',
    keyId: 'k1',
    payload: {
      subscriptionId: 10,
      clientId: 3,
      status: 'active',
      startsAt: '2026-12-01T00:00:00.000Z',
      expiresAt: '2027-05-31T23:59:59.000Z',
      lan: { enabled: true, maxDevices: 5 },
      wan: { enabled: true, checkIntervalMinutes: 60 },
    },
    signature: '',
  };
  const canonicalCmd = canonicalizeJson(buildCommandCanonicalPayload(command));
  command.signature = crypto
    .sign(null, Buffer.from(canonicalCmd, 'utf8'), privateKey)
    .toString('base64');

  const cmdRes = await verifyEd25519Signature(
    buildCommandCanonicalPayload(command),
    command.signature,
    command.algorithm,
    command.keyId,
    keyMap
  );
  assert.equal(cmdRes.verified, true);
});
