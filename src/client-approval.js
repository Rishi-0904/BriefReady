import { DECISION_FIELDS } from '../server/contracts.js';
import { saveDraftRevision } from './project-state.js';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
const id = () => globalThis.crypto.randomUUID();

export function prepareClientReview(project, draft, now = new Date().toISOString()) {
  const prepared = prepareReviewRevision(project, draft, id(), now);
  return { ...prepared, html: renderClientReview(project, prepared.request) };
}
export function prepareReviewRevision(project, draft, requestId, now = new Date().toISOString()) {
  const revised = saveDraftRevision(project, { ...draft }, now);
  const revision = revised.revisions[revised.revisions.length - 1];
  const fields = DECISION_FIELDS.map(([key, label]) => ({ key, label, value: String(draft[key] || 'To be confirmed.') }));
  const request = { id: requestId, projectId: project.id, revisionId: revision.id, createdAt: now, status: 'prepared', fields };
  const updated = { ...revised, approvalRequests: [...(project.approvalRequests || []), request] };
  return { project: updated, request };
}
export function renderClientReview(project, request) {
  const fields = request.fields;
  const packet = { version: 1, requestId: request.id, projectId: project.id, revisionId: request.revisionId };
  const rows = fields.map((f) => '<section><h3>' + escapeHtml(f.label) + '</h3><p>' + escapeHtml(f.value) + '</p></section>').join('');
  const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BriefReady client review</title>' +
    '<style>body{font:16px system-ui;color:#172b42;background:#f4f3ed;margin:0}main{max-width:760px;margin:32px auto;padding:24px}section,form{background:white;padding:16px 20px;margin:12px 0;border-radius:10px}h3{margin:0 0 6px}p{white-space:pre-wrap;overflow-wrap:anywhere}label{display:block;margin:12px 0}input,textarea,button{font:inherit;padding:10px;max-width:100%}button{background:#087f79;color:white;border:0;border-radius:8px;cursor:pointer}</style>' +
    '<main><p>BRIEFREADY · CLIENT REVIEW</p><h1>' + escapeHtml(project.name) + '</h1><p>Please review this version of the brief and return the decision file to the project owner.</p>' + rows +
    '<form id="decision"><h2>Your decision</h2><label>Your name <input name="name" maxlength="120" required></label>' +
    '<label><input type="radio" name="decision" value="approved" required> Approve this revision</label>' +
    '<label><input type="radio" name="decision" value="changes-requested" required> Request changes</label>' +
    '<label>Comments <textarea name="comments" maxlength="2000" rows="4"></textarea></label><button>Download decision</button><p id="message" role="status"></p></form></main>' +
    '<script>const packet=' + safeJson(packet) + ';document.getElementById("decision").addEventListener("submit",function(e){e.preventDefault();const f=new FormData(this);const result={...packet,decision:f.get("decision"),name:f.get("name"),comments:f.get("comments"),decidedAt:new Date().toISOString()};const u=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="briefready-decision.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);document.getElementById("message").textContent="Decision downloaded. Return the file to the project owner."});</script></html>';
  return html;
}
export function inspectClientDecision(project, input) {
  if (!input || input.version !== 1 || input.projectId !== project.id ||
      !['approved', 'changes-requested'].includes(input.decision) ||
      typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120 ||
      typeof input.comments !== 'string' || input.comments.length > 2000 ||
      typeof input.decidedAt !== 'string' || !Number.isFinite(Date.parse(input.decidedAt))) {
    throw new Error('This decision file does not match this project or has invalid details.');
  }
  const request = (project.approvalRequests || []).find((item) => item.id === input.requestId && item.revisionId === input.revisionId);
  if (!request || !project.revisions.some((revision) => revision.id === request.revisionId)) throw new Error('This review revision was not found.');
  if (request.status !== 'prepared') throw new Error('A decision is already recorded for this review.');
  return { requestId: request.id, revisionId: request.revisionId, decision: input.decision,
    name: input.name.trim(), comments: input.comments, decidedAt: input.decidedAt };
}
export function recordClientDecision(project, decision, now = new Date().toISOString()) {
  const checked = inspectClientDecision(project, { ...decision, version: 1, projectId: project.id });
  return { ...project, updatedAt: now, approvalRequests: (project.approvalRequests || []).map((item) =>
    item.id === checked.requestId ? { ...item, status: checked.decision, clientDecision: checked, recordedAt: now } : item) };
}
export function downloadText(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
