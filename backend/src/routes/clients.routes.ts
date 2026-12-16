import { Router } from 'express';
import {
  createClient,
  getClientById,
  listClients,
  updateClient,
} from '../controllers/clients.controller';
import {
  createClientSubscription,
  getClientSubscription,
  triggerManualKillSwitch,
  updateClientSubscription,
} from '../controllers/subscriptions.controller';

const router = Router();

router.get('/', listClients);
router.get('/:id', getClientById);
router.post('/', createClient);
router.patch('/:id', updateClient);

router.get('/:id/subscription', getClientSubscription);
router.post('/:id/subscription', createClientSubscription);
router.patch('/:id/subscription', updateClientSubscription);
router.post('/:id/subscription/kill-switch', triggerManualKillSwitch);

export default router;
