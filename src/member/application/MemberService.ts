import { type PasswordHasher } from '../../auth/domain/PasswordHasher.js';
import { Email } from '../domain/Email.js';
import { Member } from '../domain/Member.js';
import { MemberDomainException } from '../domain/MemberDomainException.js';
import { MemberErrorCode } from '../domain/MemberErrorCode.js';
import { type MemberRepository } from '../domain/MemberRepository.js';
import { Nickname } from '../domain/Nickname.js';
import { RawPassword } from '../domain/RawPassword.js';
import { type MemberResult, toMemberResult } from './MemberResult.js';

export class MemberService {
  private readonly memberRepository: MemberRepository;
  private readonly passwordHasher: PasswordHasher;

  public constructor(memberRepository: MemberRepository, passwordHasher: PasswordHasher) {
    this.memberRepository = memberRepository;
    this.passwordHasher = passwordHasher;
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
    const member = await this.memberRepository.findById(memberId);
    if (member === null) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_NOT_FOUND);
    }
    return toMemberResult(member);
  }
}
