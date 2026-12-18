import { type Member } from '../domain/Member.js';

export interface MemberResult {
  readonly id: number;
  readonly email: string;
  readonly nickname: string;
}

export function toMemberResult(member: Member): MemberResult {
  if (member.id === null) {
    throw new Error('영속화되지 않은 회원은 결과로 변환할 수 없습니다.');
  }
  return {
    id: member.id,
    email: member.requireEmail().value,
    nickname: member.requireNickname().value,
  };
}
