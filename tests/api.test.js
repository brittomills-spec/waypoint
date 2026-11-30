import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/index.js';

let server, db, tmpDir;
let sessionCookie = '';

function dispatch(urlPath, { method = 'GET', body = null, rawBody = null, headers = {} } = {}) {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.url = urlPath;
    req.method = method;
    req.headers = {
      host: '127.0.0.1:4173',
      ...(sessionCookie ? { cookie: sessionCookie } : {}),
      ...(body && !rawBody ? { 'content-type': 'application/json' } : {}),
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
    };

    const resHeaders = {};
    const chunks = [];
    const res = new EventEmitter();
    res.statusCode = 200;
    res.setHeader = (k, v) => { resHeaders[k.toLowerCase()] = v; };
    res.writeHead = (code, hdrs = {}) => {
      res.statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) resHeaders[k.toLowerCase()] = v;
    };
    res.write = (chunk) => { chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const raw = Buffer.concat(chunks);
      const setCookie = resHeaders['set-cookie'];
      if (setCookie) sessionCookie = String(setCookie).split(';')[0];
      let data = {};
      if (res.statusCode !== 204 && raw.length) {
        const ct = resHeaders['content-type'] || '';
        if (ct.includes('json')) data = JSON.parse(raw.toString('utf8'));
        else data = raw;
      }
      resolve({ status: res.statusCode, data, headers: resHeaders, raw });
    };

    server.emit('request', req, res);
    process.nextTick(() => {
      if (rawBody !== null) req.emit('data', rawBody);
      else if (body !== null) req.emit('data', Buffer.from(JSON.stringify(body)));
      req.emit('end');
    });
  });
}

