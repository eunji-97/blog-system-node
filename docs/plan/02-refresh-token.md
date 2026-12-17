# 구현 계획 02 — 리프레시 토큰 재발급 및 로그아웃 (How)

이 문서는 `blog-system-node` 리프레시 토큰 확장의 구현 순서, 단계별 체크리스트, 단계별 검증 항목을 정의합니다.
모든 용어는 `docs/domain/01-member.md`와 `docs/domain/02-refresh-token.md`의 보편 언어를 따릅니다.
모든 구현은 `docs/spec/02-refresh-token.md`의 인수 조건(`AC22`–`AC33`)과 `docs/adr/0001`–`0006`의 아키텍처 결정을 충족해야 합니다 (**MUST**).

---

## 1. 공통 진행 원칙

- 에이전트는 아래 단계를 한 번에 1개씩 순차적으로 구현해야 합니다 (**MUST**).
- 에이전트는 현재 단계의 검증을 통과하고 사용자 확인을 받기 전에 다음 단계를 시작해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 매 코드 변경 단계마다 Prettier 포맷 적용과 `npm run check` 전체 검증을 통과시켜야 합니다 (**MUST**).
- 에이전트는 도메인 모델 또는 서비스 비즈니스 로직을 작성한 단계마다 `npm run mutate` 변이 테스트를 실행하여 결함 탐지력을 검증해야 합니다 (**MUST**).
- 에이전트는 매 단계 완료 시 작업 내용과 검증 결과를 `docs/journal/YYYY-MM-DD.md`에 기록해야 합니다 (**MUST**).

---

## 2. 완료된 사전 기반 단계 (Phase 0)

- [x] 1차 회원 가입·로그인·내 정보 조회 MVP(Phase 0–8) 구현, 검증, Docker MySQL `8.4` 연동, 학습용 diff HTML 생성, 커밋 및 푸시를 완료했다.
- [x] 리프레시 토큰 도메인 문서(`docs/domain/02-refresh-token.md`), API 명세(`docs/spec/02-refresh-token.md`), ADR(`docs/adr/0006-refresh-token-rotation-prisma.md`), 이 구현 계획서(`docs/plan/02-refresh-token.md`)를 작성했다.

---

## 3. 단계별 구현 체크리스트 및 검증 항목

### Phase 1: 리프레시 토큰 도메인 모델 및 영속성 계층 구현

- **연관 규칙**: `R14`, `R15`, `R16`, `R17`, `R20`
- **체크리스트**:
  - [x] `src/auth/domain/AuthErrorCode.ts`에 `INVALID_REFRESH_TOKEN`, `EXPIRED_REFRESH_TOKEN`, `REUSED_REFRESH_TOKEN` 오류 코드를 추가한다.
  - [x] `src/auth/domain/RefreshTokenHash.ts` 값 객체를 구현하여 64자 소문자 16진수 SHA-256 형식 검증(`R15`)과 `toString()`·`toJSON()` 마스킹(`R20`)을 강제한다.
  - [x] `src/auth/domain/RefreshToken.ts` 순수 도메인 엔티티를 구현하여 원문 토큰 필드 미보유(`R14`), 만료 시각 검증(`R16`), 신규 발급(`issue`) 및 동일 패밀리 회전(`rotate`) 팩토리(`R17`), 폐기 상태 전이(`revoke`), 만료 판정(`isExpired`), `toString()`·`toJSON()` 해시 제외(`R20`)를 강제한다.
  - [x] `src/auth/domain/RefreshTokenRepository.ts` 포트 인터페이스를 정의하고 `save`, `findByTokenHash`, `rotate`, `revokeAllByTokenFamily` 메서드를 선언한다.
  - [x] `prisma/schema.prisma`에 `RefreshTokenRecord`(`refresh_tokens` 테이블, `token_hash` `VARCHAR(64)` `UNIQUE`, `token_family` `VARCHAR(36)` 인덱스, `member_id` 인덱스)를 추가하고 마이그레이션을 생성한다.
  - [x] `src/auth/infrastructure/`에 `InMemoryRefreshTokenRepository`와 `PrismaRefreshTokenRepository`를 구현한다.
  - [x] `RefreshTokenHash.test.ts`, `RefreshToken.test.ts`, `InMemoryRefreshTokenRepository.test.ts`, `PrismaRefreshTokenRepository.test.ts`, `PrismaRefreshTokenRepository.db.test.ts` 테스트를 작성한다.
