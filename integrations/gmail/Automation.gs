// Google Sheets-bound BriefReady automation. Copy this file and ProjectCore.gs into Apps Script.
var BR_PROJECT_PREFIX = 'BR_PROJECT_';

function openAutomationDashboard() {
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutputFromFile('Sidebar').setWidth(1000).setHeight(720),
    'BriefReady automation dashboard'
  );
}

function brProperties_() { return PropertiesService.getScriptProperties(); }
function brMeta_(id) {
  var raw = brProperties_().getProperty(BR_PROJECT_PREFIX + id);
  if (!raw) throw new Error('Project not linked.');
  return JSON.parse(raw);
}
function brSaveMeta_(meta) {
  meta.updatedAt = new Date().toISOString();
  brProperties_().setProperty(BR_PROJECT_PREFIX + meta.id, JSON.stringify(meta));
}
function brProject_(meta) {
  return JSON.parse(DriveApp.getFileById(meta.fileId).getBlob().getDataAsString());
}
function brSaveProject_(meta, project) {
  DriveApp.getFileById(meta.fileId).setContent(JSON.stringify(project));
}
function brBase_(value) {
  var base = String(value || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(base)) throw new Error('Enter the HTTPS origin of your deployed BriefReady app.');
  return base;
}
function brFetch_(base, path, payload) {
  var options = { method: payload ? 'post' : 'get', muteHttpExceptions: true };
  if (payload) { options.contentType = 'application/json'; options.payload = JSON.stringify(payload); }
  var response = UrlFetchApp.fetch(base + path, options);
  var code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    var error = new Error('BriefReady returned HTTP ' + code + '.');
    error.httpCode = code;
    throw error;
  }
  try { return JSON.parse(response.getContentText()); } catch (e) { throw new Error('BriefReady returned an unreadable response.'); }
}
function brAll_() {
  var values = brProperties_().getProperties();
  return Object.keys(values).filter(function(key) { return key.indexOf(BR_PROJECT_PREFIX) === 0; })
    .map(function(key) { return JSON.parse(values[key]); });
}
function brTrigger_() {
  if (!ScriptApp.getProjectTriggers().some(function(trigger) { return trigger.getHandlerFunction() === 'syncBriefReadyProjects'; })) {
    ScriptApp.newTrigger('syncBriefReadyProjects').timeBased().everyMinutes(5).create();
  }
}
function createAutomationInitialDraft(handoff, recipient) {
  var project = BriefReadyCore.validateHandoff(handoff);
  recipient = String(recipient || '').trim();
  if (!recipient || recipient.length > 320) throw new Error('Enter the client email address.');
  var email = BriefReadyCore.initialEmailDraft(project);
  if (email.subject.length > 250 || email.body.length > 20000) throw new Error('The draft is too long. Edit it in BriefReady first.');
  var draft = GmailApp.createDraft(recipient, email.subject, email.body);
  return { id: draft.getId(), subject: email.subject };
}
function linkAutomationProject(handoff, threadId, baselineMessageId, apiBase, autoDraft) {
  var project = BriefReadyCore.validateHandoff(handoff);
  var base = brBase_(apiBase || handoff.apiBase);
  var health = brFetch_(base, '/api/health');
  if (health.mode !== 'ai' || !health.analysisEnabled || !health.reviewJobs) throw new Error('Deploy the Round 3 BriefReady app with AI and review jobs enabled first.');
  var thread = GmailApp.getThreadById(String(threadId));
  if (!thread) throw new Error('Select an existing Gmail thread.');
  var messages = thread.getMessages().filter(function(message) { return !message.isDraft(); });
  if (!messages.some(function(message) { return message.getId() === String(baselineMessageId); })) {
    throw new Error('Select the last message already included in the brief.');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (brAll_().some(function(meta) { return meta.id === project.id || meta.threadId === String(threadId); })) {
      throw new Error('This project or Gmail thread is already linked.');
    }
    brTrigger_();
    var file = DriveApp.createFile('BriefReady - ' + project.name, JSON.stringify(project), MimeType.PLAIN_TEXT);
    var meta = { id: project.id, name: project.name, fileId: file.getId(), threadId: String(threadId),
      cursor: String(baselineMessageId), apiBase: base, autoDraft: Boolean(autoDraft), enabled: true,
      status: 'linked', draftState: 'none', createdAt: new Date().toISOString() };
    brSaveMeta_(meta);
    return { id: meta.id, status: meta.status };
  } finally { lock.releaseLock(); }
}
function brOwnAddresses_() {
  var primary = Session.getEffectiveUser().getEmail();
  if (!primary) throw new Error('The Google account could not be identified.');
  return [primary].concat(GmailApp.getAliases());
}
function brMakeDraft_(meta, project) {
  if (!meta.lastInboundId || !project.emailDraft || !project.questions.length) return;
  meta.draftState = 'creating';
  brSaveMeta_(meta);
  try {
    var message = GmailApp.getMessageById(meta.lastInboundId);
    var draft = message.createDraftReply(project.emailDraft.body);
    meta.draftId = draft.getId();
    meta.draftState = 'ready';
  } catch (e) {
    meta.draftState = 'needs-review';
  }
  brSaveMeta_(meta);
}
function brSyncOne_(meta) {
  if (!meta.enabled || meta.blocked) return;
  if (meta.draftState === 'creating') meta.draftState = 'needs-review';
  if (meta.autoDraft && meta.draftState === 'not-created' && meta.lastInboundId) {
    brMakeDraft_(meta, brProject_(meta));
  }
  var thread = GmailApp.getThreadById(meta.threadId);
  if (!thread) { meta.blocked = true; meta.status = 'Thread unavailable'; brSaveMeta_(meta); return; }
  var messages = thread.getMessages().filter(function(message) { return !message.isDraft(); });
  var index = messages.findIndex(function(message) { return message.getId() === meta.cursor; });
  if (index < 0) { meta.blocked = true; meta.status = 'Last processed message unavailable'; brSaveMeta_(meta); return; }
  if (!meta.pending) {
    var candidates = messages.slice(index + 1).map(function(message) { return { id: message.getId(), from: message.getFrom() }; });
    var next = BriefReadyCore.nextClientMessage(candidates, [], brOwnAddresses_());
    if (!next) {
      if (candidates.length) meta.cursor = candidates[candidates.length - 1].id;
      meta.status = 'watching';
      brSaveMeta_(meta);
      return;
    }
    meta.pending = { messageId: next.id, jobId: Utilities.getUuid(), submitted: false };
    meta.status = 'review queued';
    brSaveMeta_(meta);
  }
  var pending = meta.pending;
  var message = GmailApp.getMessageById(pending.messageId);
  if (!message) { meta.blocked = true; meta.status = 'Pending message unavailable'; brSaveMeta_(meta); return; }
  var body = message.getPlainBody().trim();
  if (!body || body.length > 12000) {
    meta.blocked = true; meta.status = 'Message is empty or exceeds 12,000 characters; review manually.'; brSaveMeta_(meta); return;
  }
  var job = pending.submitted
    ? brFetch_(meta.apiBase, '/api/review-jobs?id=' + encodeURIComponent(pending.jobId))
    : brFetch_(meta.apiBase, '/api/review-jobs', { id: pending.jobId, request: body });
  pending.submitted = true;
  if (job.status === 'failed') {
    meta.blocked = true; meta.retryFresh = true; meta.status = 'AI review failed. Retry explicitly.'; brSaveMeta_(meta); return;
  }
  meta.syncFailures = 0;
  if (job.status !== 'completed') { meta.status = 'AI review running'; brSaveMeta_(meta); return; }
  if (!job.result || job.result.mode !== 'ai') {
    meta.blocked = true; meta.retryFresh = true; meta.status = 'AI review unavailable'; brSaveMeta_(meta); return;
  }
  var project = brProject_(meta);
  project = BriefReadyCore.applyAutomatedReply(project, { body: body }, job.result, pending.jobId);
  brSaveProject_(meta, project);
  meta.cursor = pending.messageId;
  meta.lastInboundId = pending.messageId;
  meta.pending = null;
  meta.status = 'brief updated';
  meta.draftState = project.questions.length ? 'not-created' : 'not-needed';
  brSaveMeta_(meta);
  if (meta.autoDraft && project.questions.length) brMakeDraft_(meta, project);
}
function syncBriefReadyProjects() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var started = Date.now();
    brAll_().forEach(function(meta) {
      if (Date.now() - started > 240000) return;
      try { brSyncOne_(meta); }
      catch (e) {
        if (meta.pending && meta.pending.submitted && e.httpCode === 404) {
          meta.blocked = true; meta.retryFresh = true; meta.status = 'Review expired. Retry explicitly.';
        } else {
          meta.syncFailures = (meta.syncFailures || 0) + 1;
          if (meta.syncFailures >= 6 || (e.httpCode >= 400 && e.httpCode < 500 && e.httpCode !== 429 && e.httpCode !== 408)) {
            meta.blocked = true; meta.status = 'Sync paused after repeated or permanent errors. Retry explicitly.';
          } else meta.status = 'Sync temporarily unavailable. Will retry on the next run.';
        }
        brSaveMeta_(meta);
      }
    });
  } finally { lock.releaseLock(); }
}
function listAutomationProjects() {
  return brAll_().map(function(meta) {
    return { id: meta.id, name: meta.name, status: meta.status, enabled: meta.enabled, draftState: meta.draftState, updatedAt: meta.updatedAt };
  });
}
function getAutomationProject(id) {
  var meta = brMeta_(id);
  return { meta: { id: meta.id, status: meta.status, enabled: meta.enabled, blocked: Boolean(meta.blocked),
    draftState: meta.draftState, autoDraft: meta.autoDraft, updatedAt: meta.updatedAt },
    summary: BriefReadyCore.automationSummary(brProject_(meta)) };
}
function exportAutomationProject(id) { return JSON.stringify(brProject_(brMeta_(id))); }
function updateAutomationProject(id, action, changeId, choice) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var meta = brMeta_(id);
    if (action === 'pause') meta.enabled = false;
    else if (action === 'resume') { meta.enabled = true; if (!meta.blocked) meta.status = 'watching'; brTrigger_(); }
    else if (action === 'retry') {
      meta.blocked = false; meta.syncFailures = 0;
      if (meta.pending && meta.retryFresh) meta.pending = { messageId: meta.pending.messageId, jobId: Utilities.getUuid(), submitted: false };
      meta.retryFresh = false; meta.status = 'retry queued';
    }
    else if (action === 'resolve') {
      var project = BriefReadyCore.resolveAutomatedChange(brProject_(meta), changeId, choice);
      brSaveProject_(meta, project);
      meta.draftState = 'outdated'; meta.status = 'change reviewed';
    } else if (action === 'draft') {
      var current = brProject_(meta);
      if (!current.questions.length || !meta.lastInboundId) throw new Error('No follow-up draft is needed.');
      brMakeDraft_(meta, current);
    } else throw new Error('Unknown action.');
    brSaveMeta_(meta);
  } finally { lock.releaseLock(); }
  return getAutomationProject(id);
}
function recordAutomationDecision(id, requestId, decision, name, comments) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var meta = brMeta_(id);
    var project = BriefReadyCore.recordAutomatedDecision(brProject_(meta), requestId, decision, name, comments, new Date().toISOString());
    brSaveProject_(meta, project); meta.status = 'client decision recorded'; brSaveMeta_(meta);
  } finally { lock.releaseLock(); }
  return getAutomationProject(id);
}
