import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import { analyzeLocally } from '../server/local-analysis.js';
import { createProject } from '../src/project-state.js';
import { parseProjectSnapshot } from '../src/project-transfer.js';
import { applyAutomatedReply, nextClientMessage, validateHandoff, initialEmailDraft } from '../integrations/gmail/automation-core.js';
import { prepareClientReview } from '../src/client-approval.js';

const original = 'Build a 5-page website.';
const reply = 'Launch deadline: 30 June 2027.';
const project = () => createProject('Example', original, analyzeLocally(original));

test('Apps Script and dashboard JavaScript compile', () => {
  for (const path of ['integrations/gmail/Code.gs', 'integrations/gmail/Automation.gs', 'integrations/gmail/ProjectCore.gs']) {
    assert.doesNotThrow(() => new vm.Script(readFileSync(path, 'utf8'), { filename: path }));
  }
  const html = readFileSync('integrations/gmail/Sidebar.html', 'utf8');
  assert.match(html, /completed-button/);
  assert.match(html, /Client email added/);
  assert.match(html, /Client project added/);
  assert.match(html, /sync-result-dialog/);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script]) => script);
  assert.ok(scripts.length, 'Sidebar.html should contain its client-side handlers');
  assert.equal(scripts.length, 2, 'the manual pilot and automation dashboard use separate scoped scripts');
  for (const script of scripts) assert.match(script, /const el=id=>document\.getElementById\(id\)/);
  assert.doesNotThrow(() => new vm.Script(scripts.join('\n'), { filename: 'Sidebar.html' }),
    'all sidebar script blocks must parse together in the shared Apps Script page');
});

test('handoff and snapshot validation reject incomplete projects', () => {
  const p = project();
  assert.equal(validateHandoff({ version: 1, project: p }).id, p.id);
  assert.equal(parseProjectSnapshot(JSON.stringify(p)).id, p.id);
  assert.throws(() => validateHandoff({ version: 1, project: { ...p, messages: [] } }));
  assert.throws(() => parseProjectSnapshot('{'));
  assert.throws(() => parseProjectSnapshot(JSON.stringify({ ...p, analysis: { ...p.analysis, decisions: [] } })));
});

test('thread selection skips the account and previously processed messages', () => {
  const messages = [{ id: '1', from: 'Client <client@example.com>' }, { id: '2', from: 'Me <me@example.com>' },
    { id: '3', from: 'other@example.com', isDraft: true }, { id: '4', from: 'other@example.com' }];
  assert.equal(nextClientMessage(messages, ['1'], ['me@example.com']).id, '4');
});

test('initial draft uses the reviewed email or the project questions', () => {
  const p = project();
  assert.ok(initialEmailDraft(p).body.includes(p.questions[0].text));
  p.emailDraft = { subject: 'Reviewed subject', body: 'Reviewed message' };
  assert.equal(initialEmailDraft(p).body, 'Reviewed message');
});

test('automated replies preserve evidence, update generated edits and are idempotent', () => {
  const p = project();
  p.userEdits = { deadline: 'To be confirmed.', deliverables: 'My custom scope' };
  const updated = applyAutomatedReply(p, { body: reply }, analyzeLocally(reply), 'job-1');
  assert.equal(updated.messages[0].text, original);
  assert.equal(updated.messages[1].text, reply);
  assert.equal(updated.userEdits.deliverables, 'My custom scope');
  assert.notEqual(updated.userEdits.deadline, 'To be confirmed.');
  assert.ok(updated.emailDraft.body);
  assert.equal(applyAutomatedReply(updated, { body: reply }, analyzeLocally(reply), 'job-1'), updated);
});

