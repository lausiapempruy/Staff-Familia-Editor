/* ═══════════════════════════════════════════════════════
   STAFF FAMILIA EDITOR — app.js
   Part 5/5 | Entry point & orchestrator:
   init all modules, state management, settings,
   export PNG (15s/30s/60s render delay), keyboard,
   undo/redo, all public SFEApp methods
   GitHub: balaiyasajerasi/Staff-Familia-Editor
═══════════════════════════════════════════════════════ */

'use strict';

const SFEApp = (function () {

  /* ── App State (single source of truth) ── */
  let _S   = {};   // live state
  let _API = null; // sfe-api.json parsed

  /* ── Export tracking ── */
  let _exporting    = false;
  let _exportTimer  = null;

  /* ── Editing staff modal context ── */
  let _editingId = null;

  /* ════════════════════════════════════════
     BOOT
  ════════════════════════════════════════ */
  async function boot() {
    /* 1. Load SFE API Services */
    try {
      const res = await fetch('sfe-api.json');
      _API = await res.json();
    } catch (e) {
      console.warn('[SFE] sfe-api.json not found, using embedded defaults.', e);
      _API = _embeddedAPI();
    }

    /* 2. Load state from localStorage */
    _S = SFEStorage.load(_API.defaultSettings);

    /* 3. Init modules */
    SFEUI.init(_API, _getS, _setState);
    SFECanvas.init(_API, _getS, _setState);
    SFEEditor.init(_getS, _setState);

    /* 4. Apply theme + font immediately */
    SFEUI.applyTheme(_S.themeId || 'dark');
    SFEUI.loadFont(_S.fontId   || 'inter');

    /* 5. Push initial history snapshot */
    SFEStorage.pushHistory(_S);

    /* 6. Render canvas */
    SFECanvas.render();

    /* 7. Auto-save */
    SFEStorage.onSave(function () { SFEUI.setSaveStatus(false); });
    SFEStorage.onDirty(function (d) { SFEUI.setSaveStatus(d); });
    if (_S.autoSave) {
      SFEStorage.startAutoSave(_getS);
    }

    /* 8. Initial UI update */
    SFEUI.updateUndoRedo();
    SFEUI.updateStaffCount(_S.staff.length);

    /* 9. Zoom fit on load */
    setTimeout(function () { SFECanvas.zoomFit(); }, 150);
  }

  /* ════════════════════════════════════════
     STATE MANAGEMENT
  ════════════════════════════════════════ */
  function _getS() { return _S; }

  function _setState(patch) {
    _S = Object.assign({}, _S, patch);
    SFEStorage.markDirty();
    SFEStorage.pushHistory(_S);
    SFECanvas.render();
    SFEUI.updateUndoRedo();
    SFEUI.setSaveStatus(true);
  }

  function getDefaults() {
    return _API ? _API.defaultSettings : {};
  }

  function loadState(newState) {
    _S = newState;
    SFEStorage.save(_S);
    SFEStorage.clearHistory();
    SFEStorage.pushHistory(_S);
    SFEUI.applyTheme(_S.themeId || 'dark');
    SFEUI.loadFont(_S.fontId   || 'inter');
    SFECanvas.render();
    SFEUI.updateUndoRedo();
    SFEUI.setSaveStatus(false);
  }

  /* ════════════════════════════════════════
     UNDO / REDO
  ════════════════════════════════════════ */
  function undo() {
    const prev = SFEStorage.undo();
    if (!prev) { SFEUI.toast('ℹ️ Tidak ada yang bisa di-undo.', '', 1500); return; }
    _S = prev;
    SFECanvas.render();
    SFEUI.updateUndoRedo();
    SFEUI.setSaveStatus(true);
  }

  function redo() {
    const next = SFEStorage.redo();
    if (!next) { SFEUI.toast('ℹ️ Tidak ada yang bisa di-redo.', '', 1500); return; }
    _S = next;
    SFECanvas.render();
    SFEUI.updateUndoRedo();
    SFEUI.setSaveStatus(true);
  }

  function forceSave() {
    SFEStorage.save(_S);
    SFEUI.toast('💾 Tersimpan!', 'ok', 1500);
  }

  /* ════════════════════════════════════════
     SETTINGS
  ════════════════════════════════════════ */
  function openSett() {
    SFEUI.populateSettingsForm();
    SFEUI.openModal('settModal');
  }

  function saveSett() {
    const patch = SFEUI.readSettingsForm();
    _S = Object.assign({}, _S, patch);
    SFEStorage.save(_S);
    SFEStorage.pushHistory(_S);
    SFEUI.applyTheme(_S.themeId || 'dark');
    SFEUI.loadFont(_S.fontId   || 'inter');
    SFECanvas.render();
    if (_S.autoSave) SFEStorage.startAutoSave(_getS);
    else SFEStorage.stopAutoSave();
    SFEUI.closeModal('settModal');
    SFEUI.toast('✅ Settings tersimpan!', 'ok');
  }

  function cycleTheme()  { SFEUI.cycleTheme(); }
  function toggleGrid()  {
    _setState({ showGrid: !_S.showGrid });
    SFEUI.updateGridBtn(_S.showGrid);
  }

  /* ════════════════════════════════════════
     ROLES
  ════════════════════════════════════════ */
  function addRole() {
    const nm  = (document.getElementById('nr-name')  || {}).value || '';
    const lv  = (document.getElementById('nr-level') || {}).value || '1';
    const clr = (document.getElementById('nr-color') || {}).value || '#00d4ff';
    const id  = SFEEditor.addRole(nm, lv, clr);
    if (!id) return;
    const nameEl = document.getElementById('nr-name');
    if (nameEl) nameEl.value = '';
    SFEUI.renderRoleList();
    SFEUI.toast('✅ Role "' + nm + '" ditambahkan!', 'ok');
  }

  function deleteRole(id) {
    const S    = _getS();
    const role = S.roles.find(function (r) { return r.id === id; });
    if (!role) return;
    if (!confirm('Hapus role "' + role.name + '"?')) return;
    const ok = SFEEditor.deleteRole(id);
    if (ok) SFEUI.renderRoleList();
  }

  /* ════════════════════════════════════════
     STAFF MODAL — OPEN ADD
  ════════════════════════════════════════ */
  function openAddStaff(parentId) {
    _editingId = null;
    SFEUI.clearStaffForm();
    SFEUI.populateStaffModal(null);
    if (parentId) {
      const p = document.getElementById('f-parent');
      if (p) p.value = parentId;
    }
    document.getElementById('staffModalTitle').textContent = '➕ Tambah Staff';
    SFEUI.openModal('staffModal');
  }

  /* ════════════════════════════════════════
     STAFF MODAL — OPEN EDIT
  ════════════════════════════════════════ */
  function openEditStaff(id) {
    const S = _getS();
    const s = S.staff.find(function (x) { return x.id === id; });
    if (!s) return;
    _editingId = id;
    SFEUI.populateStaffModal(id);
    SFEUI.fillStaffForm(s);
    document.getElementById('staffModalTitle').textContent = '✏️ Edit Staff';
    SFEUI.openModal('staffModal');
  }

  /* ════════════════════════════════════════
     STAFF MODAL — SAVE
  ════════════════════════════════════════ */
  function saveStaff() {
    const data = SFEUI.readStaffForm();
    if (_editingId) {
      const ok = SFEEditor.updateStaff(_editingId, data);
      if (ok) {
        SFEUI.closeModal('staffModal');
        SFEUI.toast('✅ Staff diperbarui!', 'ok');
        _editingId = null;
      }
    } else {
      const newId = SFEEditor.addStaff(data);
      if (newId) {
        SFEUI.closeModal('staffModal');
        SFEUI.toast('✅ Staff ditambahkan!', 'ok');
        /* Select new card */
        setTimeout(function () { SFECanvas.selectCard(newId, false); }, 120);
      }
    }
  }

  /* ════════════════════════════════════════
     STAFF — DELETE / CONFIRM
  ════════════════════════════════════════ */
  function confirmDelete(id) {
    const S    = _getS();
    const s    = S.staff.find(function (x) { return x.id === id; });
    if (!s) return;
    const kids = S.staff.filter(function (x) { return x.parentId === id; }).length;
    const msg  = 'Hapus "' + s.name + '"?' + (kids ? '\n(' + kids + ' child akan jadi root)' : '');
    if (!confirm(msg)) return;
    SFECanvas.clearSelection();
    SFEEditor.deleteStaff(id);
    SFEUI.toast('🗑️ Staff dihapus.', 'ok');
  }

  function deleteSelected() {
    const ids = SFECanvas.getSelectedIds();
    if (!ids.length) return;
    if (ids.length === 1) { confirmDelete(ids[0]); return; }
    if (!confirm('Hapus ' + ids.length + ' card yang dipilih?')) return;
    SFECanvas.clearSelection();
    SFEEditor.deleteMany(ids);
    SFEUI.toast('🗑️ ' + ids.length + ' card dihapus.', 'ok');
  }

  /* ════════════════════════════════════════
     STAFF — DUPLICATE
  ════════════════════════════════════════ */
  function dupStaff(id) {
    const newId = SFEEditor.dupStaff(id);
    if (newId) {
      setTimeout(function () { SFECanvas.selectCard(newId, false); }, 80);
      SFEUI.toast('📋 Staff diduplikat!', 'ok', 1500);
    }
  }

  function dupSelected() {
    const ids = SFECanvas.getSelectedIds();
    if (!ids.length) return;
    if (ids.length === 1) { dupStaff(ids[0]); return; }
    const newIds = SFEEditor.dupMany(ids);
    SFEUI.toast('📋 ' + ids.length + ' card diduplikat!', 'ok', 1500);
  }

  /* ════════════════════════════════════════
     STAFF — TOGGLE LOCK
  ════════════════════════════════════════ */
  function toggleLock(id) { SFEEditor.toggleLock(id); }

  /* ════════════════════════════════════════
     SELECT ALL
  ════════════════════════════════════════ */
  function selectAll() { SFECanvas.selectAll(); }

  /* ════════════════════════════════════════
     ALIGN
  ════════════════════════════════════════ */
  function alignCards(dir) { SFECanvas.alignCards(dir); }

  /* ════════════════════════════════════════
     AUTO-LAYOUT
  ════════════════════════════════════════ */
  function autoLayout() { SFECanvas.autoLayout(); }

  /* ════════════════════════════════════════
     SEARCH
  ════════════════════════════════════════ */
  function openSearch() {
    SFEUI.openModal('searchModal');
    setTimeout(function () {
      const q = document.getElementById('searchQ');
      if (q) q.focus();
    }, 80);
  }

  /* ════════════════════════════════════════
     STATS
  ════════════════════════════════════════ */
  function openStats() {
    SFEUI.buildStats();
    SFEUI.openModal('statsModal');
  }

  /* ════════════════════════════════════════
     HELP
  ════════════════════════════════════════ */
  function openHelp() { SFEUI.openModal('helpModal'); }

  /* ════════════════════════════════════════
     EXPORT PNG
     Delays: 1080p=15s, 1440p=30s, 4K=60s
  ════════════════════════════════════════ */
  function openExport() {
    if (_exporting) { SFEUI.toast('⚠️ Export sedang berjalan...', 'warn'); return; }
    SFEUI.openModal('exportModal');
    /* Reset UI */
    const status = document.getElementById('expStatus');
    const goBtn  = document.getElementById('expGoBtn');
    const canBtn = document.getElementById('expCancelBtn');
    if (status) status.classList.add('hidden');
    if (goBtn)  { goBtn.disabled = false; goBtn.textContent = '📥 Mulai Export'; }
    if (canBtn) { canBtn.textContent = 'Batal'; canBtn.dataset.close = 'exportModal'; }
  }

  async function doExport() {
    if (_exporting) return;
    if (!_S.staff.length) { SFEUI.toast('⚠️ Tidak ada staff untuk di-export!', 'warn'); return; }

    const resId = _S.exportRes || '1080';
    const preset = _API.exportPresets.find(function (p) { return p.id === resId; }) || _API.exportPresets[0];
    const delay  = preset.delay;   // ms
    const scale  = preset.scale;
    const total  = delay / 1000;   // seconds

    _exporting = true;

    /* UI: hide go btn, show progress */
    const goBtn  = document.getElementById('expGoBtn');
    const canBtn = document.getElementById('expCancelBtn');
    const status = document.getElementById('expStatus');
    const bar    = document.getElementById('expsBar');
    const msg    = document.getElementById('expsMsg');
    const res    = document.getElementById('expsRes');
    const elapsed = document.getElementById('expsElapsed');

    if (goBtn)  { goBtn.disabled = true; goBtn.textContent = 'Merender…'; }
    if (canBtn) { canBtn.removeAttribute('data-close'); canBtn.textContent = 'Batalkan'; canBtn.onclick = _cancelExport; }
    if (status) status.classList.remove('hidden');
    if (bar)    bar.style.width = '0%';
    if (msg)    msg.textContent = 'Memuat semua aset…';
    if (res)    res.textContent = preset.name + ' — ' + preset.desc + ' (menunggu ' + total + 's render)';

    /* Pre-load all images before starting timer */
    await _preloadImages();

    if (!_exporting) return; /* cancelled */
    if (msg) msg.textContent = 'Merender canvas (' + total + 's)…';

    /* Countdown timer */
    let elapsed_s = 0;
    const tick = 250; /* ms */
    const totalTicks = delay / tick;

    await new Promise(function (resolve) {
      _exportTimer = setInterval(function () {
        if (!_exporting) { clearInterval(_exportTimer); resolve(); return; }
        elapsed_s += tick / 1000;
        const pct = Math.min(100, (elapsed_s / total) * 100);
        if (bar)     bar.style.width    = pct + '%';
        if (elapsed) elapsed.textContent = Math.floor(elapsed_s) + 's / ' + total + 's';
        if (elapsed_s >= total) { clearInterval(_exportTimer); resolve(); }
      }, tick);
    });

    if (!_exporting) return; /* cancelled during delay */

    /* All images loaded, delay done — now capture */
    if (msg) msg.textContent = 'Mengambil screenshot…';

    try {
      SFECanvas.prepareExport();

      /* Wait one frame for DOM to settle */
      await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });

      const cvEl   = SFECanvas.getCanvasEl();
      const result = await html2canvas(cvEl, {
        scale:           scale,
        useCORS:         true,
        allowTaint:      true,
        backgroundColor: null,
        logging:         false,
        imageTimeout:    20000,
        onclone:         function (doc) {
          /* Ensure export class is on cloned element */
          const cv = doc.getElementById('sfeCanvas');
          if (cv) cv.classList.add('exporting');
        },
      });

      /* Build filename */
      const now     = new Date();
      const dateStr = now.getFullYear() + _pad(now.getMonth()+1) + _pad(now.getDate());
      const timeStr = _pad(now.getHours()) + _pad(now.getMinutes());
      const fname   = (_S.exportFilename || '{org}_{res}_{date}')
        .replace('{org}',  (_S.orgName || 'SFE').replace(/\s+/g, '_'))
        .replace('{res}',  preset.name)
        .replace('{date}', dateStr)
        .replace('{time}', timeStr)
        + '.png';

      const link = document.createElement('a');
      link.href     = result.toDataURL('image/png', 1.0);
      link.download = fname;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      SFEUI.toast('✅ Export selesai! ' + preset.name + ' — ' + fname, 'ok', 4000);
    } catch (err) {
      SFEUI.toast('❌ Export gagal: ' + err.message, 'err', 5000);
      console.error('[SFE Export]', err);
    } finally {
      SFECanvas.cleanupExport();
      _exporting = false;
      if (goBtn)  { goBtn.disabled = false; goBtn.textContent = '📥 Mulai Export'; }
      if (canBtn) { canBtn.dataset.close = 'exportModal'; canBtn.textContent = 'Tutup'; canBtn.onclick = null; }
      if (status) status.classList.add('hidden');
      SFEUI.closeModal('exportModal');
    }
  }

  function _cancelExport() {
    _exporting = false;
    if (_exportTimer) { clearInterval(_exportTimer); _exportTimer = null; }
    SFEUI.toast('⛔ Export dibatalkan.', 'warn', 2000);
    const goBtn  = document.getElementById('expGoBtn');
    const canBtn = document.getElementById('expCancelBtn');
    const status = document.getElementById('expStatus');
    if (goBtn)  { goBtn.disabled = false; goBtn.textContent = '📥 Mulai Export'; }
    if (canBtn) { canBtn.dataset.close = 'exportModal'; canBtn.textContent = 'Batal'; canBtn.onclick = null; }
    if (status) status.classList.add('hidden');
  }

  async function _preloadImages() {
    const imgs = [];
    /* Staff avatars */
    _S.staff.forEach(function (s) { if (s.avatar) imgs.push(s.avatar); });
    /* Org logo */
    if (_S.orgLogo) imgs.push(_S.orgLogo);
    /* BG image */
    if (_S.bgImage) imgs.push(_S.bgImage);

    await Promise.all(imgs.map(function (src) {
      return new Promise(function (resolve) {
        if (!src) { resolve(); return; }
        const img = new Image();
        img.onload  = resolve;
        img.onerror = resolve; /* Don't block on error */
        img.src     = src;
      });
    }));
  }

  function _pad(n) { return String(n).padStart(2, '0'); }

  /* ════════════════════════════════════════
     JSON BACKUP
  ════════════════════════════════════════ */
  function exportJSON() {
    SFEStorage.exportJSON(_S, _S.orgName);
    SFEUI.toast('📤 Data diekspor!', 'ok');
  }

  function importJSONClick() {
    document.getElementById('importFile').click();
  }

  /* ════════════════════════════════════════
     RESET
  ════════════════════════════════════════ */
  function resetAll() {
    if (!confirm('Reset SEMUA data? Termasuk semua staff, role, dan settings. Tidak bisa dibatalkan!')) return;
    SFEStorage.resetAll();
    location.reload();
  }

  /* ════════════════════════════════════════
     AVATAR CLEAR (from staff modal)
  ════════════════════════════════════════ */
  function clearAvatar() { SFEUI.clearAvatar(); }
  function removeLogo()  {
    _S = Object.assign({}, _S, { orgLogo: null });
    SFECanvas.render();
  }

  /* ════════════════════════════════════════
     EMBEDDED API FALLBACK
     (if sfe-api.json fails to load)
  ════════════════════════════════════════ */
  function _embeddedAPI() {
    return {
      themes: [
        { id: 'dark',  name: 'Dark Pro',       emoji: '🌑', swatch: '#00d4ff', attr: 'dark'  },
        { id: 'light', name: 'Light Pro',       emoji: '☀️', swatch: '#0060df', attr: 'light' },
        { id: 'warm',  name: 'Warm Eye Care',   emoji: '🟡', swatch: '#ffb432', attr: 'warm'  },
      ],
      fonts: [
        { id: 'inter', name: 'Inter', family: "'Inter',sans-serif", url: 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap' },
        { id: 'outfit', name: 'Outfit', family: "'Outfit',sans-serif", url: 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap' },
        { id: 'dmsans', name: 'DM Sans', family: "'DM Sans',sans-serif", url: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&display=swap' },
        { id: 'nunito', name: 'Nunito', family: "'Nunito',sans-serif", url: 'https://fonts.googleapis.com/css2?family=Nunito:wght@300;400;500;600;700;800;900&display=swap' },
        { id: 'syne',   name: 'Syne',   family: "'Syne',sans-serif",   url: 'https://fonts.googleapis.com/css2?family=Syne:wght@400;500;600;700;800&display=swap' },
        { id: 'raleway',name: 'Raleway',family: "'Raleway',sans-serif", url: 'https://fonts.googleapis.com/css2?family=Raleway:wght@300;400;500;600;700;800&display=swap' },
        { id: 'exo2',   name: 'Exo 2',  family: "'Exo 2',sans-serif",  url: 'https://fonts.googleapis.com/css2?family=Exo+2:wght@300;400;500;600;700;800&display=swap' },
        { id: 'ibmplex',name: 'IBM Plex Sans', family: "'IBM Plex Sans',sans-serif", url: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600;700&display=swap' },
        { id: 'manrope',name: 'Manrope',family: "'Manrope',sans-serif", url: 'https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700;800&display=swap' },
        { id: 'orbitron',name:'Orbitron',family:"'Orbitron',sans-serif",url:'https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;600;700;800;900&display=swap'},
        { id: 'spacegrotesk',name:'Space Grotesk',family:"'Space Grotesk',sans-serif",url:'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&display=swap'},
        { id: 'plusjakarta',name:'Plus Jakarta Sans',family:"'Plus Jakarta Sans',sans-serif",url:'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap'},
        { id: 'lato',   name:'Lato',    family:"'Lato',sans-serif",     url:'https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700;900&display=swap'},
        { id: 'ubuntu', name:'Ubuntu',  family:"'Ubuntu',sans-serif",   url:'https://fonts.googleapis.com/css2?family=Ubuntu:wght@300;400;500;700&display=swap'},
        { id: 'sourcesans',name:'Source Sans 3',family:"'Source Sans 3',sans-serif",url:'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@300;400;500;600;700;800&display=swap'},
        { id: 'rajdhani',name:'Rajdhani',family:"'Rajdhani',sans-serif",url:'https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&display=swap'},
        { id: 'jbmono', name:'JetBrains Mono',family:"'JetBrains Mono',monospace",url:'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap'},
      ],
      cardStyles: [
        { id:'glass',    name:'Glass',    emoji:'🪟', desc:'Frosted glass blur',  previewBg:'rgba(255,255,255,0.08)', previewBorder:'rgba(255,255,255,0.14)' },
        { id:'solid',    name:'Solid',    emoji:'⬛', desc:'Block bold border',   previewBg:'#151e30',               previewBorder:'#00d4ff' },
        { id:'neon',     name:'Neon',     emoji:'💡', desc:'Glowing neon',        previewBg:'#0a0f1e',               previewBorder:'#00d4ff' },
        { id:'minimal',  name:'Minimal',  emoji:'🔲', desc:'Clean no border',     previewBg:'#19223a',               previewBorder:'transparent' },
        { id:'gradient', name:'Gradient', emoji:'🌈', desc:'Gradient border',     previewBg:'#19223a',               previewBorder:'linear-gradient(135deg,#00d4ff,#7c5cff)' },
      ],
      aspectRatios: [
        { id:'16-9', label:'16:9',  sub:'Widescreen', w:16, h:9  },
        { id:'4-3',  label:'4:3',   sub:'Standard',   w:4,  h:3  },
        { id:'1-1',  label:'1:1',   sub:'Square',     w:1,  h:1  },
        { id:'9-16', label:'9:16',  sub:'Portrait',   w:9,  h:16 },
        { id:'21-9', label:'21:9',  sub:'Ultrawide',  w:21, h:9  },
        { id:'custom',label:'Custom',sub:'Bebas',     w:0,  h:0  },
      ],
      canvasBackgrounds: [
        { id:'mesh-dark',  name:'Dark Mesh',    type:'css',   value:'radial-gradient(ellipse 80% 50% at 50% -5%,rgba(0,212,255,.07) 0%,transparent 55%),radial-gradient(ellipse 60% 40% at 100% 110%,rgba(124,92,255,.07) 0%,transparent 55%),linear-gradient(160deg,#07090f,#0d1220,#090e1c)' },
        { id:'navy',       name:'Navy Deep',    type:'css',   value:'linear-gradient(160deg,#050e20,#092040,#060d1a)' },
        { id:'midnight',   name:'Midnight',     type:'css',   value:'linear-gradient(160deg,#101010,#181818,#0e0e0e)' },
        { id:'forest',     name:'Forest',       type:'css',   value:'linear-gradient(160deg,#071409,#0e2010,#081508)' },
        { id:'aurora',     name:'Aurora',       type:'css',   value:'radial-gradient(ellipse at 20% 50%,rgba(0,229,160,.1) 0%,transparent 40%),radial-gradient(ellipse at 80% 50%,rgba(124,92,255,.12) 0%,transparent 40%),#070c12' },
        { id:'light-clean',name:'Light Clean',  type:'css',   value:'linear-gradient(160deg,#f4f6fb,#eef1f8)' },
        { id:'warm-paper', name:'Warm Paper',   type:'css',   value:'linear-gradient(160deg,#f5f0e8,#ede5d5)' },
        { id:'color',      name:'Custom Warna', type:'color', value:'#0a0f1e' },
        { id:'image',      name:'Custom Gambar',type:'image', value:'' },
      ],
      exportPresets: [
        { id:'1080', name:'1080p', sub:'Full HD',  desc:'1920×1080',  scale:2,    delay:15000 },
        { id:'1440', name:'1440p', sub:'QHD',      desc:'2560×1440',  scale:2.67, delay:30000 },
        { id:'4k',   name:'4K',    sub:'Ultra HD', desc:'3840×2160',  scale:4,    delay:60000 },
      ],
      connectorStyles: [
        { id:'bezier',  name:'Curve (Bezier)' },
        { id:'straight',name:'Lurus (Straight)' },
        { id:'ortho',   name:'Elbow (Orthogonal)' },
        { id:'step',    name:'Step' },
      ],
      defaultSettings: {
        orgName:'', tagline:'ORGANIZATIONAL STRUCTURE', orgLogo:null,
        showWatermark:true, watermarkText:'Created by Staff Familia Editor', showCount:true,
        themeId:'dark', fontId:'inter', cardStyle:'glass', cardRadius:14,
        showBadge:true, showSocials:true, showNotes:true, animations:true,
        aspectRatio:'16-9', arCustomW:1600, arCustomH:900,
        canvasBg:'mesh-dark', bgColor:'#0a0f1e', bgImage:null,
        connStyle:'bezier', connColor:'#00d4ff',
        showGrid:false, snapToGrid:true, smartGuides:true, gridSize:24,
        exportRes:'1080', exportFilename:'{org}_{res}_{date}', exportWatermark:true,
        autoSave:true, customCSS:'',
        roles:[], staff:[],
      },
    };
  }

  /* ════════════════════════════════════════
     DOM READY
  ════════════════════════════════════════ */
  document.addEventListener('DOMContentLoaded', boot);

  /* ── Public API ── */
  return {
    /* State */
    getDefaults, loadState,
    /* Undo/Redo */
    undo, redo, forceSave,
    /* Settings */
    openSett, saveSett, cycleTheme, toggleGrid,
    /* Roles */
    addRole, deleteRole,
    /* Staff */
    openAddStaff, openEditStaff, saveStaff,
    confirmDelete, deleteSelected,
    dupStaff, dupSelected, toggleLock, selectAll,
    clearAvatar, removeLogo,
    /* Layout */
    autoLayout, alignCards,
    /* Search / Stats / Help */
    openSearch, openStats, openHelp,
    /* Export */
    openExport, doExport,
    /* Data */
    exportJSON, importJSONClick, resetAll,
  };

})();
