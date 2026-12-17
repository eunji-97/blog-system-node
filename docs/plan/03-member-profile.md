# 구현 계획 03 — 회원 닉네임 수정 및 비밀번호 수정 (How)

이 문서는 `blog-system-node` 회원의 닉네임 수정과 비밀번호 수정 기능의 구현 순서, 단계별 체크리스트, 단계별 검증 항목을 정의합니다.
모든 용어는 `docs/domain/01-member.md`–`03-member-profile.md`의 보편 언어를 따릅니다.
모든 구현은 `docs/spec/03-member-profile.md`의 인수 조건(`AC34`–`AC46`)과 `docs/adr/0001`–`0007`의 아키텍처 결정을 충족해야 합니다 (**MUST**).

---

## 1. 공통 진행 원칙

- 에이전트는 아래 단계를 한 번에 1개씩 순차적으로 구현해야 합니다 (**MUST**).
- 에이전트는 현재 단계의 검증을 통과하고 사용자 확인을 받기 전에 다음 단계를 시작해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 매 코드 변경 단계마다 Prettier 포맷 적용과 `npm run check` 전체 검증을 통과시켜야 합니다 (**MUST**).
- 에이전트는 도메인 모델 또는 서비스 비즈니스 로직을 작성한 단계마다 `npm run mutate` 변이 테스트를 실행하여 결함 탐지력을 검증해야 합니다 (**MUST**).
- 에이전트는 매 단계 완료 시 작업 내용과 검증 결과를 `docs/journal/YYYY-MM-DD.md`에 기록해야 합니다 (**MUST**).

---

## 2. 완료된 사전 기반 단계 (Phase 0)

- [x] 1차 회원·인증 MVP 및 2차 리프레시 토큰 확장(커밋 `01028b7`)을 완료하고 푸시했다.
- [x] 회원 정보 수정 도메인 문서(`docs/domain/03-member-profile.md`), API 명세(`docs/spec/03-member-profile.md`), ADR(`docs/adr/0007-member-profile-update-and-event-revocation.md`), 이 구현 계획서(`docs/plan/03-member-profile.md`)를 작성했다.

---

## 3. 단계별 구현 체크리스트 및 검증 항목

### Phase 1: 닉네임 수정 도메인·저장소·서비스·API 구현 (`PATCH /api/v1/members/me/nickname`)

- **연관 규칙 및 인수 조건**: `R10`–`R12`, `R21`, `AC34`–`AC38`, `AC46`
- **체크리스트**:
  - [x] `Member` 도메인 엔티티에 `changeNickname(newNickname: Nickname)` 메서드를 추가한다.
  - [x] `InMemoryMemberRepository.save()`와 `PrismaMemberRepository.save()`를 확장하여 식별자가 존재하는 회원의 갱신(`update`)과 타 회원 닉네임 중복(`P2002` → `DUPLICATE_NICKNAME`) 변환을 지원한다.
  - [x] `MemberService`에 `changeNickname(memberId: number, rawNickname: string)` 유스케이스를 구현한다 (회원 미존재 `404`, 본인 현재 닉네임과 동일하면 DB 중복 조회 없이 멱등 반환, 타인 닉네임 중복 시 `409 DUPLICATE_NICKNAME` 거절).
  - [x] `memberSchemas.ts`에 `changeNicknameRequestSchema`(Zod v4)를 추가하고 `MemberController`와 `memberRouter`에 `PATCH /api/v1/members/me/nickname`(`200 OK`, `authenticateJwt` 보호) 엔드포인트를 등록한다.
  - [x] `Member.test.ts`, `MemberService.test.ts`, `InMemoryMemberRepository.test.ts`, `PrismaMemberRepository.db.test.ts`를 확장하고 `MemberProfile.api.test.ts` 통합 테스트를 작성한다.
