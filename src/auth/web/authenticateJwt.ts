import { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { AuthErrorCode } from '../domain/AuthErrorCode.js';
import { AuthException } from '../domain/AuthException.js';
import { type TokenProvider } from '../domain/TokenProvider.js';

const BEARER_PREFIX = 'Bearer ';

export interface AuthenticatedRequest extends Request {
  authenticatedMemberId?: number;
}

function extractMemberIdFromHeader(
  authorizationHeader: string,
  tokenProvider: TokenProvider,
): number {
  if (!authorizationHeader.startsWith(BEARER_PREFIX)) {
    throw new AuthException(AuthErrorCode.INVALID_TOKEN);
  }
  const accessToken = authorizationHeader.slice(BEARER_PREFIX.length);
  return tokenProvider.extractMemberId(accessToken);
}

export function createAuthenticateJwtMiddleware(tokenProvider: TokenProvider): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authorizationHeader = req.header('authorization');
    if (authorizationHeader === undefined) {
      throw new AuthException(AuthErrorCode.AUTHENTICATION_REQUIRED);
    }

    (req as AuthenticatedRequest).authenticatedMemberId = extractMemberIdFromHeader(
      authorizationHeader,
      tokenProvider,
    );
    next();
  };
}

export function createOptionalAuthenticateJwtMiddleware(
  tokenProvider: TokenProvider,
): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authorizationHeader = req.header('authorization');
    if (authorizationHeader !== undefined) {
      (req as AuthenticatedRequest).authenticatedMemberId = extractMemberIdFromHeader(
        authorizationHeader,
        tokenProvider,
      );
    }
    next();
  };
}
