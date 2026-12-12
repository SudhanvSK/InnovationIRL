// Flat config: eslint-config-expo for everything, plus import-boundary rules (plan.md 9.3, AGENTS.md rule 4).
import { createRequire } from 'node:module';
import { defineConfig } from 'eslint/config';

const require = createRequire(import.meta.url);
const expoConfig = require('eslint-config-expo/flat');

// Forbidden everywhere (plan.md 3.1 "Not allowed").
const FORBIDDEN_EVERYWHERE = [
  { name: 'react-native-paper', message: 'Not allowed (plan.md 3.1). Use the UI kit in src/components/ui.' },
  { name: 'axios', message: 'Not allowed. Use fetch.' },
  { name: 'moment', message: 'Not allowed. Use @khata/core time helpers.' },
  { name: 'dayjs', message: 'Not allowed. Use @khata/core time helpers.' },
  { name: 'lodash', message: 'Not allowed. Write a small helper.' },
  { name: 'uuid', message: 'Not allowed. Use uuidv7 from @khata/core.' },
  { name: '@react-native-async-storage/async-storage', message: 'Not allowed. Data lives in SQLite.' },
];
const FORBIDDEN_PATTERNS_EVERYWHERE = [
  { group: ['lodash/*', 'lodash.*', 'nativewind', 'tamagui', '@tamagui/*', 'redux', '@reduxjs/*', 'react-hook-form', '@nozbe/watermelondb', 'realm'], message: 'Not allowed (plan.md 3.1).' },
];

const UI_DATA_RULE = {
  group: ['expo-sqlite', 'expo-sqlite/*', '@/db', '@/db/*', '@/sync', '@/sync/*'],
  message: 'Screens, features and components read data with @/data hooks and write with @/domain. Never touch the DB or sync directly.',
};
const UI_DATA_RULE_JUDGE = {
  // No bare '@/sync' here: in gitignore-style patterns an excluded parent cannot be re-included.
  group: ['expo-sqlite', 'expo-sqlite/*', '@/db', '@/db/*', '@/sync/*', '!@/sync/judge'],
  message: 'Judge and sync screens may import only @/sync/judge from the sync layer.',
};
const CORE_RULE = {
  group: ['react', 'react/*', 'react-native', 'react-native/*', 'expo', 'expo-*', 'expo/*', '@expo/*', 'node:*'],
  message: 'packages/core is pure TypeScript: no React, React Native, Expo or node: imports (node: only in src/testing).',
};

const restrict = (patterns) => ({
  'no-restricted-imports': ['error', { paths: FORBIDDEN_EVERYWHERE, patterns: [...FORBIDDEN_PATTERNS_EVERYWHERE, ...patterns] }],
});

export default defineConfig([
  {
    ignores: [
      '**/node_modules/**',
      '**/.expo/**',
      'apps/mobile/android/**',
      'apps/mobile/ios/**',
      '**/dist/**',
      'packages/seed/out/**',
      '.github/modernize/**',
      '.claude/**',
    ],
  },
  expoConfig,
  { rules: restrict([]) },
  {
    // zod contracts export a schema and its type under the same name on purpose.
    files: ['**/*.ts', '**/*.tsx'],
    // tsc already checks module resolution (including the mobile @/* paths).
    rules: { '@typescript-eslint/no-redeclare': 'off', 'import/no-unresolved': 'off' },
  },
  {
    files: ['apps/mobile/src/{screens,features,components,security,theme}/**'],
    rules: restrict([UI_DATA_RULE]),
  },
  {
    files: ['apps/mobile/src/screens/{judge,sync}/**'],
    rules: restrict([UI_DATA_RULE_JUDGE]),
  },
  {
    files: ['packages/core/**'],
    ignores: ['packages/core/src/testing/**'],
    rules: restrict([CORE_RULE]),
  },
]);