- **단계 검증 항목**:
  - 정상 닉네임 수정(`200 OK` 및 DB 반영), 본인 동일 닉네임 멱등 수정(`200 OK`), 타인 닉네임 중복(`409`), 형식·길이 위반(`400`), 인증 누락·무효(`401`), 미존재 회원(`404`), `Set-Cookie` 미생성을 검증해야 합니다 (**MUST**).
  - `npm run check`, `npm run test:db`, `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 2: 비밀번호 수정 도메인·트랜잭션 컨텍스트·이벤트 및 전 기기 리프레시 토큰 일괄 폐기 구현

- **연관 규칙 및 인수 조건**: `R5`–`R9`, `R22`–`R24`, `AC40`, `AC46`
- **체크리스트**:
  - [x] `MemberErrorCode`에 `INVALID_CURRENT_PASSWORD`(`INVALID_INPUT` / `400`), `SAME_AS_CURRENT_PASSWORD`(`INVALID_INPUT` / `400`) 오류 코드를 추가한다.
  - [x] `Member` 도메인 엔티티에 `changePassword(newPasswordHash: PasswordHash)` 메서드를 추가한다.
  - [x] `src/common/application/TransactionManager.ts` 포트와 `NoopTransactionManager`, `src/common/infrastructure/PrismaTransactionManager.ts`(`AsyncLocalStorage` 기반)를 구현하고 `PrismaMemberRepository`·`PrismaRefreshTokenRepository`가 활성 트랜잭션 클라이언트를 자동 공유하도록 연결한다.
  - [x] `src/member/application/MemberPasswordChangedEvent.ts`에 이벤트 타입과 `MemberPasswordChangedEventPublisher` 포트를 정의한다.
  - [x] `RefreshTokenRepository` 포트와 `InMemoryRefreshTokenRepository`·`PrismaRefreshTokenRepository`에 `revokeAllByMemberId(memberId: number)` 일괄 폐기 메서드를 추가한다.
  - [x] `src/auth/application/RefreshTokenRevocationEventListener.ts`를 구현하여 `MemberPasswordChangedEvent` 수신 시 해당 회원의 모든 리프레시 토큰을 일괄 폐기한다.
  - [x] Pino 로거(`src/common/infrastructure/logger.ts`)의 `redact` 경로에 `currentRawPassword`, `*.currentRawPassword`, `newRawPassword`, `*.newRawPassword`를 추가한다.
  - [x] `Member.test.ts`, `InMemoryRefreshTokenRepository.test.ts`, `PrismaRefreshTokenRepository.test.ts`, `PrismaRefreshTokenRepository.db.test.ts`, `RefreshTokenRevocationEventListener.test.ts`, `PrismaTransactionManager.db.test.ts` 테스트를 작성한다.
- **단계 검증 항목**:
  - `revokeAllByMemberId`가 대상 회원의 서로 다른 토큰 패밀리(다중 기기) 토큰을 모두 폐기하고 타 회원의 토큰은 유지함을 단위 및 MySQL 통합 테스트로 검증해야 합니다 (**MUST**).
  - `PrismaTransactionManager`에서 후속 실패 발생 시 선행 저장까지 함께 롤백됨을 MySQL 통합 테스트로 검증해야 합니다 (**MUST**).
  - `dependency-cruiser`에서 순환 의존성과 계층 경계 위반이 0건이어야 합니다 (**MUST**).
  - `npm run check`, `npm run test:db`, `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 3: 비밀번호 수정 서비스·API 구현 (`PATCH /api/v1/members/me/password`)

- **연관 규칙 및 인수 조건**: `R5`–`R9`, `R22`–`R24`, `AC39`–`AC46`
- **체크리스트**:
  - [x] `MemberService`에 `TransactionManager`와 `MemberPasswordChangedEventPublisher`를 주입하고 `changePassword(memberId: number, currentRawPassword: string, newRawPassword: string)` 유스케이스를 구현한다 (회원 조회 `404`, 현재 원문 비밀번호 일치 검증 `400 INVALID_CURRENT_PASSWORD`, `RawPassword` 정책 검증 `400`, 동일 비밀번호 재사용 거절 `400 SAME_AS_CURRENT_PASSWORD`, 단일 트랜잭션 내 신규 해시 저장 및 `MemberPasswordChangedEvent` 발행).
  - [x] `memberSchemas.ts`에 `changePasswordRequestSchema`(Zod v4: 비어 있지 않은 현재 비밀번호, 신규 비밀번호 8–72자 검증)를 추가하고 `MemberController`와 `memberRouter`에 `PATCH /api/v1/members/me/password`(`204 No Content`, `authenticateJwt` 보호) 엔드포인트를 등록한다.
  - [x] `src/server.ts` 조합 루트에서 `PrismaTransactionManager`, `RefreshTokenRevocationEventListener`, `MemberPasswordChangedEventPublisher`를 연결한다.
  - [x] `MemberService.test.ts` 단위 테스트와 `MemberProfile.api.test.ts` 통합 테스트를 확장한다.
- **단계 검증 항목**:
  - 정상 비밀번호 변경(`204 No Content`), 구 비밀번호 로그인 실패(`401`) 및 신 비밀번호 로그인 성공(`200`), 다중 기기 리프레시 토큰 일괄 폐기 확인(`401`), 현재 비밀번호 불일치(`400 INVALID_CURRENT_PASSWORD`), 동일 비밀번호 거절(`400 SAME_AS_CURRENT_PASSWORD`), 신규 비밀번호 정책 위반(`400`), 빈 입력(`400`), 미인증(`401`), 미존재 회원(`404`), 원문·해시 비노출 및 `Set-Cookie` 미생성을 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 4: 다중 기기 회원 프로필·비밀번호 수정 전체 E2E 검증 및 마무리

- **연관 인수 조건**: `AC1`–`AC46` 전체
- **체크리스트**:
  - [x] `AuthFlow.e2e.test.ts`에 가입 → 다중 기기 로그인(기기 A·B) → 닉네임 수정 → 내 정보 조회 확인 → 비밀번호 수정 → 기기 A·B 리프레시 토큰 모두 차단(`401`) → 구 비밀번호 로그인 실패(`401`) → 신 비밀번호 로그인 성공(`200`) 전체 무세션 E2E 시나리오를 추가한다.
  - [x] 모든 응답에서 `Set-Cookie` 미생성과 비밀번호·해시·토큰 비노출을 검증한다.
  - [x] `docs/domain/03-member-profile.md`, `docs/spec/03-member-profile.md`, `docs/adr/0007-member-profile-update-and-event-revocation.md`, `docs/plan/03-member-profile.md`, `README.md`와 구현 코드 간 불일치가 없는지 대조한다.
  - [x] 구현 완료 후 커밋·PR 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - 전체 `npm run check`, `npm run test:db`, `npm run mutate` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
