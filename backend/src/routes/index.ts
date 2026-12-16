import { Router } from 'express';
import clientsRoutes from './clients.routes';
import healthRoutes from './health.routes';
import localRoutes from './local.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/clients', clientsRoutes);
router.use('/local', localRoutes);

export default router;
