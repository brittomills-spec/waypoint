import { icon, esc, renderMockScreen, isVideoUrl, kantarWordmark, kantarStrandHtml } from './icons.js';
import { STATE, showToast, openModal, closeModal, getContrastInk, copyGuideShareUrl, renderThemeToggleHtml } from './state.js';
import { api } from './api.js';

export function createReaderController({ refreshBootstrap, renderApp }) {
  let activeSnapshot = null;
  let activeMeta = null;

  async function openReader(guideId, isPreview = false) {
    try {
      const data = await api(`/v1/reader/${guideId}${isPreview ? '?preview=1' : ''}`);
      activeMeta = data;
      activeSnapshot = data.snapshot || null;
      STATE.readerState = {
        open: true,
        guideId,
        isPreview,
        device: 'desktop',
        stepIndex: isPreview ? STATE.activeStepIndex : -1,
        visited: {},
        searchQuery: '',
        tocOpen: false,
        zoomExpanded: false,
        passwordUnlocked: !data.locked,
        pwError: '',
        feedbackSubmitted: false,
        outsideHint: false,
        sessionId: 'sess-' + Math.random().toString(36).slice(2, 9)
      };
      if (!isPreview && !data.locked) {
        api('/v1/events', { method: 'POST', body: { guideId, versionNumber: activeSnapshot.number, sessionId: STATE.readerState.sessionId, eventType: 'view', stepIndex: 0 } }).catch(() => {});
      }
      document.getElementById('reader-root').hidden = false;
      window.location.hash = isPreview ? `#/preview/${guideId}` : `#/read/${guideId}`;
      renderReader();
    } catch (e) {
      showToast(e.message, 'err');
    }
  }

  function closeReader() {
    STATE.readerState.open = false;
    document.getElementById('reader-root').hidden = true;
    if (STATE.activeGuideId) {
      window.location.hash = `#/edit/${STATE.activeGuideId}`;
    } else {
      window.location.hash = '#/';
      refreshBootstrap();
    }
  }

  function renderReader() {
    const root = document.getElementById('reader-root');
    const rs = STATE.readerState;
    const previewBar = `
      <div class="reader-preview-bar">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-sm" id="rd-close-btn" style="background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.25);color:#fff">${icon('arrowLeft', 14)} ${rs.isPreview ? 'Back to editor' : 'Exit reader'}</button>
          <span style="font-size:13px;font-weight:600">${rs.isPreview ? 'Draft Preview' : `Published Guide · v${esc(activeSnapshot?.number || '1.0')}`}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${renderThemeToggleHtml('rd-theme-btn', true)}
          ${rs.isPreview ? `<button class="btn btn-sm" id="rd-copy-preview-btn" style="background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff">${icon('share', 13)} Copy preview link</button>` : ''}
          <button class="btn btn-sm" data-rd-dev="desktop" aria-pressed="${rs.device === 'desktop'}" style="${rs.device === 'desktop' ? 'background:var(--k-blue);border-color:var(--k-blue);color:#FFFFFF' : 'background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff'}">${icon('monitor', 13)} Desktop</button>
          <button class="btn btn-sm" data-rd-dev="tablet" aria-pressed="${rs.device === 'tablet'}" style="${rs.device === 'tablet' ? 'background:var(--k-blue);border-color:var(--k-blue);color:#FFFFFF' : 'background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff'}">${icon('tablet', 13)} Tablet (768)</button>
          <button class="btn btn-sm" data-rd-dev="mobile" aria-pressed="${rs.device === 'mobile'}" style="${rs.device === 'mobile' ? 'background:var(--k-blue);border-color:var(--k-blue);color:#FFFFFF' : 'background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff'}">${icon('phone', 13)} Mobile (375)</button>
        </div>
      </div>
    `;

    if (!rs.passwordUnlocked) {
      root.innerHTML = `
        ${previewBar}
        <div class="reader-viewport-stage mode-live" style="align-items:center;padding:24px">
          <div class="card card-pad" style="max-width:420px;width:100%;display:flex;flex-direction:column;gap:14px">
            <div style="display:flex;align-items:center;gap:8px;color:var(--brand-link)">${icon('lock', 18)} <strong>Password-protected guide</strong></div>
            <h1 style="font-size:18px">${esc(activeMeta?.title || 'Protected Guide')}</h1>
            <div class="field">
              <label for="rd-pw-in">Access password</label>
              <input id="rd-pw-in" class="input" type="password" aria-invalid="${rs.pwError ? 'true' : 'false'}" />
              ${rs.pwError ? `<span class="field-error" role="alert">${esc(rs.pwError)}</span>` : ''}
            </div>
            <button class="btn btn-primary" id="rd-pw-submit">Open guide</button>
          </div>
        </div>
      `;
      document.getElementById('rd-close-btn').onclick = closeReader;
      document.querySelectorAll('[data-rd-dev]').forEach(b => b.onclick = () => { rs.device = b.dataset.rdDev; renderReader(); });
      document.getElementById('rd-pw-submit').onclick = async () => {
        try {
          const pw = document.getElementById('rd-pw-in').value;
          const unlocked = await api(`/v1/reader/${rs.guideId}/unlock`, { method: 'POST', body: { password: pw } });
          activeMeta = unlocked;
          activeSnapshot = unlocked.snapshot;
          rs.passwordUnlocked = true;
          rs.pwError = '';
          api('/v1/events', { method: 'POST', body: { guideId: rs.guideId, versionNumber: activeSnapshot.number, sessionId: rs.sessionId, eventType: 'view', stepIndex: 0 } }).catch(() => {});
          renderReader();
        } catch (err) {
          rs.pwError = err.message;
          renderReader();
        }
      };
      return;
    }

    const data = activeSnapshot;
    const steps = data.steps || [];
    const estMin = Math.max(1, Math.ceil(steps.length * 0.4));
    const frameCls = rs.device === 'tablet' ? 'frame-tablet' : rs.device === 'mobile' ? 'frame-mobile' : '';

    const getSearchMatches = query => {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      return steps.map((st, idx) => ({ idx, st })).filter(({ st }) =>
        st.title.toLowerCase().includes(q) ||
        st.instruction.toLowerCase().includes(q) ||
        (st.blocks || []).some(b => (b.text || '').toLowerCase().includes(q))
      );
    };
    const renderSearchResultsHtml = (query, matches) => query.trim() ? `
      <div class="reader-search-wrap"><div class="card card-pad" style="padding:12px 16px">
        ${matches.length ? matches.map(m => `<button class="btn btn-sm" data-jump-step="${m.idx}" style="margin:2px">Step ${m.idx + 1}: ${esc(m.st.title)}</button>`).join('') : `<span class="meta">No results for "${esc(query)}" — logged as a content gap.</span>`}
      </div></div>
    ` : '';
    const searchMatches = getSearchMatches(rs.searchQuery);

    let bodyHtml = '';
    if (rs.stepIndex === -1) {
      const firstSt = steps[0] || {};
      const centeredCover = STATE.brandKit.coverLayout === 'centered';
      bodyHtml = `
        <article class="reader-step-card" style="padding:0;overflow:hidden">
          ${kantarStrandHtml(6)}
          <div class="reader-cover-grid" style="text-align:${centeredCover ? 'center' : 'left'}">
            <div style="display:flex;flex-direction:column;gap:14px;min-width:0">
              <div style="display:flex;align-items:center;gap:8px;justify-content:${centeredCover ? 'center' : 'flex-start'};flex-wrap:wrap">
                <span class="eyebrow">${esc(STATE.brandKit.orgName)} · GUIDE v${esc(data.number)}</span>
                <span class="badge ${rs.isPreview ? 'badge-review' : 'badge-published'}">${rs.isPreview ? 'Draft Preview' : 'Published'}</span>
              </div>
              <h1 style="font-size:32px;line-height:38px;color:var(--g-secondary-ink)">${esc(data.title)}</h1>
              <p style="margin:0;color:var(--text-2);font-size:15.5px;line-height:23px">${esc(data.description || 'Interactive step-by-step enterprise guide.')}</p>
              <div style="display:flex;gap:16px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border);justify-content:${centeredCover ? 'center' : 'flex-start'}">
                <span class="meta"><strong>Author:</strong> ${esc(activeMeta.authorName)}</span>
                <span class="meta"><strong>Updated:</strong> ${esc(data.publishedAt)}</span>
                <span class="meta"><strong>Length:</strong> ${steps.length} steps (~${estMin} min)</span>
              </div>
              <div style="padding-top:4px"><button class="btn btn-lg btn-primary" id="rd-start-btn">Start guide (Step 1 of ${steps.length})</button></div>
            </div>
            <div class="reader-cover-preview">
              <div class="reader-cover-thumb">${renderMockScreen(firstSt.screenKey || 'default', firstSt.mediaUrl, false)}</div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span class="meta" style="font-weight:600;color:var(--text)">Preview · Step 1: ${esc(firstSt.title || 'Overview')}</span>
                <span class="meta">${steps.length} steps</span>
              </div>
            </div>
          </div>
          <div style="padding:10px 28px;background:var(--surface-2);border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text-3)">
            ${kantarWordmark('currentColor', 12)}
            <span>${esc(STATE.brandKit.pdfFooter)}</span>
          </div>
        </article>
      `;
    } else if (rs.stepIndex >= steps.length) {
      bodyHtml = `
        <article class="reader-step-card" style="padding:26px 28px">
          <div class="reader-complete-grid">
            <div style="display:flex;flex-direction:column;gap:12px">
              <div style="display:flex;align-items:center;gap:8px;color:var(--ok)">${icon('check', 20)} <strong>Guide completed</strong></div>
              <h1 style="font-size:26px;line-height:32px">You’ve completed "${esc(data.title)}"</h1>
              <p class="meta" style="margin:0;font-size:13.5px">All ${steps.length} steps reviewed. You can restart the walkthrough or download an A4 Landscape PDF copy for offline reference.</p>
              <div style="display:flex;gap:8px;padding-top:4px;flex-wrap:wrap"><button class="btn" id="rd-restart-btn">Start over</button>${activeMeta.audience?.pdf !== false ? `<button class="btn btn-primary" id="rd-done-pdf">${icon('download', 14)} Export PDF</button>` : ''}</div>
            </div>
            <div style="padding:16px;border-radius:var(--g-radius);background:var(--surface-2);border:1px solid var(--border);display:flex;flex-direction:column;gap:10px">
              <strong>Was this guide helpful?</strong>
              ${rs.feedbackSubmitted ? `<div class="badge badge-ok" style="align-self:flex-start">Feedback saved to analytics database!</div>` : `
                <div style="display:flex;gap:8px"><button class="btn btn-primary" id="rd-fb-yes">Yes, this worked</button><button class="btn" id="rd-fb-no">No, I got stuck</button></div>
                <div id="rd-fb-detail" hidden style="display:flex;flex-direction:column;gap:8px">
                  <label class="sr-only" for="rd-fb-reason">Reason guide was not helpful</label>
                  <select id="rd-fb-reason" class="select"><option>Unclear where to click</option><option>Outdated screenshot</option><option>Missing step</option></select>
                  <input id="rd-fb-note" class="input" placeholder="Optional note…" aria-label="Optional feedback note" />
                  <button class="btn btn-sm btn-primary" id="rd-fb-submit" style="align-self:flex-start">Submit feedback</button>
                </div>
              `}
            </div>
          </div>
        </article>
      `;
    } else {
      const st = steps[rs.stepIndex];
      const pct = Math.round(((rs.stepIndex + 1) / steps.length) * 100);
      const zoomAnn = (st.annotations || []).find(a => a.type === 'zoom');
      const zoomTx = (zoomAnn && !rs.zoomExpanded) ? `transform:scale(${Math.min(2.2, 100 / Math.max(30, zoomAnn.w)).toFixed(2)});transform-origin:${zoomAnn.x}% ${zoomAnn.y}%` : '';
      const gBtnInk = getContrastInk(STATE.brandKit.primary);
      bodyHtml = `
        <article class="reader-step-card" aria-labelledby="rd-step-heading">
          <div class="reader-step-topbar">
            <div style="min-width:0;flex:1">
              <div class="reader-step-progress-meta">
                <span style="font-size:11.5px;font-weight:700;color:var(--brand-link);letter-spacing:0.04em">STEP ${String(rs.stepIndex + 1).padStart(2, '0')} OF ${String(steps.length).padStart(2, '0')}</span>
                <div class="reader-step-bar" aria-hidden="true"><div style="height:100%;width:${pct}%;background:var(--g-primary)"></div></div>
                <span class="meta">${pct}%</span>
              </div>
              <h1 id="rd-step-heading" tabindex="-1" style="font-size:22px;line-height:28px;color:var(--g-secondary-ink)">${esc(st.title)}</h1>
            </div>
            ${zoomAnn ? `<button class="btn btn-sm" id="rd-zoom-toggle">${rs.zoomExpanded ? 'Zoom back in' : 'Show full screenshot'}</button>` : ''}
          </div>
          <div class="reader-step-split">
            <div class="reader-media-stage">
              <div class="canvas-frame" id="rd-canvas" role="region" aria-label="Step media: ${esc(st.altText || st.title)}" style="border-radius:var(--g-radius)">
                <div class="canvas-media-layer" style="${zoomTx}">${renderMockScreen(st.screenKey, st.mediaUrl, true)}</div>
                <div class="canvas-ann-layer ${isVideoUrl(st.mediaUrl) ? 'has-video tool-select' : ''}" style="cursor:default">
                  ${(st.annotations || []).map(a => {
                    if (a.type === 'blur') return `<div class="ann-item ann-blur burned" style="left:${a.x}%;top:${a.y}%;width:${a.w}%;height:${a.h}%"></div>`;
                    if (a.type === 'hotspot') return `<button class="reader-hotspot-btn" data-rd-hotspot="${a.id}" style="left:${a.x}%;top:${a.y}%;width:${a.w}%;height:${a.h}%" aria-label="${esc(a.label || st.title)} — next step"><span class="ann-hotspot-beacon"></span></button>`;
                    if (a.type === 'highlight') return `<div class="ann-item ann-highlight" style="left:${a.x}%;top:${a.y}%;width:${a.w}%;height:${a.h}%"></div>`;
                    if (a.type === 'callout') return `<div class="ann-item ann-callout" style="left:${a.x}%;top:${a.y}%">${esc(a.label)}</div>`;
                    return '';
                  }).join('')}
                </div>
              </div>
            </div>
            <aside class="reader-guidance-panel" aria-label="Step instructions">
              <div class="reader-guidance-body">
                <div class="eyebrow">What to do</div>
                <p style="margin:0;font-size:15px;line-height:23px;color:var(--text)">${esc(st.instruction)}</p>
                ${rs.outsideHint ? `<div class="callout-box callout-warning" role="status" style="font-size:12.5px;font-weight:600">Try clicking the highlighted orange target area on the screenshot.</div>` : ''}
                ${(st.blocks || []).map(b => renderReaderBlock(b)).join('')}
              </div>
              <div class="reader-inline-nav">
                <button class="btn" id="rd-prev-btn">${icon('chevronLeft', 15)} Back</button>
                <button class="btn" id="rd-next-btn" style="background:var(--g-primary);border-color:var(--g-primary);color:${gBtnInk}">${rs.stepIndex === steps.length - 1 ? 'Finish guide' : 'Next'} ${icon('chevronRight', 15)}</button>
              </div>
            </aside>
          </div>
        </article>
      `;
    }

    const gMobInk = getContrastInk(STATE.brandKit.primary);
    root.innerHTML = `
      ${previewBar}
      <div class="reader-viewport-stage ${rs.device === 'desktop' ? 'mode-live' : ''}">
        <div class="reader-device-frame ${frameCls}">
          <header class="reader-header">
            <div style="display:flex;align-items:center;gap:12px;min-width:0">
              <button class="btn btn-sm reader-toc-toggle" id="rd-toc-btn" aria-expanded="${rs.tocOpen}">${icon('list', 14)} Contents</button>
              ${kantarWordmark('currentColor', 14)}
              <span class="meta" style="border-left:1px solid var(--border);padding-left:10px;white-space:nowrap">${esc(STATE.brandKit.orgName)}</span>
              <span class="reader-header-title" style="border-left:1px solid var(--border);padding-left:10px">${esc(data.title)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
              <input class="input" id="rd-search-in" type="search" value="${esc(rs.searchQuery)}" placeholder="Search steps…" style="width:190px;min-height:30px;padding:4px 9px" aria-label="Search guide" />
              <button class="btn btn-sm" id="rd-copy-link">${icon('copy', 13)} Copy link</button>
              ${activeMeta.audience?.pdf !== false ? `<button class="btn btn-sm" id="rd-pdf-btn">${icon('download', 13)} PDF</button>` : ''}
            </div>
          </header>
          <div id="rd-search-results">${renderSearchResultsHtml(rs.searchQuery, searchMatches)}</div>
          <div class="reader-layout">
            <nav class="reader-toc ${rs.tocOpen ? 'open-overlay' : ''}" aria-label="Table of contents">
              <div class="eyebrow" style="padding:2px 9px 6px">Contents (${steps.length})</div>
              <button class="reader-toc-btn" data-jump-step="-1" aria-current="${rs.stepIndex === -1 ? 'step' : 'false'}">Overview</button>
              ${steps.map((st, idx) => `<button class="reader-toc-btn" data-jump-step="${idx}" aria-current="${rs.stepIndex === idx ? 'step' : 'false'}"><span style="width:20px;text-align:center;font-weight:700;font-variant-numeric:tabular-nums">${rs.visited[idx] ? '✓' : String(idx + 1).padStart(2, '0')}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(st.title)}</span></button>`).join('')}
            </nav>
            <div style="min-width:0">${bodyHtml}</div>
          </div>
          ${rs.stepIndex >= 0 && rs.stepIndex < steps.length ? `<div class="reader-sticky-mobile-nav"><button class="btn" id="rd-mob-prev">Back</button><button class="btn" id="rd-mob-next" style="background:var(--g-primary);border-color:var(--g-primary);color:${gMobInk}">Next</button></div>` : ''}
        </div>
      </div>
    `;

    const trackStep = (idx) => {
      if (!rs.isPreview && idx >= 0 && idx < steps.length) {
        api('/v1/events', { method: 'POST', body: { guideId: rs.guideId, versionNumber: data.number, sessionId: rs.sessionId, eventType: 'step', stepIndex: idx, props: { durationSec: 12 } } }).catch(() => {});
      }
      if (!rs.isPreview && idx >= steps.length) {
        api('/v1/events', { method: 'POST', body: { guideId: rs.guideId, versionNumber: data.number, sessionId: rs.sessionId, eventType: 'complete', stepIndex: steps.length - 1 } }).catch(() => {});
      }
    };

    document.getElementById('rd-close-btn').onclick = closeReader;
    document.querySelectorAll('[data-rd-dev]').forEach(b => b.onclick = () => { rs.device = b.dataset.rdDev; renderReader(); });
    document.querySelectorAll('[data-jump-step]').forEach(b => b.onclick = () => { rs.stepIndex = Number(b.dataset.jumpStep); rs.visited[rs.stepIndex] = true; rs.tocOpen = false; trackStep(rs.stepIndex); renderReader(); });
    document.getElementById('rd-toc-btn')?.addEventListener('click', () => { rs.tocOpen = !rs.tocOpen; renderReader(); });
    document.getElementById('rd-copy-link')?.addEventListener('click', () => copyGuideShareUrl(rs.guideId, rs.isPreview));
    document.getElementById('rd-copy-preview-btn')?.addEventListener('click', () => copyGuideShareUrl(rs.guideId, true));
    document.getElementById('rd-pdf-btn')?.addEventListener('click', () => openPdfModal(rs.guideId));
    document.getElementById('rd-done-pdf')?.addEventListener('click', () => openPdfModal(rs.guideId));

    const sIn = document.getElementById('rd-search-in');
    if (sIn) sIn.oninput = () => {
      rs.searchQuery = sIn.value;
      const matches = getSearchMatches(rs.searchQuery);
      if (!rs.isPreview && rs.searchQuery.trim().length > 3) {
        api('/v1/events', { method: 'POST', body: { guideId: rs.guideId, versionNumber: data.number, sessionId: rs.sessionId, eventType: 'search', stepIndex: 0, props: { term: rs.searchQuery.trim(), results: matches.length } } }).catch(() => {});
      }
      const resWrap = document.getElementById('rd-search-results');
      if (resWrap) {
        resWrap.innerHTML = renderSearchResultsHtml(rs.searchQuery, matches);
        resWrap.querySelectorAll('[data-jump-step]').forEach(b => b.onclick = () => {
          rs.stepIndex = Number(b.dataset.jumpStep); rs.visited[rs.stepIndex] = true; rs.tocOpen = false; trackStep(rs.stepIndex); renderReader();
        });
      }
    };

    document.getElementById('rd-start-btn')?.addEventListener('click', () => { rs.stepIndex = 0; rs.visited[0] = true; trackStep(0); renderReader(); });
    document.getElementById('rd-restart-btn')?.addEventListener('click', () => { rs.stepIndex = 0; rs.visited = { 0: true }; trackStep(0); renderReader(); });
    const goPrev = () => { rs.stepIndex = Math.max(-1, rs.stepIndex - 1); rs.outsideHint = false; renderReader(); document.getElementById('rd-step-heading')?.focus(); };
    const goNext = () => { rs.visited[rs.stepIndex] = true; rs.stepIndex++; if (rs.stepIndex < steps.length) rs.visited[rs.stepIndex] = true; rs.outsideHint = false; trackStep(rs.stepIndex); renderReader(); document.getElementById('rd-step-heading')?.focus(); };
    document.getElementById('rd-prev-btn')?.addEventListener('click', goPrev);
    document.getElementById('rd-next-btn')?.addEventListener('click', goNext);
    document.getElementById('rd-mob-prev')?.addEventListener('click', goPrev);
    document.getElementById('rd-mob-next')?.addEventListener('click', goNext);
    root.onkeydown = e => {
      if (document.getElementById('modal-root')?.innerHTML) return;
      if (['INPUT', 'TEXTAREA', 'SELECT', 'VIDEO'].includes(e.target?.tagName)) return;
      if (e.key === 'ArrowLeft' && rs.stepIndex > -1) { e.preventDefault(); goPrev(); }
      else if (e.key === 'ArrowRight' && rs.stepIndex >= 0 && rs.stepIndex < steps.length) { e.preventDefault(); goNext(); }
    };
    document.querySelectorAll('[data-rd-hotspot]').forEach(b => b.onclick = e => { e.stopPropagation(); goNext(); });
    document.getElementById('rd-canvas')?.addEventListener('click', e => {
      if (e.target.tagName === 'VIDEO' || isVideoUrl(steps[rs.stepIndex]?.mediaUrl)) return;
      rs.outsideHint = true; renderReader();
    });
    document.getElementById('rd-zoom-toggle')?.addEventListener('click', () => { rs.zoomExpanded = !rs.zoomExpanded; renderReader(); });

    document.getElementById('rd-fb-yes')?.addEventListener('click', async () => {
      await api('/v1/events', { method: 'POST', body: { guideId: rs.guideId, versionNumber: data.number, sessionId: rs.sessionId, eventType: 'feedback', stepIndex: steps.length - 1, props: { helpful: true, reason: 'Helpful', text: 'Completed guide smoothly.' } } });
      rs.feedbackSubmitted = true; renderReader();
    });
    document.getElementById('rd-fb-no')?.addEventListener('click', () => { document.getElementById('rd-fb-detail').hidden = false; });
    document.getElementById('rd-fb-submit')?.addEventListener('click', async () => {
      await api('/v1/events', { method: 'POST', body: { guideId: rs.guideId, versionNumber: data.number, sessionId: rs.sessionId, eventType: 'feedback', stepIndex: steps.length - 1, props: { helpful: false, reason: document.getElementById('rd-fb-reason').value, text: document.getElementById('rd-fb-note').value } } });
      rs.feedbackSubmitted = true; renderReader();
    });
  }

  function renderReaderBlock(b) {
    if (b.type === 'tip') return `<details class="callout-box callout-tip"><summary style="cursor:pointer;font-weight:700">TIP (Click to expand)</summary><div style="margin-top:6px">${esc(b.text)}</div></details>`;
    if (b.type === 'warning') return `<div class="callout-box callout-warning"><strong>WARNING:</strong> ${esc(b.text)}</div>`;
    if (b.type === 'note' || b.type === 'callout') return `<div class="callout-box callout-note"><strong>${b.type.toUpperCase()}:</strong> ${esc(b.text)}</div>`;
    if (b.type === 'checklist') return `<div style="display:flex;flex-direction:column;gap:4px">${(b.items || []).map(it => `<label style="display:flex;gap:8px;font-size:13px"><input type="checkbox" /> ${esc(it.text)}</label>`).join('')}</div>`;
    if (b.type === 'table') return `<table class="data-table" style="border:1px solid var(--border)">${(b.rows || []).map((r, ri) => `<tr>${r.map(c => ri === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
    if (b.type === 'code') return `<pre class="mono" style="padding:10px;background:#18202D;color:#fff;border-radius:6px">${esc(b.text)}</pre>`;
    if (b.type === 'video' && b.mediaUrl) return `<div style="border:1px solid var(--border);background:var(--surface-2);padding:10px;display:flex;flex-direction:column;gap:6px"><video controls playsinline preload="metadata" src="${esc(b.mediaUrl)}" style="width:100%;max-height:360px;background:#111827;border-radius:4px;display:block"></video>${b.text ? `<div class="meta">${esc(b.text)}</div>` : ''}</div>`;
    return `<p style="margin:0;font-size:14px">${esc(b.text)}</p>`;
  }

  function renderPdfQrBadge(guideId) {
    // Deterministic compact vector QR matrix keyed off guideId for static PDF export
    let seed = 0;
    for (let i = 0; i < guideId.length; i++) seed = (seed * 31 + guideId.charCodeAt(i)) >>> 0;
    const cells = [];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const finder = (r < 3 && c < 3) || (r < 3 && c > 3) || (r > 3 && c < 3);
        const on = finder ? ((r === 0 || r === 2 || c === 0 || c === 2 || r === 6 || c === 6) || (r === 1 && c === 1) || (r === 1 && c === 5) || (r === 5 && c === 1)) : (((seed >> ((r * 7 + c) % 24)) & 1) === 1);
        if (on) cells.push(`<rect x="${c * 4 + 2}" y="${r * 4 + 2}" width="3.5" height="3.5" fill="#1E1E1E"/>`);
      }
    }
    return `<svg width="36" height="36" viewBox="0 0 32 32" aria-hidden="true" style="flex-shrink:0;background:#fff;border:1px solid #CACACA">${cells.join('')}</svg>`;
  }

  function renderPdfBlock(b) {
    if (b.type === 'divider') return '<hr style="border:none;border-top:1px solid #DCDCDC;margin:2px 0" />';
    if (b.type === 'checklist') return `<div class="pdf-block">${(b.items || []).slice(0, 4).map(it => `<div>${it.done ? '☑' : '☐'} ${esc(it.text)}</div>`).join('')}</div>`;
    if (b.type === 'table') return `<table class="data-table" style="font-size:10.5px;border:1px solid #DCDCDC">${(b.rows || []).slice(0, 4).map((r, ri) => `<tr>${r.map(c => ri === 0 ? `<th style="padding:3px 6px">${esc(c)}</th>` : `<td style="padding:3px 6px">${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
    if (b.type === 'code') return `<pre class="mono" style="margin:0;padding:6px 8px;background:#1E1E1E;color:#fff;font-size:10px;overflow:hidden;white-space:pre-wrap">${esc(b.text)}</pre>`;
    if (b.type === 'video') return `<div class="pdf-block is-note"><strong>VIDEO CLIP:</strong> ${esc(b.text || 'Walkthrough clip')} — watch interactively in the live web guide.</div>`;
    const cls = b.type === 'tip' ? 'is-tip' : b.type === 'warning' ? 'is-warning' : (b.type === 'note' || b.type === 'callout') ? 'is-note' : '';
    const label = ['tip', 'warning', 'note', 'callout'].includes(b.type) ? `<strong style="text-transform:uppercase;font-size:9.5px;letter-spacing:0.04em">${esc(b.type)}:</strong> ` : '';
    return `<div class="pdf-block ${cls}">${label}${esc(b.text)}</div>`;
  }

  function openPdfModal(guideId) {
    const g = STATE.guides.find(x => x.id === guideId);
    if (!g) return;
    const opts = STATE.pdfPreviewState;
    const bk = STATE.brandKit;
    const ownerName = STATE.team.find(u => u.id === g.ownerId)?.name || STATE.currentUser.name;
    const estMin = Math.max(1, Math.ceil(g.steps.length * 0.4));
    const totalPages = g.steps.length + 1;

    const renderFooter = (pageNum) => opts.footer ? `
      <footer class="pdf-footer">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          ${kantarWordmark('#1E1E1E', 11)}
          <span style="border-left:1px solid #CACACA;padding-left:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(bk.pdfHeader)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:14px;flex-shrink:0">
          <span>${esc(bk.pdfFooter)}</span>
          <span style="font-weight:700;color:#1E1E1E">Page ${pageNum} of ${totalPages}</span>
        </div>
      </footer>
    ` : '';

    const buildPages = (forPrint) => {
      const cls = forPrint ? 'pdf-sheet print-page' : 'pdf-sheet pdf-preview-page';
      const maxTocItems = 14;
      const tocSteps = g.steps.slice(0, maxTocItems);
      const extraToc = g.steps.length - tocSteps.length;
      const coverRight = opts.toc ? `
        <div class="pdf-toc-card">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #E5E5E5;padding-bottom:6px">
            <span class="pdf-eyebrow" style="color:#1E1E1E">Contents &amp; Step Index</span>
            <span style="font-size:10px;color:#747474">${g.steps.length} steps</span>
          </div>
          <ol class="pdf-toc-list ${tocSteps.length > 7 ? 'is-two-col' : ''}">
            ${tocSteps.map((s, i) => `
              <li>
                <a class="pdf-toc-link" href="#pdf-step-${i}">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span class="pdf-toc-num">${String(i + 1).padStart(2, '0')}</span>${esc(s.title)}</span>
                  <span class="pdf-toc-pg">p.${i + 2}</span>
                </a>
              </li>
            `).join('')}
          </ol>
          ${extraToc > 0 ? `<div style="font-size:10px;color:#747474;margin-top:auto">+ ${extraToc} additional step${extraToc === 1 ? '' : 's'} included in full export</div>` : ''}
        </div>
      ` : `
        <div class="pdf-media-panel" style="justify-content:space-between">
          <div class="pdf-eyebrow" style="margin-bottom:6px">Guide Preview</div>
          <div class="pdf-media-mat"><div class="pdf-media-frame">${renderMockScreen(g.steps[0]?.screenKey || 'default', g.steps[0]?.mediaUrl)}</div></div>
        </div>
      `;

      const cover = `
        <section class="${cls}" id="pdf-cover" style="border-radius:${bk.radius}px">
          ${kantarStrandHtml(5)}
          <div class="pdf-cover-stage">
            <div class="pdf-cover-left">
              <div class="pdf-cover-hero">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="pdf-eyebrow" style="color:${bk.primary}">${esc(bk.orgName)} · Step-by-Step Guide</span>
                  <span class="badge badge-draft">v${esc(g.versionNumber)}</span>
                  <span class="badge ${g.status === 'Published' ? 'badge-published' : 'badge-draft'}">${esc(g.status)}</span>
                </div>
                <h1 class="pdf-cover-title" style="color:${bk.coverLayout === 'banner' ? '#1E1E1E' : bk.secondary}">${esc(g.title)}</h1>
                <div style="height:3px;width:54px;background:linear-gradient(90deg, #2484FF 0%, #A973F9 52%, #FF852D 100%)"></div>
                <p class="pdf-cover-desc">${esc(g.description || 'Enterprise step-by-step guidance formatted for offline reference and audit archival.')}</p>
              </div>
              <div style="display:flex;flex-direction:column;gap:10px">
                ${opts.qr ? `
                  <div class="pdf-live-box">
                    <div style="min-width:0">
                      <div class="pdf-eyebrow">Interactive Web Guide</div>
                      <a href="#/read/${esc(g.id)}" style="font-size:11.5px;font-weight:700;color:var(--brand-link);text-decoration:none">#/read/${esc(g.id)}</a>
                      <div style="font-size:10.5px;color:#595959">Clickable hotspots, search &amp; feedback work live online.</div>
                    </div>
                    ${renderPdfQrBadge(g.id)}
                  </div>
                ` : ''}
                <div class="pdf-meta-grid">
                  <div class="pdf-meta-cell"><span class="pdf-meta-k">Owner</span><span class="pdf-meta-v">${esc(ownerName)}</span></div>
                  <div class="pdf-meta-cell"><span class="pdf-meta-k">Updated</span><span class="pdf-meta-v">${esc((g.updatedAt || '').slice(0, 10))}</span></div>
                  <div class="pdf-meta-cell"><span class="pdf-meta-k">Steps</span><span class="pdf-meta-v">${g.steps.length} steps</span></div>
                  <div class="pdf-meta-cell"><span class="pdf-meta-k">Est. Time</span><span class="pdf-meta-v">~${estMin} min</span></div>
                </div>
              </div>
            </div>
            ${coverRight}
          </div>
          ${renderFooter(1)}
        </section>
      `;

      const previewLimit = Math.min(g.steps.length, 12);
      const stepsHtml = g.steps.slice(0, forPrint ? g.steps.length : previewLimit).map((st, idx) => {
        const hs = (st.annotations || []).filter(a => a.type === 'hotspot' || a.type === 'marker');
        const highlights = (st.annotations || []).filter(a => a.type === 'highlight');
        const arrows = (st.annotations || []).filter(a => a.type === 'arrow');
        const callouts = (st.annotations || []).filter(a => a.type === 'callout');
        const mInk = getContrastInk(bk.annotation);
        const secName = (g.sections || []).find(s => s.id === st.sectionId)?.title;
        const blocks = (st.blocks || []).slice(0, 3);
        const isDense = blocks.length >= 2 || (st.instruction || '').length > 150 || hs.length >= 3;

        return `
          <section class="${cls}" id="pdf-step-${idx}" style="border-radius:${bk.radius}px">
            ${kantarStrandHtml(4)}
            <div class="pdf-step-stage">
              <div class="pdf-step-header">
                <div style="min-width:0">
                  ${opts.numbers ? `<div class="pdf-eyebrow" style="color:${bk.primary}">${secName ? `${esc(secName)} · ` : ''}Step ${String(idx + 1).padStart(2, '0')} of ${String(g.steps.length).padStart(2, '0')}</div>` : (secName ? `<div class="pdf-eyebrow">${esc(secName)}</div>` : '')}
                  <h2 class="pdf-step-title" style="color:${bk.secondary}">${esc(st.title)}</h2>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
                  <span style="font-size:10.5px;color:#595959;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.title)}</span>
                  ${opts.toc ? `<a href="#pdf-cover" style="font-size:10px;color:var(--brand-link);text-decoration:none;border:1px solid #CACACA;padding:2px 6px;background:#fff">Contents ↑</a>` : ''}
                </div>
              </div>
              <div class="pdf-step-grid">
                <div class="pdf-media-panel" style="border-radius:${bk.radius}px">
                  <div class="pdf-media-mat">
                    <div class="pdf-media-frame">
                      ${renderMockScreen(st.screenKey, st.mediaUrl)}
                      <svg class="ann-svg-arrows" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <defs><marker id="pdf-ah-${idx}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="${bk.annotation}" /></marker></defs>
                        ${arrows.map(a => `<line x1="${a.x}" y1="${a.y}" x2="${a.x2}" y2="${a.y2}" stroke="${bk.annotation}" stroke-width="0.7" marker-end="url(#pdf-ah-${idx})" />`).join('')}
                      </svg>
                      ${(st.annotations || []).filter(a => a.type === 'blur').map(a => `<div class="ann-item ann-blur burned" style="left:${a.x}%;top:${a.y}%;width:${a.w}%;height:${a.h}%"></div>`).join('')}
                      ${highlights.map(a => `<div style="position:absolute;left:${a.x}%;top:${a.y}%;width:${a.w}%;height:${a.h}%;border:2px solid ${bk.annotation};background:rgba(255,133,45,0.12);border-radius:3px"></div>`).join('')}
                      ${callouts.map(a => `<div class="ann-item ann-callout" style="left:${a.x}%;top:${a.y}%;font-size:10px">${esc(a.label)}</div>`).join('')}
                      ${hs.map((a, hi) => `<div style="position:absolute;left:${a.x}%;top:${a.y}%;width:22px;height:22px;border-radius:50%;background:${bk.annotation};color:${mInk};font-size:11px;font-weight:700;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.28)">${hi + 1}</div>`).join('')}
                    </div>
                  </div>
                </div>
                <div class="pdf-guide-panel ${isDense ? 'is-dense' : ''}" style="border-radius:${bk.radius}px">
                  <div style="min-height:0;overflow:hidden">
                    <div class="pdf-eyebrow">What to do</div>
                    <p class="pdf-instr-text">${esc(st.instruction)}</p>
                    ${blocks.length ? `<div class="pdf-blocks-stack">${blocks.map(b => renderPdfBlock(b)).join('')}</div>` : ''}
                  </div>
                  ${opts.legend && hs.length ? `
                    <div class="pdf-legend-box">
                      <div class="pdf-eyebrow" style="color:#1E1E1E">Interaction Legend (Click targets live on web)</div>
                      <div class="pdf-legend-items">
                        ${hs.map((h, hi) => `<span><span class="pdf-legend-pin" style="background:${bk.annotation};color:${mInk}">${hi + 1}</span>${esc(h.label || st.title)}</span>`).join('')}
                      </div>
                    </div>
                  ` : ''}
                </div>
              </div>
            </div>
            ${renderFooter(idx + 2)}
          </section>
        `;
      }).join('');

      return cover + stepsHtml;
    };

    openModal(`Export Interactive PDF — ${g.title}`, `
      <div style="display:grid;grid-template-columns:230px 1fr;gap:16px;align-items:start">
        <div class="card card-pad" style="display:flex;flex-direction:column;gap:8px">
          <div class="eyebrow">A4 Landscape · Kantar R1</div>
          <strong>Export Options</strong>
          <label for="pdf-toc" style="font-size:12px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="pdf-toc" ${opts.toc ? 'checked' : ''} /> TOC &amp; step links</label>
          <label for="pdf-num" style="font-size:12px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="pdf-num" ${opts.numbers ? 'checked' : ''} /> Step numbers</label>
          <label for="pdf-leg" style="font-size:12px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="pdf-leg" ${opts.legend ? 'checked' : ''} /> Hotspot legend</label>
          <label for="pdf-qr" style="font-size:12px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="pdf-qr" ${opts.qr ? 'checked' : ''} /> QR / Live link</label>
          <label for="pdf-ftr" style="font-size:12px;display:flex;align-items:center;gap:6px"><input type="checkbox" id="pdf-ftr" ${opts.footer ? 'checked' : ''} /> Version footer</label>
          <div class="meta" style="margin-top:6px;padding-top:8px;border-top:1px solid var(--border)">
            PII redactions are burned in. Interactive hotspots convert to numbered pins + legend. Previewing Cover + ${Math.min(g.steps.length, 12)} of ${g.steps.length} steps (${totalPages} A4 Landscape pages total).
          </div>
        </div>
        <div id="pdf-preview-scroll" style="display:flex;flex-direction:column;gap:14px;max-height:540px;overflow-y:auto;padding-right:4px">${buildPages(false)}</div>
      </div>
    `, `<button class="btn" id="pdf-cancel">Close</button><button class="btn btn-primary" id="pdf-download">${icon('download', 15)} Download PDF (A4 Landscape)</button>`, 'modal-pdf');

    document.getElementById('pdf-preview-scroll')?.querySelectorAll('a[href^="#pdf-"]').forEach(a => {
      a.addEventListener('click', e => {
        e.preventDefault();
        const target = document.getElementById('pdf-preview-scroll')?.querySelector(a.getAttribute('href'));
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    document.getElementById('pdf-cancel').onclick = closeModal;
    [['pdf-toc', 'toc'], ['pdf-num', 'numbers'], ['pdf-leg', 'legend'], ['pdf-qr', 'qr'], ['pdf-ftr', 'footer']].forEach(([id, k]) => {
      document.getElementById(id).onchange = e => { opts[k] = e.target.checked; openPdfModal(guideId); };
    });
    document.getElementById('pdf-download').onclick = () => {
      document.getElementById('print-root').innerHTML = buildPages(true);
      window.print();
    };
  }

  return { openReader, closeReader, openPdfModal };
}
