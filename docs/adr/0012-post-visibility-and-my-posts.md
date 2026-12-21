# ADR-0012: 게시글 공개 범위(PUBLIC/PRIVATE), 비공개 404 은닉, 선택적 JWT 인증 및 내 게시글 목록

- **상태**: 채택됨 (Accepted)
- **날짜**: 2026-12-21

## 1. 배경

6차 확장(`ADR-0011`)까지 회원 가입·인증·리프레시 토큰 회전·프로필 수정·게시글 CRUD·댓글 CRUD·회원 탈퇴가 모두 완료되었습니다.
현재 모든 게시글은 작성 즉시 비회원에게 전체 공개되므로, 회원이 비공개 게시글을 작성·보관하고 본인의 공개·비공개 게시글을 한눈에 관리할 수 있는 **게시글 공개 범위(`PUBLIC`/`PRIVATE`)**와 **내 게시글 목록** 기능을 도입해야 합니다.
이 과정에서 비공개 게시글 접근 오류 코드, 기존 게시글 작성·수정 API와의 하위 호환성, 내 게시글 목록 라우팅 경로, 그리고 공개·비공개 겸용 조회 엔드포인트의 선택적 인증 정책을 확정해야 합니다.

## 2. 채택한 대안

- 시스템은 `src/post/domain/PostVisibility.ts`에 `PostVisibility`(`PUBLIC` | `PRIVATE`)와 `DEFAULT_POST_VISIBILITY = 'PUBLIC'`을 정의하고, `Post` 엔티티에 `visibility`, `isPublic()`, `isPrivate()`, `isVisibleTo(viewerMemberId)` 도메인 메서드를 추가해야 합니다 (**MUST**).
- 시스템은 비공개 게시글에 대한 비회원·타인·탈퇴 작성자의 접근(`GET /api/v1/posts/:postId`, `GET /api/v1/posts/:postId/comments`, `POST /api/v1/posts/:postId/comments`)을 모두 HTTP **`404 Not Found` (`POST_NOT_FOUND`)**로 통일하여 비공개 게시글의 존재 여부를 은닉해야 합니다 (**MUST**).
- 시스템은 `POST /api/v1/posts`에서 `visibility` 생략 시 기본값 `PUBLIC`을 적용하고, `PATCH /api/v1/posts/:postId`에서 `visibility` 생략 시 기존 공개 범위를 유지하도록 구성하여 기존 클라이언트와 자동화 테스트의 하위 호환성을 보장해야 합니다 (**MUST**).
- 시스템은 내 게시글 목록 엔드포인트를 **`GET /api/v1/posts/me`**(`authenticateJwt` 필수)로 제공하고, `page`, `size`, 선택적 `visibility`(`PUBLIC` | `PRIVATE`) 필터를 지원해야 합니다 (**MUST**).
- 시스템은 `postRouter.ts`에서 `GET /me` 라우트를 반드시 `GET /:postId` 라우트보다 먼저 등록하여 Express 5 경로 매칭 충돌을 방지해야 합니다 (**MUST**).
- 시스템은 `src/auth/web/authenticateJwt.ts`에 **`createOptionalAuthenticateJwtMiddleware(tokenProvider)`**를 추가하여 `GET /api/v1/posts/:postId`와 `GET /api/v1/posts/:postId/comments`에 연결해야 합니다 (**MUST**). 이 미들웨어는 `Authorization` 헤더가 없으면 비회원으로 통과시키고, 헤더가 존재하면 `Bearer` 토큰을 엄격히 검증해 무효·만료 시 `401 Unauthorized`를 반환해야 합니다 (**MUST**).
- 시스템은 `PostRepository` 포트에서 공개 목록 조회(`findPublicPage`)와 작성자별 목록 조회(`findPageByAuthorId`)를 명확히 분리하고, Prisma 정방향 마이그레이션으로 `posts` 테이블에 `visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC'` 컬럼과 2개 복합 인덱스(`idx_posts_visibility_created_at_id`, `idx_posts_author_visibility_created_at_id`)를 추가해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **비공개 게시글 타인 접근 시 `401 Unauthorized` / `403 Forbidden` 반환**
   - 탈락 사유: `404`와 `401`/`403`을 구분해 응답하면 임의의 `postId`를 순회하는 외부 공격자가 비공개 게시글의 존재 여부를 열거(enumeration)할 수 있다. 비공개 리소스는 권한이 없는 요청자에게 존재하지 않는 리소스처럼 `404 POST_NOT_FOUND`로 응답하는 것이 보안상 안전하다.
