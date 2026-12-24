import { Package, Prisma, Subscription } from '@prisma/client';
import { Request, Response } from 'express';
import { prisma } from '../config/database';
import {
  enqueueKillSwitchCommand,
  enqueueSyncPackageCommand,
} from '../services/remote-commands.service';
import { wakeLocalClient } from '../services/client-wake.service';
import { expireSubscriptionIfOverdue } from '../services/subscription-expiration.service';
import { parseClientId } from '../validators/client.validator';
import {
  validateCreateSubscriptionInput,
  validateUpdateSubscriptionInput,
} from '../validators/subscription.validator';

type SubscriptionWithPackage = Subscription & {
  package: Package;
  remoteCommands?: Array<{
    id: number;
    commandType: string;
    status: string;
    errorMessage: string | null;
    createdAt: Date;
    deliveredAt: Date | null;
    executedAt: Date | null;
  }>;
};

const latestCommandSelect = {
  id: true,
  commandType: true,
  status: true,
  errorMessage: true,
  createdAt: true,
  deliveredAt: true,
  executedAt: true,
} as const;

interface SubscriptionSyncTimestamps {
  lastCommandReceivedAt: Date | null;
  lastSyncedAt: Date | null;
}

async function fetchSubscriptionSyncTimestamps(
  subscriptionId: number
): Promise<SubscriptionSyncTimestamps> {
  const [lastDelivered, lastExecuted] = await Promise.all([
    prisma.remoteCommand.findFirst({
      where: { subscriptionId, deliveredAt: { not: null } },
      orderBy: [{ deliveredAt: 'desc' }, { id: 'desc' }],
      select: { deliveredAt: true },
    }),
    prisma.remoteCommand.findFirst({
      where: { subscriptionId, status: 'executed', executedAt: { not: null } },
      orderBy: [{ executedAt: 'desc' }, { id: 'desc' }],
      select: { executedAt: true },
    }),
  ]);

  return {
    lastCommandReceivedAt: lastDelivered?.deliveredAt ?? null,
    lastSyncedAt: lastExecuted?.executedAt ?? null,
  };
}

