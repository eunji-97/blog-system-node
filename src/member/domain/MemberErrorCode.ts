import { ErrorCategory } from '../../common/exception/ErrorCategory.js';

export const MemberErrorCode = {
  INVALID_EMAIL: 'INVALID_EMAIL',
  INVALID_RAW_PASSWORD: 'INVALID_RAW_PASSWORD',
  INVALID_PASSWORD_HASH: 'INVALID_PASSWORD_HASH',
  INVALID_NICKNAME: 'INVALID_NICKNAME',
  INVALID_MEMBER_ID: 'INVALID_MEMBER_ID',
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
  SAME_AS_CURRENT_PASSWORD: 'SAME_AS_CURRENT_PASSWORD',
  DUPLICATE_EMAIL: 'DUPLICATE_EMAIL',
  DUPLICATE_NICKNAME: 'DUPLICATE_NICKNAME',
  MEMBER_NOT_FOUND: 'MEMBER_NOT_FOUND',
  MEMBER_ALREADY_WITHDRAWN: 'MEMBER_ALREADY_WITHDRAWN',
  INVALID_MEMBER_STATE: 'INVALID_MEMBER_STATE',
} as const;

export type MemberErrorCode = (typeof MemberErrorCode)[keyof typeof MemberErrorCode];

export const MEMBER_ERROR_CATEGORIES: Readonly<Record<MemberErrorCode, ErrorCategory>> = {
  [MemberErrorCode.INVALID_EMAIL]: ErrorCategory.INVALID_INPUT,
  [MemberErrorCode.INVALID_RAW_PASSWORD]: ErrorCategory.INVALID_INPUT,
  [MemberErrorCode.INVALID_PASSWORD_HASH]: ErrorCategory.INVALID_INPUT,
  [MemberErrorCode.INVALID_NICKNAME]: ErrorCategory.INVALID_INPUT,
  [MemberErrorCode.INVALID_MEMBER_ID]: ErrorCategory.INVALID_INPUT,
  [MemberErrorCode.INVALID_CURRENT_PASSWORD]: ErrorCategory.INVALID_INPUT,
  [MemberErrorCode.SAME_AS_CURRENT_PASSWORD]: ErrorCategory.INVALID_INPUT,
  [MemberErrorCode.DUPLICATE_EMAIL]: ErrorCategory.CONFLICT,
  [MemberErrorCode.DUPLICATE_NICKNAME]: ErrorCategory.CONFLICT,
  [MemberErrorCode.MEMBER_NOT_FOUND]: ErrorCategory.NOT_FOUND,
  [MemberErrorCode.MEMBER_ALREADY_WITHDRAWN]: ErrorCategory.CONFLICT,
  [MemberErrorCode.INVALID_MEMBER_STATE]: ErrorCategory.INVALID_INPUT,
};

export const MEMBER_ERROR_DEFAULT_MESSAGES: Readonly<Record<MemberErrorCode, string>> = {
  [MemberErrorCode.INVALID_EMAIL]: '이메일 형식이 올바르지 않습니다.',
  [MemberErrorCode.INVALID_RAW_PASSWORD]:
    '원문 비밀번호는 영문 대문자, 영문 소문자, 숫자, 특수문자를 각각 최소 1자 이상 포함해야 합니다.',
  [MemberErrorCode.INVALID_PASSWORD_HASH]: '비밀번호 해시는 비어 있을 수 없습니다.',
  [MemberErrorCode.INVALID_NICKNAME]: '닉네임은 완성형 한글과 숫자만 포함해야 합니다.',
  [MemberErrorCode.INVALID_MEMBER_ID]: '회원 식별자는 1 이상의 정수이어야 합니다.',
  [MemberErrorCode.INVALID_CURRENT_PASSWORD]: '현재 비밀번호가 일치하지 않습니다.',
  [MemberErrorCode.SAME_AS_CURRENT_PASSWORD]: '새 비밀번호는 현재 비밀번호와 달라야 합니다.',
  [MemberErrorCode.DUPLICATE_EMAIL]: '이미 등록된 이메일입니다.',
  [MemberErrorCode.DUPLICATE_NICKNAME]: '이미 등록된 닉네임입니다.',
  [MemberErrorCode.MEMBER_NOT_FOUND]: '회원을 찾을 수 없습니다.',
  [MemberErrorCode.MEMBER_ALREADY_WITHDRAWN]: '이미 탈퇴한 회원입니다.',
  [MemberErrorCode.INVALID_MEMBER_STATE]: '회원 상태와 필드 구성이 올바르지 않습니다.',
};
