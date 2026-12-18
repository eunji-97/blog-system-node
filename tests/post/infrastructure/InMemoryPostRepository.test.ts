import { beforeEach, describe, expect, it } from 'vitest';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('InMemoryPostRepository', () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = new InMemoryPostRepository();
  });

  it('게시글을 저장·단건 조회·갱신하며 저장 전 변경이 내부 상태에 누출되지 않는다', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const updatedAt = new Date('2026-12-18T02:00:00.000Z');

    const saved = await repository.save(
      Post.create(1, PostTitle.create('첫 게시글'), PostContent.create('첫 본문'), createdAt),
    );
    expect(saved.id).toBe(1);

    saved.update(PostTitle.create('미저장 수정'), PostContent.create('미저장 본문'), updatedAt);
    const reloadedBeforeSave = await repository.findById(1);
    expect(reloadedBeforeSave?.title.value).toBe('첫 게시글');

    const updated = await repository.save(saved);
    expect(updated.id).toBe(1);
    expect(updated.title.value).toBe('미저장 수정');
    expect(updated.content.value).toBe('미저장 본문');
    expect(updated.updatedAt.toISOString()).toBe('2026-12-18T02:00:00.000Z');

    expect(await repository.findById(999)).toBeNull();
  });

  it('createdAt DESC, id DESC 순서로 페이징 조회한다 (R31)', async () => {
    const t1 = new Date('2026-12-18T01:00:00.000Z');
    const t2 = new Date('2026-12-18T02:00:00.000Z');

    await repository.save(Post.create(1, PostTitle.create('글1'), PostContent.create('본문1'), t1));
    await repository.save(Post.create(1, PostTitle.create('글2'), PostContent.create('본문2'), t2));
    await repository.save(Post.create(2, PostTitle.create('글3'), PostContent.create('본문3'), t2));

    const firstPage = await repository.findPage({ page: 1, size: 2 });
    expect(firstPage.totalElements).toBe(3);
    expect(firstPage.items.map((item) => item.id)).toEqual([3, 2]);

    const secondPage = await repository.findPage({ page: 2, size: 2 });
    expect(secondPage.totalElements).toBe(3);
    expect(secondPage.items.map((item) => item.id)).toEqual([1]);

    const emptyPage = await repository.findPage({ page: 3, size: 2 });
    expect(emptyPage.totalElements).toBe(3);
    expect(emptyPage.items).toEqual([]);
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
