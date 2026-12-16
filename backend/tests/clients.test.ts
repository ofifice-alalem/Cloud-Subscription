import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { prisma } from '../src/config/database';

describe('Clients API (/api/clients)', () => {
  const createdClientIds: number[] = [];

  afterAll(async () => {
    if (createdClientIds.length > 0) {
      await prisma.client.deleteMany({
        where: { id: { in: createdClientIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('lists clients with 200 and an array payload', async () => {
    const response = await request(app).get('/api/clients');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(Array.isArray(response.body.data)).toBe(true);
  });

  it('creates a valid client with 201 and returns Prisma Client fields', async () => {
    const payload = {
      name: 'متجر الاختبار السحابي',
      phone: '0912345678',
      email: 'test-shop@example.com',
      status: 'active',
      notes: 'عميل تجريبي لاختبار API',
    };

    const response = await request(app).post('/api/clients').send(payload);

    expect(response.status).toBe(201);
    expect(response.body.status).toBe('ok');
    expect(response.body.data).toMatchObject({
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      status: 'active',
      notes: payload.notes,
    });
    expect(typeof response.body.data.id).toBe('number');
    expect(typeof response.body.data.createdAt).toBe('string');
    expect(typeof response.body.data.updatedAt).toBe('string');

    createdClientIds.push(response.body.data.id);
  });

  it('retrieves an existing client by ID', async () => {
    const createRes = await request(app).post('/api/clients').send({
      name: 'متجر الاستعلام',
      status: 'active',
    });
    expect(createRes.status).toBe(201);
    const clientId = createRes.body.data.id as number;
    createdClientIds.push(clientId);

    const response = await request(app).get(`/api/clients/${clientId}`);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.data.id).toBe(clientId);
    expect(response.body.data.name).toBe('متجر الاستعلام');
  });

  it('returns 404 for a non-existent client ID and 400 for an invalid ID', async () => {
    const notFoundRes = await request(app).get('/api/clients/999999999');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body).toEqual({
      status: 'error',
      message: 'Client not found',
    });

    const invalidIdRes = await request(app).get('/api/clients/abc');
    expect(invalidIdRes.status).toBe(400);
    expect(invalidIdRes.body.status).toBe('error');
  });

  it('rejects invalid input (missing name, invalid email, invalid status, or DB-managed fields)', async () => {
    const missingNameRes = await request(app).post('/api/clients').send({
      phone: '0910000000',
    });
    expect(missingNameRes.status).toBe(400);
    expect(missingNameRes.body.status).toBe('error');

    const invalidEmailRes = await request(app).post('/api/clients').send({
      name: 'عميل ببريد خاطئ',
      email: 'not-an-email',
    });
    expect(invalidEmailRes.status).toBe(400);
    expect(invalidEmailRes.body.status).toBe('error');

    const invalidStatusRes = await request(app).post('/api/clients').send({
      name: 'عميل بحالة خاطئة',
      status: 'deleted',
    });
    expect(invalidStatusRes.status).toBe(400);
    expect(invalidStatusRes.body.status).toBe('error');

    const dbManagedFieldRes = await request(app).post('/api/clients').send({
      id: 12345,
      name: 'عميل بحقل محمي',
    });
    expect(dbManagedFieldRes.status).toBe(400);
    expect(dbManagedFieldRes.body.status).toBe('error');
  });

  it('updates an existing client without affecting other clients', async () => {
    const firstRes = await request(app).post('/api/clients').send({
      name: 'العميل الأول',
      phone: '0911111111',
      status: 'active',
    });
    const secondRes = await request(app).post('/api/clients').send({
      name: 'العميل الثاني',
      phone: '0922222222',
      status: 'active',
    });

    expect(firstRes.status).toBe(201);
    expect(secondRes.status).toBe(201);

    const firstId = firstRes.body.data.id as number;
    const secondId = secondRes.body.data.id as number;
    createdClientIds.push(firstId, secondId);

    const updateRes = await request(app).patch(`/api/clients/${firstId}`).send({
      name: 'العميل الأول - محدّث',
      status: 'suspended',
      notes: 'تم الإيقاف مؤقتاً',
    });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.status).toBe('ok');
    expect(updateRes.body.data).toMatchObject({
      id: firstId,
      name: 'العميل الأول - محدّث',
      phone: '0911111111',
      status: 'suspended',
      notes: 'تم الإيقاف مؤقتاً',
    });

    const secondAfterRes = await request(app).get(`/api/clients/${secondId}`);
    expect(secondAfterRes.status).toBe(200);
    expect(secondAfterRes.body.data).toMatchObject({
      id: secondId,
      name: 'العميل الثاني',
      phone: '0922222222',
      status: 'active',
    });
  });
});
