/* =============================================
   STAFF FAMILIA EDITOR — script.js v2
   Clean rebuild. No pre-filled staff.
   ============================================= */

'use strict';

// ════════════════════════════════════════════
//  DEFAULT STATE
// ════════════════════════════════════════════
const DEFAULT_STATE = {
  orgName: '',
  tagline: 'ORGANIZATIONAL STRUCTURE',
  orgLogo: null,
  showWatermark: true,
  watermarkText: 'Created by Staff Familia Editor',
  accent: '#00d4ff',
  cardBg: '#151e30',
  txtColor: '#e8eaf0',
  lineColor: '#00d4ff',
  bgOption: 'mesh',
  bgColor: '#0a0f1e',
  bgImage: null,
  borderStyle: 'glow',
  font: "'DM Sans',sans-serif",
  cardShape: '12',
  animations: true,
  connAnim: true,
  showGrid: false,
  showCount: true,
  showBadge: true,
  showSocials: true,
  customCSS: '',
  exportRes: '1080',
  roles: [
    { id: 'r_founder',   name: 'Founder',         color: '#ff9500' },
    { id: 'r_ceo',       name: 'CEO',             color: '#ff4d6d' },
    { id: 'r_manager',   name: 'Manager',         color: '#7c5cff' },
    { id: 'r_hrd',       name: 'HRD',             color: '#00d4ff' },
    { id: 'r_lead',      name: 'Lead',            color: '#00e5a0' },
    { id: 'r_dev',       name: 'Developer',       color: '#5865F2' },
    { id: 'r_mod',       name: 'Moderator',       color: '#ff9500' },
    { id: 'r_cs',        name: 'Customer Service',color: '#4cc9f0' },
    { id: 'r_vid',       name: 'Videography',     color: '#f72585' },
    { id: 'r_qc',        name: 'Quality Control', color: '#00e5a0' },
  ],
  staff: [],
};

// ════════════════════════════════════════════
//  APP STATE
// ════════════════════════════════════════════
let S = {};          // live state
let editingId = null;
let rbCache = {};
let zoom = 1;
let tutStep = 1;
const TOTAL_TUT = 6;

// ════════════════════════════════════════════
//  INIT
// ════════════════════════════════════════════
function init() {
  S = loadState();
  applyTheme();
  renderCanvas();
  initTabs();
  initTutorial();
  initFileInputs();
  initCloseButtons();
  initExportOpts();
  bindHelp();
  buildTutDots();
  document.addEventListener('click', closeCtx);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => setTimeout(drawConnectors, 80));
  document.getElementById('canvasScroll').addEventListener('scroll', () => setTimeout(drawConnectors, 40));
}

