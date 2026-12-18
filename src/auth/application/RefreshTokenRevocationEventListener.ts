import {
  type MemberPasswordChangedEvent,
  type MemberPasswordChangedEventPublisher,
} from '../../member/application/MemberPasswordChangedEvent.js';
import {
  type MemberWithdrawnEvent,
  type MemberWithdrawnEventPublisher,
} from '../../member/application/MemberWithdrawnEvent.js';
import { type RefreshTokenRepository } from '../domain/RefreshTokenRepository.js';

export type RefreshTokenRevocationEvent = MemberPasswordChangedEvent | MemberWithdrawnEvent;

export class RefreshTokenRevocationEventListener
  implements MemberPasswordChangedEventPublisher, MemberWithdrawnEventPublisher
{
  private readonly refreshTokenRepository: RefreshTokenRepository;

  public constructor(refreshTokenRepository: RefreshTokenRepository) {
    this.refreshTokenRepository = refreshTokenRepository;
  }

  public publish(event: RefreshTokenRevocationEvent): Promise<void> {
    return this.handle(event);
  }

  public async handle(event: RefreshTokenRevocationEvent): Promise<void> {
    await this.refreshTokenRepository.revokeAllByMemberId(event.memberId);
  }
}
