const SVG_ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="15.5" cy="10" r="1"/><path d="M15 14a2 2 0 0 0 2 2h1a3 3 0 0 1-3 3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5-6 6-2-2-5 5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 0 1 0 4h-.09c-.74.02-1.25.43-1.51 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>',
  sparkle: '<path d="m12 3 1.8 4.8L19 9.5l-5.2 1.7L12 16l-1.8-4.8L5 9.5l5.2-1.7Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M4 20h16"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  cursor: '<path d="m4 4 7 16 2.5-6.5L20 11Z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  arrowUpRight: '<path d="M7 17 17 7M7 7h10v10"/>',
  square: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
  blur: '<path d="M12 2.7c-3 4.2-6 7.4-6 10.8a6 6 0 0 0 12 0c0-3.4-3-6.6-6-10.8Z"/>',
  zoomIn: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35M11 8v6M8 11h6"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4M12 17h.01"/>',
  shield: '<path d="M12 2 4 5v6c0 5.5 3.4 10.6 8 12 4.6-1.4 8-6.5 8-12V5Z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  tablet: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M12 18h.01"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  moreHorizontal: '<circle cx="12" cy="12" r="1.25"/><circle cx="19" cy="12" r="1.25"/><circle cx="5" cy="12" r="1.25"/>',
  tag: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-15.07 7.07 1.41-1.41m11.32-11.32 1.41-1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'
};

export function icon(name, size = 16, cls = '', fill = 'none') {
  const paths = SVG_ICONS[name] || SVG_ICONS.file;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${esc(fill)}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls}" style="flex-shrink:0">${paths}</svg>`;
}

export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

export function kantarWordmark(color = 'currentColor', height = 16) {
  return `<span style="display:inline-flex;align-items:center;font-family:'Kantar Brown','Inter','Arial',sans-serif;font-weight:800;font-size:${height}px;line-height:1;letter-spacing:0.12em;color:${esc(color)};text-transform:uppercase;user-select:none" aria-label="Kantar">KANTAR</span>`;
}

export function kantarStrandHtml(height = 5) {
  return `<div class="kantar-strand" style="height:${height}px" aria-hidden="true"><div class="kantar-strand-a"></div><div class="kantar-strand-b"></div><div class="kantar-strand-c"></div></div>`;
}

