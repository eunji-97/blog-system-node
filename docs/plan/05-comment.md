# 구현 계획 05 — 댓글 CRUD 및 연쇄 삭제 (How)

이 문서는 `blog-system-node`의 댓글 작성, 게시글별 댓글 목록 페이징 조회, 댓글 수정, 댓글 삭제 및 게시글 삭제 시 연쇄 삭제 기능의 구현 순서, 단계별 체크리스트, 단계별 검증 항목을 정의합니다.
모든 용어는 `docs/domain/01-member.md`–`05-comment.md`의 보편 언어를 따릅니다.
모든 구현은 `docs/spec/05-comment.md`의 인수 조건(`AC63`–`AC76`)과 `docs/adr/0001`–`0009`의 아키텍처 결정을 충족해야 합니다 (**MUST**).

---

## 1. 공통 진행 원칙

- 에이전트는 아래 단계를 한 번에 1개씩 순차적으로 구현해야 합니다 (**MUST**).
- 에이전트는 현재 단계의 검증을 통과하고 사용자 확인을 받기 전에 다음 단계를 시작해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 매 코드 변경 단계마다 Prettier 포맷 적용과 `npm run check` 전체 검증을 통과시켜야 합니다 (**MUST**).
- 에이전트는 도메인 모델 또는 서비스 비즈니스 로직을 작성한 단계마다 `npm run mutate` 변이 테스트를 실행하여 결함 탐지력을 검증해야 합니다 (**MUST**).
- 에이전트는 매 단계 완료 시 작업 내용과 검증 결과를 `docs/journal/YYYY-MM-DD.md`에 기록해야 합니다 (**MUST**).

---

## 2. 완료된 사전 기반 단계 (Phase 0)

- [x] 4차 확장(게시글 CRUD · 작성자 인가 · 오프셋 페이징, 커밋 `57e889f`)을 완료하고 푸시했다.
- [x] 댓글 도메인 문서(`docs/domain/05-comment.md`), API 명세(`docs/spec/05-comment.md`), ADR(`docs/adr/0009-comment-crud-and-cascade-delete.md`), 이 구현 계획서(`docs/plan/05-comment.md`)를 작성했다.

---

## 3. 단계별 구현 체크리스트 및 검증 항목

### Phase 1: 댓글 도메인 값 객체·오류 코드·엔티티 구현

- **연관 규칙 및 인수 조건**: `R33`–`R36`, `R38`, `AC64`, `AC72`
- **체크리스트**:
  - [x] `src/comment/domain/CommentErrorCode.ts`와 `src/comment/domain/CommentDomainException.ts`를 구현한다 (`INVALID_COMMENT_ID`, `INVALID_COMMENT_CONTENT`, `INVALID_PAGINATION`, `COMMENT_NOT_FOUND`, `COMMENT_FORBIDDEN`).
  - [x] `src/comment/domain/CommentContent.ts` 값 객체를 구현한다 (공백 제외 비어 있음 금지, 원문 서식·줄바꿈 보존, 1자 이상 1,000자 이하 검증, 동등성 비교).
  - [x] `src/comment/domain/Comment.ts` 순수 도메인 엔티티를 구현한다 (`create`, `reconstitute`, `update`, `isOwnedBy`, `toString`, `toJSON`, 외부 프레임워크 의존 0건).
  - [x] `tests/comment/domain/CommentContent.test.ts`, `Comment.test.ts` 단위 테스트를 작성한다.
- **단계 검증 항목**:
  - 본문 경계값(빈 문자열, 공백만, 줄바꿈 보존, 1자, 1,000자, 1,001자), `postId`·`authorId`·`commentId` 안전 정수 검증, `isOwnedBy` 일치·불일치, `update` 시 본문·`updatedAt` 갱신과 `updatedAt >= createdAt` 불변식을 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 2: 댓글 저장소 포트, Prisma `comments` 마이그레이션 및 저장소 구현

- **연관 규칙 및 인수 조건**: `R35`, `R37`–`R39`, `AC67`, `AC68`, `AC74`, `AC76`
- **체크리스트**:
  - [x] `src/comment/domain/CommentRepository.ts` 저장소 포트(`save`, `findById`, `findPageByPostId`, `deleteById`, `deleteAllByPostId`)를 정의한다.
  - [x] `prisma/schema.prisma`에 `CommentRecord`(`comments` 테이블, `(post_id, created_at, id)` 및 `(author_id)` 인덱스, `ADR-0010` 무-FK ID 간접 참조)를 구성하고 `20261218043955_add_comments`·`20261218054655_remove_foreign_keys` 마이그레이션을 개발 DB(`blogdb`)와 테스트 DB(`blogdb_test`) 양쪽에 적용한다.
  - [x] `src/comment/infrastructure/InMemoryCommentRepository.ts`를 구현한다 (방어적 복제, `createdAt ASC, id ASC` 작성순 페이징, 하드 삭제, 게시글별 일괄 삭제).
  - [x] `src/comment/infrastructure/PrismaCommentRepository.ts`를 구현한다 (`resolvePrismaClient` 트랜잭션 참여, 생성·갱신 분기, 작성순 페이징, 하드 삭제, 게시글별 일괄 삭제).
  - [x] `tests/comment/infrastructure/InMemoryCommentRepository.test.ts`, `PrismaCommentRepository.test.ts`, `PrismaCommentRepository.db.test.ts`를 작성한다 (`PostService.delete()` 단일 트랜잭션 연쇄 삭제 검증 포함).
