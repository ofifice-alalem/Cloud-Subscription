import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { prisma } from '../config/database';
import {
  parsePositiveIntId,
  validateListRemoteCommandsQuery,
} from '../validators/remote-command.validator';

function sendServerError(res: Response, error: unknown): void {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[RemoteCommandsController] ${message}`);
  res.status(500).json({
    status: 'error',
    message: 'Internal server error',
  });
}

function serializeCommandSummary(cmd: {
  id: number;
  subscriptionId: number;
  commandType: string;
  status: string;
  payload: Prisma.JsonValue;
  errorMessage: string | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
  executedAt: Date | null;
  createdAt: Date;
  subscription: {
    clientId: number;
    domain: string;
    client: {
      name: string;
    };
  };
}) {
  return {
    id: cmd.id,
    subscriptionId: cmd.subscriptionId,
    clientId: cmd.subscription.clientId,
    clientName: cmd.subscription.client.name,
    domain: cmd.subscription.domain,
    commandType: cmd.commandType,
    status: cmd.status,
    payload: cmd.payload ?? {},
    errorMessage: cmd.errorMessage,
    sentAt: cmd.sentAt ? cmd.sentAt.toISOString() : null,
    deliveredAt: cmd.deliveredAt ? cmd.deliveredAt.toISOString() : null,
    executedAt: cmd.executedAt ? cmd.executedAt.toISOString() : null,
    createdAt: cmd.createdAt.toISOString(),
  };
}

export async function listRemoteCommands(req: Request, res: Response): Promise<void> {
  const validation = validateListRemoteCommandsQuery(req.query as Record<string, unknown>);
  if (!validation.valid) {
    res.status(400).json({
      status: 'error',
      message: validation.message,
      errors: validation.errors,
    });
    return;
  }

  const { search, status, page, pageSize } = validation.data;

  try {
    const where: Prisma.RemoteCommandWhereInput = {};
    if (status) {
      where.status = status;
    }

    if (search) {
      const numericId = parsePositiveIntId(search);
      if (numericId !== null) {
        where.OR = [
          { id: numericId },
          { subscription: { client: { name: { contains: search } } } },
        ];
      } else {
        where.subscription = {
          client: {
            name: { contains: search },
          },
        };
      }
    }

    const [rows, filteredTotal, groupedCounts] = await Promise.all([
      prisma.remoteCommand.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          subscriptionId: true,
          commandType: true,
          status: true,
          payload: true,
          errorMessage: true,
          sentAt: true,
          deliveredAt: true,
          executedAt: true,
          createdAt: true,
          subscription: {
            select: {
              clientId: true,
              domain: true,
              client: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      }),
      prisma.remoteCommand.count({ where }),
      prisma.remoteCommand.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    let totalAll = 0;
    let pendingCount = 0;
    let executedCount = 0;
    let failedCount = 0;

    for (const group of groupedCounts) {
      const count = group._count._all;
      totalAll += count;
      if (group.status === 'pending') pendingCount = count;
      if (group.status === 'executed') executedCount = count;
      if (group.status === 'failed') failedCount = count;
    }

    res.status(200).json({
      status: 'ok',
      data: {
        commands: rows.map(serializeCommandSummary),
        stats: {
          total: totalAll,
          pending: pendingCount,
          executed: executedCount,
          failed: failedCount,
        },
        total: filteredTotal,
        page,
        pageSize,
      },
    });
  } catch (error) {
    sendServerError(res, error);
  }
}

export async function getRemoteCommandById(req: Request, res: Response): Promise<void> {
  const id = parsePositiveIntId(req.params.id);
  if (id === null) {
    res.status(400).json({
      status: 'error',
      message: 'Invalid command ID',
    });
    return;
  }

  try {
    const command = await prisma.remoteCommand.findUnique({
      where: { id },
      select: {
        id: true,
        subscriptionId: true,
        commandType: true,
        status: true,
        payload: true,
        errorMessage: true,
        sentAt: true,
        deliveredAt: true,
        executedAt: true,
        createdAt: true,
        subscription: {
          select: {
            clientId: true,
            domain: true,
            status: true,
            client: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
        },
        subscriptionLogs: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            eventType: true,
            status: true,
            message: true,
            metadata: true,
            createdAt: true,
          },
        },
      },
    });

    if (!command) {
      res.status(404).json({
        status: 'error',
        message: 'Remote command not found',
      });
      return;
    }

    const previousSync =
      command.commandType === 'sync_package'
        ? await prisma.remoteCommand.findFirst({
            where: {
              subscriptionId: command.subscriptionId,
              commandType: 'sync_package',
              id: { lt: command.id },
            },
            orderBy: { id: 'desc' },
            select: { payload: true },
          })
        : null;

    res.status(200).json({
      status: 'ok',
      data: {
        ...serializeCommandSummary(command),
        previousPayload: previousSync?.payload ?? null,
        client: command.subscription.client,
        subscription: {
          id: command.subscriptionId,
          domain: command.subscription.domain,
          status: command.subscription.status,
        },
        logs: command.subscriptionLogs.map((log) => ({
          id: Number(log.id),
          eventType: log.eventType,
          status: log.status,
          message: log.message ?? '',
          metadata:
            log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata)
              ? log.metadata
              : null,
          createdAt: log.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    sendServerError(res, error);
  }
}
