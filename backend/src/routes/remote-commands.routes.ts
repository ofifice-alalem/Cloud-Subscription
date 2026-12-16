import { Router } from 'express';
import {
  getRemoteCommandById,
  listRemoteCommands,
} from '../controllers/remote-commands.controller';

const router = Router();

router.get('/', listRemoteCommands);
router.get('/:id', getRemoteCommandById);

export default router;
