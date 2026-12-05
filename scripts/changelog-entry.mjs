// Prints one version's entry from CHANGELOG.md (the release workflow's notes).
//   node scripts/changelog-entry.mjs 0.1.0
import { readFileSync } from 'node:fs';

const version = process.argv[2];
const lines = readFileSync('CHANGELOG.md', 'utf8').split('\n');
const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
if (!version || start < 0) {
  console.error(`CHANGELOG.md has no entry for ${version}`);
  process.exit(1);
}
const rest = lines.slice(start + 1);
const end = rest.findIndex((line) => line.startsWith('## [') || /^\[[^\]]+\]: /.test(line));
console.log(rest.slice(0, end < 0 ? undefined : end).join('\n').trim());
