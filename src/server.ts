import 'dotenv/config';
import { createApp } from './app.js';
import { AuthService } from './auth/application/AuthService.js';
import { RefreshTokenRevocationEventListener } from './auth/application/RefreshTokenRevocationEventListener.js';
import { BcryptPasswordHasher } from './auth/infrastructure/BcryptPasswordHasher.js';
import { CryptoRefreshTokenGenerator } from './auth/infrastructure/CryptoRefreshTokenGenerator.js';
import { JwtConfig } from './auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from './auth/infrastructure/JwtTokenProvider.js';
import { PrismaRefreshTokenRepository } from './auth/infrastructure/PrismaRefreshTokenRepository.js';
import { Sha256RefreshTokenHasher } from './auth/infrastructure/Sha256RefreshTokenHasher.js';
import { CommentDeletionEventListener } from './comment/application/CommentDeletionEventListener.js';
import { CommentService } from './comment/application/CommentService.js';
import { PrismaCommentRepository } from './comment/infrastructure/PrismaCommentRepository.js';
import { createLogger } from './common/infrastructure/logger.js';
import { createPrismaClient } from './common/infrastructure/prisma.js';
import { PrismaTransactionManager } from './common/infrastructure/PrismaTransactionManager.js';
import { parseCorsAllowedOrigins } from './common/web/corsMiddleware.js';
import { MemberService } from './member/application/MemberService.js';
import { PrismaMemberRepository } from './member/infrastructure/PrismaMemberRepository.js';
import { PostService } from './post/application/PostService.js';
import { PrismaPostRepository } from './post/infrastructure/PrismaPostRepository.js';

const logger = createLogger();
const rawPort = process.env['PORT'] ?? '3000';
const port = Number.parseInt(rawPort, 10);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT environment variable: ${rawPort}`);
}

const prisma = createPrismaClient();
const transactionManager = new PrismaTransactionManager(prisma);
const memberRepository = new PrismaMemberRepository(prisma);
const postRepository = new PrismaPostRepository(prisma);
const commentRepository = new PrismaCommentRepository(prisma);
const refreshTokenRepository = new PrismaRefreshTokenRepository(prisma);
const refreshTokenRevocationEventListener = new RefreshTokenRevocationEventListener(
  refreshTokenRepository,
);
const postDeletedEventPublisher = new CommentDeletionEventListener(commentRepository);
const passwordHasher = new BcryptPasswordHasher();
const jwtConfig = JwtConfig.fromEnv();
const tokenProvider = new JwtTokenProvider(jwtConfig);
const refreshTokenGenerator = new CryptoRefreshTokenGenerator();
const refreshTokenHasher = new Sha256RefreshTokenHasher();

const memberService = new MemberService(
  memberRepository,
  passwordHasher,
  transactionManager,
  refreshTokenRevocationEventListener,
  refreshTokenRevocationEventListener,
);
const authService = new AuthService({
  memberRepository,
  passwordHasher,
  tokenProvider,
  refreshTokenRepository,
  refreshTokenGenerator,
  refreshTokenHasher,
  refreshTokenExpirationSeconds: jwtConfig.refreshTokenExpirationSeconds,
});
const postService = new PostService(
  postRepository,
  memberRepository,
  undefined,
  transactionManager,
  postDeletedEventPublisher,
);
const commentService = new CommentService(commentRepository, postRepository, memberRepository);

const corsAllowedOrigins = parseCorsAllowedOrigins(process.env['CORS_ALLOWED_ORIGINS']);

const app = createApp({
  logger,
  corsAllowedOrigins,
  memberService,
  authService,
  postService,
  commentService,
  tokenProvider,
});

app.listen(port, () => {
  logger.info({ port }, 'blog-system-node server started');
});
