import { Prisma } from '@prisma/client';
import canonicalize from 'canonicalize';
import { Request, Response } from 'express';
import { prisma } from '../config/database';
import {
  signCommandEnvelope,
  signEndpointResponse,
  SigningConfigurationError,
} from '../services/signing.service';
import { parseClientId } from '../validators/client.validator';

function areExecutionResultsEqual(persisted: unknown, incoming: unknown): boolean {
  if (persisted === undefined || incoming === undefined) {
    return false;
  }
  const canonicalPersisted = canonicalize(persisted);
  const canonicalIncoming = canonicalize(incoming);
  return (
    typeof canonicalPersisted === 'string' &&
    typeof canonicalIncoming === 'string' &&
    canonicalPersisted === canonicalIncoming
  );
}

function computeNextCheckAt(serverNow: Date, checkIntervalMinutes: number): string {
  return new Date(serverNow.getTime() + checkIntervalMinutes * 60_000).toISOString();
}

async function runTransactionWithRetry<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await prisma.$transaction(fn);
    } catch (error) {
      const isWriteConflict =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (!isWriteConflict || attempt >= maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 15 * attempt));
    }
  }
}

function sendLocalError(
  res: Response,
  statusCode: number,
  errorCode: string,
  message: string
): void {
  res.status(statusCode).json({
    status: 'error',
    errorCode,
    message,
  });
}

