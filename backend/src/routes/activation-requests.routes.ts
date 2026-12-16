import { Router } from 'express';
import {
  issueActivationCode,
  listActivationRequests,
  rejectActivationRequest,
} from '../controllers/activation-requests.controller';

const router = Router();

router.get('/', listActivationRequests);
router.post('/:id/issue-code', issueActivationCode);
router.post('/:id/reject', rejectActivationRequest);

export default router;
