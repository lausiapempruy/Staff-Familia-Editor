/* ═══════════════════════════════════════════════════════
   STAFF FAMILIA EDITOR — ui.js
   Part 3/5 | UI logic: modals, settings, roles,
   toast, search, stats, help, theme/font loader,
   context menu, float toolbar, right panel
   GitHub: balaiyasajerasi/Staff-Familia-Editor
═══════════════════════════════════════════════════════ */

'use strict';

const SFEUI = (function () {

  /* ── Internal refs (populated on init) ── */
  let _API    = null;  // parsed sfe-api.json
  let _getS   = null;  // () => state
  let _setS   = null;  // (patch) => void  — merges patch into state + dirty

  /* ════════════════════════════════════════
     INIT
  ════════════════════════════════════════ */
  function init(api, getState, setState) {
    _API  = api;
    _getS = getState;
    _setS = setState;

    _bindCloseButtons();
    _bindOverlayDismiss();
    _bindSettingsTabs();
    _bindHelpTabs();
    _bindKeyboard();
    _bindSbTools();
    _bindWatermarkToggle();
    _bindRadiusSlider();
    _bindGridSzSlider();
    _buildFontSelect();
    _buildThemeGrid();
    _buildCardStyleGrid();
    _buildARGrid();
    _buildBGGrid();
    _buildConnStyleSelect();
    _buildExpResCards();
    _buildExpResSettings();
    _bindLogoUpload();
    _bindBGImageUpload();
    _bindImportJSON();
    _bindAvatarUpload();
    _bindSearchInput();
  }

  /* ════════════════════════════════════════
     MODAL HELPERS
  ════════════════════════════════════════ */
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.removeAttribute('hidden');
    el.setAttribute('aria-hidden', 'false');
    /* Focus first focusable element */
    const focusable = el.querySelector('button, input, select, textarea, [tabindex]');
    if (focusable) setTimeout(function () { focusable.focus(); }, 60);
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.setAttribute('hidden', '');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeAllModals() {
    document.querySelectorAll('.sfe-overlay:not([hidden])').forEach(function (el) {
      el.setAttribute('hidden', '');
    });
  }

  function _bindCloseButtons() {
    document.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-close]');
      if (btn) closeModal(btn.dataset.close);
    });
  }

  function _bindOverlayDismiss() {
    document.querySelectorAll('.sfe-overlay').forEach(function (ov) {
      ov.addEventListener('click', function (e) {
        if (e.target === ov) closeModal(ov.id);
      });
    });
  }

  /* ════════════════════════════════════════
     SETTINGS TABS
  ════════════════════════════════════════ */
  function _bindSettingsTabs() {
    const bar = document.getElementById('settTabBar');
    if (!bar) return;
    bar.addEventListener('click', function (e) {
      const tab = e.target.closest('.sfe-tab');
      if (!tab) return;
      const id = tab.dataset.stab;
      bar.querySelectorAll('.sfe-tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      document.querySelectorAll('#settModal .sfe-pane').forEach(function (p) { p.classList.remove('active'); });
      const pane = document.getElementById('sp-' + id);
      if (pane) pane.classList.add('active');
    });
  }

  function switchSettTab(tabId) {
    const tab = document.querySelector('#settTabBar .sfe-tab[data-stab="' + tabId + '"]');
    if (tab) tab.click();
  }

  /* ════════════════════════════════════════
     HELP TABS
  ════════════════════════════════════════ */
  function _bindHelpTabs() {
    const modal = document.getElementById('helpModal');
    if (!modal) return;
    modal.addEventListener('click', function (e) {
      const tab = e.target.closest('.htab');
      if (!tab) return;
      const id = tab.dataset.htab;
      modal.querySelectorAll('.htab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      modal.querySelectorAll('.help-pane').forEach(function (p) { p.classList.remove('active'); });
      const pane = document.getElementById('hp-' + id);
      if (pane) pane.classList.add('active');
    });
  }

  /* ════════════════════════════════════════
     KEYBOARD SHORTCUTS
  ════════════════════════════════════════ */
  function _bindKeyboard() {
    document.addEventListener('keydown', function (e) {
      /* Ignore inside inputs/textareas */
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      /* Escape: close topmost modal or deselect */
      if (e.key === 'Escape') {
        const open = document.querySelector('.sfe-overlay:not([hidden])');
        if (open) { closeModal(open.id); return; }
        if (typeof SFEEditor !== 'undefined') SFEEditor.clearSelection();
        return;
      }

      if (inInput) return;

      /* Ctrl combos */
      if (e.ctrlKey || e.metaKey) {
        switch (e.key.toLowerCase()) {
          case 'z': e.preventDefault(); SFEApp.undo(); break;
          case 'y': e.preventDefault(); SFEApp.redo(); break;
          case 'd': e.preventDefault(); SFEApp.dupSelected(); break;
          case 'a': e.preventDefault(); SFEApp.selectAll(); break;
          case 's': e.preventDefault(); SFEApp.forceSave(); break;
        }
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); SFEApp.redo(); return; }

      /* Single key shortcuts */
      switch (e.key) {
        case 'Delete':
        case 'Backspace':
          SFEApp.deleteSelected();
          break;
        case 'g': case 'G':
          SFEApp.toggleGrid();
          break;
        case '+': case '=':
          SFECanvas.zoomIn();
          break;
        case '-':
          SFECanvas.zoomOut();
          break;
        case '0':
          SFECanvas.zoomReset();
          break;
        case 'f': case 'F':
          SFECanvas.zoomFit();
          break;
        case 'v': case 'V':
          _setActiveTool('select');
          break;
        case 'h': case 'H':
          _setActiveTool('pan');
          break;
      }
    });
  }

  function _setActiveTool(tool) {
    document.querySelectorAll('.sb-tool[data-tool]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    if (typeof SFECanvas !== 'undefined') SFECanvas.setTool(tool);
  }

  function _bindSbTools() {
    document.querySelectorAll('.sb-tool[data-tool]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        _setActiveTool(btn.dataset.tool);
      });
    });
  }

  /* ════════════════════════════════════════
     TOAST SYSTEM
  ════════════════════════════════════════ */
  function toast(msg, type, duration) {
    const host = document.getElementById('toastHost');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    host.appendChild(el);
    const ms = duration || 2800;
    setTimeout(function () {
      el.classList.add('out');
      el.addEventListener('animationend', function () { el.remove(); }, { once: true });
    }, ms);
  }

  /* ════════════════════════════════════════
     SAVE STATUS (bottom bar)
  ════════════════════════════════════════ */
  function setSaveStatus(dirty) {
    const el = document.getElementById('sbSaveStatus');
    if (!el) return;
    if (dirty) {
      el.textContent = '● Belum tersimpan';
      el.className = 'sb-chip sb-unsaved';
    } else {
      el.textContent = '● Tersimpan';
      el.className = 'sb-chip sb-saved';
    }
  }

  function updateStaffCount(count) {
    const el = document.getElementById('sbStaffCount');
    if (el) el.textContent = count + ' staff';
    const el2 = document.getElementById('bbStaffCount');
    if (el2) el2.textContent = count + ' staff';
  }

  function updateZoomDisplay(pct) {
    ['sbZoom', 'sbZoomLbl', 'sidebarZoomLbl', 'bbZoom', 'zoomLabel'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = Math.round(pct) + '%';
    });
  }

  function updateARDisplay(label) {
    const el = document.getElementById('sbAR');
    if (el) el.textContent = label || '';
    const el2 = document.getElementById('bbArLabel');
    if (el2) el2.textContent = label || '';
  }

  function updateCursor(x, y) {
    const el = document.getElementById('sbCursor');
    if (el) el.textContent = Math.round(x) + ', ' + Math.round(y);
    const el2 = document.getElementById('bbCursorPos');
    if (el2) el2.textContent = Math.round(x) + ', ' + Math.round(y);
  }

  function updateOrgName(name) {
    const els = document.querySelectorAll('#tbOrg, #tbOrgDisplay');
    els.forEach(function (el) {
      el.textContent = name || '— Nama Organisasi —';
    });
  }

  /* ════════════════════════════════════════
     UNDO / REDO BUTTON STATE
  ════════════════════════════════════════ */
  function updateUndoRedo() {
    const undo = document.getElementById('undoBtn');
    const redo = document.getElementById('redoBtn');
    if (undo) undo.disabled = !SFEStorage.canUndo();
    if (redo) redo.disabled = !SFEStorage.canRedo();
  }

  /* ════════════════════════════════════════
     SETTINGS FORM — POPULATE
  ════════════════════════════════════════ */
  function populateSettingsForm() {
    const S = _getS();

    /* General */
    _val('s-orgName', S.orgName);
    _val('s-tagline', S.tagline);
    _chk('s-wm', S.showWatermark);
    _val('s-wmTxt', S.watermarkText);
    _chk('s-showCount', S.showCount);
    _toggleWmTxt(S.showWatermark);

    /* Logo preview */
    _updateLogoPreview(S.orgLogo);

    /* Appearance */
    _selectTheme(S.themeId);
    _selectFont(S.fontId);
    _selectCardStyle(S.cardStyle);
    _val('s-radius', S.cardRadius);
    document.getElementById('radiusDisp').textContent = S.cardRadius;
    _chk('s-anim', S.animations);
    _chk('s-badge', S.showBadge);
    _chk('s-socials', S.showSocials);
    _chk('s-notes', S.showNotes);

    /* Canvas */
    _selectAR(S.aspectRatio);
    _val('s-arW', S.arCustomW);
    _val('s-arH', S.arCustomH);
    const arCustom = document.getElementById('arCustomRow');
    if (arCustom) arCustom.classList.toggle('hidden', S.aspectRatio !== 'custom');
    _selectBG(S.canvasBg);
    _val('s-bgColor', S.bgColor);
    _val('s-connStyle', S.connStyle);
    _val('s-connColor', S.connColor);
    _chk('s-grid', S.showGrid);
    _chk('s-snap', S.snapToGrid);
    _chk('s-guides', S.smartGuides);
    _val('s-gridSz', S.gridSize);
    document.getElementById('gridSzDisp').textContent = S.gridSize;
    _showBGExtras(S.canvasBg);

    /* Export */
    _selectExpRes(S.exportRes);
    _val('s-filename', S.exportFilename);
    _chk('s-expwm', S.exportWatermark);

    /* Advanced */
    _val('s-css', S.customCSS);
    _chk('s-autosave', S.autoSave);

    /* Roles */
    renderRoleList();
  }

  /* ════════════════════════════════════════
     SETTINGS FORM — SAVE (read DOM → state)
  ════════════════════════════════════════ */
  function readSettingsForm() {
    return {
      orgName:         _gv('s-orgName'),
      tagline:         _gv('s-tagline'),
      showWatermark:   _gc('s-wm'),
      watermarkText:   _gv('s-wmTxt') || 'Created by Staff Familia Editor',
      showCount:       _gc('s-showCount'),
      cardRadius:      parseInt(_gv('s-radius'), 10) || 14,
      animations:      _gc('s-anim'),
      showBadge:       _gc('s-badge'),
      showSocials:     _gc('s-socials'),
      showNotes:       _gc('s-notes'),
      arCustomW:       parseInt(_gv('s-arW'), 10) || 1600,
      arCustomH:       parseInt(_gv('s-arH'), 10) || 900,
      connStyle:       _gv('s-connStyle'),
      connColor:       _gv('s-connColor'),
      showGrid:        _gc('s-grid'),
      snapToGrid:      _gc('s-snap'),
      smartGuides:     _gc('s-guides'),
      gridSize:        parseInt(_gv('s-gridSz'), 10) || 24,
      exportFilename:  _gv('s-filename') || '{org}_{res}_{date}',
      exportWatermark: _gc('s-expwm'),
      customCSS:       _gv('s-css'),
      autoSave:        _gc('s-autosave'),
      bgColor:         _gv('s-bgColor'),
      /* themeId, fontId, cardStyle, aspectRatio, canvasBg, exportRes
         are set inline by their respective pickers */
    };
  }

  /* ════════════════════════════════════════
     WATERMARK TOGGLE VISIBILITY
  ════════════════════════════════════════ */
  function _bindWatermarkToggle() {
    const chk = document.getElementById('s-wm');
    if (!chk) return;
    chk.addEventListener('change', function () { _toggleWmTxt(chk.checked); });
  }
  function _toggleWmTxt(show) {
    const wrap = document.getElementById('wmTxtFg');
    if (wrap) wrap.style.display = show ? '' : 'none';
  }

  /* ════════════════════════════════════════
     RADIUS SLIDER LIVE DISPLAY
  ════════════════════════════════════════ */
  function _bindRadiusSlider() {
    const sl = document.getElementById('s-radius');
    const dp = document.getElementById('radiusDisp');
    if (!sl || !dp) return;
    sl.addEventListener('input', function () { dp.textContent = sl.value; });
  }

  /* ════════════════════════════════════════
     GRID SIZE SLIDER LIVE DISPLAY
  ════════════════════════════════════════ */
  function _bindGridSzSlider() {
    const sl = document.getElementById('s-gridSz');
    const dp = document.getElementById('gridSzDisp');
    if (!sl || !dp) return;
    sl.addEventListener('input', function () { dp.textContent = sl.value; });
  }

  /* ════════════════════════════════════════
     FONT SELECT — BUILD + LOAD
  ════════════════════════════════════════ */
  function _buildFontSelect() {
    const sel = document.getElementById('s-font');
    if (!sel || !_API) return;
    sel.innerHTML = '';
    _API.fonts.forEach(function (f) {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = f.name;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () {
      _setS({ fontId: sel.value });
      loadFont(sel.value);
    });
  }

  function _selectFont(fontId) {
    _val('s-font', fontId);
  }

  function loadFont(fontId) {
    if (!_API) return;
    const f = _API.fonts.find(function (x) { return x.id === fontId; });
    if (!f) return;
    /* Check if already loaded */
    const existing = document.getElementById('fontStylesheet');
    if (existing) existing.href = f.url;
    /* Apply to body */
    document.documentElement.style.setProperty('--font', f.family);
  }

  /* ════════════════════════════════════════
     THEME GRID — BUILD
  ════════════════════════════════════════ */
  function _buildThemeGrid() {
    const grid = document.getElementById('themeGrid');
    if (!grid || !_API) return;
    grid.innerHTML = '';
    _API.themes.forEach(function (t) {
      const btn = document.createElement('button');
      btn.className = 'theme-btn';
      btn.dataset.tid = t.id;
      btn.innerHTML =
        '<span class="theme-swatch" style="background:' + t.swatch + '"></span>' +
        t.emoji + ' ' + t.name;
      btn.addEventListener('click', function () {
        _setS({ themeId: t.id });
        applyTheme(t.id);
        _selectTheme(t.id);
      });
      grid.appendChild(btn);
    });
  }

  function _selectTheme(themeId) {
    document.querySelectorAll('.theme-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tid === themeId);
    });
  }

  function applyTheme(themeId) {
    const t = _API ? _API.themes.find(function (x) { return x.id === themeId; }) : null;
    const attr = t ? t.attr : themeId;
    document.documentElement.setAttribute('data-theme', attr);
    /* Update cycle btn emoji */
    const cycleBtn = document.getElementById('themeCycleBtn');
    if (cycleBtn) {
      const map = { dark: '🌑', light: '☀️', warm: '🟡' };
      cycleBtn.textContent = map[themeId] || '🌓';
    }
  }

  function cycleTheme() {
    const S = _getS();
    const order = ['dark', 'light', 'warm'];
    const cur = order.indexOf(S.themeId);
    const next = order[(cur + 1) % order.length];
    _setS({ themeId: next });
    applyTheme(next);
    _selectTheme(next);
    toast('Tema: ' + (next === 'dark' ? '🌑 Dark' : next === 'light' ? '☀️ Light' : '🟡 Warm'), 'ok', 1500);
  }

  /* ════════════════════════════════════════
     CARD STYLE GRID — BUILD
  ════════════════════════════════════════ */
  function _buildCardStyleGrid() {
    const grid = document.getElementById('csGrid');
    if (!grid || !_API) return;
    grid.innerHTML = '';
    _API.cardStyles.forEach(function (cs) {
      const btn = document.createElement('button');
      btn.className = 'cs-btn';
      btn.dataset.cs = cs.id;
      /* Mini preview */
      const prev = document.createElement('div');
      prev.className = 'cs-preview';
      prev.style.background = cs.previewBg;
      if (cs.id === 'gradient') {
        prev.style.background = 'linear-gradient(135deg,#19223a,#19223a) padding-box,linear-gradient(135deg,#00d4ff,#7c5cff) border-box';
        prev.style.border = '1.5px solid transparent';
      } else {
        prev.style.border = '1px solid ' + cs.previewBorder;
      }
      if (cs.id === 'neon') prev.style.boxShadow = '0 0 6px #00d4ff, 0 0 14px rgba(0,212,255,.3)';
      if (cs.id === 'solid') prev.style.boxShadow = '3px 3px 0 #00d4ff';
      prev.textContent = cs.emoji;
      btn.appendChild(prev);
      btn.appendChild(document.createTextNode(cs.name));
      btn.addEventListener('click', function () {
        _setS({ cardStyle: cs.id });
        _selectCardStyle(cs.id);
      });
      grid.appendChild(btn);
    });
    /* Also populate staff modal card style select */
    _buildCardStyleSelect();
  }

  function _buildCardStyleSelect() {
    const sel = document.getElementById('f-cstyle');
    if (!sel || !_API) return;
    sel.innerHTML = '<option value="">Default (dari settings)</option>';
    _API.cardStyles.forEach(function (cs) {
      const opt = document.createElement('option');
      opt.value = cs.id;
      opt.textContent = cs.emoji + ' ' + cs.name;
      sel.appendChild(opt);
    });
  }

  function _selectCardStyle(id) {
    document.querySelectorAll('.cs-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.cs === id);
    });
  }

  /* ════════════════════════════════════════
     ASPECT RATIO GRID — BUILD
  ════════════════════════════════════════ */
  function _buildARGrid() {
    const grid = document.getElementById('arGrid');
    if (!grid || !_API) return;
    grid.innerHTML = '';
    _API.aspectRatios.forEach(function (ar) {
      const btn = document.createElement('button');
      btn.className = 'ar-btn';
      btn.dataset.ar = ar.id;
      btn.innerHTML = '<b>' + ar.label + '</b><span>' + ar.sub + '</span>';
      btn.addEventListener('click', function () {
        _setS({ aspectRatio: ar.id });
        _selectAR(ar.id);
        const customRow = document.getElementById('arCustomRow');
        if (customRow) customRow.classList.toggle('hidden', ar.id !== 'custom');
        if (typeof SFECanvas !== 'undefined') SFECanvas.applyAspectRatio(ar.id);
      });
      grid.appendChild(btn);
    });
  }

  function _selectAR(id) {
    document.querySelectorAll('.ar-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.ar === id);
    });
    /* Update status bar */
    if (_API) {
      const ar = _API.aspectRatios.find(function (x) { return x.id === id; });
      if (ar) updateARDisplay(ar.label);
    }
  }

  /* ════════════════════════════════════════
     BACKGROUND GRID — BUILD
  ════════════════════════════════════════ */
  function _buildBGGrid() {
    const grid = document.getElementById('bgGrid');
    if (!grid || !_API) return;
    grid.innerHTML = '';
    _API.canvasBackgrounds.forEach(function (bg) {
      const btn = document.createElement('button');
      btn.className = 'bg-btn';
      btn.dataset.bg = bg.id;
      btn.textContent = bg.name;
      btn.addEventListener('click', function () {
        _setS({ canvasBg: bg.id });
        _selectBG(bg.id);
        _showBGExtras(bg.id);
        if (typeof SFECanvas !== 'undefined') SFECanvas.applyBackground(bg.id);
      });
      grid.appendChild(btn);
    });
  }

  function _selectBG(id) {
    document.querySelectorAll('.bg-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.bg === id);
    });
  }

  function _showBGExtras(id) {
    const colorEl = document.getElementById('s-bgColor');
    const imgRow  = document.getElementById('bgImgRow');
    if (colorEl) colorEl.style.display = id === 'color' ? 'block' : 'none';
    if (imgRow)  imgRow.style.display  = id === 'image' ? 'block' : 'none';
  }

  /* ════════════════════════════════════════
     CONNECTOR STYLE SELECT — BUILD
  ════════════════════════════════════════ */
  function _buildConnStyleSelect() {
    const sel = document.getElementById('s-connStyle');
    if (!sel || !_API) return;
    sel.innerHTML = '';
    _API.connectorStyles.forEach(function (c) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
  }

  /* ════════════════════════════════════════
     EXPORT RES CARDS (export modal) — BUILD
  ════════════════════════════════════════ */
  function _buildExpResCards() {
    const wrap = document.getElementById('expResCards');
    if (!wrap || !_API) return;
    wrap.innerHTML = '';
    _API.exportPresets.forEach(function (p) {
      const card = document.createElement('button');
      card.className = 'exp-card';
      card.dataset.res = p.id;
      card.innerHTML =
        '<span class="exp-card-label">' + p.name + '</span>' +
        '<span class="exp-card-name">' + p.sub + '</span>' +
        '<span class="exp-card-desc">' + p.desc + '</span>' +
        '<span class="exp-card-delay">⏱ ' + (p.delay / 1000) + 's render</span>';
      card.addEventListener('click', function () {
        wrap.querySelectorAll('.exp-card').forEach(function (c) { c.classList.remove('active'); });
        card.classList.add('active');
        _setS({ exportRes: p.id });
      });
      wrap.appendChild(card);
    });
    /* Select default */
    const defRes = _getS ? _getS().exportRes || '1080' : '1080';
    const defCard = wrap.querySelector('[data-res="' + defRes + '"]');
    if (defCard) defCard.classList.add('active');
  }

  /* ════════════════════════════════════════
     EXPORT RES SETTINGS (settings modal) — BUILD
  ════════════════════════════════════════ */
  function _buildExpResSettings() {
    const wrap = document.getElementById('expResSel');
    if (!wrap || !_API) return;
    wrap.innerHTML = '';
    _API.exportPresets.forEach(function (p) {
      const btn = document.createElement('button');
      btn.className = 'ers-btn';
      btn.dataset.res = p.id;
      btn.innerHTML = p.name + '<span>' + p.sub + '</span>';
      btn.addEventListener('click', function () {
        wrap.querySelectorAll('.ers-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        _setS({ exportRes: p.id });
      });
      wrap.appendChild(btn);
    });
  }

  function _selectExpRes(id) {
    document.querySelectorAll('.ers-btn, .exp-card').forEach(function (b) {
      b.classList.toggle('active', b.dataset.res === id);
    });
  }

  /* ════════════════════════════════════════
     LOGO UPLOAD
  ════════════════════════════════════════ */
  function _bindLogoUpload() {
    const box    = document.getElementById('logoBox');
    const file   = document.getElementById('logoFile');
    const remBtn = document.getElementById('logoRemBtn');

    if (box && file) {
      box.addEventListener('click', function () { file.click(); });
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') file.click(); });
      file.addEventListener('change', function (e) {
        const f = e.target.files[0];
        if (!f) return;
        _readImage(f, function (url) {
          _setS({ orgLogo: url });
          _updateLogoPreview(url);
          toast('✅ Logo diupload!', 'ok');
        });
        file.value = '';
      });
    }
    if (remBtn) {
      remBtn.addEventListener('click', function () {
        _setS({ orgLogo: null });
        _updateLogoPreview(null);
      });
    }
  }

  function _updateLogoPreview(url) {
    const img    = document.getElementById('logoBoxImg');
    const empty  = document.getElementById('logoBoxEmpty');
    const remBtn = document.getElementById('logoRemBtn');
    if (!img) return;
    if (url) {
      img.src = url;
      img.style.display = 'block';
      if (empty)  empty.style.display  = 'none';
      if (remBtn) remBtn.style.display  = '';
    } else {
      img.src = '';
      img.style.display = 'none';
      if (empty)  empty.style.display  = '';
      if (remBtn) remBtn.style.display  = 'none';
    }
  }

  /* ════════════════════════════════════════
     BG IMAGE UPLOAD
  ════════════════════════════════════════ */
  function _bindBGImageUpload() {
    const btn  = document.getElementById('bgImgUpBtn');
    const file = document.getElementById('bgImgFile');
    if (!btn || !file) return;
    btn.addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function (e) {
      const f = e.target.files[0];
      if (!f) return;
      _readImage(f, function (url) {
        _setS({ bgImage: url });
        if (typeof SFECanvas !== 'undefined') SFECanvas.applyBackground('image');
        toast('✅ Background gambar diset!', 'ok');
      });
      file.value = '';
    });
  }

  /* ════════════════════════════════════════
     JSON IMPORT
  ════════════════════════════════════════ */
  function _bindImportJSON() {
    const file = document.getElementById('importFile');
    if (!file) return;
    file.addEventListener('change', function (e) {
      const f = e.target.files[0];
      if (!f) return;
      SFEStorage.importJSON(f, SFEApp.getDefaults(), function (merged) {
        SFEApp.loadState(merged);
        closeModal('settModal');
        toast('✅ Data berhasil diimport!', 'ok');
      }, function (err) {
        toast('❌ Import gagal: ' + err, 'err');
      });
      file.value = '';
    });
  }

  /* ════════════════════════════════════════
     AVATAR UPLOAD (staff modal)
  ════════════════════════════════════════ */
  function _bindAvatarUpload() {
    const zone = document.getElementById('avUpZone');
    const file = document.getElementById('avFile');

    if (zone && file) {
      zone.addEventListener('click', function () { file.click(); });
      zone.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') file.click(); });

      /* Drag & drop */
      zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.style.borderColor = 'var(--ac)'; });
      zone.addEventListener('dragleave', function () { zone.style.borderColor = ''; });
      zone.addEventListener('drop', function (e) {
        e.preventDefault();
        zone.style.borderColor = '';
        const f = e.dataTransfer.files[0];
        if (f && f.type.startsWith('image/')) _handleAvatarFile(f);
      });

      file.addEventListener('change', function (e) {
        const f = e.target.files[0];
        if (f) _handleAvatarFile(f);
        file.value = '';
      });
    }
  }

  function _handleAvatarFile(f) {
    if (f.size > 5 * 1024 * 1024) {
      toast('⚠️ Foto terlalu besar (maks 5MB)', 'warn');
      return;
    }
    _readImage(f, function (url) {
      _updateAvatarPreview(url);
      /* Store in temp, committed on saveStaff */
      SFEUI._pendingAvatar = url;
    });
  }

  function _updateAvatarPreview(url) {
    const img     = document.getElementById('avPrevImg');
    const empty   = document.getElementById('avPrevEmpty');
    const remBtn  = document.getElementById('avRemBtn');
    if (!img) return;
    if (url) {
      img.src = url;
      img.style.display = 'block';
      if (empty)  empty.style.display = 'none';
      if (remBtn) remBtn.style.display = '';
    } else {
      img.src = '';
      img.style.display = 'none';
      if (empty)  empty.style.display = '';
      if (remBtn) remBtn.style.display = 'none';
    }
  }

  function clearAvatar() {
    SFEUI._pendingAvatar = null;
    _updateAvatarPreview(null);
  }

  /* Exposed to HTML onclick */
  SFEUI._pendingAvatar = null;

  /* ════════════════════════════════════════
     ROLE LIST — RENDER
  ════════════════════════════════════════ */
  function renderRoleList() {
    const wrap = document.getElementById('roleListWrap');
    if (!wrap) return;
    const S = _getS();
    wrap.innerHTML = '';

    if (!S.roles || !S.roles.length) {
      wrap.innerHTML = '<p style="font-size:12px;color:var(--tx3);text-align:center;padding:16px">Belum ada role. Buat role pertama di bawah!</p>';
      return;
    }

    const sorted = S.roles.slice().sort(function (a, b) { return a.level - b.level; });

    sorted.forEach(function (role) {
      const row = document.createElement('div');
      row.className = 'role-row';

      const dot = document.createElement('span');
      dot.className = 'role-dot';
      dot.style.background = role.color;

      const nm = document.createElement('span');
      nm.className = 'role-nm';
      nm.textContent = role.name;

      const lv = document.createElement('span');
      lv.className = 'role-lv';
      lv.textContent = 'Lv.' + role.level;

      const clrInput = document.createElement('input');
      clrInput.type = 'color';
      clrInput.value = role.color;
      clrInput.title = 'Ubah warna';
      clrInput.addEventListener('input', function () {
        dot.style.background = clrInput.value;
        _updateRoleColor(role.id, clrInput.value);
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'role-del';
      delBtn.title = 'Hapus role';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', function () {
        SFEApp.deleteRole(role.id);
      });

      row.appendChild(dot);
      row.appendChild(nm);
      row.appendChild(lv);
      row.appendChild(clrInput);
      row.appendChild(delBtn);
      wrap.appendChild(row);
    });
  }

  function _updateRoleColor(id, color) {
    const S = _getS();
    const roles = S.roles.map(function (r) {
      return r.id === id ? Object.assign({}, r, { color: color }) : r;
    });
    _setS({ roles: roles });
  }

  /* ════════════════════════════════════════
     STAFF MODAL — POPULATE SELECTS
  ════════════════════════════════════════ */
  function populateStaffModal(editId) {
    const S = _getS();
    /* Role select */
    const roleEl = document.getElementById('f-role');
    if (roleEl) {
      roleEl.innerHTML = S.roles.length
        ? S.roles.slice().sort(function (a, b) { return a.level - b.level; }).map(function (r) {
            return '<option value="' + r.id + '">' + r.name + ' (Lv.' + r.level + ')</option>';
          }).join('')
        : '<option value="">— Buat role di Settings dulu —</option>';
    }

    /* Parent select */
    const parentEl = document.getElementById('f-parent');
    if (parentEl) {
      parentEl.innerHTML = '<option value="">— Root (tidak ada atasan) —</option>';
      S.staff.filter(function (s) { return s.id !== editId; }).forEach(function (s) {
        const role = S.roles.find(function (r) { return r.id === s.roleId; });
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.name + (role ? ' — ' + role.name : '');
        parentEl.appendChild(opt);
      });
    }
  }

  function clearStaffForm() {
    ['f-name','f-discord','f-roblox','f-note'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    _val('f-role', '');
    _val('f-parent', '');
    _val('f-cstyle', '');
    _val('f-color', '#00d4ff');
    SFEUI._pendingAvatar = null;
    _updateAvatarPreview(null);
  }

  function fillStaffForm(staff) {
    _val('f-name', staff.name);
    _val('f-role', staff.roleId);
    _val('f-discord', staff.discord || '');
    _val('f-roblox', staff.roblox || '');
    _val('f-parent', staff.parentId || '');
    _val('f-cstyle', staff.cardStyle || '');
    _val('f-color', staff.cardColor || '#00d4ff');
    _val('f-note', staff.note || '');
    SFEUI._pendingAvatar = staff.avatar || null;
    _updateAvatarPreview(staff.avatar || null);
  }

  function readStaffForm() {
    return {
      name:      _gv('f-name').trim(),
      roleId:    _gv('f-role'),
      discord:   _gv('f-discord').trim(),
      roblox:    _gv('f-roblox').trim(),
      parentId:  _gv('f-parent') || null,
      cardStyle: _gv('f-cstyle') || null,
      cardColor: _gv('f-color') || '#00d4ff',
      note:      _gv('f-note').trim(),
      avatar:    SFEUI._pendingAvatar || null,
    };
  }

  /* ════════════════════════════════════════
     SEARCH
  ════════════════════════════════════════ */
  function _bindSearchInput() {
    const input = document.getElementById('searchQ');
    if (!input) return;
    input.addEventListener('input', function () { _runSearch(input.value); });
  }

  function _runSearch(q) {
    const S    = _getS();
    const res  = document.getElementById('searchRes');
    if (!res) return;
    res.innerHTML = '';
    const query = q.trim().toLowerCase();
    if (!query) return;

    const results = S.staff.filter(function (s) {
      const role = S.roles.find(function (r) { return r.id === s.roleId; });
      return (
        s.name.toLowerCase().includes(query) ||
        (s.discord || '').toLowerCase().includes(query) ||
        (s.roblox  || '').toLowerCase().includes(query) ||
        (role && role.name.toLowerCase().includes(query))
      );
    });

    if (!results.length) {
      res.innerHTML = '<div class="sr-empty">Tidak ada hasil untuk "' + _esc(q) + '"</div>';
      return;
    }

    results.forEach(function (s) {
      const role = S.roles.find(function (r) { return r.id === s.roleId; }) || { name: '—', color: '#888' };
      const item = document.createElement('div');
      item.className = 'sr-item';

      const av = document.createElement('div');
      av.className = 'sr-av';
      if (s.avatar) {
        const img = document.createElement('img');
        img.src = s.avatar;
        img.alt = s.name;
        img.onerror = function () { av.textContent = (s.name[0] || '?').toUpperCase(); };
        av.appendChild(img);
      } else {
        av.textContent = (s.name[0] || '?').toUpperCase();
      }

      const info = document.createElement('div');
      info.className = 'sr-info';
      info.innerHTML =
        '<div class="sr-name">' + _esc(s.name) + '</div>' +
        '<div class="sr-meta" style="color:' + role.color + '">' +
          _esc(role.name) + (s.discord ? ' · @' + _esc(s.discord) : '') +
        '</div>';

      const editBtn = document.createElement('button');
      editBtn.className = 'sfe-btn ghost sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', function () {
        closeModal('searchModal');
        SFEApp.openEditStaff(s.id);
      });

      item.appendChild(av);
      item.appendChild(info);
      item.appendChild(editBtn);
      item.addEventListener('click', function (e) {
        if (e.target === editBtn || editBtn.contains(e.target)) return;
        closeModal('searchModal');
        if (typeof SFECanvas !== 'undefined') SFECanvas.focusCard(s.id);
      });
      res.appendChild(item);
    });
  }

  /* ════════════════════════════════════════
     STATS
  ════════════════════════════════════════ */
  function buildStats() {
    const S    = _getS();
    const body = document.getElementById('statsBody');
    if (!body) return;

    const total  = S.staff.length;
    const roots  = S.staff.filter(function (s) { return !s.parentId; }).length;
    const depth  = _calcDepth(S.staff);

    const roleCt = {};
    S.staff.forEach(function (s) { roleCt[s.roleId] = (roleCt[s.roleId] || 0) + 1; });
    const activeRoles = S.roles.filter(function (r) { return roleCt[r.id]; });
    const maxCt = activeRoles.reduce(function (m, r) { return Math.max(m, roleCt[r.id] || 0); }, 1);

    const sorted = activeRoles.slice().sort(function (a, b) { return (roleCt[b.id] || 0) - (roleCt[a.id] || 0); });

    body.innerHTML =
      '<div class="stats-grid">' +
        _statCard(total, 'Total Staff') +
        _statCard(activeRoles.length, 'Role Aktif') +
        _statCard(depth, 'Kedalaman Tree') +
        _statCard(roots, 'Root Node') +
        _statCard(S.staff.filter(function (s) { return s.avatar; }).length, 'Punya Foto') +
        _statCard(S.staff.filter(function (s) { return s.discord; }).length, 'Punya Discord') +
      '</div>' +
      '<div>' +
        '<div style="font-size:11px;font-weight:700;color:var(--tx2);text-transform:uppercase;letter-spacing:1px;margin-bottom:10px">Distribusi Role</div>' +
        '<div class="stats-roles">' +
          sorted.map(function (r) {
            const ct  = roleCt[r.id] || 0;
            const pct = Math.round(ct / maxCt * 100);
            return '<div class="stats-role-row">' +
              '<span class="srr-nm" style="color:' + r.color + '">' + _esc(r.name) + '</span>' +
              '<div class="srr-bar"><div class="srr-fill" style="width:' + pct + '%;background:' + r.color + '"></div></div>' +
              '<span class="srr-ct">' + ct + '</span>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';
  }

  function _statCard(num, lbl) {
    return '<div class="stat-card"><div class="stat-n">' + num + '</div><div class="stat-l">' + lbl + '</div></div>';
  }

  function _calcDepth(staff) {
    if (!staff || !staff.length) return 0;
    const map = {};
    staff.forEach(function (s) { map[s.id] = Object.assign({}, s, { children: [] }); });
    staff.forEach(function (s) { if (s.parentId && map[s.parentId]) map[s.parentId].children.push(map[s.id]); });
    const roots = staff.filter(function (s) { return !s.parentId || !map[s.parentId]; });
    function d(n) { return n.children.length ? 1 + Math.max.apply(null, n.children.map(d)) : 1; }
    return roots.length ? Math.max.apply(null, roots.map(function (r) { return d(map[r.id]); })) : 0;
  }

  /* ════════════════════════════════════════
     CONTEXT MENU
  ════════════════════════════════════════ */
  function showCtxMenu(x, y, items) {
    /* items: [{ label, icon, action, danger, sep }] */
    const menu = document.getElementById('ctxMenu');
    if (!menu) return;
    menu.innerHTML = '';
    items.forEach(function (item) {
      if (item.sep) {
        const sep = document.createElement('div');
        sep.className = 'ctx-sep';
        menu.appendChild(sep);
        return;
      }
      const el = document.createElement('div');
      el.className = 'ctx-item' + (item.danger ? ' danger' : '');
      el.innerHTML = (item.icon ? '<span class="ctx-icon">' + item.icon + '</span>' : '') + _esc(item.label);
      el.addEventListener('click', function () {
        hideCtxMenu();
        if (typeof item.action === 'function') item.action();
      });
      menu.appendChild(el);
    });

    /* Position safely within viewport */
    menu.style.display = 'block';
    const vw = window.innerWidth, vh = window.innerHeight;
    const mw = menu.offsetWidth  || 190;
    const mh = menu.offsetHeight || 160;
    menu.style.left = Math.min(x, vw - mw - 8) + 'px';
    menu.style.top  = Math.min(y, vh - mh - 8) + 'px';
  }

  function hideCtxMenu(e) {
    if (e && e.target && e.target.closest('#ctxMenu')) return;
    const menu = document.getElementById('ctxMenu');
    if (menu) menu.style.display = 'none';
  }

  /* ════════════════════════════════════════
     FLOAT TOOLBAR
  ════════════════════════════════════════ */
  function showFloatBar(cardEl) {
    const bar = document.getElementById('floatBar');
    if (!bar || !cardEl) return;
    const rect = cardEl.getBoundingClientRect();
    bar.style.left = rect.left + 'px';
    bar.style.top  = (rect.top - 48) + 'px';
    bar.classList.remove('hidden');
  }

  function hideFloatBar() {
    const bar = document.getElementById('floatBar');
    if (bar) bar.classList.add('hidden');
  }

  /* ════════════════════════════════════════
     RIGHT PANEL
  ════════════════════════════════════════ */
  function openRightPanel(title, html) {
    const panel = document.getElementById('rightPanel');
    const body  = document.getElementById('rpBody');
    const titleEl = document.getElementById('rpTitle');
    if (!panel || !body) return;
    if (titleEl) titleEl.textContent = title || 'Properties';
    body.innerHTML = html || '';
    panel.classList.remove('hidden');
    document.getElementById('sfeApp').classList.add('rp-open');
  }

  function closeRightPanel() {
    const panel = document.getElementById('rightPanel');
    if (panel) panel.classList.add('hidden');
    document.getElementById('sfeApp').classList.remove('rp-open');
  }

  /* ════════════════════════════════════════
     GRID TOGGLE (sidebar button)
  ════════════════════════════════════════ */
  function updateGridBtn(on) {
    const btn = document.getElementById('sbGridToggle');
    if (btn) btn.classList.toggle('active', !!on);
  }

  /* ════════════════════════════════════════
     INTERNAL HELPERS
  ════════════════════════════════════════ */
  function _val(id, v) {
    const el = document.getElementById(id);
    if (!el || v === undefined || v === null) return;
    el.value = v;
  }
  function _chk(id, v) {
    const el = document.getElementById(id);
    if (el) el.checked = !!v;
  }
  function _gv(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }
  function _gc(id) {
    const el = document.getElementById(id);
    return el ? !!el.checked : false;
  }
  function _esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function _readImage(file, cb) {
    const reader = new FileReader();
    reader.onload = function (e) { cb(e.target.result); };
    reader.readAsDataURL(file);
  }

  /* ── Public API ── */
  return {
    init,
    openModal,
    closeModal,
    closeAllModals,
    toast,
    setSaveStatus,
    updateStaffCount,
    updateZoomDisplay,
    updateARDisplay,
    updateCursor,
    updateOrgName,
    updateUndoRedo,
    populateSettingsForm,
    readSettingsForm,
    renderRoleList,
    populateStaffModal,
    clearStaffForm,
    fillStaffForm,
    readStaffForm,
    clearAvatar,
    buildStats,
    showCtxMenu,
    hideCtxMenu,
    showFloatBar,
    hideFloatBar,
    openRightPanel,
    closeRightPanel,
    updateGridBtn,
    applyTheme,
    cycleTheme,
    loadFont,
    switchSettTab,
    _pendingAvatar: null,
  };

})();

/* Auto-hide context menu on outside click */
document.addEventListener('click', function (e) { SFEUI.hideCtxMenu(e); });
document.addEventListener('contextmenu', function (e) {
  /* Hide old ctx menu when opening new one */
  if (!e.target.closest('#sfeCanvas') && !e.target.closest('.sfe-card')) {
    SFEUI.hideCtxMenu();
  }
});
