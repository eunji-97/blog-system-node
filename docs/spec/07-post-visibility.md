# 기능 명세서 07 — 게시글 공개 범위 및 내 게시글 목록 (What)

이 문서는 `blog-system-node`의 **게시글 공개 범위(`PUBLIC`/`PRIVATE`)**와 **내 게시글 목록 조회(`GET /api/v1/posts/me`)** API 계약 및 검증 가능한 인수 조건(`AC89`–`AC104`)을 정의합니다.
기존 인수 조건(`AC1`–`AC88`)은 `docs/spec/01-member-auth.md`–`06-member-withdrawal.md`를 그대로 계승하며, 게시글 응답 필드에 `visibility`가 추가됩니다.

---

## 1. API 범위 및 변경 계약

| 기능                    | HTTP 메서드 및 경로                   | 인증 요구                              | 요청 입력                                                                        | 정상 응답                                                                                                      |
| :---------------------- | :------------------------------------ | :------------------------------------- | :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| 게시글 작성 (확장)      | `POST /api/v1/posts`                  | 필수 (`Bearer <AccessToken>`)          | JSON 바디: `title`, `content`, `visibility` (선택, 기본 `PUBLIC`)                | `201 Created` (`id`, `authorId`, `authorNickname`, `title`, `content`, `visibility`, `createdAt`, `updatedAt`) |
| 공개 게시글 목록 (변경) | `GET /api/v1/posts`                   | 공개 (비회원 허용)                     | 쿼리: `page` (기본 1), `size` (기본 10)                                          | `200 OK` (`PUBLIC` 게시글만 포함, 항목별 `visibility` 포함, `content` 제외)                                    |
| 내 게시글 목록 (신규)   | `GET /api/v1/posts/me`                | 필수 (`Bearer <AccessToken>`)          | 쿼리: `page` (기본 1), `size` (기본 10), `visibility` (선택: `PUBLIC`/`PRIVATE`) | `200 OK` (`items`, `page`, `size`, `totalElements`, `totalPages`, 항목별 `visibility` 포함, `content` 제외)    |
| 게시글 단건 조회 (확장) | `GET /api/v1/posts/:postId`           | 선택적 인증 (`OptionalAuthentication`) | 경로 파라미터: `postId`                                                          | `200 OK` (`visibility` 포함 상세 JSON; `PRIVATE`는 활성 작성자 본인만 허용, 그 외 `404 POST_NOT_FOUND`)        |
| 게시글 수정 (확장)      | `PATCH /api/v1/posts/:postId`         | 필수 (`Bearer <AccessToken>`)          | 경로 `postId` + 바디 `title`, `content`, `visibility` (선택, 생략 시 기존 유지)  | `200 OK` (`visibility` 포함 갱신 상세 JSON)                                                                    |
| 댓글 목록 조회 (확장)   | `GET /api/v1/posts/:postId/comments`  | 선택적 인증 (`OptionalAuthentication`) | 경로 `postId` + 쿼리 `page`, `size`                                              | `200 OK` (`PRIVATE` 게시글은 활성 작성자 본인만 허용, 그 외 `404 POST_NOT_FOUND`)                              |
| 댓글 작성 (확장)        | `POST /api/v1/posts/:postId/comments` | 필수 (`Bearer <AccessToken>`)          | 경로 `postId` + 바디 `content`                                                   | `201 Created` (`PRIVATE` 게시글은 활성 작성자 본인만 허용, 타인은 `404 POST_NOT_FOUND`)                        |

- 모든 게시글 상세 응답과 목록 응답의 각 항목은 `visibility`(`"PUBLIC"` 또는 `"PRIVATE"`)를 포함해야 합니다 (**MUST**).
- `GET /api/v1/posts/me` 응답의 각 항목은 `id`, `authorId`, `authorNickname`, `title`, `visibility`, `createdAt`, `updatedAt`을 포함해야 하며 본문(`content`)을 포함하지 않습니다 (**MUST**).
- 모든 시각 필드(`createdAt`, `updatedAt`)는 ISO-8601 UTC 문자열로 직렬화해야 합니다 (**MUST**).

---

## 2. 검증 가능한 인수 조건 (AC89–AC104)

### 2.1 게시글 작성 및 수정의 공개 범위 처리