function handleLocalControllerError(res: Response, error: unknown): void {
  if (error instanceof SigningConfigurationError) {
    console.error(`[LocalController] Signing configuration error: ${error.message}`);
    sendLocalError(res, 500, 'INTERNAL_SERVER_ERROR', 'Internal server error');
    return;
  }

  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[LocalController] ${message}`);
  sendLocalError(res, 500, 'INTERNAL_SERVER_ERROR', 'Internal server error');
}

export async function syncSubscription(req: Request, res: Response): Promise<void> {
  const ctx = req.localContext;
  if (!ctx) {
    sendLocalError(res, 401, 'INVALID_CREDENTIALS', 'Invalid domain or activation code');
    return;
  }

  try {
    const now = new Date();
    const serverTime = now.toISOString();
    const nextCheckAt = computeNextCheckAt(now, ctx.package.checkIntervalMinutes);

    const pendingCommandsCount = await prisma.remoteCommand.count({
      where: {
        subscriptionId: ctx.subscription.id,
        status: { in: ['pending', 'delivered'] },
      },
    });

    const signed = signEndpointResponse({
      endpoint: '/api/local/subscription/sync',
      serverTime,
      nextCheckAt,
      data: {
        subscription: {
          id: ctx.subscription.id,
          clientId: ctx.subscription.clientId,
          status: ctx.subscription.status,
          bindingStatus: ctx.subscription.bindingStatus,
          startsAt: ctx.subscription.startsAt.toISOString(),
          expiresAt: ctx.subscription.expiresAt ? ctx.subscription.expiresAt.toISOString() : null,
          lan: {
            enabled: ctx.package.lanEnabled,
            maxDevices: ctx.package.maxLanDevices,
          },
          wan: {
            enabled: ctx.package.wanEnabled,
            checkIntervalMinutes: ctx.package.checkIntervalMinutes,
          },
        },
        pendingCommandsCount,
      },
    });

    await prisma.subscriptionLog.create({
      data: {
        subscriptionId: ctx.subscription.id,
        clientId: ctx.subscription.clientId,
        packageId: ctx.package.id,
        eventType: 'api.local.sync',
        status: 'success',
        message: 'Local subscription sync completed',
        metadata: {
          domain: ctx.subscription.domain,
          deviceId: ctx.deviceId,
          bindingChanged: false,
        },
      },
    });

    res.status(200).json(signed);
  } catch (error) {
    handleLocalControllerError(res, error);
  }
}

export async function wanCheck(req: Request, res: Response): Promise<void> {
  const ctx = req.localContext;
  if (!ctx) {
    sendLocalError(res, 401, 'INVALID_CREDENTIALS', 'Invalid domain or activation code');
    return;
  }

  try {
    const now = new Date();
    const serverTime = now.toISOString();
    const nextCheckAt = computeNextCheckAt(now, ctx.package.checkIntervalMinutes);

    let allowed = true;
    let reason:
      | 'ACTIVE'
      | 'WAN_DISABLED'
      | 'SUBSCRIPTION_EXPIRED'
      | 'SUBSCRIPTION_SUSPENDED'
      | 'CLIENT_SUSPENDED' = 'ACTIVE';

    if (ctx.client.status === 'suspended') {
      allowed = false;
      reason = 'CLIENT_SUSPENDED';
    } else if (ctx.subscription.status === 'suspended') {
      allowed = false;
      reason = 'SUBSCRIPTION_SUSPENDED';
    } else if (
      ctx.subscription.status === 'expired' ||
      (ctx.subscription.expiresAt !== null && ctx.subscription.expiresAt.getTime() <= now.getTime())
    ) {
      allowed = false;
      reason = 'SUBSCRIPTION_EXPIRED';
    } else if (!ctx.package.wanEnabled) {
      allowed = false;
      reason = 'WAN_DISABLED';
    }

    const pendingCommandsCount = await prisma.remoteCommand.count({
      where: {
        subscriptionId: ctx.subscription.id,
        status: { in: ['pending', 'delivered'] },
      },
    });

    const signed = signEndpointResponse({
      endpoint: '/api/local/wan-check',
      serverTime,
      nextCheckAt,
      data: {
        allowed,
        reason,
        validUntil: allowed ? nextCheckAt : null,
        subscription: {
          id: ctx.subscription.id,
          status: ctx.subscription.status,
          expiresAt: ctx.subscription.expiresAt ? ctx.subscription.expiresAt.toISOString() : null,
          wanEnabled: ctx.package.wanEnabled,
          checkIntervalMinutes: ctx.package.checkIntervalMinutes,
        },
        pendingCommandsCount,
      },
    });

    await prisma.subscriptionLog.create({
      data: {
        subscriptionId: ctx.subscription.id,
        clientId: ctx.subscription.clientId,
        packageId: ctx.package.id,
        eventType: 'api.local.wan_check',
        status: allowed ? 'success' : 'rejected',
        message: allowed ? 'WAN access allowed' : `WAN access denied: ${reason}`,
        metadata: {
          allowed,
          reason,
          domain: ctx.subscription.domain,
          deviceId: ctx.deviceId,
        },
      },
    });

    res.status(200).json(signed);
  } catch (error) {
    handleLocalControllerError(res, error);
  }
}

export async function getPendingCommands(req: Request, res: Response): Promise<void> {
  const ctx = req.localContext;
  if (!ctx) {
    sendLocalError(res, 401, 'INVALID_CREDENTIALS', 'Invalid domain or activation code');
    return;
  }

  try {
    const now = new Date();
    const serverTime = now.toISOString();
    const nextCheckAt = computeNextCheckAt(now, ctx.package.checkIntervalMinutes);

    const commands = await prisma.remoteCommand.findMany({
      where: {
        subscriptionId: ctx.subscription.id,
        status: { in: ['pending', 'delivered'] },
      },
      orderBy: { id: 'asc' },
      take: 20,
    });

    const unsentIds = commands
      .filter((cmd) => cmd.status === 'pending' && cmd.sentAt === null)
      .map((cmd) => cmd.id);

    if (unsentIds.length > 0) {
      await prisma.remoteCommand.updateMany({
        where: { id: { in: unsentIds }, sentAt: null },
        data: { sentAt: now },
      });
    }

    const signedCommands = commands.map((cmd) =>
      signCommandEnvelope(
        {
          commandId: cmd.id,
          type: cmd.commandType,
          status: cmd.status,
          subscriptionId: cmd.subscriptionId,
          createdAt: cmd.createdAt.toISOString(),
          payload: cmd.payload,
        },
        serverTime
      )
    );

    res.status(200).json({
      status: 'ok',
      serverTime,
      nextCheckAt,
      data: {
        commands: signedCommands,
      },
    });
  } catch (error) {
    handleLocalControllerError(res, error);
  }
}

export async function acknowledgeCommandDelivered(req: Request, res: Response): Promise<void> {
  const ctx = req.localContext;
  if (!ctx) {
    sendLocalError(res, 401, 'INVALID_CREDENTIALS', 'Invalid domain or activation code');
    return;
  }

  const commandId = parseClientId(req.params.commandId);
  if (commandId === null) {
    sendLocalError(res, 400, 'VALIDATION_ERROR', 'Invalid command ID');
    return;
  }

  try {
    const now = new Date();
    const serverTime = now.toISOString();
    const receivedAt =
      typeof req.body?.receivedAt === 'string' ? req.body.receivedAt : serverTime;

    const outcome = await runTransactionWithRetry(async (tx) => {
      const updatedCount = await tx.remoteCommand.updateMany({
        where: {
          id: commandId,
          subscriptionId: ctx.subscription.id,
          status: 'pending',
        },
        data: {
          status: 'delivered',
          deliveredAt: now,
        },
      });

      if (updatedCount.count === 1) {
        const updated = await tx.remoteCommand.findUnique({
          where: { id: commandId },
        });

        await tx.subscriptionLog.create({
          data: {
            subscriptionId: ctx.subscription.id,
            clientId: ctx.subscription.clientId,
            packageId: ctx.package.id,
            remoteCommandId: commandId,
            eventType: 'command.delivered',
            status: 'success',
            message: 'Command receipt acknowledged by local system',
            metadata: { receivedAt },
          },
        });

        return { kind: 'ok' as const, command: updated! };
      }

      const current = await tx.remoteCommand.findFirst({
        where: {
          id: commandId,
          subscriptionId: ctx.subscription.id,
        },
      });

      if (!current) {
        return { kind: 'not_found' as const };
      }

      return { kind: 'ok' as const, command: current };
    });

    if (outcome.kind === 'not_found') {
      sendLocalError(res, 404, 'COMMAND_NOT_FOUND', 'Command not found');
      return;
    }

    res.status(200).json({
      status: 'ok',
      serverTime,
      data: {
        commandId: outcome.command.id,
        status: outcome.command.status,
        deliveredAt: (outcome.command.deliveredAt ?? now).toISOString(),
      },
    });
  } catch (error) {
    handleLocalControllerError(res, error);
  }
}

export async function reportCommandExecuted(req: Request, res: Response): Promise<void> {
  const ctx = req.localContext;
  if (!ctx) {
    sendLocalError(res, 401, 'INVALID_CREDENTIALS', 'Invalid domain or activation code');
    return;
  }

  const commandId = parseClientId(req.params.commandId);
  if (commandId === null) {
    sendLocalError(res, 400, 'VALIDATION_ERROR', 'Invalid command ID');
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const status = body?.status;
  const result = body?.result as Record<string, unknown> | undefined;

  if (
    (status !== 'executed' && status !== 'failed') ||
    !result ||
    typeof result !== 'object' ||
    typeof result.success !== 'boolean'
  ) {
    sendLocalError(
      res,
      400,
      'VALIDATION_ERROR',
      'status (executed|failed) and result.success (boolean) are required'
    );
    return;
  }

  if ((status === 'executed' && !result.success) || (status === 'failed' && result.success)) {
    sendLocalError(
      res,
      400,
      'VALIDATION_ERROR',
      'result.success must match status (true for executed, false for failed)'
    );
    return;
  }

  if (status === 'failed' && (typeof result.message !== 'string' || !result.message.trim())) {
    sendLocalError(
      res,
      400,
      'VALIDATION_ERROR',
      'result.message is required when status is failed'
    );
    return;
  }

  try {
    const now = new Date();
    const serverTime = now.toISOString();
    const errorCode =
      typeof result.errorCode === 'string' && result.errorCode.trim()
        ? result.errorCode.trim()
        : 'EXECUTION_FAILED';
    const resultMessage =
      typeof result.message === 'string' ? result.message.trim() : 'Command executed';
    const executedAtMeta =
      typeof body?.executedAt === 'string' ? body.executedAt : serverTime;

    const outcome = await runTransactionWithRetry(async (tx) => {
      const updatedCount = await tx.remoteCommand.updateMany({
        where: {
          id: commandId,
          subscriptionId: ctx.subscription.id,
          status: { in: ['pending', 'delivered'] },
        },
        data: {
          status,
          executedAt: now,
          ...(status === 'failed' ? { errorMessage: `[${errorCode}] ${resultMessage}` } : {}),
        },
      });

      if (updatedCount.count === 1) {
        await tx.remoteCommand.updateMany({
          where: {
            id: commandId,
            deliveredAt: null,
          },
          data: {
            deliveredAt: now,
          },
        });

        await tx.subscriptionLog.create({
          data: {
            subscriptionId: ctx.subscription.id,
            clientId: ctx.subscription.clientId,
            packageId: ctx.package.id,
            remoteCommandId: commandId,
            eventType: status === 'executed' ? 'command.executed' : 'command.failed',
            status: status === 'executed' ? 'success' : 'failed',
            message: resultMessage,
            metadata: {
              executedAt: executedAtMeta,
              result: result as Prisma.InputJsonValue,
            },
          },
        });

        const finalized = await tx.remoteCommand.findUnique({
          where: { id: commandId },
        });

        return { kind: 'ok' as const, command: finalized! };
      }

      const current = await tx.remoteCommand.findFirst({
        where: {
          id: commandId,
          subscriptionId: ctx.subscription.id,
        },
      });

      if (!current) {
        return { kind: 'not_found' as const };
      }

      if (current.status === status) {
        const expectedEventType =
          status === 'executed' ? 'command.executed' : 'command.failed';
        const existingLog = await tx.subscriptionLog.findFirst({
          where: {
            remoteCommandId: commandId,
            eventType: expectedEventType,
          },
          orderBy: { id: 'asc' },
        });
        const persistedResult =
          existingLog?.metadata &&
          typeof existingLog.metadata === 'object' &&
          !Array.isArray(existingLog.metadata)
            ? (existingLog.metadata as Record<string, unknown>).result
            : undefined;

        if (areExecutionResultsEqual(persistedResult, result)) {
          return { kind: 'ok' as const, command: current };
        }
      }

      return { kind: 'conflict' as const };
    });

    if (outcome.kind === 'not_found') {
      sendLocalError(res, 404, 'COMMAND_NOT_FOUND', 'Command not found');
      return;
    }

    if (outcome.kind === 'conflict') {
      sendLocalError(
        res,
        409,
        'COMMAND_ALREADY_FINALIZED',
        'Command has already reached a different final status'
      );
      return;
    }

    res.status(200).json({
      status: 'ok',
      serverTime,
      data: {
        commandId: outcome.command.id,
        status: outcome.command.status,
        executedAt: (outcome.command.executedAt ?? now).toISOString(),
      },
    });
  } catch (error) {
    handleLocalControllerError(res, error);
  }
}
