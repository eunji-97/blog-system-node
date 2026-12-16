# blog-system-node

기존 Spring Boot + JPA 기반 `blog-system`을 **Node.js 24 LTS + TypeScript + Express 5 + Prisma(MySQL 8.4)**로 단계별(Baby Step) 이식하며, **바이브 코딩(Vibe Coding)**과 **하네스 엔지니어링(Harness Engineering)**을 실습하는 백엔드 프로젝트입니다.

---

## 기술 스택

- **Language / Runtime**: Node.js 24 LTS, TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`)
- **Web Framework**: Express `5.x`, Zod (요청 경계 검증), Pino (구조화 로거)
- **Auth**: Stateless JWT (`jsonwebtoken`, `HS256` 고정), `bcryptjs` (`PasswordHasher`)
- **ORM / Database**: Prisma `6.x`, Docker MySQL `8.4` (`127.0.0.1:3309`, `utf8mb4`)

---

## 적용 중인 6종 품질 하네스 (Harness)

| 도구                   | 역할                                                                       | 실행 명령                                 |
| ---------------------- | -------------------------------------------------------------------------- | ----------------------------------------- |
| **Prettier**           | 자동 코드 포맷팅 및 검사                                                   | `npm run format` / `npm run format:check` |
| **ESLint**             | `typescript-eslint` strict, `no-console`, 복잡도 검사 (`--max-warnings 0`) | `npm run lint`                            |
| **TypeScript (`tsc`)** | 정적 타입 및 널 안전성 검사                                                | `npm run typecheck`                       |
| **dependency-cruiser** | 계층 경계, `domain` 순수성, 순환 의존 금지 자동 검증                       | `npm run arch`                            |
| **Vitest + Supertest** | 단위 테스트, API 통합 테스트, MySQL 저장소 통합 테스트                     | `npm run test` / `npm run test:db`        |
| **Stryker Mutator**    | 도메인·서비스 로직 변이 테스트                                             | `npm run mutate`                          |

---

## 문서 구조 (`docs/`)

- `docs/domain/`: 보편 언어(Ubiquitous Language), 금지어, 비즈니스 불변식과 강제 위치
- `docs/spec/`: API 명세 및 검증 가능한 인수 조건(AC)
- `docs/adr/`: 아키텍처 의사결정 기록 (ADR)
- `docs/plan/`: 단계별 구현·검증 체크리스트
- `docs/journal/`: 날짜별 작업 일지, 논의, 검증 결과 기록

---

## 로컬 실행 및 검증

```bash
# 1. 환경 변수 준비 (.env는 Git 추적 제외)
cp .env.example .env

# 2. Docker MySQL 8.4 기동 (127.0.0.1:3309)
docker compose up -d

# 3. 전체 품질 하네스 검증 (Prettier + ESLint + tsc + dependency-cruiser + Vitest)
npm run check

# 4. 변이 테스트 (Stryker)
npm run mutate
```
