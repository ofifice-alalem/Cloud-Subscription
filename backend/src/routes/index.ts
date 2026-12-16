import { Router } from 'express';
import clientsRoutes from './clients.routes';
import healthRoutes from './health.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/clients', clientsRoutes);

export default router;
