import { useEffect, useRef, useState } from 'react';
import { evaluateFileSnapshot, fileConnection, readProjectFile, snapshotText, SYNC_INTERVAL_MS } from './project-file-sync.js';

export default function ProjectFileSync({ getLocalProject, applyProject }) {
  const [status, setStatus] = useState('No file connected.');
  const [connection, setConnection] = useState(null);
  const [state, setState] = useState('idle');
  const connectionRef = useRef(null);
  const busy = useRef(false);
  const callbacks = useRef({ getLocalProject, applyProject });
  callbacks.current = { getLocalProject, applyProject };
  const supported = typeof window.showOpenFilePicker === 'function';

  function remember(value) {
    connectionRef.current = value;
    setConnection(value);
    void fileConnection(value ? 'put' : 'delete', value).catch(() => {
      setStatus('The browser could not remember this connection. It will work until this page closes.');
    });
  }
  async function check() {
    const current = connectionRef.current;
    if (!current || busy.current) return;
    busy.current = true;
    try {
      const project = await readProjectFile(current.handle);
      if (project.id !== current.projectId) throw new Error('The file now contains a different project. Disconnect and choose it again.');
      const local = callbacks.current.getLocalProject(project.id);
      const result = evaluateFileSnapshot(project, current.lastSnapshot, local);
      if (result.action === 'conflict') {
        setState('conflict'); setStatus('The file and browser copy both changed. Choose which version to keep.');
        return;
      }
      if (result.action === 'apply') {
        callbacks.current.applyProject(project, false);
        remember({ ...current, lastSnapshot: result.text });
      }
      setState('connected'); setStatus('Watching ' + current.handle.name + '. Changes appear while this page is open.');
    } catch (error) { setState('paused'); setStatus(error.message || 'The file could not be read.'); }
    finally { busy.current = false; }
  }
  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    void fileConnection('get').then(async (saved) => {
      if (!saved || cancelled) return;
      connectionRef.current = saved; setConnection(saved);
      const permission = await saved.handle.queryPermission({ mode: 'read' });
      if (cancelled) return;
      if (permission === 'granted') await check();
      else { setState('paused'); setStatus('Reconnect the saved file to resume syncing.'); }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [supported]);
  useEffect(() => {
    if (state !== 'connected') return;
    const timer = setInterval(() => void check(), SYNC_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [state]);

  async function chooseFile() {
    try {
      const [handle] = await window.showOpenFilePicker({ multiple: false });
      const project = await readProjectFile(handle);
      const local = callbacks.current.getLocalProject(project.id);
      if (local && snapshotText(local) !== snapshotText(project) &&
          !window.confirm('Replace the browser copy with the selected file?')) return;
      callbacks.current.applyProject(project, true);
      remember({ handle, projectId: project.id, lastSnapshot: snapshotText(project) });
      setState('connected'); setStatus('Watching ' + handle.name + '. Changes appear while this page is open.');
    } catch (error) {
      if (error.name !== 'AbortError') setStatus(error.message || 'Could not connect the file.');
    }
  }
  async function reconnect() {
    try {
      const permission = await connectionRef.current.handle.requestPermission({ mode: 'read' });
      if (permission !== 'granted') { setStatus('File access was not granted.'); return; }
      await check();
    } catch (error) { setStatus(error.message || 'Could not reconnect.'); }
  }
  async function useFile() {
    if (!window.confirm('Replace the browser copy with the latest file version?')) return;
    try {
      const current = connectionRef.current, project = await readProjectFile(current.handle);
      if (project.id !== current.projectId) throw new Error('The file contains a different project.');
      callbacks.current.applyProject(project, false);
      remember({ ...current, lastSnapshot: snapshotText(project) });
      setState('connected'); setStatus('File version applied. Sync resumed.');
    } catch (error) { setStatus(error.message); }
  }
  function disconnect() {
    remember(null); setState('idle'); setStatus('File disconnected. The browser copy is unchanged.');
  }
  return <details id="project-file-sync" className="revision-history card-surface">
    <summary>Live project file sync</summary>
    <p>Connect a BriefReady project JSON file from your synced Google Drive folder. The web dashboard checks it every 30 seconds while open.</p>
    {!supported && <p>File sync requires a browser with local file picker support, such as desktop Chrome or Edge.</p>}
    {supported && <button className="secondary-button" type="button" onClick={chooseFile}>Choose project file</button>}
    {connection && state === 'paused' && <button className="secondary-button" type="button" onClick={reconnect}>Reconnect file</button>}
    {state === 'conflict' && <button className="secondary-button" type="button" onClick={useFile}>Use file version</button>}
    {connection && <button className="quiet-button" type="button" onClick={disconnect}>Disconnect</button>}
    <p role="status">{status}</p>
    <p>Sync is one way. Browser edits stay in the browser and are never written to the file.</p>
  </details>;
}
