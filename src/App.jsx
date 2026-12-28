import { useEffect, useMemo, useRef, useState } from 'react';
import { loadPendingReview, savePendingReview, clearPendingReview, resumeReviewJob } from './review-client.js';
import ClientApprovalPanel from './ClientApprovalPanel.jsx';
import AutomationHandoff from './AutomationHandoff.jsx';
import AutomationSnapshotImport from './AutomationSnapshotImport.jsx';
import ProjectFileSync from './ProjectFileSync.jsx';
import InteractiveGuide from './InteractiveGuide.jsx';
import BriefMotionHero from './BriefMotionHero.jsx';
import GmailAssistant from './GmailAssistant.jsx';
import { gmailComposeUrl, compareRevisions, assessReadiness, createProject, getQuestions, loadProjects, makeEmailDraft, reconcileReply, resolveChange, restoreRevision, saveDraftRevision, saveProjects } from './project-state.js';

const SAMPLE_REQUEST = 'Build a 5-page website with a contact form. We can provide the copy. Launch deadline: 30 June 2027. Tracker launch deadline: 15 July 2027.';
function Icon({ name, size = 18 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  const paths = {
    check: <><path d="m5 12 4 4L19 6" /><path d="M12 22a10 10 0 1 0-10-10" /></>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z" /><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14Z" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    refresh: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M5.5 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.5-3" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

function StatusBadge({ status }) {
  return <span className={`status-badge status-${status.toLowerCase()}`}><span className="status-dot" />{status}</span>;
}

function Citation({ quote, sourceId, onSelect, active }) {
  return <button className={`citation ${active ? 'citation-active' : ''}`} type="button" onClick={() => onSelect(quote, sourceId)} title="Show this phrase in its source message">
    <span className="quote-mark">“</span>{quote}<span className="quote-mark">”</span><Icon name="arrow" size={14} />
  </button>;
}

function SourceText({ text, selectedQuote }) {
  if (!selectedQuote) return <>{text}</>;
  const start = text.indexOf(selectedQuote);
  if (start < 0) return <>{text}</>;
  const end = start + selectedQuote.length;
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

function buildDraft(decisions) {
  return Object.fromEntries(decisions.map((decision) => [
    decision.key,
    decision.status === 'Confirmed' && decision.value?.trim() ? decision.value.trim() : 'To be confirmed.',
  ]));
}

function copyText(text, onDone) {
  if (!navigator.clipboard?.writeText) {
    onDone(false);
    return;
  }
  navigator.clipboard.writeText(text).then(onDone).catch(() => onDone(false));
}

function normalizedPagePath(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === '/guide' ? '/workspace' : path;
}


const REVIEW_DELAY_MESSAGE = 'You will get the result in a few seconds.';
const TEMPORARY_REVIEW_ERROR = 'The review service could not finish this request. It may be experiencing high traffic or a temporary deployment issue. Please try again shortly.';

async function requestReview(text) {
  let response;
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request: text }),
    });
  } catch {
    throw new Error(TEMPORARY_REVIEW_ERROR);
  }
  if (response.status >= 500 || response.status === 429) throw new Error(TEMPORARY_REVIEW_ERROR);
  let payload;
  try { payload = await response.json(); } catch { throw new Error(TEMPORARY_REVIEW_ERROR); }
  if (!response.ok) throw new Error(payload.error || 'The review could not be completed.');
  return payload;
}

