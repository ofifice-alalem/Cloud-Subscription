import 'dotenv/config';
import { describe, expect, it } from 'vitest';
import { prisma } from '../src/config/database';

const EXPECTED_TABLES = [
  'clients',
  'packages',
  'subscriptions',
  'remote_commands',
  'subscription_logs',
] as const;

describe('Cloud database schema', () => {
  it('connects to MariaDB and has all five approved tables with Prisma models', async () => {
    const ping = await prisma.$queryRaw<Array<{ ok: number | bigint }>>`SELECT 1 AS ok`;
    expect(Number(ping[0]?.ok)).toBe(1);

    const rows = await prisma.$queryRaw<Array<{ tableName: string }>>`
      SELECT TABLE_NAME AS tableName
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_TYPE = 'BASE TABLE'
    `;
    const tableNames = rows.map((row) => row.tableName);

    for (const expectedTable of EXPECTED_TABLES) {
      expect(tableNames).toContain(expectedTable);
    }

    const [clientsCount, packagesCount, subscriptionsCount, commandsCount, logsCount] =
      await Promise.all([
        prisma.client.count(),
        prisma.package.count(),
        prisma.subscription.count(),
        prisma.remoteCommand.count(),
        prisma.subscriptionLog.count(),
      ]);

    expect(clientsCount).toBeGreaterThanOrEqual(0);
    expect(packagesCount).toBeGreaterThanOrEqual(0);
    expect(subscriptionsCount).toBeGreaterThanOrEqual(0);
    expect(commandsCount).toBeGreaterThanOrEqual(0);
    expect(logsCount).toBeGreaterThanOrEqual(0);
  });
});
