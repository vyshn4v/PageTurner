export default {
  displayName: 'backend',
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.app.json', isolatedModules: true }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/apps/backend',
  moduleNameMapper: {
    '^@workspace/shared-types$': '<rootDir>/../../libs/shared-types/src/index.ts',
  },
};
