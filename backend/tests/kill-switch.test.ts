import 'dotenv/config';
import crypto, { type KeyObject } from 'node:crypto';
import canonicalize from 'canonicalize';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { prisma } from '../src/config/database';

function verifyEd25519(
  publicKey: KeyObject,
  canonicalTarget: unknown,
  signatureBase64: string
): boolean {
  const canonical = canonicalize(canonicalTarget);
  if (typeof canonical !== 'string') return false;
  return crypto.verify(
    null,
    Buffer.from(canonical, 'utf8'),
    publicKey,
    Buffer.from(signatureBase64, 'base64')
  );
}

describe('Manual Kill Switch API & Execution Lifecycle', () => {
  const createdClientIds: number[] = [];
  let publicKey: KeyObject;
  let prevPrivateKey: string | undefined;
  let prevKeyId: string | undefined;

  beforeAll(() => {
    prevPrivateKey = process.env.CLOUD_SIGNING_PRIVATE_KEY;
    prevKeyId = process.env.CLOUD_SIGNING_KEY_ID;

    const pair = crypto.generateKeyPairSync('ed25519');
    publicKey = pair.publicKey;
    process.env.CLOUD_SIGNING_KEY_ID = 'ks-test-k1';
    process.env.CLOUD_SIGNING_PRIVATE_KEY = pair.privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString();
  });

  afterAll(async () => {
    if (prevPrivateKey === undefined) {
      delete process.env.CLOUD_SIGNING_PRIVATE_KEY;
    } else {
      process.env.CLOUD_SIGNING_PRIVATE_KEY = prevPrivateKey;
    }

    if (prevKeyId === undefined) {
      delete process.env.CLOUD_SIGNING_KEY_ID;
    } else {
      process.env.CLOUD_SIGNING_KEY_ID = prevKeyId;
    }

    if (createdClientIds.length > 0) {
      await prisma.subscriptionLog.deleteMany({
        where: { clientId: { in: createdClientIds } },
      });
      await prisma.remoteCommand.deleteMany({
        where: { subscription: { clientId: { in: createdClientIds } } },
      });
      await prisma.subscription.deleteMany({
        where: { clientId: { in: createdClientIds } },
      });
      await prisma.package.deleteMany({
        where: { clientId: { in: createdClientIds } },
      });
      await prisma.client.deleteMany({
        where: { id: { in: createdClientIds } },
      });
    }
    await prisma.$disconnect();
  });

  async function createClientWithSub() {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const clientRes = await request(app)
      .post('/api/clients')
      .send({ name: `KS Client ${suffix}`, status: 'active' })
      .expect(201);
    const clientId = clientRes.body.data.id as number;
    createdClientIds.push(clientId);

    const domain = `ks-${suffix}.example.test`;
    const activationCode = `ACT-KS-${suffix}`;

    const subRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain,
        activationCode,
        status: 'active',
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2027-01-01T00:00:00.000Z',
        lanEnabled: true,
        maxLanDevices: 5,
        wanEnabled: true,
        checkIntervalMinutes: 15,
      })
      .expect(201);

    return {
      clientId,
      subscriptionId: subRes.body.data.id as number,
      domain,
      activationCode,
    };
  }

  it('rejects invalid client ID, non-existent client, and client without subscription', async () => {
    await request(app).post('/api/clients/not-a-number/subscription/kill-switch').expect(400);
    await request(app).post('/api/clients/999999999/subscription/kill-switch').expect(404);

    const clientRes = await request(app)
      .post('/api/clients')
      .send({ name: `NoSub Client ${Date.now()}`, status: 'active' })
      .expect(201);
    createdClientIds.push(clientRes.body.data.id);

    await request(app)
      .post(`/api/clients/${clientRes.body.data.id}/subscription/kill-switch`)
      .expect(404);
  });

  it('suspends subscription, blocks WAN check, creates signed manual kill_switch, prevents duplicates, executes idempotently, preserves LAN, and reactivates cleanly', async () => {
    const sub = await createClientWithSub();

    // 1. Trigger manual kill switch
    const triggerRes = await request(app)
      .post(`/api/clients/${sub.clientId}/subscription/kill-switch`)
      .send({ reason: 'Manual emergency stop' })
      .expect(201);

    const commandId = triggerRes.body.data.commandId as number;
    expect(triggerRes.body.data.commandType).toBe('kill_switch');
    expect(triggerRes.body.data.status).toBe('pending');
    expect(triggerRes.body.data.subscriptionStatus).toBe('suspended');

    // Subscription status becomes suspended immediately while LAN settings remain preserved
    const subAfterTrigger = await request(app)
      .get(`/api/clients/${sub.clientId}/subscription`)
      .expect(200);
    expect(subAfterTrigger.body.data.status).toBe('suspended');
    expect(subAfterTrigger.body.data.lanEnabled).toBe(true);
    expect(subAfterTrigger.body.data.maxLanDevices).toBe(5);

    // WAN check immediately denies access with SUBSCRIPTION_SUSPENDED
    const wanDeniedRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-1')
      .send({})
      .expect(200);
    expect(wanDeniedRes.body.data.allowed).toBe(false);
    expect(wanDeniedRes.body.data.reason).toBe('SUBSCRIPTION_SUSPENDED');

    // Logs recorded (manual kill switch event + command.created)
    const manualLog = await prisma.subscriptionLog.findFirst({
      where: { subscriptionId: sub.subscriptionId, eventType: 'subscription.manual_kill_switch' },
    });
    expect(manualLog).not.toBeNull();

    const createLog = await prisma.subscriptionLog.findFirst({
      where: { remoteCommandId: commandId, eventType: 'command.created' },
    });
    expect(createLog).not.toBeNull();
    expect((createLog?.metadata as Record<string, unknown>)?.trigger).toBe('manual.kill_switch');

    // Duplicate while pending -> 409
    await request(app)
      .post(`/api/clients/${sub.clientId}/subscription/kill-switch`)
      .send({})
      .expect(409);

    // 2. Local device polls pending commands & verifies Ed25519 + RFC8785 signature
    const pollRes = await request(app)
      .get('/api/local/commands/pending')
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-1')
      .expect(200);

    const cmd = pollRes.body.data.commands.find(
      (c: { commandId: number }) => c.commandId === commandId
    );
    expect(cmd).toBeDefined();
    expect(cmd.type).toBe('kill_switch');
    expect(
      verifyEd25519(
        publicKey,
        {
          algorithm: cmd.algorithm,
          commandId: cmd.commandId,
          createdAt: cmd.createdAt,
          keyId: cmd.keyId,
          payload: cmd.payload,
          serverTime: pollRes.body.serverTime,
          subscriptionId: cmd.subscriptionId,
          type: cmd.type,
        },
        cmd.signature
      )
    ).toBe(true);

    // 3. Deliver acknowledgment -> still blocks duplicate manual kill_switch
    await request(app)
      .post(`/api/local/commands/${commandId}/delivered`)
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-1')
      .send({})
      .expect(200);

    await request(app)
      .post(`/api/clients/${sub.clientId}/subscription/kill-switch`)
      .send({})
      .expect(409);

    // 4. Execute acknowledgment -> idempotent on identical retry, 409 on conflict
    const execPayload = {
      status: 'executed',
      result: { success: true, message: 'Subscription services stopped; LAN preserved' },
    };
    const exec1 = await request(app)
      .post(`/api/local/commands/${commandId}/executed`)
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-1')
      .send(execPayload)
      .expect(200);
    expect(exec1.body.data.status).toBe('executed');

    const exec2 = await request(app)
      .post(`/api/local/commands/${commandId}/executed`)
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-1')
      .send(execPayload)
      .expect(200);
    expect(exec2.body.data.status).toBe('executed');

    const execLogsCount = await prisma.subscriptionLog.count({
      where: { remoteCommandId: commandId, eventType: 'command.executed' },
    });
    expect(execLogsCount).toBe(1);

    await request(app)
      .post(`/api/local/commands/${commandId}/executed`)
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-1')
      .send({
        status: 'failed',
        result: { success: false, errorCode: 'ERR', message: 'Conflict' },
      })
      .expect(409);

    // Duplicate kill_switch after execution while already suspended -> 409
    await request(app)
      .post(`/api/clients/${sub.clientId}/subscription/kill-switch`)
      .send({})
      .expect(409);

    // LAN settings remain preserved & status remains suspended
    const subFinal = await request(app)
      .get(`/api/clients/${sub.clientId}/subscription`)
      .expect(200);
    expect(subFinal.body.data.status).toBe('suspended');
    expect(subFinal.body.data.lanEnabled).toBe(true);
    expect(subFinal.body.data.maxLanDevices).toBe(5);
    expect(typeof subFinal.body.data.lastCommandReceivedAt).toBe('string');
    expect(typeof subFinal.body.data.lastSyncedAt).toBe('string');

    // 5. Reactivate subscription -> status becomes active, sync_package enqueued, WAN check allowed again
    const reactivateRes = await request(app)
      .patch(`/api/clients/${sub.clientId}/subscription`)
      .send({ status: 'active' })
      .expect(200);
    expect(reactivateRes.body.data.status).toBe('active');
    expect(reactivateRes.body.data.lastCommand?.commandType).toBe('sync_package');
    expect(reactivateRes.body.data.lastCommandReceivedAt).toBe(
      subFinal.body.data.lastCommandReceivedAt
    );
    expect(reactivateRes.body.data.lastSyncedAt).toBe(subFinal.body.data.lastSyncedAt);

    const wanAllowedRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-1')
      .send({})
      .expect(200);
    expect(wanAllowedRes.body.data.allowed).toBe(true);
    expect(wanAllowedRes.body.data.reason).toBe('ACTIVE');
  });

  it('handles kill_switch failure cleanly and allows issuing a new kill_switch after failure', async () => {
    const sub = await createClientWithSub();

    const trigger1 = await request(app)
      .post(`/api/clients/${sub.clientId}/subscription/kill-switch`)
      .send({})
      .expect(201);
    const cmdId1 = trigger1.body.data.commandId as number;

    await request(app)
      .post(`/api/local/commands/${cmdId1}/executed`)
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-ks-fail')
      .send({
        status: 'failed',
        result: { success: false, errorCode: 'SERVICE_LOCKED', message: 'Could not stop daemon' },
      })
      .expect(200);

    const failedDetails = await request(app)
      .get(`/api/remote-commands/${cmdId1}`)
      .expect(200);
    expect(failedDetails.body.data.status).toBe('failed');
    expect(failedDetails.body.data.errorMessage).toContain('SERVICE_LOCKED');

    // After failure, issuing a new kill_switch is allowed
    const trigger2 = await request(app)
      .post(`/api/clients/${sub.clientId}/subscription/kill-switch`)
      .send({})
      .expect(201);
    expect(trigger2.body.data.commandId).not.toBe(cmdId1);
  });
});
