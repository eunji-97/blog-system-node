import {
  type PostDeletedEvent,
  type PostDeletedEventPublisher,
} from '../../post/application/PostDeletedEvent.js';
import { type CommentRepository } from '../domain/CommentRepository.js';

export class CommentDeletionEventListener implements PostDeletedEventPublisher {
  private readonly commentRepository: CommentRepository;

  public constructor(commentRepository: CommentRepository) {
    this.commentRepository = commentRepository;
  }

  public publish(event: PostDeletedEvent): Promise<void> {
    return this.handle(event);
  }

  public async handle(event: PostDeletedEvent): Promise<void> {
    await this.commentRepository.deleteAllByPostId(event.postId);
  }
}
