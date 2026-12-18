import { type Email } from '../domain/Email.js';
import { Member } from '../domain/Member.js';
import { MemberDomainException } from '../domain/MemberDomainException.js';
import { MemberErrorCode } from '../domain/MemberErrorCode.js';
import { type MemberRepository } from '../domain/MemberRepository.js';
import { type Nickname } from '../domain/Nickname.js';

export class InMemoryMemberRepository implements MemberRepository {
  private readonly store = new Map<number, Member>();
  private nextId = 1;

  public save(member: Member): Promise<Member> {
    for (const existing of this.store.values()) {
      if (existing.id === member.id) {
        continue;
      }
      if (existing.email !== null && member.email !== null && existing.email.equals(member.email)) {
        return Promise.reject(new MemberDomainException(MemberErrorCode.DUPLICATE_EMAIL));
      }
      if (
        existing.nickname !== null &&
        member.nickname !== null &&
        existing.nickname.equals(member.nickname)
      ) {
        return Promise.reject(new MemberDomainException(MemberErrorCode.DUPLICATE_NICKNAME));
      }
    }

    const assignedId = member.id ?? this.nextId++;
    const saved = Member.reconstitute(
      assignedId,
      member.email,
      member.passwordHash,
      member.nickname,
      member.status,
      member.withdrawnAt,
    );
    this.store.set(assignedId, saved);
    return Promise.resolve(saved);
  }

  public existsByEmail(email: Email): Promise<boolean> {
    for (const existing of this.store.values()) {
      if (existing.isActive() && existing.email?.equals(email) === true) {
        return Promise.resolve(true);
      }
    }
    return Promise.resolve(false);
  }

  public existsByNickname(nickname: Nickname): Promise<boolean> {
    for (const existing of this.store.values()) {
      if (existing.isActive() && existing.nickname?.equals(nickname) === true) {
        return Promise.resolve(true);
      }
    }
    return Promise.resolve(false);
  }

  public findByEmail(email: Email): Promise<Member | null> {
    for (const existing of this.store.values()) {
      if (existing.isActive() && existing.email?.equals(email) === true) {
        return Promise.resolve(existing);
      }
    }
    return Promise.resolve(null);
  }

  public findById(id: number): Promise<Member | null> {
    return Promise.resolve(this.store.get(id) ?? null);
  }

  public findActiveById(id: number): Promise<Member | null> {
    const member = this.store.get(id);
    return Promise.resolve(member?.isActive() === true ? member : null);
  }

  public findAllByIds(ids: readonly number[]): Promise<Member[]> {
    const members: Member[] = [];
    for (const id of new Set(ids)) {
      const member = this.store.get(id);
      if (member !== undefined) {
        members.push(member);
      }
    }
    return Promise.resolve(members);
  }

  public clear(): void {
    this.store.clear();
    this.nextId = 1;
  }
}
