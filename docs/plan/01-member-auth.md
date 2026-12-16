# 구현 계획 01 — 회원 가입 및 JWT 인증 (How)

이 문서는 `blog-system-node` 회원 도메인의 구현 순서, 단계별 체크리스트, 단계별 검증 항목을 정의합니다.
모든 용어는 `docs/domain/01-member.md`의 보편 언어를 따릅니다.
모든 구현은 `docs/spec/01-member-auth.md`의 인수 조건(`AC1`–`AC21`)과 `docs/adr/0001`–`0005`의 아키텍처 결정을 충족해야 합니다 (**MUST**).

---

## 1. 공통 진행 원칙

- 에이전트는 아래 단계를 한 번에 1개씩 순차적으로 구현해야 합니다 (**MUST**).
- 에이전트는 현재 단계의 검증을 통과하고 리뷰어 확인을 받기 전에 다음 단계를 시작해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 매 코드 변경 단계마다 Prettier 포맷 적용과 `npm run check` 전체 검증을 통과시켜야 합니다 (**MUST**).
- 에이전트는 도메인 모델 또는 서비스 비즈니스 로직을 작성한 단계마다 `npm run mutate` 변이 테스트를 실행하여 결함 탐지력을 검증해야 합니다 (**MUST**).
- 에이전트는 매 단계 완료 시 작업 내용과 검증 결과를 `docs/journal/YYYY-MM-DD.md`에 기록해야 합니다 (**MUST**).

---

## 2. 사전 기반 단계 (Phase 0)

### Phase 0-1: 저장소 및 설계 문서 초기화

- **체크리스트**:
  - [x] `blog-system-node` Git 저장소와 5개 문서 디렉터리(`domain`, `spec`, `adr`, `plan`, `journal`)를 초기화한다.
  - [x] 프로젝트 하네스(`GEMINI.md`), 회원 도메인 문서(`docs/domain/01-member.md`), API 명세(`docs/spec/01-member-auth.md`), ADR 5건(`docs/adr/0001`–`0005`), 구현 계획(`docs/plan/01-member-auth.md`), 작업 일지(`docs/journal/2026-12-16.md`)를 작성한다.
- **단계 검증 항목**:
  - 모든 문서가 RFC 2119 키워드, ASD-STE100 원칙, 보편 언어 및 금지어 규칙을 준수하는지 확인해야 합니다 (**MUST**).

### Phase 0-2: Express·TypeScript·Prisma 실행 뼈대 및 6종 품질 하네스 구축

- **체크리스트**:
  - [x] `package.json`, `tsconfig.json`, `.gitignore`, `.env.example`, `docker-compose.yml`(MySQL 8.4, 포트 `127.0.0.1:3309`)을 생성한다.
  - [x] Express 5 최소 앱 팩토리(`createApp`), Pino 로거, 헬스 체크 엔드포인트, 서버 진입점을 생성한다.
  - [x] Prisma 초기 스키마(`prisma/schema.prisma`)와 클라이언트 구성을 준비한다.
  - [x] Prettier, ESLint(`--max-warnings 0`), TypeScript(`tsc --noEmit`), dependency-cruiser, Vitest + Supertest, Stryker Mutator 6종 품질 하네스를 구성한다.
  - [x] 최소 스모크 테스트로 Express 앱 기동과 6종 하네스 명령 동작을 검증한다.
- **단계 검증 항목**:
  - `npm run check` 명령이 포맷, 린트, 타입, 아키텍처 경계, 스모크 테스트를 오류 0건으로 통과해야 합니다 (**MUST**).
  - `npm run mutate` 명령이 정상 실행되고 리포트를 출력하는지 확인해야 합니다 (**MUST**).

---

## 3. 단계별 구현 체크리스트 및 검증 항목

### Phase 1: 도메인 값 객체 구현 (`Email`, `RawPassword`, `PasswordHash`, `Nickname`)

