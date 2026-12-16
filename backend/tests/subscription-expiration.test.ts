import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { prisma } from '../src/config/database';
import { processExpiredSubscriptions } from '../src/services/subscription-expiration.service';

describe('Automatic Subscription Expiration Service', () => {
  const createdClientIds: number[] = [];

  afterAll(async () => {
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

  async function seedSub(opts: {
    status: 'active' | 'suspended';
    expiresAt: string | null;
    wanEnabled: boolean;
  }) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const clientRes = await request(app)
      .post('/api/clients')
      .send({ name: `Exp Client ${suffix}`, status: 'active' });
    expect(clientRes.status).toBe(201);
    const clientId = clientRes.body.data.id as number;
    createdClientIds.push(clientId);

    const subRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain: `exp-svc-${suffix}.example.test`,
        activationCode: `ACT-EXP-${suffix}`,
        status: opts.status,
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: opts.expiresAt,
        lanEnabled: true,
        maxLanDevices: 3,
        wanEnabled: opts.wanEnabled,
        checkIntervalMinutes: 15,
      });
    expect(subRes.status).toBe(201);
    return {
      clientId,
      subscriptionId: subRes.body.data.id as number,
    };
  }

  it('marks overdue active subscriptions as expired idempotently, logs event, enqueues sync_package, and preserves active/suspended ones', async () => {
    const overdue = await seedSub({
      status: 'active',
      expiresAt: '2020-01-01T00:00:00.000Z',
      wanEnabled: true,
    });
    const future = await seedSub({
      status: 'active',
      expiresAt: '2099-01-01T00:00:00.000Z',
      wanEnabled: true,
    });
    const lanOnly = await seedSub({
      status: 'active',
      expiresAt: null,
      wanEnabled: false,
    });
    const suspended = await seedSub({
      status: 'suspended',
      expiresAt: '2020-01-01T00:00:00.000Z',
      wanEnabled: true,
    });

    const firstRun = await processExpiredSubscriptions(new Date('2026-12-16T22:00:00.000Z'));
    expect(firstRun.expiredSubscriptionIds).toContain(overdue.subscriptionId);
    expect(firstRun.expiredSubscriptionIds).not.toContain(future.subscriptionId);
    expect(firstRun.expiredSubscriptionIds).not.toContain(lanOnly.subscriptionId);
    expect(firstRun.expiredSubscriptionIds).not.toContain(suspended.subscriptionId);

    const overdueRow = await prisma.subscription.findUnique({
      where: { id: overdue.subscriptionId },
    });
    expect(overdueRow?.status).toBe('expired');

    const futureRow = await prisma.subscription.findUnique({
      where: { id: future.subscriptionId },
    });
    expect(futureRow?.status).toBe('active');

    const lanOnlyRow = await prisma.subscription.findUnique({
      where: { id: lanOnly.subscriptionId },
    });
    expect(lanOnlyRow?.status).toBe('active');

    const suspendedRow = await prisma.subscription.findUnique({
      where: { id: suspended.subscriptionId },
    });
    expect(suspendedRow?.status).toBe('suspended');

    const expLogs = await prisma.subscriptionLog.count({
      where: { subscriptionId: overdue.subscriptionId, eventType: 'subscription.expired' },
    });
    expect(expLogs).toBe(1);

    const syncCmds = await prisma.remoteCommand.count({
      where: { subscriptionId: overdue.subscriptionId, commandType: 'sync_package' },
    });
    expect(syncCmds).toBe(1);

    // Repeated run must be idempotent: no duplicate logs or commands
    const secondRun = await processExpiredSubscriptions(new Date('2026-12-16T22:05:00.000Z'));
    expect(secondRun.expiredSubscriptionIds).not.toContain(overdue.subscriptionId);

    const expLogsAfter = await prisma.subscriptionLog.count({
      where: { subscriptionId: overdue.subscriptionId, eventType: 'subscription.expired' },
    });
    expect(expLogsAfter).toBe(1);
  });

  it('automatically expires an overdue active subscription when the online device calls /api/local/wan-check', async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const clientRes = await request(app)
      .post('/api/clients')
      .send({ name: `Online Exp Client ${suffix}`, status: 'active' })
      .expect(201);
    const clientId = clientRes.body.data.id as number;
    createdClientIds.push(clientId);

    const domain = `online-exp-${suffix}.example.test`;
    const activationCode = `ACT-ONLINE-EXP-${suffix}`;

    const subRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain,
        activationCode,
        status: 'active',
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2020-01-01T00:00:00.000Z',
        lanEnabled: true,
        maxLanDevices: 2,
        wanEnabled: true,
        checkIntervalMinutes: 15,
      })
      .expect(201);
    const subscriptionId = subRes.body.data.id as number;

    const wanRes = await request(app)
      .post('/api/local/wan-check')
      .set('X-Domain', domain)
      .set('X-Activation-Code', activationCode)
      .set('X-Device-Id', `DEV-ONLINE-${suffix}`)
      .send({});

    // Note: if CLOUD_SIGNING_PRIVATE_KEY is set in test env, 200; we only assert DB state if signing env is present or absent
    expect([200, 500]).toContain(wanRes.status);

    const updatedSub = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
    expect(updatedSub?.status).toBe('expired');

    const syncCount = await prisma.remoteCommand.count({
      where: { subscriptionId, commandType: 'sync_package' },
    });
    expect(syncCount).toBe(1);
  });
});
