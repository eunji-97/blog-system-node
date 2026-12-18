# 도메인 문서 06 — 회원 탈퇴 (Member Withdrawal)

이 문서는 `blog-system-node` 회원 도메인에 **회원 탈퇴(소프트 삭제 및 `NULL` 비식별화)** 기능을 추가할 때 적용되는 보편 언어, 비즈니스 불변식(`R40`–`R45`), 그리고 각 규칙을 강제하는 위치를 정의합니다.
기존 보편 언어와 규칙(`R1`–`R39`)은 `docs/domain/01-member.md`–`05-comment.md`를 그대로 계승합니다.

---

## 1. 보편 언어 (Ubiquitous Language) 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글) | 표준 용어 (영문 식별자)     | 정의                                                                                        | 금지어                                |
| :--------------- | :-------------------------- | :------------------------------------------------------------------------------------------ | :------------------------------------ |
| 회원 상태        | `MemberStatus`              | 회원의 활성(`ACTIVE`) 또는 탈퇴(`WITHDRAWN`) 생애주기 상태 열거값                           | 계정상태, 플래그 (`State`, `Deleted`) |
| 활성 회원        | `ACTIVE`                    | 정상적으로 가입되어 인증·프로필·콘텐츠 쓰기를 수행할 수 있는 회원 상태                      | 정상유저 (`Enabled`, `Normal`)        |
| 탈퇴 회원        | `WITHDRAWN`                 | 탈퇴 처리되어 개인정보가 `NULL`로 비식별화되고 인증·쓰기가 차단된 회원 상태                 | 삭제유저 (`Removed`, `Inactive`)      |
| 탈퇴 시각        | `withdrawnAt`               | 회원이 탈퇴를 완료한 UTC 시각 (`Date \| null`)                                              | 삭제일 (`deletedAt`, `closedAt`)      |
| 탈퇴 회원 표기명 | `WITHDRAWN_MEMBER_NICKNAME` | 탈퇴하거나 존재하지 않는 작성자의 게시글·댓글에 표시하는 고정 닉네임 (`"탈퇴한 회원"`)      | 알수없음 (`Unknown`, `DeletedUser`)   |
| 회원 탈퇴 이벤트 | `MemberWithdrawnEvent`      | 회원 탈퇴 시 전 기기 리프레시 토큰 일괄 폐기를 트리거하기 위해 발행하는 애플리케이션 이벤트 | 계정삭제이벤트 (`UserDeletedEvent`)   |

---

## 2. 비즈니스 불변식 (규칙 R40–R45)

### 회원 상태 및 비식별화

- **R40 (회원 상태별 필드 불변식)**: 시스템은 활성 회원(`ACTIVE`)의 `email`, `passwordHash`, `nickname`을 모두 비어 있지 않은 값 객체로 유지하고 `withdrawnAt`을 `null`로 강제해야 하며, 탈퇴 회원(`WITHDRAWN`)의 `email`, `passwordHash`, `nickname`을 모두 `null`로 강제하고 `withdrawnAt`에 탈퇴 완료 UTC 시각을 기록해야 합니다 (**MUST**).
- **R41 (회원 탈퇴 본인 확인)**: 시스템은 회원 탈퇴 요청 시 `currentRawPassword`가 비어 있지 않고 저장된 회원의 현재 `passwordHash`와 일치하는지 검증해야 하며, 불일치 시 상태를 변경하지 않고 `INVALID_CURRENT_PASSWORD` 오류로 거절해야 합니다 (**MUST**).
- **R42 (소프트 삭제, `NULL` 비식별화 및 재가입 허용)**: 시스템은 회원 탈퇴 시 `members` 행을 물리 삭제하지 않고 상태를 `WITHDRAWN`으로 전이하며 `email`, `passwordHash`, `nickname`을 `null`로 비식별화해야 하며, 탈퇴가 완료된 기존 이메일과 닉네임으로 신규 회원 가입을 허용해야 합니다 (**MUST**).
- **R43 (탈퇴 회원 상태 변경 금지)**: 시스템은 이미 `WITHDRAWN` 상태인 회원에 대해 닉네임 변경, 비밀번호 변경, 재탈퇴를 허용해서는 안 되며, 도메인 호출 시 `MEMBER_ALREADY_WITHDRAWN` 오류로 거절해야 합니다 (**MUST**).

### 탈퇴 후 토큰 무효화 및 콘텐츠 표시

