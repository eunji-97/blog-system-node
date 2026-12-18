import { describe, expect, it } from 'vitest';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { CommentDomainException } from '../../../src/comment/domain/CommentDomainException.js';
import { CommentErrorCode } from '../../../src/comment/domain/CommentErrorCode.js';
import { ErrorCategory } from '../../../src/common/exception/ErrorCategory.js';

describe('CommentContent', () => {
  it('원문 서식과 줄바꿈을 보존하며 1자 이상 1,000자 이하 댓글 본문을 생성한다 (R33, R34)', () => {
    const formatted = CommentContent.create('  좋은 글입니다!\n감사합니다  ');
    expect(formatted.value).toBe('  좋은 글입니다!\n감사합니다  ');
    expect(formatted.toString()).toBe('  좋은 글입니다!\n감사합니다  ');

    const minLength = CommentContent.create('a');
    expect(minLength.value).toBe('a');

    const maxLength = CommentContent.create('댓'.repeat(1_000));
    expect(maxLength.value).toHaveLength(1_000);
  });

  it('동등성(equals)을 값 기준으로 비교한다', () => {
    const first = CommentContent.create('댓글 1');
    const second = CommentContent.create('댓글 1');
    const third = CommentContent.create('댓글 2');

    expect(first.equals(second)).toBe(true);
    expect(first.equals(third)).toBe(false);
  });

  it.each([
    { label: '빈 문자열', raw: '' },
    { label: '공백·줄바꿈만 포함', raw: '   \n\t  ' },
    { label: '1,001자 초과', raw: 'a'.repeat(1_001) },
    { label: '앞뒤 공백 포함 1,001자 초과', raw: ` ${'a'.repeat(1_000)}` },
  ])(
    '유효하지 않은 댓글 본문을 INVALID_COMMENT_CONTENT로 거절한다 ($label, R33, R34)',
    ({ raw }) => {
      try {
        CommentContent.create(raw);
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(CommentDomainException);
        const domainError = error as CommentDomainException;
        expect(domainError.name).toBe('CommentDomainException');
        expect(domainError.errorCode).toBe(CommentErrorCode.INVALID_COMMENT_CONTENT);
        expect(domainError.category).toBe(ErrorCategory.INVALID_INPUT);
        expect(domainError.message).toBe(
          '댓글 본문은 비어 있을 수 없으며 1자 이상 1,000자 이하이어야 합니다.',
        );
      }
    },
  );
});
