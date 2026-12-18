import { type Email } from './Email.js';
import { type Member } from './Member.js';
import { type Nickname } from './Nickname.js';

export interface MemberRepository {
  save(member: Member): Promise<Member>;
  existsByEmail(email: Email): Promise<boolean>;
  existsByNickname(nickname: Nickname): Promise<boolean>;
  findByEmail(email: Email): Promise<Member | null>;
  findById(id: number): Promise<Member | null>;
  findActiveById(id: number): Promise<Member | null>;
  findAllByIds(ids: readonly number[]): Promise<Member[]>;
}
