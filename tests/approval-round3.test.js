import test from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from '../src/project-state.js';
import { prepareClientReview, inspectClientDecision, recordClientDecision } from '../src/client-approval.js';

test('client decisions are bound to the prepared revision and recorded once', () => {
  const analysis = { decisions: [], points: [] };
  const project = createProject('Example <script>', 'Build a site.', analysis);
  const prepared = prepareClientReview(project, { deliverables: 'A site <b>now</b>' });
  assert.ok(prepared.html.includes('&lt;script&gt;'));
  const input = { version: 1, projectId: project.id, requestId: prepared.request.id,
    revisionId: prepared.request.revisionId, decision: 'approved', name: 'Client',
    comments: 'Looks good', decidedAt: new Date().toISOString() };
  const checked = inspectClientDecision(prepared.project, input);
  const recorded = recordClientDecision(prepared.project, checked);
  assert.equal(recorded.approvalRequests[0].status, 'approved');
  assert.equal(recorded.approvalRequests[0].revisionId, prepared.request.revisionId);
  assert.throws(() => inspectClientDecision(recorded, input));
  assert.throws(() => inspectClientDecision(prepared.project, { ...input, revisionId: 'other' }));
});
