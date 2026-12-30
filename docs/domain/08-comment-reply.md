# 도메인 문서 08 — 댓글 1단계 답글 및 댓글 스레드 (Comment Reply & Thread)

이 문서는 `blog-system-node` 댓글 도메인에 **1단계 답글(`parentId`)**, **댓글 스레드 목록(`replies`)**, **최상위 댓글 삭제 시 하위 답글 연쇄 삭제** 기능을 추가할 때 적용되는 보편 언어, 비즈니스 불변식(`R52`–`R57`), 그리고 각 규칙을 강제하는 위치를 정의합니다.
기존 보편 언어와 규칙(`R1`–`R51`)은 `docs/domain/01-member.md`–`07-post-visibility.md`를 계승합니다.

> 용어 개정 안내: `docs/domain/05-comment.md` 작성 당시에는 계층형 댓글이 도입되기 전이었으므로 `답글`을 `댓글`의 금지 동의어로 지정했습니다. 본 문서부터는 최상위 댓글(`depth 0`)과 1단계 하위 댓글(`depth 1`)을 구분하기 위해 `최상위 댓글`과 `답글`을 공식 표준 용어로 정의합니다.

---

## 1. 보편 언어 (Ubiquitous Language) 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글) | 표준 용어 (영문 식별자) | 정의                                                                              | 금지어                                      |
| :--------------- | :---------------------- | :-------------------------------------------------------------------------------- | :------------------------------------------ |
| 최상위 댓글      | `RootComment`           | `parentId`가 `null`인 깊이 `0` 댓글 엔티티                                        | 원댓글, 루트코멘트 (`TopComment`)           |
| 답글             | `Reply`                 | 최상위 댓글을 부모(`parentId`)로 참조하는 깊이 `1` 댓글 엔티티                    | 서브 댓글, 자식 댓글, 중첩 코멘트, 대대댓글 |
| 부모 댓글 식별자 | `ParentCommentId`       | 답글이 참조하는 최상위 댓글의 1 이상 정수 식별자 (`최상위 댓글`인 경우 `null`)    | 상위번호 (`UpperId`, `RootId`)              |
| 댓글 스레드      | `CommentThread`         | 최상위 댓글 1건과 해당 댓글에 속한 작성순 `답글` 배열(`replies`)을 묶은 조회 모델 | 트리댓글, 묶음댓글 (`CommentGroup`)         |

---

## 2. 비즈니스 불변식 (규칙 R52–R57)

### 계층 깊이 및 부모 댓글 무결성

- **R52 (부모 댓글 식별자 형식 및 자기 참조 금지)**: 시스템은 `parentId`가 `null`이 아닌 경우 1 이상의 안전한 정수여야 함을 강제해야 합니다 (**MUST**). 시스템은 영속화된 댓글의 `parentId`가 자기 자신의 `id`와 동일한 상태를 `INVALID_COMMENT_ID` 오류로 거절해야 합니다 (**MUST**).
- **R53 (동일 게시글 내 부모 댓글 존재 검증)**: 시스템은 `parentId`가 지정된 답글 작성 시 해당 `parentId`의 댓글이 데이터베이스에 존재하고 요청한 `postId`와 동일한 게시글에 속해 있는지 검증해야 합니다 (**MUST**). 시스템은 부모 댓글이 존재하지 않거나 다른 게시글에 속한 경우 `COMMENT_NOT_FOUND` 오류로 거절해야 합니다 (**MUST**).
- **R54 (최대 계층 깊이 1단계 제한)**: 시스템은 최상위 댓글(`parentId === null`)에 대한 답글(`depth 1`)까지만 작성을 허용해야 합니다 (**MUST**). 시스템은 이미 답글(`parentId !== null`)인 댓글을 부모로 지정한 추가 답글 작성 요청을 `COMMENT_DEPTH_EXCEEDED` 오류로 거절해야 합니다 (**MUST**).

### 댓글 스레드 페이징 조회 및 정렬

- **R55 (최상위 댓글 기준 0-based 스레드 페이징 및 작성순 정렬)**: 시스템은 게시글별 댓글 목록 조회 시 최상위 댓글(`parentId === null`)만 0-based 페이지 번호(`page >= 0`, 기본값 `0`)와 페이지 크기(`1`건 이상 `100`건 이하, 기본값 `20`건)로 페이징 조회해야 합니다 (**MUST**). 시스템은 `totalElements`를 해당 게시글의 최상위 댓글 총 개수로 집계해야 하며, 각 최상위 댓글에 소속된 답글 배열(`replies`)을 일괄 조회(N+1 방지)하여 최상위 댓글과 답글 모두 작성순(`createdAt ASC, id ASC`)으로 정렬해야 합니다 (**MUST**).

