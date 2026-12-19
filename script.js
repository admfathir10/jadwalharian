/* ============================================
   RUMARA — script.js (FIXED)
   Bug fixes:
   1. PIN system unified — removed duplicate inline PIN, uses class-based unlock
   2. showDay() scoped to suami column only (tidak tabrakan dengan day-panel lain)
   3. pinBackspace alias added for backward compat with any remaining pinDel() calls
   ============================================ */

(function () {
  // ═══════════════════════════════════════════════════════
  // PIN AMAN — SHA-256 Hashing
  // PIN asli TIDAK tersimpan di sini. Hanya hash-nya.
  // Untuk ganti PIN:
  //   1. Buka https://emn178.github.io/online-tools/sha256.html
  //   2. Ketik PIN baru → copy hash-nya
  //   3. Ganti nilai PIN_HASH di bawah ini
  // ═══════════════════════════════════════════════════════
  const PIN_HASH    = 'b446cdb79227871c27c8b3bd88f7370d716e67416a6617f7bfde99600f248deb'; // SHA-256 dari PIN
  const PIN_ENABLED = true; // PIN 6 digit aktif sementara; login email (AUTH_ENABLED) menyusul
  // ── LOGIN AKUN (menggantikan PIN) ──────────────────────────────
  // Nyalakan setelah akun dibuat di Firebase (Authentication → Users).
  // Peran ditentukan dari email. Isi email asli ketiga akun di bawah.
  const AUTH_ENABLED = false;
  const AKUN = { suami: 'GANTI-suami@email.com', istri: 'GANTI-istri@email.com', keluarga: 'GANTI-anak@email.com' };
  window.AUTH_ENABLED = AUTH_ENABLED;
  window.rumaraRoleFor = function (email) {
    email = String(email || '').toLowerCase();
    for (const r in AKUN) if (AKUN[r].toLowerCase() === email) return r;
    return null;
  };
  const STORAGE_KEY = 'jk_pin_unlock';
  const ROLE_KEY    = 'jk_role';
  const ROLE_LABEL  = { suami: 'Suami', istri: 'Istri', keluarga: 'Keluarga' };
  const REMEMBER_MS = 12 * 60 * 60 * 1000; // 12 jam
  let enteredPin    = '';

  function getDots() { return document.querySelectorAll('#pin-dots .pin-dot'); }

  function refreshDots() {
    getDots().forEach((dot, i) => {
      dot.classList.toggle('filled', i < enteredPin.length);
      dot.classList.remove('error');
    });
  }

  function showError(msg) {
    const errEl = document.getElementById('pin-error');
    const box   = document.getElementById('pin-lock-box');
    if (errEl) errEl.textContent = msg;
    if (box) {
      box.classList.add('shake');
      setTimeout(() => box.classList.remove('shake'), 400);
    }
  }

  function applyRole(role) {
    ['suami','istri','keluarga'].forEach(r => document.body.classList.remove('role-' + r));
    document.body.classList.add('role-' + role);
    window.currentRole = role;
    const who = document.getElementById('who-label');
    if (who) who.textContent = 'Masuk sebagai ' + (ROLE_LABEL[role] || role);
  }

  function unlockApp(role) {
    role = role || 'suami';
    window.__rumaraUnlock = unlockApp;
    applyRole(role);
    document.body.classList.add('app-unlocked');
    document.dispatchEvent(new Event('rumara-unlocked'));
    if (PIN_ENABLED) { try { localStorage.setItem(STORAGE_KEY, String(Date.now())); localStorage.setItem(ROLE_KEY, role); } catch(e) {} }
    const screen = document.querySelector('.pin-lock-screen');
    if (screen) {
      screen.style.opacity = '0';
      screen.style.transition = 'opacity 0.35s ease';
      setTimeout(() => { screen.style.display = 'none'; }, 380);
    }
  }

  function isRemembered() {
    try {
      const ts = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
      return ts && (Date.now() - ts < REMEMBER_MS);
    } catch(e) { return false; }
  }

  // Fungsi hash SHA-256 menggunakan Web Crypto API (built-in browser, tanpa library)
  async function sha256(str) {
    const buf  = new TextEncoder().encode(str);
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2,'0')).join('');
  }

  // PIN Istri & Keluarga: hash-nya disimpan di Firebase (/akses), diatur oleh Suami lewat tombol Akses.
  async function fetchAkses() {
    try {
      const r = await fetch(DATABASE_URL + 'akses.json');
      if (!r.ok) return null;
      return (await r.json()) || {};
    } catch (e) { return null; }
  }

  async function checkPin() {
    const inputHash = await sha256(enteredPin);
    let role = null;
    if (inputHash === PIN_HASH) {
      // Satu PIN untuk semua: pilih dulu siapa yang masuk
      const errEl = document.getElementById('pin-error'); if (errEl) errEl.textContent = '';
      document.getElementById('pin-lock-box').hidden = true;
      document.getElementById('role-pick').hidden = false;
      return;
    } else {
      const akses = await fetchAkses();
      if (akses) {
        if (akses.istri && inputHash === akses.istri) role = 'istri';
        else if (akses.keluarga && inputHash === akses.keluarga) role = 'keluarga';
      }
    }
    if (role) {
      const errEl = document.getElementById('pin-error');
      if (errEl) errEl.textContent = '';
      unlockApp(role);
    } else {
      showError('PIN salah, coba lagi');
      getDots().forEach(d => d.classList.add('error'));
      enteredPin = '';
      setTimeout(refreshDots, 600);
    }
  }

  window.pilihPeran = function(r) { unlockApp(r); };

  window.pinPress = function(digit) {
    if (document.body.classList.contains('app-unlocked')) return;
    if (enteredPin.length >= 6) return;
    enteredPin += digit;
    refreshDots();
    if (enteredPin.length === 6) setTimeout(checkPin, 140);
  };

  // FIX #2: Expose both names (HTML uses pinDel, JS defined pinBackspace)
  window.pinBackspace = function() {
    enteredPin = enteredPin.slice(0, -1);
    refreshDots();
    const errEl = document.getElementById('pin-error');
    if (errEl) errEl.textContent = '';
  };
  window.pinDel = window.pinBackspace; // alias agar tombol ⌫ di HTML tetap berfungsi

  // Kunci ulang aplikasi (ganti pengguna)
  window.kunciAplikasi = function() {
    if (AUTH_ENABLED && window.firebase && firebase.apps.length) { firebase.auth().signOut().then(function(){ location.reload(); }); return; }
    try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(ROLE_KEY); } catch(e) {}
    location.reload();
  };

  // Panel Akses (hanya Suami): atur PIN Istri & Keluarga
  window.bukaAkses = async function() {
    if (window.currentRole !== 'suami') return;
    document.getElementById('akses-modal').classList.add('open');
    const info = document.getElementById('akses-info');
    info.textContent = 'Memuat…';
    const a = await fetchAkses();
    info.textContent = a === null ? 'Tidak bisa terhubung ke server. Coba lagi nanti.'
      : 'Istri: ' + (a.istri ? 'sudah diatur' : 'belum diatur') + ' · Keluarga: ' + (a.keluarga ? 'sudah diatur' : 'belum diatur');
  };
  window.tutupAkses = function() { document.getElementById('akses-modal').classList.remove('open'); };
  window.simpanAkses = async function() {
    if (window.currentRole !== 'suami') return;
    const info = document.getElementById('akses-info');
    const pi = document.getElementById('akses-istri').value.trim();
    const pk = document.getElementById('akses-keluarga').value.trim();
    const okFmt = v => v === '' || /^\d{6}$/.test(v);
    if (!okFmt(pi) || !okFmt(pk)) { info.textContent = 'PIN harus 6 angka (atau kosongkan untuk tidak diubah).'; return; }
    if (!pi && !pk) { info.textContent = 'Isi minimal satu PIN.'; return; }
    if ((pi && await sha256(pi) === PIN_HASH) || (pk && await sha256(pk) === PIN_HASH) || (pi && pk && pi === pk)) {
      info.textContent = 'Setiap PIN harus berbeda.'; return;
    }
    const cur = (await fetchAkses()) || {};
    if (pi) cur.istri = await sha256(pi);
    if (pk) cur.keluarga = await sha256(pk);
    try {
      const r = await fetch(DATABASE_URL + 'akses.json', { method: 'PUT', body: JSON.stringify(cur) });
      if (!r.ok) throw new Error('gagal');
      document.getElementById('akses-istri').value = '';
      document.getElementById('akses-keluarga').value = '';
      info.textContent = 'Tersimpan. Istri: ' + (cur.istri ? 'sudah diatur' : 'belum') + ' · Keluarga: ' + (cur.keluarga ? 'sudah diatur' : 'belum');
    } catch (e) { info.textContent = 'Gagal menyimpan. Periksa koneksi.'; }
  };

  window.__rumaraUnlock = unlockApp;
  document.addEventListener('DOMContentLoaded', function() {
    if (AUTH_ENABLED) {
      document.body.classList.add('auth-on', 'pin-off');
      const ps = document.querySelector('.pin-lock-screen'); if (ps) ps.style.display = 'none';
      return;   // dibuka oleh login (lihat initFirebase)
    }
    if (!PIN_ENABLED) {
      document.body.classList.add('pin-off');
      unlockApp('suami');
      return;
    }
    if (isRemembered()) {
      let r = 'suami';
      try { r = localStorage.getItem(ROLE_KEY) || 'suami'; } catch(e) {}
      unlockApp(r);
      return;
    }
    // Keyboard support
    document.addEventListener('keydown', function(e) {
      if (document.body.classList.contains('app-unlocked')) return;
      if (e.key >= '0' && e.key <= '9') window.pinPress(e.key);
      else if (e.key === 'Backspace') window.pinBackspace();
    });
  });
})();

/* ============================================
   FIREBASE CONFIG
   ============================================ */
const DATABASE_URL = 'https://jadwal-keluarga-17b86-default-rtdb.asia-southeast1.firebasedatabase.app/';

let db      = null;
let todosRef = null;
let isFirebaseReady = false;

// Kunci web Firebase (bukan rahasia, aman di kode). Ambil dari Firebase → Project settings → Your apps.
const FIREBASE_API_KEY = 'GANTI-API-KEY';

function initFirebase() {
  if (DATABASE_URL.startsWith('GANTI')) {
    setSyncStatus('error', 'Belum dikonfigurasi — pakai data lokal');
    loadFromLocal();
    return;
  }
  try {
    const cfg = { databaseURL: DATABASE_URL };
    if (window.AUTH_ENABLED) {
      cfg.apiKey = FIREBASE_API_KEY;
      cfg.authDomain = 'jadwal-keluarga-17b86.firebaseapp.com';
      cfg.projectId = 'jadwal-keluarga-17b86';
    }
    const app = firebase.initializeApp(cfg);
    db        = firebase.database(app);
    todosRef  = db.ref('todos');
    isFirebaseReady = true;

    if (!window.AUTH_ENABLED) { startFirebaseListeners(); return; }

    // Mode login akun: data baru dibaca setelah masuk
    let started = false;
    firebase.auth().onAuthStateChanged(function (user) {
      const ls = document.getElementById('login-screen');
      if (!user) { started = false; if (ls) ls.hidden = false; return; }
      const role = window.rumaraRoleFor(user.email);
      if (!role) {
        firebase.auth().signOut();
        showLoginError('Akun ini belum terdaftar di Rumara.');
        if (ls) ls.hidden = false;
        return;
      }
      window.currentUid = user.uid;
      if (ls) ls.hidden = true;
      if (window.__rumaraUnlock) window.__rumaraUnlock(role);
      if (!started) { started = true; startFirebaseListeners(); }
    });
  } catch(e) {
    setSyncStatus('error', 'Error Firebase');
    console.error(e);
    loadFromLocal();
  }
}

function startFirebaseListeners() {
  db.ref('.info/connected').on('value', snap => {
    setSyncStatus(snap.val() ? 'connected' : 'offline', snap.val() ? 'Tersync ✓' : 'Offline — data lokal');
  });

  todosRef.on('value', snap => {
    const raw = snap.val();
    todos = raw ? Object.entries(raw).map(([fbKey, v]) => ({ ...v, fbKey })) : [];
    renderTodos();
  }, err => {
    setSyncStatus('error', 'Gagal: ' + err.code);
    loadFromLocal();
  });

  setTimeout(initMenuFirebase, 0);
  setTimeout(initFinAllocFirebase, 0);
  setTimeout(function(){ if (window.initKeuangan) window.initKeuangan(); }, 0);
  setTimeout(function(){ if (window.initRumah) window.initRumah(); }, 0);
  setTimeout(initAgendaFirebase, 0);
  setTimeout(function(){ if (window.initCatatanFirebase) window.initCatatanFirebase(); }, 0);
}

function showLoginError(msg) {
  const e = document.getElementById('login-err');
  if (e) e.textContent = msg || '';
}

window.loginRumara = function (ev) {
  if (ev) ev.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-pass').value;
  const btn   = document.getElementById('login-go');
  showLoginError('');
  if (!window.firebase || !firebase.apps.length) { showLoginError('Belum terhubung ke server. Coba lagi.'); return false; }
  btn.disabled = true; btn.textContent = 'Masuk…';
  firebase.auth().signInWithEmailAndPassword(email, pass)
    .catch(function (e) {
      const c = e && e.code || '';
      showLoginError(/network/.test(c) ? 'Tidak ada koneksi internet.'
        : /too-many/.test(c) ? 'Terlalu sering mencoba. Tunggu sebentar.'
        : 'Email atau kata sandi salah.');
    })
    .then(function () { btn.disabled = false; btn.textContent = 'Masuk'; });
  return false;
};

function setSyncStatus(state, msg) {
  const dot  = document.getElementById('sync-dot');
  const text = document.getElementById('sync-text');
  if (!dot || !text) return;
  dot.className  = 'sync-dot ' + state;
  text.textContent = msg;
}

const LOCAL_KEY = 'todos_keluarga';

function loadFromLocal() {
  if (window.initKeuanganLocal) setTimeout(window.initKeuanganLocal, 0);
  if (window.initRumahLocal) setTimeout(window.initRumahLocal, 0);
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    todos = raw ? JSON.parse(raw) : [];
  } catch { todos = []; }
  renderTodos();
}

function saveToLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(todos)); } catch {}
}

/* ========================
   TO-DO — State
   ======================== */
let todos        = [];
let activeWho    = 'suami';
let activeFilter = 'semua';

window.addTodo = function() {
  const input   = document.getElementById('todo-input');
  const dlInput = document.getElementById('todo-deadline');
  const text    = input.value.trim();
  if (!text) { input.focus(); return; }

  const item = {
    id:        Date.now(),
    text,
    who:       activeWho,
    done:      false,
    deadline:  dlInput?.value || null,
    createdAt: Date.now(),
    doneAt:    null
  };

  if (isFirebaseReady && todosRef) {
    todosRef.push(item);
  } else {
    todos.push(item);
    saveToLocal();
    renderTodos();
  }

  input.value = '';
  if (dlInput) dlInput.value = '';
  input.focus();
};

window.toggleTodo = function(id) {
  const item = todos.find(t => t.id === id);
  if (!item) return;
  const nowDone = !item.done;
  const patch   = { done: nowDone, doneAt: nowDone ? Date.now() : null };

  if (isFirebaseReady && item.fbKey) {
    todosRef.child(item.fbKey).update(patch);
  } else {
    todos = todos.map(t => t.id === id ? { ...t, ...patch } : t);
    saveToLocal();
    renderTodos();
  }
};

window.deleteTodo = function(id) {
  const item = todos.find(t => t.id === id);
  if (!item) return;

  if (isFirebaseReady && item.fbKey) {
    todosRef.child(item.fbKey).remove();
  } else {
    todos = todos.filter(t => t.id !== id);
    saveToLocal();
    renderTodos();
  }
};

window.clearDone = function() {
  const doneItems = todos.filter(t => t.done);
  if (!doneItems.length) return;
  if (!confirm(`Hapus ${doneItems.length} tugas yang sudah selesai?`)) return;

  if (isFirebaseReady) {
    const updates = {};
    doneItems.forEach(t => { if (t.fbKey) updates[t.fbKey] = null; });
    todosRef.update(updates);
  } else {
    todos = todos.filter(t => !t.done);
    saveToLocal();
    renderTodos();
  }
};

