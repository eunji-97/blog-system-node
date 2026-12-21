# 구현 계획서 07 — 게시글 공개 범위 및 내 게시글 목록 (Post Visibility & My Posts)

이 문서는 `blog-system-node`의 **게시글 공개 범위(`PUBLIC`/`PRIVATE`)** 및 **내 게시글 목록(`GET /api/v1/posts/me`)** 구현 순서, 단계별 체크리스트, 단계별 검증 항목을 정의합니다.

---

## 구현 단계 (Baby Steps)

### Phase 0: 게시글 공개 범위 및 내 게시글 목록 설계 문서 작성 및 정책 확정

- **연관 문서**: `docs/domain/07-post-visibility.md`, `docs/spec/07-post-visibility.md`, `docs/adr/0012-post-visibility-and-my-posts.md`, `docs/plan/07-post-visibility.md`
- **체크리스트**:
  - [x] 비공개 게시글 접근 응답(`404 POST_NOT_FOUND` 은닉), 작성·수정 `visibility` 선택 처리, 내 게시글 목록 경로·필터(`GET /api/v1/posts/me`), 선택적 JWT 인증 무효 토큰 처리(`401`) 4가지 핵심 정책을 확정한다.
  - [x] 보편 언어, 불변식(`R46`–`R51`), 오류 코드 확장(`INVALID_POST_VISIBILITY`), 강제 위치 표를 `docs/domain/07-post-visibility.md`에 작성한다.
  - [x] API 변경·신규 계약과 인수 조건(`AC89`–`AC104`)을 `docs/spec/07-post-visibility.md`에 작성한다.
  - [x] 채택·탈락 대안과 아키텍처 근거를 `docs/adr/0012-post-visibility-and-my-posts.md`에 기록한다.
  - [x] 단계별 구현·검증 체크리스트를 `docs/plan/07-post-visibility.md`에 작성한다.
- **단계 검증 항목**:
  - 4개 문서 모두 RFC 2119와 ASD-STE100 원칙을 준수해야 합니다 (**MUST**).
  - `npm run format:check`가 통과해야 합니다 (**MUST**).

### Phase 1: `PostVisibility` 및 `Post` 도메인 모델 확장

- **연관 규칙**: `R46`, `R47`, `R50`
- **체크리스트**:
  - [x] `src/post/domain/PostErrorCode.ts`에 `INVALID_POST_VISIBILITY`를 추가한다.
  - [x] `src/post/domain/PostVisibility.ts`에 `PostVisibility`(`PUBLIC` | `PRIVATE`), `DEFAULT_POST_VISIBILITY`, `isPostVisibility()`, `parsePostVisibility()`를 정의한다.
  - [x] `src/post/domain/Post.ts`에 `visibility`, `isPublic()`, `isPrivate()`, `isVisibleTo(viewerMemberId)`를 추가하고 `create()`(기본 `PUBLIC`), `reconstitute()`, `update()`(생략 시 기존 유지), `toString()`, `toJSON()`을 확장한다.
  - [x] `tests/post/domain/PostVisibility.test.ts`와 `tests/post/domain/Post.test.ts`에 허용값·불허값, 기본값, 수정 유지·전환, 열람 권한 판정(`isVisibleTo`) 단위 테스트를 추가한다.
- **단계 검증 항목**:
  - `src/post/domain/**`가 외부 계층이나 프레임워크에 의존하지 않아야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 2: Prisma `posts.visibility` 마이그레이션 및 저장소 포트·구현 확장

- **연관 규칙 및 인수 조건**: `R46`, `R48`, `R49`, `AC89`, `AC90`, `AC93`–`AC95`
- **체크리스트**:
  - [x] `src/post/domain/PostRepository.ts`에서 공개 게시글 페이징(`findPublicPage`)과 작성자별 페이징(`findPageByAuthorId`, 선택적 `visibility` 필터 포함) 메서드를 정의한다.
  - [x] `prisma/schema.prisma`의 `PostRecord`에 `visibility` 컬럼(`VARCHAR(20) NOT NULL DEFAULT 'PUBLIC'`)과 2개 복합 인덱스(`idx_posts_visibility_created_at_id`, `idx_posts_author_visibility_created_at_id`)를 추가한다.
  - [x] 정방향 마이그레이션(`add_post_visibility`)을 생성하여 개발 DB(`blogdb`)와 테스트 DB(`blogdb_test`) 양쪽에 적용한다.
  - [x] `src/post/infrastructure/InMemoryPostRepository.ts`와 `src/post/infrastructure/PrismaPostRepository.ts`에서 `visibility` 저장·복원, 공개 목록 필터링, 작성자별 전체·필터 페이징을 구현한다.
  - [x] `tests/post/infrastructure/InMemoryPostRepository.test.ts`, `PrismaPostRepository.test.ts`, `PrismaPostRepository.db.test.ts`에 공개 목록 제외, 내 게시글 전체·필터 조회, 정렬·집계 검증 테스트를 추가한다.