function createHarness() {
  const props = {}, files = new Map(), jobs = new Map(), drafts = [], forms = new Map();
  let triggers = 0, expired = false;
  function draftHandle(record) {
    return {
      getId: () => record.id,
      getMessage: () => ({ getPlainBody: () => record.body, getSubject: () => record.subject,
        getTo: () => record.recipient, getCc: () => record.cc || '', getBcc: () => record.bcc || '' }),
      update: (recipient, subject, body, options = {}) => {
        record.recipient = recipient; record.subject = subject; record.body = body;
        if (options.cc !== undefined) record.cc = options.cc;
        if (options.bcc !== undefined) record.bcc = options.bcc;
        record.updateCount = (record.updateCount || 0) + 1;
        return draftHandle(record);
      },
    };
  }
  function addDraft(record) { drafts.push(record); return draftHandle(record); }
  function makeMessage(m) { return {
    getId: () => m.id, getFrom: () => m.from, getPlainBody: () => m.body, isDraft: () => false,
    createDraftReply: (body) => addDraft({ id: 'draft-' + (drafts.length + 1), sourceMessageId: m.id,
      recipient: 'client@example.com', subject: 'Re: Example', body, cc: '', bcc: '' }),
  }; }
  const messages = [
    { id: 'baseline', from: 'me@example.com', body: original },
    { id: 'reply-1', from: 'Client <client@example.com>', body: reply },
  ].map(makeMessage);
  const file = (id) => ({
    getId: () => id, getBlob: () => ({ getDataAsString: () => files.get(id) }),
    setContent: (text) => files.set(id, text),
  });
  const lock = { waitLock() {}, tryLock: () => true, releaseLock() {} };
  function createForm(title, published) {
    assert.equal(published, false);
    const id = 'form-' + forms.size, responses = [], items = [];
    function addItem() {
      const itemId = items.length + 1;
      const item = { getId: () => itemId, setTitle() { return this; }, setHelpText() { return this; },
        setRequired() { return this; }, setChoiceValues() { return this; } };
      items.push(item); return item;
    }
    const form = { getId: () => id, getEditUrl: () => 'https://example.com/edit/' + id,
      getPublishedUrl: () => 'https://example.com/view/' + id, getResponses: () => responses,
      setDescription() {}, setConfirmationMessage() {}, addSectionHeaderItem: addItem, addTextItem: addItem,
      addMultipleChoiceItem: addItem, addParagraphTextItem: addItem,
      submit(values) {
        responses.push({ getId: () => 'response-' + responses.length, getTimestamp: () => new Date('2027-01-01T00:00:00Z'),
          getItemResponses: () => Object.entries(values).map(([key, value]) => ({
            getItem: () => items[Number(key) - 1], getResponse: () => value,
          })) });
      },
    };
    forms.set(id, form); return form;
  }
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; },
      getProperties: () => ({ ...props }),
    }) },
    DriveApp: {
      createFile: (_, text) => { const id = randomUUID(); files.set(id, text); return file(id); },
      getFileById: file,
    },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    FormApp: { create: createForm, openById: (id) => forms.get(id) },
    GmailApp: {
      getThreadById: (id) => id === 'thread' ? { getMessages: () => messages } : null,
      getMessageById: (id) => messages.find((m) => m.getId() === id), getAliases: () => [],
      getDraft: (id) => { const record = drafts.find((draft) => draft.id === id); if (!record) throw new Error('Draft not found.'); return draftHandle(record); },
      getDrafts: () => drafts.map(draftHandle),
      createDraft: (recipient, subject, body) => addDraft({ id: 'new-draft-' + (drafts.length + 1), recipient, subject, body }),
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }) },
    LockService: { getScriptLock: () => lock },
    Utilities: { getUuid: randomUUID },
    ScriptApp: {
      getProjectTriggers: () => triggers ? [{ getHandlerFunction: () => 'syncBriefReadyProjects' }] : [],
      newTrigger: () => ({ timeBased() { return this; }, everyMinutes() { return this; }, create() { triggers++; } }),
    },
    UrlFetchApp: { fetch: (url, options) => {
      let code = 200, data;
      if (url.endsWith('/api/health')) data = { mode: 'ai', analysisEnabled: true, reviewJobs: true };
      else if (options.method === 'post') {
        const input = JSON.parse(options.payload);
        if (!jobs.has(input.id)) jobs.set(input.id, { status: 'running', result: { ...analyzeLocally(input.request), mode: 'ai' } });
        data = { status: 'running' };
      } else {
        const id = new URL(url).searchParams.get('id');
        if (expired || !jobs.has(id)) { code = 404; data = {}; }
        else data = { ...jobs.get(id), status: 'completed' };
      }
      return { getResponseCode: () => code, getContentText: () => JSON.stringify(data) };
    } },
  });
  for (const path of ['integrations/gmail/ProjectCore.gs', 'integrations/gmail/Automation.gs']) {
    vm.runInContext(readFileSync(path, 'utf8'), context, { filename: path });
  }
  return { api: context, drafts, jobs, messages, forms, addMessage: (message) => messages.push(makeMessage(message)),
    getTriggers: () => triggers, expire: () => { expired = true; } };
}

