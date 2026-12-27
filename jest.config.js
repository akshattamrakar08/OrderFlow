/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/{apps,libs,datastore,utility}/**/*.spec.ts'],
  // Nest 12 ships ES modules, so Jest must transform @nestjs packages too.
  transform: { '^.+\\.[tj]s$': '@swc/jest' },
  transformIgnorePatterns: ['/node_modules/(?!(@nestjs|jose)/)'],
  // Integration tests need the local MySQL and run via `yarn test:integration`, never in the default run or CI.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/apps/web/', '\\.integration\\.spec\\.ts$'],
  moduleNameMapper: {
    '^@datastore$': '<rootDir>/datastore/index.ts',
    '^@utility/(.*)$': '<rootDir>/utility/$1/index.ts',
  },
};