- **연관 규칙**: `R1`, `R2`, `R3`, `R5`, `R6`, `R8`, `R9`, `R10`, `R11`
- **체크리스트**:
  - [x] `src/member/domain/`에 도메인 검증 실패 예외 클래스를 생성한다.
  - [x] `Email` 값 객체를 구현하여 형식 검사(`R1`), 254자 이하 제한(`R2`), 앞뒤 공백 제거 및 소문자 정규화(`R3`)를 생성 시점에 강제한다.
  - [x] `RawPassword` 값 객체를 구현하여 8자 이상 72자 이하 길이 제한(`R5`)과 영문 대문자·영문 소문자·숫자·특수문자 각 최소 1자 포함 규칙(`R6`)을 생성 시점에 강제한다.
  - [x] `PasswordHash` 값 객체를 구현하여 비어 있지 않은 해시 문자열만 허용(`R8`)하고 `toString()`과 `toJSON()`에서 해시 원문을 마스킹하여 노출을 차단(`R9`)한다.
  - [x] `Nickname` 값 객체를 구현하여 완성형 한글(`가`-`힣`)과 숫자(`0`-`9`) 문자 제한(`R10`)과 2자 이상 20자 이하 길이 제한(`R11`)을 생성 시점에 강제한다.
  - [x] `Email.test.ts`, `RawPassword.test.ts`, `PasswordHash.test.ts`, `Nickname.test.ts` 단위 테스트를 작성한다.
- **단계 검증 항목**:
  - 정상 입력과 모든 경계값(최소 길이 미만, 최대 길이 초과, 대소문자·공백 정규화, 문자 조합 누락, 한글 단독 자모·영문·특수문자 포함 닉네임)을 단위 테스트로 검증해야 합니다 (**MUST**).
  - `npm run check` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
  - `npm run mutate` 명령이 도메인 값 객체 분기 조건의 변이를 탐지하고 통과해야 합니다 (**MUST**).

### Phase 2: 회원 도메인 엔티티 및 영속성 계층 구현 (`Member`, `MemberRepository`, `PrismaMemberRepository`)

- **연관 규칙**: `R4`, `R7`, `R8`, `R9`, `R12`
- **체크리스트**:
  - [x] `src/member/domain/`에 `Member` 도메인 엔티티와 `MemberRepository` 포트 인터페이스를 구현한다.
  - [x] `Member` 엔티티가 원문 비밀번호 필드를 보유하지 않고 `PasswordHash`만 수신하도록 구성한다 (`R7`).
  - [x] `Member.toString()` 출력에서 비밀번호 해시를 제외한다 (`R9`).
  - [x] `prisma/schema.prisma`에 `members` 테이블(`email` `VARCHAR(254)` `UNIQUE`, `nickname` `VARCHAR(20)` `UNIQUE`, `password_hash` `NOT NULL`)을 정의한다 (`R4`, `R12`).
  - [x] `src/member/infrastructure/`에 `PrismaMemberRepository`와 테스트용 `InMemoryMemberRepository`를 구현하고 `save`, `existsByEmail`, `existsByNickname`, `findByEmail`, `findById` 메서드를 제공한다.
  - [x] `Member.test.ts`, `InMemoryMemberRepository.test.ts`, `PrismaMemberRepository.db.test.ts` 테스트를 작성한다.
- **단계 검증 항목**:
  - 정상 회원 저장 및 정규화된 이메일 기준 조회가 통과해야 합니다 (**MUST**).
  - 동일 이메일 중복 저장과 동일 닉네임 중복 저장 시 중복 충돌 오류가 발생함을 테스트로 검증해야 합니다 (**MUST**).
  - `Member.toString()` 결과에 비밀번호 해시 문자열이 포함되지 않음을 테스트로 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 하며, Docker MySQL 연동 시 `npm run test:db`가 통과해야 합니다 (**MUST**).

### Phase 3: 공통 오류 응답 및 전역 오류 미들웨어 구현

- **연관 인수 조건**: `AC5`, `AC6`, `AC7`, `AC8`, `AC9`, `AC10`, `AC15`, `AC21`
- **체크리스트**:
  - [x] `src/common/exception/`에 도메인 검증 실패(`400`), 중복 충돌(`409`), 인증 실패(`401`), 리소스 미존재(`404`) 공통 예외 체계를 정의한다.
  - [x] `src/common/web/`에 표준 오류 응답 생성기(`code`, `message`, `timestamp`)와 Express 전역 오류 미들웨어(`errorHandler`)를 구현한다 (`AC21`).
  - [x] Zod 검증 오류, 잘못된 JSON 요청 본문, 공통 애플리케이션 예외, Prisma `P2002` 고유성 위반 오류를 표준 오류 응답으로 변환하도록 구성한다.
  - [x] 전역 오류 미들웨어의 HTTP 상태 코드와 응답 필드를 검증하는 테스트를 작성한다.
