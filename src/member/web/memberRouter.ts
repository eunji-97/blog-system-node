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
    router.patch('/me/nickname', authenticateJwt, memberController.changeNickname);
    router.patch('/me/password', authenticateJwt, memberController.changePassword);
    router.delete('/me', authenticateJwt, memberController.withdraw);
  }
  return router;
}
