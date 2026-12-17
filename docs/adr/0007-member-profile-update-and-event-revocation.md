# ADR-0007: 회원 프로필 수정 엔드포인트 분리 및 이벤트·트랜잭션 기반 리프레시 토큰 일괄 폐기

- **상태**: 채택됨 (Accepted)
- **날짜**: 2026-12-17

## 1. 배경

회원 도메인에 닉네임 수정과 비밀번호 수정 기능을 추가해야 합니다.
비밀번호 수정은 현재 비밀번호 검증과 전 기기 리프레시 토큰 일괄 폐기라는 보안 요구사항을 동반하며, 동시에 `ADR-0004`의 `dependency-cruiser` 경계 규칙(`no-circular`, `domain-no-outer-layers`)을 위반하지 않으면서 Prisma + MySQL `8.4` 환경에서 두 슬라이스 간 트랜잭션 원자성을 보장해야 합니다.

## 2. 채택한 대안

- 시스템은 닉네임 수정(`PATCH /api/v1/members/me/nickname`)과 비밀번호 수정(`PATCH /api/v1/members/me/password`)을 별도 엔드포인트로 분리해야 합니다 (**MUST**).
- 시스템은 비밀번호 수정 시 `currentRawPassword`가 저장된 `PasswordHash`와 일치하지 않으면 HTTP `400 Bad Request`(`INVALID_CURRENT_PASSWORD`)를 반환해야 합니다 (**MUST**).
- 시스템은 비밀번호 수정 시 `newRawPassword`가 현재 비밀번호와 동일하면 HTTP `400 Bad Request`(`SAME_AS_CURRENT_PASSWORD`)를 반환해야 합니다 (**MUST**).
- 시스템은 `src/member/application/`에 `MemberPasswordChangedEvent`와 `MemberPasswordChangedEventPublisher` 포트를 정의하고, `src/auth/application/`의 `RefreshTokenRevocationEventListener`가 이벤트를 수신하여 `RefreshTokenRepository.revokeAllByMemberId(memberId)`를 실행하도록 조합 루트(`src/server.ts`)에서 연결해야 합니다 (**MUST**).
- 시스템은 `src/common/application/TransactionManager` 포트 뒤에 `AsyncLocalStorage` 기반 `PrismaTransactionManager`와 테스트용 `NoopTransactionManager`를 분리하여, 비밀번호 해시 갱신과 리프레시 토큰 일괄 폐기가 단일 `prisma.$transaction` 안에서 원자적으로 커밋 또는 롤백되도록 보장해야 합니다 (**MUST**).
- 시스템은 닉네임 수정 시 회원의 현재 닉네임과 동일한 값이 제출되면 DB 중복 조회와 변경 없이 HTTP `200 OK`를 멱등하게 반환해야 합니다 (**MUST**).
- 시스템은 Pino 로거 `redact` 경로에 `currentRawPassword`, `*.currentRawPassword`, `newRawPassword`, `*.newRawPassword`를 추가해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **`PATCH /api/v1/members/me` 단일 엔드포인트 통합**
   - 탈락 사유: 일반 프로필 변경(닉네임, `200 OK`)과 보안 민감 변경(비밀번호 + 전 기기 토큰 폐기, `204 No Content`)의 검증 규칙, 응답 형태, 감사 추적 성격이 달라 단일 스키마로 묶으면 조건 분기가 복잡해진다.
2. **`MemberService`에서 `RefreshTokenRepository` 직접 주입**
   - 탈락 사유: `auth` 슬라이스가 이미 `member` 슬라이스에 의존하고 있으므로 `member`가 `auth`의 리프레시 토큰 저장소를 직접 참조하면 슬라이스 간 양방향 결합이 생겨 경계가 흐려지고 순환 의존 위험이 커진다.
3. **현재 비밀번호 불일치 시 HTTP `401 Unauthorized` 반환**
   - 탈락 사유: 인증된 엔드포인트에서 `401 Unauthorized`는 액세스 토큰 만료·무효를 의미하므로, 프론트엔드 인증 인터셉터가 잘못된 현재 비밀번호 입력을 토큰 만료로 오인하여 불필요한 토큰 재발급이나 강제 로그아웃을 유발할 수 있다.
4. **비동기 이벤트(`EventEmitter` fire-and-forget)로 리프레시 토큰 폐기**
   - 탈락 사유: 비밀번호 변경 커밋 후 비동기 리스너가 실패하면 탈취된 리프레시 토큰이 활성 상태로 남을 위험이 있다. `TransactionManager` 안에서 동기적으로 `await` 발행하면 비밀번호 갱신과 전 기기 토큰 폐기가 원자적으로 커밋된다.

## 4. 결정 근거 및 트레이드오프

- `MemberPasswordChangedEvent`와 발행 포트를 `member/application`에 두고 `auth/application`의 리스너가 구독하면 `auth → member` 단방향 의존을 유지하면서 결합도를 낮춘다.
- Node.js 표준 `node:async_hooks`의 `AsyncLocalStorage`로 현재 활성 `Prisma.TransactionClient`를 전파하면, Spring의 `ThreadLocal` 기반 `@Transactional`과 동일하게 저장소 메서드 시그니처를 오염시키지 않으면서 다중 저장소 간 단일 트랜잭션을 보장한다.
- 인메모리 테스트에서는 `NoopTransactionManager`를 사용하므로 외부 데이터베이스 없이 `npm run check`와 `npm run mutate`가 빠르게 동작한다.
- 트레이드오프: 향후 `member`와 `auth`가 별도 마이크로서비스로 분리되면 동기 인프로세스 이벤트 대신 Transactional Outbox 패턴으로 전환해야 합니다 (**MAY**).