// ════════════════════════════════════════════
//  STATE / STORAGE
// ════════════════════════════════════════════
function loadState() {
  try {
    const raw = localStorage.getItem('sfe_v2');
    if (raw) {
      const saved = JSON.parse(raw);
      return deepMerge(DEFAULT_STATE, saved);
    }
  } catch (_) {}
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function saveState() {
  try { localStorage.setItem('sfe_v2', JSON.stringify(S)); } catch (_) {}
}

function deepMerge(base, override) {
  const out = { ...base };
  for (const k in override) {
    if (override[k] === null) { out[k] = null; continue; }
    if (Array.isArray(override[k])) { out[k] = override[k]; continue; }
    if (typeof override[k] === 'object') { out[k] = deepMerge(base[k] || {}, override[k]); continue; }
    out[k] = override[k];
  }
  return out;
}

// ════════════════════════════════════════════
//  THEME
// ════════════════════════════════════════════
function applyTheme() {
  const r = document.documentElement;
  r.style.setProperty('--ac', S.accent);
  r.style.setProperty('--ac-glow', hexA(S.accent, 0.22));
  r.style.setProperty('--bdr-ac', hexA(S.accent, 0.35));
  r.style.setProperty('--bg-card', S.cardBg);
  r.style.setProperty('--tx', S.txtColor);
  r.style.setProperty('--ln', S.lineColor);
  r.style.setProperty('--font', S.font);
  r.style.setProperty('--r', S.cardShape + 'px');

  document.body.classList.toggle('no-anim', !S.animations);

  // Background
  const cvBg = document.getElementById('cvBg');
  switch (S.bgOption) {
    case 'mesh':
      cvBg.style.background = `radial-gradient(ellipse 80% 50% at 50% -10%, ${hexA(S.accent, 0.07)} 0%, transparent 55%), radial-gradient(ellipse 60% 40% at 100% 110%, rgba(124,92,255,0.07) 0%, transparent 55%), linear-gradient(160deg, #07090f 0%, #0d1220 45%, #090e1c 100%)`;
      break;
    case 'navy':
      cvBg.style.background = 'linear-gradient(160deg, #050e20, #092040, #060d1a)';
      break;
    case 'midnight':
      cvBg.style.background = 'linear-gradient(160deg, #101010, #181818, #0e0e0e)';
      break;
    case 'forest':
      cvBg.style.background = 'linear-gradient(160deg, #071409, #0e2010, #081508)';
      break;
    case 'color':
      cvBg.style.background = S.bgColor;
      break;
    case 'image':
      cvBg.style.background = S.bgImage ? `url(${S.bgImage}) center/cover no-repeat` : '#0a0f1e';
      break;
  }

  // Grid
  const grid = document.getElementById('cvGrid');
  grid.classList.toggle('show', S.showGrid);

  // Border style via injected CSS
  let borderCSS = '';
  switch (S.borderStyle) {
    case 'glow':    borderCSS = `.staff-card { border:1px solid ${hexA(S.accent,0.4)}; box-shadow: 0 0 14px ${hexA(S.accent,0.18)}, var(--sh-card); }`; break;
    case 'solid':   borderCSS = `.staff-card { border:1px solid ${hexA(S.accent,0.5)}; }`; break;
    case 'dashed':  borderCSS = `.staff-card { border:1px dashed ${hexA(S.accent,0.45)}; }`; break;
    case 'none':    borderCSS = `.staff-card { border:none; }`; break;
  }
  document.getElementById('cvCustomCSS').textContent = borderCSS + '\n' + (S.customCSS || '');

  // Watermark
  const wm = document.getElementById('cvWatermark');
  wm.style.display = S.showWatermark ? 'block' : 'none';
  wm.textContent = S.watermarkText || 'Created by Staff Familia Editor';

  // Canvas header
  const orgEl = document.getElementById('cvOrgName');
  orgEl.textContent = S.orgName || '';
  orgEl.style.display = S.orgName ? 'block' : 'none';

  document.getElementById('cvTagline').textContent = S.tagline || '';
  document.getElementById('tbOrg').textContent = S.orgName || '— Belum ada nama organisasi —';

  const logoEl = document.getElementById('cvLogo');
  if (S.orgLogo) { logoEl.src = S.orgLogo; logoEl.style.display = 'block'; }
  else { logoEl.style.display = 'none'; }

  const countEl = document.getElementById('cvCount');
  if (S.showCount && S.staff.length > 0) {
    countEl.textContent = `${S.staff.length} Anggota · ${S.roles.filter(r => S.staff.some(s => s.roleId === r.id)).length} Role`;
    countEl.style.display = 'block';
  } else {
    countEl.style.display = 'none';
  }
}

// ════════════════════════════════════════════
//  CANVAS RENDER
// ════════════════════════════════════════════
function renderCanvas() {
  applyTheme();
  renderTree();
}

function renderTree() {
  const tree = document.getElementById('cvTree');
  const svg = document.getElementById('cvSvg');
  const empty = document.getElementById('cvEmpty');
  tree.innerHTML = '';
  svg.innerHTML = '';

  if (S.staff.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  // Build adjacency
  const map = {};
  S.staff.forEach(s => { map[s.id] = { ...s, children: [] }; });
  const roots = [];
  S.staff.forEach(s => {
    if (s.parentId && map[s.parentId]) map[s.parentId].children.push(map[s.id]);
    else roots.push(map[s.id]);
  });

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;width:100%;';

  function renderLevel(nodes, depth) {
    if (!nodes || !nodes.length) return;
    const lvl = document.createElement('div');
    lvl.className = 'tree-level';
    nodes.forEach((n, i) => {
      const card = makeCard(n, depth === 0);
      card.style.animationDelay = (i * 0.04 + depth * 0.06) + 's';
      lvl.appendChild(card);
    });
    wrap.appendChild(lvl);

    const allKids = [];
    nodes.forEach(n => allKids.push(...n.children));
    if (allKids.length) {
      const gap = document.createElement('div');
      gap.className = 'level-gap';
      wrap.appendChild(gap);
      renderLevel(allKids, depth + 1);
    }
  }

  renderLevel(roots, 0);
  tree.appendChild(wrap);
  setTimeout(drawConnectors, 100);
}

function makeCard(node, isRoot) {
  const role = S.roles.find(r => r.id === node.roleId) || { name: node.roleId || '—', color: '#00d4ff' };

  const card = document.createElement('div');
  card.className = 'staff-card' + (isRoot ? ' is-root' : '');
  card.dataset.id = node.id;

  // Actions
  const acts = document.createElement('div');
  acts.className = 'card-acts';
  acts.innerHTML = `
    <button class="ca-btn edit" title="Edit" onclick="event.stopPropagation();openEditStaff('${node.id}')">✏️</button>
    <button class="ca-btn del" title="Hapus" onclick="event.stopPropagation();confirmDelete('${node.id}')">🗑️</button>
  `;
  card.appendChild(acts);

  // Avatar
  const avWrap = document.createElement('div');
  avWrap.className = 'card-avatar-wrap';
  const avSrc = node.robloxAvatar || node.customAvatar || '';
  if (avSrc) {
    const img = document.createElement('img');
    img.src = avSrc;
    img.className = 'card-avatar' + (node.robloxAvatar ? ' rb-style' : '');
    img.alt = node.name;
    img.onerror = () => { avWrap.innerHTML = initials(node.name, role.color); };
    avWrap.appendChild(img);
  } else {
    avWrap.innerHTML = initials(node.name, role.color);
  }
  card.appendChild(avWrap);

  // Name
  const nm = document.createElement('div');
  nm.className = 'card-name';
  nm.textContent = node.name || '—';
  card.appendChild(nm);

  // Badge
  if (S.showBadge) {
    const badge = document.createElement('div');
    badge.className = 'card-badge';
    badge.textContent = role.name;
    badge.style.color = role.color;
    badge.style.background = hexA(role.color, 0.12);
    badge.style.borderColor = hexA(role.color, 0.35);
    card.appendChild(badge);
  }

  // Socials
  if (S.showSocials && (node.discord || node.roblox)) {
    const soc = document.createElement('div');
    soc.className = 'card-socials';
    if (node.discord) {
      soc.innerHTML += `<div class="card-srow"><span class="si" style="color:#5865F2">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.077.077 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/></svg>
      </span><span class="sv">${node.discord}</span></div>`;
    }
    if (node.roblox) {
      const dn = node.robloxDisplayName ? `<span style="color:var(--ac);font-size:8px;font-weight:700">${node.robloxDisplayName}</span> ` : '';
      soc.innerHTML += `<div class="card-srow"><span class="si">🎮</span>${dn}<span class="sv">@${node.roblox}</span></div>`;
    }
    card.appendChild(soc);
  }

  // Note
  if (node.note) {
    const nt = document.createElement('div');
    nt.className = 'card-note';
    nt.textContent = node.note;
    card.appendChild(nt);
  }

  // Right-click context
  card.addEventListener('contextmenu', e => {
    e.preventDefault();
    showCtx(e.clientX, e.clientY, node.id);
  });

  return card;
}

function initials(name, color) {
  const txt = (name || '?').split(' ').map(w => w[0] || '').join('').toUpperCase().slice(0, 2);
  const c = color || '#00d4ff';
  return `<div class="card-initials" style="background:linear-gradient(135deg,${c},${shade(c,-40)})">${txt}</div>`;
}

// ════════════════════════════════════════════
//  SVG CONNECTORS
// ════════════════════════════════════════════
function drawConnectors() {
  const svg = document.getElementById('cvSvg');
  const canvas = document.getElementById('canvas');
  const scroll = document.getElementById('canvasScroll');
  svg.innerHTML = '';

  if (!S.staff.length) return;

  const cRect = canvas.getBoundingClientRect();
  const sx = scroll.scrollLeft;
  const sy = scroll.scrollTop;

  S.staff.forEach(s => {
    if (!s.parentId) return;
    const childEl = canvas.querySelector(`[data-id="${s.id}"]`);
    const parentEl = canvas.querySelector(`[data-id="${s.parentId}"]`);
    if (!childEl || !parentEl) return;

    const cr = childEl.getBoundingClientRect();
    const pr = parentEl.getBoundingClientRect();

    const ox = cRect.left - sx;
    const oy = cRect.top - sy;

    const x1 = pr.left + pr.width / 2 - ox;
    const y1 = pr.bottom - oy;
    const x2 = cr.left + cr.width / 2 - ox;
    const y2 = cr.top - oy;
    const my = (y1 + y2) / 2;

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', S.lineColor || '#00d4ff');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-opacity', '0.45');

    if (S.connAnim) {
      const len = path.getTotalLength ? path.getTotalLength() : 200;
      path.style.strokeDasharray = len;
      path.style.strokeDashoffset = len;
      path.style.animation = `drawPath 0.5s ease forwards`;
      path.style.animationDelay = '0.1s';
    }
    svg.appendChild(path);

    // endpoint dot
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', x2);
    dot.setAttribute('cy', y2);
    dot.setAttribute('r', '3');
    dot.setAttribute('fill', S.lineColor || '#00d4ff');
    dot.setAttribute('opacity', '0.6');
    svg.appendChild(dot);
  });

  // Inject connector animation keyframes once
  if (!document.getElementById('connKeyframes')) {
    const st = document.createElement('style');
    st.id = 'connKeyframes';
    st.textContent = `@keyframes drawPath { to { stroke-dashoffset: 0; } }`;
    document.head.appendChild(st);
  }
}

// ════════════════════════════════════════════
//  SETTINGS
// ════════════════════════════════════════════
function openSett() {
  fillSettForm();
  openModal('settModal');
}

function fillSettForm() {
  v('s-orgName', S.orgName);
  v('s-tagline', S.tagline);
  v('s-wm', null, S.showWatermark);
  v('s-wmTxt', S.watermarkText);
  v('s-accent', S.accent);
  v('s-cardBg', S.cardBg);
  v('s-txt', S.txtColor);
  v('s-line', S.lineColor);
  v('s-bgColor', S.bgColor);
  v('s-border', S.borderStyle);
  v('s-font', S.font);
  v('s-shape', S.cardShape);
  v('s-anim', null, S.animations);
  v('s-connAnim', null, S.connAnim);
  v('s-grid', null, S.showGrid);
  v('s-showCount', null, S.showCount);
  v('s-showBadge', null, S.showBadge);
  v('s-showSocials', null, S.showSocials);
  v('s-css', S.customCSS);

  // Logo preview
  const lp = document.getElementById('logoPrev');
  const lr = document.getElementById('logoRemBtn');
  if (S.orgLogo) { lp.src = S.orgLogo; lp.style.display = 'inline-block'; lr.style.display = 'inline-block'; }
  else { lp.style.display = 'none'; lr.style.display = 'none'; }

  // BG option
  document.querySelectorAll('#bgOpts .bg-opt').forEach(b => b.classList.toggle('active', b.dataset.bg === S.bgOption));
  document.getElementById('s-bgColor').style.display = S.bgOption === 'color' ? 'block' : 'none';
  document.getElementById('bgImgUpload').style.display = S.bgOption === 'image' ? 'block' : 'none';

  renderRoleList();
}

function saveSett() {
  S.orgName = gv('s-orgName');
  S.tagline = gv('s-tagline');
  S.showWatermark = gc('s-wm');
  S.watermarkText = gv('s-wmTxt') || 'Created by Staff Familia Editor';
  S.accent = gv('s-accent');
  S.cardBg = gv('s-cardBg');
  S.txtColor = gv('s-txt');
  S.lineColor = gv('s-line');
  S.bgColor = gv('s-bgColor');
  S.borderStyle = gv('s-border');
  S.font = gv('s-font');
  S.cardShape = gv('s-shape');
  S.animations = gc('s-anim');
  S.connAnim = gc('s-connAnim');
  S.showGrid = gc('s-grid');
  S.showCount = gc('s-showCount');
  S.showBadge = gc('s-showBadge');
  S.showSocials = gc('s-showSocials');
  S.customCSS = gv('s-css');

  saveState();
  renderCanvas();
  closeModal('settModal');
  toast('✅ Settings tersimpan!', 'success');
}

// BG option picker
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#bgOpts .bg-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#bgOpts .bg-opt').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      S.bgOption = btn.dataset.bg;
      document.getElementById('s-bgColor').style.display = btn.dataset.bg === 'color' ? 'block' : 'none';
      document.getElementById('bgImgUpload').style.display = btn.dataset.bg === 'image' ? 'block' : 'none';
    });
  });
});

