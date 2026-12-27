import { parseProjectSnapshot } from './project-transfer.js';

export const SYNC_INTERVAL_MS = 30_000;
export const snapshotText = (project) => JSON.stringify(project);

export function evaluateFileSnapshot(project, previousText, localProject) {
  const text = snapshotText(project);
  if (!localProject) return { action: 'apply', text };
  if (text === previousText) return { action: 'unchanged', text };
  if (localProject && snapshotText(localProject) !== previousText && snapshotText(localProject) !== text) {
    return { action: 'conflict', text };
  }
  return { action: 'apply', text };
}

export async function readProjectFile(handle) {
  const file = await handle.getFile();
  if (file.size > 2_000_000) throw new Error('The project file exceeds 2 MB.');
  return parseProjectSnapshot(await file.text());
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('briefready-file-sync', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('connection');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function fileConnection(action, value) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('connection', action === 'get' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('connection');
      const request = action === 'get' ? store.get('active') : action === 'put' ? store.put(value, 'active') : store.delete('active');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('File connection could not be saved.'));
    });
  } finally { db.close(); }
}