- **R44 (탈퇴 트랜잭션 원자성 및 전 기기 토큰 폐기)**: 시스템은 회원 탈퇴와 `MemberWithdrawnEvent` 발행을 단일 트랜잭션 안에서 실행하여 대상 회원의 모든 기기 리프레시 토큰을 즉시 일괄 폐기해야 하며, 탈퇴 이후 기존 액세스 토큰과 리프레시 토큰을 이용한 회원 조회·수정·재탈퇴·로그인·토큰 재발급·게시글 쓰기·댓글 쓰기 요청을 모두 차단해야 합니다 (**MUST**).
- **R45 (기존 게시글·댓글 보존 및 탈퇴 작성자 닉네임 표시)**: 시스템은 회원이 탈퇴하더라도 해당 회원이 기존에 작성한 게시글과 댓글을 삭제하지 않고 보존해야 하며, 게시글 단건·목록 조회와 댓글 목록 조회 응답에서 탈퇴 회원의 `authorNickname`을 `"탈퇴한 회원"`으로 반환해야 합니다 (**MUST**).

---

## 3. 도메인 오류 코드 확장 (`MemberErrorCode`)

기존 `MemberErrorCode`에 아래 오류 코드를 추가합니다.

| 오류 코드                  | 오류 분류 (`ErrorCategory`) | HTTP 상태 코드 | 발생 조건                                                                  |
| :------------------------- | :-------------------------- | :------------- | :------------------------------------------------------------------------- |
| `MEMBER_ALREADY_WITHDRAWN` | `CONFLICT`                  | `409`          | 이미 `WITHDRAWN` 상태인 `Member` 엔티티에 닉네임·비밀번호 변경·재탈퇴 시도 |
| `INVALID_MEMBER_STATE`     | `INVALID_INPUT`             | `400`          | `Member.reconstitute()` 호출 시 상태(`ACTIVE`/`WITHDRAWN`)와 필드 불일치   |

> 참고: HTTP API 계층(`DELETE /api/v1/members/me`, `GET /api/v1/members/me`, `PATCH /api/v1/members/me/*`, `POST/PATCH/DELETE /api/v1/posts*`, `POST/PATCH/DELETE /api/v1/comments*`)은 `MemberRepository.findActiveById()`로 활성 회원만 조회하므로, 이미 탈퇴한 회원의 잔여 액세스 토큰 요청은 `404 Not Found`(`MEMBER_NOT_FOUND`)로 즉시 차단됩니다.

---

## 4. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                         | 1차 강제 위치 (도메인 / 앱)                                                             | 2차 강제 위치 (경계 / DB)                                                                               | 검증 테스트 위치                                                                                                   |
| :------ | :--------------------------- | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------- |
| **R40** | 상태별 필드 불변식           | `Member.register()`, `Member.reconstitute()`, `Member.withdraw()`                       | `members.status` (`NOT NULL DEFAULT 'ACTIVE'`), nullable `email`/`nickname`/`password_hash`             | `Member.test.ts`, `InMemoryMemberRepository.test.ts`, `PrismaMemberRepository.db.test.ts`                          |
| **R41** | 탈퇴 시 현재 비밀번호 확인   | `MemberService.withdraw()` (`PasswordHasher.matches()`)                                 | `withdrawMemberRequestSchema` (Zod v4)                                                                  | `MemberService.test.ts`, `MemberWithdrawal.api.test.ts`                                                            |
| **R42** | 소프트 삭제·NULL·재가입 허용 | `Member.withdraw()`, `MemberService.withdraw()`, `MemberRepository.existsBy*()`         | MySQL `UNIQUE` 인덱스 다중 `NULL` 공존 (`uk_members_email`, `uk_members_nickname`)                      | `Member.test.ts`, `MemberService.test.ts`, `PrismaMemberRepository.db.test.ts`, `MemberWithdrawalFlow.e2e.test.ts` |
| **R43** | 탈퇴 회원 상태 변경 금지     | `Member.changeNickname()`, `Member.changePassword()`, `Member.withdraw()`               | `MemberRepository.findActiveById()` (`WHERE status = 'ACTIVE'`)                                         | `Member.test.ts`, `MemberService.test.ts`, `MemberWithdrawal.api.test.ts`                                          |
| **R44** | 트랜잭션 탈퇴·전 기기 폐기   | `MemberService.withdraw()` (`TransactionManager` + `MemberWithdrawnEventPublisher`)     | `RefreshTokenRevocationEventListener`, `PrismaTransactionManager`, `AuthService`, `Post/CommentService` | `MemberService.test.ts`, `RefreshTokenRevocationEventListener.test.ts`, `PrismaTransactionManager.db.test.ts`, E2E |
| **R45** | 게시글·댓글 보존 및 표기명   | `PostService.findById()`, `PostService.findPage()`, `CommentService.findPageByPostId()` | `WITHDRAWN_MEMBER_NICKNAME` (`"탈퇴한 회원"`) 폴백                                                      | `PostService.test.ts`, `CommentService.test.ts`, `MemberWithdrawalFlow.e2e.test.ts`                                |
