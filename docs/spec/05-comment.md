# 명세 문서 05 — 댓글 CRUD 및 연쇄 삭제 (What)

이 문서는 `blog-system-node`의 **댓글 작성 · 게시글별 댓글 목록 페이징 조회 · 댓글 수정 · 댓글 삭제** API 범위와 검증 가능한 인수 조건(`AC63`–`AC76`)을 정의합니다.
모든 용어는 `docs/domain/01-member.md`–`05-comment.md`의 보편 언어를 따릅니다.

---

## 1. API 범위

| 기능           | HTTP 메서드 및 경로                   | 인증 · 인가                                  | 요청 입력                                            | 정상 응답                                                                                         |
| :------------- | :------------------------------------ | :------------------------------------------- | :--------------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| 댓글 작성      | `POST /api/v1/posts/:postId/comments` | 필수 (`Authorization: Bearer <AccessToken>`) | 경로 `postId` + JSON 바디 `content`                  | `201 Created` (`id`, `postId`, `authorId`, `authorNickname`, `content`, `createdAt`, `updatedAt`) |
| 댓글 목록 조회 | `GET /api/v1/posts/:postId/comments`  | 공개 (비회원 허용)                           | 경로 `postId` + 쿼리 `page`(기본 1), `size`(기본 10) | `200 OK` (`items`, `page`, `size`, `totalElements`, `totalPages`)                                 |
| 댓글 수정      | `PATCH /api/v1/comments/:commentId`   | 필수 · 댓글 작성자 본인                      | 경로 `commentId` + JSON 바디 `content`               | `200 OK` (`id`, `postId`, `authorId`, `authorNickname`, `content`, `createdAt`, `updatedAt`)      |
| 댓글 삭제      | `DELETE /api/v1/comments/:commentId`  | 필수 · 댓글 작성자 본인                      | 경로 `commentId`                                     | `204 No Content`                                                                                  |

- 목록 응답의 `items` 각 항목은 `id`, `postId`, `authorId`, `authorNickname`, `content`, `createdAt`, `updatedAt`을 포함해야 합니다 (**MUST**).
- 모든 시각 필드(`createdAt`, `updatedAt`)는 ISO-8601 UTC 문자열로 직렬화해야 합니다 (**MUST**).

---

## 2. 검증 가능한 인수 조건 (AC63–AC76)

### 2.1 댓글 작성 (`POST /api/v1/posts/:postId/comments`)

- **AC63**: 시스템은 유효한 Bearer 액세스 토큰, 존재하는 `postId`, 정책(`R33`, `R34`)을 충족하는 `content`로 댓글 작성 요청을 수신하면 댓글을 데이터베이스에 저장하고 HTTP 상태 코드 `201 Created`와 생성된 댓글 JSON(`id`, `postId`, `authorId`, `authorNickname`, `content`, `createdAt`, `updatedAt`)을 반환해야 합니다 (**MUST**).
- **AC64**: 시스템은 `content`가 비어 있거나 공백만으로 이루어졌거나 1,000자를 초과하거나 `postId`가 1 이상의 정수가 아닌 댓글 작성 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC65**: 시스템은 `Authorization` 헤더가 누락되었거나 유효하지 않거나 만료된 토큰으로 댓글 작성 요청을 수신하면 HTTP 상태 코드 `401 Unauthorized`로 거절해야 합니다 (**MUST**).
- **AC66**: 시스템은 존재하지 않는 `postId`에 대한 댓글 작성 요청을 HTTP 상태 코드 `404 Not Found`와 `POST_NOT_FOUND`로 거절해야 하며, 인증된 회원이 데이터베이스에 존재하지 않으면 HTTP 상태 코드 `404 Not Found`와 `MEMBER_NOT_FOUND`로 거절해야 합니다 (**MUST**).

### 2.2 게시글별 댓글 목록 조회 (`GET /api/v1/posts/:postId/comments`)