- **단계 검증 항목**:
  - 64자 소문자 16진수 경계값(길이 불일치, 대문자·비16진수 문자, 공백)과 `toString()`·`toJSON()` 마스킹을 단위 테스트로 검증해야 합니다 (**MUST**).
  - 만료 시각이 발급 시각 이하일 때 생성이 거절되고, 동일 해시 중복 저장 시 예외가 발생함을 검증해야 합니다 (**MUST**).
  - `revokeAllByTokenFamily`가 대상 패밀리의 모든 토큰만 폐기하고 다른 패밀리의 토큰은 유지함을 단위 및 MySQL 통합 테스트(`npm run test:db`)로 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 2: 리프레시 토큰 생성기·SHA-256 해시 생성기 및 설정 확장 구현

- **연관 규칙**: `R13`, `R15`, `R16`, `R20`
- **체크리스트**:
  - [x] `.env.example`과 `JwtConfig`에 리프레시 토큰 기본 만료 시간 1,209,600초(14일) 설정을 추가하고 1초 이상 정수 제약을 강제한다.
  - [x] `src/auth/domain/`에 `RefreshTokenGenerator`와 `RefreshTokenHasher` 포트 인터페이스를 정의한다.
  - [x] `src/auth/infrastructure/`에 `CryptoRefreshTokenGenerator`(`node:crypto` `randomBytes(32).toString('base64url')`)와 `Sha256RefreshTokenHasher`(UTF-8 입력의 SHA-256 64자 소문자 16진수 `RefreshTokenHash` 변환)를 구현한다.
  - [x] Pino 로거(`src/common/infrastructure/logger.ts`)의 `redact` 경로에 `refreshToken`, `*.refreshToken`, `refreshTokenHash`, `*.refreshTokenHash`를 추가한다 (`R20`).
  - [x] `JwtConfig.test.ts`, `CryptoRefreshTokenGenerator.test.ts`, `Sha256RefreshTokenHasher.test.ts` 단위 테스트를 작성한다.
- **단계 검증 항목**:
  - 생성된 원문 리프레시 토큰이 URL-safe Base64 문자셋과 43자(32바이트) 길이를 만족하며 연속 생성 시 서로 다른 값을 반환함을 검증해야 합니다 (**MUST**).
  - 동일 원문 토큰이 항상 동일한 64자 소문자 16진수 SHA-256 `RefreshTokenHash`로 변환되고, 빈 문자열·공백 입력은 거부됨을 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 3: 로그인 확장, 재발급(Rotation·재사용 탐지) 및 로그아웃 서비스 유스케이스 구현

- **연관 규칙 및 인수 조건**: `R13`–`R20`, `AC22`–`AC32`
- **체크리스트**:
  - [x] `LoginResult`에 `refreshToken`과 `refreshTokenExpiresInSeconds` 필드를 추가한다.
  - [x] `AuthService.login()`을 확장하여 신규 `TokenFamily`의 리프레시 토큰을 생성하고 해시를 저장한 뒤 액세스 토큰과 함께 반환한다 (`AC22`, `AC23`).
  - [x] `AuthService.refresh()`를 구현하여 해시 조회, 미존재 거절(`AC29`), 폐기 토큰 재사용 탐지 시 동일 패밀리 전체 폐기 완료 후 거절(`AC26`, `AC27`), 만료 검증(`AC28`), 회원 존재 확인, 기존 토큰 폐기 및 동일 패밀리 신규 토큰 원자적 회전 발급(`AC24`, `AC25`)을 수행한다.
  - [x] `AuthService.logout()`을 구현하여 해시 조회 후 미존재 토큰은 거절(`AC32`), 유효 또는 이미 폐기된 토큰은 해당 `TokenFamily` 전체를 폐기하여 멱등 처리(`AC30`, `AC31`)한다.
  - [x] `AuthService.test.ts` 단위 테스트를 확장하여 로그인 발급, 정상 회전, 폐기 토큰 재사용 탐지, 만료 토큰, 미존재 토큰, 로그아웃 정상·멱등·미존재 경로를 모두 검증한다.