window.setWho = function(who, btn) {
  activeWho = who;
  document.querySelectorAll('.who-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
};

window.setFilter = function(filter, btn) {
  activeFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const tp = document.getElementById('todo-panel'); if (tp) tp.setAttribute('data-filter', filter);
  renderTodos();
};

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function deadlineStatus(dl) {
  if (!dl) return null;
  const today = todayStr();
  if (dl < today) return 'lewat';
  if (dl === today) return 'hari-ini';
  const tom = new Date(); tom.setDate(tom.getDate()+1);
  const ts  = `${tom.getFullYear()}-${String(tom.getMonth()+1).padStart(2,'0')}-${String(tom.getDate()).padStart(2,'0')}`;
  return dl === ts ? 'besok' : 'mendatang';
}

function fmtDeadline(str) {
  if (!str) return '';
  const [y,m,d] = str.split('-').map(Number);
  const dt   = new Date(y, m-1, d);
  const hari = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'][dt.getDay()];
  const bln  = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Ags','Sep','Okt','Nov','Des'][m-1];
  const today = todayStr();
  if (str === today) return 'Hari ini';
  const tom = new Date(); tom.setDate(tom.getDate()+1);
  const ts  = `${tom.getFullYear()}-${String(tom.getMonth()+1).padStart(2,'0')}-${String(tom.getDate()).padStart(2,'0')}`;
  if (str === ts) return 'Besok';
  return `${hari}, ${d} ${bln}`;
}

function fmtTime(ts) {
  const d   = new Date(ts);
  const now = new Date();
  const hh  = String(d.getHours()).padStart(2,'0');
  const mm  = String(d.getMinutes()).padStart(2,'0');
  const sameDay = d.getDate()===now.getDate() && d.getMonth()===now.getMonth() && d.getFullYear()===now.getFullYear();
  if (sameDay) return `${hh}:${mm}`;
  const hari = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'][d.getDay()];
  return `${hari} ${d.getDate()}/${d.getMonth()+1} ${hh}:${mm}`;
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function renderTodos() {
  updateTodoCount();
  if (window.renderTodoRemind) window.renderTodoRemind();
  const list  = document.getElementById('todo-list');
  const empty = document.getElementById('todo-empty');
  if (!list) return;

  list.querySelectorAll('.todo-item').forEach(el => el.remove());

  const today = todayStr();
  let filtered = [...todos];

  switch (activeFilter) {
    case 'selesai':   filtered = filtered.filter(t => t.done); break;
    case 'hari-ini':  filtered = filtered.filter(t => !t.done && t.deadline === today); break;
    case 'terlambat': filtered = filtered.filter(t => !t.done && t.deadline && t.deadline < today); break;
    case 'suami': case 'istri': case 'bersama':
      filtered = filtered.filter(t => t.who === activeFilter && !t.done); break;
  }

  const rank = t => {
    if (t.done) return 99;
    const s = deadlineStatus(t.deadline);
    return s==='lewat'?0:s==='hari-ini'?1:s==='besok'?2:s==='mendatang'?3:4;
  };

  filtered.sort((a,b) => {
    const ra=rank(a),rb=rank(b);
    if (ra!==rb) return ra-rb;
    if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
    return b.createdAt - a.createdAt;
  });

  if (filtered.length===0) { if (empty) empty.style.display='flex'; return; }
  if (empty) empty.style.display='none';
  filtered.forEach(item => list.appendChild(buildTodoEl(item)));
}

function buildTodoEl(item) {
  const div = document.createElement('div');
  const ds  = deadlineStatus(item.deadline);
  div.className = 'todo-item'
    + (item.done ? ' done' : '')
    + (!item.done && ds==='lewat' ? ' overdue' : '')
    + (!item.done && ds==='hari-ini' ? ' today' : '');
  div.setAttribute('data-who', item.who);

  const whoLabel = { suami:atob('cmlodGFG').split('').reverse().join(''), istri:atob('YW1sYVM=').split('').reverse().join(''), bersama:'Bersama' };
  const tagClass = { suami:'tag-suami', istri:'tag-istri', bersama:'tag-bersama' };

  let dlBadge = '';
  if (item.deadline && !item.done) {
    const lbl = fmtDeadline(item.deadline);
    const cls = ds==='lewat'?'dl-overdue':ds==='hari-ini'?'dl-today':ds==='besok'?'dl-soon':'dl-future';
    const ico = ds==='lewat'?'⚠️':ds==='hari-ini'?'📅':ds==='besok'?'🔔':'🗓️';
    dlBadge = `<span class="deadline-badge ${cls}">${ico} ${lbl}</span>`;
  } else if (item.deadline && item.done) {
    dlBadge = `<span class="deadline-badge dl-done">✓ ${fmtDeadline(item.deadline)}</span>`;
  }

  div.innerHTML = `
    <div class="todo-check" onclick="toggleTodo(${item.id})">
      <span class="todo-check-mark">✓</span>
    </div>
    <div class="todo-body">
      <div class="todo-text">${escHtml(item.text)}</div>
      <div class="todo-meta">
        <span class="todo-who-tag ${tagClass[item.who]||'tag-bersama'}">${whoLabel[item.who]||'Bersama'}</span>
        ${dlBadge}
        <span class="todo-time-tag">dibuat ${fmtTime(item.createdAt)}</span>
        ${item.done&&item.doneAt?`<span class="todo-done-at">✓ selesai ${fmtTime(item.doneAt)}</span>`:''}
      </div>
    </div>
    <button class="todo-delete" onclick="deleteTodo(${item.id})" title="Hapus">✕</button>
  `;
  return div;
}

/* ========================
   JADWAL — navigasi
   ======================== */
const NAMA_HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const ID_HARI   = ['minggu','senin','selasa','rabu','kamis','jumat','sabtu'];

window.showView = function(id) {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (id === 'finansial' && window.currentRole === 'keluarga') return; // Finansial privat: hanya Suami & Istri
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.main-tabs button').forEach(b => b.classList.remove('active'));
  const vp = document.getElementById('view-'+id);
  const mt = document.getElementById('mtab-'+id);
  if (vp) vp.classList.add('active');
  if (mt) mt.classList.add('active');
  if (id === 'menu') initMenu();
  if (id === 'rumah' && window.rmhRender) window.rmhRender();
};

// FIX #3: showDay hanya scope ke dalam kolom SUAMI (.col-card:first-child)
window.showDay = function(day, btn) {
  // Hanya toggle day-panel yang ada di dalam .col-card SUAMI (bukan istri)
  const suamiCard = document.querySelector('.col-card:first-child');
  if (!suamiCard) return;

  suamiCard.querySelectorAll('.day-panel').forEach(p => p.classList.remove('active'));
  suamiCard.querySelectorAll('.day-tabs button').forEach(b => b.classList.remove('active'));

  const target = document.getElementById('day-'+day);
  if (target) target.classList.add('active');
  btn.classList.add('active');
  highlightLiveBlocks();
};

window.showIstri = function(id, btn) {
  document.querySelectorAll('.istri-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.istri-tabs button').forEach(b => b.classList.remove('active'));
  const target = document.getElementById('istri-'+id);
  if (target) target.classList.add('active');
  btn.classList.add('active');
  highlightLiveBlocks();
};

/* ========================
   Live clock
   ======================== */
function updateClock() {
  const el    = document.getElementById('live-clock');
  const dayEl = document.getElementById('live-day');
  if (!el) return;
  const now = new Date();
  el.textContent = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map(n => String(n).padStart(2,'0')).join(':');
  if (dayEl) dayEl.textContent = NAMA_HARI[now.getDay()];
}

/* ========================
   Sedang berlangsung
   ======================== */
function parseTime(str) {
  const p = str.trim().replace(',','.').split('.');
  return p.length < 2 ? NaN : +p[0]*60 + +p[1];
}

function getScheduleBlocks(panel) {
  const items = [];
  panel.querySelectorAll('.row').forEach(row => {
    const te = row.querySelector('.time');
    const be = row.querySelector('.block');
    if (!te || !be) return;
    const min = parseTime(te.textContent);
    if (!isNaN(min)) items.push({ startMin: min, blockEl: be });
  });
  items.forEach((it,i) => { it.endMin = i+1 < items.length ? items[i+1].startMin : it.startMin+60; });
  return items;
}

function makeBadge() {
  const s = document.createElement('span');
  s.className = 'live-badge';
  s.innerHTML = '<span class="live-dot"></span> sedang berlangsung';
  return s;
}

function highlightLiveBlocks() {
  document.querySelectorAll('.block').forEach(b => {
    b.classList.remove('live-now');
    b.querySelector('.live-badge')?.remove();
  });
  const now  = new Date();
  const cur  = now.getHours()*60 + now.getMinutes();
  const tidx = now.getDay();

  const activeDay = document.querySelector('.day-panel.active');
  if (activeDay) {
    const btn = document.querySelector('.day-tabs button.active');
    if (btn?.getAttribute('data-day') === ID_HARI[tidx]) {
      getScheduleBlocks(activeDay).forEach(it => {
        if (cur >= it.startMin && cur < it.endMin) {
          it.blockEl.classList.add('live-now');
          it.blockEl.appendChild(makeBadge());
        }
      });
    }
  }

  const activeIstri = document.querySelector('.istri-panel.active');
  if (activeIstri) {
    const isWE = tidx===0||tidx===6;
    const id   = activeIstri.id;
    if ((id==='istri-weekend'&&isWE)||(id==='istri-kerja'&&!isWE)) {
      getScheduleBlocks(activeIstri).forEach(it => {
        if (cur >= it.startMin && cur < it.endMin) {
          it.blockEl.classList.add('live-now');
          it.blockEl.appendChild(makeBadge());
        }
      });
    }
  }
}

/* ========================
   Auto-select hari
   ======================== */
function autoSelectDay() {
  pickDay(ID_HARI[new Date().getDay()], true);
}

// Pilih hari: berlaku untuk jadwal Suami (per hari) dan Istri (hari kerja / akhir pekan)
window.pickDay = function(hariId, isAuto) {
  document.querySelectorAll('#day-picker button').forEach(b => {
    b.classList.toggle('active', b.dataset.day === hariId);
    b.classList.toggle('is-today', b.dataset.day === ID_HARI[new Date().getDay()]);
  });
  const suamiCard = document.querySelector('.col-card:first-child');
  if (suamiCard) {
    suamiCard.querySelectorAll('.day-panel').forEach(p => p.classList.remove('active'));
    suamiCard.querySelectorAll('.day-tabs button').forEach(b => b.classList.remove('active'));
    document.getElementById('day-' + hariId)?.classList.add('active');
    suamiCard.querySelector(`.day-tabs button[data-day="${hariId}"]`)?.classList.add('active');
  }
  const isWE = hariId === 'sabtu' || hariId === 'minggu';
  const ib = document.querySelectorAll('.istri-tabs button');
  document.querySelectorAll('.istri-panel').forEach(p => p.classList.remove('active'));
  ib.forEach(b => b.classList.remove('active'));
  document.getElementById(isWE ? 'istri-weekend' : 'istri-kerja')?.classList.add('active');
  ib[isWE ? 1 : 0]?.classList.add('active');
  if (!isAuto) highlightLiveBlocks();
};

window.setPerson = function(p) {
  const g = document.getElementById('dual-grid');
  if (g) { g.classList.toggle('show-suami', p === 'suami'); g.classList.toggle('show-istri', p === 'istri'); }
  document.querySelectorAll('#person-toggle button').forEach(b => b.classList.toggle('active', b.dataset.p === p));
};

window.toggleTodoPanel = function() {
  const panel = document.getElementById('todo-panel');
  if (!panel) return;
  const open = panel.classList.toggle('collapsed') === false;
  document.getElementById('todo-head')?.setAttribute('aria-expanded', String(open));
};

function updateTodoCount() {
  const el = document.getElementById('todo-count');
  if (!el) return;
  const n = todos.filter(t => !t.done).length;
  const late = todos.filter(t => !t.done && t.deadline && t.deadline < todayStr()).length;
  el.textContent = n ? `${n} belum selesai${late ? ` · ${late} terlambat` : ''}` : 'Semua beres 🎉';
  const hg = document.getElementById('hg-todo');
  if (hg) { hg.textContent = n ? `${n} belum selesai` : 'Semua beres'; hg.classList.toggle('late', late > 0); }
  const hd = document.getElementById('hg-date');
  if (hd) hd.textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
}

function injectClock() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  const div = document.createElement('div');
  div.className = 'header-clock';
  div.innerHTML = '<span id="live-clock">--:--:--</span><span class="header-clock-day" id="live-day"></span>';
  header.appendChild(div);
}

function injectDateBadge() {
  const el = document.getElementById('todo-date-badge');
  if (!el) return;
  const d = new Date();
  el.textContent = `${NAMA_HARI[d.getDay()]}, ${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}`;
}

/* ========================
   Init
   ======================== */
document.addEventListener('DOMContentLoaded', () => {
  injectClock();
  injectDateBadge();
  autoSelectDay();
  updateClock();
  highlightLiveBlocks();
  initFirebase();
  renderMindset();
  setInterval(updateClock, 1000);
  setInterval(highlightLiveBlocks, 30000);
});

/* ================================================
   MENU MASAKAN
   ================================================ */
const DAFTAR_MENU = [
  "Pecel","Telur Dadar","Telur Rebus","Sayur Sop","Ayam Goreng",
  "Oseng Tempe","Sayur Asem","Pindang Goreng","Capjay Kuah","Mendoan",
  "Sayur Bening","Lele Goreng","Sop Daging","Nasi Goreng","Sop Ayam",
  "Tahu Goreng","Ca Kangkung","Capjay","Ayam Kecap","Oseng Tahu",
  "Sardine","Dadar Jagung","Nasi Sayur Bobor","Telur Balado",
  "Oseng Daun Pepaya","Udang Goreng","Ayam Kentacky","Tumis Brokoli",
  "Tumis Kubis","Oseng Terong","Sambal Terasi","Sambal Teri",
  "Sambal Matah","Sambal Orek","Bergedel Kentang","Tumis Sawi Kecambah",
  "Tumis Kecambah","Orak Arik Tahu Telor","Sop Pakchoy Tahu"
].sort();

const DAFTAR_BAHAN = {
  "\uD83C\uDF5A Bahan Pokok": [
    "Beras","Telur","Tempe","Tahu","Ayam","Daging sapi",
    "Lele","Udang","Ikan pindang","Sardine kaleng","Jagung",
    "Tepung terigu","Tepung tapioka","Tepung beras"
  ],
  "\uD83E\uDD6C Sayuran": [
    "Kangkung","Bayam","Wortel","Kol/Kubis","Brokoli","Labu siam",
    "Daun pepaya","Terong","Daun bawang","Seledri","Tomat","Timun",
    "Kacang panjang","Tauge","Buncis","Sawi","Kentang","Daun melinjo","Daun singkong"
  ],
  "\uD83E\uDDC4 Bumbu Dasar": [
    "Bawang merah","Bawang putih","Cabai kecil","Cabai merah","Cabai rawit","Kemiri",
    "Ketumbar","Merica/Lada","Kunyit","Jahe","Lengkuas","Kencur",
    "Serai","Daun salam","Daun jeruk","Daun kunyit","Daun bawang","Seledri",
    "Garam","Gula pasir","Gula merah","Kaldu bubuk","Minyak goreng"
  ],
  "\uD83E\uDD63 Bahan Pelengkap": [
    "Kecap manis","Saus tiram","Santan","Air asam jawa","Asam jawa",
    "Terasi","Tepung bumbu","Tepung panir","Jeruk nipis","Jeruk limau","Minyak wijen"
  ]
};

const SLOTS      = ['sarapan','siang','malam'];
const SLOT_LABEL = { sarapan:'\uD83C\uDF05 Sarapan', siang:'\u2600\uFE0F Makan Siang', malam:'\uD83C\uDF19 Makan Malam' };
const MAX_MENU_PER_SLOT = 3;

let weekOffset = 0;
let menuData   = {};
let bahanData  = {};
let activeSlot = null;

let menuRef  = null;
let bahanRef = null;
let menuFirebaseReady = false;

function encodeBahanKey(nama) {
  return nama
    .replace(/\./g,  '__dot__')
    .replace(/\//g,  '__sl__')
    .replace(/\[/g,  '__lb__')
    .replace(/\]/g,  '__rb__')
    .replace(/\#/g,  '__hash__')
    .replace(/\$/g,  '__dol__')
    .replace(/\s+/g, '_');
}

function initMenuFirebase() {
  if (!db) { initMenuLocal(); return; }
  try {
    menuRef  = db.ref('menu');
    bahanRef = db.ref('bahan');

    menuRef.on('value', snap => {
      const raw = snap.val() || {};
      menuData = {};
      Object.entries(raw).forEach(([dk, slots]) => {
        menuData[dk] = {};
        SLOTS.forEach(s => {
          const v = slots[s];
          if (!v) menuData[dk][s] = [];
          else if (Array.isArray(v)) menuData[dk][s] = v.filter(Boolean);
          else if (typeof v === 'string' && v !== '') menuData[dk][s] = [v];
          else menuData[dk][s] = [];
        });
      });
      renderMenuGrid();
    }, () => initMenuLocal());

    bahanRef.on('value', snap => {
      const raw = snap.val() || {};
      bahanData = {};
      Object.values(DAFTAR_BAHAN).flat().forEach(nama => {
        const k = encodeBahanKey(nama);
        if (raw[k] !== undefined) bahanData[nama] = raw[k];
      });
      renderBahanGrid();
    }, () => initMenuLocal());

    menuFirebaseReady = true;
  } catch(e) {
    console.error('Menu Firebase error:', e);
    initMenuLocal();
  }
}

function initMenuLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem('menu_mingguan_v2') || '{}');
    menuData = {};
    Object.entries(raw).forEach(([dk, slots]) => {
      menuData[dk] = {};
      SLOTS.forEach(s => {
        const v = slots[s];
        if (!v) menuData[dk][s] = [];
        else if (Array.isArray(v)) menuData[dk][s] = v.filter(Boolean);
        else if (typeof v === 'string' && v !== '') menuData[dk][s] = [v];
        else menuData[dk][s] = [];
      });
    });
  } catch { menuData = {}; }
  try { bahanData = JSON.parse(localStorage.getItem('stok_bahan_v2') || '{}'); } catch { bahanData = {}; }
  renderMenuGrid();
  renderBahanGrid();
}

