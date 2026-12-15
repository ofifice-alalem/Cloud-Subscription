import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app';

describe('GET /api/health', () => {
  it('returns service health status and database state', async () => {
    const response = await request(app).get('/api/health');

    expect([200, 503]).toContain(response.status);
    expect(response.body).toMatchObject({
      service: 'cloud-subscription-backend',
      status: response.status === 200 ? 'ok' : 'degraded',
      database: response.status === 200 ? 'connected' : 'disconnected',
    });
    expect(typeof response.body.timestamp).toBe('string');
  });
});