describe('Waypoint Full-Stack API & SQLite Integration', () => {
  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-test-'));
    const app = createApp({
      dbPath: path.join(tmpDir, 'test.db'),
      uploadsDir: path.join(tmpDir, 'uploads'),
      resetDb: true
    });
    server = app.server;
    db = app.db;
  });

  after(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('serves frontend HTML shell at / and bootstraps seeded org, guides, templates, brandKit, and audit logs', async () => {
    const home = await dispatch('/');
    assert.equal(home.status, 200);
    assert.ok(home.raw.toString('utf8').includes('Waypoint — Enterprise Guide Authoring Platform'));

    const health = await dispatch('/healthz');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    const res = await dispatch('/v1/bootstrap');
    assert.equal(res.status, 200);
    assert.equal(res.data.org.name, 'Kantar');
    assert.equal(res.data.brandKit.primary, '#2484FF');
    assert.equal(res.data.brandKit.annotation, '#FF852D');
    assert.equal(res.data.templates.length, 9);
    assert.ok(res.data.guides.some(g => g.id === 'g-pbi'));
    assert.ok(res.data.auditLog.length >= 4);
    assert.equal(res.data.org.allowPublicLinks, false);
  });

  it('rejects unsupported .xlsx uploads with 422 and persists real PNG uploads to disk', async () => {
    const bad = await dispatch('/v1/uploads', {
      method: 'POST',
      body: { filename: 'report.xlsx', mimeType: 'application/vnd.ms-excel' }
    });
    assert.equal(bad.status, 422);
    assert.equal(bad.data.code, 'UNSUPPORTED_FILE');

    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const good = await dispatch('/v1/uploads', {
      method: 'POST',
      body: { filename: 'capture.png', mimeType: 'image/png', dataUrl: png1x1, width: 1920, height: 1080 }
    });
    assert.equal(good.status, 201);
    assert.ok(good.data.asset.url.startsWith('/uploads/'));

    const fileRes = await dispatch(good.data.asset.url);
    assert.equal(fileRes.status, 200);
    assert.equal(fileRes.headers['content-type'], 'image/png');

    const vidBuf = Buffer.from('00000018667479706d70343200000000', 'hex');
    const vidUp = await dispatch('/v1/uploads?filename=demo.mp4&mimeType=video/mp4&width=1280&height=720', {
      method: 'POST',
      headers: { 'content-type': 'video/mp4' },
      rawBody: vidBuf
    });
    assert.equal(vidUp.status, 201);
    assert.ok(vidUp.data.asset.url.endsWith('.mp4'));
    assert.equal(vidUp.data.asset.lowRes, false);

    const rangeRes = await dispatch(vidUp.data.asset.url, { headers: { range: 'bytes=0-7' } });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers['content-type'], 'video/mp4');
    assert.equal(rangeRes.headers['accept-ranges'], 'bytes');
    assert.equal(rangeRes.raw.length, 8);
  });

  it('runs async AI draft job, enforces separation of duties, publish readiness gates, and password-protected reader', async () => {
    const createRes = await dispatch('/v1/guides', { method: 'POST', body: { method: 'screens' } });
    assert.equal(createRes.status, 201);
    const gid = createRes.data.guide.id;

    const draftPrev = await dispatch(`/v1/reader/${gid}?preview=1`);
    assert.equal(draftPrev.status, 200);
    assert.equal(draftPrev.data.isPreview, true);

    const jobStart = await dispatch(`/v1/guides/${gid}/ai/draft`, {
      method: 'POST',
      body: { sampleMode: true, assets: [{ name: 'dup', dupOf: 4 }] }
    });
    assert.equal(jobStart.status, 202);

    let job;
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 200));
      const jr = await dispatch(`/v1/jobs/${jobStart.data.jobId}`);
      job = jr.data;
      if (job.state === 'succeeded' || job.state === 'failed') break;
    }
    assert.equal(job.state, 'succeeded');
    assert.equal(job.result.stepCount, 8);
    assert.equal(job.result.excludedDuplicates, 1);

    let guide = (await dispatch(`/v1/guides/${gid}`)).data.guide;
    assert.equal(guide.steps.length, 8);

    // Copilot PII detection
    const cop = await dispatch(`/v1/guides/${gid}/ai/copilot`, { method: 'POST', body: { command: 'pii' } });
    assert.equal(cop.status, 200);
    assert.equal(cop.data.suggestion.hasItems, true);

    // Optimistic concurrency 409 check
    const stale = await dispatch(`/v1/guides/${gid}`, {
      method: 'PATCH',
      headers: { 'If-Match': '"999"' },
      body: { title: 'Stale write' }
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.data.code, 'REVISION_CONFLICT');

    // Request review -> author cannot self-approve
    const revReq = await dispatch(`/v1/guides/${gid}/reviews`, { method: 'POST', body: { reviewerId: 'u-2' } });
    assert.equal(revReq.status, 200);
    assert.equal(revReq.data.guide.status, 'In Review');

    const selfApp = await dispatch(`/v1/guides/${gid}/reviews/approve`, { method: 'POST', body: {} });
    assert.equal(selfApp.status, 403);
    assert.equal(selfApp.data.code, 'SEPARATION_OF_DUTIES');

    // Demo reviewer approves
    const demoApp = await dispatch(`/v1/guides/${gid}/reviews/approve`, { method: 'POST', body: { demoReviewer: true } });
    assert.equal(demoApp.status, 200);
    assert.equal(demoApp.data.guide.status, 'Approved');

    // Switch to Editor -> cannot publish
    await dispatch('/v1/auth/switch-role', { method: 'POST', body: { role: 'Editor' } });
    const edPub = await dispatch(`/v1/guides/${gid}/publish`, { method: 'POST', body: { audience: { mode: 'org' } } });
    assert.equal(edPub.status, 403);
    assert.equal(edPub.data.code, 'PUBLISHER_REQUIRED');

    // Switch to Publisher -> blocked by unresolved AI/PII readiness gates (422)
    await dispatch('/v1/auth/switch-role', { method: 'POST', body: { role: 'Publisher' } });
    const blockedPub = await dispatch(`/v1/guides/${gid}/publish`, { method: 'POST', body: { audience: { mode: 'org' } } });
    assert.equal(blockedPub.status, 422);
    assert.equal(blockedPub.data.code, 'PUBLISH_GATES_FAILED');
    assert.ok(blockedPub.data.failedChecks.length >= 2);

    // Resolve AI & PII flags, re-approve (since edit resets approval), and publish with password
    guide = (await dispatch(`/v1/guides/${gid}`)).data.guide;
    guide.steps.forEach(s => {
      s.aiState = 'accepted';
      (s.piiFlags || []).forEach(p => { p.resolved = true; });
    });
    await dispatch(`/v1/guides/${gid}`, {
      method: 'PATCH',
      headers: { 'If-Match': `"${guide.revision}"` },
      body: { steps: guide.steps }
    });
    await dispatch(`/v1/guides/${gid}/reviews`, { method: 'POST', body: { reviewerId: 'u-2' } });
    await dispatch(`/v1/guides/${gid}/reviews/approve`, { method: 'POST', body: { demoReviewer: true } });

    const pubOk = await dispatch(`/v1/guides/${gid}/publish`, {
      method: 'POST',
      body: { audience: { mode: 'password', password: 'SecretPassword1', pdf: true } }
    });
    assert.equal(pubOk.status, 200);
    assert.equal(pubOk.data.guide.status, 'Published');

    // Verify password-protected reader gate
    const lockedRead = await dispatch(`/v1/reader/${gid}`);
    assert.equal(lockedRead.status, 200);
    assert.equal(lockedRead.data.locked, true);

    const wrongPw = await dispatch(`/v1/reader/${gid}/unlock`, { method: 'POST', body: { password: 'wrong' } });
    assert.equal(wrongPw.status, 401);

    const rightPw = await dispatch(`/v1/reader/${gid}/unlock`, { method: 'POST', body: { password: 'SecretPassword1' } });
    assert.equal(rightPw.status, 200);
    assert.equal(rightPw.data.locked, false);
    assert.equal(rightPw.data.snapshot.steps.length, 8);
  });

  it('persists live analytics events and protects in-use assets from deletion', async () => {
    const before = await dispatch('/v1/guides/g-pbi');
    const prevYes = before.data.guide.analytics.helpfulYes;

    const ev = await dispatch('/v1/events', {
      method: 'POST',
      body: { guideId: 'g-pbi', versionNumber: '1.0', sessionId: 'test-sess-1', eventType: 'feedback', stepIndex: 7, props: { helpful: true, reason: 'Helpful', text: 'Great!' } }
    });
    assert.equal(ev.status, 204);

    const after = await dispatch('/v1/guides/g-pbi');
    assert.equal(after.data.guide.analytics.helpfulYes, prevYes + 1);

    await dispatch('/v1/auth/switch-role', { method: 'POST', body: { role: 'Workspace Admin' } });
    const delUsed = await dispatch('/v1/assets/ast-1', { method: 'DELETE' });
    assert.equal(delUsed.status, 409);
    assert.equal(delUsed.data.code, 'ASSET_IN_USE');

    const delUnused = await dispatch('/v1/assets/ast-5', { method: 'DELETE' });
    assert.equal(delUnused.status, 200);
  });
});