function getMenuArray(dk, slot) {
  const val = menuData[dk]?.[slot];
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(v => v && v !== '');
  if (typeof val === 'string' && val !== '') return [val];
  return [];
}

function saveMenuSlot(dk, slot, arr) {
  if (!menuData[dk]) menuData[dk] = {};
  menuData[dk][slot] = arr;
  if (menuFirebaseReady && menuRef) {
    menuRef.child(dk).child(slot).set(arr.length ? arr : null);
  } else {
    localStorage.setItem('menu_mingguan_v2', JSON.stringify(menuData));
  }
}

function addMenuToSlot(dk, slot, menu) {
  const arr = getMenuArray(dk, slot);
  if (arr.length >= MAX_MENU_PER_SLOT) return;
  if (!arr.includes(menu)) arr.push(menu);
  saveMenuSlot(dk, slot, arr);
}

function removeMenuFromSlot(dk, slot, idx) {
  const arr = getMenuArray(dk, slot);
  arr.splice(idx, 1);
  saveMenuSlot(dk, slot, arr);
}

function replaceMenuInSlot(dk, slot, idx, menu) {
  const arr = getMenuArray(dk, slot);
  arr[idx] = menu;
  saveMenuSlot(dk, slot, arr);
}

function saveBahanItem(nama, value) {
  bahanData[nama] = value;
  const key = encodeBahanKey(nama);
  if (menuFirebaseReady && bahanRef) {
    bahanRef.child(key).set(value === undefined ? null : value);
  } else {
    localStorage.setItem('stok_bahan_v2', JSON.stringify(bahanData));
  }
}

function saveAllBahan(status) {
  const all = Object.values(DAFTAR_BAHAN).flat();
  all.forEach(n => { bahanData[n] = status; });
  if (menuFirebaseReady && bahanRef) {
    const updates = {};
    all.forEach(n => { updates[encodeBahanKey(n)] = status; });
    bahanRef.update(updates);
  } else {
    localStorage.setItem('stok_bahan_v2', JSON.stringify(bahanData));
    renderBahanGrid();
  }
}

function getMondayOf(offset) {
  const d = new Date();
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1 - day);
  d.setDate(d.getDate() + diff + offset * 7);
  d.setHours(0,0,0,0);
  return d;
}
function dateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function todayKey2() { return dateKey(new Date()); }
function getWeekDays(offset) {
  const mon = getMondayOf(offset);
  return Array.from({length:7}, (_,i) => {
    const d = new Date(mon); d.setDate(mon.getDate()+i); return d;
  });
}

function updateWeekLabel() {
  const days = getWeekDays(weekOffset);
  const bln  = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Ags','Sep','Okt','Nov','Des'];
  const f = `${days[0].getDate()} ${bln[days[0].getMonth()]}`;
  const l = `${days[6].getDate()} ${bln[days[6].getMonth()]} ${days[6].getFullYear()}`;
  const el = document.getElementById('week-label');
  if (el) el.textContent = weekOffset===0 ? `Minggu ini · ${f} – ${l}` : `${f} – ${l}`;
}

window.shiftWeek = function(dir) { weekOffset += dir; renderMenuGrid(); };
window.resetWeek = function()    { weekOffset  = 0;   renderMenuGrid(); };

function renderMenuGrid() {
  updateWeekLabel();
  const grid = document.getElementById('menu-grid');
  if (!grid) return;
  grid.innerHTML = '';
  const today = todayKey2();
  const dayNames = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];

  getWeekDays(weekOffset).forEach(d => {
    const dk   = dateKey(d);
    const idx  = d.getDay()===0 ? 6 : d.getDay()-1;
    const card = document.createElement('div');
    card.className = 'menu-day-card' + (dk===today ? ' today' : '');
    card.innerHTML = `
      <div class="menu-day-label">
        ${dayNames[idx]}
        <span class="menu-day-date">${d.getDate()}/${d.getMonth()+1}</span>
      </div>
      <div class="menu-slots">
        ${SLOTS.map(s => buildSlotHTML(dk, s)).join('')}
      </div>`;
    grid.appendChild(card);
  });
}

function buildSlotHTML(dk, slot) {
  const arr    = getMenuArray(dk, slot);
  const filled = arr.length > 0;
  const canAdd = arr.length < MAX_MENU_PER_SLOT;

  const menuItems = arr.map((m, i) => `
    <div class="slot-menu-item">
      <span class="slot-menu-text" onclick="openMenuModal('${dk}','${slot}',${i})">${escMH(m)}</span>
      <button class="slot-menu-remove" onclick="event.stopPropagation();removeMenuSlotItem('${dk}','${slot}',${i})" title="Hapus menu ini">✕</button>
    </div>`).join('');

  return `
    <div class="menu-slot ${filled ? 'filled' : ''}">
      <div class="slot-label ${slot}">${SLOT_LABEL[slot]}</div>
      ${filled ? `<div class="slot-menu-list">${menuItems}</div>` : ''}
      ${canAdd ? `<div class="slot-empty" onclick="openMenuModal('${dk}','${slot}',${arr.length})">+ ${filled ? 'tambah menu' : 'pilih menu'}</div>` : ''}
    </div>`;
}
function escMH(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

window.removeMenuSlotItem = function(dk, slot, idx) {
  removeMenuFromSlot(dk, slot, idx);
  renderMenuGrid();
};

window.openMenuModal = function(dk, slot, menuIndex) {
  activeSlot = { dk, slot, menuIndex: menuIndex ?? 0 };
  const bln  = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Ags','Sep','Okt','Nov','Des'];
  const d    = new Date(dk+'T00:00:00');
  const names= { sarapan:'Sarapan', siang:'Makan Siang', malam:'Makan Malam' };
  const arr  = getMenuArray(dk, slot);
  const menuNum = arr.length > 0 ? ` (Menu ${(menuIndex ?? arr.length) + 1})` : '';
  document.getElementById('modal-title').textContent = `${names[slot]}${menuNum} · ${d.getDate()} ${bln[d.getMonth()]}`;
  document.getElementById('modal-search').value = '';
  document.getElementById('menu-modal').classList.add('open');
  document.getElementById('modal-search').focus();
  renderModalList('');
};

window.closeMenuModal = function(e) {
  if (!e || e.target === document.getElementById('menu-modal')) {
    document.getElementById('menu-modal').classList.remove('open');
    activeSlot = null;
  }
};
window.filterMenuModal = function() { renderModalList(document.getElementById('modal-search').value); };

function renderModalList(q) {
  const arr     = activeSlot ? getMenuArray(activeSlot.dk, activeSlot.slot) : [];
  const curMenu = activeSlot && activeSlot.menuIndex < arr.length ? arr[activeSlot.menuIndex] : '';
  const filtered = DAFTAR_MENU.filter(m => m.toLowerCase().includes(q.toLowerCase()));
  document.getElementById('modal-list').innerHTML = filtered.map(m => {
    const isCur   = m === curMenu;
    const isOther = arr.includes(m) && !isCur;
    return `<div class="menu-option ${isCur?'selected':''} ${isOther?'already-picked':''}" onclick="selectMenu('${escMH(m)}')">${escMH(m)}${isOther?' ✓':''}</div>`;
  }).join('');
}

window.selectMenu = function(menu) {
  if (!activeSlot) return;
  const { dk, slot, menuIndex } = activeSlot;
  const arr = getMenuArray(dk, slot);
  if (menuIndex < arr.length) {
    replaceMenuInSlot(dk, slot, menuIndex, menu);
  } else {
    addMenuToSlot(dk, slot, menu);
  }
  renderMenuGrid();
  document.getElementById('menu-modal').classList.remove('open');
  activeSlot = null;
};

window.clearSlot = function() {
  if (!activeSlot) return;
  const { dk, slot, menuIndex } = activeSlot;
  const arr = getMenuArray(dk, slot);
  if (menuIndex < arr.length) {
    removeMenuFromSlot(dk, slot, menuIndex);
  } else {
    saveMenuSlot(dk, slot, []);
  }
  renderMenuGrid();
  document.getElementById('menu-modal').classList.remove('open');
  activeSlot = null;
};

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.getElementById('menu-modal')?.classList.remove('open');
    activeSlot = null;
  }
});

function renderBahanGrid() {
  const grid = document.getElementById('bahan-grid');
  if (!grid) return;
  grid.innerHTML = '';

  Object.entries(DAFTAR_BAHAN).forEach(([kat, items]) => {
    const grp = document.createElement('div');
    grp.className = 'bahan-group';
    grp.innerHTML = `<div class="bahan-group-label">${kat}</div><div class="bahan-items"></div>`;
    grid.appendChild(grp);

    const cont = grp.querySelector('.bahan-items');
    items.forEach(nama => {
      const val  = bahanData[nama];
      const cls  = val===true ? 'ada' : val===false ? 'habis' : '';
      const pill = document.createElement('div');
      pill.className = `bahan-pill ${cls}`;
      pill.innerHTML = `<span class="bahan-pill-dot"></span>${nama}`;
      pill.onclick   = () => toggleBahan(nama, pill);
      cont.appendChild(pill);
    });
  });
}

function toggleBahan(nama, el) {
  const cur = bahanData[nama];
  let next;
  if (cur===undefined||cur===null) { next=true;      el.className='bahan-pill ada';   }
  else if (cur===true)             { next=false;     el.className='bahan-pill habis'; }
  else                             { next=undefined; el.className='bahan-pill';       }
  bahanData[nama] = next;
  saveBahanItem(nama, next);
}

window.setAllBahan = function(status) { saveAllBahan(status); };

function initMenu() {
  if (menuFirebaseReady) {
    renderMenuGrid();
    renderBahanGrid();
  } else {
    initMenuLocal();
  }
}

/* ================================================
   MINDSET HARIAN — berganti tiap hari
   ================================================ */

const MINDSET_LIST = [
  {
    lama: "Rebahan dulu, nanti ngurusin keluarga kalau sudah tenang.",
    baru: "Keluarga dulu 40 menit, baru boleh rebahan.",
    icon: "❤️",
    tema: "Keluarga"
  },
  {
    lama: "Capek kerja, nanti saja bermain sama anak.",
    baru: "Anak butuh hadir, bukan sempurna. 10 menit penuh fokus lebih berharga dari 2 jam sambil pegang HP.",
    icon: "👦",
    tema: "Hadir"
  },
  {
    lama: "Tunggu penghasilan besar dulu, baru investasi.",
    baru: "Mulai kecil hari ini. Konsistensi kecil mengalahkan niat besar yang tidak dimulai.",
    icon: "💰",
    tema: "Finansial"
  },
  {
    lama: "Nanti saja belajar Inggris kalau ada waktu.",
    baru: "30 menit sehari sudah cukup. Waktu tidak datang — waktu dibuat.",
    icon: "🇬🇧",
    tema: "Belajar"
  },
  {
    lama: "Sholat nanti saja, masih banyak urusan.",
    baru: "Urusan tidak akan pernah habis. Sholat dulu, urusan mengikut.",
    icon: "🕌",
    tema: "Ibadah"
  },
  {
    lama: atob("YW1sYVM=").split("").reverse().join("")+" pasti mengerti kalau saya sibuk.",
    baru: "Date night bukan kemewahan — itu kebutuhan. Jumat malam adalah investasi pernikahan.",
    icon: "💑",
    tema: "Pernikahan"
  },
  {
    lama: "Olahraga bisa nanti, masih muda masih sehat.",
    baru: "Tubuh sehat adalah amanah. 20 menit pagi hari membangun energi seharian.",
    icon: "💪",
    tema: "Kesehatan"
  },
  {
    lama: "Toko bisa nomor satu dulu, keluarga menyusul.",
    baru: "Toko adalah alat, bukan tujuan. Tujuan adalah keluarga yang bahagia.",
    icon: "🛍️",
    tema: "Prioritas"
  },
  {
    lama: "Nanti kalau sudah tenang baru bersyukur.",
    baru: "Syukur bukan kondisi — syukur adalah pilihan. Mulai dari hal terkecil hari ini.",
    icon: "🌿",
    tema: "Syukur"
  },
  {
    lama: "Susah bangun malam, mending tidur terus.",
    baru: "Tahajud adalah percakapan paling sepi tapi paling didengar. Bangun 5 menit dulu.",
    icon: "🌙",
    tema: "Tahajud"
  },
  {
    lama: "Stres kerja, wajar kalau kurang sabar sama anak.",
    baru: "Anak menyerap energi yang kita bawa pulang. Ambil napas sebelum masuk pintu rumah.",
    icon: "🏠",
    tema: "Sabar"
  },
  {
    lama: "Nanti saja tilawah, sekarang masih banyak kerjaan.",
    baru: "Al-Qur'an adalah penawar, bukan penambah beban. 10 ayat setelah Subuh sudah cukup.",
    icon: "📖",
    tema: "Al-Qur'an"
  },
  {
    lama: "Dana darurat bisa nanti, kebutuhan sekarang lebih mendesak.",
    baru: "Dana darurat adalah ketenangan pikiran. Sisihkan sebelum dipakai, bukan dari sisa.",
    icon: "🛡️",
    tema: "Dana Darurat"
  },
  {
    lama: "Nanti kalau anak sudah besar baru diajarin agama.",
    baru: "Anak belajar dari apa yang dilihat setiap hari. Jadilah guru terbaik di rumah sendiri.",
    icon: "🌱",
    tema: "Mendidik"
  },
  {
    lama: "Saya kurang bakat berbahasa Inggris.",
    baru: "Bakat adalah mitos. Konsistensi 30 menit sehari lebih kuat dari bakat apapun.",
    icon: "⭐",
    tema: "Percaya Diri"
  },
  {
    lama: atob("ZXJvdHNuYWlyZWxpdHJB").split("").reverse().join("")+" bisa dikerjakan sendiri semua.",
    baru: "Delegasi bukan kelemahan — itu kecerdasan. Fokus pada yang hanya bisa kamu lakukan.",
    icon: "🎯",
    tema: "Delegasi"
  },
  {
    lama: "Kalau sudah kaya baru bisa sedekah banyak.",
    baru: "Sedekah bukan dari lebihnya harta, tapi dari keikhlasan hati. Mulai dari yang ada.",
    icon: "🤲",
    tema: "Sedekah"
  },
  {
    lama: "Liburan keluarga butuh biaya besar.",
    baru: "Alun-alun "+atob("aXJpZGVL").split("").reverse().join("")+" bersama keluarga lebih berharga dari resort tanpa hadir penuh.",
    icon: "🌳",
    tema: "Family Trip"
  },
  {
    lama: "Nanti saja evaluasi diri, masih sibuk.",
    baru: "Tanpa evaluasi, kerja keras hanya mengulang kesalahan. 10 menit malam ini sudah cukup.",
    icon: "🔍",
    tema: "Evaluasi"
  },
  {
    lama: "HP harus selalu dipegang, takut ketinggalan info.",
    baru: "Yang paling penting ada di depan mata — bukan di layar. HP bisa tunggu, momen tidak.",
    icon: "📵",
    tema: "Digital Detox"
  },
  {
    lama: "Keluarga cukup menunggu waktu luang.",
    baru: "Rumah yang hangat dibangun dari hal kecil: sapaan pagi, makan bersama, dan telinga yang mau mendengar.",
    icon: "❤️",
    tema: "Keluarga"
  },
  {
    lama: "Yang penting anak tercukupi kebutuhannya.",
    baru: "Pelukan sebelum tidur sering lebih diingat anak daripada hadiah apa pun.",
    icon: "👦",
    tema: "Hadir"
  },
  {
    lama: "Uang habis karena memang kurang.",
    baru: "Catat dulu ke mana uang pergi. Mengatur sering lebih menenangkan daripada sekadar menambah penghasilan.",
    icon: "💰",
    tema: "Finansial"
  },
  {
    lama: "Belajar harus punya waktu panjang.",
    baru: "Belajar tidak harus lama. Satu halaman hari ini, tiga puluh halaman bulan depan.",
    icon: "🇬🇧",
    tema: "Belajar"
  },
  {
    lama: "Ibadah urusan masing-masing.",
    baru: "Ibadah yang dijaga bersama membuat rumah lebih tenang. Ajak dengan teladan, bukan hanya perintah.",
    icon: "🕌",
    tema: "Ibadah"
  },
  {
    lama: "Rumah tangga yang baik itu tanpa perselisihan.",
    baru: "Pernikahan bertahan bukan karena tidak pernah berselisih, tetapi karena mau kembali berbaikan.",
    icon: "💑",
    tema: "Pernikahan"
  },
  {
    lama: "Sehat itu urusan nanti kalau sudah sakit.",
    baru: "Jalan kaki sore bersama pasangan menyehatkan badan sekaligus hubungan.",
    icon: "💪",
    tema: "Kesehatan"
  },
  {
    lama: "Pekerjaan selesai dulu, orang rumah bisa menunggu.",
    baru: "Pekerjaan boleh menumpuk, tetapi jangan biarkan orang tersayang selalu menunggu giliran.",
    icon: "🛍️",
    tema: "Prioritas"
  },
  {
    lama: "Syukur nanti kalau semua sudah sesuai harapan.",
    baru: "Sebelum tidur, sebut tiga hal baik hari ini. Hati yang bersyukur lebih mudah beristirahat.",
    icon: "🌿",
    tema: "Syukur"
  },
  {
    lama: "Doa bisa kapan saja, tidak perlu malam-malam.",
    baru: "Sepertiga malam adalah waktu paling sepi untuk menitipkan keluarga kepada-Nya.",
    icon: "🌙",
    tema: "Tahajud"
  },
  {
    lama: "Wajar marah kalau sedang capek.",
    baru: "Sabar bukan diam menahan marah, tetapi memilih kata terbaik saat sedang lelah.",
    icon: "🏠",
    tema: "Sabar"
  },
  {
    lama: "Tilawah menunggu hati sedang tenang.",
    baru: "Satu halaman Al-Qur'an yang dibaca bersama keluarga menjadi cahaya kecil di rumah.",
    icon: "📖",
    tema: "Al-Qur'an"
  },
  {
    lama: "Musibah tidak akan datang ke kita.",
    baru: "Dana darurat membuat badai kecil tidak berubah menjadi pertengkaran besar.",
    icon: "🛡️",
    tema: "Dana Darurat"
  },
  {
    lama: "Anak cukup dinasihati dengan kata-kata.",
    baru: "Anak lebih cepat meniru daripada menurut. Contohkan dulu, baru nasihati.",
    icon: "🌱",
    tema: "Mendidik"
  },
  {
    lama: "Tunggu siap dulu baru mulai.",
    baru: "Mulai tanpa merasa siap. Percaya diri tumbuh setelah langkah pertama, bukan sebelumnya.",
    icon: "⭐",
    tema: "Percaya Diri"
  },
  {
    lama: "Lebih cepat kalau dikerjakan sendiri.",
    baru: "Meminta bantuan bukan tanda lemah. Pekerjaan rumah yang dikerjakan bersama terasa lebih ringan.",
    icon: "🎯",
    tema: "Delegasi"
  },
  {
    lama: "Sedekah menunggu rezeki berlebih.",
    baru: "Sedekah kecil yang rutin lebih menenangkan daripada niat besar yang terus ditunda.",
    icon: "🤲",
    tema: "Sedekah"
  },
  {
    lama: "Liburan harus jauh dan mahal.",
    baru: "Liburan terbaik bukan yang paling jauh, tetapi yang membuat semua pulang dengan tertawa.",
    icon: "🌳",
    tema: "Family Trip"
  },
  {
    lama: "Evaluasi hanya soal mencari kesalahan.",
    baru: "Tiap malam tanya diri sendiri: apa yang sudah baik hari ini, dan apa yang bisa lebih lembut besok?",
    icon: "🔍",
    tema: "Evaluasi"
  },
  {
    lama: "Makan malam sambil menggulir layar tidak masalah.",
    baru: "Satu jam makan malam tanpa layar mengembalikan percakapan yang hilang.",
    icon: "📵",
    tema: "Digital Detox"
  },
];