- **AC89**: 시스템은 `POST /api/v1/posts` 요청 본문에서 `visibility`가 생략되면 공개 범위를 `PUBLIC`으로 저장하고 HTTP `201 Created` 응답 본문에 `visibility: "PUBLIC"`을 반환해야 합니다 (**MUST**).
- **AC90**: 시스템은 `POST /api/v1/posts` 요청 본문에 `visibility: "PRIVATE"`가 전달되면 비공개 게시글로 저장하고 HTTP `201 Created` 응답 본문에 `visibility: "PRIVATE"`를 반환해야 합니다 (**MUST**).
- **AC91**: 시스템은 `POST /api/v1/posts` 또는 `PATCH /api/v1/posts/:postId` 요청 본문에 `PUBLIC`과 `PRIVATE` 이외의 `visibility` 값(예: `"SECRET"`, 빈 문자열, 숫자)이 전달되면 HTTP `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC92**: 시스템은 `PATCH /api/v1/posts/:postId` 요청 본문에서 `visibility`가 생략되면 기존 게시글의 공개 범위를 변경하지 않고 유지해야 하며, 유효한 `visibility` 값이 전달되면 해당 공개 범위로 변경하고 `updatedAt`을 갱신하여 HTTP `200 OK`로 반환해야 합니다 (**MUST**).

### 2.2 공개 게시글 목록 및 내 게시글 목록 조회

- **AC93**: 시스템은 `GET /api/v1/posts` 공개 게시글 목록 조회 요청을 수신하면 공개 범위가 `PUBLIC`인 게시글만 최신순(`createdAt DESC, id DESC`)으로 반환해야 하며, `PRIVATE` 게시글은 작성자 본인이 요청하더라도 제외하고 `totalElements`와 `totalPages` 집계에서도 제외해야 합니다 (**MUST**).
- **AC94**: 시스템은 유효한 Bearer 액세스 토큰으로 `GET /api/v1/posts/me` 요청을 수신하고 `visibility` 쿼리가 생략되면 해당 활성 회원이 작성한 `PUBLIC`과 `PRIVATE` 게시글을 모두 최신순(`createdAt DESC, id DESC`)으로 페이징하여 HTTP `200 OK`로 반환해야 하며, 타인의 게시글은 포함해서는 안 됩니다 (**MUST**).
- **AC95**: 시스템은 `GET /api/v1/posts/me` 요청에 `visibility=PUBLIC` 또는 `visibility=PRIVATE` 쿼리가 전달되면 해당 활성 회원이 작성한 게시글 중 지정된 공개 범위에 해당하는 게시글만 필터링하여 HTTP `200 OK`로 반환해야 합니다 (**MUST**).
- **AC96**: 시스템은 `GET /api/v1/posts/me` 요청의 `page`가 1 미만이거나 정수가 아니거나, `size`가 1 미만 또는 50 초과이거나 정수가 아니거나, `visibility`가 `PUBLIC`/`PRIVATE` 이외의 값(빈 문자열·중복 배열 포함)이면 HTTP `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC97**: 시스템은 `GET /api/v1/posts/me` 요청에 유효한 Bearer 액세스 토큰이 없거나 무효·만료된 토큰이 전달되면 HTTP `401 Unauthorized`로 거절해야 하며, 탈퇴하였거나 존재하지 않는 회원의 토큰이면 HTTP `404 Not Found`(`MEMBER_NOT_FOUND`)로 거절해야 합니다 (**MUST**).

### 2.3 비공개 게시글 단건 조회 및 댓글 접근 제어

- **AC98**: 시스템은 `PRIVATE` 게시글에 대해 작성자 본인(활성 회원)의 유효한 Bearer 액세스 토큰으로 `GET /api/v1/posts/:postId`를 호출하면 HTTP `200 OK`와 해당 게시글의 상세 JSON(`visibility: "PRIVATE"`)을 반환해야 합니다 (**MUST**).
- **AC99**: 시스템은 `PRIVATE` 게시글에 대해 비회원 또는 작성자가 아닌 타인 인증 회원이 `GET /api/v1/posts/:postId`를 호출하면 존재 여부를 은닉하기 위해 HTTP `404 Not Found`와 `POST_NOT_FOUND` 표준 오류 JSON으로 거절해야 합니다 (**MUST**).
- **AC100**: 시스템은 `PRIVATE` 게시글의 작성자가 탈퇴한 뒤 잔여 액세스 토큰으로 `GET /api/v1/posts/:postId` 또는 `GET /api/v1/posts/:postId/comments`를 호출하면 HTTP `404 Not Found`(`POST_NOT_FOUND`)로 거절해야 합니다 (**MUST**).
- **AC101**: 시스템은 `PRIVATE` 게시글에 대해 작성자 본인(활성 회원)이 `GET /api/v1/posts/:postId/comments` 또는 `POST /api/v1/posts/:postId/comments`를 호출하면 각각 HTTP `200 OK`와 HTTP `201 Created`로 정상 처리해야 합니다 (**MUST**).
- **AC102**: 시스템은 `PRIVATE` 게시글에 대해 비회원 또는 작성자가 아닌 타인 인증 회원이 `GET /api/v1/posts/:postId/comments`를 호출하거나 타인 인증 회원이 `POST /api/v1/posts/:postId/comments`를 호출하면 HTTP `404 Not Found`와 `POST_NOT_FOUND` 표준 오류 JSON으로 거절해야 합니다 (**MUST**).

### 2.4 선택적 인증 엄격 검증 및 공통 보안 가드레일

- **AC103**: 시스템은 `GET /api/v1/posts/:postId` 또는 `GET /api/v1/posts/:postId/comments` 요청에 `Authorization` 헤더가 존재하지만 `Bearer ` 형식이 잘못되었거나 서명이 무효하거나 만료된 토큰이 전달되면 대상 게시글의 공개 여부와 관계없이 HTTP `401 Unauthorized`로 거절해야 합니다 (**MUST**).
- **AC104**: 시스템은 `GET /api/v1/posts/me`와 모든 공개 범위 확장 API 요청에서 HTTP 세션 쿠키(`Set-Cookie`)를 생성해서는 안 되며, 응답 본문과 애플리케이션 로그에 작성자의 `email`, `rawPassword`, `passwordHash`를 포함해서는 안 됩니다 (**MUST NOT**).
