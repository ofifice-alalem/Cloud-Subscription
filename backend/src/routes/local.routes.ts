import { Router } from 'express';
import {
  confirmLocalActivationRequest,
  getLocalActivationRequestStatus,
  submitLocalActivationRequest,
} from '../controllers/activation-requests.controller';
import {
  acknowledgeCommandDelivered,
  getPendingCommands,
  reportCommandExecuted,
  syncSubscription,
  wanCheck,
} from '../controllers/local.controller';
import { localAuthMiddleware } from '../middleware/local-auth.middleware';

const router = Router();

// Public onboarding routes (device does not have domain or activation code yet)
router.post('/activation-requests', submitLocalActivationRequest);
router.get('/activation-requests/:id', getLocalActivationRequestStatus);
router.post('/activation-requests/:id/confirm', confirmLocalActivationRequest);

router.use(localAuthMiddleware);

router.post('/subscription/sync', syncSubscription);
router.post('/wan-check', wanCheck);
router.get('/commands/pending', getPendingCommands);
router.post('/commands/:commandId/delivered', acknowledgeCommandDelivered);
router.post('/commands/:commandId/executed', reportCommandExecuted);

export default router;
