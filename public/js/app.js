import { icon, esc, kantarWordmark } from './icons.js';
import { STATE, applyBrandTokensToRoot, showToast, closeModal, renderThemeToggleHtml, toggleTheme } from './state.js';
import { api, flushOfflineQueue } from './api.js';
import {
  renderHomeView, renderLibraryView, renderTemplatesView,
  renderAnalyticsView, renderBrandKitView, renderAssetsView,
  renderTeamView, renderSettingsView
} from './views.js';
import { createGuideFlow } from './create.js';
import { createEditorController } from './editor.js';
import { createReaderController } from './reader.js';

let editorCtrl, readerCtrl, guideCreator;

async function refreshBootstrap(render = true) {
  const data = await api('/v1/bootstrap');
  STATE.currentUser = data.currentUser;
  STATE.role = data.role;
  STATE.roles = data.roles;
  STATE.roleMatrix = data.roleMatrix;
  STATE.capabilities = data.capabilities;
  STATE.org = data.org;
  STATE.brandKit = data.brandKit;
  STATE.folders = data.folders;
  STATE.team = data.team;
  STATE.templates = data.templates;
  STATE.guides = data.guides;
  STATE.assets = data.assets;
  STATE.auditLog = data.auditLog;
  applyBrandTokensToRoot();
  if (render) {
    renderApp();
    if (STATE.activeGuideId && !STATE.readerState.open) editorCtrl.renderEditor();
  }
}

function renderNavAndTopbar() {
  const navEl = document.getElementById('app-nav');
  const topEl = document.getElementById('app-topbar');
  const caps = STATE.capabilities;

  const counts = {
    my: STATE.guides.filter(g => g.ownerId === STATE.currentUser.id && g.status !== 'Archived').length,
    workspace: STATE.guides.filter(g => g.status !== 'Archived').length,
    drafts: STATE.guides.filter(g => ['Draft', 'In Review', 'Approved'].includes(g.status)).length,
    published: STATE.guides.filter(g => g.status === 'Published' || g.liveSnapshot).length,
    shared: STATE.guides.filter(g => g.ownerId !== STATE.currentUser.id || g.status === 'In Review').length
  };

  const navGroups = [
    { label: null, items: [{ id: 'home', label: 'Home', icon: 'home' }] },
    {
      label: 'Library',
      items: [
        { id: 'my-guides', label: 'My Guides', icon: 'file', count: counts.my },
        { id: 'workspace', label: 'Workspace', icon: 'folder', count: counts.workspace },
        { id: 'templates', label: 'Templates', icon: 'layout', count: STATE.templates.length },
        { id: 'drafts', label: 'Drafts', icon: 'edit', count: counts.drafts },
        { id: 'published', label: 'Published', icon: 'globe', count: counts.published },
        { id: 'shared', label: 'Shared with Me', icon: 'share', count: counts.shared }
      ]
    },
    { label: 'Insights', items: [{ id: 'analytics', label: 'Analytics', icon: 'chart' }] },
    {
      label: 'Manage',
      items: [
        { id: 'brand-kit', label: 'Brand Kit', icon: 'palette' },
        { id: 'assets', label: 'Assets', icon: 'image', count: STATE.assets.length },
        { id: 'team', label: 'Team', icon: 'users', count: STATE.team.length },
        { id: 'settings', label: 'Settings', icon: 'settings' }
      ]
    }
  ];

  navEl.className = 'nav-rail' + (STATE.mobileNavOpen ? ' open' : '');
  document.getElementById('nav-backdrop').className = 'nav-backdrop' + (STATE.mobileNavOpen ? ' open' : '');

  navEl.innerHTML = `
    <div class="nav-brand">
      <div class="nav-logo-mark" aria-hidden="true">W</div>
      <div class="nav-brand-text" style="min-width:0">
        <div style="font-weight:700;font-size:14px;line-height:18px">Waypoint</div>
        <div style="margin-top:2px">${kantarWordmark('var(--text-3)', 10)}</div>
      </div>
    </div>
    <div style="flex:1;overflow-y:auto">
      ${navGroups.map(g => `
        <div class="nav-group">
          ${g.label ? `<div class="nav-group-label">${esc(g.label)}</div>` : ''}
          ${g.items.map(it => `
            <button class="nav-item" data-nav="${it.id}" aria-current="${STATE.route === it.id ? 'page' : 'false'}" title="${esc(it.label)}">
              <span class="nav-item-left">${icon(it.icon, 16)}<span class="nav-item-label">${esc(it.label)}</span></span>
              ${it.count !== undefined ? `<span class="nav-count">${it.count}</span>` : ''}
            </button>
          `).join('')}
        </div>
      `).join('')}
    </div>
    <div style="padding:12px;border-top:1px solid var(--border);display:flex;align-items:center;gap:10px;background:var(--surface-2)">
      <div style="width:30px;height:30px;border-radius:50%;background:var(--k-black);color:#fff;border:2px solid var(--k-blue-soft);display:grid;place-items:center;font-weight:700;font-size:11px;flex-shrink:0">${esc(STATE.currentUser.initials)}</div>
      <div class="nav-footer-text" style="min-width:0">
        <div style="font-size:12px;font-weight:700;color:var(--k-black);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(STATE.currentUser.name)}</div>
        <div class="meta">${esc(STATE.role)}</div>
      </div>
    </div>
  `;

  navEl.querySelectorAll('[data-nav]').forEach(btn => btn.onclick = () => {
    STATE.route = btn.dataset.nav;
    STATE.mobileNavOpen = false;
    STATE.selectedGuideIds = [];
    renderApp();
  });
  document.getElementById('nav-backdrop').onclick = () => { STATE.mobileNavOpen = false; renderNavAndTopbar(); };

  const routeNames = {
    home: 'Home', 'my-guides': 'My Guides', workspace: 'Workspace Library', templates: 'Templates',
    drafts: 'Drafts & In Review', published: 'Published Guides', shared: 'Shared with Me',
    analytics: 'Analytics', 'brand-kit': 'Brand Kit', assets: 'Media Assets', team: 'Team & Roles', settings: 'Settings'
  };
  topEl.innerHTML = `
    <div class="topbar-left">
      <button class="btn btn-ghost btn-icon mobile-menu-btn" id="mobile-nav-btn" aria-label="Open navigation menu">${icon('menu', 18)}</button>
      <div class="topbar-crumb">
        <span>Waypoint</span>
        <span aria-hidden="true">/</span>
        <strong>${esc(routeNames[STATE.route] || 'Workspace')}</strong>
      </div>
      <span class="badge badge-draft">${icon('shield', 12)} SSO · ${esc(STATE.role)}</span>
    </div>
    <div class="topbar-right">
      ${renderThemeToggleHtml('top-theme-btn')}
      <button class="btn btn-primary" id="top-create-btn">${icon('plus', 15)} Create guide</button>
    </div>
  `;
  document.getElementById('mobile-nav-btn').onclick = () => { STATE.mobileNavOpen = !STATE.mobileNavOpen; renderNavAndTopbar(); };
  document.getElementById('top-create-btn').onclick = () => {
    if (!caps.edit) {
      showToast(`Role "${STATE.role}" cannot create guides.`, 'warn', 'Switch to Editor', async () => {
        await api('/v1/auth/switch-role', { method: 'POST', body: { role: 'Editor' } });
        await refreshBootstrap();
        guideCreator.openCreateGuideModal();
      });
      return;
    }
    guideCreator.openCreateGuideModal();
  };
}

