import { z } from 'zod';
import { Nickname } from '../domain/Nickname.js';
import { RawPassword } from '../domain/RawPassword.js';

const NICKNAME_PATTERN = /^[가-힣0-9]+$/;

const nicknameSchema = z
  .string({ error: '닉네임은 비어 있을 수 없습니다.' })
  .min(Nickname.MIN_LENGTH, '닉네임 길이는 2자 이상 20자 이하이어야 합니다.')
  .max(Nickname.MAX_LENGTH, '닉네임 길이는 2자 이상 20자 이하이어야 합니다.')
  .regex(NICKNAME_PATTERN, '닉네임은 완성형 한글과 숫자만 포함해야 합니다.');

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
  nickname: nicknameSchema,
});

export type RegisterMemberRequest = z.infer<typeof registerMemberRequestSchema>;

export const changeNicknameRequestSchema = z.object({
  nickname: nicknameSchema,
});

export type ChangeNicknameRequest = z.infer<typeof changeNicknameRequestSchema>;

const currentRawPasswordSchema = z
  .string({ error: '현재 원문 비밀번호는 비어 있을 수 없습니다.' })
  .refine((value) => value.trim().length > 0, {
    error: '현재 원문 비밀번호는 비어 있을 수 없습니다.',
  });

export const changePasswordRequestSchema = z.object({
  currentRawPassword: currentRawPasswordSchema,
  newRawPassword: z
    .string({ error: '신규 원문 비밀번호는 비어 있을 수 없습니다.' })
    .refine((value) => value.trim().length > 0, {
      error: '신규 원문 비밀번호는 비어 있을 수 없습니다.',
    })
    .min(RawPassword.MIN_LENGTH, '원문 비밀번호 길이는 8자 이상 72자 이하이어야 합니다.')
    .max(RawPassword.MAX_LENGTH, '원문 비밀번호 길이는 8자 이상 72자 이하이어야 합니다.'),
});

export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export const withdrawMemberRequestSchema = z.object({
  currentRawPassword: currentRawPasswordSchema,
});

export type WithdrawMemberRequest = z.infer<typeof withdrawMemberRequestSchema>;