// Setiap 3 hari: nasihat evaluasi diri yang halus (dibaca bersama, tidak menyebut siapa pun).
const EVALUASI_LIST = [
  {
    lama: "Merasa benar pasti membuat rumah tenang.",
    baru: "Merasa benar belum tentu membuat rumah tenang. Yang paling dewasa sering kali yang lebih dulu melunak.",
    icon: "🕊️",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Harus menang supaya tidak diremehkan.",
    baru: "Menang debat bisa membuat kalah di rumah. Pilih hubungan, bukan kemenangan.",
    icon: "🤝",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Balas saja langsung, biar dia tahu rasanya.",
    baru: "Sebelum membalas, tarik napas tiga kali. Nada suara sering lebih terdengar daripada isi kalimat.",
    icon: "💬",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Yang minta maaf duluan berarti kalah.",
    baru: "Minta maaf lebih dulu bukan tanda kalah. Itu tanda kita lebih menghargai hubungan daripada gengsi.",
    icon: "🕊️",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Semua hal harus dikomentari.",
    baru: "Tidak setiap hal perlu dikomentari. Sebagian cukup didengarkan dengan tenang.",
    icon: "🌙",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Sudah jelas maksudnya, tidak perlu ditanya.",
    baru: "Tanya dulu, simpulkan kemudian. Banyak pertengkaran lahir dari prasangka yang belum dicek.",
    icon: "💬",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Hal kecil tidak perlu diapresiasi.",
    baru: "Ucapkan terima kasih untuk hal kecil. Hati yang merasa dihargai lebih mudah diajak bicara.",
    icon: "🤝",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Kesalahan lama perlu terus diingatkan.",
    baru: "Mengungkit kesalahan lama hanya membuka luka yang sudah mengering. Selesaikan masalah hari ini saja.",
    icon: "🕊️",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Saya harus didengar dulu.",
    baru: "Ego ingin didengar lebih dulu, hati ingin saling memahami. Malam ini, dengarkan dulu sebelum berbicara.",
    icon: "🌙",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Kalau caranya salah, niatnya tidak dihitung.",
    baru: "Niat baik kadang tersampaikan dengan cara yang kurang pas. Hargai niatnya, bantu perbaiki caranya dengan lembut.",
    icon: "🤝",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Mengalah berarti merendahkan diri.",
    baru: "Rendah hati bukan selalu mengalah, melainkan berani bertanya: apa bagianku dalam masalah ini?",
    icon: "🕊️",
    tema: "Evaluasi Diri"
  },
  {
    lama: "Yang salah itu pihak lain.",
    baru: "Siapa pun yang lebih tenang hari ini, dialah yang menenangkan rumah.",
    icon: "💬",
    tema: "Evaluasi Diri"
  },
];

function renderMindset() {
  const el = document.getElementById('mindset-card');
  if (!el) return;
  // Satu quote per hari: berganti otomatis tiap tengah malam, sama untuk semua perangkat.
  // Hari ke-3, ke-6, dst (hari kelipatan 3) menampilkan quote evaluasi diri; hari lain memutar 40 quote biasa.
  const d = new Date();
  const dayIndex = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const q = dayIndex % 3 === 0
    ? EVALUASI_LIST[(dayIndex / 3) % EVALUASI_LIST.length]
    : MINDSET_LIST[(dayIndex - Math.floor(dayIndex / 3) - 1) % MINDSET_LIST.length];
  el.innerHTML = `
    <section class="quote-card" aria-label="Quote hari ini">
      <div class="quote-top"><span class="quote-ico">${q.icon}</span><span class="quote-label">Quote Hari Ini</span><span class="quote-tema">${q.tema}</span></div>
      <blockquote class="quote-text">“${q.baru}”</blockquote>
      <div class="quote-old">Bukan lagi: <em>${q.lama}</em></div>
    </section>`;
}

/* ════════════════════════════════════════════════
   FINANSIAL v2 — Tab switcher
   ════════════════════════════════════════════════ */
window.switchFinTab = function(tab, btn) {
  // Deactivate all tabs and panels
  document.querySelectorAll('.fin-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.fin-panel').forEach(p => p.classList.remove('active'));
  // Activate selected
  if (btn) btn.classList.add('active');
  const panel = document.getElementById('fin-panel-' + tab);
  if (panel) panel.classList.add('active');
  const fm = document.getElementById('fin-main');
  if (fm) fm.classList.toggle('fin-mode-keu', tab === 'dompet' || tab === 'riwayat' || tab === 'anggaran' || tab === 'tabungan');
};

/* ================================================
   FINANSIAL — Checklist Alokasi Dana (Firebase sync)
   Path: fin_alloc/YYYY-MM/{s1,s2,...,i1,i2,...}
   Key per bulan — otomatis kosong bulan depan
   ================================================ */

// Metadata: prefix → jumlah kategori
const FIN_CATS = { s: 8, i: 7 };

let finAllocRef  = null;
let finAllocData = {};

function getFinMonthKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
}

function initFinAllocFirebase() {
  try {
    finAllocRef = db.ref('fin_alloc/' + getFinMonthKey());
    // Real-time listener — update semua device seketika
    finAllocRef.on('value', snap => {
      finAllocData = snap.val() || {};
      renderFinAlloc();
    }, err => {
      console.warn('FinAlloc Firebase error:', err);
      loadFinAllocLocal();
    });
  } catch(e) {
    console.warn('initFinAllocFirebase error:', e);
    loadFinAllocLocal();
  }
}

function loadFinAllocLocal() {
  try {
    finAllocData = JSON.parse(localStorage.getItem('fin_alloc_' + getFinMonthKey()) || '{}');
  } catch { finAllocData = {}; }
  renderFinAlloc();
}

function renderFinAlloc() {
  Object.entries(FIN_CATS).forEach(([prefix, total]) => {
    let done = 0;

    for (let i = 1; i <= total; i++) {
      const key     = prefix + i;
      const checked = !!finAllocData[key];
      if (checked) done++;

      // Update tombol
      const btn = document.getElementById('finchk-' + key);
      if (btn) {
        btn.classList.toggle('done', checked);
        const icon = btn.querySelector('.fin-chk-icon');
        if (icon) icon.textContent = checked ? '✓' : '○';
      }

      // Update row background
      const row = document.getElementById('finrow-' + key);
      if (row) row.classList.toggle('alloc-done', checked);
    }

    // Update progress bar & label
    const bar   = document.getElementById('fin-bar-' + prefix);
    const label = document.getElementById('fin-label-' + prefix);
    const pct   = Math.round(done / total * 100);

    if (bar) bar.style.width = pct + '%';
    if (label) {
      if (done === total) {
        label.textContent = '✅ Semua ' + total + ' kategori selesai!';
        label.style.color = '#16a34a';
      } else {
        label.textContent = done + ' / ' + total + ' dialokasikan';
        label.style.color = '';
      }
    }
  });
}

window.toggleFinChk = function(key) {
  const newVal     = !finAllocData[key];
  finAllocData[key] = newVal;

  if (finAllocRef) {
    finAllocRef.child(key).set(newVal);
    // renderFinAlloc akan dipanggil otomatis oleh listener
  } else {
    try { localStorage.setItem('fin_alloc_' + getFinMonthKey(), JSON.stringify(finAllocData)); } catch {}
    renderFinAlloc();
  }
};

window.resetFinChk = function(prefix) {
  const who   = prefix === 's' ? 'Suami' : 'Istri';
  const total = FIN_CATS[prefix];
  if (!confirm('Reset checklist alokasi ' + who + ' bulan ini?')) return;

  for (let i = 1; i <= total; i++) delete finAllocData[prefix + i];

  if (finAllocRef) {
    const updates = {};
    for (let i = 1; i <= total; i++) updates[prefix + i] = null;
    finAllocRef.update(updates);
  } else {
    try { localStorage.setItem('fin_alloc_' + getFinMonthKey(), JSON.stringify(finAllocData)); } catch {}
    renderFinAlloc();
  }
};

/* ===== Tips & Trik ===== */
window.openTip = function(id) {
  ['sampah','cuci','mesin','bersih','hemat'].forEach(function(k){ var e=document.getElementById('tp-'+k); if(e) e.hidden = (k !== id); });
  var hub = document.getElementById('tp-hub'); if (hub) hub.hidden = !!id;
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
(function(){
  var TIPS = [
    'Tulang jangan ke wastafel. Taruh di wadah organik.',
    'Kerok sisa nasi dulu sebelum mencuci piring.',
    'Bilas kemasan sebelum masuk wadah anorganik.',
    'Minyak jelantah ditampung di botol, bukan dibuang ke saluran.',
    'Baterai dan lampu bekas masuk wadah B3 terpisah.',
    'Kosongkan wadah organik dapur tiap sore.',
    'Pasang saringan di wastafel, buang isinya tiap selesai.',
    'Mesin cuci dipakai sebelum jam 5 sore. Isi secukupnya.',
    'Tata baju di pengering agar tidak membentur dinding tabung.',
    'Rendaman dan baju di pengering jangan dibiarkan semalaman.',
    'Baju yang kena najis dibersihkan dulu, jangan langsung dicampur di mesin cuci.',
    'Sampah diangkut ke TPS Senin, Rabu, Jumat pukul 06.00.',
    'Bulanan: bersihkan sarang laba-laba dan kamar mandi.',
    'Isi tandon air dan mandi cukup 5 menit. Lebih dari itu hanya menghabiskan listrik.'
  ];
  document.addEventListener('DOMContentLoaded', function(){
    var el = document.getElementById('tp-today-text');
    if (el) el.textContent = TIPS[Math.floor(Date.now() / 86400000) % TIPS.length];
  });
})();


/* ========================
   AGENDA KELUARGA — kalender + ringkasan mendatang
   (terpisah dari To-Do: agenda = kejadian terjadwal, bukan tugas yang dicentang)
   ======================== */
const AGENDA_KEY = 'agenda_keluarga';
let agendas = [];
let agendaRef = null;
let agView = new Date(); agView.setDate(1);
let agSel = todayStr();
const AG_WHO = { bersama: 'Bersama', suami: 'Suami', istri: 'Istri' };

function agLoadLocal() {
  try { const r = localStorage.getItem(AGENDA_KEY); agendas = r ? JSON.parse(r) : []; } catch (e) { agendas = []; }
}
function agSaveLocal() { try { localStorage.setItem(AGENDA_KEY, JSON.stringify(agendas)); } catch (e) {} }

function initAgendaFirebase() {
  try {
    agendaRef = db.ref('agenda');
    agendaRef.on('value', snap => {
      const raw = snap.val();
      agendas = raw ? Object.entries(raw).map(([fbKey, v]) => ({ ...v, fbKey })) : [];
      renderAgenda();
    }, () => { agendaRef = null; agLoadLocal(); renderAgenda(); });
  } catch (e) { agendaRef = null; }
}

function agSorted(list) {
  return [...list].sort((a, b) => (a.date + (a.time || '99:99')).localeCompare(b.date + (b.time || '99:99')));
}
function agDateLabel(ds, full) {
  const [y, m, d] = ds.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', full ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
}
function agRelative(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  const [ty, tm, td] = todayStr().split('-').map(Number);
  const diff = Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Besok';
  return diff + ' hari lagi';
}

window.agMonth = function (n) {
  agView = new Date(agView.getFullYear(), agView.getMonth() + n, 1);
  renderAgenda();
};
window.agPick = function (ds) { agSel = ds; renderAgenda(); };

window.agAdd = function (e) {
  e.preventDefault();
  const title = document.getElementById('ag-title');
  const text = title.value.trim();
  if (!text) { title.focus(); return; }
  const item = {
    id: Date.now(), title: text, date: agSel,
    time: document.getElementById('ag-time').value || '',
    who: document.getElementById('ag-who').value || 'bersama',
    createdAt: Date.now()
  };
  if (agendaRef) { agendaRef.push(item); }
  else { agendas.push(item); agSaveLocal(); renderAgenda(); }
  title.value = ''; document.getElementById('ag-time').value = '';
  title.focus();
};

window.agDel = function (id) {
  const it = agendas.find(a => a.id === id);
  if (!it) return;
  if (agendaRef && it.fbKey) { agendaRef.child(it.fbKey).remove(); }
  else { agendas = agendas.filter(a => a.id !== id); agSaveLocal(); renderAgenda(); }
};

function agItemHtml(a, withDate) {
  return `<div class="ag-item ag-${escHtml(a.who || 'bersama')}">
    <button type="button" class="ag-itembody" onclick="agPick('${escHtml(a.date)}')">
      <span class="ag-itemtitle">${escHtml(a.title)}</span>
      <span class="ag-meta">${withDate ? escHtml(agDateLabel(a.date)) + ' · ' : ''}${a.time ? escHtml(a.time) + ' · ' : ''}${escHtml(AG_WHO[a.who] || 'Bersama')}</span>
    </button>
    ${withDate ? `<span class="ag-rel">${escHtml(agRelative(a.date))}</span>` : `<button type="button" class="ag-del" onclick="agDel(${Number(a.id)})" aria-label="Hapus agenda ${escHtml(a.title)}">✕</button>`}
  </div>`;
}

function agDiff(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  const [ty, tm, td] = todayStr().split('-').map(Number);
  return Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000);
}

