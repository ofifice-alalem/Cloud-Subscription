import express, { NextFunction, Request, Response } from 'express';
import { env, validateEnv } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import routes from './routes';
import { processExpiredSubscriptions } from './services/subscription-expiration.service';

const app = express();

app.use(express.json());
app.use('/api', routes);

// Centralized error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(`[Error] ${err.message}`);
  res.status(500).json({
    status: 'error',
    message: env.nodeEnv === 'production' ? 'Internal server error' : err.message,
  });
});

async function startServer(): Promise<void> {
  try {
    validateEnv();
    await connectDatabase();
    console.log('Database connection established.');

    const server = app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port}`);
    });

    let expirationRunning = false;
    const runExpirationSweep = async () => {
      if (expirationRunning) return;
      expirationRunning = true;
      try {
        const result = await processExpiredSubscriptions();
        if (result.expiredCount > 0) {
          console.log(
            `[ExpirationSweep] Automatically expired ${result.expiredCount} subscription(s).`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        console.error(`[ExpirationSweep] Error: ${msg}`);
      } finally {
        expirationRunning = false;
      }
    };

    void runExpirationSweep();
    const expirationTimer = setInterval(() => {
      void runExpirationSweep();
    }, 60_000);
    expirationTimer.unref();

    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}. Shutting down gracefully...`);
      clearInterval(expirationTimer);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Startup error';
    console.error(`Failed to start server: ${message}`);
    await disconnectDatabase();
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

export default app;
