import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function makeSamplePowerBISteps(allReviewed = false, redacted = false) {
  return [
    {
      id: 'st-1', sectionId: 'sec-1', title: 'Open Sales Overview',
      instruction: 'Sign in to Power BI and open the Meridian Global Sales workspace, then select the Sales Overview tab.',
      screenKey: 'pbi-overview', altText: 'Power BI workspace showing the Sales Overview tab and global KPI cards.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [{ id: 'pii-1', label: 'Employee email in top bar (arjun.mehta@meridian-corp.example)', box: { x: 46, y: 1, w: 28, h: 6 }, resolved: redacted }],
      annotations: [
        { id: 'an-1', type: 'hotspot', x: 1.5, y: 8.5, w: 11.8, h: 4.5, label: 'Select Sales Overview tab', behavior: 'next' },
        ...(redacted ? [{ id: 'an-1b', type: 'blur', x: 46, y: 1, w: 28, h: 6, label: 'Redacted header email' }] : [])
      ],
      blocks: [{ id: 'bl-1', type: 'note', text: 'Ensure you have Viewer or Contributor access to the Global Sales workspace.' }],
      nextRule: 'next'
    },
    {
      id: 'st-2', sectionId: 'sec-1', title: 'Select the Filters panel',
      instruction: 'Click Filters in the top-right action bar to expand the report filter pane.',
      screenKey: 'pbi-filters', altText: 'Power BI report bar with the Filters toggle highlighted in the top right.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [{ id: 'pii-2', label: 'Account ledger customer email & ID in table', box: { x: 7, y: 78, w: 54, h: 16 }, resolved: redacted }],
      annotations: [
        { id: 'an-2', type: 'hotspot', x: 88, y: 8.5, w: 10.5, h: 4.5, label: 'Open Filters pane', behavior: 'next' },
        ...(redacted ? [{ id: 'an-2b', type: 'blur', x: 7, y: 78, w: 54, h: 16, label: 'Redacted customer contact' }] : [])
      ],
      blocks: [], nextRule: 'next'
    },
    {
      id: 'st-3', sectionId: 'sec-2', title: 'Choose Region',
      instruction: 'Expand the Region card inside "Filters on this page".',
      screenKey: 'pbi-region', altText: 'Expanded Filters pane displaying Region, Date Range, and Account Tier filter cards.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [{ id: 'pii-3', label: 'Header employee email visible', box: { x: 46, y: 1, w: 28, h: 6 }, resolved: redacted }],
      annotations: [
        { id: 'an-3', type: 'hotspot', x: 76, y: 22, w: 22.5, h: 11, label: 'Expand Region filter', behavior: 'next' },
        ...(redacted ? [{ id: 'an-3b', type: 'blur', x: 46, y: 1, w: 28, h: 6, label: 'Redacted header email' }] : [])
      ],
      blocks: [], nextRule: 'next'
    },
    {
      id: 'st-4', sectionId: 'sec-2', title: 'Select India',
      instruction: 'Scroll through the Region list or use the search box, then check India.',
      screenKey: 'pbi-india', altText: 'Region dropdown list open with the India checkbox selected.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [{ id: 'pii-4', label: 'Customer contact ledger in lower table', box: { x: 7, y: 78, w: 54, h: 16 }, resolved: redacted }],
      annotations: [
        { id: 'an-4', type: 'hotspot', x: 77, y: 49.5, w: 20.5, h: 5, label: 'Select India', behavior: 'next' },
        ...(redacted ? [{ id: 'an-4b', type: 'blur', x: 7, y: 78, w: 54, h: 16, label: 'Redacted customer contact' }] : [])
      ],
      blocks: [{ id: 'bl-4', type: 'tip', text: 'You can select multiple markets by checking additional country boxes.' }],
      nextRule: 'next'
    },
    {
      id: 'st-5', sectionId: 'sec-2', title: 'Choose date range',
      instruction: 'Open Date Range and enter Start date (2026-01-01) and End date (2026-11-25).',
      screenKey: 'pbi-date', altText: 'Date Range filter card with Start date and End date inputs populated.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [{ id: 'pii-5', label: 'Header employee email visible', box: { x: 46, y: 1, w: 28, h: 6 }, resolved: redacted }],
      annotations: [
        { id: 'an-5', type: 'hotspot', x: 76, y: 33, w: 22.5, h: 27, label: 'Set start and end dates', behavior: 'next' },
        ...(redacted ? [{ id: 'an-5b', type: 'blur', x: 46, y: 1, w: 28, h: 6, label: 'Redacted header email' }] : [])
      ],
      blocks: [], nextRule: 'next'
    },
    {
      id: 'st-6', sectionId: 'sec-2', title: 'Apply filter',
      instruction: 'Click Apply filter at the bottom of the filter cards to refresh all report visuals.',
      screenKey: 'pbi-apply', altText: 'Apply filter primary button below confirmed Region and Date filters.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [{ id: 'pii-6', label: 'Customer contact ledger visible', box: { x: 7, y: 78, w: 54, h: 16 }, resolved: redacted }],
      annotations: [
        { id: 'an-6', type: 'hotspot', x: 76, y: 45.5, w: 22.5, h: 7, label: 'Click Apply filter', behavior: 'next' },
        ...(redacted ? [{ id: 'an-6b', type: 'blur', x: 7, y: 78, w: 54, h: 16, label: 'Redacted customer contact' }] : [])
      ],
      blocks: [], nextRule: 'next'
    },
    {
      id: 'st-7', sectionId: 'sec-3', title: 'Review KPI changes',
      instruction: 'Verify the updated Total Net Revenue (₹142.8M), Enterprise Deals (318), and Segment Split for India.',
      screenKey: 'pbi-kpi', altText: 'Sales Overview dashboard displaying updated KPI metrics for India.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [{ id: 'pii-7', label: 'Header employee email visible', box: { x: 46, y: 1, w: 28, h: 6 }, resolved: redacted }],
      annotations: [
        { id: 'an-7', type: 'highlight', x: 6.5, y: 16.5, w: 66.5, h: 16.5, label: 'Filtered KPI cards' },
        { id: 'an-7m', type: 'marker', x: 18, y: 24, label: 'Verify net revenue delta' },
        ...(redacted ? [{ id: 'an-7b', type: 'blur', x: 46, y: 1, w: 28, h: 6, label: 'Redacted header email' }] : [])
      ],
      blocks: [{ id: 'bl-7', type: 'callout', text: 'Exports are limited to 150,000 rows for .xlsx and 30,000 rows for .csv.', verifyFlag: !allReviewed }],
      nextRule: 'next'
    },
    {
      id: 'st-8', sectionId: 'sec-3', title: 'Export results',
      instruction: 'Select Export → Data with current layout (.xlsx), then click Export to download the filtered dataset.',
      screenKey: 'pbi-export', altText: 'Export Filtered Data modal with .xlsx option selected and Export button.',
      aiState: allReviewed ? 'accepted' : 'suggested', lowRes: false,
      piiFlags: [],
      annotations: [{ id: 'an-8', type: 'hotspot', x: 56.8, y: 63, w: 11.5, h: 6.8, label: 'Download filtered .xlsx', behavior: 'next' }],
      blocks: [{ id: 'bl-8', type: 'warning', text: 'Exported spreadsheets contain customer ledger rows — store only in approved SharePoint folders.' }],
      nextRule: 'end'
    }
  ];
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 32);
  const orig = Buffer.from(hash, 'hex');
  return test.length === orig.length && crypto.timingSafeEqual(test, orig);
}

