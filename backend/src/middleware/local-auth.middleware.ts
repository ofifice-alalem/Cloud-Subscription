import { Client, Package, Prisma, Subscription } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/database';
import { expireSubscriptionIfOverdue } from '../services/subscription-expiration.service';

export interface LocalAuthContext {
  subscription: Subscription;
  client: Client;
  package: Package;
  deviceId: string;
}

declare global {
  namespace Express {
    interface Request {
      localContext?: LocalAuthContext;
    }
  }
}

export function maskActivationCode(code: string): string {
  const trimmed = code.trim();
  if (!trimmed || trimmed.length <= 4) return '****';
  const suffix = trimmed.slice(-4);
  const dashIdx = trimmed.indexOf('-');
  if (dashIdx > 0 && dashIdx < trimmed.length - 5) {
    return `${trimmed.slice(0, dashIdx + 1)}****-${suffix}`;
  }
  return `****${suffix}`;
}

export async function localAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const domain = req.header('X-Domain')?.trim() ?? '';
  const activationCode = req.header('X-Activation-Code')?.trim() ?? '';
  const deviceId = req.header('X-Device-Id')?.trim() ?? '';

  if (!domain || !activationCode || !deviceId) {
    res.status(400).json({
      status: 'error',
      errorCode: 'VALIDATION_ERROR',
      message: 'X-Domain, X-Activation-Code, and X-Device-Id headers are required',
    });
    return;
  }

  try {
    const subscription = await prisma.subscription.findFirst({
      where: { domain, activationCode },
      include: { client: true, package: true },
    });

    if (!subscription) {
      await prisma.subscriptionLog.create({
        data: {
          eventType: 'api.local.auth_rejected',
          status: 'rejected',
          message: 'Invalid domain or activation code',
          metadata: {
            domain,
            activationCodeMasked: maskActivationCode(activationCode),
            deviceId,
            reason: 'INVALID_CREDENTIALS',
          },
        },
      });

      res.status(401).json({
        status: 'error',
        errorCode: 'INVALID_CREDENTIALS',
        message: 'Invalid domain or activation code',
      });
      return;
    }

    const now = new Date();

    // Unbound device: reject expired temporary activation codes, otherwise bind atomically
    if (subscription.deviceId === null) {
      if (
        subscription.activationExpiresAt !== null &&
        subscription.activationExpiresAt.getTime() <= now.getTime()
      ) {
        await prisma.subscriptionLog.create({
          data: {
            subscriptionId: subscription.id,
            clientId: subscription.clientId,
            packageId: subscription.packageId,
            eventType: 'api.local.auth_rejected',
            status: 'rejected',
            message: 'Temporary activation code has expired',
            metadata: {
              domain,
              activationCodeMasked: maskActivationCode(activationCode),
              deviceId,
              reason: 'ACTIVATION_CODE_EXPIRED',
              activationExpiresAt: subscription.activationExpiresAt.toISOString(),
            },
          },
        });

        res.status(401).json({
          status: 'error',
          errorCode: 'ACTIVATION_CODE_EXPIRED',
          message: 'Temporary activation code has expired',
        });
        return;
      }

      try {
        const boundResult = await prisma.$transaction(async (tx) => {
          const updated = await tx.subscription.updateMany({
            where: { id: subscription.id, deviceId: null },
            data: {
              deviceId,
              bindingStatus: 'bound',
              lastVerifiedAt: now,
            },
          });

          if (updated.count === 1) {
            await tx.subscriptionLog.create({
              data: {
                subscriptionId: subscription.id,
                clientId: subscription.clientId,
                packageId: subscription.packageId,
                eventType: 'subscription.device_bound',
                status: 'success',
                message: 'Device bound on first authenticated request',
                metadata: {
                  domain,
                  deviceId,
                },
              },
            });
            return { boundByThisRequest: true };
          }

          return { boundByThisRequest: false };
        });

        const fresh = await prisma.subscription.findUnique({
          where: { id: subscription.id },
          include: { client: true, package: true },
        });

        if (!fresh) {
          res.status(401).json({
            status: 'error',
            errorCode: 'INVALID_CREDENTIALS',
            message: 'Invalid domain or activation code',
          });
          return;
        }

        if (!boundResult.boundByThisRequest && fresh.deviceId !== deviceId) {
          await prisma.subscriptionLog.create({
            data: {
              subscriptionId: fresh.id,
              clientId: fresh.clientId,
              packageId: fresh.packageId,
              eventType: 'api.local.device_mismatch',
              status: 'rejected',
              message: 'Device ID mismatch during concurrent binding',
              metadata: {
                domain,
                expectedDeviceId: fresh.deviceId,
                receivedDeviceId: deviceId,
              },
            },
          });

          res.status(403).json({
            status: 'error',
            errorCode: 'DEVICE_MISMATCH',
            message: 'Device ID does not match the bound subscription',
          });
          return;
        }

        if (
          fresh.status === 'active' &&
          fresh.expiresAt !== null &&
          fresh.expiresAt.getTime() <= now.getTime()
        ) {
          await expireSubscriptionIfOverdue(fresh.id, now);
          fresh.status = 'expired';
        }

        req.localContext = {
          subscription: fresh,
          client: fresh.client,
          package: fresh.package,
          deviceId,
        };
        next();
        return;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          await prisma.subscriptionLog.create({
            data: {
              subscriptionId: subscription.id,
              clientId: subscription.clientId,
              packageId: subscription.packageId,
              eventType: 'api.local.device_mismatch',
              status: 'rejected',
              message: 'Device ID is already bound to another subscription',
              metadata: {
                domain,
                expectedDeviceId: subscription.deviceId,
                receivedDeviceId: deviceId,
              },
            },
          });

          res.status(403).json({
            status: 'error',
            errorCode: 'DEVICE_MISMATCH',
            message: 'Device ID does not match the bound subscription',
          });
          return;
        }
        throw error;
      }
    }

    // Bound to a different device
    if (subscription.deviceId !== deviceId) {
      await prisma.subscriptionLog.create({
        data: {
          subscriptionId: subscription.id,
          clientId: subscription.clientId,
          packageId: subscription.packageId,
          eventType: 'api.local.device_mismatch',
          status: 'rejected',
          message: 'Device ID mismatch',
          metadata: {
            domain,
            expectedDeviceId: subscription.deviceId,
            receivedDeviceId: deviceId,
          },
        },
      });

      res.status(403).json({
        status: 'error',
        errorCode: 'DEVICE_MISMATCH',
        message: 'Device ID does not match the bound subscription',
      });
      return;
    }

    // Bound to the same device: update lastVerifiedAt
    const updatedSub = await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        lastVerifiedAt: now,
        ...(subscription.bindingStatus !== 'bound' ? { bindingStatus: 'bound' } : {}),
      },
      include: { client: true, package: true },
    });

    if (
      updatedSub.status === 'active' &&
      updatedSub.expiresAt !== null &&
      updatedSub.expiresAt.getTime() <= now.getTime()
    ) {
      await expireSubscriptionIfOverdue(updatedSub.id, now);
      updatedSub.status = 'expired';
    }

    req.localContext = {
      subscription: updatedSub,
      client: updatedSub.client,
      package: updatedSub.package,
      deviceId,
    };
    next();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown auth error';
    console.error(`[LocalAuthMiddleware] ${message}`);
    res.status(500).json({
      status: 'error',
      errorCode: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
  }
}
