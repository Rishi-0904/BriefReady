import { DECISION_FIELDS } from '../server/contracts.js';
export const PROJECT_STORAGE_KEY = 'briefready.projects.v1';

export const QUESTION_TEXT = {
  deliverables: 'Which exact deliverables should be included, and how many of each?',
  features: 'Which features or user flows are essential for the first release?',
  content: 'Who will provide and approve the final copy, images and other assets, and by when?',
  deadline: 'What launch date and review milestones should we plan around?',
  responsibilities: 'Who owns each input, approval and task on both sides?',
  constraints: 'Are there budget, platform, technical or accessibility requirements to account for?',
  acceptance: 'What observable checks will define completion and approval?',
};

const PRIORITY = { deliverables: 0, deadline: 0, acceptance: 0, features: 1, content: 1, responsibilities: 1, constraints: 1 };
const FIELD_WEIGHT = { deliverables: 24, features: 20, deadline: 20, acceptance: 16, content: 8, responsibilities: 7, constraints: 5 };
const makeId = (prefix) => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`;
const cleanValue = (value) => String(value || '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const slug = (value) => String(value || '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 42) || 'item';
const sourceRefs = (decision, sourceId) => (decision.evidence || []).map((quote) => ({ quote, sourceId }));
const pointField = { Deliverable: 'deliverables', Feature: 'features', Date: 'deadline', Responsibility: 'responsibilities', Constraint: 'constraints', Acceptance: 'acceptance', Other: 'features' };

export function withStableIds(analysis, sourceId) {
  return {
    ...analysis,
    decisions: analysis.decisions.map((decision) => ({
      ...decision,
      id: `requirement-${decision.key}`,
      evidenceRefs: sourceRefs(decision, sourceId),
    })),
    points: (analysis.points || []).map((point, index) => ({ ...point, id: `requirement-${slug(point.category)}-${slug(point.title)}-${slug(point.value) || index}`, sourceId })),
  };
}

export function createProject(name, request, analysis, now = new Date().toISOString()) {
  const id = makeId('project');
  const message = { id: makeId('message'), kind: 'original', text: request.trim(), createdAt: now };
  const stableAnalysis = withStableIds(analysis, message.id);
  return {
    id,
    name: name.trim() || 'Untitled project',
    createdAt: now,
    updatedAt: now,
    messages: [message],
    analysis: stableAnalysis,
    questions: getQuestions(stableAnalysis),
    changes: [],
    revisions: [{ id: makeId('revision'), createdAt: now, messageId: message.id, analysis: stableAnalysis, changes: [], userEdits: {}, kind: 'initial-review' }],
    userEdits: {},
  };
}

function addEvidence(oldDecision, nextDecision, sourceId) {
  const refs = [...(oldDecision.evidenceRefs || []), ...sourceRefs(nextDecision, sourceId)];
  const unique = [...new Map(refs.map((ref) => [`${ref.sourceId}:${ref.quote}`, ref])).values()];
  return { evidenceRefs: unique, evidence: [...new Set(unique.map((ref) => ref.quote))] };
}

export function reconcileReply(project, reply, replyAnalysis, now = new Date().toISOString()) {
  const message = { id: makeId('message'), kind: 'client-response', text: reply.trim(), createdAt: now };
  const incoming = withStableIds(replyAnalysis, message.id);
  const previous = new Map(project.analysis.decisions.map((decision) => [decision.key, decision]));
  const next = new Map();
  const newChanges = [];

  for (const candidate of incoming.decisions) {
    const old = previous.get(candidate.key) || candidate;
    const evidence = addEvidence(old, candidate, message.id);
    if (candidate.status === 'Missing') {
      next.set(candidate.key, { ...old, ...evidence });
      continue;
    }
    if (old.status !== 'Confirmed' && candidate.status === 'Confirmed') {
      next.set(candidate.key, { ...candidate, ...evidence });
      newChanges.push({ id: makeId('change'), requirementId: old.id, key: old.key, type: 'clarified', status: 'resolved', previous: old.value, value: candidate.value, previousRefs: old.evidenceRefs || [], newRefs: sourceRefs(candidate, message.id), messageId: message.id, note: 'A later client message added a confirmed detail.' });
      continue;
    }
    if (old.status === 'Confirmed' && candidate.status === 'Confirmed' && cleanValue(old.value) !== cleanValue(candidate.value)) {
      const explicitCorrection = /\b(correction|correct(?:ion)?|instead|replace|change(?:d)? to|actually|not .{1,80} but)\b/i.test(reply);
      const change = { id: makeId('change'), requirementId: old.id, key: old.key, type: explicitCorrection ? 'modified' : 'contradictory', status: 'pending', previous: old.value, value: candidate.value, previousRefs: old.evidenceRefs || [], newRefs: sourceRefs(candidate, message.id), messageId: message.id, note: explicitCorrection ? 'The client appears to correct an earlier value. Review and accept the update.' : 'The new confirmed value differs from the earlier confirmed value. Choose which value to keep or ask the client.' };
      newChanges.push(change);
      next.set(candidate.key, { ...old, ...evidence, status: 'Unclear', value: null, note: 'A later message conflicts with this confirmed detail. Resolve the proposed change before treating it as settled.', pendingChangeId: change.id });
      continue;
    }
    if (old.status === 'Confirmed' && candidate.status === 'Confirmed') {
      newChanges.push({ id: makeId('change'), requirementId: old.id, key: old.key, type: 'unchanged', status: 'noted', previous: old.value, value: candidate.value, previousRefs: old.evidenceRefs || [], newRefs: sourceRefs(candidate, message.id), messageId: message.id, note: 'The later message repeats the confirmed value.' });
    }
    next.set(candidate.key, { ...old, ...evidence });
  }

  const existingPoints = project.analysis.points || [];
  for (const point of incoming.points) {
    const sameId = existingPoints.find((existing) => existing.id === point.id);
    const sameRequirement = existingPoints.some((existing) => existing.category === point.category && existing.title === point.title);
    if (sameId) {
      newChanges.push({ id: makeId('change'), requirementId: point.id, key: pointField[point.category] || 'features', type: 'unchanged', status: 'noted', previous: sameId.value, value: point.value, previousRefs: (sameId.evidence || []).map((quote) => ({ quote, sourceId: sameId.sourceId })), newRefs: (point.evidence || []).map((quote) => ({ quote, sourceId: message.id })), messageId: message.id, note: 'The later message repeats this requirement.' });
    } else if (!sameRequirement) {
      newChanges.push({ id: makeId('change'), requirementId: point.id, key: pointField[point.category] || 'features', type: 'new', status: 'noted', previous: null, value: point.value || point.title, previousRefs: [], newRefs: (point.evidence || []).map((quote) => ({ quote, sourceId: message.id })), messageId: message.id, note: 'A new requirement appeared in this client message.' });
    }
  }

  if (/\b(?:remove|drop|delete|cancel|take out|no longer (?:need|want|include))\b/i.test(reply)) {
    for (const point of existingPoints) {
      const target = String(point.value || point.title || '').trim();
      const mention = target.length > 2 ? reply.toLocaleLowerCase().indexOf(target.toLocaleLowerCase()) : -1;
      if (mention < 0 || newChanges.some((change) => change.type === 'removed' && change.requirementId === point.id)) continue;
      const start = Math.max(0, reply.lastIndexOf('.', mention) + 1);
      const stops = ['.', '!', '?', '\n'].map((mark) => reply.indexOf(mark, mention)).filter((index) => index >= 0);
      const end = stops.length ? Math.min(...stops) : reply.length;
      const quote = reply.slice(start, end).trim();
      newChanges.push({ id: makeId('change'), requirementId: point.id, pointId: point.id, key: pointField[point.category] || 'features', type: 'removed', status: 'pending', previous: point.value || point.title, value: 'Remove from scope', previousRefs: (point.evidence || []).map((text) => ({ quote: text, sourceId: point.sourceId })), newRefs: [{ quote, sourceId: message.id }], messageId: message.id, note: 'The client appears to remove an earlier requirement. Review the scope change before updating the brief.' });
    }
  }

  const decisions = project.analysis.decisions.map((decision) => next.get(decision.key) || decision);
  const points = [...project.analysis.points];
  for (const point of incoming.points) if (!points.some((old) => old.id === point.id)) points.push(point);
  const analysis = { ...project.analysis, decisions, points, suggestedQuestions: replyAnalysis.suggestedQuestions || [] };
  const updated = {
    ...project,
    updatedAt: now,
    messages: [...project.messages, message],
    analysis,
    questions: getQuestions(analysis),
    changes: [...project.changes, ...newChanges],
    revisions: [...project.revisions, { id: makeId('revision'), createdAt: now, messageId: message.id, analysis, changes: [...project.changes, ...newChanges], userEdits: project.userEdits || {}, kind: 'client-response' }],
  };
  return { project: updated, message, changes: newChanges };
}

export function resolveChange(project, changeId, action, now = new Date().toISOString()) {
  const change = project.changes.find((item) => item.id === changeId);
  if (!change || change.status !== 'pending' || !['accept', 'reject', 'clarify'].includes(action)) return project;
  const resolved = { ...change, status: action === 'clarify' ? 'needs-clarification' : action === 'accept' ? 'accepted' : 'rejected', userDecision: action, decidedAt: now };
  const decisions = project.analysis.decisions.map((decision) => {
    if (decision.key !== change.key || (decision.pendingChangeId !== changeId && change.type !== 'removed')) return decision;
    if (action === 'accept') return { ...decision, status: 'Confirmed', value: change.value, evidence: change.newRefs.map((ref) => ref.quote), evidenceRefs: change.newRefs, note: 'Updated after user approval.', pendingChangeId: undefined };
    if (action === 'reject') return { ...decision, status: 'Confirmed', value: change.previous, evidence: change.previousRefs.map((ref) => ref.quote), evidenceRefs: change.previousRefs, note: 'Previous value retained by user decision.', pendingChangeId: undefined };
    return { ...decision, status: 'Unclear', value: null, note: 'The client needs to clarify which value applies.', pendingChangeId: undefined };
  });
  if (change.type === 'removed' && action === 'accept') {
    const index = decisions.findIndex((decision) => decision.key === change.key);
    if (index >= 0) decisions[index] = { ...decisions[index], status: 'Missing', value: null, evidence: [], evidenceRefs: [], note: 'The earlier requirement was removed by user approval.' };
  }
  const points = change.type === 'removed' && action === 'accept' ? project.analysis.points.filter((point) => point.id !== change.pointId) : project.analysis.points;
  const analysis = { ...project.analysis, decisions, points };
  const changes = project.changes.map((item) => item.id === changeId ? resolved : item);
  return { ...project, updatedAt: now, changes, analysis, questions: getQuestions(analysis), revisions: [...project.revisions, { id: makeId('revision'), createdAt: now, messageId: change.messageId, analysis, changes, userEdits: project.userEdits || {}, userDecision: action, kind: `change-${action}` }] };
}

export function saveDraftRevision(project, userEdits, now = new Date().toISOString()) {
  return { ...project, updatedAt: now, userEdits, revisions: [...project.revisions, { id: makeId('revision'), createdAt: now, messageId: project.messages[project.messages.length - 1]?.id, analysis: project.analysis, changes: project.changes, userEdits, kind: 'brief-edited' }] };
}

export function restoreRevision(project, revisionId, now = new Date().toISOString()) {
  const revision = project.revisions.find((item) => item.id === revisionId);
  if (!revision) return project;
  const analysis = revision.analysis;
  const userEdits = revision.userEdits || {};
  const changes = revision.changes || [];
  return { ...project, updatedAt: now, analysis, userEdits, changes, questions: getQuestions(analysis), revisions: [...project.revisions, { id: makeId('revision'), createdAt: now, messageId: revision.messageId, analysis, changes, userEdits, kind: 'restore', restoredFrom: revisionId }] };
}

function clarificationQuestion(decision) {
  const prompts = {
    deliverables: 'Which deliverables and quantities should we use?',
    features: 'Which features should be included in the first release?',
    content: 'Who will supply and approve the referenced assets?',
    deadline: 'Which date or milestone is approved, and what is its reference date?',
    responsibilities: 'Who owns each of the tasks mentioned?',
    constraints: 'Which limits or platform requirements should we follow?',
    acceptance: 'What observable checks will confirm completion?',
  };
  const quotes = [...new Set(decision.evidence || [])].slice(0, 2).map((q) => '“' + q.slice(0, 110) + '”').join(' and ');
  return (prompts[decision.key] || 'Could you clarify this detail?') + (quotes ? ' The request mentions ' + quotes + '.' : '');
}

export function getQuestions(analysis) {
  return analysis.decisions.filter((decision) => decision.status !== 'Confirmed').map((decision) => ({
    key: decision.key,
    requirementId: decision.id || `requirement-${decision.key}`,
    text: analysis.suggestedQuestions?.find((question) => question.key === decision.key)?.text || (decision.status === 'Unclear' && decision.evidence?.length
      ? clarificationQuestion(decision)
      : QUESTION_TEXT[decision.key]),
    priority: PRIORITY[decision.key] === 0 ? 'High' : 'Medium',
  })).sort((a, b) => (PRIORITY[a.key] ?? 2) - (PRIORITY[b.key] ?? 2));
}

export function assessReadiness(project) {
  const decisions = project.analysis.decisions;
  const counts = Object.fromEntries(['Confirmed', 'Unclear', 'Missing'].map((status) => [status, decisions.filter((item) => item.status === status).length]));
  const pendingChanges = project.changes.filter((change) => change.status === 'pending');
  const unresolvedWeight = decisions.reduce((sum, decision) => sum + (decision.status === 'Confirmed' ? 0 : FIELD_WEIGHT[decision.key] * (decision.status === 'Unclear' ? 0.65 : 1)), 0);
  const score = Math.max(0, Math.min(100, Math.round(100 - unresolvedWeight - pendingChanges.length * 10)));
  const critical = decisions.filter((decision) => ['deliverables', 'features', 'deadline', 'acceptance'].includes(decision.key) && decision.status !== 'Confirmed');
  return { ...counts, pendingChanges: pendingChanges.length, score, label: critical.length || pendingChanges.length ? 'Needs clarification' : score >= 85 ? 'Ready to plan' : 'Mostly clear', blockers: [...critical.map((item) => `${item.label}: ${item.status.toLowerCase()}`), ...pendingChanges.map((item) => `${item.key}: proposed change needs your decision`)] };
}

export function makeEmailDraft(project, questions, detail = 'concise') {
  const subject = `A few details to confirm — ${project.name}`;
  if (!questions.length) return { subject, body: `Hi,\n\nThanks for the details. The brief looks clear from my side. I’ll review it and follow up if anything else comes up.\n\nBest,` };
  const list = questions.map((question, index) => `${index + 1}. ${question.text}`).join('\n');
  const intro = detail === 'detailed'
    ? `Hi,\n\nThanks for sharing the project details. I’m updating the brief and want to confirm a few points so I can plan the work accurately:\n\n`
    : `Hi,\n\nCould you clarify a few points so I can finalize the project brief?\n\n`;
  return { subject, body: `${intro}${list}\n\nThanks,` };
}

export function loadProjects(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage?.getItem(PROJECT_STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export function saveProjects(projects, storage = globalThis.localStorage) {
  try { storage?.setItem(PROJECT_STORAGE_KEY, JSON.stringify(projects)); return Boolean(storage); } catch { return false; }
}

export function compareRevisions(before, after) {
  if (!before || !after) return [];
  const changes = DECISION_FIELDS.map(([key, label]) => {
    const read = (revision) => {
      const decision = revision.analysis?.decisions.find((d) => d.key === key);
      return { value: revision.userEdits?.[key] || decision?.value || decision?.status || 'Missing', status: decision?.status || 'Missing' };
    };
    const a = read(before), b = read(after);
    return { key, label, before: a.value === b.value && a.status !== b.status ? a.status : a.value,
      after: a.value === b.value && a.status !== b.status ? b.status : b.value };
  }).filter((item) => item.before !== item.after);
  const oldPoints = new Map((before.analysis?.points || []).map((point) => [point.id, point]));
  const newPoints = new Map((after.analysis?.points || []).map((point) => [point.id, point]));
  for (const id of new Set([...oldPoints.keys(), ...newPoints.keys()])) {
    const a = oldPoints.get(id), b = newPoints.get(id);
    const value = (point) => point ? (point.value || point.status || point.title) : 'Not present';
    if (value(a) !== value(b) || a?.status !== b?.status) {
      changes.push({ key: 'point-' + id, label: (b || a).title,
        before: value(a) === value(b) ? a?.status : value(a), after: value(a) === value(b) ? b?.status : value(b) });
    }
  }
  return changes;
}

export function gmailComposeUrl(subject, body) {
  const params = new URLSearchParams({ view: 'cm', fs: '1', su: subject || '', body: body || '' });
  return 'https://mail.google.com/mail/?' + params.toString();
}