- **단계 검증 항목**:
  - 모든 오류 응답 JSON에 `code`, `message`, `timestamp` 3개 필드가 포함됨을 검증해야 합니다 (**MUST**).
  - 오류 응답 본문에 원문 비밀번호, 비밀번호 해시, 내부 스택 트레이스가 노출되지 않음을 검증해야 합니다 (**MUST**).
  - `npm run check` 명령이 통과해야 합니다 (**MUST**).

### Phase 4: JWT 토큰 제공자, BCrypt 해셔, 인증 미들웨어 구현

- **연관 인수 조건**: `AC11`, `AC17`, `AC18`, `AC20`
- **체크리스트**:
  - [x] 환경 변수 로더에서 JWT 서명 키(최소 32바이트)와 기본 만료 시간 1,800초를 검증하여 주입한다.
  - [x] `src/auth/infrastructure/`에 `JwtTokenProvider`(HMAC-SHA256 발급, `HS256` 고정 검증, 만료 검증, 회원 식별자 추출)와 `BcryptPasswordHasher`를 구현한다.
  - [x] `src/auth/web/`에 `authenticateJwt` 미들웨어를 구현하여 `Authorization: Bearer <AccessToken>` 헤더를 검증하고 유효한 경우에만 요청 객체에 인증 회원 식별자를 설정한다.
  - [x] 인증 실패 시 표준 오류 JSON(`401 Unauthorized`)을 반환하도록 연결한다 (`AC17`, `AC18`, `AC21`).
  - [x] `JwtTokenProvider.test.ts`, `BcryptPasswordHasher.test.ts`, `authenticateJwt.test.ts` 테스트를 작성한다.
