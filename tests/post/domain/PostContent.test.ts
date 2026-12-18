import { describe, expect, it } from 'vitest';
import { ErrorCategory } from '../../../src/common/exception/ErrorCategory.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostDomainException } from '../../../src/post/domain/PostDomainException.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';

describe('PostContent', () => {
  it('원문 서식과 줄바꿈을 보존하며 1자 이상 10,000자 이하 본문을 생성한다 (R27, R28)', () => {
    const formatted = PostContent.create('  첫 줄\n둘째 줄  ');
    expect(formatted.value).toBe('  첫 줄\n둘째 줄  ');
    expect(formatted.toString()).toBe('  첫 줄\n둘째 줄  ');

    const minLength = PostContent.create('a');
    expect(minLength.value).toBe('a');

    const maxLength = PostContent.create('본'.repeat(10_000));
    expect(maxLength.value).toHaveLength(10_000);
  });

  it('동등성(equals)을 값 기준으로 비교한다', () => {
    const first = PostContent.create('본문 1');
    const second = PostContent.create('본문 1');
    const third = PostContent.create('본문 2');

    expect(first.equals(second)).toBe(true);
    expect(first.equals(third)).toBe(false);
  });

  it.each([
    { label: '빈 문자열', raw: '' },
    { label: '공백·줄바꿈만 포함', raw: '   \n\t  ' },
    { label: '10,001자 초과', raw: 'a'.repeat(10_001) },
    { label: '앞뒤 공백 포함 10,001자 초과', raw: ` ${'a'.repeat(10_000)}` },
  ])('유효하지 않은 본문을 INVALID_POST_CONTENT로 거절한다 ($label, R27, R28)', ({ raw }) => {
    try {
      PostContent.create(raw);
      expect.unreachable('예외가 발생해야 합니다.');
    } catch (error) {
      expect(error).toBeInstanceOf(PostDomainException);
      const domainError = error as PostDomainException;
      expect(domainError.errorCode).toBe(PostErrorCode.INVALID_POST_CONTENT);
      expect(domainError.category).toBe(ErrorCategory.INVALID_INPUT);
      expect(domainError.message).toBe(
        '게시글 본문은 비어 있을 수 없으며 1자 이상 10,000자 이하이어야 합니다.',
      );
    }
  });
});
