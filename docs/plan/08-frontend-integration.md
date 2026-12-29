# 구현 계획서 08 — 프론트엔드 연동 CORS 및 API 계약 정렬

이 문서는 `blog-system-node`(`http://localhost:3000`)와 `blog-system-front`(Expo) 연동을 위한 단계별 구현 체크리스트와 검증 항목을 정의합니다.

---

## 구현 단계 (Baby Steps)

### Phase 0: 프론트엔드 API 계약 대조 및 설계 문서 작성

- **연관 문서**: `docs/adr/0013-frontend-integration-cors-and-api-alignment.md`, `docs/spec/08-frontend-integration.md`, `docs/plan/08-frontend-integration.md`
- **체크리스트**:
  - [x] `blog-system-front`의 API 클라이언트, 에러 매퍼, 페이징 유틸리티를 `blog-system-node`와 대조하여 차이 항목을 식별한다.
  - [x] 백엔드 3000번 포트 구성과 백엔드 기준 API 계약 정렬 방향을 사용자와 확정한다.
  - [x] `docs/adr/0013-frontend-integration-cors-and-api-alignment.md`, `docs/spec/08-frontend-integration.md`, `docs/plan/08-frontend-integration.md`를 작성하고 `ADR-0008` 상태를 갱신한다.
- **단계 검증 항목**:
  - 문서가 RFC 2119와 ASD-STE100 원칙을 준수해야 합니다 (**MUST**).
  - `npm run format:check`가 통과해야 합니다 (**MUST**).

### Phase 1: 환경 변수 기반 CORS 미들웨어 구현 및 검증

- **연관 인수 조건**: `AC105`–`AC107`
- **체크리스트**:
  - [x] `src/common/web/corsMiddleware.ts`에 `parseCorsAllowedOrigins()`, `DEFAULT_CORS_ALLOWED_ORIGINS`, `createCorsMiddleware()`를 구현한다.
  - [x] `src/app.ts`(`corsAllowedOrigins` 옵션 연결), `src/server.ts`(`CORS_ALLOWED_ORIGINS` 환경 변수 주입), `.env.example`을 갱신한다.
  - [x] `tests/common/web/corsMiddleware.test.ts`에 허용 출처, `OPTIONS` preflight `204`, 미허용 출처 차단, `Origin` 없는 서버-간 요청 통과, `Access-Control-Allow-Credentials`·`Set-Cookie` 미포함 테스트를 작성한다.
- **단계 검증 항목**:
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 2: API 계약 정렬 (`PUT` 수정, 0-based 페이징·`hasNext`, `profileImageUrl` 호환)

- **연관 인수 조건**: `AC108`–`AC112`
- **체크리스트**:
  - [x] `PostService`와 `CommentService`의 페이징 기본값과 경계를 `page >= 0`(기본 `0`), `1 <= size <= 100`(기본 `20`)로 정렬하고, `PostPageResult`와 `CommentPageResult`에 `hasNext`를 추가한다.
  - [x] `InMemoryPostRepository`, `PrismaPostRepository`, `InMemoryCommentRepository`, `PrismaCommentRepository`의 페이지 건너뛰기 계산을 0-based(`page * size`)로 변경한다.
  - [x] `postSchemas.ts`와 `commentSchemas.ts`의 `page`·`size` 검증 경계를 0-based(`0` 이상)와 `size` `1`–`100`(기본 `20`)으로 정렬하고, `postRouter.ts`에 `PUT /:postId`를 추가한다.
  - [x] `MemberResponse.ts`에 `profileImageUrl: null`을, `PostResponse.ts`에 `authorProfileImageUrl: null`과 `hasNext`를, `CommentResponse.ts`에 `hasNext`를 추가한다.
  - [x] 기존 단위·저장소·MySQL·API·E2E 테스트를 새 계약에 맞게 갱신하고 `PUT /api/v1/posts/:postId`, 0-based 페이징, `hasNext`, `profileImageUrl`/`authorProfileImageUrl` 검증 테스트를 추가한다.
- **단계 검증 항목**:
  - `npm run check`, `npm run test:db`, `npm run mutate`가 모두 오류 0건과 변이 점수 100%로 통과해야 합니다 (**MUST**).

### Phase 3: `blog-system-front` 3000번 포트 연결 및 실동작 연동 검증

- **연관 인수 조건**: `AC113`–`AC114`
- **체크리스트**:
  - [x] `/Users/eunji/blog-system-front/.env.local`에 `EXPO_PUBLIC_API_BASE_URL=http://localhost:3000`을 설정한다(`.gitignore` 적용 확인).
  - [x] `blog-system-node` 백엔드를 `http://localhost:3000`으로 기동하여 `http://localhost:8081` 출처 기준 CORS preflight 및 프론트엔드 전체 API 흐름을 실제 MySQL 8.4 DB로 검증한다.
  - [x] `README.md`, `docs/plan/08-frontend-integration.md`, `docs/journal/2026-12-21.md`를 최신 상태로 정리한다.
- **단계 검증 항목**:
  - 실제 실행 서버(`http://localhost:3000`)에서 프론트엔드 계약 전체 흐름이 정상 응답해야 합니다 (**MUST**).
  - `npm run check`, `npm run test:db`가 통과해야 합니다 (**MUST**).
