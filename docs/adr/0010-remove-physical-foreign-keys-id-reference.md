# ADR-0010: 물리적 외래 키 제거 및 애그리거트 ID 간접 참조 통일

- **상태**: 채택됨 (Accepted — `ADR-0008`·`ADR-0009`의 물리적 외래 키 조항 개정)
- **날짜**: 2026-12-18

## 1. 배경

`ADR-0006`의 `refresh_tokens` 테이블은 물리적 외래 키(FK) 없이 `member_id` 컬럼과 인덱스만 사용했으나, `ADR-0008`(`posts`)과 `ADR-0009`(`comments`)에서는 Prisma `@relation`을 통해 물리적 외래 키(`fk_posts_author_id`, `fk_comments_post_id ON DELETE CASCADE`, `fk_comments_author_id`)를 생성했습니다.
원본 JPA 프로젝트(`blog-system`, `ADR-0009`·`ADR-0011`)와 일관되게 모든 테이블을 **물리적 외래 키 없는 애그리거트 ID 간접 참조 + 인덱스** 방식으로 통일하고, 참조 무결성과 연쇄 삭제 책임을 애플리케이션 트랜잭션 계층으로 일원화할지 결정해야 합니다.

## 2. 채택한 대안

- 시스템은 `prisma/schema.prisma`의 `PostRecord`와 `CommentRecord`에서 물리적 외래 키(`@relation`)를 제거하고, `author_id`·`post_id` 정수 컬럼과 조회 인덱스(`idx_posts_author_id`, `idx_posts_created_at_id`, `idx_comments_post_created_at_id`, `idx_comments_author_id`)만 유지해야 합니다 (**MUST**).
- 시스템은 `20261218054655_remove_foreign_keys` 정방향 마이그레이션으로 MySQL의 기존 3개 외래 키(`fk_posts_author_id`, `fk_comments_post_id`, `fk_comments_author_id`)를 제거해야 합니다 (**MUST**).
- 시스템은 작성자·게시글 존재 검증(`R29`, `R35`)을 `PostService`·`CommentService`의 저장소 조회(`MemberRepository`, `PostRepository`)로 강제해야 합니다 (**MUST**).
- 시스템은 게시글 삭제 시 소속 댓글 연쇄 삭제(`R39`)를 DB `ON DELETE CASCADE`에 의존하지 않고, `PostService.delete()`의 단일 `TransactionManager.runInTransaction()` 안에서 `PostRepository.deleteById()`와 `PostDeletedEventPublisher.publish()`(`CommentDeletionEventListener` → `CommentRepository.deleteAllByPostId()`)로 원자적으로 수행해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **`posts`와 `comments`에 물리적 외래 키 및 `ON DELETE CASCADE` 유지**
   - 탈락 사유: `refresh_tokens`(무-FK) 및 원본 JPA 프로젝트(전 테이블 무-FK, ID 간접 참조)와 영속성 정책이 불일치하며, 향후 회원 탈퇴(익명화/보존), 대규모 테이블 스키마 변경, 배치 정리 시 외래 키 제약과 락 경합 부담이 커진다.
2. **기존 커밋된 마이그레이션(`20261218010504_add_posts`) 파일을 직접 수정**
   - 탈락 사유: 이미 원격 저장소(`main`)에 푸시되어 적용된 마이그레이션 SQL을 수정하면 기존 DB의 체크섬 불일치(Migration Drift)가 발생한다. 정방향 마이그레이션(`20261218054655_remove_foreign_keys`)으로 외래 키를 안전하게 제거해야 한다.

## 4. 결정 근거 및 트레이드오프

- 모든 테이블(`members`, `refresh_tokens`, `posts`, `comments`)이 동일한 무-FK ID 간접 참조 정책을 따르므로 스키마 일관성과 향후 확장(회원 탈퇴, 대댓글, 소프트 삭제 또는 아카이빙) 유연성이 높아집니다.
- `PostService.delete()`가 `PrismaTransactionManager`의 단일 MySQL 트랜잭션 안에서 게시글 삭제와 소속 댓글 일괄 삭제를 함께 실행하므로, DB `ON DELETE CASCADE` 없이도 인메모리 저장소와 MySQL 환경의 연쇄 삭제 동작과 원자성이 100% 일치합니다.
- 트레이드오프: 데이터베이스 콘솔이나 외부 스크립트에서 애플리케이션을 우회해 직접 SQL을 실행하면 참조 무결성이 DB 수준에서 자동 차단되지 않습니다. 따라서 모든 데이터 변경은 반드시 애플리케이션 유스케이스 계층을 경유해야 합니다 (**MUST**).
