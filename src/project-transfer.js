import { DECISION_FIELDS } from '../server/contracts.js';

const keys = new Set(DECISION_FIELDS.map(([key]) => key));
const statuses = new Set(['Confirmed', 'Unclear', 'Missing']);

export function validateProjectSnapshot(project) {
  const decisions = project?.analysis?.decisions;
  const valid = project && typeof project.id === 'string' && project.id.length > 0 &&
    typeof project.name === 'string' && Array.isArray(decisions) && decisions.length === keys.size &&
    new Set(decisions.map((d) => d?.key)).size === keys.size &&
    decisions.every((d) => d && keys.has(d.key) && statuses.has(d.status) && typeof d.label === 'string' &&
      (d.value === null || typeof d.value === 'string') && Array.isArray(d.evidence)) &&
    Array.isArray(project.analysis.points) && Array.isArray(project.messages) && project.messages.length > 0 &&
    project.messages.every((m) => m && typeof m.id === 'string' && typeof m.text === 'string') &&
    Array.isArray(project.revisions) && project.revisions.length > 0 &&
    project.revisions.every((r) => r && typeof r.id === 'string' && Array.isArray(r.analysis?.decisions)) &&
    Array.isArray(project.changes) && project.changes.every((c) => c && keys.has(c.key) &&
      Array.isArray(c.previousRefs) && Array.isArray(c.newRefs)) &&
    Array.isArray(project.questions) && project.questions.every((q) => q && keys.has(q.key) && typeof q.text === 'string');
  if (!valid) throw new Error('This is not a valid BriefReady project snapshot.');
  return project;
}

export function parseProjectSnapshot(text) {
  if (typeof text !== 'string' || text.length > 2_000_000) throw new Error('Paste a project snapshot under 2 MB.');
  let project;
  try { project = JSON.parse(text); } catch { throw new Error('Paste valid project snapshot JSON.'); }
  return validateProjectSnapshot(project);
}
