import { describe, expect, it } from 'vitest';
import { CryptoRefreshTokenGenerator } from '../../../src/auth/infrastructure/CryptoRefreshTokenGenerator.js';

const BASE64URL_32BYTES_PATTERN = /^[A-Za-z0-9_-]{43}$/;

describe('CryptoRefreshTokenGenerator', () => {
  it('32바이트(256비트) 난수를 패딩 없는 43자 URL-safe Base64 문자열로 생성한다', () => {
    const generator = new CryptoRefreshTokenGenerator();

    const token = generator.generate();

    expect(token).toMatch(BASE64URL_32BYTES_PATTERN);
    expect(Buffer.from(token, 'base64url').byteLength).toBe(32);
  });

  it('연속 생성 시 매번 서로 다른 고유한 리프레시 토큰을 반환한다', () => {
    const generator = new CryptoRefreshTokenGenerator();
    const generated = new Set<string>();

    for (let i = 0; i < 100; i += 1) {
      generated.add(generator.generate());
    }

    expect(generated.size).toBe(100);
  });
});
