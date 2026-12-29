import express, { type Express, type Request, type Response } from 'express';
import { type AuthService } from './auth/application/AuthService.js';
import { type TokenProvider } from './auth/domain/TokenProvider.js';
import { AuthController } from './auth/web/AuthController.js';
import {
  createAuthenticateJwtMiddleware,
  createOptionalAuthenticateJwtMiddleware,
} from './auth/web/authenticateJwt.js';
import { createAuthRouter } from './auth/web/authRouter.js';
import { type CommentService } from './comment/application/CommentService.js';
import { CommentController } from './comment/web/CommentController.js';
import { createCommentRouter } from './comment/web/commentRouter.js';
import { createCorsMiddleware } from './common/web/corsMiddleware.js';
import { createErrorHandler, type ErrorLogger } from './common/web/errorHandler.js';
import { type MemberService } from './member/application/MemberService.js';
import { MemberController } from './member/web/MemberController.js';
import { createMemberRouter } from './member/web/memberRouter.js';
import { type PostService } from './post/application/PostService.js';
import { PostController } from './post/web/PostController.js';
import { createPostRouter } from './post/web/postRouter.js';

export interface CreateAppOptions {
  readonly logger?: ErrorLogger;
  readonly corsAllowedOrigins?: readonly string[];
  readonly memberService?: MemberService;
  readonly authService?: AuthService;
  readonly postService?: PostService;
  readonly commentService?: CommentService;
  readonly tokenProvider?: TokenProvider;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(createCorsMiddleware(options.corsAllowedOrigins));
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  const authenticateJwt =
    options.tokenProvider !== undefined
      ? createAuthenticateJwtMiddleware(options.tokenProvider)
      : undefined;
  const optionalAuthenticateJwt =
    options.tokenProvider !== undefined
      ? createOptionalAuthenticateJwtMiddleware(options.tokenProvider)
      : undefined;

  if (options.memberService !== undefined) {
    const memberController = new MemberController(options.memberService);
    app.use('/api/v1/members', createMemberRouter(memberController, authenticateJwt));
  }

  if (options.authService !== undefined) {
    const authController = new AuthController(options.authService);
    app.use('/api/v1/auth', createAuthRouter(authController));
  }

  if (options.postService !== undefined) {
    const postController = new PostController(options.postService);
    app.use(
      '/api/v1/posts',
      createPostRouter(postController, authenticateJwt, optionalAuthenticateJwt),
    );
  }

  if (options.commentService !== undefined) {
    const commentController = new CommentController(options.commentService);
    app.use(
      '/api/v1',
      createCommentRouter(commentController, authenticateJwt, optionalAuthenticateJwt),
    );
  }

  app.use(createErrorHandler(options.logger));

  return app;
}
