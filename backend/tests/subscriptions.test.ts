import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { prisma } from '../src/config/database';

describe('Subscriptions API (/api/clients/:clientId/subscription)', () => {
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

  async function createTestClient(name: string): Promise<number> {
    const res = await request(app).post('/api/clients').send({ name, status: 'active' });
    expect(res.status).toBe(201);
    const id = res.body.data.id as number;
    createdClientIds.push(id);
    return id;
  }

  it('creates a subscription for an existing client with independent LAN and WAN settings', async () => {
    const clientId = await createTestClient('متجر سليم للاختبار');

    const payload = {
      domain: `salim-test-${Date.now()}.local`,
      activationCode: `ACT-SALIM-${Date.now()}`,
      deviceId: `DEV-SALIM-${Date.now()}`,
      expiresAt: '2027-12-31T23:59:59.000Z',
      lanEnabled: true,
      maxLanDevices: 5,
      wanEnabled: false,
      checkIntervalMinutes: 60,
    };

    const res = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('ok');
    expect(res.body.data).toMatchObject({
      clientId,
      domain: payload.domain,
      activationCode: payload.activationCode,
      deviceId: payload.deviceId,
      status: 'active',
      bindingStatus: 'unbound',
      lanEnabled: true,
      maxLanDevices: 5,
      wanEnabled: false,
      checkIntervalMinutes: 60,
    });
    expect(typeof res.body.data.id).toBe('number');
    expect(typeof res.body.data.packageId).toBe('number');
  });

  it('retrieves a client subscription by clientId', async () => {
    const clientId = await createTestClient('متجر الاسترجاع');
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const createRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain: `get-${suffix}.local`,
        activationCode: `ACT-GET-${suffix}`,
        expiresAt: '2027-06-30T00:00:00.000Z',
        lanEnabled: true,
        maxLanDevices: 3,
        wanEnabled: true,
      });
    expect(createRes.status).toBe(201);

    const getRes = await request(app).get(`/api/clients/${clientId}/subscription`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.status).toBe('ok');
    expect(getRes.body.data).toMatchObject({
      clientId,
      domain: `get-${suffix}.local`,
      lanEnabled: true,
      maxLanDevices: 3,
      wanEnabled: true,
    });
  });

  it('rejects creating a duplicate subscription for the same client', async () => {
    const clientId = await createTestClient('عميل منع التكرار');
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const firstRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain: `dup1-${suffix}.local`,
        activationCode: `ACT-DUP1-${suffix}`,
        expiresAt: '2027-12-31T00:00:00.000Z',
      });
    expect(firstRes.status).toBe(201);

    const secondRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain: `dup2-${suffix}.local`,
        activationCode: `ACT-DUP2-${suffix}`,
        expiresAt: '2027-12-31T00:00:00.000Z',
      });

    expect(secondRes.status).toBe(409);
    expect(secondRes.body.status).toBe('error');
  });

  it('allows only one subscription when two concurrent POST requests target the same client', async () => {
    const clientId = await createTestClient('عميل التزامن');
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/clients/${clientId}/subscription`)
        .send({
          domain: `conc1-${suffix}.local`,
          activationCode: `ACT-CONC1-${suffix}`,
          expiresAt: '2027-12-31T00:00:00.000Z',
        }),
      request(app)
        .post(`/api/clients/${clientId}/subscription`)
        .send({
          domain: `conc2-${suffix}.local`,
          activationCode: `ACT-CONC2-${suffix}`,
          expiresAt: '2027-12-31T00:00:00.000Z',
        }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const count = await prisma.subscription.count({ where: { clientId } });
    expect(count).toBe(1);
  });

  it('creates a LAN-only subscription without expiresAt, and requires expiresAt when WAN is enabled', async () => {
    const lanClientId = await createTestClient('عميل LAN فقط');
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const lanRes = await request(app)
      .post(`/api/clients/${lanClientId}/subscription`)
      .send({
        domain: `lan-only-${suffix}.local`,
        activationCode: `ACT-LAN-${suffix}`,
        lanEnabled: true,
        maxLanDevices: 4,
        wanEnabled: false,
      });

    expect(lanRes.status).toBe(201);
    expect(lanRes.body.data.expiresAt).toBeNull();
    expect(lanRes.body.data.wanEnabled).toBe(false);

    const wanClientId = await createTestClient('عميل WAN بدون تاريخ');
    const wanInvalidRes = await request(app)
      .post(`/api/clients/${wanClientId}/subscription`)
      .send({
        domain: `wan-no-exp-${suffix}.local`,
        activationCode: `ACT-WAN-${suffix}`,
        wanEnabled: true,
      });

    expect(wanInvalidRes.status).toBe(400);
    expect(wanInvalidRes.body.status).toBe('error');
  });

  it('updates LAN settings independently without affecting WAN, and updates WAN independently', async () => {
    const clientId = await createTestClient('عميل تحديث الخدمات');
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const createRes = await request(app)
      .post(`/api/clients/${clientId}/subscription`)
      .send({
        domain: `srv-${suffix}.local`,
        activationCode: `ACT-SRV-${suffix}`,
        expiresAt: '2027-12-31T00:00:00.000Z',
        lanEnabled: true,
        maxLanDevices: 2,
        wanEnabled: false,
      });
    expect(createRes.status).toBe(201);

    // Update LAN only
    const lanRes = await request(app)
      .patch(`/api/clients/${clientId}/subscription`)
      .send({
        maxLanDevices: 8,
      });

    expect(lanRes.status).toBe(200);
    expect(lanRes.body.data).toMatchObject({
      lanEnabled: true,
      maxLanDevices: 8,
      wanEnabled: false,
    });

    // Update WAN only
    const wanRes = await request(app)
      .patch(`/api/clients/${clientId}/subscription`)
      .send({
        wanEnabled: true,
        checkIntervalMinutes: 30,
      });

    expect(wanRes.status).toBe(200);
    expect(wanRes.body.data).toMatchObject({
      lanEnabled: true,
      maxLanDevices: 8,
      wanEnabled: true,
      checkIntervalMinutes: 30,
    });
  });

  it('ensures updating one client subscription settings does not affect another client', async () => {
    const clientA = await createTestClient('العميل أ');
    const clientB = await createTestClient('العميل ب');
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const resA = await request(app)
      .post(`/api/clients/${clientA}/subscription`)
      .send({
        domain: `a-${suffix}.local`,
        activationCode: `ACT-A-${suffix}`,
        expiresAt: '2027-12-31T00:00:00.000Z',
        lanEnabled: true,
        maxLanDevices: 5,
        wanEnabled: false,
      });
    const resB = await request(app)
      .post(`/api/clients/${clientB}/subscription`)
      .send({
        domain: `b-${suffix}.local`,
        activationCode: `ACT-B-${suffix}`,
        expiresAt: '2027-12-31T00:00:00.000Z',
        lanEnabled: true,
        maxLanDevices: 2,
        wanEnabled: true,
      });
    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);

    const patchA = await request(app)
      .patch(`/api/clients/${clientA}/subscription`)
      .send({
        maxLanDevices: 12,
        wanEnabled: true,
        status: 'suspended',
      });
    expect(patchA.status).toBe(200);

    const getB = await request(app).get(`/api/clients/${clientB}/subscription`);
    expect(getB.status).toBe(200);
    expect(getB.body.data).toMatchObject({
      clientId: clientB,
      maxLanDevices: 2,
      wanEnabled: true,
      status: 'active',
    });
  });

  it('handles non-existent clients, missing subscriptions, and invalid input properly', async () => {
    const nonExistentGet = await request(app).get('/api/clients/999999999/subscription');
    expect(nonExistentGet.status).toBe(404);
    expect(nonExistentGet.body.status).toBe('error');

    const nonExistentCreate = await request(app)
      .post('/api/clients/999999999/subscription')
      .send({
        domain: 'missing-client.local',
        activationCode: 'ACT-MISSING',
        expiresAt: '2027-12-31T00:00:00.000Z',
      });
    expect(nonExistentCreate.status).toBe(404);

    const clientWithoutSub = await createTestClient('عميل بدون اشتراك');
    const missingSubGet = await request(app).get(`/api/clients/${clientWithoutSub}/subscription`);
    expect(missingSubGet.status).toBe(404);

    const invalidCreate = await request(app)
      .post(`/api/clients/${clientWithoutSub}/subscription`)
      .send({
        domain: '',
        maxLanDevices: -5,
      });
    expect(invalidCreate.status).toBe(400);
    expect(invalidCreate.body.status).toBe('error');
  });
});
