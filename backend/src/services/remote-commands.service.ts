import { Package, Prisma, RemoteCommand, Subscription } from '@prisma/client';

export function buildSyncPackagePayload(subscription: Subscription, pkg: Package) {
  return {
    subscriptionId: subscription.id,
    clientId: subscription.clientId,
    status: subscription.status,
    startsAt: subscription.startsAt.toISOString(),
    expiresAt: subscription.expiresAt ? subscription.expiresAt.toISOString() : null,
    lan: {
      enabled: pkg.lanEnabled,
      maxDevices: pkg.maxLanDevices,
    },
    wan: {
      enabled: pkg.wanEnabled,
      checkIntervalMinutes: pkg.checkIntervalMinutes,
    },
    aiAssistant: {
      enabled: pkg.aiAssistantEnabled,
      expiresAt: pkg.aiAssistantExpiresAt ? pkg.aiAssistantExpiresAt.toISOString() : null,
    },
  };
}

export function buildKillSwitchPayload(
  subscriptionId: number,
  clientId: number,
  reason: string,
  issuedAt = new Date().toISOString()
) {
  return {
    subscriptionId,
    clientId,
    reason,
    issuedAt,
  };
}

/**
 * Enqueues a sync_package command inside an active Prisma transaction,
 * deduplicating against an existing unsent pending sync_package (sentAt === null).
 */
export async function enqueueSyncPackageCommand(
  tx: Prisma.TransactionClient,
  subscription: Subscription,
  pkg: Package,
  trigger: string
): Promise<RemoteCommand> {
  const payload = buildSyncPackagePayload(subscription, pkg);

  const latestCommand = await tx.remoteCommand.findFirst({
    where: { subscriptionId: subscription.id },
    orderBy: { id: 'desc' },
  });

  if (
    latestCommand &&
    latestCommand.commandType === 'sync_package' &&
    latestCommand.status === 'pending' &&
    latestCommand.sentAt === null
  ) {
    return tx.remoteCommand.update({
      where: { id: latestCommand.id },
      data: { payload },
    });
  }

  const created = await tx.remoteCommand.create({
    data: {
      subscriptionId: subscription.id,
      commandType: 'sync_package',
      status: 'pending',
      payload,
    },
  });

  await tx.subscriptionLog.create({
    data: {
      subscriptionId: subscription.id,
      clientId: subscription.clientId,
      packageId: pkg.id,
      remoteCommandId: created.id,
      eventType: 'command.created',
      status: 'success',
      message: 'sync_package command enqueued',
      metadata: {
        commandType: 'sync_package',
        trigger,
      },
    },
  });

  return created;
}

/**
 * Enqueues a kill_switch command inside an active Prisma transaction.
 */
export async function enqueueKillSwitchCommand(
  tx: Prisma.TransactionClient,
  subscription: Pick<Subscription, 'id' | 'clientId' | 'packageId'>,
  reason: string,
  trigger: string
): Promise<RemoteCommand> {
  const payload = buildKillSwitchPayload(subscription.id, subscription.clientId, reason);

  const created = await tx.remoteCommand.create({
    data: {
      subscriptionId: subscription.id,
      commandType: 'kill_switch',
      status: 'pending',
      payload,
    },
  });

  await tx.subscriptionLog.create({
    data: {
      subscriptionId: subscription.id,
      clientId: subscription.clientId,
      packageId: subscription.packageId,
      remoteCommandId: created.id,
      eventType: 'command.created',
      status: 'success',
      message: 'kill_switch command enqueued',
      metadata: {
        commandType: 'kill_switch',
        trigger,
      },
    },
  });

  return created;
}
