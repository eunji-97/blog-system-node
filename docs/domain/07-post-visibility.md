# 도메인 문서 07 — 게시글 공개 범위 및 내 게시글 목록 (Post Visibility & My Posts)

이 문서는 `blog-system-node` 게시글 도메인에 **게시글 공개 범위(`PUBLIC`/`PRIVATE`)**와 **내 게시글 목록 조회** 기능을 추가할 때 적용되는 보편 언어, 비즈니스 불변식(`R46`–`R51`), 그리고 각 규칙을 강제하는 위치를 정의합니다.
기존 보편 언어와 규칙(`R1`–`R45`)은 `docs/domain/01-member.md`–`06-member-withdrawal.md`를 그대로 계승합니다.

---

## 1. 보편 언어 (Ubiquitous Language) 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글) | 표준 용어 (영문 식별자)  | 정의                                                                                                   | 금지어                                         |
| :--------------- | :----------------------- | :----------------------------------------------------------------------------------------------------- | :--------------------------------------------- |
| 게시글 공개 범위 | `PostVisibility`         | 게시글의 열람 허용 범위를 나타내는 열거값 (`PUBLIC` 또는 `PRIVATE`)                                    | 공개여부, 상태플래그 (`IsPublic`, `Secret`)    |
| 공개 게시글      | `PUBLIC`                 | 비회원과 모든 회원이 공개 목록·단건·댓글을 열람할 수 있는 게시글 공개 범위                             | 전체공개, 오픈 (`Open`, `Published`)           |
| 비공개 게시글    | `PRIVATE`                | 작성자 본인(활성 회원)만 단건 조회·댓글 조회·댓글 작성을 수행할 수 있는 게시글 공개 범위               | 비밀글, 숨김 (`Hidden`, `Secret`, `Draft`)     |
| 내 게시글 목록   | `MyPosts`                | 인증된 활성 회원이 본인이 작성한 공개·비공개 게시글을 최신순 페이징으로 조회하는 전용 목록             | 마이포스트, 내글목록 (`UserPosts`, `OwnPosts`) |
| 선택적 인증      | `OptionalAuthentication` | `Authorization` 헤더가 없으면 비회원으로 통과하고, 헤더가 존재하면 유효한 `Bearer` JWT를 검증하는 방식 | 느슨한인증 (`LooseAuth`, `GuestAuth`)          |

---

## 2. 비즈니스 불변식 (규칙 R46–R51)

### 게시글 공개 범위 값 및 기본값

- **R46 (게시글 공개 범위 허용값 및 기본값)**: 시스템은 게시글 공개 범위로 `PUBLIC`과 `PRIVATE`만 허용해야 하며, 그 외의 값은 `INVALID_POST_VISIBILITY` 오류로 거절해야 합니다 (**MUST**).
- **R47 (게시글 작성·수정 시 공개 범위 처리)**: 시스템은 게시글 작성 시 공개 범위가 생략되면 기본값 `PUBLIC`을 적용해야 합니다 (**MUST**). 시스템은 게시글 수정 시 공개 범위가 생략되면 기존 게시글의 공개 범위를 유지해야 하며, 유효한 공개 범위가 전달되면 `updatedAt`과 함께 갱신해야 합니다 (**MUST**).

### 공개 목록 및 내 게시글 목록 가시성

- **R48 (공개 게시글 목록 필터링)**: 시스템은 전체 공개 게시글 목록(`GET /api/v1/posts`) 조회 시 공개 범위가 `PUBLIC`인 게시글만 최신순(`createdAt DESC, id DESC`)으로 반환해야 하며, 인증된 작성자 본인의 요청이라도 `PRIVATE` 게시글을 공개 목록에 포함해서는 안 됩니다 (**MUST**).
- **R49 (내 게시글 목록 전용 조회 및 필터링)**: 시스템은 인증된 활성 회원이 내 게시글 목록(`GET /api/v1/posts/me`)을 요청하면 해당 회원이 작성한 게시글만 최신순(`createdAt DESC, id DESC`)으로 페이징 조회해야 합니다 (**MUST**). 시스템은 선택적 `visibility` 필터가 생략되면 본인의 `PUBLIC`과 `PRIVATE` 게시글을 모두 반환해야 하며, `PUBLIC` 또는 `PRIVATE`가 지정되면 해당 공개 범위의 본인 게시글만 반환해야 합니다 (**MUST**).

### 비공개 게시글 접근 제어 및 댓글 연동

