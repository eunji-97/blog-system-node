# ADR-0004: 계층 디렉터리 구조와 6종 Node.js 품질 하네스 채택

- **상태**: 채택됨 (Accepted)
- **날짜**: 2026-12-16

## 1. 배경

기능이 7개 도메인 슬라이스로 확장될수록 도메인 계층이 Express, Prisma, Zod에 오염되거나 웹 컨트롤러가 저장소를 직접 호출하는 결합이 발생하기 쉽습니다.
원본 JPA `blog-system`의 6종 품질 하네스(Spotless, Checkstyle, PMD, SpotBugs, ArchUnit, PITest)와 동등한 자동 검증 게이트를 Node.js와 TypeScript 환경에 구축해야 합니다.

## 2. 채택한 대안

- 에이전트는 `src/` 아래에 도메인 중심 계층 디렉터리(`domain`, `application`, `web`, `infrastructure`)를 분리하여 배치해야 합니다 (**MUST**).
- 시스템은 아래 6종 도구를 `npm run check`와 `npm run mutate` 게이트로 구성하여 자동 검증해야 합니다 (**MUST**).
  1. **Prettier**: 일관된 코드 포맷 자동 적용 및 검사
  2. **ESLint** (`typescript-eslint` strict, `no-console`, 복잡도 규칙, `--max-warnings 0`): 코딩 스타일, 잠재 결함, 표준 출력 직접 호출 금지 검사
  3. **TypeScript Compiler (`tsc --noEmit`, `strict: true`, `noUncheckedIndexedAccess: true`)**: 정적 타입 및 널 안전성 검사
  4. **dependency-cruiser**: `domain` 계층 순수성(`application`·`web`·`infrastructure`·`express`·`@prisma/client`·`zod` 참조 금지), `web`의 `infrastructure`·`@prisma/client` 직접 참조 금지, 모듈 순환 의존 금지 검사
  5. **Vitest + Supertest**: 단위 테스트 및 Express HTTP 통합 테스트 실행
  6. **Stryker Mutator**: 도메인·서비스 로직의 변이 테스트 실행
- 시스템은 애플리케이션 로그 출력에 Pino 구조화 로거를 사용하고 `src/**` 내 `console.*` 직접 호출을 금지해야 합니다 (**MUST**).

## 3. 탈락한 대안

1. **문서와 수동 코드 리뷰에만 아키텍처 규칙 의존**
   - 탈락 사유: 반복 구현 과정에서 import 방향 위반과 순환 의존이 육안으로 쉽게 누락된다.
2. **Jest + ts-jest 조합 채택**
   - 탈락 사유: ESM과 TypeScript 설정이 번거롭고 실행 속도가 Vitest 대비 느리다.
3. **모노레포(pnpm workspace) 기반 물리적 패키지 분리 (초기 1차 단계)**
   - 탈락 사유: 단일 백엔드 학습 프로젝트의 초기 빌드 복잡도가 이익보다 크며, 단일 패키지에서도 dependency-cruiser로 계층 경계를 충분히 강제할 수 있다.

## 4. 결정 근거 및 트레이드오프

- `npm run check` 단일 명령으로 포맷, 린트, 타입, 아키텍처 경계, 단위·통합 테스트를 동시에 검증하여 AI 협업 시 품질 회귀를 즉시 차단한다.
- 트레이드오프: 초기 설정 파일(`.dependency-cruiser.cjs`, `eslint.config.mjs`, `stryker.config.mjs`) 유지 비용이 발생하지만, 이후 7개 도메인 전체 확장 과정에서 일관된 품질 기준선으로 작동한다.
