# 명세 문서 04 — 게시글 CRUD 및 작성자 인가 (What)

이 문서는 `blog-system-node`의 **게시글 작성 · 단건 조회 · 목록 페이징 조회 · 수정 · 삭제** API 범위와 검증 가능한 인수 조건(`AC47`–`AC62`)을 정의합니다.
모든 용어는 `docs/domain/01-member.md`–`04-post.md`의 보편 언어를 따릅니다.

---

## 1. API 범위

| 기능             | HTTP 메서드 및 경로            | 인증 필요 여부                               | 요청 입력                               | 정상 응답                                                                                        |
| :--------------- | :----------------------------- | :------------------------------------------- | :-------------------------------------- | :----------------------------------------------------------------------------------------------- |
| 게시글 작성      | `POST /api/v1/posts`           | 필수 (`Authorization: Bearer <AccessToken>`) | JSON 바디: `title`, `content`           | `201 Created` (`id`, `authorId`, `authorNickname`, `title`, `content`, `createdAt`, `updatedAt`) |
| 게시글 목록 조회 | `GET /api/v1/posts`            | 공개 (비회원 허용)                           | 쿼리: `page` (기본 1), `size` (기본 10) | `200 OK` (`items`, `page`, `size`, `totalElements`, `totalPages`)                                |
| 게시글 단건 조회 | `GET /api/v1/posts/:postId`    | 공개 (비회원 허용)                           | 경로 파라미터: `postId`                 | `200 OK` (`id`, `authorId`, `authorNickname`, `title`, `content`, `createdAt`, `updatedAt`)      |
| 게시글 수정      | `PATCH /api/v1/posts/:postId`  | 필수 (`Authorization: Bearer <AccessToken>`) | 경로 `postId` + 바디 `title`, `content` | `200 OK` (`id`, `authorId`, `authorNickname`, `title`, `content`, `createdAt`, `updatedAt`)      |
| 게시글 삭제      | `DELETE /api/v1/posts/:postId` | 필수 (`Authorization: Bearer <AccessToken>`) | 경로 파라미터: `postId`                 | `204 No Content`                                                                                 |

- 목록 응답의 `items` 각 항목은 `id`, `authorId`, `authorNickname`, `title`, `createdAt`, `updatedAt`을 포함해야 하며 본문(`content`)을 포함하지 않습니다 (**MUST**).
- 모든 시각 필드(`createdAt`, `updatedAt`)는 ISO-8601 UTC 문자열로 직렬화해야 합니다 (**MUST**).

---

## 2. 검증 가능한 인수 조건 (AC47–AC62)

### 2.1 게시글 작성 (`POST /api/v1/posts`)

- **AC47**: 시스템은 유효한 Bearer 액세스 토큰과 정책(`R25`–`R28`)을 충족하는 `title`, `content`로 게시글 작성 요청을 수신하면 제목의 앞뒤 공백을 제거하여 데이터베이스에 저장하고 HTTP 상태 코드 `201 Created`와 생성된 게시글 JSON(`id`, `authorId`, `authorNickname`, `title`, `content`, `createdAt`, `updatedAt`)을 반환해야 합니다 (**MUST**).
- **AC48**: 시스템은 `title`이 비어 있거나 앞뒤 공백 제거 후 100자를 초과하는 작성 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC49**: 시스템은 `content`가 비어 있거나 공백만으로 이루어졌거나 10,000자를 초과하는 작성 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC50**: 시스템은 `Authorization` 헤더가 누락되었거나 유효하지 않거나 만료된 토큰으로 작성 요청을 수신하면 HTTP 상태 코드 `401 Unauthorized`로 거절해야 하며, 토큰의 회원이 데이터베이스에 존재하지 않으면 HTTP 상태 코드 `404 Not Found`로 거절해야 합니다 (**MUST**).

### 2.2 게시글 단건 조회 (`GET /api/v1/posts/:postId`)

