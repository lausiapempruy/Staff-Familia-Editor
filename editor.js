/* ═══════════════════════════════════════════════════════
   STAFF FAMILIA EDITOR — editor.js
   Part 5/5 | Business logic: CRUD staff & role,
   validation, undo/redo dispatch, lock, duplicate
   GitHub: balaiyasajerasi/Staff-Familia-Editor
═══════════════════════════════════════════════════════ */

'use strict';

const SFEEditor = (function () {

  let _getS = null;
  let _setS = null;

  /* ════════════════════════════════════════
     INIT
  ════════════════════════════════════════ */
  function init(getState, setState) {
    _getS = getState;
    _setS = setState;
  }

  /* ════════════════════════════════════════
     STAFF — ADD
  ════════════════════════════════════════ */
  function addStaff(data) {
    const err = _validateStaff(data, null);
    if (err) { if (typeof SFEUI !== 'undefined') SFEUI.toast('⚠️ ' + err, 'warn'); return false; }

    const S      = _getS();
    const newId  = 's_' + Date.now();

    /* Default position: center of canvas, offset if crowded */
    const cw    = 1200;
    const ch    = 675;
    const taken = new Set(S.staff.map(function (s) { return s.x + '_' + s.y; }));
    let   x     = Math.round(cw / 2 - 86);
    let   y     = 200;
    let   tries = 0;
    while (taken.has(x + '_' + y) && tries < 30) { x += 30; y += 30; tries++; }

    const entry = {
      id:         newId,
      name:       data.name.trim(),
      roleId:     data.roleId,
      discord:    (data.discord || '').trim(),
      roblox:     (data.roblox  || '').trim(),
      parentId:   data.parentId || null,
      cardStyle:  data.cardStyle || null,
      cardColor:  data.cardColor || '#00d4ff',
      note:       (data.note    || '').trim(),
      avatar:     data.avatar   || null,
      x, y,
      scaleX: 1, scaleY: 1, rotate: 0,
      locked: false,
    };

    _setS({ staff: S.staff.concat(entry) });
    return newId;
  }

  /* ════════════════════════════════════════
     STAFF — UPDATE
  ════════════════════════════════════════ */
  function updateStaff(id, data) {
    const err = _validateStaff(data, id);
    if (err) { if (typeof SFEUI !== 'undefined') SFEUI.toast('⚠️ ' + err, 'warn'); return false; }

    /* Prevent circular parent */
    if (data.parentId && _wouldLoop(id, data.parentId)) {
      if (typeof SFEUI !== 'undefined') SFEUI.toast('⚠️ Parent ini menyebabkan loop hierarki!', 'warn');
      return false;
    }

    const S     = _getS();
    const staff = S.staff.map(function (s) {
      if (s.id !== id) return s;
      return Object.assign({}, s, {
        name:      data.name.trim(),
        roleId:    data.roleId,
        discord:   (data.discord  || '').trim(),
        roblox:    (data.roblox   || '').trim(),
        parentId:  data.parentId  || null,
        cardStyle: data.cardStyle || null,
        cardColor: data.cardColor || s.cardColor,
        note:      (data.note     || '').trim(),
        avatar:    data.avatar !== undefined ? data.avatar : s.avatar,
      });
    });
    _setS({ staff: staff });
    return true;
  }

  /* ════════════════════════════════════════
     STAFF — DELETE
  ════════════════════════════════════════ */
  function deleteStaff(id) {
    const S  = _getS();
    /* Re-parent children to null */
    const staff = S.staff
      .map(function (s) { return s.parentId === id ? Object.assign({}, s, { parentId: null }) : s; })
      .filter(function (s) { return s.id !== id; });
    _setS({ staff: staff });
  }

  function deleteMany(ids) {
    if (!ids || !ids.length) return;
    const S   = _getS();
    const set = new Set(ids);
    const staff = S.staff
      .map(function (s) { return set.has(s.parentId) ? Object.assign({}, s, { parentId: null }) : s; })
      .filter(function (s) { return !set.has(s.id); });
    _setS({ staff: staff });
  }

  /* ════════════════════════════════════════
     STAFF — DUPLICATE
  ════════════════════════════════════════ */
  function dupStaff(id) {
    const S    = _getS();
    const src  = S.staff.find(function (s) { return s.id === id; });
    if (!src) return null;
    const copy = Object.assign({}, src, {
      id:   's_' + Date.now(),
      name: src.name + ' (copy)',
      x:    (src.x || 0) + 24,
      y:    (src.y || 0) + 24,
    });
    _setS({ staff: S.staff.concat(copy) });
    return copy.id;
  }

  function dupMany(ids) {
    if (!ids || !ids.length) return;
    const S    = _getS();
    const copies = ids.map(function (id) {
      const src = S.staff.find(function (s) { return s.id === id; });
      if (!src) return null;
      return Object.assign({}, src, { id: 's_' + Date.now() + '_' + Math.random().toString(36).slice(2,6), name: src.name + ' (copy)', x: (src.x||0)+24, y: (src.y||0)+24 });
    }).filter(Boolean);
    _setS({ staff: S.staff.concat(copies) });
    return copies.map(function (c) { return c.id; });
  }

  /* ════════════════════════════════════════
     STAFF — TOGGLE LOCK
  ════════════════════════════════════════ */
  function toggleLock(id) {
    const S     = _getS();
    const staff = S.staff.map(function (s) {
      return s.id === id ? Object.assign({}, s, { locked: !s.locked }) : s;
    });
    _setS({ staff: staff });
    const locked = (staff.find(function (s) { return s.id === id; }) || {}).locked;
    if (typeof SFEUI !== 'undefined') SFEUI.toast(locked ? '🔒 Card dikunci' : '🔓 Card dibuka', 'ok', 1500);
  }

  /* ════════════════════════════════════════
     STAFF — MOVE (update x/y only)
  ════════════════════════════════════════ */
  function moveStaff(id, x, y) {
    const S     = _getS();
    const staff = S.staff.map(function (s) {
      return s.id === id ? Object.assign({}, s, { x: x, y: y }) : s;
    });
    _setS({ staff: staff });
  }

  /* ════════════════════════════════════════
     ROLES — ADD
  ════════════════════════════════════════ */
  function addRole(name, level, color) {
    const nm = (name || '').trim();
    if (!nm) {
      if (typeof SFEUI !== 'undefined') SFEUI.toast('⚠️ Nama role tidak boleh kosong!', 'warn');
      return false;
    }
    const S  = _getS();
    const lv = parseInt(level, 10) || 1;
    const id = 'r_' + Date.now();
    _setS({ roles: S.roles.concat({ id: id, name: nm, level: lv, color: color || '#00d4ff' }) });
    return id;
  }

  /* ════════════════════════════════════════
     ROLES — UPDATE
  ════════════════════════════════════════ */
  function updateRole(id, patch) {
    const S     = _getS();
    const roles = S.roles.map(function (r) {
      return r.id === id ? Object.assign({}, r, patch) : r;
    });
    _setS({ roles: roles });
  }

  /* ════════════════════════════════════════
     ROLES — DELETE
  ════════════════════════════════════════ */
  function deleteRole(id) {
    const S   = _getS();
    const used = S.staff.some(function (s) { return s.roleId === id; });
    if (used) {
      if (typeof SFEUI !== 'undefined') SFEUI.toast('⚠️ Role ini masih dipakai. Ganti role staff dulu.', 'warn');
      return false;
    }
    _setS({ roles: S.roles.filter(function (r) { return r.id !== id; }) });
    return true;
  }

  /* ════════════════════════════════════════
     VALIDATION
  ════════════════════════════════════════ */
  function _validateStaff(data, editId) {
    if (!data.name || !data.name.trim()) return 'Nama staff tidak boleh kosong!';
    if (!data.roleId) return 'Role harus dipilih! Buat role dulu di Settings.';
    const S    = _getS();
    const role = S.roles.find(function (r) { return r.id === data.roleId; });
    if (!role) return 'Role tidak ditemukan!';
    return null;
  }

  /* Check if setting newParentId on staffId would create a loop */
  function _wouldLoop(staffId, newParentId) {
    const S    = _getS();
    let   cur  = newParentId;
    const seen = new Set();
    while (cur) {
      if (cur === staffId) return true;
      if (seen.has(cur))   return true;
      seen.add(cur);
      const p = S.staff.find(function (s) { return s.id === cur; });
      cur = p ? p.parentId : null;
    }
    return false;
  }

  /* Public helper to check loop (used by app.js) */
  function wouldLoop(staffId, newParentId) { return _wouldLoop(staffId, newParentId); }

  /* ── Public API ── */
  return {
    init,
    addStaff, updateStaff, deleteStaff, deleteMany,
    dupStaff, dupMany, toggleLock, moveStaff,
    addRole, updateRole, deleteRole,
    wouldLoop,
  };

})();