test('scheduled Apps Script links, resumes and drafts once without sending', () => {
  const h = createHarness(), p = project();
  h.api.linkAutomationProject({ version: 1, project: p }, 'thread', 'baseline', 'https://example.com', true);
  assert.equal(h.getTriggers(), 1);
  const firstSync = h.api.syncBriefReadyProjects();
  assert.equal(firstSync.checked, 1);
  assert.equal(firstSync.projects[0].status, 'AI review running');
  assert.equal(firstSync.projects[0].reviewPending, true);
  assert.equal(h.api.getAutomationProject(p.id).meta.status, 'AI review running');
  const completedSync = h.api.syncBriefReadyProjects();
  assert.equal(completedSync.projects[0].replyProcessed, true, JSON.stringify(completedSync));
  assert.equal(completedSync.projects[0].draftCreated, true);
  assert.equal(completedSync.projects[0].draftState, 'ready');
  const saved = JSON.parse(h.api.exportAutomationProject(p.id));
  assert.equal(saved.messages.length, 2);
  assert.equal(saved.messages[1].text, reply);
  assert.equal(h.drafts.length, 1);
  h.api.syncBriefReadyProjects();
  assert.equal(h.drafts.length, 1);
  h.addMessage({ id: 'reply-2', from: 'Client <client@example.com>', body: 'The client will supply the copy and logo by 10 June.' });
  h.api.syncBriefReadyProjects();
  const refreshedSync = h.api.syncBriefReadyProjects();
  assert.equal(refreshedSync.projects[0].replyProcessed, true);
  assert.equal(refreshedSync.projects[0].draftAction, 'updated');
  assert.equal(h.drafts.length, 1, 'a later reply updates the managed draft instead of creating a duplicate');
  assert.equal(h.drafts[0].updateCount, 1);
  assert.equal(h.jobs.size, 2);
  h.api.updateAutomationProject(p.id, 'pause');
  assert.equal(h.api.getAutomationProject(p.id).meta.enabled, false);
  h.api.updateAutomationProject(p.id, 'resume');
  assert.equal(h.api.getAutomationProject(p.id).meta.enabled, true);
});

test('manually edited Gmail drafts are preserved and an explicit fresh draft gets a new version', () => {
  const h = createHarness(), p = project();
  h.api.linkAutomationProject({ version: 1, project: p }, 'thread', 'baseline', 'https://example.com', true);
  h.api.syncBriefReadyProjects(); h.api.syncBriefReadyProjects();
  h.drafts[0].body = 'Human-edited reply that must stay intact.';
  h.addMessage({ id: 'reply-2', from: 'Client <client@example.com>', body: 'Please use the new scope and revised dates.' });
  h.api.syncBriefReadyProjects(); h.api.syncBriefReadyProjects();
  assert.equal(h.drafts.length, 1);
  assert.equal(h.drafts[0].body, 'Human-edited reply that must stay intact.');
  assert.equal(h.api.getAutomationProject(p.id).meta.draftState, 'needs-review');
  h.api.updateAutomationProject(p.id, 'draft');
  assert.equal(h.drafts.length, 2);
  assert.equal(h.drafts[0].body, 'Human-edited reply that must stay intact.');
  assert.equal(h.api.getAutomationProject(p.id).meta.draftState, 'ready');
  assert.equal(h.api.getAutomationProject(p.id).meta.draftAction, 'created-new-version');
});

