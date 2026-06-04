/* ═══════════════════════════════════════════════════════
   STAFF FAMILIA EDITOR — storage.js
   Part 3/5 | Data persistence, Undo/Redo, Auto-save
   GitHub: balaiyasajerasi/Staff-Familia-Editor
═══════════════════════════════════════════════════════ */

'use strict';

const SFEStorage = (function () {

  /* ── Constants ── */
  const KEY_STATE    = 'sfe_state_v2';
  const KEY_TUT_DONE = 'sfe_tut_done';
  const MAX_HISTORY  = 60;   // max undo steps
  const AUTOSAVE_MS  = 30000; // 30 seconds

  /* ── Internal State ── */
  let _history   = [];   // array of serialized state snapshots
  let _histIdx   = -1;   // current position in history
  let _autoTimer = null;
  let _dirty     = false;
  let _onSave    = null; // callback: () => void
  let _onDirty   = null; // callback: (isDirty) => void

  /* ════════════════════════════════════════
     LOAD
  ════════════════════════════════════════ */
  function load(defaults) {
    try {
      const raw = localStorage.getItem(KEY_STATE);
      if (!raw) return deepClone(defaults);
      const saved = JSON.parse(raw);
      /* Deep merge: saved overrides defaults, but missing keys fall back */
      return deepMerge(deepClone(defaults), saved);
    } catch (e) {
      console.warn('[SFE Storage] Load failed, using defaults.', e);
      return deepClone(defaults);
    }
  }

  /* ════════════════════════════════════════
     SAVE
  ════════════════════════════════════════ */
  function save(state) {
    try {
      localStorage.setItem(KEY_STATE, JSON.stringify(state));
      _dirty = false;
      if (_onDirty) _onDirty(false);
      if (_onSave) _onSave();
    } catch (e) {
      /* localStorage full or blocked */
      console.error('[SFE Storage] Save failed:', e);
      if (typeof SFEUI !== 'undefined') {
        SFEUI.toast('⚠️ Penyimpanan penuh! Export JSON backup segera.', 'warn');
      }
    }
  }

  /* ════════════════════════════════════════
     MARK DIRTY
  ════════════════════════════════════════ */
  function markDirty() {
    if (!_dirty) {
      _dirty = true;
      if (_onDirty) _onDirty(true);
    }
  }

  /* ════════════════════════════════════════
     AUTO-SAVE
  ════════════════════════════════════════ */
  function startAutoSave(getStateFn) {
    stopAutoSave();
    _autoTimer = setInterval(function () {
      if (_dirty && typeof getStateFn === 'function') {
        save(getStateFn());
      }
    }, AUTOSAVE_MS);
  }

  function stopAutoSave() {
    if (_autoTimer) {
      clearInterval(_autoTimer);
      _autoTimer = null;
    }
  }

  /* ════════════════════════════════════════
     UNDO / REDO HISTORY
  ════════════════════════════════════════ */

  /** Push a snapshot of state to history. Call after every meaningful change. */
  function pushHistory(state) {
    /* Discard any redo branches ahead of current position */
    _history = _history.slice(0, _histIdx + 1);

    const snapshot = JSON.stringify(state);

    /* Deduplicate: don't push if identical to last */
    if (_history.length > 0 && _history[_histIdx] === snapshot) return;

    _history.push(snapshot);
    if (_history.length > MAX_HISTORY) {
      _history.shift(); /* remove oldest */
    }
    _histIdx = _history.length - 1;
  }

  /** Returns previous state snapshot or null if at beginning */
  function undo() {
    if (_histIdx <= 0) return null;
    _histIdx--;
    try { return JSON.parse(_history[_histIdx]); } catch (e) { return null; }
  }

  /** Returns next state snapshot or null if at end */
  function redo() {
    if (_histIdx >= _history.length - 1) return null;
    _histIdx++;
    try { return JSON.parse(_history[_histIdx]); } catch (e) { return null; }
  }

  function canUndo() { return _histIdx > 0; }
  function canRedo() { return _histIdx < _history.length - 1; }
  function clearHistory() { _history = []; _histIdx = -1; }

  /* ════════════════════════════════════════
     JSON EXPORT / IMPORT
  ════════════════════════════════════════ */
  function exportJSON(state, orgName) {
    const payload = {
      _sfe: true,
      _version: '2.0.0',
      _exported: new Date().toISOString(),
      data: deepClone(state)
    };
    const json   = JSON.stringify(payload, null, 2);
    const blob   = new Blob([json], { type: 'application/json' });
    const url    = URL.createObjectURL(blob);
    const name   = (orgName || 'StaffFamilia').replace(/\s+/g, '_');
    const date   = _fmtDate(new Date());
    const a      = document.createElement('a');
    a.href       = url;
    a.download   = name + '_backup_' + date + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function importJSON(file, defaults, onSuccess, onError) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const parsed = JSON.parse(e.target.result);
        /* Support both raw state and wrapped {_sfe, data} format */
        const data = (parsed._sfe && parsed.data) ? parsed.data : parsed;
        if (!Array.isArray(data.staff) || !Array.isArray(data.roles)) {
          throw new Error('Format JSON tidak valid — pastikan file ini dari SFE.');
        }
        const merged = deepMerge(deepClone(defaults), data);
        if (typeof onSuccess === 'function') onSuccess(merged);
      } catch (err) {
        if (typeof onError === 'function') onError(err.message);
      }
    };
    reader.onerror = function () {
      if (typeof onError === 'function') onError('Gagal membaca file.');
    };
    reader.readAsText(file);
  }

  /* ════════════════════════════════════════
     TUTORIAL FLAG
  ════════════════════════════════════════ */
  function isTutorialDone() {
    return !!localStorage.getItem(KEY_TUT_DONE);
  }

  function setTutorialDone() {
    localStorage.setItem(KEY_TUT_DONE, '1');
  }

  /* ════════════════════════════════════════
     RESET
  ════════════════════════════════════════ */
  function resetAll() {
    localStorage.removeItem(KEY_STATE);
    localStorage.removeItem(KEY_TUT_DONE);
    clearHistory();
    _dirty = false;
  }

  /* ════════════════════════════════════════
     CALLBACKS
  ════════════════════════════════════════ */
  function onSave(fn)  { _onSave  = fn; }
  function onDirty(fn) { _onDirty = fn; }

  /* ════════════════════════════════════════
     HELPERS
  ════════════════════════════════════════ */
  function deepClone(obj) {
    if (obj === null || obj === undefined) return obj;
    return JSON.parse(JSON.stringify(obj));
  }

  function deepMerge(base, override) {
    if (typeof base !== 'object' || base === null) return override;
    if (typeof override !== 'object' || override === null) return override;
    if (Array.isArray(override)) return override;
    const out = Object.assign({}, base);
    for (const k in override) {
      if (!Object.prototype.hasOwnProperty.call(override, k)) continue;
      const v = override[k];
      if (v === null || v === undefined) { out[k] = v; continue; }
      if (Array.isArray(v)) { out[k] = v; continue; }
      if (typeof v === 'object') {
        out[k] = deepMerge(base[k] !== undefined ? base[k] : {}, v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  function _fmtDate(d) {
    const y  = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const dy = String(d.getDate()).padStart(2, '0');
    return y + mo + dy;
  }

  /* ── Public API ── */
  return {
    load,
    save,
    markDirty,
    startAutoSave,
    stopAutoSave,
    pushHistory,
    undo,
    redo,
    canUndo,
    canRedo,
    clearHistory,
    exportJSON,
    importJSON,
    isTutorialDone,
    setTutorialDone,
    resetAll,
    onSave,
    onDirty,
    deepClone,
    deepMerge,
  };

})();
