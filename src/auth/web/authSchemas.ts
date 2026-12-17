import { z } from 'zod';

const nonBlankRefreshToken = z
  .string({ error: '리프레시 토큰은 비어 있을 수 없습니다.' })
  .refine((value) => value.trim().length > 0, {
    error: '리프레시 토큰은 비어 있을 수 없습니다.',
  });

export const loginRequestSchema = z.object({
  email: z
    .string({ error: '이메일은 비어 있을 수 없습니다.' })
    .refine((value) => value.trim().length > 0, {
      error: '이메일은 비어 있을 수 없습니다.',
    }),
  rawPassword: z
    .string({ error: '원문 비밀번호는 비어 있을 수 없습니다.' })
    .refine((value) => value.trim().length > 0, {
      error: '원문 비밀번호는 비어 있을 수 없습니다.',
    }),
});

export const refreshTokenRequestSchema = z.object({
  refreshToken: nonBlankRefreshToken,
});

export const logoutRequestSchema = z.object({
  refreshToken: nonBlankRefreshToken,
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type RefreshTokenRequest = z.infer<typeof refreshTokenRequestSchema>;
export type LogoutRequest = z.infer<typeof logoutRequestSchema>;