function removeLogo() {
  S.orgLogo = null;
  document.getElementById('logoPrev').style.display = 'none';
  document.getElementById('logoRemBtn').style.display = 'none';
}

// ════════════════════════════════════════════
//  ROLES
// ════════════════════════════════════════════
function renderRoleList() {
  const list = document.getElementById('roleList');
  list.innerHTML = '';
  S.roles.forEach(role => {
    const row = document.createElement('div');
    row.className = 'role-row';
    row.innerHTML = `
      <span class="role-dot" style="background:${role.color}"></span>
      <span class="role-nm">${role.name}</span>
      <input type="color" value="${role.color}" oninput="updateRoleColor('${role.id}',this.value)" title="Warna"/>
      <button class="role-del" onclick="deleteRole('${role.id}')" title="Hapus">✕</button>
    `;
    list.appendChild(row);
  });
}

function addRole() {
  const nm = document.getElementById('newRoleInput');
  const cl = document.getElementById('newRoleColor');
  const name = nm.value.trim();
  if (!name) { nm.focus(); return; }
  S.roles.push({ id: 'r_' + Date.now(), name, color: cl.value });
  nm.value = '';
  renderRoleList();
  toast('Role ditambahkan!', 'success');
}

function deleteRole(id) {
  if (S.staff.some(s => s.roleId === id)) {
    toast('⚠️ Role ini masih dipakai staff. Ganti role mereka dulu.', 'error');
    return;
  }
  if (!confirm('Hapus role ini?')) return;
  S.roles = S.roles.filter(r => r.id !== id);
  renderRoleList();
}

