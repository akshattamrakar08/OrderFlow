/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/{apps,libs,datastore}/**/*.spec.ts'],
  // Nest 12 ships ES modules, so Jest must transform @nestjs packages too.
  transform: { '^.+\\.[tj]s$': '@swc/jest' },
  transformIgnorePatterns: ['/node_modules/(?!@nestjs/)'],
  moduleNameMapper: { '^@datastore$': '<rootDir>/datastore/index.ts' },
};
