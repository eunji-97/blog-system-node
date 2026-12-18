import { type PasswordHasher } from '../../auth/domain/PasswordHasher.js';
import { type TransactionManager } from '../../common/application/TransactionManager.js';
import { Email } from '../domain/Email.js';
import { Member } from '../domain/Member.js';
import { MemberDomainException } from '../domain/MemberDomainException.js';
import { MemberErrorCode } from '../domain/MemberErrorCode.js';
import { type MemberRepository } from '../domain/MemberRepository.js';
import { Nickname } from '../domain/Nickname.js';
import { RawPassword } from '../domain/RawPassword.js';
import { type MemberPasswordChangedEventPublisher } from './MemberPasswordChangedEvent.js';
import { type MemberResult, toMemberResult } from './MemberResult.js';
import {
  type MemberWithdrawnEventPublisher,
  NoopMemberWithdrawnEventPublisher,
} from './MemberWithdrawnEvent.js';

export type MemberClock = () => Date;

export class MemberService {
  private readonly memberRepository: MemberRepository;
  private readonly passwordHasher: PasswordHasher;
  private readonly transactionManager: TransactionManager;
  private readonly passwordChangedEventPublisher: MemberPasswordChangedEventPublisher;
  private readonly memberWithdrawnEventPublisher: MemberWithdrawnEventPublisher;
  private readonly clock: MemberClock;

  public constructor(
    memberRepository: MemberRepository,
    passwordHasher: PasswordHasher,
    transactionManager: TransactionManager,
    passwordChangedEventPublisher: MemberPasswordChangedEventPublisher,
    memberWithdrawnEventPublisher: MemberWithdrawnEventPublisher = new NoopMemberWithdrawnEventPublisher(),
    clock: MemberClock = () => new Date(),
  ) {
    this.memberRepository = memberRepository;
    this.passwordHasher = passwordHasher;
    this.transactionManager = transactionManager;
    this.passwordChangedEventPublisher = passwordChangedEventPublisher;
    this.memberWithdrawnEventPublisher = memberWithdrawnEventPublisher;
    this.clock = clock;
  }

  public async register(
    rawEmail: string,
    rawPasswordValue: string,
    rawNickname: string,
  ): Promise<MemberResult> {
    const email = Email.create(rawEmail);
    const rawPassword = RawPassword.create(rawPasswordValue);
    const nickname = Nickname.create(rawNickname);

    if (await this.memberRepository.existsByEmail(email)) {
      throw new MemberDomainException(MemberErrorCode.DUPLICATE_EMAIL);
    }
    if (await this.memberRepository.existsByNickname(nickname)) {
      throw new MemberDomainException(MemberErrorCode.DUPLICATE_NICKNAME);
    }

    const passwordHash = await this.passwordHasher.hash(rawPassword);
    const saved = await this.memberRepository.save(Member.register(email, passwordHash, nickname));
    return toMemberResult(saved);
  }

  public async findById(memberId: number): Promise<MemberResult> {
    const member = await this.requireActiveMember(memberId);
    return toMemberResult(member);
  }

  public async changeNickname(memberId: number, rawNickname: string): Promise<MemberResult> {
    const newNickname = Nickname.create(rawNickname);
    const member = await this.requireActiveMember(memberId);

    if (member.requireNickname().equals(newNickname)) {
      return toMemberResult(member);
    }

    if (await this.memberRepository.existsByNickname(newNickname)) {
      throw new MemberDomainException(MemberErrorCode.DUPLICATE_NICKNAME);
    }

    member.changeNickname(newNickname);
    const updated = await this.memberRepository.save(member);
    return toMemberResult(updated);
  }

  public async changePassword(
    memberId: number,
    currentRawPassword: string,
    newRawPasswordValue: string,
  ): Promise<void> {
    if (currentRawPassword.trim().length === 0) {
      throw new MemberDomainException(MemberErrorCode.INVALID_CURRENT_PASSWORD);
    }

    const newRawPassword = RawPassword.create(newRawPasswordValue);
    const member = await this.requireActiveMember(memberId);

    const matchesCurrent = await this.passwordHasher.matches(
      currentRawPassword,
      member.requirePasswordHash(),
    );
    if (!matchesCurrent) {
      throw new MemberDomainException(MemberErrorCode.INVALID_CURRENT_PASSWORD);
    }

    const sameAsCurrent = await this.passwordHasher.matches(
      newRawPassword.value,
      member.requirePasswordHash(),
    );
    if (sameAsCurrent) {
      throw new MemberDomainException(MemberErrorCode.SAME_AS_CURRENT_PASSWORD);
    }

    const newPasswordHash = await this.passwordHasher.hash(newRawPassword);
    await this.transactionManager.runInTransaction(async () => {
      member.changePassword(newPasswordHash);
      await this.memberRepository.save(member);
      await this.passwordChangedEventPublisher.publish({ memberId });
    });
  }

  public async withdraw(memberId: number, currentRawPassword: string): Promise<void> {
    if (currentRawPassword.trim().length === 0) {
      throw new MemberDomainException(MemberErrorCode.INVALID_CURRENT_PASSWORD);
    }

    const member = await this.requireActiveMember(memberId);

    const matchesCurrent = await this.passwordHasher.matches(
      currentRawPassword,
      member.requirePasswordHash(),
    );
    if (!matchesCurrent) {
      throw new MemberDomainException(MemberErrorCode.INVALID_CURRENT_PASSWORD);
    }

    const now = this.clock();
    await this.transactionManager.runInTransaction(async () => {
      member.withdraw(now);
      await this.memberRepository.save(member);
      await this.memberWithdrawnEventPublisher.publish({ memberId });
    });
  }

  private async requireActiveMember(memberId: number): Promise<Member> {
    const member = await this.memberRepository.findActiveById(memberId);
    if (member === null) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_NOT_FOUND);
    }
    return member;
  }
}
