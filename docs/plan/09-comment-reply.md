# 구현 계획서 09 — 댓글 1단계 답글 및 프론트엔드 댓글 계약 정렬

이 문서는 `blog-system-node`의 **1단계 답글(`parentId`)**, **댓글 스레드 목록(`replies`)**, **댓글 `authorProfileImageUrl: null` 호환**, **최상위 댓글 삭제 시 하위 답글 트랜잭션 연쇄 삭제**의 단계별 구현 체크리스트와 검증 항목을 정의합니다.

---

## 구현 단계 (Baby Steps)

### Phase 0: 프론트엔드 댓글 계약 대조 및 설계 문서 작성

- **연관 문서**: `docs/domain/08-comment-reply.md`, `docs/spec/09-comment-reply.md`, `docs/adr/0014-comment-reply-thread-and-frontend-alignment.md`, `docs/plan/09-comment-reply.md`
- **체크리스트**:
  - [x] `blog-system-front`의 댓글 API 저장소, 유스케이스, 에러 매퍼, 댓글 UI, 도메인·계약 문서를 대조하여 1단계 답글과 스레드 계약을 확정한다.
  - [x] 보편 언어, 불변식(`R52`–`R57`), 오류 코드 확장(`COMMENT_DEPTH_EXCEEDED`), 강제 위치 표를 `docs/domain/08-comment-reply.md`에 작성한다.
  - [x] API 확장 계약과 인수 조건(`AC115`–`AC128`)을 `docs/spec/09-comment-reply.md`에 작성한다.
  - [x] 채택·탈락 대안과 아키텍처 근거를 `docs/adr/0014-comment-reply-thread-and-frontend-alignment.md`에 기록하고 `ADR-0009` 상태를 갱신한다.
  - [x] 단계별 구현·검증 체크리스트를 `docs/plan/09-comment-reply.md`에 작성한다.
- **단계 검증 항목**:
  - 4개 문서 모두 RFC 2119와 ASD-STE100 원칙을 준수해야 합니다 (**MUST**).
  - `npm run format:check`가 통과해야 합니다 (**MUST**).

### Phase 1: `CommentErrorCode` 및 `Comment` 도메인 모델 1단계 답글 확장

- **연관 규칙**: `R52`, `R53`, `R54`, `R56`
- **체크리스트**:
  - [x] `src/comment/domain/CommentErrorCode.ts`에 `COMMENT_DEPTH_EXCEEDED`(`ErrorCategory.INVALID_INPUT`, HTTP `400`)와 기본 메시지를 추가한다.
  - [x] `src/comment/domain/Comment.ts`에 불변 `parentId: number | null`, `isRoot()`, `isReply()`, `canHaveReply()`, `belongsToPost()`를 추가하고 `create()`(기본 `null`), `reconstitute()`(`parentId` 양의 정수 검증 및 자기 참조 차단), `toString()`, `toJSON()`을 확장한다.
  - [x] `tests/comment/domain/Comment.test.ts`에 최상위 댓글·답글 생성, `parentId` 유효성·자기 참조 거절, 깊이 판별, 게시글 소속 판별, 수정 시 `parentId` 불변 단위 테스트를 추가한다.
- **단계 검증 항목**:
  - `src/comment/domain/**`가 외부 계층이나 프레임워크에 의존하지 않아야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 오류 0건과 변이 점수 100%로 통과해야 합니다 (**MUST**).

### Phase 2: Prisma `comments.parent_id` 마이그레이션 및 저장소 포트·구현 확장

- **연관 규칙 및 인수 조건**: `R52`, `R55`, `R57`, `AC115`, `AC116`, `AC121`, `AC122`, `AC126`, `AC127`
- **체크리스트**:
  - [x] `src/comment/domain/CommentRepository.ts`에 최상위 댓글 페이징(`findRootPageByPostId`), 부모 식별자 목록 기준 답글 일괄 조회(`findRepliesByParentIds`), 부모 식별자 기준 하위 답글 일괄 삭제(`deleteAllByParentId`) 메서드를 정의한다.
  - [x] `prisma/schema.prisma`의 `CommentRecord`에 `parentId` 컬럼(`INT NULL`)과 2개 복합 인덱스(`idx_comments_post_parent_created_at_id`, `idx_comments_parent_created_at_id`)를 물리적 외래 키 없이(`ADR-0010`) 추가한다.
  - [x] 정방향 마이그레이션(`add_comment_parent_id`)을 생성하여 개발 DB(`blogdb`)와 테스트 DB(`blogdb_test`) 양쪽에 적용한다.
  - [x] `src/comment/infrastructure/InMemoryCommentRepository.ts`와 `src/comment/infrastructure/PrismaCommentRepository.ts`에서 `parentId` 저장·복원, 최상위 댓글 전용 페이징, 답글 일괄 조회, 부모별 하위 답글 삭제를 구현한다.
  - [x] `tests/comment/infrastructure/InMemoryCommentRepository.test.ts`, `PrismaCommentRepository.test.ts`, `PrismaCommentRepository.db.test.ts`에 최상위 댓글 전용 집계, 답글 일괄 정렬, 하위 답글 연쇄 삭제, 게시글 삭제 시 답글 포함 전체 삭제 검증 테스트를 추가한다.
- **단계 검증 항목**:
  - 실제 MySQL `8.4`에서 `parent_id` 기본 `NULL`, 최상위 댓글 전용 페이징·집계, 답글 일괄 조회, 부모별 연쇄 삭제가 검증되어야 합니다 (**MUST**).
  - `npm run prisma:validate`, `npm run check`, `npm run test:db`가 통과해야 합니다 (**MUST**).