window.agOpen = function (ds) {
  agSel = ds;
  const [y, m] = ds.split('-').map(Number);
  agView = new Date(y, m - 1, 1);
  showView('bersama');
  renderAgenda();
  const c = document.getElementById('agenda-card');
  if (c) c.scrollIntoView({ block: 'start' });
};

function renderAgendaRemind() {
  const box = document.getElementById('agenda-remind');
  if (!box) return;
  const today = todayStr();
  const up = agSorted(agendas.filter(a => a.date >= today));
  if (!up.length) {
    box.innerHTML = `<button type="button" class="ag-rcard" onclick="agOpen('${today}')"><div class="ag-rtop"><div class="ag-rico" aria-hidden="true">📆</div><div class="ag-rtxt"><div class="ag-rlabel">AGENDA TERDEKAT</div><div class="ag-rtitle">Belum ada agenda</div><div class="ag-rmeta">Ketuk untuk menambah di tab Bersama</div></div></div></button>`;
    return;
  }
  const first = up[0];
  const dd = agDiff(first.date);
  const near = dd <= 1;
  const more = up.slice(1, 3);
  const meta = agDateLabel(first.date) + (first.time ? ' · ' + first.time : '') + ' · ' + (AG_WHO[first.who] || 'Bersama');
  box.innerHTML = `<button type="button" class="ag-rcard${near ? ' soon' : ''}" onclick="agOpen('${escHtml(first.date)}')" aria-label="Agenda terdekat: ${escHtml(first.title)}, ${escHtml(agRelative(first.date))}">
    <div class="ag-rtop">
      <div class="ag-rico" aria-hidden="true">${near ? '🔔' : '📆'}</div>
      <div class="ag-rtxt"><div class="ag-rlabel">AGENDA TERDEKAT</div><div class="ag-rtitle">${escHtml(first.title)}</div><div class="ag-rmeta">${escHtml(meta)}</div></div>
      <div class="ag-rbadge">${escHtml(agRelative(first.date))}</div>
    </div>
    ${more.length ? '<div class="ag-rmore">' + more.map(a => `<div class="ag-rline"><span>${escHtml(a.title)}</span><span>${escHtml(agRelative(a.date))}</span></div>`).join('') + '</div>' : ''}
  </button>`;
}

function renderAgenda() {
  renderAgendaRemind();
  const grid = document.getElementById('ag-grid');
  if (!grid) return;
  const y = agView.getFullYear(), m = agView.getMonth();
  document.getElementById('ag-month').textContent = agView.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const first = (new Date(y, m, 1).getDay() + 6) % 7;      // Senin = 0
  const days = new Date(y, m + 1, 0).getDate();
  const today = todayStr();
  const byDate = {};
  agendas.forEach(a => { (byDate[a.date] = byDate[a.date] || []).push(a); });
  let html = '';
  for (let i = 0; i < first; i++) html += '<span class="ag-cell ag-empty"></span>';
  for (let d = 1; d <= days; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const n = (byDate[ds] || []).length;
    const cls = 'ag-cell' + (ds === today ? ' is-today' : '') + (ds === agSel ? ' is-sel' : '') + (n ? ' has' : '');
    html += `<button type="button" class="${cls}" onclick="agPick('${ds}')" aria-label="${escHtml(agDateLabel(ds, true))}${n ? ', ' + n + ' agenda' : ''}"><span>${d}</span>${n ? '<i></i>' : ''}</button>`;
  }
  grid.innerHTML = html;

  document.getElementById('ag-daytitle').textContent = agDateLabel(agSel, true) + (agSel === today ? ' · Hari ini' : '');
  const dayItems = agSorted(byDate[agSel] || []);
  document.getElementById('ag-daylist').innerHTML = dayItems.length
    ? dayItems.map(a => agItemHtml(a, false)).join('')
    : '<div class="ag-none">Belum ada agenda di tanggal ini.</div>';

  const soon = agSorted(agendas.filter(a => a.date >= today)).slice(0, 5);
  document.getElementById('ag-soonlist').innerHTML = soon.length
    ? soon.map(a => agItemHtml(a, true)).join('')
    : '<div class="ag-none">Belum ada agenda mendatang. Pilih tanggal di kalender lalu tambah.</div>';
}

agLoadLocal();
renderAgenda();


/* ========================
   Petunjuk ringkas: ikon ? / catatan -> popup kecil (hemat ruang)
   ======================== */
(function () {
  let pop = null, anchor = null, openedAt = 0;
  function close() { if (pop) { pop.remove(); pop = null; } if (anchor) { anchor.setAttribute('aria-expanded', 'false'); anchor = null; } }
  function open(btn) {
    close();
    pop = document.createElement('div');
    pop.className = 'hint-pop'; pop.setAttribute('role', 'tooltip');
    pop.textContent = btn.getAttribute('data-hint') || '';
    document.body.appendChild(pop);
    anchor = btn; openedAt = Date.now(); btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 12);
    let top = r.bottom + 8;
    if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 8);
    pop.style.left = (left + window.scrollX) + 'px';
    pop.style.top = (top + window.scrollY) + 'px';
  }
  document.addEventListener('click', function (e) {
    const b = e.target.closest('.hint, .hint-chip');
    if (b) { e.preventDefault(); e.stopPropagation(); (anchor === b) ? close() : open(b); return; }
    close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('scroll', function () { if (Date.now() - openedAt > 400) close(); }, { passive: true });
  window.addEventListener('resize', close);

  // Catatan panjang di bawah jadwal -> satu tombol kecil "Catatan"
  function compactNotes() {
    document.querySelectorAll('.note:not([data-compact])').forEach(function (n) {
      if (n.closest('#todo-panel')) return;
      n.setAttribute('data-compact', '1');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'hint-chip';
      b.setAttribute('data-hint', n.textContent.trim()); b.setAttribute('aria-expanded', 'false');
      b.innerHTML = '<span aria-hidden="true">ⓘ</span> Catatan';
      n.parentNode.insertBefore(b, n);
      n.hidden = true;
    });
  }
  compactNotes();
})();


/* ========================
   RUMARA — pasang di HP (PWA)
   ======================== */
(function () {
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  const bar = document.getElementById('install-bar');
  if (!bar) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  let dismissed = false;
  try { dismissed = localStorage.getItem('rumara_install_x') === '1'; } catch (e) {}
  if (standalone || dismissed) return;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const go = document.getElementById('install-go');
  const sub = document.getElementById('install-sub');
  let deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; bar.hidden = false; });
  window.addEventListener('appinstalled', function () { bar.hidden = true; });
  if (isIOS) {
    bar.hidden = false;
    sub.textContent = 'Lewat tombol Bagikan';
    go.textContent = 'Caranya';
    go.setAttribute('data-hint', 'Buka di Safari. Ketuk tombol Bagikan (kotak dengan panah ke atas), lalu pilih "Tambah ke Layar Utama" dan ketuk Tambah.');
    go.classList.add('hint-chip');
  } else {
    go.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.finally(function () { deferred = null; bar.hidden = true; });
    });
  }
  document.getElementById('install-x').addEventListener('click', function () {
    bar.hidden = true;
    try { localStorage.setItem('rumara_install_x', '1'); } catch (e) {}
  });
})();

/* ========================
   RUMARA — pengingat (Web Push)
   Langganan disimpan di Firebase 'push_subs'; pengiriman oleh GitHub Actions (scripts/send-push.mjs)
   ======================== */
(function () {
  const VAPID_PUBLIC = 'BEF3ASpSO1Zpyg8ZhF4Nk2IyYjjF0zQKbCtdQ2e4wHs339iI_kCPmiHDc8787KS7cfJET9s7AVHv8L9GToKzOrQ';
  const bar = document.getElementById('push-bar');
  if (!bar) return;
  if (!window.isSecureContext) return;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  const go = document.getElementById('push-go');
  const sel = document.getElementById('push-who');
  const x = document.getElementById('push-x');
  const sub = bar.querySelector('.install-txt b');
  let dismissed = false;
  try { dismissed = localStorage.getItem('rumara_push_x') === '1'; } catch (e) {}

  function u8(b64) {
    const pad = '='.repeat((4 - b64.length % 4) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
  }
  async function idOf(endpoint) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
    return Array.from(new Uint8Array(buf)).slice(0, 10).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function waitDb(cb, tries) {
    if (typeof db !== 'undefined' && db) return cb(db);
    if ((tries || 0) > 40) return cb(null);
    setTimeout(function () { waitDb(cb, (tries || 0) + 1); }, 250);
  }
  function save(subscription, who) {
    return new Promise(function (resolve) {
      waitDb(function (d) {
        if (!d) return resolve(false);
        idOf(subscription.endpoint).then(function (id) {
          d.ref('push_subs/' + id).set({ sub: subscription.toJSON(), who: who, ts: Date.now() })
            .then(function () { resolve(true); }, function () { resolve(false); });
        });
      });
    });
  }
  function done(msg) {
    sub.textContent = msg;
    sel.parentNode.style.display = 'none';
    go.hidden = true;
    setTimeout(function () { bar.hidden = true; }, 3500);
  }

  navigator.serviceWorker.ready.then(function (reg) {
    reg.pushManager.getSubscription().then(function (existing) {
      if (existing) {
        // sudah aktif: pastikan tersimpan, lalu sembunyikan ajakan
        try { var w = localStorage.getItem('rumara_push_who'); if (w) save(existing, w); } catch (e) {}
        return;
      }
      if (dismissed || Notification.permission === 'denied') return;
      try { var last = localStorage.getItem('rumara_push_who'); if (last) sel.value = last; else if (window.currentRole === 'istri') sel.value = 'istri'; } catch (e) {}
      bar.hidden = false;
    });
    go.addEventListener('click', function () {
      go.disabled = true;
      Notification.requestPermission().then(function (perm) {
        if (perm !== 'granted') { go.disabled = false; done('Izin notifikasi ditolak'); return null; }
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(VAPID_PUBLIC) });
      }).then(function (subscription) {
        if (!subscription) return;
        try { localStorage.setItem('rumara_push_who', sel.value); } catch (e) {}
        return save(subscription, sel.value).then(function (ok) {
          done(ok ? 'Pengingat aktif ✓' : 'Gagal menyimpan, coba lagi nanti');
        });
      }).catch(function () { go.disabled = false; done('Gagal mengaktifkan pengingat'); });
    });
  });
  x.addEventListener('click', function () {
    bar.hidden = true;
    try { localStorage.setItem('rumara_push_x', '1'); } catch (e) {}
  });
})();


/* ================================================================
   KEUANGAN — dompet, pemasukan / pengeluaran / transfer, saldo, riwayat
   Firebase: keuangan/wallets/{id} dan keuangan/tx/{id} (cadangan: localStorage)
   Saldo dihitung dari saldo awal + semua transaksi, jadi selalu konsisten.
   Transfer = satu catatan yang menghubungkan dua dompet.
   ================================================================ */
