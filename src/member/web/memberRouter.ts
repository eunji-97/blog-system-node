import { type RequestHandler, Router } from 'express';
import { type MemberController } from './MemberController.js';

export function createMemberRouter(
  memberController: MemberController,
  authenticateJwt?: RequestHandler,
): Router {
  const router = Router();
  router.post('/', memberController.register);
  if (authenticateJwt !== undefined) {
    router.get('/me', authenticateJwt, memberController.getMe);
  }
  return router;
}
