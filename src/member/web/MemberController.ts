import { type Request, type Response } from 'express';
import { AuthErrorCode } from '../../auth/domain/AuthErrorCode.js';
import { AuthException } from '../../auth/domain/AuthException.js';
import { type AuthenticatedRequest } from '../../auth/web/authenticateJwt.js';
import { type MemberService } from '../application/MemberService.js';
import { toMemberResponse } from './MemberResponse.js';
import {
  changeNicknameRequestSchema,
  changePasswordRequestSchema,
  registerMemberRequestSchema,
  withdrawMemberRequestSchema,
} from './memberSchemas.js';

function requireAuthenticatedMemberId(req: Request): number {
  const memberId = (req as AuthenticatedRequest).authenticatedMemberId;
  if (memberId === undefined) {
    throw new AuthException(AuthErrorCode.AUTHENTICATION_REQUIRED);
  }
  return memberId;
}

export class MemberController {
  private readonly memberService: MemberService;

  public constructor(memberService: MemberService) {
    this.memberService = memberService;
  }

  public register = async (req: Request, res: Response): Promise<void> => {
    const request = registerMemberRequestSchema.parse(req.body);
    const result = await this.memberService.register(
      request.email,
      request.rawPassword,
      request.nickname,
    );
    res.status(201).json(toMemberResponse(result));
  };

  public getMe = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const result = await this.memberService.findById(memberId);
    res.status(200).json(toMemberResponse(result));
  };

  public changeNickname = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const request = changeNicknameRequestSchema.parse(req.body);
    const result = await this.memberService.changeNickname(memberId, request.nickname);
    res.status(200).json(toMemberResponse(result));
  };

  public changePassword = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const request = changePasswordRequestSchema.parse(req.body);
    await this.memberService.changePassword(
      memberId,
      request.currentRawPassword,
      request.newRawPassword,
    );
    res.status(204).send();
  };

  public withdraw = async (req: Request, res: Response): Promise<void> => {
    const memberId = requireAuthenticatedMemberId(req);
    const request = withdrawMemberRequestSchema.parse(req.body);
    await this.memberService.withdraw(memberId, request.currentRawPassword);
    res.status(204).send();
  };
}