- **단계 검증 항목**:
  - 유효한 액세스 토큰 발급 및 회원 식별자 복원이 통과해야 합니다 (**MUST**).
  - 서명 변조 토큰, 형식 손상 토큰, 만료 토큰, 헤더 누락 요청을 모두 `401 Unauthorized` 표준 JSON으로 거절함을 검증해야 합니다 (**MUST**).
  - 보호 경로 요청 시 `Set-Cookie` 헤더가 생성되지 않음을 검증해야 합니다 (`AC20`) (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 5: 회원 가입 유스케이스 및 API 구현 (`POST /api/v1/members`)

- **연관 규칙 및 인수 조건**: `R1`–`R12`, `AC1`–`AC10`, `AC20`, `AC21`
- **체크리스트**:
  - [x] `src/member/application/`에 회원 가입 서비스 유스케이스(`MemberService.register`)를 구현한다.
  - [x] 가입 서비스에서 값 객체 생성, 이메일·닉네임 중복 사전 검증, `PasswordHasher.hash` 단방향 해시 변환, `Member` 저장을 순서대로 수행한다.
  - [x] `src/member/web/`에 가입 요청 Zod 스키마, 가입 응답 직렬화(`id`, `email`, `nickname`), `MemberController` 및 라우터를 구현한다.
  - [x] `MemberService.test.ts` 단위 테스트와 `MemberRegister.api.test.ts` 통합 테스트를 작성한다.
- **단계 검증 항목**:
  - 정상 가입 시 HTTP `201 Created`와 정규화된 `email`, `id`, `nickname`을 반환하고 저장소에 `PasswordHash`가 저장됨을 검증해야 합니다 (`AC1`, `AC2`, `AC4`) (**MUST**).
  - 응답 본문에 원문 비밀번호와 비밀번호 해시가 포함되지 않음을 검증해야 합니다 (`AC3`) (**MUST**).
  - 대소문자·공백 차이 포함 중복 이메일과 중복 닉네임 요청 시 HTTP `409 Conflict`를 반환함을 검증해야 합니다 (`AC5`, `AC6`) (**MUST**).
  - 이메일 형식·길이 위반, 원문 비밀번호 길이·문자 조합 위반, 닉네임 허용 문자·길이 위반 시 HTTP `400 Bad Request`를 반환함을 검증해야 합니다 (`AC7`–`AC10`) (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 6: 회원 로그인 유스케이스 및 API 구현 (`POST /api/v1/auth/login`)

- **연관 규칙 및 인수 조건**: `R3`, `R8`, `R9`, `AC11`–`AC15`, `AC20`, `AC21`
- **체크리스트**:
  - [x] `src/auth/application/`에 로그인 서비스 유스케이스(`AuthService.login`)를 구현한다.
  - [x] 로그인 서비스에서 이메일 정규화 조회(`R3`), `PasswordHasher.matches` 검증, `JwtTokenProvider` 액세스 토큰 발급을 수행한다.
  - [x] 이메일 미존재 실패와 비밀번호 불일치 실패가 동일한 예외·에러 코드·에러 메시지를 반환하도록 구현한다 (`AC15`).
  - [x] `src/auth/web/`에 로그인 요청 Zod 스키마, 로그인 응답(`accessToken`, `tokenType`, `expiresInSeconds`), `AuthController` 및 라우터를 구현한다.
  - [x] `AuthService.test.ts` 단위 테스트와 `AuthLogin.api.test.ts` 통합 테스트를 작성한다.
- **단계 검증 항목**:
  - 정상 로그인(대문자·공백 포함 이메일 포함) 시 HTTP `200 OK`와 `accessToken`, `tokenType`(`Bearer`), `expiresInSeconds`(1,800초)를 반환함을 검증해야 합니다 (`AC11`, `AC12`) (**MUST**).
  - 미등록 이메일과 불일치 원문 비밀번호 요청 모두 HTTP `401 Unauthorized`와 동일한 `code`·`message`를 반환함을 검증해야 합니다 (`AC13`–`AC15`) (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 7: 내 정보 조회 유스케이스 및 API 구현 (`GET /api/v1/members/me`)

- **연관 규칙 및 인수 조건**: `R9`, `AC16`–`AC21`
- **체크리스트**:
  - [x] `MemberService`에 인증된 회원 식별자(`memberId`) 기준 조회 유스케이스를 구현한다.
  - [x] `MemberController`와 라우터에 `authenticateJwt` 미들웨어를 연결한 `GET /api/v1/members/me` 엔드포인트를 구현하여 `id`, `email`, `nickname`을 반환한다 (`AC16`, `AC19`).
  - [x] 내 정보 조회 서비스 단위 테스트와 `MemberMe.api.test.ts` 통합 테스트를 작성한다.
- **단계 검증 항목**:
  - 유효한 `Authorization: Bearer <AccessToken>` 헤더 요청 시 HTTP `200 OK`와 인증된 회원의 `id`, `email`, `nickname`을 반환하고 비밀번호·해시를 미포함함을 검증해야 합니다 (`AC16`, `AC19`) (**MUST**).
  - `Authorization` 헤더 누락, 잘못된 접두사, 서명 변조 토큰, 만료 토큰 요청 시 HTTP `401 Unauthorized`를 반환함을 검증해야 합니다 (`AC17`, `AC18`) (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 8: 전체 인증 흐름 E2E 통합 검증 및 마무리

- **연관 인수 조건**: `AC1`–`AC21` 전체
- **체크리스트**:
  - [ ] 회원 가입 → 로그인 → 발급된 액세스 토큰으로 내 정보 조회까지 이어지는 E2E 통합 테스트를 작성한다.
  - [ ] 전체 흐름의 모든 응답에서 `Set-Cookie` 헤더가 생성되지 않음을 검증한다 (`AC20`).
  - [ ] Docker MySQL `8.4` 환경에서 마이그레이션 적용과 `npm run test:db` 실행을 검증한다.
  - [ ] `docs/domain/01-member.md`, `docs/spec/01-member-auth.md`, `docs/adr/0001`–`0005`, `docs/plan/01-member-auth.md`와 구현 코드 간 불일치가 없는지 대조한다.
  - [ ] 기능 단위 구현 완료 후 PR 또는 머지 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - E2E 통합 테스트를 포함한 전체 `npm run check`와 `npm run mutate` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
  - Prettier 포맷, ESLint 경고 0건, TypeScript 오류 0건, dependency-cruiser 위반 0건, Stryker 변이 테스트 리포트를 확인해야 합니다 (**MUST**).
