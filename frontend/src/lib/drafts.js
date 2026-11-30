import { api, session } from './api.js';

const DB_NAME = 'signal-drafts';
const STORE = 'drafts';
const VERSION = 1;
const MAX_ATTEMPTS = 5;

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline drafts are not supported in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Cannot open drafts.'));
  });
}

async function withStore(mode, work) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    let request;
    try {
      request = work(store);
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error || new Error('Draft storage failed.'));
    tx.onabort = () => reject(tx.error || new Error('Draft storage aborted.'));
  });
}

function draftId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function enqueueDraft({ path, method = 'POST', body }) {
  const record = {
    id: draftId(),
    path,
    method,
    body,
    createdAt: new Date().toISOString(),
    attempts: 0,
    status: 'queued',
    error: '',
  };
  await withStore('readwrite', (store) => store.put(record));
  if (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'sync' in ServiceWorkerRegistration.prototype
  ) {
    navigator.serviceWorker.ready
      .then((registration) => registration.sync.register('signal-draft-flush'))
      .catch(() => {});
  }
  return record;
}

export function listDrafts() {
  return withStore('readonly', (store) => store.getAll()).then(
    (records) =>
      Array.isArray(records)
        ? records.sort((a, b) => String(a.createdAt).localeCompare(b.createdAt))
        : [],
  );
}

export function updateDraft(id, patch) {
  return withStore('readwrite', (store) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const current = request.result;
      if (current) store.put({ ...current, ...patch });
    };
    return request;
  });
}

export function removeDraft(id) {
  return withStore('readwrite', (store) => store.delete(id));
}

export async function flushDrafts() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return { sent: 0, failed: 0, remaining: (await listDrafts()).length };
  if (!session()) return { sent: 0, failed: 0, remaining: (await listDrafts()).length };

  const drafts = await listDrafts();
  let sent = 0;
  let failed = 0;

  for (const draft of drafts) {
    if (draft.status === 'sending' || draft.attempts >= MAX_ATTEMPTS) continue;
    await updateDraft(draft.id, { status: 'sending', error: '' });
    try {
      await api(draft.path, { method: draft.method, body: draft.body }, false);
      await removeDraft(draft.id);
      sent += 1;
    } catch (error) {
      failed += 1;
      await updateDraft(draft.id, {
        status: 'failed',
        attempts: Number(draft.attempts || 0) + 1,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { sent, failed, remaining: (await listDrafts()).length };
}
