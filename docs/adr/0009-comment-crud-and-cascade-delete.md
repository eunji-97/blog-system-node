# ADR-0009: 댓글 독립 슬라이스, 작성순 페이징, 작성자 본인 인가 및 이벤트·CASCADE 연쇄 삭제

- **상태**: 일부 개정됨 (Partially Superseded by `ADR-0010` 무-FK 트랜잭션 연쇄 삭제, `ADR-0013` 0-based 페이징·`size` 기본 `20`·최대 `100`, `ADR-0014` 1단계 답글·스레드 응답·최상위 댓글 하위 답글 연쇄 삭제)
- **날짜**: 2026-12-18

## 1. 배경

게시글(Post) CRUD가 완성되어 각 게시글에 달리는 **댓글(Comment) CRUD** 기능을 추가해야 합니다.
댓글 URL 구조, 목록 정렬 순서, 수정·삭제 권한 범위, 그리고 게시글 삭제 시 소속 댓글을 연쇄 삭제하면서 `ADR-0004`의 순환 의존 금지(`no-circular`)와 인메모리·MySQL 간 동작 일관성을 보장하는 방안을 확정해야 합니다.

## 2. 채택한 대안

- 시스템은 댓글 기능을 `src/comment/` 독립 도메인 슬라이스(`domain`, `application`, `web`, `infrastructure`)로 배치해야 합니다 (**MUST**).
- 시스템은 댓글 생성·조회는 소속 게시글을 명시하는 하위 경로(`POST /api/v1/posts/:postId/comments`, `GET /api/v1/posts/:postId/comments`)로, 단일 댓글의 수정·삭제는 식별자 직결 경로(`PATCH /api/v1/comments/:commentId`, `DELETE /api/v1/comments/:commentId`)로 제공해야 합니다 (**MUST**).
- 시스템은 댓글 목록 조회(`GET /api/v1/posts/:postId/comments`)를 비회원 공개로 허용하고 작성순(`createdAt ASC, id ASC`) 1-based 오프셋 페이징(`page` 기본 `1`, `size` 기본 `10`·최대 `50`)으로 제공하며, `MemberRepository.findAllByIds()`로 작성자 닉네임을 일괄 조회해 N+1 쿼리를 방지해야 합니다 (**MUST**).
- 시스템은 댓글 수정·삭제 권한을 댓글 작성자 본인에게만 부여하고(`Comment.isOwnedBy(actorMemberId)`), 타인(해당 게시글 작성자 포함)의 요청은 `403 COMMENT_FORBIDDEN`으로 거절해야 합니다 (**MUST**).
- 시스템은 게시글 삭제 시 소속 댓글 연쇄 삭제를 위해 MySQL `comments.post_id` 외래 키에 `ON DELETE CASCADE`를 설정하고, 동시에 `src/post/application/PostDeletedEvent.ts`(`PostDeletedEventPublisher` 포트)와 `src/comment/application/CommentDeletionEventListener.ts`(`deleteAllByPostId`)를 조합 루트(`src/server.ts`)에서 연결해야 합니다 (**MUST**).
- 시스템은 `PostService.delete()`가 `TransactionManager.runInTransaction()` 안에서 게시글 삭제와 `PostDeletedEvent` 발행을 함께 실행하도록 구성해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **댓글이 달린 게시글 삭제 차단 (`ON DELETE RESTRICT`)**
   - 탈락 사유: 일반 블로그 사용자가 타인의 댓글이 1개라도 달린 본인 게시글을 삭제할 수 없게 되어 사용성이 떨어진다.
2. **댓글 목록을 최신순(`createdAt DESC`)으로 정렬**
   - 탈락 사유: 게시글 아래에서 이어지는 댓글은 시간순으로 읽는 대화 흐름이 자연스러우므로 작성순(`createdAt ASC, id ASC`)을 채택한다.
3. **게시글 작성자에게 타인 댓글 삭제 권한 부여**
   - 탈락 사유: 5차 확장 범위는 단일 소유권 기반 기본 댓글 CRUD이며, 중재자/게시글 주인 관리 권한은 추후 역할·권한 확장 시 별도 정책으로 도입한다.
4. **`PostService`에서 `CommentRepository` 직접 주입**
   - 탈락 사유: `comment` 슬라이스가 이미 `post` 슬라이스(`PostRepository`)에 의존하므로 `post`가 `comment`를 직접 참조하면 `post ↔ comment` 순환 의존이 발생해 `dependency-cruiser` 경계 규칙을 위반한다.
5. **수정·삭제 경로를 `/api/v1/posts/:postId/comments/:commentId`로 중첩**
   - 탈락 사유: `commentId` 자체가 전역 고유 기본키이므로 불필요한 경로 파라미터 중복과 `postId`-`commentId` 불일치 분기를 줄이기 위해 단건 변경은 `/api/v1/comments/:commentId`로 단순화한다.

## 4. 결정 근거 및 트레이드오프

- `PostDeletedEvent` + `CommentDeletionEventListener` 패턴은 `ADR-0007`의 `MemberPasswordChangedEvent` 패턴과 동일한 의존성 역전(DIP) 구조이므로 `comment → post`, `comment → member` 단방향 의존을 유지하면서 순환 의존 0건을 보장합니다.
- MySQL에서는 `ON DELETE CASCADE`가 DB 수준 무결성을 강제하고, `deleteAllByPostId()`가 0건을 멱등하게 처리합니다. 인메모리 저장소에서는 `CommentDeletionEventListener`가 소속 댓글을 삭제하므로 외부 DB 없는 단위·E2E·변이 테스트와 MySQL 통합 테스트의 동작이 100% 일치합니다.
- 댓글 본문 최대 길이는 1,000자이므로 목록 조회(최대 50건)에서도 페이로드 크기가 제한적이며, 댓글 특성상 목록 화면에서 본문을 바로 읽어야 하므로 목록 응답에 `content`를 포함합니다.
- 트레이드오프: 향후 대댓글(계층형 댓글)이나 관리자 댓글 삭제 권한이 추가되면 별도 ADR로 스키마(`parent_comment_id`)와 인가 정책을 확장해야 합니다 (**MAY**).