(function () {
  var LS_KEY = 'rumara_keu_v1';
  var K = { wallets: {}, tx: {} };
  var refW = null, refT = null;
  var BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  var HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
  var KAT_KELUAR = [['Makan','🍽️'],['Belanja','🛒'],['Transport','🚗'],['Tagihan','🧾'],['Kesehatan','💊'],['Pendidikan','🎓'],['Hiburan','🎮'],['Sedekah','🤲'],['Lainnya','📦']];
  var KAT_MASUK = [['Gaji','💼'],['Usaha','🏪'],['Hadiah','🎁'],['Lainnya','📥']];
  var IKON = ['💵','🏦','📱','👛','💳','🏠','🎯','🐷','📈','🪙'];
  var WARNA = ['#6A795D','#1f4f9a','#8a5a00','#9a2f1f','#6b3fa0','#0f766e'];
  var PEMILIK = { bersama: 'Bersama', suami: 'Suami', istri: 'Istri' };
  var st = { month: mkey(new Date()), fw: '', fj: '', q: '', form: null };

  function pad(n) { return String(n).padStart(2, '0'); }
  function mkey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function shiftMonth(key, delta) { var p = key.split('-'); return mkey(new Date(+p[0], +p[1] - 1 + delta, 1)); }
  function monthLabel(key) { var p = key.split('-'); return BULAN[+p[1] - 1] + ' ' + p[0]; }
  function rp(n) { n = Math.round(n || 0); return (n < 0 ? '−' : '') + 'Rp ' + Math.abs(n).toLocaleString('id-ID'); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function num(v) { return parseInt(String(v || '').replace(/\D/g, ''), 10) || 0; }
  function fmtInput(v) { var n = num(v); return n ? n.toLocaleString('id-ID') : ''; }
  function $(id) { return document.getElementById(id); }

  /* ---------- penyimpanan ----------
     Dua ruang: "bersama" (keuangan/…) dan "pribadi" (pribadi/<uid>/keuangan/…).
     Dompet dan transaksi tinggal di ruang tempat ia dibuat. */
  var R = { wb: {}, tb: {}, wp: {}, tp: {} };   // data mentah per sumber
  var WHERE = {};                                 // id -> 'b' | 'p'
  var refs = null;
  function merge() {
    K = { wallets: {}, tx: {} }; WHERE = {};
    [['wb', 'wallets', 'b'], ['wp', 'wallets', 'p'], ['tb', 'tx', 'b'], ['tp', 'tx', 'p']].forEach(function (m) {
      var src = R[m[0]] || {};
      Object.keys(src).forEach(function (id) { K[m[1]][id] = src[id]; WHERE[id] = m[2]; });
    });
    renderAll();
  }
  function saveLocal() { try { localStorage.setItem(LS_KEY, JSON.stringify({ R: R })); } catch (e) {} }
  function loadLocal() {
    refs = null;
    try { var r = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (r && r.R) R = { wb: r.R.wb || {}, tb: r.R.tb || {}, wp: r.R.wp || {}, tp: r.R.tp || {} }; } catch (e) {}
    merge();
  }
  function srcKey(kind, sp) { return (kind === 'w' ? 'w' : 't') + sp; }
  function put(kind, id, obj, sp) {
    sp = sp || WHERE[id] || 'b';
    var k = srcKey(kind, sp);
    R[k][id] = obj;
    if (refs) { refs[k].child(id).set(obj).catch(function () { toast('Gagal menyimpan ke server'); }); } else { saveLocal(); }
    merge();
  }
  function del(kind, id) {
    var sp = WHERE[id]; if (!sp) return;
    var k = srcKey(kind, sp);
    delete R[k][id];
    if (refs) { refs[k].child(id).remove(); } else { saveLocal(); }
    merge();
  }
  window.initKeuangan = function () {
    if (!document.body.classList.contains('app-unlocked')) {   // tunggu sampai PIN dimasukkan (peran diketahui)
      document.addEventListener('rumara-unlocked', function once() { document.removeEventListener('rumara-unlocked', once); window.initKeuangan(); });
      return;
    }
    try {
      var uid = window.currentUid || ('peran_' + (window.currentRole || 'suami'));
      refs = {
        wb: db.ref('keuangan/wallets'), tb: db.ref('keuangan/tx'),
        wp: db.ref('pribadi/' + uid + '/keuangan/wallets'), tp: db.ref('pribadi/' + uid + '/keuangan/tx')
      };
      Object.keys(refs).forEach(function (k) {
        refs[k].on('value', function (sn) { R[k] = sn.val() || {}; merge(); }, function () {
          // tanpa izin (mis. akun anak): ruang itu dikosongkan, tidak jatuh ke mode lokal
          R[k] = {}; merge();
        });
      });
    } catch (e) { loadLocal(); }
  };
  window.initKeuanganLocal = loadLocal;

  /* ---------- hitung ---------- */
  function walletsList() {
    return Object.keys(K.wallets).map(function (id) { var w = K.wallets[id]; w.id = id; return w; })
      .sort(function (a, b) { return (a.urut || 0) - (b.urut || 0); });
  }
  function wname(id, t) { var w = K.wallets[id]; if (!w) return (t && (t.lintas || t.mirror)) ? '🔒 Dompet pribadi' : 'Dompet dihapus'; return (w.ikon || '') + ' ' + w.nama; }
  function ruangLabel(id) { return WHERE[id] === 'p' ? '🔒 Pribadi' : 'Bersama'; }

  function balances() {
    var bal = {};
    Object.keys(K.wallets).forEach(function (id) { bal[id] = +K.wallets[id].saldoAwal || 0; });
    Object.keys(K.tx).forEach(function (k) {
      var t = K.tx[k], j = +t.jumlah || 0;
      if (t.jenis === 'masuk' && t.dompet in bal) bal[t.dompet] += j;
      else if (t.jenis === 'keluar' && t.dompet in bal) bal[t.dompet] -= j;
      else if (t.jenis === 'transfer') {
        if (t.dompet in bal) bal[t.dompet] -= j + (+t.biaya || 0);
        if (!t.lintas && t.ke in bal) bal[t.ke] += j;
      }
    });
    return bal;
  }
  function txList() {
    return Object.keys(K.tx).map(function (id) { var t = K.tx[id]; t.id = id; return t; });
  }
  function monthStats(month) {
    var s = { masuk: 0, keluar: 0, kat: {} };
    txList().forEach(function (t) {
      if ((t.tgl || '').slice(0, 7) !== month) return;
      var w = K.wallets[t.dompet]; if (!w || t.mirror) return;
      var j = +t.jumlah || 0;
      if (t.jenis === 'masuk') s.masuk += j;
      else if (t.jenis === 'keluar') { s.keluar += j; s.kat[t.kat || 'Lainnya'] = (s.kat[t.kat || 'Lainnya'] || 0) + j; }
      else if (t.jenis === 'transfer' && t.biaya) { s.keluar += +t.biaya; s.kat['Biaya transfer'] = (s.kat['Biaya transfer'] || 0) + (+t.biaya); }
    });
    return s;
  }
  function katIcon(jenis, kat) {
    var arr = jenis === 'masuk' ? KAT_MASUK : KAT_KELUAR, i;
    for (i = 0; i < arr.length; i++) if (arr[i][0] === kat) return arr[i][1];
    return jenis === 'masuk' ? '📥' : '📦';
  }

  /* ---------- tampilan ---------- */
  function monthNav() {
    return '<div class="keu-mnav"><button data-a="bln" data-d="-1" aria-label="Bulan sebelumnya">‹</button><b>' + monthLabel(st.month) + '</b><button data-a="bln" data-d="1" aria-label="Bulan berikutnya">›</button></div>';
  }
  function renderDompet() {
    var el = $('keu-dompet'); if (!el) return;
    var ws = walletsList(), bal = balances(), ms = monthStats(st.month), total = 0, h = '';
    ws.forEach(function (w) { total += bal[w.id] || 0; });
    h += '<div class="keu-total"><div class="keu-total-l">Total saldo</div><div class="keu-total-v' + (total < 0 ? ' neg' : '') + '">' + rp(total) + '</div><div class="keu-total-s">' + ws.length + ' dompet</div></div>';
    h += '<div class="keu-acts">'
      + '<button class="keu-act in" data-a="tx" data-j="masuk"><span>＋</span>Pemasukan</button>'
      + '<button class="keu-act out" data-a="tx" data-j="keluar"><span>－</span>Pengeluaran</button>'
      + '<button class="keu-act tf" data-a="tx" data-j="transfer"><span>⇄</span>Transfer</button></div>';
    h += monthNav();
    h += '<div class="keu-mini"><div class="in"><small>Pemasukan</small><b>' + rp(ms.masuk) + '</b></div><div class="out"><small>Pengeluaran</small><b>' + rp(ms.keluar) + '</b></div><div class="net"><small>Selisih</small><b>' + rp(ms.masuk - ms.keluar) + '</b></div></div>';
    h += '<div class="keu-sec">Dompet</div>';
    if (!ws.length) {
      h += '<div class="keu-empty"><div>👛</div><b>Belum ada dompet</b><p>Buat dompet untuk mulai mencatat. Contoh cepat:</p><div class="keu-quick">'
        + '<button data-a="wcepat" data-n="Tunai" data-i="💵">💵 Tunai</button><button data-a="wcepat" data-n="Rekening Bank" data-i="🏦">🏦 Bank</button><button data-a="wcepat" data-n="E-Wallet" data-i="📱">📱 E-Wallet</button><button data-a="wbaru">＋ Lainnya</button></div></div>';
    } else {
      h += '<div class="keu-wgrid">';
      ws.forEach(function (w) {
        var b = bal[w.id] || 0;
        h += '<div class="keu-w" style="--wc:' + esc(w.warna || WARNA[0]) + '" data-a="wlihat" data-id="' + w.id + '">'
          + '<div class="keu-w-top"><span class="keu-w-ik">' + esc(w.ikon || '👛') + '</span><button class="keu-w-edit" data-a="wedit" data-id="' + w.id + '" aria-label="Ubah dompet">⋯</button></div>'
          + '<div class="keu-w-n">' + esc(w.nama) + '</div><div class="keu-w-v' + (b < 0 ? ' neg' : '') + '">' + rp(b) + '</div>'
          + '<div class="keu-w-b">' + ruangLabel(w.id) + '</div></div>';
      });
      h += '<button class="keu-w keu-w-add" data-a="wbaru"><span>＋</span>Dompet baru</button></div>';
    }
    var kats = Object.keys(ms.kat).map(function (k) { return [k, ms.kat[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    if (kats.length) {
      h += '<div class="keu-sec">Pengeluaran per kategori</div><div class="keu-cats">';
      kats.forEach(function (c) {
        var pct = ms.keluar ? Math.round(c[1] / ms.keluar * 100) : 0;
        h += '<div class="keu-cat"><span class="keu-cat-i">' + katIcon('keluar', c[0]) + '</span><div class="keu-cat-m"><div class="keu-cat-t"><b>' + esc(c[0]) + '</b><em>' + rp(c[1]) + '</em></div><div class="keu-bar"><i style="width:' + pct + '%"></i></div></div></div>';
      });
      h += '</div>';
    }
    el.innerHTML = h;
  }

  function filterTx() {
    var q = st.q.trim().toLowerCase();
    return txList().filter(function (t) {
      if ((t.tgl || '').slice(0, 7) !== st.month) return false;
      if (t.mirror && K.tx[t.pair]) return false;
      if (st.fj && t.jenis !== st.fj) return false;
      if (st.fw && t.dompet !== st.fw && t.ke !== st.fw) return false;
      if (q && ((t.catatan || '') + ' ' + (t.kat || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return (b.tgl || '').localeCompare(a.tgl || '') || (b.ts || 0) - (a.ts || 0); });
  }
  function renderRiwayatList() {
    var el = $('keu-rlist'); if (!el) return;
    var list = filterTx(), h = '', last = '', masuk = 0, keluar = 0;
    if (!list.length) { el.innerHTML = '<div class="keu-empty"><div>🧾</div><b>Belum ada transaksi</b><p>Tidak ada catatan untuk filter ini.</p></div>'; return; }
    list.forEach(function (t) {
      if (t.tgl !== last) {
        var d = new Date(t.tgl + 'T00:00:00');
        h += '<div class="keu-day">' + HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()].slice(0, 3) + '</div>'; last = t.tgl;
      }
      var j = +t.jumlah || 0, title, sub, amt, cls, ico;
      if (t.jenis === 'transfer') {
        title = 'Transfer'; ico = '⇄'; cls = 'tf'; amt = rp(j);
        sub = wname(t.dompet, t) + ' → ' + wname(t.ke, t) + (t.biaya ? ' · biaya ' + rp(t.biaya) : '');
        if (t.biaya) keluar += +t.biaya;
      } else {
        title = t.kat || (t.jenis === 'masuk' ? 'Pemasukan' : 'Pengeluaran'); ico = katIcon(t.jenis, t.kat);
        cls = t.jenis === 'masuk' ? 'in' : 'out'; amt = (t.jenis === 'masuk' ? '+' : '−') + rp(j).replace('Rp', 'Rp');
        sub = wname(t.dompet, t);
        if (K.wallets[t.dompet] && !t.mirror) { if (t.jenis === 'masuk') masuk += j; else keluar += j; }
      }
      if (t.catatan) sub += ' · ' + esc(t.catatan); else sub = (t.jenis === 'transfer') ? sub : esc(sub);
      if (t.oleh && PEMILIK[t.oleh]) sub += ' · ' + PEMILIK[t.oleh];
      h += '<button class="keu-row" data-a="tedit" data-id="' + t.id + '"><span class="keu-row-i ' + cls + '">' + ico + '</span><span class="keu-row-m"><b>' + esc(title) + '</b><small>' + sub + '</small></span><span class="keu-row-a ' + cls + '">' + amt + '</span></button>';
    });
    h += '<div class="keu-foot"><span>Masuk <b class="in">' + rp(masuk) + '</b></span><span>Keluar <b class="out">' + rp(keluar) + '</b></span></div>';
    el.innerHTML = h;
  }
  function renderRiwayat() {
    var el = $('keu-riwayat'); if (!el) return;
    var ws = walletsList(), h = monthNav();
    h += '<div class="keu-chips">';
    [['', 'Semua'], ['masuk', 'Masuk'], ['keluar', 'Keluar'], ['transfer', 'Transfer']].forEach(function (c) {
      h += '<button class="' + (st.fj === c[0] ? 'on' : '') + '" data-a="fj" data-j="' + c[0] + '">' + c[1] + '</button>';
    });
    h += '</div><div class="keu-filters"><select id="keu-fw" aria-label="Filter dompet"><option value="">Semua dompet</option>';
    ws.forEach(function (w) { h += '<option value="' + w.id + '"' + (st.fw === w.id ? ' selected' : '') + '>' + esc((w.ikon || '') + ' ' + w.nama) + '</option>'; });
    h += '</select><input id="keu-q" type="search" placeholder="Cari catatan" value="' + esc(st.q) + '" aria-label="Cari catatan"></div>';
    h += '<div id="keu-rlist"></div><button class="keu-csv" data-a="csv">⬇ Unduh CSV bulan ini</button>';
    el.innerHTML = h;
    renderRiwayatList();
  }
  function renderAll() { renderDompet(); renderRiwayat(); if (window.rmhRender) window.rmhRender(); if (st.form && st.form.open) { /* form tetap */ } }
  window.keuRender = renderAll;
  window.keuApi = { monthStats: monthStats, katKeluar: KAT_KELUAR };

  /* ---------- lembar isian ---------- */
  function sheet(html) {
    var s = $('keu-sheet');
    if (!s) { s = document.createElement('div'); s.id = 'keu-sheet'; document.body.appendChild(s); s.addEventListener('click', onClick); s.addEventListener('input', onInput); }
    s.innerHTML = html ? '<div class="keu-bg" data-a="tutup"></div><div class="keu-sh" role="dialog" aria-modal="true">' + html + '</div>' : '';
    s.classList.toggle('open', !!html);
    document.body.classList.toggle('keu-lock', !!html);
  }
  function readTx() {
    var f = st.form; if (!f) return;
    if ($('keu-f-jml')) f.jumlah = num($('keu-f-jml').value);
    if ($('keu-f-dom')) f.dompet = $('keu-f-dom').value;
    if ($('keu-f-ke')) f.ke = $('keu-f-ke').value;
    if ($('keu-f-biaya')) f.biaya = num($('keu-f-biaya').value);
    if ($('keu-f-tgl')) f.tgl = $('keu-f-tgl').value;
    if ($('keu-f-cat')) f.catatan = $('keu-f-cat').value;
    if ($('keu-f-oleh')) f.oleh = $('keu-f-oleh').value;
  }
  function walletOpts(sel, skip) {
    var h = '';
    walletsList().forEach(function (w) { if (w.id !== skip) h += '<option value="' + w.id + '"' + (w.id === sel ? ' selected' : '') + '>' + esc((w.ikon || '') + ' ' + w.nama) + '</option>'; });
    return h;
  }
  function openTx(jenis, id) {
    if (!walletsList().length) { toast('Buat dompet dulu'); openWallet(); return; }
    var oleh = 'suami'; try { oleh = localStorage.getItem('rumara_keu_oleh') || 'suami'; } catch (e) {}
    if (window.AUTH_ENABLED && (window.currentRole === 'suami' || window.currentRole === 'istri')) oleh = window.currentRole;
    if (id && K.tx[id] && K.tx[id].mirror) { toast('Ini transfer dari dompet pribadi. Hapus lewat catatan asalnya.'); return; }
    if (id && K.tx[id]) { var t = K.tx[id]; st.form = { type: 'tx', id: id, jenis: t.jenis, jumlah: t.jumlah, dompet: t.dompet, ke: t.ke || '', biaya: t.biaya || 0, kat: t.kat || '', tgl: t.tgl, catatan: t.catatan || '', oleh: t.oleh || oleh, ts: t.ts }; }
    else st.form = { type: 'tx', id: '', jenis: jenis, jumlah: 0, dompet: st.fw && K.wallets[st.fw] ? st.fw : walletsList()[0].id, ke: '', biaya: 0, kat: '', tgl: ymd(new Date()), catatan: '', oleh: oleh };
    drawTx();
  }
  function drawTx() {
    var f = st.form, ws = walletsList(), judul = { masuk: 'Pemasukan', keluar: 'Pengeluaran', transfer: 'Transfer antar dompet' }[f.jenis];
    var h = '<div class="keu-sh-h"><b>' + (f.id ? 'Ubah ' : '') + judul + '</b><button data-a="tutup" aria-label="Tutup">✕</button></div>';
    h += '<div class="keu-seg">';
    [['masuk', 'Masuk'], ['keluar', 'Keluar'], ['transfer', 'Transfer']].forEach(function (c) { h += '<button class="' + (f.jenis === c[0] ? 'on ' + c[0] : '') + '" data-a="sj" data-j="' + c[0] + '">' + c[1] + '</button>'; });
    h += '</div>';
    h += '<label class="keu-l">Jumlah</label><div class="keu-money"><span>Rp</span><input id="keu-f-jml" inputmode="numeric" autocomplete="off" placeholder="0" value="' + fmtInput(f.jumlah) + '"></div>';
    h += '<label class="keu-l">' + (f.jenis === 'transfer' ? 'Dari dompet' : 'Dompet') + '</label><select id="keu-f-dom">' + walletOpts(f.dompet) + '</select>';
    if (f.jenis === 'transfer') {
      h += '<label class="keu-l">Ke dompet</label><select id="keu-f-ke">' + walletOpts(f.ke || '', f.dompet) + '</select>';
      h += '<label class="keu-l">Biaya admin (opsional)</label><div class="keu-money"><span>Rp</span><input id="keu-f-biaya" inputmode="numeric" autocomplete="off" placeholder="0" value="' + fmtInput(f.biaya) + '"></div>';
    } else {
      h += '<label class="keu-l">Kategori</label><div class="keu-kats">';
      (f.jenis === 'masuk' ? KAT_MASUK : KAT_KELUAR).forEach(function (c) { h += '<button class="' + (f.kat === c[0] ? 'on' : '') + '" data-a="kat" data-k="' + c[0] + '">' + c[1] + ' ' + c[0] + '</button>'; });
      h += '</div>';
    }
    h += '<div class="keu-two"><div><label class="keu-l">Tanggal</label><input type="date" id="keu-f-tgl" value="' + esc(f.tgl) + '"></div>'
      + '<div><label class="keu-l">Dicatat oleh</label><select id="keu-f-oleh"><option value="suami"' + (f.oleh === 'suami' ? ' selected' : '') + '>Suami</option><option value="istri"' + (f.oleh === 'istri' ? ' selected' : '') + '>Istri</option></select></div></div>';
    h += '<label class="keu-l">Catatan</label><input id="keu-f-cat" maxlength="80" placeholder="Opsional" value="' + esc(f.catatan) + '">';
    h += '<div class="keu-btns">' + (f.id ? '<button class="keu-del" data-a="thapus">Hapus</button>' : '') + '<button class="keu-save ' + f.jenis + '" data-a="tsimpan">Simpan</button></div>';
    sheet(h);
    if (f.jenis === 'transfer' && $('keu-f-ke')) { f.ke = $('keu-f-ke').value; }
  }
  function saveTx() {
    readTx(); var f = st.form;
    if (!f.jumlah || f.jumlah < 1) { toast('Isi jumlahnya'); return; }
    if (!f.dompet || !K.wallets[f.dompet]) { toast('Pilih dompet'); return; }
    if (f.jenis === 'transfer') {
      if (!f.ke || !K.wallets[f.ke]) { toast('Pilih dompet tujuan'); return; }
      if (f.ke === f.dompet) { toast('Dompet asal dan tujuan harus beda'); return; }
    }
    if (!f.tgl) f.tgl = ymd(new Date());
    var o = { jenis: f.jenis, jumlah: f.jumlah, dompet: f.dompet, tgl: f.tgl, catatan: f.catatan.trim(), oleh: f.oleh, ts: f.ts || Date.now() };
    if (f.jenis === 'transfer') { o.ke = f.ke; o.biaya = f.biaya || 0; } else { o.kat = f.kat || 'Lainnya'; }
    try { localStorage.setItem('rumara_keu_oleh', f.oleh); } catch (e) {}
    st.month = f.tgl.slice(0, 7);
    var id = f.id || uid(), sp = WHERE[f.dompet] || 'b', mirror = null;
    if (f.jenis === 'transfer' && (WHERE[f.ke] || 'b') !== sp) {
      o.lintas = true; o.pair = 'm_' + id;
      mirror = { jenis: 'masuk', kat: 'Transfer masuk', jumlah: f.jumlah, dompet: f.ke, tgl: f.tgl, catatan: f.catatan.trim(), oleh: f.oleh, ts: o.ts, mirror: true, pair: id };
    }
    if (f.id) {   // ubah: bersihkan catatan lama yang pindah ruang / pasangan lintasnya
      if (WHERE[f.id] && WHERE[f.id] !== sp) del('t', f.id);
      if (K.tx['m_' + f.id]) del('t', 'm_' + f.id);
    }
    put('t', id, o, sp);
    if (mirror) put('t', 'm_' + id, mirror, WHERE[f.ke] || 'b');
    sheet(''); st.form = null; toast('Tersimpan ✓');
  }

  function openWallet(id) {
    var w = id && K.wallets[id];
    st.form = { type: 'w', id: id || '', nama: w ? w.nama : '', ikon: w ? w.ikon : IKON[0], warna: w ? w.warna : WARNA[0], ruang: id ? (WHERE[id] === 'p' ? 'pribadi' : 'bersama') : 'bersama', saldoAwal: w ? w.saldoAwal : 0 };
    drawWallet();
  }
  function readW() {
    var f = st.form; if (!f) return;
    if ($('keu-w-nama')) f.nama = $('keu-w-nama').value;
    if ($('keu-w-saldo')) f.saldoAwal = num($('keu-w-saldo').value);
    if ($('keu-w-ruang')) f.ruang = $('keu-w-ruang').value;
  }
  function drawWallet() {
    var f = st.form;
    var h = '<div class="keu-sh-h"><b>' + (f.id ? 'Ubah dompet' : 'Dompet baru') + '</b><button data-a="tutup" aria-label="Tutup">✕</button></div>';
    h += '<label class="keu-l">Nama dompet</label><input id="keu-w-nama" maxlength="30" placeholder="Contoh: Tunai harian" value="' + esc(f.nama) + '">';
    h += '<label class="keu-l">Ikon</label><div class="keu-ikons">';
    IKON.forEach(function (i) { h += '<button class="' + (f.ikon === i ? 'on' : '') + '" data-a="wikon" data-i="' + i + '">' + i + '</button>'; });
    h += '</div><label class="keu-l">Warna</label><div class="keu-warnas">';
    WARNA.forEach(function (c) { h += '<button class="' + (f.warna === c ? 'on' : '') + '" style="background:' + c + '" data-a="wwarna" data-c="' + c + '" aria-label="Warna"></button>'; });
    h += '</div><div class="keu-two"><div><label class="keu-l">Ruang</label><select id="keu-w-ruang"' + (f.id ? ' disabled' : '') + '><option value="bersama"' + (f.ruang === 'bersama' ? ' selected' : '') + '>Bersama</option><option value="pribadi"' + (f.ruang === 'pribadi' ? ' selected' : '') + '>🔒 Pribadi</option></select></div>'
      + '<div><label class="keu-l">Saldo awal</label><div class="keu-money"><span>Rp</span><input id="keu-w-saldo" inputmode="numeric" autocomplete="off" placeholder="0" value="' + fmtInput(f.saldoAwal) + '"></div></div></div>';
    h += '<p class="keu-hint">' + (f.ruang === 'pribadi' ? 'Dompet pribadi hanya bisa dilihat akun Anda sendiri.' : 'Dompet bersama bisa dilihat dan dipakai suami dan istri.') + (f.id ? ' Ruang tidak bisa diubah setelah dibuat.' : '') + '</p>';
    h += '<div class="keu-btns">' + (f.id ? '<button class="keu-del" data-a="whapus">Hapus</button>' : '') + '<button class="keu-save masuk" data-a="wsimpan">Simpan</button></div>';
    sheet(h);
  }
  function saveWallet() {
    readW(); var f = st.form;
    if (!f.nama.trim()) { toast('Isi nama dompet'); return; }
    var old = f.id && K.wallets[f.id];
    put('w', f.id || uid(), { nama: f.nama.trim(), ikon: f.ikon, warna: f.warna, saldoAwal: f.saldoAwal || 0, urut: old ? (old.urut || 0) : Date.now() }, f.id ? WHERE[f.id] : (f.ruang === 'pribadi' ? 'p' : 'b'));
    sheet(''); st.form = null; toast('Dompet tersimpan ✓');
  }
  function deleteWallet(id) {
    var used = Object.keys(K.tx).some(function (k) { return K.tx[k].dompet === id || K.tx[k].ke === id; });
    if (used) { toast('Masih ada transaksi di dompet ini. Hapus transaksinya dulu.'); return; }
    if (!confirm('Hapus dompet ini?')) return;
    del('w', id); sheet(''); st.form = null;
  }

  /* ---------- CSV ---------- */
  function csv() {
    var rows = [['Tanggal', 'Jenis', 'Kategori', 'Dompet', 'Ke dompet', 'Jumlah', 'Biaya', 'Catatan', 'Oleh']];
    filterTx().forEach(function (t) {
      var nm = function (id) { var w = K.wallets[id]; return w ? w.nama : 'Pribadi'; };
      rows.push([t.tgl, t.jenis, t.kat || '', nm(t.dompet), t.ke ? nm(t.ke) : '', t.jumlah, t.biaya || '', t.catatan || '', t.oleh || '']);
    });
    var text = '﻿' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = 'rumara-keuangan-' + st.month + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- toast & event ---------- */
  var tt;
  function toast(msg) {
    var t = $('keu-toast');
    if (!t) { t = document.createElement('div'); t.id = 'keu-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function onInput(e) {
    var id = e.target.id;
    if (id === 'keu-f-jml' || id === 'keu-f-biaya' || id === 'keu-w-saldo') { e.target.value = fmtInput(e.target.value); }
    else if (id === 'keu-q') { st.q = e.target.value; renderRiwayatList(); }
  }
  function onClick(e) {
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'wlihat' && e.target.closest('[data-a="wedit"]')) return;
    switch (a) {
      case 'bln': st.month = shiftMonth(st.month, +b.getAttribute('data-d')); renderAll(); break;
      case 'tx': openTx(b.getAttribute('data-j')); break;
      case 'tedit': openTx('', b.getAttribute('data-id')); break;
      case 'sj': readTx(); st.form.jenis = b.getAttribute('data-j'); st.form.kat = ''; drawTx(); break;
      case 'kat': st.form.kat = b.getAttribute('data-k'); readTx(); drawTx(); break;
      case 'tsimpan': saveTx(); break;
      case 'thapus': if (confirm('Hapus transaksi ini?')) { var did = st.form.id; if (K.tx['m_' + did]) del('t', 'm_' + did); del('t', did); sheet(''); st.form = null; toast('Dihapus'); } break;
      case 'wbaru': openWallet(); break;
      case 'wedit': e.stopPropagation(); openWallet(b.getAttribute('data-id')); break;
      case 'wlihat':
        st.fw = b.getAttribute('data-id'); renderAll();
        var tb = document.querySelectorAll('.fin-tab'); for (var i = 0; i < tb.length; i++) if (/Riwayat/.test(tb[i].textContent)) { window.switchFinTab('riwayat', tb[i]); break; }
        break;
      case 'wcepat': put('w', uid(), { nama: b.getAttribute('data-n'), ikon: b.getAttribute('data-i'), warna: WARNA[Object.keys(K.wallets).length % WARNA.length], saldoAwal: 0, urut: Date.now() }, 'b'); toast('Dompet dibuat. Atur saldo awal lewat ⋯'); break;
      case 'wikon': readW(); st.form.ikon = b.getAttribute('data-i'); drawWallet(); break;
      case 'wwarna': readW(); st.form.warna = b.getAttribute('data-c'); drawWallet(); break;
      case 'wsimpan': saveWallet(); break;
      case 'whapus': deleteWallet(st.form.id); break;
      case 'fj': st.fj = b.getAttribute('data-j'); renderRiwayat(); break;
      case 'csv': csv(); break;
      case 'tutup': sheet(''); st.form = null; break;
    }
  }
  document.addEventListener('DOMContentLoaded', function () {
    ['keu-dompet', 'keu-riwayat'].forEach(function (id) { var el = $(id); if (el) { el.addEventListener('click', onClick); el.addEventListener('change', function (e) { if (e.target.id === 'keu-fw') { st.fw = e.target.value; renderRiwayatList(); } }); el.addEventListener('input', onInput); } });
    renderAll();
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'keu-f-dom' && st.form && st.form.type === 'tx' && st.form.jenis === 'transfer') { readTx(); drawTx(); }
    if (e.target.id === 'keu-w-ruang' && st.form && st.form.type === 'w') { readW(); drawWallet(); }
  });
})();


/* ========================
   TO-DO HARI INI di Beranda (ringkasan; menambah tugas di tab Bersama)
   ======================== */
window.renderTodoRemind = function () {
  const box = document.getElementById('todo-remind');
  if (!box) return;
  const today = todayStr();
  const rank = t => { const s = deadlineStatus(t.deadline); return s === 'lewat' ? 0 : s === 'hari-ini' ? 1 : 2; };
  const open = todos.filter(t => !t.done && (!t.deadline || t.deadline <= today))
    .sort((a, b) => rank(a) - rank(b) || b.createdAt - a.createdAt);
  const who = { suami: atob('cmlodGFG').split('').reverse().join(''), istri: atob('YW1sYVM=').split('').reverse().join(''), bersama: 'Bersama' };
  if (!open.length) {
    box.innerHTML = `<div class="td-rcard"><button type="button" class="td-rhead" onclick="showView('bersama')"><span class="ag-rico" aria-hidden="true">✅</span><span class="ag-rtxt"><span class="ag-rlabel">TO-DO HARI INI</span><span class="ag-rtitle">${todos.some(t => !t.done) ? 'Tidak ada yang jatuh tempo' : 'Semua beres 🎉'}</span><span class="ag-rmeta">Ketuk untuk menambah di tab Bersama</span></span></button></div>`;
    return;
  }
  const show = open.slice(0, 4);
  box.innerHTML = `<div class="td-rcard">
    <button type="button" class="td-rhead" onclick="showView('bersama')" aria-label="Buka To-Do di tab Bersama"><span class="ag-rico" aria-hidden="true">✅</span><span class="ag-rtxt"><span class="ag-rlabel">TO-DO HARI INI</span><span class="ag-rtitle">${open.length} belum selesai</span></span></button>
    <div class="td-rlist">${show.map(t => `<div class="td-row${t.deadline && t.deadline < today ? ' late' : ''}"><button type="button" class="td-chk" onclick="toggleTodo(${Number(t.id)})" aria-label="Tandai selesai: ${escHtml(t.text)}"></button><span class="td-t">${escHtml(t.text)}</span><span class="td-who">${escHtml(who[t.who] || 'Bersama')}</span></div>`).join('')}</div>
    ${open.length > show.length ? `<button type="button" class="td-more" onclick="showView('bersama')">+${open.length - show.length} lainnya</button>` : ''}
  </div>`;
};

/* ========================
   CATATAN — bahan baca (bukan pengingat jam / to-do)
   Data: Firebase 'catatan' (cadangan: localStorage). Isi disimpan sebagai HTML sederhana yang disaring.
   Pribadi = hanya pemilik yang melihatnya (disembunyikan di tampilan, sama seperti tab Finansial).
   ======================== */
const CAT_KEY = 'catatan_keluarga';
let catatan = [];
let catRef = null;
let catCur = null;         // { id, fbKey, pinned, scope, owner, createdAt } catatan yang sedang dibuka
let catTimer = null;
let catRO = false;

function catLoadLocal() { try { const r = localStorage.getItem(CAT_KEY); catatan = r ? JSON.parse(r) : []; } catch (e) { catatan = []; } }
function catSaveLocal() { try { localStorage.setItem(CAT_KEY, JSON.stringify(catatan)); } catch (e) {} }

window.initCatatanFirebase = function () {
  try {
    catRef = db.ref('catatan');
    catRef.on('value', snap => {
      const raw = snap.val();
      catatan = raw ? Object.entries(raw).map(([fbKey, v]) => ({ ...v, fbKey })) : [];
      catRender();
    }, () => { catRef = null; catLoadLocal(); catRender(); });
  } catch (e) { catRef = null; }
};

// Saring HTML: hanya p, b, i, ul, ol, li, br. Tanpa atribut apa pun.
function catSanitize(html) {
  const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
  const OK = { P: 'p', DIV: 'p', B: 'b', STRONG: 'b', I: 'i', EM: 'i', UL: 'ul', OL: 'ol', LI: 'li', BR: 'br' };
  function walk(node) {
    let out = '';
    node.childNodes.forEach(n => {
      if (n.nodeType === 3) { out += n.nodeValue.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); return; }
      if (n.nodeType !== 1) return;
      if (/^(SCRIPT|STYLE)$/.test(n.tagName)) return;
      const t = OK[n.tagName];
      if (!t) { out += walk(n); return; }
      if (n.tagName === 'DIV' && n.querySelector('ul,ol,p,div')) { out += walk(n); return; }   // jangan membungkus daftar di dalam <p>
      out += t === 'br' ? '<br>' : `<${t}>${walk(n)}</${t}>`;
    });
    return out;
  }
  return walk(doc.body).replace(/<p><\/p>/g, '').trim();
}
function catText(html) {
  const d = document.createElement('div');
  d.innerHTML = String(html || '').replace(/<\/(p|li)>|<br>/g, ' ');
  return d.textContent.replace(/\s+/g, ' ').trim();
}
function catVisible(n) { return n.scope !== 'pribadi' || n.owner === window.currentRole; }
function catCanEdit() { return window.currentRole !== 'keluarga'; }
function catSorted(list) {
  return [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
}
function catDate(ts) {
  return new Date(ts || Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

window.catRender = function () {
  const list = document.getElementById('cat-list');
  const add = document.getElementById('cat-add');
  if (add) add.hidden = !catCanEdit();
  if (list) {
    const q = ((document.getElementById('cat-search') || {}).value || '').trim().toLowerCase();
    const items = catSorted(catatan.filter(catVisible)).filter(n => !q || (String(n.title || '') + ' ' + catText(n.html)).toLowerCase().includes(q));
    list.innerHTML = items.length ? items.map(n => {
      const key = escHtml(String(n.fbKey || n.id));
      return `<div class="cat-card${n.pinned ? ' pinned' : ''}" role="button" tabindex="0" onclick="catOpen('${key}')" onkeydown="if(event.key==='Enter')catOpen('${key}')">
        ${n.title ? `<div class="cat-ct">${escHtml(n.title)}</div>` : ''}
        <div class="cat-cb">${catSanitize(n.html)}</div>
        <div class="cat-cm">${n.pinned ? '📌 ' : ''}${n.scope === 'pribadi' ? '🔒 Pribadi · ' : ''}${escHtml(catDate(n.updatedAt))}</div>
      </div>`;
    }).join('') : `<div class="cat-none">${q ? 'Tidak ada catatan yang cocok.' : (catCanEdit() ? 'Belum ada catatan. Ketuk + untuk menulis.' : 'Belum ada catatan.')}</div>`;
  }
  const box = document.getElementById('cat-remind');
  if (box) {
    const pins = catSorted(catatan.filter(n => catVisible(n) && n.pinned)).slice(0, 3);
    box.innerHTML = pins.length ? `<div class="cat-rcard"><div class="ag-rlabel">CATATAN</div>${pins.map(n => {
      const key = escHtml(String(n.fbKey || n.id));
      return `<button type="button" class="cat-rline" onclick="catOpenFrom('${key}')"><b>${escHtml(n.title || catText(n.html).slice(0, 40) || 'Tanpa judul')}</b>${n.title ? `<span>${escHtml(catText(n.html).slice(0, 70))}</span>` : ''}</button>`;
    }).join('')}</div>` : '';
  }
};

window.catSeg = function (w) {
  const c = w === 'cat';
  const panel = document.getElementById('cat-panel'); if (panel) panel.hidden = !c;
  document.getElementById('cat-seg-cat')?.classList.toggle('active', c);
  document.getElementById('cat-seg-tips')?.classList.toggle('active', !c);
  if (c) {
    ['sampah', 'cuci', 'mesin', 'bersih', 'hemat'].forEach(k => { const e = document.getElementById('tp-' + k); if (e) e.hidden = true; });
    const hub = document.getElementById('tp-hub'); if (hub) hub.hidden = true;
  } else { window.openTip(''); }
};

window.catOpenFrom = function (key) { showView('tips'); catSeg('cat'); catOpen(key); };

function catFind(key) { return catatan.find(n => String(n.fbKey || n.id) === String(key)); }

window.catOpen = function (key) {
  const n = key ? catFind(key) : null;
  if (key && !n) return;
  catRO = !catCanEdit();
  catCur = n ? { id: n.id, fbKey: n.fbKey || null, pinned: !!n.pinned, scope: n.scope || 'bersama', owner: n.owner || window.currentRole, createdAt: n.createdAt || Date.now() }
             : { id: null, fbKey: null, pinned: false, scope: 'bersama', owner: window.currentRole || 'suami', createdAt: Date.now() };
  document.getElementById('cat-title').value = n ? (n.title || '') : '';
  document.getElementById('cat-body').innerHTML = n ? catSanitize(n.html) : '';
  document.getElementById('cat-title').readOnly = catRO;
  document.getElementById('cat-body').contentEditable = catRO ? 'false' : 'true';
  document.getElementById('cat-sheet').classList.toggle('ro', catRO);
  catSyncUi();
  document.getElementById('cat-sheet').hidden = false;
  document.body.classList.add('cat-lock');
  if (!n && !catRO) setTimeout(() => document.getElementById('cat-title').focus(), 50);
};

function catSyncUi() {
  const pin = document.getElementById('cat-pin');
  pin.setAttribute('aria-pressed', String(catCur.pinned));
  pin.classList.toggle('on', catCur.pinned);
  document.getElementById('cat-scope').textContent = catCur.scope === 'pribadi' ? '🔒 Pribadi' : '👥 Bersama';
  document.getElementById('cat-del').hidden = !catCur.id && !catCur.fbKey;
}

window.catDirty = function () {
  if (catRO) return;
  clearTimeout(catTimer);
  catTimer = setTimeout(catSave, 700);
};

function catSave() {
  clearTimeout(catTimer);
  if (!catCur || catRO) return;
  const title = document.getElementById('cat-title').value.trim();
  const html = catSanitize(document.getElementById('cat-body').innerHTML);
  if (!title && !catText(html)) return;            // kosong: tidak disimpan
  const item = { id: catCur.id || Date.now(), title, html, pinned: catCur.pinned, scope: catCur.scope, owner: catCur.owner, createdAt: catCur.createdAt, updatedAt: Date.now() };
  catCur.id = item.id;
  if (catRef) {
    if (catCur.fbKey) catRef.child(catCur.fbKey).update(item);
    else { const r = catRef.push(item); catCur.fbKey = r.key; }
  } else {
    const i = catatan.findIndex(n => n.id === item.id);
    if (i >= 0) catatan[i] = item; else catatan.push(item);
    catSaveLocal(); catRender();
  }
  catSyncUi();
}

window.catClose = function () {
  catSave();
  document.getElementById('cat-sheet').hidden = true;
  document.body.classList.remove('cat-lock');
  catCur = null;
  catRender();
};

window.catTogglePin = function () { if (catRO) return; catCur.pinned = !catCur.pinned; catSyncUi(); catSave(); };
window.catToggleScope = function () { if (catRO) return; catCur.scope = catCur.scope === 'pribadi' ? 'bersama' : 'pribadi'; catSyncUi(); catSave(); };

window.catDelete = function () {
  if (catRO || !catCur) return;
  if (!confirm('Hapus catatan ini?')) return;
  clearTimeout(catTimer);
  if (catRef && catCur.fbKey) catRef.child(catCur.fbKey).remove();
  else { catatan = catatan.filter(n => n.id !== catCur.id); catSaveLocal(); }
  document.getElementById('cat-sheet').hidden = true;
  document.body.classList.remove('cat-lock');
  catCur = null;
  catRender();
};

window.catFmt = function (c) {
  if (catRO) return;
  const body = document.getElementById('cat-body');
  if (document.activeElement !== body) body.focus();
  const ex = (a, v) => document.execCommand(a, false, v || null);
  if (c === 'bold') ex('bold');
  else {
    const pos = catCaretGet(body);
    if (c === 'ul') ex('insertUnorderedList');
    else if (c === 'ol') ex('insertOrderedList');
    else if (c === 'p') {
      if (document.queryCommandState('insertUnorderedList')) ex('insertUnorderedList');
      if (document.queryCommandState('insertOrderedList')) ex('insertOrderedList');
      ex('formatBlock', 'p');
    }
    catCaretSet(body, pos);   // menjaga kursor tetap di tempatnya setelah daftar/paragraf diubah
  }
  catToolState(); catDirty();
};

// Posisi kursor sebagai jumlah karakter dari awal catatan (tahan terhadap perubahan struktur HTML)
function catCaretGet(root) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !root.contains(sel.anchorNode)) return null;
  const r = document.createRange();
  r.selectNodeContents(root);
  r.setEnd(sel.anchorNode, sel.anchorOffset);
  return r.toString().length;
}
function catCaretSet(root, n) {
  if (n == null) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let left = n, node, last = null;
  while ((node = w.nextNode())) {
    last = node;
    if (left <= node.nodeValue.length) { const r = document.createRange(); r.setStart(node, left); r.collapse(true); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); return; }
    left -= node.nodeValue.length;
  }
  if (last) { const r = document.createRange(); r.setStart(last, last.nodeValue.length); r.collapse(true); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
}

function catToolState() {
  const on = { bold: document.queryCommandState('bold'), ul: document.queryCommandState('insertUnorderedList'), ol: document.queryCommandState('insertOrderedList') };
  document.querySelectorAll('#cat-sheet .cat-tools button').forEach(b => {
    const c = b.getAttribute('data-cmd');
    b.classList.toggle('on', !!on[c]);
  });
}

document.addEventListener('selectionchange', function () {
  const sh = document.getElementById('cat-sheet');
  if (sh && !sh.hidden) catToolState();
});
document.addEventListener('paste', function (e) {
  if (!e.target || e.target.id !== 'cat-body') return;
  e.preventDefault();
  const t = (e.clipboardData || window.clipboardData).getData('text/plain');
  document.execCommand('insertText', false, t);
});
document.addEventListener('keydown', function (e) {
  const sh = document.getElementById('cat-sheet');
  if (e.key === 'Escape' && sh && !sh.hidden) catClose();
});

/* Jadwal Kebersihan: tombol kecil "jadikan to-do" di tiap kegiatan */
(function () {
  function init() {
    const root = document.getElementById('tp-bersih');
    if (!root) return;
    root.querySelectorAll('.tp-jb').forEach(function (jb) {
      const head = (jb.querySelector('.tp-jbhead b') || {}).textContent || '';
      const daily = /harian/i.test(head);
      jb.querySelectorAll('.tp-chip').forEach(function (chip) {
        const label = (chip.querySelector('span') || {}).textContent;
        if (!label || chip.querySelector('.tp-todo-btn')) return;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'tp-todo-btn';
        b.setAttribute('aria-label', 'Jadikan to-do: ' + label);
        b.textContent = '＋ To-Do';
        b.addEventListener('click', function (ev) { ev.stopPropagation(); window.jadikanTodo(label, daily, b); });
        chip.appendChild(b);
      });
    });
  }
  window.jadikanTodo = function (text, daily, btn) {
    const dl = daily ? todayStr() : null;
    const exist = todos.some(t => !t.done && t.text === text && (t.deadline || null) === dl);
    if (!exist) {
      const item = { id: Date.now(), text, who: 'bersama', done: false, deadline: dl, createdAt: Date.now(), doneAt: null };
      if (isFirebaseReady && todosRef) todosRef.push(item);
      else { todos.push(item); saveToLocal(); renderTodos(); }
    }
    if (btn) { btn.textContent = exist ? 'Sudah ada' : '✓ Masuk'; btn.disabled = true; setTimeout(function () { btn.textContent = '＋ To-Do'; btn.disabled = false; }, 1800); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Catatan: tampilan awal tab = Catatan */
catLoadLocal();
catSeg('cat');
catRender();
window.renderTodoRemind();


/* ========================
   Header hidup: langit sesuai jam (pagi 05-10, siang 10-15, sore 15-18, malam 18-05)
   Pratinjau: tambahkan ?langit=pagi|siang|sore|malam di alamat aplikasi.
   ======================== */
(function () {
  function slot(h) { return h >= 5 && h < 10 ? 'pagi' : h >= 10 && h < 15 ? 'siang' : h >= 15 && h < 18 ? 'sore' : 'malam'; }
  function setSky() {
    const hd = document.querySelector('.site-header');
    if (!hd) return;
    let k = null;
    try { k = new URLSearchParams(location.search).get('langit'); } catch (e) {}
    if (!['pagi', 'siang', 'sore', 'malam'].includes(k)) k = slot(new Date().getHours());
    if (hd.dataset.sky !== k) hd.dataset.sky = k;
  }
  setSky();
  setInterval(setSky, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setSky(); });
})();


/* ========================
   Cuaca di header: suhu + proyeksi hujan (utama: BMKG per kelurahan; cadangan: Open-Meteo; lokasi tetap Kediri)
   Hujan sekarang = animasi hujan sesuai deras-ringan; hujan dalam 3 jam (peluang >= 60%) = gerimis halus + jam perkiraan.
   Pratinjau: ?cuaca=hujan | lebat | gerimis | akan | cerah di alamat aplikasi.
   ======================== */
(function () {
  const LAT = -7.848, LON = 112.0178, KEY = 'rumara_cuaca2', TTL = 15 * 60 * 1000;
  const ADM4 = '35.71.01.1001';   // kode kelurahan BMKG (Bandar Lor, Kota Kediri); ganti bila perlu
  const RAIN = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];
  const HEAVY = [65, 67, 82, 95, 96, 99], MID = [55, 63, 66, 81];

  function descOf(code, isDay) {
    if (code === 0 || code === 1) return { i: isDay ? '☀️' : '🌙', d: 'Cerah' };
    if (code === 2) return { i: isDay ? '⛅' : '☁️', d: 'Berawan' };
    if (code === 3) return { i: '☁️', d: 'Mendung' };
    if (code === 45 || code === 48) return { i: '🌫️', d: 'Kabut' };
    return { i: '☁️', d: 'Berawan' };
  }
  function jam(iso) { return iso.slice(11, 13) + '.00'; }

  function analyse(w) {
    const out = { temp: Math.round(w.temp), isDay: w.isDay, state: '', intensity: 'ringan', icon: '', text: '' };
    const raining = w.precip >= 0.1 || RAIN.includes(w.code);
    if (raining) {
      out.state = 'hujan';
      out.intensity = (w.precip >= 4 || HEAVY.includes(w.code)) ? 'lebat' : (w.precip >= 1 || MID.includes(w.code)) ? 'sedang' : 'ringan';
      out.icon = '🌧️'; out.text = 'Hujan';
      return out;
    }
    const next = (w.hours || []).slice(0, 3).find(h => h.prob >= 60);
    if (next) { out.state = 'soon'; out.icon = '🌦️'; out.text = 'Hujan ' + jam(next.time); return out; }
    const d = descOf(w.code, w.isDay); out.icon = d.i; out.text = d.d;
    return out;
  }

  function apply(a) {
    const hd = document.querySelector('.site-header');
    const chip = document.getElementById('hdr-wx');
    if (!hd || !chip || !a) return;
    if (a.state) hd.dataset.wx = a.state; else delete hd.dataset.wx;
    if (a.state === 'hujan') hd.dataset.rain = a.intensity; else delete hd.dataset.rain;
    chip.querySelector('.wx-ico').textContent = a.icon;
    chip.querySelector('.wx-t').textContent = a.temp + '°';
    chip.querySelector('.wx-d').textContent = a.text;
    chip.setAttribute('aria-label', 'Cuaca Kediri: ' + a.temp + ' derajat, ' + a.text);
    chip.hidden = false;
  }

  function preview(k) {
    const base = { temp: 27, isDay: true, code: 3, precip: 0, hours: [] };
    if (k === 'hujan') return { ...base, code: 63, precip: 2 };
    if (k === 'lebat') return { ...base, code: 65, precip: 7 };
    if (k === 'gerimis') return { ...base, code: 51, precip: 0.2 };
    if (k === 'akan') return { ...base, hours: [{ time: new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 13) + ':00', prob: 75 }] };
    if (k === 'cerah') return { ...base, code: 0 };
    return null;
  }

  // BMKG: kode cuaca -> kode internal (skala WMO yang dipakai analyse)
  const BMKG_MAP = { 0: 0, 1: 2, 2: 2, 3: 3, 4: 3, 5: 45, 10: 45, 45: 45, 60: 51, 61: 63, 63: 65, 80: 80, 95: 95, 97: 95 };
  function bmkgLocal(s) { return String(s).replace(' ', 'T'); }   // "2026-12-06 20:00:00" (WIB)
  async function fetchBmkg() {
    const r = await fetch('https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=' + ADM4, { cache: 'no-store' });
    if (!r.ok) throw new Error('bmkg ' + r.status);
    const j = await r.json();
    const slots = [].concat.apply([], (j.data && j.data[0] && j.data[0].cuaca) || [])
      .filter(e => e && e.local_datetime && typeof e.t === 'number')
      .sort((a, b) => a.local_datetime < b.local_datetime ? -1 : 1);
    if (!slots.length) throw new Error('bmkg kosong');
    // waktu sekarang di WIB, format sama dengan local_datetime
    const now = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
    let i = -1;
    slots.forEach((e, n) => { if (e.local_datetime <= now) i = n; });
    if (i < 0) i = 0;
    const cur = slots[i];
    if (Date.now() - Date.parse(bmkgLocal(cur.local_datetime) + '+07:00') > 8 * 3600e3) throw new Error('bmkg basi');
    const code = cur.weather in BMKG_MAP ? BMKG_MAP[cur.weather] : 2;
    const hh = parseInt(cur.local_datetime.slice(11, 13), 10);
    const hours = slots.slice(i + 1, i + 3).filter(e => (BMKG_MAP[e.weather] || 0) >= 51 && e.weather >= 60)
      .map(e => ({ time: bmkgLocal(e.local_datetime), prob: 100 }));
    return { src: 'bmkg', temp: cur.t, precip: 0, code, isDay: hh >= 6 && hh < 18, hours };
  }
  async function fetchOpenMeteo() {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
      '&current=temperature_2m,precipitation,weather_code,is_day&hourly=precipitation_probability&forecast_days=2&timezone=Asia%2FJakarta';
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('cuaca ' + r.status);
    const j = await r.json();
    const nowHour = String(j.current.time).slice(0, 13);
    let i = j.hourly.time.findIndex(t => t.slice(0, 13) === nowHour);
    if (i < 0) i = 0;
    const hours = j.hourly.time.slice(i + 1, i + 4).map((t, n) => ({ time: t, prob: j.hourly.precipitation_probability[i + 1 + n] || 0 }));
    return { src: 'open-meteo', temp: j.current.temperature_2m, precip: j.current.precipitation || 0, code: j.current.weather_code, isDay: !!j.current.is_day, hours };
  }
  function setSrc(src) {
    const el = document.getElementById('wx-src');
    if (el) el.textContent = src === 'bmkg' ? ' · Cuaca: Sumber BMKG' : src === 'open-meteo' ? ' · Cuaca: Open-Meteo' : '';
  }

  async function load() {
    try {
      const q = new URLSearchParams(location.search).get('cuaca');
      const pv = q && preview(q);
      if (pv) { apply(analyse(pv)); return; }
    } catch (e) {}
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (cached && Date.now() - cached.at < TTL) { setSrc(cached.w.src); apply(analyse(cached.w)); return; }
    try {
      let w;
      try { w = await fetchBmkg(); } catch (e1) { w = await fetchOpenMeteo(); }
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), w })); } catch (e) {}
      setSrc(w.src);
      apply(analyse(w));
    } catch (e) {
      if (cached && Date.now() - cached.at < 3 * 3600e3) { setSrc(cached.w.src); apply(analyse(cached.w)); }   // offline: pakai data terakhir (maks 3 jam)
    }
  }
  load();
  setInterval(load, TTL);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
})();
