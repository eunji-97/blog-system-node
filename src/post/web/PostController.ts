import { type Request, type Response } from 'express';
import { AuthErrorCode } from '../../auth/domain/AuthErrorCode.js';
import { AuthException } from '../../auth/domain/AuthException.js';
import { type AuthenticatedRequest } from '../../auth/web/authenticateJwt.js';
import { type PostService } from '../application/PostService.js';
import { toPostDetailResponse, toPostPageResponse } from './PostResponse.js';
import {
  createPostRequestSchema,
  listMyPostsQuerySchema,
  listPostsQuerySchema,
  postIdParamSchema,
  updatePostRequestSchema,
} from './postSchemas.js';

function requireAuthenticatedMemberId(req: Request): number {
  const memberId = (req as AuthenticatedRequest).authenticatedMemberId;
  if (memberId === undefined) {
    throw new AuthException(AuthErrorCode.AUTHENTICATION_REQUIRED);
  }
  return memberId;
}

export class PostController {
  private readonly postService: PostService;

  public constructor(postService: PostService) {
    this.postService = postService;
  }

  public create = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const body = createPostRequestSchema.parse(req.body);
    const result = await this.postService.create(
      memberId,
      body.title,
      body.content,
      body.visibility,
    );
    res.status(201).json(toPostDetailResponse(result));
  };

  public list = async (req: Request, res: Response): Promise<void> => {
    const query = listPostsQuerySchema.parse(req.query);
    const result = await this.postService.findPage(query.page, query.size);
    res.status(200).json(toPostPageResponse(result));
  };

  public listMine = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const query = listMyPostsQuerySchema.parse(req.query);
    const result = await this.postService.findMyPage(
      memberId,
      query.page,
      query.size,
      query.visibility,
    );
    res.status(200).json(toPostPageResponse(result));
  };

  public getById = async (req: Request, res: Response): Promise<void> => {
    const params = postIdParamSchema.parse(req.params);
    const viewerMemberId = (req as AuthenticatedRequest).authenticatedMemberId;
    const result = await this.postService.findById(params.postId, viewerMemberId);
    res.status(200).json(toPostDetailResponse(result));
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const params = postIdParamSchema.parse(req.params);
    const body = updatePostRequestSchema.parse(req.body);
    const result = await this.postService.update(
      memberId,
      params.postId,
      body.title,
      body.content,
      body.visibility,
    );
    res.status(200).json(toPostDetailResponse(result));
  };

  public delete = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const params = postIdParamSchema.parse(req.params);
    await this.postService.delete(memberId, params.postId);
    res.status(204).send();
  };
}