### Phase 3: `CommentService` 답글 생성·스레드 조회·트랜잭션 연쇄 삭제 유스케이스 구현

- **연관 규칙 및 인수 조건**: `R52`–`R57`, `AC115`–`AC128`
- **체크리스트**:
  - [ ] `src/comment/application/CommentResult.ts`에 `CommentItemResult`(`parentId` 포함), `CommentThreadResult`(`replies` 배열 포함), `CommentPageResult`(`CommentThreadResult` 목록)를 정의한다.
  - [ ] `src/comment/application/CommentService.ts`에 `TransactionManager`를 주입하고 `create()`의 선택적 `parentId` 검증(동일 게시글 존재 확인 `404 COMMENT_NOT_FOUND`, 1단계 깊이 제한 `400 COMMENT_DEPTH_EXCEEDED`), `findPageByPostId()`의 최상위 댓글 페이징·답글 일괄 조회·작성자 일괄 조회(N+1 방지) 스레드 조립, `delete()`의 최상위 댓글 트랜잭션 연쇄 삭제(`deleteAllByParentId` + `deleteById`)를 구현한다.
  - [ ] `tests/comment/application/CommentService.test.ts`에 답글 생성 정상·예외(2단계 깊이 `400`, 타 게시글·미존재 부모 `404`, 비공개 게시글 타인 차단 `404`), 스레드 조립·탈퇴 작성자 표기·`totalElements` 최상위 집계, 답글 수정 `parentId` 불변, 최상위 댓글 삭제 시 하위 답글 연쇄 삭제, 답글 단건 삭제 시 부모·형제 유지 단위 테스트를 추가한다.
- **단계 검증 항목**:
  - `dependency-cruiser`에서 순환 의존과 계층 경계 위반이 0건이어야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 오류 0건과 변이 점수 100%로 통과해야 합니다 (**MUST**).

### Phase 4: 웹 API 스키마·응답 직렬화·조립 루트 확장 및 API 통합 테스트

- **연관 인수 조건**: `AC115`–`AC128`
- **체크리스트**:
  - [ ] `src/comment/web/commentSchemas.ts`의 `createCommentRequestSchema`에 선택적 `parentId`(`1` 이상 안전한 정수 또는 `null`, 생략 시 `null`) 검증을 추가한다.
  - [ ] `src/comment/web/CommentResponse.ts`에 `CommentItemResponse`(`parentId`, `authorProfileImageUrl: null`)와 `CommentThreadResponse`(`authorProfileImageUrl: null`, `replies`) 직렬화를 구현한다.
  - [ ] `src/comment/web/CommentController.ts`, `src/app.ts`, `src/server.ts`에서 `parentId` 전달과 `CommentService`의 `TransactionManager` 주입을 연결한다.
  - [ ] `tests/comment/web/CommentReply.api.test.ts`를 작성하고 기존 `tests/comment/web/Comment.api.test.ts`, `tests/comment/web/CommentFlow.e2e.test.ts`, `tests/post/web/PostVisibility.api.test.ts`, `tests/post/web/PostVisibilityFlow.e2e.test.ts`를 새 스레드·프로필 이미지 URL 계약에 맞게 갱신한다.
- **단계 검증 항목**:
  - `POST`, `GET`, `PATCH`, `DELETE` 댓글 API가 `blog-system-front`의 `CommentApiRepository` 계약과 100% 일치해야 합니다 (**MUST**).
  - `npm run check`가 통과해야 합니다 (**MUST**).

### Phase 5: 전체 무세션 E2E 검증, 프론트엔드 실동작 연동 검증 및 문서 마무리

- **연관 인수 조건**: `AC1`–`AC128` 전체
- **체크리스트**:
  - [ ] `tests/comment/web/CommentReplyFlow.e2e.test.ts`에 회원 가입·로그인 → 최상위 댓글 작성 → 1단계 답글 작성 → 2단계 답글 `400 COMMENT_DEPTH_EXCEEDED` 거절 → 타 게시글 `parentId` `404 COMMENT_NOT_FOUND` 거절 → 스레드 목록 페이징(`totalElements` 최상위 집계, `replies` 작성순 정렬, `authorProfileImageUrl: null`) → 답글 수정(`parentId` 불변) → 답글 단건 삭제(부모·형제 유지) → 최상위 댓글 삭제(하위 답글 트랜잭션 연쇄 삭제) → 탈퇴 작성자 댓글·답글 `"탈퇴한 회원"` 보존 → 게시글 삭제 시 최상위 댓글·답글 일괄 연쇄 삭제 전체 무세션 E2E 시나리오를 작성한다.
  - [ ] `npm run build` 후 `http://localhost:3000` 실제 백엔드 서버와 Docker MySQL `8.4` 환경에서 `Origin: http://localhost:8081` 기준 프론트엔드 댓글·답글 전체 HTTP 시나리오를 실동작 검증한다.
  - [ ] `README.md`, `docs/plan/09-comment-reply.md`, `docs/journal/2026-12-30.md`와 구현 코드 간 정합성을 대조하고 마무리한다.
  - [ ] 구현 완료 후 커밋·PR 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - 전체 `npm run check`, `npm run test:db`, `npm run mutate`, 실동작 HTTP 검증이 오류 0건으로 통과해야 합니다 (**MUST**).
