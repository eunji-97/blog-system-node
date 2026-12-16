import bcrypt from 'bcryptjs';
import { type PasswordHasher } from '../domain/PasswordHasher.js';
import { PasswordHash } from '../../member/domain/PasswordHash.js';
import { type RawPassword } from '../../member/domain/RawPassword.js';

export class BcryptPasswordHasher implements PasswordHasher {
  public static readonly DEFAULT_SALT_ROUNDS = 10;
  private static readonly MIN_SALT_ROUNDS = 4;
  private static readonly MAX_SALT_ROUNDS = 31;

  private readonly saltRounds: number;

  public constructor(saltRounds: number = BcryptPasswordHasher.DEFAULT_SALT_ROUNDS) {
    if (
      !Number.isInteger(saltRounds) ||
      saltRounds < BcryptPasswordHasher.MIN_SALT_ROUNDS ||
      saltRounds > BcryptPasswordHasher.MAX_SALT_ROUNDS
    ) {
      throw new Error('BCrypt 작업 계수는 4 이상 31 이하의 정수이어야 합니다.');
    }
    this.saltRounds = saltRounds;
  }

  public async hash(rawPassword: RawPassword): Promise<PasswordHash> {
    const hashed = await bcrypt.hash(rawPassword.value, this.saltRounds);
    return PasswordHash.create(hashed);
  }

  public async matches(rawPassword: string, passwordHash: PasswordHash): Promise<boolean> {
    return bcrypt.compare(rawPassword, passwordHash.value);
  }
}
