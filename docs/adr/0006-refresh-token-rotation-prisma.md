# ADR-0006: Prisma 기반 리프레시 토큰 해시 저장, 토큰 회전 및 재사용 탐지 채택

- **상태**: 채택됨 (Accepted — `ADR-0001` 향후 확장 조항 계승)
- **날짜**: 2026-12-17

## 1. 배경

`ADR-0001`에 따라 1차 MVP에서는 만료 시간 1,800초(30분)의 Stateless 액세스 토큰 단독 인증을 구현하고 전체 E2E 및 MySQL 8.4 검증을 완료했습니다.
회원이 30분마다 다시 비밀번호를 입력하지 않고 인증을 안전하게 연장하면서도, 로그아웃 또는 토큰 탈취 시 서버 측에서 즉시 무효화할 수 있는 리프레시 토큰 전략을 결정해야 합니다.

## 2. 채택한 대안

- 시스템은 기존 Prisma + MySQL `8.4` 영속 계층에 `refresh_tokens` 테이블을 추가하고, 도메인 저장소 포트(`RefreshTokenRepository`) 뒤에 `PrismaRefreshTokenRepository`와 테스트용 `InMemoryRefreshTokenRepository`를 분리해야 합니다 (**MUST**).
- 시스템은 원문 리프레시 토큰을 Node.js `node:crypto`의 `randomBytes(32).toString('base64url')`로 생성하고, 데이터베이스에는 SHA-256 단방향 해시(`RefreshTokenHash`, 64자 소문자 16진수)만 저장해야 합니다 (**MUST**).
- 시스템은 재발급(`POST /api/v1/auth/refresh`) 시 기존 리프레시 토큰 폐기와 동일 `TokenFamily`(UUID) 신규 토큰 저장을 원자적으로 수행하는 토큰 회전(`TokenRotation`)을 적용해야 합니다 (**MUST**).
- 시스템은 이미 폐기된 리프레시 토큰이 재발급에 재사용될 때 동일 `TokenFamily`에 속한 모든 토큰을 즉시 일괄 폐기하여 커밋한 뒤 `401 Unauthorized`(`REUSED_REFRESH_TOKEN`)를 반환하는 재사용 탐지(`ReuseDetection`)를 적용해야 합니다 (**MUST**).
- 시스템은 리프레시 토큰을 JSON 요청·응답 바디(`refreshToken`, `refreshTokenExpiresInSeconds`)로 전달하고 기본 만료 시간을 14일(1,209,600초)로 설정해야 합니다 (**MUST**).
- 시스템은 액세스 토큰이 만료된 상태에서도 재발급과 로그아웃을 수행할 수 있도록 `POST /api/v1/auth/refresh`와 `POST /api/v1/auth/logout`을 공개 경로로 허용하고, HTTP 세션 쿠키는 계속 생성하지 않아야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **서버 저장소 없는 서명 JWT 리프레시 토큰**
   - 탈락 사유: 로그아웃 시 즉각적인 무효화와 탈취 토큰 재사용 탐지가 불가능하여 14일 만료 기간 동안 보안 노출 위험이 크다.
2. **Redis 외부 저장소 즉시 도입**
   - 탈락 사유: 현재 프로젝트는 단일 Docker MySQL `8.4` + Prisma 영속 계층으로 구성되어 있으므로 Redis 컨테이너·클라이언트 구성을 추가하면 현재 단계의 운영 및 테스트 복잡도가 불필요하게 커진다.
3. **HttpOnly 쿠키 기반 리프레시 토큰 전달**
   - 탈락 사유: REST API 테스트 클라이언트, 모바일 앱, 별도 프론트엔드 도메인 환경에서 CORS·`SameSite`·CSRF 보호 구성을 추가로 요구한다. 추후 웹 프론트엔드 BFF가 확정되면 별도 ADR로 확장할 수 있다 (**MAY**).
4. **BCrypt로 리프레시 토큰 해시 저장**
   - 탈락 사유: BCrypt는 매 해시마다 랜덤 솔트를 생성하므로 `WHERE token_hash = ?` O(1) `UNIQUE` 인덱스 단건 조회가 불가능하다. 256비트 고엔트로피 난수는 사전 공격이 원천 불가능하므로 결정적 SHA-256 해시가 보안성과 조회 성능 모두에 적합하다.

## 4. 결정 근거 및 트레이드오프

- `RefreshTokenRepository` 포트에 `rotate(revokedToken, newToken)` 원자적 연산(`prisma.$transaction`)을 두고 재사용 탐지의 `revokeAllByTokenFamily(tokenFamily)`는 예외를 던지기 전에 독립 완료(커밋)되도록 분리하면, JPA의 `noRollbackFor`와 동일한 커밋 보장을 Prisma에서 명시적이고 안전하게 달성한다.
- 일반 보호 API(`GET /api/v1/members/me` 등)는 여전히 DB 조회 없이 Stateless JWT 액세스 토큰만으로 인증하므로 매 요청의 DB 부하가 늘어나지 않는다.
- 트레이드오프:
  - 로그아웃 시점에 이미 발급된 액세스 토큰은 최대 1,800초(잔여 만료 시간) 동안 유효할 수 있으며, 리프레시 토큰을 통한 추가 연장이 즉시 차단된다.
  - 만료·폐기된 `refresh_tokens` 레코드가 누적되므로 추후 배치 정리 작업 또는 TTL 저장소(Redis) 전환을 별도 ADR로 도입할 수 있다 (**MAY**).
