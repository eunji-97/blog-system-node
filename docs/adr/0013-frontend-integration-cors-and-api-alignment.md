# ADR-0013: 프론트엔드(`blog-system-front`) 연동을 위한 CORS 미들웨어 및 API 계약 정렬

- **상태**: 채택됨 (Accepted — `ADR-0008`의 페이징 기준(1-based → 0-based, 기본 20·최대 100) 및 게시글 수정 메서드(`PUT` 병행)를 사용자 승인 하에 개정)
- **날짜**: 2026-12-21

## 1. 배경

7차 확장(`ADR-0012`)까지 회원·인증·게시글·댓글·회원 탈퇴·게시글 공개 범위·내 게시글 목록 백엔드 구현이 완료되었습니다.
기존 Expo(React Native + Web) 프론트엔드(`blog-system-front`)를 `blog-system-node`(`http://localhost:3000`)와 연동하기 위해 양쪽 API 계약을 대조한 결과, 아래 5가지 불일치를 확인했습니다.

1. 백엔드에 브라우저 교차 출처(CORS) 응답 헤더와 `OPTIONS` preflight 처리가 존재하지 않음
2. 프론트엔드의 게시글 수정 요청이 `PUT /api/v1/posts/:postId`를 호출함 (`blog-system-node`는 `PATCH`만 등록)
3. 프론트엔드가 Spring Data 표준인 0-based 페이지 번호(`page >= 0`, 기본 `0`), 기본 페이지 크기 `20`(최대 `100`), 응답 `hasNext: boolean` 필드를 기대함
4. 프론트엔드의 `MemberResponseDto`와 `PostSummaryDto`·`PostDetailDto`가 `profileImageUrl: string | null`과 `authorProfileImageUrl: string | null` 필드를 기대하며, `undefined` 수신 시 `trim()` 런타임 예외가 발생함
5. 프론트엔드 기본 API 주소가 `http://localhost:8080`으로 되어 있어 `http://localhost:3000` 환경 변수 설정이 필요함

## 2. 채택한 대안

- 시스템은 `src/common/web/corsMiddleware.ts`에 외부 패키지 의존 없이 환경 변수 `CORS_ALLOWED_ORIGINS` 기반의 CORS 미들웨어를 구현해야 합니다 (**MUST**).
  - 미설정 시 로컬 개발 기본 허용 출처 목록(`http://localhost:8081`, `http://127.0.0.1:8081`, `http://localhost:19006`, `http://localhost:5173`)을 사용해야 합니다 (**MUST**).
  - 허용된 `Origin` 헤더가 전달되면 `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`(`GET, POST, PUT, PATCH, DELETE, OPTIONS`), `Access-Control-Allow-Headers`(`Authorization, Content-Type, Accept`), `Vary: Origin` 헤더를 설정하고 `OPTIONS` preflight 요청을 HTTP `204 No Content`로 응답해야 합니다 (**MUST**).
  - 무상태 JWT 인증(`Authorization: Bearer`)만 사용하므로 `Access-Control-Allow-Credentials`와 `Set-Cookie` 헤더를 설정해서는 안 됩니다 (**MUST NOT**).
- 시스템은 `postRouter.ts`에 `PUT /api/v1/posts/:postId`를 추가하고 기존 `PATCH /api/v1/posts/:postId`도 함께 유지해야 합니다 (**MUST**).
- 시스템은 게시글 목록(`GET /api/v1/posts`, `GET /api/v1/posts/me`)과 댓글 목록(`GET /api/v1/posts/:postId/comments`)의 페이징 계약을 0-based(`page >= 0`, 기본 `0`)와 페이지 크기 `1`건 이상 `100`건 이하(기본 `20`건)로 통일하고, 모든 페이지 응답에 `hasNext: boolean`(`page + 1 < totalPages`)을 포함해야 합니다 (**MUST**).
- 시스템은 프로필 이미지 업로드 도메인이 도입되기 전까지 `MemberResponse`에 `profileImageUrl: null`을, `PostDetailResponse`와 `PostSummaryResponse`에 `authorProfileImageUrl: null`을 명시적으로 직렬화해야 합니다 (**MUST**).
- 프론트엔드(`blog-system-front`)는 `.env` 파일에 `EXPO_PUBLIC_API_BASE_URL=http://localhost:3000`을 설정하여 백엔드 3000번 포트와 연결해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **프론트엔드(`blog-system-front`) 코드를 `blog-system-node`의 1-based 페이징과 `PATCH`로 전면 수정**
   - 탈락 사유: `blog-system-front`는 원본 Spring Boot `blog-system` 백엔드와도 동일한 계약(0-based 페이징, `hasNext`, `PUT`, `profileImageUrl`)으로 테스트되어 있다. Node 백엔드를 프론트엔드 계약에 정렬하면 두 백엔드(Spring Boot / Node.js)를 동일한 프론트엔드와 교체 연동할 수 있다.
2. **CORS 허용 출처를 와일드카드(`*`)로 상시 개방**
   - 탈락 사유: 출처 화이트리스트 없이 모든 출처를 허용하면 운영 환경으로 설정이 누출될 위험이 크다. `CORS_ALLOWED_ORIGINS` 환경 변수로 허용 출처만 명시적으로 매칭하고 `Vary: Origin`을 부여하는 편이 안전하다.
3. **별도 `cors` 서드파티 npm 패키지 설치**
   - 탈락 사유: 허용 출처 화이트리스트, `Vary: Origin`, `OPTIONS` `204` 처리는 40줄 내외의 순수 Express 미들웨어로 명확히 구현·테스트할 수 있어 불필요한 런타임 의존성을 늘리지 않는다.

## 4. 결정 근거 및 트레이드오프

- `PUT`과 `PATCH`를 병행 지원하면 `blog-system-front`의 `PUT /api/v1/posts/:postId` 요청과 기존 명세의 `PATCH /api/v1/posts/:postId` 요청이 모두 정상 동작합니다.
- `profileImageUrl: null`과 `authorProfileImageUrl: null`을 응답 직렬화 계층에서 명시적으로 반환하면, 도메인·DB 스키마를 불필요하게 선행 변경하지 않고도 프론트엔드의 `resolveProfileImageUrl()`과 `Avatar` 컴포넌트가 크래시 없이 기본 아바타로 동작합니다.
- 트레이드오프: `ADR-0008`과 `ADR-0009`의 1-based 페이징(`page >= 1`, `size <= 50`)이 0-based(`page >= 0`, `size <= 100`)로 바뀌므로 기존 게시글·댓글 페이징 단위·통합 테스트를 새 기준에 맞게 일괄 갱신해야 합니다.
