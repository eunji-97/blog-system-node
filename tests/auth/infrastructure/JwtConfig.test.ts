import { describe, expect, it } from 'vitest';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';

describe('JwtConfig', () => {
  const validSecret = 'a'.repeat(32);

  it('32바이트 이상의 시크릿과 기본 만료 시간 1,800초로 설정을 생성한다', () => {
    const config = JwtConfig.create(validSecret);

    expect(config.secret).toBe(validSecret);
    expect(config.accessTokenExpirationSeconds).toBe(1800);
  });

  it('toString과 JSON 직렬화에서 JWT 서명 키를 마스킹한다', () => {
    const config = JwtConfig.create(validSecret, 900);

    expect(config.toString()).toBe('JwtConfig[secret=****, accessTokenExpirationSeconds=900]');
    expect(config.toString()).not.toContain(validSecret);
    expect(JSON.stringify(config)).toBe('{"secret":"****","accessTokenExpirationSeconds":900}');
    expect(JSON.stringify(config)).not.toContain(validSecret);
  });

  it('UTF-8 기준 32바이트 미만 시크릿을 거절한다', () => {
    expect(() => JwtConfig.create('a'.repeat(31))).toThrow(
      'JWT 서명 키는 UTF-8 기준 32바이트 이상이어야 합니다.',
    );
  });

  it.each([0, -1, 1.5, Number.NaN])('만료 시간이 1초 이상의 정수가 아니면 거절한다: %s', (sec) => {
    expect(() => JwtConfig.create(validSecret, sec)).toThrow(
      '액세스 토큰 만료 시간은 1초 이상의 정수이어야 합니다.',
    );
  });

  it('환경 변수에서 JWT 설정을 읽어오고 만료 시간 미지정 시 1,800초 기본값을 적용한다', () => {
    const defaultConfig = JwtConfig.fromEnv({ JWT_SECRET: validSecret });
    expect(defaultConfig.accessTokenExpirationSeconds).toBe(1800);

    const customConfig = JwtConfig.fromEnv({
      JWT_SECRET: validSecret,
      JWT_ACCESS_TOKEN_EXPIRATION_SECONDS: '3600',
    });
    expect(customConfig.accessTokenExpirationSeconds).toBe(3600);
  });

  it('JWT_SECRET 환경 변수가 없거나 비어 있으면 예외를 발생시킨다', () => {
    expect(() => JwtConfig.fromEnv({})).toThrow('JWT_SECRET 환경 변수가 설정되어 있지 않습니다.');
    expect(() => JwtConfig.fromEnv({ JWT_SECRET: '' })).toThrow(
      'JWT_SECRET 환경 변수가 설정되어 있지 않습니다.',
    );
  });
});
