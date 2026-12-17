# 명세 문서 02 — 리프레시 토큰 재발급 및 로그아웃 (What)

이 문서는 `blog-system-node` 인증 도메인에 리프레시 토큰(`RefreshToken`) 발급, 토큰 회전(`TokenRotation`), 재사용 탐지(`ReuseDetection`), 로그아웃을 추가하기 위한 API 범위와 검증 가능한 인수 조건(`AC22`–`AC33`)을 정의합니다.
모든 용어는 `docs/domain/01-member.md`와 `docs/domain/02-refresh-token.md`의 보편 언어를 따릅니다.

---

## 1. API 범위

| 기능                        | HTTP 메서드 및 경로         | 인증 필요 여부     | 요청 바디              | 정상 응답                                                                                                 |
| :-------------------------- | :-------------------------- | :----------------- | :--------------------- | :-------------------------------------------------------------------------------------------------------- |
| 회원 로그인 (확장)          | `POST /api/v1/auth/login`   | 불필요 (공개 경로) | `email`, `rawPassword` | `200 OK` (`accessToken`, `tokenType`, `expiresInSeconds`, `refreshToken`, `refreshTokenExpiresInSeconds`) |
| 액세스 토큰 재발급          | `POST /api/v1/auth/refresh` | 불필요 (공개 경로) | `refreshToken`         | `200 OK` (`accessToken`, `tokenType`, `expiresInSeconds`, `refreshToken`, `refreshTokenExpiresInSeconds`) |
| 로그아웃 (토큰 패밀리 폐기) | `POST /api/v1/auth/logout`  | 불필요 (공개 경로) | `refreshToken`         | `204 No Content`                                                                                          |

---

## 2. 검증 가능한 인수 조건 (AC22–AC33)

### 2.1 회원 로그인 확장 (`POST /api/v1/auth/login`)

- **AC22**: 시스템은 정상 로그인 요청을 수신하면 HTTP 상태 코드 `200 OK`와 `accessToken`, `tokenType`(`Bearer`), `expiresInSeconds`(기본 1,800초), `refreshToken`, `refreshTokenExpiresInSeconds`(기본 1,209,600초)를 JSON으로 반환해야 합니다 (**MUST**).
- **AC23**: 시스템은 로그인 완료 후 데이터베이스 `refresh_tokens` 테이블에 원문 리프레시 토큰이 아닌 64자 소문자 16진수 SHA-256 `RefreshTokenHash`와 신규 UUID `TokenFamily`를 저장해야 합니다 (**MUST**).

### 2.2 액세스 토큰 재발급 및 회전 (`POST /api/v1/auth/refresh`)

- **AC24**: 시스템은 만료되지 않고 폐기되지 않은 유효한 `refreshToken`으로 재발급 요청을 수신하면 HTTP 상태 코드 `200 OK`와 신규 `accessToken`, `tokenType`(`Bearer`), `expiresInSeconds`(기본 1,800초), 회전된 신규 `refreshToken`, `refreshTokenExpiresInSeconds`(기본 1,209,600초)를 JSON으로 반환해야 합니다 (**MUST**).
- **AC25**: 시스템은 재발급 완료 시 제출된 기존 리프레시 토큰을 즉시 폐기(`revoked = true`)하고, 신규 리프레시 토큰에 기존 토큰과 동일한 `TokenFamily`를 부여하여 저장해야 합니다 (**MUST**).
- **AC26**: 시스템은 이미 폐기된 `refreshToken`으로 재발급 요청을 수신하면 동일 `TokenFamily`에 속한 모든 리프레시 토큰을 즉시 폐기하고 HTTP 상태 코드 `401 Unauthorized`와 표준 오류 JSON을 반환해야 합니다 (**MUST**).
- **AC27**: 시스템은 재사용 탐지(`AC26`)로 패밀리 전체가 폐기된 뒤 정상 회전으로 발급받았던 최신 `refreshToken`으로 재발급을 요청해도 HTTP 상태 코드 `401 Unauthorized`로 요청을 거절해야 합니다 (**MUST**).
- **AC28**: 시스템은 만료 시각(`expiresAt`)이 지난 `refreshToken`으로 재발급 요청을 수신하면 HTTP 상태 코드 `401 Unauthorized`로 요청을 거절해야 합니다 (**MUST**).
- **AC29**: 시스템은 데이터베이스에 존재하지 않는 `refreshToken`으로 재발급 요청을 수신하면 HTTP 상태 코드 `401 Unauthorized`로 요청을 거절해야 합니다 (**MUST**).

### 2.3 로그아웃 (`POST /api/v1/auth/logout`)

- **AC30**: 시스템은 유효한 `refreshToken`으로 로그아웃 요청을 수신하면 해당 `TokenFamily`에 속한 모든 리프레시 토큰을 즉시 폐기하고 HTTP 상태 코드 `204 No Content`를 반환해야 하며, 이후 해당 리프레시 토큰으로 재발급을 요청하면 HTTP `401 Unauthorized`로 거절해야 합니다 (**MUST**).
- **AC31**: 시스템은 이미 폐기된 `refreshToken`으로 로그아웃 요청을 수신하면 해당 `TokenFamily`의 폐기 상태를 유지하고 HTTP 상태 코드 `204 No Content`를 멱등하게 반환해야 합니다 (**MUST**).
- **AC32**: 시스템은 데이터베이스에 존재하지 않는 `refreshToken`으로 로그아웃 요청을 수신하면 HTTP 상태 코드 `401 Unauthorized`로 거절해야 하며, 재발급 또는 로그아웃 요청에서 `refreshToken` 필드가 비어 있으면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).

### 2.4 공통 보안 및 무상태 규칙

- **AC33**: 시스템은 로그인, 재발급, 로그아웃 요청을 처리하는 동안 HTTP 세션 쿠키(`Set-Cookie`)를 생성해서는 안 되며, 오류 응답 본문과 `toString()`·`toJSON()` 로그에 원문 리프레시 토큰 또는 `RefreshTokenHash`를 포함해서는 안 됩니다 (**MUST NOT**).