function updateRoleColor(id, color) {
  const r = S.roles.find(r => r.id === id);
  if (r) r.color = color;
}

// ════════════════════════════════════════════
//  STAFF MODAL
// ════════════════════════════════════════════
function openAddStaff(parentId) {
  editingId = null;
  document.getElementById('staffModalTitle').textContent = '➕ Tambah Staff';
  clearStaffForm();
  fillRoleSelect();
  fillParentSelect(null);
  if (parentId) document.getElementById('f-parent').value = parentId;
  openModal('staffModal');
}

function openEditStaff(id) {
  const s = S.staff.find(x => x.id === id);
  if (!s) return;
  editingId = id;
  document.getElementById('staffModalTitle').textContent = '✏️ Edit Staff';
  fillRoleSelect();
  fillParentSelect(id);
  v('f-name', s.name);
  v('f-role', s.roleId);
  v('f-dc', s.discord || '');
  v('f-rb', s.roblox || '');
  v('f-parent', s.parentId || '');
  v('f-avatar', s.customAvatar || '');
  v('f-note', s.note || '');

  // Show roblox preview if we have data
  if (s.robloxAvatar || s.robloxDisplayName) {
    document.getElementById('rbPreview').classList.remove('hidden');
    document.getElementById('rbResult').classList.remove('hidden');
    document.getElementById('rbLoading').classList.add('hidden');
    const img = document.getElementById('rbAvatar');
    img.src = s.robloxAvatar || '';
    img.style.display = s.robloxAvatar ? 'block' : 'none';
    document.getElementById('rbDisplay').textContent = s.robloxDisplayName || s.roblox;
    document.getElementById('rbUser').textContent = '@' + s.roblox;
  } else {
    document.getElementById('rbPreview').classList.add('hidden');
  }
  openModal('staffModal');
}

