import { type PasswordHash } from '../../member/domain/PasswordHash.js';
import { type RawPassword } from '../../member/domain/RawPassword.js';

export interface PasswordHasher {
  hash(rawPassword: RawPassword): Promise<PasswordHash>;
  matches(rawPassword: string, passwordHash: PasswordHash): Promise<boolean>;
}
