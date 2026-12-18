# 구현 계획서 06 — 회원 탈퇴 (Member Withdrawal)

이 문서는 `blog-system-node`의 회원 탈퇴(소프트 삭제, `NULL` 비식별화, 이벤트 기반 전 기기 토큰 폐기, 탈퇴 작성자 표기) 구현 순서, 단계별 체크리스트, 단계별 검증 항목을 정의합니다.

---

## 구현 단계 (Baby Steps)

### Phase 0: 회원 탈퇴 설계 문서 작성 및 정책 확정

- **연관 문서**: `docs/domain/06-member-withdrawal.md`, `docs/spec/06-member-withdrawal.md`, `docs/adr/0011-member-soft-delete-anonymization-and-withdrawal.md`, `docs/plan/06-member-withdrawal.md`
- **체크리스트**:
  - [x] 탈퇴 방식(소프트 삭제 + `NULL` 비식별화, 재가입 허용)과 기존 게시글·댓글 처리(보존 + `"탈퇴한 회원"` 표기) 정책을 사용자와 확정한다.
  - [x] 보편 언어, 불변식(`R40`–`R45`), 오류 코드 확장(`MEMBER_ALREADY_WITHDRAWN`, `INVALID_MEMBER_STATE`), 강제 위치 표를 `docs/domain/06-member-withdrawal.md`에 작성한다.
  - [x] `DELETE /api/v1/members/me` API 명세와 인수 조건(`AC77`–`AC88`)을 `docs/spec/06-member-withdrawal.md`에 작성한다.
  - [x] 채택·탈락 대안과 근거를 `docs/adr/0011-member-soft-delete-anonymization-and-withdrawal.md`에 기록한다.
  - [x] 단계별 구현·검증 체크리스트를 `docs/plan/06-member-withdrawal.md`에 작성한다.
- **단계 검증 항목**:
  - 4개 문서 모두 RFC 2119와 ASD-STE100 원칙을 준수해야 합니다 (**MUST**).
  - `npm run format:check`가 통과해야 합니다 (**MUST**).

### Phase 1: `Member` 도메인 모델 탈퇴 상태·비식별화 확장

- **연관 규칙**: `R40`, `R42`, `R43`, `R45`
- **체크리스트**:
  - [x] `src/member/domain/MemberErrorCode.ts`에 `MEMBER_ALREADY_WITHDRAWN`과 `INVALID_MEMBER_STATE`를 추가하고, `src/member/domain/MemberStatus.ts`와 `WITHDRAWN_MEMBER_NICKNAME` 상수를 정의한다.
  - [x] `src/member/domain/Member.ts`에 `status`, `withdrawnAt`, `isActive()`, `isWithdrawn()`, `withdraw(now)`를 추가하고 `reconstitute()`, `changeNickname()`, `changePassword()`, `toString()`, `toJSON()`이 `ACTIVE`/`WITHDRAWN` 불변식(`R40`, `R43`)을 강제하도록 확장한다.
  - [x] `src/member/domain/MemberRepository.ts`에 활성 회원 전용 조회 메서드 `findActiveById(id)`를 추가한다.
  - [x] `tests/member/domain/Member.test.ts`에 탈퇴 전이, `NULL` 비식별화, 탈퇴 상태 복원, 잘못된 상태·필드 조합 복원 실패, 탈퇴 후 변경·재탈퇴 차단 단위 테스트를 추가한다.
