# 도메인 문서 02 — 리프레시 토큰 (RefreshToken)

이 문서는 `blog-system-node` 인증 도메인에서 **리프레시 토큰(RefreshToken)** 확장을 위해 사용하는 보편 언어, 금지어, 비즈니스 불변식(`R13`–`R20`), 그리고 각 규칙을 강제하는 위치를 정의합니다.
기존 회원 도메인 용어(`Member`, `AccessToken`)는 `docs/domain/01-member.md`를 그대로 계승합니다.

---

## 1. 보편 언어 (Ubiquitous Language) 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글)   | 표준 용어 (영문 식별자) | 정의                                                                                                       | 금지어                                                  |
| :----------------- | :---------------------- | :--------------------------------------------------------------------------------------------------------- | :------------------------------------------------------ |
| 리프레시 토큰      | `RefreshToken`          | 만료된 액세스 토큰을 재발급받기 위해 서버가 발급하는 고엔트로피 불투명 문자열                              | 갱신키, 재발급키, 세션토큰 (`SessionToken`, `RenewKey`) |
| 리프레시 토큰 해시 | `RefreshTokenHash`      | 원문 리프레시 토큰을 SHA-256으로 단방향 해시한 64자 소문자 16진수 문자열                                   | 암호화토큰, 인코딩토큰 (`EncryptedToken`)               |
| 토큰 패밀리        | `TokenFamily`           | 최초 로그인 1회로부터 토큰 회전으로 파생된 리프레시 토큰 연쇄를 묶는 불변 UUID 문자열                      | 토큰그룹, 세션묶음 (`SessionGroup`, `TokenChain`)       |
| 토큰 회전          | `TokenRotation`         | 재발급 요청 시 기존 리프레시 토큰을 즉시 폐기하고 동일 토큰 패밀리의 신규 리프레시 토큰을 발급하는 절차    | 토큰교체, 토큰갱신 (`TokenSwap`)                        |
| 재사용 탐지        | `ReuseDetection`        | 이미 폐기된 리프레시 토큰이 재발급에 다시 제출될 때 동일 토큰 패밀리의 모든 토큰을 일괄 폐기하는 보안 절차 | 중복차단 (`DuplicateBlock`)                             |

---

## 2. 비즈니스 불변식 (규칙 R13–R20)

### 토큰 생성 및 저장 (`RefreshToken` / `RefreshTokenHash`)

- **R13 (리프레시 토큰 엔트로피)**: 시스템은 원문 리프레시 토큰을 암호학적으로 안전한 난수 생성기(`node:crypto` `randomBytes`)로 32바이트(256비트) 이상 생성하여 URL-safe Base64(패딩 제외) 문자열로 인코딩해야 합니다 (**MUST**).
- **R14 (원문 리프레시 토큰 저장 금지)**: 시스템은 원문 리프레시 토큰을 데이터베이스에 절대 저장해서는 안 됩니다 (**MUST NOT**).
- **R15 (리프레시 토큰 해시 저장 및 고유성)**: 시스템은 원문 리프레시 토큰을 SHA-256으로 변환한 64자 소문자 16진수 `RefreshTokenHash`만 데이터베이스에 저장하고, `token_hash` 컬럼의 고유성(`UNIQUE`)을 강제해야 합니다 (**MUST**).
- **R16 (리프레시 토큰 만료 시각)**: 시스템은 모든 리프레시 토큰에 생성 시각 이후의 만료 시각(`expiresAt`)을 필수로 부여해야 하며 기본 만료 시간은 14일(1,209,600초)로 설정해야 합니다 (**MUST**).

### 회전, 재사용 탐지 및 비노출 (`TokenFamily` / `TokenRotation` / `ReuseDetection`)

