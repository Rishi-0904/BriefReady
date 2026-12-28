import { useEffect, useMemo, useState } from 'react';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
const READ_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const SEND_SCOPES = `${READ_SCOPE} https://www.googleapis.com/auth/gmail.send`;
const SEARCH_LIMIT = 10;
const JUDGE_DEMO_ACCOUNT = {
  email: 'tester511024@gmail.com',
  password: 'Tester@511024@',
};
const DEMO_PROJECT = {
  name: 'Northstar Studio website',
  analysis: { decisions: [
    { key: 'deliverables', status: 'Confirmed', value: 'Five-page marketing website with a contact form', evidence: ['five-page marketing site and a contact form'] },
    { key: 'features', status: 'Confirmed', value: 'No booking flow in the approved scope', evidence: ['The agreed scope is the five-page site and contact form.'] },
    { key: 'content', status: 'Confirmed', value: 'Client supplies approved copy and photos by 20 June 2027', evidence: ['send approved copy and photos by 20 June'] },
    { key: 'deadline', status: 'Confirmed', value: 'Website launch 30 June 2027; separate tracker milestone 15 July 2027', evidence: ['website should launch on 30 June 2027. The internal tracker milestone is 15 July 2027.'] },
    { key: 'acceptance', status: 'Unclear', value: 'Responsive pages and a working contact form', evidence: ['five-page site and a contact form'] },
  ] },
  messages: [{ kind: 'original', text: 'Northstar Studio needs a five-page marketing website with a contact form. The client supplies approved copy and photos by 20 June 2027. Website launch is 30 June 2027. An internal tracker milestone on 15 July 2027 is separate. Booking is not included in the approved scope.' }],
};

const DEMO_EMAILS = [
  {
    id: 'demo-northstar-deadlines', threadId: 'demo-northstar-deadlines', demo: true,
    from: 'Maya Chen <maya@northstar.example>', subject: 'Correction to the website dates and scope', date: 'Jun 12, 2027',
    snippet: 'Correction: website launch should be 15 July and tracker is due 30 June. Our copy might not arrive until 28 June. Could you add a booking flow as well?',
    messages: [
      { from: 'Maya Chen <maya@northstar.example>', date: 'Jun 8, 2027, 10:00 AM', body: 'Hi, confirming the Northstar marketing site should launch on 30 June 2027. The internal tracker milestone is 15 July 2027. I will send approved copy and photos by 20 June. The agreed scope is the five-page site and a contact form.' },
      { from: 'Maya Chen <maya@northstar.example>', date: 'Jun 12, 2027, 2:15 PM', body: 'Correction: website launch should be 15 July and tracker is due 30 June. Our copy might not arrive until 28 June. Could you add a booking flow as well? We would like to keep the original estimate.' },
    ],
  },
  {
    id: 'demo-northstar-assets', threadId: 'demo-northstar-assets', demo: true,
    from: 'Maya Chen <maya@northstar.example>', subject: 'Can we move the review earlier?', date: 'Jun 11, 2027',
    snippet: 'Could we review the first version sooner? The campaign date is still being discussed, and two stakeholders have not approved the photos yet.',
    messages: [
      { from: 'Maya Chen <maya@northstar.example>', date: 'Jun 11, 2027, 9:40 AM', body: 'Could we review the first version sooner? The campaign date is still being discussed, and two stakeholders have not approved the photos yet. I do not have a firm date for their feedback. What would you need from us to plan this?' },
    ],
  },
  {
    id: 'demo-unrelated-invoice', threadId: 'demo-unrelated-invoice', demo: true,
    from: 'Accounts <billing@stationery.example>', subject: 'Your stationery order receipt', date: 'Jun 10, 2027',
    snippet: 'Thanks for your order. Your receipt is attached and your package is expected next week.',
    messages: [
      { from: 'Accounts <billing@stationery.example>', date: 'Jun 10, 2027, 8:05 AM', body: 'Thanks for your stationery order. Your receipt is attached and the package is expected next week. Contact our billing team if you need a copy of the invoice.' },
    ],
  },
];

