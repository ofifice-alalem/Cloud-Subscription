import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { parsePositiveIntId } from '../validators/remote-command.validator';

function generatePairingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  const part = (offset: number) =>
    Array.from(bytes.subarray(offset, offset + 4))
      .map((b) => chars[b % chars.length])
      .join('');
  return `PAIR-${part(0)}-${part(4)}`;
}

function generatePermanentActivationCode(): string {
  // 128 bits of cryptographically secure randomness
  return `ACT-${crypto.randomBytes(16).toString('hex').toUpperCase()}`;
}

const MAX_PAIRING_ATTEMPTS = 5;
const PAIRING_LOCK_WINDOW_MS = 5 * 60_000;
const pairingAttemptTracker = new Map<number, { count: number; lockedUntil: number }>();

function safeCompareCodes(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isPairingRateLimited(requestId: number, nowMs: number): boolean {
  const entry = pairingAttemptTracker.get(requestId);
  if (!entry) return false;
  if (entry.lockedUntil > nowMs) return true;
  if (entry.lockedUntil > 0 && entry.lockedUntil <= nowMs) {
    pairingAttemptTracker.delete(requestId);
  }
  return false;
}

function recordFailedPairingAttempt(requestId: number, nowMs: number): void {
  const current = pairingAttemptTracker.get(requestId);
  const nextCount = (current?.count ?? 0) + 1;
  pairingAttemptTracker.set(requestId, {
    count: nextCount,
    lockedUntil: nextCount >= MAX_PAIRING_ATTEMPTS ? nowMs + PAIRING_LOCK_WINDOW_MS : 0,
  });
}

function sendError(
  res: Response,
  statusCode: number,
  message: string,
  errorCode?: string
): void {
  res.status(statusCode).json({
    status: 'error',
    ...(errorCode ? { errorCode } : {}),
    message,
  });
}

function handleServerError(res: Response, error: unknown): void {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    sendError(res, 409, 'Domain or device is already bound to another subscription', 'CONFLICT');
    return;
  }
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[ActivationRequestsController] ${message}`);
  sendError(res, 500, 'Internal server error', 'INTERNAL_SERVER_ERROR');
}

export async function submitLocalActivationRequest(req: Request, res: Response): Promise<void> {
  const body = req.body as Record<string, unknown> | undefined;
  const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  const clientName =
    typeof body?.clientName === 'string' && body.clientName.trim()
      ? body.clientName.trim()
      : null;

  if (!deviceId || !phone) {
    sendError(res, 400, 'deviceId and phone are required', 'VALIDATION_ERROR');
    return;
  }

  try {
    const existingSub = await prisma.subscription.findUnique({ where: { deviceId } });
    if (existingSub) {
      sendError(res, 409, 'This device is already bound to an active subscription', 'DEVICE_ALREADY_BOUND');
      return;
    }

    const created = await prisma.activationRequest.create({
      data: {
        deviceId,
        phone,
        clientName,
        status: 'pending',
      },
    });

    res.status(201).json({
      status: 'ok',
      data: {
        id: created.id,
        deviceId: created.deviceId,
        deviceLast4: created.deviceId.slice(-4),
        phone: created.phone,
        clientName: created.clientName,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    handleServerError(res, error);
  }
}

export async function getLocalActivationRequestStatus(req: Request, res: Response): Promise<void> {
  const id = parsePositiveIntId(req.params.id);
  const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId.trim() : '';

  if (id === null || !deviceId) {
    sendError(res, 400, 'Valid request id and deviceId are required', 'VALIDATION_ERROR');
    return;
  }

  try {
    let record = await prisma.activationRequest.findFirst({
      where: { id, deviceId },
    });
    if (!record) {
      sendError(res, 404, 'Activation request not found', 'NOT_FOUND');
      return;
    }

    if (
      record.status === 'code_issued' &&
      record.expiresAt !== null &&
      record.expiresAt.getTime() <= Date.now()
    ) {
      record = await prisma.activationRequest.update({
        where: { id: record.id },
        data: { status: 'expired' },
      });
    }

    res.status(200).json({
      status: 'ok',
      data: {
        id: record.id,
        status: record.status,
        domain: record.domain,
        expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
        clientId: record.clientId,
        subscriptionId: record.subscriptionId,
      },
    });
  } catch (error) {
    handleServerError(res, error);
  }
}

export async function confirmLocalActivationRequest(req: Request, res: Response): Promise<void> {
  const id = parsePositiveIntId(req.params.id);
  const body = req.body as Record<string, unknown> | undefined;
  const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';
  const pairingCode = typeof body?.pairingCode === 'string' ? body.pairingCode.trim() : '';

  if (id === null || !deviceId || !pairingCode || pairingCode.length > 64) {
    sendError(res, 400, 'Valid request id, deviceId, and pairingCode are required', 'VALIDATION_ERROR');
    return;
  }

  const nowMs = Date.now();
  if (isPairingRateLimited(id, nowMs)) {
    sendError(
      res,
      429,
      'Too many invalid pairing attempts. Please wait or request a new pairing code.',
      'TOO_MANY_REQUESTS'
    );
    return;
  }

  try {
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.activationRequest.findFirst({
        where: { id, deviceId },
      });

      if (!record) {
        return { kind: 'not_found' as const };
      }

      if (record.status === 'expired') {
        return { kind: 'expired' as const };
      }

      if (record.status !== 'code_issued' || !record.domain || !record.pairingCode) {
        return { kind: 'invalid_state' as const };
      }

      if (record.expiresAt !== null && record.expiresAt.getTime() <= now.getTime()) {
        await tx.activationRequest.update({
          where: { id: record.id },
          data: { status: 'expired' },
        });
        return { kind: 'expired' as const };
      }

      if (!safeCompareCodes(record.pairingCode, pairingCode)) {
        return { kind: 'wrong_code' as const };
      }

      const claimed = await tx.activationRequest.updateMany({
        where: { id: record.id, status: 'code_issued' },
        data: { status: 'completed' },
      });

      if (claimed.count !== 1) {
        return { kind: 'invalid_state' as const };
      }

      const permanentCode = generatePermanentActivationCode();

      const client = await tx.client.create({
        data: {
          name: record.clientName || `عميل ${record.phone}`,
          phone: record.phone,
          status: 'active',
        },
      });

      const pkg = await tx.package.create({
        data: {
          clientId: client.id,
          name: 'اشتراك العميل',
          lanEnabled: record.lanEnabled,
          maxLanDevices: record.maxLanDevices,
          wanEnabled: record.wanEnabled,
          checkIntervalMinutes: record.checkIntervalMinutes,
          aiAssistantEnabled: record.aiAssistantEnabled,
          aiAssistantExpiresAt: record.aiAssistantExpiresAt,
          isActive: true,
        },
      });

      const subscription = await tx.subscription.create({
        data: {
          clientId: client.id,
          packageId: pkg.id,
          domain: record.domain,
          activationCode: permanentCode,
          deviceId: record.deviceId,
          bindingStatus: 'bound',
          status: 'active',
          startsAt: now,
          expiresAt: record.subscriptionExpiresAt,
          lastVerifiedAt: now,
        },
      });

      await tx.activationRequest.update({
        where: { id: record.id },
        data: {
          clientId: client.id,
          subscriptionId: subscription.id,
        },
      });

      await tx.subscriptionLog.create({
        data: {
          subscriptionId: subscription.id,
          clientId: client.id,
          packageId: pkg.id,
          eventType: 'subscription.device_bound',
          status: 'success',
          message: 'Client and subscription created and bound via activation request',
          metadata: {
            activationRequestId: record.id,
            domain: subscription.domain,
            deviceId: subscription.deviceId,
          },
        },
      });

      return {
        kind: 'ok' as const,
        data: {
          clientId: client.id,
          clientName: client.name,
          subscriptionId: subscription.id,
          domain: subscription.domain,
          activationCode: subscription.activationCode,
          deviceId: subscription.deviceId,
          bindingStatus: subscription.bindingStatus,
        },
      };
    });

    if (result.kind === 'not_found') {
      sendError(res, 404, 'Activation request not found', 'NOT_FOUND');
      return;
    }
    if (result.kind === 'expired') {
      sendError(res, 401, 'Temporary pairing code has expired', 'ACTIVATION_CODE_EXPIRED');
      return;
    }
    if (result.kind === 'wrong_code') {
      recordFailedPairingAttempt(id, Date.now());
      sendError(res, 401, 'Invalid pairing code', 'INVALID_CREDENTIALS');
      return;
    }
    if (result.kind === 'invalid_state') {
      sendError(res, 409, 'Activation request is not awaiting confirmation', 'INVALID_STATE');
      return;
    }

    pairingAttemptTracker.delete(id);
    res.status(200).json({
      status: 'ok',
      data: result.data,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      const current = await prisma.activationRequest.findUnique({ where: { id } });
      if (current && current.status !== 'code_issued') {
        sendError(res, 409, 'Activation request is not awaiting confirmation', 'INVALID_STATE');
        return;
      }
    }
    handleServerError(res, error);
  }
}

export async function listActivationRequests(_req: Request, res: Response): Promise<void> {
  try {
    const now = new Date();
    await prisma.activationRequest.updateMany({
      where: {
        status: 'code_issued',
        expiresAt: { lte: now },
      },
      data: { status: 'expired' },
    });

    const rows = await prisma.activationRequest.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    res.status(200).json({
      status: 'ok',
      data: rows.map((row) => ({
        id: row.id,
        deviceId: row.deviceId,
        deviceLast4: row.deviceId.slice(-4),
        phone: row.phone,
        clientName: row.clientName,
        domain: row.domain,
        pairingCode: row.pairingCode,
        expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
        status: row.status,
        lanEnabled: row.lanEnabled,
        maxLanDevices: row.maxLanDevices,
        wanEnabled: row.wanEnabled,
        checkIntervalMinutes: row.checkIntervalMinutes,
        aiAssistantEnabled: row.aiAssistantEnabled,
        aiAssistantExpiresAt: row.aiAssistantExpiresAt
          ? row.aiAssistantExpiresAt.toISOString()
          : null,
        subscriptionExpiresAt: row.subscriptionExpiresAt
          ? row.subscriptionExpiresAt.toISOString()
          : null,
        clientId: row.clientId,
        subscriptionId: row.subscriptionId,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    handleServerError(res, error);
  }
}

export async function issueActivationCode(req: Request, res: Response): Promise<void> {
  const id = parsePositiveIntId(req.params.id);
  if (id === null) {
    sendError(res, 400, 'Invalid activation request ID', 'VALIDATION_ERROR');
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const domain = typeof body?.domain === 'string' ? body.domain.trim() : '';
  const clientName =
    typeof body?.clientName === 'string' && body.clientName.trim()
      ? body.clientName.trim()
      : undefined;
  const expiryMinutes =
    typeof body?.expiryMinutes === 'number' &&
    Number.isInteger(body.expiryMinutes) &&
    body.expiryMinutes >= 1 &&
    body.expiryMinutes <= 1440
      ? body.expiryMinutes
      : 15;
  const lanEnabled = typeof body?.lanEnabled === 'boolean' ? body.lanEnabled : true;
  const maxLanDevices =
    typeof body?.maxLanDevices === 'number' &&
    Number.isInteger(body.maxLanDevices) &&
    body.maxLanDevices >= 0
      ? body.maxLanDevices
      : 5;
  const wanEnabled = typeof body?.wanEnabled === 'boolean' ? body.wanEnabled : true;
  const checkIntervalMinutes =
    typeof body?.checkIntervalMinutes === 'number' &&
    Number.isInteger(body.checkIntervalMinutes) &&
    body.checkIntervalMinutes >= 1
      ? body.checkIntervalMinutes
      : 15;
  const aiAssistantEnabled =
    typeof body?.aiAssistantEnabled === 'boolean' ? body.aiAssistantEnabled : false;
  let aiAssistantExpiresAt: Date | null = null;
  if (typeof body?.aiAssistantExpiresAt === 'string' && body.aiAssistantExpiresAt.trim()) {
    const parsedAiDate = new Date(body.aiAssistantExpiresAt);
    if (Number.isNaN(parsedAiDate.getTime())) {
      sendError(res, 400, 'aiAssistantExpiresAt must be a valid ISO date string', 'VALIDATION_ERROR');
      return;
    }
    aiAssistantExpiresAt = parsedAiDate;
  } else if (aiAssistantEnabled) {
    sendError(
      res,
      400,
      'aiAssistantExpiresAt is required when AI Assistant is enabled',
      'VALIDATION_ERROR'
    );
    return;
  }

  if (!domain) {
    sendError(res, 400, 'domain is required', 'VALIDATION_ERROR');
    return;
  }

  try {
    const existing = await prisma.activationRequest.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Activation request not found', 'NOT_FOUND');
      return;
    }
    if (existing.status === 'completed') {
      sendError(res, 409, 'Activation request is already completed', 'INVALID_STATE');
      return;
    }

    const domainInUse = await prisma.subscription.findUnique({ where: { domain } });
    if (domainInUse) {
      sendError(res, 409, 'Domain is already assigned to another subscription', 'CONFLICT');
      return;
    }

    const subExpiresAt =
      typeof body?.subscriptionExpiresAt === 'string' && body.subscriptionExpiresAt.trim()
        ? new Date(body.subscriptionExpiresAt)
        : wanEnabled
          ? new Date(Date.now() + 30 * 86_400_000)
          : null;

    const pairingCode = generatePairingCode();
    const expiresAt = new Date(Date.now() + expiryMinutes * 60_000);

    const updated = await prisma.activationRequest.update({
      where: { id },
      data: {
        domain,
        ...(clientName !== undefined ? { clientName } : {}),
        pairingCode,
        expiresAt,
        status: 'code_issued',
        lanEnabled,
        maxLanDevices,
        wanEnabled,
        checkIntervalMinutes,
        aiAssistantEnabled,
        aiAssistantExpiresAt,
        subscriptionExpiresAt: subExpiresAt,
      },
    });

    pairingAttemptTracker.delete(id);

    res.status(200).json({
      status: 'ok',
      data: {
        id: updated.id,
        deviceId: updated.deviceId,
        deviceLast4: updated.deviceId.slice(-4),
        phone: updated.phone,
        clientName: updated.clientName,
        domain: updated.domain,
        pairingCode: updated.pairingCode,
        expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
        status: updated.status,
      },
    });
  } catch (error) {
    handleServerError(res, error);
  }
}

export async function rejectActivationRequest(req: Request, res: Response): Promise<void> {
  const id = parsePositiveIntId(req.params.id);
  if (id === null) {
    sendError(res, 400, 'Invalid activation request ID', 'VALIDATION_ERROR');
    return;
  }

  try {
    const existing = await prisma.activationRequest.findUnique({ where: { id } });
    if (!existing) {
      sendError(res, 404, 'Activation request not found', 'NOT_FOUND');
      return;
    }
    if (existing.status === 'completed') {
      sendError(res, 409, 'Completed activation request cannot be rejected', 'INVALID_STATE');
      return;
    }

    const updated = await prisma.activationRequest.update({
      where: { id },
      data: { status: 'rejected' },
    });

    res.status(200).json({
      status: 'ok',
      data: { id: updated.id, status: updated.status },
    });
  } catch (error) {
    handleServerError(res, error);
  }
}
