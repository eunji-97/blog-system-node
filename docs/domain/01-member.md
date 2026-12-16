# 도메인 문서 01 — 회원 (Member)

이 문서는 `blog-system-node`의 **회원(Member)** 도메인에서 사용하는 보편 언어, 금지어, 비즈니스 불변식, 그리고 각 규칙을 강제하는 위치를 정의합니다.

---

## 1. 보편 언어 (Ubiquitous Language) 및 금지어

에이전트와 개발자는 코드, 테스트, API 명세, 문서 전반에서 아래 표준 용어만 사용해야 합니다 (**MUST**).
에이전트와 개발자는 금지어 열에 나열된 단어를 코드 식별자와 문서 본문에 사용해서는 안 됩니다 (**MUST NOT**).

| 표준 용어 (한글) | 표준 용어 (영문 식별자) | 정의                                                              | 금지어                                             |
| :--------------- | :---------------------- | :---------------------------------------------------------------- | :------------------------------------------------- |
| 회원             | `Member`                | `blog-system-node`에 가입하여 인증을 수행하는 주체                | 유저, 사용자, 계정, 어카운트 (`User`, `Account`)   |
| 이메일           | `Email`                 | 회원을 유일하게 식별하는 로그인 식별 주소                         | 메일, 아이디, 로그인ID (`Mail`, `LoginId`)         |
| 원문 비밀번호    | `RawPassword`           | 회원이 가입 또는 로그인 요청 시 입력하는 해시 전 문자열           | 비번, 패스워드, 암호 (`Pwd`, `Pass`)               |
| 비밀번호 해시    | `PasswordHash`          | 원문 비밀번호를 단방향 해시 알고리즘으로 변환하여 저장하는 문자열 | 암호화 비밀번호, 인코딩 비번 (`EncryptedPassword`) |
| 닉네임           | `Nickname`              | 서비스 화면에 표시되는 회원의 별칭 문자열                         | 별명, 이름, 표시명 (`DisplayName`, `Username`)     |
| 액세스 토큰      | `AccessToken`           | 로그인 성공 후 회원 인증 상태를 증명하는 서명된 JWT 문자열        | 세션키, 인증키, 쿠키토큰 (`SessionId`)             |

---

## 2. 비즈니스 불변식 (규칙 R1–R12)

### 이메일 (Email)

- **R1 (이메일 형식)**: 시스템은 유효한 이메일 형식(`local@domain`)을 만족하는 문자열만 회원의 이메일로 허용해야 합니다 (**MUST**).
- **R2 (이메일 길이 상한)**: 시스템은 회원의 이메일 길이를 254자 이하로 제한해야 합니다 (**MUST**).
- **R3 (이메일 정규화)**: 시스템은 회원의 이메일을 저장하거나 조회하기 전에 앞뒤 공백을 제거하고 모두 소문자로 변환해야 합니다 (**MUST**).
- **R4 (이메일 고유성)**: 시스템은 이미 등록된 이메일과 동일한 이메일로 신규 회원 가입을 허용해서는 안 됩니다 (**MUST NOT**).

### 비밀번호 (RawPassword / PasswordHash)

- **R5 (원문 비밀번호 길이)**: 시스템은 가입 시 입력된 원문 비밀번호의 길이를 8자 이상 72자 이하로 제한해야 합니다 (**MUST**).
- **R6 (원문 비밀번호 문자 조합)**: 시스템은 가입 시 입력된 원문 비밀번호에 영문 대문자(`A`-`Z`) 최소 1자, 영문 소문자(`a`-`z`) 최소 1자, 숫자(`0`-`9`) 최소 1자, 특수문자(공백을 제외한 영숫자 이외 ASCII 기호) 최소 1자를 모두 포함하도록 강제해야 합니다 (**MUST**).
- **R7 (원문 비밀번호 저장 금지)**: 시스템은 원문 비밀번호를 데이터베이스에 절대 저장해서는 안 됩니다 (**MUST NOT**).
- **R8 (비밀번호 단방향 해시 저장)**: 시스템은 원문 비밀번호를 단방향 해시(`PasswordHasher`)로 변환한 비밀번호 해시만 저장해야 합니다 (**MUST**).
- **R9 (비밀번호 및 해시 노출 금지)**: 시스템은 API 응답 본문과 애플리케이션 로그에 원문 비밀번호 또는 비밀번호 해시를 포함해서는 안 됩니다 (**MUST NOT**).

### 닉네임 (Nickname)

