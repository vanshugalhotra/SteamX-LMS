import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

/** Imports go one way: app -> features -> components -> lib. Admin, teacher and student stay apart. */
function forbidImports(folder, folders, message, exceptions = []) {
  return {
    files: [`src/${folder}/**/*.{ts,tsx}`],
    // Tests may look at both sides of a shared cache.
    ignores: ['**/*.test.*', ...exceptions],
    rules: {
      'no-restricted-imports': [
        'error',
        // Both `@/features/admin/…` and `../../admin/…`.
        { patterns: [{ regex: `^(@/|(\\.\\./)+)(features/)?(${folders})/`, message }] },
      ],
    },
  };
}

const ROLE_MESSAGE =
  'Move code that two roles use to a shared feature such as features/deliveries.';

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  forbidImports('lib', 'app|features|components', 'lib/ must not depend on the layers above it.'),
  forbidImports('components', 'app|features', 'Move a component that needs a feature into it.'),
  forbidImports('features/admin', 'teacher|student', ROLE_MESSAGE),
  forbidImports('features/student', 'admin|teacher', ROLE_MESSAGE),
  forbidImports(
    'features/teacher',
    // Teachers create students and reset passwords with the admin's own forms, as they are.
    'student|admin(?!/students/components/StudentForm|/users/components/ResetCredential)',
    ROLE_MESSAGE,
  ),
  forbidImports(
    'features/{assignments,auth,class-sections,deliveries,lesson-content}',
    'admin|teacher|student',
    ROLE_MESSAGE,
    // Shows the real student questions, so the preview can't drift away from them.
    ['src/features/assignments/components/AssignmentStudentPreview.tsx'],
  ),
]);