function clearStaffForm() {
  ['f-name','f-dc','f-rb','f-avatar','f-note'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  document.getElementById('rbPreview').classList.add('hidden');
  document.getElementById('rbResult').classList.add('hidden');
  document.getElementById('rbLoading').classList.add('hidden');
}

function fillRoleSelect() {
  const sel = document.getElementById('f-role');
  sel.innerHTML = S.roles.map(r => `<option value="${r.id}">${r.name}</option>`).join('');
}

function fillParentSelect(excludeId) {
  const sel = document.getElementById('f-parent');
  sel.innerHTML = '<option value="">— Root (tidak ada atasan) —</option>';
  S.staff.filter(s => s.id !== excludeId).forEach(s => {
    const role = S.roles.find(r => r.id === s.roleId);
    sel.innerHTML += `<option value="${s.id}">${s.name}${role ? ' — ' + role.name : ''}</option>`;
  });
}

function saveStaff() {
  const name = gv('f-name').trim();
  if (!name) { document.getElementById('f-name').focus(); toast('⚠️ Nama harus diisi!', 'error'); return; }

  const rbResult = document.getElementById('rbResult');
  const hasRb = !rbResult.classList.contains('hidden');

  const data = {
    name,
    roleId: gv('f-role'),
    discord: gv('f-dc').trim(),
    roblox: gv('f-rb').trim(),
    robloxDisplayName: hasRb ? document.getElementById('rbDisplay').textContent : '',
    robloxAvatar: hasRb ? (document.getElementById('rbAvatar').src || '') : '',
    customAvatar: gv('f-avatar').trim(),
    parentId: gv('f-parent') || null,
    note: gv('f-note').trim(),
  };

  // Validate no circular parent
  if (data.parentId && editingId) {
    if (wouldCauseLoop(editingId, data.parentId)) {
      toast('⚠️ Parent ini akan menyebabkan loop hierarki!', 'error');
      return;
    }
  }

  if (editingId) {
    const idx = S.staff.findIndex(s => s.id === editingId);
    if (idx >= 0) S.staff[idx] = { ...S.staff[idx], ...data };
    toast('✅ Staff diperbarui!', 'success');
  } else {
    S.staff.push({ id: 's_' + Date.now(), ...data });
    toast('✅ Staff ditambahkan!', 'success');
  }

  saveState();
  renderCanvas();
  closeModal('staffModal');
  editingId = null;
}

function wouldCauseLoop(staffId, newParentId) {
  let cur = newParentId;
  const visited = new Set();
  while (cur) {
    if (cur === staffId) return true;
    if (visited.has(cur)) return true;
    visited.add(cur);
    const parent = S.staff.find(s => s.id === cur);
    cur = parent ? parent.parentId : null;
  }
  return false;
}

function confirmDelete(id) {
  const s = S.staff.find(x => x.id === id);
  if (!s) return;
  const kids = S.staff.filter(x => x.parentId === id);
  const msg = kids.length
    ? `Hapus "${s.name}"? ${kids.length} staff di bawahnya akan jadi root.`
    : `Hapus "${s.name}"?`;
  if (!confirm(msg)) return;
  S.staff.forEach(x => { if (x.parentId === id) x.parentId = null; });
  S.staff = S.staff.filter(x => x.id !== id);
  saveState();
  renderCanvas();
  toast('🗑️ Staff dihapus.', 'success');
}

// ════════════════════════════════════════════
//  ROBLOX LOOKUP
// ════════════════════════════════════════════
async function lookupRoblox() {
  const uname = gv('f-rb').trim();
  if (!uname) { toast('⚠️ Isi username Roblox dulu!', 'error'); return; }

  if (rbCache[uname.toLowerCase()]) {
    applyRbResult(rbCache[uname.toLowerCase()]);
    return;
  }

  document.getElementById('rbPreview').classList.remove('hidden');
  document.getElementById('rbLoading').classList.remove('hidden');
  document.getElementById('rbResult').classList.add('hidden');

  try {
    // Primary Roblox API
    const res = await fetch(`https://api.roblox.com/users/get-by-username?username=${encodeURIComponent(uname)}`);
    if (!res.ok) throw new Error('Not found');
    const data = await res.json();
    if (!data.Id) throw new Error('No ID');

    // Avatar headshot
    let avatarUrl = '';
    try {
      const avRes = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${data.Id}&size=150x150&format=Png&isCircular=true`);
      const avData = await avRes.json();
      avatarUrl = avData?.data?.[0]?.imageUrl || '';
    } catch (_) {}

    const result = { displayName: data.Username || uname, username: data.Username || uname, avatarUrl };
    rbCache[uname.toLowerCase()] = result;
    applyRbResult(result);
  } catch (err) {
    // Fallback: show username without avatar
    const fallback = { displayName: uname, username: uname, avatarUrl: '' };
    rbCache[uname.toLowerCase()] = fallback;
    applyRbResult(fallback);
    toast('⚠️ Avatar tidak ditemukan, username tetap disimpan.', 'error');
  }
}

function applyRbResult(data) {
  document.getElementById('rbLoading').classList.add('hidden');
  document.getElementById('rbResult').classList.remove('hidden');
  const img = document.getElementById('rbAvatar');
  if (data.avatarUrl) { img.src = data.avatarUrl; img.style.display = 'block'; }
  else img.style.display = 'none';
  document.getElementById('rbDisplay').textContent = data.displayName;
  document.getElementById('rbUser').textContent = '@' + data.username;
}

function clearRoblox() {
  document.getElementById('rbPreview').classList.add('hidden');
  document.getElementById('rbResult').classList.add('hidden');
  document.getElementById('f-rb').value = '';
}

// ════════════════════════════════════════════
//  SEARCH
// ════════════════════════════════════════════
function doSearch() {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const container = document.getElementById('searchResults');
  container.innerHTML = '';

  if (!q) return;

  const results = S.staff.filter(s =>
    s.name.toLowerCase().includes(q) ||
    (s.discord || '').toLowerCase().includes(q) ||
    (s.roblox || '').toLowerCase().includes(q) ||
    (S.roles.find(r => r.id === s.roleId)?.name || '').toLowerCase().includes(q)
  );

  if (!results.length) {
    container.innerHTML = '<div class="sr-empty">Tidak ada hasil ditemukan</div>';
    return;
  }

  results.forEach(s => {
    const role = S.roles.find(r => r.id === s.roleId) || { name: '—', color: '#00d4ff' };
    const item = document.createElement('div');
    item.className = 'sr-item';
    const avSrc = s.robloxAvatar || s.customAvatar;
    const avHTML = avSrc
      ? `<div class="sr-av"><img src="${avSrc}" onerror="this.parentElement.innerHTML='${(s.name[0]||'?').toUpperCase()}'"/></div>`
      : `<div class="sr-av">${(s.name[0] || '?').toUpperCase()}</div>`;
    item.innerHTML = `
      ${avHTML}
      <div class="sr-info">
        <div class="sr-name">${s.name}</div>
        <div class="sr-role" style="color:${role.color}">${role.name}${s.discord ? ' · @' + s.discord : ''}</div>
      </div>
      <button class="btn-ghost sm" onclick="openEditStaff('${s.id}');closeModal('searchModal')">Edit</button>
    `;
    container.appendChild(item);
  });
}

// ════════════════════════════════════════════
//  STATS
// ════════════════════════════════════════════
function buildStats() {
  const body = document.getElementById('statsBody');
  const total = S.staff.length;
  const roots = S.staff.filter(s => !s.parentId).length;
  const maxDepth = getMaxDepth();

  const roleCounts = {};
  S.staff.forEach(s => {
    roleCounts[s.roleId] = (roleCounts[s.roleId] || 0) + 1;
  });

  const rolesSorted = S.roles
    .filter(r => roleCounts[r.id])
    .sort((a, b) => (roleCounts[b.id] || 0) - (roleCounts[a.id] || 0));

  const maxCount = rolesSorted.length ? (roleCounts[rolesSorted[0].id] || 1) : 1;

  body.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-num">${total}</div>
        <div class="stat-lbl">Total Staff</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${S.roles.filter(r => roleCounts[r.id]).length}</div>
        <div class="stat-lbl">Role Aktif</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${maxDepth}</div>
        <div class="stat-lbl">Kedalaman Tree</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${roots}</div>
        <div class="stat-lbl">Root Node</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${S.staff.filter(s => s.roblox).length}</div>
        <div class="stat-lbl">Punya Roblox</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${S.staff.filter(s => s.discord).length}</div>
        <div class="stat-lbl">Punya Discord</div>
      </div>
    </div>
    <div>
      <div style="font-size:12px;font-weight:700;color:var(--tx2);text-transform:uppercase;letter-spacing:1px;margin-bottom:10px">Distribusi Role</div>
      <div class="stats-roles">
        ${rolesSorted.map(r => `
          <div class="stats-role-row">
            <span class="srl-name" style="color:${r.color}">${r.name}</span>
            <div class="srl-bar-wrap">
              <div class="srl-bar" style="width:${Math.round((roleCounts[r.id]||0)/maxCount*100)}%;background:${r.color}"></div>
            </div>
            <span class="srl-count">${roleCounts[r.id] || 0}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function getMaxDepth() {
  const map = {};
  S.staff.forEach(s => { map[s.id] = { ...s, children: [] }; });
  S.staff.forEach(s => { if (s.parentId && map[s.parentId]) map[s.parentId].children.push(map[s.id]); });
  const roots = S.staff.filter(s => !s.parentId || !map[s.parentId]);
  function depth(node) {
    if (!node.children.length) return 1;
    return 1 + Math.max(...node.children.map(depth));
  }
  return roots.length ? Math.max(...roots.map(r => depth(map[r.id]))) : 0;
}

// ════════════════════════════════════════════
//  EXPORT
// ════════════════════════════════════════════
function initExportOpts() {
  document.querySelectorAll('.exp-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.exp-opt').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      S.exportRes = btn.dataset.res;
    });
  });
}

