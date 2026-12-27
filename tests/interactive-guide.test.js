import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_STEPS, guideStepComplete, loadGuideProgress, saveGuideProgress } from '../src/guide-steps.js';

test('review guide follows actual workspace state', () => {
  const [request, review, evidence, email, approval] = GUIDE_STEPS.review;
  const empty = { request: '', hasReview: false, questionCount: 0, hasEmail: false };
  assert.equal(guideStepComplete(request, empty, {}), false);
  assert.equal(guideStepComplete(request, { ...empty, request: 'Build a site' }, {}), true);
  assert.equal(guideStepComplete(review, empty, {}), false);
  assert.equal(guideStepComplete(evidence, empty, { evidence: 'done' }), false);
  const reviewed = { ...empty, hasReview: true, questionCount: 2 };
  assert.equal(guideStepComplete(review, reviewed, {}), true);
  assert.equal(guideStepComplete(evidence, reviewed, { evidence: 'done' }), true);
  assert.equal(guideStepComplete(email, reviewed, {}), false);
  assert.equal(guideStepComplete(email, { ...reviewed, hasEmail: true }, {}), true);
  assert.equal(guideStepComplete(email, { ...reviewed, questionCount: 0 }, {}), true);
  assert.equal(guideStepComplete(approval, reviewed, { approval: 'skipped' }), true);
});

test('setup steps require explicit acknowledgement and progress survives storage', () => {
  const step = GUIDE_STEPS.setup[0];
  assert.equal(guideStepComplete(step, {}, {}), false);
  assert.equal(guideStepComplete(step, {}, { deployment: 'done' }), true);
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  const progress = { track: 'setup', positions: { setup: 1 }, checks: { 'setup:owner': { deployment: 'done' } } };
  saveGuideProgress(progress, storage);
  assert.deepEqual(loadGuideProgress(storage), progress);
  assert.deepEqual(loadGuideProgress({ getItem: () => '{' }), {});
});
