import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../config/database';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const dbHealth = await checkDatabaseHealth();
  const statusCode = dbHealth.connected ? 200 : 503;

  res.status(statusCode).json({
    status: dbHealth.connected ? 'ok' : 'degraded',
    service: 'cloud-subscription-backend',
    timestamp: new Date().toISOString(),
    database: dbHealth.connected ? 'connected' : 'disconnected',
  });
}
