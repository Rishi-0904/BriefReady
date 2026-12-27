import { useState } from 'react';

export default function AutomationHandoff({ project, draft }) {
  const [handoff, setHandoff] = useState('');
  const [copied, setCopied] = useState(false);
  async function prepare() {
    const origin = window.location.protocol === 'https:' ? window.location.origin : '';
    const text = JSON.stringify({ version: 1, apiBase: origin, project: { ...project, userEdits: { ...draft } } });
    setHandoff(text);
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  }
  return <section id="automation-handoff" className="communication-card card-surface">
    <div className="subcard-heading"><div><span className="tiny-label">GMAIL AUTOMATION</span><h3>Link this project</h3></div></div>
    <p>Copy this project into the Google Sheets dashboard to prepare hosted client reviews. You can also link a Gmail thread for automatic reply processing.</p>
    <button className="secondary-button" type="button" onClick={prepare}>Prepare automation handoff</button>
    {handoff && <label className="email-field">{copied ? 'Copied. Paste into the automation dashboard.' : 'Copy this handoff into the automation dashboard.'}
      <textarea readOnly value={handoff} rows={3} onFocus={(event) => event.target.select()} />
    </label>}
  </section>;
}
