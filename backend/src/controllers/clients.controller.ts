import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { prisma } from '../config/database';
import {
  parseClientId,
  validateCreateClientInput,
  validateUpdateClientInput,
} from '../validators/client.validator';

function sendServerError(res: Response, error: unknown): void {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[ClientsController] ${message}`);
  res.status(500).json({
    status: 'error',
    message: 'Internal server error',
  });
}

export async function listClients(_req: Request, res: Response): Promise<void> {
  try {
    const clients = await prisma.client.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({
      status: 'ok',
      data: clients,
    });
  } catch (error) {
    sendServerError(res, error);
  }
}

export async function getClientById(req: Request, res: Response): Promise<void> {
  const id = parseClientId(req.params.id);
  if (id === null) {
    res.status(400).json({
      status: 'error',
      message: 'Invalid client ID',
    });
    return;
  }

  try {
    const client = await prisma.client.findUnique({ where: { id } });
    if (!client) {
      res.status(404).json({
        status: 'error',
        message: 'Client not found',
      });
      return;
    }

    res.status(200).json({
      status: 'ok',
      data: client,
    });
  } catch (error) {
    sendServerError(res, error);
  }
}

export async function createClient(req: Request, res: Response): Promise<void> {
  const validation = validateCreateClientInput(req.body);
  if (!validation.valid) {
    res.status(400).json({
      status: 'error',
      message: validation.message,
      errors: validation.errors,
    });
    return;
  }

  try {
    const client = await prisma.client.create({
      data: validation.data,
    });

    res.status(201).json({
      status: 'ok',
      data: client,
    });
  } catch (error) {
    sendServerError(res, error);
  }
}

export async function updateClient(req: Request, res: Response): Promise<void> {
  const id = parseClientId(req.params.id);
  if (id === null) {
    res.status(400).json({
      status: 'error',
      message: 'Invalid client ID',
    });
    return;
  }

  const validation = validateUpdateClientInput(req.body);
  if (!validation.valid) {
    res.status(400).json({
      status: 'error',
      message: validation.message,
      errors: validation.errors,
    });
    return;
  }

  try {
    const client = await prisma.client.update({
      where: { id },
      data: validation.data,
    });

    res.status(200).json({
      status: 'ok',
      data: client,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      res.status(404).json({
        status: 'error',
        message: 'Client not found',
      });
      return;
    }
    sendServerError(res, error);
  }
}
