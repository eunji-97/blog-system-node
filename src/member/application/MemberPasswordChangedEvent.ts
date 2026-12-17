export interface MemberPasswordChangedEvent {
  readonly memberId: number;
}

export interface MemberPasswordChangedEventPublisher {
  publish(event: MemberPasswordChangedEvent): Promise<void>;
}
