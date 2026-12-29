# blog-system-node

기존 Spring Boot + JPA 기반 `blog-system`을 **Node.js 24 LTS + TypeScript + Express 5 + Prisma(MySQL 8.4)**로 단계별(Baby Step) 이식하며, **바이브 코딩(Vibe Coding)**과 **하네스 엔지니어링(Harness Engineering)**을 실습하는 백엔드 프로젝트입니다.

---

## 기술 스택

- **Language / Runtime**: Node.js 24 LTS, TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`)
- **Web Framework**: Express `5.x`, Zod v4 (요청 경계 검증), Pino (민감정보 자동 마스킹 구조화 로거)
- **Auth**: Stateless JWT (`jsonwebtoken`, `HS256` 고정, 기본 1,800초), `bcryptjs` (`PasswordHasher`), 리프레시 토큰(`node:crypto` 256비트 난수 + SHA-256 해시 저장 + 회전·재사용 탐지·로그아웃, 기본 1,209,600초)
- **ORM / Database**: Prisma `6.19.3`, Docker MySQL `8.4` (`127.0.0.1:3309`, `utf8mb4`)

---

## 적용 중인 6종 품질 하네스 (Harness)

| 도구                   | 역할                                                                       | 실행 명령                                 |
| ---------------------- | -------------------------------------------------------------------------- | ----------------------------------------- |
| **Prettier**           | 자동 코드 포맷팅 및 검사                                                   | `npm run format` / `npm run format:check` |
| **ESLint**             | `typescript-eslint` strict, `no-console`, 복잡도 검사 (`--max-warnings 0`) | `npm run lint`                            |
| **TypeScript (`tsc`)** | 정적 타입 및 널 안전성 검사                                                | `npm run typecheck`                       |
| **dependency-cruiser** | 계층 경계, `domain` 순수성, 순환 의존 금지 자동 검증                       | `npm run arch`                            |
| **Vitest + Supertest** | 단위 테스트, API·E2E 통합 테스트, MySQL 저장소 통합 테스트                 | `npm run test` / `npm run test:db`        |
| **Stryker Mutator**    | 도메인·서비스 로직 변이 테스트                                             | `npm run mutate`                          |

---

## 구현 진행 현황

### 1차 MVP: 회원 · 기본 인증 (`AC1`–`AC21`)

- [x] Phase 0: 저장소·문서 체계 및 Express 5·TypeScript·Prisma·6종 품질 하네스 구축
- [x] Phase 1: 회원 도메인 값 객체(`Email`, `RawPassword`, `PasswordHash`, `Nickname`)
- [x] Phase 2: `Member` 순수 도메인 엔티티, `MemberRepository` 포트, Prisma `members` 스키마 및 `PrismaMemberRepository`·`InMemoryMemberRepository`
- [x] Phase 3: 공통 예외 체계(`ErrorCategory`, `BusinessException`) 및 Express 전역 오류 미들웨어(`errorHandler`)
- [x] Phase 4: `JwtConfig`, `JwtTokenProvider`(`HS256`), `BcryptPasswordHasher`, `authenticateJwt` 미들웨어
- [x] Phase 5: 회원 가입 유스케이스 및 API (`POST /api/v1/members`)
- [x] Phase 6: 회원 로그인 유스케이스 및 API (`POST /api/v1/auth/login`)
- [x] Phase 7: 내 정보 조회 유스케이스 및 API (`GET /api/v1/members/me`)
- [x] Phase 8: 전체 인증 흐름 E2E 통합 검증 및 Docker MySQL `8.4` 마이그레이션·DB 통합 테스트 검증

### 2차 확장: 리프레시 토큰 재발급 · 로그아웃 (`AC22`–`AC33`)

- [x] Phase 0: 리프레시 토큰 도메인(`R13`–`R20`), API 명세(`AC22`–`AC33`), ADR(`0006`), 구현 계획서 작성
- [x] Phase 1: `RefreshTokenHash`, `RefreshToken`, `RefreshTokenRepository`, Prisma `refresh_tokens` 마이그레이션 및 `PrismaRefreshTokenRepository`·`InMemoryRefreshTokenRepository`
- [x] Phase 2: `CryptoRefreshTokenGenerator`, `Sha256RefreshTokenHasher`, `JwtConfig` 만료 설정 확장, Pino `redact` 마스킹
- [x] Phase 3: `AuthService` 로그인 확장, 토큰 회전(`TokenRotation`), 재사용 탐지(`ReuseDetection`), 멱등 로그아웃 구현
- [x] Phase 4: `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout` API 및 통합 테스트 구현
- [x] Phase 5: 10단계 전체 인증·재발급·재사용 탐지·로그아웃 무세션 E2E 검증, Docker MySQL `8.4` 통합 테스트 및 변이 테스트 100% 검증

### 3차 확장: 회원 닉네임 수정 · 비밀번호 수정 (`AC34`–`AC46`)

- [x] Phase 0: 회원 정보 수정 도메인(`R21`–`R24`), API 명세(`AC34`–`AC46`), ADR(`0007`), 구현 계획서 작성
- [x] Phase 1: `Member.changeNickname()`, `MemberService.changeNickname()`, `PATCH /api/v1/members/me/nickname` API 및 멱등·중복 검증
- [x] Phase 2: `Member.changePassword()`, `AsyncLocalStorage` 기반 `PrismaTransactionManager`, `MemberPasswordChangedEvent` 및 `RefreshTokenRevocationEventListener`(전 기기 리프레시 토큰 일괄 폐기), Pino `redact` 확장
- [x] Phase 3: `MemberService.changePassword()`, `PATCH /api/v1/members/me/password` API(`204 No Content`), 조합 루트 연결 및 단위·API 통합 테스트
- [x] Phase 4: 다중 기기 회원 프로필·비밀번호 수정 전체 무세션 E2E 검증, Docker MySQL `8.4` 통합 테스트, 변이 테스트 100% 및 문서 정합성 검증

### 4차 확장: 게시글 CRUD · 작성자 인가 (`AC47`–`AC62`)

- [x] Phase 0: 게시글 도메인(`R25`–`R32`), API 명세(`AC47`–`AC62`), ADR(`0008`), 구현 계획서 작성
- [x] Phase 1: `PostErrorCode`, `PostDomainException`, `PostTitle`, `PostContent`, `Post` 순수 도메인 엔티티 및 변이 테스트 100% 검증
- [x] Phase 2: `PostRepository` 포트, Prisma `posts` 마이그레이션(`20261218010504_add_posts`) 및 `InMemoryPostRepository`·`PrismaPostRepository` MySQL 통합 검증
- [x] Phase 3: `MemberRepository.findAllByIds()`(N+1 방지), `PostResult`, `PostService` 5개 유스케이스 및 변이 테스트 100% 검증
- [x] Phase 4: `POST/GET/PATCH/DELETE /api/v1/posts` 웹 API 계층(`GET` 비회원 공개, 쓰기 JWT 보호), 앱·서버 조립 연결 및 API 통합 테스트 검증
- [x] Phase 5: 회원·게시글 전체 무세션 E2E 검증(`PostFlow.e2e.test.ts`), Docker MySQL `8.4` 통합 테스트, 변이 테스트 100% 및 문서 정합성 검증

### 5차 확장: 댓글 CRUD · 연쇄 삭제 (`AC63`–`AC76`)

- [x] Phase 0: 댓글 도메인(`R33`–`R39`), API 명세(`AC63`–`AC76`), ADR(`0009`), 구현 계획서 작성
- [x] Phase 1: `CommentErrorCode`, `CommentDomainException`, `CommentContent`, `Comment` 순수 도메인 엔티티 및 변이 테스트 100% 검증
- [x] Phase 2: `CommentRepository` 포트, Prisma `comments` 마이그레이션(`20261218043955_add_comments`, `20261218054655_remove_foreign_keys` 무-FK 통일, `ADR-0010`) 및 `InMemoryCommentRepository`·`PrismaCommentRepository` MySQL 통합 검증
- [x] Phase 3: `PostDeletedEvent`·`CommentDeletionEventListener`(DIP 연쇄 삭제), `CommentResult`, `CommentService` 4개 유스케이스 및 변이 테스트 100% 검증
- [x] Phase 4: `POST/GET /api/v1/posts/:postId/comments`, `PATCH/DELETE /api/v1/comments/:commentId` 웹 API 계층, 앱·서버 조립 연결 및 API 통합 테스트 검증
- [x] Phase 5: 회원·게시글·댓글 전체 무세션 E2E 검증(`CommentFlow.e2e.test.ts`), Docker MySQL `8.4` 통합 테스트, 변이 테스트 100% 및 문서 정합성 검증

### 6차 확장: 회원 탈퇴 (`AC77`–`AC88`)

- [x] Phase 0: 회원 탈퇴 도메인(`R40`–`R45`), API 명세(`AC77`–`AC88`), ADR(`0011`), 구현 계획서 작성
- [x] Phase 1: `MemberStatus`, `WITHDRAWN_MEMBER_NICKNAME`, `Member.withdraw()` 상태·비식별화 불변식, `MemberRepository.findActiveById()` 포트 및 변이 테스트 100% 검증
- [x] Phase 2: Prisma `members` 탈퇴 마이그레이션(`20261218060641_add_member_withdrawal`, nullable `email`/`nickname`/`password_hash` · `status` · `withdrawn_at`) 및 MySQL 다중 `NULL` 공존·재가입 통합 검증
- [x] Phase 3: `MemberWithdrawnEvent`, `MemberService.withdraw()`, `RefreshTokenRevocationEventListener` 이중 구독, `AuthService`·`PostService`·`CommentService` 탈퇴 회원 차단 및 `"탈퇴한 회원"` 표기 연동·변이 테스트 100% 검증
- [x] Phase 4: `DELETE /api/v1/members/me` 웹 API 계층, 조합 루트(`src/server.ts`) 연결 및 API 통합 테스트 검증
- [x] Phase 5: 회원 탈퇴 전체 무세션 E2E 검증(`MemberWithdrawalFlow.e2e.test.ts`), Docker MySQL `8.4` 통합 테스트, 변이 테스트 100% 및 문서 정합성 검증

### 7차 확장: 게시글 공개 범위 · 내 게시글 목록 (`AC89`–`AC104`)

- [x] Phase 0: 게시글 공개 범위 도메인(`R46`–`R51`), API 명세(`AC89`–`AC104`), ADR(`0012`), 구현 계획서 작성
- [x] Phase 1: `PostErrorCode.INVALID_POST_VISIBILITY`, `PostVisibility`(`PUBLIC`/`PRIVATE`), `Post` 엔티티 확장(`visibility`, `isPublic`, `isPrivate`, `isVisibleTo`) 및 변이 테스트 100% 검증
- [x] Phase 2: `PostRepository` 포트 확장(`findPublicPage`, `findPageByAuthorId`), Prisma `posts.visibility` 정방향 마이그레이션(`20261221013936_add_post_visibility`) 및 MySQL 복합 인덱스·필터 페이징 통합 검증
- [x] Phase 3: `PostResult`·`PostService`(`create`/`update` 선택 `visibility`, `findMyPage`, `findById` `404` 은닉) 및 `CommentService`(비공개 게시글 `404` 은닉·본인 허용) 구현 및 변이 테스트 100% 검증
- [x] Phase 4: 선택적 JWT 인증 미들웨어(`createOptionalAuthenticateJwtMiddleware`), `GET /api/v1/posts/me`(`/:postId` 선행 등록), 게시글·댓글 웹 계층 확장 및 API 통합 테스트 검증
- [x] Phase 5: 게시글 공개 범위·내 게시글 목록 전체 무세션 E2E 검증(`PostVisibilityFlow.e2e.test.ts`), Docker MySQL `8.4` 통합 테스트, 변이 테스트 100% 및 문서 정합성 검증

### 8차 확장: 프론트엔드(`blog-system-front`) 연동 CORS · API 계약 정렬 (`AC105`–`AC114`)

- [x] Phase 0: `blog-system-front` API 클라이언트 대조, 설계 문서(`ADR-0013`, `08-frontend-integration.md`) 작성
- [x] Phase 1: 환경 변수(`CORS_ALLOWED_ORIGINS`) 기반 CORS 미들웨어(`corsMiddleware.ts`), `app.ts`·`server.ts`·`.env.example` 연결 및 변이 테스트 100% 검증
- [x] Phase 2: `PUT /api/v1/posts/:postId` 병행, 0-based 페이징(`page >= 0` 기본 `0`, `size` `1`–`100` 기본 `20`)·`hasNext` 정렬, `profileImageUrl: null`·`authorProfileImageUrl: null` 응답 호환 및 변이 테스트 100% 검증
- [x] Phase 3: `blog-system-front/.env.local`(`EXPO_PUBLIC_API_BASE_URL=http://localhost:3000`) 연결 및 실제 `http://localhost:3000` 서버 + MySQL `8.4` 실동작 HTTP 연동 검증

---

## 문서 구조 (`docs/`)

- `docs/domain/`: 보편 언어(Ubiquitous Language), 금지어, 비즈니스 불변식과 강제 위치
- `docs/spec/`: API 명세 및 검증 가능한 인수 조건(AC)
- `docs/adr/`: 아키텍처 의사결정 기록 (ADR)
- `docs/plan/`: 단계별 구현·검증 체크리스트
- `docs/journal/`: 날짜별 작업 일지, 논의, 검증 결과 기록

---

## 로컬 실행 및 검증

```bash
# 1. 환경 변수 준비 (.env는 Git 추적 제외)
cp .env.example .env

# 2. Docker MySQL 8.4 기동 (127.0.0.1:3309) 및 마이그레이션 적용
docker compose up -d
npx prisma migrate deploy

# 3. 전체 품질 하네스 검증 (Prettier + ESLint + tsc + dependency-cruiser + Vitest)
npm run check

# 4. 실제 MySQL 8.4 저장소 통합 테스트
npm run test:db

# 5. 변이 테스트 (Stryker)
npm run mutate
```
