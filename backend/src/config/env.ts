import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  cloudSigningPrivateKey: process.env.CLOUD_SIGNING_PRIVATE_KEY || '',
  cloudSigningKeyId: process.env.CLOUD_SIGNING_KEY_ID || '',
};

export function validateEnv(): void {
  if (!env.databaseUrl) {
    throw new Error('Missing required environment variable: DATABASE_URL');
  }
}
