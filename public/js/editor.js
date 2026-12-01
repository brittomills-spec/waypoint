import { icon, esc, renderMockScreen, isVideoUrl } from './icons.js';
import { STATE, getActiveGuide, statusBadgeHtml, showToast, openModal, closeModal, copyGuideShareUrl, renderThemeToggleHtml } from './state.js';
import { api, flushOfflineQueue, uploadMediaFile } from './api.js';

const BLOCK_CATALOG = [
  { type: 'text', label: 'Text paragraph', cmd: '/text', defaultText: 'Additional explanation for this step.' },
  { type: 'heading', label: 'Heading', cmd: '/heading', defaultText: 'Section note' },
  { type: 'tip', label: 'Tip (expandable in reader)', cmd: '/tip', defaultText: 'Pro tip: use search to jump directly to an item.' },
  { type: 'warning', label: 'Warning (always visible)', cmd: '/warning', defaultText: 'Verify filters before exporting sensitive records.' },
  { type: 'note', label: 'Note', cmd: '/note', defaultText: 'Applies to Power BI Workspace v2.' },
  { type: 'callout', label: 'Callout', cmd: '/callout', defaultText: 'Key constraint or policy callout.' },
  { type: 'checklist', label: 'Checklist', cmd: '/checklist', items: [{ text: 'Confirm region filter is active', done: false }, { text: 'Verify date range', done: false }] },
  { type: 'table', label: 'Table', cmd: '/table', rows: [['Field', 'Expected Value'], ['Region', 'India'], ['Format', '.xlsx']] },
  { type: 'code', label: 'Code snippet', cmd: '/code', defaultText: "Region = 'India' AND FY = 2026" },
  { type: 'button', label: 'Action button', cmd: '/button', defaultText: 'Open Sales Workspace', url: 'https://app.powerbi.com' },
  { type: 'link', label: 'External link', cmd: '/link', defaultText: 'Data Governance Policy', url: 'https://intranet.meridian-corp.example/policy' },
  { type: 'download', label: 'Download attachment', cmd: '/download', defaultText: 'Q4-Sales-Filter-Reference.xlsx (42 KB)' },
  { type: 'image', label: 'Inline image', cmd: '/image', defaultText: 'Reference visual attached' },
  { type: 'video', label: 'Video clip', cmd: '/video', defaultText: 'Walkthrough clip (0:45 · Captions enabled)' },
  { type: 'gif', label: 'Animated GIF', cmd: '/gif', defaultText: 'Dropdown scroll animation' },
  { type: 'embed', label: 'Interactive embed', cmd: '/embed', defaultText: 'Embedded live Power BI report view' },
  { type: 'divider', label: 'Divider', cmd: '/divider', defaultText: '' },
  { type: 'hotspot', label: 'Jump to Hotspot tool', cmd: '/hotspot', defaultText: '' }
];