async function doExport() {
  if (!S.staff.length) { toast('⚠️ Tidak ada staff untuk di-export!', 'error'); return; }

  const btn = document.getElementById('expBtn');
  const prog = document.getElementById('expProgress');
  btn.disabled = true;
  prog.classList.remove('hidden');

  const scaleMap = { '1080': 2, '1440': 2.67, '4k': 4 };
  const scale = scaleMap[S.exportRes] || 2;
  const fname = (S.orgName || 'StaffFamilia').replace(/\s+/g, '_') + '_' + S.exportRes + 'p.png';

  try {
    const canvas = document.getElementById('canvas');
    const result = await html2canvas(canvas, {
      scale,
      useCORS: true,
      allowTaint: true,
      backgroundColor: null,
      logging: false,
      imageTimeout: 15000,
    });
    const link = document.createElement('a');
    link.href = result.toDataURL('image/png', 1.0);
    link.download = fname;
    link.click();
    toast('✅ Export berhasil!', 'success');
  } catch (e) {
    toast('❌ Export gagal: ' + e.message, 'error');
  }

  btn.disabled = false;
  prog.classList.add('hidden');
  closeModal('exportModal');
}

// ════════════════════════════════════════════
//  JSON IMPORT / EXPORT
// ════════════════════════════════════════════
function exportJSON() {
  const json = JSON.stringify(S, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'StaffFamilia_backup.json';
  a.click();
  toast('📤 Data diekspor!', 'success');
}

function importJSON() {
  document.getElementById('importFile').click();
}

// ════════════════════════════════════════════
//  ZOOM
// ════════════════════════════════════════════
function zoomIn() { zoom = Math.min(zoom + 0.15, 2.5); applyZoom(); }
function zoomOut() { zoom = Math.max(zoom - 0.15, 0.3); applyZoom(); }
function zoomReset() { zoom = 1; applyZoom(); }
function applyZoom() {
  document.getElementById('canvas').style.transform = `scale(${zoom})`;
  document.getElementById('zoomLabel').textContent = Math.round(zoom * 100) + '%';
}

// ════════════════════════════════════════════
//  RESET
// ════════════════════════════════════════════
function resetAll() {
  if (!confirm('Reset SEMUA data termasuk staff dan settings? Tidak bisa dibatalkan!')) return;
  localStorage.removeItem('sfe_v2');
  localStorage.removeItem('sfe_tut_done');
  location.reload();
}

// ════════════════════════════════════════════
//  TUTORIAL
// ════════════════════════════════════════════
function initTutorial() {
  if (!localStorage.getItem('sfe_tut_done')) {
    tutStep = 1;
    openModal('tutModal');
    updateTut();
  }
  document.getElementById('tutNext').addEventListener('click', () => {
    if (tutStep >= TOTAL_TUT) closeTut();
    else { tutStep++; updateTut(); }
  });
  document.getElementById('tutSkip').addEventListener('click', closeTut);
}

function buildTutDots() {
  const dots = document.getElementById('tutDots');
  dots.innerHTML = '';
  for (let i = 1; i <= TOTAL_TUT; i++) {
    const d = document.createElement('div');
    d.className = 'tut-dot' + (i === tutStep ? ' active' : '');
    dots.appendChild(d);
  }
}

function updateTut() {
  document.querySelectorAll('.tut-step').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.s) === tutStep);
  });
  buildTutDots();
  document.getElementById('tutNext').textContent = tutStep >= TOTAL_TUT ? '✅ Mulai' : 'Lanjut →';
}