### 답글 불변 부모 참조 및 연쇄 삭제

- **R56 (댓글 수정 시 부모 참조 불변)**: 시스템은 댓글 또는 답글 수정 시 본문과 `updatedAt`만 갱신해야 하며, 기존 `parentId`를 변경해서는 안 됩니다 (**MUST NOT**).
- **R57 (최상위 댓글 삭제 시 하위 답글 트랜잭션 연쇄 삭제)**: 시스템은 작성자 본인이 최상위 댓글을 삭제하면 단일 트랜잭션 내에서 해당 최상위 댓글과 그에 속한 모든 하위 답글을 함께 영구 삭제해야 합니다 (**MUST**). 시스템은 작성자 본인이 답글을 삭제하면 해당 답글만 영구 삭제해야 하며 부모 댓글과 형제 답글은 유지해야 합니다 (**MUST**).

---

## 3. 도메인 오류 코드 확장 (`CommentErrorCode`)

기존 `CommentErrorCode`에 아래 오류 코드를 추가합니다.

| 오류 코드                | 오류 분류 (`ErrorCategory`) | HTTP 상태 코드 | 발생 조건                                                            |
| :----------------------- | :-------------------------- | :------------- | :------------------------------------------------------------------- |
| `COMMENT_DEPTH_EXCEEDED` | `INVALID_INPUT`             | `400`          | 이미 답글(`parentId !== null`)인 댓글에 추가 답글 작성을 시도한 경우 |

---

## 4. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                                | 1차 강제 위치 (도메인 / 앱)                                                                                | 2차 강제 위치 (경계 / DB)                                                                                          | 검증 테스트 위치                                                                                                                    |
| :------ | :---------------------------------- | :--------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------- |
| **R52** | `parentId` 형식·자기 참조 금지      | `Comment.create()`, `Comment.reconstitute()`                                                               | `createCommentRequestSchema` (Zod v4), DB `parent_id INT NULL`                                                     | `Comment.test.ts`, `Comment.api.test.ts`, `CommentReply.api.test.ts`                                                                |
| **R53** | 동일 게시글 부모 댓글 존재 검증     | `Comment.belongsToPost()`, `CommentService.create()` (`CommentRepository.findById()`)                      | DB 인덱스 `idx_comments_parent_created_at_id` (`ADR-0010` 무-FK)                                                   | `Comment.test.ts`, `CommentService.test.ts`, `CommentReply.api.test.ts`                                                             |
| **R54** | 최대 1단계 깊이 제한 (`400`)        | `Comment.isRoot()`, `Comment.isReply()`, `Comment.canHaveReply()`, `CommentService.create()`               | `CommentErrorCode.COMMENT_DEPTH_EXCEEDED` (`ErrorCategory.INVALID_INPUT`)                                          | `Comment.test.ts`, `CommentService.test.ts`, `CommentReply.api.test.ts`, `CommentReplyFlow.e2e.test.ts`                             |
| **R55** | 최상위 댓글 페이징·스레드 일괄 조합 | `CommentService.findPageByPostId()`, `CommentRepository.findRootPageByPostId()`·`findRepliesByParentIds()` | `listCommentsQuerySchema`, DB 인덱스 `idx_comments_post_parent_created_at_id`, `idx_comments_parent_created_at_id` | `CommentService.test.ts`, `InMemoryCommentRepository.test.ts`, `PrismaCommentRepository.db.test.ts`, `CommentReply.api.test.ts`     |
| **R56** | 수정 시 `parentId` 불변             | `Comment.update()`, `CommentService.update()`                                                              | `updateCommentRequestSchema` (`content`만 허용), `PrismaCommentRepository.save()`                                  | `Comment.test.ts`, `CommentService.test.ts`, `PrismaCommentRepository.db.test.ts`, `CommentReply.api.test.ts`                       |
| **R57** | 최상위 댓글 삭제 시 하위 답글 삭제  | `CommentService.delete()` (`TransactionManager.runInTransaction()`, `deleteAllByParentId()`)               | `PrismaTransactionManager` 단일 트랜잭션 내 `deleteAllByParentId()` + `deleteById()` (`ADR-0010`)                  | `CommentService.test.ts`, `InMemoryCommentRepository.test.ts`, `PrismaCommentRepository.db.test.ts`, `CommentReplyFlow.e2e.test.ts` |
