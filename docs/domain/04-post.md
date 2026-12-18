# 도메인 문서 04 — 게시글 (Post)

이 문서는 `blog-system-node` 게시글 도메인에 적용되는 보편 언어, 비즈니스 불변식(`R25`–`R32`), 그리고 각 규칙을 강제하는 위치를 정의합니다.
기존 회원·인증·리프레시 토큰·프로필 수정 보편 언어와 규칙(`R1`–`R24`)은 `docs/domain/01-member.md`–`03-member-profile.md`를 그대로 계승합니다.

---

## 1. 보편 언어 (Ubiquitous Language) 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글) | 표준 용어 (영문 식별자) | 정의                                                                            | 금지어                                  |
| :--------------- | :---------------------- | :------------------------------------------------------------------------------ | :-------------------------------------- |
| 게시글           | `Post`                  | 회원이 블로그에 작성하고 공개 조회·수정·삭제할 수 있는 콘텐츠 엔티티            | 포스트, 아티클, 글 (`Article`, `Board`) |
| 게시글 식별자    | `PostId`                | 데이터베이스가 게시글에 부여하는 1 이상의 정수 식별자                           | 글번호 (`ArticleId`, `BoardNo`)         |
| 게시글 제목      | `PostTitle`             | 앞뒤 공백 제거 후 1자 이상 100자 이하인 게시글의 제목 값 객체                   | 타이틀 (`Subject`, `Header`)            |
| 게시글 본문      | `PostContent`           | 공백 제외 내용이 비어 있지 않고 1자 이상 10,000자 이하인 본문 값 객체           | 내용, 바디 (`Body`, `Text`)             |
| 작성자 식별자    | `AuthorId`              | 게시글을 작성한 회원의 식별자(`Member.id` 참조, 1 이상의 정수)                  | 유저아이디 (`UserId`, `WriterId`)       |
| 작성자 닉네임    | `AuthorNickname`        | 게시글 조회 응답에 표시하는 작성자 회원의 현재 닉네임                           | 글쓴이명 (`WriterName`)                 |
| 페이지 번호      | `PageNumber`            | 게시글 목록 조회 시 요청하는 1 이상의 정수 페이지 번호 (기본값 1)               | 오프셋 (`Offset`, `PageIdx`)            |
| 페이지 크기      | `PageSize`              | 게시글 목록 조회 시 한 페이지에 반환하는 1 이상 50 이하의 정수 건수 (기본값 10) | 리밋 (`Limit`, `PerPage`)               |

---

## 2. 비즈니스 불변식 (규칙 R25–R32)

### 게시글 제목 및 본문

- **R25 (게시글 제목 비어 있음 금지 및 정규화)**: 시스템은 게시글 제목의 앞뒤 공백을 제거해야 하며, 공백 제거 후 빈 문자열인 게시글 제목을 거절해야 합니다 (**MUST**).
- **R26 (게시글 제목 길이 제한)**: 시스템은 앞뒤 공백 제거 후 게시글 제목의 길이를 1자 이상 100자 이하로 강제해야 합니다 (**MUST**).
- **R27 (게시글 본문 비어 있음 금지)**: 시스템은 앞뒤 공백을 제거했을 때 비어 있는 게시글 본문을 거절해야 합니다 (**MUST**).
- **R28 (게시글 본문 길이 제한)**: 시스템은 게시글 본문의 원문 서식과 줄바꿈을 보존하되 전체 길이를 1자 이상 10,000자 이하로 강제해야 합니다 (**MUST**).

### 작성자, 인가 및 수명주기

- **R29 (작성자 식별자 유효성 및 존재 검증)**: 시스템은 게시글의 작성자 식별자를 1 이상의 정수로 강제해야 하며, 게시글 작성 시 해당 작성자 식별자가 데이터베이스에 존재하는 회원인지 검증해야 합니다 (**MUST**).
- **R30 (작성자 본인 인가)**: 시스템은 게시글 수정과 삭제 요청 시 인증된 회원 식별자가 해당 게시글의 작성자 식별자와 일치하는지 검증해야 하며, 불일치 시 상태를 변경하지 않고 `POST_FORBIDDEN` 오류로 거절해야 합니다 (**MUST**).
- **R31 (목록 페이징 경계 및 정렬 불변식)**: 시스템은 게시글 목록 조회 시 페이지 번호를 1 이상의 정수(기본값 1)로, 페이지 크기를 1 이상 50 이하의 정수(기본값 10)로 강제해야 하며, 목록을 생성 시각 내림차순과 게시글 식별자 내림차순(`createdAt DESC, id DESC`)으로 정렬해야 합니다 (**MUST**).
- **R32 (수정 시각 갱신 및 하드 삭제 불변식)**: 시스템은 게시글 수정 시 제목과 본문을 갱신하면서 수정 시각(`updatedAt`)을 현재 시각으로 함께 갱신해야 하며, 게시글 삭제 시 해당 게시글 레코드를 데이터베이스에서 영구 삭제해야 합니다 (**MUST**).

