# ADR-0008: 게시글 독립 슬라이스, 작성자 도메인 인가, 하드 삭제 및 오프셋 페이징

- **상태**: 일부 개정됨 (Partially Superseded by `ADR-0010` — 무-FK 통일, `ADR-0013` — 프론트엔드 연동 0-based 페이징·`hasNext`·`PUT` 병행)
- **날짜**: 2026-12-17 (개정: 2026-12-18, 2026-12-21)

## 1. 배경

회원·인증·리프레시 토큰·회원 프로필 수정 기능이 완료되어 블로그 핵심 도메인인 **게시글(Post) CRUD**를 구현해야 합니다.
조회 공개 범위, 작성자 본인 인가(Authorization) 위치, 삭제 방식(Hard Delete vs Soft Delete), 목록 페이징 전략, 그리고 기존 `member` 슬라이스와의 의존 방향을 아키텍처 경계 규칙(`ADR-0004`)에 맞게 확정해야 합니다.

## 2. 채택한 대안

- 시스템은 게시글 기능을 `src/post/` 독립 도메인 슬라이스(`domain`, `application`, `web`, `infrastructure`)로 배치해야 합니다 (**MUST**).
- 시스템은 게시글 조회(`GET /api/v1/posts`, `GET /api/v1/posts/:postId`)를 비회원 공개로 허용하고, 쓰기 엔드포인트(`POST`, `PATCH`, `DELETE`)만 `authenticateJwt` 미들웨어로 보호해야 합니다 (**MUST**).
- 시스템은 작성자 본인 인가를 `Post.isOwnedBy(actorMemberId)` 도메인 메서드와 `PostService`에서 강제하고, 불일치 시 `ErrorCategory.FORBIDDEN`(HTTP `403 Forbidden`, `POST_FORBIDDEN`)을 반환해야 합니다 (**MUST**).
- 시스템은 게시글 삭제에 하드 삭제(Hard Delete)를 채택하여 `DELETE /api/v1/posts/:postId` 처리 시 레코드를 영구 삭제하고 HTTP `204 No Content`를 반환해야 합니다 (**MUST**).
- 시스템은 게시글 목록 조회에 1-based 오프셋 페이징(`page` 기본 `1`, `size` 기본 `10`·최대 `50`, `createdAt DESC, id DESC` 정렬)을 채택하고, 목록 각 항목에서 최대 10,000자에 달하는 본문(`content`)을 제외해야 합니다 (**MUST**).
- 시스템은 `PostService`가 작성자 존재 검증과 최신 `authorNickname` 조합을 위해 `MemberRepository` 포트만 단방향으로 참조하도록 구성해야 합니다 (**MUST**).
- 시스템은 `PostRepository` 포트 뒤에 `InMemoryPostRepository`와 `PrismaPostRepository`를 분리하고, Prisma `posts` 테이블에 `author_id → members.id` 외래 키와 `(created_at, id)`·`(author_id)` 인덱스를 정의해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **모든 게시글 조회(GET)에 로그인 필수 강제**
   - 탈락 사유: 일반 공개 블로그의 읽기 시나리오와 맞지 않으며, 비회원 탐색과 향후 SEO/공개 공유 확장을 불필요하게 제약한다.
2. **소프트 삭제(`deleted_at`) 채택**
   - 탈락 사유: 4차 확장 범위는 기본 게시글 CRUD이며 복구·보존 기한·관리자 감사 요구사항이 없다. 모든 조회·카운트 쿼리에 `deleted_at IS NULL` 조건을 추가하는 복잡도를 선제 도입할 필요가 없다.
3. **커서 페이징(`cursor`, `size`) 채택**
   - 탈락 사유: 페이지 번호 이동(`1, 2, 3...`)과 전체 페이지 수(`totalPages`) 표시가 필요한 기본 블로그 목록 UI에는 오프셋 페이징이 직관적이고 테스트 검증도 단순하다.
4. **Express 미들웨어에서 DB를 조회하여 작성자 인가 처리**
   - 탈락 사유: `ADR-0004`의 `web-no-infrastructure` 경계 원칙과 충돌하며, 인가 비즈니스 규칙이 웹 프레임워크에 결합되어 서비스 단위 테스트와 변이 테스트 범위에서 빠진다.
5. **게시글 목록 응답에 10,000자 본문(`content`) 전체 포함**
   - 탈락 사유: 최대 `size=50` 요청 시 단일 응답이 최대 500KB에 달해 불필요한 네트워크·직렬화 비용을 유발한다. 목록은 메타데이터와 제목만 반환하고 상세 조회에서 본문을 반환한다.

## 4. 결정 근거 및 트레이드오프

- `post → member` 단방향 의존(`PostService` → `MemberRepository`)은 `auth → member`와 동일한 구조이므로 순환 의존이 0건으로 유지됩니다.
- 작성자 닉네임을 `posts` 테이블에 중복 저장하지 않고 `MemberRepository`로 조회하면 회원이 닉네임을 수정(`PATCH /api/v1/members/me/nickname`)했을 때 기존 게시글 조회 응답에도 최신 닉네임이 즉시 일관되게 반영됩니다.
- 트레이드오프: 향후 게시글 데이터가 수백만 건 이상으로 커져 깊은 페이지 조회(`OFFSET`) 비용이 병목이 되면, 커서 페이징 엔드포인트나 검색 인덱스를 추가할 수 있습니다 (**MAY**).
- 트레이드오프: 향후 회원 탈퇴 기능을 도입할 때 `posts.author_id` 외래 키 삭제 정책(`RESTRICT`, `CASCADE`, 또는 작성자 익명화)을 별도 ADR로 결정해야 합니다 (**MAY**).
