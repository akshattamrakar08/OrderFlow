export default {
  '*.{ts,js,mjs}': ['eslint --fix --max-warnings=0', 'prettier --write'],
  '*.ts': [
    // Function form: tsc must check the whole project, not just the staged files.
    () => 'yarn typecheck',
    'jest --bail --passWithNoTests --findRelatedTests',
  ],
};
