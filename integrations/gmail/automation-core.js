import { reconcileReply, makeEmailDraft, getQuestions, resolveChange, assessReadiness, compareRevisions } from '../../src/project-state.js';
import { validateProjectSnapshot } from '../../src/project-transfer.js';
import { recordClientDecision, prepareReviewRevision } from '../../src/client-approval.js';

const address = (value) => (String(value || '').match(/<([^>]+)>/)?.[1] || String(value || '')).trim().toLowerCase();

export function nextClientMessage(messages, seenIds, ownAddresses) {
  const seen = new Set(seenIds || []);
  const own = new Set((ownAddresses || []).map(address));
  return messages.find((message) => !seen.has(message.id) && !own.has(address(message.from)) && !message.isDraft) || null;
}

export function applyAutomatedReply(project, message, analysis, jobId) {
  if (project.messages.some((item) => item.reviewJobId === jobId)) return project;
  const result = reconcileReply(project, message.body, analysis);
  refreshGeneratedEdits(project, result.project);
  result.project.messages[result.project.messages.length - 1].reviewJobId = jobId;
  result.project.questions = getQuestions(result.project.analysis);
  result.project.emailDraft = makeEmailDraft(result.project, result.project.questions);
  return result.project;
}

export function automationSummary(project) {
  return {
    name: project.name,
    decisions: project.analysis.decisions.map((d) => ({ ...d, editedValue: project.userEdits?.[d.key] || '' })),
    messages: project.messages,
    changes: project.changes,
    questions: project.questions || getQuestions(project.analysis),
    emailDraft: project.emailDraft || null,
    readiness: assessReadiness(project),
    revisions: project.revisions.map(({ id, createdAt, kind }, index) => ({ id, createdAt, kind,
      changes: index ? compareRevisions(project.revisions[index - 1], project.revisions[index]) : [] })),
    approvalRequests: project.approvalRequests || [],
  };
}

export function resolveAutomatedChange(project, changeId, action) {
  const next = resolveChange(project, changeId, action);
  refreshGeneratedEdits(project, next);
  next.questions = getQuestions(next.analysis);
  next.emailDraft = makeEmailDraft(next, next.questions);
  return next;
}

export function validateHandoff(input) {
  if (input?.version !== 1) throw new Error('Paste a valid BriefReady project handoff.');
  return validateProjectSnapshot(input.project);
}

export function initialEmailDraft(project) {
  const draft = project.emailDraft;
  if (typeof draft?.subject === 'string' && typeof draft?.body === 'string' && draft.subject.trim() && draft.body.trim()) {
    return { subject: draft.subject, body: draft.body };
  }
  return makeEmailDraft(project, project.questions || getQuestions(project.analysis));
}

export function recordAutomatedDecision(project, requestId, decision, name, comments, now) {
  const request = (project.approvalRequests || []).find((item) => item.id === requestId);
  if (!request) throw new Error('Prepared review not found.');
  return recordClientDecision(project, { requestId, revisionId: request.revisionId, decision, name, comments, decidedAt: now }, now);
}

export function prepareHostedReview(project, requestId, now) {
  const draft = Object.fromEntries(project.analysis.decisions.map((d) => [
    d.key, project.userEdits?.[d.key] || (d.status === 'Confirmed' ? d.value : '') || 'To be confirmed.',
  ]));
  return prepareReviewRevision(project, draft, requestId, now);
}

function refreshGeneratedEdits(previous, next) {
  const edits = { ...(previous.userEdits || {}) };
  const generated = (decision) => decision.status === 'Confirmed' && decision.value?.trim() ? decision.value.trim() : 'To be confirmed.';
  for (const decision of next.analysis.decisions) {
    const old = previous.analysis.decisions.find((item) => item.key === decision.key);
    if (old && edits[decision.key] === generated(old)) edits[decision.key] = generated(decision);
  }
  next.userEdits = edits;
  if (next.revisions.length > previous.revisions.length) {
    const index = next.revisions.length - 1;
    next.revisions[index] = { ...next.revisions[index], userEdits: edits };
  }
}

export { resolveChange };