- **단계 검증 항목**:
  - 생성·갱신·단건 조회·게시글별 작성순 페이징·하드 삭제·게시글 삭제 트랜잭션 연쇄 삭제를 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run test:db`가 통과해야 합니다 (**MUST**).

### Phase 3: 댓글 서비스 유스케이스(`CommentService`) 및 게시글 삭제 연쇄 이벤트 구현

- **연관 규칙 및 인수 조건**: `R33`–`R39`, `AC63`–`AC76`
- **체크리스트**:
  - [x] `src/post/application/PostDeletedEvent.ts`에 `PostDeletedEvent`, `PostDeletedEventPublisher` 포트 및 `NoopPostDeletedEventPublisher`를 정의하고, `PostService`에 `TransactionManager`와 `PostDeletedEventPublisher`를 주입해 `delete()`가 단일 트랜잭션 안에서 게시글 삭제와 이벤트 발행을 실행하도록 확장한다.
  - [x] `src/comment/application/CommentDeletionEventListener.ts`를 구현하여 `PostDeletedEvent` 수신 시 `CommentRepository.deleteAllByPostId(postId)`를 실행한다.
  - [x] `src/comment/application/CommentResult.ts` 결과 타입(`CommentItemResult`, `CommentPageResult`)을 정의한다.
  - [x] `src/comment/application/CommentService.ts`에 `create`, `findPageByPostId`, `update`, `delete` 4개 유스케이스를 구현한다 (게시글·회원 존재 검증 `404`, 작성자 본인 인가 `403 COMMENT_FORBIDDEN`, 페이징 경계 `400 INVALID_PAGINATION`, `MemberRepository.findAllByIds()` N+1 방지 일괄 닉네임 조합).
  - [x] `tests/comment/application/CommentService.test.ts`, `CommentDeletionEventListener.test.ts`, `tests/post/application/PostService.test.ts`를 작성·확장한다.
- **단계 검증 항목**:
  - 정상 경로 4종(작성·작성순 페이징 목록·수정·삭제), 게시글 삭제 이벤트 연쇄 삭제, 예외 경로(미존재 게시글 `404 POST_NOT_FOUND`, 미존재 회원 `404 MEMBER_NOT_FOUND`, 미존재 댓글 `404 COMMENT_NOT_FOUND`, 타인·게시글 작성자 수정·삭제 `403 COMMENT_FORBIDDEN`, 본문·식별자·페이징 위반 `400`)를 검증해야 합니다 (**MUST**).
  - `dependency-cruiser`에서 순환 의존과 계층 경계 위반이 0건이어야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 4: 댓글 웹 API 계층 구현 및 앱·서버 조립 연결

- **연관 규칙 및 인수 조건**: `AC63`–`AC76`
- **체크리스트**:
  - [x] `src/comment/web/commentSchemas.ts`에 경로 파라미터(`commentIdParamSchema`, `postCommentsParamSchema`), 목록 쿼리(`listCommentsQuerySchema`), 작성·수정 바디(`createCommentRequestSchema`, `updateCommentRequestSchema`) Zod v4 스키마를 구현한다.
  - [x] `src/comment/web/CommentResponse.ts`에 항목·페이지 응답 직렬화 함수를 구현한다 (ISO-8601 UTC 시각 문자열, 작성자 `email`·`passwordHash` 비노출).
  - [x] `src/comment/web/CommentController.ts`와 `src/comment/web/commentRouter.ts`를 구현한다 (`GET /api/v1/posts/:postId/comments` 공개, `POST /api/v1/posts/:postId/comments`·`PATCH /api/v1/comments/:commentId`·`DELETE /api/v1/comments/:commentId` `authenticateJwt` 보호).
  - [x] `src/app.ts`와 `src/server.ts` 조합 루트에 `PrismaCommentRepository`, `CommentDeletionEventListener`, `CommentService`, `CommentController`, 댓글 라우터를 연결한다.
  - [x] `tests/comment/web/Comment.api.test.ts` 통합 테스트를 작성한다.
- **단계 검증 항목**:
  - 4개 엔드포인트의 정상·예외 상태 코드(`201`, `200`, `204`, `400`, `401`, `403`, `404`), 비회원 공개 조회, `Set-Cookie` 미생성, 작성자 `email`·`passwordHash` 비노출(`AC76`)을 검증해야 합니다 (**MUST**).
  - `npm run check`가 통과해야 합니다 (**MUST**).

### Phase 5: 댓글 전체 E2E 검증, 문서 정합성 대조 및 마무리

- **연관 인수 조건**: `AC1`–`AC76` 전체
- **체크리스트**:
  - [x] `tests/comment/web/CommentFlow.e2e.test.ts`에 회원 A·B 가입·로그인 → 회원 A 게시글 작성 → 회원 A·B 댓글 작성 → 비회원 댓글 작성순 목록 공개 조회 → 회원 B 닉네임 수정 후 댓글 목록 최신 닉네임 반영 확인 → 회원 A(게시글 작성자)가 회원 B 댓글 수정·삭제 시도(`403 COMMENT_FORBIDDEN`) → 회원 B 본인 댓글 수정(`200`) 및 삭제(`204`) → 회원 A 게시글 삭제(`204`) 후 잔여 댓글 연쇄 삭제 및 댓글 목록 조회 `404 POST_NOT_FOUND` 확인 전체 무세션 E2E 시나리오를 추가한다.
  - [x] `docs/domain/05-comment.md`, `docs/spec/05-comment.md`, `docs/adr/0009-comment-crud-and-cascade-delete.md`, `docs/plan/05-comment.md`, `README.md`와 구현 코드 간 불일치가 없는지 대조한다.
  - [x] 구현 완료 후 커밋·PR 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - 전체 `npm run check`, `npm run test:db`, `npm run mutate` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
