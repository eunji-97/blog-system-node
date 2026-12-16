/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'src/ 하위 모듈 사이에 순환 의존성을 금지합니다.',
      from: { path: '^src/' },
      to: { circular: true },
    },
    {
      name: 'domain-no-outer-layers',
      severity: 'error',
      comment: 'domain 계층은 application, web, infrastructure 계층에 의존할 수 없습니다.',
      from: { path: '^src/[^/]+/domain/' },
      to: { path: '^src/[^/]+/(application|web|infrastructure)/' },
    },
    {
      name: 'domain-no-framework-or-infra-packages',
      severity: 'error',
      comment:
        'domain 계층은 Express, Prisma, Zod, JWT, BCrypt, Pino 등 외부 프레임워크/인프라 패키지에 의존할 수 없습니다.',
      from: { path: '^src/[^/]+/domain/' },
      to: {
        path: '^node_modules/(express|@prisma|prisma|zod|jsonwebtoken|bcryptjs|pino)/',
      },
    },
    {
      name: 'web-no-infrastructure',
      severity: 'error',
      comment: 'web 계층은 infrastructure 계층 또는 Prisma 클라이언트에 직접 의존할 수 없습니다.',
      from: { path: '^src/[^/]+/web/' },
      to: { path: '(^src/[^/]+/infrastructure/|^node_modules/@prisma/)' },
    },
    {
      name: 'application-no-web',
      severity: 'error',
      comment: 'application 계층은 web 계층 또는 Express에 의존할 수 없습니다.',
      from: { path: '^src/[^/]+/application/' },
      to: { path: '(^src/[^/]+/web/|^node_modules/express/)' },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['main', 'types', 'typings'],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
