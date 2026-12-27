import test from 'node:test';
import assert from 'node:assert/strict';
import { createParticleSeeds } from '../src/particle-scene.js';
import { filterWorkflowScenes, nextWorkflowIndex, SLIDE_DURATION_MS, workflowScenes } from '../src/workflow-scenes.js';

test('particle seeds are deterministic, bounded and sized per particle', () => {
  const seeds = createParticleSeeds(128);
  assert.equal(seeds.length, 512);
  assert.deepEqual(seeds, createParticleSeeds(128));
  assert.ok(seeds.every((value) => value >= 0 && value < 1));
  assert.ok(new Set(seeds).size > 400);
});

test('workflow filters retain the correct scenes and stable ordering', () => {
  assert.deepEqual(filterWorkflowScenes('All'), workflowScenes);
  assert.deepEqual(filterWorkflowScenes('Review').map((scene) => scene.id), ['request', 'evidence']);
  assert.deepEqual(filterWorkflowScenes('Replies').map((scene) => scene.id), ['replies']);
  assert.deepEqual(filterWorkflowScenes('Approval').map((scene) => scene.id), ['approval']);
  assert.deepEqual(filterWorkflowScenes('Unknown'), []);
});

test('workflow scenes have unique ids and link to existing entry points', () => {
  assert.equal(new Set(workflowScenes.map((scene) => scene.id)).size, workflowScenes.length);
  for (const scene of workflowScenes) {
    assert.ok(['#workspace', '#guide'].includes(scene.target));
    assert.ok(scene.headline && scene.description && scene.action);
  }
});

test('slideshow advances and wraps in both directions', () => {
  assert.equal(nextWorkflowIndex(0), 1);
  assert.equal(nextWorkflowIndex(workflowScenes.length - 1), 0);
  assert.equal(nextWorkflowIndex(0, -1), workflowScenes.length - 1);
  assert.ok(SLIDE_DURATION_MS >= 5000);
});
