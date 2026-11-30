import { STATE, showToast } from './state.js';

const OFFLINE_QUEUE_KEY = 'waypoint_offline_queue_v1';

export class ApiError extends Error {
  constructor(status, payload) {
    super(payload?.detail || payload?.title || `HTTP ${status}`);
    this.status = status;
    this.code = payload?.code || 'HTTP_ERROR';
    this.payload = payload || {};
  }
}

export async function api(path, { method = 'GET', body = null, headers = {}, queueable = false } = {}) {
  if (STATE.isOffline && method !== 'GET') {
    if (queueable) {
      const q = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
      q.push({ path, method, body, ts: Date.now() });
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
      STATE.offlineQueueCount = q.length;
      STATE.saveStatus = 'Offline — changes kept on this device';
      return { offlineQueued: true };
    }
    throw new ApiError(503, { code: 'OFFLINE', title: 'Offline', detail: 'You are offline. Reconnect to perform this action.' });
  }

  const opts = {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    credentials: 'same-origin'
  };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(path, opts);
  if (res.status === 204) return {};
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data);
  }
  return data;
}

export async function uploadMediaFile(file, { width = 1920, height = 1080, simulateFail = false } = {}) {
  const qs = new URLSearchParams({
    filename: file.name || 'upload.bin',
    mimeType: file.type || 'application/octet-stream',
    width: String(width),
    height: String(height),
    ...(simulateFail ? { simulateFail: '1' } : {})
  });
  const res = await fetch(`/v1/uploads?${qs.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    credentials: 'same-origin',
    body: file
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export async function flushOfflineQueue() {
  const q = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  if (!q.length) return 0;
  let flushed = 0;
  for (const item of q) {
    try {
      await api(item.path, { method: item.method, body: item.body, queueable: false });
      flushed++;
    } catch (e) {
      if (e.status === 409) {
        STATE.conflictState = {
          stepTitle: e.payload?.serverTitle || 'Current guide',
          mine: item.body?.steps?.[STATE.activeStepIndex]?.title || 'Your local draft',
          theirs: e.payload?.serverSteps?.[STATE.activeStepIndex]?.title || 'Server revision',
          serverRevision: e.payload?.serverRevision
        };
      }
    }
  }
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
  STATE.offlineQueueCount = 0;
  if (flushed > 0) showToast(`Reconnected — synced ${flushed} queued edit(s) to server`, 'ok');
  return flushed;
}
