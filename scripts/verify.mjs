import path from 'node:path';
import process from 'node:process';

import { npmCommand, run } from './process-utils.mjs';

const projectRoot = path.resolve(import.meta.dirname, '..');
const tasks = [
  'format',
  'lint',
  'typecheck',
  'test:coverage',
  'test:e2e',
  'build',
  'build:cli',
  'docs:check',
];

for (const task of tasks) {
  await run(npmCommand, ['run', task], { cwd: projectRoot });
}

process.stdout.write(`Verification passed: ${tasks.join(', ')}.\n`);
