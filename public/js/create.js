import { icon, esc, renderMockScreen } from './icons.js';
import { STATE, showToast, openModal, closeModal } from './state.js';
import { api, uploadMediaFile } from './api.js';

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
      { id: 'video', title: 'B. Upload video', desc: 'MP4, WebM, MOV ≤ 60 MB · Playable video guide or AI keyframe extraction', phase: 'Available' },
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
      else if (m === 'video') renderVideoUploadModal();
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

  let uploadedVideo = null;
  let videoBusyMsg = '';

  function renderVideoUploadModal() {
    openModal('B. Upload video walkthrough', `
      <div class="drop-zone" id="video-drop-zone">
        <div style="color:var(--brand-link)">${icon('video', 28)}</div>
        <div><strong>Drag &amp; drop an MP4, WebM, or MOV video (up to 60 MB)</strong><div class="meta">Uploads cleanly to <code>POST /v1/uploads</code> with byte-range streaming for smooth playback</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
          <label class="btn btn-primary btn-sm" style="cursor:pointer">Choose video file<input type="file" id="video-file-input" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" style="display:none" /></label>
          <button class="btn btn-sm" id="video-demo-btn">${icon('sparkle', 14)} Use sample demo instead</button>
        </div>
      </div>

      ${videoBusyMsg ? `<div class="callout-box callout-note" role="status">${esc(videoBusyMsg)}</div>` : ''}

      ${uploadedVideo ? `
        <div class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong>${esc(uploadedVideo.name)}</strong>
            <span class="meta">${uploadedVideo.width}×${uploadedVideo.height} · ${uploadedVideo.durationLabel} · ${esc(uploadedVideo.size)}</span>
          </div>
          <div style="aspect-ratio:16/9;background:#111827;border-radius:4px;overflow:hidden">
            <video id="vid-upload-player" src="${esc(uploadedVideo.mediaUrl)}" controls playsinline preload="metadata" style="width:100%;height:100%;object-fit:contain;display:block"></video>
          </div>
          <p class="meta" style="margin:0">Choose <strong>Extract steps from video (AI)</strong> to capture up to 5 keyframe screenshots automatically, or <strong>Create playable video guide</strong> to keep the full video directly on Step 1.</p>
        </div>
      ` : ''}
    `, `
      <button class="btn" id="vid-back-btn">Back</button>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" id="vid-direct-btn" ${!uploadedVideo || videoBusyMsg ? 'disabled' : ''}>Create playable video guide</button>
        <button class="btn btn-ai" id="vid-extract-btn" ${!uploadedVideo || videoBusyMsg ? 'disabled' : ''}>${icon('sparkle', 15)} Extract steps from video (AI)</button>
      </div>
    `, 'modal-lg');

    document.getElementById('vid-back-btn').onclick = () => { uploadedVideo = null; videoBusyMsg = ''; openCreateGuideModal(); };
    document.getElementById('video-demo-btn').onclick = () => {
      creationFiles = [
        { name: '01-overview.png', screenKey: 'pbi-overview', width: 1920, height: 1080, size: '540 KB', status: 'ready' },
        { name: '02-filters.png', screenKey: 'pbi-filters', width: 1920, height: 1080, size: '580 KB', status: 'ready' },
        { name: '03-india.png', screenKey: 'pbi-india', width: 1920, height: 1080, size: '610 KB', status: 'ready' },
        { name: '04-export.png', screenKey: 'pbi-export', width: 1920, height: 1080, size: '590 KB', status: 'ready' }
      ];
      startServerAiPipeline(true, 'Video demo sample', null, 'video');
    };

    const handleVideoFile = async (file) => {
      if (!file) return;
      if (file.size > 60 * 1024 * 1024) {
        showToast('Video exceeds 60 MB limit. Trim or compress under 60 MB.', 'err');
        return;
      }
      videoBusyMsg = `Uploading "${file.name}" (${Math.max(1, Math.round(file.size / 1024))} KB)…`;
      renderVideoUploadModal();

      let width = 1920, height = 1080, durationSec = 0;
      const objUrl = URL.createObjectURL(file);
      await new Promise(resolve => {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => {
          width = v.videoWidth || 1920;
          height = v.videoHeight || 1080;
          durationSec = Number.isFinite(v.duration) ? v.duration : 0;
          resolve();
        };
        v.onerror = () => resolve();
        v.src = objUrl;
      });
      URL.revokeObjectURL(objUrl);

      try {
        const up = await uploadMediaFile(file, { width, height });
        const mins = Math.floor(durationSec / 60);
        const secs = Math.round(durationSec % 60);
        uploadedVideo = {
          id: up.asset.id,
          name: file.name,
          mimeType: file.type || 'video/mp4',
          mediaUrl: up.asset.url,
          storage_key: up.asset.url?.split('/').pop(),
          checksum: up.asset.checksum,
          width,
          height,
          durationSec,
          durationLabel: durationSec > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : 'Video',
          size: file.size > 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`
        };
        videoBusyMsg = '';
      } catch (err) {
        videoBusyMsg = '';
        showToast(err.message || 'Video upload failed', 'err');
      }
      renderVideoUploadModal();
    };

    const dz = document.getElementById('video-drop-zone');
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag-active'); };
    dz.ondragleave = () => dz.classList.remove('drag-active');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drag-active'); handleVideoFile(e.dataTransfer.files[0]); };
    document.getElementById('video-file-input').onchange = e => handleVideoFile(e.target.files[0]);

    document.getElementById('vid-direct-btn')?.addEventListener('click', () => {
      if (!uploadedVideo) return;
      startServerAiPipeline(false, 'Video Guide', [{
        id: uploadedVideo.id,
        filename: uploadedVideo.name,
        mimeType: uploadedVideo.mimeType,
        storage_key: uploadedVideo.storage_key,
        mediaUrl: uploadedVideo.mediaUrl,
        width: uploadedVideo.width,
        height: uploadedVideo.height,
        low_res: uploadedVideo.width < 640
      }], 'video');
    });

    document.getElementById('vid-extract-btn')?.addEventListener('click', async () => {
      if (!uploadedVideo) return;
      const player = document.getElementById('vid-upload-player');
      const dur = uploadedVideo.durationSec || player?.duration || 0;
      if (!dur || !player) {
        document.getElementById('vid-direct-btn').click();
        return;
      }
      videoBusyMsg = 'Extracting keyframe screenshots from video…';
      renderVideoUploadModal();

      try {
        const fractions = dur >= 10 ? [0.08, 0.28, 0.5, 0.72, 0.9] : [0.15, 0.5, 0.85];
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.src = uploadedVideo.mediaUrl;
        await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; });

        const cw = Math.min(1280, v.videoWidth || 1280);
        const ch = Math.max(240, Math.round(cw * ((v.videoHeight || 720) / (v.videoWidth || 1280))));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        const extracted = [];

        for (let i = 0; i < fractions.length; i++) {
          const ts = Math.max(0.1, Math.min(dur - 0.1, dur * fractions[i]));
          await new Promise(res => {
            const onSeeked = () => { v.removeEventListener('seeked', onSeeked); res(); };
            v.addEventListener('seeked', onSeeked);
            v.currentTime = ts;
          });
          ctx.drawImage(v, 0, 0, cw, ch);
          const dataUrl = canvas.toDataURL('image/png');
          const m = Math.floor(ts / 60);
          const s = Math.round(ts % 60);
          const tsLbl = `${m}:${String(s).padStart(2, '0')}`;
          const base = uploadedVideo.name.replace(/\.[^.]+$/, '');
          const up = await api('/v1/uploads', {
            method: 'POST',
            body: { filename: `${base}-frame-${i + 1}.png`, mimeType: 'image/png', dataUrl, width: cw, height: ch }
          });
          extracted.push({
            id: up.asset.id,
            filename: `${base}-frame-${i + 1}.png`,
            storage_key: up.asset.url?.split('/').pop(),
            mediaUrl: up.asset.url,
            checksum: up.asset.checksum,
            width: cw,
            height: ch,
            timestampLabel: tsLbl,
            stepTitle: `Step ${i + 1} (${tsLbl})`,
            guideTitle: `Walkthrough — ${base}`,
            sourceVideoUrl: uploadedVideo.mediaUrl,
            sourceVideoName: uploadedVideo.name
          });
        }
        videoBusyMsg = '';
        startServerAiPipeline(false, 'Video Keyframes', extracted, 'video');
      } catch (_) {
        videoBusyMsg = '';
        showToast('Could not extract frames in browser; creating playable video guide directly.', 'warn');
        startServerAiPipeline(false, 'Video Guide', [{
          id: uploadedVideo.id,
          filename: uploadedVideo.name,
          mimeType: uploadedVideo.mimeType,
          storage_key: uploadedVideo.storage_key,
          mediaUrl: uploadedVideo.mediaUrl,
          width: uploadedVideo.width,
          height: uploadedVideo.height
        }], 'video');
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

  async function startServerAiPipeline(sampleMode, label, customAssets = null, mode = 'screenshots') {
    const gRes = await api('/v1/guides', { method: 'POST', body: { method: mode === 'video' ? 'video' : 'screens', title: 'Drafting…' } });
    const guideId = gRes.guide.id;
    const simFail = STATE.simulateAiFail;
    STATE.simulateAiFail = false;

    const jobRes = await api(`/v1/guides/${guideId}/ai/draft`, {
      method: 'POST',
      body: { sampleMode, simulateFail: simFail, mode, assets: customAssets || creationFiles }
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
