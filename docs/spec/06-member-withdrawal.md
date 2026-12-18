# 기능 명세서 06 — 회원 탈퇴 (Member Withdrawal)

이 문서는 `blog-system-node`의 **회원 탈퇴(`DELETE /api/v1/members/me`)** API 계약과 검증 가능한 인수 조건(`AC77`–`AC88`)을 정의합니다.
기존 인수 조건(`AC1`–`AC76`)은 `docs/spec/01-member-auth.md`–`05-comment.md`를 그대로 계승합니다.

---

## 1. 엔드포인트 목록

| 메서드   | 경로                 | 인증 요구                     | 성공 상태 코드   | 설명                                                      |
| :------- | :------------------- | :---------------------------- | :--------------- | :-------------------------------------------------------- |
| `DELETE` | `/api/v1/members/me` | 필수 (`Bearer <accessToken>`) | `204 No Content` | 현재 비밀번호 확인 후 회원 소프트 삭제·비식별화·토큰 폐기 |

---

## 2. 요청 및 응답 계약

### 2.1 회원 탈퇴 (`DELETE /api/v1/members/me`)

- **요청 헤더**: `Authorization: Bearer <accessToken>`
- **요청 본문** (`application/json`):
  - `currentRawPassword` (string, 필수): 현재 회원의 원문 비밀번호
- **응답 (`204 No Content`)**:
  - 응답 본문 없음
  - `Set-Cookie` 헤더 미생성
- **오류 응답**:
  - `400 Bad Request` (`INVALID_INPUT` 또는 `INVALID_CURRENT_PASSWORD`): `currentRawPassword`가 누락·공백이거나 저장된 비밀번호와 불일치
  - `401 Unauthorized` (`MISSING_TOKEN`, `INVALID_TOKEN`, `EXPIRED_TOKEN`): 인증 헤더 누락·무효·만료
  - `404 Not Found` (`MEMBER_NOT_FOUND`): 회원이 존재하지 않거나 이미 탈퇴한 상태

---

## 3. 인수 조건 (Acceptance Criteria: AC77–AC88)

### 회원 탈퇴 정상·예외 경로

- **AC77**: 시스템은 인증된 활성 회원이 올바른 `currentRawPassword`로 `DELETE /api/v1/members/me`를 호출하면 회원 상태를 `WITHDRAWN`으로 변경하고 `email`, `nickname`, `passwordHash`를 `null`로 비식별화하며 `withdrawnAt`을 UTC 시각으로 기록한 뒤 HTTP `204 No Content`를 반환해야 합니다 (**MUST**).
- **AC78**: 시스템은 `DELETE /api/v1/members/me` 요청 본문에 `currentRawPassword`가 누락되었거나 빈 문자열·공백 문자열이거나 문자열 타입이 아니면 HTTP `400 Bad Request`를 반환해야 합니다 (**MUST**).
- **AC79**: 시스템은 `DELETE /api/v1/members/me` 요청의 `currentRawPassword`가 저장된 비밀번호 해시와 일치하지 않으면 회원 상태를 변경하지 않고 HTTP `400 Bad Request`(`INVALID_CURRENT_PASSWORD`)를 반환해야 합니다 (**MUST**).
- **AC80**: 시스템은 `DELETE /api/v1/members/me` 요청에 유효한 `Bearer` 액세스 토큰이 없거나 무효·만료된 토큰이 전달되면 HTTP `401 Unauthorized`를 반환해야 합니다 (**MUST**).
- **AC81**: 시스템은 이미 탈퇴한 회원 또는 존재하지 않는 회원의 식별자가 담긴 액세스 토큰으로 `DELETE /api/v1/members/me`를 호출하면 HTTP `404 Not Found`(`MEMBER_NOT_FOUND`)를 반환해야 합니다 (**MUST**).

### 탈퇴 후 토큰 폐기·차단 및 재가입

- **AC82**: 시스템은 회원 탈퇴가 완료되면 동일 트랜잭션 안에서 해당 회원이 보유한 모든 기기의 리프레시 토큰을 즉시 폐기해야 하며, 탈퇴 이후 기존 리프레시 토큰으로 `POST /api/v1/auth/refresh`를 호출하면 HTTP `401 Unauthorized`로 거절해야 합니다 (**MUST**).
- **AC83**: 시스템은 회원 탈퇴 이후 기존 이메일·비밀번호로 `POST /api/v1/auth/login`을 호출하면 HTTP `401 Unauthorized`(`INVALID_CREDENTIALS`)로 거절해야 합니다 (**MUST**).
- **AC84**: 시스템은 회원 탈퇴 이후 아직 만료되지 않은 기존 액세스 토큰으로 `GET /api/v1/members/me`, `PATCH /api/v1/members/me/nickname`, `PATCH /api/v1/members/me/password`를 호출하면 모두 HTTP `404 Not Found`(`MEMBER_NOT_FOUND`)로 거절해야 합니다 (**MUST**).
- **AC85**: 시스템은 회원 탈퇴 이후 아직 만료되지 않은 기존 액세스 토큰으로 게시글 작성·수정·삭제(`POST/PATCH/DELETE /api/v1/posts*`) 또는 댓글 작성·수정·삭제(`POST/PATCH/DELETE /api/v1/posts/:postId/comments`, `/api/v1/comments/:commentId`)를 호출하면 HTTP `404 Not Found`(`MEMBER_NOT_FOUND`)로 거절해야 합니다 (**MUST**).
- **AC86**: 시스템은 회원 탈퇴가 완료된 기존 이메일과 기존 닉네임으로 `POST /api/v1/members` 신규 가입을 요청하면 중복 오류 없이 새 회원 식별자로 HTTP `201 Created`를 반환해야 합니다 (**MUST**).

### 기존 게시글·댓글 보존 및 보안 가드레일

- **AC87**: 시스템은 회원이 탈퇴한 뒤에도 해당 회원이 기존에 작성한 게시글과 댓글을 유지해야 하며, `GET /api/v1/posts`, `GET /api/v1/posts/:postId`, `GET /api/v1/posts/:postId/comments` 응답의 `authorNickname`을 `"탈퇴한 회원"`으로 반환해야 합니다 (**MUST**).
- **AC88**: 시스템은 회원 탈퇴 API 요청에서 HTTP 세션 쿠키(`Set-Cookie`)를 생성해서는 안 되며, 애플리케이션 로그와 모든 API 응답 본문에 `currentRawPassword`와 `passwordHash`를 포함해서는 안 됩니다 (**MUST**).