export function isVideoUrl(url) {
  const s = String(url || '');
  return /\.(mp4|webm|mov)(\?.*|#.*)?$/i.test(s) || s.startsWith('data:video/');
}

export function renderMockScreen(screenKey, mediaUrl, interactive = false) {
  if (mediaUrl) {
    if (isVideoUrl(mediaUrl)) {
      return interactive
        ? `<video src="${esc(mediaUrl)}" controls playsinline preload="metadata" style="width:100%;height:100%;object-fit:contain;background:#111827;display:block"></video>`
        : `<video src="${esc(mediaUrl)}#t=0.3" muted playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover;background:#111827;display:block"></video>`;
    }
    return `<img src="${esc(mediaUrl)}" alt="" />`;
  }
  const hdrPII = `<text x="720" y="25" font-size="11" fill="#D0D7E2" text-anchor="end">arjun.mehta@meridian-corp.example · ID: EMP-4091</text>`;
  const pbiShell = (activeTab, filterOpen, extra) => `
    <svg viewBox="0 0 960 540" xmlns="http://www.w3.org/2000/svg" style="font-family:Segoe UI,Inter,sans-serif;background:#F3F4F6">
      <rect width="960" height="40" fill="#18202D"/>
      <rect x="14" y="10" width="20" height="20" rx="4" fill="#F2C811"/>
      <text x="44" y="25" font-size="13" font-weight="600" fill="#FFFFFF">Power BI · Meridian Global Sales</text>
      ${hdrPII}
      <circle cx="934" cy="20" r="12" fill="#1F5FBF"/>
      <text x="934" y="24" font-size="10" font-weight="700" fill="#fff" text-anchor="middle">AM</text>

      <rect y="40" width="960" height="36" fill="#FFFFFF" stroke="#E1E4E9"/>
      <rect x="16" y="47" width="110" height="22" rx="4" fill="${activeTab==='overview'?'#EDF3FC':'#fff'}" stroke="${activeTab==='overview'?'#1F5FBF':'#D0D7E2'}"/>
      <text x="71" y="62" font-size="11" font-weight="600" fill="${activeTab==='overview'?'#1F5FBF':'#475264'}" text-anchor="middle">Sales Overview</text>
      <rect x="134" y="47" width="104" height="22" rx="4" fill="#fff" stroke="#D0D7E2"/>
      <text x="186" y="62" font-size="11" font-weight="600" fill="#475264" text-anchor="middle">Performance</text>
      <rect x="756" y="47" width="84" height="22" rx="4" fill="${screenKey==='pbi-export'?'#EDF3FC':'#fff'}" stroke="${screenKey==='pbi-export'?'#1F5FBF':'#D0D7E2'}"/>
      <text x="798" y="62" font-size="11" font-weight="600" fill="#18202D" text-anchor="middle">Export ▾</text>
      <rect x="848" y="47" width="96" height="22" rx="4" fill="${filterOpen?'#EDF3FC':'#fff'}" stroke="${filterOpen?'#1F5FBF':'#D0D7E2'}"/>
      <text x="896" y="62" font-size="11" font-weight="600" fill="${filterOpen?'#1F5FBF':'#18202D'}" text-anchor="middle">Filters ▾</text>

      <rect y="76" width="52" height="464" fill="#FFFFFF" stroke="#E1E4E9"/>
      <rect x="14" y="96" width="24" height="24" rx="4" fill="#EDF3FC"/>
      <rect x="18" y="102" width="16" height="12" rx="2" fill="#1F5FBF"/>

      <g transform="translate(68, 92)">
        <rect width="200" height="82" rx="6" fill="#FFFFFF" stroke="#E1E4E9"/>
        <text x="14" y="24" font-size="11" fill="#667085">Total Net Revenue</text>
        <text x="14" y="54" font-size="24" font-weight="700" fill="#18202D">${screenKey==='pbi-kpi'||screenKey==='pbi-apply'||screenKey==='pbi-export'?'₹142.8M':'$486.2M'}</text>
        <text x="14" y="70" font-size="11" font-weight="600" fill="#0E7A3E">${screenKey==='pbi-kpi'||screenKey==='pbi-apply'?'▲ +18.4% YoY (India)':'▲ +11.2% YoY (Global)'}</text>

        <rect x="214" width="200" height="82" rx="6" fill="#FFFFFF" stroke="#E1E4E9"/>
        <text x="228" y="24" font-size="11" fill="#667085">Enterprise Deals Closed</text>
        <text x="228" y="54" font-size="24" font-weight="700" fill="#18202D">${screenKey==='pbi-kpi'||screenKey==='pbi-apply'?'318':'1,240'}</text>
        <text x="228" y="70" font-size="11" font-weight="600" fill="#0E7A3E">94.2% Quota Attainment</text>

        <rect x="428" width="200" height="82" rx="6" fill="#FFFFFF" stroke="#E1E4E9"/>
        <text x="442" y="24" font-size="11" fill="#667085">Avg. Deal Cycle</text>
        <text x="442" y="54" font-size="24" font-weight="700" fill="#18202D">${screenKey==='pbi-kpi'||screenKey==='pbi-apply'?'38 days':'44 days'}</text>
        <text x="442" y="70" font-size="11" fill="#475264">Target: ≤ 45 days</text>

        <rect y="98" width="414" height="220" rx="6" fill="#FFFFFF" stroke="#E1E4E9"/>
        <text x="16" y="122" font-size="13" font-weight="600" fill="#18202D">Quarterly Revenue Trend</text>
        <line x1="24" y1="286" x2="394" y2="286" stroke="#E1E4E9"/>
        <rect x="42" y="196" width="38" height="90" rx="3" fill="#9BBCEF"/>
        <rect x="104" y="176" width="38" height="110" rx="3" fill="#70A1E8"/>
        <rect x="166" y="162" width="38" height="124" rx="3" fill="#4B86E0"/>
        <rect x="228" y="146" width="38" height="140" rx="3" fill="#1F5FBF"/>
        <rect x="290" y="132" width="38" height="154" rx="3" fill="#184FA1"/>

        <rect y="332" width="628" height="98" rx="6" fill="#FFFFFF" stroke="#E1E4E9"/>
        <text x="16" y="354" font-size="12" font-weight="600" fill="#18202D">Top Accounts · Contact Ledger</text>
        <text x="16" y="378" font-size="11" fill="#475264">Apex Logistics Ltd · CUST-88492 · Priya Nair (priya.nair@apex-client.example)</text>
        <text x="560" y="378" font-size="11" font-weight="600" fill="#18202D">₹18.4M</text>
        <line x1="16" y1="388" x2="612" y2="388" stroke="#F0F2F5"/>
        <text x="16" y="408" font-size="11" fill="#475264">Zenith FinCorp · CUST-88519 · +91-98201-44120</text>
        <text x="560" y="408" font-size="11" font-weight="600" fill="#18202D">₹14.1M</text>

        <rect x="428" y="98" width="200" height="220" rx="6" fill="#FFFFFF" stroke="#E1E4E9"/>
        <text x="444" y="122" font-size="13" font-weight="600" fill="#18202D">Segment Split</text>
        <circle cx="528" cy="206" r="52" fill="none" stroke="#1F5FBF" stroke-width="22" stroke-dasharray="210 326"/>
        <circle cx="528" cy="206" r="52" fill="none" stroke="#9BBCEF" stroke-width="22" stroke-dasharray="116 326" stroke-dashoffset="-210"/>
        <text x="528" y="210" font-size="13" font-weight="700" fill="#18202D" text-anchor="middle">${screenKey==='pbi-kpi'?'India':'Global'}</text>
      </g>
      ${extra || ''}
    </svg>`;

  if (screenKey === 'pbi-overview') return pbiShell('overview', false, '');
  if (screenKey === 'pbi-filters') {
    return pbiShell('overview', false, `<rect x="924" y="76" width="36" height="464" fill="#FFFFFF" stroke="#E1E4E9"/><text x="942" y="140" font-size="11" font-weight="600" fill="#475264" transform="rotate(-90 942 140)">Filters</text>`);
  }
  if (screenKey === 'pbi-region' || screenKey === 'pbi-region-dup') {
    return pbiShell('overview', true, `
      <rect x="716" y="76" width="244" height="464" fill="#FFFFFF" stroke="#CBD2DC"/>
      <text x="734" y="102" font-size="13" font-weight="700" fill="#18202D">Filters on this page</text>
      <rect x="732" y="120" width="212" height="58" rx="6" fill="#EDF3FC" stroke="#1F5FBF"/>
      <text x="744" y="142" font-size="12" font-weight="600" fill="#1F5FBF">Region</text>
      <text x="744" y="162" font-size="11" fill="#475264">is (All) ▾</text>
      <rect x="732" y="190" width="212" height="54" rx="6" fill="#F9FAFB" stroke="#E1E4E9"/>
      <text x="744" y="212" font-size="12" font-weight="600" fill="#18202D">Date Range</text>
      <text x="744" y="230" font-size="11" fill="#667085">FY 2026 YTD ▾</text>
    `);
  }
  if (screenKey === 'pbi-india') {
    return pbiShell('overview', true, `
      <rect x="716" y="76" width="244" height="464" fill="#FFFFFF" stroke="#CBD2DC"/>
      <text x="734" y="102" font-size="13" font-weight="700" fill="#18202D">Filters on this page</text>
      <rect x="732" y="120" width="212" height="236" rx="6" fill="#FFFFFF" stroke="#1F5FBF"/>
      <text x="744" y="142" font-size="12" font-weight="600" fill="#18202D">Region ▴</text>
      <rect x="742" y="152" width="192" height="24" rx="4" fill="#F9FAFB" stroke="#CBD2DC"/>
      <text x="752" y="168" font-size="11" fill="#667085">Search regions…</text>
      <text x="746" y="196" font-size="11" fill="#475264">☐ Australia &amp; NZ</text>
      <text x="746" y="218" font-size="11" fill="#475264">☐ DACH</text>
      <text x="746" y="240" font-size="11" fill="#475264">☐ France</text>
      <text x="746" y="262" font-size="11" fill="#475264">☐ Germany</text>
      <rect x="740" y="270" width="194" height="24" rx="4" fill="#EDF3FC"/>
      <text x="746" y="286" font-size="11" font-weight="700" fill="#1F5FBF">☑ India</text>
      <text x="746" y="310" font-size="11" fill="#475264">☐ Japan</text>
    `);
  }
  if (screenKey === 'pbi-date') {
    return pbiShell('overview', true, `
      <rect x="716" y="76" width="244" height="464" fill="#FFFFFF" stroke="#CBD2DC"/>
      <text x="734" y="102" font-size="13" font-weight="700" fill="#18202D">Filters on this page</text>
      <rect x="732" y="120" width="212" height="46" rx="6" fill="#F9FAFB" stroke="#E1E4E9"/>
      <text x="744" y="148" font-size="12" font-weight="600" fill="#18202D">Region: India</text>
      <rect x="732" y="178" width="212" height="148" rx="6" fill="#FFFFFF" stroke="#1F5FBF"/>
      <text x="744" y="200" font-size="12" font-weight="600" fill="#18202D">Date Range ▴</text>
      <rect x="744" y="228" width="188" height="26" rx="4" fill="#F9FAFB" stroke="#7A8599"/>
      <text x="754" y="245" font-size="11" fill="#18202D">2026-01-01</text>
      <rect x="744" y="280" width="188" height="26" rx="4" fill="#F9FAFB" stroke="#7A8599"/>
      <text x="754" y="297" font-size="11" fill="#18202D">2026-11-25</text>
    `);
  }
  if (screenKey === 'pbi-apply') {
    return pbiShell('overview', true, `
      <rect x="716" y="76" width="244" height="464" fill="#FFFFFF" stroke="#CBD2DC"/>
      <text x="734" y="102" font-size="13" font-weight="700" fill="#18202D">Filters on this page</text>
      <rect x="732" y="120" width="212" height="46" rx="6" fill="#E7F5EC" stroke="#0E7A3E"/>
      <text x="744" y="148" font-size="12" font-weight="600" fill="#0E7A3E">Region: India ✓</text>
      <rect x="732" y="178" width="212" height="46" rx="6" fill="#E7F5EC" stroke="#0E7A3E"/>
      <text x="744" y="206" font-size="12" font-weight="600" fill="#0E7A3E">Date: Jan 1 – Nov 25, 2026 ✓</text>
      <rect x="732" y="246" width="212" height="36" rx="6" fill="#1F5FBF"/>
      <text x="838" y="268" font-size="12" font-weight="700" fill="#FFFFFF" text-anchor="middle">Apply filter</text>
    `);
  }
  if (screenKey === 'pbi-kpi') {
    return pbiShell('overview', true, `
      <rect x="716" y="76" width="244" height="464" fill="#FFFFFF" stroke="#CBD2DC"/>
      <text x="734" y="102" font-size="13" font-weight="700" fill="#18202D">Applied Filters (2)</text>
      <rect x="732" y="120" width="212" height="44" rx="6" fill="#EDF3FC" stroke="#1F5FBF"/>
      <text x="744" y="146" font-size="12" font-weight="600" fill="#1F5FBF">Region: India</text>
      <rect x="732" y="174" width="212" height="44" rx="6" fill="#EDF3FC" stroke="#1F5FBF"/>
      <text x="744" y="200" font-size="12" font-weight="600" fill="#1F5FBF">FY 2026 (Jan–Nov)</text>
    `);
  }
  if (screenKey === 'pbi-export') {
    return pbiShell('overview', false, `
      <rect width="960" height="540" fill="rgba(24,32,45,0.35)"/>
      <rect x="280" y="130" width="400" height="270" rx="8" fill="#FFFFFF" stroke="#CBD2DC"/>
      <text x="304" y="164" font-size="16" font-weight="700" fill="#18202D">Export Filtered Data</text>
      <rect x="304" y="208" width="352" height="48" rx="6" fill="#EDF3FC" stroke="#1F5FBF"/>
      <text x="320" y="236" font-size="13" font-weight="600" fill="#1F5FBF">● Data with current layout (.xlsx)</text>
      <rect x="546" y="340" width="110" height="36" rx="6" fill="#1F5FBF"/>
      <text x="601" y="362" font-size="13" font-weight="600" fill="#FFFFFF" text-anchor="middle">Export</text>
    `);
  }
  if (String(screenKey).startsWith('wd-')) {
    return `
    <svg viewBox="0 0 960 540" xmlns="http://www.w3.org/2000/svg" style="font-family:Segoe UI,Inter,sans-serif;background:#F4F6F9">
      <rect width="960" height="52" fill="#0B5CAD"/>
      <text x="24" y="32" font-size="15" font-weight="700" fill="#FFFFFF">Workday · Meridian Expenses</text>
      <rect x="40" y="76" width="880" height="424" rx="8" fill="#FFFFFF" stroke="#E1E4E9"/>
      <text x="70" y="114" font-size="18" font-weight="700" fill="#18202D">${screenKey==='wd-1'?'Create Expense Report':screenKey==='wd-2'?'Attach Receipt & Itemize':'Submit for Manager Approval'}</text>
      <rect x="480" y="140" width="380" height="44" rx="6" fill="#EDF3FC" stroke="#1F5FBF"/>
      <text x="496" y="167" font-size="13" font-weight="600" fill="#1F5FBF">${screenKey==='wd-2'?'Upload Receipt PDF / JPG':'Submit Report → Approval Routing'}</text>
      <rect x="710" y="424" width="150" height="40" rx="6" fill="#0B5CAD"/>
      <text x="785" y="449" font-size="13" font-weight="600" fill="#FFFFFF" text-anchor="middle">${screenKey==='wd-3'?'Submit':'Continue'}</text>
    </svg>`;
  }
  if (String(screenKey).startsWith('fig-')) {
    return `
    <svg viewBox="0 0 960 540" xmlns="http://www.w3.org/2000/svg" style="font-family:Segoe UI,Inter,sans-serif;background:#1E1E1E">
      <rect width="960" height="42" fill="#2C2C2C"/>
      <text x="20" y="26" font-size="13" font-weight="600" fill="#FFFFFF">Figma · Meridian Design System v4.2</text>
      <rect x="820" y="8" width="116" height="26" rx="5" fill="#0D99FF"/>
      <text x="878" y="25" font-size="12" font-weight="600" fill="#FFFFFF" text-anchor="middle">Dev Mode</text>
      <rect x="0" y="42" width="210" height="498" fill="#2C2C2C" stroke="#3D3D3D"/>
      <rect x="14" y="88" width="182" height="28" rx="4" fill="#383838"/>
      <text x="24" y="106" font-size="12" fill="#FFFFFF">color / brand / primary</text>
      <rect x="250" y="84" width="440" height="390" rx="8" fill="#FFFFFF"/>
      <text x="280" y="126" font-size="18" font-weight="700" fill="#18202D">${screenKey==='fig-1'?'Open Local Variables Panel':'Inspect Token Bindings in Dev Mode'}</text>
    </svg>`;
  }
  return `
    <svg viewBox="0 0 960 540" xmlns="http://www.w3.org/2000/svg" style="font-family:Segoe UI,Inter,sans-serif;background:#F5F6F8">
      <rect x="40" y="40" width="880" height="460" rx="8" fill="#FFFFFF" stroke="#E1E4E9"/>
      <text x="80" y="100" font-size="20" font-weight="700" fill="#18202D">Enterprise Application Workspace</text>
      <rect x="80" y="140" width="240" height="44" rx="6" fill="#EDF3FC" stroke="#1F5FBF"/>
      <text x="200" y="167" font-size="13" font-weight="600" fill="#1F5FBF" text-anchor="middle">Primary Action Target</text>
    </svg>`;
}
