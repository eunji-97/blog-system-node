import { type Request, type Response } from 'express';
import { type AuthService } from '../application/AuthService.js';
import { loginRequestSchema } from './authSchemas.js';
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
}
