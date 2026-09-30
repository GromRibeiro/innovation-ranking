import type { Config } from 'jest';
import { pathsToModuleNameMapper } from 'ts-jest';
import ts from 'typescript';

// Path aliases (e.g. the ones added by `nest g library`) live in tsconfig.json,
// so they are read from there instead of being duplicated here.
const { config: tsconfig } = ts.readConfigFile(
  './tsconfig.json',
  ts.sys.readFile,
);
const paths = tsconfig?.compilerOptions?.paths ?? {};

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: 'src/.*\\.spec\\.ts$',
  transform: {
    // isolatedModules: false → ts-jest compila com o programa completo (e checa
    // tipos). No modo isolado, cada parâmetro injetado no construtor gera
    // `typeof X === "undefined" ? Object : X` no metadata dos decorators:
    // branches impossíveis de cobrir que distorciam a cobertura de branches.
    '^.+\\.(t|j)s$': ['ts-jest', { tsconfig: { isolatedModules: false } }],
  },
  moduleNameMapper: {
    ...pathsToModuleNameMapper(paths, { prefix: '<rootDir>/' }),
    // O client gerado do Prisma (cjs) importa `./enums.js` etc.; no Jest os
    // fontes são .ts, então o sufixo .js é removido na resolução.
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.spec.ts',
    // Helpers usados só pelos testes unitários.
    '!src/**/*.test-utils.ts',
    '!src/generated/**',
    '!src/main.ts',
    // Entrada do CLI (equivalente ao main.ts): a lógica está em recalculate.command.ts.
    '!src/cli/recalculate-scores.ts',
    '!src/**/*.module.ts',
    '!src/**/*.dto.ts',
    '!src/**/*.types.ts',
    '!src/**/*.constants.ts',
  ],
  coverageDirectory: './coverage',
  // Mínimos do CLAUDE.md (o build falha abaixo deles). Globs valem por arquivo.
  coverageThreshold: {
    global: { statements: 70, branches: 70, functions: 70, lines: 70 },
    './src/**/*.service.ts': {
      statements: 80,
      branches: 80,
      functions: 80,
      lines: 80,
    },
    './src/scoring/': { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
  coverageReporters: ['text', 'text-summary', 'lcov'],
  // Decorators do class-transformer/class-validator exigem o polyfill.
  setupFiles: ['reflect-metadata'],
  setupFilesAfterEnv: ['<rootDir>/test/require-assertions.ts'],
  testEnvironment: 'node',
};

export default config;