function renderApp() {
  renderNavAndTopbar();
  const main = document.getElementById('main-content');
  const handlers = {
    renderCurrentRoute: renderApp,
    refreshBootstrap,
    openCreateGuideModal: guideCreator.openCreateGuideModal,
    openEditor: editorCtrl.openEditor,
    openReader: readerCtrl.openReader,
    openPdfModal: readerCtrl.openPdfModal
  };

  const r = STATE.route;
  if (r === 'home') renderHomeView(main, handlers);
  else if (['my-guides', 'workspace', 'drafts', 'published', 'shared'].includes(r)) renderLibraryView(main, r, handlers);
  else if (r === 'templates') renderTemplatesView(main, handlers);
  else if (r === 'analytics') renderAnalyticsView(main, handlers);
  else if (r === 'brand-kit') renderBrandKitView(main, handlers);
  else if (r === 'assets') renderAssetsView(main, handlers);
  else if (r === 'team') renderTeamView(main, handlers);
  else if (r === 'settings') renderSettingsView(main, handlers);
  renderProtoControls();
}

function renderProtoControls() {
  const root = document.getElementById('proto-controls');
  if (!STATE.protoOpen) {
    root.innerHTML = `<button class="btn btn-sm" id="proto-toggle-btn" style="box-shadow:var(--elev-md);background:var(--k-black);color:#FFFFFF;border-color:var(--border-strong)">${icon('sliders', 14)} Role &amp; Edge Controls</button>`;
    document.getElementById('proto-toggle-btn').onclick = () => { STATE.protoOpen = true; renderProtoControls(); };
    return;
  }

  root.innerHTML = `
    <div class="proto-panel" role="region" aria-label="Role and edge-case controls">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong style="font-size:12px">Role &amp; Edge-Case Controls</strong>
        <button class="btn btn-ghost btn-icon btn-sm" id="proto-close" aria-label="Minimize">${icon('x', 14)}</button>
      </div>
      <div class="field">
        <label for="proto-role-sel">Active RBAC role (Server session)</label>
        <select id="proto-role-sel" class="select">
          ${STATE.roles.map(r => `<option value="${r}" ${STATE.role === r ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <button class="btn btn-sm" id="pt-fail-up">Next upload fails</button>
        <button class="btn btn-sm" id="pt-fail-ai">AI can’t recognise</button>
        <button class="btn btn-sm" id="pt-lowres">Low-res sample</button>
        <button class="btn btn-sm" id="pt-offline">${STATE.isOffline ? 'Reconnect' : 'Lose connection'}</button>
        <button class="btn btn-sm" id="pt-conflict" style="grid-column:span 2">Simulate 409 revision conflict</button>
      </div>
      <button class="btn btn-danger-soft btn-sm" id="pt-reset">Reset SQLite database</button>
    </div>
  `;

  document.getElementById('proto-close').onclick = () => { STATE.protoOpen = false; renderProtoControls(); };
  document.getElementById('proto-role-sel').onchange = async e => {
    await api('/v1/auth/switch-role', { method: 'POST', body: { role: e.target.value } });
    await refreshBootstrap();
    showToast(`Switched server session role to ${e.target.value}`, 'info');
  };
  document.getElementById('pt-fail-up').onclick = () => { STATE.nextUploadFails = true; showToast('Armed: next upload fails once', 'warn'); };
  document.getElementById('pt-fail-ai').onclick = () => { STATE.simulateAiFail = true; showToast('Armed: next AI job returns UI_NOT_RECOGNISED', 'warn'); };
  document.getElementById('pt-lowres').onclick = () => { STATE.simulateLowRes = !STATE.simulateLowRes; showToast(`Low-res flag ${STATE.simulateLowRes ? 'ON' : 'OFF'}`, 'info'); };
  document.getElementById('pt-offline').onclick = async () => {
    STATE.isOffline = !STATE.isOffline;
    STATE.saveStatus = STATE.isOffline ? 'Offline — changes kept on this device' : 'Saved just now';
    if (!STATE.isOffline) {
      await flushOfflineQueue();
      await refreshBootstrap();
    } else if (STATE.activeGuideId) editorCtrl.renderEditor();
    renderProtoControls();
  };
  document.getElementById('pt-conflict').onclick = () => {
    if (!STATE.activeGuideId) { showToast('Open a guide in the editor first', 'info'); return; }
    const g = STATE.guides.find(x => x.id === STATE.activeGuideId);
    g.revision = Math.max(0, g.revision - 1); // Force stale ETag on next autosave
    showToast('Stale revision armed — make an edit to trigger real 409 from server', 'warn');
  };
  document.getElementById('pt-reset').onclick = async () => {
    await api('/v1/demo/reset', { method: 'POST' });
    STATE.activeGuideId = null;
    document.getElementById('editor-root').hidden = true;
    document.getElementById('reader-root').hidden = true;
    document.getElementById('app-shell').hidden = false;
    window.location.hash = '#/';
    await refreshBootstrap();
    showToast('SQLite database reset and re-seeded', 'ok');
  };
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-theme-toggle]')) toggleTheme();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (document.getElementById('modal-root').innerHTML) { closeModal(); return; }
    if (document.getElementById('slash-popover')) { document.getElementById('slash-popover').remove(); return; }
    if (STATE.activeGuideId && !STATE.readerState.open) {
      STATE.activeTool = 'select'; STATE.selectedAnnId = null; editorCtrl.renderEditor();
    }
  }
});

async function boot() {
  editorCtrl = createEditorController({
    refreshBootstrap,
    openReader: (...args) => readerCtrl.openReader(...args),
    openPdfModal: (...args) => readerCtrl.openPdfModal(...args),
    closeEditorRoute: () => refreshBootstrap()
  });
  readerCtrl = createReaderController({ refreshBootstrap, renderApp });
  guideCreator = createGuideFlow({
    refreshBootstrap,
    openEditor: editorCtrl.openEditor,
    navigateTo: route => { STATE.route = route; renderApp(); }
  });

  await refreshBootstrap();

  // Support deep links (#/edit/:id, #/read/:id, #/preview/:id)
  const applyHashRoute = () => {
    const h = window.location.hash;
    if (h.startsWith('#/edit/')) editorCtrl.openEditor(h.slice(7));
    else if (h.startsWith('#/read/')) readerCtrl.openReader(h.slice(7), false);
    else if (h.startsWith('#/preview/')) readerCtrl.openReader(h.slice(10), true);
  };
  applyHashRoute();
  window.addEventListener('hashchange', applyHashRoute);
}

boot();