function formatSubscriptionResponse(
  record: SubscriptionWithPackage,
  syncTimestamps?: SubscriptionSyncTimestamps
) {
  const latestCmd = record.remoteCommands?.[0] ?? null;
  return {
    id: record.id,
    clientId: record.clientId,
    packageId: record.packageId,
    packageName: record.package.name,
    domain: record.domain,
    activationCode: record.activationCode,
    activationExpiresAt: record.activationExpiresAt,
    deviceId: record.deviceId,
    bindingStatus: record.bindingStatus,
    status: record.status,
    startsAt: record.startsAt,
    expiresAt: record.expiresAt,
    lastVerifiedAt: record.lastVerifiedAt,
    lastCommandReceivedAt:
      syncTimestamps?.lastCommandReceivedAt ?? latestCmd?.deliveredAt ?? null,
    lastSyncedAt:
      syncTimestamps?.lastSyncedAt ??
      (latestCmd?.status === 'executed' ? latestCmd.executedAt : null),
    lanEnabled: record.package.lanEnabled,
    maxLanDevices: record.package.maxLanDevices,
    wanEnabled: record.package.wanEnabled,
    checkIntervalMinutes: record.package.checkIntervalMinutes,
    aiAssistantEnabled: record.package.aiAssistantEnabled,
    aiAssistantExpiresAt: record.package.aiAssistantExpiresAt,
    isActive: record.package.isActive,
    lastCommand: latestCmd
      ? {
          id: latestCmd.id,
          commandType: latestCmd.commandType,
          status: latestCmd.status,
          errorMessage: latestCmd.errorMessage,
          createdAt: latestCmd.createdAt,
          deliveredAt: latestCmd.deliveredAt,
          executedAt: latestCmd.executedAt,
        }
      : null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

class HttpError extends Error {
  readonly statusCode: number;
  readonly errors?: Record<string, string>;

  constructor(statusCode: number, message: string, errors?: Record<string, string>) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

function handleControllerError(res: Response, error: unknown): void {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({
      status: 'error',
      message: error.message,
      ...(error.errors ? { errors: error.errors } : {}),
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const target = String(error.meta?.target ?? '');
    const isClientUnique =
      target.includes('client_id') ||
      target.includes('uq_subscriptions_client_id') ||
      target.includes('uq_packages_client_name');
    res.status(409).json({
      status: 'error',
      message: isClientUnique
        ? 'Client already has a subscription'
        : 'A subscription with the same domain, activationCode, or deviceId already exists',
    });
    return;
  }

  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[SubscriptionsController] ${message}`);
  res.status(500).json({
    status: 'error',
    message: 'Internal server error',
  });
}

export async function getClientSubscription(req: Request, res: Response): Promise<void> {
  const clientId = parseClientId(req.params.id);
  if (clientId === null) {
    res.status(400).json({ status: 'error', message: 'Invalid client ID' });
    return;
  }

  try {
    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) {
      throw new HttpError(404, 'Client not found');
    }

    const includeSpec = {
      package: true,
      remoteCommands: {
        orderBy: { id: 'desc' as const },
        take: 1,
        select: latestCommandSelect,
      },
    };

    let subscription = await prisma.subscription.findUnique({
      where: { clientId },
      include: includeSpec,
    });

    if (!subscription) {
      throw new HttpError(404, 'Subscription not found');
    }

    if (
      subscription.status === 'active' &&
      subscription.expiresAt !== null &&
      subscription.expiresAt.getTime() <= Date.now()
    ) {
      const didExpire = await expireSubscriptionIfOverdue(subscription.id);
      if (didExpire) {
        subscription = await prisma.subscription.findUniqueOrThrow({
          where: { clientId },
          include: includeSpec,
        });
      }
    }

    const syncTimestamps = await fetchSubscriptionSyncTimestamps(subscription.id);

    res.status(200).json({
      status: 'ok',
      data: formatSubscriptionResponse(subscription, syncTimestamps),
    });
  } catch (error) {
    handleControllerError(res, error);
  }
}

export async function createClientSubscription(req: Request, res: Response): Promise<void> {
  const clientId = parseClientId(req.params.id);
  if (clientId === null) {
    res.status(400).json({ status: 'error', message: 'Invalid client ID' });
    return;
  }

  const validation = validateCreateSubscriptionInput(req.body);
  if (!validation.valid) {
    res.status(400).json({
      status: 'error',
      message: validation.message,
      errors: validation.errors,
    });
    return;
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const client = await tx.client.findUnique({ where: { id: clientId } });
      if (!client) {
        throw new HttpError(404, 'Client not found');
      }

      const existing = await tx.subscription.findUnique({ where: { clientId } });
      if (existing) {
        throw new HttpError(409, 'Client already has a subscription');
      }

      const pkg = await tx.package.create({
        data: {
          clientId,
          ...validation.data.package,
        },
      });

      return tx.subscription.create({
        data: {
          clientId,
          packageId: pkg.id,
          ...validation.data.subscription,
        },
        include: { package: true },
      });
    });

    res.status(201).json({
      status: 'ok',
      data: formatSubscriptionResponse(created),
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      const existingAfterConflict = await prisma.subscription.findUnique({
        where: { clientId },
      });
      if (existingAfterConflict) {
        res.status(409).json({
          status: 'error',
          message: 'Client already has a subscription',
        });
        return;
      }
    }
    handleControllerError(res, error);
  }
}

export async function updateClientSubscription(req: Request, res: Response): Promise<void> {
  const clientId = parseClientId(req.params.id);
  if (clientId === null) {
    res.status(400).json({ status: 'error', message: 'Invalid client ID' });
    return;
  }

  const validation = validateUpdateSubscriptionInput(req.body);
  if (!validation.valid) {
    res.status(400).json({
      status: 'error',
      message: validation.message,
      errors: validation.errors,
    });
    return;
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const client = await tx.client.findUnique({ where: { id: clientId } });
      if (!client) {
        throw new HttpError(404, 'Client not found');
      }

      const existing = await tx.subscription.findUnique({
        where: { clientId },
        include: { package: true },
      });
      if (!existing) {
        throw new HttpError(404, 'Subscription not found');
      }

      const nextWanEnabled = validation.data.package.wanEnabled ?? existing.package.wanEnabled;
      const nextExpiresAt =
        validation.data.subscription.expiresAt !== undefined
          ? validation.data.subscription.expiresAt
          : existing.expiresAt;

      if (nextWanEnabled && !nextExpiresAt) {
        throw new HttpError(400, 'Validation failed', {
          expiresAt: 'expiresAt is required when WAN is enabled',
        });
      }

      const nextAiAssistantEnabled =
        validation.data.package.aiAssistantEnabled ?? existing.package.aiAssistantEnabled;
      const nextAiAssistantExpiresAt =
        validation.data.package.aiAssistantExpiresAt !== undefined
          ? validation.data.package.aiAssistantExpiresAt
          : existing.package.aiAssistantExpiresAt;

      if (nextAiAssistantEnabled && !nextAiAssistantExpiresAt) {
        throw new HttpError(400, 'Validation failed', {
          aiAssistantExpiresAt: 'aiAssistantExpiresAt is required when AI Assistant is enabled',
        });
      }

      const subInput = validation.data.subscription;
      const pkgInput = validation.data.package;

      const domainChanged =
        subInput.domain !== undefined && subInput.domain !== existing.domain;
      const activationCodeChanged =
        subInput.activationCode !== undefined &&
        subInput.activationCode !== existing.activationCode;

      if (Object.keys(pkgInput).length > 0) {
        await tx.package.update({
          where: { id: existing.packageId },
          data: pkgInput,
        });
      }

      const subscriptionUpdateData: Prisma.SubscriptionUpdateInput = {
        ...subInput,
        ...(domainChanged || activationCodeChanged ? { bindingStatus: 'unbound' } : {}),
        ...(activationCodeChanged ? { deviceId: null } : {}),
      };

      const refreshed =
        Object.keys(subscriptionUpdateData).length > 0
          ? await tx.subscription.update({
              where: { id: existing.id },
              data: subscriptionUpdateData,
              include: { package: true },
            })
          : await tx.subscription.findUnique({
              where: { id: existing.id },
              include: { package: true },
            });

      if (!refreshed) {
        throw new HttpError(404, 'Subscription not found');
      }

      if (domainChanged || activationCodeChanged) {
        await tx.subscriptionLog.create({
          data: {
            subscriptionId: refreshed.id,
            clientId: refreshed.clientId,
            packageId: refreshed.packageId,
            eventType: 'subscription.credentials_rotated',
            status: 'success',
            message: 'Subscription domain or activation code rotated',
            metadata: {
              oldDomain: existing.domain,
              newDomain: refreshed.domain,
              activationCodeChanged,
            },
          },
        });
      }

      const lanChanged =
        (pkgInput.lanEnabled !== undefined &&
          pkgInput.lanEnabled !== existing.package.lanEnabled) ||
        (pkgInput.maxLanDevices !== undefined &&
          pkgInput.maxLanDevices !== existing.package.maxLanDevices);

      const wanChanged =
        (pkgInput.wanEnabled !== undefined &&
          pkgInput.wanEnabled !== existing.package.wanEnabled) ||
        (pkgInput.checkIntervalMinutes !== undefined &&
          pkgInput.checkIntervalMinutes !== existing.package.checkIntervalMinutes);

      const aiAssistantChanged =
        (pkgInput.aiAssistantEnabled !== undefined &&
          pkgInput.aiAssistantEnabled !== existing.package.aiAssistantEnabled) ||
        (pkgInput.aiAssistantExpiresAt !== undefined &&
          (pkgInput.aiAssistantExpiresAt?.getTime() ?? null) !==
            (existing.package.aiAssistantExpiresAt?.getTime() ?? null));

      const datesChanged =
        (subInput.startsAt !== undefined &&
          subInput.startsAt.getTime() !== existing.startsAt.getTime()) ||
        (subInput.expiresAt !== undefined &&
          (subInput.expiresAt?.getTime() ?? null) !== (existing.expiresAt?.getTime() ?? null));

      const statusChangedToSuspended =
        existing.status !== 'suspended' && refreshed.status === 'suspended';
      const statusChangedOther =
        existing.status !== refreshed.status && refreshed.status !== 'suspended';

      let commandEnqueued = false;

      if (statusChangedToSuspended) {
        await enqueueKillSwitchCommand(
          tx,
          refreshed,
          'Subscription suspended',
          'subscription.suspended'
        );
        commandEnqueued = true;
      } else if (
        statusChangedOther ||
        lanChanged ||
        wanChanged ||
        aiAssistantChanged ||
        datesChanged ||
        domainChanged ||
        activationCodeChanged
      ) {
        await enqueueSyncPackageCommand(
          tx,
          refreshed,
          refreshed.package,
          statusChangedOther ? `subscription.${refreshed.status}` : 'subscription.updated'
        );
        commandEnqueued = true;
      }

      const subscription = await tx.subscription.findUniqueOrThrow({
        where: { id: refreshed.id },
        include: {
          package: true,
          remoteCommands: {
            orderBy: { id: 'desc' },
            take: 1,
            select: latestCommandSelect,
          },
        },
      });

      return { subscription, commandEnqueued };
    });

    let updated = result.subscription;
    if (result.commandEnqueued) {
      const wake = await wakeLocalClient(updated.domain, {
        bindingStatus: updated.bindingStatus,
      });
      if (wake.attempted && wake.ok) {
        const refreshedAfterWake = await prisma.subscription.findUnique({
          where: { id: updated.id },
          include: {
            package: true,
            remoteCommands: {
              orderBy: { id: 'desc' },
              take: 1,
              select: latestCommandSelect,
            },
          },
        });
        if (refreshedAfterWake) {
          updated = refreshedAfterWake;
        }
      }
    }

    const syncTimestamps = await fetchSubscriptionSyncTimestamps(updated.id);

    res.status(200).json({
      status: 'ok',
      data: formatSubscriptionResponse(updated, syncTimestamps),
    });
  } catch (error) {
    handleControllerError(res, error);
  }
}

export async function triggerManualKillSwitch(req: Request, res: Response): Promise<void> {
  const clientId = parseClientId(req.params.id);
  if (clientId === null) {
    res.status(400).json({ status: 'error', message: 'Invalid client ID' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  let reason = 'Manual service shutdown by administrator';
  if (body && body.reason !== undefined) {
    if (typeof body.reason !== 'string' || body.reason.trim().length > 255) {
      res.status(400).json({
        status: 'error',
        message: 'Validation failed',
        errors: { reason: 'reason must be a string up to 255 characters' },
      });
      return;
    }
    if (body.reason.trim()) {
      reason = body.reason.trim();
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const client = await tx.client.findUnique({ where: { id: clientId } });
      if (!client) {
        throw new HttpError(404, 'Client not found');
      }

      const subscription = await tx.subscription.findUnique({
        where: { clientId },
        select: {
          id: true,
          clientId: true,
          packageId: true,
          status: true,
          domain: true,
          bindingStatus: true,
        },
      });
      if (!subscription) {
        throw new HttpError(404, 'Subscription not found');
      }

      const activeKillSwitch = await tx.remoteCommand.findFirst({
        where: {
          subscriptionId: subscription.id,
          commandType: 'kill_switch',
          status: { in: ['pending', 'delivered'] },
        },
        select: { id: true, status: true },
      });

      if (activeKillSwitch) {
        throw new HttpError(
          409,
          `A kill_switch command (#${activeKillSwitch.id}) is already ${activeKillSwitch.status} for this subscription`
        );
      }

      if (subscription.status === 'suspended') {
        const latestKillSwitch = await tx.remoteCommand.findFirst({
          where: {
            subscriptionId: subscription.id,
            commandType: 'kill_switch',
          },
          orderBy: { id: 'desc' },
          select: { id: true, status: true },
        });
        if (!latestKillSwitch || latestKillSwitch.status !== 'failed') {
          throw new HttpError(409, 'Subscription services are already stopped');
        }
      }

      if (subscription.status !== 'suspended') {
        await tx.subscription.update({
          where: { id: subscription.id },
          data: { status: 'suspended' },
        });

        await tx.subscriptionLog.create({
          data: {
            subscriptionId: subscription.id,
            clientId: subscription.clientId,
            packageId: subscription.packageId,
            eventType: 'subscription.manual_kill_switch',
            status: 'success',
            message: reason,
            metadata: {
              previousStatus: subscription.status,
              newStatus: 'suspended',
              trigger: 'manual.kill_switch',
            },
          },
        });
      }

      const command = await enqueueKillSwitchCommand(
        tx,
        subscription,
        reason,
        'manual.kill_switch'
      );

      return {
        command,
        domain: subscription.domain,
        bindingStatus: subscription.bindingStatus,
      };
    });

    let created = result.command;
    const wake = await wakeLocalClient(result.domain, {
      bindingStatus: result.bindingStatus,
    });
    if (wake.attempted && wake.ok) {
      const refreshedCmd = await prisma.remoteCommand.findUnique({
        where: { id: created.id },
      });
      if (refreshedCmd) {
        created = refreshedCmd;
      }
    }

    res.status(201).json({
      status: 'ok',
      data: {
        commandId: created.id,
        subscriptionId: created.subscriptionId,
        clientId,
        subscriptionStatus: 'suspended',
        commandType: created.commandType,
        status: created.status,
        payload: created.payload,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    handleControllerError(res, error);
  }
}
