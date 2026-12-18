# ADR-0011: 회원 소프트 삭제, NULL 비식별화, 이벤트 기반 전 기기 토큰 폐기 및 탈퇴 작성자 표기

- **상태**: 채택됨 (Accepted — 원본 JPA `blog-system` `ADR-0008`·`ADR-0009` 정책 계승)
- **날짜**: 2026-12-18

## 1. 배경

회원 가입·인증·리프레시 토큰 회전·프로필 수정·게시글 CRUD·댓글 CRUD와 무-FK 애그리거트 ID 간접 참조(`ADR-0010`)가 완성되어 **회원 탈퇴(Member Withdrawal)** 기능을 도입해야 합니다.
탈퇴 시 개인정보(이메일·닉네임·비밀번호 해시)를 즉시 파기해 동일 이메일·닉네임 재가입을 허용하면서도, 탈퇴 감사 시각과 기존 게시글·댓글 콘텐츠를 보존하고, `ADR-0004`의 `auth → member` 단방향 의존을 위반하지 않고 전 기기 리프레시 토큰을 원자적으로 폐기하는 구조를 확정해야 합니다.

## 2. 채택한 대안

- 시스템은 회원 탈퇴에 **소프트 삭제(`MemberStatus.WITHDRAWN`, UTC `withdrawnAt`) + `NULL` 비식별화**를 적용하여 `members` 행의 `email`, `nickname`, `password_hash`를 `NULL`로 변경해야 합니다 (**MUST**).
- 시스템은 회원 탈퇴 엔드포인트를 `DELETE /api/v1/members/me`로 제공하고, 요청 본문에 `currentRawPassword`를 필수로 검증한 뒤 성공 시 HTTP `204 No Content`를 반환해야 합니다 (**MUST**).
- 시스템은 `MemberRepository` 포트에 활성 회원 전용 조회(`findActiveById(id)`)와 전체 상태 복원 조회(`findById(id)`)를 분리하여, 인증·프로필·탈퇴·게시글 쓰기·댓글 쓰기 경로는 `findActiveById()`로 탈퇴 회원을 즉시 차단하고(`404 MEMBER_NOT_FOUND`), 공개 게시글·댓글 조회는 `findAllByIds()`/`findById()` 결과에서 탈퇴 또는 미존재 작성자의 `authorNickname`을 `"탈퇴한 회원"`으로 표시해야 합니다 (**MUST**).
- 시스템은 `src/member/application/MemberWithdrawnEvent.ts`(`MemberWithdrawnEventPublisher` 포트)를 정의하고, `MemberService.withdraw()`가 `TransactionManager.runInTransaction()` 안에서 회원 탈퇴 저장과 `MemberWithdrawnEvent` 발행을 함께 실행하도록 구성해야 합니다 (**MUST**).
- 시스템은 `src/auth/application/RefreshTokenRevocationEventListener.ts`가 `MemberPasswordChangedEventPublisher`와 함께 `MemberWithdrawnEventPublisher`도 구현하여 조합 루트(`src/server.ts`)에서 동일 트랜잭션 내 `revokeAllByMemberId(memberId)`를 동기 실행하도록 연결해야 합니다 (**MUST**).
- 시스템은 Prisma 정방향 마이그레이션으로 `members` 테이블의 `email`, `nickname`, `password_hash`를 nullable로 변경하고 `status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'`와 `withdrawn_at DATETIME(3) NULL` 컬럼을 추가해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **회원 하드 삭제 (`members` 행 물리 삭제)**
   - 탈락 사유: 탈퇴 완료 시각(`withdrawn_at`) 감사 이력이 사라지고, 기존에 존재했던 탈퇴 회원과 애초에 존재하지 않은 식별자를 운영·감사 관점에서 구분할 수 없다.
2. **소프트 삭제 + 기존 이메일·닉네임 점유 유지 또는 치환 문자열(`withdrawn_1@...`) 저장**
   - 탈락 사유: 기존 값을 유지하면 개인정보가 잔존하고 재가입이 불가능하다. 치환 문자열을 저장하면 `Nickname` 도메인 규칙(한글·숫자 2–20자)과 충돌할 위험이 있고 `PasswordHash`에 가짜 값을 남겨야 한다. MySQL `UNIQUE` 인덱스는 다수의 `NULL` 행 공존을 표준 SQL 규약으로 지원하므로 `NULL` 비식별화가 값 객체 불변식과 재가입 요구사항을 모두 가장 깔끔하게 만족한다.
3. **탈퇴 시 해당 회원이 작성한 게시글·댓글까지 일괄 영구 삭제**
   - 탈락 사유: 타인의 댓글이 달린 공개 블로그 게시글이 작성자 탈퇴와 함께 일괄 소실되는 부작용이 크며, 원본 JPA 프로젝트(`ADR-0009`)의 `"탈퇴한 회원"` 보존 정책과 일치하지 않는다.
4. **현재 비밀번호 확인 생략 (액세스 토큰만으로 탈퇴 허용)**
   - 탈락 사유: 탈취된 액세스 토큰만으로 영구 탈퇴가 실행될 위험이 있으며, 비밀번호 변경(`ADR-0007`)의 본인 확인 보안 기준과 일관되지 않는다.
5. **`MemberService`에서 `RefreshTokenRepository` 직접 주입**
   - 탈락 사유: `auth` 슬라이스가 이미 `member` 슬라이스에 의존하므로 `member → auth` 직접 참조는 순환 의존을 유발하여 `ADR-0004`의 `dependency-cruiser` `no-circular` 규칙을 위반한다.

## 4. 결정 근거 및 트레이드오프

- `MemberWithdrawnEvent` + `RefreshTokenRevocationEventListener`는 `ADR-0007`(`MemberPasswordChangedEvent`) 및 `ADR-0009`(`PostDeletedEvent`)와 동일한 의존성 역전(DIP) 이벤트 패턴이므로 `auth → member`, `post → member`, `comment → post`, `comment → member` 단방향 그래프를 유지하면서 순환 의존 0건을 보장합니다.
- `MemberRepository.findActiveById()`를 도입하면 탈퇴 직후 아직 만료되지 않은 액세스 토큰으로 들어오는 모든 보호 요청(회원 조회·수정·탈퇴, 게시글 작성·수정·삭제, 댓글 작성·수정·삭제)을 Stateless JWT 원칙을 깨지 않고도 즉시 `404 MEMBER_NOT_FOUND`로 차단할 수 있습니다.
- 트레이드오프: `Member.email`, `Member.nickname`, `Member.passwordHash`의 반환 타입이 `null` 허용(`T | null`)으로 바뀌므로, 활성 회원 전용 컨텍스트(`toMemberResult`, `AuthService`, `MemberService`)에서 명시적 null 가드 또는 활성 상태 단언 헬퍼를 유지해야 합니다.
