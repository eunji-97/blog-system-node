# 구현 계획 04 — 게시글 CRUD 및 작성자 인가 (How)

이 문서는 `blog-system-node`의 게시글 작성, 단건 조회, 목록 페이징 조회, 수정, 삭제 기능의 구현 순서, 단계별 체크리스트, 단계별 검증 항목을 정의합니다.
모든 용어는 `docs/domain/01-member.md`–`04-post.md`의 보편 언어를 따릅니다.
모든 구현은 `docs/spec/04-post.md`의 인수 조건(`AC47`–`AC62`)과 `docs/adr/0001`–`0008`의 아키텍처 결정을 충족해야 합니다 (**MUST**).

---

## 1. 공통 진행 원칙

- 에이전트는 아래 단계를 한 번에 1개씩 순차적으로 구현해야 합니다 (**MUST**).
- 에이전트는 현재 단계의 검증을 통과하고 사용자 확인을 받기 전에 다음 단계를 시작해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 매 코드 변경 단계마다 Prettier 포맷 적용과 `npm run check` 전체 검증을 통과시켜야 합니다 (**MUST**).
- 에이전트는 도메인 모델 또는 서비스 비즈니스 로직을 작성한 단계마다 `npm run mutate` 변이 테스트를 실행하여 결함 탐지력을 검증해야 합니다 (**MUST**).
- 에이전트는 매 단계 완료 시 작업 내용과 검증 결과를 `docs/journal/YYYY-MM-DD.md`에 기록해야 합니다 (**MUST**).

---

## 2. 완료된 사전 기반 단계 (Phase 0)

- [x] 3차 확장(회원 닉네임·비밀번호 수정 및 전 기기 리프레시 토큰 일괄 폐기, 커밋 `8ba57da`)을 완료하고 푸시했다.
- [x] 게시글 도메인 문서(`docs/domain/04-post.md`), API 명세(`docs/spec/04-post.md`), ADR(`docs/adr/0008-post-crud-authorization-and-pagination.md`), 이 구현 계획서(`docs/plan/04-post.md`)를 작성했다.

---

## 3. 단계별 구현 체크리스트 및 검증 항목

### Phase 1: 게시글 도메인 값 객체·오류 코드·엔티티 구현

- **연관 규칙 및 인수 조건**: `R25`–`R30`, `R32`, `AC48`, `AC49`, `AC57`
- **체크리스트**:
  - [x] `src/post/domain/PostErrorCode.ts`와 `src/post/domain/PostDomainException.ts`를 구현한다 (`INVALID_POST_ID`, `INVALID_POST_TITLE`, `INVALID_POST_CONTENT`, `INVALID_AUTHOR_ID`, `INVALID_PAGINATION`, `POST_NOT_FOUND`, `POST_FORBIDDEN`).
  - [x] `src/post/domain/PostTitle.ts` 값 객체를 구현한다 (앞뒤 공백 제거, 1자 이상 100자 이하 검증, 동등성 비교).
  - [x] `src/post/domain/PostContent.ts` 값 객체를 구현한다 (공백 제외 비어 있음 금지, 원문 서식 보존, 1자 이상 10,000자 이하 검증, 동등성 비교).
  - [x] `src/post/domain/Post.ts` 순수 도메인 엔티티를 구현한다 (`create`, `reconstitute`, `update`, `isOwnedBy`, `toString`, `toJSON`, 외부 프레임워크 의존 0건).
  - [x] `tests/post/domain/PostTitle.test.ts`, `PostContent.test.ts`, `Post.test.ts` 단위 테스트를 작성한다.
- **단계 검증 항목**:
  - 제목 경계값(빈 문자열, 공백만, 앞뒤 공백 트림, 1자, 100자, 101자), 본문 경계값(빈 문자열, 공백만, 줄바꿈 보존, 1자, 10,000자, 10,001자), 작성자·게시글 식별자 검증, `isOwnedBy` 일치·불일치, `update` 시 제목·본문·`updatedAt` 갱신을 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 2: 게시글 저장소 포트, Prisma 스키마·마이그레이션 및 저장소 구현

- **연관 규칙 및 인수 조건**: `R29`, `R31`, `R32`, `AC51`–`AC54`, `AC60`
- **체크리스트**:
  - [x] `src/post/domain/PostRepository.ts` 저장소 포트(`save`, `findById`, `findPage`, `deleteById`)를 정의한다.
  - [x] `prisma/schema.prisma`에 `PostRecord`(`posts` 테이블, `author_id` 외래 키, `(created_at, id)` 및 `(author_id)` 인덱스)를 추가하고 Docker MySQL `8.4`에 마이그레이션을 생성·적용한다.
  - [x] `src/post/infrastructure/InMemoryPostRepository.ts`를 구현한다 (신규 저장·갱신·단건 조회·`createdAt DESC, id DESC` 정렬 페이징 조회·하드 삭제).
  - [x] `src/post/infrastructure/PrismaPostRepository.ts`를 구현한다 (`resolvePrismaClient`를 통한 활성 트랜잭션 공유, 생성·갱신 분기, 최신순 페이징 조회, 하드 삭제).
  - [x] `tests/post/infrastructure/InMemoryPostRepository.test.ts`, `PrismaPostRepository.test.ts`, `PrismaPostRepository.db.test.ts`를 작성한다.
