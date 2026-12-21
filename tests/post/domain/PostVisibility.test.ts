import { describe, expect, it } from 'vitest';
import { PostDomainException } from '../../../src/post/domain/PostDomainException.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import {
  DEFAULT_POST_VISIBILITY,
  isPostVisibility,
  parsePostVisibility,
  PostVisibility,
} from '../../../src/post/domain/PostVisibility.js';

describe('PostVisibility', () => {
  it('기본 공개 범위는 PUBLIC이며 허용값 PUBLIC·PRIVATE만 참으로 판별한다 (R46)', () => {
    expect(DEFAULT_POST_VISIBILITY).toBe('PUBLIC');
    expect(isPostVisibility(PostVisibility.PUBLIC)).toBe(true);
    expect(isPostVisibility(PostVisibility.PRIVATE)).toBe(true);
    expect(parsePostVisibility('PUBLIC')).toBe(PostVisibility.PUBLIC);
    expect(parsePostVisibility('PRIVATE')).toBe(PostVisibility.PRIVATE);
  });

  it.each(['public', 'private', 'SECRET', 'HIDDEN', '', ' ', null, undefined, 123, true, {}])(
    '허용되지 않은 공개 범위(%s)를 INVALID_POST_VISIBILITY로 거절한다 (R46)',
    (invalidValue) => {
      expect(isPostVisibility(invalidValue)).toBe(false);
      try {
        parsePostVisibility(invalidValue);
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(PostDomainException);
        expect((error as PostDomainException).errorCode).toBe(
          PostErrorCode.INVALID_POST_VISIBILITY,
        );
      }
    },
  );
});
