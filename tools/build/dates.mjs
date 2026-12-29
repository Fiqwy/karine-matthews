// When a page was first published and last changed, from the commits that touched its files.
// No date beats a wrong one: '' when there is no full history to read, or nothing committed yet.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const git = (...args) => {
  try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { return ''; }
};
// Half a history would date every page to the newest commit.
const whole = git('rev-parse', '--is-shallow-repository') === 'false';

export const lastChanged = (files) => whole ? git('log', '-1', '--format=%cI', '--', ...files) : '';
export const firstPublished = (file) => whole ? git('log', '--diff-filter=A', '--format=%cI', '--', file).split('\n').pop() : '';