function closeTut() {
  if (document.getElementById('tutNSA').checked) localStorage.setItem('sfe_tut_done', '1');
  closeModal('tutModal');
}

function bindHelp() {
  document.getElementById('helpFab').addEventListener('click', () => {
    tutStep = 1;
    updateTut();
    openModal('tutModal');
  });
}

// ════════════════════════════════════════════
//  CONTEXT MENU
// ════════════════════════════════════════════
function showCtx(x, y, staffId) {
  closeCtx();
  const menu = document.getElementById('ctxMenu');
  menu.innerHTML = `
    <div class="ctx-item" onclick="openEditStaff('${staffId}');closeCtx()">✏️ Edit Staff</div>
    <div class="ctx-item" onclick="openAddStaff('${staffId}');closeCtx()">➕ Tambah Child</div>
    <div class="ctx-sep"></div>
    <div class="ctx-item" onclick="duplicateStaff('${staffId}');closeCtx()">📋 Duplikat</div>
    <div class="ctx-sep"></div>
    <div class="ctx-item danger" onclick="confirmDelete('${staffId}');closeCtx()">🗑️ Hapus</div>
  `;
  // Position safely within viewport
  const vw = window.innerWidth, vh = window.innerHeight;
  const mw = 180, mh = 160;
  menu.style.left = Math.min(x, vw - mw - 10) + 'px';
  menu.style.top = Math.min(y, vh - mh - 10) + 'px';
  menu.classList.remove('hidden');
}

