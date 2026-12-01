import { icon, esc, renderMockScreen, kantarWordmark, kantarStrandHtml } from './icons.js';
import { STATE, statusBadgeHtml, showToast, openModal, closeModal, copyGuideShareUrl } from './state.js';
import { api } from './api.js';

let bulkMenuDocListenersBound = false;
function closeBulkMenu() {
  const menu = document.getElementById('bulk-more-menu');
  const btn = document.getElementById('bulk-more-btn');
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}
if (!bulkMenuDocListenersBound) {
  bulkMenuDocListenersBound = true;
  document.addEventListener('click', e => {
    if (!e.target.closest('.bulk-more-wrap')) closeBulkMenu();
  });
  document.addEventListener('keydown', e => {
    const menu = document.getElementById('bulk-more-menu');
    if (e.key === 'Escape' && menu && !menu.hidden) {
      e.stopPropagation();
      closeBulkMenu();
      document.getElementById('bulk-more-btn')?.focus();
    }
  });
}

export function renderHomeView(main, { refreshBootstrap, openCreateGuideModal, openEditor, openReader }) {
  const myDrafts = STATE.guides.filter(g => g.ownerId === STATE.currentUser.id && ['Draft', 'In Review', 'Approved'].includes(g.status));
  const reviewQueue = STATE.guides.filter(g => g.status === 'In Review');
  const pbi = STATE.guides.find(g => g.id === 'g-pbi');

  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header">
        <div>
          <div class="eyebrow" style="color:var(--brand-link);margin-bottom:4px">${esc(STATE.brandKit?.orgName || 'Kantar')} Enablement Hub</div>
          <h1>Welcome back, ${esc(STATE.currentUser.name.split(' ')[0])}</h1>
          <p class="meta" style="margin-top:4px">Turn screenshots, recordings, videos, and process knowledge into governed, measurable guidance.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" id="home-tour-btn">${icon('sparkle', 15)} Start golden path (Power BI)</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="meta">Published guides</span>
          <span class="kpi-val">${STATE.guides.filter(g => g.status === 'Published' || g.liveSnapshot).length}</span>
          <span class="kpi-delta" style="color:var(--ok)">100% PII-cleared</span>
        </div>
        <div class="kpi-card">
          <span class="meta">Views (30 days)</span>
          <span class="kpi-val">${STATE.guides.reduce((s, g) => s + (g.views || 0), 0).toLocaleString()}</span>
          <span class="kpi-delta" style="color:var(--ok)">Persisted in SQLite</span>
        </div>
        <div class="kpi-card">
          <span class="meta">Pending reviews</span>
          <span class="kpi-val">${reviewQueue.length}</span>
          <span class="kpi-delta" style="color:var(--warn)">Awaiting tool owner sign-off</span>
        </div>
        <div class="kpi-card">
          <span class="meta">Actionable drop-off alerts</span>
          <span class="kpi-val">${pbi?.analytics?.insights?.length || 0}</span>
          <span class="kpi-delta" style="color:var(--err)">Step 4 on Power BI Sales</span>
        </div>
      </div>

      <div class="home-grid">
        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card card-pad">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
              <h2>Needs your attention</h2>
              <button class="btn btn-ghost btn-sm" id="home-view-analytics">View analytics</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:10px">
              ${pbi?.analytics?.insights?.[0] ? `
                <div style="padding:12px;border-radius:var(--r-sm);border:1px solid var(--warn-border);background:var(--warn-50);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
                  <div>
                    <div style="font-weight:600;color:var(--warn)">Users frequently leave at Step ${pbi.analytics.insights[0].stepNumber} — "${esc(pbi.title)}"</div>
                    <div class="meta" style="color:var(--warn);margin-top:2px">${pbi.analytics.insights[0].dropPercent}% drop-off after Step ${pbi.analytics.insights[0].stepNumber - 1} · Median ${pbi.analytics.insights[0].medianSec}s</div>
                  </div>
                  <button class="btn btn-sm" id="home-fix-pbi">Inspect drop-off</button>
                </div>
              ` : ''}
              ${reviewQueue.map(g => `
                <div class="home-list-row">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px">
                      <span style="font-weight:600">${esc(g.title)}</span>
                      ${statusBadgeHtml(g.status)}
                    </div>
                    <div class="meta" style="margin-top:2px">Reviewer: ${esc(STATE.team.find(u => u.id === g.reviewerId)?.name || 'Archana Eshwaran')} · Updated ${esc(g.updatedAt)}</div>
                  </div>
                  <button class="btn btn-sm" data-open-editor="${g.id}">Open in editor</button>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="card card-pad">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
              <h2>Continue editing</h2>
              <button class="btn btn-ghost btn-sm" data-goto="my-guides">My Guides</button>
            </div>
            ${myDrafts.length ? `
              <div style="display:flex;flex-direction:column;gap:8px">
                ${myDrafts.map(g => `
                  <div class="home-list-row">
                    <div style="min-width:0">
                      <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.title)}</div>
                      <div class="meta">${g.steps.length} steps · ${esc(g.updatedAt)}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px">
                      ${statusBadgeHtml(g.status)}
                      <button class="btn btn-sm" data-open-editor="${g.id}">Edit</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div style="padding:20px;text-align:center;color:var(--text-3)">
                <p style="margin:0 0 10px">No active drafts right now.</p>
                <button class="btn btn-primary btn-sm" id="home-empty-create">Create guide</button>
              </div>
            `}
          </div>
        </div>

        <div class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
          <h2>Enterprise quick actions</h2>
          <p class="meta" style="margin:0 0 2px">Every workflow follows separation of duties and organization-only privacy by default.</p>
          <button class="btn home-qa-btn" id="qa-upload"><span class="home-qa-icon">${icon('upload', 14)}</span> Upload screenshots → AI draft</button>
          <button class="btn home-qa-btn" data-goto="templates"><span class="home-qa-icon" style="background:var(--ai-50);color:var(--ai-ink)">${icon('layout', 14)}</span> Browse 9 template categories</button>
          <button class="btn home-qa-btn" data-goto="brand-kit"><span class="home-qa-icon" style="background:var(--k-orange-soft);color:#7C3800">${icon('palette', 14)}</span> Configure corporate Brand Kit</button>
          <button class="btn home-qa-btn" id="qa-reader"><span class="home-qa-icon" style="background:var(--ok-50);color:var(--ok)">${icon('eye', 14)}</span> Open published Power BI guide</button>
          <div style="margin-top:4px;padding:12px;background:var(--surface-2);border:1px solid var(--border);display:flex;flex-direction:column;gap:4px">
            <div style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px">${icon('shield', 14)} Governance status</div>
            <div class="meta">Public links: <strong>${STATE.org.allowPublicLinks ? 'Enabled' : 'Disabled by Org policy'}</strong><br/>AI training: <strong>Opted out (${esc(STATE.org.region)})</strong></div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('home-tour-btn').onclick = () => openCreateGuideModal('screens');
  document.getElementById('qa-upload').onclick = () => openCreateGuideModal('screens');
  document.getElementById('home-view-analytics').onclick = () => { STATE.route = 'analytics'; refreshBootstrap(); };
  document.getElementById('home-fix-pbi').onclick = () => { STATE.route = 'analytics'; refreshBootstrap(); };
  document.getElementById('qa-reader').onclick = () => openReader('g-pbi', false);
  const emptyBtn = document.getElementById('home-empty-create');
  if (emptyBtn) emptyBtn.onclick = () => document.getElementById('top-create-btn').click();
  main.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { STATE.route = b.dataset.goto; refreshBootstrap(false); });
  main.querySelectorAll('[data-open-editor]').forEach(b => b.onclick = () => openEditor(b.dataset.openEditor));
}

export function renderLibraryView(main, mode, handlers) {
  const { renderCurrentRoute, refreshBootstrap, openCreateGuideModal, openEditor, openReader, openPdfModal } = handlers;
  const f = STATE.libraryFilter;
  const allTags = Array.from(new Set(STATE.guides.flatMap(g => g.tags)));
  const caps = STATE.capabilities;

  const getFilteredGuides = () => {
    let items = STATE.guides.slice();
    if (mode === 'my-guides') items = items.filter(g => g.ownerId === STATE.currentUser.id && g.status !== 'Archived');
    else if (mode === 'workspace') {
      items = items.filter(g => g.status !== 'Archived');
      if (STATE.selectedFolderId !== 'fld-all') items = items.filter(g => g.folderId === STATE.selectedFolderId);
    } else if (mode === 'drafts') items = items.filter(g => ['Draft', 'In Review', 'Approved'].includes(g.status));
    else if (mode === 'published') items = items.filter(g => g.status === 'Published' || g.liveSnapshot);
    else if (mode === 'shared') items = items.filter(g => g.ownerId !== STATE.currentUser.id || g.status === 'In Review');

    if (f.query.trim()) {
      const q = f.query.toLowerCase();
      items = items.filter(g => {
        const owner = STATE.team.find(u => u.id === g.ownerId)?.name || '';
        const folder = STATE.folders.find(fl => fl.id === g.folderId)?.name || '';
        return g.title.toLowerCase().includes(q) || g.tags.some(t => t.toLowerCase().includes(q)) || owner.toLowerCase().includes(q) || folder.toLowerCase().includes(q);
      });
    }
    if (f.status !== 'all') items = items.filter(g => g.status === f.status);
    if (f.tag !== 'all') items = items.filter(g => g.tags.includes(f.tag));
    if (f.favOnly) items = items.filter(g => g.favorite);

    items.sort((a, b) => {
      if (f.sort === 'title') return a.title.localeCompare(b.title);
      if (f.sort === 'views') return (b.views || 0) - (a.views || 0);
      if (f.sort === 'status') return a.status.localeCompare(b.status);
      return (b.updatedTs || 0) - (a.updatedTs || 0);
    });
    return items;
  };

  let list = getFilteredGuides();

  const titleMap = {
    'my-guides': 'My Guides',
    'workspace': 'Workspace Library',
    'drafts': 'Drafts & In Review',
    'published': 'Published Guides',
    'shared': 'Shared with Me'
  };

  const folderSidebar = mode === 'workspace' ? `
    <div class="folder-list" aria-label="Workspace folders">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px 8px">
        <span style="font-size:12px;font-weight:600;color:var(--text-2)">Folders</span>
        ${caps.edit ? `<button class="btn btn-ghost btn-sm" id="new-folder-btn">${icon('plus', 14)} New</button>` : ''}
      </div>
      ${STATE.folders.map(fl => {
        const cnt = fl.id === 'fld-all'
          ? STATE.guides.filter(g => g.status !== 'Archived').length
          : STATE.guides.filter(g => g.folderId === fl.id && g.status !== 'Archived').length;
        return `<button class="folder-btn" data-folder="${fl.id}" aria-current="${STATE.selectedFolderId === fl.id ? 'true' : 'false'}">
          <span style="display:flex;align-items:center;gap:7px">${icon('folder', 14)} ${esc(fl.name)}</span>
          <span class="meta">${cnt}</span>
        </button>`;
      }).join('')}
    </div>
  ` : '';

  const renderResultsMarkup = items => `
      ${items.length === 0 ? `
        <div class="card card-pad" style="text-align:center;padding:40px 20px">
          <h2>No guides match these filters</h2>
          <p class="meta" style="margin:6px 0 14px">Try clearing active search or status filters, or create a new guide.</p>
          <div style="display:flex;justify-content:center;gap:8px">
            <button class="btn" id="clear-filters-btn">Clear filters</button>
            <button class="btn btn-primary" id="empty-create-btn">Create guide</button>
          </div>
        </div>
      ` : (f.view === 'grid' ? `
        <div class="guide-grid ${STATE.selectedGuideIds.length ? 'has-selection' : ''}">
          ${items.map(g => {
            const owner = STATE.team.find(u => u.id === g.ownerId) || STATE.currentUser;
            const firstStep = g.steps[0] || {};
            const checked = STATE.selectedGuideIds.includes(g.id);
            return `
              <article class="guide-card ${checked ? 'is-selected' : ''}">
                <button type="button" class="guide-thumb guide-thumb-btn" data-open-editor="${g.id}" aria-label="${caps.edit ? 'Open editor for' : 'Inspect'} ${esc(g.title)}">
                  ${renderMockScreen(firstStep.screenKey || 'default', firstStep.mediaUrl)}
                </button>
                <div class="guide-card-body">
                  <div class="guide-card-meta-row">
                    <div class="guide-card-meta-left">
                      <label class="guide-check-label" title="Select ${esc(g.title)}">
                        <input type="checkbox" class="guide-check" data-select-guide="${g.id}" ${checked ? 'checked' : ''} aria-label="Select ${esc(g.title)}" />
                      </label>
                      ${statusBadgeHtml(g.status)}
                    </div>
                    ${g.hasNewerDraft ? `<span class="badge badge-approved">Newer draft than v${esc(g.versionNumber)}</span>` : `<span class="meta">v${esc(g.draftVersionNumber)} · ${g.steps.length} steps</span>`}
                  </div>
                  <div class="guide-card-title-row">
                    <h3 class="guide-card-title">${esc(g.title)}</h3>
                    <button type="button" class="card-fav-btn ${g.favorite ? 'is-fav' : ''}" data-fav-guide="${g.id}" aria-label="${g.favorite ? 'Remove favorite' : 'Mark favorite'}" aria-pressed="${g.favorite ? 'true' : 'false'}" title="${g.favorite ? 'Remove from favorites' : 'Add to favorites'}">
                      ${icon('star', 16, '', g.favorite ? '#FF852D' : 'none')}
                    </button>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:4px">
                    ${g.tags.map(t => `<span class="badge badge-draft">${esc(t)}</span>`).join('')}
                  </div>
                  <div class="meta">Owner: ${esc(owner.name)} · Updated ${esc(g.updatedAt.slice(0, 10))}</div>
                  <div style="margin-top:auto;padding-top:8px;border-top:1px solid var(--border);display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn btn-sm btn-primary" data-open-editor="${g.id}">${caps.edit ? 'Open editor' : 'Inspect'}</button>
                    ${g.liveSnapshot || g.status === 'Published' ? `<button class="btn btn-sm" data-open-reader="${g.id}">Reader</button>` : ''}
                    ${g.analytics ? `<button class="btn btn-sm" data-open-analytics="${g.id}">Analytics</button>` : ''}
                    <button class="btn btn-ghost btn-sm" data-more-guide="${g.id}">Actions</button>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:32px"><input type="checkbox" id="select-all-guides" ${items.length && items.every(g => STATE.selectedGuideIds.includes(g.id)) ? 'checked' : ''} aria-label="Select all guides" /></th>
                <th>Guide</th><th>Owner</th><th>Status</th><th>Folder</th><th>Views</th><th>Updated</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(g => {
                const owner = STATE.team.find(u => u.id === g.ownerId) || STATE.currentUser;
                const folder = STATE.folders.find(fl => fl.id === g.folderId)?.name || '—';
                const checked = STATE.selectedGuideIds.includes(g.id);
                return `
                  <tr class="${checked ? 'row-selected' : ''}">
                    <td><input type="checkbox" data-select-guide="${g.id}" ${checked ? 'checked' : ''} aria-label="Select ${esc(g.title)}" /></td>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px">
                        <div style="width:52px;height:30px;border-radius:4px;overflow:hidden;border:1px solid var(--border);flex-shrink:0">${renderMockScreen(g.steps[0]?.screenKey || 'default', g.steps[0]?.mediaUrl)}</div>
                        <div style="min-width:0;flex:1">
                          <div style="display:flex;align-items:center;gap:6px">
                            <span style="font-weight:600">${esc(g.title)}</span>
                            <button type="button" class="card-fav-btn ${g.favorite ? 'is-fav' : ''}" data-fav-guide="${g.id}" aria-label="${g.favorite ? 'Remove favorite' : 'Mark favorite'}" aria-pressed="${g.favorite ? 'true' : 'false'}" style="margin:0;width:24px;height:24px">${icon('star', 14, '', g.favorite ? '#FF852D' : 'none')}</button>
                          </div>
                          <div class="meta">${g.tags.join(' · ')}</div>
                        </div>
                      </div>
                    </td>
                    <td>${esc(owner.name)}</td>
                    <td>${statusBadgeHtml(g.status)}</td>
                    <td>${esc(folder)}</td>
                    <td>${(g.views || 0).toLocaleString()}</td>
                    <td class="meta">${esc(g.updatedAt)}</td>
                    <td>
                      <div style="display:flex;gap:4px">
                        <button class="btn btn-sm" data-open-editor="${g.id}">Open</button>
                        ${g.liveSnapshot || g.status === 'Published' ? `<button class="btn btn-sm" data-open-reader="${g.id}">Reader</button>` : ''}
                        <button class="btn btn-ghost btn-sm" data-more-guide="${g.id}">More</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `)}

      ${STATE.selectedGuideIds.length ? (() => {
        const selCnt = STATE.selectedGuideIds.length;
        const canPdfSingle = selCnt === 1;
        return `
        <div class="bulk-bar" role="region" aria-label="Bulk actions">
          <div class="bulk-summary">
            <span class="bulk-count-pill">${selCnt}</span>
            <span>${selCnt === 1 ? 'guide selected' : 'guides selected'}</span>
            ${items.length > 1 && selCnt < items.length ? `<button type="button" class="bulk-link-btn" id="bulk-select-all">Select all ${items.length}</button>` : ''}
          </div>
          <div class="bulk-actions">
            <button type="button" class="btn btn-sm bulk-btn" id="bulk-move" ${caps.edit ? '' : 'disabled title="Requires Editor or Admin role"'}>${icon('folder', 14)} Move to folder</button>
            <button type="button" class="btn btn-sm bulk-btn" id="bulk-tag" ${caps.edit ? '' : 'disabled title="Requires Editor or Admin role"'}>${icon('tag', 14)} Add tag</button>
            <span class="bulk-divider" aria-hidden="true"></span>
            <div class="bulk-more-wrap">
              <button type="button" class="btn btn-sm bulk-btn" id="bulk-more-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="bulk-more-menu">${icon('moreHorizontal', 15)} More</button>
              <div class="bulk-menu" id="bulk-more-menu" role="menu" aria-label="More bulk actions" hidden>
                <button type="button" class="bulk-menu-item" id="bulk-pdf" role="menuitem" ${canPdfSingle ? '' : 'disabled title="Select a single guide to export PDF"'}>
                  <span class="bulk-menu-item-left">${icon('download', 14)} Export PDF</span>
                  ${canPdfSingle ? '' : '<span class="meta">1 guide only</span>'}
                </button>
                <div class="bulk-menu-sep" role="separator"></div>
                <div class="bulk-menu-label">Lifecycle &amp; destructive</div>
                <button type="button" class="bulk-menu-item is-warn" id="bulk-archive" role="menuitem" ${caps.edit ? '' : 'disabled title="Requires Editor or Admin role"'}>
                  <span class="bulk-menu-item-left">${icon('archive', 14)} Archive selected</span>
                </button>
                ${caps.manage ? `
                  <button type="button" class="bulk-menu-item is-danger" id="bulk-delete" role="menuitem">
                    <span class="bulk-menu-item-left">${icon('trash', 14)} Delete permanently…</span>
                  </button>
                ` : ''}
              </div>
            </div>
            <span class="bulk-divider" aria-hidden="true"></span>
            <button type="button" class="btn btn-sm bulk-clear-btn" id="bulk-clear">${icon('x', 14)} Clear selection</button>
          </div>
        </div>
      `; })() : ''}
  `;

  const contentHtml = `
    <div style="display:flex;flex-direction:column;gap:14px;min-width:0">
      <div class="toolbar-row">
        <div class="toolbar-group" style="flex:1;min-width:220px">
          <div style="position:relative;flex:1;max-width:320px">
            <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);display:inline-flex;color:var(--text-3);pointer-events:none">${icon('search', 15)}</span>
            <input class="input" id="lib-search" type="search" value="${esc(f.query)}" placeholder="Search title, tag, owner, folder…" style="padding-left:32px" aria-label="Search guides" />
          </div>
          <select class="select ${f.status !== 'all' ? 'is-filtered' : ''}" id="lib-status" aria-label="Filter by status">
            <option value="all">All statuses</option>
            ${['Draft', 'In Review', 'Approved', 'Published', 'Archived'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>Status: ${s}</option>`).join('')}
          </select>
          <select class="select ${f.tag !== 'all' ? 'is-filtered' : ''}" id="lib-tag" aria-label="Filter by tag">
            <option value="all">All tags</option>
            ${allTags.map(t => `<option value="${esc(t)}" ${f.tag === t ? 'selected' : ''}>Tag: ${esc(t)}</option>`).join('')}
          </select>
          <button class="btn toolbar-control-btn" id="lib-fav" aria-pressed="${f.favOnly ? 'true' : 'false'}">${icon('star', 14)} Favorites</button>
        </div>
        <div class="toolbar-group">
          <select class="select" id="lib-sort" aria-label="Sort guides">
            <option value="updated" ${f.sort === 'updated' ? 'selected' : ''}>Sort: Last updated</option>
            <option value="title" ${f.sort === 'title' ? 'selected' : ''}>Sort: Title A–Z</option>
            <option value="views" ${f.sort === 'views' ? 'selected' : ''}>Sort: Most views</option>
            <option value="status" ${f.sort === 'status' ? 'selected' : ''}>Sort: Status</option>
          </select>
          <div class="toolbar-segmented">
            <button class="btn btn-ghost" id="view-grid-btn" aria-pressed="${f.view === 'grid'}" aria-label="Grid view">${icon('grid', 14)}</button>
            <button class="btn btn-ghost" id="view-list-btn" aria-pressed="${f.view === 'list'}" aria-label="List view">${icon('list', 14)}</button>
          </div>
        </div>
      </div>
      <div id="lib-results-wrap">${renderResultsMarkup(list)}</div>
    </div>
  `;

  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header">
        <div>
          <h1>${esc(titleMap[mode])}</h1>
          <p class="meta" id="lib-count" style="margin-top:4px">${list.length} guide${list.length === 1 ? '' : 's'} shown</p>
        </div>
      </div>
      ${mode === 'workspace' ? `<div class="workspace-split">${folderSidebar}${contentHtml}</div>` : contentHtml}
    </div>
  `;

  const bindResultsEvents = (items) => {
    const wrap = document.getElementById('lib-results-wrap');
    if (!wrap) return;
    document.getElementById('clear-filters-btn')?.addEventListener('click', () => {
      STATE.libraryFilter = { ...STATE.libraryFilter, query: '', status: 'all', tag: 'all', favOnly: false };
      renderCurrentRoute();
    });
    document.getElementById('empty-create-btn')?.addEventListener('click', () => document.getElementById('top-create-btn').click());

    wrap.querySelectorAll('[data-select-guide]').forEach(cb => cb.onchange = () => {
      const id = cb.dataset.selectGuide;
      if (cb.checked && !STATE.selectedGuideIds.includes(id)) STATE.selectedGuideIds.push(id);
      else if (!cb.checked) STATE.selectedGuideIds = STATE.selectedGuideIds.filter(x => x !== id);
      updateLibraryResults();
    });
    document.getElementById('select-all-guides')?.addEventListener('change', e => {
      STATE.selectedGuideIds = e.target.checked ? items.map(g => g.id) : [];
      updateLibraryResults();
    });

    wrap.querySelectorAll('[data-fav-guide]').forEach(b => b.onclick = async () => {
      const g = STATE.guides.find(x => x.id === b.dataset.favGuide);
      if (!g) return;
      const nextFav = !g.favorite;
      await api(`/v1/guides/${g.id}`, { method: 'PATCH', body: { favorite: nextFav } });
      g.favorite = nextFav;
      updateLibraryResults();
    });

    wrap.querySelectorAll('[data-open-editor]').forEach(b => b.onclick = () => openEditor(b.dataset.openEditor));
    wrap.querySelectorAll('[data-open-reader]').forEach(b => b.onclick = () => openReader(b.dataset.openReader, false));
    wrap.querySelectorAll('[data-open-analytics]').forEach(b => b.onclick = () => { STATE.route = 'analytics'; STATE.analyticsGuideId = b.dataset.openAnalytics; renderCurrentRoute(); });
    wrap.querySelectorAll('[data-more-guide]').forEach(b => b.onclick = () => openGuideActionsModal(b.dataset.moreGuide, handlers));

    document.getElementById('bulk-select-all')?.addEventListener('click', () => {
      STATE.selectedGuideIds = items.map(g => g.id);
      updateLibraryResults();
    });
    const moreBtn = document.getElementById('bulk-more-btn');
    const moreMenu = document.getElementById('bulk-more-menu');
    moreBtn?.addEventListener('click', e => {
      e.stopPropagation();
      if (!moreMenu) return;
      const open = moreMenu.hidden;
      moreMenu.hidden = !open;
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.getElementById('bulk-clear')?.addEventListener('click', () => { STATE.selectedGuideIds = []; updateLibraryResults(); });
    document.getElementById('bulk-pdf')?.addEventListener('click', () => {
      closeBulkMenu();
      if (STATE.selectedGuideIds.length === 1) openPdfModal(STATE.selectedGuideIds[0]);
    });
    document.getElementById('bulk-archive')?.addEventListener('click', async () => {
      closeBulkMenu();
      const cnt = STATE.selectedGuideIds.length;
      await api('/v1/guides/bulk', { method: 'POST', body: { guideIds: STATE.selectedGuideIds, action: 'archive' } });
      STATE.selectedGuideIds = [];
      await refreshBootstrap();
      showToast(`${cnt} guide${cnt === 1 ? '' : 's'} archived`, 'ok');
    });
    document.getElementById('bulk-delete')?.addEventListener('click', () => {
      closeBulkMenu();
      const cnt = STATE.selectedGuideIds.length;
      const names = STATE.guides.filter(g => STATE.selectedGuideIds.includes(g.id)).slice(0, 3).map(g => `<li>${esc(g.title)}</li>`).join('');
      const extra = cnt > 3 ? `<li>+${cnt - 3} more</li>` : '';
      openModal(
        `Delete ${cnt} guide${cnt === 1 ? '' : 's'} permanently?`,
        `<p style="margin:0">This removes the selected guide${cnt === 1 ? '' : 's'}, their step snapshots, comments, and version history from SQLite. This action cannot be undone.</p>
         <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--text-2)">${names}${extra}</ul>`,
        `<button class="btn" id="bd-c">Cancel</button><button class="btn btn-danger-soft" id="bd-confirm">${icon('trash', 14)} Delete permanently</button>`,
        'modal-sm'
      );
      document.getElementById('bd-c').onclick = closeModal;
      document.getElementById('bd-confirm').onclick = async () => {
        await api('/v1/guides/bulk', { method: 'POST', body: { guideIds: STATE.selectedGuideIds, action: 'delete' } });
        STATE.selectedGuideIds = [];
        closeModal();
        await refreshBootstrap();
        showToast(`${cnt} guide${cnt === 1 ? '' : 's'} deleted`, 'ok');
      };
    });
    document.getElementById('bulk-tag')?.addEventListener('click', () => {
      openModal('Add tag', `<div class="field"><label for="bt-in">Tag</label><input id="bt-in" class="input" placeholder="e.g. Q4-Enablement" /></div>`,
        `<button class="btn" id="bt-c">Cancel</button><button class="btn btn-primary" id="bt-s">Apply</button>`, 'modal-sm');
      document.getElementById('bt-c').onclick = closeModal;
      document.getElementById('bt-s').onclick = async () => {
        const tag = document.getElementById('bt-in').value.trim();
        if (!tag) return;
        await api('/v1/guides/bulk', { method: 'POST', body: { guideIds: STATE.selectedGuideIds, action: 'tag', tag } });
        closeModal();
        await refreshBootstrap();
        showToast(`Tag "${tag}" added`, 'ok');
      };
    });
    document.getElementById('bulk-move')?.addEventListener('click', () => {
      openModal('Move to folder', `<div class="field"><label for="bm-in">Folder</label><select id="bm-in" class="select">${STATE.folders.filter(x => x.id !== 'fld-all').map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>`,
        `<button class="btn" id="bm-c">Cancel</button><button class="btn btn-primary" id="bm-s">Move</button>`, 'modal-sm');
      document.getElementById('bm-c').onclick = closeModal;
      document.getElementById('bm-s').onclick = async () => {
        const folderId = document.getElementById('bm-in').value;
        await api('/v1/guides/bulk', { method: 'POST', body: { guideIds: STATE.selectedGuideIds, action: 'move', folderId } });
        STATE.selectedGuideIds = [];
        closeModal();
        await refreshBootstrap();
        showToast('Guides moved', 'ok');
      };
    });
  };

  const updateLibraryResults = () => {
    const items = getFilteredGuides();
    const wrap = document.getElementById('lib-results-wrap');
    if (wrap) wrap.innerHTML = renderResultsMarkup(items);
    const cnt = document.getElementById('lib-count');
    if (cnt) cnt.textContent = `${items.length} guide${items.length === 1 ? '' : 's'} shown`;
    bindResultsEvents(items);
  };

  document.getElementById('lib-search').oninput = e => { STATE.libraryFilter.query = e.target.value; updateLibraryResults(); };
  document.getElementById('lib-status').onchange = e => { STATE.libraryFilter.status = e.target.value; renderCurrentRoute(); };
  document.getElementById('lib-tag').onchange = e => { STATE.libraryFilter.tag = e.target.value; renderCurrentRoute(); };
  document.getElementById('lib-fav').onclick = () => { STATE.libraryFilter.favOnly = !STATE.libraryFilter.favOnly; renderCurrentRoute(); };
  document.getElementById('lib-sort').onchange = e => { STATE.libraryFilter.sort = e.target.value; renderCurrentRoute(); };
  document.getElementById('view-grid-btn').onclick = () => { STATE.libraryFilter.view = 'grid'; renderCurrentRoute(); };
  document.getElementById('view-list-btn').onclick = () => { STATE.libraryFilter.view = 'list'; renderCurrentRoute(); };

  main.querySelectorAll('[data-folder]').forEach(b => b.onclick = () => { STATE.selectedFolderId = b.dataset.folder; renderCurrentRoute(); });
  document.getElementById('new-folder-btn')?.addEventListener('click', () => {
    openModal('New workspace folder', `<div class="field"><label for="new-fld-input">Folder name</label><input id="new-fld-input" class="input" placeholder="e.g. CRM Workflows" /></div>`,
      `<button class="btn" id="nf-c">Cancel</button><button class="btn btn-primary" id="save-fld-btn">Create folder</button>`, 'modal-sm');
    document.getElementById('nf-c').onclick = closeModal;
    document.getElementById('save-fld-btn').onclick = async () => {
      const name = document.getElementById('new-fld-input').value.trim();
      if (!name) return;
      const res = await api('/v1/folders', { method: 'POST', body: { name } });
      STATE.selectedFolderId = res.id;
      closeModal();
      await refreshBootstrap();
      showToast(`Folder "${name}" created`, 'ok');
    };
  });

  bindResultsEvents(list);
}

function openGuideActionsModal(guideId, { refreshBootstrap, openPdfModal }) {
  const g = STATE.guides.find(x => x.id === guideId);
  if (!g) return;
  const caps = STATE.capabilities;
  const hasPublished = Boolean(g.liveSnapshot || g.status === 'Published');
  openModal(`Guide actions — ${g.title}`, `
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn" style="justify-content:flex-start" id="ga-copy-link">${icon('share', 15)} ${hasPublished ? 'Copy live published link' : 'Copy live draft preview link'}</button>
      <button class="btn" style="justify-content:flex-start" id="ga-dup">${icon('copy', 15)} Duplicate guide</button>
      <button class="btn" style="justify-content:flex-start" id="ga-pdf">${icon('download', 15)} Export interactive PDF</button>
      ${caps.transfer ? `
        <div style="border-top:1px solid var(--border);padding-top:10px;display:flex;flex-direction:column;gap:8px">
          <div class="field"><label for="ga-owner-sel">Transfer ownership</label>
            <select id="ga-owner-sel" class="select">${STATE.team.map(u => `<option value="${u.id}" ${u.id === g.ownerId ? 'selected' : ''}>${esc(u.name)} (${esc(u.role)})</option>`).join('')}</select>
          </div>
          <button class="btn btn-sm" id="ga-transfer">Confirm transfer</button>
        </div>
      ` : ''}
      <div style="border-top:1px solid var(--border);padding-top:10px">
        <button class="btn btn-danger-soft" id="ga-arch">${g.status === 'Archived' ? 'Restore from archive' : 'Archive guide'}</button>
      </div>
    </div>
  `, `<button class="btn" id="ga-close">Close</button>`, 'modal-sm');
  document.getElementById('ga-close').onclick = closeModal;
  document.getElementById('ga-copy-link').onclick = () => copyGuideShareUrl(g.id, !hasPublished);
  document.getElementById('ga-dup').onclick = async () => {
    await api(`/v1/guides/${g.id}/duplicate`, { method: 'POST' });
    closeModal(); await refreshBootstrap();
    showToast('Guide duplicated as Draft', 'ok');
  };
  document.getElementById('ga-pdf').onclick = () => { closeModal(); openPdfModal(g.id); };
  document.getElementById('ga-transfer')?.addEventListener('click', async () => {
    const ownerId = document.getElementById('ga-owner-sel').value;
    await api(`/v1/guides/${g.id}/transfer`, { method: 'POST', body: { ownerId } });
    closeModal(); await refreshBootstrap();
    showToast('Ownership transferred', 'ok');
  });
  document.getElementById('ga-arch').onclick = async () => {
    const action = g.status === 'Archived' ? 'restore' : 'archive';
    await api('/v1/guides/bulk', { method: 'POST', body: { guideIds: [g.id], action } });
    closeModal(); await refreshBootstrap();
    showToast(`Guide ${action}d`, 'ok');
  };
}

export function renderTemplatesView(main, { refreshBootstrap, openEditor }) {
  const caps = STATE.capabilities;
  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header">
        <div><h1>Templates</h1><p class="meta" style="margin-top:4px">Nine standardized enterprise categories. Locked company templates enforce structure and brand compliance.</p></div>
      </div>
      <div class="guide-grid">
        ${STATE.templates.map(tpl => `
          <article class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <span class="badge badge-draft">${esc(tpl.category)}</span>
              ${tpl.locked ? `<span class="badge badge-warn" title="Locked by Workspace Admin">${icon('lock', 12)} Locked</span>` : `<span class="meta">${tpl.uses} uses</span>`}
            </div>
            <h2 style="font-size:15px">${esc(tpl.name)}</h2>
            <p class="meta" style="margin:0;flex:1">${esc(tpl.description)}</p>
            <div class="meta">Owner: ${esc(tpl.owner)} · Sections: ${tpl.sections.length}</div>
            <div style="display:flex;gap:8px;padding-top:8px;border-top:1px solid var(--border)">
              <button class="btn btn-primary btn-sm" data-use-tpl="${tpl.id}">Use template</button>
              ${caps.manage ? `<button class="btn btn-sm" data-toggle-tpl="${tpl.id}">${tpl.locked ? 'Unlock' : 'Lock template'}</button>` : ''}
            </div>
          </article>
        `).join('')}
      </div>
    </div>
  `;
  main.querySelectorAll('[data-use-tpl]').forEach(b => b.onclick = async () => {
    try {
      const res = await api('/v1/guides', { method: 'POST', body: { method: 'template', templateId: b.dataset.useTpl } });
      await refreshBootstrap();
      openEditor(res.guide.id, 0);
    } catch (e) { showToast(e.message, 'warn'); }
  });
  main.querySelectorAll('[data-toggle-tpl]').forEach(b => b.onclick = async () => {
    const t = STATE.templates.find(x => x.id === b.dataset.toggleTpl);
    await api(`/v1/templates/${t.id}`, { method: 'PATCH', body: { locked: !t.locked } });
    await refreshBootstrap();
    showToast(`${t.name} ${!t.locked ? 'locked' : 'unlocked'}`, 'ok');
  });
}

export function renderAnalyticsView(main, { refreshBootstrap, openEditor, openCreateGuideModal, renderCurrentRoute }) {
  const publishedGuides = STATE.guides.filter(g => g.analytics);
  const activeId = STATE.analyticsGuideId && publishedGuides.some(g => g.id === STATE.analyticsGuideId)
    ? STATE.analyticsGuideId : (publishedGuides[0]?.id || null);
  const g = publishedGuides.find(x => x.id === activeId);

  const totalViews = publishedGuides.reduce((s, x) => s + x.views, 0);
  const totalUnique = publishedGuides.reduce((s, x) => s + x.uniqueViewers, 0);
  const avgComp = publishedGuides.length ? Math.round(publishedGuides.reduce((s, x) => s + x.completionRate, 0) / publishedGuides.length) : 0;

  const dropStep = g?.analytics?.insights?.[0] || null;
  const daily = g?.analytics?.dailyViews || [20, 35, 28, 44, 52, 60, 58];
  const maxV = Math.max(...daily, 1);
  const pts = daily.map((v, i) => `${Math.round((i / Math.max(daily.length - 1, 1)) * 560) + 20},${130 - Math.round((v / maxV) * 100)}`).join(' ');

  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header">
        <div><h1>Guide Analytics</h1><p class="meta" style="margin-top:4px">Aggregated from SQLite event telemetry. Clickable insight actions create a draft v1.1 update.</p></div>
        ${publishedGuides.length ? `
          <div class="field" style="min-width:280px">
            <label for="analytics-guide-sel">Inspect guide</label>
            <select id="analytics-guide-sel" class="select">
              ${publishedGuides.map(pg => `<option value="${pg.id}" ${pg.id === activeId ? 'selected' : ''}>${esc(pg.title)} (${pg.views} views)</option>`).join('')}
            </select>
          </div>
        ` : ''}
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><span class="meta">Total views</span><span class="kpi-val">${totalViews.toLocaleString()}</span><span class="kpi-delta" style="color:var(--ok)">Excludes author previews</span></div>
        <div class="kpi-card"><span class="meta">Unique viewers</span><span class="kpi-val">${totalUnique.toLocaleString()}</span><span class="kpi-delta">Distinct sessions</span></div>
        <div class="kpi-card"><span class="meta">Avg. completion rate</span><span class="kpi-val">${avgComp}%</span><span class="kpi-delta">${g ? `Selected: ${g.completionRate}%` : ''}</span></div>
        <div class="kpi-card"><span class="meta">Median completion time</span><span class="kpi-val">${g ? `${Math.floor(g.avgTimeSec/60)}m ${g.avgTimeSec%60}s` : '—'}</span><span class="kpi-delta">${g ? `${g.analytics.helpfulYes} helpful · ${g.analytics.helpfulNo} not helpful` : ''}</span></div>
      </div>

      ${g ? `
        ${dropStep ? `
          <div class="card card-pad" style="border:1px solid var(--warn-border);background:var(--warn-50);display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:8px">
                <span style="color:var(--warn)">${icon('alert', 18)}</span>
                <h2 style="color:var(--warn)">Users frequently leave at Step ${dropStep.stepNumber} ("${esc(dropStep.stepTitle)}")</h2>
              </div>
              <span class="badge badge-warn">-${dropStep.dropPercent} percentage points after Step ${dropStep.stepNumber - 1}</span>
            </div>
            <p style="margin:0;color:var(--warn);font-size:13px">
              Reach drops from ${dropStep.prevPct}% to ${dropStep.curPct}%. Median time on Step ${dropStep.stepNumber}: <strong>${dropStep.medianSec}s</strong> (guide avg ${dropStep.guideAvgSec}s).
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-primary btn-sm" id="act-add-zoom">${icon('zoomIn', 14)} Add a zoom region on Step ${dropStep.stepNumber}</button>
              <button class="btn btn-sm" id="act-add-tip">${icon('sparkle', 14)} Add tip: "Type India in the search box" (creates draft v1.1)</button>
            </div>
          </div>
        ` : ''}

        <div class="home-grid">
          <div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">
            <h2>Step-by-step reach (${esc(g.title)})</h2>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${g.steps.map((st, idx) => {
                const pct = g.analytics.stepReach[idx] ?? 0;
                const isDrop = dropStep && dropStep.stepIndex === idx;
                return `
                  <div style="display:grid;grid-template-columns:180px 1fr 56px;align-items:center;gap:10px">
                    <div style="font-size:12px;font-weight:${isDrop ? '700' : '500'};color:${isDrop ? 'var(--warn)' : 'var(--text)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Step ${idx + 1}: ${esc(st.title)}</div>
                    <div style="height:10px;background:var(--bg);overflow:hidden"><div style="height:100%;width:${pct}%;background:${isDrop ? '#FF852D' : '#2484FF'}"></div></div>
                    <div style="font-size:12px;font-weight:700;text-align:right;color:${isDrop ? 'var(--warn)' : 'var(--text)'}">${pct}%</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:16px">
            <div class="card card-pad">
              <h2 style="margin-bottom:8px">Engagement trend</h2>
              <svg viewBox="0 0 600 150" style="width:100%;height:140px;display:block" role="img" aria-label="Engagement trend chart">
                <line x1="20" y1="130" x2="580" y2="130" stroke="var(--border)"/>
                <polyline fill="none" stroke="#2484FF" stroke-width="2.5" points="${pts}" />
              </svg>
              <div class="meta" style="margin-top:6px">Source: Waypoint Telemetry · Kantar Enterprise Enablement</div>
            </div>
            <div class="card card-pad">
              <h2 style="margin-bottom:8px">Search terms &amp; content gaps</h2>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${g.analytics.searches.map(s => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
                    <div><strong>"${esc(s.term)}"</strong> <span class="meta">· ${s.count} search(es)</span></div>
                    ${s.results === 0 ? `<button class="btn btn-sm btn-primary" data-gap-term="${esc(s.term)}">No results — Create guide</button>` : `<span class="badge badge-ok">Matched</span>`}
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="card card-pad">
              <h2 style="margin-bottom:8px">Reader feedback (${g.analytics.helpfulYes} Yes · ${g.analytics.helpfulNo} No)</h2>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${g.analytics.feedbackNotes.map(fn => `
                  <div style="padding:8px 10px;border-radius:var(--r-sm);background:var(--surface-2);border:1px solid var(--border)">
                    <div style="display:flex;justify-content:space-between;font-size:12px">
                      <span class="badge ${fn.helpful ? 'badge-ok' : 'badge-warn'}">${fn.helpful ? 'Helpful' : 'Not helpful'} · ${esc(fn.reason)}</span>
                      <span class="meta">${esc(fn.at)}</span>
                    </div>
                    <div style="font-size:13px;margin-top:4px">${esc(fn.text)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      ` : `<div class="card card-pad">No published guides with analytics yet.</div>`}
    </div>
  `;

  document.getElementById('analytics-guide-sel')?.addEventListener('change', e => { STATE.analyticsGuideId = e.target.value; renderCurrentRoute(); });
  document.getElementById('act-add-zoom')?.addEventListener('click', async () => {
    await api(`/v1/guides/${g.id}/analytics/apply-fix`, { method: 'POST', body: { fixType: 'zoom_mode', stepIndex: dropStep.stepIndex } });
    await refreshBootstrap();
    openEditor(g.id, dropStep.stepIndex);
    STATE.activeTool = 'zoom';
    showToast(`Opened Step ${dropStep.stepNumber} in draft with Zoom tool active`, 'info');
  });
  document.getElementById('act-add-tip')?.addEventListener('click', async () => {
    const res = await api(`/v1/guides/${g.id}/analytics/apply-fix`, { method: 'POST', body: { fixType: 'add_tip', stepIndex: dropStep.stepIndex } });
    await refreshBootstrap();
    openEditor(g.id, dropStep.stepIndex);
    showToast(`Created draft v${res.guide.draftVersionNumber} with tip on Step ${dropStep.stepNumber}. Live v${res.guide.versionNumber} unchanged.`, 'ok');
  });
  main.querySelectorAll('[data-gap-term]').forEach(b => b.onclick = () => openCreateGuideModal('scratch', `How to use ${b.dataset.gapTerm}`));
}

function hexToLuminance(hex) {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0;
  const rgb = [0, 2, 4].map(i => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrastRatio(h1, h2) {
  const l1 = hexToLuminance(h1), l2 = hexToLuminance(h2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function renderBrandKitView(main, { refreshBootstrap, renderCurrentRoute }) {
  const bk = STATE.brandKit;
  const caps = STATE.capabilities;
  const primaryContrastDark = contrastRatio(bk.primary, '#1E1E1E');
  const primaryContrastLight = contrastRatio(bk.primary, '#FFFFFF');
  const annContrast = contrastRatio(bk.annotation, '#1E1E1E');
  const kantarCore = [
    { name: 'Kantar Blue', hex: '#2484FF' },
    { name: 'Kantar Lilac', hex: '#A973F9' },
    { name: 'Kantar Orange', hex: '#FF852D' },
    { name: 'Kantar Black', hex: '#1E1E1E' },
    { name: 'Kantar Off-white', hex: '#F5F5F5' },
    { name: 'Kantar White', hex: '#FFFFFF' }
  ];

  const renderPreviewCardHtml = (kit) => `
    <div style="box-shadow:var(--elev-md);border-radius:${kit.radius}px;overflow:hidden;background:#fff">
      ${kantarStrandHtml(6)}
      <div style="padding:14px 16px;background:${kit.coverLayout === 'banner' ? 'linear-gradient(90deg, #2484FF 0%, #A973F9 52%, #FF852D 100%)' : '#fff'};color:${kit.coverLayout === 'banner' ? '#1E1E1E' : kit.secondary};border-bottom:1px solid #CACACA;text-align:${kit.coverLayout === 'centered' ? 'center' : 'left'}">
        <div class="eyebrow" style="color:${kit.coverLayout === 'banner' ? '#1E1E1E' : 'var(--text-3)'}">${esc(kit.orgName)} · STEP-BY-STEP GUIDE</div>
        <div style="font-size:18px;font-weight:700;margin-top:4px;letter-spacing:-0.02em">How to filter a Power BI sales dashboard</div>
      </div>
      <div style="padding:14px 16px;display:flex;flex-direction:column;gap:10px">
        <div style="background:#E2EAF7;padding:8px">
          <div style="position:relative;aspect-ratio:16/9;border-radius:6px;overflow:hidden;border:1px solid #D0D9E6;box-shadow:var(--elev-sm)">
            ${renderMockScreen('pbi-india')}
            <div style="position:absolute;left:76%;top:49%;width:21%;height:6%;border:2.5px solid ${kit.annotation};background:rgba(255,133,45,0.18);border-radius:3px"></div>
          </div>
        </div>
        <div class="callout-box callout-tip"><strong>Tip:</strong> Type India in the Region search box.</div>
      </div>
      <div style="padding:8px 16px;background:#F5F5F5;border-top:1px solid #CACACA;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--text-3)">
        ${kantarWordmark('#1E1E1E', 11)}
        <span>${esc(kit.pdfFooter)}</span>
      </div>
    </div>
  `;

  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header">
        <div>
          <span class="eyebrow">KANTAR BRAND SYSTEM · RELEASE R1</span>
          <h1>Corporate Brand Kit</h1>
          <p class="meta" style="margin-top:4px">Calibrated to Kantar Core Palette 2026 (<code>Kantar_Core_palette.ase</code>). Saved to SQLite and inherited live across readers &amp; PDF exports.</p>
        </div>
        ${caps.manage ? `<button class="btn btn-primary" id="bk-save-btn">Save Brand Kit</button>` : `<span class="badge badge-warn">${icon('lock', 12)} Read-only (Workspace Admin required)</span>`}
      </div>

      <div class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
        <div class="eyebrow">KANTAR CORE PALETTE 2026 (ASE SWATCHES)</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          ${kantarCore.map(sw => `
            <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border);background:var(--surface-2)">
              <span style="width:18px;height:18px;background:${sw.hex};border:1px solid var(--border-strong);display:inline-block"></span>
              <span style="font-size:12px;font-weight:600">${esc(sw.name)}</span>
              <span class="meta mono">${sw.hex}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="home-grid">
        <div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">
          <div class="field"><label for="bk-org">Brand display name</label><input id="bk-org" class="input" value="${esc(bk.orgName)}" ${caps.manage ? '' : 'disabled'} /></div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
            <div class="field"><label for="bk-primary">Primary color</label><input id="bk-primary" type="color" value="${bk.primary}" ${caps.manage ? '' : 'disabled'} style="height:38px;width:100%" /><span class="meta" id="bk-primary-contrast" style="color:${primaryContrastDark >= 4.5 || primaryContrastLight >= 4.5 ? 'var(--ok)' : 'var(--err)'}">vs #1E1E1E: ${primaryContrastDark.toFixed(1)}:1 · vs #FFF: ${primaryContrastLight.toFixed(1)}:1</span></div>
            <div class="field"><label for="bk-secondary">Secondary color</label><input id="bk-secondary" type="color" value="${bk.secondary}" ${caps.manage ? '' : 'disabled'} style="height:38px;width:100%" /><span class="meta">Headlines &amp; bezel</span></div>
            <div class="field"><label for="bk-ann">Annotation color</label><input id="bk-ann" type="color" value="${bk.annotation}" ${caps.manage ? '' : 'disabled'} style="height:38px;width:100%" /><span class="meta" id="bk-ann-contrast" style="color:${annContrast >= 3 ? 'var(--ok)' : 'var(--err)'}">vs #1E1E1E: ${annContrast.toFixed(1)}:1</span></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="field"><label for="bk-cover">Cover layout</label>
              <select id="bk-cover" class="select" ${caps.manage ? '' : 'disabled'}>
                <option value="left" ${bk.coverLayout === 'left' ? 'selected' : ''}>Left-aligned</option>
                <option value="centered" ${bk.coverLayout === 'centered' ? 'selected' : ''}>Centered</option>
                <option value="banner" ${bk.coverLayout === 'banner' ? 'selected' : ''}>Hero gradient banner</option>
              </select>
            </div>
            <div class="field"><label for="bk-rad" id="bk-rad-label">Card corner radius (${bk.radius}px — Kantar default 0px)</label><input id="bk-rad" type="range" min="0" max="12" value="${bk.radius}" ${caps.manage ? '' : 'disabled'} /></div>
          </div>
          <div class="field"><label for="bk-pdf-hdr">PDF Header</label><input id="bk-pdf-hdr" class="input" value="${esc(bk.pdfHeader)}" ${caps.manage ? '' : 'disabled'} /></div>
          <div class="field"><label for="bk-pdf-ftr">PDF Footer / Copyright</label><input id="bk-pdf-ftr" class="input" value="${esc(bk.pdfFooter)}" ${caps.manage ? '' : 'disabled'} /></div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px"><input type="checkbox" id="bk-overrides" ${bk.allowLocalOverrides ? 'checked' : ''} ${caps.manage ? '' : 'disabled'} /> Allow per-annotation color overrides</label>
        </div>
        <div class="card card-pad" style="display:flex;flex-direction:column;gap:14px">
          <h2>Live Brand Preview</h2>
          <div id="bk-preview-wrap">${renderPreviewCardHtml(bk)}</div>
        </div>
      </div>
    </div>
  `;

  if (caps.manage) {
    const updateBrandPreview = () => {
      const pDark = contrastRatio(bk.primary, '#1E1E1E');
      const pLight = contrastRatio(bk.primary, '#FFFFFF');
      const aC = contrastRatio(bk.annotation, '#1E1E1E');
      const pEl = document.getElementById('bk-primary-contrast');
      if (pEl) {
        pEl.style.color = pDark >= 4.5 || pLight >= 4.5 ? 'var(--ok)' : 'var(--err)';
        pEl.textContent = `vs #1E1E1E: ${pDark.toFixed(1)}:1 · vs #FFF: ${pLight.toFixed(1)}:1`;
      }
      const aEl = document.getElementById('bk-ann-contrast');
      if (aEl) {
        aEl.style.color = aC >= 3 ? 'var(--ok)' : 'var(--err)';
        aEl.textContent = `vs #1E1E1E: ${aC.toFixed(1)}:1`;
      }
      const rEl = document.getElementById('bk-rad-label');
      if (rEl) rEl.textContent = `Card corner radius (${bk.radius}px — Kantar default 0px)`;
      const wrap = document.getElementById('bk-preview-wrap');
      if (wrap) wrap.innerHTML = renderPreviewCardHtml(bk);
    };
    const bind = (id, prop, parse = v => v) => {
      document.getElementById(id).oninput = e => {
        STATE.brandKit[prop] = e.target.type === 'checkbox' ? e.target.checked : parse(e.target.value);
        updateBrandPreview();
      };
    };
    bind('bk-org', 'orgName'); bind('bk-primary', 'primary'); bind('bk-secondary', 'secondary');
    bind('bk-ann', 'annotation'); bind('bk-cover', 'coverLayout'); bind('bk-rad', 'radius', Number);
    bind('bk-pdf-hdr', 'pdfHeader'); bind('bk-pdf-ftr', 'pdfFooter'); bind('bk-overrides', 'allowLocalOverrides');
    document.getElementById('bk-save-btn').onclick = async () => {
      await api('/v1/brand-kit', { method: 'PATCH', body: STATE.brandKit });
      await refreshBootstrap();
      showToast('Brand Kit saved to database', 'ok');
    };
  }
}

export function renderAssetsView(main, { refreshBootstrap }) {
  const caps = STATE.capabilities;
  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header"><div><h1>Media Assets</h1><p class="meta" style="margin-top:4px">Shared media stored on disk and tracked in SQLite. Assets referenced by guides cannot be deleted (409).</p></div></div>
      <div class="guide-grid">
        ${STATE.assets.map(a => `
          <article class="guide-card">
            <div class="guide-thumb">${renderMockScreen(a.screenKey, a.mediaUrl)}</div>
            <div class="guide-card-body">
              <div style="font-weight:600;font-size:13px">${esc(a.name)}</div>
              <div class="meta">${esc(a.dims)} · ${esc(a.size)}</div>
              <div style="display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:8px;border-top:1px solid var(--border)">
                <span class="badge ${a.usedIn.length ? 'badge-ok' : 'badge-draft'}">${a.usedIn.length ? `Used in ${a.usedIn.length} guide(s)` : 'Unused'}</span>
                ${a.usedIn.length === 0 && caps.manage ? `<button class="btn btn-danger-soft btn-sm" data-del-asset="${a.id}">Delete</button>` : `<span class="meta">Protected</span>`}
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    </div>
  `;
  main.querySelectorAll('[data-del-asset]').forEach(b => b.onclick = async () => {
    try {
      await api(`/v1/assets/${b.dataset.delAsset}`, { method: 'DELETE' });
      await refreshBootstrap();
      showToast('Unused asset deleted', 'ok');
    } catch (e) { showToast(e.message, 'err'); }
  });
}

export function renderTeamView(main, { refreshBootstrap }) {
  const caps = STATE.capabilities;
  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header"><div><h1>Team &amp; Role Matrix</h1><p class="meta" style="margin-top:4px">Directory synced via SCIM. Separation of duties makes edit vs publish unmistakable.</p></div></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Member</th><th>Group</th><th>Role</th><th>Can edit?</th><th>Can approve?</th><th>Can publish?</th></tr></thead>
          <tbody>
            ${STATE.team.map(u => {
              const rc = STATE.roleMatrix[u.role] || {};
              return `
                <tr>
                  <td><div style="font-weight:600">${esc(u.name)}</div><div class="meta">${esc(u.email)}</div></td>
                  <td>${esc(u.group)}</td>
                  <td>
                    <select class="select select-sm" data-member-role="${u.id}" ${caps.manage ? '' : 'disabled'} style="width:auto" aria-label="Role for ${esc(u.name)}">
                      ${STATE.roles.map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}
                    </select>
                  </td>
                  <td>${rc.edit ? '<span class="badge badge-ok">Yes</span>' : '<span class="meta">No</span>'}</td>
                  <td>${rc.approve ? '<span class="badge badge-info">Yes (others’)</span>' : '<span class="meta">No</span>'}</td>
                  <td>${rc.publish ? '<span class="badge badge-published">Yes</span>' : '<span class="meta">No</span>'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  main.querySelectorAll('[data-member-role]').forEach(sel => sel.onchange = async () => {
    await api(`/v1/team/${sel.dataset.memberRole}`, { method: 'PATCH', body: { role: sel.value } });
    await refreshBootstrap();
    showToast(`Role updated to ${sel.value}`, 'ok');
  });
}

export function renderSettingsView(main, { refreshBootstrap, renderCurrentRoute }) {
  const caps = STATE.capabilities;
  const tab = STATE.settingsTab || 'security';
  main.innerHTML = `
    <div class="page-wrap">
      <div class="page-header">
        <div><h1>Organization Settings</h1><p class="meta" style="margin-top:4px">${esc(STATE.org.name)} · Data residency: ${esc(STATE.org.region)}</p></div>
        ${!caps.orgAdmin ? `<span class="badge badge-warn">${icon('lock', 12)} Org Admin required</span>` : ''}
      </div>
      <div class="tabs" role="tablist">
        ${[['security', 'Security & SSO'], ['sharing', 'Sharing Policy'], ['ai', 'AI & Privacy'], ['audit', `Audit Log (${STATE.auditLog.length})`]].map(([id, lbl]) => `
          <button class="tab-btn" role="tab" aria-selected="${tab === id}" data-stab="${id}">${esc(lbl)}</button>
        `).join('')}
      </div>
      <div id="settings-tab-body"></div>
    </div>
  `;
  main.querySelectorAll('[data-stab]').forEach(b => b.onclick = () => { STATE.settingsTab = b.dataset.stab; renderCurrentRoute(); });
  const body = document.getElementById('settings-tab-body');

  if (tab === 'security') {
    body.innerHTML = `
      <div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">
        <h2>Identity &amp; Encryption</h2>
        <div class="meta">SSO: <strong>${esc(STATE.org.ssoProvider)}</strong> · SCIM active · MFA enforced via IdP</div>
        <div class="meta">Audit log entries are SHA-256 hash-chained in SQLite.</div>
      </div>
    `;
  } else if (tab === 'sharing') {
    body.innerHTML = `
      <div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">
        <h2>Default Visibility &amp; Public Link Policy</h2>
        <p class="meta" style="margin:0">New guides default to Organization only.</p>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px">
          <input type="checkbox" id="set-public-links" ${STATE.org.allowPublicLinks ? 'checked' : ''} ${caps.orgAdmin ? '' : 'disabled'} />
          Allow Publishers to create unauthenticated Public Links (Org Admin only)
        </label>
      </div>
    `;
    document.getElementById('set-public-links')?.addEventListener('change', async e => {
      await api('/v1/org/settings', { method: 'PATCH', body: { allowPublicLinks: e.target.checked } });
      await refreshBootstrap();
      showToast(`Public links ${e.target.checked ? 'enabled' : 'disabled'}`, 'ok');
    });
  } else if (tab === 'ai') {
    body.innerHTML = `
      <div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">
        <h2>AI Processing &amp; Residency</h2>
        <div class="meta">Region: <strong>${esc(STATE.org.region)}</strong> · Customer content is never used to train external models.</div>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px">
          <input type="checkbox" id="set-ai-on" ${STATE.org.aiEnabled ? 'checked' : ''} ${caps.orgAdmin ? '' : 'disabled'} />
          Enable AI Copilot &amp; screenshot drafting
        </label>
      </div>
    `;
    document.getElementById('set-ai-on')?.addEventListener('change', async e => {
      await api('/v1/org/settings', { method: 'PATCH', body: { aiEnabled: e.target.checked } });
      await refreshBootstrap();
      showToast(`AI ${e.target.checked ? 'enabled' : 'disabled'}`, 'ok');
    });
  } else {
    body.innerHTML = `
      <div class="card card-pad" style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h2>Hash-Chained Append-Only Audit Log</h2>
          <button class="btn btn-sm" id="export-audit-btn" ${caps.orgAdmin ? '' : 'disabled'}>${icon('download', 14)} Export JSON</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
            <tbody>
              ${STATE.auditLog.map(a => `
                <tr><td class="meta">${esc(a.ts)}</td><td><strong>${esc(a.actor)}</strong></td><td><span class="badge badge-draft">${esc(a.role)}</span></td><td class="mono">${esc(a.action)}</td><td>${esc(a.target)}</td><td class="meta">${esc(a.detail)}</td></tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('export-audit-btn')?.addEventListener('click', async () => {
      const data = await api('/v1/audit/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'waypoint-audit-log.json'; a.click();
      await refreshBootstrap();
      showToast('Audit log exported & audited', 'ok');
    });
  }
}