- **R50 (비공개 게시글 존재 은닉 및 본인 열람)**: 시스템은 `PRIVATE` 게시글의 단건 조회, 댓글 목록 조회, 댓글 작성 요청을 작성자 본인(활성 회원)에게만 허용해야 합니다 (**MUST**). 시스템은 비회원, 작성자가 아닌 타인 회원, 또는 탈퇴한 작성자의 잔여 액세스 토큰이 `PRIVATE` 게시글에 접근하면 존재 여부를 드러내지 않도록 `POST_NOT_FOUND` 오류로 거절해야 합니다 (**MUST**).
- **R51 (선택적 인증 토큰 엄격 검증)**: 시스템은 단건 조회(`GET /api/v1/posts/:postId`)와 댓글 목록 조회(`GET /api/v1/posts/:postId/comments`)에서 `Authorization` 헤더가 누락된 요청은 비회원으로 처리해야 합니다 (**MUST**). 시스템은 `Authorization` 헤더가 존재하지만 형식이 잘못되었거나 서명이 무효하거나 만료된 토큰이 전달된 경우 비회원으로 강등하지 않고 `401 Unauthorized` 오류로 거절해야 합니다 (**MUST**).

> 참고: 기존 공개 게시글에 타인이 작성한 댓글이 게시글의 `PRIVATE` 전환 이후에도 남아 있는 경우, 댓글 작성자 본인의 `PATCH /api/v1/comments/:commentId`와 `DELETE /api/v1/comments/:commentId`는 댓글 작성자 본인 인가(`R36`) 규칙을 유지하며, 비공개 게시글의 존재 여부와 댓글 목록 노출은 `/api/v1/posts/:postId`와 `/api/v1/posts/:postId/comments` 경로에서 차단합니다.

---

## 3. 도메인 오류 코드 확장 (`PostErrorCode`)

기존 `PostErrorCode`에 아래 오류 코드를 추가합니다.

| 오류 코드                 | 오류 분류 (`ErrorCategory`) | HTTP 상태 코드 | 발생 조건                                                            |
| :------------------------ | :-------------------------- | :------------- | :------------------------------------------------------------------- |
| `INVALID_POST_VISIBILITY` | `INVALID_INPUT`             | `400`          | 게시글 공개 범위가 `PUBLIC` 또는 `PRIVATE` 이외의 값으로 전달된 경우 |

---

## 4. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                                  | 1차 강제 위치 (도메인 / 앱)                                                                                    | 2차 강제 위치 (경계 / DB)                                                                                                  | 검증 테스트 위치                                                                                                                |
| :------ | :------------------------------------ | :------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **R46** | 공개 범위 허용값 (`PUBLIC`/`PRIVATE`) | `PostVisibility.ts` (`parsePostVisibility`, `isPostVisibility`), `Post.create()`, `Post.reconstitute()`        | `createPostRequestSchema`, `updatePostRequestSchema`, `listMyPostsQuerySchema`, DB `VARCHAR(20) NOT NULL DEFAULT 'PUBLIC'` | `PostVisibility.test.ts`, `Post.test.ts`, `Post.api.test.ts`, `PrismaPostRepository.db.test.ts`                                 |
| **R47** | 작성 기본값·수정 선택 유지            | `Post.create()`, `Post.update()`, `PostService.create()`, `PostService.update()`                               | `createPostRequestSchema`, `updatePostRequestSchema` (Zod v4)                                                              | `Post.test.ts`, `PostService.test.ts`, `Post.api.test.ts`                                                                       |
| **R48** | 공개 목록 `PUBLIC` 전용 노출          | `PostService.findPage()`, `PostRepository.findPublicPage()`                                                    | DB 인덱스 `idx_posts_visibility_created_at_id` (`visibility, created_at, id`)                                              | `PostService.test.ts`, `InMemoryPostRepository.test.ts`, `PrismaPostRepository.db.test.ts`, `Post.api.test.ts`                  |
| **R49** | 내 게시글 목록·공개 범위 필터         | `PostService.findMyPage()`, `PostRepository.findPageByAuthorId()`                                              | `authenticateJwt`, `listMyPostsQuerySchema`, DB 인덱스 `idx_posts_author_visibility_created_at_id`                         | `PostService.test.ts`, `InMemoryPostRepository.test.ts`, `PrismaPostRepository.db.test.ts`, `PostVisibility.api.test.ts`        |
| **R50** | 비공개 게시글 `404` 은닉·본인 허용    | `Post.isVisibleTo()`, `PostService.findById()`, `CommentService.create()`, `CommentService.findPageByPostId()` | `MemberRepository.findActiveById()` (탈퇴 작성자 잔여 토큰 차단)                                                           | `Post.test.ts`, `PostService.test.ts`, `CommentService.test.ts`, `PostVisibility.api.test.ts`, `PostVisibilityFlow.e2e.test.ts` |
| **R51** | 선택적 JWT 인증 엄격 검증             | `createOptionalAuthenticateJwtMiddleware()`                                                                    | `postRouter.ts` (`GET /:postId`), `commentRouter.ts` (`GET /posts/:postId/comments`)                                       | `optionalAuthenticateJwt.test.ts`, `PostVisibility.api.test.ts`, `Comment.api.test.ts`                                          |