export default function App() {
  const [currentPage, setCurrentPage] = useState(() => normalizedPagePath(window.location.pathname));
  const [projects, setProjects] = useState(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState(() => loadProjects()[0]?.id || null);
  const [request, setRequest] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [draft, setDraft] = useState({});
  const [questions, setQuestions] = useState([]);
  const [checkedItems, setCheckedItems] = useState({});
  const [selectedQuote, setSelectedQuote] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('local');
  const [disabled, setDisabled] = useState(false);
  const [copied, setCopied] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const [projectName, setProjectName] = useState('Client project');
  const [reply, setReply] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [emailDetail, setEmailDetail] = useState('concise');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [storageWarning, setStorageWarning] = useState('');
  const [jobsEnabled, setJobsEnabled] = useState(false);
  const [pendingReview, setPendingReview] = useState(() => loadPendingReview());
  const [reviewStage, setReviewStage] = useState('');
  const resumed = useRef(false);
  const projectsRef = useRef(projects);
  const activeIdRef = useRef(activeProjectId);
  projectsRef.current = projects;
  activeIdRef.current = activeProjectId;

  const activeProject = projects.find((item) => item.id === activeProjectId) || null;
  const projectView = currentPage.startsWith('/project/') ? currentPage.split('/')[2] || 'review' : 'review';
  const hasProjectPage = currentPage.startsWith('/project/');

  function navigate(path) {
    const target = new URL(path, window.location.origin);
    let nextPath = target.pathname.replace(/\/$/, '') || '/';
    let nextHash = target.hash;
    if (nextPath === '/guide') { nextPath = '/workspace'; nextHash ||= '#guide'; }
    window.history.pushState({}, '', `${nextPath}${target.search}${nextHash}`);
    setCurrentPage(nextPath);
    setNavOpen(false);
    window.setTimeout(() => {
      const id = target.hash ? decodeURIComponent(target.hash.slice(1)) : '';
      if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 40);
  }

  function handleAppNavigation(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    const target = new URL(link.href, window.location.href);
    if (target.origin !== window.location.origin) return;
    const hashRoutes = {
      top: '/', workspace: '/workspace', guide: '/workspace',
      features: '/about', process: '/about', principles: '/about', scope: '/about', faq: '/about',
      'review-results': '/project/review', 'project-continuity': '/project/conversation',
      'client-questions': '/project/conversation', 'client-communication': '/project/conversation',
      'client-approvals': '/project/approvals', 'automation-handoff': '/project/email',
      'project-file-sync': '/workspace', 'review-submit': '/workspace', 'project-request': '/workspace',
    };
    const route = target.hash ? hashRoutes[decodeURIComponent(target.hash.slice(1))] || target.pathname : target.pathname;
    event.preventDefault();
    navigate(`${route}${target.hash}`);
  }

  useEffect(() => {
    const onPopState = () => {
      const path = normalizedPagePath(window.location.pathname);
      if (window.location.pathname === '/guide') window.history.replaceState({}, '', '/workspace#guide');
      setCurrentPage(path);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/guide') window.history.replaceState({}, '', '/workspace#guide');
  }, []);

  useEffect(() => {
    const titles = {
      '/': 'Home', '/workspace': 'Workspace and guide', '/about': 'About BriefReady',
      '/project/review': 'Brief review', '/project/conversation': 'Client conversation',
      '/project/email': 'Email assistant', '/project/approvals': 'Client approvals',
    };
    document.title = `${titles[currentPage] || 'BriefReady'}${activeProject && currentPage.startsWith('/project/') ? ` · ${activeProject.name}` : ''} · BriefReady`;
  }, [currentPage, activeProject?.name]);

  function importAutomationSnapshot(project) {
    if (projects.some((item) => item.id === project.id) && !window.confirm('Replace the local copy of this project with the imported snapshot?')) return false;
    applySyncedProject(project, true);
    return true;
  }

  function applySyncedProject(project, select) {
    const next = [project, ...projectsRef.current.filter((item) => item.id !== project.id)];
    projectsRef.current = next;
    setProjects(next);
    if (!select && activeIdRef.current !== project.id) return;
    if (select) setActiveProjectId(project.id);
    setAnalysis(project.analysis);
    setQuestions(project.questions);
    setRequest(project.messages[0].text);
    setProjectName(project.name);
    setDraft({ ...buildDraft(project.analysis.decisions), ...(project.userEdits || {}) });
    setSelectedSourceId(project.messages[0].id);
    setSelectedQuote('');
    setCheckedItems(project.checkedItems || {});
    setEmailSubject(project.emailDraft?.subject || '');
    setEmailBody(project.emailDraft?.body || '');
    setError('');
  }

  useEffect(() => {
    if (projects.length && !saveProjects(projects)) setStorageWarning('Browser storage is unavailable or full. Export or copy this project before leaving.');
    else setStorageWarning('');
  }, [projects]);
  useEffect(() => {
    if (!activeProject) return;
    setAnalysis(activeProject.analysis);
    setQuestions(activeProject.questions || getQuestions(activeProject.analysis));
    setRequest(activeProject.messages[0]?.text || '');
    setProjectName(activeProject.name);
    setDraft({ ...buildDraft(activeProject.analysis.decisions), ...(activeProject.userEdits || {}) });
    setSelectedSourceId(activeProject.messages[0]?.id || '');
    setSelectedQuote('');
    setCheckedItems(activeProject.checkedItems || {});
    setEmailSubject(activeProject.emailDraft?.subject || '');
    setEmailBody(activeProject.emailDraft?.body || '');
  }, [activeProjectId]);

  useEffect(() => {
    fetch('/api/health').then((response) => response.json()).then((health) => {
      setMode(health.mode || 'local');
      setDisabled(!health.analysisEnabled);
      setJobsEnabled(Boolean(health.reviewJobs));
    }).catch(() => setError('The review service is not reachable. Start the local API, then try again.'));
  }, []);

  const confirmedCount = useMemo(() => analysis?.decisions.filter((item) => item.status === 'Confirmed').length || 0, [analysis]);
  const unclearCount = useMemo(() => analysis?.decisions.filter((item) => item.status === 'Unclear').length || 0, [analysis]);
  const missingCount = useMemo(() => analysis?.decisions.filter((item) => item.status === 'Missing').length || 0, [analysis]);
  const checklist = useMemo(() => {
    if (!analysis) return [];
    const extracted = analysis.points.filter((item) => item.status === 'Confirmed' && item.category === 'Deliverable');
    if (extracted.length) return extracted.map((item, index) => ({ id: item.id || `deliverable-${index}`, label: item.value || item.title, evidence: item.evidence, sourceId: item.sourceId }));
    const deliverable = analysis.decisions.find((item) => item.key === 'deliverables');
    if (deliverable?.status === 'Confirmed') return [{ id: 'deliverable-confirmed', label: deliverable.value, evidence: deliverable.evidence, evidenceRefs: deliverable.evidenceRefs }];
    return [];
  }, [analysis]);

  async function runReview(context) {
    if (!jobsEnabled) return requestReview(context.text);
    if (pendingReview) throw new Error('Resume or dismiss the pending review first.');
    const job = { ...context, id: crypto.randomUUID() };
    savePendingReview(job);
    setPendingReview(job);
    try { return { ...(await resumeReviewJob(job, setReviewStage)), reviewJobId: job.id }; }
    catch (error) {
      if (error.terminal) { clearPendingReview(); setPendingReview(null); }
      throw error;
    }
  }

  function finishReviewTracking() {
    clearPendingReview();
    setPendingReview(null);
    setReviewStage('');
  }

  async function resumePending(job) {
    if (!job) return;
    setError('');
    setLoading(job.kind === 'initial');
    setReplyLoading(job.kind === 'reply');
    try {
      const payload = await resumeReviewJob(job, setReviewStage);
      const saved = loadProjects();
      if (job.kind === 'initial') {
        const project = saved.find((item) => item.id === 'project-' + job.id) || { ...createProject(job.name, job.text, payload), id: 'project-' + job.id };
        const next = [project, ...saved.filter((item) => item.id !== project.id)];
        saveProjects(next);
        setProjects(next);
        setActiveProjectId(project.id);
        setAnalysis(project.analysis);
        setQuestions(project.questions);
        setDraft(buildDraft(project.analysis.decisions));
        setRequest(job.text);
        setProjectName(project.name);
      } else {
        const project = saved.find((item) => item.id === job.projectId);
        if (!project) { const error = new Error('The original project is no longer in this browser.'); error.terminal = true; throw error; }
        const alreadyApplied = project.messages.some((message) => message.reviewJobId === job.id);
        const result = alreadyApplied ? { project } : reconcileReply(project, job.text, payload);
        if (!alreadyApplied) {
          const message = result.project.messages.at(-1);
          message.reviewJobId = job.id;
          if (job.externalMessage) Object.assign(message, job.externalMessage);
        }
        const next = saved.map((item) => item.id === project.id ? result.project : item);
        saveProjects(next);
        setProjects(next);
        setActiveProjectId(project.id);
        setAnalysis(result.project.analysis);
        setQuestions(result.project.questions);
        setDraft({ ...buildDraft(result.project.analysis.decisions), ...(result.project.userEdits || {}) });
      }
      setMode(payload.mode || 'local');
      finishReviewTracking();
      navigate('/project/review');
    } catch (problem) {
      if (problem.terminal) finishReviewTracking();
      setError(problem.message || 'The review could not be resumed.');
    } finally { setLoading(false); setReplyLoading(false); }
  }

  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    const job = loadPendingReview();
    if (job) void resumePending(job);
  }, []);

  async function submitRequest(event) {
    event?.preventDefault();
    if (!request.trim()) {
      setError('Paste the project request before starting a review.');
      return;
    }
    setLoading(true);
    setError('');
    setAnalysis(null);
    setSelectedQuote('');
    try {
      const payload = await runReview({ kind: 'initial', text: request, name: projectName });
      const created = createProject(projectName, request, payload);
      const project = payload.reviewJobId ? { ...created, id: "project-" + payload.reviewJobId } : created;
      setProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]);
      setActiveProjectId(project.id);
      setSelectedSourceId(project.messages[0].id);
      setAnalysis(project.analysis);
      setMode(payload.mode || 'local');
      setDraft(buildDraft(payload.decisions));
      setQuestions(project.questions);
      setCheckedItems({});
      finishReviewTracking();
      navigate('/project/review');
    } catch (problem) {
      setError(problem.message || 'The review could not be completed.');
    } finally {
      setLoading(false);
    }
  }

  function updateRequest(value) {
    setRequest(value);
    if (analysis) {
      setAnalysis(null);
      setDraft({});
      setQuestions([]);
      setSelectedQuote('');
    }
  }

  function loadGuideSample() {
    if ((request.trim() || analysis) && !window.confirm('Replace the current request field with the sample? Your saved projects will remain.')) return false;
    setActiveProjectId(null); setProjectName('Sample project'); setRequest(SAMPLE_REQUEST);
    setAnalysis(null); setDraft({}); setQuestions([]); setError('');
    return true;
  }

  function selectProject(id) {
    setActiveProjectId(id);
    setError('');
    if (id) navigate('/project/review');
  }

  function updateActiveProject(update) {
    if (!activeProjectId) return;
    setProjects((current) => current.map((item) => item.id === activeProjectId ? update(item) : item));
  }

  async function submitReply(event) {
    event?.preventDefault();
    if (!activeProject || !reply.trim()) return;
    setReplyLoading(true);
    setError('');
    try {
      const payload = await runReview({ kind: 'reply', text: reply, projectId: activeProject.id });
      const result = reconcileReply(activeProject, reply, payload);
      if (payload.reviewJobId) result.project.messages.at(-1).reviewJobId = payload.reviewJobId;
      updateActiveProject(() => result.project);
      setReply('');
      setAnalysis(result.project.analysis);
      setQuestions(result.project.questions);
      setDraft({ ...buildDraft(result.project.analysis.decisions), ...(result.project.userEdits || {}) });
      setSelectedSourceId(result.message.id);
      setSelectedQuote('');
      setMode(payload.mode || mode);
      finishReviewTracking();
      navigate('/project/conversation');
    } catch (problem) {
      setError(problem.message || 'The client response could not be reviewed.');
    } finally {
      setReplyLoading(false);
    }
  }

  async function importGmailReply(email) {
    if (!activeProject || !email?.text?.trim()) throw new Error('Choose a project before adding an email.');
    if (activeProject.messages.some((message) => message.externalId === email.externalId)) {
      throw new Error('This Gmail message is already in the project history.');
    }
    setReplyLoading(true);
    setError('');
    try {
      const payload = await runReview({
        kind: 'reply',
        text: email.text,
        projectId: activeProject.id,
        externalMessage: {
          externalId: email.externalId,
          threadId: email.threadId,
          from: email.from,
          subject: email.subject,
        },
      });
      const result = reconcileReply(activeProject, email.text, payload);
      const message = result.project.messages.at(-1);
      message.externalId = email.externalId;
      message.threadId = email.threadId;
      message.from = email.from;
      message.subject = email.subject;
      message.createdAt = email.createdAt || message.createdAt;
      if (payload.reviewJobId) message.reviewJobId = payload.reviewJobId;
      updateActiveProject(() => result.project);
      setAnalysis(result.project.analysis);
      setQuestions(result.project.questions);
      setDraft({ ...buildDraft(result.project.analysis.decisions), ...(result.project.userEdits || {}) });
      setSelectedSourceId(message.id);
      setSelectedQuote('');
      setMode(payload.mode || mode);
      finishReviewTracking();
      navigate('/project/conversation');
    } finally {
      setReplyLoading(false);
    }
  }

  function decideChange(changeId, action) {
    const updated = resolveChange(activeProject, changeId, action);
    updateActiveProject(() => updated);
    setAnalysis(updated.analysis);
    setQuestions(updated.questions);
    setDraft({ ...buildDraft(updated.analysis.decisions), ...(updated.userEdits || {}) });
  }

  function selectEvidence(quote, sourceId) {
    setSelectedQuote(quote);
    if (sourceId) setSelectedSourceId(sourceId);
  }

  function saveEmailDraft() {
    if (!activeProject) return;
    const generated = makeEmailDraft(activeProject, questions, emailDetail);
    setEmailSubject(generated.subject);
    setEmailBody(generated.body);
    updateActiveProject((project) => ({ ...project, emailDraft: { ...generated, detail: emailDetail } }));
  }

  function updateQuestion(key, text) {
    const nextQuestions = questions.map((item) => item.key === key ? { ...item, text } : item);
    setQuestions(nextQuestions);
    updateActiveProject((project) => ({ ...project, questions: nextQuestions }));
  }

  function updateDraftField(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    updateActiveProject((project) => ({ ...project, userEdits: { ...(project.userEdits || {}), [key]: value } }));
  }

  function saveDraftSnapshot() {
    if (!activeProject) return;
    updateActiveProject((project) => saveDraftRevision(project, draft));
  }

  function restoreProjectRevision(revisionId) {
    const updated = restoreRevision(activeProject, revisionId);
    updateActiveProject(() => updated);
    setAnalysis(updated.analysis);
    setQuestions(updated.questions);
    setDraft({ ...buildDraft(updated.analysis.decisions), ...updated.userEdits });
  }

  function copyEmail() {
    copyText(`Subject: ${emailSubject}\n\n${emailBody}`, (success = true) => setCopied(success ? 'email' : 'failed'));
  }

  function deleteActiveProject() {
    if (!activeProjectId) return;
    if (!window.confirm('Delete this browser-local project and its history? This cannot be undone.')) return;
    const remaining = projects.filter((item) => item.id !== activeProjectId);
    setProjects(remaining);
    setActiveProjectId(remaining[0]?.id || null);
    setAnalysis(remaining[0]?.analysis || null);
    setRequest(remaining[0]?.messages[0]?.text || '');
    setQuestions(remaining[0]?.questions || []);
    setDraft(remaining[0] ? buildDraft(remaining[0].analysis.decisions) : {});
    if (!remaining.length) navigate('/workspace');
  }

  function copyBrief() {
    const body = [
      'PROJECT BRIEF',
      ...analysis.decisions.map((decision) => `${decision.label}: ${draft[decision.key] || 'To be confirmed.'}`),
      '',
      'DELIVERABLES CHECKLIST',
      ...(checklist.length ? checklist.map((item) => `${checkedItems[item.id] ? '[x]' : '[ ]'} ${item.label}`) : ['[ ] To be confirmed.']),
    ].join('\n');
    copyText(body, (success = true) => setCopied(success ? 'brief' : 'failed'));
  }

  function copyQuestions() {
    const body = questions.map((question, index) => `${index + 1}. ${question.text}`).join('\n');
    copyText(body || 'No open client questions.', (success = true) => setCopied(success ? 'questions' : 'failed'));
  }

  const statusLine = mode === 'ai' ? 'AI review · two bounded passes' : 'Local review · conservative rules';
  const currentStatusLine = analysis?.mode === 'ai' && analysis.redactedSecrets ? 'AI review · obvious credentials masked before submit' : statusLine;
  const activeSource = activeProject?.messages.find((message) => message.id === selectedSourceId) || activeProject?.messages[0] || { id: '', kind: 'original', text: request };
  const readiness = activeProject ? assessReadiness(activeProject) : null;
  const projectPageHeading = { review: 'Brief review', conversation: 'Client conversation', email: 'Email assistant', approvals: 'Client approvals' }[projectView] || 'Project review';
  const projectPageDescription = { review: 'Review the evidence and editable brief.', conversation: 'Reconcile client replies and prepare clarification questions.', email: 'Open a project email, then choose Analyze with AI to check it against the brief.', approvals: 'Collect decisions against a specific brief revision.' }[projectView] || 'Open a project area.';
  const contentHeading = { review: 'Working brief', conversation: 'Questions and draft', email: 'Project email tools', approvals: 'Review decision' }[projectView] || projectPageHeading;
  const contentDescription = { review: 'Edit confirmed details and copy the delivery checklist.', conversation: 'Review the conversation, edit questions, and prepare a clarification message.', email: 'Start with the sample inbox or Gmail search. Open an email, then choose Analyze with AI.', approvals: 'Share a revision-specific review and record the client decision.' }[projectView] || projectPageDescription;

  return <div className="app-shell" onClick={handleAppNavigation}>
    <header className="topbar">
      <a className="brand" href="/" aria-label="BriefReady home">
        <span className="brand-mark"><Icon name="check" size={19} /></span>
        <span>Brief<span>Ready</span></span>
      </a>
      <button className={`menu-button ${navOpen ? 'menu-open' : ''}`} type="button" aria-expanded={navOpen} aria-controls="site-navigation" aria-label={navOpen ? 'Close navigation menu' : 'Open navigation menu'} onClick={() => setNavOpen((open) => !open)}><span /><span /></button>
      <nav id="site-navigation" className={`site-nav ${navOpen ? 'nav-open' : ''}`} aria-label="Main navigation">
        <a href="/" aria-current={currentPage === '/' ? 'page' : undefined}>Home</a><a href="/workspace" aria-current={currentPage === '/workspace' ? 'page' : undefined}>Workspace</a><a href="/about" aria-current={currentPage === '/about' ? 'page' : undefined}>About</a>
        {activeProject && <a href="/project/review" aria-current={currentPage === '/project/review' ? 'page' : undefined}>Current project</a>}
        <a className="nav-cta" href={activeProject ? '/project/review' : '/workspace'}>{activeProject ? 'Open project' : 'Try BriefReady'} <Icon name="arrow" size={14} /></a>
      </nav>
    </header>

    <main id="top" className="page-wrap">
      {currentPage === '/' && <>
        <BriefMotionHero />
        <section className="home-start-card card-surface">
          <div><span className="tiny-label">YOUR PROJECT WORKSPACE</span><h2>Start with a client request.</h2><p>Review a brief, follow client replies, and open the email assistant from focused project pages.</p></div>
          <div><a className="primary-button" href="/workspace">Open workspace and guide <Icon name="arrow" size={16} /></a></div>
        </section>
      </>}

      {currentPage === '/workspace' && <>
      <InteractiveGuide context={{ request, hasReview: Boolean(analysis && activeProject), projectId: activeProjectId,
        questionCount: questions.length, hasEmail: Boolean(emailBody.trim()) }} onLoadSample={loadGuideSample} onNavigate={navigate} />
      <section id="workspace" className="intake-card" aria-labelledby="request-heading">
        <AutomationSnapshotImport onImport={importAutomationSnapshot} />
        <ProjectFileSync getLocalProject={(id) => projectsRef.current.find((item) => item.id === id)}
          applyProject={applySyncedProject} />
        {projects.length > 0 && <div className="project-selector card-surface">
          <label htmlFor="project-picker"><span className="tiny-label">SAVED PROJECTS · THIS BROWSER ONLY</span><select id="project-picker" value={activeProjectId || ''} onChange={(event) => selectProject(event.target.value)}>{projects.map((project) => <option value={project.id} key={project.id}>{project.name} · {project.messages.length} message{project.messages.length === 1 ? '' : 's'}</option>)}</select></label>
          <button className="secondary-button" type="button" onClick={() => { setActiveProjectId(null); setAnalysis(null); setRequest(''); setProjectName('Client project'); setDraft({}); setQuestions([]); setError(''); }}>New project</button>
          {activeProject && <button className="quiet-button" type="button" onClick={deleteActiveProject}>Delete</button>}
        </div>}
        <div className="intake-heading">
          <div className="section-number">01</div>
          <div><h2 id="request-heading">Start with their words.</h2><p>Paste one request from a chat, email or project post.</p></div>
          <button className="sample-button" type="button" onClick={() => { updateRequest(SAMPLE_REQUEST); setError(''); }}><Icon name="plus" size={15} />Load example</button>
        </div>
        <form onSubmit={submitRequest}>
          <label className="project-name-field" htmlFor="project-name">Project name<input id="project-name" value={projectName} onChange={(event) => { const value = event.target.value; setProjectName(value); updateActiveProject((project) => ({ ...project, name: value.trim() || 'Untitled project' })); }} maxLength={80} /></label>
          <label className="sr-only" htmlFor="project-request">Project request</label>
          <textarea id="project-request" value={request} onChange={(event) => updateRequest(event.target.value)} placeholder={'For example: “Build a modern website quickly.”\n\nPaste the full message here. BriefReady will keep the original wording visible while it reviews.'} maxLength={12_000} />
          <div className="intake-footer">
            <div className="privacy-hint"><Icon name="shield" size={16} /><span>{mode === 'ai' ? 'Reviews go to the configured AI provider when submitted. Project history is stored in this browser; obvious key-like credentials are masked first.' : 'Local review is active. Project history is stored in this browser only.'}</span></div>
            <div className="action-area">
              <span className="character-count">{request.length.toLocaleString()} / 12,000</span>
              <button id="review-submit" className="primary-button" type="submit" disabled={loading || disabled}>
                {loading ? <><span className="spinner" />Reviewing request</> : <>Review this request <Icon name="arrow" size={17} /></>}
              </button>
            </div>
          </div>
        </form>
        {loading && <div className="inline-warning" role="status">{reviewStage === 'verify' ? 'Verifying the review…' : REVIEW_DELAY_MESSAGE}</div>}
        {pendingReview && !loading && !replyLoading && <div className="inline-warning" role="status">A review is saved for this browser. <button type="button" className="quiet-button" onClick={() => void resumePending(pendingReview)}>Resume review</button> <button type="button" className="quiet-button" onClick={finishReviewTracking}>Dismiss tracking</button></div>}
        {disabled && <div className="inline-warning" role="status">Reviews are temporarily paused by the server.</div>}
        {error && <div className="inline-error" role="alert">{error}</div>}
      </section>

      <section id="formats" className="before-review" aria-label="Request formats">
        <span className="format-caption">ONE PASTED REQUEST CAN START AS</span>
        <div className="format-list"><span>EMAIL</span><i /><span>CHAT</span><i /><span>JOB POST</span><i /><span>MEETING NOTES</span><i /><span>CLIENT OUTLINE</span><i /><span>HANDOFF TEXT</span><a className="format-action" href="#workspace">Try it <Icon name="arrow" size={13} /></a></div>
      </section>
      </>}

      {hasProjectPage && activeProject && analysis && <section id="review-results" className="results-section">
        <div className="project-page-nav">
          <div><span className="tiny-label">PROJECT PAGES</span><strong>{activeProject.name}</strong></div>
          <nav aria-label="Project pages">
            <a href="/project/review" aria-current={projectView === 'review' ? 'page' : undefined}>Brief review</a>
            <a href="/project/conversation" aria-current={projectView === 'conversation' ? 'page' : undefined}>Client conversation</a>
            <a className="project-email-link" href="/project/email" aria-current={projectView === 'email' ? 'page' : undefined}>✦ Email assistant</a>
            <a href="/project/approvals" aria-current={projectView === 'approvals' ? 'page' : undefined}>Approvals</a>
          </nav>
        </div>
        <a className="guide-return" href="/workspace#guide">Open the interactive guide ↑</a>
        <div className="results-heading">
          <div><div className="eyebrow"><span className="eyebrow-line" />PROJECT · {projectView.toUpperCase()}</div><h2>{projectPageHeading}</h2><p>{projectPageDescription}</p></div>
          {projectView === 'review' && <button className="quiet-button" type="button" onClick={() => { setActiveProjectId(null); setAnalysis(null); setDraft({}); setQuestions([]); setCheckedItems({}); navigate('/workspace'); }}><Icon name="refresh" size={16} />Start a new request</button>}
        </div>
        {projectView === 'review' && <div className="summary-strip">
          <div className="summary-title"><span className="summary-icon"><Icon name="check" size={18} /></span><div><strong>Review complete</strong><span>{currentStatusLine}</span></div></div>
          <div className="summary-counts"><div><b className="count-confirmed">{confirmedCount}</b><span>confirmed</span></div><div><b className="count-unclear">{unclearCount}</b><span>unclear</span></div><div><b className="count-missing">{missingCount}</b><span>missing</span></div></div>
        </div>}

        {projectView === 'review' && readiness && <section className="readiness-card card-surface" aria-label="Project readiness">
          <div><span className="tiny-label">PROJECT READINESS</span><h3>{readiness.label}</h3><p>Deterministic score from requirement states; critical open decisions and proposed changes keep the project blocked.</p></div>
          <div className="readiness-score"><strong>{readiness.score}</strong><span>/ 100</span></div>
          <div className="readiness-counts"><span><b>{readiness.Confirmed}</b> confirmed</span><span><b>{readiness.Unclear}</b> unclear</span><span><b>{readiness.Missing}</b> missing</span><span><b>{readiness.pendingChanges}</b> unresolved changes</span></div>
          {readiness.blockers.length > 0 && <ul className="readiness-blockers">{readiness.blockers.map((item) => <li key={item}>{item}</li>)}</ul>}
        </section>}

        {projectView === 'conversation' && activeProject && <section id="project-continuity" className="continuity-card card-surface">
          <div className="subcard-heading"><div><span className="tiny-label">PROJECT CONVERSATION · {activeProject.messages.length} SOURCE MESSAGE{activeProject.messages.length === 1 ? '' : 'S'}</span><h3>Continue clarifying</h3></div><span className="editable-label">Revision {activeProject.revisions.length}</span></div>
          <p>Paste only the new client reply. Earlier messages and approved details stay in the project history.</p>
          <form onSubmit={submitReply}>
            <label className="sr-only" htmlFor="client-reply">New client response</label><textarea id="client-reply" value={reply} onChange={(event) => setReply(event.target.value)} maxLength={12_000} placeholder="Paste a client response to update unresolved requirements or flag a possible scope change." />
            <button className="primary-button" type="submit" disabled={replyLoading || !reply.trim()}>{replyLoading ? <><span className="spinner" />Reviewing reply</> : 'Review client reply'}</button>
          </form>
          {replyLoading && <div className="inline-warning" role="status">{reviewStage === "verify" ? "Verifying the reply…" : REVIEW_DELAY_MESSAGE}</div>}
          <div className="message-history">{activeProject.messages.map((message, index) => <button className={`message-chip ${selectedSourceId === message.id ? 'message-chip-active' : ''}`} type="button" key={message.id} onClick={() => { setSelectedSourceId(message.id); setSelectedQuote(''); }}><b>{index === 0 ? 'Original request' : `Client reply ${index}`}</b><span>{message.text}</span></button>)}</div>
          {activeProject.changes.filter((change) => change.status === 'pending').length > 0 && <div className="change-list"><span className="tiny-label">REVIEW PROPOSED CHANGES</span>{activeProject.changes.filter((change) => change.status === 'pending').map((change) => <article className="change-card" key={change.id}><div><span className={`change-kind change-${change.type}`}>{change.type}</span><h4>{analysis.decisions.find((item) => item.key === change.key)?.label}</h4><p>{change.note}</p><div className="change-values"><span>Previous: {change.previous}</span><span>Proposed: {change.value}</span></div><div className="change-evidence">{[...change.previousRefs, ...change.newRefs].map((ref, index) => <Citation key={`${change.id}-${index}`} quote={ref.quote} sourceId={ref.sourceId} onSelect={selectEvidence} active={selectedQuote === ref.quote && selectedSourceId === ref.sourceId} />)}</div></div><div className="change-actions"><button className="primary-button" type="button" onClick={() => decideChange(change.id, 'accept')}>Accept</button><button className="secondary-button" type="button" onClick={() => decideChange(change.id, 'reject')}>Keep previous</button><button className="quiet-button" type="button" onClick={() => decideChange(change.id, 'clarify')}>Ask client</button></div></article>)}</div>}
          {activeProject.changes.filter((change) => change.status !== 'pending').length > 0 && <details className="change-history"><summary>Change history ({activeProject.changes.filter((change) => change.status !== 'pending').length})</summary>{activeProject.changes.filter((change) => change.status !== 'pending').map((change) => <p key={change.id}>{change.type}: {change.note}{change.userDecision ? ` · user chose ${change.userDecision}` : ''}</p>)}</details>}
          {storageWarning && <div className="inline-warning" role="status">{storageWarning}</div>}
          <details className="revision-history"><summary>Compare brief revisions</summary><div>{activeProject.revisions.slice(1).map((revision, index) => {
            const previous = activeProject.revisions[index];
            const changes = compareRevisions(previous, revision);
            return <article key={revision.id}><h4>Revision {index + 1} → {index + 2}</h4>{changes.length ? changes.map((item) => <p key={item.key}><b>{item.label}</b><br />Previous: {item.before}<br />Current: {item.after}</p>) : <p>No field changes.</p>}</article>;
          })}</div></details><details className="revision-history"><summary>Brief history · {activeProject.revisions.length} revisions</summary><div>{[...activeProject.revisions].reverse().map((revision) => <article key={revision.id}><span>{revision.kind || 'review'} · {new Date(revision.createdAt).toLocaleString()}</span><button className="quiet-button" type="button" onClick={() => restoreProjectRevision(revision.id)}>Restore this draft</button></article>)}</div></details>
        </section>}

        {projectView === 'review' && <div className="review-grid">
          <section className="source-card">
            <div className="card-kicker"><span className="tiny-label">SOURCE MESSAGE</span><span className="source-kept"><span />History kept</span></div>
            <h3>{activeSource.kind === 'original' ? 'Original request' : 'Client response'}</h3>
            <div className="source-body"><SourceText text={activeSource.text} selectedQuote={selectedQuote} /></div>
            <div className="source-foot"><Icon name="arrow" size={14} />Citations switch to their source message.</div>
          </section>

          <section className="review-card">
            <div className="review-card-head"><div><span className="tiny-label">EVIDENCE LEDGER</span><h3>What the request settles</h3></div><span className="review-card-note">Click a quote to trace it</span></div>
            <div className="decision-grid">
              {analysis.decisions.map((decision) => <article className="decision-item" key={decision.key}>
                <div className="decision-top"><span className="decision-label">{decision.label}</span><StatusBadge status={decision.status} /></div>
                <p className={decision.status === 'Confirmed' ? '' : 'muted-value'}>{decision.status === 'Confirmed' ? decision.value : decision.status === 'Unclear' ? 'Needs clarification' : 'Not stated'}</p>
                {decision.evidence?.length > 0 ? <div className="citation-list">{decision.evidence.map((quote, index) => <Citation key={`${decision.key}-${index}`} quote={quote} sourceId={decision.evidenceRefs?.find((ref) => ref.quote === quote)?.sourceId} onSelect={selectEvidence} active={selectedQuote === quote && selectedSourceId === decision.evidenceRefs?.find((ref) => ref.quote === quote)?.sourceId} />)}</div> : <span className="decision-note">{decision.note || 'No source phrase was provided.'}</span>}
              </article>)}
            </div>
            {analysis.points.length > 0 && <div className="signals-wrap">
              <div className="signals-title"><span className="tiny-label">REQUEST SIGNALS</span><span>Specific wording to review</span></div>
              <div className="signal-list">{analysis.points.map((point, index) => <article className="signal-item" key={point.id || `${point.title}-${index}`}>
                <div className="signal-meta"><StatusBadge status={point.status} /><span>{point.category}</span></div>
                <div className="signal-copy"><strong>{point.title}</strong>{point.value && <span>{point.value}</span>}{point.note && <small>{point.note}</small>}</div>
                {point.evidence?.map((quote, quoteIndex) => <Citation key={`${index}-${quoteIndex}`} quote={quote} sourceId={point.sourceId} onSelect={selectEvidence} active={selectedQuote === quote && selectedSourceId === point.sourceId} />)}
              </article>)}</div>
            </div>}
          </section>
        </div>}

        <section className="output-section">
          <div className="output-heading"><div><div className="eyebrow"><span className="eyebrow-line" />PROJECT PAGE</div><h2>{contentHeading}</h2><p>{contentDescription}</p></div>{projectView === 'review' && <button className="primary-button compact-button" type="button" onClick={copyBrief}><Icon name="copy" size={16} />{copied === 'brief' ? 'Copied brief' : 'Copy brief + checklist'}</button>}</div>
          <div className={`output-grid output-grid-${projectView}`}>
            {projectView === 'review' && <section className="brief-editor card-surface">
              <div className="subcard-heading"><div><span className="tiny-label">WORKING DOCUMENT</span><h3>Project brief</h3></div><span className="editable-label"><span className="edit-pencil">✎</span>Editable</span></div>
              <div className="brief-fields">{analysis.decisions.map((decision) => {
                const filled = decision.status === 'Confirmed';
                return <label className="brief-field" key={decision.key}>
                  <span>{decision.label}<span className={`field-state ${filled ? 'field-confirmed' : ''}`}>{filled ? 'Confirmed' : 'To be confirmed'}</span></span>
                  <textarea value={draft[decision.key] || 'To be confirmed.'} onChange={(event) => updateDraftField(decision.key, event.target.value)} onBlur={saveDraftSnapshot} rows={decision.key === 'deliverables' || decision.key === 'features' ? 2 : 1} aria-label={decision.label} />
                </label>;
              })}</div>
              <div className="human-review-note"><Icon name="shield" size={16} /><span>This is a draft for your review. Check the source and edit any interpretation before sending.</span></div>
            </section>}

            <div className="output-side">
              {projectView === 'review' && <section className="checklist-card card-surface">
                <div className="subcard-heading"><div><span className="tiny-label">DELIVERY</span><h3>Checklist</h3></div><span className="list-count">{checklist.length ? `${checklist.length} item${checklist.length === 1 ? '' : 's'}` : 'Awaiting scope'}</span></div>
                {checklist.length ? <ul className="checklist">{checklist.map((item) => <li key={item.id}><label><input type="checkbox" checked={Boolean(checkedItems[item.id] || activeProject?.checkedItems?.[item.id])} onChange={(event) => { const value = event.target.checked; setCheckedItems((current) => ({ ...current, [item.id]: value })); updateActiveProject((project) => ({ ...project, checkedItems: { ...(project.checkedItems || {}), [item.id]: value } })); }} /><span className="custom-check"><Icon name="check" size={13} /></span><span>{item.label}</span></label><div className="check-citations">{item.evidence?.map((quote, index) => { const sourceId = item.sourceId || item.evidenceRefs?.find((ref) => ref.quote === quote)?.sourceId; return <Citation key={index} quote={quote} sourceId={sourceId} onSelect={selectEvidence} active={selectedQuote === quote && selectedSourceId === sourceId} />; })}</div></li>)}</ul> : <div className="empty-checklist"><span className="empty-icon"><Icon name="plus" size={18} /></span><div><strong>No confirmed deliverables yet</strong><p>Ask the client to settle the scope before adding checklist items.</p></div></div>}
              </section>}

              {projectView === 'conversation' && <section id="client-questions" className="questions-card card-surface">
                <div className="subcard-heading"><div><span className="tiny-label">NEXT CONVERSATION</span><h3>Questions for the client</h3></div><button className="icon-copy" type="button" onClick={copyQuestions} aria-label="Copy client questions" title="Copy questions"><Icon name="copy" size={16} /></button></div>
                {questions.length ? <ol className="question-list">{questions.map((question, index) => <li key={question.key}>
                  <span className="question-index">{String(index + 1).padStart(2, '0')}</span>
                  <div className="question-content"><textarea value={question.text} rows={2} onChange={(event) => updateQuestion(question.key, event.target.value)} aria-label={`Client question ${index + 1}`} /><span className={`priority priority-${question.priority.toLowerCase()}`}>{question.priority} priority</span></div>
                </li>)}</ol> : <div className="all-set"><span><Icon name="check" size={16} /></span><p>No open decisions were found. Review the brief and ask any final questions you need.</p></div>}
                <button className="text-copy-button" type="button" onClick={copyQuestions}><Icon name="copy" size={15} />{copied === 'questions' ? 'Copied questions' : 'Copy questions'}</button>
              </section>}

              {activeProject && <div hidden={projectView !== 'email'}><GmailAssistant key={'gmail-assistant-' + activeProject.id} project={activeProject} onImportReply={importGmailReply} /></div>}
              {projectView === 'conversation' && <section id="client-communication" className="communication-card card-surface">
                <div className="subcard-heading"><div><span className="tiny-label">CLIENT COMMUNICATION</span><h3>Clarification email</h3></div></div>
                <label className="draft-style">Draft style<select value={emailDetail} onChange={(event) => setEmailDetail(event.target.value)}><option value="concise">Concise</option><option value="detailed">Detailed</option></select></label>
                <div className="communication-actions"><button className="secondary-button" type="button" onClick={saveEmailDraft}>{emailBody ? 'Regenerate draft' : 'Draft email'}</button>{emailBody && <button className="text-copy-button" type="button" onClick={copyEmail}><Icon name="copy" size={15} />{copied === 'email' ? 'Copied email' : 'Copy email'}</button>}</div>
                {emailBody && <><label className="email-field">Subject<input value={emailSubject} onChange={(event) => { setEmailSubject(event.target.value); updateActiveProject((project) => ({ ...project, emailDraft: { ...(project.emailDraft || {}), subject: event.target.value } })); }} /></label><label className="email-field">Message<textarea value={emailBody} onChange={(event) => { setEmailBody(event.target.value); updateActiveProject((project) => ({ ...project, emailDraft: { ...(project.emailDraft || {}), body: event.target.value } })); }} rows={8} /></label><button className="text-copy-button" type="button" onClick={() => copyText(JSON.stringify({ version: 1, subject: emailSubject, body: emailBody }), (success = true) => setCopied(success ? "gmail-handoff" : "failed"))}>{copied === "gmail-handoff" ? "Copied Gmail handoff" : "Copy Gmail pilot handoff"}</button><a className="secondary-button email-open" href={gmailComposeUrl(emailSubject, emailBody)} target="_blank" rel="noopener noreferrer">Open in Gmail</a><a className="secondary-button email-open" href={`mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`}>Open in email app</a></>}
              </section>}
              {activeProject && <div hidden={projectView !== 'email'}><AutomationHandoff key={'automation-' + activeProject.id} project={activeProject} draft={draft} /></div>}
              {projectView === 'approvals' && activeProject && <ClientApprovalPanel key={activeProject.id} project={activeProject} draft={draft} onUpdate={updateActiveProject} />}
            </div>
          </div>
          {copied === 'failed' && <div className="copy-error" role="status">Clipboard access is unavailable. Select and copy the text from the editable fields.</div>}
        </section>
        <footer className="results-footnote"><Icon name="shield" size={16} /><span>Human review stays in the loop. BriefReady stores project history in this browser. Gmail replies are sent only after you review and confirm the recipient.</span></footer>
      </section>}

      {currentPage === '/about' && <>
      <section id="features" className="landing-section feature-section">
        <div className="section-opener"><div><div className="eyebrow"><span className="eyebrow-line" />A REVIEW WITH RECEIPTS</div><h2>Keep the source<br />close to the scope.</h2></div><a className="section-link" href="#workspace">Try the review <Icon name="arrow" size={16} /></a></div>
        <div className="feature-rows">
          <article className="feature-row">
            <div className="feature-copy"><span className="feature-index">01 / TRACE</span><h3>Every clear point<br />has a source phrase.</h3><p>Confirmed and unclear items link back to an exact quote. See what the request says before deciding what it means.</p><a href="#workspace" className="inline-link">Review a request <Icon name="arrow" size={14} /></a></div>
            <div className="feature-visual evidence-visual"><div className="visual-label">EVIDENCE LINK</div><div className="evidence-source"><span className="micro-label">ORIGINAL WORDING</span><p>“Build a <mark>5-page site</mark> with a contact form.”</p></div><div className="evidence-connector"><span /><i /></div><div className="evidence-result"><StatusBadge status="Confirmed" /><strong>Page count · 5</strong><span><Icon name="arrow" size={13} /> “5-page site”</span></div><div className="visual-caption">Click a quote to find the words in context.</div></div>
          </article>
          <article className="feature-row feature-reverse">
            <div className="feature-copy"><span className="feature-index">02 / ABSTAIN</span><h3>Unknown stays<br />visibly unknown.</h3><p>“Modern” is not a design direction. “Quickly” is not a date. Unclear and missing details become decisions for the client.</p><a href="#principles" className="inline-link">See the three states <Icon name="arrow" size={14} /></a></div>
            <div className="feature-visual ambiguity-visual"><div className="visual-label">NO SILENT ASSUMPTIONS</div><div className="ambiguity-quote">“Build a <span>modern</span> site <span>quickly.</span>”</div><div className="ambiguity-rows"><div><span className="preview-status unclear-status" /><strong>Visual direction</strong><b>Unclear</b></div><div><span className="preview-status unclear-status" /><strong>Launch timing</strong><b>Unclear</b></div><div><span className="preview-status missing-status" /><strong>Acceptance checks</strong><b>Missing</b></div></div><div className="visual-caption">A question is safer than an invented answer.</div></div>
          </article>
          <article className="feature-row">
            <div className="feature-copy"><span className="feature-index">03 / HAND OFF</span><h3>Make a useful draft.<br />Then make it yours.</h3><p>Edit the brief, check off confirmed deliverables and tune a short question list. Copy when you are ready to continue the conversation.</p><a href="#workspace" className="inline-link">Build an editable brief <Icon name="arrow" size={14} /></a></div>
            <div className="feature-visual output-visual"><div className="visual-label">EDITABLE DRAFT</div><div className="mini-document-head"><span><Icon name="check" size={15} /></span><div><strong>Project brief</strong><small>Draft · review before sharing</small></div><span className="mini-edit-mark">EDIT</span></div><div className="mini-field"><span>DELIVERABLE</span><b>5-page site</b></div><div className="mini-field"><span>DEADLINE</span><b className="mini-tbc">To be confirmed</b></div><div className="mini-document-foot"><span>☑ 5-page site</span><span>Copy brief ↗</span></div><div className="visual-caption">Confirmed details only. Open fields stay marked.</div></div>
          </article>
        </div>
      </section>

      <section id="process" className="landing-section process-section">
        <div className="section-opener"><div><div className="eyebrow"><span className="eyebrow-line" />FROM MESSAGE TO NEXT STEP</div><h2>Three passes through<br />one small workflow.</h2></div><a className="section-link" href="#workspace">Start with a request <Icon name="arrow" size={16} /></a></div>
        <div className="process-steps">
          <article><span className="process-number">01</span><div className="process-rule" /><h3>Paste</h3><p>Bring in one informal request. Keep the original wording beside the review.</p><span className="process-tag">ONE INPUT</span></article>
          <article><span className="process-number">02</span><div className="process-rule" /><h3>Check</h3><p>Trace stated scope, mark unclear language and surface decisions the request leaves open.</p><span className="process-tag">EVIDENCE FIRST</span></article>
          <article><span className="process-number">03</span><div className="process-rule" /><h3>Clarify</h3><p>Edit the brief and questions. You choose what to copy and what to send.</p><span className="process-tag">HUMAN HANDOFF</span></article>
        </div>
      </section>

      <section id="principles" className="landing-section principles-section">
        <div className="principles-intro"><div><div className="eyebrow"><span className="eyebrow-line" />THE EVIDENCE RULE</div><h2>Three labels.<br />Three different meanings.</h2></div><p>BriefReady uses the same status language throughout the review, so a missing answer never looks like an agreed requirement.</p></div>
        <div className="principle-cards">
          <article className="principle-card"><div className="principle-top"><StatusBadge status="Confirmed" /><span>01</span></div><h3>The request says it.</h3><p>A requirement is explicit and includes an exact phrase so you can check its context.</p><div className="principle-example"><span>Example</span><b>“5-page site”</b><small>→ Page count: 5</small></div></article>
          <article className="principle-card"><div className="principle-top"><StatusBadge status="Unclear" /><span>02</span></div><h3>The words need detail.</h3><p>The request mentions something, but leaves room for different interpretations or conflicting candidates.</p><div className="principle-example"><span>Example</span><b>“modern”</b><small>→ Ask what style they mean</small></div></article>
          <article className="principle-card"><div className="principle-top"><StatusBadge status="Missing" /><span>03</span></div><h3>The request is silent.</h3><p>No supporting phrase exists. The brief keeps the field open and the question visible.</p><div className="principle-example"><span>Example</span><b>No acceptance criteria</b><small>→ Ask what “done” means</small></div></article>
        </div>
      </section>

      <section id="scope" className="landing-section scope-section">
        <div className="section-opener"><div><div className="eyebrow"><span className="eyebrow-line" />SMALL BY DESIGN</div><h2>Useful before it<br />gets complicated.</h2></div><a className="section-link" href="#faq">Read the boundaries <Icon name="arrow" size={16} /></a></div>
        <div className="scope-cards">
          <article><span className="scope-symbol">01</span><h3>One project thread</h3><p>Keep the original request and subsequent client replies together with their evidence.</p></article>
          <article><span className="scope-symbol">02</span><h3>One evolving brief</h3><p>Reconcile answers and review proposed scope changes before updating the editable brief.</p></article>
          <article><span className="scope-symbol">03</span><h3>One human decision</h3><p>You stay in control of interpretation, approval and the next message.</p></article>
        </div>
        <div className="scope-note"><Icon name="shield" size={16} /><span>Projects are stored in the browser by default. Optional Google integrations support linked threads, one-way file sync and the Gmail assistant. You review every suggested reply before confirming a send.</span></div>
      </section>

      <section id="faq" className="landing-section faq-section">
        <div className="section-opener"><div><div className="eyebrow"><span className="eyebrow-line" />A FEW GOOD QUESTIONS</div><h2>Before you paste<br />the next request.</h2></div><a className="section-link" href="#workspace">Try BriefReady <Icon name="arrow" size={16} /></a></div>
        <div className="faq-list">
          <details><summary>What counts as a confirmed requirement?<span className="faq-plus" /></summary><p>A requirement the request states directly. Each confirmed point includes a quote from the original text so you can check the interpretation in context.</p></details>
          <details><summary>What happens to unclear wording?<span className="faq-plus" /></summary><p>It stays marked Unclear and is paired with the phrase that needs clarification. The generated brief does not turn it into an agreed detail.</p></details>
          <details><summary>Does BriefReady decide the scope for me?<span className="faq-plus" /></summary><p>No. It drafts from confirmed details, leaves unresolved fields as “To be confirmed,” and suggests questions for you to edit.</p></details>
          <details><summary>Where is project history stored?<span className="faq-plus" /></summary><p>Project messages and revisions are saved in this browser’s local storage by default. Optional file sync reads a linked Google Drive file into the browser. In AI mode, submitted messages go to the configured model provider. Email drafts are never auto-sent.</p></details>
          <details><summary>Can I use it without an AI key?<span className="faq-plus" /></summary><p>Yes. Local mode uses conservative text rules and is intentionally narrower. It may miss paraphrases, so check the source and ask follow-up questions.</p></details>
          <details><summary>Does it connect to Gmail or project tools?<span className="faq-plus" /></summary><p>The Gmail project assistant can search your chosen Gmail query, compare a selected conversation against a brief, surface deadline risks and contradictions, answer follow-up questions, and prepare an editable reply. It asks you to confirm before sending. The optional Google Sheets dashboard and linked-thread automation remain available, as does one-way Google Drive file sync.</p></details>
        </div>
      </section>

      <section className="closing-section">
        <div className="closing-mark"><Icon name="check" size={22} /></div>
        <div className="closing-copy"><span className="eyebrow">THE NEXT STEP IS A QUESTION</span><h2>Make the brief<br />before the guesswork.</h2></div>
        <div className="closing-actions"><a href="#workspace" className="closing-primary">Review a request <Icon name="arrow" size={16} /></a><a href="#features" className="closing-secondary">See the product <Icon name="arrow" size={16} /></a></div>
      </section>
      </>}

      {hasProjectPage && !activeProject && <section className="project-empty-state card-surface"><span className="tiny-label">NO ACTIVE PROJECT</span><h2>Choose or create a project first.</h2><p>Your project pages use the browser-local project selected in BriefReady.</p><a className="primary-button" href="/workspace">Open workspace <Icon name="arrow" size={16} /></a></section>}
    </main>

    <footer className="site-footer">
      <div className="footer-brand"><a className="brand" href="/"><span className="brand-mark"><Icon name="check" size={18} /></span><span>Brief<span>Ready</span></span></a><p>Clearer project starts, one client conversation at a time.</p><span className="footer-mode"><span className="live-dot" />{statusLine}</span></div>
      <div className="footer-column"><span>EXPLORE</span><a href="/about#features">Features</a><a href="/about#process">How it works</a><a href="/about#principles">The evidence rule</a></div>
      <div className="footer-column"><span>USE IT</span><a href="/workspace">Workspace and guide</a><a href="/about#faq">Questions</a></div>
      <div className="footer-column"><span>PRIVACY</span><a href="/about#faq">Request handling</a><a href="/about#scope">Product boundaries</a><a href="/">Back to home ↑</a></div>
      <div className="footer-bottom"><span>BriefReady · Human-reviewed project briefs</span><span>Browser-local project history · no auto-send</span></div>
    </footer>
  </div>;
}
