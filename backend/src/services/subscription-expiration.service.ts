import { prisma } from '../config/database';
import { notifyLocalClientWake } from './client-wake.service';
import { enqueueSyncPackageCommand } from './remote-commands.service';

export interface ExpirationRunResult {
  expiredCount: number;
  expiredSubscriptionIds: number[];
}

export async function expireSubscriptionIfOverdue(
  subscriptionId: number,
  now = new Date()
): Promise<boolean> {
  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.subscription.updateMany({
      where: {
        id: subscriptionId,
        status: 'active',
        expiresAt: {
          not: null,
          lte: now,
        },
      },
      data: {
        status: 'expired',
      },
    });

    if (claimed.count !== 1) {
      return null;
    }

    const updated = await tx.subscription.findUnique({
      where: { id: subscriptionId },
      include: { package: true },
    });

    if (!updated) {
      return null;
    }

    await tx.subscriptionLog.create({
      data: {
        subscriptionId: updated.id,
        clientId: updated.clientId,
        packageId: updated.packageId,
        eventType: 'subscription.expired',
        status: 'success',
        message: 'Subscription automatically marked as expired',
        metadata: {
          expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
          expiredAt: now.toISOString(),
        },
      },
    });

    await enqueueSyncPackageCommand(tx, updated, updated.package, 'subscription.expired');
    return {
      domain: updated.domain,
      bindingStatus: updated.bindingStatus,
    };
  });

  if (!result) {
    return false;
  }

  notifyLocalClientWake(result.domain, { bindingStatus: result.bindingStatus });
  return true;
}

/**
 * Finds all active subscriptions whose expiresAt <= now and atomically marks
 * each one as expired, records a subscription.expired log, and enqueues a
 * sync_package command for the local system.
 *
 * Safe for concurrent or repeated runs (idempotent via conditional updateMany).
 */
export async function processExpiredSubscriptions(
  now = new Date()
): Promise<ExpirationRunResult> {
  const candidates = await prisma.subscription.findMany({
    where: {
      status: 'active',
      expiresAt: {
        not: null,
        lte: now,
      },
    },
    select: { id: true },
  });

  const expiredSubscriptionIds: number[] = [];

  for (const candidate of candidates) {
    const didExpire = await expireSubscriptionIfOverdue(candidate.id, now);
    if (didExpire) {
      expiredSubscriptionIds.push(candidate.id);
    }
  }

  return {
    expiredCount: expiredSubscriptionIds.length,
    expiredSubscriptionIds,
  };
}
