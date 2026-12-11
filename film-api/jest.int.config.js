module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/lambda'],
  testMatch: ['**/*.int.test.ts'],
  transform: {
    '^.+\\.tsx?$': 'ts-jest'
  },
  // All files share one in-memory server, so they must not run in parallel.
  maxWorkers: 1,
  globalSetup: '<rootDir>/lambda/integration/globalSetup.ts',
  globalTeardown: '<rootDir>/lambda/integration/globalTeardown.ts',
  setupFiles: ['<rootDir>/lambda/integration/guard.ts'],
  setupFilesAfterEnv: ['<rootDir>/lambda/integration/db.ts'],
};
