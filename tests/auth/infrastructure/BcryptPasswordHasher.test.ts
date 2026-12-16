import { describe, expect, it } from 'vitest';
import { BcryptPasswordHasher } from '../../../src/auth/infrastructure/BcryptPasswordHasher.js';
import { RawPassword } from '../../../src/member/domain/RawPassword.js';

describe('BcryptPasswordHasher', () => {
  it('원문 비밀번호를 BCrypt 단방향 해시로 변환하고 일치 여부를 검증한다', async () => {
    const hasher = new BcryptPasswordHasher(4);
    const rawPassword = RawPassword.create('Password1!');

    const firstHash = await hasher.hash(rawPassword);
    const secondHash = await hasher.hash(rawPassword);

    expect(firstHash.value).not.toBe(rawPassword.value);
    expect(firstHash.value).not.toBe(secondHash.value);
    expect(await hasher.matches('Password1!', firstHash)).toBe(true);
    expect(await hasher.matches('WrongPass1!', firstHash)).toBe(false);
  });

  it.each([3, 32, 10.5])('허용 범위를 벗어난 작업 계수를 거절한다: %s', (rounds) => {
    expect(() => new BcryptPasswordHasher(rounds)).toThrow(
      'BCrypt 작업 계수는 4 이상 31 이하의 정수이어야 합니다.',
    );
  });
});