- **단계 검증 항목**:
  - 정상 재발급 시 기존 토큰이 폐기되고 신규 토큰이 동일 `TokenFamily`로 저장되며, 새로운 액세스 토큰이 발급됨을 검증해야 합니다 (**MUST**).
  - 폐기된 토큰 재사용 시 패밀리 전체 폐기가 호출되고 `401` 예외(`REUSED_REFRESH_TOKEN`)가 발생함을 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 4: 재발급·로그아웃 웹 API 구현 (`POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`)

- **연관 인수 조건**: `AC22`–`AC33`
- **체크리스트**:
  - [x] `LoginResponse`에 `refreshToken`, `refreshTokenExpiresInSeconds` 필드를 추가한다.
  - [x] `src/auth/web/authSchemas.ts`에 `refreshTokenRequestSchema`와 `logoutRequestSchema`(비어 있지 않은 문자열 검증)를 추가한다.
  - [x] `AuthController`와 `authRouter`에 `POST /api/v1/auth/refresh`(`200 OK`)와 `POST /api/v1/auth/logout`(`204 No Content`) 공개 엔드포인트를 추가한다.
  - [x] `src/server.ts` 조합 루트에 `PrismaRefreshTokenRepository`, `CryptoRefreshTokenGenerator`, `Sha256RefreshTokenHasher`를 연결한다.
  - [x] `AuthLogin.api.test.ts`를 확장하고 `AuthTokenLifecycle.api.test.ts` 통합 테스트를 작성하여 회전·재사용 탐지(`AC26`, `AC27`), 만료·미존재 거절(`AC28`, `AC29`), 로그아웃 정상·멱등·실패(`AC30`–`AC32`), 무세션 및 비노출(`AC33`)을 검증한다.
- **단계 검증 항목**:
  - 재사용 탐지로 `401`을 반환한 직후 별도 HTTP 요청으로 정상 회전된 최신 리프레시 토큰을 제출했을 때 `401`이 반환됨을 통합 테스트로 검증해야 합니다 (`AC27`) (**MUST**).
  - 로그아웃(`204 No Content`) 이후 동일 리프레시 토큰 재발급 거절(`401`), 중복 로그아웃 멱등성(`204`), 빈 요청 거절(`400`), 미존재 토큰 로그아웃 거절(`401`)을 통합 테스트로 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 5: 전체 리프레시 토큰 수명주기 E2E·MySQL 통합 검증 및 마무리

- **연관 인수 조건**: `AC1`–`AC33` 전체
- **체크리스트**:
  - [x] `AuthFlow.e2e.test.ts`를 확장하여 가입 → 로그인(액세스+리프레시 발급) → 내 정보 조회 → 토큰 회전 재발급 → 신규 액세스 토큰 내 정보 조회 → 이전 리프레시 토큰 재사용 탐지(`401`) → 정상 최신 리프레시 토큰 차단(`401`) → 재로그인 → 로그아웃(`204`) → 로그아웃 후 재발급 차단(`401`) 10단계 무세션 시나리오를 검증한다.
  - [x] Docker MySQL `8.4` 환경에서 `refresh_tokens` 마이그레이션 적용과 `npm run test:db` 실행을 검증한다.
  - [x] `docs/domain/02-refresh-token.md`, `docs/spec/02-refresh-token.md`, `docs/adr/0006-refresh-token-rotation-prisma.md`, `docs/plan/02-refresh-token.md`, `README.md`와 구현 코드 간 불일치가 없는지 대조한다.
  - [x] 구현 완료 후 커밋·PR 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - 전체 `npm run check`, `npm run test:db`, `npm run mutate` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