function decodeBody(value) {
  if (!value) return '';
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

function htmlToText(value) {
  const documentValue = new DOMParser().parseFromString(value, 'text/html');
  documentValue.querySelectorAll('script,style,head').forEach((node) => node.remove());
  return (documentValue.body?.textContent || '').replace(/\s+/g, ' ').trim();
}

function messageBody(payload) {
  const parts = [];
  function collect(part) {
    if (!part) return;
    if (part.mimeType === 'text/plain' && part.body?.data) parts.push(decodeBody(part.body.data));
    (part.parts || []).forEach(collect);
  }
  collect(payload);
  if (parts.length) return parts.join('\n').trim();
  function findHtml(part) {
    if (part?.mimeType === 'text/html' && part.body?.data) return decodeBody(part.body.data);
    for (const child of part?.parts || []) {
      const found = findHtml(child);
      if (found) return found;
    }
    return '';
  }
  return htmlToText(findHtml(payload));
}

function headersOf(message) {
  return Object.fromEntries((message.payload?.headers || []).map((item) => [item.name.toLowerCase(), item.value]));
}

function extractEmail(value) {
  return value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
}

function encodeBase64Url(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let start = 0; start < bytes.length; start += 8_192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8_192));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeHeader(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let start = 0; start < bytes.length; start += 8_192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8_192));
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

async function gmailFetch(token, route, options = {}) {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${route}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  let payload = {};
  try { payload = await response.json(); } catch { /* Gmail errors have a JSON body when available. */ }
  if (!response.ok) {
    if (response.status === 401) throw new Error('Gmail access expired. Reconnect your account and try again.');
    throw new Error(payload.error?.message || 'Gmail could not complete that request.');
  }
  return payload;
}

function formatDate(value) {
  const date = new Date(Number(value));
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

function projectContext(project) {
  return {
    name: project.name,
    decisions: (project.analysis?.decisions || []).map(({ key, label, status, value, evidence }) => ({ label: label || key, status, value, evidence })),
    messages: (project.messages || []).slice(-6).map(({ kind, text }) => ({ kind, text })),
  };
}

async function readAssistantPayload(response, fallback) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    if (response.status === 404) {
      throw new Error(import.meta.env.DEV
        ? 'The local assistant API route is missing. Restart BriefReady with npm run dev.'
        : 'The assistant API route is missing from this deployment. Deploy the latest server update.');
    }
    throw new Error(`${fallback} (HTTP ${response.status}; the server returned an invalid response).`);
  }
  if (!response.ok) throw new Error(payload.error || fallback);
  return payload;
}

