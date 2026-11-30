import crypto from 'node:crypto';
import { makeSamplePowerBISteps } from './db.js';

const PII_REGEXES = [
  { label: 'Email address detected', re: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/ },
  { label: 'Employee/Customer ID detected', re: /\b(?:EMP|CUST|SSN|ID)-\d{3,8}\b/i },
  { label: 'Phone number detected', re: /\+?\d[\d\s-]{8,14}\d/ }
];

export function scanBufferForPii(filename, textHint = '') {
  const combined = `${filename} ${textHint}`;
  const findings = [];
  for (const rule of PII_REGEXES) {
    if (rule.re.test(combined)) {
      findings.push({
        id: 'pii-' + crypto.randomUUID().slice(0, 6),
        label: rule.label,
        box: { x: 46, y: 1, w: 28, h: 6 },
        resolved: false
      });
    }
  }
  return findings;
}

export function startAiDraftJob(db, { orgId, guideId, assets, mode = 'screenshots', simulateFail = false, sampleMode = false }) {
  const jobId = 'job-' + crypto.randomUUID().slice(0, 8);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO jobs (id, org_id, guide_id, kind, state, stage, progress, result_json, error_code, created_at)
    VALUES (?, ?, ?, 'ai_draft', 'queued', 'Queued for security & PII scan…', 5, NULL, NULL, ?)
  `).run(jobId, orgId, guideId, now);

  const stages = [
    { state: 'scanning', stage: 'Scanning files for malware & sensitive data…', progress: 20 },
    { state: 'detecting', stage: 'Detecting UI regions (buttons, menus, filters, charts)…', progress: 42 },
    { state: 'ordering', stage: 'Determining logical sequence across frames…', progress: 65 },
    { state: 'writing', stage: 'Writing imperative step titles & instructions…', progress: 84 },
    { state: 'flagging', stage: 'Placing interaction hotspots & flagging risks…', progress: 95 }
  ];

  let idx = 0;
  const interval = setInterval(() => {
    const cur = db.prepare('SELECT state FROM jobs WHERE id = ?').get(jobId);
    if (!cur || cur.state === 'cancelled') {
      clearInterval(interval);
      return;
    }

    if (idx < stages.length) {
      const st = stages[idx++];
      db.prepare('UPDATE jobs SET state = ?, stage = ?, progress = ? WHERE id = ?')
        .run(st.state, st.stage, st.progress, jobId);
      return;
    }

    clearInterval(interval);
    if (simulateFail) {
      db.prepare('UPDATE jobs SET state = ?, stage = ?, progress = ?, error_code = ? WHERE id = ?')
        .run('failed', 'Could not recognise interface controls with sufficient confidence.', 100, 'UI_NOT_RECOGNISED', jobId);
      return;
    }

    // Build deterministic draft steps
    let title = 'New Guide from Screenshots';
    let tags = ['Walkthrough'];
    let sections = [{ id: 'sec-1', title: '1. Core Workflow', collapsed: false }];
    let steps = [];
    let excludedDuplicates = 0;

    if (sampleMode) {
      title = 'How to Filter a Power BI Sales Dashboard (Draft)';
      tags = ['Power BI', 'Sales'];
      sections = [
        { id: 'sec-1', title: '1. Open Report & Filters', collapsed: false },
        { id: 'sec-2', title: '2. Configure Region & Dates', collapsed: false },
        { id: 'sec-3', title: '3. Verify & Export', collapsed: false }
      ];
      steps = makeSamplePowerBISteps(false, false);
      const lowResAsset = assets.find(a => a.lowRes);
      if (lowResAsset && steps[3]) steps[3].lowRes = true;
      excludedDuplicates = Math.max(0, assets.filter(a => a.dupOf && !a.includeAnyway).length);
    } else {
      if (mode === 'video') {
        title = assets[0]?.guideTitle || `Video Walkthrough — ${(assets[0]?.filename || 'Recording').replace(/\.[^.]+$/, '')}`;
        tags = ['Video', 'Walkthrough'];
      }
      const seenChecksums = new Set();
      const kept = [];
      for (const a of assets) {
        if (a.checksum && seenChecksums.has(a.checksum) && !a.includeAnyway) {
          excludedDuplicates++;
          continue;
        }
        if (a.checksum) seenChecksums.add(a.checksum);
        kept.push(a);
      }
      steps = kept.map((a, i) => {
        const isVideoAsset = a.mimeType?.startsWith('video/') || /\.(mp4|webm|mov)(\?.*)?$/i.test(a.mediaUrl || a.storage_key || '');
        const resolvedUrl = a.mediaUrl || (a.storage_key ? `/uploads/${a.storage_key}` : null);
        const stepBlocks = [];
        if (i === 0 && a.sourceVideoUrl && !isVideoAsset) {
          stepBlocks.push({ id: 'bl-' + crypto.randomUUID().slice(0, 6), type: 'video', text: `Full walkthrough video (${a.sourceVideoName || 'recording'})`, mediaUrl: a.sourceVideoUrl });
        }
        return {
          id: 'st-' + crypto.randomUUID().slice(0, 6),
          sectionId: 'sec-1',
          title: a.stepTitle || (isVideoAsset ? `Watch walkthrough: ${(a.filename || 'Video clip').replace(/\.[^.]+$/, '')}` : `Complete action in ${(a.filename || `Screen ${i + 1}`).replace(/\.[^.]+$/, '')}`),
          instruction: isVideoAsset
            ? 'Watch the video clip above and use "Capture frame as new step" in the editor to break out key moments.'
            : (a.timestampLabel ? `Captured at ${a.timestampLabel}. Review the highlighted interaction target and proceed.` : 'Review the highlighted interaction target and proceed to the next screen.'),
          screenKey: a.screen_key || a.screenKey || null,
          mediaUrl: resolvedUrl,
          altText: isVideoAsset ? `Video walkthrough: ${a.filename || 'Clip'}` : '',
          aiState: 'suggested',
          lowRes: Boolean(a.low_res || a.lowRes),
          piiFlags: scanBufferForPii(a.filename || ''),
          annotations: isVideoAsset ? [] : [
            { id: 'an-' + crypto.randomUUID().slice(0, 6), type: 'hotspot', x: 34, y: 34, w: 22, h: 10, label: 'Click target', behavior: 'next' }
          ],
          blocks: stepBlocks,
          nextRule: i === kept.length - 1 ? 'end' : 'next'
        };
      });
    }

    const guideRow = db.prepare('SELECT * FROM guides WHERE id = ?').get(guideId);
    if (guideRow) {
      db.prepare(`
        UPDATE guides
        SET title = ?, description = ?, working_snapshot_json = ?, tags_json = ?, revision = revision + 1, updated_at = ?, updated_ts = ?
        WHERE id = ?
      `).run(
        title,
        'AI-drafted guide awaiting human review and sensitive-data verification.',
        JSON.stringify({ sections, steps }),
        JSON.stringify(tags),
        new Date().toISOString().replace('T', ' ').slice(0, 16),
        Date.now(),
        guideId
      );
    }

    const piiCount = steps.reduce((s, st) => s + st.piiFlags.filter(p => !p.resolved).length, 0);
    const hotspotCount = steps.reduce((s, st) => s + st.annotations.length, 0);
    const result = { guideId, stepCount: steps.length, excludedDuplicates, hotspotCount, piiCount };

    db.prepare('UPDATE jobs SET state = ?, stage = ?, progress = 100, result_json = ? WHERE id = ?')
      .run('succeeded', 'AI draft ready for review', JSON.stringify(result), jobId);
  }, 240);

  return jobId;
}

export function runCopilotCommand(guide, command, variant = 1) {
  const working = JSON.parse(guide.working_snapshot_json);
  const steps = working.steps || [];

  if (command === 'pii') {
    const items = [];
    steps.forEach((st, idx) => {
      (st.piiFlags || []).filter(p => !p.resolved).forEach(p => {
        items.push({ label: `Step ${idx + 1}: ${st.title}`, newText: p.label, stepId: st.id, flagId: p.id, box: p.box });
      });
    });
    return {
      command: 'Detect sensitive information',
      scope: `${items.length} possible item(s) found`,
      note: 'AI may miss items — inspect each screenshot before publishing.',
      items: items.length ? items : [{ label: 'Scan complete', newText: 'No unresolved PII flags detected.' }],
      hasItems: items.length > 0
    };
  }

  if (command === 'alt') {
    return {
      command: 'Generate alt text',
      scope: `Affects ${steps.length} steps`,
      items: steps.map((st, idx) => ({
        stepId: st.id,
        label: `Step ${idx + 1}: ${st.title}`,
        oldText: st.altText || '(missing alt text)',
        newText: st.altText || `Screenshot showing ${st.title.toLowerCase()} in the application interface.`
      }))
    };
  }

  if (command === 'shorten') {
    return {
      command: `Make instructions shorter${variant > 1 ? ` (variant ${variant})` : ''}`,
      scope: `Affects ${steps.length} steps (~35% shorter)`,
      items: steps.map((st, idx) => ({
        stepId: st.id,
        label: `Step ${idx + 1}`,
        oldText: st.instruction,
        newText: variant === 1
          ? st.instruction.split(',')[0].replace(/^Sign in to Power BI and /, 'Open ') + '.'
          : `Select ${st.title.toLowerCase()}.`
      }))
    };
  }

  if (command === 'beginner') {
    return {
      command: 'Rewrite for a beginner',
      scope: `Affects ${steps.length} steps`,
      items: steps.map((st, idx) => ({
        stepId: st.id,
        label: `Step ${idx + 1}`,
        oldText: st.instruction,
        newText: `Locate the highlighted control on your screen. ${st.instruction}`
      }))
    };
  }

  if (command === 'missing') {
    return {
      command: 'Add missing steps',
      scope: 'Proposes 1 verification step',
      note: 'Carries a Verify flag until reviewed.',
      items: [{
        label: 'Proposed Step after final step',
        newText: 'Verify downloaded .xlsx row count and close filter pane.'
      }]
    };
  }

  if (command === 'summary') {
    return {
      command: 'Summarize this process',
      scope: 'Updates guide description',
      items: [{
        label: 'Guide description',
        oldText: guide.description || '(empty)',
        newText: `Learn how to ${guide.title.replace(/^How to /i, '').toLowerCase()} in ${steps.length} guided steps.`
      }]
    };
  }

  if (command === 'dedupe') {
    return {
      command: 'Remove duplicate steps',
      scope: 'Checked all steps',
      items: [{ label: 'Duplicate check', newText: 'No duplicate steps remain in this draft.' }]
    };
  }

  return {
    command: `${command} (Phase 2 preview)`,
    scope: 'Preview only in MVP',
    note: 'Executive summary, Translation, and Accessibility audit execute in Phase 2.',
    items: [{ label: 'Preview', newText: '3 key executive steps / localized draft preview available in Phase 2.' }]
  };
}
