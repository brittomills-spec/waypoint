import { icon, esc, renderMockScreen } from './icons.js';
import { STATE, showToast, openModal, closeModal } from './state.js';
import { api } from './api.js';

let creationFiles = [];
let activeJobId = null;

export function createGuideFlow({ refreshBootstrap, openEditor, navigateTo }) {
  async function openCreateGuideModal(initialMethod = null, prefillTitle = '') {
    if (!STATE.capabilities.edit) {
      showToast(`Role "${STATE.role}" cannot create guides.`, 'warn');
      return;
    }
    creationFiles = [];
    activeJobId = null;

    if (initialMethod === 'screens') {
      renderScreenshotUploadModal();
      return;
    }
    if (initialMethod === 'scratch') {
      const res = await api('/v1/guides', { method: 'POST', body: { method: 'scratch', title: prefillTitle || 'Untitled Operational Guide' } });
      await refreshBootstrap();
      openEditor(res.guide.id, 0);
      return;
    }

    const methods = [
      { id: 'screens', title: 'A. Upload screenshots', desc: 'PNG, JPG, WebP, GIF · AI detects UI, orders steps & flags PII', phase: 'MVP', rec: true },
      { id: 'video', title: 'B. Upload video', desc: 'MP4 / MOV / WebM ≤ 30 min · Keyframe & transcript extraction', phase: 'Phase 2 demo' },
      { id: 'record', title: 'C. Record screen', desc: 'Chrome extension click & mask capture', phase: 'Phase 2 / Future' },
      { id: 'doc', title: 'D. Import PDF / document', desc: 'PDF, DOCX, PPTX · Extract pages & steps', phase: 'Phase 2 demo' },
      { id: 'scratch', title: 'E. Start from scratch', desc: 'Blank 1-step draft with block editor', phase: 'MVP' },
      { id: 'template', title: 'F. Use template', desc: '9 categories & locked SOP templates', phase: 'MVP' },
      { id: 'import', title: 'G. Import existing guide', desc: 'Map URL or export into Waypoint steps', phase: 'Phase 2 demo' }
    ];

    openModal('Create guide', `
      <p class="meta" style="margin:0">Choose how to start. Uploads are saved to private workspace storage and never exposed publicly.</p>
      <div class="method-grid">
        ${methods.map(m => `
          <button class="method-card ${m.rec ? 'recommended' : ''}" data-cmethod="${m.id}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <strong style="font-size:13px">${esc(m.title)}</strong>
              <span class="badge ${m.rec ? 'badge-ai' : 'badge-phase'}">${esc(m.phase)}</span>
            </div>
            <span class="meta">${esc(m.desc)}</span>
          </button>
        `).join('')}
      </div>
    `, `<button class="btn" id="cm-cancel">Cancel</button>`, 'modal-lg');

    document.getElementById('cm-cancel').onclick = closeModal;
    document.querySelectorAll('[data-cmethod]').forEach(btn => btn.onclick = async () => {
      const m = btn.dataset.cmethod;
      if (m === 'screens') renderScreenshotUploadModal();
      else if (m === 'scratch') {
        closeModal();
        const res = await api('/v1/guides', { method: 'POST', body: { method: 'scratch', title: prefillTitle || 'Untitled Guide' } });
        await refreshBootstrap();
        openEditor(res.guide.id, 0);
      } else if (m === 'template') {
        closeModal();
        navigateTo('templates');
      } else if (m === 'record') {
        openModal('C. Record screen (Browser Extension)', `
          <div class="callout-box callout-note"><strong>Extension required (Phase 2):</strong> Automatic live click capture requires the Waypoint Chrome Extension. Upload screenshots now to run the full AI drafting pipeline.</div>
        `, `<button class="btn" id="rf-back">Back</button><button class="btn btn-primary" id="rf-up">Upload screenshots instead</button>`);
        document.getElementById('rf-back').onclick = () => openCreateGuideModal();
        document.getElementById('rf-up').onclick = renderScreenshotUploadModal;
      } else {
        creationFiles = [
          { name: '01-overview.png', screenKey: 'pbi-overview', width: 1920, height: 1080, size: '540 KB', status: 'ready' },
          { name: '02-filters.png', screenKey: 'pbi-filters', width: 1920, height: 1080, size: '580 KB', status: 'ready' },
          { name: '03-india.png', screenKey: 'pbi-india', width: 1920, height: 1080, size: '610 KB', status: 'ready' },
          { name: '04-export.png', screenKey: 'pbi-export', width: 1920, height: 1080, size: '590 KB', status: 'ready' }
        ];
        startServerAiPipeline(true, `Phase 2 ${m} sample`);
      }
    });
  }

  function renderScreenshotUploadModal() {
    const hasFailed = creationFiles.some(f => f.status === 'failed' || f.status === 'error');
    const readyCount = creationFiles.filter(f => f.status === 'ready').length;

    openModal('Upload screenshots', `
      <div class="drop-zone" id="upload-drop-zone">
        <div style="color:var(--brand-link)">${icon('upload', 26)}</div>
        <div><strong>Drag &amp; drop PNG, JPG, WebP, or GIF files</strong><div class="meta">Real files upload to <code>POST /v1/uploads</code> and save to <code>data/uploads/</code></div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
          <label class="btn btn-sm" style="cursor:pointer">Browse files<input type="file" id="upload-file-input" multiple accept="image/png,image/jpeg,image/webp,image/gif,.xlsx,.pdf" style="display:none" /></label>
          <button class="btn btn-primary btn-sm" id="use-sample-9-btn">${icon('sparkle', 14)} Use 9 sample screenshots (Power BI)</button>
        </div>
      </div>

      ${creationFiles.length ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;max-height:260px;overflow-y:auto">
          ${creationFiles.map((f, idx) => `
            <div style="border:1px solid ${f.status==='error'||f.status==='failed'?'var(--err)':'var(--border)'};border-radius:var(--r-sm);padding:8px;background:var(--surface);display:flex;flex-direction:column;gap:6px">
              <div style="aspect-ratio:16/9;background:var(--bg);border-radius:3px;overflow:hidden;position:relative">
                ${f.status === 'error' ? `<div style="display:grid;place-items:center;height:100%;color:var(--err);font-size:12px;font-weight:600">Unsupported</div>` : renderMockScreen(f.screenKey, f.mediaUrl || f.previewUrl)}
                ${f.dupOf ? `<span class="badge badge-warn" style="position:absolute;top:4px;left:4px">Near-dup of #${f.dupOf}</span>` : ''}
                ${f.lowRes ? `<span class="badge badge-warn" style="position:absolute;bottom:4px;left:4px">Low-res</span>` : ''}
              </div>
              <div style="font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</div>
              ${f.errorMsg ? `<div class="field-error">${esc(f.errorMsg)}</div>` : `<div class="meta">${f.width}×${f.height} · ${esc(f.size)}</div>`}
              <div style="display:flex;gap:6px;align-items:center;margin-top:auto">
                ${f.status === 'failed' ? `<button class="btn btn-sm" data-retry-file="${idx}">Retry</button>` : ''}
                ${f.dupOf ? `<label style="font-size:11px;display:flex;align-items:center;gap:4px"><input type="checkbox" data-include-dup="${idx}" ${f.includeAnyway ? 'checked' : ''} /> Include anyway</label>` : ''}
                <button class="btn btn-ghost btn-sm" data-remove-file="${idx}" style="margin-left:auto" aria-label="Remove">${icon('trash', 13)}</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `, `
      <button class="btn" id="up-back-btn">Back</button>
      <div style="display:flex;gap:8px;align-items:center">
        ${hasFailed ? `<span class="field-error">Resolve failed files first</span>` : ''}
        <button class="btn btn-ai" id="create-ai-draft-btn" ${readyCount === 0 || hasFailed ? 'disabled' : ''}>${icon('sparkle', 15)} Create draft with AI</button>
      </div>
    `, 'modal-lg');

    document.getElementById('up-back-btn').onclick = () => openCreateGuideModal();
    document.getElementById('use-sample-9-btn').onclick = () => {
      const failOnce = STATE.nextUploadFails;
      STATE.nextUploadFails = false;
      const lr = STATE.simulateLowRes;
      creationFiles = [
        { name: '01-sales-overview.png', screenKey: 'pbi-overview', size: '640 KB', width: 1920, height: 1080, status: 'ready' },
        { name: '04-region-india.png', screenKey: 'pbi-india', size: '710 KB', width: lr ? 780 : 1920, height: lr ? 438 : 1080, status: 'ready', lowRes: lr },
        { name: '02-filters-pane.png', screenKey: 'pbi-filters', size: '590 KB', width: 1920, height: 1080, status: 'ready' },
        { name: '03-region-card.png', screenKey: 'pbi-region', size: '615 KB', width: 1920, height: 1080, status: 'ready' },
        { name: '03b-region-scrolled.png', screenKey: 'pbi-region-dup', size: '612 KB', width: 1920, height: 1080, status: 'ready', dupOf: 4, includeAnyway: false },
        { name: '06-apply-filter.png', screenKey: 'pbi-apply', size: '630 KB', width: 1920, height: 1080, status: 'ready' },
        { name: '05-date-range.png', screenKey: 'pbi-date', size: '605 KB', width: 1920, height: 1080, status: 'ready' },
        { name: '08-export-xlsx.png', screenKey: 'pbi-export', size: '680 KB', width: 1920, height: 1080, status: failOnce ? 'failed' : 'ready', errorMsg: failOnce ? 'Upload failed — connection interrupted' : '' },
        { name: '07-kpi-updated.png', screenKey: 'pbi-kpi', size: '675 KB', width: 1920, height: 1080, status: 'ready' }
      ];
      renderScreenshotUploadModal();
    };

    const dz = document.getElementById('upload-drop-zone');
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag-active'); };
    dz.ondragleave = () => dz.classList.remove('drag-active');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drag-active'); uploadRealFiles(e.dataTransfer.files); };
    document.getElementById('upload-file-input').onchange = e => uploadRealFiles(e.target.files);

    document.querySelectorAll('[data-remove-file]').forEach(b => b.onclick = () => { creationFiles.splice(Number(b.dataset.removeFile), 1); renderScreenshotUploadModal(); });
    document.querySelectorAll('[data-retry-file]').forEach(b => b.onclick = () => {
      const f = creationFiles[Number(b.dataset.retryFile)];
      f.status = 'ready'; f.errorMsg = ''; renderScreenshotUploadModal();
    });
    document.querySelectorAll('[data-include-dup]').forEach(cb => cb.onchange = () => { creationFiles[Number(cb.dataset.includeDup)].includeAnyway = cb.checked; });
    document.getElementById('create-ai-draft-btn').onclick = () => startServerAiPipeline(creationFiles.some(f => f.screenKey === 'pbi-overview'), 'Uploaded Screenshots');
  }

  function uploadRealFiles(fileList) {
    Array.from(fileList).forEach(file => {
      const reader = new FileReader();
      reader.onload = async ev => {
        const dataUrl = ev.target.result;
        let width = 1920, height = 1080;
        if (file.type.startsWith('image/')) {
          await new Promise(res => {
            const img = new Image();
            img.onload = () => { width = img.width; height = img.height; res(); };
            img.onerror = res;
            img.src = dataUrl;
          });
        }
        try {
          const failSim = STATE.nextUploadFails;
          STATE.nextUploadFails = false;
          const up = await api('/v1/uploads', {
            method: 'POST',
            body: { filename: file.name, mimeType: file.type || 'application/octet-stream', dataUrl, width, height, simulateFail: failSim }
          });
          creationFiles.push({
            id: up.asset.id, name: file.name, mediaUrl: up.asset.url, storageKey: up.asset.url?.split('/').pop(),
            checksum: up.asset.checksum, width, height, size: Math.max(1, Math.round(file.size / 1024)) + ' KB',
            status: 'ready', lowRes: up.asset.lowRes
          });
        } catch (err) {
          creationFiles.push({
            name: file.name, width, height, size: Math.max(1, Math.round(file.size / 1024)) + ' KB',
            status: err.status === 422 ? 'error' : 'failed', errorMsg: err.message, previewUrl: dataUrl
          });
        }
        renderScreenshotUploadModal();
      };
      reader.readAsDataURL(file);
    });
  }

  async function startServerAiPipeline(sampleMode, label) {
    const gRes = await api('/v1/guides', { method: 'POST', body: { method: 'screens', title: 'Drafting…' } });
    const guideId = gRes.guide.id;
    const simFail = STATE.simulateAiFail;
    STATE.simulateAiFail = false;

    const jobRes = await api(`/v1/guides/${guideId}/ai/draft`, {
      method: 'POST',
      body: { sampleMode, simulateFail: simFail, assets: creationFiles }
    });
    activeJobId = jobRes.jobId;

    const drawJobModal = (job) => {
      openModal('Generating draft with AI (Server Job)', `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="badge badge-ai">${icon('sparkle', 13)} ${esc(label)} · ${esc(job.state)}</span>
            <span class="meta">${job.progress}%</span>
          </div>
          <div style="height:8px;background:var(--bg);border-radius:6px;overflow:hidden;border:1px solid var(--border)">
            <div style="height:100%;width:${job.progress}%;background:var(--ai);transition:width 180ms ease"></div>
          </div>
          <div style="font-size:13px;font-weight:600">${esc(job.stage)}</div>
        </div>
      `, `<button class="btn" id="job-cancel-btn">Cancel</button>`, 'modal-sm');
      document.getElementById('job-cancel-btn').onclick = async () => {
        await api(`/v1/jobs/${activeJobId}/cancel`, { method: 'POST' });
        activeJobId = null;
        renderScreenshotUploadModal();
        showToast('Job cancelled — staged files intact', 'info');
      };
    };

    drawJobModal({ state: 'queued', stage: 'Starting background job…', progress: 5 });

    const poll = setInterval(async () => {
      if (!activeJobId) { clearInterval(poll); return; }
      const job = await api(`/v1/jobs/${activeJobId}`);
      if (job.state === 'cancelled') { clearInterval(poll); return; }
      if (job.state === 'failed') {
        clearInterval(poll);
        openModal('AI could not recognize the interface', `
          <div class="callout-box callout-warning"><strong>${esc(job.errorCode)}:</strong> ${esc(job.stage)}</div>
        `, `<button class="btn" id="aif-retry">Try again</button><button class="btn btn-primary" id="aif-manual">Continue with manual steps</button>`);
        document.getElementById('aif-retry').onclick = () => startServerAiPipeline(sampleMode, label);
        document.getElementById('aif-manual').onclick = async () => {
          closeModal(); await refreshBootstrap(); openEditor(guideId, 0);
        };
        return;
      }
      if (job.state === 'succeeded') {
        clearInterval(poll);
        await refreshBootstrap();
        const r = job.result;
        openModal('AI draft ready for review', `
          <div class="callout-box" style="border-left-color:var(--ai);background:var(--ai-50)">
            <strong>${r.stepCount} steps</strong> created · <strong>${r.excludedDuplicates} near-duplicate</strong> excluded · <strong>${r.hotspotCount} interaction points</strong> · <strong>${r.piiCount} sensitive items</strong> flagged.
          </div>
          <p class="meta" style="margin:0">Every AI-written step is marked <strong>AI draft</strong> until reviewed.</p>
        `, `<button class="btn btn-primary" id="open-new-ed">Open in editor</button>`, 'modal-sm');
        document.getElementById('open-new-ed').onclick = () => { closeModal(); openEditor(guideId, 0); };
        return;
      }
      drawJobModal(job);
    }, 260);
  }

  return { openCreateGuideModal };
}
