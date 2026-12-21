import { type Request, type Response } from 'express';
import { AuthErrorCode } from '../../auth/domain/AuthErrorCode.js';
import { AuthException } from '../../auth/domain/AuthException.js';
import { type AuthenticatedRequest } from '../../auth/web/authenticateJwt.js';
import { type CommentService } from '../application/CommentService.js';
import { toCommentItemResponse, toCommentPageResponse } from './CommentResponse.js';
import {
  commentIdParamSchema,
  createCommentRequestSchema,
  listCommentsQuerySchema,
  postCommentsParamSchema,
  updateCommentRequestSchema,
} from './commentSchemas.js';

function requireAuthenticatedMemberId(req: Request): number {
  const memberId = (req as AuthenticatedRequest).authenticatedMemberId;
  if (memberId === undefined) {
    throw new AuthException(AuthErrorCode.AUTHENTICATION_REQUIRED);
  }
  return memberId;
}

export class CommentController {
  private readonly commentService: CommentService;

  public constructor(commentService: CommentService) {
    this.commentService = commentService;
  }

  public create = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const params = postCommentsParamSchema.parse(req.params);
    const body = createCommentRequestSchema.parse(req.body);
    const result = await this.commentService.create(memberId, params.postId, body.content);
    res.status(201).json(toCommentItemResponse(result));
  };

  public listByPost = async (req: Request, res: Response): Promise<void> => {
    const params = postCommentsParamSchema.parse(req.params);
    const query = listCommentsQuerySchema.parse(req.query);
    const viewerMemberId = (req as AuthenticatedRequest).authenticatedMemberId;
    const result = await this.commentService.findPageByPostId(
      params.postId,
      query.page,
      query.size,
      viewerMemberId,
    );
    res.status(200).json(toCommentPageResponse(result));
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const params = commentIdParamSchema.parse(req.params);
    const body = updateCommentRequestSchema.parse(req.body);
    const result = await this.commentService.update(memberId, params.commentId, body.content);
    res.status(200).json(toCommentItemResponse(result));
  };

  public delete = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const params = commentIdParamSchema.parse(req.params);
    await this.commentService.delete(memberId, params.commentId);
    res.status(204).send();
  };
}
