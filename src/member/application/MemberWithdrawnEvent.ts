export interface MemberWithdrawnEvent {
  readonly memberId: number;
}

export interface MemberWithdrawnEventPublisher {
  publish(event: MemberWithdrawnEvent): Promise<void>;
}

export class NoopMemberWithdrawnEventPublisher implements MemberWithdrawnEventPublisher {
  public publish(): Promise<void> {
    return Promise.resolve();
  }
}
