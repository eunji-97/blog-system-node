import { type Request, type Response } from 'express';
import { type AuthService } from '../application/AuthService.js';
import {
  loginRequestSchema,
  logoutRequestSchema,
  refreshTokenRequestSchema,
} from './authSchemas.js';
import { toLoginResponse } from './LoginResponse.js';

export class AuthController {
  private readonly authService: AuthService;

  public constructor(authService: AuthService) {
    this.authService = authService;
  }

  public login = async (req: Request, res: Response): Promise<void> => {
    const request = loginRequestSchema.parse(req.body);
    const result = await this.authService.login(request.email, request.rawPassword);
    res.status(200).json(toLoginResponse(result));
  };

  public refresh = async (req: Request, res: Response): Promise<void> => {
    const request = refreshTokenRequestSchema.parse(req.body);
    const result = await this.authService.refresh(request.refreshToken);
    res.status(200).json(toLoginResponse(result));
  };

  public logout = async (req: Request, res: Response): Promise<void> => {
    const request = logoutRequestSchema.parse(req.body);
    await this.authService.logout(request.refreshToken);
    res.status(204).send();
  };
}
