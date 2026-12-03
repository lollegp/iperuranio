import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/release-notes.mjs', import.meta.url));

test('release notes belong only to the exact stable version and tag', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'iperuranio-release-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ version: '1.0.0' }));
  const changelog = join(cwd, 'CHANGELOG.md');
  const run = tag => spawnSync(process.execPath, [script, tag], { cwd, encoding: 'utf8' });
  writeFileSync(changelog, '## Unreleased\nLater\n## 1.0.0\n\n- Shipped\n\n## 0.1.0\nOlder\n');
  assert.equal(run('v1.0.0').stdout, '- Shipped\n');
  assert.notEqual(run('v1.0.1').status, 0);
  for (const invalid of ['## Unreleased\nLater', '## 1.0.0\n', '## 1.0.0\nA\n## 1.0.0\nB']) {
    writeFileSync(changelog, invalid);
    assert.notEqual(run('v1.0.0').status, 0);
  }
});
