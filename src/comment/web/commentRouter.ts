import { type RequestHandler, Router } from 'express';
import { type CommentController } from './CommentController.js';

export function createCommentRouter(
  commentController: CommentController,
  authenticateJwt?: RequestHandler,
  optionalAuthenticateJwt?: RequestHandler,
): Router {
  const router = Router();
  if (optionalAuthenticateJwt !== undefined) {
    router.get('/posts/:postId/comments', optionalAuthenticateJwt, commentController.listByPost);
  } else {
    router.get('/posts/:postId/comments', commentController.listByPost);
  }
  if (authenticateJwt !== undefined) {
    router.post('/posts/:postId/comments', authenticateJwt, commentController.create);
    router.patch('/comments/:commentId', authenticateJwt, commentController.update);
    router.delete('/comments/:commentId', authenticateJwt, commentController.delete);
  }
  return router;
}
