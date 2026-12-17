import { Router } from 'express';
import { type AuthController } from './AuthController.js';

export function createAuthRouter(authController: AuthController): Router {
  const router = Router();
  router.post('/login', authController.login);
  router.post('/refresh', authController.refresh);
  router.post('/logout', authController.logout);
  return router;
}
