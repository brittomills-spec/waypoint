import { icon, esc } from './icons.js';

export const STATE = {
  theme: document.documentElement.getAttribute('data-theme') || 'light',
  route: 'home',
  mobileNavOpen: false,
  role: 'Workspace Admin',
  roles: [],
  roleMatrix: {},
  capabilities: {},
  currentUser: null,
  org: null,
  brandKit: null,
  folders: [],
  selectedFolderId: 'fld-all',
  libraryFilter: { query: '', status: 'all', tag: 'all', favOnly: false, sort: 'updated', view: 'grid' },
  selectedGuideIds: [],
  team: [],
  templates: [],
  assets: [],
  guides: [],
  auditLog: [],

  // Editor & transient state
  activeGuideId: null,
  activeStepIndex: 0,
  editorTab: 'properties',
  activeTool: 'select',
  selectedAnnId: null,
  inspectorOpen: false,
  saveStatus: 'Saved just now',
  isOffline: false,
  offlineQueueCount: 0,
  conflictState: null,
  nextUploadFails: false,
  simulateAiFail: false,
  simulateLowRes: false,
  undoStack: [],
  redoStack: [],
  copilotSuggestion: null,
  analyticsGuideId: null,
  settingsTab: 'security',

  readerState: {
    open: false, guideId: null, isPreview: false, device: 'desktop',
    stepIndex: -1, visited: {}, searchQuery: '', tocOpen: false,
    zoomExpanded: false, passwordUnlocked: false, feedbackSubmitted: false,
    outsideHint: false, sessionId: 'sess-' + Math.random().toString(36).slice(2, 9)
  },
  pdfPreviewState: {
    open: false, guideId: null, size: 'A4', toc: true, numbers: true, legend: true, qr: true, footer: true
  },
  protoOpen: false
};

export function getActiveGuide() {
  return STATE.guides.find(g => g.id === STATE.activeGuideId) || null;
}

export function getContrastInk(hex) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? '#1E1E1E' : '#FFFFFF';
}

export function applyBrandTokensToRoot() {
  if (!STATE.brandKit) return;
  const r = document.documentElement.style;
  r.setProperty('--g-primary', STATE.brandKit.primary);
  r.setProperty('--g-secondary', STATE.brandKit.secondary);
  const secDark = getContrastInk(STATE.brandKit.secondary) === '#FFFFFF';
  r.setProperty('--g-secondary-ink', (STATE.theme === 'dark' && secDark) ? '#F3F4F6' : STATE.brandKit.secondary);
  r.setProperty('--g-ann', STATE.brandKit.annotation);
  r.setProperty('--g-font', STATE.brandKit.font);
  r.setProperty('--g-radius', STATE.brandKit.radius + 'px');
}

export function renderThemeToggleHtml(id = '', onDarkSurface = false) {
  const isDark = STATE.theme === 'dark';
  const label = isDark ? 'Light' : 'Dark';
  const aria = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  const style = onDarkSurface
    ? 'background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff'
    : '';
  return `<button type="button" class="btn btn-sm theme-toggle-btn" ${id ? `id="${id}"` : ''} data-theme-toggle aria-pressed="${isDark ? 'true' : 'false'}" aria-label="${aria}" title="${aria}" ${style ? `style="${style}"` : ''}>${icon(isDark ? 'sun' : 'moon', 14)} <span>${label}</span></button>`;
}

export function syncThemeToggles() {
  const isDark = STATE.theme === 'dark';
  const label = isDark ? 'Light' : 'Dark';
  const aria = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
    btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    btn.setAttribute('aria-label', aria);
    btn.setAttribute('title', aria);
    btn.innerHTML = `${icon(isDark ? 'sun' : 'moon', 14)} <span>${label}</span>`;
  });
}

export function setTheme(next) {
  const theme = next === 'dark' ? 'dark' : 'light';
  STATE.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
  try { localStorage.setItem('waypoint_theme_v1', theme); } catch (_) {}
  applyBrandTokensToRoot();
  syncThemeToggles();
  announce(`Switched to ${theme} mode`);
}

export function toggleTheme() {
  setTheme(STATE.theme === 'dark' ? 'light' : 'dark');
}

export function statusBadgeHtml(status) {
  const map = {
    'Draft': 'badge-draft',
    'In Review': 'badge-review',
    'Approved': 'badge-approved',
    'Published': 'badge-published',
    'Archived': 'badge-archived'
  };
  return `<span class="badge ${map[status] || 'badge-draft'}">${esc(status)}</span>`;
}

export function announce(msg, urgent = false) {
  const el = document.getElementById(urgent ? 'live-assertive' : 'live-polite');
  if (el) {
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 20);
  }
}

export function showToast(msg, kind = 'info', actionLabel = null, onAction = null) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const t = document.createElement('div');
  t.className = `toast toast-${kind}`;
  t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>`;
  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-sm';
    btn.style.background = 'rgba(255,255,255,0.16)';
    btn.style.color = '#fff';
    btn.style.borderColor = 'rgba(255,255,255,0.28)';
    btn.textContent = actionLabel;
    btn.onclick = () => { onAction(); t.remove(); };
    t.appendChild(btn);
  }
  root.appendChild(t);
  while (root.children.length > 2) root.firstElementChild.remove();
  setTimeout(() => t.remove(), 4600);
  announce(msg);
}

let lastFocusedEl = null;
export function openModal(title, bodyHtml, footerHtml = '', sizeClass = '') {
  lastFocusedEl = document.activeElement;
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" id="active-modal-backdrop">
      <div class="modal-dialog ${sizeClass}" role="dialog" aria-modal="true" aria-labelledby="modal-title-el">
        <div class="modal-header">
          <h2 id="modal-title-el">${esc(title)}</h2>
          <button class="btn btn-ghost btn-icon" id="modal-close-btn" aria-label="Close dialog">${icon('x', 18)}</button>
        </div>
        <div class="modal-body" id="modal-body-el">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer" id="modal-footer-el">${footerHtml}</div>` : ''}
      </div>
    </div>`;
  document.getElementById('modal-close-btn').onclick = closeModal;
  document.getElementById('active-modal-backdrop').onclick = e => {
    if (e.target.id === 'active-modal-backdrop') closeModal();
  };
  const dialog = root.querySelector('.modal-dialog');
  dialog.onkeydown = e => {
    if (e.key !== 'Tab') return;
    const focusables = Array.from(dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  setTimeout(() => {
    const firstInput = root.querySelector('button, input, select, textarea');
    if (firstInput) firstInput.focus();
  }, 10);
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
    try { lastFocusedEl.focus(); } catch (_) {}
  }
}

export function buildGuideShareUrl(guideId, isPreview = false) {
  const hash = isPreview ? `#/preview/${guideId}` : `#/read/${guideId}`;
  return `${window.location.origin}${window.location.pathname}${hash}`;
}

export async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) {}
  ta.remove();
  return ok;
}

export async function copyGuideShareUrl(guideId, isPreview = false) {
  const url = buildGuideShareUrl(guideId, isPreview);
  await copyTextToClipboard(url);
  showToast(`${isPreview ? 'Live preview link' : 'Published link'} copied: ${url}`, 'ok');
  return url;
}
