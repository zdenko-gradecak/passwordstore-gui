// Run through `npm run test:e2e`, which creates the sandbox these tests need.
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/e2e/**/*.e2e.js'],
  cacheDirectory: '<rootDir>/node_modules/.cache/jest-e2e',
};
