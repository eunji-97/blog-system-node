import { type RequestHandler, Router } from 'express';
import { type PostController } from './PostController.js';

export function createPostRouter(
  postController: PostController,
  authenticateJwt?: RequestHandler,
): Router {
  const router = Router();
  router.get('/', postController.list);
  router.get('/:postId', postController.getById);
  if (authenticateJwt !== undefined) {
    router.post('/', authenticateJwt, postController.create);
    router.patch('/:postId', authenticateJwt, postController.update);
    router.delete('/:postId', authenticateJwt, postController.delete);
  }
  return router;
}
