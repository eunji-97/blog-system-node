# 도메인 문서 03 — 회원 정보 수정 (Member Profile Update)

이 문서는 `blog-system-node` 회원 도메인에서 **닉네임 수정**과 **비밀번호 수정** 기능에 적용되는 보편 언어, 비즈니스 불변식(`R21`–`R24`), 그리고 각 규칙을 강제하는 위치를 정의합니다.
기존 회원 및 리프레시 토큰 보편 언어와 규칙(`R1`–`R20`)은 `docs/domain/01-member.md`와 `docs/domain/02-refresh-token.md`를 그대로 계승합니다.

---

## 1. 추가 보편 언어 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글)     | 표준 용어 (영문 식별자)      | 정의                                                                                                          | 금지어                                     |
| :------------------- | :--------------------------- | :------------------------------------------------------------------------------------------------------------ | :----------------------------------------- |
| 현재 원문 비밀번호   | `CurrentRawPassword`         | 비밀번호 수정 시 본인 확인을 위해 회원이 제출하는 기존 원문 비밀번호                                          | 구비번, 기존패스워드 (`OldPwd`, `OldPass`) |
| 신규 원문 비밀번호   | `NewRawPassword`             | 비밀번호 수정 시 새로 적용할 원문 비밀번호                                                                    | 새비번, 신규패스워드 (`NewPwd`, `NewPass`) |
| 비밀번호 변경 이벤트 | `MemberPasswordChangedEvent` | 회원의 비밀번호 해시 변경이 완료되었을 때 인증 슬라이스에 리프레시 토큰 일괄 폐기를 알리는 내부 도메인 이벤트 | 패스워드이벤트 (`PwdEvent`)                |

---

## 2. 비즈니스 불변식 (규칙 R21–R24)

### 닉네임 수정

- **R21 (닉네임 수정 유효성, 고유성 및 멱등성)**: 시스템은 닉네임 수정 시 완성형 한글·숫자 제약(`R10`), 2자 이상 20자 이하 길이 제약(`R11`), 타 회원 닉네임과의 고유성(`R12`)을 강제해야 하며, 회원의 현재 닉네임과 동일한 수정 요청은 상태 변경 없이 정상 완료로 처리해야 합니다 (**MUST**).

### 비밀번호 수정

- **R22 (현재 원문 비밀번호 검증)**: 시스템은 비밀번호 수정 시 제출된 현재 원문 비밀번호가 회원의 저장된 `PasswordHash`와 일치하는지 `PasswordHasher.matches()`로 검증해야 하며, 불일치 시 비밀번호를 변경하지 않고 요청을 거절해야 합니다 (**MUST**).
- **R23 (동일 비밀번호 재사용 금지 및 신규 정책 강제)**: 시스템은 비밀번호 수정 시 신규 원문 비밀번호에 길이 제약(`R5`, 8자 이상 72자 이하)과 문자 조합 제약(`R6`, 영문 대문자·영문 소문자·숫자·특수문자 각 1자 이상)을 강제해야 하며, 현재 저장된 `PasswordHash`와 동일한 원문 비밀번호로의 변경을 거절해야 합니다 (**MUST**).
- **R24 (비밀번호 수정 시 전체 리프레시 토큰 일괄 폐기)**: 시스템은 비밀번호 수정이 완료되면 동일 트랜잭션 안에서 해당 회원이 보유한 모든 토큰 패밀리의 활성 리프레시 토큰을 일괄 폐기해야 합니다 (**MUST**).

---

## 3. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                                        | 1차 강제 위치 (도메인 / 앱)                                                                                                             | 2차 강제 위치 (경계 / DB)                                                                                                 | 검증 테스트 위치                                                                                                                              |
| :------ | :------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| **R21** | 닉네임 수정 형식·길이·고유성·멱등성         | `Nickname.create()`, `Member.changeNickname()`, `MemberService.changeNickname()`                                                        | `changeNicknameRequestSchema` (Zod v4), DB `members.nickname` `UNIQUE`                                                    | `Member.test.ts`, `MemberService.test.ts`, `MemberProfile.api.test.ts`, `PrismaMemberRepository.db.test.ts`                                   |
| **R22** | 현재 원문 비밀번호 일치 검증                | `MemberService.changePassword()`에서 `PasswordHasher.matches()` 검증                                                                    | `changePasswordRequestSchema` 비어 있지 않은 문자열 검증 (Zod v4)                                                         | `MemberService.test.ts`, `MemberProfile.api.test.ts`                                                                                          |
| **R23** | 신규 비밀번호 정책 및 동일 비밀번호 거절    | `RawPassword.create()`, `MemberService.changePassword()` 동일 해시 비교                                                                 | `changePasswordRequestSchema` 길이(8–72자) 검증 (Zod v4)                                                                  | `MemberService.test.ts`, `MemberProfile.api.test.ts`                                                                                          |
| **R24** | 비밀번호 변경 시 전 기기 리프레시 토큰 폐기 | `MemberService.changePassword()`의 `TransactionManager` + `MemberPasswordChangedEventPublisher` + `RefreshTokenRevocationEventListener` | `PrismaTransactionManager`(`AsyncLocalStorage` + `prisma.$transaction`) 및 `RefreshTokenRepository.revokeAllByMemberId()` | `RefreshTokenRevocationEventListener.test.ts`, `PrismaRefreshTokenRepository.db.test.ts`, `MemberProfile.api.test.ts`, `AuthFlow.e2e.test.ts` |