test('expired jobs pause until the owner explicitly retries', () => {
  const h = createHarness(), p = project();
  h.api.linkAutomationProject({ version: 1, project: p }, 'thread', 'baseline', 'https://example.com', false);
  h.api.syncBriefReadyProjects();
  h.expire();
  h.api.syncBriefReadyProjects();
  assert.equal(h.api.getAutomationProject(p.id).meta.blocked, true);
  h.api.updateAutomationProject(p.id, 'retry');
  assert.equal(h.api.getAutomationProject(p.id).meta.blocked, false);
  h.api.syncBriefReadyProjects();
  assert.equal(h.jobs.size, 2);
  assert.equal(h.drafts.length, 0);
});

test('later replies are processed in order and client decisions stay tied to a revision', () => {
  const h = createHarness(), p = project();
  const prepared = prepareClientReview(p, { deliverables: 'A website' });
  h.api.createAutomationInitialDraft({ version: 1, project: p }, 'client@example.com');
  assert.equal(h.drafts[0].recipient, 'client@example.com');
  h.api.linkAutomationProject({ version: 1, project: prepared.project }, 'thread', 'baseline', 'https://example.com', false);
  h.addMessage({ id: 'reply-2', from: 'client@example.com', body: 'The client will supply the copy.' });
  for (let i = 0; i < 4; i++) h.api.syncBriefReadyProjects();
  const saved = JSON.parse(h.api.exportAutomationProject(p.id));
  assert.equal(saved.messages.length, 3);
  assert.equal(saved.messages[2].text, 'The client will supply the copy.');
  assert.equal(h.jobs.size, 2);
  h.api.recordAutomationDecision(p.id, prepared.request.id, 'approved', 'Client', 'Looks good');
  const recorded = JSON.parse(h.api.exportAutomationProject(p.id)).approvalRequests[0];
  assert.equal(recorded.status, 'approved');
  assert.equal(recorded.revisionId, prepared.request.revisionId);
  assert.throws(() => h.api.recordAutomationDecision(p.id, prepared.request.id, 'approved', 'Client', ''));
});

test('hosted form responses are recorded once against the prepared revision', () => {
  const h = createHarness(), p = project();
  h.api.linkAutomationProject({ version: 1, project: p }, 'thread', 'baseline', 'https://example.com', false);
  h.api.createHostedClientReview(p.id);
  let saved = JSON.parse(h.api.exportAutomationProject(p.id));
  const request = saved.approvalRequests[0], form = h.forms.get(request.form.id);
  assert.equal(request.status, 'prepared');
  form.submit({ [request.form.nameItem]: 'Client', [request.form.decisionItem]: 'Approve this revision',
    [request.form.commentsItem]: 'Looks good' });
  h.api.syncBriefReadyProjects();
  saved = JSON.parse(h.api.exportAutomationProject(p.id));
  assert.equal(saved.approvalRequests[0].status, 'approved');
  assert.equal(saved.approvalRequests[0].revisionId, request.revisionId);
  assert.equal(saved.approvalRequests[0].clientDecision.comments, 'Looks good');
  h.api.syncBriefReadyProjects();
  assert.equal(JSON.parse(h.api.exportAutomationProject(p.id)).approvalRequests.length, 1);
});

test('hosted reviews can be linked without Gmail and later connected to a thread', () => {
  const h = createHarness(), p = project(), handoff = { version: 1, project: p };
  h.api.linkReviewProject(handoff);
  h.api.createHostedClientReview(p.id);
  h.api.syncBriefReadyProjects();
  h.api.linkAutomationProject(handoff, 'thread', 'baseline', 'https://example.com', false);
  const saved = JSON.parse(h.api.exportAutomationProject(p.id));
  assert.equal(saved.approvalRequests.length, 1);
  assert.equal(h.getTriggers(), 1);
  assert.throws(() => h.api.linkReviewProject(handoff));
});
