import { execFileSync } from 'node:child_process';

/**
 * Run by `npm install` (the "prepare" script): points git at the checks in `.githooks/`. Outside a
 * git checkout (a downloaded zip) there is nothing to set up, so it says so and carries on.
 */
try {
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' });
} catch {
  console.log('Not a git checkout: the commit checks in .githooks/ were not turned on.');
}
