import test from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from '../src/project-state.js';
import { analyzeLocally } from '../server/local-analysis.js';
import { evaluateFileSnapshot, readProjectFile, snapshotText } from '../src/project-file-sync.js';

function project() {
  const text = 'Build a website.';
  return createProject('Example', text, analyzeLocally(text));
}

test('file sync applies remote changes without overwriting local edits', () => {
  const base = project(), previous = snapshotText(base);
  const remote = { ...base, name: 'Remote update' };
  const local = { ...base, name: 'Local update' };
  assert.equal(evaluateFileSnapshot(base, previous, null).action, 'apply');
  assert.equal(evaluateFileSnapshot(base, previous, local).action, 'unchanged');
  assert.equal(evaluateFileSnapshot(remote, previous, base).action, 'apply');
  assert.equal(evaluateFileSnapshot(remote, previous, local).action, 'conflict');
  assert.equal(evaluateFileSnapshot(remote, previous, remote).action, 'apply');
});

test('file reads validate snapshots and reject oversized files', async () => {
  const p = project(), text = snapshotText(p);
  const handle = { getFile: async () => ({ size: text.length, text: async () => text }) };
  assert.equal((await readProjectFile(handle)).id, p.id);
  await assert.rejects(readProjectFile({ getFile: async () => ({ size: 2_000_001 }) }));
  await assert.rejects(readProjectFile({ getFile: async () => ({ size: 1, text: async () => '{' }) }));
});
