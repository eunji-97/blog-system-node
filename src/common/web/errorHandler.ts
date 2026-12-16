import { type ErrorRequestHandler, type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { BusinessException } from '../exception/BusinessException.js';
import { COMMON_ERROR_DEFAULT_MESSAGES, CommonErrorCode } from '../exception/CommonErrorCode.js';
import { ErrorCategory } from '../exception/ErrorCategory.js';
import { createCommonErrorResponse, createErrorResponse } from './ErrorResponse.js';

export interface ErrorLogger {
  error(context: Record<string, unknown>, message: string): void;
}

const STATUS_BY_CATEGORY: Readonly<Record<ErrorCategory, number>> = {
  [ErrorCategory.INVALID_INPUT]: 400,
  [ErrorCategory.UNAUTHORIZED]: 401,
  [ErrorCategory.FORBIDDEN]: 403,
  [ErrorCategory.NOT_FOUND]: 404,
  [ErrorCategory.CONFLICT]: 409,
  [ErrorCategory.PAYLOAD_TOO_LARGE]: 413,
};

function isInvalidJsonBodyError(error: unknown): boolean {
  if (!(error instanceof SyntaxError)) {
    return false;
  }
  const candidate = error as SyntaxError & { status?: unknown; body?: unknown };
  return candidate.status === 400 && 'body' in candidate;
}

function isUniqueConstraintViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  return (error as { code?: unknown }).code === 'P2002';
}

export function createErrorHandler(logger?: ErrorLogger): ErrorRequestHandler {
  return (error: unknown, _req: Request, res: Response, _next: NextFunction): void => {
    if (error instanceof BusinessException) {
      res
        .status(STATUS_BY_CATEGORY[error.category])
        .json(createErrorResponse(error.code, error.message));
      return;
    }

    if (error instanceof ZodError) {
      const firstMessage =
        error.issues[0]?.message ?? COMMON_ERROR_DEFAULT_MESSAGES[CommonErrorCode.INVALID_INPUT];
      res.status(400).json(createErrorResponse(CommonErrorCode.INVALID_INPUT, firstMessage));
      return;
    }

    if (isInvalidJsonBodyError(error)) {
      res.status(400).json(createCommonErrorResponse(CommonErrorCode.INVALID_REQUEST_BODY));
      return;
    }

    if (isUniqueConstraintViolation(error)) {
      res.status(409).json(createCommonErrorResponse(CommonErrorCode.DATA_CONFLICT));
      return;
    }

    logger?.error({ err: error }, 'Unhandled exception occurred');
    res.status(500).json(createCommonErrorResponse(CommonErrorCode.INTERNAL_SERVER_ERROR));
  };
}
