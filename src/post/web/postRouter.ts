import { type RequestHandler, Router } from 'express';
import { type PostController } from './PostController.js';

export function createPostRouter(
  postController: PostController,
  authenticateJwt?: RequestHandler,
  optionalAuthenticateJwt?: RequestHandler,
): Router {
  const router = Router();
  router.get('/', postController.list);
  if (authenticateJwt !== undefined) {
    router.get('/me', authenticateJwt, postController.listMine);
    router.post('/', authenticateJwt, postController.create);
    router.put('/:postId', authenticateJwt, postController.update);
    router.patch('/:postId', authenticateJwt, postController.update);
    router.delete('/:postId', authenticateJwt, postController.delete);
  }
  if (optionalAuthenticateJwt !== undefined) {
    router.get('/:postId', optionalAuthenticateJwt, postController.getById);
  } else {
    router.get('/:postId', postController.getById);
  }
  return router;
}
