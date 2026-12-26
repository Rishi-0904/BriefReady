import test from 'node:test';
import assert from 'node:assert/strict';
import { refineDecisionFields } from '../server/decision-refinement.js';
import { validateReview } from '../server/analysis.js';

test('recovers an explicitly stated client asset owner', () => {
  const source = 'The client will provide the copy.';
  const review = validateReview(source, { points: [], decisions: [] });
  const content = review.decisions.find((item) => item.key === 'content');
  assert.equal(content.status, 'Confirmed');
  assert.ok(content.evidence.every((quote) => source.includes(quote)));
});

test('explicitly undecided dates are never confirmed', () => {
  const source = 'No launch date has been set.';
  const [result] = refineDecisionFields(source, [{ key: 'deadline', status: 'Confirmed', value: source, evidence: [source] }]);
  assert.equal(result.status, 'Unclear');
  assert.equal(result.value, null);
  assert.deepEqual(result.evidence, [source]);
});

test('a review task does not establish acceptance criteria', () => {
  const source = 'The client will approve the copy before release.';
  const [result] = refineDecisionFields(source, [{ key: 'acceptance', status: 'Confirmed', value: source, evidence: [source] }]);
  assert.equal(result.status, 'Missing');
});

test('explicit constraints and asset ownership remain confirmed', () => {
  const source = 'The client will supply screenshots. Support Android 12 or newer.';
  const decisions = [
    { key: 'content', status: 'Confirmed', value: 'Client supplies screenshots', evidence: ['The client will supply screenshots.'] },
    { key: 'constraints', status: 'Confirmed', value: 'Android 12 or newer', evidence: ['Support Android 12 or newer.'] },
  ];
  assert.deepEqual(refineDecisionFields(source, decisions), decisions);
});

test('conflicting dates preserve both source phrases', () => {
  const source = 'The brief says launch 1 August 2027. The tracker says 20 August 2027. Neither date is approved.';
  const [result] = refineDecisionFields(source, [{ key: 'deadline', status: 'Confirmed', value: '1 August', evidence: ['The brief says launch 1 August 2027.'] }]);
  assert.equal(result.status, 'Unclear');
  assert.equal(result.evidence.length, 2);
});

test('AI suggestions are used only for unresolved questions', async () => {
  const { getQuestions } = await import('../src/project-state.js');
  const result = getQuestions({ decisions: [
    { key: 'deadline', status: 'Unclear', evidence: ['next month'] },
    { key: 'content', status: 'Confirmed', evidence: [] },
  ], suggestedQuestions: [
    { key: 'deadline', text: 'What launch date should we use?' },
    { key: 'content', text: 'Who supplies copy?' },
  ] });
  assert.equal(result.length, 1);
  assert.equal(result[0].text, 'What launch date should we use?');
});
