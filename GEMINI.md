# blog-system-node Project Harness

이 파일은 `blog-system-node` 저장소 전용 프로젝트 하네스(실행 가드레일 및 아키텍처 기준)입니다.
전역 규칙(`~/.gemini/GEMINI.md`)과 함께 누적 적용됩니다.

## 1. 기술 스택 및 환경 고정

- 에이전트는 `blog-system-node` 백엔드를 Node.js 24 LTS, TypeScript (`strict: true`), Express 5, Prisma, Zod, `jsonwebtoken`, `bcryptjs`, Pino 로거 기준으로 구현해야 합니다 (**MUST**).
- 에이전트는 로컬 실행 환경과 데이터베이스 통합 테스트 환경에서 Docker MySQL `8.4`(`127.0.0.1:3309`)를 사용해야 합니다 (**MUST**).
- 에이전트는 빠른 단위·API 통합 테스트 및 변이 테스트를 위해 저장소 포트(`*Repository` 인터페이스)와 인메모리 구현체를 분리하여 외부 데이터베이스 없이 `npm run check`와 `npm run mutate`가 동작하도록 유지해야 합니다 (**MUST**).
- 에이전트는 소스 코드를 `src/` 아래에 도메인 중심 계층 디렉터리(`domain`, `application`, `web`, `infrastructure`)로 배치해야 합니다 (**MUST**).

## 2. 검증 게이트 (필수 실행 명령)

- 에이전트는 TypeScript 코드를 수정한 뒤 코드 포맷을 맞추기 위해 아래 명령을 실행해야 합니다 (**MUST**).
  - `npm run format`
- 에이전트는 모든 구현 단계 완료 전 Prettier 포맷 검사, ESLint 정적 분석(`--max-warnings 0`), TypeScript 타입 검사(`tsc --noEmit`), dependency-cruiser 아키텍처 검사, Vitest 단위·통합 테스트를 포함한 아래 전체 검증 명령을 통과시켜야 합니다 (**MUST**).
  - `npm run check`
- 에이전트는 도메인 모델 또는 서비스 비즈니스 로직을 구현한 뒤 아래 변이 테스트 명령을 실행하여 테스트의 결함 탐지력을 검증해야 합니다 (**MUST**).
  - `npm run mutate`
- 에이전트는 `npm run check`가 실패한 상태에서 단계 완료를 보고해서는 안 됩니다 (**MUST NOT**).

## 3. 아키텍처 경계 (dependency-cruiser 및 ESLint 강제 규칙)

모든 경계 규칙은 `.dependency-cruiser.cjs`와 `eslint.config.mjs`로 자동 검증합니다.

- 에이전트는 `src/*/domain/**` 디렉터리에서 `application`, `web`, `infrastructure`, `express`, `@prisma/client`, `zod` 모듈을 참조해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 `src/*/web/**` 디렉터리에서 `infrastructure` 디렉터리 또는 `@prisma/client`를 직접 참조해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 모든 서비스와 컨트롤러의 의존성을 생성자 주입으로 전달해야 합니다 (**MUST**).
- 에이전트는 `console.log`, `console.error`, `console.warn`을 애플리케이션 소스(`src/**`)에서 직접 호출해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 애플리케이션 로그 출력에 Pino 구조화 로거를 사용해야 합니다 (**MUST**).
- 에이전트는 `src/` 하위 모듈 사이에 순환 의존성을 만들어서는 안 됩니다 (**MUST NOT**).

## 4. 영속성 및 보안 가드레일

- 시스템은 HTTP 세션을 생성하지 않는 Stateless JWT 인증 방식을 사용해야 합니다 (**MUST**).
- 시스템은 회원의 원문 비밀번호를 단방향 해시(`PasswordHasher`, BCrypt)로만 저장해야 합니다 (**MUST**).
- 시스템은 API 응답 본문과 애플리케이션 로그에 원문 비밀번호 또는 비밀번호 해시를 포함해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 JWT 서명 키와 데이터베이스 비밀번호를 소스 코드에 하드코딩해서는 안 됩니다 (**MUST NOT**).
- 에이전트는 JWT 서명 키와 데이터베이스 비밀번호를 환경 변수(`.env`, Git 추적 제외)로 주입해야 합니다 (**MUST**).
- 시스템은 JWT 서명 검증 시 허용 알고리즘을 `HS256`으로 명시 고정해야 합니다 (**MUST**).

## 5. 테스트 및 문서 일관성 규칙

- 에이전트는 도메인 모델, 서비스 유스케이스, 컨트롤러 API를 구현할 때마다 정상 경로와 예외 경로를 검증하는 자동화 테스트를 함께 작성해야 합니다 (**MUST**).
- 에이전트는 모든 단계에서 `docs/domain/`, `docs/spec/`, `docs/adr/`, `docs/plan/`, `docs/journal/` 문서와 코드의 일관성을 유지해야 합니다 (**MUST**).
- 에이전트는 기능 단위의 구현이 완료된 뒤 PR 또는 머지 전에 `/explain-diff` 스킬을 사용하여 학습용 HTML 문서 생성을 권장합니다 (**SHOULD**).
