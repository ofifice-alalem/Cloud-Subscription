import { Router } from 'express';
import clientsRoutes from './clients.routes';
import healthRoutes from './health.routes';
import localRoutes from './local.routes';
import remoteCommandsRoutes from './remote-commands.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/clients', clientsRoutes);
router.use('/local', localRoutes);
router.use('/remote-commands', remoteCommandsRoutes);

export default router;
