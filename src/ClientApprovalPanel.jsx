import { useState } from 'react';
import { gmailComposeUrl } from './project-state.js';
import { prepareClientReview, renderClientReview, inspectClientDecision, recordClientDecision, downloadText } from './client-approval.js';

export default function ClientApprovalPanel({ project, draft, onUpdate }) {
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [decision, setDecision] = useState('approved');
  const [comments, setComments] = useState('');
  const requests = project.approvalRequests || [];
  function prepare() {
    const result = prepareClientReview(project, draft);
    onUpdate(() => result.project);
    downloadText('briefready-client-review.html', result.html, 'text/html');
    setNotice('Review file downloaded. Share it with the intended client and import their decision, or record their email reply below.');
  }
  async function importDecision(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 100000) throw new Error('Decision file is too large.');
      const input = JSON.parse(await file.text());
      setPreview(inspectClientDecision(project, input));
      setNotice('Review the imported decision before recording it.');
    } catch (error) { setNotice(error.message || 'Could not read the decision file.'); }
  }
  function recordImported() {
    try {
      onUpdate((current) => recordClientDecision(current, preview));
      setPreview(null); setNotice('Client decision recorded for its original revision.');
    } catch (error) { setNotice(error.message); }
  }
  function recordManual(event) {
    event.preventDefault();
    try {
      const request = requests.find((item) => item.id === selected);
      if (!request) throw new Error('Select a prepared review.');
      const checked = inspectClientDecision(project, { version: 1, projectId: project.id, requestId: request.id,
        revisionId: request.revisionId, name, decision, comments, decidedAt: new Date().toISOString() });
      onUpdate((current) => recordClientDecision(current, checked));
      setSelected(''); setName(''); setComments(''); setNotice('Client decision recorded for its original revision.');
    } catch (error) { setNotice(error.message); }
  }
  async function copyReviewLink(url) {
    try { await navigator.clipboard.writeText(url); setNotice('Review link copied. Publish the form in Google Forms before sharing.'); }
    catch { setNotice('Open the client review link to copy its address.'); }
  }
  return <section id="client-approvals" className="approval-card card-surface">
    <div className="subcard-heading"><div><span className="tiny-label">CLIENT REVIEW</span><h3>Revision approvals</h3></div></div>
    <p>Prepare a downloadable review here, or create a hosted Google Form from the linked Sheets automation dashboard. Hosted responses are recorded when the dashboard syncs.</p>
    <button className="secondary-button" type="button" onClick={prepare}>Prepare downloadable review</button>
    {requests.length > 0 && <div className="approval-history">{requests.map((item) => {
      const revisionNumber = project.revisions.findIndex((revision) => revision.id === item.revisionId) + 1;
      const mail = 'Hi,\n\nPlease review revision ' + revisionNumber + ' of ' + project.name +
        '. I will attach the review file. Please return the decision file or reply with your approval or requested changes.\n\nThanks,';
      return <article key={item.id}><strong>Revision {revisionNumber} · {item.status.replace('-', ' ')}</strong>
        {item.form && <><p>Google Forms · {item.form.syncState}</p>
          <a className="text-copy-button" href={item.form.editUrl} target="_blank" rel="noopener noreferrer">Open form editor</a>
          <a className="text-copy-button" href={item.form.url} target="_blank" rel="noopener noreferrer">Open client review</a>
          <button className="text-copy-button" type="button" onClick={() => copyReviewLink(item.form.url)}>Copy client link</button></>}
        {item.clientDecision && <p>{item.clientDecision.name}: {item.clientDecision.comments || 'No comments'}</p>}
        {item.status === 'prepared' && <div className="approval-actions">
          <button className="secondary-button" type="button" onClick={() => downloadText('briefready-client-review.html', renderClientReview(project, item), 'text/html')}>Download review again</button>
          <a className="secondary-button" href={gmailComposeUrl('Review requested — ' + project.name, mail)} target="_blank" rel="noopener noreferrer">Draft Gmail message</a>
        </div>}
      </article>;
    })}</div>}
    {requests.some((item) => item.status === 'prepared') && <>
      <label className="email-field">Import a client decision file<input type="file" accept=".json,application/json" onChange={importDecision} /></label>
      {preview && <div className="approval-preview"><p>{preview.name} · {preview.decision} · {preview.comments}</p>
        <button className="secondary-button" type="button" onClick={recordImported}>Record imported decision</button></div>}
      <details><summary>Record a decision from an email reply</summary>
        <form onSubmit={recordManual}>
          <label className="email-field">Review revision<select required value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Choose a review</option>{requests.filter((item) => item.status === 'prepared').map((item) => <option key={item.id} value={item.id}>Revision {project.revisions.findIndex((revision) => revision.id === item.revisionId) + 1}</option>)}
          </select></label>
          <label className="email-field">Client name<input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="email-field">Decision<select value={decision} onChange={(e) => setDecision(e.target.value)}><option value="approved">Approved</option><option value="changes-requested">Changes requested</option></select></label>
          <label className="email-field">Comments<textarea maxLength={2000} value={comments} onChange={(e) => setComments(e.target.value)} /></label>
          <button className="secondary-button" type="submit">Record client decision</button>
        </form>
      </details>
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
