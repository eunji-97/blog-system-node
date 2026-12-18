export interface PostDeletedEvent {
  readonly postId: number;
}

export interface PostDeletedEventPublisher {
  publish(event: PostDeletedEvent): Promise<void>;
}

export class NoopPostDeletedEventPublisher implements PostDeletedEventPublisher {
  public publish(_event: PostDeletedEvent): Promise<void> {
    return Promise.resolve();
  }
}
