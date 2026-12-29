import { type MemberResult } from '../application/MemberResult.js';

export interface MemberResponse {
  readonly id: number;
  readonly email: string;
  readonly nickname: string;
  readonly profileImageUrl: string | null;
}

export function toMemberResponse(result: MemberResult): MemberResponse {
  return {
    id: result.id,
    email: result.email,
    nickname: result.nickname,
    profileImageUrl: null,
  };
}
