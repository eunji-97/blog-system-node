# 명세 문서 03 — 회원 닉네임 수정 및 비밀번호 수정 (What)

이 문서는 `blog-system-node`에서 인증된 회원의 **닉네임 수정**과 **비밀번호 수정** API 범위와 검증 가능한 인수 조건(`AC34`–`AC46`)을 정의합니다.
모든 용어는 `docs/domain/01-member.md`, `docs/domain/02-refresh-token.md`, `docs/domain/03-member-profile.md`의 보편 언어를 따릅니다.

---

## 1. API 범위

| 기능          | HTTP 메서드 및 경로                 | 인증 필요 여부                               | 요청 바디                              | 정상 응답                            |
| :------------ | :---------------------------------- | :------------------------------------------- | :------------------------------------- | :----------------------------------- |
| 닉네임 수정   | `PATCH /api/v1/members/me/nickname` | 필수 (`Authorization: Bearer <AccessToken>`) | `nickname`                             | `200 OK` (`id`, `email`, `nickname`) |
| 비밀번호 수정 | `PATCH /api/v1/members/me/password` | 필수 (`Authorization: Bearer <AccessToken>`) | `currentRawPassword`, `newRawPassword` | `204 No Content`                     |

---

## 2. 검증 가능한 인수 조건 (AC34–AC46)

### 2.1 닉네임 수정 (`PATCH /api/v1/members/me/nickname`)

- **AC34**: 시스템은 유효한 Bearer 액세스 토큰과 정책(`R10`, `R11`)을 충족하는 신규 닉네임으로 수정 요청을 수신하면 회원의 닉네임을 데이터베이스에 갱신하고 HTTP 상태 코드 `200 OK`와 갱신된 `id`, `email`, `nickname`을 JSON으로 반환해야 합니다 (**MUST**).
- **AC35**: 시스템은 회원이 현재 사용 중인 본인 닉네임과 동일한 값으로 수정 요청을 수신하면 중복 오류를 발생시키지 않고 HTTP 상태 코드 `200 OK`와 현재 `id`, `email`, `nickname`을 멱등하게 반환해야 합니다 (**MUST**).
- **AC36**: 시스템은 다른 회원이 이미 사용 중인 닉네임으로 수정 요청을 수신하면 HTTP 상태 코드 `409 Conflict`와 `DUPLICATE_NICKNAME` 표준 오류 JSON으로 요청을 거절해야 합니다 (**MUST**).
- **AC37**: 시스템은 닉네임이 비어 있거나 완성형 한글(`가`-`힣`)과 숫자(`0`-`9`) 이외의 문자를 포함하거나 길이가 2자 미만 또는 20자 초과인 수정 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 요청을 거절해야 합니다 (**MUST**).
- **AC38**: 시스템은 `Authorization` 헤더가 누락되었거나 유효하지 않거나 만료된 토큰으로 닉네임 수정 요청을 수신하면 HTTP 상태 코드 `401 Unauthorized`로 거절해야 하며, 인증된 회원이 데이터베이스에 존재하지 않으면 HTTP 상태 코드 `404 Not Found`로 거절해야 합니다 (**MUST**).

### 2.2 비밀번호 수정 (`PATCH /api/v1/members/me/password`)

- **AC39**: 시스템은 유효한 Bearer 액세스 토큰, 현재 저장된 `PasswordHash`와 일치하는 `currentRawPassword`, 정책(`R5`, `R6`)을 충족하고 현재 비밀번호와 다른 `newRawPassword`로 수정 요청을 수신하면 회원의 `PasswordHash`를 갱신하고 HTTP 상태 코드 `204 No Content`를 반환해야 합니다 (**MUST**).
- **AC40**: 시스템은 비밀번호 수정이 완료되면 해당 회원이 보유한 모든 토큰 패밀리(다중 기기 포함)의 활성 리프레시 토큰을 동일 트랜잭션 안에서 일괄 폐기해야 하며, 이후 기존 리프레시 토큰으로 재발급을 요청하면 HTTP 상태 코드 `401 Unauthorized`로 거절해야 합니다 (**MUST**).
- **AC41**: 시스템은 `currentRawPassword`가 현재 저장된 `PasswordHash`와 일치하지 않는 수정 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`와 `INVALID_CURRENT_PASSWORD` 표준 오류 JSON으로 거절해야 하며, 회원의 비밀번호와 리프레시 토큰을 변경해서는 안 됩니다 (**MUST**).
- **AC42**: 시스템은 `newRawPassword`가 현재 저장된 `PasswordHash`와 동일한 수정 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`와 `SAME_AS_CURRENT_PASSWORD` 표준 오류 JSON으로 거절해야 하며, 회원의 비밀번호와 리프레시 토큰을 변경해서는 안 됩니다 (**MUST**).
- **AC43**: 시스템은 `newRawPassword`가 길이 제한(8자 이상 72자 이하) 또는 문자 조합 제한(영문 대문자·영문 소문자·숫자·특수문자 각 최소 1자 포함)을 위반한 수정 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC44**: 시스템은 `currentRawPassword` 또는 `newRawPassword`가 비어 있는 수정 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC45**: 시스템은 `Authorization` 헤더가 누락되었거나 유효하지 않거나 만료된 토큰으로 비밀번호 수정 요청을 수신하면 HTTP 상태 코드 `401 Unauthorized`로 거절해야 하며, 인증된 회원이 데이터베이스에 존재하지 않으면 HTTP 상태 코드 `404 Not Found`로 거절해야 합니다 (**MUST**).

### 2.3 공통 보안 및 무상태 규칙

- **AC46**: 시스템은 닉네임 수정과 비밀번호 수정 요청을 처리하는 동안 HTTP 세션 쿠키(`Set-Cookie`)를 생성해서는 안 되며, 응답 본문과 애플리케이션 로그·`toString()`·`toJSON()` 출력에 `currentRawPassword`, `newRawPassword`, `PasswordHash`를 포함해서는 안 됩니다 (**MUST NOT**).
