import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { BusinessException } from '../../../src/common/exception/BusinessException.js';
import { CommonErrorCode } from '../../../src/common/exception/CommonErrorCode.js';
import { ErrorCategory } from '../../../src/common/exception/ErrorCategory.js';
import { createErrorHandler, type ErrorLogger } from '../../../src/common/web/errorHandler.js';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';

function createTestApp(logger?: ErrorLogger): Express {
  const app = express();
  app.use(express.json());

  app.get('/business/:category', (req) => {
    const category = req.params.category as ErrorCategory;
    throw new BusinessException(`TEST_${category}`, category, `카테고리 오류: ${category}`);
  });

  app.get('/member-invalid', () => {
    throw new MemberDomainException(MemberErrorCode.INVALID_EMAIL);
  });

  app.get('/member-duplicate', () => {
    throw new MemberDomainException(MemberErrorCode.DUPLICATE_EMAIL);
  });

  app.post('/zod', (req, res) => {
    const schema = z.object({
      email: z.email('이메일 형식이 올바르지 않습니다.'),
    });
    schema.parse(req.body);
    res.status(200).json({ ok: true });
  });

  app.get('/unique-violation', () => {
    const prismaLikeError = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
    });
    throw prismaLikeError;
  });

  app.get('/unexpected', () => {
    throw new Error('secret-password-hash-and-internal-stack');
  });

  app.use(createErrorHandler(logger));
  return app;
}

describe('createErrorHandler', () => {
  it.each([
    [ErrorCategory.INVALID_INPUT, 400],
    [ErrorCategory.UNAUTHORIZED, 401],
    [ErrorCategory.FORBIDDEN, 403],
    [ErrorCategory.NOT_FOUND, 404],
    [ErrorCategory.CONFLICT, 409],
    [ErrorCategory.PAYLOAD_TOO_LARGE, 413],
  ])(
    'BusinessException 카테고리 %s를 HTTP %d 표준 오류 응답으로 변환한다',
    async (category, expectedStatus) => {
      const app = createTestApp();

      const response = await request(app).get(`/business/${category}`);

      expect(response.status).toBe(expectedStatus);
      const body = response.body as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual(['code', 'message', 'timestamp']);
      expect(body['code']).toBe(`TEST_${category}`);
      expect(body['message']).toBe(`카테고리 오류: ${category}`);
      expect(Number.isNaN(Date.parse(String(body['timestamp'])))).toBe(false);
    },
  );

  it('MemberDomainException을 도메인 오류 코드와 매핑된 HTTP 상태로 변환한다', async () => {
    const app = createTestApp();

    const invalidRes = await request(app).get('/member-invalid');
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.code).toBe(MemberErrorCode.INVALID_EMAIL);
    expect(invalidRes.body.message).toBe('이메일 형식이 올바르지 않습니다.');

    const duplicateRes = await request(app).get('/member-duplicate');
    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.code).toBe(MemberErrorCode.DUPLICATE_EMAIL);
    expect(duplicateRes.body.message).toBe('이미 등록된 이메일입니다.');
  });

  it('ZodError 검증 실패를 400 INVALID_INPUT과 첫 번째 검증 메시지로 변환한다', async () => {
    const app = createTestApp();

    const response = await request(app).post('/zod').send({ email: 'not-an-email' });

    expect(response.status).toBe(400);
    const body = response.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['code', 'message', 'timestamp']);
    expect(body['code']).toBe(CommonErrorCode.INVALID_INPUT);
    expect(body['message']).toBe('이메일 형식이 올바르지 않습니다.');
  });

  it('손상된 JSON 요청 본문을 400 INVALID_REQUEST_BODY로 변환한다', async () => {
    const app = createTestApp();

    const response = await request(app)
      .post('/zod')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe(CommonErrorCode.INVALID_REQUEST_BODY);
    expect(response.body.message).toBe('요청 본문을 읽을 수 없습니다.');
  });

  it('미변환 P2002 고유성 위반 오류를 409 DATA_CONFLICT로 변환한다', async () => {
    const app = createTestApp();

    const response = await request(app).get('/unique-violation');

    expect(response.status).toBe(409);
    expect(response.body.code).toBe(CommonErrorCode.DATA_CONFLICT);
    expect(response.body.message).toBe('이미 등록된 정보와 중복됩니다.');
  });

  it('예기치 못한 오류는 로거에 기록하고 내부 메시지·스택 트레이스 없이 500을 반환한다', async () => {
    const errorSpy = vi.fn();
    const logger: ErrorLogger = { error: errorSpy };
    const app = createTestApp(logger);

    const response = await request(app).get('/unexpected');

    expect(response.status).toBe(500);
    const body = response.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['code', 'message', 'timestamp']);
    expect(body['code']).toBe(CommonErrorCode.INTERNAL_SERVER_ERROR);
    expect(body['message']).toBe('서버 내부 오류가 발생했습니다.');
    expect(JSON.stringify(body)).not.toContain('secret-password-hash');
    expect(JSON.stringify(body)).not.toContain('stack');
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
