import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version) || process.argv[2] !== `v${version}`) {
  throw new Error(`Expected a stable tag matching package.json (v${version})`);
}

const sections = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m).slice(1);
const matches = sections.filter(section => section.split('\n', 1)[0].trim() === version);
const notes = matches[0]?.split('\n').slice(1).join('\n').trim();
if (matches.length !== 1 || !notes) {
  throw new Error(`Expected one nonempty "## ${version}" section in CHANGELOG.md`);
}
console.log(notes);
