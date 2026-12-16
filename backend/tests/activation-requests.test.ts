import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { prisma } from '../src/config/database';

describe('Activation Requests Onboarding Flow', () => {
  const createdRequestIds: number[] = [];
  const createdClientIds: number[] = [];

  afterAll(async () => {
    if (createdRequestIds.length > 0) {
      await prisma.activationRequest.deleteMany({
        where: { id: { in: createdRequestIds } },
      });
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

  it('completes full onboarding: local request -> cloud issue code -> local confirm -> creates client & bound subscription', async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const deviceId = `NEW-POS-${suffix}-5532`;
    const phone = '0915555532';

    const submitRes = await request(app)
      .post('/api/local/activation-requests')
      .send({ deviceId, phone, clientName: `متجر ${suffix}` });

    expect(submitRes.status).toBe(201);
    const reqId = submitRes.body.data.id as number;
    createdRequestIds.push(reqId);
    expect(submitRes.body.data.deviceLast4).toBe('5532');
    expect(submitRes.body.data.status).toBe('pending');

    // Cloud admin lists requests and sees the pending request
    const listRes = await request(app).get('/api/activation-requests');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((r: { id: number }) => r.id === reqId)).toBe(true);

    // Cloud admin issues pairing code + domain
    const domain = `onboard-${suffix}.example.test`;
    const issueRes = await request(app)
      .post(`/api/activation-requests/${reqId}/issue-code`)
      .send({
        domain,
        expiryMinutes: 15,
        lanEnabled: true,
        maxLanDevices: 4,
        wanEnabled: true,
        checkIntervalMinutes: 10,
      });
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.data.status).toBe('code_issued');
    const pairingCode = issueRes.body.data.pairingCode as string;
    expect(pairingCode).toMatch(/^PAIR-/);

    // Local system checks status and NEVER receives the pairingCode
    const statusRes = await request(app)
      .get(`/api/local/activation-requests/${reqId}`)
      .query({ deviceId });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.status).toBe('code_issued');
    expect(statusRes.body.data.domain).toBe(domain);
    expect(statusRes.body.data.pairingCode).toBeUndefined();
    expect(JSON.stringify(statusRes.body)).not.toContain(pairingCode);

    // Wrong pairing code is rejected
    const wrongRes = await request(app)
      .post(`/api/local/activation-requests/${reqId}/confirm`)
      .send({ deviceId, pairingCode: 'PAIR-WRONG-CODE' });
    expect(wrongRes.status).toBe(401);
    expect(wrongRes.body.errorCode).toBe('INVALID_CREDENTIALS');

    // Correct pairing code creates client, package, and bound subscription with >= 128-bit permanent credential
    const confirmRes = await request(app)
      .post(`/api/local/activation-requests/${reqId}/confirm`)
      .send({ deviceId, pairingCode });
    expect(confirmRes.status).toBe(200);
    const clientId = confirmRes.body.data.clientId as number;
    createdClientIds.push(clientId);

    expect(confirmRes.body.data.domain).toBe(domain);
    expect(confirmRes.body.data.deviceId).toBe(deviceId);
    expect(confirmRes.body.data.bindingStatus).toBe('bound');
    expect(confirmRes.body.data.activationCode).toMatch(/^ACT-[0-9A-F]{32}$/);

    // Reusing an already consumed pairing code is rejected with 409
    const reuseRes = await request(app)
      .post(`/api/local/activation-requests/${reqId}/confirm`)
      .send({ deviceId, pairingCode });
    expect(reuseRes.status).toBe(409);
    expect(reuseRes.body.errorCode).toBe('INVALID_STATE');

    const createdClient = await prisma.client.findUnique({ where: { id: clientId } });
    expect(createdClient?.phone).toBe(phone);

    const createdSub = await prisma.subscription.findUnique({ where: { clientId } });
    expect(createdSub?.deviceId).toBe(deviceId);
    expect(createdSub?.bindingStatus).toBe('bound');
  });

  it('marks expired pairing code as expired and rejects confirmation without creating client', async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const deviceId = `EXP-POS-${suffix}-9876`;

    const submitRes = await request(app)
      .post('/api/local/activation-requests')
      .send({ deviceId, phone: '0920009876' });
    expect(submitRes.status).toBe(201);
    const reqId = submitRes.body.data.id as number;
    createdRequestIds.push(reqId);

    const issueRes = await request(app)
      .post(`/api/activation-requests/${reqId}/issue-code`)
      .send({ domain: `exp-${suffix}.example.test`, expiryMinutes: 15 });
    expect(issueRes.status).toBe(200);
    const pairingCode = issueRes.body.data.pairingCode as string;

    // Force expiry in DB
    await prisma.activationRequest.update({
      where: { id: reqId },
      data: { expiresAt: new Date('2020-01-01T00:00:00.000Z') },
    });

    const confirmRes = await request(app)
      .post(`/api/local/activation-requests/${reqId}/confirm`)
      .send({ deviceId, pairingCode });
    expect(confirmRes.status).toBe(401);
    expect(confirmRes.body.errorCode).toBe('ACTIVATION_CODE_EXPIRED');

    const updated = await prisma.activationRequest.findUnique({ where: { id: reqId } });
    expect(updated?.status).toBe('expired');
    expect(updated?.clientId).toBeNull();
  });

  it('invalidates previous pairing code when reissued, enforces brute-force limit, and handles concurrent confirmations atomically', async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const deviceId = `CONC-POS-${suffix}-4321`;

    const submitRes = await request(app)
      .post('/api/local/activation-requests')
      .send({ deviceId, phone: '0910004321' });
    expect(submitRes.status).toBe(201);
    const reqId = submitRes.body.data.id as number;
    createdRequestIds.push(reqId);

    const domain = `conc-onboard-${suffix}.example.test`;
    const issue1 = await request(app)
      .post(`/api/activation-requests/${reqId}/issue-code`)
      .send({ domain, expiryMinutes: 15 });
    expect(issue1.status).toBe(200);
    const firstCode = issue1.body.data.pairingCode as string;

    // Reissue a second code -> invalidates firstCode
    const issue2 = await request(app)
      .post(`/api/activation-requests/${reqId}/issue-code`)
      .send({ domain, expiryMinutes: 15 });
    expect(issue2.status).toBe(200);
    const secondCode = issue2.body.data.pairingCode as string;
    expect(secondCode).not.toBe(firstCode);

    const oldCodeRes = await request(app)
      .post(`/api/local/activation-requests/${reqId}/confirm`)
      .send({ deviceId, pairingCode: firstCode });
    expect(oldCodeRes.status).toBe(401);
    expect(oldCodeRes.body.errorCode).toBe('INVALID_CREDENTIALS');

    // Concurrent confirmations with the valid secondCode -> only one succeeds
    const [conc1, conc2] = await Promise.all([
      request(app)
        .post(`/api/local/activation-requests/${reqId}/confirm`)
        .send({ deviceId, pairingCode: secondCode }),
      request(app)
        .post(`/api/local/activation-requests/${reqId}/confirm`)
        .send({ deviceId, pairingCode: secondCode }),
    ]);

    const statuses = [conc1.status, conc2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const winner = conc1.status === 200 ? conc1 : conc2;
    const winnerClientId = winner.body.data.clientId as number;
    createdClientIds.push(winnerClientId);

    // Rate limit brute-force protection on a separate request
    const bruteSubmit = await request(app)
      .post('/api/local/activation-requests')
      .send({ deviceId: `BRUTE-${suffix}`, phone: '0911111111' });
    const bruteId = bruteSubmit.body.data.id as number;
    createdRequestIds.push(bruteId);

    await request(app)
      .post(`/api/activation-requests/${bruteId}/issue-code`)
      .send({ domain: `brute-${suffix}.example.test`, expiryMinutes: 15 })
      .expect(200);

    for (let i = 0; i < 5; i++) {
      const attempt = await request(app)
        .post(`/api/local/activation-requests/${bruteId}/confirm`)
        .send({ deviceId: `BRUTE-${suffix}`, pairingCode: 'PAIR-BAD0-0000' });
      expect(attempt.status).toBe(401);
    }

    const lockedRes = await request(app)
      .post(`/api/local/activation-requests/${bruteId}/confirm`)
      .send({ deviceId: `BRUTE-${suffix}`, pairingCode: 'PAIR-BAD0-0000' });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.errorCode).toBe('TOO_MANY_REQUESTS');
  });
});
