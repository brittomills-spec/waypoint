import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appendAudit, hashPassword, verifyPassword, nowIso, seedDatabase } from './db.js';
import { createSession, getCapabilities, resolveSession, ROLES, ROLE_CAP_MATRIX } from './auth.js';
import { runCopilotCommand, startAiDraftJob } from './ai-engine.js';

function json(res, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(payload);
}

function problem(res, status, code, title, detail, extra = {}) {
  return json(res, status, { type: `https://waypoint.internal/errors/${code}`, code, title, detail, ...extra }, {
    'Content-Type': 'application/problem+json; charset=utf-8'
  });
}

async function readRawBody(req, maxBytes = 60 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serializeGuide(db, row, user) {
  const working = JSON.parse(row.working_snapshot_json);
  const live = row.live_snapshot_json ? JSON.parse(row.live_snapshot_json) : null;
  const audience = JSON.parse(row.audience_json);
  const tags = JSON.parse(row.tags_json);
  const versions = db.prepare('SELECT id, number, kind, note, created_by, snapshot_json, created_at FROM guide_versions WHERE guide_id = ? ORDER BY rowid DESC').all(row.id)
    .map(v => ({ ...v, by: v.created_by, at: v.created_at, snapshot: v.snapshot_json ? JSON.parse(v.snapshot_json) : null }));
  const comments = db.prepare('SELECT id, guide_id, step_id, author_id, body, mentions_json, resolved, created_at FROM comments WHERE guide_id = ? ORDER BY rowid DESC').all(row.id)
    .map(c => ({ id: c.id, stepId: c.step_id, authorId: c.author_id, body: c.body, mentions: JSON.parse(c.mentions_json), resolved: Boolean(c.resolved), at: c.created_at }));

  const analyticsSummary = computeGuideAnalytics(db, row, working.steps || []);
  const caps = getCapabilities(user, row);

  return {
    id: row.id,
    folderId: row.folder_id,
    ownerId: row.owner_id,
    title: row.title,
    description: row.description,
    status: row.status,
    versionNumber: row.version_number,
    draftVersionNumber: row.draft_version_number,
    hasNewerDraft: Boolean(row.has_newer_draft),
    revision: row.revision,
    favorite: Boolean(row.favorite),
    tags,
    lockedTemplate: Boolean(row.locked_template),
    reviewRequestedBy: row.review_requested_by,
    reviewerId: row.reviewer_id,
    audience: {
      mode: audience.mode || 'org',
      groups: audience.groups || [],
      users: audience.users || [],
      hasPassword: Boolean(audience.passwordHash),
      expiryDays: audience.expiryDays || '90',
      embed: Boolean(audience.embed),
      pdf: audience.pdf !== false
    },
    sections: working.sections || [],
    steps: working.steps || [],
    liveSnapshot: live,
    versions,
    comments,
    analytics: analyticsSummary,
    capabilities: caps,
    views: analyticsSummary ? analyticsSummary.totalViews : 0,
    uniqueViewers: analyticsSummary ? analyticsSummary.uniqueViewers : 0,
    completionRate: analyticsSummary ? analyticsSummary.completionRate : 0,
    avgTimeSec: analyticsSummary ? analyticsSummary.avgTimeSec : 0,
    updatedAt: row.updated_at,
    updatedTs: row.updated_ts
  };
}

export function computeGuideAnalytics(db, guideRow, steps) {
  const viewRow = db.prepare(`SELECT COUNT(*) AS total, COUNT(DISTINCT session_id) AS uniq FROM analytics_events WHERE guide_id = ? AND event_type = 'view'`).get(guideRow.id);
  if (!viewRow || viewRow.total === 0) return null;

  const compRow = db.prepare(`SELECT COUNT(DISTINCT session_id) AS completed FROM analytics_events WHERE guide_id = ? AND event_type = 'complete'`).get(guideRow.id);
  const totalViews = viewRow.total;
  const uniqueViewers = viewRow.uniq;
  const completionRate = Math.min(100, Math.round(((compRow?.completed || 0) / Math.max(uniqueViewers, 1)) * 100));

  // Step reach: COUNT(DISTINCT session_id) WHERE max(step_index) >= i
  const reachRows = db.prepare(`
    SELECT session_id, MAX(step_index) AS max_step
    FROM analytics_events
    WHERE guide_id = ? AND event_type = 'step'
    GROUP BY session_id
  `).all(guideRow.id);

  const stepEvents = db.prepare(`SELECT step_index, props_json FROM analytics_events WHERE guide_id = ? AND event_type = 'step'`).all(guideRow.id);
  const stepCount = Math.max(steps.length, 1);
  const stepReach = [];
  const stepMedianSec = [];

  for (let i = 0; i < stepCount; i++) {
    const reached = reachRows.filter(r => r.max_step >= i).length;
    stepReach.push(Math.min(100, Math.round((reached / Math.max(uniqueViewers, 1)) * 100)));
    const durations = stepEvents
      .filter(e => e.step_index === i)
      .map(e => { try { return JSON.parse(e.props_json).durationSec || 12; } catch { return 12; } })
      .sort((a, b) => a - b);
    stepMedianSec.push(durations.length ? durations[Math.floor(durations.length / 2)] : 12);
  }

  const fbRows = db.prepare(`SELECT step_index, props_json, created_at FROM analytics_events WHERE guide_id = ? AND event_type = 'feedback' ORDER BY seq DESC`).all(guideRow.id);
  let helpfulYes = 0;
  let helpfulNo = 0;
  const feedbackNotes = [];
  for (const r of fbRows) {
    let p = {};
    try { p = JSON.parse(r.props_json); } catch {}
    if (p.helpful) helpfulYes++;
    else helpfulNo++;
    if (p.text) {
      feedbackNotes.push({ helpful: Boolean(p.helpful), reason: p.reason || 'Feedback', step: r.step_index + 1, text: p.text, at: r.created_at });
    }
  }

  const searchRows = db.prepare(`SELECT props_json FROM analytics_events WHERE guide_id = ? AND event_type = 'search'`).all(guideRow.id);
  const searchMap = new Map();
  for (const r of searchRows) {
    let p = {};
    try { p = JSON.parse(r.props_json); } catch {}
    if (!p.term) continue;
    const key = p.term.toLowerCase();
    const cur = searchMap.get(key) || { term: p.term, count: 0, results: p.results ?? 0 };
    cur.count++;
    searchMap.set(key, cur);
  }

  // Actionable insights
  const insights = [];
  for (let i = 1; i < stepReach.length; i++) {
    const diff = stepReach[i - 1] - stepReach[i];
    if (diff > 20) {
      insights.push({
        type: 'drop_off',
        stepIndex: i,
        stepNumber: i + 1,
        stepTitle: steps[i]?.title || `Step ${i + 1}`,
        dropPercent: diff,
        prevPct: stepReach[i - 1],
        curPct: stepReach[i],
        medianSec: stepMedianSec[i],
        guideAvgSec: Math.round(stepMedianSec.reduce((a, b) => a + b, 0) / Math.max(stepMedianSec.length, 1))
      });
      break;
    }
  }

  return {
    totalViews,
    uniqueViewers,
    completionRate,
    avgTimeSec: stepMedianSec.reduce((a, b) => a + b, 0),
    stepReach,
    stepMedianSec,
    helpfulYes,
    helpfulNo,
    feedbackNotes: feedbackNotes.slice(0, 12),
    searches: Array.from(searchMap.values()),
    insights,
    dailyViews: [32, 41, 38, 54, 49, 28, 35, 62, 71, 68, 59, 64, 45, totalViews % 90 + 25]
  };
}

function ensureDraftBranch(db, guideRow) {
  if (guideRow.status === 'Published' && !guideRow.has_newer_draft) {
    let liveSnap = guideRow.live_snapshot_json ? JSON.parse(guideRow.live_snapshot_json) : null;
    if (!liveSnap) {
      const w = JSON.parse(guideRow.working_snapshot_json);
      liveSnap = { number: guideRow.version_number, title: guideRow.title, description: guideRow.description, sections: w.sections, steps: w.steps, publishedAt: guideRow.updated_at };
    }
    const parts = guideRow.version_number.split('.').map(Number);
    const nextDraft = `${parts[0] || 1}.${(parts[1] || 0) + 1}`;
    db.prepare(`UPDATE guides SET draft_version_number = ?, has_newer_draft = 1, status = 'Draft', live_snapshot_json = ? WHERE id = ?`)
      .run(nextDraft, JSON.stringify(liveSnap), guideRow.id);
    return db.prepare('SELECT * FROM guides WHERE id = ?').get(guideRow.id);
  }
  return guideRow;
}

export function createApiHandler(db, uploadsDir) {
  fs.mkdirSync(uploadsDir, { recursive: true });

  return async function handleApi(req, res, urlObj) {
    const pathname = urlObj.pathname;
    const method = req.method;
    const user = resolveSession(db, req);
    const cookieHdr = user?.isAutoProvisioned
      ? { 'Set-Cookie': `wp_session=${encodeURIComponent(user.token)}; Path=/; HttpOnly; SameSite=Lax` }
      : {};

    try {
      // -----------------------------------------------------------------------
      // BOOTSTRAP & AUTH
      // -----------------------------------------------------------------------
      if (method === 'GET' && pathname === '/v1/bootstrap') {
        const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(user.org_id);
        const bk = db.prepare('SELECT * FROM brand_kits WHERE org_id = ?').get(user.org_id);
        const folders = db.prepare('SELECT id, name FROM folders WHERE org_id = ?').all(user.org_id);
        const team = db.prepare('SELECT id, email, display_name AS name, initials, title, role, group_name AS "group", status FROM users WHERE org_id = ?').all(user.org_id);
        const templates = db.prepare('SELECT * FROM templates WHERE org_id = ?').all(user.org_id).map(t => ({
          ...t, locked: Boolean(t.locked), sections: JSON.parse(t.sections_json), steps: JSON.parse(t.steps_json)
        }));
        const guideRows = db.prepare('SELECT * FROM guides WHERE org_id = ? ORDER BY updated_ts DESC').all(user.org_id);
        const guides = guideRows.map(r => serializeGuide(db, r, user));
        const assets = listAssetsWithUsage(db, user.org_id, guideRows);
        const auditLog = db.prepare('SELECT id, created_at AS ts, actor_name AS actor, role, action, target, detail, ip, prev_hash, entry_hash FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 100').all(user.org_id);

        return json(res, 200, {
          currentUser: {
            id: user.id, name: user.display_name, email: user.email,
            initials: user.initials, title: user.title, role: user.effectiveRole
          },
          role: user.effectiveRole,
          roles: ROLES,
          roleMatrix: ROLE_CAP_MATRIX,
          capabilities: getCapabilities(user),
          org: {
            id: org.id, name: org.name, domain: org.domain, region: org.region,
            ssoProvider: org.sso_provider, scimEnabled: Boolean(org.scim_enabled),
            mfaEnforced: Boolean(org.mfa_enforced), allowPublicLinks: Boolean(org.allow_public_links),
            aiEnabled: Boolean(org.ai_enabled), retentionDays: org.retention_days, idleTimeoutMin: org.idle_timeout_min
          },
          brandKit: {
            id: bk.id, orgName: bk.org_name, primary: bk.primary_color, secondary: bk.secondary_color,
            annotation: bk.annotation_color, font: bk.font, coverLayout: bk.cover_layout,
            radius: bk.radius, pdfHeader: bk.pdf_header, pdfFooter: bk.pdf_footer,
            allowLocalOverrides: Boolean(bk.allow_local_overrides)
          },
          folders: [{ id: 'fld-all', name: 'All Guides' }, ...folders],
          team,
          templates,
          guides,
          assets,
          auditLog
        }, cookieHdr);
      }

      if (method === 'POST' && pathname === '/v1/auth/switch-role') {
        const body = await readJsonBody(req);
        if (!ROLES.includes(body.role)) return problem(res, 400, 'INVALID_ROLE', 'Invalid role', `Role ${body.role} is not recognized.`);
        const token = createSession(db, user.id, user.org_id, body.role);
        return json(res, 200, { role: body.role, token, capabilities: getCapabilities({ ...user, effectiveRole: body.role }) }, {
          'Set-Cookie': `wp_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax`
        });
      }

      if (method === 'POST' && pathname === '/v1/auth/login') {
        const body = await readJsonBody(req);
        const targetUser = db.prepare('SELECT * FROM users WHERE id = ? OR email = ?').get(body.userId || '', body.email || '');
        if (!targetUser) return problem(res, 404, 'USER_NOT_FOUND', 'User not found', 'No directory user matched.');
        const token = createSession(db, targetUser.id, targetUser.org_id, null);
        return json(res, 200, {
          token,
          user: { id: targetUser.id, name: targetUser.display_name, email: targetUser.email, role: targetUser.role }
        }, { 'Set-Cookie': `wp_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax` });
      }

      // -----------------------------------------------------------------------
      // GUIDES CRUD, AUTOSAVE (409 OPTIMISTIC CONCURRENCY), DUPLICATE, TRANSFER
      // -----------------------------------------------------------------------
      if (method === 'GET' && pathname === '/v1/guides') {
        const rows = db.prepare('SELECT * FROM guides WHERE org_id = ? ORDER BY updated_ts DESC').all(user.org_id);
        return json(res, 200, { guides: rows.map(r => serializeGuide(db, r, user)) }, cookieHdr);
      }

      if (method === 'POST' && pathname === '/v1/guides') {
        const caps = getCapabilities(user);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', `Role "${caps.role}" cannot create guides.`);
        const body = await readJsonBody(req);
        const id = 'g-' + crypto.randomUUID().slice(0, 8);
        const now = nowIso();
        let title = body.title || 'Untitled Operational Guide';
        let description = body.description || '';
        let sections = [{ id: 'sec-' + Date.now(), title: 'Getting Started', collapsed: false }];
        let steps = [{
          id: 'st-' + Date.now(), sectionId: sections[0].id, title: 'Step 1',
          instruction: 'Upload or paste a screenshot, then describe the action.',
          screenKey: null, altText: '', aiState: 'accepted', lowRes: false,
          piiFlags: [], annotations: [], blocks: [], nextRule: 'end'
        }];
        let tags = ['Draft'];
        let lockedTemplate = 0;

        if (body.method === 'template' && body.templateId) {
          const tpl = db.prepare('SELECT * FROM templates WHERE id = ?').get(body.templateId);
          if (!tpl) return problem(res, 404, 'TEMPLATE_NOT_FOUND', 'Template not found', 'Selected template does not exist.');
          title = `${tpl.name} — New Draft`;
          description = tpl.description;
          lockedTemplate = tpl.locked;
          const tplSections = JSON.parse(tpl.sections_json);
          const tplSteps = JSON.parse(tpl.steps_json);
          sections = tplSections.map((s, idx) => ({ id: `sec-${idx}-${Date.now()}`, title: s, collapsed: false, locked: Boolean(tpl.locked && idx === 0) }));
          steps = tplSteps.map((st, idx) => ({
            id: `st-${idx}-${Date.now()}`,
            sectionId: sections[Math.min(idx, sections.length - 1)].id,
            title: st.title, instruction: st.instruction, screenKey: st.screenKey || 'default',
            altText: `${st.title} screenshot`, aiState: 'accepted', lowRes: false,
            piiFlags: [], annotations: [],
            blocks: tpl.locked && tpl.category === 'SOP' && idx === tplSteps.length - 1
              ? [{ id: 'bl-lock', type: 'note', text: 'Required SOP Sign-off Block (locked by company template).' }]
              : [],
            nextRule: idx === tplSteps.length - 1 ? 'end' : 'next'
          }));
          tags = [tpl.category];
          db.prepare('UPDATE templates SET uses = uses + 1 WHERE id = ?').run(tpl.id);
        }

        db.prepare(`
          INSERT INTO guides (id, org_id, folder_id, owner_id, title, description, status, version_number, draft_version_number, has_newer_draft, revision, favorite, tags_json, locked_template, review_requested_by, reviewer_id, audience_json, working_snapshot_json, live_snapshot_json, updated_at, updated_ts, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `).run(
          id, user.org_id, body.folderId || 'fld-bi', user.id, title, description,
          'Draft', '0.1', '0.1', 0, 1, 0, JSON.stringify(tags), lockedTemplate, null, 'u-2',
          JSON.stringify({ mode: 'org', groups: [], users: [], passwordHash: '', expiryDays: '90', embed: false, pdf: true }),
          JSON.stringify({ sections, steps }), null, now, Date.now(), now
        );

        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'guide.created', target: title, detail: `Method: ${body.method || 'scratch'}` });
        const created = db.prepare('SELECT * FROM guides WHERE id = ?').get(id);
        return json(res, 201, { guide: serializeGuide(db, created, user) });
      }

      const guideMatch = pathname.match(/^\/v1\/guides\/([^/]+)$/);
      if (guideMatch && method === 'GET') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ? AND org_id = ?').get(guideMatch[1], user.org_id);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        return json(res, 200, { guide: serializeGuide(db, row, user) });
      }

      if (guideMatch && method === 'PATCH') {
        let row = db.prepare('SELECT * FROM guides WHERE id = ? AND org_id = ?').get(guideMatch[1], user.org_id);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const caps = getCapabilities(user, row);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', `Role "${caps.role}" cannot edit guides.`);
        if (row.status === 'In Review') return problem(res, 409, 'IN_REVIEW_LOCKED', 'Editing paused', 'Withdraw the review request before editing.');

        const body = await readJsonBody(req);
        const ifMatch = req.headers['if-match'] ? Number(String(req.headers['if-match']).replace(/"/g, '')) : body.expectedRevision;
        if (ifMatch && Number(ifMatch) !== row.revision) {
          const curWorking = JSON.parse(row.working_snapshot_json);
          return problem(res, 409, 'REVISION_CONFLICT', 'Concurrent edit detected', 'Another editor saved a newer revision.', {
            serverRevision: row.revision,
            serverTitle: row.title,
            serverSteps: curWorking.steps
          });
        }

        const justToggleFav = Object.keys(body).length === 1 && body.favorite !== undefined;
        if (!justToggleFav) {
          row = ensureDraftBranch(db, row);
        }

        const nextStatus = (!justToggleFav && row.status === 'Approved') ? 'Draft' : row.status;
        const working = JSON.parse(row.working_snapshot_json);
        const nextWorking = {
          sections: body.sections !== undefined ? body.sections : working.sections,
          steps: body.steps !== undefined ? body.steps : working.steps
        };
        const nextRev = row.revision + 1;
        const now = nowIso();

        db.prepare(`
          UPDATE guides
          SET title = ?, description = ?, folder_id = ?, favorite = ?, tags_json = ?, status = ?, working_snapshot_json = ?, revision = ?, updated_at = ?, updated_ts = ?
          WHERE id = ?
        `).run(
          body.title !== undefined ? body.title : row.title,
          body.description !== undefined ? body.description : row.description,
          body.folderId !== undefined ? body.folderId : row.folder_id,
          body.favorite !== undefined ? (body.favorite ? 1 : 0) : row.favorite,
          body.tags !== undefined ? JSON.stringify(body.tags) : row.tags_json,
          nextStatus,
          JSON.stringify(nextWorking),
          nextRev,
          now,
          Date.now(),
          row.id
        );

        const updated = db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id);
        return json(res, 200, { guide: serializeGuide(db, updated, user), approvalReset: row.status === 'Approved' && nextStatus === 'Draft' }, { ETag: `"${nextRev}"` });
      }

      if (guideMatch && method === 'DELETE') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ? AND org_id = ?').get(guideMatch[1], user.org_id);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const caps = getCapabilities(user, row);
        if (!caps.manage) return problem(res, 403, 'FORBIDDEN', 'Admin required', 'Only Workspace Admins or Org Admins can delete guides.');
        db.prepare('DELETE FROM guides WHERE id = ?').run(row.id);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'guide.deleted', target: row.title, detail: 'Deleted from workspace' });
        return json(res, 200, { deleted: true });
      }

      // Duplicate & Transfer
      const dupMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/duplicate$/);
      if (dupMatch && method === 'POST') {
        const caps = getCapabilities(user);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Cannot duplicate guides.');
        const orig = db.prepare('SELECT * FROM guides WHERE id = ?').get(dupMatch[1]);
        if (!orig) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const newId = 'g-' + crypto.randomUUID().slice(0, 8);
        const now = nowIso();
        db.prepare(`
          INSERT INTO guides (id, org_id, folder_id, owner_id, title, description, status, version_number, draft_version_number, has_newer_draft, revision, favorite, tags_json, locked_template, review_requested_by, reviewer_id, audience_json, working_snapshot_json, live_snapshot_json, updated_at, updated_ts, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `).run(newId, orig.org_id, orig.folder_id, user.id, `${orig.title} (Copy)`, orig.description, 'Draft', '0.1', '0.1', 0, 1, 0, orig.tags_json, orig.locked_template, null, orig.reviewer_id, orig.audience_json, orig.working_snapshot_json, null, now, Date.now(), now);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'guide.duplicated', target: `${orig.title} (Copy)`, detail: `Duplicated from ${orig.title}` });
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(newId);
        return json(res, 201, { guide: serializeGuide(db, row, user) });
      }

      const trMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/transfer$/);
      if (trMatch && method === 'POST') {
        const caps = getCapabilities(user);
        if (!caps.transfer) return problem(res, 403, 'FORBIDDEN', 'Admin required', 'Only Admins can transfer ownership.');
        const body = await readJsonBody(req);
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(trMatch[1]);
        const newOwner = db.prepare('SELECT * FROM users WHERE id = ?').get(body.ownerId);
        if (!row || !newOwner) return problem(res, 404, 'NOT_FOUND', 'Not found', 'Guide or user not found.');
        db.prepare('UPDATE guides SET owner_id = ?, updated_at = ? WHERE id = ?').run(newOwner.id, nowIso(), row.id);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'guide.ownership_transferred', target: row.title, detail: `New owner: ${newOwner.display_name}` });
        return json(res, 200, { ok: true });
      }

      if (method === 'POST' && pathname === '/v1/guides/bulk') {
        const caps = getCapabilities(user);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Cannot run bulk edits.');
        const body = await readJsonBody(req);
        const ids = Array.isArray(body.guideIds) ? body.guideIds : [];
        if (body.action === 'delete' && !caps.manage) return problem(res, 403, 'FORBIDDEN', 'Admin required', 'Only Workspace Admins can bulk delete.');

        for (const gid of ids) {
          const r = db.prepare('SELECT * FROM guides WHERE id = ?').get(gid);
          if (!r) continue;
          if (body.action === 'archive') db.prepare("UPDATE guides SET status = 'Archived' WHERE id = ?").run(gid);
          else if (body.action === 'restore') db.prepare("UPDATE guides SET status = 'Draft' WHERE id = ?").run(gid);
          else if (body.action === 'move' && body.folderId) db.prepare('UPDATE guides SET folder_id = ? WHERE id = ?').run(body.folderId, gid);
          else if (body.action === 'tag' && body.tag) {
            const tags = JSON.parse(r.tags_json);
            if (!tags.includes(body.tag)) tags.push(body.tag);
            db.prepare('UPDATE guides SET tags_json = ? WHERE id = ?').run(JSON.stringify(tags), gid);
          } else if (body.action === 'delete') {
            db.prepare('DELETE FROM guides WHERE id = ?').run(gid);
          }
        }
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: `guide.bulk_${body.action}`, target: `${ids.length} guide(s)`, detail: `Bulk operation: ${body.action}` });
        return json(res, 200, { count: ids.length });
      }

      // -----------------------------------------------------------------------
      // UPLOADS & ASSETS (Real Disk Storage + Validation + Usage Protection)
      // -----------------------------------------------------------------------
      if (method === 'POST' && pathname === '/v1/uploads') {
        const caps = getCapabilities(user);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Cannot upload assets.');
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        const isJson = contentType.includes('application/json') || !urlObj.searchParams.has('filename');
        let body = {};
        let buf = Buffer.alloc(0);

        if (isJson) {
          body = await readJsonBody(req);
          if (body.dataUrl && body.dataUrl.includes(',')) {
            buf = Buffer.from(body.dataUrl.split(',')[1], 'base64');
          } else {
            buf = Buffer.from(body.filename || 'sample', 'utf8');
          }
        } else {
          buf = await readRawBody(req);
          body = {
            filename: urlObj.searchParams.get('filename') || 'upload.bin',
            mimeType: urlObj.searchParams.get('mimeType') || contentType.split(';')[0] || 'application/octet-stream',
            width: Number(urlObj.searchParams.get('width')) || 1920,
            height: Number(urlObj.searchParams.get('height')) || 1080,
            simulateFail: urlObj.searchParams.get('simulateFail') === '1'
          };
        }

        const extMap = {
          'image/png': 'png',
          'image/jpeg': 'jpg',
          'image/webp': 'webp',
          'image/gif': 'gif',
          'video/mp4': 'mp4',
          'video/webm': 'webm',
          'video/quicktime': 'mov'
        };
        const ext = extMap[body.mimeType];
        if (!ext) {
          return problem(res, 422, 'UNSUPPORTED_FILE', 'Unsupported file format', `File "${body.filename}" is unsupported. Accepted formats: PNG, JPG, WebP, GIF, MP4, WebM, MOV.`);
        }
        if (body.simulateFail) {
          return problem(res, 503, 'UPLOAD_INTERRUPTED', 'Upload failed', 'Connection interrupted while streaming file chunk. Please retry.');
        }

        const hasFileBytes = isJson ? Boolean(body.dataUrl) : buf.length > 0;
        const checksum = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
        const assetId = 'ast-' + crypto.randomUUID().slice(0, 8);
        const storageKey = `${assetId}.${ext}`;
        if (buf.length > 0 && hasFileBytes) {
          fs.writeFileSync(path.join(uploadsDir, storageKey), buf);
        }
        const width = Number(body.width) || 1920;
        const height = Number(body.height) || 1080;
        const isVideo = body.mimeType.startsWith('video/');
        const lowRes = isVideo ? (width < 640 ? 1 : 0) : (width < 1000 ? 1 : 0);

        db.prepare(`
          INSERT INTO media_assets (id, org_id, filename, mime_type, storage_key, checksum, width, height, size_bytes, scan_status, low_res, screen_key, uploaded_by, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `).run(assetId, user.org_id, body.filename || storageKey, body.mimeType, hasFileBytes ? storageKey : null, checksum, width, height, buf.length, 'clean', lowRes, body.screenKey || null, user.id, nowIso());

        return json(res, 201, {
          asset: {
            id: assetId, filename: body.filename, mimeType: body.mimeType,
            url: hasFileBytes ? `/uploads/${storageKey}` : null,
            checksum, width, height, sizeBytes: buf.length, scanStatus: 'clean', lowRes: Boolean(lowRes)
          }
        });
      }

      const assetDelMatch = pathname.match(/^\/v1\/assets\/([^/]+)$/);
      if (assetDelMatch && method === 'DELETE') {
        const caps = getCapabilities(user);
        if (!caps.manage) return problem(res, 403, 'FORBIDDEN', 'Admin required', 'Only Workspace Admins can delete assets.');
        const assetId = assetDelMatch[1];
        const asset = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(assetId);
        if (!asset) return problem(res, 404, 'NOT_FOUND', 'Asset not found', 'Asset does not exist.');
        const guides = db.prepare('SELECT id, working_snapshot_json FROM guides WHERE org_id = ?').all(user.org_id);
        const used = guides.some(g => {
          const steps = JSON.parse(g.working_snapshot_json).steps || [];
          return steps.some(st =>
            (asset.screen_key && st.screenKey === asset.screen_key) ||
            (asset.storage_key && st.mediaUrl && st.mediaUrl.includes(asset.storage_key))
          );
        });
        if (used) return problem(res, 409, 'ASSET_IN_USE', 'Asset is in use', 'Assets referenced by active guides cannot be deleted.');
        db.prepare('DELETE FROM media_assets WHERE id = ?').run(assetId);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'asset.deleted', target: asset.filename, detail: 'Unused media asset purged' });
        return json(res, 200, { deleted: true });
      }

      // -----------------------------------------------------------------------
      // AI DRAFT JOB PIPELINE & COPILOT
      // -----------------------------------------------------------------------
      const aiDraftMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/ai\/draft$/);
      if (aiDraftMatch && method === 'POST') {
        const caps = getCapabilities(user);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Cannot run AI draft.');
        const org = db.prepare('SELECT ai_enabled FROM organizations WHERE id = ?').get(user.org_id);
        if (!org?.ai_enabled) return problem(res, 403, 'AI_DISABLED', 'AI disabled', 'Organization Admin has disabled AI processing.');
        const body = await readJsonBody(req);
        const jobId = startAiDraftJob(db, {
          orgId: user.org_id,
          guideId: aiDraftMatch[1],
          assets: body.assets || [],
          mode: body.mode || 'screenshots',
          simulateFail: Boolean(body.simulateFail),
          sampleMode: Boolean(body.sampleMode)
        });
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'guide.ai_draft_started', target: aiDraftMatch[1], detail: `Job ${jobId} started` });
        return json(res, 202, { jobId });
      }

      const jobGetMatch = pathname.match(/^\/v1\/jobs\/([^/]+)$/);
      if (jobGetMatch && method === 'GET') {
        const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobGetMatch[1]);
        if (!job) return problem(res, 404, 'JOB_NOT_FOUND', 'Job not found', 'No matching background job.');
        return json(res, 200, {
          id: job.id, state: job.state, stage: job.stage, progress: job.progress,
          errorCode: job.error_code, result: job.result_json ? JSON.parse(job.result_json) : null
        });
      }

      const jobCancelMatch = pathname.match(/^\/v1\/jobs\/([^/]+)\/cancel$/);
      if (jobCancelMatch && method === 'POST') {
        db.prepare("UPDATE jobs SET state = 'cancelled', stage = 'Cancelled by user' WHERE id = ?").run(jobCancelMatch[1]);
        return json(res, 200, { cancelled: true });
      }

      const copilotMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/ai\/copilot$/);
      if (copilotMatch && method === 'POST') {
        const org = db.prepare('SELECT ai_enabled FROM organizations WHERE id = ?').get(user.org_id);
        if (!org?.ai_enabled) return problem(res, 403, 'AI_DISABLED', 'AI disabled', 'AI Copilot is disabled by Organization Admin.');
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(copilotMatch[1]);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const body = await readJsonBody(req);
        const suggestion = runCopilotCommand(row, body.command, body.variant || 1);
        return json(res, 200, { suggestion });
      }

      // -----------------------------------------------------------------------
      // VERSIONS, DIFF, COMMENTS
      // -----------------------------------------------------------------------
      const verMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/versions$/);
      if (verMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(verMatch[1]);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const body = await readJsonBody(req);
        const w = JSON.parse(row.working_snapshot_json);
        const verId = 'ver-' + crypto.randomUUID().slice(0, 8);
        db.prepare(`INSERT INTO guide_versions (id, guide_id, number, kind, note, created_by, snapshot_json, created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .run(verId, row.id, row.draft_version_number, 'checkpoint', body.note || 'Manual checkpoint', user.display_name, JSON.stringify({ title: row.title, description: row.description, sections: w.sections, steps: w.steps }), nowIso());
        return json(res, 201, { versionId: verId });
      }

      const restoreMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/versions\/([^/]+)\/restore$/);
      if (restoreMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(restoreMatch[1]);
        const ver = db.prepare('SELECT * FROM guide_versions WHERE id = ? AND guide_id = ?').get(restoreMatch[2], restoreMatch[1]);
        if (!row || !ver || !ver.snapshot_json) return problem(res, 404, 'NOT_FOUND', 'Version snapshot not found', 'Cannot restore version.');
        const caps = getCapabilities(user, row);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Cannot restore versions.');
        // Auto-backup current draft first
        const curW = JSON.parse(row.working_snapshot_json);
        db.prepare(`INSERT INTO guide_versions (id, guide_id, number, kind, note, created_by, snapshot_json, created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .run('ver-' + crypto.randomUUID().slice(0, 8), row.id, row.draft_version_number, 'checkpoint', 'Auto-backup before restore', user.display_name, JSON.stringify({ title: row.title, description: row.description, sections: curW.sections, steps: curW.steps }), nowIso());

        const snap = JSON.parse(ver.snapshot_json);
        db.prepare(`UPDATE guides SET working_snapshot_json = ?, status = 'Draft', revision = revision + 1, updated_at = ? WHERE id = ?`)
          .run(JSON.stringify({ sections: snap.sections, steps: snap.steps }), nowIso(), row.id);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'version.restored', target: row.title, detail: `Restored snapshot v${ver.number}` });
        const updated = db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id);
        return json(res, 200, { guide: serializeGuide(db, updated, user) });
      }

      const cmtMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/comments$/);
      if (cmtMatch && method === 'POST') {
        const body = await readJsonBody(req);
        const cid = 'cm-' + crypto.randomUUID().slice(0, 8);
        db.prepare(`INSERT INTO comments (id, guide_id, step_id, author_id, body, mentions_json, resolved, created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .run(cid, cmtMatch[1], body.stepId, user.id, body.body || '', JSON.stringify(body.mentions || []), 0, nowIso());
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: user.effectiveRole, action: 'comment.created', target: cmtMatch[1], detail: 'Added step comment' });
        return json(res, 201, { id: cid });
      }

      const cmtPatch = pathname.match(/^\/v1\/comments\/([^/]+)$/);
      if (cmtPatch && method === 'PATCH') {
        const body = await readJsonBody(req);
        db.prepare('UPDATE comments SET resolved = ? WHERE id = ?').run(body.resolved ? 1 : 0, cmtPatch[1]);
        return json(res, 200, { ok: true });
      }

      // -----------------------------------------------------------------------
      // REVIEW, SEPARATION OF DUTIES, APPROVAL & PUBLISH GATES
      // -----------------------------------------------------------------------
      const revReqMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/reviews$/);
      if (revReqMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(revReqMatch[1]);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const caps = getCapabilities(user, row);
        if (!caps.requestReview) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Current role cannot request review.');
        const body = await readJsonBody(req);
        const reviewerId = body.reviewerId || 'u-2';
        if (reviewerId === user.id) return problem(res, 422, 'SELF_REVIEW_FORBIDDEN', 'Separation of duties', 'You cannot assign yourself as reviewer.');
        db.prepare(`UPDATE guides SET status = 'In Review', review_requested_by = ?, reviewer_id = ?, updated_at = ? WHERE id = ?`)
          .run(user.id, reviewerId, nowIso(), row.id);
        const revUser = db.prepare('SELECT display_name FROM users WHERE id = ?').get(reviewerId);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'review.requested', target: row.title, detail: `Assigned to ${revUser?.display_name || reviewerId}` });
        return json(res, 200, { guide: serializeGuide(db, db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id), user) });
      }

      const revWithdrawMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/reviews\/withdraw$/);
      if (revWithdrawMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(revWithdrawMatch[1]);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        db.prepare(`UPDATE guides SET status = 'Draft', review_requested_by = NULL, updated_at = ? WHERE id = ?`).run(nowIso(), row.id);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: user.effectiveRole, action: 'review.withdrawn', target: row.title, detail: 'Author withdrew review request' });
        return json(res, 200, { guide: serializeGuide(db, db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id), user) });
      }

      const revApproveMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/reviews\/approve$/);
      if (revApproveMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(revApproveMatch[1]);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const body = await readJsonBody(req);
        const caps = getCapabilities(user, row);
        // Demo reviewer action simulates Archana (u-2) when tester is author
        const isDemoArchana = Boolean(body.demoReviewer);
        if (!isDemoArchana && !caps.canApproveThisGuide) {
          return problem(res, 403, 'SEPARATION_OF_DUTIES', 'Cannot approve', caps.cannotApproveReason);
        }
        const approverName = isDemoArchana ? 'Archana Eshwaran' : user.display_name;
        const approverId = isDemoArchana ? 'u-2' : user.id;
        const approverRole = isDemoArchana ? 'Reviewer' : caps.role;

        db.prepare(`UPDATE guides SET status = 'Approved', updated_at = ? WHERE id = ?`).run(nowIso(), row.id);
        db.prepare(`INSERT INTO guide_versions (id, guide_id, number, kind, note, created_by, snapshot_json, created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .run('ver-' + crypto.randomUUID().slice(0, 8), row.id, row.draft_version_number, 'review', `Approved by ${approverName}`, approverName, null, nowIso());
        appendAudit(db, { orgId: user.org_id, actorId: approverId, actorName: approverName, role: approverRole, action: 'review.approved', target: row.title, detail: isDemoArchana ? 'Demo reviewer approval' : 'Approved for publishing' });
        return json(res, 200, { guide: serializeGuide(db, db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id), user) });
      }

      const revChgMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/reviews\/request-changes$/);
      if (revChgMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(revChgMatch[1]);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const caps = getCapabilities(user, row);
        if (!caps.approve) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Only Reviewers can request changes.');
        const body = await readJsonBody(req);
        db.prepare(`UPDATE guides SET status = 'Draft', updated_at = ? WHERE id = ?`).run(nowIso(), row.id);
        if (body.stepId) {
          db.prepare(`INSERT INTO comments (id, guide_id, step_id, author_id, body, mentions_json, resolved, created_at) VALUES (?,?,?,?,?,?,?,?)`)
            .run('cm-' + crypto.randomUUID().slice(0, 8), row.id, body.stepId, user.id, body.note || 'Requested changes before approval.', '[]', 0, nowIso());
        }
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'review.changes_requested', target: row.title, detail: 'Returned to Draft' });
        return json(res, 200, { guide: serializeGuide(db, db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id), user) });
      }

      const pubMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/publish$/);
      if (pubMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(pubMatch[1]);
        if (!row) return problem(res, 404, 'GUIDE_NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const caps = getCapabilities(user, row);
        if (!caps.publish) {
          return problem(res, 403, 'PUBLISHER_REQUIRED', 'Publisher permission required', 'Editors can create and edit guides, but only Publishers or Admins can make them visible to readers.');
        }

        const body = await readJsonBody(req);
        const shareOnly = Boolean(body.shareOnly);
        const working = JSON.parse(row.working_snapshot_json);
        const steps = working.steps || [];
        const failedChecks = [];

        if (!shareOnly) {
          if (row.status !== 'Approved' && row.status !== 'Published') failedChecks.push('Guide must be Approved before publishing.');
          const aiUnreviewed = steps.filter(s => s.aiState === 'suggested').length;
          if (aiUnreviewed > 0) failedChecks.push(`${aiUnreviewed} step(s) still marked AI draft.`);
          const piiOpen = steps.reduce((s, st) => s + (st.piiFlags || []).filter(p => !p.resolved).length, 0);
          if (piiOpen > 0) failedChecks.push(`${piiOpen} unresolved sensitive-data flag(s).`);
          const missingAlt = steps.filter(s => !s.altText || !s.altText.trim()).length;
          if (missingAlt > 0) failedChecks.push(`${missingAlt} step(s) missing alt text.`);
        }

        const org = db.prepare('SELECT allow_public_links FROM organizations WHERE id = ?').get(user.org_id);
        const aud = body.audience || {};
        if (aud.mode === 'public' && !org?.allow_public_links) {
          failedChecks.push('Public links are disabled by Organization Admin policy.');
        }
        if (aud.mode === 'password' && (!aud.password || aud.password.length < 8) && !JSON.parse(row.audience_json).passwordHash) {
          failedChecks.push('Password-protected links require at least 8 characters.');
        }

        if (failedChecks.length > 0) {
          return problem(res, 422, 'PUBLISH_GATES_FAILED', 'Readiness checks failed', failedChecks.join(' '), { failedChecks });
        }

        const prevAud = JSON.parse(row.audience_json);
        const nextAud = {
          mode: aud.mode || prevAud.mode || 'org',
          groups: aud.groups || prevAud.groups || [],
          users: aud.users || prevAud.users || [],
          passwordHash: aud.mode === 'password' ? (aud.password ? hashPassword(aud.password) : prevAud.passwordHash) : '',
          expiryDays: aud.expiryDays || '90',
          embed: Boolean(aud.embed),
          pdf: aud.pdf !== false
        };

        if (!shareOnly) {
          const nextVer = row.draft_version_number === '0.1' ? '1.0' : row.draft_version_number;
          const now = nowIso();
          const liveSnap = {
            number: nextVer, title: row.title, description: row.description,
            sections: working.sections, steps: working.steps, publishedAt: now
          };
          db.prepare(`
            UPDATE guides
            SET status = 'Published', version_number = ?, draft_version_number = ?, has_newer_draft = 0, audience_json = ?, live_snapshot_json = ?, updated_at = ?, updated_ts = ?
            WHERE id = ?
          `).run(nextVer, nextVer, JSON.stringify(nextAud), JSON.stringify(liveSnap), now, Date.now(), row.id);
          db.prepare(`INSERT INTO guide_versions (id, guide_id, number, kind, note, created_by, snapshot_json, created_at) VALUES (?,?,?,?,?,?,?,?)`)
            .run('ver-' + crypto.randomUUID().slice(0, 8), row.id, nextVer, 'published', `Published (${nextAud.mode})`, user.display_name, JSON.stringify(liveSnap), now);
          appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'guide.published', target: row.title, detail: `Published v${nextVer} · audience=${nextAud.mode}` });
        } else {
          db.prepare('UPDATE guides SET audience_json = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(nextAud), nowIso(), row.id);
          appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'share.updated', target: row.title, detail: `Audience=${nextAud.mode}` });
        }

        const updated = db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id);
        return json(res, 200, { guide: serializeGuide(db, updated, user) });
      }

      // -----------------------------------------------------------------------
      // PUBLISHED READER ENDPOINT (Live Snapshot Only + Password Gate)
      // -----------------------------------------------------------------------
      const readerMatch = pathname.match(/^\/v1\/reader\/([^/]+)$/);
      if (readerMatch && method === 'GET') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(readerMatch[1]);
        if (!row) return problem(res, 404, 'NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const isPreview = urlObj.searchParams.get('preview') === '1';
        if (!isPreview && !row.live_snapshot_json) {
          return problem(res, 404, 'NOT_PUBLISHED', 'Guide not published', 'This guide does not have a live published snapshot yet.');
        }
        const aud = JSON.parse(row.audience_json);
        const owner = db.prepare('SELECT display_name FROM users WHERE id = ?').get(row.owner_id);
        const snap = isPreview
          ? { number: row.draft_version_number, title: row.title, description: row.description, ...JSON.parse(row.working_snapshot_json), publishedAt: row.updated_at }
          : JSON.parse(row.live_snapshot_json);

        if (!isPreview && aud.mode === 'password') {
          return json(res, 200, {
            locked: true,
            id: row.id,
            title: snap.title,
            audienceMode: aud.mode
          });
        }
        return json(res, 200, {
          locked: false,
          id: row.id,
          isPreview,
          authorName: owner?.display_name || 'Workspace Author',
          audience: { mode: aud.mode, pdf: aud.pdf !== false, embed: Boolean(aud.embed) },
          snapshot: snap
        });
      }

      const unlockMatch = pathname.match(/^\/v1\/reader\/([^/]+)\/unlock$/);
      if (unlockMatch && method === 'POST') {
        const row = db.prepare('SELECT * FROM guides WHERE id = ?').get(unlockMatch[1]);
        if (!row || !row.live_snapshot_json) return problem(res, 404, 'NOT_FOUND', 'Published guide not found', 'Cannot unlock.');
        const body = await readJsonBody(req);
        const aud = JSON.parse(row.audience_json);
        if (!verifyPassword(body.password || '', aud.passwordHash)) {
          return problem(res, 401, 'INVALID_PASSWORD', 'Incorrect password', 'Incorrect password. Check with the person who shared this link.');
        }
        const owner = db.prepare('SELECT display_name FROM users WHERE id = ?').get(row.owner_id);
        return json(res, 200, {
          locked: false,
          id: row.id,
          authorName: owner?.display_name || 'Workspace Author',
          audience: { mode: aud.mode, pdf: aud.pdf !== false, embed: Boolean(aud.embed) },
          snapshot: JSON.parse(row.live_snapshot_json)
        });
      }

      // -----------------------------------------------------------------------
      // ANALYTICS BEACON & ACTIONABLE FIXES
      // -----------------------------------------------------------------------
      if (method === 'POST' && pathname === '/v1/events') {
        const body = await readJsonBody(req);
        if (!body.guideId || !body.eventType) return problem(res, 400, 'BAD_EVENT', 'Invalid event', 'guideId and eventType required.');
        db.prepare(`
          INSERT INTO analytics_events (id, org_id, guide_id, version_number, session_id, user_id, event_type, step_index, props_json, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?)
        `).run(
          'ev-' + crypto.randomUUID().slice(0, 8),
          user.org_id,
          body.guideId,
          body.versionNumber || '1.0',
          body.sessionId || 'sess-live',
          user.id,
          body.eventType,
          Number(body.stepIndex) || 0,
          JSON.stringify(body.props || {}),
          nowIso()
        );
        return json(res, 204, {});
      }

      const anFixMatch = pathname.match(/^\/v1\/guides\/([^/]+)\/analytics\/apply-fix$/);
      if (anFixMatch && method === 'POST') {
        let row = db.prepare('SELECT * FROM guides WHERE id = ?').get(anFixMatch[1]);
        if (!row) return problem(res, 404, 'NOT_FOUND', 'Guide not found', 'Guide does not exist.');
        const caps = getCapabilities(user, row);
        if (!caps.edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Cannot apply fix.');
        const body = await readJsonBody(req);
        row = ensureDraftBranch(db, row);
        const working = JSON.parse(row.working_snapshot_json);
        const idx = Math.max(0, Math.min(Number(body.stepIndex) || 0, working.steps.length - 1));
        if (body.fixType === 'add_tip' && working.steps[idx]) {
          working.steps[idx].blocks.push({
            id: 'bl-ai-tip-' + Date.now(),
            type: 'tip',
            text: body.text || 'Type "India" in the Region search box to jump directly without scrolling.',
            verifyFlag: true
          });
          db.prepare('UPDATE guides SET working_snapshot_json = ?, revision = revision + 1, updated_at = ? WHERE id = ?')
            .run(JSON.stringify(working), nowIso(), row.id);
        }
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'analytics.fix_applied', target: row.title, detail: `Applied ${body.fixType} on Step ${idx + 1} in draft v${row.draft_version_number}` });
        const updated = db.prepare('SELECT * FROM guides WHERE id = ?').get(row.id);
        return json(res, 200, { guide: serializeGuide(db, updated, user) });
      }

      // -----------------------------------------------------------------------
      // FOLDERS, TEMPLATES, BRAND KIT, TEAM, ORG SETTINGS, AUDIT, RESET
      // -----------------------------------------------------------------------
      if (method === 'POST' && pathname === '/v1/folders') {
        if (!getCapabilities(user).edit) return problem(res, 403, 'FORBIDDEN', 'Permission denied', 'Cannot create folders.');
        const body = await readJsonBody(req);
        const id = 'fld-' + crypto.randomUUID().slice(0, 6);
        db.prepare('INSERT INTO folders (id, org_id, name, created_at) VALUES (?, ?, ?, ?)').run(id, user.org_id, body.name || 'New Folder', nowIso());
        return json(res, 201, { id, name: body.name });
      }

      const tplMatch = pathname.match(/^\/v1\/templates\/([^/]+)$/);
      if (tplMatch && method === 'PATCH') {
        const caps = getCapabilities(user);
        if (!caps.manage) return problem(res, 403, 'FORBIDDEN', 'Admin required', 'Only Workspace Admins can lock templates.');
        const body = await readJsonBody(req);
        db.prepare('UPDATE templates SET locked = ? WHERE id = ?').run(body.locked ? 1 : 0, tplMatch[1]);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'template.lock_toggled', target: tplMatch[1], detail: body.locked ? 'Locked' : 'Unlocked' });
        return json(res, 200, { ok: true });
      }

      if (method === 'PATCH' && pathname === '/v1/brand-kit') {
        const caps = getCapabilities(user);
        if (!caps.manage) return problem(res, 403, 'FORBIDDEN', 'Admin required', 'Only Workspace Admins can edit the Brand Kit.');
        const b = await readJsonBody(req);
        db.prepare(`
          UPDATE brand_kits SET org_name = ?, primary_color = ?, secondary_color = ?, annotation_color = ?, cover_layout = ?, radius = ?, pdf_header = ?, pdf_footer = ?, allow_local_overrides = ?
          WHERE org_id = ?
        `).run(b.orgName, b.primary, b.secondary, b.annotation, b.coverLayout, Number(b.radius), b.pdfHeader, b.pdfFooter, b.allowLocalOverrides ? 1 : 0, user.org_id);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'brand_kit.updated', target: b.orgName, detail: `Primary ${b.primary}, Annotation ${b.annotation}` });
        return json(res, 200, { ok: true });
      }

      const teamMatch = pathname.match(/^\/v1\/team\/([^/]+)$/);
      if (teamMatch && method === 'PATCH') {
        const caps = getCapabilities(user);
        if (!caps.manage) return problem(res, 403, 'FORBIDDEN', 'Admin required', 'Only Workspace Admins can update roles.');
        const body = await readJsonBody(req);
        if (!ROLES.includes(body.role)) return problem(res, 400, 'INVALID_ROLE', 'Invalid role', 'Unrecognized role.');
        const member = db.prepare('SELECT display_name FROM users WHERE id = ?').get(teamMatch[1]);
        db.prepare('UPDATE users SET role = ? WHERE id = ?').run(body.role, teamMatch[1]);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'team.role_changed', target: member?.display_name || teamMatch[1], detail: `Role set to ${body.role}` });
        return json(res, 200, { ok: true });
      }

      if (method === 'PATCH' && pathname === '/v1/org/settings') {
        const caps = getCapabilities(user);
        if (!caps.orgAdmin) return problem(res, 403, 'FORBIDDEN', 'Org Admin required', 'Only Organization Admins can change security & sharing policies.');
        const body = await readJsonBody(req);
        const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(user.org_id);
        const nextPub = body.allowPublicLinks !== undefined ? (body.allowPublicLinks ? 1 : 0) : org.allow_public_links;
        const nextAi = body.aiEnabled !== undefined ? (body.aiEnabled ? 1 : 0) : org.ai_enabled;
        const nextIdle = body.idleTimeoutMin !== undefined ? Number(body.idleTimeoutMin) : org.idle_timeout_min;
        db.prepare('UPDATE organizations SET allow_public_links = ?, ai_enabled = ?, idle_timeout_min = ? WHERE id = ?')
          .run(nextPub, nextAi, nextIdle, user.org_id);
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'policy.updated', target: 'Organization Policy', detail: `Public links=${Boolean(nextPub)}, AI=${Boolean(nextAi)}, Idle=${nextIdle}m` });
        return json(res, 200, { ok: true });
      }

      if (method === 'GET' && pathname === '/v1/audit/export') {
        const caps = getCapabilities(user);
        if (!caps.orgAdmin) return problem(res, 403, 'FORBIDDEN', 'Org Admin required', 'Only Organization Admins can export audit logs.');
        appendAudit(db, { orgId: user.org_id, actorId: user.id, actorName: user.display_name, role: caps.role, action: 'audit.exported', target: 'Organization Audit Log', detail: 'Exported JSON bundle' });
        const logs = db.prepare('SELECT * FROM audit_logs WHERE org_id = ? ORDER BY seq DESC').all(user.org_id);
        return json(res, 200, { exportedAt: new Date().toISOString(), entries: logs });
      }

      if (method === 'POST' && pathname === '/v1/demo/reset') {
        db.exec('DELETE FROM analytics_events; DELETE FROM audit_logs; DELETE FROM comments; DELETE FROM guide_versions; DELETE FROM guides; DELETE FROM media_assets; DELETE FROM templates; DELETE FROM brand_kits; DELETE FROM folders; DELETE FROM sessions; DELETE FROM users; DELETE FROM organizations; DELETE FROM jobs;');
        seedDatabase(db);
        const token = createSession(db, 'u-1', 'org-1', null);
        return json(res, 200, { reset: true }, { 'Set-Cookie': `wp_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax` });
      }

      return problem(res, 404, 'NOT_FOUND', 'Endpoint not found', `No handler for ${method} ${pathname}`);
    } catch (err) {
      if (err.message === 'INVALID_JSON') return problem(res, 400, 'INVALID_JSON', 'Malformed JSON', 'Request body must be valid JSON.');
      if (err.message === 'PAYLOAD_TOO_LARGE') return problem(res, 413, 'PAYLOAD_TOO_LARGE', 'Payload too large', 'Upload exceeds 60 MB limit.');
      console.error('API Error:', err);
      return problem(res, 500, 'INTERNAL_ERROR', 'Internal server error', err.message);
    }
  };
}

function listAssetsWithUsage(db, orgId, guideRows) {
  const rows = db.prepare('SELECT * FROM media_assets WHERE org_id = ? ORDER BY rowid DESC').all(orgId);
  return rows.map(a => {
    const usedIn = guideRows
      .filter(g => {
        const steps = JSON.parse(g.working_snapshot_json).steps || [];
        return steps.some(st =>
          (a.screen_key && st.screenKey === a.screen_key) ||
          (a.storage_key && st.mediaUrl && st.mediaUrl.includes(a.storage_key))
        );
      })
      .map(g => g.id);
    return {
      id: a.id,
      name: a.filename,
      type: a.mime_type?.startsWith('video/') ? 'video' : 'image',
      dims: `${a.width}×${a.height}`,
      size: `${Math.max(1, Math.round(a.size_bytes / 1024))} KB`,
      screenKey: a.screen_key,
      mediaUrl: a.storage_key ? `/uploads/${a.storage_key}` : null,
      usedIn
    };
  });
}
