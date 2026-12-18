export const MemberStatus = {
  ACTIVE: 'ACTIVE',
  WITHDRAWN: 'WITHDRAWN',
} as const;

export type MemberStatus = (typeof MemberStatus)[keyof typeof MemberStatus];

export const WITHDRAWN_MEMBER_NICKNAME = '탈퇴한 회원';
