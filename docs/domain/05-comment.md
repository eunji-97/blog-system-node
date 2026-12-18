# 도메인 문서 05 — 댓글 (Comment)

이 문서는 `blog-system-node` 댓글 도메인에 적용되는 보편 언어, 비즈니스 불변식(`R33`–`R39`), 그리고 각 규칙을 강제하는 위치를 정의합니다.
기존 회원·인증·리프레시 토큰·프로필 수정·게시글 보편 언어와 규칙(`R1`–`R32`)은 `docs/domain/01-member.md`–`04-post.md`를 그대로 계승합니다.

---

## 1. 보편 언어 (Ubiquitous Language) 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글) | 표준 용어 (영문 식별자) | 정의                                                                      | 금지어                               |
| :--------------- | :---------------------- | :------------------------------------------------------------------------ | :----------------------------------- |
| 댓글             | `Comment`               | 회원이 특정 게시글에 작성하고 공개 조회·수정·삭제할 수 있는 의견 엔티티   | 코멘트, 리플, 답글 (`Reply`, `Note`) |
| 댓글 식별자      | `CommentId`             | 데이터베이스가 댓글에 부여하는 1 이상의 정수 식별자                       | 리플번호 (`ReplyId`, `CmtId`)        |
| 댓글 본문        | `CommentContent`        | 공백 제외 내용이 비어 있지 않고 1자 이상 1,000자 이하인 댓글 본문 값 객체 | 댓글내용, 텍스트 (`Body`, `Text`)    |

---

## 2. 비즈니스 불변식 (규칙 R33–R39)

### 댓글 본문

- **R33 (댓글 본문 비어 있음 금지)**: 시스템은 앞뒤 공백을 제거했을 때 비어 있는 댓글 본문을 거절해야 합니다 (**MUST**).
- **R34 (댓글 본문 길이 제한)**: 시스템은 댓글 본문의 원문 서식과 줄바꿈을 보존하되 전체 길이를 1자 이상 1,000자 이하로 강제해야 합니다 (**MUST**).

### 대상 게시글, 작성자, 인가 및 수명주기

- **R35 (대상 게시글 및 작성자 존재 검증)**: 시스템은 댓글의 게시글 식별자와 작성자 식별자를 각각 1 이상의 안전한 정수로 강제해야 하며, 댓글 작성 시 데이터베이스에 존재하는 게시글과 회원인지 모두 검증해야 합니다 (**MUST**).
- **R36 (댓글 작성자 본인 인가)**: 시스템은 댓글 수정과 삭제 요청 시 인증된 회원 식별자가 해당 댓글의 작성자 식별자와 일치하는지 검증해야 하며, 불일치 시 상태를 변경하지 않고 `COMMENT_FORBIDDEN` 오류로 거절해야 합니다 (**MUST**).
- **R37 (게시글별 댓글 목록 페이징 및 작성순 정렬)**: 시스템은 특정 게시글의 댓글 목록 조회 시 대상 게시글의 존재를 검증하고, 페이지 번호를 1 이상의 정수(기본값 1)로, 페이지 크기를 1 이상 50 이하의 정수(기본값 10)로 강제하며, 목록을 생성 시각 오름차순과 댓글 식별자 오름차순(`createdAt ASC, id ASC`)으로 정렬해야 합니다 (**MUST**).
- **R38 (댓글 수정 시각 갱신 및 하드 삭제)**: 시스템은 댓글 수정 시 본문과 함께 수정 시각(`updatedAt`)을 현재 시각으로 갱신해야 하며, 댓글 삭제 시 해당 댓글 레코드를 데이터베이스에서 영구 삭제해야 합니다 (**MUST**).
- **R39 (게시글 삭제 시 소속 댓글 연쇄 삭제)**: 시스템은 게시글이 삭제되면 해당 게시글에 속한 모든 댓글을 함께 영구 삭제해야 합니다 (**MUST**).

---

## 3. 도메인 오류 코드 (`CommentErrorCode`)

