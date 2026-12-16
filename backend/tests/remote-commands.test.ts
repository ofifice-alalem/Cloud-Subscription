import 'dotenv/config';
import crypto, { type KeyObject } from 'node:crypto';
import canonicalize from 'canonicalize';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { prisma } from '../src/config/database';
import * as remoteCommandsService from '../src/services/remote-commands.service';

function verifyEd25519(publicKey: KeyObject, canonicalTarget: unknown, signatureBase64: string): boolean {
  const canonical = canonicalize(canonicalTarget);
  if (typeof canonical !== 'string') return false;
  return crypto.verify(
    null,
    Buffer.from(canonical, 'utf8'),
    publicKey,
    Buffer.from(signatureBase64, 'base64')
  );
}

describe('Remote Commands Cloud API (/api/local/*)', () => {
  const createdClientIds: number[] = [];
  let publicKey: KeyObject;
  let privatePem: string;
  let prevPrivateKey: string | undefined;
  let prevKeyId: string | undefined;

  beforeAll(() => {
    prevPrivateKey = process.env.CLOUD_SIGNING_PRIVATE_KEY;
    prevKeyId = process.env.CLOUD_SIGNING_KEY_ID;

    const pair = crypto.generateKeyPairSync('ed25519');
    publicKey = pair.publicKey;
    privatePem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

    process.env.CLOUD_SIGNING_KEY_ID = 'test-k1';
    process.env.CLOUD_SIGNING_PRIVATE_KEY = privatePem;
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

  async function createClientWithSubscription(opts?: {
    domain?: string;
    activationCode?: string;
    wanEnabled?: boolean;
    lanEnabled?: boolean;
    status?: 'active' | 'suspended' | 'expired';
    expiresAt?: string | null;
  }) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const clientRes = await request(app)
      .post('/api/clients')
      .send({ name: `Remote Client ${suffix}`, status: 'active' });
    expect(clientRes.status).toBe(201);
    const clientId = clientRes.body.data.id as number;
    createdClientIds.push(clientId);

    const domain = opts?.domain ?? `pos-${suffix}.example.test`;
    const activationCode = opts?.activationCode ?? `ACT-${suffix}-SECRET`;

    const subRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain,
        activationCode,
        status: opts?.status ?? 'active',
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: opts?.expiresAt === undefined ? '2027-01-01T00:00:00.000Z' : opts.expiresAt,
        lanEnabled: opts?.lanEnabled ?? true,
        maxLanDevices: 5,
        wanEnabled: opts?.wanEnabled ?? true,
        checkIntervalMinutes: 15,
      });
    expect(subRes.status).toBe(201);

    return {
      clientId,
      subscriptionId: subRes.body.data.id as number,
      domain,
      activationCode,
    };
  }

  it('rejects requests missing required local auth headers with 400', async () => {
    const res = await request(app).post('/api/local/subscription/sync').send({});
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('error');
    expect(res.body.errorCode).toBe('VALIDATION_ERROR');
  });

  it('rejects invalid credentials with 401 and logs masked activation code', async () => {
    const rawSecret = 'SECRET-CODE-9999';
    const domain = `invalid-${Date.now()}.example.test`;

    const res = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', domain)
      .set('X-Activation-Code', rawSecret)
      .set('X-Device-Id', 'dev-01')
      .send({});

    expect(res.status).toBe(401);
    expect(res.body.errorCode).toBe('INVALID_CREDENTIALS');

    const log = await prisma.subscriptionLog.findFirst({
      where: { eventType: 'api.local.auth_rejected' },
      orderBy: { id: 'desc' },
    });
    expect(log).not.toBeNull();
    const metadataStr = JSON.stringify(log?.metadata ?? {});
    expect(metadataStr).not.toContain(rawSecret);
    expect(metadataStr).toContain('****');
  });

  it('binds device on first-time authentication, allows same device, and rejects mismatched device', async () => {
    const { subscriptionId, domain, activationCode } = await createClientWithSubscription();

    const firstRes = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'device-A')
      .send({});

    expect(firstRes.status).toBe(200);
    expect(firstRes.body.data.subscription.bindingStatus).toBe('bound');

    const boundSub = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
    expect(boundSub?.deviceId).toBe('device-A');
    expect(boundSub?.bindingStatus).toBe('bound');

    const boundLog = await prisma.subscriptionLog.findFirst({
      where: { subscriptionId, eventType: 'subscription.device_bound' },
    });
    expect(boundLog).not.toBeNull();

    const sameDeviceRes = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'device-A')
      .send({});
    expect(sameDeviceRes.status).toBe(200);

    const mismatchRes = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'device-B')
      .send({});
    expect(mismatchRes.status).toBe(403);
    expect(mismatchRes.body.errorCode).toBe('DEVICE_MISMATCH');

    const mismatchLog = await prisma.subscriptionLog.findFirst({
      where: { subscriptionId, eventType: 'api.local.device_mismatch' },
    });
    expect(mismatchLog).not.toBeNull();
  });

  it('handles concurrent first-time device binding atomically so only one device binds', async () => {
    const { subscriptionId, domain, activationCode } = await createClientWithSubscription();

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/local/subscription/sync')
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'concurrent-dev-1')
        .send({}),
      request(app)
        .post('/api/local/subscription/sync')
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'concurrent-dev-2')
        .send({}),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 403]);

    const sub = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
    expect(sub?.bindingStatus).toBe('bound');
    expect(['concurrent-dev-1', 'concurrent-dev-2']).toContain(sub?.deviceId);
  });

  it('returns valid Ed25519 signed response on /api/local/subscription/sync', async () => {
    const { domain, activationCode } = await createClientWithSubscription();

    const res = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-sync-1')
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.algorithm).toBe('Ed25519');
    expect(res.body.keyId).toBe('test-k1');

    const valid = verifyEd25519(
      publicKey,
      {
        algorithm: res.body.algorithm,
        data: res.body.data,
        endpoint: '/api/local/subscription/sync',
        keyId: res.body.keyId,
        nextCheckAt: res.body.nextCheckAt,
        serverTime: res.body.serverTime,
      },
      res.body.signature
    );
    expect(valid).toBe(true);
  });

  it('returns signed WAN allowed and denied responses for all denial reasons', async () => {
    const active = await createClientWithSubscription({ wanEnabled: true });
    const activeRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', active.domain)
      .set('X-Activation-Code', active.activationCode)
      .set('X-Device-Id', 'dev-wan-1')
      .send({});

    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.allowed).toBe(true);
    expect(activeRes.body.data.reason).toBe('ACTIVE');
    expect(
      verifyEd25519(
        publicKey,
        {
          algorithm: activeRes.body.algorithm,
          data: activeRes.body.data,
          endpoint: '/api/local/wan-check',
          keyId: activeRes.body.keyId,
          nextCheckAt: activeRes.body.nextCheckAt,
          serverTime: activeRes.body.serverTime,
        },
        activeRes.body.signature
      )
    ).toBe(true);

    // WAN_DISABLED
    const wanDisabled = await createClientWithSubscription({ wanEnabled: false });
    const wanDisabledRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', wanDisabled.domain)
      .set('X-Activation-Code', wanDisabled.activationCode)
      .set('X-Device-Id', 'dev-wan-2')
      .send({});
    expect(wanDisabledRes.status).toBe(200);
    expect(wanDisabledRes.body.data.allowed).toBe(false);
    expect(wanDisabledRes.body.data.reason).toBe('WAN_DISABLED');
    expect(wanDisabledRes.body.data.validUntil).toBeNull();

    // SUBSCRIPTION_EXPIRED
    const expired = await createClientWithSubscription({
      status: 'active',
      expiresAt: '2020-01-01T00:00:00.000Z',
    });
    const expiredRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', expired.domain)
      .set('X-Activation-Code', expired.activationCode)
      .set('X-Device-Id', 'dev-wan-3')
      .send({});
    expect(expiredRes.status).toBe(200);
    expect(expiredRes.body.data.allowed).toBe(false);
    expect(expiredRes.body.data.reason).toBe('SUBSCRIPTION_EXPIRED');

    // SUBSCRIPTION_SUSPENDED
    const subSuspended = await createClientWithSubscription({ status: 'suspended' });
    const subSuspendedRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', subSuspended.domain)
      .set('X-Activation-Code', subSuspended.activationCode)
      .set('X-Device-Id', 'dev-wan-4')
      .send({});
    expect(subSuspendedRes.status).toBe(200);
    expect(subSuspendedRes.body.data.allowed).toBe(false);
    expect(subSuspendedRes.body.data.reason).toBe('SUBSCRIPTION_SUSPENDED');

    // CLIENT_SUSPENDED
    const clientSuspended = await createClientWithSubscription({ status: 'active' });
    await request(app)
      .patch(`/api/clients/${clientSuspended.clientId}`)
      .send({ status: 'suspended' });
    const clientSuspendedRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', clientSuspended.domain)
      .set('X-Activation-Code', clientSuspended.activationCode)
      .set('X-Device-Id', 'dev-wan-5')
      .send({});
    expect(clientSuspendedRes.status).toBe(200);
    expect(clientSuspendedRes.body.data.allowed).toBe(false);
    expect(clientSuspendedRes.body.data.reason).toBe('CLIENT_SUSPENDED');
  });

  it('orders pending commands ascending, enforces batch limit 20, and signs each command', async () => {
    const { subscriptionId, domain, activationCode } = await createClientWithSubscription();

    const now = new Date();
    await prisma.remoteCommand.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({
        subscriptionId,
        commandType: 'sync_package' as const,
        status: 'pending' as const,
        payload: { subscriptionId, seq: i + 1 },
        sentAt: now,
      })),
    });

    const res = await request(app)
      .get('/api/local/commands/pending')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-batch-1');

    expect(res.status).toBe(200);
    const cmds = res.body.data.commands as Array<Record<string, unknown>>;
    expect(cmds).toHaveLength(20);

    for (let i = 1; i < cmds.length; i++) {
      expect(Number(cmds[i].commandId)).toBeGreaterThan(Number(cmds[i - 1].commandId));
    }

    for (const cmd of cmds) {
      const ok = verifyEd25519(
        publicKey,
        {
          algorithm: cmd.algorithm,
          commandId: cmd.commandId,
          createdAt: cmd.createdAt,
          keyId: cmd.keyId,
          payload: cmd.payload,
          serverTime: res.body.serverTime,
          subscriptionId: cmd.subscriptionId,
          type: cmd.type,
        },
        String(cmd.signature)
      );
      expect(ok).toBe(true);
    }
  });

  it('supports delivered ack (idempotent), executed success/failure ack, 409 conflict, and 404 cross-subscription', async () => {
    const subA = await createClientWithSubscription();
    const subB = await createClientWithSubscription();

    const cmd1 = await prisma.remoteCommand.create({
      data: {
        subscriptionId: subA.subscriptionId,
        commandType: 'sync_package',
        status: 'pending',
        payload: { subscriptionId: subA.subscriptionId },
      },
    });
    const cmd2 = await prisma.remoteCommand.create({
      data: {
        subscriptionId: subA.subscriptionId,
        commandType: 'kill_switch',
        status: 'pending',
        payload: { subscriptionId: subA.subscriptionId, reason: 'TEST' },
      },
    });

    // Cross-subscription rejection
    const crossRes = await request(app)
      .post(`/api/local/commands/${cmd1.id}/delivered`)
      .set('X-Domain', subB.domain)
      .set('X-Activation-Code', subB.activationCode)
      .set('X-Device-Id', 'dev-B')
      .send({});
    expect(crossRes.status).toBe(404);
    expect(crossRes.body.errorCode).toBe('COMMAND_NOT_FOUND');

    // Deliver ack + idempotency
    const deliv1 = await request(app)
      .post(`/api/local/commands/${cmd1.id}/delivered`)
      .set('X-Domain', subA.domain)
      .set('X-Activation-Code', subA.activationCode)
      .set('X-Device-Id', 'dev-A')
      .send({ receivedAt: '2026-06-01T10:00:00.000Z' });
    expect(deliv1.status).toBe(200);
    expect(deliv1.body.data.status).toBe('delivered');

    const deliv2 = await request(app)
      .post(`/api/local/commands/${cmd1.id}/delivered`)
      .set('X-Domain', subA.domain)
      .set('X-Activation-Code', subA.activationCode)
      .set('X-Device-Id', 'dev-A')
      .send({});
    expect(deliv2.status).toBe(200);
    expect(deliv2.body.data.status).toBe('delivered');

    // Executed success
    const exec1 = await request(app)
      .post(`/api/local/commands/${cmd1.id}/executed`)
      .set('X-Domain', subA.domain)
      .set('X-Activation-Code', subA.activationCode)
      .set('X-Device-Id', 'dev-A')
      .send({ status: 'executed', result: { success: true, message: 'Applied' } });
    expect(exec1.status).toBe(200);
    expect(exec1.body.data.status).toBe('executed');

    // Conflicting final status -> 409
    const conflict = await request(app)
      .post(`/api/local/commands/${cmd1.id}/executed`)
      .set('X-Domain', subA.domain)
      .set('X-Activation-Code', subA.activationCode)
      .set('X-Device-Id', 'dev-A')
      .send({
        status: 'failed',
        result: { success: false, errorCode: 'ERR', message: 'Conflict' },
      });
    expect(conflict.status).toBe(409);
    expect(conflict.body.errorCode).toBe('COMMAND_ALREADY_FINALIZED');

    // Executed failure -> errorMessage stored
    const failRes = await request(app)
      .post(`/api/local/commands/${cmd2.id}/executed`)
      .set('X-Domain', subA.domain)
      .set('X-Activation-Code', subA.activationCode)
      .set('X-Device-Id', 'dev-A')
      .send({
        status: 'failed',
        result: { success: false, errorCode: 'DISK_FULL', message: 'Could not write state' },
      });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.status).toBe('failed');

    const failedRow = await prisma.remoteCommand.findUnique({ where: { id: cmd2.id } });
    expect(failedRow?.errorMessage).toContain('DISK_FULL');
    expect(failedRow?.errorMessage).toContain('Could not write state');
  });

  it('auto-creates sync_package and kill_switch commands, deduplicates unsent pending, and ignores unrelated client edits', async () => {
    const { clientId, subscriptionId } = await createClientWithSubscription();

    // Unrelated client edit -> no command
    const unrelatedRes = await request(app)
      .patch(`/api/clients/${clientId}`)
      .send({ notes: 'Updated notes only' });
    expect(unrelatedRes.status).toBe(200);
    expect(
      await prisma.remoteCommand.count({ where: { subscriptionId } })
    ).toBe(0);

    // First subscription LAN update -> creates 1 unsent pending sync_package
    await request(app)
      .patch(`/api/clients/${clientId}/subscription`)
      .send({ lanEnabled: true, maxLanDevices: 10 })
      .expect(200);

    // Second update before polling -> deduplicated (still 1 pending sync_package with updated snapshot)
    await request(app)
      .patch(`/api/clients/${clientId}/subscription`)
      .send({ lanEnabled: true, maxLanDevices: 12 })
      .expect(200);

    const cmdsAfterUpdates = await prisma.remoteCommand.findMany({ where: { subscriptionId } });
    expect(cmdsAfterUpdates).toHaveLength(1);
    expect(cmdsAfterUpdates[0].commandType).toBe('sync_package');
    expect((cmdsAfterUpdates[0].payload as { lan: { maxDevices: number } }).lan.maxDevices).toBe(12);

    // Suspend subscription -> creates kill_switch
    await request(app)
      .patch(`/api/clients/${clientId}/subscription`)
      .send({ status: 'suspended' })
      .expect(200);

    const killCmd = await prisma.remoteCommand.findFirst({
      where: { subscriptionId, commandType: 'kill_switch' },
    });
    expect(killCmd).not.toBeNull();

    // Reactivate subscription -> creates sync_package
    await request(app)
      .patch(`/api/clients/${clientId}/subscription`)
      .send({ status: 'active' })
      .expect(200);

    const syncCount = await prisma.remoteCommand.count({
      where: { subscriptionId, commandType: 'sync_package' },
    });
    expect(syncCount).toBeGreaterThanOrEqual(1);

    // Client suspend -> kill_switch, client reactivate -> sync_package
    await request(app).patch(`/api/clients/${clientId}`).send({ status: 'suspended' }).expect(200);
    const clientKillCount = await prisma.remoteCommand.count({
      where: { subscriptionId, commandType: 'kill_switch' },
    });
    expect(clientKillCount).toBe(2);

    await request(app).patch(`/api/clients/${clientId}`).send({ status: 'active' }).expect(200);
    const cmdsFinal = await prisma.remoteCommand.findMany({
      where: { subscriptionId },
      orderBy: { id: 'desc' },
    });
    expect(cmdsFinal[0].commandType).toBe('sync_package');
  });

  it('rolls back subscription update if automatic command creation fails inside the transaction', async () => {
    const { clientId, subscriptionId } = await createClientWithSubscription();

    const spy = vi
      .spyOn(remoteCommandsService, 'enqueueSyncPackageCommand')
      .mockRejectedValueOnce(new Error('Simulated command insert failure'));

    const res = await request(app)
      .patch(`/api/clients/${clientId}/subscription`)
      .send({ lanEnabled: true, maxLanDevices: 77 });

    spy.mockRestore();

    expect(res.status).toBe(500);
    const sub = await prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: { package: true },
    });
    expect(sub?.package.maxLanDevices).toBe(5);
  });

  it('fails closed with 500 when CLOUD_SIGNING_PRIVATE_KEY is missing or invalid', async () => {
    const { domain, activationCode } = await createClientWithSubscription();

    process.env.CLOUD_SIGNING_PRIVATE_KEY = '';
    const missingRes = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-fail-closed')
      .send({});
    expect(missingRes.status).toBe(500);
    expect(missingRes.body.status).toBe('error');
    expect(missingRes.body.errorCode).toBe('INTERNAL_SERVER_ERROR');

    process.env.CLOUD_SIGNING_PRIVATE_KEY = 'NOT-A-VALID-PEM';
    const invalidRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-fail-closed')
      .send({});
    expect(invalidRes.status).toBe(500);
    expect(invalidRes.body.status).toBe('error');

    process.env.CLOUD_SIGNING_PRIVATE_KEY = privatePem;
  });

  it('handles concurrent delivered and executed requests atomically without overwriting executed state', async () => {
    const { subscriptionId, domain, activationCode } = await createClientWithSubscription();

    const cmd = await prisma.remoteCommand.create({
      data: {
        subscriptionId,
        commandType: 'sync_package',
        status: 'pending',
        payload: { subscriptionId },
      },
    });

    const [delivRes, execRes] = await Promise.all([
      request(app)
        .post(`/api/local/commands/${cmd.id}/delivered`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-1')
        .send({}),
      request(app)
        .post(`/api/local/commands/${cmd.id}/executed`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-1')
        .send({ status: 'executed', result: { success: true, message: 'Applied' } }),
    ]);

    expect(delivRes.status).toBe(200);
    expect(execRes.status).toBe(200);
    expect(execRes.body.data.status).toBe('executed');

    const finalCmd = await prisma.remoteCommand.findUnique({ where: { id: cmd.id } });
    expect(finalCmd?.status).toBe('executed');
    expect(finalCmd?.deliveredAt).not.toBeNull();
    expect(finalCmd?.executedAt).not.toBeNull();

    const execLogs = await prisma.subscriptionLog.count({
      where: { remoteCommandId: cmd.id, eventType: { in: ['command.executed', 'command.failed'] } },
    });
    expect(execLogs).toBe(1);
  });

  it('allows only one winner between concurrent executed and failed requests, returning 409 for the loser', async () => {
    const { subscriptionId, domain, activationCode } = await createClientWithSubscription();

    const cmd = await prisma.remoteCommand.create({
      data: {
        subscriptionId,
        commandType: 'sync_package',
        status: 'delivered',
        deliveredAt: new Date('2026-06-01T10:00:00.000Z'),
        payload: { subscriptionId },
      },
    });

    const [execRes, failRes] = await Promise.all([
      request(app)
        .post(`/api/local/commands/${cmd.id}/executed`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-2')
        .send({ status: 'executed', result: { success: true, message: 'Applied' } }),
      request(app)
        .post(`/api/local/commands/${cmd.id}/executed`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-2')
        .send({
          status: 'failed',
          result: { success: false, errorCode: 'APPLY_ERR', message: 'Failed to apply' },
        }),
    ]);

    const statuses = [execRes.status, failRes.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const loser = execRes.status === 409 ? execRes : failRes;
    expect(loser.body.errorCode).toBe('COMMAND_ALREADY_FINALIZED');

    const finalCmd = await prisma.remoteCommand.findUnique({ where: { id: cmd.id } });
    expect(['executed', 'failed']).toContain(finalCmd?.status);
    expect(finalCmd?.deliveredAt?.toISOString()).toBe('2026-06-01T10:00:00.000Z');

    const finalLogs = await prisma.subscriptionLog.count({
      where: { remoteCommandId: cmd.id, eventType: { in: ['command.executed', 'command.failed'] } },
    });
    expect(finalLogs).toBe(1);
  });

  it('handles repeated identical final acknowledgments idempotently with one log and preserves final state against late delivered or conflicting acks', async () => {
    const { subscriptionId, domain, activationCode } = await createClientWithSubscription();

    const cmd = await prisma.remoteCommand.create({
      data: {
        subscriptionId,
        commandType: 'kill_switch',
        status: 'pending',
        payload: { subscriptionId, reason: 'TEST' },
      },
    });

    // Concurrent identical final acknowledgments (different property order, identical result)
    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/local/commands/${cmd.id}/executed`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-3')
        .send({
          status: 'failed',
          result: { success: false, errorCode: 'IO_ERR', message: 'Initial failure' },
        }),
      request(app)
        .post(`/api/local/commands/${cmd.id}/executed`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-3')
        .send({
          status: 'failed',
          result: { message: 'Initial failure', errorCode: 'IO_ERR', success: false },
        }),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.body.data.status).toBe('failed');
    expect(res2.body.data.status).toBe('failed');

    const afterIdentical = await prisma.remoteCommand.findUnique({ where: { id: cmd.id } });
    expect(afterIdentical?.status).toBe('failed');
    expect(afterIdentical?.errorMessage).toBe('[IO_ERR] Initial failure');

    const execLogs = await prisma.subscriptionLog.count({
      where: { remoteCommandId: cmd.id, eventType: { in: ['command.executed', 'command.failed'] } },
    });
    expect(execLogs).toBe(1);

    // Same status + different errorCode -> 409
    const diffCodeRes = await request(app)
      .post(`/api/local/commands/${cmd.id}/executed`)
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-conc-3')
      .send({
        status: 'failed',
        result: { success: false, errorCode: 'OTHER_ERR', message: 'Initial failure' },
      });
    expect(diffCodeRes.status).toBe(409);
    expect(diffCodeRes.body.errorCode).toBe('COMMAND_ALREADY_FINALIZED');

    // Same status + different message -> 409
    const diffMsgRes = await request(app)
      .post(`/api/local/commands/${cmd.id}/executed`)
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-conc-3')
      .send({
        status: 'failed',
        result: { success: false, errorCode: 'IO_ERR', message: 'Different message' },
      });
    expect(diffMsgRes.status).toBe(409);
    expect(diffMsgRes.body.errorCode).toBe('COMMAND_ALREADY_FINALIZED');

    // Late delivered must not overwrite failed or create command.delivered log
    const lateDelivered = await request(app)
      .post(`/api/local/commands/${cmd.id}/delivered`)
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-conc-3')
      .send({});
    expect(lateDelivered.status).toBe(200);
    expect(lateDelivered.body.data.status).toBe('failed');

    const deliveredLogs = await prisma.subscriptionLog.count({
      where: { remoteCommandId: cmd.id, eventType: 'command.delivered' },
    });
    expect(deliveredLogs).toBe(0);

    // Conflicting final acknowledgment must return 409 and never overwrite failed
    const conflictRes = await request(app)
      .post(`/api/local/commands/${cmd.id}/executed`)
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', 'dev-conc-3')
      .send({ status: 'executed', result: { success: true, message: 'Should not overwrite' } });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.errorCode).toBe('COMMAND_ALREADY_FINALIZED');

    const finalCmd = await prisma.remoteCommand.findUnique({ where: { id: cmd.id } });
    expect(finalCmd?.status).toBe('failed');
    expect(finalCmd?.errorMessage).toBe('[IO_ERR] Initial failure');

    const finalLogsCount = await prisma.subscriptionLog.count({
      where: { remoteCommandId: cmd.id, eventType: { in: ['command.executed', 'command.failed'] } },
    });
    expect(finalLogsCount).toBe(1);
  });

  it('rejects one of two concurrent same-status acknowledgments when their results differ', async () => {
    const { subscriptionId, domain, activationCode } = await createClientWithSubscription();

    const cmd = await prisma.remoteCommand.create({
      data: {
        subscriptionId,
        commandType: 'sync_package',
        status: 'delivered',
        deliveredAt: new Date('2026-06-01T10:00:00.000Z'),
        payload: { subscriptionId },
      },
    });

    const [resA, resB] = await Promise.all([
      request(app)
        .post(`/api/local/commands/${cmd.id}/executed`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-4')
        .send({
          status: 'failed',
          result: { success: false, errorCode: 'ERR_A', message: 'Failure A' },
        }),
      request(app)
        .post(`/api/local/commands/${cmd.id}/executed`)
        .set('X-Domain', domain)
        .set('X-Activation-Code', activationCode)
        .set('X-Device-Id', 'dev-conc-4')
        .send({
          status: 'failed',
          result: { success: false, errorCode: 'ERR_B', message: 'Failure B' },
        }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const loser = resA.status === 409 ? resA : resB;
    expect(loser.body.errorCode).toBe('COMMAND_ALREADY_FINALIZED');

    const finalLogs = await prisma.subscriptionLog.findMany({
      where: { remoteCommandId: cmd.id, eventType: 'command.failed' },
    });
    expect(finalLogs).toHaveLength(1);
  });

  it('rejects unbound device with ACTIVATION_CODE_EXPIRED when temporary activation code expired, but keeps bound devices permanently valid', async () => {
    const expiredSub = await createClientWithSubscription();
    await request(app)
      .patch(`/api/clients/${expiredSub.clientId}/subscription`)
      .send({ activationExpiresAt: '2020-01-01T00:00:00.000Z' })
      .expect(200);

    const rejectedRes = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', expiredSub.domain)
      .set('X-Activation-Code', expiredSub.activationCode)
      .set('X-Device-Id', 'dev-expired-1')
      .send({});

    expect(rejectedRes.status).toBe(401);
    expect(rejectedRes.body.errorCode).toBe('ACTIVATION_CODE_EXPIRED');

    const stillUnbound = await prisma.subscription.findUnique({
      where: { id: expiredSub.subscriptionId },
    });
    expect(stillUnbound?.deviceId).toBeNull();
    expect(stillUnbound?.bindingStatus).toBe('unbound');

    // Valid temporary code binds device, then stays valid even after activationExpiresAt passes
    const validSub = await createClientWithSubscription();
    const futureExpiry = new Date(Date.now() + 15 * 60_000).toISOString();
    await request(app)
      .patch(`/api/clients/${validSub.clientId}/subscription`)
      .send({ activationExpiresAt: futureExpiry })
      .expect(200);

    const boundRes = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', validSub.domain)
      .set('X-Activation-Code', validSub.activationCode)
      .set('X-Device-Id', 'dev-permanent-1')
      .send({});
    expect(boundRes.status).toBe(200);
    expect(boundRes.body.data.subscription.bindingStatus).toBe('bound');

    // Simulate time passing after device was already bound
    await prisma.subscription.update({
      where: { id: validSub.subscriptionId },
      data: { activationExpiresAt: new Date('2020-01-01T00:00:00.000Z') },
    });

    const afterExpiryRes = await request(app)
      .post('/api/local/subscription/sync')
      .set('X-Domain', validSub.domain)
      .set('X-Activation-Code', validSub.activationCode)
      .set('X-Device-Id', 'dev-permanent-1')
      .send({});
    expect(afterExpiryRes.status).toBe(200);
  });

  it('rolls back package/subscription to last executed sync_package when a newer sync_package fails on the device', async () => {
    const sub = await createClientWithSubscription();

    // 1. Seed a baseline executed sync_package (maxLanDevices = 6)
    await request(app)
      .patch(`/api/clients/${sub.clientId}/subscription`)
      .send({ maxLanDevices: 6 })
      .expect(200);

    const poll1 = await request(app)
      .get('/api/local/commands/pending')
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-rollback-1')
      .expect(200);
    const baseCmdId = poll1.body.data.commands[0].commandId as number;

    await request(app)
      .post(`/api/local/commands/${baseCmdId}/executed`)
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-rollback-1')
      .send({ status: 'executed', result: { success: true, message: 'Applied 6' } })
      .expect(200);

    // 2. Admin updates maxLanDevices to 20 -> creates new sync_package
    await request(app)
      .patch(`/api/clients/${sub.clientId}/subscription`)
      .send({ maxLanDevices: 20 })
      .expect(200);

    const poll2 = await request(app)
      .get('/api/local/commands/pending')
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-rollback-1')
      .expect(200);
    const failedCmdId = poll2.body.data.commands[0].commandId as number;

    // 3. Device reports failed on the new command
    await request(app)
      .post(`/api/local/commands/${failedCmdId}/executed`)
      .set('X-Domain', sub.domain)
      .set('X-Activation-Code', sub.activationCode)
      .set('X-Device-Id', 'dev-rollback-1')
      .send({
        status: 'failed',
        result: {
          success: false,
          errorCode: 'LOCAL_STORAGE_WRITE_FAILED',
          message: 'Disk full',
        },
      })
      .expect(200);

    // 4. Verify Cloud rolled back maxLanDevices to 6 and lastCommand reflects failed
    const subRes = await request(app)
      .get(`/api/clients/${sub.clientId}/subscription`)
      .expect(200);
    expect(subRes.body.data.maxLanDevices).toBe(6);
    expect(subRes.body.data.lastCommand.id).toBe(failedCmdId);
    expect(subRes.body.data.lastCommand.status).toBe('failed');
  });
});
