/* ═══════════════════════════════════════════════════════
   STAFF FAMILIA EDITOR — canvas.js
   Part 4/5 | Canvas engine: zoom/pan, drag/scale/rotate,
   snap-to-grid, smart guides, SVG connectors (4 types),
   auto-layout, aspect ratio, selection box
   GitHub: balaiyasajerasi/Staff-Familia-Editor
═══════════════════════════════════════════════════════ */

'use strict';

const SFECanvas = (function () {

  /* ── Constants ── */
  const CARD_W_DEFAULT  = 172;
  const CARD_H_DEFAULT  = 220;  // approx, actual measured
  const LEVEL_GAP_Y     = 80;   // px between tree levels
  const SIBLING_GAP_X   = 24;   // px between siblings
  const CANVAS_BASE_W   = 1200; // base canvas width for 16:9
  const CANVAS_PAD_X    = 80;   // canvas left/right padding for layout
  const CANVAS_PAD_TOP  = 200;  // space below header for first level
  const GUIDE_THRESH    = 8;    // px threshold for smart guide snap
  const GRID_SNAP_THRESH= 0.5;  // fraction of gridSize to snap
  const ZOOM_STEP       = 0.12;
  const ZOOM_MIN        = 0.25;
  const ZOOM_MAX        = 3.0;
  const ROTATE_HANDLE_OFFSET = 28; // px above card top

  /* ── State ── */
  let _zoom        = 1;
  let _tool        = 'select'; // 'select' | 'pan'
  let _isPanning   = false;
  let _panStart    = { x: 0, y: 0 };
  let _scrollStart = { x: 0, y: 0 };

  let _dragging    = null;  // { id, startX, startY, origX, origY }
  let _scaling     = null;  // { id, handle, startX, startY, origW, origH, origX, origY }
  let _rotating    = null;  // { id, centerX, centerY, startAngle }
  let _selecting   = null;  // rubber-band { startX, startY }

  let _selectedIds = new Set();
  let _getS        = null;
  let _setS        = null;
  let _API         = null;

  /* ── DOM refs (set on init) ── */
  let _canvas, _scroll, _wrap, _bg, _grid, _svg, _guides,
      _header, _cards, _empty, _wm, _customCSS;

  /* ════════════════════════════════════════
     INIT
  ════════════════════════════════════════ */
  function init(api, getState, setState) {
    _API  = api;
    _getS = getState;
    _setS = setState;

    _canvas    = document.getElementById('sfeCanvas');
    _scroll    = document.getElementById('canvasScroll');
    _wrap      = document.getElementById('canvasWrap');
    _bg        = document.getElementById('cvBg');
    _grid      = document.getElementById('cvGrid');
    _svg       = document.getElementById('cvSVG');
    _guides    = document.getElementById('cvGuides');
    _header    = document.getElementById('cvHeader');
    _cards     = document.getElementById('cvCards');
    _empty     = document.getElementById('cvEmpty');
    _wm        = document.getElementById('cvWatermark');
    _customCSS = document.getElementById('cvCustomCSS');

    if (!_canvas) return;

    /* Bind events */
    _canvas.addEventListener('mousedown',  _onCanvasMouseDown);
    _canvas.addEventListener('contextmenu',_onCanvasCtxMenu);
    _scroll.addEventListener('wheel',      _onWheel, { passive: false });
    document.addEventListener('mousemove', _onMouseMove);
    document.addEventListener('mouseup',   _onMouseUp);
    _scroll.addEventListener('mousemove',  _onScrollMouseMove);

    /* Touch support */
    _canvas.addEventListener('touchstart',  _onTouchStart,  { passive: false });
    document.addEventListener('touchmove',  _onTouchMove,   { passive: false });
    document.addEventListener('touchend',   _onTouchEnd);

    /* Float bar buttons */
    _bindFloatBarButtons();
  }

  /* ════════════════════════════════════════
     FULL RENDER
     Called whenever state changes (staff/settings).
  ════════════════════════════════════════ */
  function render() {
    if (!_canvas) return;
    const S = _getS();

    /* Apply theme, font, card-radius CSS vars */
    _applyVars(S);

    /* Canvas background */
    applyBackground(S.canvasBg);

    /* Grid */
    _applyGrid(S);

    /* Canvas size from aspect ratio */
    applyAspectRatio(S.aspectRatio);

    /* Header */
    _renderHeader(S);

    /* Cards */
    _renderCards(S);

    /* Connectors */
    _drawConnectors(S);

    /* Watermark */
    _renderWatermark(S);

    /* Custom CSS */
    if (_customCSS) _customCSS.textContent = S.customCSS || '';

    /* Empty state */
    _toggleEmpty(S.staff.length === 0);

    /* Status bar */
    if (typeof SFEUI !== 'undefined') {
      SFEUI.updateStaffCount(S.staff.length);
      SFEUI.updateGridBtn(S.showGrid);
    }
  }

  /* ════════════════════════════════════════
     APPLY CSS VARS (theme tokens → canvas)
  ════════════════════════════════════════ */
  function _applyVars(S) {
    const root = document.documentElement;
    root.style.setProperty('--card-r', (S.cardRadius || 14) + 'px');
    /* Font applied by SFEUI.loadFont */
  }

  /* ════════════════════════════════════════
     ASPECT RATIO
  ════════════════════════════════════════ */
  function applyAspectRatio(arId) {
    if (!_canvas || !_API) return;
    const S  = _getS();
    const ar = _API.aspectRatios.find(function (x) { return x.id === arId; }) || _API.aspectRatios[0];

    let w, h;
    if (ar.id === 'custom') {
      w = S.arCustomW || 1600;
      h = S.arCustomH || 900;
    } else {
      /* Scale so width = CANVAS_BASE_W */
      w = CANVAS_BASE_W;
      h = Math.round(CANVAS_BASE_W * ar.h / ar.w);
    }

    _canvas.style.width  = w + 'px';
    _canvas.style.height = h + 'px';
    _canvas.dataset.w    = w;
    _canvas.dataset.h    = h;

    /* Resize SVG */
    if (_svg) {
      _svg.setAttribute('width',  w);
      _svg.setAttribute('height', h);
      _svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    }

    if (typeof SFEUI !== 'undefined') {
      SFEUI.updateARDisplay(ar.id === 'custom' ? (w + '×' + h) : ar.label);
    }

    /* Re-draw connectors after resize */
    setTimeout(function () { _drawConnectors(_getS()); }, 50);
  }

  /* ════════════════════════════════════════
     BACKGROUND
  ════════════════════════════════════════ */
  function applyBackground(bgId) {
    if (!_bg || !_API) return;
    const S  = _getS();
    const bg = _API.canvasBackgrounds.find(function (x) { return x.id === bgId; });
    if (!bg) return;

    if (bg.type === 'css') {
      _bg.style.background = bg.value;
    } else if (bg.type === 'color') {
      _bg.style.background = S.bgColor || '#0a0f1e';
    } else if (bg.type === 'image') {
      if (S.bgImage) {
        _bg.style.background = 'url(' + S.bgImage + ') center/cover no-repeat';
      } else {
        _bg.style.background = '#0a0f1e';
      }
    }
  }

  /* ════════════════════════════════════════
     GRID
  ════════════════════════════════════════ */
  function _applyGrid(S) {
    if (!_grid) return;
    const sz = S.gridSize || 24;
    _grid.style.backgroundSize = sz + 'px ' + sz + 'px';
    _grid.classList.toggle('visible', !!S.showGrid);
  }

  /* ════════════════════════════════════════
     CANVAS HEADER
  ════════════════════════════════════════ */
  function _renderHeader(S) {
    const logo     = document.getElementById('cvLogo');
    const orgName  = document.getElementById('cvOrgName');
    const tagline  = document.getElementById('cvTagline');
    const count    = document.getElementById('cvCount');

    if (logo) {
      if (S.orgLogo) { logo.src = S.orgLogo; logo.style.display = 'block'; }
      else           { logo.src = '';        logo.style.display = 'none';  }
    }
    if (orgName) orgName.textContent = S.orgName   || '';
    if (tagline) tagline.textContent = S.tagline   || '';
    if (count) {
      count.style.display = (S.showCount && S.staff.length > 0) ? 'block' : 'none';
      if (S.showCount) {
        const activeRoles = new Set(S.staff.map(function (s) { return s.roleId; })).size;
        count.textContent = S.staff.length + ' Anggota · ' + activeRoles + ' Role';
      }
    }

    if (typeof SFEUI !== 'undefined') SFEUI.updateOrgName(S.orgName);
  }

  /* ════════════════════════════════════════
     WATERMARK
  ════════════════════════════════════════ */
  function _renderWatermark(S) {
    if (!_wm) return;
    _wm.style.display = S.showWatermark ? 'block' : 'none';
    _wm.textContent   = S.watermarkText || 'Created by Staff Familia Editor';
  }

  /* ════════════════════════════════════════
     CARDS RENDER
  ════════════════════════════════════════ */
  function _renderCards(S) {
    if (!_cards) return;

    /* Preserve existing card elements to avoid full re-create on small updates */
    const existing = {};
    _cards.querySelectorAll('.sfe-card').forEach(function (el) {
      existing[el.dataset.id] = el;
    });

    const toKeep = new Set(S.staff.map(function (s) { return s.id; }));

    /* Remove deleted */
    Object.keys(existing).forEach(function (id) {
      if (!toKeep.has(id)) existing[id].remove();
    });

    /* Create or update */
    S.staff.forEach(function (s) {
      let el = existing[s.id];
      if (!el) {
        el = _createCardEl(s, S);
        _cards.appendChild(el);
      } else {
        _updateCardEl(el, s, S);
      }
      /* Position */
      if (s.x !== undefined && s.y !== undefined) {
        el.style.left      = s.x + 'px';
        el.style.top       = s.y + 'px';
        el.style.transform = _buildTransform(s);
      }
    });
  }

  function _buildTransform(s) {
    const parts = [];
    if (s.scaleX || s.scaleY) parts.push('scale(' + (s.scaleX || 1) + ',' + (s.scaleY || 1) + ')');
    if (s.rotate) parts.push('rotate(' + s.rotate + 'deg)');
    return parts.join(' ');
  }

  /* ── Create card DOM element ── */
  function _createCardEl(s, S) {
    const el = document.createElement('div');
    el.className   = 'sfe-card';
    el.dataset.id  = s.id;
    el.tabIndex    = 0;

    _updateCardEl(el, s, S);

    /* Bind drag / click */
    el.addEventListener('mousedown',  function (e) { _onCardMouseDown(e, s.id); });
    el.addEventListener('touchstart', function (e) { _onCardTouchStart(e, s.id); }, { passive: false });
    el.addEventListener('click',      function (e) { _onCardClick(e, s.id); });
    el.addEventListener('contextmenu',function (e) { _onCardCtxMenu(e, s.id); });
    el.addEventListener('dblclick',   function ()  { SFEApp.openEditStaff(s.id); });
    el.addEventListener('keydown',    function (e) {
      if (e.key === 'Enter') SFEApp.openEditStaff(s.id);
      if (e.key === 'Delete' || e.key === 'Backspace') SFEApp.deleteSelected();
    });

    return el;
  }

  /* ── Update card DOM content ── */
  function _updateCardEl(el, s, S) {
    const role     = S.roles.find(function (r) { return r.id === s.roleId; }) || { name: '—', color: '#888' };
    const style    = s.cardStyle || S.cardStyle || 'glass';
    const isRoot   = !s.parentId;
    const isLocked = !!s.locked;

    el.dataset.id    = s.id;
    el.dataset.style = style;
    el.classList.toggle('is-root',  isRoot);
    el.classList.toggle('locked',   isLocked);
    el.classList.toggle('selected', _selectedIds.has(s.id));

    /* Card accent color CSS var */
    const accent = s.cardColor || role.color || '#00d4ff';
    el.style.setProperty('--card-accent',    accent);
    el.style.setProperty('--card-accent-bg', _hexA(accent, 0.12));

    /* Build inner HTML */
    const av      = _avatarHTML(s, role);
    const badge   = S.showBadge
      ? '<div class="card-badge" style="color:' + role.color + ';background:' + _hexA(role.color, 0.12) + ';border-color:' + _hexA(role.color, 0.35) + '">' + _esc(role.name) + '</div>'
      : '';
    const socials = S.showSocials ? _socialsHTML(s) : '';
    const note    = (S.showNotes && s.note)
      ? '<div class="card-note">' + _esc(s.note) + '</div>'
      : '';
    const actions =
      '<div class="card-actions">' +
        '<button class="ca-btn ca-edit"  data-action="edit"   title="Edit">✏️</button>' +
        '<button class="ca-btn ca-lock"  data-action="lock"   title="Lock">🔒</button>' +
        '<button class="ca-btn ca-del"   data-action="delete" title="Hapus">🗑️</button>' +
      '</div>';
    const handles = _handlesHTML();

    el.innerHTML =
      actions +
      av +
      '<div class="card-name">' + _esc(s.name) + '</div>' +
      badge +
      socials +
      note +
      handles;

    /* Bind action buttons */
    el.querySelectorAll('.ca-btn').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      btn.addEventListener('click',     function (e) {
        e.stopPropagation();
        const act = btn.dataset.action;
        if (act === 'edit')   SFEApp.openEditStaff(s.id);
        if (act === 'delete') SFEApp.confirmDelete(s.id);
        if (act === 'lock')   SFEApp.toggleLock(s.id);
      });
    });

    /* Bind scale handles */
    el.querySelectorAll('.ch-scale').forEach(function (h) {
      h.addEventListener('mousedown', function (e) { _onScaleMouseDown(e, s.id, h.dataset.handle); });
    });

    /* Bind rotate handle */
    const rotH = el.querySelector('.ch-rotate');
    if (rotH) rotH.addEventListener('mousedown', function (e) { _onRotateMouseDown(e, s.id); });
  }

  function _avatarHTML(s) {
    if (s.avatar) {
      return '<div class="card-av-wrap"><img class="card-av" src="' + s.avatar + '" alt="' + _esc(s.name) + '" onerror="this.style.display=\'none\'"/></div>';
    }
    const initials = (s.name || '?').split(' ').map(function (w) { return w[0] || ''; }).join('').toUpperCase().slice(0, 2);
    const color    = s.cardColor || '#00d4ff';
    const color2   = _shadeColor(color, -40);
    return '<div class="card-av-wrap"><div class="card-initials" style="background:linear-gradient(135deg,' + color + ',' + color2 + ')">' + _esc(initials) + '</div></div>';
  }

  function _socialsHTML(s) {
    let html = '<div class="card-socials">';
    if (s.discord) {
      html += '<div class="card-social-row">' +
        '<span class="cs-icon" style="color:#5865F2">' +
        '<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.077.077 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/></svg>' +
        '</span>' +
        '<span class="cs-val">' + _esc(s.discord) + '</span></div>';
    }
    if (s.roblox) {
      html += '<div class="card-social-row">' +
        '<span class="cs-icon">🎮</span>' +
        '<span class="cs-val">@' + _esc(s.roblox) + '</span></div>';
    }
    html += '</div>';
    return html;
  }

  function _handlesHTML() {
    return '<div class="card-handles hidden">' +
      '<div class="ch-outline"></div>' +
      '<div class="ch-rotate-line"></div>' +
      '<div class="ch-rotate" title="Rotate"></div>' +
      '<div class="ch-scale tl" data-handle="tl"></div>' +
      '<div class="ch-scale tm" data-handle="tm"></div>' +
      '<div class="ch-scale tr" data-handle="tr"></div>' +
      '<div class="ch-scale ml" data-handle="ml"></div>' +
      '<div class="ch-scale mr" data-handle="mr"></div>' +
      '<div class="ch-scale bl" data-handle="bl"></div>' +
      '<div class="ch-scale bm" data-handle="bm"></div>' +
      '<div class="ch-scale br" data-handle="br"></div>' +
    '</div>';
  }

  /* ════════════════════════════════════════
     SELECTION
  ════════════════════════════════════════ */
  function selectCard(id, multi) {
    if (!multi) _selectedIds.clear();
    if (id) _selectedIds.add(id);
    _applySelection();
    if (typeof SFEUI !== 'undefined') {
      if (id) {
        const el = _cards.querySelector('[data-id="' + id + '"]');
        if (el) SFEUI.showFloatBar(el);
      } else {
        SFEUI.hideFloatBar();
      }
    }
  }

  function clearSelection() {
    _selectedIds.clear();
    _applySelection();
    if (typeof SFEUI !== 'undefined') SFEUI.hideFloatBar();
  }

  function selectAll() {
    _getS().staff.forEach(function (s) { _selectedIds.add(s.id); });
    _applySelection();
  }

  function _applySelection() {
    if (!_cards) return;
    _cards.querySelectorAll('.sfe-card').forEach(function (el) {
      const sel = _selectedIds.has(el.dataset.id);
      el.classList.toggle('selected', sel);
      const handles = el.querySelector('.card-handles');
      if (handles) handles.classList.toggle('hidden', !sel);
    });
    /* Update float bar position for single selection */
    if (_selectedIds.size === 1) {
      const id = Array.from(_selectedIds)[0];
      const el = _cards && _cards.querySelector('[data-id="' + id + '"]');
      if (el && typeof SFEUI !== 'undefined') SFEUI.showFloatBar(el);
    } else if (_selectedIds.size === 0 && typeof SFEUI !== 'undefined') {
      SFEUI.hideFloatBar();
    }
  }

  function getSelectedIds() { return Array.from(_selectedIds); }

  /* ════════════════════════════════════════
     CARD MOUSE/TOUCH DOWN — start drag
  ════════════════════════════════════════ */
  function _onCardMouseDown(e, id) {
    if (e.button !== 0) return;
    if (e.target.closest('.ca-btn') || e.target.closest('.ch-scale') || e.target.closest('.ch-rotate')) return;

    e.stopPropagation();

    const S    = _getS();
    const card = S.staff.find(function (s) { return s.id === id; });
    if (!card || card.locked) return;

    /* Select */
    const multi = e.shiftKey || e.ctrlKey || e.metaKey;
    if (!_selectedIds.has(id)) selectCard(id, multi);

    /* Start drag */
    const cp = _canvasPoint(e.clientX, e.clientY);
    _dragging = {
      ids: Array.from(_selectedIds),
      startX: cp.x,
      startY: cp.y,
      origPositions: {},
    };
    _dragging.ids.forEach(function (sid) {
      const sc = S.staff.find(function (s) { return s.id === sid; });
      if (sc) _dragging.origPositions[sid] = { x: sc.x || 0, y: sc.y || 0 };
    });

    _canvas.style.cursor = 'grabbing';
  }

  function _onCardTouchStart(e, id) {
    if (e.touches.length !== 1) return;
    e.preventDefault();
    const t = e.touches[0];
    _onCardMouseDown({ button: 0, clientX: t.clientX, clientY: t.clientY, stopPropagation: function(){}, shiftKey: false, ctrlKey: false, metaKey: false, target: e.target }, id);
  }

  /* ════════════════════════════════════════
     SCALE HANDLE MOUSE DOWN
  ════════════════════════════════════════ */
  function _onScaleMouseDown(e, id, handle) {
    e.stopPropagation();
    e.preventDefault();
    const S    = _getS();
    const card = S.staff.find(function (s) { return s.id === id; });
    if (!card) return;
    const el = _cards.querySelector('[data-id="' + id + '"]');
    const rect = el ? el.getBoundingClientRect() : { width: CARD_W_DEFAULT, height: CARD_H_DEFAULT };
    _scaling = {
      id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      origW:  (card.cardW  || rect.width  / _zoom),
      origH:  (card.cardH  || rect.height / _zoom),
      origX:  card.x || 0,
      origY:  card.y || 0,
      origSX: card.scaleX || 1,
      origSY: card.scaleY || 1,
    };
  }

  /* ════════════════════════════════════════
     ROTATE HANDLE MOUSE DOWN
  ════════════════════════════════════════ */
  function _onRotateMouseDown(e, id) {
    e.stopPropagation();
    e.preventDefault();
    const S    = _getS();
    const card = S.staff.find(function (s) { return s.id === id; });
    if (!card) return;
    const el   = _cards.querySelector('[data-id="' + id + '"]');
    const rect = el ? el.getBoundingClientRect() : null;
    const cx   = rect ? (rect.left + rect.width  / 2) : e.clientX;
    const cy   = rect ? (rect.top  + rect.height / 2) : e.clientY;
    _rotating = {
      id,
      centerX: cx,
      centerY: cy,
      startAngle: Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI),
      origRotate: card.rotate || 0,
    };
  }

  /* ════════════════════════════════════════
     CANVAS MOUSE DOWN — pan or rubber-band
  ════════════════════════════════════════ */
  function _onCanvasMouseDown(e) {
    if (e.button !== 0) return;
    if (e.target.closest('.sfe-card')) return;
    if (e.target.closest('.ch-scale') || e.target.closest('.ch-rotate')) return;

    clearSelection();

    if (_tool === 'pan') {
      _isPanning  = true;
      _panStart   = { x: e.clientX, y: e.clientY };
      _scrollStart= { x: _scroll.scrollLeft, y: _scroll.scrollTop };
      _scroll.classList.add('panning');
      return;
    }

    /* Start rubber-band selection */
    const cp = _canvasPoint(e.clientX, e.clientY);
    _selecting = { startX: cp.x, startY: cp.y };
    const selBox = document.getElementById('cvSelBox');
    if (selBox) {
      selBox.style.left   = cp.x + 'px';
      selBox.style.top    = cp.y + 'px';
      selBox.style.width  = '0px';
      selBox.style.height = '0px';
      selBox.classList.remove('hidden');
    }
  }

  function _onCanvasCtxMenu(e) {
    if (e.target.closest('.sfe-card')) return;
    e.preventDefault();
    if (typeof SFEUI !== 'undefined') {
      SFEUI.showCtxMenu(e.clientX, e.clientY, [
        { icon: '➕', label: 'Tambah Staff', action: function () { SFEApp.openAddStaff(null); } },
        { icon: '⊙',  label: 'Fit Canvas',   action: function () { zoomFit(); } },
        { sep: true },
        { icon: '⊞',  label: 'Auto-Layout',  action: function () { SFEApp.autoLayout(); } },
        { icon: '▦',  label: 'Toggle Grid',  action: function () { SFEApp.toggleGrid(); } },
      ]);
    }
  }

  /* ════════════════════════════════════════
     MOUSE MOVE
  ════════════════════════════════════════ */
  function _onMouseMove(e) {
    /* Drag cards */
    if (_dragging) {
      e.preventDefault();
      _handleDrag(e.clientX, e.clientY);
      return;
    }
    /* Scale */
    if (_scaling) {
      e.preventDefault();
      _handleScale(e.clientX, e.clientY);
      return;
    }
    /* Rotate */
    if (_rotating) {
      e.preventDefault();
      _handleRotate(e.clientX, e.clientY);
      return;
    }
    /* Pan */
    if (_isPanning) {
      e.preventDefault();
      _scroll.scrollLeft = _scrollStart.x - (e.clientX - _panStart.x);
      _scroll.scrollTop  = _scrollStart.y - (e.clientY - _panStart.y);
      return;
    }
    /* Rubber-band */
    if (_selecting) {
      const cp  = _canvasPoint(e.clientX, e.clientY);
      const box = document.getElementById('cvSelBox');
      if (box) _updateSelBox(cp.x, cp.y);
    }
  }

  function _onScrollMouseMove(e) {
    /* Update cursor position in status bar */
    if (typeof SFEUI === 'undefined') return;
    const cp = _canvasPoint(e.clientX, e.clientY);
    SFEUI.updateCursor(cp.x, cp.y);
  }

  /* ════════════════════════════════════════
     MOUSE UP
  ════════════════════════════════════════ */
  function _onMouseUp(e) {
    if (_dragging) {
      _finishDrag();
    }
    if (_scaling) {
      _finishScale();
    }
    if (_rotating) {
      _finishRotate();
    }
    if (_isPanning) {
      _isPanning = false;
      _scroll.classList.remove('panning');
    }
    if (_selecting) {
      _finishRubberBand();
    }
    _canvas && (_canvas.style.cursor = '');
  }

  /* ════════════════════════════════════════
     DRAG LOGIC
  ════════════════════════════════════════ */
  function _handleDrag(clientX, clientY) {
    const cp   = _canvasPoint(clientX, clientY);
    const S    = _getS();
    const dx   = cp.x - _dragging.startX;
    const dy   = cp.y - _dragging.startY;
    const snap = S.snapToGrid;
    const grid = S.gridSize || 24;

    const newPositions = {};

    _dragging.ids.forEach(function (id) {
      const orig = _dragging.origPositions[id];
      if (!orig) return;
      let nx = orig.x + dx;
      let ny = orig.y + dy;

      /* Snap to grid */
      if (snap) {
        nx = Math.round(nx / grid) * grid;
        ny = Math.round(ny / grid) * grid;
      }

      /* Clamp inside canvas */
      const cw = parseInt(_canvas.dataset.w, 10) || 1200;
      const ch = parseInt(_canvas.dataset.h, 10) || 675;
      nx = Math.max(0, Math.min(nx, cw - CARD_W_DEFAULT));
      ny = Math.max(0, Math.min(ny, ch - CARD_H_DEFAULT));

      newPositions[id] = { x: nx, y: ny };

      /* Move DOM element immediately for smooth drag */
      const el = _cards.querySelector('[data-id="' + id + '"]');
      if (el) {
        el.style.left = nx + 'px';
        el.style.top  = ny + 'px';
        el.classList.add('dragging');
      }
    });

    /* Smart guides */
    if (S.smartGuides && _dragging.ids.length === 1) {
      _showSmartGuides(_dragging.ids[0], newPositions[_dragging.ids[0]]);
    }

    /* Redraw connectors live */
    _drawConnectors(S, newPositions);
  }

  function _finishDrag() {
    const S  = _getS();
    const el0 = _cards.querySelector('.sfe-card.dragging');

    /* Read final positions from DOM */
    const staff = S.staff.map(function (s) {
      if (!_dragging.ids.includes(s.id)) return s;
      const el = _cards.querySelector('[data-id="' + s.id + '"]');
      el && el.classList.remove('dragging');
      const nx = parseFloat(el ? el.style.left : s.x) || s.x || 0;
      const ny = parseFloat(el ? el.style.top  : s.y) || s.y || 0;
      return Object.assign({}, s, { x: nx, y: ny });
    });

    _dragging = null;
    _hideSmartGuides();
    _setS({ staff: staff });          // triggers render + history push
    _drawConnectors(_getS());
  }

  /* ════════════════════════════════════════
     SCALE LOGIC
  ════════════════════════════════════════ */
  function _handleScale(clientX, clientY) {
    const dx   = (clientX - _scaling.startX) / _zoom;
    const dy   = (clientY - _scaling.startY) / _zoom;
    const h    = _scaling.handle;

    let newSX = _scaling.origSX;
    let newSY = _scaling.origSY;

    /* Simplified uniform scale from corner handles */
    if (h === 'br' || h === 'tr' || h === 'bm' || h === 'mr') {
      const delta = (dx + dy) / 2;
      newSX = Math.max(0.4, _scaling.origSX + delta / (_scaling.origW || CARD_W_DEFAULT));
      newSY = Math.max(0.4, _scaling.origSY + delta / (_scaling.origH || CARD_H_DEFAULT));
    } else if (h === 'tl' || h === 'bl' || h === 'tm' || h === 'ml') {
      const delta = (-dx - dy) / 2;
      newSX = Math.max(0.4, _scaling.origSX + delta / (_scaling.origW || CARD_W_DEFAULT));
      newSY = Math.max(0.4, _scaling.origSY + delta / (_scaling.origH || CARD_H_DEFAULT));
    }

    newSX = Math.min(newSX, 3);
    newSY = Math.min(newSY, 3);

    const el = _cards && _cards.querySelector('[data-id="' + _scaling.id + '"]');
    if (el) el.style.transform = 'scale(' + newSX + ',' + newSY + ')' + (_getCardRotate(_scaling.id) ? ' rotate(' + _getCardRotate(_scaling.id) + 'deg)' : '');

    _scaling._curSX = newSX;
    _scaling._curSY = newSY;
    _drawConnectors(_getS());
  }

  function _finishScale() {
    if (!_scaling) return;
    const S     = _getS();
    const newSX = _scaling._curSX || _scaling.origSX;
    const newSY = _scaling._curSY || _scaling.origSY;
    const staff = S.staff.map(function (s) {
      return s.id === _scaling.id ? Object.assign({}, s, { scaleX: newSX, scaleY: newSY }) : s;
    });
    _scaling = null;
    _setS({ staff: staff });
  }

  function _getCardRotate(id) {
    const s = _getS().staff.find(function (x) { return x.id === id; });
    return s ? (s.rotate || 0) : 0;
  }

  /* ════════════════════════════════════════
     ROTATE LOGIC
  ════════════════════════════════════════ */
  function _handleRotate(clientX, clientY) {
    const angle    = Math.atan2(clientY - _rotating.centerY, clientX - _rotating.centerX) * (180 / Math.PI);
    const delta    = angle - _rotating.startAngle;
    let newRot     = (_rotating.origRotate + delta) % 360;
    if (newRot < 0) newRot += 360;

    /* Snap to 45° increments if close */
    const snaps = [0, 45, 90, 135, 180, 225, 270, 315, 360];
    snaps.forEach(function (snap) {
      if (Math.abs(newRot - snap) < 5) newRot = snap % 360;
    });

    const el = _cards && _cards.querySelector('[data-id="' + _rotating.id + '"]');
    if (el) {
      const sx = _getCardScale(_rotating.id);
      el.style.transform = 'scale(' + sx.x + ',' + sx.y + ') rotate(' + newRot + 'deg)';
    }
    _rotating._curRot = newRot;
  }

  function _finishRotate() {
    if (!_rotating) return;
    const S      = _getS();
    const newRot = _rotating._curRot !== undefined ? _rotating._curRot : (_rotating.origRotate || 0);
    const staff  = S.staff.map(function (s) {
      return s.id === _rotating.id ? Object.assign({}, s, { rotate: newRot }) : s;
    });
    _rotating = null;
    _setS({ staff: staff });
  }

  function _getCardScale(id) {
    const s = _getS().staff.find(function (x) { return x.id === id; });
    return { x: s ? (s.scaleX || 1) : 1, y: s ? (s.scaleY || 1) : 1 };
  }

  /* ════════════════════════════════════════
     CARD CLICK
  ════════════════════════════════════════ */
  function _onCardClick(e, id) {
    e.stopPropagation();
    if (e.target.closest('.ca-btn')) return;
    const multi = e.shiftKey || e.ctrlKey || e.metaKey;
    selectCard(id, multi);
  }

  /* ════════════════════════════════════════
     CARD CONTEXT MENU
  ════════════════════════════════════════ */
  function _onCardCtxMenu(e, id) {
    e.preventDefault();
    e.stopPropagation();
    selectCard(id, false);
    const S    = _getS();
    const card = S.staff.find(function (s) { return s.id === id; });
    if (!card || typeof SFEUI === 'undefined') return;

    SFEUI.showCtxMenu(e.clientX, e.clientY, [
      { icon: '✏️', label: 'Edit Staff',     action: function () { SFEApp.openEditStaff(id); } },
      { icon: '➕', label: 'Tambah Child',   action: function () { SFEApp.openAddStaff(id); } },
      { icon: '📋', label: 'Duplikat',       action: function () { SFEApp.dupStaff(id); } },
      { sep: true },
      { icon: card.locked ? '🔓' : '🔒',
        label: card.locked ? 'Unlock' : 'Lock',
        action: function () { SFEApp.toggleLock(id); } },
      { sep: true },
      { icon: '🗑️', label: 'Hapus',         action: function () { SFEApp.confirmDelete(id); }, danger: true },
    ]);
  }

  /* ════════════════════════════════════════
     RUBBER-BAND SELECTION
  ════════════════════════════════════════ */
  function _updateSelBox(curX, curY) {
    const box   = document.getElementById('cvSelBox');
    if (!box || !_selecting) return;
    const x     = Math.min(_selecting.startX, curX);
    const y     = Math.min(_selecting.startY, curY);
    const w     = Math.abs(curX - _selecting.startX);
    const h     = Math.abs(curY - _selecting.startY);
    box.style.left   = x + 'px';
    box.style.top    = y + 'px';
    box.style.width  = w + 'px';
    box.style.height = h + 'px';
  }

  function _finishRubberBand() {
    const box = document.getElementById('cvSelBox');
    if (box) box.classList.add('hidden');
    if (!_selecting) return;

    const S   = _getS();
    /* Find cards whose center falls within selection rect */
    _cards.querySelectorAll('.sfe-card').forEach(function (el) {
      const id  = el.dataset.id;
      const s   = S.staff.find(function (x) { return x.id === id; });
      if (!s) return;
      const cx  = (s.x || 0) + CARD_W_DEFAULT / 2;
      const cy  = (s.y || 0) + CARD_H_DEFAULT / 2;
      const rx  = Math.min(_selecting.startX, cx);
      const ry  = Math.min(_selecting.startY, cy);
      /* Check if card center is inside box */
      const inX = cx >= Math.min(_selecting.startX, _selecting._endX || cx) &&
                  cx <= Math.max(_selecting.startX, _selecting._endX || cx);
      const inY = cy >= Math.min(_selecting.startY, _selecting._endY || cy) &&
                  cy <= Math.max(_selecting.startY, _selecting._endY || cy);
      if (inX && inY) _selectedIds.add(id);
    });

    _selecting = null;
    _applySelection();
  }

  /* ════════════════════════════════════════
     SMART GUIDES
  ════════════════════════════════════════ */
  function _showSmartGuides(movingId, pos) {
    if (!_guides) return;
    _guides.innerHTML = '';
    const S   = _getS();
    const mx  = pos.x;
    const my  = pos.y;
    const mxc = mx + CARD_W_DEFAULT / 2;
    const myc = my + CARD_H_DEFAULT / 2;

    S.staff.filter(function (s) { return s.id !== movingId; }).forEach(function (s) {
      const sx  = s.x || 0;
      const sy  = s.y || 0;
      const sxc = sx + CARD_W_DEFAULT / 2;
      const syc = sy + CARD_H_DEFAULT / 2;

      /* Left edges align */
      if (Math.abs(mx - sx) < GUIDE_THRESH) _addGuide('v', sx);
      /* Centers align H */
      if (Math.abs(mxc - sxc) < GUIDE_THRESH) _addGuide('v', sxc);
      /* Right edges align */
      if (Math.abs(mx + CARD_W_DEFAULT - (sx + CARD_W_DEFAULT)) < GUIDE_THRESH) _addGuide('v', sx + CARD_W_DEFAULT);
      /* Top edges align */
      if (Math.abs(my - sy) < GUIDE_THRESH) _addGuide('h', sy);
      /* Centers align V */
      if (Math.abs(myc - syc) < GUIDE_THRESH) _addGuide('h', syc);
      /* Bottom edges align */
      if (Math.abs(my + CARD_H_DEFAULT - (sy + CARD_H_DEFAULT)) < GUIDE_THRESH) _addGuide('h', sy + CARD_H_DEFAULT);
    });
  }

  function _addGuide(dir, pos) {
    if (!_guides) return;
    const el = document.createElement('div');
    el.className = 'cv-guide ' + dir + ' visible';
    if (dir === 'h') el.style.top  = pos + 'px';
    else             el.style.left = pos + 'px';
    _guides.appendChild(el);
  }

  function _hideSmartGuides() {
    if (_guides) _guides.innerHTML = '';
  }

  /* ════════════════════════════════════════
     ZOOM
  ════════════════════════════════════════ */
  function _onWheel(e) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta  = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
    const newZ   = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, _zoom + delta));
    _applyZoom(newZ, e.clientX, e.clientY);
  }

  function _applyZoom(newZ, pivotX, pivotY) {
    const old    = _zoom;
    _zoom        = newZ;

    if (_canvas) {
      _canvas.style.transform = 'scale(' + _zoom + ')';
    }

    /* Adjust scroll to zoom toward cursor */
    if (pivotX !== undefined && _scroll) {
      const rect = _scroll.getBoundingClientRect();
      const ox   = pivotX - rect.left;
      const oy   = pivotY - rect.top;
      _scroll.scrollLeft = (_scroll.scrollLeft + ox) * (_zoom / old) - ox;
      _scroll.scrollTop  = (_scroll.scrollTop  + oy) * (_zoom / old) - oy;
    }

    if (typeof SFEUI !== 'undefined') SFEUI.updateZoomDisplay(_zoom * 100);

    /* Update sidebar zoom label */
    const lbl = document.getElementById('sbZoomLbl');
    if (lbl) lbl.textContent = Math.round(_zoom * 100) + '%';
  }

  function zoomIn()    { _applyZoom(Math.min(ZOOM_MAX, _zoom + ZOOM_STEP)); }
  function zoomOut()   { _applyZoom(Math.max(ZOOM_MIN, _zoom - ZOOM_STEP)); }
  function zoomReset() { _applyZoom(1); }

  function zoomFit() {
    if (!_canvas || !_scroll) return;
    const sw = _scroll.clientWidth  - 120;
    const sh = _scroll.clientHeight - 120;
    const cw = parseInt(_canvas.dataset.w, 10) || 1200;
    const ch = parseInt(_canvas.dataset.h, 10) || 675;
    const z  = Math.min(sw / cw, sh / ch, ZOOM_MAX);
    _applyZoom(Math.max(ZOOM_MIN, z));
    /* Center */
    setTimeout(function () {
      if (!_scroll) return;
      const scaled_w = cw * _zoom;
      const scaled_h = ch * _zoom;
      _scroll.scrollLeft = Math.max(0, (scaled_w  - _scroll.clientWidth)  / 2 - 60);
      _scroll.scrollTop  = Math.max(0, (scaled_h  - _scroll.clientHeight) / 2 - 60);
    }, 50);
  }

  function setTool(tool) {
    _tool = tool;
    if (_scroll) _scroll.style.cursor = tool === 'pan' ? 'grab' : '';
  }

  /* ════════════════════════════════════════
     TOUCH EVENTS
  ════════════════════════════════════════ */
  let _lastTouchDist = 0;

  function _onTouchStart(e) {
    if (e.touches.length === 2) {
      e.preventDefault();
      _lastTouchDist = _touchDist(e.touches);
    }
  }

  function _onTouchMove(e) {
    if (_dragging && e.touches.length === 1) {
      e.preventDefault();
      _handleDrag(e.touches[0].clientX, e.touches[0].clientY);
      return;
    }
    if (e.touches.length === 2) {
      e.preventDefault();
      const dist  = _touchDist(e.touches);
      const delta = (dist - _lastTouchDist) / 200;
      _lastTouchDist = dist;
      _applyZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, _zoom + delta)));
    }
  }

  function _onTouchEnd(e) {
    if (_dragging && e.touches.length === 0) _finishDrag();
  }

  function _touchDist(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* ════════════════════════════════════════
     FLOAT BAR BUTTONS
  ════════════════════════════════════════ */
  function _bindFloatBarButtons() {
    const map = {
      fbEdit:    function () { const id = _firstSel(); if (id) SFEApp.openEditStaff(id); },
      fbChild:   function () { const id = _firstSel(); if (id) SFEApp.openAddStaff(id); },
      fbDup:     function () { SFEApp.dupSelected(); },
      fbLock:    function () { const id = _firstSel(); if (id) SFEApp.toggleLock(id); },
      fbDel:     function () { SFEApp.deleteSelected(); },
    };
    Object.keys(map).forEach(function (btnId) {
      const btn = document.getElementById(btnId);
      if (btn) btn.addEventListener('click', map[btnId]);
    });
  }

  function _firstSel() {
    return _selectedIds.size > 0 ? Array.from(_selectedIds)[0] : null;
  }

  /* ════════════════════════════════════════
     SVG CONNECTORS
  ════════════════════════════════════════ */
  function _drawConnectors(S, overridePositions) {
    if (!_svg || !_cards) return;
    _svg.innerHTML = '';

    /* Arrow marker def */
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'arrowHead');
    marker.setAttribute('markerWidth',  '8');
    marker.setAttribute('markerHeight', '8');
    marker.setAttribute('refX',  '6');
    marker.setAttribute('refY',  '3');
    marker.setAttribute('orient','auto');
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    poly.setAttribute('points', '0 0, 8 3, 0 6');
    poly.setAttribute('fill', S.connColor || '#00d4ff');
    poly.setAttribute('opacity', '0.6');
    marker.appendChild(poly);
    defs.appendChild(marker);
    _svg.appendChild(defs);

    const override = overridePositions || {};
    const connStyle = S.connStyle || 'bezier';
    const connColor = S.connColor || '#00d4ff';

    S.staff.forEach(function (child) {
      if (!child.parentId) return;
      const parent = S.staff.find(function (s) { return s.id === child.parentId; });
      if (!parent) return;

      /* Get positions — use override if dragging */
      const pPos = override[parent.id] || { x: parent.x || 0, y: parent.y || 0 };
      const cPos = override[child.id]  || { x: child.x  || 0, y: child.y  || 0 };

      /* Measure actual card heights from DOM */
      const pEl  = _cards.querySelector('[data-id="' + parent.id + '"]');
      const cEl  = _cards.querySelector('[data-id="' + child.id  + '"]');
      const pH   = pEl ? pEl.offsetHeight : CARD_H_DEFAULT;
      const pW   = pEl ? pEl.offsetWidth  : CARD_W_DEFAULT;
      const cW   = cEl ? cEl.offsetWidth  : CARD_W_DEFAULT;

      /* Connection points */
      const x1   = pPos.x + pW / 2;
      const y1   = pPos.y + pH;
      const x2   = cPos.x + cW / 2;
      const y2   = cPos.y;

      const d    = _pathD(connStyle, x1, y1, x2, y2);

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('class', 'cv-connector');
      path.setAttribute('data-type', connStyle);
      path.setAttribute('stroke', connColor);
      path.setAttribute('stroke-width', '1.5');
      path.setAttribute('stroke-opacity', '0.5');
      path.setAttribute('fill', 'none');

      _svg.appendChild(path);

      /* Endpoint dot */
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', x2);
      dot.setAttribute('cy', y2);
      dot.setAttribute('r',  '3');
      dot.setAttribute('fill', connColor);
      dot.setAttribute('opacity', '0.55');
      _svg.appendChild(dot);
    });
  }

  function _pathD(style, x1, y1, x2, y2) {
    const my = (y1 + y2) / 2;
    switch (style) {
      case 'straight':
        return 'M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2;

      case 'ortho':
        return 'M' + x1 + ',' + y1 +
               ' L' + x1 + ',' + my +
               ' L' + x2 + ',' + my +
               ' L' + x2 + ',' + y2;

      case 'step': {
        const step = Math.abs(x2 - x1) / 2;
        return 'M' + x1 + ',' + y1 +
               ' L' + x1 + ',' + (y1 + 20) +
               ' Q' + x1 + ',' + my + ' ' + (x1 + (x2 > x1 ? step : -step)) + ',' + my +
               ' L' + (x2 - (x2 > x1 ? 0 : 0)) + ',' + my +
               ' Q' + x2 + ',' + my + ' ' + x2 + ',' + (y2 - 20) +
               ' L' + x2 + ',' + y2;
      }

      case 'bezier':
      default:
        return 'M' + x1 + ',' + y1 +
               ' C' + x1 + ',' + my +
               ' '  + x2 + ',' + my +
               ' '  + x2 + ',' + y2;
    }
  }

  /* ════════════════════════════════════════
     AUTO-LAYOUT
     Positions cards in a tree based on role.level,
     then staff parent/child relationships.
  ════════════════════════════════════════ */
  function autoLayout() {
    const S   = _getS();
    if (!S.staff.length) return;

    /* Build adjacency map */
    const map = {};
    S.staff.forEach(function (s) { map[s.id] = Object.assign({}, s, { children: [] }); });
    S.staff.forEach(function (s) {
      if (s.parentId && map[s.parentId]) map[s.parentId].children.push(map[s.id]);
    });
    const roots = S.staff.filter(function (s) { return !s.parentId || !map[s.parentId]; });

    /* Sort roots by role level */
    roots.sort(function (a, b) {
      const ra = S.roles.find(function (r) { return r.id === a.roleId; });
      const rb = S.roles.find(function (r) { return r.id === b.roleId; });
      return ((ra && ra.level) || 99) - ((rb && rb.level) || 99);
    });

    const canvasW = parseInt(_canvas ? _canvas.dataset.w : 1200, 10) || 1200;
    const positions = {};

    /* Recursive layout: compute subtree widths first, then position */
    function subtreeWidth(node) {
      if (!node.children.length) return CARD_W_DEFAULT;
      const childrenW = node.children.reduce(function (sum, c) {
        return sum + subtreeWidth(map[c.id]) + SIBLING_GAP_X;
      }, -SIBLING_GAP_X);
      return Math.max(CARD_W_DEFAULT, childrenW);
    }

    function layoutNode(node, cx, y) {
      positions[node.id] = {
        x: cx - CARD_W_DEFAULT / 2,
        y: y
      };
      if (!node.children.length) return;
      const totalW = node.children.reduce(function (sum, c) {
        return sum + subtreeWidth(map[c.id]) + SIBLING_GAP_X;
      }, -SIBLING_GAP_X);
      let curX = cx - totalW / 2;
      node.children.forEach(function (child) {
        const cw = subtreeWidth(map[child.id]);
        layoutNode(map[child.id], curX + cw / 2, y + CARD_H_DEFAULT + LEVEL_GAP_Y);
        curX += cw + SIBLING_GAP_X;
      });
    }

    /* Layout roots */
    if (roots.length === 1) {
      layoutNode(map[roots[0].id], canvasW / 2, CANVAS_PAD_TOP);
    } else {
      const totalRootW = roots.reduce(function (sum, r) {
        return sum + subtreeWidth(map[r.id]) + SIBLING_GAP_X;
      }, -SIBLING_GAP_X);
      let curX = canvasW / 2 - totalRootW / 2;
      roots.forEach(function (r) {
        const rw = subtreeWidth(map[r.id]);
        layoutNode(map[r.id], curX + rw / 2, CANVAS_PAD_TOP);
        curX += rw + SIBLING_GAP_X;
      });
    }

    /* Apply positions */
    const staff = S.staff.map(function (s) {
      const pos = positions[s.id];
      return pos ? Object.assign({}, s, { x: pos.x, y: pos.y, rotate: 0, scaleX: 1, scaleY: 1 }) : s;
    });

    _setS({ staff: staff });

    /* Expand canvas height if needed */
    setTimeout(function () {
      const maxY = Math.max.apply(null, staff.map(function (s) { return (s.y || 0) + CARD_H_DEFAULT + 60; }));
      const ch   = parseInt(_canvas ? _canvas.dataset.h : 675, 10) || 675;
      if (maxY > ch && _canvas) {
        _canvas.style.height = maxY + 'px';
        _canvas.dataset.h    = maxY;
      }
      _drawConnectors(_getS());
    }, 100);

    if (typeof SFEUI !== 'undefined') SFEUI.toast('✅ Auto-Layout diterapkan!', 'ok');
  }

  /* ════════════════════════════════════════
     ALIGN SELECTED CARDS
  ════════════════════════════════════════ */
  function alignCards(direction) {
    if (_selectedIds.size < 2) {
      if (typeof SFEUI !== 'undefined') SFEUI.toast('⚠️ Pilih minimal 2 card dulu.', 'warn');
      return;
    }
    const S    = _getS();
    const sels = S.staff.filter(function (s) { return _selectedIds.has(s.id); });

    let refX, refY;
    switch (direction) {
      case 'left':    refX = Math.min.apply(null, sels.map(function (s) { return s.x || 0; })); break;
      case 'right':   refX = Math.max.apply(null, sels.map(function (s) { return (s.x || 0) + CARD_W_DEFAULT; })) - CARD_W_DEFAULT; break;
      case 'centerH': refX = sels.reduce(function (a, s) { return a + (s.x || 0); }, 0) / sels.length; break;
      case 'top':     refY = Math.min.apply(null, sels.map(function (s) { return s.y || 0; })); break;
      case 'bottom':  refY = Math.max.apply(null, sels.map(function (s) { return (s.y || 0) + CARD_H_DEFAULT; })) - CARD_H_DEFAULT; break;
      case 'centerV': refY = sels.reduce(function (a, s) { return a + (s.y || 0); }, 0) / sels.length; break;
    }

    const staff = S.staff.map(function (s) {
      if (!_selectedIds.has(s.id)) return s;
      const patch = {};
      if (refX !== undefined) patch.x = refX;
      if (refY !== undefined) patch.y = refY;
      return Object.assign({}, s, patch);
    });

    _setS({ staff: staff });
  }

  /* ════════════════════════════════════════
     FOCUS CARD (from search)
  ════════════════════════════════════════ */
  function focusCard(id) {
    selectCard(id, false);
    const el = _cards && _cards.querySelector('[data-id="' + id + '"]');
    if (!el) return;
    /* Scroll canvas to show it */
    const canvasRect = _canvas.getBoundingClientRect();
    const elRect     = el.getBoundingClientRect();
    const offsetX    = elRect.left - canvasRect.left - _scroll.clientWidth  / 2 + elRect.width  / 2;
    const offsetY    = elRect.top  - canvasRect.top  - _scroll.clientHeight / 2 + elRect.height / 2;
    _scroll.scrollBy({ left: offsetX, top: offsetY, behavior: 'smooth' });
  }

  /* ════════════════════════════════════════
     EMPTY STATE TOGGLE
  ════════════════════════════════════════ */
  function _toggleEmpty(show) {
    if (_empty) _empty.classList.toggle('hidden', !show);
  }

  /* ════════════════════════════════════════
     COORDINATE HELPER
     Convert viewport coords → canvas coords
     (accounts for zoom and scroll)
  ════════════════════════════════════════ */
  function _canvasPoint(clientX, clientY) {
    if (!_canvas || !_scroll) return { x: 0, y: 0 };
    const cRect  = _canvas.getBoundingClientRect();
    const x      = (clientX - cRect.left) / _zoom;
    const y      = (clientY - cRect.top)  / _zoom;
    return { x: x, y: y };
  }

  /* ════════════════════════════════════════
     EXPORT PREP
  ════════════════════════════════════════ */
  function prepareForExport() {
    if (_canvas) _canvas.classList.add('exporting');
  }

  function cleanupAfterExport() {
    if (_canvas) _canvas.classList.remove('exporting');
  }

  function getCanvasEl() { return _canvas; }

  /* ════════════════════════════════════════
     HELPERS
  ════════════════════════════════════════ */
  function _hexA(hex, alpha) {
    const h = (hex || '#000').replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) || 0;
    const g = parseInt(h.slice(2, 4), 16) || 0;
    const b = parseInt(h.slice(4, 6), 16) || 0;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function _shadeColor(hex, amt) {
    const h = (hex || '#000').replace('#', '');
    const r = Math.max(0, Math.min(255, parseInt(h.slice(0,2),16) + amt));
    const g = Math.max(0, Math.min(255, parseInt(h.slice(2,4),16) + amt));
    const b = Math.max(0, Math.min(255, parseInt(h.slice(4,6),16) + amt));
    return '#' + r.toString(16).padStart(2,'0') + g.toString(16).padStart(2,'0') + b.toString(16).padStart(2,'0');
  }

  function _esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  /* ── Public API ── */
  return {
    init,
    render,
    applyAspectRatio,
    applyBackground,
    autoLayout,
    alignCards,
    focusCard,
    selectCard,
    clearSelection,
    selectAll,
    getSelectedIds,
    zoomIn,
    zoomOut,
    zoomReset,
    zoomFit,
    setTool,
    prepareForExport,
    cleanupAfterExport,
    getCanvasEl,
  };

})();
