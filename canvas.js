/* ═══════════════════════════════════════════════════════
   STAFF FAMILIA EDITOR — canvas.js
   Part 5/5 | Canvas engine: zoom/pan, drag/scale/rotate,
   snap-to-grid, smart guides, SVG connectors (4 types),
   auto-layout, aspect ratio, rubber-band selection
   GitHub: balaiyasajerasi/Staff-Familia-Editor
═══════════════════════════════════════════════════════ */

'use strict';

const SFECanvas = (function () {

  /* ── Constants ── */
  const CARD_W         = 172;
  const CARD_H_EST     = 220;
  const LEVEL_GAP_Y    = 80;
  const SIBLING_GAP_X  = 24;
  const CANVAS_BASE_W  = 1200;
  const CANVAS_PAD_TOP = 200;
  const GUIDE_THRESH   = 8;
  const ZOOM_STEP      = 0.12;
  const ZOOM_MIN       = 0.2;
  const ZOOM_MAX       = 3.0;

  /* ── Runtime state ── */
  let _zoom      = 1;
  let _tool      = 'select';
  let _isPanning = false;
  let _panStart  = { x: 0, y: 0 };
  let _scrollSt  = { x: 0, y: 0 };
  let _dragging  = null;
  let _scaling   = null;
  let _rotating  = null;
  let _selBox    = null;
  let _selIds    = new Set();
  let _getS      = null;
  let _setS      = null;
  let _API       = null;
  let _lastTouchD = 0;

  /* ── DOM refs ── */
  let $canvas, $scroll, $bg, $grid, $svg, $guides, $cards, $empty, $wm, $css;

  /* ════════════════════════════════════════
     INIT
  ════════════════════════════════════════ */
  function init(api, getState, setState) {
    _API  = api;
    _getS = getState;
    _setS = setState;

    $canvas  = document.getElementById('sfeCanvas');
    $scroll  = document.getElementById('canvasScroll');
    $bg      = document.getElementById('cvBg');
    $grid    = document.getElementById('cvGrid');
    $svg     = document.getElementById('cvSVG');
    $guides  = document.getElementById('cvGuides');
    $cards   = document.getElementById('cvCards');
    $empty   = document.getElementById('cvEmpty');
    $wm      = document.getElementById('cvWatermark');
    $css     = document.getElementById('cvCustomCSS');

    if (!$canvas) return;

    $canvas.addEventListener('mousedown',   _onCanvasMD);
    $canvas.addEventListener('contextmenu', _onCanvasCtx);
    $scroll.addEventListener('wheel',       _onWheel, { passive: false });
    $scroll.addEventListener('mousemove',   _onScrollMM);
    document.addEventListener('mousemove',  _onDocMM);
    document.addEventListener('mouseup',    _onDocMU);

    /* Touch */
    $canvas.addEventListener('touchstart',  _onTouchStart,  { passive: false });
    document.addEventListener('touchmove',  _onTouchMove,   { passive: false });
    document.addEventListener('touchend',   _onTouchEnd);

    _bindFloatBar();
  }

  /* ════════════════════════════════════════
     FULL RENDER — call after any state change
  ════════════════════════════════════════ */
  function render() {
    if (!$canvas) return;
    const S = _getS();
    _applyVars(S);
    applyBackground(S.canvasBg);
    _applyGrid(S);
    applyAspectRatio(S.aspectRatio);
    _renderHeader(S);
    _renderCards(S);
    _drawConnectors(S);
    _renderWatermark(S);
    if ($css) $css.textContent = S.customCSS || '';
    _toggleEmpty(S.staff.length === 0);
    if (typeof SFEUI !== 'undefined') {
      SFEUI.updateStaffCount(S.staff.length);
      SFEUI.updateGridBtn(S.showGrid);
    }
  }

  /* ════════════════════════════════════════
     CSS VARS
  ════════════════════════════════════════ */
  function _applyVars(S) {
    document.documentElement.style.setProperty('--card-r', (S.cardRadius || 14) + 'px');
  }

  /* ════════════════════════════════════════
     ASPECT RATIO
  ════════════════════════════════════════ */
  function applyAspectRatio(arId) {
    if (!$canvas || !_API) return;
    const S  = _getS();
    const ar = _API.aspectRatios.find(function (x) { return x.id === arId; }) || _API.aspectRatios[0];
    let w, h;
    if (ar.id === 'custom') {
      w = S.arCustomW || 1600;
      h = S.arCustomH || 900;
    } else {
      w = CANVAS_BASE_W;
      h = Math.round(CANVAS_BASE_W * ar.h / ar.w);
    }
    $canvas.style.width  = w + 'px';
    $canvas.style.height = h + 'px';
    $canvas.dataset.w = w;
    $canvas.dataset.h = h;
    if ($svg) {
      $svg.setAttribute('width',   w);
      $svg.setAttribute('height',  h);
      $svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    }
    if (typeof SFEUI !== 'undefined') {
      SFEUI.updateARDisplay(ar.id === 'custom' ? w + '×' + h : ar.label);
    }
    setTimeout(function () { _drawConnectors(_getS()); }, 60);
  }

  /* ════════════════════════════════════════
     BACKGROUND
  ════════════════════════════════════════ */
  function applyBackground(bgId) {
    if (!$bg || !_API) return;
    const S  = _getS();
    const bg = _API.canvasBackgrounds.find(function (x) { return x.id === bgId; });
    if (!bg) return;
    if (bg.type === 'css')   $bg.style.background = bg.value;
    if (bg.type === 'color') $bg.style.background = S.bgColor || '#0a0f1e';
    if (bg.type === 'image') $bg.style.background = S.bgImage
      ? 'url(' + S.bgImage + ') center/cover no-repeat'
      : '#0a0f1e';
  }

  /* ════════════════════════════════════════
     GRID
  ════════════════════════════════════════ */
  function _applyGrid(S) {
    if (!$grid) return;
    const sz = S.gridSize || 24;
    $grid.style.backgroundSize = sz + 'px ' + sz + 'px';
    $grid.classList.toggle('visible', !!S.showGrid);
  }

  /* ════════════════════════════════════════
     CANVAS HEADER
  ════════════════════════════════════════ */
  function _renderHeader(S) {
    const logo    = document.getElementById('cvLogo');
    const orgName = document.getElementById('cvOrgName');
    const tagline = document.getElementById('cvTagline');
    const count   = document.getElementById('cvCount');
    if (logo) {
      if (S.orgLogo) { logo.src = S.orgLogo; logo.style.display = 'block'; }
      else { logo.src = ''; logo.style.display = 'none'; }
    }
    if (orgName) orgName.textContent = S.orgName   || '';
    if (tagline) tagline.textContent = S.tagline   || '';
    if (count) {
      const show = S.showCount && S.staff.length > 0;
      count.style.display = show ? 'block' : 'none';
      if (show) {
        const roles = new Set(S.staff.map(function (s) { return s.roleId; })).size;
        count.textContent = S.staff.length + ' Anggota · ' + roles + ' Role';
      }
    }
    if (typeof SFEUI !== 'undefined') SFEUI.updateOrgName(S.orgName);
  }

  /* ════════════════════════════════════════
     WATERMARK
  ════════════════════════════════════════ */
  function _renderWatermark(S) {
    if (!$wm) return;
    $wm.style.display = S.showWatermark ? 'block' : 'none';
    $wm.textContent   = S.watermarkText || 'Created by Staff Familia Editor';
  }

  /* ════════════════════════════════════════
     CARDS RENDER
  ════════════════════════════════════════ */
  function _renderCards(S) {
    if (!$cards) return;
    const existing = {};
    $cards.querySelectorAll('.sfe-card').forEach(function (el) {
      existing[el.dataset.id] = el;
    });
    const keep = new Set(S.staff.map(function (s) { return s.id; }));
    Object.keys(existing).forEach(function (id) {
      if (!keep.has(id)) existing[id].remove();
    });
    S.staff.forEach(function (s) {
      let el = existing[s.id];
      if (!el) {
        el = _createCard(s, S);
        $cards.appendChild(el);
      } else {
        _updateCard(el, s, S);
      }
      if (s.x !== undefined && s.y !== undefined) {
        el.style.left      = s.x + 'px';
        el.style.top       = s.y + 'px';
        el.style.transform = _buildTr(s);
      }
    });
  }

  function _buildTr(s) {
    const sx = s.scaleX || 1, sy = s.scaleY || 1;
    const r  = s.rotate  || 0;
    let tr = '';
    if (sx !== 1 || sy !== 1) tr += 'scale(' + sx + ',' + sy + ') ';
    if (r  !== 0)             tr += 'rotate(' + r + 'deg)';
    return tr.trim();
  }

  /* ── Create card element ── */
  function _createCard(s, S) {
    const el = document.createElement('div');
    el.className  = 'sfe-card';
    el.dataset.id = s.id;
    el.tabIndex   = 0;
    _updateCard(el, s, S);
    el.addEventListener('mousedown',   function (e) { _onCardMD(e, s.id); });
    el.addEventListener('touchstart',  function (e) { _onCardTouch(e, s.id); }, { passive: false });
    el.addEventListener('click',       function (e) { _onCardClick(e, s.id); });
    el.addEventListener('contextmenu', function (e) { _onCardCtx(e, s.id); });
    el.addEventListener('dblclick',    function ()  { SFEApp.openEditStaff(s.id); });
    el.addEventListener('keydown',     function (e) {
      if (e.key === 'Enter')                          SFEApp.openEditStaff(s.id);
      if (e.key === 'Delete' || e.key === 'Backspace') SFEApp.deleteSelected();
    });
    return el;
  }

  /* ── Update card content ── */
  function _updateCard(el, s, S) {
    const role  = S.roles.find(function (r) { return r.id === s.roleId; }) || { name: '—', color: '#888' };
    const style = s.cardStyle || S.cardStyle || 'glass';
    el.dataset.id    = s.id;
    el.dataset.style = style;
    el.classList.toggle('is-root',  !s.parentId);
    el.classList.toggle('locked',   !!s.locked);
    el.classList.toggle('selected', _selIds.has(s.id));

    const accent = s.cardColor || role.color || '#00d4ff';
    el.style.setProperty('--card-accent',    accent);
    el.style.setProperty('--card-accent-bg', _hexA(accent, 0.12));

    const badge = S.showBadge
      ? '<div class="card-badge" style="color:' + role.color + ';background:' + _hexA(role.color, 0.12) + ';border-color:' + _hexA(role.color, 0.35) + '">' + _esc(role.name) + '</div>'
      : '';

    let socials = '';
    if (S.showSocials && (s.discord || s.roblox)) {
      socials = '<div class="card-socials">';
      if (s.discord) socials += '<div class="card-social-row"><span class="cs-icon" style="color:#5865F2"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.077.077 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/></svg></span><span class="cs-val">' + _esc(s.discord) + '</span></div>';
      if (s.roblox)  socials += '<div class="card-social-row"><span class="cs-icon">🎮</span><span class="cs-val">@' + _esc(s.roblox) + '</span></div>';
      socials += '</div>';
    }

    const note = S.showNotes && s.note
      ? '<div class="card-note">' + _esc(s.note) + '</div>'
      : '';

    const av = s.avatar
      ? '<div class="card-av-wrap"><img class="card-av" src="' + s.avatar + '" alt="' + _esc(s.name) + '" onerror="this.style.display=\'none\'"/></div>'
      : (function () {
          const ini = (s.name || '?').split(' ').map(function (w) { return w[0] || ''; }).join('').toUpperCase().slice(0, 2);
          return '<div class="card-av-wrap"><div class="card-initials" style="background:linear-gradient(135deg,' + accent + ',' + _shade(accent, -40) + ')">' + _esc(ini) + '</div></div>';
        })();

    el.innerHTML =
      '<div class="card-actions">' +
        '<button class="ca-btn ca-edit"  data-act="edit"   title="Edit">✏️</button>' +
        '<button class="ca-btn ca-lock"  data-act="lock"   title="Lock">🔒</button>' +
        '<button class="ca-btn ca-del"   data-act="delete" title="Hapus">🗑️</button>' +
      '</div>' +
      av +
      '<div class="card-name">' + _esc(s.name) + '</div>' +
      badge + socials + note +
      '<div class="card-handles hidden">' +
        '<div class="ch-outline"></div>' +
        '<div class="ch-rotate-line"></div>' +
        '<div class="ch-rotate"></div>' +
        '<div class="ch-scale tl" data-h="tl"></div>' +
        '<div class="ch-scale tm" data-h="tm"></div>' +
        '<div class="ch-scale tr" data-h="tr"></div>' +
        '<div class="ch-scale ml" data-h="ml"></div>' +
        '<div class="ch-scale mr" data-h="mr"></div>' +
        '<div class="ch-scale bl" data-h="bl"></div>' +
        '<div class="ch-scale bm" data-h="bm"></div>' +
        '<div class="ch-scale br" data-h="br"></div>' +
      '</div>';

    /* Bind action buttons */
    el.querySelectorAll('.ca-btn').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === 'edit')   SFEApp.openEditStaff(s.id);
        if (act === 'delete') SFEApp.confirmDelete(s.id);
        if (act === 'lock')   SFEApp.toggleLock(s.id);
      });
    });

    /* Bind scale handles */
    el.querySelectorAll('.ch-scale').forEach(function (h) {
      h.addEventListener('mousedown', function (e) { _onScaleMD(e, s.id, h.dataset.h); });
    });

    /* Bind rotate handle */
    const rh = el.querySelector('.ch-rotate');
    if (rh) rh.addEventListener('mousedown', function (e) { _onRotateMD(e, s.id); });
  }

  /* ════════════════════════════════════════
     SELECTION
  ════════════════════════════════════════ */
  function selectCard(id, multi) {
    if (!multi) _selIds.clear();
    if (id) _selIds.add(id);
    _applySelect();
    if (typeof SFEUI === 'undefined') return;
    if (id) {
      const el = $cards && $cards.querySelector('[data-id="' + id + '"]');
      if (el) SFEUI.showFloatBar(el);
    } else {
      SFEUI.hideFloatBar();
    }
  }

  function clearSelection() {
    _selIds.clear();
    _applySelect();
    if (typeof SFEUI !== 'undefined') SFEUI.hideFloatBar();
  }

  function selectAll() {
    _getS().staff.forEach(function (s) { _selIds.add(s.id); });
    _applySelect();
  }

  function getSelectedIds() { return Array.from(_selIds); }

  function _applySelect() {
    if (!$cards) return;
    $cards.querySelectorAll('.sfe-card').forEach(function (el) {
      const sel = _selIds.has(el.dataset.id);
      el.classList.toggle('selected', sel);
      const handles = el.querySelector('.card-handles');
      if (handles) handles.classList.toggle('hidden', !sel);
    });
    if (_selIds.size === 1 && typeof SFEUI !== 'undefined') {
      const id = Array.from(_selIds)[0];
      const el = $cards && $cards.querySelector('[data-id="' + id + '"]');
      if (el) SFEUI.showFloatBar(el);
    } else if (_selIds.size === 0 && typeof SFEUI !== 'undefined') {
      SFEUI.hideFloatBar();
    }
  }

  /* ════════════════════════════════════════
     CARD MOUSEDOWN → drag
  ════════════════════════════════════════ */
  function _onCardMD(e, id) {
    if (e.button !== 0) return;
    if (e.target.closest('.ca-btn,.ch-scale,.ch-rotate')) return;
    e.stopPropagation();
    const S = _getS();
    const s = S.staff.find(function (x) { return x.id === id; });
    if (!s || s.locked) return;
    if (!_selIds.has(id)) selectCard(id, e.shiftKey || e.ctrlKey || e.metaKey);
    const cp = _cp(e.clientX, e.clientY);
    const orig = {};
    Array.from(_selIds).forEach(function (sid) {
      const sc = S.staff.find(function (x) { return x.id === sid; });
      if (sc) orig[sid] = { x: sc.x || 0, y: sc.y || 0 };
    });
    _dragging = { ids: Array.from(_selIds), startX: cp.x, startY: cp.y, orig: orig };
    $canvas.style.cursor = 'grabbing';
  }

  function _onCardTouch(e, id) {
    if (e.touches.length !== 1) return;
    e.preventDefault();
    const t = e.touches[0];
    _onCardMD({ button: 0, clientX: t.clientX, clientY: t.clientY, stopPropagation: function(){}, shiftKey: false, ctrlKey: false, metaKey: false, target: e.target }, id);
  }

  /* ════════════════════════════════════════
     SCALE MOUSEDOWN
  ════════════════════════════════════════ */
  function _onScaleMD(e, id, handle) {
    e.stopPropagation(); e.preventDefault();
    const S  = _getS();
    const s  = S.staff.find(function (x) { return x.id === id; });
    if (!s) return;
    const el = $cards.querySelector('[data-id="' + id + '"]');
    _scaling = {
      id, handle,
      startX: e.clientX, startY: e.clientY,
      origW:  el ? el.offsetWidth  / _zoom : CARD_W,
      origH:  el ? el.offsetHeight / _zoom : CARD_H_EST,
      origSX: s.scaleX || 1,
      origSY: s.scaleY || 1,
      origR:  s.rotate || 0,
    };
  }

  /* ════════════════════════════════════════
     ROTATE MOUSEDOWN
  ════════════════════════════════════════ */
  function _onRotateMD(e, id) {
    e.stopPropagation(); e.preventDefault();
    const S  = _getS();
    const s  = S.staff.find(function (x) { return x.id === id; });
    if (!s) return;
    const el   = $cards.querySelector('[data-id="' + id + '"]');
    const rect = el ? el.getBoundingClientRect() : null;
    _rotating = {
      id,
      cx:     rect ? rect.left + rect.width  / 2 : e.clientX,
      cy:     rect ? rect.top  + rect.height / 2 : e.clientY,
      startA: Math.atan2(e.clientY - (rect ? rect.top  + rect.height / 2 : e.clientY),
                         e.clientX - (rect ? rect.left + rect.width  / 2 : e.clientX)) * 180 / Math.PI,
      origR:  s.rotate || 0,
    };
  }

  /* ════════════════════════════════════════
     CANVAS MOUSEDOWN → pan or rubber-band
  ════════════════════════════════════════ */
  function _onCanvasMD(e) {
    if (e.button !== 0) return;
    if (e.target.closest('.sfe-card,.ch-scale,.ch-rotate')) return;
    clearSelection();
    if (_tool === 'pan') {
      _isPanning  = true;
      _panStart   = { x: e.clientX, y: e.clientY };
      _scrollSt   = { x: $scroll.scrollLeft, y: $scroll.scrollTop };
      $scroll.classList.add('panning');
      return;
    }
    const cp = _cp(e.clientX, e.clientY);
    _selBox  = { x0: cp.x, y0: cp.y };
    const box = document.getElementById('cvSelBox');
    if (box) {
      box.style.cssText = 'left:' + cp.x + 'px;top:' + cp.y + 'px;width:0;height:0;';
      box.classList.remove('hidden');
    }
  }

  function _onCanvasCtx(e) {
    if (e.target.closest('.sfe-card')) return;
    e.preventDefault();
    if (typeof SFEUI !== 'undefined') {
      SFEUI.showCtxMenu(e.clientX, e.clientY, [
        { icon: '➕', label: 'Tambah Staff',  action: function () { SFEApp.openAddStaff(null); } },
        { icon: '⊙',  label: 'Fit Canvas',    action: zoomFit },
        { sep: true },
        { icon: '⊞',  label: 'Auto-Layout',   action: function () { SFEApp.autoLayout(); } },
        { icon: '▦',  label: 'Toggle Grid',   action: function () { SFEApp.toggleGrid(); } },
      ]);
    }
  }

  /* ════════════════════════════════════════
     DOC MOUSEMOVE
  ════════════════════════════════════════ */
  function _onDocMM(e) {
    if (_dragging) { e.preventDefault(); _doDrag(e.clientX, e.clientY); return; }
    if (_scaling)  { e.preventDefault(); _doScale(e.clientX, e.clientY); return; }
    if (_rotating) { e.preventDefault(); _doRotate(e.clientX, e.clientY); return; }
    if (_isPanning) {
      e.preventDefault();
      $scroll.scrollLeft = _scrollSt.x - (e.clientX - _panStart.x);
      $scroll.scrollTop  = _scrollSt.y - (e.clientY - _panStart.y);
      return;
    }
    if (_selBox) {
      const cp  = _cp(e.clientX, e.clientY);
      _selBox.x1 = cp.x; _selBox.y1 = cp.y;
      const box = document.getElementById('cvSelBox');
      if (box) {
        const x = Math.min(_selBox.x0, cp.x), y = Math.min(_selBox.y0, cp.y);
        box.style.left   = x  + 'px'; box.style.top    = y  + 'px';
        box.style.width  = Math.abs(cp.x - _selBox.x0) + 'px';
        box.style.height = Math.abs(cp.y - _selBox.y0) + 'px';
      }
    }
  }

  function _onScrollMM(e) {
    if (typeof SFEUI !== 'undefined') {
      const cp = _cp(e.clientX, e.clientY);
      SFEUI.updateCursor(cp.x, cp.y);
    }
  }

  /* ════════════════════════════════════════
     DOC MOUSEUP
  ════════════════════════════════════════ */
  function _onDocMU() {
    if (_dragging) _finishDrag();
    if (_scaling)  _finishScale();
    if (_rotating) _finishRotate();
    if (_isPanning) { _isPanning = false; $scroll.classList.remove('panning'); }
    if (_selBox)   _finishSelBox();
    if ($canvas)   $canvas.style.cursor = '';
  }

  /* ════════════════════════════════════════
     DRAG
  ════════════════════════════════════════ */
  function _doDrag(cx, cy) {
    const cp   = _cp(cx, cy);
    const S    = _getS();
    const dx   = cp.x - _dragging.startX;
    const dy   = cp.y - _dragging.startY;
    const snap = S.snapToGrid;
    const grid = S.gridSize || 24;
    const cw   = parseInt($canvas.dataset.w, 10) || 1200;
    const ch   = parseInt($canvas.dataset.h, 10) || 675;
    const newPos = {};

    _dragging.ids.forEach(function (id) {
      const o = _dragging.orig[id];
      if (!o) return;
      let nx = o.x + dx, ny = o.y + dy;
      if (snap) { nx = Math.round(nx / grid) * grid; ny = Math.round(ny / grid) * grid; }
      nx = Math.max(0, Math.min(nx, cw - CARD_W));
      ny = Math.max(0, Math.min(ny, ch - CARD_H_EST));
      newPos[id] = { x: nx, y: ny };
      const el = $cards.querySelector('[data-id="' + id + '"]');
      if (el) { el.style.left = nx + 'px'; el.style.top = ny + 'px'; el.classList.add('dragging'); }
    });

    if (S.smartGuides && _dragging.ids.length === 1) {
      _showGuides(_dragging.ids[0], newPos[_dragging.ids[0]], S.staff);
    }
    _drawConnectors(S, newPos);
  }

  function _finishDrag() {
    const S    = _getS();
    const staff = S.staff.map(function (s) {
      if (!_dragging.ids.includes(s.id)) return s;
      const el = $cards && $cards.querySelector('[data-id="' + s.id + '"]');
      if (el) el.classList.remove('dragging');
      const nx = parseFloat(el ? el.style.left : s.x) || s.x || 0;
      const ny = parseFloat(el ? el.style.top  : s.y) || s.y || 0;
      return Object.assign({}, s, { x: nx, y: ny });
    });
    _dragging = null;
    _hideGuides();
    _setS({ staff: staff });
    _drawConnectors(_getS());
  }

  /* ════════════════════════════════════════
     SCALE
  ════════════════════════════════════════ */
  function _doScale(cx, cy) {
    if (!_scaling) return;
    const dx = (cx - _scaling.startX) / _zoom;
    const dy = (cy - _scaling.startY) / _zoom;
    const h  = _scaling.handle;
    let dScale = 0;
    if (h === 'br' || h === 'mr' || h === 'bm') dScale =  (dx + dy) / 2;
    else                                          dScale = -(dx + dy) / 2;
    const base = (_scaling.origW + _scaling.origH) / 2;
    let ns = Math.max(0.3, Math.min(3, _scaling.origSX + dScale / base));
    const el = $cards && $cards.querySelector('[data-id="' + _scaling.id + '"]');
    if (el) el.style.transform = 'scale(' + ns + ',' + ns + ')' + (_scaling.origR ? ' rotate(' + _scaling.origR + 'deg)' : '');
    _scaling._ns = ns;
    _drawConnectors(_getS());
  }

  function _finishScale() {
    if (!_scaling) return;
    const ns    = _scaling._ns !== undefined ? _scaling._ns : _scaling.origSX;
    const staff = _getS().staff.map(function (s) {
      return s.id === _scaling.id ? Object.assign({}, s, { scaleX: ns, scaleY: ns }) : s;
    });
    _scaling = null;
    _setS({ staff: staff });
  }

  /* ════════════════════════════════════════
     ROTATE
  ════════════════════════════════════════ */
  function _doRotate(cx, cy) {
    if (!_rotating) return;
    const a   = Math.atan2(cy - _rotating.cy, cx - _rotating.cx) * 180 / Math.PI;
    let   rot = (_rotating.origR + (a - _rotating.startA)) % 360;
    if (rot < 0) rot += 360;
    /* Snap to 45° */
    [0, 45, 90, 135, 180, 225, 270, 315].forEach(function (snap) {
      if (Math.abs(rot - snap) < 5) rot = snap;
    });
    const el = $cards && $cards.querySelector('[data-id="' + _rotating.id + '"]');
    if (el) {
      const s = _getS().staff.find(function (x) { return x.id === _rotating.id; });
      const sx = s ? (s.scaleX || 1) : 1;
      el.style.transform = 'scale(' + sx + ',' + sx + ') rotate(' + rot + 'deg)';
    }
    _rotating._rot = rot;
  }

  function _finishRotate() {
    if (!_rotating) return;
    const rot   = _rotating._rot !== undefined ? _rotating._rot : (_rotating.origR || 0);
    const staff = _getS().staff.map(function (s) {
      return s.id === _rotating.id ? Object.assign({}, s, { rotate: rot }) : s;
    });
    _rotating = null;
    _setS({ staff: staff });
  }

  /* ════════════════════════════════════════
     CARD CLICK & CONTEXT MENU
  ════════════════════════════════════════ */
  function _onCardClick(e, id) {
    e.stopPropagation();
    if (e.target.closest('.ca-btn')) return;
    selectCard(id, e.shiftKey || e.ctrlKey || e.metaKey);
  }

  function _onCardCtx(e, id) {
    e.preventDefault(); e.stopPropagation();
    selectCard(id, false);
    const S    = _getS();
    const card = S.staff.find(function (s) { return s.id === id; });
    if (!card || typeof SFEUI === 'undefined') return;
    SFEUI.showCtxMenu(e.clientX, e.clientY, [
      { icon: '✏️', label: 'Edit Staff',    action: function () { SFEApp.openEditStaff(id); } },
      { icon: '➕', label: 'Tambah Child',  action: function () { SFEApp.openAddStaff(id); } },
      { icon: '📋', label: 'Duplikat',      action: function () { SFEApp.dupStaff(id); } },
      { sep: true },
      { icon: card.locked ? '🔓' : '🔒', label: card.locked ? 'Unlock' : 'Lock', action: function () { SFEApp.toggleLock(id); } },
      { sep: true },
      { icon: '🗑️', label: 'Hapus', danger: true, action: function () { SFEApp.confirmDelete(id); } },
    ]);
  }

  /* ════════════════════════════════════════
     RUBBER-BAND SELECTION BOX
  ════════════════════════════════════════ */
  function _finishSelBox() {
    const box = document.getElementById('cvSelBox');
    if (box) box.classList.add('hidden');
    if (!_selBox || !_selBox.x1) { _selBox = null; return; }
    const S   = _getS();
    const x0  = Math.min(_selBox.x0, _selBox.x1);
    const x1  = Math.max(_selBox.x0, _selBox.x1);
    const y0  = Math.min(_selBox.y0, _selBox.y1);
    const y1  = Math.max(_selBox.y0, _selBox.y1);
    S.staff.forEach(function (s) {
      const cx = (s.x || 0) + CARD_W / 2;
      const cy = (s.y || 0) + CARD_H_EST / 2;
      if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) _selIds.add(s.id);
    });
    _selBox = null;
    _applySelect();
  }

  /* ════════════════════════════════════════
     SMART GUIDES
  ════════════════════════════════════════ */
  function _showGuides(movId, pos, allStaff) {
    if (!$guides || !pos) return;
    $guides.innerHTML = '';
    const mx = pos.x, my = pos.y;
    const mxc = mx + CARD_W / 2, myc = my + CARD_H_EST / 2;
    allStaff.filter(function (s) { return s.id !== movId; }).forEach(function (s) {
      const sx = s.x || 0, sy = s.y || 0;
      const sxc = sx + CARD_W / 2, syc = sy + CARD_H_EST / 2;
      if (Math.abs(mx  - sx)  < GUIDE_THRESH) _addG('v', sx);
      if (Math.abs(mxc - sxc) < GUIDE_THRESH) _addG('v', sxc);
      if (Math.abs(mx + CARD_W - sx - CARD_W) < GUIDE_THRESH) _addG('v', sx + CARD_W);
      if (Math.abs(my  - sy)  < GUIDE_THRESH) _addG('h', sy);
      if (Math.abs(myc - syc) < GUIDE_THRESH) _addG('h', syc);
      if (Math.abs(my + CARD_H_EST - sy - CARD_H_EST) < GUIDE_THRESH) _addG('h', sy + CARD_H_EST);
    });
  }

  function _addG(dir, pos) {
    const el = document.createElement('div');
    el.className = 'cv-guide ' + dir + ' visible';
    if (dir === 'h') el.style.top = pos + 'px'; else el.style.left = pos + 'px';
    $guides.appendChild(el);
  }

  function _hideGuides() { if ($guides) $guides.innerHTML = ''; }

  /* ════════════════════════════════════════
     ZOOM
  ════════════════════════════════════════ */
  function _onWheel(e) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const d = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
    _applyZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, _zoom + d)), e.clientX, e.clientY);
  }

  function _applyZoom(nz, px, py) {
    const old = _zoom;
    _zoom = nz;
    if ($canvas) $canvas.style.transform = 'scale(' + _zoom + ')';
    if (px !== undefined && $scroll) {
      const r  = $scroll.getBoundingClientRect();
      const ox = px - r.left, oy = py - r.top;
      $scroll.scrollLeft = ($scroll.scrollLeft + ox) * (_zoom / old) - ox;
      $scroll.scrollTop  = ($scroll.scrollTop  + oy) * (_zoom / old) - oy;
    }
    const pct = Math.round(_zoom * 100) + '%';
    ['sbZoom','sbZoomLbl','sidebarZoomLbl'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = pct;
    });
    if (typeof SFEUI !== 'undefined') SFEUI.updateZoomDisplay(_zoom * 100);
  }

  function zoomIn()    { _applyZoom(Math.min(ZOOM_MAX, _zoom + ZOOM_STEP)); }
  function zoomOut()   { _applyZoom(Math.max(ZOOM_MIN, _zoom - ZOOM_STEP)); }
  function zoomReset() { _applyZoom(1); }

  function zoomFit() {
    if (!$canvas || !$scroll) return;
    const sw = $scroll.clientWidth  - 120;
    const sh = $scroll.clientHeight - 120;
    const cw = parseInt($canvas.dataset.w, 10) || 1200;
    const ch = parseInt($canvas.dataset.h, 10) || 675;
    _applyZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.min(sw / cw, sh / ch))));
    setTimeout(function () {
      const scW = cw * _zoom, scH = ch * _zoom;
      $scroll.scrollLeft = Math.max(0, (scW - $scroll.clientWidth)  / 2 - 60);
      $scroll.scrollTop  = Math.max(0, (scH - $scroll.clientHeight) / 2 - 60);
    }, 60);
  }

  function setTool(t) {
    _tool = t;
    if ($scroll) $scroll.style.cursor = t === 'pan' ? 'grab' : '';
  }

  /* ════════════════════════════════════════
     TOUCH (pinch zoom)
  ════════════════════════════════════════ */
  function _onTouchStart(e) {
    if (e.touches.length === 2) { e.preventDefault(); _lastTouchD = _td(e.touches); }
  }
  function _onTouchMove(e) {
    if (_dragging && e.touches.length === 1) { e.preventDefault(); _doDrag(e.touches[0].clientX, e.touches[0].clientY); return; }
    if (e.touches.length === 2) {
      e.preventDefault();
      const d = _td(e.touches);
      _applyZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, _zoom + (d - _lastTouchD) / 200)));
      _lastTouchD = d;
    }
  }
  function _onTouchEnd(e) { if (_dragging && e.touches.length === 0) _finishDrag(); }
  function _td(t) { const dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx*dx+dy*dy); }

  /* ════════════════════════════════════════
     FLOAT BAR
  ════════════════════════════════════════ */
  function _bindFloatBar() {
    const map = {
      fbEdit:  function () { const id = _fsel(); if (id) SFEApp.openEditStaff(id); },
      fbChild: function () { const id = _fsel(); if (id) SFEApp.openAddStaff(id); },
      fbDup:   function () { SFEApp.dupSelected(); },
      fbLock:  function () { const id = _fsel(); if (id) SFEApp.toggleLock(id); },
      fbDel:   function () { SFEApp.deleteSelected(); },
    };
    Object.keys(map).forEach(function (id) {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', map[id]);
    });
  }
  function _fsel() { return _selIds.size ? Array.from(_selIds)[0] : null; }

  /* ════════════════════════════════════════
     SVG CONNECTORS
  ════════════════════════════════════════ */
  function _drawConnectors(S, overridePos) {
    if (!$svg || !$cards) return;
    $svg.innerHTML = '';
    const ov    = overridePos || {};
    const color = S.connColor  || '#00d4ff';
    const style = S.connStyle  || 'bezier';

    S.staff.forEach(function (child) {
      if (!child.parentId) return;
      const parent = S.staff.find(function (s) { return s.id === child.parentId; });
      if (!parent) return;

      const pp = ov[parent.id] || { x: parent.x || 0, y: parent.y || 0 };
      const cp = ov[child.id]  || { x: child.x  || 0, y: child.y  || 0 };

      const pEl  = $cards.querySelector('[data-id="' + parent.id + '"]');
      const cEl  = $cards.querySelector('[data-id="' + child.id  + '"]');
      const pH   = pEl ? pEl.offsetHeight : CARD_H_EST;
      const pW   = pEl ? pEl.offsetWidth  : CARD_W;
      const cW   = cEl ? cEl.offsetWidth  : CARD_W;

      const x1 = pp.x + pW / 2, y1 = pp.y + pH;
      const x2 = cp.x + cW / 2, y2 = cp.y;

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d',              _pd(style, x1, y1, x2, y2));
      path.setAttribute('fill',           'none');
      path.setAttribute('stroke',         color);
      path.setAttribute('stroke-width',   '1.5');
      path.setAttribute('stroke-opacity', '0.5');
      path.setAttribute('class',          'cv-connector');
      path.setAttribute('data-type',      style);
      $svg.appendChild(path);

      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', x2); dot.setAttribute('cy', y2);
      dot.setAttribute('r',  '3'); dot.setAttribute('fill', color);
      dot.setAttribute('opacity', '0.55');
      $svg.appendChild(dot);
    });
  }

  function _pd(style, x1, y1, x2, y2) {
    const my = (y1 + y2) / 2;
    if (style === 'straight') return 'M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2;
    if (style === 'ortho')    return 'M' + x1 + ',' + y1 + ' L' + x1 + ',' + my + ' L' + x2 + ',' + my + ' L' + x2 + ',' + y2;
    if (style === 'step') {
      const sx = (x2 - x1) / 2;
      return 'M' + x1 + ',' + y1 + ' L' + x1 + ',' + (y1+16) + ' Q' + x1 + ',' + my + ' ' + (x1+sx) + ',' + my + ' L' + (x2-sx) + ',' + my + ' Q' + x2 + ',' + my + ' ' + x2 + ',' + (y2-16) + ' L' + x2 + ',' + y2;
    }
    /* bezier default */
    return 'M' + x1 + ',' + y1 + ' C' + x1 + ',' + my + ' ' + x2 + ',' + my + ' ' + x2 + ',' + y2;
  }

  /* ════════════════════════════════════════
     AUTO-LAYOUT
  ════════════════════════════════════════ */
  function autoLayout() {
    const S = _getS();
    if (!S.staff.length) return;

    const map = {};
    S.staff.forEach(function (s) { map[s.id] = Object.assign({}, s, { children: [] }); });
    S.staff.forEach(function (s) { if (s.parentId && map[s.parentId]) map[s.parentId].children.push(map[s.id]); });
    const roots = S.staff.filter(function (s) { return !s.parentId || !map[s.parentId]; });

    roots.sort(function (a, b) {
      const ra = S.roles.find(function (r) { return r.id === a.roleId; });
      const rb = S.roles.find(function (r) { return r.id === b.roleId; });
      return ((ra && ra.level) || 99) - ((rb && rb.level) || 99);
    });

    const cw  = parseInt($canvas ? $canvas.dataset.w : 1200, 10) || 1200;
    const pos = {};

    function sw(n) {
      if (!n.children.length) return CARD_W;
      return Math.max(CARD_W, n.children.reduce(function (s, c) { return s + sw(map[c.id]) + SIBLING_GAP_X; }, -SIBLING_GAP_X));
    }

    function layout(n, cx, y) {
      pos[n.id] = { x: cx - CARD_W / 2, y: y };
      if (!n.children.length) return;
      const tw  = n.children.reduce(function (s, c) { return s + sw(map[c.id]) + SIBLING_GAP_X; }, -SIBLING_GAP_X);
      let    lx = cx - tw / 2;
      n.children.forEach(function (c) {
        const cw2 = sw(map[c.id]);
        layout(map[c.id], lx + cw2 / 2, y + CARD_H_EST + LEVEL_GAP_Y);
        lx += cw2 + SIBLING_GAP_X;
      });
    }

    if (roots.length === 1) {
      layout(map[roots[0].id], cw / 2, CANVAS_PAD_TOP);
    } else {
      const tw = roots.reduce(function (s, r) { return s + sw(map[r.id]) + SIBLING_GAP_X; }, -SIBLING_GAP_X);
      let lx   = cw / 2 - tw / 2;
      roots.forEach(function (r) { const rw = sw(map[r.id]); layout(map[r.id], lx + rw / 2, CANVAS_PAD_TOP); lx += rw + SIBLING_GAP_X; });
    }

    const staff = S.staff.map(function (s) {
      const p = pos[s.id];
      return p ? Object.assign({}, s, { x: p.x, y: p.y, rotate: 0, scaleX: 1, scaleY: 1 }) : s;
    });

    _setS({ staff: staff });

    /* Expand canvas height if tree is taller */
    setTimeout(function () {
      const maxY = Math.max.apply(null, staff.map(function (s) { return (s.y || 0) + CARD_H_EST + 60; }));
      const ch   = parseInt($canvas ? $canvas.dataset.h : 675, 10) || 675;
      if (maxY > ch && $canvas) { $canvas.style.height = maxY + 'px'; $canvas.dataset.h = maxY; }
      _drawConnectors(_getS());
    }, 100);

    if (typeof SFEUI !== 'undefined') SFEUI.toast('✅ Auto-Layout diterapkan!', 'ok');
  }

  /* ════════════════════════════════════════
     ALIGN
  ════════════════════════════════════════ */
  function alignCards(dir) {
    if (_selIds.size < 2) {
      if (typeof SFEUI !== 'undefined') SFEUI.toast('⚠️ Pilih minimal 2 card dulu.', 'warn');
      return;
    }
    const S    = _getS();
    const sels = S.staff.filter(function (s) { return _selIds.has(s.id); });
    let   refX, refY;
    if (dir === 'left')    refX = Math.min.apply(null, sels.map(function (s) { return s.x || 0; }));
    if (dir === 'right')   refX = Math.max.apply(null, sels.map(function (s) { return (s.x||0)+CARD_W; })) - CARD_W;
    if (dir === 'centerH') refX = sels.reduce(function (a,s) { return a+(s.x||0); }, 0) / sels.length;
    if (dir === 'top')     refY = Math.min.apply(null, sels.map(function (s) { return s.y || 0; }));
    if (dir === 'bottom')  refY = Math.max.apply(null, sels.map(function (s) { return (s.y||0)+CARD_H_EST; })) - CARD_H_EST;
    if (dir === 'centerV') refY = sels.reduce(function (a,s) { return a+(s.y||0); }, 0) / sels.length;
    const staff = S.staff.map(function (s) {
      if (!_selIds.has(s.id)) return s;
      const p = {};
      if (refX !== undefined) p.x = refX;
      if (refY !== undefined) p.y = refY;
      return Object.assign({}, s, p);
    });
    _setS({ staff: staff });
  }

  /* ════════════════════════════════════════
     FOCUS CARD (from search)
  ════════════════════════════════════════ */
  function focusCard(id) {
    selectCard(id, false);
    const el = $cards && $cards.querySelector('[data-id="' + id + '"]');
    if (!el || !$canvas || !$scroll) return;
    const cr = $canvas.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    $scroll.scrollBy({ left: er.left - cr.left - $scroll.clientWidth/2 + er.width/2, top: er.top - cr.top - $scroll.clientHeight/2 + er.height/2, behavior: 'smooth' });
  }

  /* ════════════════════════════════════════
     EXPORT PREP
  ════════════════════════════════════════ */
  function prepareExport()  { if ($canvas) $canvas.classList.add('exporting'); }
  function cleanupExport()  { if ($canvas) $canvas.classList.remove('exporting'); }
  function getCanvasEl()    { return $canvas; }

  /* ════════════════════════════════════════
     HELPERS
  ════════════════════════════════════════ */
  function _toggleEmpty(show) { if ($empty) $empty.classList.toggle('hidden', !show); }

  /* viewport → canvas coords */
  function _cp(cx, cy) {
    if (!$canvas) return { x: 0, y: 0 };
    const r = $canvas.getBoundingClientRect();
    return { x: (cx - r.left) / _zoom, y: (cy - r.top) / _zoom };
  }

  function _hexA(hex, a) {
    const h = (hex||'#000').replace('#','');
    return 'rgba('+parseInt(h.slice(0,2),16)+','+parseInt(h.slice(2,4),16)+','+parseInt(h.slice(4,6),16)+','+a+')';
  }
  function _shade(hex, amt) {
    const h = (hex||'#000').replace('#','');
    const r = Math.max(0,Math.min(255,parseInt(h.slice(0,2),16)+amt));
    const g = Math.max(0,Math.min(255,parseInt(h.slice(2,4),16)+amt));
    const b = Math.max(0,Math.min(255,parseInt(h.slice(4,6),16)+amt));
    return '#'+r.toString(16).padStart(2,'0')+g.toString(16).padStart(2,'0')+b.toString(16).padStart(2,'0');
  }
  function _esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

  return {
    init, render,
    applyAspectRatio, applyBackground,
    autoLayout, alignCards, focusCard,
    selectCard, clearSelection, selectAll, getSelectedIds,
    zoomIn, zoomOut, zoomReset, zoomFit, setTool,
    prepareExport, cleanupExport, getCanvasEl,
  };
})();