| 오류 코드                 | 오류 분류 (`ErrorCategory`) | HTTP 상태 코드 | 발생 조건                                                        |
| :------------------------ | :-------------------------- | :------------- | :--------------------------------------------------------------- |
| `INVALID_COMMENT_ID`      | `INVALID_INPUT`             | `400`          | 댓글 식별자가 1 이상의 안전한 정수가 아닌 경우                   |
| `INVALID_COMMENT_CONTENT` | `INVALID_INPUT`             | `400`          | 댓글 본문이 공백만으로 이루어졌거나 1,000자를 초과하는 경우      |
| `INVALID_PAGINATION`      | `INVALID_INPUT`             | `400`          | 페이지 번호가 1 미만이거나 페이지 크기가 1–50 범위를 벗어난 경우 |
| `COMMENT_NOT_FOUND`       | `NOT_FOUND`                 | `404`          | 요청한 댓글 식별자에 해당하는 댓글이 존재하지 않는 경우          |
| `COMMENT_FORBIDDEN`       | `FORBIDDEN`                 | `403`          | 인증된 회원이 해당 댓글의 작성자가 아닌 경우                     |

---

## 4. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                          | 1차 강제 위치 (도메인 / 앱)                                                           | 2차 강제 위치 (경계 / DB)                                                               | 검증 테스트 위치                                                                                                           |
| :------ | :---------------------------- | :------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| **R33** | 댓글 본문 비어 있음 금지      | `CommentContent.create()`                                                             | `createCommentRequestSchema`, `updateCommentRequestSchema` (Zod v4)                     | `CommentContent.test.ts`, `CommentService.test.ts`, `Comment.api.test.ts`                                                  |
| **R34** | 댓글 본문 1–1,000자 제한      | `CommentContent.create()`                                                             | `createCommentRequestSchema`, `updateCommentRequestSchema`, DB `VARCHAR(1000)`          | `CommentContent.test.ts`, `Comment.api.test.ts`, `PrismaCommentRepository.db.test.ts`                                      |
| **R35** | 대상 게시글·작성자 존재 검증  | `Comment.create()`, `CommentService.create()` (`PostRepository`, `MemberRepository`)  | DB 인덱스 `idx_comments_post_created_at_id`·`idx_comments_author_id` (`ADR-0010` 무-FK) | `Comment.test.ts`, `CommentService.test.ts`, `Comment.api.test.ts`                                                         |
| **R36** | 댓글 작성자 본인 인가 (`403`) | `Comment.isOwnedBy()`, `CommentService.update()`, `CommentService.delete()`           | `authenticateJwt` 미들웨어의 `authenticatedMemberId`                                    | `Comment.test.ts`, `CommentService.test.ts`, `Comment.api.test.ts`, `CommentFlow.e2e.test.ts`                              |
| **R37** | 게시글별 작성순 페이징 조회   | `CommentService.findPageByPostId()`                                                   | `listCommentsQuerySchema` (Zod v4), DB 인덱스 `(post_id, created_at, id)`               | `CommentService.test.ts`, `InMemoryCommentRepository.test.ts`, `PrismaCommentRepository.db.test.ts`, `Comment.api.test.ts` |
| **R38** | 댓글 수정 시각 갱신·하드 삭제 | `Comment.update()`, `CommentService.update()`, `CommentService.delete()`              | `PrismaCommentRepository.save()`, `PrismaCommentRepository.deleteById()`                | `Comment.test.ts`, `CommentService.test.ts`, `PrismaCommentRepository.db.test.ts`                                          |
| **R39** | 게시글 삭제 시 댓글 연쇄 삭제 | `PostService.delete()`의 `PostDeletedEventPublisher` + `CommentDeletionEventListener` | `PrismaTransactionManager` 단일 트랜잭션 내 `deleteAllByPostId()` (`ADR-0010`)          | `CommentDeletionEventListener.test.ts`, `PrismaCommentRepository.db.test.ts`, `CommentFlow.e2e.test.ts`                    |
