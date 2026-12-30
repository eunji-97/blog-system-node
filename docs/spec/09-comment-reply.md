# 기능 명세서 09 — 댓글 1단계 답글 및 프론트엔드 댓글 계약 정렬 (What)

이 문서는 `blog-system-node`의 **1단계 답글(`parentId`)**, **댓글 스레드 목록(`replies`)**, **댓글 작성자 프로필 이미지 URL 호환(`authorProfileImageUrl: null`)**, **최상위 댓글 삭제 시 하위 답글 연쇄 삭제**의 API 계약과 검증 가능한 인수 조건(`AC115`–`AC128`)을 정의합니다.
모든 용어는 `docs/domain/01-member.md`–`08-comment-reply.md`의 보편 언어를 따릅니다.

---

## 1. 확장 API 계약 (`blog-system-front` 댓글 UI 호환)

| 기능             | HTTP 메서드 및 경로                   | 인증 · 인가                                            | 요청 입력                                                                                 | 정상 응답                                                                                                                                                                                                              |
| :--------------- | :------------------------------------ | :----------------------------------------------------- | :---------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 댓글·답글 작성   | `POST /api/v1/posts/:postId/comments` | 필수 (`Authorization: Bearer <AccessToken>`)           | 경로 `postId` + JSON 바디 `content`, 선택적 `parentId` (`number \| null`, 생략 시 `null`) | `201 Created` (`id`, `postId`, `parentId`, `authorId`, `authorNickname`, `authorProfileImageUrl`, `content`, `createdAt`, `updatedAt`)                                                                                 |
| 댓글 스레드 조회 | `GET /api/v1/posts/:postId/comments`  | 선택 (`PRIVATE` 게시글은 활성 작성자 본인 Bearer 필수) | 경로 `postId` + 쿼리 `page`(기본 `0`, `0` 이상), `size`(기본 `20`, `1`–`100`)             | `200 OK` (`items`, `page`, `size`, `totalElements`, `totalPages`, `hasNext`) — `items` 각 항목은 `id`, `postId`, `authorId`, `authorNickname`, `authorProfileImageUrl`, `content`, `createdAt`, `updatedAt`, `replies` |
| 댓글·답글 수정   | `PATCH /api/v1/comments/:commentId`   | 필수 · 댓글·답글 작성자 본인                           | 경로 `commentId` + JSON 바디 `content`                                                    | `200 OK` (`id`, `postId`, `parentId`, `authorId`, `authorNickname`, `authorProfileImageUrl`, `content`, `createdAt`, `updatedAt`)                                                                                      |
| 댓글·답글 삭제   | `DELETE /api/v1/comments/:commentId`  | 필수 · 댓글·답글 작성자 본인                           | 경로 `commentId`                                                                          | `204 No Content` (최상위 댓글 삭제 시 소속 답글 일괄 영구 삭제)                                                                                                                                                        |

- 시스템은 `CommentItemResponse`(작성·수정 응답 및 `replies` 각 항목)와 `CommentThreadResponse`(`items` 각 항목)에 `authorProfileImageUrl: null`을 명시적으로 포함해야 합니다 (**MUST**).
- 시스템은 모든 시각 필드(`createdAt`, `updatedAt`)를 ISO-8601 UTC 문자열로 직렬화해야 합니다 (**MUST**).

---

## 2. 검증 가능한 인수 조건 (AC115–AC128)

### 2.1 최상위 댓글 및 1단계 답글 작성 (`POST /api/v1/posts/:postId/comments`)