- **AC51**: 시스템은 `Authorization` 헤더 유무와 관계없이 존재하는 게시글 식별자로 단건 조회 요청을 수신하면 HTTP 상태 코드 `200 OK`와 해당 게시글의 상세 JSON(`id`, `authorId`, `authorNickname`, `title`, `content`, `createdAt`, `updatedAt`)을 반환해야 합니다 (**MUST**).
- **AC52**: 시스템은 존재하지 않는 게시글 식별자로 단건 조회 요청을 수신하면 HTTP 상태 코드 `404 Not Found`와 `POST_NOT_FOUND` 표준 오류 JSON으로 거절해야 하며, 경로 파라미터가 1 이상의 정수가 아니면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).

### 2.3 게시글 목록 조회 (`GET /api/v1/posts`)

- **AC53**: 시스템은 `Authorization` 헤더 유무와 관계없이 쿼리 파라미터가 없는 목록 조회 요청을 수신하면 기본값 `page=1`, `size=10`을 적용하여 최신순(`createdAt DESC, id DESC`)으로 정렬된 목록과 메타데이터(`items`, `page`, `size`, `totalElements`, `totalPages`)를 HTTP 상태 코드 `200 OK`로 반환해야 합니다 (**MUST**).
- **AC54**: 시스템은 유효한 `page`(1 이상)와 `size`(1 이상 50 이하)로 목록 조회 요청을 수신하면 해당 페이지 범위의 항목만 반환해야 하며, 게시글이 없거나 범위를 벗어난 페이지인 경우에도 `items`가 빈 배열인 HTTP 상태 코드 `200 OK`를 반환해야 합니다 (**MUST**).
- **AC55**: 시스템은 `page`가 1 미만이거나 정수가 아니거나, `size`가 1 미만 또는 50 초과이거나 정수가 아닌 목록 조회 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).

### 2.4 게시글 수정 (`PATCH /api/v1/posts/:postId`)

- **AC56**: 시스템은 게시글 작성자 본인의 유효한 Bearer 액세스 토큰과 정책(`R25`–`R28`)을 충족하는 `title`, `content`로 수정 요청을 수신하면 게시글의 제목·본문·`updatedAt`을 갱신하고 HTTP 상태 코드 `200 OK`와 갱신된 게시글 상세 JSON을 반환해야 합니다 (**MUST**).
- **AC57**: 시스템은 게시글 작성자가 아닌 다른 인증 회원의 수정 요청을 수신하면 게시글을 변경하지 않고 HTTP 상태 코드 `403 Forbidden`과 `POST_FORBIDDEN` 표준 오류 JSON으로 거절해야 합니다 (**MUST**).
- **AC58**: 시스템은 수정 요청의 `title` 또는 `content`가 정책(`R25`–`R28`)을 위반하거나 `postId`가 1 이상의 정수가 아니면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC59**: 시스템은 `Authorization` 헤더가 누락되었거나 유효하지 않거나 만료된 수정 요청을 HTTP 상태 코드 `401 Unauthorized`로 거절해야 하며, 대상 게시글이 존재하지 않으면 HTTP 상태 코드 `404 Not Found`와 `POST_NOT_FOUND`로 거절해야 합니다 (**MUST**).

### 2.5 게시글 삭제 (`DELETE /api/v1/posts/:postId`)

- **AC60**: 시스템은 게시글 작성자 본인의 유효한 Bearer 액세스 토큰으로 삭제 요청을 수신하면 해당 게시글을 데이터베이스에서 영구 삭제하고 HTTP 상태 코드 `204 No Content`를 반환해야 하며, 이후 동일 `postId` 단건 조회는 `404 Not Found`를 반환해야 합니다 (**MUST**).
- **AC61**: 시스템은 게시글 작성자가 아닌 다른 인증 회원의 삭제 요청을 수신하면 게시글을 삭제하지 않고 HTTP 상태 코드 `403 Forbidden`과 `POST_FORBIDDEN`으로 거절해야 하며, 미인증 요청은 `401 Unauthorized`, 미존재 게시글은 `404 Not Found`, 잘못된 `postId`는 `400 Bad Request`로 거절해야 합니다 (**MUST**).

### 2.6 공통 보안 및 무상태 규칙

- **AC62**: 시스템은 모든 게시글 API 요청을 처리하는 동안 HTTP 세션 쿠키(`Set-Cookie`)를 생성해서는 안 되며, 게시글 응답 본문에 작성자의 `email`, `rawPassword`, `passwordHash`를 포함해서는 안 됩니다 (**MUST NOT**).
