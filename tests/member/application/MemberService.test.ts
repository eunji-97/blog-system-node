import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type PasswordHasher } from '../../../src/auth/domain/PasswordHasher.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import {
  type MemberPasswordChangedEvent,
  type MemberPasswordChangedEventPublisher,
} from '../../../src/member/application/MemberPasswordChangedEvent.js';
import { toMemberResult } from '../../../src/member/application/MemberResult.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import {
  type MemberWithdrawnEvent,
  type MemberWithdrawnEventPublisher,
} from '../../../src/member/application/MemberWithdrawnEvent.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { type RawPassword } from '../../../src/member/domain/RawPassword.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

function createStubHasher() {
  const hashFn = vi.fn((raw: RawPassword) =>
    Promise.resolve(PasswordHash.create(`hashed:${raw.value}`)),
  );
  const matchesFn = vi.fn((raw: string, passwordHash: PasswordHash) =>
    Promise.resolve(passwordHash.value === `hashed:${raw}`),
  );
  const passwordHasher: PasswordHasher = {
    hash: hashFn,
    matches: matchesFn,
  };
  return { passwordHasher, hashFn, matchesFn };
}

function createStubPublisher() {
  const publishFn = vi.fn((_event: MemberPasswordChangedEvent) => Promise.resolve());
  const publisher: MemberPasswordChangedEventPublisher = {
    publish: publishFn,
  };
  return { publisher, publishFn };
}

function createStubWithdrawnPublisher() {
  const withdrawPublishFn = vi.fn((_event: MemberWithdrawnEvent) => Promise.resolve());
  const withdrawnPublisher: MemberWithdrawnEventPublisher = {
    publish: withdrawPublishFn,
  };
  return { withdrawnPublisher, withdrawPublishFn };
}

