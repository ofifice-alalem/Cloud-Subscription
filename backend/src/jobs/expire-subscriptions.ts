import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { processExpiredSubscriptions } from '../services/subscription-expiration.service';

async function main(): Promise<void> {
  await connectDatabase();
  try {
    const result = await processExpiredSubscriptions();
    console.log(
      `[ExpireSubscriptionsJob] Processed ${result.expiredCount} expired subscription(s).`
    );
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[ExpireSubscriptionsJob] Failed: ${message}`);
  process.exit(1);
});