export function nowIso() {
  return new Date().toISOString().replace('T', ' ').slice(0, 16);
}

export function appendAudit(db, { orgId = 'org-1', actorId, actorName, role, action, target, detail, ip = '127.0.0.1' }) {
  const prevRow = db.prepare('SELECT entry_hash FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 1').get(orgId);
  const prevHash = prevRow ? prevRow.entry_hash : 'GENESIS';
  const createdAt = nowIso();
  const payload = `${prevHash}|${orgId}|${actorId}|${action}|${target}|${detail}|${createdAt}`;
  const entryHash = crypto.createHash('sha256').update(payload).digest('hex');
  const id = 'au-' + crypto.randomUUID().slice(0, 8);
  db.prepare(`
    INSERT INTO audit_logs (id, org_id, actor_id, actor_name, role, action, target, detail, ip, prev_hash, entry_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, orgId, actorId, actorName, role, action, target, detail, ip, prevHash, entryHash, createdAt);
  return { id, prevHash, entryHash, createdAt };
}

export function initDb(dbPath = path.join(process.cwd(), 'data', 'waypoint.db'), { reset = false } = {}) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    if (reset) {
      for (const suffix of ['', '-wal', '-shm']) {
        if (fs.existsSync(dbPath + suffix)) fs.unlinkSync(dbPath + suffix);
      }
    }
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      region TEXT NOT NULL,
      sso_provider TEXT NOT NULL,
      scim_enabled INTEGER NOT NULL DEFAULT 1,
      mfa_enforced INTEGER NOT NULL DEFAULT 1,
      allow_public_links INTEGER NOT NULL DEFAULT 0,
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      retention_days INTEGER NOT NULL DEFAULT 365,
      idle_timeout_min INTEGER NOT NULL DEFAULT 60
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      initials TEXT NOT NULL,
      title TEXT NOT NULL,
      role TEXT NOT NULL,
      group_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active'
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      org_id TEXT NOT NULL,
      role_override TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS brand_kits (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      org_name TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      secondary_color TEXT NOT NULL,
      annotation_color TEXT NOT NULL,
      font TEXT NOT NULL,
      cover_layout TEXT NOT NULL,
      radius INTEGER NOT NULL,
      pdf_header TEXT NOT NULL,
      pdf_footer TEXT NOT NULL,
      allow_local_overrides INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      owner TEXT NOT NULL,
      locked INTEGER NOT NULL DEFAULT 0,
      uses INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL,
      sections_json TEXT NOT NULL,
      steps_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      storage_key TEXT,
      checksum TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      size_bytes INTEGER NOT NULL,
      scan_status TEXT NOT NULL DEFAULT 'clean',
      low_res INTEGER NOT NULL DEFAULT 0,
      screen_key TEXT,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guides (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      folder_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft',
      version_number TEXT NOT NULL DEFAULT '0.1',
      draft_version_number TEXT NOT NULL DEFAULT '0.1',
      has_newer_draft INTEGER NOT NULL DEFAULT 0,
      revision INTEGER NOT NULL DEFAULT 1,
      favorite INTEGER NOT NULL DEFAULT 0,
      tags_json TEXT NOT NULL DEFAULT '[]',
      locked_template INTEGER NOT NULL DEFAULT 0,
      review_requested_by TEXT,
      reviewer_id TEXT,
      audience_json TEXT NOT NULL,
      working_snapshot_json TEXT NOT NULL,
      live_snapshot_json TEXT,
      updated_at TEXT NOT NULL,
      updated_ts INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guide_versions (
      id TEXT PRIMARY KEY,
      guide_id TEXT NOT NULL,
      number TEXT NOT NULL,
      kind TEXT NOT NULL,
      note TEXT NOT NULL,
      created_by TEXT NOT NULL,
      snapshot_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      guide_id TEXT NOT NULL,
      step_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      body TEXT NOT NULL,
      mentions_json TEXT NOT NULL DEFAULT '[]',
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL,
      org_id TEXT NOT NULL,
      guide_id TEXT NOT NULL,
      version_number TEXT NOT NULL,
      session_id TEXT NOT NULL,
      user_id TEXT,
      event_type TEXT NOT NULL,
      step_index INTEGER NOT NULL DEFAULT 0,
      props_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL,
      org_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      detail TEXT NOT NULL,
      ip TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      guide_id TEXT,
      kind TEXT NOT NULL,
      state TEXT NOT NULL,
      stage TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      result_json TEXT,
      error_code TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const hasOrg = db.prepare('SELECT id FROM organizations LIMIT 1').get();
  if (!hasOrg) {
    seedDatabase(db);
  }
  return db;
}

export function seedDatabase(db) {
  db.prepare(`
    INSERT INTO organizations (id, name, domain, region, sso_provider, scim_enabled, mfa_enforced, allow_public_links, ai_enabled, retention_days, idle_timeout_min)
    VALUES ('org-1', 'Kantar', 'kantar.com', 'EU-West (Frankfurt)', 'Microsoft Entra ID (SAML 2.0)', 1, 1, 0, 1, 365, 60)
  `).run();

  const users = [
    ['u-1', 'org-1', 'arul.britto@kantar.com', 'Arul Britto', 'AB', 'Lead Enablement Architect', 'Workspace Admin', 'Enablement'],
    ['u-2', 'org-1', 'archana.eshwaran@kantar.com', 'Archana Eshwaran', 'AE', 'BI Platform Owner', 'Reviewer', 'BI Tool Owners'],
    ['u-3', 'org-1', 'rishika.murthy@kantar.com', 'Rishika Murthy', 'RM', 'Operations Enablement Lead', 'Publisher', 'Operations'],
    ['u-4', 'org-1', 'suslov.georgy@kantar.com', 'Suslov Georgy', 'SG', 'Staff Product Designer', 'Editor', 'Product Design'],
    ['u-5', 'org-1', 'vineeth.vijayan@kantar.com', 'Vineeth Vijayan', 'VV', 'VP Information Security', 'Org Admin', 'IT Security'],
    ['u-6', 'org-1', 'krishna.sagiraju@kantar.com', 'Krishna Sagiraju', 'KS', 'Regional Sales Manager', 'Viewer', 'Regional Sales']
  ];
  const insUser = db.prepare('INSERT INTO users (id, org_id, email, display_name, initials, title, role, group_name) VALUES (?,?,?,?,?,?,?,?)');
  users.forEach(u => insUser.run(...u));

  const folders = [
    ['fld-bi', 'org-1', 'BI & Analytics'],
    ['fld-hr', 'org-1', 'HR & Workday'],
    ['fld-design', 'org-1', 'Design Systems'],
    ['fld-it', 'org-1', 'IT & Security'],
    ['fld-ops', 'org-1', 'Operations SOPs']
  ];
  const insFolder = db.prepare('INSERT INTO folders (id, org_id, name, created_at) VALUES (?, ?, ?, ?)');
  folders.forEach(f => insFolder.run(...f, '2026-11-01 09:00'));

  db.prepare(`
    INSERT INTO brand_kits (id, org_id, org_name, primary_color, secondary_color, annotation_color, font, cover_layout, radius, pdf_header, pdf_footer, allow_local_overrides)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('bk-1', 'org-1', 'Kantar', '#2484FF', '#1E1E1E', '#FF852D', "'Kantar Brown', 'Inter', 'Tenorite', 'Arial', sans-serif", 'left', 0, 'KANTAR · Enterprise Enablement', '© Kantar Group & Affiliates 2026', 1);

  const templates = [
    ['tpl-1', 'Dashboard Guide', 'Dashboard Guide', 'BI Analytics', 0, 42, 'Open → filter → read KPIs → export (with tip blocks).', ['1. Open & Filter', '2. Read & Export'], [{ title: 'Open dashboard view', instruction: 'Navigate to the published dashboard and verify refresh timestamp.', screenKey: 'pbi-overview' }, { title: 'Apply primary filter', instruction: 'Select the required region or business unit.', screenKey: 'pbi-filters' }]],
    ['tpl-2', 'Standard Operating Procedure (SOP)', 'SOP', 'Operations', 1, 87, 'Locked compliance template: Purpose → Procedure → Approval Footer.', ['1. Purpose & Scope', '2. Procedure', '3. Sign-off & Exceptions'], [{ title: 'Confirm scope and prerequisites', instruction: 'Verify required system permissions before beginning.', screenKey: 'wd-1', lockedSection: true }, { title: 'Execute core operation', instruction: 'Document each control point with an annotated screenshot.', screenKey: 'wd-2' }]],
    ['tpl-3', 'Employee Onboarding Checklist', 'Employee Onboarding', 'HR & Enablement', 1, 64, 'Locked Day-1 onboarding flow: Accounts → Tools → Security.', ['1. Accounts & SSO', '2. Core Tools'], [{ title: 'Activate SSO & MFA', instruction: 'Sign in with corporate SSO and enroll authenticator.', screenKey: 'default', lockedSection: true }]],
    ['tpl-4', 'Software Walkthrough', 'Software Walkthrough', 'Enablement', 0, 31, 'Open → navigate → complete task → confirm.', ['Walkthrough'], [{ title: 'Launch application', instruction: 'Open the tool from your Okta tile.', screenKey: 'default' }]],
    ['tpl-5', 'Product Feature Guide', 'Product Feature Guide', 'Product', 0, 19, 'What’s new → how to use → known limits.', ['Feature Overview'], [{ title: 'Enable the new feature', instruction: 'Locate the feature toggle in workspace preferences.', screenKey: 'fig-1' }]],
    ['tpl-6', 'IT Troubleshooting Runbook', 'Troubleshooting', 'IT Support', 0, 28, 'Symptom → diagnostic checks → fix → escalate.', ['Diagnostics'], [{ title: 'Check connection status', instruction: 'Verify network and VPN status before escalating.', screenKey: 'default' }]],
    ['tpl-7', 'Client-Facing Quick Guide', 'Client Guide', 'Client Success', 0, 15, 'Welcome → sign in → core workflow → support contact.', ['Client Onboarding'], [{ title: 'Sign in to client portal', instruction: 'Enter invitation link and password.', screenKey: 'default' }]],
    ['tpl-8', '5-Step Quick Start', 'Quick Start', 'Anyone', 0, 53, 'Five concise steps with no sections.', ['Quick Start'], [{ title: 'Step 1', instruction: 'Describe the first action clearly.', screenKey: 'default' }]],
    ['tpl-9', 'Cohort Training Manual', 'Training Manual', 'L&D', 0, 22, 'Objectives → concepts → hands-on practice → checklist.', ['Module 1'], [{ title: 'Review learning objectives', instruction: 'Read through the module outcomes.', screenKey: 'default' }]]
  ];
  const insTpl = db.prepare('INSERT INTO templates (id, org_id, name, category, owner, locked, uses, description, sections_json, steps_json) VALUES (?,?,?,?,?,?,?,?,?,?)');
  templates.forEach(t => insTpl.run(t[0], 'org-1', t[1], t[2], t[3], t[4], t[5], t[6], JSON.stringify(t[7]), JSON.stringify(t[8])));

  const assets = [
    ['ast-1', 'pbi-sales-overview.png', 'image/png', null, 'sha-pbi-1', 1920, 1080, 655360, 'pbi-overview', 'u-1'],
    ['ast-2', 'pbi-region-india.png', 'image/png', null, 'sha-pbi-2', 1920, 1080, 727040, 'pbi-india', 'u-1'],
    ['ast-3', 'workday-expense-home.png', 'image/png', null, 'sha-wd-1', 1920, 1080, 532480, 'wd-1', 'u-3'],
    ['ast-4', 'figma-variables-devmode.png', 'image/png', null, 'sha-fig-1', 1920, 1080, 911360, 'fig-1', 'u-4'],
    ['ast-5', 'legacy-portal-banner.png', 'image/png', null, 'sha-leg-1', 1440, 810, 317440, 'legacy-portal', 'u-3']
  ];
  const insAst = db.prepare('INSERT INTO media_assets (id, org_id, filename, mime_type, storage_key, checksum, width, height, size_bytes, scan_status, low_res, screen_key, uploaded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  assets.forEach(a => insAst.run(a[0], 'org-1', a[1], a[2], a[3], a[4], a[5], a[6], a[7], 'clean', 0, a[8], a[9], '2026-11-15 10:00'));

  // Seed Guides
  const pbiSteps = makeSamplePowerBISteps(true, true);
  const pbiSections = [
    { id: 'sec-1', title: '1. Open Report & Filters', collapsed: false },
    { id: 'sec-2', title: '2. Configure Region & Dates', collapsed: false },
    { id: 'sec-3', title: '3. Verify & Export', collapsed: false }
  ];
  const pbiSnap = {
    number: '1.0',
    title: 'How to Filter a Power BI Sales Dashboard',
    description: 'Step-by-step guide to filtering regional sales performance, setting date ranges, and exporting KPIs safely.',
    sections: pbiSections,
    steps: pbiSteps,
    publishedAt: '2026-11-18 09:42'
  };

  const insGuide = db.prepare(`
    INSERT INTO guides (id, org_id, folder_id, owner_id, title, description, status, version_number, draft_version_number, has_newer_draft, revision, favorite, tags_json, locked_template, review_requested_by, reviewer_id, audience_json, working_snapshot_json, live_snapshot_json, updated_at, updated_ts, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  insGuide.run(
    'g-pbi', 'org-1', 'fld-bi', 'u-1',
    pbiSnap.title, pbiSnap.description, 'Published', '1.0', '1.0', 0, 4, 1,
    JSON.stringify(['Power BI', 'Sales', 'Analytics']), 0, null, 'u-2',
    JSON.stringify({ mode: 'org', groups: ['Regional Sales', 'BI Tool Owners'], users: [], passwordHash: '', expiryDays: '90', embed: true, pdf: true }),
    JSON.stringify({ sections: pbiSections, steps: pbiSteps }),
    JSON.stringify(pbiSnap),
    '2026-11-18 09:42', Date.now() - 86400000 * 7, '2026-11-10 11:00'
  );

  const wdSections = [{ id: 'wd-s1', title: '1. Purpose & Procedure', collapsed: false }];
  const wdSteps = [
    { id: 'wd-st1', sectionId: 'wd-s1', title: 'Open Create Expense Report', instruction: 'Select Expenses from the Workday home menu and click Create Expense Report.', screenKey: 'wd-1', altText: 'Workday Create Expense Report screen.', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [{ id: 'wa-1', type: 'hotspot', x: 50, y: 26, w: 39, h: 8, label: 'Create report', behavior: 'next' }], blocks: [{ id: 'wb-1', type: 'tip', text: 'Select the default cost center CC-410 unless billing a client project.' }], nextRule: 'next' },
    { id: 'wd-st2', sectionId: 'wd-s1', title: 'Attach itemized receipts', instruction: 'Upload PDF or JPG receipts for each line item over ₹1,500.', screenKey: 'wd-2', altText: 'Workday receipt upload box.', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [{ id: 'wa-2', type: 'hotspot', x: 74, y: 78, w: 15, h: 8, label: 'Continue', behavior: 'next' }], blocks: [], nextRule: 'next' },
    { id: 'wd-st3', sectionId: 'wd-s1', title: 'Submit for manager approval', instruction: 'Verify policy check passes and click Submit.', screenKey: 'wd-3', altText: 'Workday approval submission confirmation.', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [{ id: 'wa-3', type: 'hotspot', x: 74, y: 78, w: 15, h: 8, label: 'Submit report', behavior: 'next' }], blocks: [], nextRule: 'end' }
  ];
  const wdSnap = { number: '2.1', title: 'Submit Expense Reimbursement in Workday', description: 'Monthly corporate travel and client meal reimbursement workflow.', sections: wdSections, steps: wdSteps, publishedAt: '2026-11-21 15:10' };
  insGuide.run(
    'g-wd', 'org-1', 'fld-hr', 'u-3',
    wdSnap.title, wdSnap.description, 'Published', '2.1', '2.1', 0, 2, 0,
    JSON.stringify(['Workday', 'Finance', 'SOP']), 1, null, 'u-2',
    JSON.stringify({ mode: 'org', groups: [], users: [], passwordHash: '', expiryDays: 'never', embed: true, pdf: true }),
    JSON.stringify({ sections: wdSections, steps: wdSteps }),
    JSON.stringify(wdSnap),
    '2026-11-21 15:10', Date.now() - 86400000 * 4, '2026-10-02 10:00'
  );

  const figSections = [{ id: 'fg-s1', title: 'Token Inspection', collapsed: false }];
  const figSteps = [
    { id: 'fg-st1', sectionId: 'fg-s1', title: 'Open Local Variables panel', instruction: 'Select the Variables icon in the right sidebar to inspect semantic token groups.', screenKey: 'fig-1', altText: 'Figma variables panel showing brand primary token.', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [{ id: 'fa-1', type: 'hotspot', x: 1.5, y: 16, w: 19, h: 5.5, label: 'Select brand/primary token', behavior: 'next' }], blocks: [], nextRule: 'next' },
    { id: 'fg-st2', sectionId: 'fg-s1', title: 'Switch to Dev Mode', instruction: 'Toggle Dev Mode in the top right to view CSS custom property bindings.', screenKey: 'fig-2', altText: 'Figma Dev Mode toggle and CSS custom property inspector.', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [{ id: 'fa-2', type: 'hotspot', x: 85, y: 1.5, w: 12.5, h: 5, label: 'Enable Dev Mode', behavior: 'next' }], blocks: [], nextRule: 'end' }
  ];
  insGuide.run(
    'g-fig', 'org-1', 'fld-design', 'u-4',
    'Figma Design Token Handoff in Dev Mode', 'Inspecting semantic color, spacing, and radius tokens before engineering handoff.',
    'Approved', '0.9', '1.0', 0, 1, 1,
    JSON.stringify(['Figma', 'Design System']), 0, 'u-4', 'u-2',
    JSON.stringify({ mode: 'groups', groups: ['Product Design'], users: [], passwordHash: '', expiryDays: '90', embed: false, pdf: true }),
    JSON.stringify({ sections: figSections, steps: figSteps }),
    null, '2026-11-24 11:20', Date.now() - 86400000, '2026-11-20 14:00'
  );

  const oktaSections = [{ id: 'ok-s1', title: 'Enrollment', collapsed: false }];
  const oktaSteps = [{ id: 'ok-st1', sectionId: 'ok-s1', title: 'Verify SSO & Passkey', instruction: 'Sign in with Microsoft Entra ID and register your hardware passkey or Okta Verify app.', screenKey: 'default', altText: 'Enterprise SSO enrollment screen.', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [{ id: 'oa-1', type: 'hotspot', x: 8, y: 26, w: 25, h: 8, label: 'Enroll passkey', behavior: 'next' }], blocks: [], nextRule: 'end' }];
  insGuide.run(
    'g-okta', 'org-1', 'fld-it', 'u-1',
    'Okta MFA & Corporate VPN Enrollment', 'Day-1 IT security onboarding for new employees.',
    'In Review', '0.8', '0.8', 0, 1, 0,
    JSON.stringify(['IT', 'Security', 'Onboarding']), 0, 'u-1', 'u-2',
    JSON.stringify({ mode: 'org', groups: [], users: [], passwordHash: '', expiryDays: 'never', embed: false, pdf: true }),
    JSON.stringify({ sections: oktaSections, steps: oktaSteps }),
    null, '2026-11-25 10:05', Date.now() - 3600000 * 4, '2026-11-24 09:00'
  );

  const archSections = [{ id: 'ar-s1', title: 'Archive', collapsed: false }];
  const archSteps = [{ id: 'ar-st1', sectionId: 'ar-s1', title: 'Legacy Export', instruction: 'Replaced by S/4HANA Fiori guide.', screenKey: 'default', altText: 'Legacy SAP window.', aiState: 'accepted', lowRes: false, piiFlags: [], annotations: [], blocks: [], nextRule: 'end' }];
  insGuide.run(
    'g-arch', 'org-1', 'fld-ops', 'u-3',
    'Legacy SAP R/3 Invoice Export (2024)', 'Superseded by the S/4HANA Fiori invoice workflow.',
    'Archived', '1.4', '1.4', 0, 1, 0,
    JSON.stringify(['SAP', 'Legacy']), 0, null, 'u-2',
    JSON.stringify({ mode: 'org', groups: [], users: [], passwordHash: '', expiryDays: 'never', embed: false, pdf: false }),
    JSON.stringify({ sections: archSections, steps: archSteps }),
    null, '2026-06-12 14:30', Date.now() - 86400000 * 160, '2025-01-10 09:00'
  );

  db.prepare(`INSERT INTO guide_versions (id, guide_id, number, kind, note, created_by, snapshot_json, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run('ver-pbi-1', 'g-pbi', '1.0', 'published', 'Initial approved release with PII redaction', 'Rishika Murthy', JSON.stringify(pbiSnap), '2026-11-18 09:42');

  db.prepare(`INSERT INTO comments (id, guide_id, step_id, author_id, body, mentions_json, resolved, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run('cm-1', 'g-pbi', 'st-4', 'u-2', 'Verified against November Power BI release. @Arul Britto, let us watch Step 4 drop-off.', JSON.stringify(['Arul Britto']), 0, '2026-11-18 09:15');
  db.prepare(`INSERT INTO comments (id, guide_id, step_id, author_id, body, mentions_json, resolved, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run('cm-2', 'g-okta', 'ok-st1', 'u-2', 'Please confirm whether Windows Hello passkeys are covered in Step 1.', JSON.stringify([]), 0, '2026-11-25 11:02');

  // Seed realistic analytics events (100 sessions on g-pbi showing Step 4 63% drop-off!)
  const insEvt = db.prepare(`INSERT INTO analytics_events (id, org_id, guide_id, version_number, session_id, user_id, event_type, step_index, props_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const reachTargets = [98, 94, 91, 63, 60, 56, 53, 49];
  for (let s = 1; s <= 100; s++) {
    const sid = `sess-pbi-${s}`;
    const uid = `u-${(s % 6) + 1}`;
    insEvt.run(`ev-v-${s}`, 'org-1', 'g-pbi', '1.0', sid, uid, 'view', 0, '{}', '2026-11-20 10:00');
    for (let stepIdx = 0; stepIdx < 8; stepIdx++) {
      if (s <= reachTargets[stepIdx]) {
        const sec = stepIdx === 3 ? 48 : 12;
        insEvt.run(`ev-s-${s}-${stepIdx}`, 'org-1', 'g-pbi', '1.0', sid, uid, 'step', stepIdx, JSON.stringify({ durationSec: sec }), '2026-11-20 10:01');
      }
    }
    if (s <= 49) insEvt.run(`ev-c-${s}`, 'org-1', 'g-pbi', '1.0', sid, uid, 'complete', 7, '{}', '2026-11-20 10:02');
  }
  // Seed feedback & searches on g-pbi
  for (let i = 0; i < 14; i++) insEvt.run(`ev-fby-${i}`, 'org-1', 'g-pbi', '1.0', `sess-pbi-${i+1}`, 'u-6', 'feedback', 7, JSON.stringify({ helpful: true, reason: 'Clear steps', text: i === 0 ? 'Export warning was super helpful.' : '' }), '2026-11-21 14:00');
  for (let i = 0; i < 4; i++) insEvt.run(`ev-fbn-${i}`, 'org-1', 'g-pbi', '1.0', `sess-pbi-${70+i}`, 'u-6', 'feedback', 3, JSON.stringify({ helpful: false, reason: 'Unclear where to click', text: i === 0 ? 'India is scrolled below the fold in the Region dropdown.' : '' }), '2026-11-23 11:00');
  insEvt.run('ev-srch-1', 'org-1', 'g-pbi', '1.0', 'sess-pbi-2', 'u-6', 'search', 0, JSON.stringify({ term: 'India', results: 1 }), '2026-11-22 09:00');
  insEvt.run('ev-srch-2', 'org-1', 'g-pbi', '1.0', 'sess-pbi-3', 'u-6', 'search', 0, JSON.stringify({ term: 'currency INR USD toggle', results: 0 }), '2026-11-22 09:05');

  // Seed Workday analytics
  for (let s = 1; s <= 50; s++) {
    const sid = `sess-wd-${s}`;
    insEvt.run(`wd-v-${s}`, 'org-1', 'g-wd', '2.1', sid, 'u-6', 'view', 0, '{}', '2026-11-22 10:00');
    insEvt.run(`wd-s0-${s}`, 'org-1', 'g-wd', '2.1', sid, 'u-6', 'step', 0, JSON.stringify({ durationSec: 14 }), '2026-11-22 10:01');
    if (s <= 46) insEvt.run(`wd-s1-${s}`, 'org-1', 'g-wd', '2.1', sid, 'u-6', 'step', 1, JSON.stringify({ durationSec: 28 }), '2026-11-22 10:01');
    if (s <= 42) {
      insEvt.run(`wd-s2-${s}`, 'org-1', 'g-wd', '2.1', sid, 'u-6', 'step', 2, JSON.stringify({ durationSec: 12 }), '2026-11-22 10:02');
      insEvt.run(`wd-c-${s}`, 'org-1', 'g-wd', '2.1', sid, 'u-6', 'complete', 2, '{}', '2026-11-22 10:02');
    }
  }
  insEvt.run('wd-fb-1', 'org-1', 'g-wd', '2.1', 'sess-wd-1', 'u-6', 'feedback', 2, JSON.stringify({ helpful: true, reason: 'Clear steps', text: 'Receipt thresholds were crystal clear.' }), '2026-11-22 12:00');

  // Seed initial hash-chained audit logs
  appendAudit(db, { actorId: 'u-5', actorName: 'Vineeth Vijayan', role: 'Org Admin', action: 'policy.updated', target: 'Sharing Policy', detail: 'Public links kept disabled (Organization policy)', ip: '10.42.10.2' });
  appendAudit(db, { actorId: 'u-3', actorName: 'Rishika Murthy', role: 'Publisher', action: 'guide.published', target: 'How to Filter a Power BI Sales Dashboard', detail: 'Published v1.0 · Audience: Organization only · 7 PII items redacted', ip: '10.42.20.11' });
  appendAudit(db, { actorId: 'u-2', actorName: 'Archana Eshwaran', role: 'Reviewer', action: 'review.approved', target: 'Figma Design Token Handoff in Dev Mode', detail: 'Approved v1.0 for Product Design group', ip: '10.42.19.44' });
  appendAudit(db, { actorId: 'u-1', actorName: 'Arul Britto', role: 'Workspace Admin', action: 'review.requested', target: 'Okta MFA & Corporate VPN Enrollment', detail: 'Assigned reviewer: Archana Eshwaran', ip: '10.42.18.9' });
}

// Allow `node server/db.js --reset` CLI execution
if (import.meta.url === `file://${process.argv[1]}`) {
  const reset = process.argv.includes('--reset');
  initDb(undefined, { reset });
  console.log(reset ? 'Waypoint SQLite database reset and seeded.' : 'Waypoint SQLite database initialized.');
}
