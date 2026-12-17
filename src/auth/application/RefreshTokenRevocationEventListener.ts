import {
  type MemberPasswordChangedEvent,
  type MemberPasswordChangedEventPublisher,
} from '../../member/application/MemberPasswordChangedEvent.js';
import { type RefreshTokenRepository } from '../domain/RefreshTokenRepository.js';

export class RefreshTokenRevocationEventListener implements MemberPasswordChangedEventPublisher {
  private readonly refreshTokenRepository: RefreshTokenRepository;

  public constructor(refreshTokenRepository: RefreshTokenRepository) {
    this.refreshTokenRepository = refreshTokenRepository;
  }

  public publish(event: MemberPasswordChangedEvent): Promise<void> {
    return this.handle(event);
  }

  public async handle(event: MemberPasswordChangedEvent): Promise<void> {
    await this.refreshTokenRepository.revokeAllByMemberId(event.memberId);
  }
}