- **R17 (토큰 패밀리 불변성)**: 시스템은 최초 로그인 시 신규 UUID `TokenFamily`를 생성하고, 토큰 회전으로 발급되는 후속 리프레시 토큰에 동일한 `TokenFamily`를 계승해야 합니다 (**MUST**).
- **R18 (단일 사용 및 회전 폐기)**: 시스템은 유효한 리프레시 토큰으로 재발급을 수행할 때 기존 리프레시 토큰을 즉시 폐기(`revoked = true`)하고, 신규 액세스 토큰과 신규 리프레시 토큰을 함께 발급해야 합니다 (**MUST**).
- **R19 (폐기 토큰 재사용 탐지 및 패밀리 전체 폐기)**: 시스템은 이미 폐기된 리프레시 토큰으로 재발급 요청을 수신하면 탈취 시도로 판단하여 동일 `TokenFamily`에 속한 모든 리프레시 토큰을 즉시 폐기하고 요청을 거절해야 합니다 (**MUST**).
- **R20 (로그 및 오류 응답 비노출)**: 시스템은 애플리케이션 로그, `toString()`·`toJSON()` 출력, 오류 응답 본문에 원문 리프레시 토큰 또는 `RefreshTokenHash`를 포함해서는 안 됩니다 (**MUST NOT**).

---

## 3. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                                          | 1차 강제 위치 (도메인 / 앱)                                                               | 2차 강제 위치 (경계 / DB)                                  | 검증 테스트 위치                                                                     |
| :------ | :-------------------------------------------- | :---------------------------------------------------------------------------------------- | :--------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| **R13** | `randomBytes(32)` URL-safe Base64 발급        | `CryptoRefreshTokenGenerator` (32바이트 `base64url`, 43자)                                | 길이·문자셋·고유성 단위 테스트                             | `CryptoRefreshTokenGenerator.test.ts`                                                |
| **R14** | 원문 리프레시 토큰 DB 저장 금지               | `RefreshToken` 도메인 엔티티에 원문 필드 미보유, `RefreshTokenHash`만 수신                | Prisma `refresh_tokens` 테이블에 `token_hash` 컬럼만 정의  | `RefreshToken.test.ts`, `PrismaRefreshTokenRepository.db.test.ts`                    |
| **R15** | 64자 소문자 16진수 SHA-256 해시 및 고유성     | `RefreshTokenHash.create()` (`^[0-9a-f]{64}$`)                                            | Prisma `refresh_tokens.token_hash` `VARCHAR(64)` `@unique` | `RefreshTokenHash.test.ts`, `PrismaRefreshTokenRepository.db.test.ts`                |
| **R16** | 만료 시각 필수 및 기본 1,209,600초(14일)      | `RefreshToken` 생성 검증(`expiresAt > issuedAt`) 및 `JwtConfig` 양수 검증                 | DB `expires_at` `NOT NULL`, `AuthService` 만료 판정        | `RefreshToken.test.ts`, `JwtConfig.test.ts`, `AuthService.test.ts`                   |
| **R17** | 최초 로그인 신규 `TokenFamily`, 회전 시 계승  | `RefreshToken.issue()`(신규 UUID) 및 `RefreshToken.rotate()`(동일 패밀리 유지)            | DB `token_family` `VARCHAR(36)` `NOT NULL`, 인덱스         | `RefreshToken.test.ts`, `AuthService.test.ts`, `AuthTokenLifecycle.api.test.ts`      |
| **R18** | 재발급 시 기존 토큰 즉시 폐기 후 신규 발급    | `AuthService.refresh()`에서 원자적 회전(`rotate`) 호출                                    | DB `revoked` `NOT NULL` 갱신 및 신규 레코드 저장           | `AuthService.test.ts`, `AuthTokenLifecycle.api.test.ts`                              |
| **R19** | 폐기 토큰 재사용 시 패밀리 전체 폐기 후 `401` | `AuthService.refresh()`에서 `revokeAllByTokenFamily()` 커밋 완료 후 `AuthException` throw | DB 패밀리 일괄 업데이트 영속 반영 보장                     | `AuthService.test.ts`, `AuthTokenLifecycle.api.test.ts`, `AuthFlow.e2e.test.ts`      |
| **R20** | 로그·`toString()`·`toJSON()`·오류 응답 비노출 | `RefreshTokenHash`·`RefreshToken` 마스킹 및 Pino `redact` 경로 등록                       | 통합 테스트 응답 본문·직렬화 비포함 검증                   | `RefreshTokenHash.test.ts`, `RefreshToken.test.ts`, `AuthTokenLifecycle.api.test.ts` |