2. **수정(`PATCH /api/v1/posts/:postId`)에서 `visibility` 필수 요구**
   - 탈락 사유: 제목과 본문만 수정하려는 클라이언트가 매번 현재 `visibility`를 다시 전송해야 하고, 기존 `PATCH /api/v1/posts/:postId` 계약(`AC56`)과 하위 호환성이 깨진다.
3. **내 게시글 목록 경로를 `GET /api/v1/members/me/posts`로 배치**
   - 탈락 사유: `member` 웹 계층(`memberRouter`)이 `PostController` 또는 `PostService`에 의존하게 되면 `member → post` 역방향 의존성이 생겨 기존 단방향 그래프(`post → member`)와 순환 의존을 유발한다(`ADR-0004` `dependency-cruiser` `no-circular` 위반). `GET /api/v1/posts/me`는 `post` 슬라이스 내부에서 완결되므로 아키텍처 경계를 훼손하지 않는다.
4. **선택적 인증에서 무효·만료 토큰을 무시하고 비회원으로 강등**
   - 탈락 사유: 액세스 토큰이 만료된 클라이언트가 본인의 비공개 게시글을 조회할 때 `401` 대신 `404 POST_NOT_FOUND`를 받게 되어, 토큰 만료로 인한 실패인지 실제 게시글 삭제인지 구분할 수 없고 자동 리프레시 재발급 흐름(`ADR-0006`)이 작동하지 않는다.
5. **기존 `posts.visibility` 없이 별도 `post_visibility` 테이블 분리**
   - 탈락 사유: 게시글 1건당 정확히 1개의 공개 범위 속성만 가지므로 별도 테이블과 조인을 둘 이유가 없으며, 단일 컬럼과 복합 인덱스로 공개 목록과 내 게시글 목록을 효율적으로 조회할 수 있다.

## 4. 결정 근거 및 트레이드오프

- `GET /api/v1/posts/me`를 `post` 슬라이스에 두고 `createOptionalAuthenticateJwtMiddleware`를 `auth/web`에 배치하면 `auth → member`, `post → member`, `comment → post`, `comment → member`의 기존 단방향 의존 그래프와 `dependency-cruiser` 규칙을 순환 의존 0건으로 유지할 수 있습니다.
- `PostService.findById()`와 `CommentService.findPageByPostId()`는 `PUBLIC` 게시글 조회 시 추가 `MemberRepository.findActiveById()` 호출을 하지 않고, `PRIVATE` 게시글에서 `post.isOwnedBy(viewerMemberId)`가 참인 경우에만 활성 회원 여부를 확인합니다. 이를 통해 공개 트래픽 성능을 유지하면서도 탈퇴 회원의 잔여 액세스 토큰 차단 불변식(`R44`)을 누수 없이 강제합니다.
- 트레이드오프: `GET /api/v1/posts/:postId`에 만료된 `Authorization` 헤더를 실어 `PUBLIC` 게시글을 조회하는 클라이언트는 `401 Unauthorized`를 받게 됩니다. 클라이언트는 만료된 토큰을 `POST /api/v1/auth/refresh`로 갱신하거나 비회원 요청 시 헤더를 제거해야 하며, 이는 JWT 기반 SPA·모바일 클라이언트의 표준 재발급 패턴과 정확히 일치합니다.