- **AC67**: 시스템은 `Authorization` 헤더 유무와 관계없이 존재하는 `postId`에 대해 쿼리 파라미터 없는 목록 조회 요청을 수신하면 기본값 `page=1`, `size=10`을 적용하여 작성순(`createdAt ASC, id ASC`)으로 정렬된 해당 게시글의 댓글 목록과 메타데이터(`items`, `page`, `size`, `totalElements`, `totalPages`)를 HTTP 상태 코드 `200 OK`로 반환해야 합니다 (**MUST**).
- **AC68**: 시스템은 유효한 `page`(1 이상)와 `size`(1 이상 50 이하)로 목록 조회 요청을 수신하면 해당 게시글에 속한 댓글 중 요청 범위의 항목만 반환해야 하며, 댓글이 없거나 범위를 벗어난 페이지인 경우에도 `items`가 빈 배열인 HTTP 상태 코드 `200 OK`를 반환해야 합니다 (**MUST**).
- **AC69**: 시스템은 존재하지 않는 `postId`의 댓글 목록 조회 요청을 HTTP 상태 코드 `404 Not Found`와 `POST_NOT_FOUND`로 거절해야 합니다 (**MUST**).
- **AC70**: 시스템은 `postId`가 1 이상의 정수가 아니거나, `page`가 1 미만이거나 정수가 아니거나, `size`가 1 미만 또는 50 초과이거나 정수가 아닌 댓글 목록 조회 요청을 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).

### 2.3 댓글 수정 (`PATCH /api/v1/comments/:commentId`)

- **AC71**: 시스템은 댓글 작성자 본인의 유효한 Bearer 액세스 토큰과 정책(`R33`, `R34`)을 충족하는 `content`로 댓글 수정 요청을 수신하면 댓글의 본문과 `updatedAt`을 갱신하고 HTTP 상태 코드 `200 OK`와 갱신된 댓글 JSON을 반환해야 합니다 (**MUST**).
- **AC72**: 시스템은 댓글 작성자가 아닌 다른 인증 회원(게시글 작성자 포함)의 댓글 수정 요청을 수신하면 댓글을 변경하지 않고 HTTP 상태 코드 `403 Forbidden`과 `COMMENT_FORBIDDEN` 표준 오류 JSON으로 거절해야 합니다 (**MUST**).
- **AC73**: 시스템은 댓글 수정 요청의 `content`가 정책(`R33`, `R34`)을 위반하거나 `commentId`가 1 이상의 정수가 아니면 HTTP 상태 코드 `400 Bad Request`로, 미인증 요청은 `401 Unauthorized`로, 미존재 댓글은 `404 Not Found`(`COMMENT_NOT_FOUND`)로 거절해야 합니다 (**MUST**).

### 2.4 댓글 삭제 (`DELETE /api/v1/comments/:commentId`) 및 연쇄 삭제

- **AC74**: 시스템은 댓글 작성자 본인의 유효한 Bearer 액세스 토큰으로 댓글 삭제 요청을 수신하면 해당 댓글을 데이터베이스에서 영구 삭제하고 HTTP 상태 코드 `204 No Content`를 반환해야 하며, 이후 해당 게시글의 댓글 목록에서 삭제된 댓글이 제외되어야 합니다 (**MUST**).
- **AC75**: 시스템은 댓글 작성자가 아닌 다른 인증 회원(게시글 작성자 포함)의 댓글 삭제 요청을 수신하면 댓글을 삭제하지 않고 HTTP 상태 코드 `403 Forbidden`과 `COMMENT_FORBIDDEN`으로 거절해야 하며, 미인증 요청은 `401 Unauthorized`, 미존재 댓글은 `404 Not Found`(`COMMENT_NOT_FOUND`), 잘못된 `commentId`는 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC76**: 시스템은 게시글이 삭제되면 해당 게시글에 속한 모든 댓글을 함께 영구 삭제해야 하며, 모든 댓글 API 요청에서 HTTP 세션 쿠키(`Set-Cookie`)를 생성해서는 안 되고 응답 본문에 작성자의 `email`, `rawPassword`, `passwordHash`를 포함해서는 안 됩니다 (**MUST**).