- **AC115**: 시스템은 `parentId`가 생략되었거나 `null`인 댓글 작성 요청을 수신하면 최상위 댓글(`parentId: null`)을 생성하고 HTTP 상태 코드 `201 Created`와 `parentId: null`, `authorProfileImageUrl: null`을 포함한 `CommentItemResponse`를 반환해야 합니다 (**MUST**).
- **AC116**: 시스템은 동일 게시글에 속한 최상위 댓글의 식별자를 `parentId`로 지정한 댓글 작성 요청을 수신하면 1단계 답글을 생성하고 HTTP 상태 코드 `201 Created`와 해당 `parentId`, `authorProfileImageUrl: null`을 포함한 `CommentItemResponse`를 반환해야 합니다 (**MUST**).
- **AC117**: 시스템은 이미 답글(`parentId !== null`)인 댓글의 식별자를 `parentId`로 지정한 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`와 `COMMENT_DEPTH_EXCEEDED` 표준 오류 JSON으로 거절해야 합니다 (**MUST**).
- **AC118**: 시스템은 존재하지 않는 `parentId` 또는 다른 게시글에 속한 `parentId`로 답글 작성 요청을 수신하면 HTTP 상태 코드 `404 Not Found`와 `COMMENT_NOT_FOUND` 표준 오류 JSON으로 거절해야 합니다 (**MUST**).
- **AC119**: 시스템은 `parentId`가 `1` 이상의 정수가 아니거나 문자열·소수·`0`·음수로 전달된 요청을 수신하면 HTTP 상태 코드 `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC120**: 시스템은 `PRIVATE` 게시글에 대한 답글 작성 요청을 활성 게시글 작성자 본인에게만 허용해야 하며, 타인 회원의 요청은 `parentId` 존재 여부와 무관하게 HTTP 상태 코드 `404 Not Found`와 `POST_NOT_FOUND`로 거절해야 합니다 (**MUST**).

### 2.2 댓글 스레드 페이징 목록 조회 (`GET /api/v1/posts/:postId/comments`)

- **AC121**: 시스템은 존재하는 공개 게시글(또는 활성 작성자 본인의 `PRIVATE` 게시글)의 댓글 목록 조회 요청을 수신하면 최상위 댓글(`parentId === null`)을 작성순(`createdAt ASC, id ASC`)으로 0-based 페이징하여 `items`로 반환해야 하며, 각 `items` 항목에 `authorProfileImageUrl: null`과 소속 답글 배열 `replies`(작성순 `createdAt ASC, id ASC`)를 포함해야 합니다 (**MUST**).
- **AC122**: 시스템은 댓글 목록 페이지 응답의 `totalElements`를 해당 게시글의 최상위 댓글 총 개수로 계산하고 `totalPages`와 `hasNext`를 최상위 댓글 총 개수 기준으로 산출해야 합니다 (**MUST**).
- **AC123**: 시스템은 답글이 없는 최상위 댓글 항목의 `replies`를 빈 배열(`[]`)로 반환해야 하며, 작성자가 탈퇴한 최상위 댓글과 답글의 `authorNickname`을 모두 `"탈퇴한 회원"`으로 반환해야 합니다 (**MUST**).

### 2.3 댓글·답글 수정 (`PATCH /api/v1/comments/:commentId`)

- **AC124**: 시스템은 답글 작성자 본인이 유효한 `content`로 답글 수정 요청을 수신하면 답글 본문과 `updatedAt`을 갱신하고 기존 `parentId`를 유지한 채 `authorProfileImageUrl: null`을 포함한 `200 OK` 응답을 반환해야 합니다 (**MUST**).
- **AC125**: 시스템은 최상위 댓글 작성자 본인이 최상위 댓글을 수정하면 `parentId: null`과 `authorProfileImageUrl: null`을 포함한 `200 OK` 응답을 반환해야 하며, 기존 하위 답글에 영향을 주어서는 안 됩니다 (**MUST**).

### 2.4 댓글·답글 삭제 (`DELETE /api/v1/comments/:commentId`) 및 연쇄 삭제

- **AC126**: 시스템은 최상위 댓글 작성자 본인이 최상위 댓글 삭제 요청을 수신하면 단일 트랜잭션 내에서 해당 최상위 댓글과 그에 속한 모든 하위 답글을 함께 영구 삭제하고 HTTP 상태 코드 `204 No Content`를 반환해야 합니다 (**MUST**).
- **AC127**: 시스템은 답글 작성자 본인이 답글 삭제 요청을 수신하면 해당 답글만 영구 삭제하고 HTTP 상태 코드 `204 No Content`를 반환해야 하며, 부모 최상위 댓글과 같은 부모의 다른 답글은 그대로 유지해야 합니다 (**MUST**).
- **AC128**: 시스템은 게시글이 삭제되면 해당 게시글에 속한 최상위 댓글과 모든 하위 답글을 함께 영구 삭제해야 하며, 모든 댓글·답글 API 응답에 `Set-Cookie` 헤더와 작성자의 `email`, `rawPassword`, `passwordHash`를 포함해서는 안 됩니다 (**MUST**).