export default function GmailAssistant({ project, onImportReply }) {
  const [token, setToken] = useState('');
  const [sendToken, setSendToken] = useState('');
  const [account, setAccount] = useState('');
  const [query, setQuery] = useState('in:inbox newer_than:14d -category:promotions -category:social');
  const [emails, setEmails] = useState([]);
  const [selected, setSelected] = useState(null);
  const [thread, setThread] = useState([]);
  const [result, setResult] = useState(null);
  const [conversation, setConversation] = useState([]);
  const [question, setQuestion] = useState('');
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState('');
  const [autoCheck, setAutoCheck] = useState(false);
  const [imported, setImported] = useState([]);
  const [demoMode, setDemoMode] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatError, setChatError] = useState('');
  const assistantProject = demoMode ? DEMO_PROJECT : project;

  const lastClientMessage = useMemo(() => [...thread].reverse().find((item) => {
    const sender = extractEmail(item.from).toLowerCase();
    return sender && sender !== account.toLowerCase();
  }), [thread, account]);
  const alreadyImported = Boolean(lastClientMessage && (
    imported.includes(lastClientMessage.id)
    || project.messages.some((message) => message.externalId === lastClientMessage.id)
  ));

  function loadDemoInbox() {
    setDemoMode(true);
    setEmails(DEMO_EMAILS.map((email) => ({ ...email })));
    setSelected(null);
    setThread([]);
    setResult(null);
    setConversation([]);
    setReplySubject('');
    setReplyBody('');
    setChatMessages([]);
    setChatError('');
    setStatus('Sample inbox loaded. It uses fictional emails and a sample brief. The demo will not read, send, or import Gmail messages.');
  }

  function exitDemoInbox() {
    setDemoMode(false);
    setEmails([]);
    setSelected(null);
    setThread([]);
    setResult(null);
    setConversation([]);
    setChatMessages([]);
    setChatError('');
    setStatus('Sample inbox closed. Connect Gmail to search your own messages.');
  }

  async function requestAccess({ send = false } = {}) {
    if (!CLIENT_ID) {
      setStatus('Gmail assistant setup is incomplete. Add VITE_GOOGLE_CLIENT_ID to the deployment environment and authorize this site in Google Cloud.');
      return '';
    }
    let googleIdentity = window.google?.accounts?.oauth2;
    for (let attempt = 0; !googleIdentity && attempt < 20; attempt++) {
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      googleIdentity = window.google?.accounts?.oauth2;
    }
    if (!googleIdentity) throw new Error('Google sign-in did not load. Refresh this page and try again.');
    return new Promise((resolve, reject) => {
      const client = googleIdentity.initTokenClient({
        client_id: CLIENT_ID,
        scope: send ? SEND_SCOPES : READ_SCOPE,
        callback: async (response) => {
          if (response.error || !response.access_token) {
            reject(new Error(response.error_description || 'Gmail connection was not approved.'));
            return;
          }
          setToken(response.access_token);
          if (send) setSendToken(response.access_token);
          try {
            const profile = await gmailFetch(response.access_token, 'profile');
            setAccount(profile.emailAddress || '');
            setStatus(`Connected as ${profile.emailAddress || 'your Google account'}.`);
            resolve(response.access_token);
          } catch (error) {
            setToken('');
            setSendToken('');
            reject(error);
          }
        },
        error_callback: (error) => reject(new Error(error.message || 'Google sign-in could not open.')),
      });
      client.requestAccessToken({ prompt: token && !send ? '' : 'consent' });
    });
  }

  async function ensureToken() {
    if (token) return token;
    const received = await requestAccess();
    if (!received) throw new Error('Connect a Google account to use the Gmail assistant.');
    return received;
  }

  async function searchEmails(silent = false) {
    if (!query.trim()) {
      setStatus('Enter a Gmail search query first.');
      return;
    }
    setChecking(true);
    if (!silent) setStatus('Searching Gmail…');
    try {
      const accessToken = await ensureToken();
      const params = new URLSearchParams({ q: query.trim().slice(0, 300), maxResults: String(SEARCH_LIMIT) });
      const listed = await gmailFetch(accessToken, `messages?${params}`);
      const summaries = await Promise.all((listed.messages || []).slice(0, SEARCH_LIMIT).map(async (item) => {
        const metadata = new URLSearchParams({ format: 'metadata' });
        for (const name of ['From', 'Subject', 'Date']) metadata.append('metadataHeaders', name);
        const data = await gmailFetch(accessToken, `messages/${encodeURIComponent(item.id)}?${metadata}`);
        const headers = headersOf(data);
        return {
          id: data.id,
          threadId: data.threadId,
          from: headers.from || 'Unknown sender',
          subject: headers.subject || '(no subject)',
          date: formatDate(data.internalDate),
          snippet: data.snippet || '',
        };
      }));
      setDemoMode(false);
      setEmails(summaries);
      setSelected(null);
      setThread([]);
      setResult(null);
      if (!silent) setStatus(summaries.length ? `Found ${summaries.length} message${summaries.length === 1 ? '' : 's'}. Choose one for project analysis.` : 'No messages matched this search.');
      else if (summaries.length) setStatus(`Background check found ${summaries.length} matching message${summaries.length === 1 ? '' : 's'}.`);
    } catch (error) {
      setStatus(error.message || 'Gmail search failed.');
      if (/expired|reconnect/i.test(error.message || '')) { setToken(''); setSendToken(''); }
    } finally {
      setChecking(false);
    }
  }

  async function findRelevantEmails() {
    if (!emails.length || !assistantProject) return;
    setBusy('triage');
    setStatus(demoMode ? 'Checking sample message snippets against the sample project…' : 'Checking Gmail snippets against this project…');
    try {
      const response = await fetch('/api/email-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'triage',
          project: projectContext(assistantProject),
          candidates: emails.map(({ id, from, date, subject, snippet }) => ({ id, from, date, subject, snippet })),
        }),
      });
      const payload = await readAssistantPayload(response, 'The assistant could not sort these Gmail results.');
      const byId = new Map(payload.results.map((item) => [item.id, item]));
      const relevanceOrder = { relevant: 0, possibly_relevant: 1, not_relevant: 2 };
      setEmails((current) => current.map((email) => ({ ...email, triage: byId.get(email.id) || null }))
        .sort((left, right) => (relevanceOrder[left.triage?.relevance] ?? 3) - (relevanceOrder[right.triage?.relevance] ?? 3)));
      const count = payload.results.filter((item) => item.relevance === 'relevant').length;
      setStatus(`Checked ${payload.results.length} ${demoMode ? 'sample messages' : 'search results'}. ${count} look relevant to ${demoMode ? 'the sample project' : 'this project'}. Open a result to review its full thread.`);
    } catch (error) {
      setStatus(error.message || 'The assistant could not sort these Gmail results.');
    } finally {
      setBusy('');
    }
  }

  useEffect(() => {
    if (!autoCheck || !token || demoMode) return undefined;
    const timer = window.setInterval(() => { void searchEmails(true); }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [autoCheck, token, query, demoMode]);

  async function openThread(email) {
    setBusy('thread');
    setSelected(email);
    setResult(null);
    setConversation([]);
    setReplySubject('');
    setReplyBody('');
    setChatMessages([]);
    setChatError('');
    try {
      if (email.demo) {
        setThread(email.messages.map((message, index) => ({
          id: `${email.id}-${index}`,
          messageId: '',
          references: '',
          to: '',
          from: message.from,
          date: message.date,
          subject: email.subject,
          body: message.body,
        })));
        setStatus('Sample conversation loaded. Choose Analyze with AI to try the project review.');
        return;
      }
      const accessToken = await ensureToken();
      const data = await gmailFetch(accessToken, `threads/${encodeURIComponent(email.threadId)}?format=full`);
      const messages = (data.messages || []).slice(-12).map((item) => {
        const headers = headersOf(item);
        const plain = messageBody(item.payload);
        return {
          id: item.id,
          messageId: headers['message-id'] || '',
          references: headers.references || '',
          from: headers.from || '',
          to: headers.to || '',
          date: formatDate(item.internalDate),
          subject: headers.subject || email.subject,
          body: (plain || item.snippet || '').slice(0, 4_000),
        };
      });
      setThread(messages);
      if (!messages.some((item) => item.body.trim())) throw new Error('This thread has no readable message text.');
      setStatus('Conversation loaded. Ask the assistant to review it against this project.');
    } catch (error) {
      setStatus(error.message || 'Could not open this conversation.');
      if (/expired|reconnect/i.test(error.message || '')) { setToken(''); setSendToken(''); }
    } finally {
      setBusy('');
    }
  }

  async function askAssistant(text = '') {
    if (!selected || !thread.length || !assistantProject) return;
    const nextConversation = text.trim() ? [...conversation, { role: 'user', text: text.trim() }] : conversation;
    setConversation(nextConversation);
    setQuestion('');
    setBusy('assistant');
    setStatus(text.trim() ? 'Thinking through your question…' : 'Reviewing the conversation and project…');
    try {
      const response = await fetch('/api/email-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: projectContext(assistantProject),
          thread: thread.map(({ from, date, subject, body }) => ({ from, date, subject, body })),
          conversation: nextConversation,
          question: text.trim(),
        }),
      });
      const payload = await readAssistantPayload(response, 'The email assistant could not finish this review.');
      setResult(payload);
      setReplySubject(payload.reply.subject);
      setReplyBody(payload.reply.body);
      setConversation((current) => [...current, { role: 'assistant', text: payload.answer }]);
      setStatus(demoMode ? 'Demo review ready. Check the evidence and edit the sample reply.' : 'Review ready. Check the evidence and edit the reply before sending.');
    } catch (error) {
      setStatus(error.message || 'The email assistant could not finish this review.');
    } finally {
      setBusy('');
    }
  }

  async function sendBubbleMessage(event) {
    event.preventDefault();
    const questionText = chatDraft.trim();
    if (!questionText || busy) return;
    const history = chatMessages.slice(-6);
    setChatMessages((current) => [...current, { role: 'user', text: questionText }]);
    setChatDraft('');
    setChatError('');
    setBusy('chat');
    try {
      const response = await fetch('/api/email-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          project: projectContext(assistantProject),
          thread: thread.map(({ from, date, subject, body }) => ({ from, date, subject, body })),
          conversation: history,
          question: questionText,
        }),
      });
      const payload = await readAssistantPayload(response, 'BriefReady could not answer that question.');
      setChatMessages((current) => [...current, { role: 'assistant', text: payload.answer }]);
    } catch (error) {
      setChatError(error.message || 'BriefReady could not answer that question.');
    } finally {
      setBusy('');
    }
  }

  async function sendReply() {
    if (demoMode) {
      setStatus('Demo mode cannot send email. Copy the sample reply instead.');
      return;
    }
    if (!selected || !thread.length || !replyBody.trim() || !replySubject.trim()) return;
    const recipient = extractEmail(lastClientMessage?.from || selected.from);
    if (!recipient) {
      setStatus('Could not find a client email address in this conversation.');
      return;
    }
    const cleanSubject = replySubject.trim().replace(/[\r\n]+/g, ' ');
    const preview = replyBody.trim().slice(0, 700);
    if (!window.confirm(`Send this edited reply in Gmail?\n\nTo: ${recipient}\nSubject: ${cleanSubject}\n\n${preview}${replyBody.trim().length > preview.length ? '…' : ''}`)) return;
    setBusy('send');
    try {
      let accessToken = sendToken;
      if (!accessToken) {
        const readAccessToken = await ensureToken();
        accessToken = await requestAccess({ send: true });
        if (!accessToken) throw new Error('Gmail send access was not granted.');
        setToken(readAccessToken);
      }
      const latest = thread.at(-1);
      const references = [...thread.map((item) => item.messageId).filter(Boolean), ...(latest.references ? latest.references.split(/\s+/) : [])];
      const uniqueReferences = [...new Set(references)].slice(-20);
      const headers = [
        `To: ${recipient}`,
        `Subject: ${encodeHeader(/^re:/i.test(cleanSubject) ? cleanSubject : `Re: ${cleanSubject}`)}`,
        ...(latest.messageId ? [`In-Reply-To: ${latest.messageId}`] : []),
        ...(uniqueReferences.length ? [`References: ${uniqueReferences.join(' ')}`] : []),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
        '',
        replyBody.trim(),
      ].join('\r\n');
      const message = await gmailFetch(accessToken, 'messages/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: encodeBase64Url(headers), threadId: selected.threadId }),
      });
      setStatus(`Reply sent to ${recipient}. Gmail message ID ${message.id}.`);
    } catch (error) {
      setStatus(error.message || 'Gmail could not send the reply.');
      if (/expired|reconnect/i.test(error.message || '')) { setToken(''); setSendToken(''); }
    } finally {
      setBusy('');
    }
  }

  async function importReply() {
    if (demoMode || !lastClientMessage || !onImportReply) return;
    setBusy('import');
    try {
      await onImportReply({
        externalId: lastClientMessage.id,
        threadId: selected.threadId,
        from: lastClientMessage.from,
        subject: lastClientMessage.subject,
        text: lastClientMessage.body,
        createdAt: new Date().toISOString(),
      });
      setImported((current) => [...current, lastClientMessage.id]);
      setStatus('Latest client email added to the project history and reviewed against its existing brief.');
    } catch (error) {
      setStatus(error.message || 'Could not add this email to the project.');
    } finally {
      setBusy('');
    }
  }

  const nextStep = !emails.length
    ? token
      ? { number: '1', title: 'Search Gmail', text: 'Enter a Gmail search query below, then choose Search Gmail.' }
      : { number: '1', title: 'Start with an inbox', text: CLIENT_ID
        ? 'Connect Gmail to search your messages, or choose the sample inbox to try the flow.'
        : 'Choose the sample inbox to try the flow. Live Gmail needs its Google sign-in setup first.' }
    : !selected
      ? { number: '2', title: 'Open a conversation', text: 'Choose Open conversation on an email below. Its full conversation opens with the AI analysis action.' }
      : !thread.length
        ? { number: '2', title: 'Opening conversation', text: 'The selected email is loading.' }
        : !result
          ? { number: '3', title: 'Analyze this email', text: 'Choose Analyze with AI beside the conversation title to compare it with your brief.' }
          : { number: '4', title: 'Review before replying', text: 'Check the findings and edit the suggested reply. Sending stays a separate action.' };

  async function copyDemoReply() {
    try {
      await navigator.clipboard.writeText(`Subject: ${replySubject}\n\n${replyBody}`);
      setStatus('Sample reply copied. Demo messages are not sent or added to the project.');
    } catch {
      setStatus('Clipboard access is unavailable. Select and copy the sample reply from the editable fields.');
    }
  }

  return <section className="gmail-assistant card-surface" aria-labelledby="gmail-assistant-title">
    <div className="subcard-heading">
      <div><span className="tiny-label">PROJECT EMAIL ASSISTANT</span><h3 id="gmail-assistant-title">Ask about this project</h3></div>
      <span className={`gmail-connection-state ${demoMode ? 'is-demo' : token ? 'is-connected' : ''}`}><i />{demoMode ? 'Sample inbox' : token ? 'Gmail connected' : 'Not connected'}</span>
    </div>
    <p className="gmail-assistant-intro">Search a Gmail conversation, compare it with the current brief, check deadline risks and contradictions, and get a reply suggestion to review.</p>
    <div className="gmail-next-step" id="gmail-next-step" aria-live="polite">
      <span className="gmail-next-step-number">{nextStep.number}</span>
      <div><span className="tiny-label">YOUR NEXT STEP</span><strong>{nextStep.title}</strong><p>{nextStep.text}</p></div>
    </div>
    <div className="gmail-connect-row">
      <button className={!demoMode && !token && CLIENT_ID ? 'primary-button gmail-step-button' : 'secondary-button'} type="button" disabled={busy === 'thread' || busy === 'assistant' || busy === 'send' || !CLIENT_ID} onClick={() => { void requestAccess().catch((error) => setStatus(error.message)); }}>
        {token ? 'Reconnect Gmail' : 'Connect Gmail (read access)'}
      </button>
      <button className={!demoMode && !CLIENT_ID ? 'primary-button gmail-step-button' : 'secondary-button'} type="button" disabled={busy !== ''} onClick={loadDemoInbox}>{demoMode ? 'Reload sample inbox' : 'Try sample inbox'}</button>
      {demoMode && <button className="text-copy-button" type="button" disabled={busy !== ''} onClick={exitDemoInbox}>Exit demo</button>}
      {account && <span className="gmail-account">{account}</span>}
    </div>
    {!CLIENT_ID && <div className="gmail-setup-note">Live Gmail needs <code>VITE_GOOGLE_CLIENT_ID</code> and an authorized site origin in Google Cloud. The sample inbox works without Google OAuth.</div>}
    {demoMode && <div className="gmail-demo-note"><b>Demo mode · no sign-in needed</b><span>Fictional Northstar Studio project and emails. Analysis uses the configured Adaption model. No Gmail password is needed; nothing is read from Gmail, imported into your project, or sent.</span></div>}
    {!token && <div className="gmail-demo-credentials" aria-label="Judge demo Gmail credentials">
      <b>Judge demo Gmail account</b>
      <span>Choose “Connect Gmail (read access)” and sign in with this account to try live inbox search.</span>
      <div><span>Email</span><code>{JUDGE_DEMO_ACCOUNT.email}</code></div>
      <div><span>Password</span><code>{JUDGE_DEMO_ACCOUNT.password}</code></div>
    </div>}
    {!demoMode && <div className="gmail-search-row">
      <label className="email-field">Gmail search query<input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void searchEmails(); }} placeholder="from:client@example.com newer_than:30d" /></label>
      <button className={token ? 'primary-button gmail-step-button' : 'secondary-button'} type="button" disabled={checking || !CLIENT_ID} onClick={() => void searchEmails()}>{checking ? 'Searching…' : 'Search Gmail →'}</button>
    </div>}
    {emails.length > 0 && <button className="primary-button gmail-step-button gmail-triage-button" type="button" disabled={busy !== ''} onClick={() => void findRelevantEmails()}>{busy === 'triage' ? 'Finding project emails…' : `Find emails relevant to ${demoMode ? 'the sample project' : 'this project'} →`}</button>}
    {!demoMode && <label className="gmail-auto-check"><input type="checkbox" checked={autoCheck} onChange={(event) => setAutoCheck(event.target.checked)} disabled={!token} />Check this search every 5 minutes while BriefReady is open</label>}
    {emails.length > 0 && <div className="gmail-results" aria-label="Gmail search results">
      {emails.map((email) => <button key={email.id} className="gmail-result" type="button" disabled={busy !== ''} aria-pressed={selected?.id === email.id} onClick={() => void openThread(email)}>
        <span className="gmail-result-main"><b>{email.subject}</b><small>{email.from} · {email.date}</small><span>{email.snippet}</span>{email.triage && <span className={`gmail-triage-result relevance-${email.triage.relevance}`}><b>{email.triage.relevance.replaceAll('_', ' ')}</b>{email.triage.reason}<small>Next: {email.triage.nextStep}</small></span>}</span>
        <span className="gmail-result-action">{selected?.id === email.id ? 'Selected' : 'Open conversation →'}</span>
      </button>)}
    </div>}
    {busy === 'thread' && <div className="gmail-assistant-status" role="status">Opening the Gmail conversation…</div>}
    {selected && thread.length > 0 && <div className="gmail-selected-thread">
      <div className="gmail-thread-title"><div><span className="tiny-label">SELECTED CONVERSATION</span><strong>{selected.subject}</strong></div><button type="button" className="primary-button gmail-step-button" aria-describedby="gmail-next-step" onClick={() => void askAssistant()} disabled={busy !== ''}>{result ? 'Analyze again' : 'Analyze with AI →'}</button></div>
      <div className="gmail-thread-messages">{thread.map((message) => <article key={message.id}><div><b>{message.from}</b><time>{message.date}</time></div><p>{message.body || '(No readable message text)'}</p></article>)}</div>
      {result && <div className="gmail-insights">
        <div className={`gmail-relevance relevance-${result.relevance}`}><b>{result.relevance.replaceAll('_', ' ')}</b><span>{result.relevanceReason}</span></div>
        <article className="gmail-insight-card"><span className="tiny-label">SUMMARY</span><p>{result.summary}</p></article>
        <article className="gmail-insight-card"><span className="tiny-label">RECOMMENDED ACTIONS</span>{result.actions.length ? <ul>{result.actions.map((item, index) => <li key={index}><b className={`priority priority-${item.priority}`}>{item.priority}</b><strong>{item.title}</strong><p>{item.reason}</p></li>)}</ul> : <p>No specific action was suggested.</p>}</article>
        <article className="gmail-insight-card"><span className="tiny-label">DEADLINE CHECK</span>{result.deadlines.length ? <ul>{result.deadlines.map((item, index) => <li key={index}><b className={`deadline-status deadline-${item.status}`}>{item.status.replaceAll('_', ' ')}</b><strong>{item.date}</strong><p>{item.assessment}</p>{item.evidence && <small>“{item.evidence}”</small>}</li>)}</ul> : <p>No project deadline was stated in the selected conversation.</p>}</article>
        <article className="gmail-insight-card"><span className="tiny-label">CONTRADICTIONS</span>{result.contradictions.length ? <ul>{result.contradictions.map((item, index) => <li key={index}><strong>{item.topic}</strong><p>Earlier: “{item.earlier}”</p><p>Latest: “{item.latest}”</p><small>{item.impact}</small></li>)}</ul> : <p>No direct contradiction found in the supplied project history and email.</p>}</article>
        <article className="gmail-insight-card gmail-chat"><span className="tiny-label">ASK A FOLLOW-UP</span>
          {conversation.map((item, index) => <p key={index} className={`gmail-chat-line chat-${item.role}`}><b>{item.role === 'user' ? 'You' : 'BriefReady'}</b>{item.text}</p>)}
          <form onSubmit={(event) => { event.preventDefault(); if (question.trim()) void askAssistant(question); }}><input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about scope, timing, risks, or what to say…" /><button className="secondary-button" type="submit" disabled={!question.trim() || busy !== ''}>Ask</button></form>
        </article>
        <article className="gmail-insight-card"><span className="tiny-label">EDITABLE REPLY SUGGESTION</span>
          <label className="email-field">Subject<input value={replySubject} onChange={(event) => setReplySubject(event.target.value)} /></label>
          <label className="email-field">Message<textarea value={replyBody} onChange={(event) => setReplyBody(event.target.value)} rows={8} /></label>
          <div className="gmail-send-actions">
            {demoMode ? <button className="secondary-button" type="button" onClick={() => void copyDemoReply()} disabled={busy !== '' || !replyBody.trim()}>Copy sample reply</button> : <>
              {lastClientMessage && <button className="secondary-button" type="button" onClick={() => void importReply()} disabled={busy !== '' || alreadyImported}>{alreadyImported ? 'Latest email is in project history' : 'Add latest email to project'}</button>}
              <button className="primary-button" type="button" onClick={() => void sendReply()} disabled={busy !== '' || !replyBody.trim() || !replySubject.trim()}>{busy === 'send' ? 'Sending…' : 'Review and send with Gmail'}</button>
            </>}
          </div>
        </article>
      </div>}
    </div>}
    {busy === 'assistant' && <div className="gmail-assistant-status" role="status">Reviewing the selected email against your brief…</div>}
    {status && <div className="gmail-assistant-status" role="status">{status}</div>}
    <p className="gmail-privacy-note">{demoMode ? 'Fictional sample snippets and threads go to Adaption when you request analysis. No Gmail data or access token is used.' : 'Gmail snippets go to Adaption when you request project relevance sorting. Full thread content goes only when you request a conversation analysis. Access tokens stay in page memory; Gmail send access is requested only if you choose to send.'}</p>
    <div className="assistant-bubble-root">
      {chatOpen && <section className="assistant-bubble-panel" role="dialog" aria-labelledby="assistant-bubble-title" aria-modal="false">
        <header className="assistant-bubble-header">
          <div><span className="tiny-label">BRIEFREADY ASSISTANT</span><strong id="assistant-bubble-title">Ask about your project</strong><small>{demoMode ? 'Fictional sample project' : project.name}{selected ? ` · ${selected.subject}` : ''}</small></div>
          <button type="button" className="assistant-bubble-close" aria-label="Close assistant chat" onClick={() => setChatOpen(false)}>×</button>
        </header>
        <div className="assistant-bubble-log" role="log" aria-live="polite" aria-relevant="additions text">
          {chatMessages.length === 0 && <p className="assistant-bubble-welcome">Ask a question about the current brief{selected ? ' or selected email' : ''}. I’ll use the project context and point out when a detail is missing.</p>}
          {chatMessages.map((item, index) => <article key={`${index}-${item.role}`} className={`assistant-bubble-message chat-${item.role}`}><b>{item.role === 'user' ? 'You' : 'BriefReady'}</b><p>{item.text}</p></article>)}
          {busy === 'chat' && <p className="assistant-bubble-thinking" role="status">Thinking through the project…</p>}
          {chatError && <p className="assistant-bubble-error" role="alert">{chatError}</p>}
        </div>
        <form className="assistant-bubble-form" onSubmit={(event) => { void sendBubbleMessage(event); }}>
          <label className="sr-only" htmlFor="assistant-bubble-question">Ask a project question</label>
          <textarea id="assistant-bubble-question" value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (chatDraft.trim() && !busy) void sendBubbleMessage({ preventDefault() {} }); } }} rows={2} maxLength={700} placeholder="Ask about scope, timing, risks, or next steps…" />
          <button className="primary-button" type="submit" disabled={!chatDraft.trim() || busy !== ''}>{busy === 'chat' ? 'Thinking…' : 'Send'}</button>
        </form>
        <p className="assistant-bubble-footnote">Project context is sent to Adaption for answers. Email is included only when you have selected a conversation.</p>
      </section>}
      <button type="button" className={`assistant-bubble-toggle ${chatOpen ? 'is-open' : ''}`} aria-expanded={chatOpen} aria-label={chatOpen ? 'Close BriefReady assistant' : 'Open BriefReady assistant'} onClick={() => setChatOpen((open) => !open)}><span aria-hidden="true">{chatOpen ? '×' : '✦'}</span><b>{chatOpen ? 'Close' : 'Ask AI'}</b></button>
    </div>
  </section>;
}
