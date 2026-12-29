# 기능 명세서 08 — 프론트엔드 연동 CORS 및 API 계약 정렬 (What)

이 문서는 `blog-system-node`(`http://localhost:3000`)를 Expo 프론트엔드(`blog-system-front`)와 연동하기 위한 **환경 변수 기반 CORS 미들웨어**와 **API 계약 정렬(`PUT` 수정, 0-based 페이징·`hasNext`, `profileImageUrl`/`authorProfileImageUrl`)**의 검증 가능한 인수 조건(`AC105`–`AC114`)을 정의합니다.

---

## 1. 변경·확장 API 계약

| 항목          | 경로 / 적용 범위                                                                      | 변경 내용                                                                                                                                                                             |
| :------------ | :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CORS 미들웨어 | 전체 HTTP 경로                                                                        | `CORS_ALLOWED_ORIGINS` 화이트리스트 출처에 `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`, `Vary: Origin` 부여 및 `OPTIONS` `204` 응답 |
| 게시글 수정   | `PUT /api/v1/posts/:postId` (추가) · `PATCH /api/v1/posts/:postId` (유지)             | 두 메서드 모두 `authenticateJwt` 보호 및 동일한 수정 검증·응답 계약 적용                                                                                                              |
| 목록 페이징   | `GET /api/v1/posts`, `GET /api/v1/posts/me`, `GET /api/v1/posts/:postId/comments`     | `page` 0 이상 정수(기본 `0`), `size` 1 이상 100 이하 정수(기본 `20`), 응답에 `hasNext: boolean` 포함                                                                                  |
| 회원 응답     | `POST /api/v1/members`, `GET /api/v1/members/me`, `PATCH /api/v1/members/me/nickname` | 응답 JSON에 `profileImageUrl: null` 포함                                                                                                                                              |
| 게시글 응답   | `POST/GET/PUT/PATCH /api/v1/posts*`                                                   | 상세·요약 응답 JSON에 `authorProfileImageUrl: null` 포함                                                                                                                              |

---

## 2. 검증 가능한 인수 조건 (AC105–AC114)

### 2.1 환경 변수 기반 CORS 미들웨어

- **AC105**: 시스템은 허용 출처 목록(`CORS_ALLOWED_ORIGINS`)에 포함된 `Origin` 헤더로 요청을 수신하면 응답 헤더에 해당 `Origin`과 일치하는 `Access-Control-Allow-Origin`과 `Vary: Origin`을 포함해야 합니다 (**MUST**).
- **AC106**: 시스템은 허용 출처 목록에 포함된 `Origin` 헤더로 `OPTIONS` preflight 요청을 수신하면 HTTP `204 No Content`와 함께 `Access-Control-Allow-Methods`(`GET, POST, PUT, PATCH, DELETE, OPTIONS`) 및 `Access-Control-Allow-Headers`(`Authorization, Content-Type, Accept`)를 반환해야 합니다 (**MUST**).
- **AC107**: 시스템은 허용 출처 목록에 포함되지 않은 `Origin` 헤더로 요청을 수신하면 `Access-Control-Allow-Origin` 헤더를 반환해서는 안 되며, 모든 CORS 응답에서 `Access-Control-Allow-Credentials`와 `Set-Cookie` 헤더를 생성해서는 안 됩니다 (**MUST NOT**).

### 2.2 게시글 수정 `PUT` 지원 및 페이징 계약 정렬

- **AC108**: 시스템은 작성자 본인이 유효한 Bearer 액세스 토큰으로 `PUT /api/v1/posts/:postId`를 호출하면 `PATCH /api/v1/posts/:postId`와 동일하게 제목·본문·공개 범위·`updatedAt`을 갱신하고 HTTP `200 OK`를 반환해야 합니다 (**MUST**).
- **AC109**: 시스템은 `GET /api/v1/posts`, `GET /api/v1/posts/me`, `GET /api/v1/posts/:postId/comments` 요청에서 `page`와 `size`가 생략되면 기본값 `page=0`, `size=20`을 적용해야 하며, `page`가 `0` 미만 또는 정수가 아니거나 `size`가 `1` 미만 또는 `100` 초과이면 HTTP `400 Bad Request`로 거절해야 합니다 (**MUST**).
- **AC110**: 시스템은 게시글 목록과 댓글 목록의 모든 페이지 응답에 `hasNext` 불리언 필드(`page + 1 < totalPages`)를 포함해야 합니다 (**MUST**).

### 2.3 프로필 이미지 URL 호환 및 프론트엔드 연결

- **AC111**: 시스템은 `POST /api/v1/members`, `GET /api/v1/members/me`, `PATCH /api/v1/members/me/nickname` 응답 JSON에 `profileImageUrl: null`을 포함해야 합니다 (**MUST**).
- **AC112**: 시스템은 모든 게시글 상세·목록 응답 항목에 `authorProfileImageUrl: null`을 포함해야 합니다 (**MUST**).
- **AC113**: `blog-system-front`는 환경 변수 `EXPO_PUBLIC_API_BASE_URL=http://localhost:3000`을 통해 `blog-system-node` 백엔드 3000번 포트에 연결되어야 합니다 (**MUST**).
- **AC114**: 실행 중인 `http://localhost:3000` 백엔드와 `http://localhost:8081` 출처 간 CORS preflight, 회원 가입, 로그인, 내 정보 조회, 게시글 작성·0-based 목록·`PUT` 수정·삭제, 로그아웃 전체 HTTP 흐름이 오류 없이 통과해야 합니다 (**MUST**).