- **단계 검증 항목**:
  - `src/member/domain/**`가 외부 계층이나 프레임워크에 의존하지 않아야 합니다 (**MUST**).
  - `npm run check`와 `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 2: Prisma `members` 탈퇴 스키마 마이그레이션 및 저장소 구현 확장

- **연관 규칙 및 인수 조건**: `R40`, `R42`, `AC77`, `AC86`
- **체크리스트**:
  - [x] `prisma/schema.prisma`의 `MemberRecord`에서 `email`, `nickname`, `passwordHash`를 nullable로 변경하고 `status`(`@default("ACTIVE")`)와 `withdrawnAt`을 추가한다.
  - [x] 정방향 마이그레이션(`add_member_withdrawal`)을 생성하여 개발 DB(`blogdb`)와 테스트 DB(`blogdb_test`) 양쪽에 적용한다.
  - [x] `src/member/infrastructure/InMemoryMemberRepository.ts`와 `src/member/infrastructure/PrismaMemberRepository.ts`에서 `status`, `withdrawnAt`, `NULL` 컬럼 매핑, `findActiveById(id)`, 활성 회원 기준 `existsByEmail`·`existsByNickname`·`findByEmail`을 구현한다.
  - [x] `tests/member/infrastructure/InMemoryMemberRepository.test.ts`, `PrismaMemberRepository.test.ts`, `PrismaMemberRepository.db.test.ts`에 탈퇴 저장·복원, `findActiveById` 제외, 동일 이메일·닉네임 다중 탈퇴 후 재가입(`UNIQUE` + `NULL` 공존) 테스트를 추가한다.
- **단계 검증 항목**:
  - 실제 MySQL `8.4`에서 탈퇴 행 2건 이상 `NULL` 공존 및 동일 이메일·닉네임 재가입을 검증해야 합니다 (**MUST**).
  - `npm run check`와 `npm run test:db`가 통과해야 합니다 (**MUST**).

### Phase 3: 회원 탈퇴 유스케이스, 전 기기 토큰 폐기 이벤트 및 인증·게시글·댓글 연동

- **연관 규칙 및 인수 조건**: `R41`, `R42`, `R44`, `R45`, `AC77`–`AC87`
- **체크리스트**:
  - [x] `src/member/application/MemberWithdrawnEvent.ts`에 `MemberWithdrawnEvent`, `MemberWithdrawnEventPublisher`, `NoopMemberWithdrawnEventPublisher`를 정의한다.
  - [x] `src/member/application/MemberService.ts`에 `withdraw(memberId, currentRawPassword)`를 구현하고, `findById`·`changeNickname`·`changePassword`가 `findActiveById()`를 사용하도록 전환한다.
  - [x] `src/auth/application/RefreshTokenRevocationEventListener.ts`가 `MemberWithdrawnEventPublisher`도 함께 구현하도록 확장하고, `src/auth/application/AuthService.ts`가 `findActiveById()`와 활성 회원 비밀번호 해시 검증으로 탈퇴 회원의 로그인·재발급을 차단하도록 갱신한다.
  - [x] `src/post/application/PostService.ts`와 `src/comment/application/CommentService.ts`에서 쓰기(작성·수정·삭제) 시 `findActiveById()`로 탈퇴 회원의 잔여 액세스 토큰을 차단하고(`AC85`), 공개 조회(단건·목록) 시 탈퇴·미존재 작성자의 `authorNickname`을 `"탈퇴한 회원"`으로 반환하도록 갱신한다(`AC87`).
  - [x] `tests/member/application/MemberService.test.ts`, `tests/auth/application/RefreshTokenRevocationEventListener.test.ts`, `tests/auth/application/AuthService.test.ts`, `tests/post/application/PostService.test.ts`, `tests/comment/application/CommentService.test.ts`, `tests/common/infrastructure/PrismaTransactionManager.db.test.ts` 테스트를 확장한다.
- **단계 검증 항목**:
  - `dependency-cruiser`에서 순환 의존과 계층 경계 위반이 0건이어야 합니다 (**MUST**).
  - `npm run check`, `npm run test:db`, `npm run mutate`가 통과해야 합니다 (**MUST**).

### Phase 4: 회원 탈퇴 웹 API (`DELETE /api/v1/members/me`) 및 조합 루트 연결

- **연관 인수 조건**: `AC77`–`AC88`
- **체크리스트**:
  - [x] `src/member/web/memberSchemas.ts`에 `withdrawMemberRequestSchema`를 추가하고, `src/member/web/MemberController.ts`에 `withdraw` 핸들러(`204 No Content`)를 추가한다.
  - [x] `src/member/web/memberRouter.ts`에 `DELETE /me`(`authenticateJwt` 보호)를 등록하고, `src/server.ts` 조합 루트에서 `MemberService`에 `RefreshTokenRevocationEventListener`를 `memberWithdrawnEventPublisher`로 주입한다.
  - [x] `tests/member/web/MemberWithdrawal.api.test.ts`에 정상 탈퇴(`204`), 비밀번호 누락·불일치(`400`), 미인증·만료 토큰(`401`), 이미 탈퇴한 회원(`404`), `Set-Cookie` 미생성 및 민감 정보 비노출 검증 테스트를 작성한다.
- **단계 검증 항목**:
  - `DELETE /api/v1/members/me` 정상·예외 경로(`204`, `400`, `401`, `404`)와 보안 가드레일을 검증해야 합니다 (**MUST**).
  - `npm run check`가 통과해야 합니다 (**MUST**).

### Phase 5: 회원 탈퇴 전체 E2E 검증, 문서 정합성 대조 및 마무리

- **연관 인수 조건**: `AC1`–`AC88` 전체
- **체크리스트**:
  - [x] `tests/member/web/MemberWithdrawalFlow.e2e.test.ts`에 회원 가입 → 다중 기기 로그인 → 게시글·댓글 작성 → 회원 탈퇴(`204`) → 기존 액세스 토큰 회원 조회·프로필 수정·게시글·댓글 쓰기 차단(`404`) → 기존 리프레시 토큰 재발급 차단(`401`) → 기존 이메일 로그인 차단(`401`) → 비회원 게시글·댓글 공개 조회 시 작성자 `"탈퇴한 회원"` 표시 확인 → 동일 이메일·닉네임 재가입(`201`) 및 신규 로그인 전체 무세션 E2E 시나리오를 추가한다.
  - [x] `docs/domain/06-member-withdrawal.md`, `docs/spec/06-member-withdrawal.md`, `docs/adr/0011-member-soft-delete-anonymization-and-withdrawal.md`, `docs/plan/06-member-withdrawal.md`, `README.md`와 구현 코드 간 불일치가 없는지 대조한다.
  - [x] 구현 완료 후 커밋·PR 전 `/explain-diff` 스킬로 학습용 HTML 문서 생성을 권장한다 (**SHOULD**).
- **단계 검증 항목**:
  - 전체 `npm run check`, `npm run test:db`, `npm run mutate` 명령이 오류 0건으로 통과해야 합니다 (**MUST**).
