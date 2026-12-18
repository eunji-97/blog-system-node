import { describe, expect, it } from 'vitest';
import { ErrorCategory } from '../../../src/common/exception/ErrorCategory.js';
import { PostDomainException } from '../../../src/post/domain/PostDomainException.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';

describe('PostTitle', () => {
  it('앞뒤 공백을 제거하고 1자 이상 100자 이하 제목을 생성한다 (R25, R26)', () => {
    const trimmed = PostTitle.create('  첫 번째 게시글  ');
    expect(trimmed.value).toBe('첫 번째 게시글');
    expect(trimmed.toString()).toBe('첫 번째 게시글');

    const minLength = PostTitle.create('가');
    expect(minLength.value).toBe('가');

    const maxLength = PostTitle.create(`  ${'제목'.repeat(50)}  `);
    expect(maxLength.value).toHaveLength(100);
  });

  it('동등성(equals)을 값 기준으로 비교한다', () => {
    const first = PostTitle.create('같은 제목');
    const second = PostTitle.create('  같은 제목  ');
    const third = PostTitle.create('다른 제목');

    expect(first.equals(second)).toBe(true);
    expect(first.equals(third)).toBe(false);
  });

  it.each([
    { label: '빈 문자열', raw: '' },
    { label: '공백만 포함', raw: '   \t\n  ' },
    { label: '101자 초과', raw: 'a'.repeat(101) },
  ])('유효하지 않은 제목을 INVALID_POST_TITLE로 거절한다 ($label, R25, R26)', ({ raw }) => {
    try {
      PostTitle.create(raw);
      expect.unreachable('예외가 발생해야 합니다.');
    } catch (error) {
      expect(error).toBeInstanceOf(PostDomainException);
      const domainError = error as PostDomainException;
      expect(domainError.name).toBe('PostDomainException');
      expect(domainError.errorCode).toBe(PostErrorCode.INVALID_POST_TITLE);
      expect(domainError.category).toBe(ErrorCategory.INVALID_INPUT);
      expect(domainError.message).toBe(
        '게시글 제목은 앞뒤 공백 제거 후 1자 이상 100자 이하이어야 합니다.',
      );
    }
  });
});