export function createEditorController({ refreshBootstrap, openReader, openPdfModal, closeEditorRoute }) {
  let saveTimer = null;

  function openEditor(guideId, stepIdx = 0) {
    STATE.activeGuideId = guideId;
    const g = getActiveGuide();
    if (!g) return;
    STATE.activeStepIndex = Math.max(0, Math.min(stepIdx, g.steps.length - 1));
    STATE.selectedAnnId = null;
    STATE.activeTool = 'select';
    STATE.undoStack = [];
    STATE.redoStack = [];
    STATE.copilotSuggestion = null;
    document.getElementById('app-shell').hidden = true;
    document.getElementById('editor-root').hidden = false;
    window.location.hash = `#/edit/${guideId}`;
    renderEditor();
  }

  function closeEditor() {
    STATE.activeGuideId = null;
    document.getElementById('editor-root').hidden = true;
    document.getElementById('app-shell').hidden = false;
    window.location.hash = '#/';
    closeEditorRoute();
  }

  function pushUndo(g, label = 'Edit') {
    STATE.undoStack.push({
      label, title: g.title, description: g.description, status: g.status,
      sections: JSON.parse(JSON.stringify(g.sections)),
      steps: JSON.parse(JSON.stringify(g.steps))
    });
    if (STATE.undoStack.length > 30) STATE.undoStack.shift();
    STATE.redoStack = [];
  }

  function performUndo() {
    const g = getActiveGuide();
    if (!g || !STATE.undoStack.length) return;
    STATE.redoStack.push({
      title: g.title, description: g.description, status: g.status,
      sections: JSON.parse(JSON.stringify(g.sections)),
      steps: JSON.parse(JSON.stringify(g.steps))
    });
    const snap = STATE.undoStack.pop();
    g.title = snap.title; g.description = snap.description; g.status = snap.status;
    g.sections = snap.sections; g.steps = snap.steps;
    STATE.activeStepIndex = Math.min(STATE.activeStepIndex, Math.max(0, g.steps.length - 1));
    STATE.selectedAnnId = null;
    persistGuide(g);
    renderEditor();
    showToast(`Undid ${snap.label || 'last change'}`, 'info');
  }

  function performRedo() {
    const g = getActiveGuide();
    if (!g || !STATE.redoStack.length) return;
    STATE.undoStack.push({
      label: 'Redo', title: g.title, description: g.description, status: g.status,
      sections: JSON.parse(JSON.stringify(g.sections)),
      steps: JSON.parse(JSON.stringify(g.steps))
    });
    const snap = STATE.redoStack.pop();
    g.title = snap.title; g.description = snap.description; g.status = snap.status;
    g.sections = snap.sections; g.steps = snap.steps;
    persistGuide(g);
    renderEditor();
  }

  function persistGuide(g) {
    if (g.status === 'Approved') {
      g.status = 'Draft';
      showToast('Editing after approval reset status to Draft.', 'warn');
    }
    g._dirtySeq = (g._dirtySeq || 0) + 1;
    STATE.saveStatus = STATE.isOffline ? 'Offline — changes kept on this device' : 'Saving…';
    const el = document.getElementById('ed-save-state');
    if (el) el.textContent = STATE.saveStatus;

    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (g._saveInFlight) {
        g._resaveNeeded = true;
        return;
      }
      g._saveInFlight = true;
      const sentSeq = g._dirtySeq;
      try {
        const res = await api(`/v1/guides/${g.id}`, {
          method: 'PATCH',
          headers: { 'If-Match': `"${g.revision}"` },
          body: { title: g.title, description: g.description, sections: g.sections, steps: g.steps },
          queueable: true
        });
        if (res.offlineQueued) {
          STATE.saveStatus = 'Saved offline — queued for sync';
          const sEl = document.getElementById('ed-save-state');
          if (sEl) sEl.textContent = STATE.saveStatus;
          return;
        }
        if (res.guide) {
          g.revision = res.guide.revision;
          g.status = res.guide.status;
          g.versionNumber = res.guide.versionNumber;
          g.draftVersionNumber = res.guide.draftVersionNumber;
          g.hasNewerDraft = res.guide.hasNewerDraft;
          g.updatedAt = res.guide.updatedAt;
          g.updatedTs = res.guide.updatedTs;
          const idx = STATE.guides.findIndex(x => x.id === g.id);
          if (idx >= 0) STATE.guides[idx] = g;
          const revEl = document.getElementById('ed-rev-label');
          if (revEl) revEl.textContent = `v${g.draftVersionNumber} · rev ${g.revision}`;
        }
        if (g._dirtySeq !== sentSeq || g._resaveNeeded) {
          g._resaveNeeded = false;
          persistGuide(g);
          return;
        }
        STATE.saveStatus = 'Saved just now';
        const sEl = document.getElementById('ed-save-state');
        if (sEl) sEl.textContent = STATE.saveStatus;
      } catch (err) {
        if (err.status === 409 && err.payload?.code === 'REVISION_CONFLICT') {
          STATE.conflictState = {
            stepTitle: g.steps[STATE.activeStepIndex]?.title || 'Step',
            mine: g.steps[STATE.activeStepIndex]?.title || g.title,
            theirs: err.payload.serverSteps?.[STATE.activeStepIndex]?.title || err.payload.serverTitle,
            serverRevision: err.payload.serverRevision
          };
          STATE.saveStatus = 'Conflict detected';
          renderEditor();
        } else {
          STATE.saveStatus = 'Couldn’t save — retrying';
          showToast(err.message, 'err');
        }
      } finally {
        g._saveInFlight = false;
      }
    }, 320);
  }

  function renderEditor() {
    const root = document.getElementById('editor-root');
    const g = getActiveGuide();
    if (!g) return;
    const caps = g.capabilities || STATE.capabilities;
    const inReviewLocked = g.status === 'In Review';
    const canEditGuide = caps.edit && !inReviewLocked;
    const step = g.steps[STATE.activeStepIndex] || g.steps[0];
    if (!step) return;

    const aiDraftCount = g.steps.filter(s => s.aiState === 'suggested').length;
    const piiPendingCount = g.steps.reduce((s, st) => s + (st.piiFlags || []).filter(p => !p.resolved).length, 0);

    let primaryBtnHtml = '';
    if (g.status === 'Draft') {
      primaryBtnHtml = caps.requestReview
        ? `<button class="btn btn-primary" id="ed-req-review">Request review</button>`
        : `<button class="btn" disabled>Read-only (${esc(STATE.role)})</button>`;
    } else if (g.status === 'In Review') {
      primaryBtnHtml = caps.canApproveThisGuide
        ? `<button class="btn" id="ed-req-changes">Request changes</button><button class="btn btn-primary" id="ed-approve-btn">Approve</button>`
        : `<button class="btn btn-demo" id="ed-demo-archana">${icon('sparkle', 14)} Demo: Archana approves</button><button class="btn" disabled title="${esc(caps.cannotApproveReason || '')}">Awaiting review</button>`;
    } else if (g.status === 'Approved') {
      primaryBtnHtml = caps.publish
        ? `<button class="btn btn-primary" id="ed-publish-btn">Publish</button>`
        : `<button class="btn" id="ed-locked-publish">${icon('lock', 14)} Publish (Locked)</button>`;
    } else if (g.status === 'Published') {
      primaryBtnHtml = `<button class="btn btn-primary" id="ed-share-btn">${icon('share', 14)} Share</button>`;
    }

    const ribbons = [];
    if (STATE.isOffline) {
      ribbons.push(`<div class="editor-ribbon ribbon-warn"><span><strong>You’re offline</strong> — edits buffered in localStorage (${STATE.offlineQueueCount} queued).</span><button class="btn btn-sm" id="ed-reconnect-btn">Reconnect &amp; sync</button></div>`);
    }
    if (STATE.conflictState) {
      ribbons.push(`<div class="editor-ribbon ribbon-err"><span><strong>Concurrent edit conflict (409):</strong> Server has a newer revision for "${esc(STATE.conflictState.stepTitle)}".</span><button class="btn btn-sm" id="ed-resolve-conflict">Resolve conflict</button></div>`);
    }
    if (g.hasNewerDraft && g.liveSnapshot) {
      ribbons.push(`<div class="editor-ribbon ribbon-info"><span>Live version <strong>v${esc(g.versionNumber)}</strong> is unchanged. Editing newer draft <strong>v${esc(g.draftVersionNumber)}</strong>.</span><button class="btn btn-sm" id="ed-compare-live">Compare with live</button></div>`);
    }
    if (inReviewLocked) {
      ribbons.push(`<div class="editor-ribbon ribbon-warn"><span><strong>In Review:</strong> Editing is paused while reviewer checks this guide.</span>${caps.requestReview ? `<button class="btn btn-sm" id="ed-withdraw-review">Withdraw review request</button>` : ''}</div>`);
    } else if (aiDraftCount > 0 || piiPendingCount > 0) {
      ribbons.push(`<div class="editor-ribbon ribbon-ai"><span>${icon('sparkle', 14)} <strong>Review checklist:</strong> ${aiDraftCount} AI draft step(s) · ${piiPendingCount} unresolved PII flag(s).</span><div style="display:flex;gap:6px"><button class="btn btn-sm btn-ai-soft" id="ed-ribbon-copilot">Open Copilot</button>${aiDraftCount > 0 && canEditGuide ? `<button class="btn btn-sm" id="ed-accept-all-ai">Accept all AI text</button>` : ''}</div></div>`);
    }

    const tools = [
      { id: 'select', label: 'Select', key: 'V', icon: 'cursor' },
      { id: 'hotspot', label: 'Hotspot', key: 'H', icon: 'target' },
      { id: 'marker', label: 'Marker', key: 'M', icon: 'hash' },
      { id: 'arrow', label: 'Arrow', key: 'A', icon: 'arrowUpRight' },
      { id: 'highlight', label: 'Highlight', key: 'R', icon: 'square' },
      { id: 'blur', label: 'Blur / Redact', key: 'B', icon: 'blur' },
      { id: 'zoom', label: 'Zoom', key: 'Z', icon: 'zoomIn' },
      { id: 'callout', label: 'Callout', key: 'T', icon: 'type' },
      { id: 'crop', label: 'Crop', key: 'C', icon: 'crop' }
    ];

    root.innerHTML = `
      <header class="editor-topbar">
        <div class="editor-topbar-left">
          <button class="btn btn-ghost btn-sm" id="ed-back-btn">${icon('arrowLeft', 15)} Library</button>
          <input class="editor-title-input" id="ed-title-input" value="${esc(g.title)}" ${canEditGuide ? '' : 'readonly'} aria-label="Guide title" />
          ${statusBadgeHtml(g.status)}
          <span class="meta" id="ed-rev-label">v${esc(g.draftVersionNumber)} · rev ${g.revision}</span>
          <span class="meta" id="ed-save-state" aria-live="polite">${esc(STATE.saveStatus)}</span>
        </div>
        <div class="editor-topbar-right">
          <button class="btn btn-icon btn-sm" id="ed-undo-btn" ${STATE.undoStack.length && canEditGuide ? '' : 'disabled'} title="Undo" aria-label="Undo">${icon('undo', 15)}</button>
          <button class="btn btn-icon btn-sm" id="ed-redo-btn" ${STATE.redoStack.length && canEditGuide ? '' : 'disabled'} title="Redo" aria-label="Redo">${icon('redo', 15)}</button>
          <button class="btn btn-sm" id="ed-history-btn">${icon('history', 14)} History</button>
          <button class="btn btn-sm" id="ed-preview-btn">${icon('eye', 14)} Preview</button>
          <button class="btn btn-sm" id="ed-copy-preview-btn" title="Copy shareable draft preview URL">${icon('share', 14)} Share link</button>
          <button class="btn btn-sm" id="ed-pdf-btn">${icon('download', 14)} PDF</button>
          <button class="btn btn-sm editor-inspector-toggle" id="ed-insp-toggle">${icon('sliders', 14)} Inspector</button>
          ${renderThemeToggleHtml('ed-theme-btn')}
          ${primaryBtnHtml}
        </div>
      </header>
      ${ribbons.join('')}
      <div class="editor-ribbon ribbon-info mobile-editor-banner"><span>Mobile view: text editing &amp; reordering enabled. Open on desktop to place hotspots.</span></div>

      <div class="editor-workspace">
        <aside class="editor-left" aria-label="Step navigator">
          <div class="panel-header">
            <span style="font-size:12px;font-weight:700;color:var(--text-2)">Steps (${g.steps.length})</span>
            <div style="display:flex;gap:4px">
              <button class="btn btn-ghost btn-sm" id="ed-add-sec-btn" ${canEditGuide ? '' : 'disabled'}>+ Section</button>
              <button class="btn btn-sm" id="ed-add-step-btn" ${canEditGuide ? '' : 'disabled'}>${icon('plus', 13)} Step</button>
            </div>
          </div>
          <div class="step-list" id="ed-step-list" role="listbox" aria-label="Guide steps" tabindex="0">
            ${renderStepNav(g, canEditGuide)}
          </div>
        </aside>

        <main class="editor-center" id="ed-center">
          <div class="canvas-toolbar" role="toolbar" aria-label="Annotation tools">
            ${tools.map(t => `<button class="tool-btn" data-tool="${t.id}" aria-pressed="${STATE.activeTool === t.id}" title="${esc(t.label)} (${t.key})" ${canEditGuide ? '' : 'disabled'}>${icon(t.icon, 14)}<span class="tool-label">${esc(t.label)}</span></button>`).join('')}
          </div>
          <div class="editor-center-inner">
            ${step.lowRes ? `
              <div class="callout-box callout-warning" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                <span><strong>Low-resolution screenshot:</strong> Width under 1000px may blur in PDF export.</span>
                <div style="display:flex;gap:6px"><button class="btn btn-sm" id="lowres-replace">Replace with HD</button><button class="btn btn-sm" id="lowres-keep">Keep</button></div>
              </div>
            ` : ''}
            ${renderEditorCanvas(step, canEditGuide)}
            <div class="step-content-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <div style="display:flex;align-items:center;gap:8px">
                  <span class="meta" style="font-weight:700">STEP ${STATE.activeStepIndex + 1} OF ${g.steps.length}</span>
                  ${step.aiState === 'suggested' ? `<span class="badge badge-ai">${icon('sparkle', 11)} AI draft</span>` : ''}
                  ${(step.piiFlags || []).some(p => !p.resolved) ? `<span class="badge badge-err">Sensitive data flagged</span>` : ''}
                </div>
                ${step.aiState === 'suggested' && canEditGuide ? `<button class="btn btn-sm btn-ai-soft" id="ed-accept-step-ai">${icon('check', 13)} Accept AI step</button>` : ''}
              </div>
              <input class="step-title-edit" id="ed-step-title" value="${esc(step.title)}" ${canEditGuide ? '' : 'readonly'} aria-label="Step title" />
              <textarea class="step-instr-edit" id="ed-step-instr" rows="2" ${canEditGuide ? '' : 'readonly'} aria-label="Step instruction">${esc(step.instruction)}</textarea>
              <div class="blocks-list">${(step.blocks || []).map((b, bi) => renderBlockRow(b, bi, canEditGuide)).join('')}</div>
              ${canEditGuide ? `
                <div style="display:flex;align-items:center;gap:8px;padding-top:4px">
                  <input class="input" id="ed-slash-trigger" placeholder="Type / for blocks (/tip, /warning, /checklist, /hotspot)…" style="max-width:440px" aria-label="Slash command" />
                  <button class="btn btn-sm" id="ed-add-block-btn">${icon('plus', 13)} Add block</button>
                </div>
              ` : ''}
            </div>
          </div>
        </main>

        <aside class="editor-right ${STATE.inspectorOpen ? 'open' : ''}" id="ed-right" aria-label="Properties inspector">
          <div class="tabs" role="tablist" style="padding:0 10px">
            <button class="tab-btn" role="tab" aria-selected="${STATE.editorTab === 'properties'}" data-edtab="properties">Properties</button>
            <button class="tab-btn" role="tab" aria-selected="${STATE.editorTab === 'comments'}" data-edtab="comments">Comments (${g.comments.filter(c => !c.resolved).length})</button>
            <button class="tab-btn" role="tab" aria-selected="${STATE.editorTab === 'copilot'}" data-edtab="copilot">${icon('sparkle', 13)} Copilot</button>
          </div>
          <div class="inspector-body">${renderInspector(g, step, canEditGuide)}</div>
        </aside>
      </div>
    `;

    bindEvents(g, step, canEditGuide);
  }

  function renderStepNav(g, canEditGuide) {
    let html = '', lastSec = null;
    g.steps.forEach((st, idx) => {
      if (st.sectionId !== lastSec) {
        lastSec = st.sectionId;
        const sec = g.sections.find(s => s.id === st.sectionId);
        if (sec) {
          html += `
            <div class="section-header-row">
              <button class="btn btn-ghost btn-sm" data-toggle-sec="${sec.id}" style="padding:2px 4px;font-weight:700">${icon(sec.collapsed ? 'chevronRight' : 'chevronDown', 13)} ${esc(sec.title)}</button>
              ${sec.locked ? `<span title="Locked template section">${icon('lock', 12)}</span>` : (canEditGuide ? `<button class="btn btn-ghost btn-sm" data-rename-sec="${sec.id}" style="padding:2px 4px;font-size:11px">Rename</button>` : '')}
            </div>
          `;
        }
      }
      const sec = g.sections.find(s => s.id === st.sectionId);
      if (sec?.collapsed && idx !== STATE.activeStepIndex) return;
      const hasPii = (st.piiFlags || []).some(p => !p.resolved);
      html += `
        <div class="step-card" role="option" tabindex="${idx === STATE.activeStepIndex ? '0' : '-1'}" aria-selected="${idx === STATE.activeStepIndex}" draggable="${canEditGuide}" data-step-idx="${idx}">
          <span style="color:var(--text-3);display:grid;place-items:center">${icon('grip', 13)}</span>
          <div class="step-thumb">${st.screenKey || st.mediaUrl ? renderMockScreen(st.screenKey, st.mediaUrl) : ''}</div>
          <div class="step-card-meta">
            <div class="step-card-title">${idx + 1}. ${esc(st.title)}</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              ${st.aiState === 'suggested' ? `<span class="badge badge-ai" style="font-size:10px;padding:0 5px">AI draft</span>` : ''}
              ${hasPii ? `<span class="badge badge-err" style="font-size:10px;padding:0 5px">PII</span>` : ''}
              ${st.lowRes ? `<span class="badge badge-warn" style="font-size:10px;padding:0 5px">Low-res</span>` : ''}
            </div>
          </div>
          ${canEditGuide ? `
            <div class="step-card-actions">
              <button class="btn btn-ghost btn-sm" data-dup-step="${idx}" aria-label="Duplicate step ${idx + 1}" style="padding:2px 4px">${icon('copy', 12)}</button>
              ${g.steps.length > 1 ? `<button class="btn btn-ghost btn-sm" data-del-step="${idx}" aria-label="Delete step ${idx + 1}" style="padding:2px 4px">${icon('trash', 12)}</button>` : ''}
            </div>
          ` : ''}
        </div>
      `;
    });
    return html;
  }

  function renderEditorCanvas(step, canEditGuide) {
    if (!step.screenKey && !step.mediaUrl) {
      return `
        <div class="canvas-frame" style="display:grid;place-items:center;background:var(--surface)">
          <div style="text-align:center;padding:24px;display:flex;flex-direction:column;align-items:center;gap:10px">
            <div style="color:var(--text-3)">${icon('image', 32)}</div>
            <strong>No screenshot on this step yet</strong>
            ${canEditGuide ? `<div style="display:flex;gap:8px"><label class="btn btn-primary btn-sm" style="cursor:pointer">Upload image<input type="file" id="step-img-upload" accept="image/*" style="display:none" /></label><button class="btn btn-sm" id="step-load-sample">Insert sample Power BI screen</button></div>` : ''}
          </div>
        </div>
      `;
    }
    const crop = step.crop;
    const cropStyle = crop ? `transform:scale(${(100 / Math.max(15, crop.w)).toFixed(2)});transform-origin:${crop.x}% ${crop.y}%` : '';
    let markerNum = 0;
    const arrows = (step.annotations || []).filter(a => a.type === 'arrow');
    const annHtml = (step.annotations || []).map(a => {
      const sel = a.id === STATE.selectedAnnId;
      const col = a.colorOverride ? `--g-ann:${a.colorOverride};` : '';
      if (a.type === 'arrow') return '';
      if (a.type === 'marker') { markerNum++; return `<div class="ann-item ann-marker ${sel ? 'selected' : ''}" data-ann-id="${a.id}" style="left:${a.x}%;top:${a.y}%;${col}">${markerNum}</div>`; }
      if (a.type === 'callout') return `<div class="ann-item ann-callout ${sel ? 'selected' : ''}" data-ann-id="${a.id}" style="left:${a.x}%;top:${a.y}%;${col}">${esc(a.label || 'Callout')}</div>`;
      const cls = { hotspot: 'ann-hotspot', highlight: 'ann-highlight', blur: 'ann-blur', zoom: 'ann-zoom' }[a.type] || 'ann-highlight';
      return `<div class="ann-item ${cls} ${sel ? 'selected' : ''}" data-ann-id="${a.id}" style="left:${a.x}%;top:${a.y}%;width:${a.w}%;height:${a.h}%;${col}">${a.type === 'hotspot' ? `<span class="ann-hotspot-beacon" style="${a.colorOverride ? 'background:' + a.colorOverride : ''}"></span>` : ''}${sel && canEditGuide ? `<div class="ann-resize-handle" data-resize-ann="${a.id}"></div>` : ''}</div>`;
    }).join('');

    const stepIsVideo = isVideoUrl(step.mediaUrl);
    return `
      <div class="canvas-frame" id="ed-canvas-frame">
        <div class="canvas-media-layer" style="${cropStyle}">${renderMockScreen(step.screenKey, step.mediaUrl, true)}</div>
        <svg class="ann-svg-arrows" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs><marker id="ed-arrowhead" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="var(--g-ann)" /></marker></defs>
          ${arrows.map(a => `<line x1="${a.x}" y1="${a.y}" x2="${a.x2}" y2="${a.y2}" stroke="${a.colorOverride || 'var(--g-ann)'}" stroke-width="0.65" marker-end="url(#ed-arrowhead)" style="pointer-events:stroke;cursor:pointer" data-ann-id="${a.id}" />`).join('')}
        </svg>
        <div class="canvas-ann-layer ${STATE.activeTool === 'select' ? 'tool-select' : ''} ${stepIsVideo ? 'has-video' : ''}" id="ed-ann-layer">
          ${annHtml}
          <div id="ed-draw-preview" hidden style="position:absolute;border:2px dashed var(--brand);background:rgba(31,95,191,0.12);pointer-events:none"></div>
        </div>
      </div>
      ${stepIsVideo && canEditGuide ? `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:6px 10px;background:var(--surface);border:1px solid var(--border)">
          <span class="meta">Pause the video at any moment and turn that frame into an annotated screenshot step.</span>
          <button type="button" class="btn btn-sm btn-primary" id="ed-capture-frame-btn">${icon('plus', 13)} Capture current frame as step</button>
        </div>
      ` : ''}
    `;
  }

  function renderBlockRow(b, bi, canEditGuide) {
    let body = '';
    if (b.type === 'divider') body = `<hr style="border:none;border-top:1px solid var(--border);margin:8px 0" />`;
    else if (b.type === 'checklist') body = `<div style="display:flex;flex-direction:column;gap:4px">${(b.items || []).map((it, ii) => `<div style="display:flex;align-items:center;gap:8px;font-size:13px"><input type="checkbox" data-chk-block="${bi}" data-chk-item="${ii}" ${it.done ? 'checked' : ''} aria-label="Toggle checklist item ${ii + 1}" /><input class="input" data-chk-text="${bi}" data-chk-item="${ii}" value="${esc(it.text)}" ${canEditGuide ? '' : 'readonly'} aria-label="Checklist item ${ii + 1} text" style="padding:3px 7px" /></div>`).join('')}</div>`;
    else if (b.type === 'table') body = `<table class="data-table" style="border:1px solid var(--border)">${(b.rows || []).map((r, ri) => `<tr>${r.map(c => ri === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
    else if (b.type === 'code') body = `<pre class="mono" style="margin:0;padding:10px;background:#18202D;color:#F5F6F8;border-radius:6px">${esc(b.text)}</pre>`;
    else if (b.type === 'video') body = `
      <div style="border:1px solid var(--border);background:var(--surface-2);padding:10px;display:flex;flex-direction:column;gap:8px">
        ${b.mediaUrl ? `<video controls playsinline preload="metadata" src="${esc(b.mediaUrl)}" style="width:100%;max-height:240px;background:#111827;border-radius:4px;display:block"></video>` : ''}
        <div style="display:flex;gap:8px;align-items:center">
          <input class="input" data-block-text="${bi}" value="${esc(b.text)}" ${canEditGuide ? '' : 'readonly'} aria-label="Video block caption" placeholder="Video clip title or caption…" />
          ${canEditGuide ? `<label class="btn btn-sm" style="cursor:pointer;flex-shrink:0">${icon('upload', 13)} ${b.mediaUrl ? 'Replace clip' : 'Upload clip'}<input type="file" data-blk-video="${bi}" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" style="display:none" /></label>` : ''}
        </div>
      </div>`;
    else if (b.type === 'button') body = `<button type="button" class="btn btn-primary btn-sm">${esc(b.text)}</button>`;
    else if (['tip', 'warning', 'note', 'callout'].includes(b.type)) {
      const cls = b.type === 'tip' ? 'callout-tip' : b.type === 'warning' ? 'callout-warning' : b.type === 'note' ? 'callout-note' : '';
      body = `
        <div class="callout-box ${cls}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <strong style="text-transform:uppercase;font-size:11px">${esc(b.type)}</strong>
            ${b.verifyFlag ? `<span class="badge badge-warn">Verify fact</span>` : ''}
          </div>
          <input class="input" data-block-text="${bi}" value="${esc(b.text)}" ${canEditGuide ? '' : 'readonly'} aria-label="${esc(b.type)} callout text" style="background:var(--surface);color:var(--text)" />
          ${b.verifyFlag && canEditGuide ? `<div style="display:flex;gap:6px;margin-top:6px"><button class="btn btn-sm" data-verify-keep="${bi}">Keep</button><button class="btn btn-danger-soft btn-sm" data-verify-del="${bi}">Remove</button></div>` : ''}
        </div>`;
    } else body = `<input class="input" data-block-text="${bi}" value="${esc(b.text)}" ${canEditGuide ? '' : 'readonly'} aria-label="${esc(b.type)} block text" />`;

    return `
      <div class="block-row">
        ${canEditGuide ? `<div class="block-controls"><button class="btn btn-ghost btn-icon btn-sm" data-blk-up="${bi}" aria-label="Move block up">↑</button><button class="btn btn-ghost btn-icon btn-sm" data-blk-del="${bi}" aria-label="Delete block">${icon('trash', 12)}</button></div>` : ''}
        <div class="block-body">${body}</div>
      </div>
    `;
  }

  function renderInspector(g, step, canEditGuide) {
    if (STATE.editorTab === 'comments') {
      const list = g.comments.filter(c => c.stepId === step.id);
      return `
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="field"><label for="ed-comment-in">Comment on Step ${STATE.activeStepIndex + 1}</label><textarea id="ed-comment-in" class="textarea" rows="2" placeholder="Mention @Archana or @Rishika…"></textarea>
            <div style="display:flex;gap:4px;flex-wrap:wrap">${STATE.team.slice(0, 4).map(m => `<button type="button" class="btn btn-ghost btn-sm" data-mention-chip="@${esc(m.name)}">@${esc(m.name.split(' ')[0])}</button>`).join('')}</div>
          </div>
          <button class="btn btn-primary btn-sm" id="ed-post-comment">Post comment</button>
          <div style="border-top:1px solid var(--border);padding-top:10px;display:flex;flex-direction:column;gap:8px">
            ${list.length ? list.map(c => {
              const au = STATE.team.find(u => u.id === c.authorId) || STATE.currentUser;
              return `<div style="padding:10px;border:1px solid var(--border);background:${c.resolved ? 'var(--bg)' : 'var(--surface)'}"><div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:12px">${esc(au.name)}</strong><span class="meta">${c.resolved ? 'Resolved · ' : ''}${esc(c.at)}</span></div><p style="margin:6px 0;font-size:13px;color:${c.resolved ? 'var(--text-2)' : 'var(--text)'}">${esc(c.body)}</p><button class="btn btn-ghost btn-sm" data-toggle-resolve="${c.id}" data-res-next="${!c.resolved}">${c.resolved ? 'Reopen' : 'Resolve'}</button></div>`;
            }).join('') : `<p class="meta">No comments on this step yet.</p>`}
          </div>
        </div>
      `;
    }

    if (STATE.editorTab === 'copilot') {
      const sug = STATE.copilotSuggestion;
      const cmds = [
        ['pii', 'Detect sensitive information', 'M'],
        ['alt', 'Generate alt text', 'M'],
        ['shorten', 'Make instructions shorter', 'M'],
        ['beginner', 'Rewrite this for a beginner', 'M'],
        ['missing', 'Add missing steps', 'M'],
        ['dedupe', 'Remove duplicate steps', 'M'],
        ['summary', 'Summarize this process', 'M'],
        ['exec', 'Create an executive version', 'Phase 2'],
        ['translate', 'Translate this guide', 'Phase 2']
      ];
      return `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="meta">Copilot runs server-side via <code>POST /v1/guides/${esc(g.id)}/ai/copilot</code>.</div>
          <div style="display:flex;gap:6px"><input id="cop-prompt-in" class="input" placeholder="Ask Copilot…" aria-label="Ask AI Copilot" /><button class="btn btn-ai btn-sm" id="cop-send-btn">Run</button></div>
          ${sug ? renderCopilotCard(sug, canEditGuide) : ''}
          <div style="display:flex;flex-direction:column;gap:6px">
            ${cmds.map(([id, lbl, ph]) => `<button class="btn btn-sm" data-cop-cmd="${id}" style="justify-content:space-between"><span>${esc(lbl)}</span><span class="badge badge-phase">${esc(ph)}</span></button>`).join('')}
          </div>
        </div>
      `;
    }

    const selAnn = (step.annotations || []).find(a => a.id === STATE.selectedAnnId);
    const missingAlt = !step.altText || !step.altText.trim();
    return `
      ${selAnn ? `
        <div class="acc-section" style="border-color:var(--brand)">
          <div class="acc-trigger" style="background:var(--k-blue-soft);color:var(--k-black)"><span>Selected: ${esc(selAnn.type.toUpperCase())}</span>${canEditGuide ? `<button class="btn btn-danger-soft btn-sm" id="insp-del-ann">Delete</button>` : ''}</div>
          <div class="acc-content">
            <div class="field"><label for="insp-ann-lbl">Label / tooltip</label><input id="insp-ann-lbl" class="input" value="${esc(selAnn.label || '')}" ${canEditGuide ? '' : 'readonly'} /></div>
            <div class="field"><label for="insp-ann-col">Color override</label>${STATE.brandKit.allowLocalOverrides ? `<input id="insp-ann-col" type="color" value="${selAnn.colorOverride || STATE.brandKit.annotation}" ${canEditGuide ? '' : 'disabled'} style="width:60px;height:32px" />` : `<div class="meta">${icon('lock', 12)} Locked by Brand Kit</div>`}</div>
          </div>
        </div>
      ` : ''}
      <details class="acc-section" open><summary class="acc-trigger">Step</summary><div class="acc-content"><div class="field"><label for="insp-step-sec">Section</label><select id="insp-step-sec" class="select" ${canEditGuide ? '' : 'disabled'}>${g.sections.map(s => `<option value="${s.id}" ${step.sectionId === s.id ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}</select></div></div></details>
      <details class="acc-section" open><summary class="acc-trigger">Annotations (${(step.annotations || []).length})</summary><div class="acc-content">${(step.annotations || []).map(a => `<button class="btn btn-sm" data-pick-ann="${a.id}" style="justify-content:space-between">${esc(a.type)}: ${esc(a.label || 'Untitled')}<span class="meta">${Math.round(a.x)}%,${Math.round(a.y)}%</span></button>`).join('') || '<span class="meta">None yet</span>'}</div></details>
      <details class="acc-section" ${missingAlt ? 'open' : ''}><summary class="acc-trigger"><span>Accessibility</span>${missingAlt ? `<span class="badge badge-warn">Missing alt</span>` : `<span class="badge badge-ok">OK</span>`}</summary><div class="acc-content"><div class="field"><label for="insp-alt">Alt text</label><textarea id="insp-alt" class="textarea" rows="2" ${canEditGuide ? '' : 'readonly'}>${esc(step.altText || '')}</textarea></div>${canEditGuide ? `<button class="btn btn-ai-soft btn-sm" id="insp-ai-alt">${icon('sparkle', 13)} Suggest alt text</button>` : ''}</div></details>
    `;
  }

  function renderCopilotCard(sug, canEditGuide) {
    if (sug.state === 'processing') return `<div class="ai-card" aria-busy="true"><strong>${icon('sparkle', 14)} AI working…</strong><span class="meta">${esc(sug.command)}</span></div>`;
    if (sug.state === 'accepted') return `<div class="ai-card" style="border-color:#B7E2C7;background:var(--ok-50)"><div style="display:flex;justify-content:space-between;align-items:center"><span class="badge badge-ok">Accepted</span><button class="btn btn-sm" id="cop-undo" ${canEditGuide ? '' : 'disabled'}>${icon('undo', 13)} Undo</button></div><span class="meta">${esc(sug.command)} applied.</span></div>`;
    if (sug.state === 'rejected') return `<div class="ai-card"><div style="display:flex;justify-content:space-between;align-items:center"><span class="meta">Nothing was changed</span><button class="btn btn-sm" id="cop-reconsider">Reconsider</button></div></div>`;
    return `
      <div class="ai-card">
        <div style="display:flex;justify-content:space-between;align-items:center"><strong style="color:var(--ai-ink)">${esc(sug.command)}</strong><span class="badge badge-ai">Suggestion</span></div>
        <div class="meta">${esc(sug.scope)}</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:200px;overflow-y:auto">
          ${sug.items.map(it => `<div style="padding:7px;background:var(--surface);border-radius:4px;border:1px solid var(--ai-border);font-size:12px"><strong>${esc(it.label)}</strong>${it.oldText ? `<div class="diff-old">${esc(it.oldText)}</div>` : ''}${it.newText ? `<div class="diff-new">${esc(it.newText)}</div>` : ''}</div>`).join('')}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-ai btn-sm" id="cop-apply" ${canEditGuide ? '' : 'disabled'}>${esc(sug.applyLabel || 'Apply')}</button>
          ${sug.altApplyLabel ? `<button class="btn btn-sm" id="cop-alt-apply" ${canEditGuide ? '' : 'disabled'}>${esc(sug.altApplyLabel)}</button>` : ''}
          <button class="btn btn-sm" id="cop-regen">Regenerate</button>
          <button class="btn btn-ghost btn-sm" id="cop-reject">Reject</button>
        </div>
      </div>
    `;
  }

  async function triggerCopilot(cmdId, variant = 1) {
    const g = getActiveGuide();
    if (!g) return;
    STATE.editorTab = 'copilot';
    STATE.copilotSuggestion = { id: cmdId, command: cmdId, state: 'processing', items: [] };
    renderEditor();
    try {
      const { suggestion } = await api(`/v1/guides/${g.id}/ai/copilot`, { method: 'POST', body: { command: cmdId, variant } });
      STATE.copilotSuggestion = {
        ...suggestion,
        id: cmdId,
        variant,
        state: 'suggestion',
        applyLabel: cmdId === 'pii' ? (suggestion.hasItems ? 'Blur all' : 'Done') : cmdId === 'alt' ? 'Apply alt text' : cmdId === 'summary' ? 'Use as description' : 'Apply',
        altApplyLabel: cmdId === 'pii' && suggestion.hasItems ? 'Not sensitive (audited)' : null
      };
      renderEditor();
    } catch (e) {
      STATE.copilotSuggestion = null;
      renderEditor();
      showToast(e.message, 'warn');
    }
  }

  function bindEvents(g, step, canEditGuide) {
    document.getElementById('ed-back-btn').onclick = closeEditor;
    document.getElementById('ed-undo-btn').onclick = performUndo;
    document.getElementById('ed-redo-btn').onclick = performRedo;
    document.getElementById('ed-preview-btn').onclick = () => openReader(g.id, true);
    document.getElementById('ed-copy-preview-btn').onclick = () => copyGuideShareUrl(g.id, !(g.liveSnapshot || g.status === 'Published'));
    document.getElementById('ed-pdf-btn').onclick = () => openPdfModal(g.id);
    document.getElementById('ed-history-btn').onclick = () => openVersionModal(g);
    document.getElementById('ed-insp-toggle')?.addEventListener('click', () => { STATE.inspectorOpen = !STATE.inspectorOpen; renderEditor(); });

    document.getElementById('ed-title-input').oninput = e => { if (!canEditGuide) return; g.title = e.target.value; persistGuide(g); };
    document.getElementById('ed-title-input').onchange = e => { if (!canEditGuide) return; pushUndo(g, 'Rename'); g.title = e.target.value.trim() || g.title; e.target.value = g.title; persistGuide(g); };
    document.getElementById('ed-step-title').oninput = e => {
      if (!canEditGuide) return;
      step.title = e.target.value; step.aiState = 'accepted';
      const navTitle = document.querySelector(`.step-card[data-step-idx="${STATE.activeStepIndex}"] .step-card-title`);
      if (navTitle) navTitle.textContent = `${STATE.activeStepIndex + 1}. ${step.title}`;
      persistGuide(g);
    };
    document.getElementById('ed-step-instr').oninput = e => { if (!canEditGuide) return; step.instruction = e.target.value; step.aiState = 'accepted'; persistGuide(g); };

    document.getElementById('ed-accept-step-ai')?.addEventListener('click', () => { pushUndo(g, 'Accept AI step'); step.aiState = 'accepted'; persistGuide(g); renderEditor(); });
    document.getElementById('ed-accept-all-ai')?.addEventListener('click', () => { pushUndo(g, 'Accept all AI'); g.steps.forEach(s => s.aiState = 'accepted'); persistGuide(g); renderEditor(); showToast('All AI text accepted', 'ok'); });
    document.getElementById('ed-ribbon-copilot')?.addEventListener('click', () => { STATE.editorTab = 'copilot'; STATE.inspectorOpen = true; renderEditor(); });

    document.getElementById('ed-req-review')?.addEventListener('click', () => openReviewModal(g));
    document.getElementById('ed-withdraw-review')?.addEventListener('click', async () => {
      const res = await api(`/v1/guides/${g.id}/reviews/withdraw`, { method: 'POST' });
      Object.assign(g, res.guide); renderEditor(); showToast('Review withdrawn', 'info');
    });
    document.getElementById('ed-demo-archana')?.addEventListener('click', async () => {
      const res = await api(`/v1/guides/${g.id}/reviews/approve`, { method: 'POST', body: { demoReviewer: true } });
      Object.assign(g, res.guide); renderEditor(); showToast('Archana Eshwaran approved (Demo)', 'ok');
    });
    document.getElementById('ed-approve-btn')?.addEventListener('click', async () => {
      try {
        const res = await api(`/v1/guides/${g.id}/reviews/approve`, { method: 'POST', body: {} });
        Object.assign(g, res.guide); renderEditor(); showToast('Guide approved', 'ok');
      } catch (e) { showToast(e.message, 'err'); }
    });
    document.getElementById('ed-req-changes')?.addEventListener('click', async () => {
      const res = await api(`/v1/guides/${g.id}/reviews/request-changes`, { method: 'POST', body: { stepId: step.id } });
      Object.assign(g, res.guide); renderEditor(); showToast('Changes requested', 'warn');
    });
    document.getElementById('ed-publish-btn')?.addEventListener('click', () => openPublishModal(g, false));
    document.getElementById('ed-share-btn')?.addEventListener('click', () => openPublishModal(g, true));
    document.getElementById('ed-locked-publish')?.addEventListener('click', () => {
      openModal('Publishing requires Publisher permission', `<p style="margin:0">Editors can create and edit guides, but only Publishers or Admins can publish to readers.</p>`, `<button class="btn" id="lp-c">Close</button>`, 'modal-sm');
      document.getElementById('lp-c').onclick = closeModal;
    });

    document.getElementById('ed-reconnect-btn')?.addEventListener('click', async () => {
      STATE.isOffline = false;
      await flushOfflineQueue();
      await refreshBootstrap();
      renderEditor();
    });
    document.getElementById('ed-resolve-conflict')?.addEventListener('click', () => {
      const c = STATE.conflictState;
      openModal('Resolve 409 conflict', `<p style="margin:0">Server has revision ${c.serverRevision}. Choose which version to keep:</p>`,
        `<button class="btn" id="cf-th">Use server version</button><button class="btn btn-primary" id="cf-mi">Force save mine</button>`, 'modal-sm');
      document.getElementById('cf-th').onclick = async () => { STATE.conflictState = null; closeModal(); await refreshBootstrap(); renderEditor(); };
      document.getElementById('cf-mi').onclick = async () => {
        g.revision = c.serverRevision; STATE.conflictState = null; closeModal(); persistGuide(g); renderEditor();
      };
    });

    document.getElementById('ed-compare-live')?.addEventListener('click', () => {
      if (!g.liveSnapshot) return;
      openModal(`Compare Draft v${g.draftVersionNumber} vs Live v${g.versionNumber}`, `
        <div style="display:flex;flex-direction:column;gap:8px">
          ${g.steps.map((s, i) => {
            const ls = g.liveSnapshot.steps[i];
            const mod = !ls || ls.title !== s.title || (ls.blocks?.length || 0) !== (s.blocks?.length || 0);
            return `<div style="padding:8px;border:1px solid var(--border);border-radius:6px;display:flex;justify-content:space-between"><span>Step ${i + 1}: ${esc(s.title)}</span><span class="badge ${mod ? 'badge-approved' : 'badge-draft'}">${mod ? 'Modified' : 'Unchanged'}</span></div>`;
          }).join('')}
        </div>
      `, `<button class="btn" id="cmp-c">Close</button>`);
      document.getElementById('cmp-c').onclick = closeModal;
    });

    // Step navigator bindings
    const stepListEl = document.getElementById('ed-step-list');
    let dragSrc = null;
    stepListEl.querySelectorAll('.step-card').forEach(card => {
      const idx = Number(card.dataset.stepIdx);
      card.onclick = e => { if (!e.target.closest('button')) { STATE.activeStepIndex = idx; STATE.selectedAnnId = null; renderEditor(); } };
      card.onkeydown = e => {
        if (e.altKey && e.key === 'ArrowUp' && canEditGuide && idx > 0) {
          e.preventDefault(); pushUndo(g, 'Reorder'); [g.steps[idx - 1], g.steps[idx]] = [g.steps[idx], g.steps[idx - 1]]; STATE.activeStepIndex = idx - 1; persistGuide(g); renderEditor();
        } else if (e.altKey && e.key === 'ArrowDown' && canEditGuide && idx < g.steps.length - 1) {
          e.preventDefault(); pushUndo(g, 'Reorder'); [g.steps[idx + 1], g.steps[idx]] = [g.steps[idx], g.steps[idx + 1]]; STATE.activeStepIndex = idx + 1; persistGuide(g); renderEditor();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && canEditGuide) {
          e.preventDefault(); pushUndo(g, 'Duplicate'); const cp = JSON.parse(JSON.stringify(g.steps[idx])); cp.id = 'st-' + Date.now(); cp.title += ' (Copy)'; g.steps.splice(idx + 1, 0, cp); STATE.activeStepIndex = idx + 1; persistGuide(g); renderEditor();
        }
      };
      card.ondragstart = () => { dragSrc = idx; };
      card.ondragover = e => { e.preventDefault(); };
      card.ondrop = e => {
        e.preventDefault();
        if (dragSrc === null || dragSrc === idx || !canEditGuide) return;
        pushUndo(g, 'Reorder'); const [m] = g.steps.splice(dragSrc, 1); g.steps.splice(idx, 0, m); STATE.activeStepIndex = idx; persistGuide(g); renderEditor();
      };
    });

    stepListEl.querySelectorAll('[data-dup-step]').forEach(b => b.onclick = e => { e.stopPropagation(); const i = Number(b.dataset.dupStep); pushUndo(g, 'Duplicate'); const cp = JSON.parse(JSON.stringify(g.steps[i])); cp.id = 'st-' + Date.now(); cp.title += ' (Copy)'; g.steps.splice(i + 1, 0, cp); STATE.activeStepIndex = i + 1; persistGuide(g); renderEditor(); });
    stepListEl.querySelectorAll('[data-del-step]').forEach(b => b.onclick = e => { e.stopPropagation(); const i = Number(b.dataset.delStep); if (g.steps.length <= 1) return; pushUndo(g, 'Delete step'); g.steps.splice(i, 1); STATE.activeStepIndex = Math.min(STATE.activeStepIndex, g.steps.length - 1); persistGuide(g); renderEditor(); showToast('Step deleted', 'info', 'Undo', performUndo); });
    stepListEl.querySelectorAll('[data-toggle-sec]').forEach(b => b.onclick = () => { const s = g.sections.find(x => x.id === b.dataset.toggleSec); if (s) { s.collapsed = !s.collapsed; renderEditor(); } });
    stepListEl.querySelectorAll('[data-rename-sec]').forEach(b => b.onclick = () => {
      const s = g.sections.find(x => x.id === b.dataset.renameSec);
      openModal('Rename section', `<div class="field"><label for="rs-i">Title</label><input id="rs-i" class="input" value="${esc(s.title)}" /></div>`, `<button class="btn" id="rs-c">Cancel</button><button class="btn btn-primary" id="rs-s">Save</button>`, 'modal-sm');
      document.getElementById('rs-c').onclick = closeModal;
      document.getElementById('rs-s').onclick = () => { s.title = document.getElementById('rs-i').value.trim() || s.title; closeModal(); persistGuide(g); renderEditor(); };
    });

    document.getElementById('ed-add-step-btn').onclick = () => {
      pushUndo(g, 'Add step');
      g.steps.splice(STATE.activeStepIndex + 1, 0, { id: 'st-' + Date.now(), sectionId: step.sectionId, title: `Step ${g.steps.length + 1}`, instruction: 'Describe the action.', screenKey: null, altText: '', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [], blocks: [], nextRule: 'next' });
      STATE.activeStepIndex++; persistGuide(g); renderEditor();
    };
    document.getElementById('ed-add-sec-btn').onclick = () => {
      pushUndo(g, 'Add section');
      const sec = { id: 'sec-' + Date.now(), title: `Section ${g.sections.length + 1}`, collapsed: false };
      g.sections.push(sec); step.sectionId = sec.id; persistGuide(g); renderEditor();
    };

    document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { STATE.activeTool = b.dataset.tool; renderEditor(); });
    document.getElementById('step-load-sample')?.addEventListener('click', () => { pushUndo(g, 'Load screen'); step.screenKey = 'pbi-overview'; persistGuide(g); renderEditor(); });
    document.getElementById('lowres-replace')?.addEventListener('click', () => { step.lowRes = false; persistGuide(g); renderEditor(); });
    document.getElementById('lowres-keep')?.addEventListener('click', () => { step.lowRes = false; persistGuide(g); renderEditor(); });

    bindCanvasEvents(g, step, canEditGuide);

    document.getElementById('ed-capture-frame-btn')?.addEventListener('click', async () => {
      const video = document.querySelector('#ed-canvas-frame video');
      if (!video) return;
      video.pause();
      try {
        const w = Math.min(1280, video.videoWidth || 1280);
        const h = Math.max(240, Math.round(w * ((video.videoHeight || 720) / (video.videoWidth || 1280))));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(video, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/png');
        const ts = video.currentTime || 0;
        const tsLbl = `${Math.floor(ts / 60)}:${String(Math.round(ts % 60)).padStart(2, '0')}`;
        const up = await api('/v1/uploads', {
          method: 'POST',
          body: { filename: `frame-${tsLbl.replace(':', '-')}.png`, mimeType: 'image/png', dataUrl, width: w, height: h }
        });
        pushUndo(g, 'Capture video frame');
        const newStep = {
          id: 'st-' + Date.now(),
          sectionId: step.sectionId,
          title: `Step at ${tsLbl}`,
          instruction: `Captured from video at ${tsLbl}. Describe the action shown here.`,
          screenKey: null,
          mediaUrl: up.asset.url,
          altText: `Captured video frame at ${tsLbl}`,
          aiState: 'accepted',
          lowRes: false,
          piiFlags: [],
          annotations: [{ id: 'an-' + Date.now(), type: 'hotspot', x: 34, y: 34, w: 22, h: 10, label: 'Click target', behavior: 'next' }],
          blocks: [],
          nextRule: 'next'
        };
        g.steps.splice(STATE.activeStepIndex + 1, 0, newStep);
        STATE.activeStepIndex += 1;
        STATE.selectedAnnId = null;
        persistGuide(g);
        renderEditor();
        showToast(`Captured frame at ${tsLbl} as new step`, 'ok');
      } catch (err) {
        showToast('Could not capture frame from this video codec.', 'err');
      }
    });

    document.querySelectorAll('[data-blk-video]').forEach(inp => inp.onchange = async () => {
      if (!canEditGuide) return;
      const file = inp.files?.[0];
      if (!file) return;
      if (file.size > 60 * 1024 * 1024) { showToast('Video exceeds 60 MB limit.', 'err'); return; }
      const bi = Number(inp.dataset.blkVideo);
      try {
        showToast(`Uploading ${file.name}…`, 'info');
        const up = await uploadMediaFile(file);
        pushUndo(g, 'Attach video clip');
        step.blocks[bi].mediaUrl = up.asset.url;
        if (!step.blocks[bi].text || step.blocks[bi].text.startsWith('Walkthrough clip')) {
          step.blocks[bi].text = file.name;
        }
        persistGuide(g);
        renderEditor();
        showToast('Video clip attached', 'ok');
      } catch (err) {
        showToast(err.message || 'Video upload failed', 'err');
      }
    });

    document.querySelectorAll('[data-block-text]').forEach(inp => inp.oninput = () => { if (!canEditGuide) return; step.blocks[Number(inp.dataset.blockText)].text = inp.value; persistGuide(g); });
    document.querySelectorAll('[data-chk-block]').forEach(cb => cb.onchange = () => {
      if (!canEditGuide) return;
      const it = step.blocks[Number(cb.dataset.chkBlock)]?.items?.[Number(cb.dataset.chkItem)];
      if (it) { it.done = cb.checked; persistGuide(g); }
    });
    document.querySelectorAll('[data-chk-text]').forEach(inp => inp.oninput = () => {
      if (!canEditGuide) return;
      const it = step.blocks[Number(inp.dataset.chkText)]?.items?.[Number(inp.dataset.chkItem)];
      if (it) { it.text = inp.value; persistGuide(g); }
    });
    document.querySelectorAll('[data-verify-keep]').forEach(b => b.onclick = () => { delete step.blocks[Number(b.dataset.verifyKeep)].verifyFlag; persistGuide(g); renderEditor(); });
    document.querySelectorAll('[data-verify-del]').forEach(b => b.onclick = () => { step.blocks.splice(Number(b.dataset.verifyDel), 1); persistGuide(g); renderEditor(); });
    document.querySelectorAll('[data-blk-up]').forEach(b => b.onclick = () => { const i = Number(b.dataset.blkUp); if (i > 0) { [step.blocks[i - 1], step.blocks[i]] = [step.blocks[i], step.blocks[i - 1]]; persistGuide(g); renderEditor(); } });
    document.querySelectorAll('[data-blk-del]').forEach(b => b.onclick = () => { step.blocks.splice(Number(b.dataset.blkDel), 1); persistGuide(g); renderEditor(); });

    const slashIn = document.getElementById('ed-slash-trigger');
    if (slashIn) {
      slashIn.oninput = () => {
        const v = slashIn.value.trim();
        if (v.startsWith('/')) openSlashPopover(slashIn, v.slice(1).toLowerCase(), g, step);
        else document.getElementById('slash-popover')?.remove();
      };
    }
    document.getElementById('ed-add-block-btn')?.addEventListener('click', e => openSlashPopover(e.currentTarget, '', g, step));

    // Inspector
    document.querySelectorAll('[data-edtab]').forEach(b => b.onclick = () => { STATE.editorTab = b.dataset.edtab; renderEditor(); });
    document.getElementById('insp-del-ann')?.addEventListener('click', () => { pushUndo(g, 'Delete annotation'); step.annotations = step.annotations.filter(a => a.id !== STATE.selectedAnnId); STATE.selectedAnnId = null; persistGuide(g); renderEditor(); });
    document.getElementById('insp-ann-lbl')?.addEventListener('input', e => { const a = step.annotations.find(x => x.id === STATE.selectedAnnId); if (a) { a.label = e.target.value; persistGuide(g); } });
    document.getElementById('insp-ann-col')?.addEventListener('input', e => {
      const a = step.annotations.find(x => x.id === STATE.selectedAnnId);
      if (a) {
        a.colorOverride = e.target.value;
        const el = document.querySelector(`[data-ann-id="${a.id}"]`);
        if (el) el.style.borderColor = a.colorOverride;
        persistGuide(g);
      }
    });
    document.querySelectorAll('[data-pick-ann]').forEach(b => b.onclick = () => { STATE.selectedAnnId = b.dataset.pickAnn; renderEditor(); });
    document.getElementById('insp-step-sec')?.addEventListener('change', e => { step.sectionId = e.target.value; persistGuide(g); renderEditor(); });
    document.getElementById('insp-alt')?.addEventListener('input', e => { step.altText = e.target.value; persistGuide(g); });
    document.getElementById('insp-ai-alt')?.addEventListener('click', () => { pushUndo(g, 'Alt text'); step.altText = `Screenshot showing ${step.title}.`; persistGuide(g); renderEditor(); });

    // Comments
    document.querySelectorAll('[data-mention-chip]').forEach(b => b.onclick = () => { const ta = document.getElementById('ed-comment-in'); if (ta) { ta.value += (ta.value ? ' ' : '') + b.dataset.mentionChip + ' '; ta.focus(); } });
    document.getElementById('ed-post-comment')?.addEventListener('click', async () => {
      const ta = document.getElementById('ed-comment-in');
      if (!ta?.value.trim()) return;
      await api(`/v1/guides/${g.id}/comments`, { method: 'POST', body: { stepId: step.id, body: ta.value.trim() } });
      await refreshBootstrap(); renderEditor();
    });
    document.querySelectorAll('[data-toggle-resolve]').forEach(b => b.onclick = async () => {
      await api(`/v1/comments/${b.dataset.toggleResolve}`, { method: 'PATCH', body: { resolved: b.dataset.resNext === 'true' } });
      await refreshBootstrap(); renderEditor();
    });

    // Copilot
    document.querySelectorAll('[data-cop-cmd]').forEach(b => b.onclick = () => triggerCopilot(b.dataset.copCmd));
    document.getElementById('cop-send-btn')?.addEventListener('click', () => {
      const q = (document.getElementById('cop-prompt-in')?.value || '').toLowerCase();
      if (q.includes('short')) triggerCopilot('shorten');
      else if (q.includes('begin')) triggerCopilot('beginner');
      else if (q.includes('alt')) triggerCopilot('alt');
      else if (q.includes('sens') || q.includes('pii')) triggerCopilot('pii');
      else if (q.includes('miss')) triggerCopilot('missing');
      else if (q.includes('sum')) triggerCopilot('summary');
      else showToast('Choose one of the supported Copilot commands below.', 'info');
    });
    document.getElementById('cop-reject')?.addEventListener('click', () => { STATE.copilotSuggestion.state = 'rejected'; renderEditor(); });
    document.getElementById('cop-reconsider')?.addEventListener('click', () => { STATE.copilotSuggestion.state = 'suggestion'; renderEditor(); });
    document.getElementById('cop-regen')?.addEventListener('click', () => triggerCopilot(STATE.copilotSuggestion.id, (STATE.copilotSuggestion.variant || 1) + 1));
    document.getElementById('cop-undo')?.addEventListener('click', () => { performUndo(); if (STATE.copilotSuggestion) STATE.copilotSuggestion.state = 'suggestion'; renderEditor(); });
    document.getElementById('cop-apply')?.addEventListener('click', () => {
      const sug = STATE.copilotSuggestion;
      pushUndo(g, sug.command);
      if (sug.id === 'pii') {
        g.steps.forEach(st => (st.piiFlags || []).forEach(p => {
          if (!p.resolved) { p.resolved = true; st.annotations.push({ id: 'an-bl-' + Math.random().toString(36).slice(2, 7), type: 'blur', x: p.box.x, y: p.box.y, w: p.box.w, h: p.box.h, label: 'Redacted PII' }); }
        }));
      } else if (sug.id === 'alt') {
        g.steps.forEach((st, idx) => { if (!st.altText) st.altText = sug.items[idx]?.newText || `Screenshot of ${st.title}`; });
      } else if (sug.id === 'shorten' || sug.id === 'beginner') {
        g.steps.forEach((st, idx) => { if (sug.items[idx]?.newText) { st.instruction = sug.items[idx].newText; st.aiState = 'accepted'; } });
      } else if (sug.id === 'missing') {
        g.steps.push({ id: 'st-ai-' + Date.now(), sectionId: g.sections[0]?.id, title: 'Verify downloaded file', instruction: sug.items[0].newText, screenKey: 'pbi-kpi', altText: 'Verification check', aiState: 'suggested', lowRes: false, piiFlags: [], annotations: [], blocks: [], nextRule: 'end' });
      } else if (sug.id === 'summary') {
        g.description = sug.items[0].newText;
      }
      sug.state = 'accepted';
      persistGuide(g); renderEditor();
    });
    document.getElementById('cop-alt-apply')?.addEventListener('click', () => {
      pushUndo(g, 'Dismiss PII');
      g.steps.forEach(st => (st.piiFlags || []).forEach(p => p.resolved = true));
      STATE.copilotSuggestion.state = 'accepted';
      persistGuide(g); renderEditor();
    });
  }

  function openSlashPopover(anchor, filter, g, step) {
    document.getElementById('slash-popover')?.remove();
    const items = BLOCK_CATALOG.filter(c => c.cmd.includes(filter) || c.label.toLowerCase().includes(filter));
    const rect = anchor.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.id = 'slash-popover'; pop.className = 'slash-menu'; pop.setAttribute('role', 'listbox');
    pop.style.left = Math.min(rect.left, window.innerWidth - 290) + 'px';
    pop.style.top = Math.min(rect.bottom + 4, window.innerHeight - 290) + 'px';
    pop.innerHTML = items.map((it, i) => `<button class="slash-item" role="option" aria-selected="${i === 0}" data-st="${it.type}"><span>${esc(it.label)}</span><span class="meta mono">${esc(it.cmd)}</span></button>`).join('');
    document.body.appendChild(pop);
    pop.querySelectorAll('[data-st]').forEach(b => b.onclick = () => {
      const spec = BLOCK_CATALOG.find(x => x.type === b.dataset.st);
      pop.remove();
      if (spec.type === 'hotspot') { STATE.activeTool = 'hotspot'; renderEditor(); showToast('Hotspot tool active — drag on screenshot', 'info'); return; }
      pushUndo(g, `Add ${spec.type}`);
      const blk = { id: 'bl-' + Date.now(), type: spec.type, text: spec.defaultText || '' };
      if (spec.items) blk.items = JSON.parse(JSON.stringify(spec.items));
      if (spec.rows) blk.rows = JSON.parse(JSON.stringify(spec.rows));
      step.blocks.push(blk);
      persistGuide(g); renderEditor();
    });
  }

  function bindCanvasEvents(g, step, canEditGuide) {
    const layer = document.getElementById('ed-ann-layer');
    if (!layer) return;
    layer.onmousedown = e => {
      const rsz = e.target.closest('[data-resize-ann]');
      const annEl = e.target.closest('[data-ann-id]');
      if (rsz && canEditGuide) {
        e.stopPropagation();
        const ann = step.annotations.find(a => a.id === rsz.dataset.resizeAnn);
        pushUndo(g, 'Resize annotation');
        const rect = layer.getBoundingClientRect();
        const sx = e.clientX, sy = e.clientY, ow = ann.w, oh = ann.h;
        const onMove = mv => {
          ann.w = Math.max(3, Math.min(100 - ann.x, ow + ((mv.clientX - sx) / rect.width) * 100));
          ann.h = Math.max(3, Math.min(100 - ann.y, oh + ((mv.clientY - sy) / rect.height) * 100));
          renderEditor();
        };
        const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); persistGuide(g); };
        window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
        return;
      }
      if (annEl) {
        e.stopPropagation();
        STATE.selectedAnnId = annEl.dataset.annId;
        const ann = step.annotations.find(a => a.id === STATE.selectedAnnId);
        if (ann && canEditGuide && STATE.activeTool === 'select') {
          const rect = layer.getBoundingClientRect();
          const sx = e.clientX, sy = e.clientY, ox = ann.x, oy = ann.y, ox2 = ann.x2, oy2 = ann.y2;
          let moved = false;
          const onMove = mv => {
            const dx = ((mv.clientX - sx) / rect.width) * 100, dy = ((mv.clientY - sy) / rect.height) * 100;
            if (!moved && (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3)) { pushUndo(g, 'Move annotation'); moved = true; }
            if (moved) {
              ann.x = Math.max(0, Math.min(96, ox + dx)); ann.y = Math.max(0, Math.min(96, oy + dy));
              if (ann.type === 'arrow') { ann.x2 = ox2 + dx; ann.y2 = oy2 + dy; }
              renderEditor();
            }
          };
          const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); if (moved) persistGuide(g); else renderEditor(); };
          window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
        } else renderEditor();
        return;
      }
      if (!canEditGuide || STATE.activeTool === 'select') { STATE.selectedAnnId = null; renderEditor(); return; }
      const rect = layer.getBoundingClientRect();
      const x1 = ((e.clientX - rect.left) / rect.width) * 100, y1 = ((e.clientY - rect.top) / rect.height) * 100;
      if (STATE.activeTool === 'marker' || STATE.activeTool === 'callout') {
        pushUndo(g, `Add ${STATE.activeTool}`);
        const na = { id: 'an-' + Date.now(), type: STATE.activeTool, x: x1, y: y1, label: STATE.activeTool === 'callout' ? 'Click here' : 'Step target' };
        step.annotations.push(na); STATE.selectedAnnId = na.id; STATE.activeTool = 'select'; persistGuide(g); renderEditor(); return;
      }
      const prev = document.getElementById('ed-draw-preview');
      prev.hidden = false; prev.style.left = x1 + '%'; prev.style.top = y1 + '%'; prev.style.width = '0%'; prev.style.height = '0%';
      let cx2 = x1, cy2 = y1;
      const onMove = mv => {
        cx2 = Math.max(0, Math.min(100, ((mv.clientX - rect.left) / rect.width) * 100));
        cy2 = Math.max(0, Math.min(100, ((mv.clientY - rect.top) / rect.height) * 100));
        prev.style.left = Math.min(x1, cx2) + '%'; prev.style.top = Math.min(y1, cy2) + '%';
        prev.style.width = Math.abs(cx2 - x1) + '%'; prev.style.height = Math.abs(cy2 - y1) + '%';
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp);
        prev.hidden = true;
        let l = Math.min(x1, cx2), t = Math.min(y1, cy2), w = Math.abs(cx2 - x1), h = Math.abs(cy2 - y1);
        if (w < 2 && h < 2) { w = 16; h = 8; }
        pushUndo(g, `Add ${STATE.activeTool}`);
        if (STATE.activeTool === 'crop') step.crop = { x: Math.round(l), y: Math.round(t), w: Math.max(20, Math.round(w)), h: Math.max(20, Math.round(h)) };
        else if (STATE.activeTool === 'arrow') { const na = { id: 'an-' + Date.now(), type: 'arrow', x: x1, y: y1, x2: w < 3 ? x1 + 12 : cx2, y2: h < 3 ? y1 + 8 : cy2, label: 'Arrow' }; step.annotations.push(na); STATE.selectedAnnId = na.id; }
        else { const na = { id: 'an-' + Date.now(), type: STATE.activeTool, x: l, y: t, w, h, label: STATE.activeTool === 'hotspot' ? 'Click target' : 'Annotation', behavior: 'next' }; step.annotations.push(na); STATE.selectedAnnId = na.id; }
        STATE.activeTool = 'select'; persistGuide(g); renderEditor();
      };
      window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
    };
  }

  function openReviewModal(g) {
    const reviewers = STATE.team.filter(u => STATE.roleMatrix[u.role]?.approve && u.id !== STATE.currentUser.id);
    openModal('Request review', `
      <div class="field"><label for="rev-sel">Assign reviewer (separation of duties)</label><select id="rev-sel" class="select">${reviewers.map(r => `<option value="${r.id}">${esc(r.name)} (${esc(r.role)})</option>`).join('')}</select></div>
    `, `<button class="btn" id="rr-c">Cancel</button><button class="btn btn-primary" id="rr-s">Send review request</button>`, 'modal-sm');
    document.getElementById('rr-c').onclick = closeModal;
    document.getElementById('rr-s').onclick = async () => {
      const reviewerId = document.getElementById('rev-sel').value;
      const res = await api(`/v1/guides/${g.id}/reviews`, { method: 'POST', body: { reviewerId } });
      Object.assign(g, res.guide);
      closeModal(); renderEditor(); showToast('Review requested — editing paused', 'ok');
    };
  }

  function openPublishModal(g, shareOnly) {
    const aiUnreviewed = g.steps.filter(s => s.aiState === 'suggested').length;
    const piiOpen = g.steps.reduce((s, st) => s + (st.piiFlags || []).filter(p => !p.resolved).length, 0);
    const missingAlt = g.steps.filter(s => !s.altText || !s.altText.trim()).length;
    const blocked = !shareOnly && (aiUnreviewed > 0 || piiOpen > 0 || missingAlt > 0);
    const aud = g.audience;

    openModal(shareOnly ? 'Share published guide' : 'Publish guide', `
      ${!shareOnly ? `
        <div style="border:1px solid ${blocked ? '#F4C7C3' : '#B7E2C7'};background:${blocked ? 'var(--err-50)' : 'var(--ok-50)'};border-radius:var(--r-sm);padding:12px;display:flex;flex-direction:column;gap:8px">
          <strong>Server-enforced readiness checklist</strong>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px"><span>${aiUnreviewed === 0 ? '✓ All AI text reviewed' : `✕ ${aiUnreviewed} AI draft step(s)`}</span>${aiUnreviewed > 0 ? `<button class="btn btn-sm" id="fix-ai-gate">Accept all AI</button>` : ''}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px"><span>${piiOpen === 0 ? '✓ Sensitive data resolved' : `✕ ${piiOpen} unresolved PII flag(s)`}</span>${piiOpen > 0 ? `<button class="btn btn-sm" id="fix-pii-gate">Blur all PII</button>` : ''}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px"><span>${missingAlt === 0 ? '✓ Alt text complete' : `✕ ${missingAlt} step(s) missing alt text`}</span>${missingAlt > 0 ? `<button class="btn btn-sm" id="fix-alt-gate">Generate alt</button>` : ''}</div>
        </div>
      ` : ''}
      <div class="field"><label for="pub-aud">Audience access</label>
        <select id="pub-aud" class="select">
          <option value="org" ${aud.mode === 'org' ? 'selected' : ''}>Organization only (Default — SSO)</option>
          <option value="groups" ${aud.mode === 'groups' ? 'selected' : ''}>Specific directory groups</option>
          <option value="users" ${aud.mode === 'users' ? 'selected' : ''}>Specific named people</option>
          <option value="password" ${aud.mode === 'password' ? 'selected' : ''}>Password protected</option>
          <option value="public" ${aud.mode === 'public' ? 'selected' : ''} ${STATE.org.allowPublicLinks ? '' : 'disabled'}>Public link ${STATE.org.allowPublicLinks ? '' : '(Disabled by Org Admin)'}</option>
        </select>
      </div>
      <div class="field" id="pub-pw-wrap" style="display:${aud.mode === 'password' ? 'flex' : 'none'}"><label for="pub-pw">Password (min 8 chars)</label><input id="pub-pw" class="input" value="Meridian2026!" /></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="field"><label for="pub-exp">Expiration</label><select id="pub-exp" class="select"><option value="never">Never</option><option value="30">30 days</option><option value="90" selected>90 days</option></select></div>
        <div style="display:flex;flex-direction:column;gap:6px;justify-content:flex-end">
          <label style="font-size:13px;display:flex;align-items:center;gap:6px" for="pub-embed"><input type="checkbox" id="pub-embed" ${aud.embed ? 'checked' : ''} /> Allow iframe embed</label>
          <label style="font-size:13px;display:flex;align-items:center;gap:6px" for="pub-pdf"><input type="checkbox" id="pub-pdf" ${aud.pdf !== false ? 'checked' : ''} /> Allow PDF download</label>
        </div>
      </div>
    `, `<button class="btn" id="pub-cancel">Cancel</button><div style="display:flex;gap:8px">${shareOnly ? `<button class="btn" id="pub-open-rd">Open reader</button>` : ''}<button class="btn btn-primary" id="pub-confirm" ${blocked ? 'disabled' : ''}>${shareOnly ? 'Save sharing' : `Publish v${esc(g.draftVersionNumber)}`}</button></div>`);

    document.getElementById('pub-cancel').onclick = closeModal;
    document.getElementById('pub-aud').onchange = e => { document.getElementById('pub-pw-wrap').style.display = e.target.value === 'password' ? 'flex' : 'none'; };
    document.getElementById('fix-ai-gate')?.addEventListener('click', () => { g.steps.forEach(s => s.aiState = 'accepted'); persistGuide(g); openPublishModal(g, shareOnly); });
    document.getElementById('fix-pii-gate')?.addEventListener('click', () => {
      g.steps.forEach(st => (st.piiFlags || []).forEach(p => { if (!p.resolved) { p.resolved = true; st.annotations.push({ id: 'an-bl-' + Math.random().toString(36).slice(2, 7), type: 'blur', x: p.box.x, y: p.box.y, w: p.box.w, h: p.box.h, label: 'Redacted PII' }); } }));
      persistGuide(g); openPublishModal(g, shareOnly);
    });
    document.getElementById('fix-alt-gate')?.addEventListener('click', () => { g.steps.forEach(st => { if (!st.altText) st.altText = `Screenshot for ${st.title}.`; }); persistGuide(g); openPublishModal(g, shareOnly); });
    document.getElementById('pub-open-rd')?.addEventListener('click', () => { closeModal(); openReader(g.id, false); });

    document.getElementById('pub-confirm').onclick = async () => {
      try {
        const mode = document.getElementById('pub-aud').value;
        const password = document.getElementById('pub-pw')?.value || '';
        const res = await api(`/v1/guides/${g.id}/publish`, {
          method: 'POST',
          body: { shareOnly, audience: { mode, password, expiryDays: document.getElementById('pub-exp').value, embed: document.getElementById('pub-embed').checked, pdf: document.getElementById('pub-pdf').checked } }
        });
        Object.assign(g, res.guide);
        await refreshBootstrap();
        closeModal(); renderEditor();
        showToast(shareOnly ? 'Sharing updated' : `Published v${g.versionNumber}`, 'ok', 'View as reader', () => openReader(g.id, false));
      } catch (e) { showToast(e.message, 'err'); }
    };
  }

  function openVersionModal(g) {
    openModal('Version history', `
      <div style="display:flex;justify-content:space-between;align-items:center"><span class="meta">Restore creates an automatic backup checkpoint first.</span><button class="btn btn-sm" id="vh-save">Save checkpoint</button></div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${g.versions.map(v => `<div style="padding:10px;border:1px solid var(--border);border-radius:var(--r-sm);display:flex;justify-content:space-between;align-items:center"><div><strong>v${esc(v.number)} · ${esc(v.kind)}</strong><div class="meta">${esc(v.note)} — ${esc(v.by)} at ${esc(v.at)}</div></div>${v.snapshot ? `<button class="btn btn-sm" data-restore-ver="${v.id}">Restore</button>` : ''}</div>`).join('')}
      </div>
    `, `<button class="btn" id="vh-c">Close</button>`);
    document.getElementById('vh-c').onclick = closeModal;
    document.getElementById('vh-save').onclick = async () => { await api(`/v1/guides/${g.id}/versions`, { method: 'POST', body: { note: 'Manual checkpoint' } }); await refreshBootstrap(); openVersionModal(getActiveGuide()); };
    document.querySelectorAll('[data-restore-ver]').forEach(b => b.onclick = async () => {
      const res = await api(`/v1/guides/${g.id}/versions/${b.dataset.restoreVer}/restore`, { method: 'POST' });
      Object.assign(g, res.guide); closeModal(); renderEditor(); showToast('Restored into Draft', 'ok');
    });
  }

  return { openEditor, closeEditor, renderEditor, performUndo, performRedo };
}
