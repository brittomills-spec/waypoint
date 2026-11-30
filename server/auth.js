import crypto from 'node:crypto';

export const ROLES = [
  'Viewer',
  'Editor',
  'Reviewer',
  'Publisher',
  'Workspace Admin',
  'Org Admin'
];

export const ROLE_CAP_MATRIX = {
  'Viewer':          { view: true,  comment: true,  edit: false, requestReview: false, approve: false, publish: false, manage: false, transfer: false, orgAdmin: false },
  'Editor':          { view: true,  comment: true,  edit: true,  requestReview: true,  approve: false, publish: false, manage: false, transfer: false, orgAdmin: false },
  'Reviewer':        { view: true,  comment: true,  edit: false, requestReview: false, approve: true,  publish: false, manage: false, transfer: false, orgAdmin: false },
  'Publisher':       { view: true,  comment: true,  edit: true,  requestReview: true,  approve: true,  publish: true,  manage: false, transfer: false, orgAdmin: false },
  'Workspace Admin': { view: true,  comment: true,  edit: true,  requestReview: true,  approve: true,  publish: true,  manage: true,  transfer: true,  orgAdmin: false },
  'Org Admin':       { view: true,  comment: true,  edit: true,  requestReview: true,  approve: true,  publish: true,  manage: true,  transfer: true,  orgAdmin: true  }
};

export function getCapabilities(user, guideRow = null) {
  const effectiveRole = user?.effectiveRole || user?.role || 'Viewer';
  const base = ROLE_CAP_MATRIX[effectiveRole] || ROLE_CAP_MATRIX['Viewer'];
  const isRequester = Boolean(guideRow && guideRow.review_requested_by && guideRow.review_requested_by === user?.id);
  return {
    ...base,
    role: effectiveRole,
    canApproveThisGuide: base.approve && !isRequester,
    cannotApproveReason: !base.approve
      ? 'Only Reviewers, Publishers, or Admins can approve.'
      : (isRequester ? 'Separation of duties: an author cannot approve their own review request.' : '')
  };
}

export function createSession(db, userId, orgId = 'org-1', roleOverride = null) {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, org_id, role_override, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(token, userId, orgId, roleOverride, Date.now());
  return token;
}

export function resolveSession(db, req) {
  let token = '';
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.headers.cookie) {
    const m = req.headers.cookie.match(/(?:^|;\s*)wp_session=([^;]+)/);
    if (m) token = decodeURIComponent(m[1]);
  }

  if (token) {
    const row = db.prepare(`
      SELECT s.token, s.role_override, u.*
      FROM sessions s JOIN users u ON s.user_id = u.id
      WHERE s.token = ?
    `).get(token);
    if (row) {
      return {
        ...row,
        effectiveRole: row.role_override || row.role
      };
    }
  }

  // Default seeded SSO user for smooth initial load (can login/switch cleanly via /v1/auth/*)
  const defaultUser = db.prepare('SELECT * FROM users WHERE id = ?').get('u-1');
  if (!defaultUser) return null;
  const newTok = createSession(db, defaultUser.id, defaultUser.org_id, null);
  return {
    ...defaultUser,
    token: newTok,
    isAutoProvisioned: true,
    effectiveRole: defaultUser.role
  };
}
