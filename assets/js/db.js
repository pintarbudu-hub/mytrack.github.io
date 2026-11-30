/* Penyimpanan lokal: seluruh data aplikasi di localStorage (tanpa server/DB). */
(function (FT) {
  'use strict';

  var KEY = 'ft-db';
  var SESSION_KEY = 'ft-session';
  var COLLECTIONS = ['users', 'workspaces', 'members', 'accounts', 'categories', 'transactions',
    'budgets', 'goals', 'contributions', 'bills', 'payments', 'notifications', 'audit'];

  function blankDb() {
    var o = { v: 1, seq: {} };
    COLLECTIONS.forEach(function (c) { o[c] = []; o.seq[c] = 0; });
    return o;
  }

  function normalize(d) {
    if (!d || typeof d !== 'object') d = blankDb();
    if (!d.seq) d.seq = {};
    COLLECTIONS.forEach(function (c) {
      if (!Array.isArray(d[c])) d[c] = [];
      var max = 0;
      d[c].forEach(function (r) { if (r && Number(r.id) > max) max = Number(r.id); });
      d.seq[c] = Math.max(Number(d.seq[c]) || 0, max);
    });
    return d;
  }

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? normalize(JSON.parse(raw)) : blankDb();
    } catch (e) {
      console.error('MyTrack: data localStorage rusak, dimulai kosong.', e);
      return blankDb();
    }
  }

  var db = read();
  var session = readSession();

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      console.error('MyTrack: gagal menyimpan ke localStorage.', e);
      if (window.alert) window.alert('Penyimpanan lokal penuh atau diblokir. Data terakhir tidak tersimpan.');
      return false;
    }
  }

  function saveSession() {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { console.error(e); }
  }

  function all(coll) { return db[coll] || []; }

  function byId(coll, id) {
    id = Number(id);
    var rows = all(coll);
    for (var i = 0; i < rows.length; i++) if (Number(rows[i].id) === id) return rows[i];
    return null;
  }

  function find(coll, fn) {
    var rows = all(coll);
    for (var i = 0; i < rows.length; i++) if (fn(rows[i])) return rows[i];
    return null;
  }

  function filter(coll, fn) { return all(coll).filter(fn); }

  function insert(coll, row) {
    if (!db[coll]) { db[coll] = []; db.seq[coll] = 0; }
    var id = (Number(db.seq[coll]) || 0) + 1;
    db.seq[coll] = id;
    row = Object.assign({ id: id }, row);
    db[coll].push(row);
    save();
    return row;
  }

  function update(coll, id, patch) {
    var row = byId(coll, id);
    if (!row) return null;
    Object.assign(row, patch);
    save();
    return row;
  }

  function remove(coll, id) {
    id = Number(id);
    db[coll] = all(coll).filter(function (r) { return Number(r.id) !== id; });
    save();
  }

  function removeWhere(coll, fn) {
    db[coll] = all(coll).filter(function (r) { return !fn(r); });
    save();
  }

  /* ---------- Sesi & pengguna ---------- */
  function currentUser() {
    if (!session || !session.uid) return null;
    return byId('users', session.uid);
  }

  function loginUser(uid) {
    session = { uid: Number(uid), wsId: null };
    saveSession();
  }

  function logoutUser() {
    session = null;
    saveSession();
  }

  function memberFor(wid, uid) {
    return find('members', function (m) { return Number(m.workspace_id) === Number(wid) && Number(m.user_id) === Number(uid); });
  }

  function userWorkspaces(uid) {
    uid = Number(uid);
    var rows = [];
    all('members').forEach(function (m) {
      if (Number(m.user_id) !== uid) return;
      var w = byId('workspaces', m.workspace_id);
      if (!w) return;
      rows.push(Object.assign({}, w, { role: m.role, joined_at: m.joined_at }));
    });
    rows.sort(function (a, b) {
      return String(a.name).localeCompare(String(b.name), 'id', { sensitivity: 'base' });
    });
    return rows;
  }

  function ws() {
    var u = currentUser();
    if (!u) return null;
    var memberships = all('members').filter(function (m) { return Number(m.user_id) === Number(u.id); });
    if (!memberships.length) return null;
    var chosen = null;
    if (session && session.wsId) {
      chosen = memberships.find(function (m) { return Number(m.workspace_id) === Number(session.wsId); }) || null;
    }
    if (!chosen) {
      memberships.sort(function (a, b) {
        var ja = String(a.joined_at || ''), jb = String(b.joined_at || '');
        if (ja !== jb) return ja < jb ? -1 : 1;
        return Number(a.workspace_id) - Number(b.workspace_id);
      });
      chosen = memberships[0];
    }
    if (!chosen) return null;
    var w = byId('workspaces', chosen.workspace_id);
    if (!w) return null;
    if (!session) session = { uid: u.id, wsId: null };
    if (Number(session.wsId) !== Number(w.id)) { session.wsId = Number(w.id); saveSession(); }
    return Object.assign({}, w, { role: chosen.role });
  }

  function setWs(id) {
    var u = currentUser();
    if (!u || !memberFor(id, u.id)) return false;
    if (!session) session = { uid: u.id, wsId: null };
    session.wsId = Number(id);
    saveSession();
    return true;
  }

  function roleLevel(role) {
    role = role || (ws() || {}).role || '';
    return FT.ROLE_LEVEL[role] || 0;
  }

  function can(min) { return roleLevel() >= (FT.ROLE_LEVEL[min] || 0); }

  /* ---------- Password lokal ---------- */
  function randomSalt() {
    var bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  function fallbackHash(str) {
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 = (h1 ^ c) >>> 0; h1 = Math.imul(h1, 16777619) >>> 0;
      h2 = (h2 + c * (i + 1)) >>> 0; h2 = Math.imul(h2, 2246822519) >>> 0;
    }
    return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
  }

  function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      var data = new TextEncoder().encode(str);
      return window.crypto.subtle.digest('SHA-256', data).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      }).catch(function () { return fallbackHash(str); });
    }
    return Promise.resolve(fallbackHash(str));
  }

  function hashPassword(password, salt) {
    return sha256Hex(String(salt) + '|' + String(password));
  }

  function verifyPassword(user, password) {
    if (!user) return Promise.resolve(false);
    return hashPassword(password, user.password_salt).then(function (h) {
      return h === user.password_hash;
    });
  }

  /* ---------- Domain helpers ---------- */
  function createWorkspace(uid, name, desc) {
    var now = FT.nowStamp();
    var w = insert('workspaces', {
      name: name, description: desc || null, owner_id: Number(uid),
      created_at: now, updated_at: now
    });
    insert('members', { workspace_id: w.id, user_id: Number(uid), role: 'owner', joined_at: now });
    var inc = [['Gaji', '#0A7A52'], ['Bonus', '#0066AE'], ['Bisnis', '#0E7490'],
      ['Investasi', '#4F63D2'], ['Hadiah', '#8B5CF6'], ['Lainnya', '#5B6B80']];
    var exp = [['Makanan', '#BE3B3B'], ['Transportasi', '#D97706'], ['Pendidikan', '#0066AE'],
      ['Kesehatan', '#0F8A7E'], ['Tagihan', '#9B3D5E'], ['Belanja', '#C2417A'],
      ['Hiburan', '#A855F7'], ['Cicilan', '#A16207'], ['Lainnya', '#5B6B80']];
    inc.forEach(function (c) {
      insert('categories', { workspace_id: w.id, name: c[0], type: 'income', icon: null, color: c[1], created_at: now });
    });
    exp.forEach(function (c) {
      insert('categories', { workspace_id: w.id, name: c[0], type: 'expense', icon: null, color: c[1], created_at: now });
    });
    insert('accounts', {
      workspace_id: w.id, account_name: 'Kas', account_type: 'cash',
      initial_balance: 0, description: null, is_active: 1, created_at: now, updated_at: now
    });
    return w.id;
  }

  function wsRow(table, id) {
    var allowed = ['accounts', 'categories', 'transactions', 'budgets', 'goals', 'bills'];
    if (allowed.indexOf(table) < 0) return null;
    var w = ws();
    if (!w) return null;
    var row = byId(table, id);
    return row && Number(row.workspace_id) === Number(w.id) ? row : null;
  }

  function wsAccounts(activeOnly) {
    var w = ws();
    if (!w) return [];
    var rows = all('accounts').filter(function (a) { return Number(a.workspace_id) === Number(w.id); });
    if (activeOnly !== false) rows = rows.filter(function (a) { return Number(a.is_active) === 1; });
    return FT.sortByName(rows, 'account_name');
  }

  function wsCategories(type) {
    var w = ws();
    if (!w) return [];
    var rows = all('categories').filter(function (c) {
      return Number(c.workspace_id) === Number(w.id) && (!type || c.type === type);
    });
    rows.sort(function (a, b) {
      if (a.type !== b.type) return a.type < b.type ? -1 : 1;
      return String(a.name).localeCompare(String(b.name), 'id', { sensitivity: 'base' });
    });
    return rows;
  }

  function accountBalances(onlyId) {
    var w = ws();
    if (!w) return [];
    var tx = all('transactions').filter(function (t) { return Number(t.workspace_id) === Number(w.id); });
    var rows = all('accounts').filter(function (a) {
      return Number(a.workspace_id) === Number(w.id) && (!onlyId || Number(a.id) === Number(onlyId));
    });
    rows.forEach(function (a) {
      var balance = Number(a.initial_balance) || 0;
      tx.forEach(function (t) {
        if (Number(t.account_id) === Number(a.id)) {
          balance += t.type === 'income' ? Number(t.amount) : -Number(t.amount);
        }
        if (t.type === 'transfer' && Number(t.transfer_to_account_id) === Number(a.id)) {
          balance += Number(t.amount);
        }
      });
      a.balance = Math.round(balance * 100) / 100;
    });
    rows.sort(function (a, b) {
      if (Number(a.is_active) !== Number(b.is_active)) return Number(b.is_active) - Number(a.is_active);
      return String(a.account_name).localeCompare(String(b.account_name), 'id', { sensitivity: 'base' });
    });
    return rows;
  }

  function audit(entity, id, action, oldData, newData) {
    var w = ws(), u = currentUser();
    if (!w || !u) return;
    insert('audit', {
      workspace_id: Number(w.id), user_id: Number(u.id), entity: entity,
      entity_id: id == null ? null : Number(id), action: action,
      old_data: oldData || null, new_data: newData || null, created_at: FT.nowStamp()
    });
  }

  function notify(wid, uid, title, message, type, refKey) {
    if (refKey && find('notifications', function (n) {
      return Number(n.user_id) === Number(uid) && n.ref_key === refKey;
    })) return null;
    return insert('notifications', {
      workspace_id: Number(wid), user_id: Number(uid), title: title, message: message,
      type: type || 'info', ref_key: refKey || null, is_read: 0, created_at: FT.nowStamp()
    });
  }

  function runBillReminders(wsId) {
    var today = FT.todayISO();
    var bills = all('bills').filter(function (b) {
      return Number(b.is_active) === 1 && (!wsId || Number(b.workspace_id) === Number(wsId));
    });
    var count = 0;
    bills.forEach(function (b) {
      var days = Math.round((FT.isoToDate(b.due_date) - FT.isoToDate(today)) / 86400000);
      var kind, type, txt;
      if (days < 0) { kind = 'late'; type = 'danger'; txt = 'sudah lewat jatuh tempo'; }
      else if ((days === 3 || days === 1 || days === 0) && days <= Number(b.reminder_days_before)) {
        kind = 'd' + days; type = days === 0 ? 'danger' : 'warning';
        txt = days === 0 ? 'jatuh tempo hari ini' : 'jatuh tempo ' + days + ' hari lagi';
      } else return;
      var members = all('members').filter(function (m) { return Number(m.workspace_id) === Number(b.workspace_id); });
      members.forEach(function (m) {
        var ref = 'bill' + b.id + '_' + b.due_date + '_' + kind;
        if (notify(b.workspace_id, m.user_id, 'Pengingat tagihan',
          b.bill_name + ' (' + FT.rupiah(b.amount) + ') ' + txt + ' - ' + FT.fmtDate(b.due_date), type, ref)) count++;
      });
    });
    return count;
  }

  function unreadCount(uid) {
    return all('notifications').filter(function (n) {
      return Number(n.user_id) === Number(uid) && Number(n.is_read) === 0;
    }).length;
  }

  function workspaceMembers(wid) {
    var rows = [];
    all('members').forEach(function (m) {
      if (Number(m.workspace_id) !== Number(wid)) return;
      var u = byId('users', m.user_id);
      if (u) rows.push({ id: u.id, name: u.name, email: u.email, role: m.role, joined_at: m.joined_at });
    });
    var order = { owner: 0, admin: 1, editor: 2, viewer: 3 };
    rows.sort(function (a, b) {
      if (order[a.role] !== order[b.role]) return order[a.role] - order[b.role];
      return String(a.name).localeCompare(String(b.name), 'id', { sensitivity: 'base' });
    });
    return rows;
  }

  FT.db = {
    data: db,
    all: all, find: find, filter: filter, byId: byId,
    insert: insert, update: update, remove: remove, removeWhere: removeWhere, save: save,
    collections: COLLECTIONS
  };

  FT.currentUser = currentUser;
  FT.loginUser = loginUser;
  FT.logoutUser = logoutUser;
  FT.userWorkspaces = userWorkspaces;
  FT.ws = ws;
  FT.setWs = setWs;
  FT.memberFor = memberFor;
  FT.roleLevel = roleLevel;
  FT.can = can;
  FT.hashPassword = hashPassword;
  FT.verifyPassword = verifyPassword;
  FT.randomSalt = randomSalt;
  FT.createWorkspace = createWorkspace;
  FT.wsRow = wsRow;
  FT.wsAccounts = wsAccounts;
  FT.wsCategories = wsCategories;
  FT.accountBalances = accountBalances;
  FT.audit = audit;
  FT.notify = notify;
  FT.runBillReminders = runBillReminders;
  FT.unreadCount = unreadCount;
  FT.workspaceMembers = workspaceMembers;
})(window.FT = window.FT || {});
