import { z } from 'zod';
import { Nickname } from '../domain/Nickname.js';
import { RawPassword } from '../domain/RawPassword.js';

const NICKNAME_PATTERN = /^[가-힣0-9]+$/;

export const registerMemberRequestSchema = z.object({
  email: z
    .string({ error: '이메일은 비어 있을 수 없습니다.' })
    .refine((value) => value.trim().length > 0, {
      error: '이메일은 비어 있을 수 없습니다.',
    }),
  rawPassword: z
    .string({ error: '원문 비밀번호는 비어 있을 수 없습니다.' })
    .min(RawPassword.MIN_LENGTH, '원문 비밀번호 길이는 8자 이상 72자 이하이어야 합니다.')
    .max(RawPassword.MAX_LENGTH, '원문 비밀번호 길이는 8자 이상 72자 이하이어야 합니다.'),
  nickname: z
    .string({ error: '닉네임은 비어 있을 수 없습니다.' })
    .min(Nickname.MIN_LENGTH, '닉네임 길이는 2자 이상 20자 이하이어야 합니다.')
    .max(Nickname.MAX_LENGTH, '닉네임 길이는 2자 이상 20자 이하이어야 합니다.')
    .regex(NICKNAME_PATTERN, '닉네임은 완성형 한글과 숫자만 포함해야 합니다.'),
});

export type RegisterMemberRequest = z.infer<typeof registerMemberRequestSchema>;
