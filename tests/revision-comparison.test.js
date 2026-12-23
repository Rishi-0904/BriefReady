import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRevisions, getQuestions } from '../src/project-state.js';

test('compares changed decisions and edited drafts', () => {
  const before = { analysis: { decisions: [{ key: 'deadline', value: 'May', status: 'Confirmed' }] } };
  const after = { analysis: { decisions: [{ key: 'deadline', value: 'June', status: 'Confirmed' }] } };
  assert.deepEqual(compareRevisions(before, after), [{ key: 'deadline', label: 'Deadline and milestones', before: 'May', after: 'June' }]);
});

test('clarification questions reference ambiguous source wording', () => {
  const [question] = getQuestions({ decisions: [{ key: 'deadline', label: 'Deadline and milestones', status: 'Unclear', evidence: ['within a week'] }] });
  assert.match(question.text, /within a week/);
});
