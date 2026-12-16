import { Router } from 'express';
import {
  acknowledgeCommandDelivered,
  getPendingCommands,
  reportCommandExecuted,
  syncSubscription,
  wanCheck,
} from '../controllers/local.controller';
import { localAuthMiddleware } from '../middleware/local-auth.middleware';

const router = Router();

router.use(localAuthMiddleware);

router.post('/subscription/sync', syncSubscription);
router.post('/wan-check', wanCheck);
router.get('/commands/pending', getPendingCommands);
router.post('/commands/:commandId/delivered', acknowledgeCommandDelivered);
router.post('/commands/:commandId/executed', reportCommandExecuted);

export default router;