- **R10 (닉네임 허용 문자)**: 시스템은 회원의 닉네임에 완성형 한글(`가`-`힣`)과 아라비아 숫자(`0`-`9`)만 허용해야 합니다 (**MUST**).
- **R11 (닉네임 길이)**: 시스템은 회원의 닉네임 길이를 2자 이상 20자 이하로 제한해야 합니다 (**MUST**).
- **R12 (닉네임 고유성)**: 시스템은 이미 등록된 닉네임과 동일한 닉네임으로 신규 회원 가입을 허용해서는 안 됩니다 (**MUST NOT**).

---

## 3. 규칙 강제 위치 (Enforcement Map)

| 규칙 ID | 요약                                                       | 1차 강제 위치 (도메인 / 앱)                                    | 2차 강제 위치 (경계 / DB)                                                           | 검증 테스트 위치                                                              |
| :------ | :--------------------------------------------------------- | :------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| **R1**  | 이메일 형식                                                | `Email.create()` 정적 팩토리                                   | 요청 Zod 스키마 (`z.string().email()`)                                              | `Email.test.ts`, 회원 API 테스트                                              |
| **R2**  | 이메일 254자 이하                                          | `Email.create()` 정적 팩토리                                   | 요청 Zod 스키마 (`max(254)`), DB `VARCHAR(254)`                                     | `Email.test.ts`                                                               |
| **R3**  | 이메일 공백 제거 및 소문자 정규화                          | `Email.create()` (`trim().toLowerCase()`)                      | 서비스 조회 시 `Email` 값 객체 사용                                                 | `Email.test.ts`, `MemberService.test.ts`                                      |
| **R4**  | 이메일 중복 가입 금지                                      | `MemberService` 중복 조회(`existsByEmail`)                     | Prisma `members.email` `@unique` 제약조건 및 `P2002` 예외 변환                      | `MemberService.test.ts`, `PrismaMemberRepository.db.test.ts`, 회원 API 테스트 |
| **R5**  | 원문 비밀번호 8자 이상 72자 이하                           | `RawPassword.create()` 정적 팩토리                             | 요청 Zod 스키마 (`min(8).max(72)`)                                                  | `RawPassword.test.ts`, 회원 API 테스트                                        |
| **R6**  | 원문 비밀번호 대문자·소문자·숫자·특수문자 각 1자 이상 포함 | `RawPassword.create()` 정적 팩토리                             | 요청 Zod 스키마 패턴 검증                                                           | `RawPassword.test.ts`, 회원 API 테스트                                        |
| **R7**  | 원문 비밀번호 DB 저장 금지                                 | `Member` 도메인 엔티티에 원문 비밀번호 필드 미보유             | `Member`는 `PasswordHash`만 수신, Prisma `Member` 모델에 `passwordHash` 컬럼만 정의 | `Member.test.ts`, `PrismaMemberRepository.db.test.ts`                         |
| **R8**  | 단방향 해시(`PasswordHasher`) 저장                         | `MemberService` 가입 유스케이스에서 `PasswordHasher.hash` 호출 | `PasswordHash.create()` 비어 있지 않음 검증 및 DB `NOT NULL`                        | `MemberService.test.ts`, `PasswordHash.test.ts`                               |
| **R9**  | 응답 및 로그에 비밀번호·해시 미포함                        | 응답 DTO 직렬화 함수에 비밀번호 필드 미정의                    | `PasswordHash.toString()`·`toJSON()` 마스킹 및 `Member.toString()` 제외             | `PasswordHash.test.ts`, `Member.test.ts`, 회원 API 테스트                     |
| **R10** | 닉네임 한글(`가`-`힣`) + 숫자(`0`-`9`)만 허용              | `Nickname.create()` (`^[가-힣0-9]+$`)                          | 요청 Zod 스키마 패턴 검증                                                           | `Nickname.test.ts`, 회원 API 테스트                                           |
| **R11** | 닉네임 2자 이상 20자 이하                                  | `Nickname.create()` 정적 팩토리                                | 요청 Zod 스키마 (`min(2).max(20)`), DB `VARCHAR(20)`                                | `Nickname.test.ts`, 회원 API 테스트                                           |
| **R12** | 닉네임 중복 가입 금지                                      | `MemberService` 중복 조회(`existsByNickname`)                  | Prisma `members.nickname` `@unique` 제약조건 및 `P2002` 예외 변환                   | `MemberService.test.ts`, `PrismaMemberRepository.db.test.ts`, 회원 API 테스트 |