- **단계 검증 항목**:
  - 생성·갱신·단건 조회·다건 최신순 페이징(`totalElements` 포함)·하드 삭제를 인메모리 및 실제 MySQL `8.4`에서 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run test:db`가 통과해야 합니다 (**MUST**).

### Phase 3: 게시글 서비스 유스케이스 구현 (`PostService`)

- **연관 규칙 및 인수 조건**: `R25`–`R32`, `AC47`–`AC61`
- **체크리스트**:
  - [x] `src/post/application/PostResult.ts` 결과 타입(`PostDetailResult`, `PostSummaryResult`, `PostPageResult`)을 정의한다.
  - [x] `src/member/domain/MemberRepository.ts` 및 구현체에 목록 작성자 닉네임 일괄 조회용 `findAllByIds(ids: readonly number[])` 메서드를 추가하여 N+1 조회를 방지한다.
  - [x] `src/post/application/PostService.ts`에 `create`, `findById`, `findPage`, `update`, `delete` 유스케이스를 구현한다 (작성자 존재 검증 `404`, 수정·삭제 시 작성자 본인 인가 `403 POST_FORBIDDEN`, 페이징 경계 검증 `400 INVALID_PAGINATION`, `totalPages` 계산, 작성자 닉네임 조합).
  - [x] `tests/post/application/PostService.test.ts` 및 `MemberRepository` 일괄 조회 테스트를 작성한다.
- **단계 검증 항목**:
  - 정상 경로 5종(작성·단건·목록·수정·삭제)과 예외 경로(미존재 회원 `404`, 미존재 게시글 `404`, 타인 수정·삭제 `403`, 제목·본문·식별자·페이징 경계 위반 `400`, 빈 페이지 `totalPages=0`)를 모두 검증해야 합니다 (**MUST**).
  - `npm run check`, `npm run test:db`, `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 4: 게시글 웹 API 계층 구현 및 앱·서버 조립 연결

- **연관 규칙 및 인수 조건**: `AC47`–`AC62`
- **체크리스트**:
  - [x] `src/post/web/postSchemas.ts`에 경로 파라미터(`postIdParamSchema`), 목록 쿼리(`listPostsQuerySchema`), 작성·수정 요청(`createPostRequestSchema`, `updatePostRequestSchema`) Zod v4 스키마를 구현한다.
  - [x] `src/post/web/PostResponse.ts`에 상세·목록·페이지 응답 직렬화 함수를 구현한다 (민감 정보 비노출, ISO-8601 UTC 시각 문자열 보장).
  - [x] `src/post/web/PostController.ts`와 `src/post/web/postRouter.ts`를 구현한다 (`GET` 2종 공개, `POST`/`PATCH`/`DELETE` 3종 `authenticateJwt` 보호).
  - [x] `src/app.ts`와 `src/server.ts` 조합 루트에 `PrismaPostRepository`, `PostService`, `PostController`, `/api/v1/posts` 라우터를 연결한다.
  - [x] `tests/post/web/Post.api.test.ts` 통합 테스트를 작성한다.
- **단계 검증 항목**:
  - 5개 엔드포인트의 정상·예외 상태 코드(`201`, `200`, `204`, `400`, `401`, `403`, `404`), 비회원 공개 조회, 목록 `content` 미포함, `Set-Cookie` 미생성, 작성자 `email`·`passwordHash` 비노출(`AC62`)을 검증해야 합니다 (**MUST**).
  - `npm run check`가 통과해야 합니다 (**MUST**).

### Phase 5: 게시글 전체 E2E 검증, 문서 정합성 대조 및 마무리

- **연관 인수 조건**: `AC1`–`AC62` 전체
- **체크리스트**:
  - [x] `tests/post/web/PostFlow.e2e.test.ts`에 회원 A·B 가입 → 로그인 → 회원 A 게시글 작성 → 비회원 단건·목록 공개 조회 → 회원 A 닉네임 수정 후 게시글 조회 시 최신 닉네임 반영 확인 → 회원 B의 타인 게시글 수정·삭제 시도(`403`) → 회원 A 본인 수정(`200`) 및 삭제(`204`) → 삭제 후 단건 조회(`404`)·목록 제외 확인 전체 무세션 E2E 시나리오를 추가한다.
  - [x] `docs/domain/04-post.md`, `docs/spec/04-post.md`, `docs/adr/0008-post-crud-authorization-and-pagination.md`, `docs/plan/04-post.md`, `README.md`와 구현 코드 간 불일치가 없는지 대조한다.
  - [x] 구현 완료 후 커밋·PR 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - 전체 `npm run check`, `npm run test:db`, `npm run mutate` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
