import { beforeEach, describe, expect, it } from 'vitest';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { PostVisibility } from '../../../src/post/domain/PostVisibility.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('InMemoryPostRepository', () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = new InMemoryPostRepository();
  });

  it('게시글을 공개 범위와 함께 저장·단건 조회·갱신하며 미저장 변경이 누출되지 않는다', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const updatedAt = new Date('2026-12-18T02:00:00.000Z');

    const saved = await repository.save(
      Post.create(
        1,
        PostTitle.create('첫 게시글'),
        PostContent.create('첫 본문'),
        createdAt,
        PostVisibility.PRIVATE,
      ),
    );
    expect(saved.id).toBe(1);
    expect(saved.visibility).toBe(PostVisibility.PRIVATE);

    saved.update(
      PostTitle.create('미저장 수정'),
      PostContent.create('미저장 본문'),
      updatedAt,
      PostVisibility.PUBLIC,
    );
    const reloadedBeforeSave = await repository.findById(1);
    expect(reloadedBeforeSave?.title.value).toBe('첫 게시글');
    expect(reloadedBeforeSave?.visibility).toBe(PostVisibility.PRIVATE);

    const updated = await repository.save(saved);
    expect(updated.id).toBe(1);
    expect(updated.title.value).toBe('미저장 수정');
    expect(updated.content.value).toBe('미저장 본문');
    expect(updated.visibility).toBe(PostVisibility.PUBLIC);
    expect(updated.updatedAt.toISOString()).toBe('2026-12-18T02:00:00.000Z');

    expect(await repository.findById(999)).toBeNull();
  });

  it('findPublicPage는 PUBLIC 게시글만 createdAt DESC, id DESC 순서로 페이징 조회한다 (R31, R48)', async () => {
    const t1 = new Date('2026-12-18T01:00:00.000Z');
    const t2 = new Date('2026-12-18T02:00:00.000Z');

    await repository.save(
      Post.create(1, PostTitle.create('공개1'), PostContent.create('본문1'), t1),
    );
    await repository.save(
      Post.create(
        1,
        PostTitle.create('비공개'),
        PostContent.create('비밀 본문'),
        t2,
        PostVisibility.PRIVATE,
      ),
    );
    await repository.save(
      Post.create(1, PostTitle.create('공개2'), PostContent.create('본문2'), t2),
    );
    await repository.save(
      Post.create(2, PostTitle.create('공개3'), PostContent.create('본문3'), t2),
    );

    const firstPage = await repository.findPublicPage({ page: 0, size: 2 });
    expect(firstPage.totalElements).toBe(3);
    expect(firstPage.items.map((item) => item.id)).toEqual([4, 3]);

    const secondPage = await repository.findPublicPage({ page: 1, size: 2 });
    expect(secondPage.totalElements).toBe(3);
    expect(secondPage.items.map((item) => item.id)).toEqual([1]);

    const emptyPage = await repository.findPublicPage({ page: 2, size: 2 });
    expect(emptyPage.totalElements).toBe(3);
    expect(emptyPage.items).toEqual([]);
  });

  it('findPageByAuthorId는 작성자 본인 게시글만 전체 또는 공개 범위 필터로 페이징 조회한다 (R49)', async () => {
    const t1 = new Date('2026-12-18T01:00:00.000Z');
    const t2 = new Date('2026-12-18T02:00:00.000Z');
    const t3 = new Date('2026-12-18T03:00:00.000Z');

    await repository.save(
      Post.create(1, PostTitle.create('A 공개1'), PostContent.create('본문'), t1),
    );
    await repository.save(
      Post.create(
        1,
        PostTitle.create('A 비공개1'),
        PostContent.create('본문'),
        t2,
        PostVisibility.PRIVATE,
      ),
    );
    await repository.save(
      Post.create(2, PostTitle.create('B 공개1'), PostContent.create('본문'), t3),
    );
    await repository.save(
      Post.create(
        1,
        PostTitle.create('A 비공개2'),
        PostContent.create('본문'),
        t3,
        PostVisibility.PRIVATE,
      ),
    );

    const allMine = await repository.findPageByAuthorId(1, { page: 0, size: 2 });
    expect(allMine.totalElements).toBe(3);
    expect(allMine.items.map((item) => item.id)).toEqual([4, 2]);

    const publicOnly = await repository.findPageByAuthorId(1, {
      page: 0,
      size: 10,
      visibility: PostVisibility.PUBLIC,
    });
    expect(publicOnly.totalElements).toBe(1);
    expect(publicOnly.items.map((item) => item.id)).toEqual([1]);

    const privateOnly = await repository.findPageByAuthorId(1, {
      page: 0,
      size: 10,
      visibility: PostVisibility.PRIVATE,
    });
    expect(privateOnly.totalElements).toBe(2);
    expect(privateOnly.items.map((item) => item.id)).toEqual([4, 2]);
  });

  it('게시글을 하드 삭제하고 clear로 저장소를 초기화한다 (R32)', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const saved = await repository.save(
      Post.create(1, PostTitle.create('삭제 대상'), PostContent.create('본문'), createdAt),
    );
    expect(saved.id).toBe(1);

    expect(await repository.deleteById(1)).toBe(true);
    expect(await repository.deleteById(1)).toBe(false);
    expect(await repository.findById(1)).toBeNull();

    await repository.save(
      Post.create(1, PostTitle.create('초기화 대상'), PostContent.create('본문'), createdAt),
    );
    repository.clear();
    const afterClear = await repository.save(
      Post.create(1, PostTitle.create('재시작'), PostContent.create('본문'), createdAt),
    );
    expect(afterClear.id).toBe(1);
  });
});
