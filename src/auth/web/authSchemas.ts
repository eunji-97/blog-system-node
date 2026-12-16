import { z } from 'zod';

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

export type LoginRequest = z.infer<typeof loginRequestSchema>;
