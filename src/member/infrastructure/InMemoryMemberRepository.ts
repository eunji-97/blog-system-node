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
      if (existing.email.equals(member.email)) {
        return Promise.reject(new MemberDomainException(MemberErrorCode.DUPLICATE_EMAIL));
      }
      if (existing.nickname.equals(member.nickname)) {
        return Promise.reject(new MemberDomainException(MemberErrorCode.DUPLICATE_NICKNAME));
      }
    }

    const assignedId = member.id ?? this.nextId++;
    const saved = Member.reconstitute(
      assignedId,
      member.email,
      member.passwordHash,
      member.nickname,
    );
    this.store.set(assignedId, saved);
    return Promise.resolve(saved);
  }

  public existsByEmail(email: Email): Promise<boolean> {
    for (const existing of this.store.values()) {
      if (existing.email.equals(email)) {
        return Promise.resolve(true);
      }
    }
    return Promise.resolve(false);
  }

  public existsByNickname(nickname: Nickname): Promise<boolean> {
    for (const existing of this.store.values()) {
      if (existing.nickname.equals(nickname)) {
        return Promise.resolve(true);
      }
    }
    return Promise.resolve(false);
  }

  public findByEmail(email: Email): Promise<Member | null> {
    for (const existing of this.store.values()) {
      if (existing.email.equals(email)) {
        return Promise.resolve(existing);
      }
    }
    return Promise.resolve(null);
  }

  public findById(id: number): Promise<Member | null> {
    return Promise.resolve(this.store.get(id) ?? null);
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