function closeCtx(e) {
  if (e && e.target.closest('.ctx-menu')) return;
  document.getElementById('ctxMenu').classList.add('hidden');
}

function duplicateStaff(id) {
  const src = S.staff.find(s => s.id === id);
  if (!src) return;
  const copy = { ...src, id: 's_' + Date.now(), name: src.name + ' (copy)' };
  S.staff.push(copy);
  saveState();
  renderCanvas();
  toast('📋 Staff diduplikat!', 'success');
}

// ════════════════════════════════════════════
//  MODAL HELPERS
// ════════════════════════════════════════════
function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function initCloseButtons() {
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll('.overlay').forEach(ov => {
    ov.addEventListener('click', e => {
      if (e.target === ov) closeModal(ov.id);
    });
  });
}

function onKey(e) {
  if (e.key === 'Escape') {
    document.querySelectorAll('.overlay:not(.hidden)').forEach(ov => closeModal(ov.id));
    closeCtx();
  }
}

// ════════════════════════════════════════════
//  TABS
// ════════════════════════════════════════════
function initTabs() {
  document.querySelectorAll('.tabs').forEach(tabGroup => {
    tabGroup.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        tabGroup.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const paneId = 'pane-' + tab.dataset.tab;
        const modal = tab.closest('.modal');
        modal.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
        const pane = modal.querySelector('#' + paneId);
        if (pane) pane.classList.add('active');
      });
    });
  });
}

// ════════════════════════════════════════════
//  FILE INPUTS
// ════════════════════════════════════════════
function initFileInputs() {
  // Logo upload
  document.getElementById('logoUpBtn').addEventListener('click', () => document.getElementById('logoFile').click());
  document.getElementById('logoFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    readFile(file, url => {
      S.orgLogo = url;
      const lp = document.getElementById('logoPrev');
      lp.src = url; lp.style.display = 'inline-block';
      document.getElementById('logoRemBtn').style.display = 'inline-block';
    });
  });

  // BG image
  document.getElementById('bgImgBtn').addEventListener('click', () => document.getElementById('bgImgFile').click());
  document.getElementById('bgImgFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    readFile(file, url => { S.bgImage = url; });
  });

  // JSON import
  document.getElementById('importFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data.staff || !data.roles) throw new Error('Format tidak valid');
        Object.assign(S, data);
        saveState();
        renderCanvas();
        closeModal('settModal');
        toast('✅ Data berhasil diimport!', 'success');
      } catch (err) {
        toast('❌ Import gagal: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
}

function readFile(file, cb) {
  const reader = new FileReader();
  reader.onload = e => cb(e.target.result);
  reader.readAsDataURL(file);
}

// ════════════════════════════════════════════
//  TOAST
// ════════════════════════════════════════════
function toast(msg, type) {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = 'toast ' + (type || '');
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => {
    t.classList.add('fade-out');
    t.addEventListener('animationend', () => t.remove());
  }, 2800);
}

// ════════════════════════════════════════════
//  UTILS
// ════════════════════════════════════════════
function hexA(hex, alpha) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0,2),16);
  const g = parseInt(h.slice(2,4),16);
  const b = parseInt(h.slice(4,6),16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function shade(hex, amt) {
  const h = hex.replace('#','');
  const r = Math.max(0, Math.min(255, parseInt(h.slice(0,2),16)+amt));
  const g = Math.max(0, Math.min(255, parseInt(h.slice(2,4),16)+amt));
  const b = Math.max(0, Math.min(255, parseInt(h.slice(4,6),16)+amt));
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
}

// DOM helpers
function v(id, val, checked) {
  const el = document.getElementById(id);
  if (!el) return;
  if (checked !== undefined) { el.checked = !!checked; return; }
  if (val !== undefined && val !== null) el.value = val;
}
function gv(id) { const el = document.getElementById(id); return el ? el.value : ''; }
function gc(id) { const el = document.getElementById(id); return el ? el.checked : false; }

// ════════════════════════════════════════════
//  BOOT
// ════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', init);