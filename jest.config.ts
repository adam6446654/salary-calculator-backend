import type { Config } from 'jest';

const shared: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
  moduleNameMapper: { '^src/(.*)$': '<rootDir>/src/$1' },
  testEnvironment: 'node',
  clearMocks: true,
  restoreMocks: true,
};

const config: Config = {
  projects: [
    {
      ...shared,
      displayName: 'unit',
      testMatch: ['<rootDir>/src/**/*.spec.ts'],
    },
    {
      ...shared,
      displayName: 'integration',
      testMatch: ['<rootDir>/test/**/*.integration-spec.ts'],
    },
    {
      ...shared,
      displayName: 'e2e',
      testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
    },
  ],
  collectCoverageFrom: [
    'src/common/financial/decimal.ts',
    'src/modules/calculation/calculation.service.ts',
    'src/modules/comparison/comparison.service.ts',
    'src/modules/tax-engine/tax-engine.service.ts',
    'src/modules/tax-engine/tax-dataset-validator.ts',
    'src/modules/currency/currency.service.ts',
    'src/modules/exports/export-renderer.service.ts',
    'src/modules/admin/tax-import.service.ts',
  ],
  coverageThreshold: {
    global: { branches: 80, functions: 85, lines: 85, statements: 85 },
  },
};

export default config;