---

## 3. 도메인 오류 코드 (`PostErrorCode`)

| 오류 코드              | 오류 분류 (`ErrorCategory`) | HTTP 상태 코드 | 발생 조건                                                        |
| :--------------------- | :-------------------------- | :------------- | :--------------------------------------------------------------- |
| `INVALID_POST_ID`      | `INVALID_INPUT`             | `400`          | 게시글 식별자가 1 이상의 정수가 아닌 경우                        |
| `INVALID_POST_TITLE`   | `INVALID_INPUT`             | `400`          | 게시글 제목이 비어 있거나 공백 제거 후 100자를 초과하는 경우     |
| `INVALID_POST_CONTENT` | `INVALID_INPUT`             | `400`          | 게시글 본문이 공백만으로 이루어졌거나 10,000자를 초과하는 경우   |
| `INVALID_AUTHOR_ID`    | `INVALID_INPUT`             | `400`          | 작성자 식별자가 1 이상의 정수가 아닌 경우                        |
| `INVALID_PAGINATION`   | `INVALID_INPUT`             | `400`          | 페이지 번호가 1 미만이거나 페이지 크기가 1–50 범위를 벗어난 경우 |
| `POST_NOT_FOUND`       | `NOT_FOUND`                 | `404`          | 요청한 게시글 식별자에 해당하는 게시글이 존재하지 않는 경우      |
| `POST_FORBIDDEN`       | `FORBIDDEN`                 | `403`          | 인증된 회원이 해당 게시글의 작성자가 아닌 경우                   |

---

## 4. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                          | 1차 강제 위치 (도메인 / 앱)                                        | 2차 강제 위치 (경계 / DB)                                               | 검증 테스트 위치                                                                                               |
| :------ | :---------------------------- | :----------------------------------------------------------------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| **R25** | 제목 공백 제거·비어 있음 금지 | `PostTitle.create()`                                               | `createPostRequestSchema`, `updatePostRequestSchema` (Zod v4)           | `PostTitle.test.ts`, `PostService.test.ts`, `Post.api.test.ts`                                                 |
| **R26** | 제목 1–100자 길이 제한        | `PostTitle.create()`                                               | `createPostRequestSchema`, `updatePostRequestSchema`, DB `VARCHAR(100)` | `PostTitle.test.ts`, `Post.api.test.ts`, `PrismaPostRepository.db.test.ts`                                     |
| **R27** | 본문 비어 있음 금지           | `PostContent.create()`                                             | `createPostRequestSchema`, `updatePostRequestSchema` (Zod v4)           | `PostContent.test.ts`, `PostService.test.ts`, `Post.api.test.ts`                                               |
| **R28** | 본문 1–10,000자 길이 제한     | `PostContent.create()`                                             | `createPostRequestSchema`, `updatePostRequestSchema`, DB `TEXT`         | `PostContent.test.ts`, `Post.api.test.ts`, `PrismaPostRepository.db.test.ts`                                   |
| **R29** | 작성자 식별자 및 회원 존재    | `Post.create()`, `PostService.create()` (`MemberRepository`)       | DB `posts.author_id` 외래 키(`members.id`)                              | `Post.test.ts`, `PostService.test.ts`, `Post.api.test.ts`, `PrismaPostRepository.db.test.ts`                   |
| **R30** | 작성자 본인 인가 (`403`)      | `Post.isOwnedBy()`, `PostService.update()`, `PostService.delete()` | `authenticateJwt` 미들웨어의 `authenticatedMemberId`                    | `Post.test.ts`, `PostService.test.ts`, `Post.api.test.ts`, `PostFlow.e2e.test.ts`                              |
| **R31** | 페이징 범위 및 최신순 정렬    | `PostService.findPage()`                                           | `listPostsQuerySchema` (Zod v4), DB 인덱스 `(created_at, id)`           | `PostService.test.ts`, `InMemoryPostRepository.test.ts`, `PrismaPostRepository.db.test.ts`, `Post.api.test.ts` |
| **R32** | 수정 시각 갱신 및 하드 삭제   | `Post.update()`, `PostService.update()`, `PostService.delete()`    | `PrismaPostRepository.save()`, `PrismaPostRepository.deleteById()`      | `Post.test.ts`, `PostService.test.ts`, `PrismaPostRepository.db.test.ts`, `Post.api.test.ts`                   |
