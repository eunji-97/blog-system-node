import { describe, expect, it } from 'vitest';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import {
  MemberStatus,
  WITHDRAWN_MEMBER_NICKNAME,
} from '../../../src/member/domain/MemberStatus.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';

function expectMemberDomainError(
  action: () => void,
  expectedCode: MemberErrorCode,
  expectedMessage?: string,
): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(MemberDomainException);
  const domainError = caught as MemberDomainException;
  expect(domainError.errorCode).toBe(expectedCode);
  if (expectedMessage !== undefined) {
    expect(domainError.message).toBe(expectedMessage);
  }
}

describe('Member', () => {
  const email = Email.create('Member@Example.com');
  const hashText = '$2b$10$secretBcryptHashMustNeverBeExposed1234567890';
  const passwordHash = PasswordHash.create(hashText);
  const nickname = Nickname.create('블로그회원1');
  const withdrawnAt = new Date('2026-12-18T06:00:00.000Z');

  it('신규 회원 생성 시 id는 null, 상태는 ACTIVE이며 이메일·비밀번호 해시·닉네임을 보관한다 (R40)', () => {
    const member = Member.register(email, passwordHash, nickname);

    expect(member.id).toBeNull();
    expect(member.status).toBe(MemberStatus.ACTIVE);
    expect(member.isActive()).toBe(true);
    expect(member.isWithdrawn()).toBe(false);
    expect(member.withdrawnAt).toBeNull();
    expect(member.email?.value).toBe('member@example.com');
    expect(member.passwordHash?.value).toBe(hashText);
    expect(member.nickname?.value).toBe('블로그회원1');
    expect(member.requireEmail().equals(email)).toBe(true);
    expect(member.requirePasswordHash().equals(passwordHash)).toBe(true);
    expect(member.requireNickname().equals(nickname)).toBe(true);
    expect(member.displayNickname()).toBe('블로그회원1');
  });

  it('영속성 복원 시 활성 회원과 탈퇴 회원의 상태·필드를 정확히 복원하고 탈퇴 시각을 방어적 복사한다 (R40)', () => {
    const active = Member.reconstitute(1, email, passwordHash, nickname);
    expect(active.id).toBe(1);
    expect(active.status).toBe(MemberStatus.ACTIVE);
    expect(active.withdrawnAt).toBeNull();
    expect(active.email?.equals(email)).toBe(true);
    expect(active.passwordHash?.equals(passwordHash)).toBe(true);
    expect(active.nickname?.equals(nickname)).toBe(true);

    const sourceDate = new Date('2026-12-18T06:00:00.000Z');
    const withdrawn = Member.reconstitute(2, null, null, null, MemberStatus.WITHDRAWN, sourceDate);
    sourceDate.setUTCFullYear(2000);

    expect(withdrawn.id).toBe(2);
    expect(withdrawn.status).toBe(MemberStatus.WITHDRAWN);
    expect(withdrawn.isActive()).toBe(false);
    expect(withdrawn.isWithdrawn()).toBe(true);
    expect(withdrawn.email).toBeNull();
    expect(withdrawn.passwordHash).toBeNull();
    expect(withdrawn.nickname).toBeNull();
    expect(withdrawn.displayNickname()).toBe(WITHDRAWN_MEMBER_NICKNAME);
    expect(withdrawn.displayNickname()).toBe('탈퇴한 회원');
    expect(withdrawn.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');

    const returnedDate = withdrawn.withdrawnAt;
    returnedDate?.setUTCFullYear(1999);
    expect(withdrawn.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');
  });

  it.each([0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    '유효하지 않은 회원 식별자로 복원 시 INVALID_MEMBER_ID 예외를 발생시킨다: %s',
    (invalidId) => {
      expectMemberDomainError(
        () => {
          Member.reconstitute(invalidId, email, passwordHash, nickname);
        },
        MemberErrorCode.INVALID_MEMBER_ID,
        '회원 식별자는 1 이상의 정수이어야 합니다.',
      );
    },
  );

  it('상태와 필드 조합이 불변식(R40)을 위반하면 INVALID_MEMBER_STATE 예외를 발생시킨다', () => {
    const invalidCases: (() => void)[] = [
      () => {
        Member.reconstitute(1, null, passwordHash, nickname, MemberStatus.ACTIVE, null);
      },
      () => {
        Member.reconstitute(1, email, null, nickname, MemberStatus.ACTIVE, null);
      },
      () => {
        Member.reconstitute(1, email, passwordHash, null, MemberStatus.ACTIVE, null);
      },
      () => {
        Member.reconstitute(1, email, passwordHash, nickname, MemberStatus.ACTIVE, withdrawnAt);
      },
      () => {
        Member.reconstitute(1, email, null, null, MemberStatus.WITHDRAWN, withdrawnAt);
      },
      () => {
        Member.reconstitute(1, null, passwordHash, null, MemberStatus.WITHDRAWN, withdrawnAt);
      },
      () => {
        Member.reconstitute(1, null, null, nickname, MemberStatus.WITHDRAWN, withdrawnAt);
      },
      () => {
        Member.reconstitute(1, null, null, null, MemberStatus.WITHDRAWN, null);
      },
      () => {
        Member.reconstitute(1, null, null, null, MemberStatus.WITHDRAWN, new Date('invalid'));
      },
    ];

    for (const invalidCase of invalidCases) {
      expectMemberDomainError(
        invalidCase,
        MemberErrorCode.INVALID_MEMBER_STATE,
        '회원 상태와 필드 구성이 올바르지 않습니다.',
      );
    }
  });

  it('withdraw 호출 시 WITHDRAWN으로 전이하고 개인정보를 null로 비식별화하며 탈퇴 시각을 방어적 복사한다 (R40, R42)', () => {
    const member = Member.reconstitute(42, email, passwordHash, nickname);
    const now = new Date('2026-12-18T06:30:00.000Z');

    member.withdraw(now);
    now.setUTCFullYear(2000);

    expect(member.status).toBe(MemberStatus.WITHDRAWN);
    expect(member.isActive()).toBe(false);
    expect(member.isWithdrawn()).toBe(true);
    expect(member.email).toBeNull();
    expect(member.passwordHash).toBeNull();
    expect(member.nickname).toBeNull();
    expect(member.withdrawnAt?.toISOString()).toBe('2026-12-18T06:30:00.000Z');
    expect(member.displayNickname()).toBe('탈퇴한 회원');
  });

  it('withdraw에 유효하지 않은 시각을 전달하면 INVALID_MEMBER_STATE로 거절한다', () => {
    const member = Member.reconstitute(42, email, passwordHash, nickname);

    expectMemberDomainError(() => {
      member.withdraw(new Date('invalid'));
    }, MemberErrorCode.INVALID_MEMBER_STATE);
    expect(member.isActive()).toBe(true);
  });

  it('이미 탈퇴한 회원은 닉네임 변경·비밀번호 변경·재탈퇴·필수 필드 조회를 모두 MEMBER_ALREADY_WITHDRAWN으로 거절한다 (R43)', () => {
    const member = Member.reconstitute(42, email, passwordHash, nickname);
    member.withdraw(withdrawnAt);

    expectMemberDomainError(
      () => {
        member.withdraw(new Date('2026-12-18T07:00:00.000Z'));
      },
      MemberErrorCode.MEMBER_ALREADY_WITHDRAWN,
      '이미 탈퇴한 회원입니다.',
    );
    expectMemberDomainError(() => {
      member.changeNickname(Nickname.create('새닉네임2'));
    }, MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    expectMemberDomainError(() => {
      member.changePassword(PasswordHash.create('$2b$10$anotherhash'));
    }, MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    expectMemberDomainError(() => {
      member.requireEmail();
    }, MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    expectMemberDomainError(() => {
      member.requirePasswordHash();
    }, MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    expectMemberDomainError(() => {
      member.requireNickname();
    }, MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
  });

  it('toString과 JSON 직렬화 결과에 비밀번호 해시를 포함하지 않고 활성·탈퇴 상태를 정확히 표현한다', () => {
    const member = Member.reconstitute(42, email, passwordHash, nickname);

    const activeText = member.toString();
    const activeJson = JSON.stringify(member);

    expect(activeText).toBe(
      'Member(id=42, status=ACTIVE, email=member@example.com, nickname=블로그회원1)',
    );
    expect(activeText).not.toContain(hashText);
    expect(activeJson).toBe(
      '{"id":42,"status":"ACTIVE","email":"member@example.com","nickname":"블로그회원1","withdrawnAt":null}',
    );
    expect(activeJson).not.toContain(hashText);
    expect(activeJson).not.toContain('passwordHash');

    member.withdraw(withdrawnAt);
    expect(member.toString()).toBe('Member(id=42, status=WITHDRAWN, email=null, nickname=null)');
    expect(JSON.stringify(member)).toBe(
      '{"id":42,"status":"WITHDRAWN","email":null,"nickname":null,"withdrawnAt":"2026-12-18T06:00:00.000Z"}',
    );
  });

  it('changeNickname 호출 시 닉네임을 갱신하고 toString·toJSON에도 반영한다', () => {
    const member = Member.reconstitute(42, email, passwordHash, nickname);

    member.changeNickname(Nickname.create('새닉네임2'));

    expect(member.nickname?.value).toBe('새닉네임2');
    expect(member.toString()).toBe(
      'Member(id=42, status=ACTIVE, email=member@example.com, nickname=새닉네임2)',
    );
    expect(JSON.stringify(member)).toBe(
      '{"id":42,"status":"ACTIVE","email":"member@example.com","nickname":"새닉네임2","withdrawnAt":null}',
    );
    expect(JSON.stringify(member)).not.toContain(hashText);
  });

  it('changePassword 호출 시 비밀번호 해시를 갱신하고 직렬화·로그에 노출하지 않는다', () => {
    const member = Member.reconstitute(42, email, passwordHash, nickname);
    const nextHashText = '$2b$10$newSecretBcryptHashMustNeverBeExposed9876543210';

    member.changePassword(PasswordHash.create(nextHashText));

    expect(member.passwordHash?.value).toBe(nextHashText);
    expect(member.toString()).not.toContain(nextHashText);
    expect(JSON.stringify(member)).not.toContain(nextHashText);
    expect(JSON.stringify(member)).not.toContain('passwordHash');
  });

  it('회원 도메인 오류 코드는 올바른 카테고리와 기본 메시지를 제공한다', () => {
    const invalidCurrent = new MemberDomainException(MemberErrorCode.INVALID_CURRENT_PASSWORD);
    const sameAsCurrent = new MemberDomainException(MemberErrorCode.SAME_AS_CURRENT_PASSWORD);
    const alreadyWithdrawn = new MemberDomainException(MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    const invalidState = new MemberDomainException(MemberErrorCode.INVALID_MEMBER_STATE);

    expect(invalidCurrent.category).toBe('INVALID_INPUT');
    expect(invalidCurrent.message).toBe('현재 비밀번호가 일치하지 않습니다.');
    expect(sameAsCurrent.category).toBe('INVALID_INPUT');
    expect(sameAsCurrent.message).toBe('새 비밀번호는 현재 비밀번호와 달라야 합니다.');
    expect(alreadyWithdrawn.category).toBe('CONFLICT');
    expect(alreadyWithdrawn.message).toBe('이미 탈퇴한 회원입니다.');
    expect(invalidState.category).toBe('INVALID_INPUT');
    expect(invalidState.message).toBe('회원 상태와 필드 구성이 올바르지 않습니다.');
  });
});