- **단계 검증 항목**:
  - 실제 MySQL `8.4`에서 `visibility` 기본값, `PUBLIC` 전용 집계, 작성자별 필터 페이징을 검증해야 합니다 (**MUST**).
  - `npm run prisma:validate`, `npm run check`, `npm run test:db`가 통과해야 합니다 (**MUST**).

### Phase 3: `PostService` 및 `CommentService` 공개 범위·내 게시글 목록 유스케이스 구현

- **연관 규칙 및 인수 조건**: `R46`–`R50`, `AC89`–`AC102`
- **체크리스트**:
  - [x] `src/post/application/PostResult.ts`의 상세 결과와 요약 결과에 `visibility` 필드를 추가한다.
  - [x] `src/post/application/PostService.ts`에서 `create()`(선택 `visibility`, 기본 `PUBLIC`), `update()`(선택 `visibility`, 생략 시 유지), `findPage()`(`PUBLIC` 전용), `findMyPage(authorId, page, size, visibility?)`(활성 회원 검증 포함), `findById(postId, viewerMemberId?)`(`PRIVATE` 게시글 작성자 본인·활성 회원 검증 및 `404` 은닉)를 구현한다.
  - [x] `src/comment/application/CommentService.ts`에서 `create()`와 `findPageByPostId(postId, page, size, viewerMemberId?)`가 대상 게시글이 `PRIVATE`일 때 활성 작성자 본인만 허용하고 그 외 요청을 `404 POST_NOT_FOUND`로 차단하도록 확장한다.
  - [x] `tests/post/application/PostService.test.ts`와 `tests/comment/application/CommentService.test.ts`에 정상·예외·탈퇴 작성자 차단 단위 테스트를 추가한다.
- **단계 검증 항목**:
  - `dependency-cruiser`에서 순환 의존과 계층 경계 위반이 0건이어야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 4: 선택적 JWT 인증 미들웨어, `GET /api/v1/posts/me` 및 웹 API 계층 확장

- **연관 규칙 및 인수 조건**: `R51`, `AC89`–`AC104`
- **체크리스트**:
  - [x] `src/auth/web/authenticateJwt.ts`에 `createOptionalAuthenticateJwtMiddleware()`를 추가하고 단위 테스트(`tests/auth/web/optionalAuthenticateJwt.test.ts`)를 작성한다.
  - [x] `src/post/web/postSchemas.ts`에 `postVisibilitySchema`, 작성·수정 요청의 선택적 `visibility`, `listMyPostsQuerySchema`를 추가하고, `src/post/web/PostResponse.ts`에 `visibility` 직렬화를 추가한다.
  - [x] `src/post/web/PostController.ts`, `src/post/web/postRouter.ts`, `src/comment/web/CommentController.ts`, `src/comment/web/commentRouter.ts`, `src/app.ts`를 확장하여 `GET /api/v1/posts/me`를 `GET /:postId`보다 먼저 등록하고, 단건 조회·댓글 목록 조회에 선택적 JWT 인증 미들웨어를 연결한다.
  - [x] `tests/post/web/PostVisibility.api.test.ts`와 기존 `Post.api.test.ts`·`Comment.api.test.ts`에서 정상·예외·무효 토큰 `401`·비공개 `404` 은닉·보안 가드레일을 검증한다.
- **단계 검증 항목**:
  - `/api/v1/posts/me` 라우팅이 `/:postId`와 충돌하지 않아야 합니다 (**MUST**).
  - `npm run check`가 통과해야 합니다 (**MUST**).

### Phase 5: 전체 무세션 E2E 검증, 문서 정합성 대조 및 마무리

- **연관 인수 조건**: `AC1`–`AC104` 전체
- **체크리스트**:
  - [x] `tests/post/web/PostVisibilityFlow.e2e.test.ts`에 회원 A·B 가입·로그인 → 회원 A 공개·비공개 게시글 작성 → 공개 목록(`PUBLIC`만 노출) vs 내 게시글 목록(`ALL`/`PUBLIC`/`PRIVATE` 필터) → 비회원·회원 B의 비공개 게시글 단건 조회·댓글 목록·댓글 작성 `404` 은닉 → 회원 A 본인의 비공개 게시글 단건 조회·댓글 작성·댓글 목록 조회 → 공개↔비공개 전환(`PATCH`) 반영 → 무효·만료 토큰 선택적 인증 `401` → 작성자 탈퇴 후 잔여 토큰 비공개 게시글 접근 `404` 차단 전체 무세션 E2E 시나리오를 작성한다.
  - [x] `docs/domain/07-post-visibility.md`, `docs/spec/07-post-visibility.md`, `docs/adr/0012-post-visibility-and-my-posts.md`, `docs/plan/07-post-visibility.md`, `README.md`와 구현 코드 간 불일치가 없는지 대조한다.
  - [x] 구현 완료 후 커밋·PR 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - 전체 `npm run check`, `npm run test:db`, `npm run mutate` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
