import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Establishes and verifies the initial database connection.
 */
export async function connectDatabase(): Promise<void> {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    throw new Error(`Database connection failed: ${message}`);
  }
}

/**
 * Gracefully disconnects the Prisma Client.
 */
export async function disconnectDatabase(): Promise<void> {
  try {
    await prisma.$disconnect();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown disconnect error';
    console.error(`Error disconnecting from database: ${message}`);
  }
}

/**
 * Checks whether the database connection is currently healthy.
 */
export async function checkDatabaseHealth(): Promise<{ connected: boolean; error?: string }> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { connected: true };
  } catch {
    return {
      connected: false,
      error: 'Database connection unavailable',
    };
  }
}
