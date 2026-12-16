import { Router } from 'express';
import {
  createClient,
  getClientById,
  listClients,
  updateClient,
} from '../controllers/clients.controller';

const router = Router();

router.get('/', listClients);
router.get('/:id', getClientById);
router.post('/', createClient);
router.patch('/:id', updateClient);

export default router;