describe('MemberService', () => {
  let memberRepository: InMemoryMemberRepository;
  const fixedNow = new Date('2026-12-18T06:00:00.000Z');

  beforeEach(() => {
    memberRepository = new InMemoryMemberRepository();
  });

  function buildService() {
    const hasher = createStubHasher();
    const transactionManager = new NoopTransactionManager();
    const txSpy = vi.spyOn(transactionManager, 'runInTransaction');
    const eventBus = createStubPublisher();
    const withdrawnEventBus = createStubWithdrawnPublisher();
    const service = new MemberService(
      memberRepository,
      hasher.passwordHasher,
      transactionManager,
      eventBus.publisher,
      withdrawnEventBus.withdrawnPublisher,
      () => fixedNow,
    );
    return { service, txSpy, ...hasher, ...eventBus, ...withdrawnEventBus };
  }

  it('유효한 입력으로 회원을 가입시키고 정규화된 이메일과 비밀번호 해시를 저장한다', async () => {
    const { service, hashFn } = buildService();

    const result = await service.register('  NewMember@Example.COM ', 'Password1!', '신규회원1');

    expect(result).toEqual({
      id: 1,
      email: 'newmember@example.com',
      nickname: '신규회원1',
    });
    expect(hashFn).toHaveBeenCalledTimes(1);

    const stored = await memberRepository.findByEmail(Email.create('newmember@example.com'));
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash?.value).toBe('hashed:Password1!');
    expect(stored?.passwordHash?.value).not.toBe('Password1!');
  });

  it('정규화 결과 이미 등록된 이메일이면 DUPLICATE_EMAIL을 던지고 해시를 생성하지 않는다', async () => {
    const { service, hashFn } = buildService();
    await service.register('dup@example.com', 'Password1!', '기존회원1');
    hashFn.mockClear();

    let caught: unknown;
    try {
      await service.register('  DUP@EXAMPLE.COM ', 'Password1!', '다른닉네임');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.DUPLICATE_EMAIL);
    expect(hashFn).not.toHaveBeenCalled();
  });

  it('이미 등록된 닉네임이면 DUPLICATE_NICKNAME을 던지고 해시를 생성하지 않는다', async () => {
    const { service, hashFn } = buildService();
    await service.register('first@example.com', 'Password1!', '중복닉네임');
    hashFn.mockClear();

    let caught: unknown;
    try {
      await service.register('second@example.com', 'Password1!', '중복닉네임');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.DUPLICATE_NICKNAME);
    expect(hashFn).not.toHaveBeenCalled();
  });

  it('영속화되지 않은 Member를 toMemberResult로 변환하면 예외를 발생시킨다', () => {
    const unsaved = Member.register(
      Email.create('unsaved@example.com'),
      PasswordHash.create('$2b$10$hash'),
      Nickname.create('미저장회원'),
    );

    expect(() => toMemberResult(unsaved)).toThrow(
      '영속화되지 않은 회원은 결과로 변환할 수 없습니다.',
    );
  });

  it('식별자로 등록된 회원을 조회한다', async () => {
    const { service } = buildService();
    const created = await service.register('me@example.com', 'Password1!', '내정보회원1');

    const found = await service.findById(created.id);

    expect(found).toEqual({
      id: created.id,
      email: 'me@example.com',
      nickname: '내정보회원1',
    });
  });

  it('존재하지 않는 식별자로 조회하면 MEMBER_NOT_FOUND 예외를 던진다', async () => {
    const { service } = buildService();

    let caught: unknown;
    try {
      await service.findById(999);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.errorCode).toBe(MemberErrorCode.MEMBER_NOT_FOUND);
    expect(domainError.message).toBe('회원을 찾을 수 없습니다.');
  });

  it('유효한 신규 닉네임으로 수정하면 저장소에 갱신하고 결과를 반환한다 (AC34)', async () => {
    const { service } = buildService();
    const created = await service.register('nick@example.com', 'Password1!', '기존닉네임');

    const updated = await service.changeNickname(created.id, '변경닉네임2');

    expect(updated).toEqual({
      id: created.id,
      email: 'nick@example.com',
      nickname: '변경닉네임2',
    });
    const stored = await memberRepository.findById(created.id);
    expect(stored?.nickname?.value).toBe('변경닉네임2');
  });

  it('본인의 현재 닉네임과 동일한 값으로 수정하면 중복 조회·저장 없이 멱등하게 반환한다 (AC35)', async () => {
    const { service } = buildService();
    const created = await service.register('same@example.com', 'Password1!', '동일닉네임');
    const existsSpy = vi.spyOn(memberRepository, 'existsByNickname');
    const saveSpy = vi.spyOn(memberRepository, 'save');

    const result = await service.changeNickname(created.id, '동일닉네임');

    expect(result).toEqual({
      id: created.id,
      email: 'same@example.com',
      nickname: '동일닉네임',
    });
    expect(existsSpy).not.toHaveBeenCalled();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('다른 회원이 사용 중인 닉네임으로 수정하면 DUPLICATE_NICKNAME 예외를 던진다 (AC36)', async () => {
    const { service } = buildService();
    const first = await service.register('first@example.com', 'Password1!', '첫번째회원');
    await service.register('second@example.com', 'Password1!', '두번째회원');
    const saveSpy = vi.spyOn(memberRepository, 'save');

    let caught: unknown;
    try {
      await service.changeNickname(first.id, '두번째회원');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.DUPLICATE_NICKNAME);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('정책에 어긋나는 닉네임으로 수정하면 저장소 조회 없이 INVALID_NICKNAME 예외를 던진다 (AC37)', async () => {
    const { service } = buildService();
    const created = await service.register('invalid@example.com', 'Password1!', '정상닉네임');
    const findSpy = vi.spyOn(memberRepository, 'findActiveById');

    let caught: unknown;
    try {
      await service.changeNickname(created.id, 'abc');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.INVALID_NICKNAME);
    expect(findSpy).not.toHaveBeenCalled();
  });

  it('존재하지 않는 회원의 닉네임 수정 요청은 MEMBER_NOT_FOUND 예외를 던진다 (AC38)', async () => {
    const { service } = buildService();

    let caught: unknown;
    try {
      await service.changeNickname(999, '새닉네임1');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.MEMBER_NOT_FOUND);
  });

  it('유효한 비밀번호 수정 시 단일 트랜잭션 내에서 해시를 갱신하고 비밀번호 변경 이벤트를 발행한다 (AC39, AC40)', async () => {
    const { service, txSpy, publishFn } = buildService();
    const created = await service.register('pw@example.com', 'OldPassword1!', '비번회원1');

    await service.changePassword(created.id, 'OldPassword1!', 'NewPassword2@');

    const stored = await memberRepository.findById(created.id);
    expect(stored?.passwordHash?.value).toBe('hashed:NewPassword2@');
    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(publishFn).toHaveBeenCalledTimes(1);
    expect(publishFn).toHaveBeenCalledWith({ memberId: created.id });
  });

  it('현재 비밀번호가 비어 있거나 공백뿐이면 조회·해시 비교 없이 INVALID_CURRENT_PASSWORD를 던진다 (AC44)', async () => {
    const { service, matchesFn, publishFn } = buildService();
    const created = await service.register('blank@example.com', 'OldPassword1!', '공백회원1');
    const findSpy = vi.spyOn(memberRepository, 'findActiveById');

    for (const blank of ['', '   ']) {
      let caught: unknown;
      try {
        await service.changePassword(created.id, blank, 'NewPassword2@');
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(MemberDomainException);
      expect((caught as MemberDomainException).errorCode).toBe(
        MemberErrorCode.INVALID_CURRENT_PASSWORD,
      );
    }

    expect(findSpy).not.toHaveBeenCalled();
    expect(matchesFn).not.toHaveBeenCalled();
    expect(publishFn).not.toHaveBeenCalled();
  });

  it('존재하지 않는 회원의 비밀번호 수정은 MEMBER_NOT_FOUND를 던지고 이벤트를 발행하지 않는다 (AC45)', async () => {
    const { service, publishFn } = buildService();

    let caught: unknown;
    try {
      await service.changePassword(999, 'OldPassword1!', 'NewPassword2@');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.MEMBER_NOT_FOUND);
    expect(publishFn).not.toHaveBeenCalled();
  });

  it('현재 비밀번호가 일치하지 않으면 INVALID_CURRENT_PASSWORD를 던지고 해시와 이벤트를 변경하지 않는다 (AC41)', async () => {
    const { service, hashFn, publishFn } = buildService();
    const created = await service.register('wrongpw@example.com', 'OldPassword1!', '오류비번1');
    hashFn.mockClear();
    const saveSpy = vi.spyOn(memberRepository, 'save');

    let caught: unknown;
    try {
      await service.changePassword(created.id, 'WrongPassword1!', 'NewPassword2@');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(
      MemberErrorCode.INVALID_CURRENT_PASSWORD,
    );
    expect(hashFn).not.toHaveBeenCalled();
    expect(saveSpy).not.toHaveBeenCalled();
    expect(publishFn).not.toHaveBeenCalled();
    expect((await memberRepository.findById(created.id))?.passwordHash?.value).toBe(
      'hashed:OldPassword1!',
    );
  });

  it('신규 비밀번호가 현재 비밀번호와 동일하면 SAME_AS_CURRENT_PASSWORD를 던지고 변경하지 않는다 (AC42)', async () => {
    const { service, hashFn, publishFn } = buildService();
    const created = await service.register('samepw@example.com', 'SamePassword1!', '동일비번1');
    hashFn.mockClear();
    const saveSpy = vi.spyOn(memberRepository, 'save');

    let caught: unknown;
    try {
      await service.changePassword(created.id, 'SamePassword1!', 'SamePassword1!');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(
      MemberErrorCode.SAME_AS_CURRENT_PASSWORD,
    );
    expect(hashFn).not.toHaveBeenCalled();
    expect(saveSpy).not.toHaveBeenCalled();
    expect(publishFn).not.toHaveBeenCalled();
  });

  it('신규 비밀번호가 정책을 위반하면 조회 없이 INVALID_RAW_PASSWORD를 던진다 (AC43)', async () => {
    const { service, publishFn } = buildService();
    const created = await service.register('weakpw@example.com', 'OldPassword1!', '약한비번1');
    const findSpy = vi.spyOn(memberRepository, 'findActiveById');

    let caught: unknown;
    try {
      await service.changePassword(created.id, 'OldPassword1!', 'weakpassword');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.INVALID_RAW_PASSWORD);
    expect(findSpy).not.toHaveBeenCalled();
    expect(publishFn).not.toHaveBeenCalled();
  });

  it('올바른 현재 비밀번호로 탈퇴하면 단일 트랜잭션에서 WITHDRAWN 비식별화 저장과 MemberWithdrawnEvent 발행을 수행한다 (R41, R42, R44)', async () => {
    const { service, txSpy, withdrawPublishFn } = buildService();
    const created = await service.register('bye@example.com', 'Password1!', '탈퇴회원1');

    await service.withdraw(created.id, 'Password1!');

    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(withdrawPublishFn).toHaveBeenCalledTimes(1);
    expect(withdrawPublishFn).toHaveBeenCalledWith({ memberId: created.id });

    const stored = await memberRepository.findById(created.id);
    expect(stored?.isWithdrawn()).toBe(true);
    expect(stored?.email).toBeNull();
    expect(stored?.nickname).toBeNull();
    expect(stored?.passwordHash).toBeNull();
    expect(stored?.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');

    // 탈퇴 직후 보호된 회원 유스케이스는 모두 MEMBER_NOT_FOUND로 차단된다 (AC81, AC84)
    await expect(service.findById(created.id)).rejects.toMatchObject({
      errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
    });
    await expect(service.changeNickname(created.id, '새닉네임2')).rejects.toMatchObject({
      errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
    });
    await expect(
      service.changePassword(created.id, 'Password1!', 'NewPassword2@'),
    ).rejects.toMatchObject({
      errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
    });
    await expect(service.withdraw(created.id, 'Password1!')).rejects.toMatchObject({
      errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
    });

    // 탈퇴 완료된 동일 이메일·닉네임으로 신규 가입이 성공한다 (AC86)
    const rejoined = await service.register('bye@example.com', 'NewPassword2@', '탈퇴회원1');
    expect(rejoined.id).not.toBe(created.id);
    expect(rejoined.email).toBe('bye@example.com');
    expect(rejoined.nickname).toBe('탈퇴회원1');
  });

  it('탈퇴 시 현재 비밀번호가 비어 있거나 불일치하거나 미존재 회원이면 상태를 변경하지 않고 이벤트를 발행하지 않는다 (AC78, AC79, AC81)', async () => {
    const { service, matchesFn, withdrawPublishFn } = buildService();
    const created = await service.register('keep@example.com', 'Password1!', '유지회원1');
    const findSpy = vi.spyOn(memberRepository, 'findActiveById');

    for (const blank of ['', '   ']) {
      await expect(service.withdraw(created.id, blank)).rejects.toMatchObject({
        errorCode: MemberErrorCode.INVALID_CURRENT_PASSWORD,
      });
    }
    expect(findSpy).not.toHaveBeenCalled();
    expect(matchesFn).not.toHaveBeenCalled();

    await expect(service.withdraw(999, 'Password1!')).rejects.toMatchObject({
      errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
    });

    await expect(service.withdraw(created.id, 'WrongPassword1!')).rejects.toMatchObject({
      errorCode: MemberErrorCode.INVALID_CURRENT_PASSWORD,
    });

    expect(withdrawPublishFn).not.toHaveBeenCalled();
    expect((await memberRepository.findActiveById(created.id))?.isActive()).toBe(true);
  });

  it('기본 NoopMemberWithdrawnEventPublisher와 기본 시계로도 탈퇴가 정상 동작한다', async () => {
    const { passwordHasher } = createStubHasher();
    const { publisher } = createStubPublisher();
    const defaultService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      publisher,
    );
    const created = await defaultService.register('noop@example.com', 'Password1!', '기본탈퇴1');

    await defaultService.withdraw(created.id, 'Password1!');

    const stored = await memberRepository.findById(created.id);
    expect(stored?.isWithdrawn()).toBe(true);
    expect(stored?.withdrawnAt).toBeInstanceOf(Date);
  });
});
