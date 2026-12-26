import { useState } from 'react';
import { parseProjectSnapshot } from './project-transfer.js';

export default function AutomationSnapshotImport({ onImport }) {
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  function importSnapshot() {
    try {
      const project = parseProjectSnapshot(text);
      if (!onImport(project)) return;
      setText('');
      setMessage('Snapshot imported into this browser.');
    } catch (error) { setMessage(error.message); }
  }
  return <details className="revision-history card-surface">
    <summary>Import a Gmail automation snapshot</summary>
    <p>Copy the latest snapshot from the Google Sheets automation dashboard to view it here.</p>
    <label className="email-field">Project snapshot JSON<textarea rows={3} value={text} onChange={(event) => setText(event.target.value)} /></label>
    <button className="secondary-button" type="button" disabled={!text.trim()} onClick={importSnapshot}>Import snapshot</button>
    <p role="status">{message}</p>
  </details>;
}
