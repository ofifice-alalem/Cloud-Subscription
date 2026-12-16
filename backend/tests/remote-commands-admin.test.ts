import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { prisma } from '../src/config/database';

describe('Remote Commands Admin API (/api/remote-commands)', () => {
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

  async function seedClientWithSub(name: string, secretCode: string) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const clientRes = await request(app)
      .post('/api/clients')
      .send({ name, status: 'active' });
    expect(clientRes.status).toBe(201);
    const clientId = clientRes.body.data.id as number;
    createdClientIds.push(clientId);

    const subRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain: `admin-cmd-${suffix}.example.test`,
        activationCode: secretCode,
        status: 'active',
        startsAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2027-01-01T00:00:00.000Z',
        lanEnabled: true,
        maxLanDevices: 5,
        wanEnabled: true,
        checkIntervalMinutes: 15,
      });
    expect(subRes.status).toBe(201);

    return {
      clientId,
      subscriptionId: subRes.body.data.id as number,
      packageId: subRes.body.data.packageId as number,
      domain: subRes.body.data.domain as string,
      secretCode,
    };
  }

  it('lists commands, returns global stats independent of filters, searches by name/ID, filters by status, paginates, and hides credentials', async () => {
    const secretA = 'TOP-SECRET-ACTIVATION-ALPHA';
    const secretB = 'TOP-SECRET-ACTIVATION-BETA';
    const uniqueTag = `SearchAlpha-${Date.now()}`;

    const a = await seedClientWithSub(uniqueTag, secretA);
    const b = await seedClientWithSub(`OtherBeta-${Date.now()}`, secretB);

    const cmdPending = await prisma.remoteCommand.create({
      data: {
        subscriptionId: a.subscriptionId,
        commandType: 'sync_package',
        status: 'pending',
        payload: { subscriptionId: a.subscriptionId },
        createdAt: new Date('2026-06-01T10:00:00.000Z'),
      },
    });
    const cmdDelivered = await prisma.remoteCommand.create({
      data: {
        subscriptionId: a.subscriptionId,
        commandType: 'sync_package',
        status: 'delivered',
        payload: { subscriptionId: a.subscriptionId },
        sentAt: new Date('2026-06-01T10:01:00.000Z'),
        deliveredAt: new Date('2026-06-01T10:02:00.000Z'),
        createdAt: new Date('2026-06-01T10:01:00.000Z'),
      },
    });
    const cmdExecuted = await prisma.remoteCommand.create({
      data: {
        subscriptionId: b.subscriptionId,
        commandType: 'sync_package',
        status: 'executed',
        payload: { subscriptionId: b.subscriptionId },
        executedAt: new Date('2026-06-01T10:03:00.000Z'),
        createdAt: new Date('2026-06-01T10:02:00.000Z'),
      },
    });
    const cmdFailed = await prisma.remoteCommand.create({
      data: {
        subscriptionId: b.subscriptionId,
        commandType: 'kill_switch',
        status: 'failed',
        payload: { subscriptionId: b.subscriptionId, reason: 'SUSPENDED' },
        errorMessage: '[ERR] Disk full',
        executedAt: new Date('2026-06-01T10:04:00.000Z'),
        createdAt: new Date('2026-06-01T10:03:00.000Z'),
      },
    });

    // Global baseline stats
    const baselineRes = await request(app).get('/api/remote-commands');
    expect(baselineRes.status).toBe(200);
    expect(baselineRes.body.status).toBe('ok');
    const globalStats = baselineRes.body.data.stats;
    expect(globalStats.total).toBeGreaterThanOrEqual(4);
    expect(globalStats.pending).toBeGreaterThanOrEqual(1);
    expect(globalStats.executed).toBeGreaterThanOrEqual(1);
    expect(globalStats.failed).toBeGreaterThanOrEqual(1);

    // Ensure activation codes never appear in list response
    const listStr = JSON.stringify(baselineRes.body);
    expect(listStr).not.toContain(secretA);
    expect(listStr).not.toContain(secretB);

    // Search by client name + verify global stats remain unchanged despite filter
    const searchNameRes = await request(app)
      .get('/api/remote-commands')
      .query({ search: uniqueTag });
    expect(searchNameRes.status).toBe(200);
    expect(searchNameRes.body.data.total).toBe(2);
    expect(searchNameRes.body.data.stats).toEqual(globalStats);
    expect(searchNameRes.body.data.commands.map((c: { id: number }) => c.id)).toEqual([
      cmdDelivered.id,
      cmdPending.id,
    ]);

    // Search by numeric command ID
    const searchIdRes = await request(app)
      .get('/api/remote-commands')
      .query({ search: String(cmdFailed.id) });
    expect(searchIdRes.status).toBe(200);
    expect(searchIdRes.body.data.commands.some((c: { id: number }) => c.id === cmdFailed.id)).toBe(
      true
    );

    // Filter by each valid status
    for (const [status, expectedId] of [
      ['pending', cmdPending.id],
      ['delivered', cmdDelivered.id],
      ['executed', cmdExecuted.id],
      ['failed', cmdFailed.id],
    ] as const) {
      const statusRes = await request(app).get('/api/remote-commands').query({ status });
      expect(statusRes.status).toBe(200);
      expect(
        statusRes.body.data.commands.every((c: { status: string }) => c.status === status)
      ).toBe(true);
      expect(statusRes.body.data.stats).toEqual(globalStats);
      expect(
        statusRes.body.data.commands.some((c: { id: number }) => c.id === expectedId) ||
          statusRes.body.data.total > 10
      ).toBe(true);
    }

    // Pagination
    const page1 = await request(app)
      .get('/api/remote-commands')
      .query({ search: uniqueTag, page: 1, pageSize: 1 });
    expect(page1.status).toBe(200);
    expect(page1.body.data.commands).toHaveLength(1);
    expect(page1.body.data.total).toBe(2);
    expect(page1.body.data.page).toBe(1);
    expect(page1.body.data.pageSize).toBe(1);

    const page2 = await request(app)
      .get('/api/remote-commands')
      .query({ search: uniqueTag, page: 2, pageSize: 1 });
    expect(page2.status).toBe(200);
    expect(page2.body.data.commands).toHaveLength(1);
    expect(page2.body.data.commands[0].id).not.toBe(page1.body.data.commands[0].id);
  });

  it('rejects invalid query parameters with 400', async () => {
    const invalidCases = [
      { status: 'unknown' },
      { page: '0' },
      { page: '-2' },
      { page: 'abc' },
      { pageSize: '0' },
      { pageSize: '101' },
      { pageSize: 'xyz' },
    ];

    for (const query of invalidCases) {
      const res = await request(app).get('/api/remote-commands').query(query);
      expect(res.status).toBe(400);
      expect(res.body.status).toBe('error');
    }
  });

  it('returns complete command details with chronological logs, 404 for missing ID, and never exposes credentials', async () => {
    const secret = 'DETAIL-SECRET-CODE-999';
    const sub = await seedClientWithSub(`DetailClient-${Date.now()}`, secret);

    const cmd = await prisma.remoteCommand.create({
      data: {
        subscriptionId: sub.subscriptionId,
        commandType: 'sync_package',
        status: 'executed',
        payload: { subscriptionId: sub.subscriptionId, lan: { enabled: true, maxDevices: 5 } },
        sentAt: new Date('2026-06-01T10:01:00.000Z'),
        deliveredAt: new Date('2026-06-01T10:02:00.000Z'),
        executedAt: new Date('2026-06-01T10:03:00.000Z'),
      },
    });

    await prisma.subscriptionLog.create({
      data: {
        subscriptionId: sub.subscriptionId,
        clientId: sub.clientId,
        packageId: sub.packageId,
        remoteCommandId: cmd.id,
        eventType: 'command.created',
        status: 'success',
        message: 'Created',
        createdAt: new Date('2026-06-01T10:00:00.000Z'),
      },
    });
    await prisma.subscriptionLog.create({
      data: {
        subscriptionId: sub.subscriptionId,
        clientId: sub.clientId,
        packageId: sub.packageId,
        remoteCommandId: cmd.id,
        eventType: 'command.delivered',
        status: 'success',
        message: 'Delivered',
        createdAt: new Date('2026-06-01T10:02:00.000Z'),
      },
    });
    await prisma.subscriptionLog.create({
      data: {
        subscriptionId: sub.subscriptionId,
        clientId: sub.clientId,
        packageId: sub.packageId,
        remoteCommandId: cmd.id,
        eventType: 'command.executed',
        status: 'success',
        message: 'Executed',
        createdAt: new Date('2026-06-01T10:03:00.000Z'),
      },
    });

    const res = await request(app).get(`/api/remote-commands/${cmd.id}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.data).toMatchObject({
      id: cmd.id,
      subscriptionId: sub.subscriptionId,
      clientId: sub.clientId,
      domain: sub.domain,
      commandType: 'sync_package',
      status: 'executed',
    });

    const logs = res.body.data.logs as Array<{ eventType: string; createdAt: string }>;
    expect(logs.map((l) => l.eventType)).toEqual([
      'command.created',
      'command.delivered',
      'command.executed',
    ]);

    expect(JSON.stringify(res.body)).not.toContain(secret);

    const notFound = await request(app).get('/api/remote-commands/999999999');
    expect(notFound.status).toBe(404);
    expect(notFound.body.status).toBe('error');

    const badId = await request(app).get('/api/remote-commands/not-a-number');
    expect(badId.status).toBe(400);
    expect(badId.body.status).toBe('error');
  });
});
