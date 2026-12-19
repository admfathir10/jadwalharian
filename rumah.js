/* ================================================================
   RUMARA — rumah.js
   Tab Rumah: Tagihan rutin, Perawatan (kendaraan & rumah), Belanja.
   Di Finansial: Anggaran per kategori dan Tabungan (tujuan).
   Firebase: rumah/{tagihan,perawatan,belanja,odo}, keuangan/{anggaran,tabungan}
   Cadangan: localStorage (jika Firebase tidak bisa diakses).
   ================================================================ */
(function () {
  'use strict';
  var LS = 'rumara_rumah_v1';
  var PATHS = { tagihan: 'rumah/tagihan', perawatan: 'rumah/perawatan', belanja: 'rumah/belanja', odo: 'rumah/odo', anggaran: 'keuangan/anggaran', tabungan: 'keuangan/tabungan' };
  var D = { tagihan: {}, perawatan: {}, belanja: {}, odo: {}, anggaran: {}, tabungan: {} };
  var refs = null, localMode = {};
  var st = { sub: 'tagihan', form: null };
  var BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  var IKON_TAG = ['🔌','💧','📶','🏥','🏦','🚗','📱','🏘️','🎓','🏠','🧾','📺'];
  var IKON_TAB = ['🛟','🏠','🎓','🕋','✈️','🚗','💍','🎯','🐷','📈'];
  var IKON_OBJ = { vixion: '🏍️', vega: '🏍️', innova: '🚙', rumah: '🏠' };
  var TAG_CEPAT = [['Listrik','🔌'],['Air (PDAM)','💧'],['WiFi','📶'],['BPJS','🏥'],['Cicilan','🏦'],['Pajak kendaraan','🚗'],['Pulsa & paket data','📱'],['Iuran lingkungan','🏘️']];
  var PRESET_RAWAT = [
    ['Vixion','Ganti oli',3,2000],['Vixion','Servis berkala',6,4000],['Vixion','Pajak tahunan',12,0],['Vixion','Cek aki & rem',6,0],
    ['Vega','Ganti oli',3,2000],['Vega','Servis berkala',6,4000],['Vega','Pajak tahunan',12,0],['Vega','Ganti aki',24,0],
    ['Innova','Ganti oli mesin',6,5000],['Innova','Filter udara',12,10000],['Innova','Servis besar',12,10000],['Innova','Pajak tahunan',12,0],
    ['Rumah','Cek atap & talang',6,0],['Rumah','Kuras tandon air',6,0],['Rumah','Servis AC',6,0],['Rumah','Basmi rayap & hama',12,0]
  ];
  var KAT_KELUAR_FALLBACK = [['Makan','🍽️'],['Belanja','🛒'],['Transport','🚗'],['Tagihan','🧾'],['Kesehatan','💊'],['Pendidikan','🎓'],['Hiburan','🎮'],['Sedekah','🤲'],['Lainnya','📦']];

  /* ---------- util ---------- */
  function $(id) { return document.getElementById(id); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function mkey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function parseYmd(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2] || 1); }
  function diffDays(a, b) { return Math.round((parseYmd(a) - parseYmd(b)) / 86400000); }
  function daysIn(y, m) { return new Date(y, m, 0).getDate(); }
  function dateOf(y, m, d) { return y + '-' + pad(m) + '-' + pad(Math.min(Math.max(+d || 1, 1), daysIn(y, m))); }
  function addMonths(s, n) { var d = parseYmd(s), day = d.getDate(); var t = new Date(d.getFullYear(), d.getMonth() + n, 1); return dateOf(t.getFullYear(), t.getMonth() + 1, day); }
  function shiftM(key, n) { var p = key.split('-'); return mkey(new Date(+p[0], +p[1] - 1 + n, 1)); }
  function rp(n) { n = Math.round(n || 0); return (n < 0 ? '−' : '') + 'Rp ' + Math.abs(n).toLocaleString('id-ID'); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function num(v) { return parseInt(String(v == null ? '' : v).replace(/\D/g, ''), 10) || 0; }
  function fmtIn(v) { var n = num(v); return n ? n.toLocaleString('id-ID') : ''; }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'lain'; }
  function isCouple() { return window.currentRole !== 'keluarga'; }
  function today() { return ymd(new Date()); }
  function shortDate(s) { var d = parseYmd(s); return d.getDate() + ' ' + BULAN[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); }
  function longLeft(d) { return d < 60 ? d + ' hari lagi' : Math.round(d / 30) + ' bulan lagi'; }
  var tt;
  function toast(msg) {
    var t = $('keu-toast');
    if (!t) { t = document.createElement('div'); t.id = 'keu-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------- penyimpanan ---------- */
  function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(D)); } catch (e) {} }
  function loadLocalStore(k) { try { var r = JSON.parse(localStorage.getItem(LS) || 'null'); if (r && r[k]) D[k] = r[k]; } catch (e) {} }
  function loadLocalAll() { Object.keys(D).forEach(loadLocalStore); }
  function put(store, id, obj) {
    D[store][id] = obj;
    if (refs && !localMode[store]) { refs[store].child(id).set(obj).catch(function () { toast('Gagal menyimpan ke server'); }); } else { saveLocal(); }
    renderAll();
  }
  function del(store, id) {
    delete D[store][id];
    if (refs && !localMode[store]) { refs[store].child(id).remove(); } else { saveLocal(); }
    renderAll();
  }
  window.initRumah = function () {
    if (!document.body.classList.contains('app-unlocked')) {
      document.addEventListener('rumara-unlocked', function once() { document.removeEventListener('rumara-unlocked', once); window.initRumah(); });
      return;
    }
    try {
      refs = {};
      Object.keys(PATHS).forEach(function (k) {
        refs[k] = db.ref(PATHS[k]);
        refs[k].on('value', function (sn) { localMode[k] = false; D[k] = sn.val() || {}; renderAll(); },
          function () { localMode[k] = true; loadLocalStore(k); renderAll(); });
      });
    } catch (e) { refs = null; loadLocalAll(); renderAll(); }
  };
  window.initRumahLocal = function () { refs = null; loadLocalAll(); renderAll(); };

  /* ---------- hitung: tagihan ---------- */
  function tStat(t) {
    var now = new Date(), td = ymd(now), cur = mkey(now), due, per, paidNow = false;
    var hari = +t.hari || 1;
    if (t.ulang === 'tahunan') {
      var y = now.getFullYear(), m = +t.bulan || 1;
      per = t.bayar ? (+t.bayar + 1) : (dateOf(y, m, hari) >= td ? y : y + 1);
      due = dateOf(per, m, hari);
    } else {
      var p = t.bayar ? shiftM(t.bayar, 1) : cur, lim = shiftM(cur, -2);
      if (p < lim) p = lim;
      per = p; paidNow = (t.bayar === cur) || (p > cur);
      due = dateOf(+p.slice(0, 4), +p.slice(5), hari);
    }
    var days = diffDays(due, td);
    var near = t.ulang === 'tahunan' ? 30 : 3;
    var level = paidNow ? 2 : (days < 0 ? 0 : (days <= near ? 1 : 2));
    return { due: due, days: days, level: level, per: per, paidNow: paidNow };
  }
  function tLabel(s, t) {
    if (s.paidNow) return 'Lunas ✓';
    if (s.days < 0) return 'Telat ' + (-s.days) + ' hari';
    if (s.days === 0) return 'Hari ini';
    if (s.days === 1) return 'Besok';
    return longLeft(s.days);
  }
  function tagihanList() {
    return Object.keys(D.tagihan).map(function (id) { var t = D.tagihan[id]; t.id = id; t._s = tStat(t); return t; })
      .sort(function (a, b) { return (a._s.paidNow - b._s.paidNow) || (a._s.days - b._s.days); });
  }

  /* ---------- hitung: perawatan ---------- */
  function pStat(p) {
    var lv = 2, txt = [], days = null, kmLeft = null;
    if (+p.blnInt > 0 && p.terakhir) {
      var due = addMonths(p.terakhir, +p.blnInt); days = diffDays(due, today());
      if (days < 0) { lv = 0; txt.push('Telat ' + (-days) + ' hari'); }
      else if (days <= 14) { lv = Math.min(lv, 1); txt.push(days === 0 ? 'Hari ini' : days + ' hari lagi'); }
      else txt.push(longLeft(days));
    }
    if (+p.kmInt > 0) {
      var o = D.odo[slug(p.objek)];
      if (o && o.km != null && p.kmTerakhir != null && p.kmTerakhir !== '') {
        kmLeft = (+p.kmTerakhir) + (+p.kmInt) - (+o.km);
        if (kmLeft < 0) { lv = 0; txt.push('Lewat ' + (-kmLeft).toLocaleString('id-ID') + ' km'); }
        else if (kmLeft <= 300) { lv = Math.min(lv, 1); txt.push(kmLeft.toLocaleString('id-ID') + ' km lagi'); }
        else txt.push(kmLeft.toLocaleString('id-ID') + ' km lagi');
      } else txt.push('isi km sekarang');
    }
    if (!txt.length) txt.push('belum ada jadwal');
    return { level: lv, txt: txt.join(' · '), days: days, kmLeft: kmLeft };
  }
  function rawatList() {
    return Object.keys(D.perawatan).map(function (id) { var p = D.perawatan[id]; p.id = id; p._s = pStat(p); return p; });
  }

  /* ---------- hitung: anggaran & tabungan ---------- */
  function katList() { return (window.keuApi && window.keuApi.katKeluar) || KAT_KELUAR_FALLBACK; }
  function spentMonth() { try { return window.keuApi ? window.keuApi.monthStats(mkey(new Date())) : { kat: {}, keluar: 0 }; } catch (e) { return { kat: {}, keluar: 0 }; } }
  function sumSetor(t) { var s = 0; Object.keys(t.setor || {}).forEach(function (k) { s += +t.setor[k].jumlah || 0; }); return s; }

  /* ---------- tampilan: Rumah ---------- */
  function badge(level, text) { return '<span class="rmh-badge lv' + level + '">' + esc(text) + '</span>'; }

  function renderTagihan() {
    var list = tagihanList(), h = '';
    var bul = list.filter(function (t) { return t.ulang !== 'tahunan'; });
    var tot = 0, paid = 0;
    bul.forEach(function (t) { tot += +t.jumlah || 0; if (t._s.paidNow) paid += +t.jumlah || 0; });
    h += '<div class="rmh-sum"><div class="rmh-sum-l">Tagihan bulan ' + BULAN[new Date().getMonth()] + '</div><div class="rmh-sum-v">' + rp(tot - paid) + '</div><div class="rmh-sum-s">belum dibayar · sudah ' + rp(paid) + ' dari ' + rp(tot) + '</div></div>';
    h += '<button class="rmh-add" data-r="tbaru">＋ Tambah tagihan</button>';
    if (!list.length) {
      h += '<div class="keu-empty"><div>🧾</div><b>Belum ada tagihan</b><p>Catat sekali, nanti diingatkan tiap bulan. Contoh cepat:</p><div class="keu-quick">';
      TAG_CEPAT.forEach(function (c) { h += '<button data-r="tcepat" data-n="' + esc(c[0]) + '" data-i="' + c[1] + '">' + c[1] + ' ' + esc(c[0]) + '</button>'; });
      h += '</div></div>';
      return h;
    }
    h += '<div class="rmh-list">';
    list.forEach(function (t) {
      var s = t._s, sub = (t.jumlah ? rp(t.jumlah) + ' · ' : '') + (t.ulang === 'tahunan' ? 'tiap ' + (+t.hari || 1) + ' ' + BULAN[(+t.bulan || 1) - 1] : 'tiap tanggal ' + (+t.hari || 1));
      h += '<div class="rmh-item lv' + s.level + (s.paidNow ? ' done' : '') + '"><button class="rmh-body" data-r="tedit" data-id="' + t.id + '"><span class="rmh-ik">' + esc(t.ikon || '🧾') + '</span><span class="rmh-m"><b>' + esc(t.nama) + '</b><small>' + esc(sub) + '</small></span></button>'
        + '<div class="rmh-r">' + badge(s.level, tLabel(s, t)) + (s.paidNow ? '' : '<button class="rmh-do" data-r="tbayar" data-id="' + t.id + '">✓ Sudah bayar</button>') + '</div></div>';
    });
    return h + '</div>';
  }

  function renderPerawatan() {
    var list = rawatList(), h = '';
    h += '<button class="rmh-add" data-r="pbaru">＋ Tambah jadwal perawatan</button>';
    if (!list.length) {
      h += '<div class="keu-empty"><div>🔧</div><b>Belum ada jadwal perawatan</b><p>Ganti oli, pajak kendaraan, servis AC, kuras tandon. Pilih dari contoh:</p><button class="rmh-ghost" data-r="ppreset">📋 Lihat contoh jadwal</button></div>';
      return h;
    }
    list.sort(function (a, b) { return a._s.level - b._s.level || (a._s.days == null ? 9999 : a._s.days) - (b._s.days == null ? 9999 : b._s.days); });
    var groups = {}, order = [];
    list.forEach(function (p) { var k = slug(p.objek); if (!groups[k]) { groups[k] = { nama: p.objek || 'Lainnya', items: [], km: false }; order.push(k); } groups[k].items.push(p); if (+p.kmInt > 0) groups[k].km = true; });
    order.forEach(function (k) {
      var g = groups[k], o = D.odo[k], ik = IKON_OBJ[k] || '🔧';
      h += '<div class="rmh-grp"><div class="rmh-grp-h"><b>' + ik + ' ' + esc(g.nama) + '</b>'
        + (g.km ? '<button class="rmh-km" data-r="odo" data-k="' + k + '" data-n="' + esc(g.nama) + '">' + (o && o.km != null ? (+o.km).toLocaleString('id-ID') + ' km' : 'isi km') + ' ✎</button>' : '') + '</div>';
      g.items.forEach(function (p) {
        var s = p._s, sub = [];
        if (+p.blnInt > 0) sub.push('tiap ' + p.blnInt + ' bulan'); if (+p.kmInt > 0) sub.push('tiap ' + (+p.kmInt).toLocaleString('id-ID') + ' km');
        if (p.terakhir) sub.push('terakhir ' + shortDate(p.terakhir));
        h += '<div class="rmh-item lv' + s.level + '"><button class="rmh-body" data-r="pedit" data-id="' + p.id + '"><span class="rmh-m"><b>' + esc(p.tugas) + '</b><small>' + esc(sub.join(' · ')) + '</small></span></button>'
          + '<div class="rmh-r">' + badge(s.level, s.txt) + '<button class="rmh-do" data-r="pselesai" data-id="' + p.id + '">✓ Selesai</button></div></div>';
      });
      h += '</div>';
    });
    return h + '<button class="rmh-ghost" data-r="ppreset">📋 Tambah dari contoh</button>';
  }

  function stokHabis() {
    var out = [];
    try { if (typeof bahanData !== 'undefined') Object.keys(bahanData).forEach(function (n) { if (bahanData[n] === false) out.push(n); }); } catch (e) {}
    return out;
  }
  function renderBelanja() {
    var items = Object.keys(D.belanja).map(function (id) { var b = D.belanja[id]; b.id = id; return b; })
      .sort(function (a, b) { return (!!a.dibeli - !!b.dibeli) || ((a.ts || 0) - (b.ts || 0)); });
    var open = items.filter(function (b) { return !b.dibeli; }).length, done = items.length - open, h = '';
    h += '<div class="rmh-qa"><input id="rmh-qa" type="text" placeholder="Tambah barang… (mis. beras 5 kg)" autocomplete="off" enterkeyhint="done"><button data-r="badd" aria-label="Tambah">＋</button></div>';
    var sh = stokHabis().filter(function (n) { return !items.some(function (b) { return !b.dibeli && String(b.nama).toLowerCase() === n.toLowerCase(); }); });
    if (sh.length) h += '<button class="rmh-ghost wide" data-r="bstok">📦 Ambil ' + sh.length + ' bahan yang habis dari Stok</button>';
    if (!items.length) return h + '<div class="keu-empty"><div>🛒</div><b>Daftar belanja kosong</b><p>Ketik barang di atas. Bahan yang ditandai habis di tab Menu bisa diambil otomatis.</p></div>';
    h += '<div class="rmh-sec">' + open + ' perlu dibeli' + (done ? ' · ' + done + ' sudah' : '') + '</div><div class="rmh-list">';
    items.forEach(function (b) {
      h += '<div class="rmh-shop' + (b.dibeli ? ' done' : '') + '"><button class="rmh-chk" data-r="bcek" data-id="' + b.id + '" aria-label="Tandai">' + (b.dibeli ? '✓' : '') + '</button><span class="rmh-sn">' + esc(b.nama) + (b.stok ? ' <i>dari stok</i>' : '') + '</span><button class="rmh-x" data-r="bhapus" data-id="' + b.id + '" aria-label="Hapus">✕</button></div>';
    });
    h += '</div>';
    if (done) h += '<button class="rmh-ghost wide" data-r="bbersih">🧹 Hapus yang sudah dibeli</button>';
    return h;
  }

  function renderRumah() {
    var root = $('rmh-root'); if (!root) return;
    var couple = isCouple();
    if (!couple && st.sub === 'tagihan') st.sub = 'perawatan';
    var act = document.activeElement, keep = null;
    if (act && act.id === 'rmh-qa') keep = { v: act.value, s: act.selectionStart };
    var tabs = [['tagihan', '🧾 Tagihan'], ['perawatan', '🔧 Perawatan'], ['belanja', '🛒 Belanja']];
    var h = '<div class="fin-tab-bar rmh-tabs">';
    tabs.forEach(function (t) { if (t[0] === 'tagihan' && !couple) return; h += '<button class="fin-tab' + (st.sub === t[0] ? ' active' : '') + '" data-r="sub" data-v="' + t[0] + '">' + t[1] + '</button>'; });
    h += '</div>';
    h += st.sub === 'tagihan' ? renderTagihan() : st.sub === 'perawatan' ? renderPerawatan() : renderBelanja();
    root.innerHTML = h;
    if (keep) { var q = $('rmh-qa'); if (q) { q.value = keep.v; q.focus(); try { q.setSelectionRange(keep.s, keep.s); } catch (e) {} } }
  }

  /* ---------- tampilan: Finansial (Anggaran & Tabungan) ---------- */
  function renderAnggaran() {
    var el = $('rmh-anggaran'); if (!el) return;
    var ms = spentMonth(), cats = katList(), h = '', totL = 0, totS = 0, any = false;
    cats.forEach(function (c) {
      var a = D.anggaran[slug(c[0])], lim = a ? +a.limit || 0 : 0;
      if (lim > 0) { any = true; totL += lim; totS += ms.kat[c[0]] || 0; }
    });
    h += '<div class="keu-total"><div class="keu-total-l">Anggaran ' + BULAN[new Date().getMonth()] + '</div><div class="keu-total-v' + (totL - totS < 0 ? ' neg' : '') + '">' + (any ? rp(totL - totS) : 'Belum diatur') + '</div><div class="keu-total-s">' + (any ? 'sisa dari ' + rp(totL) + ' · terpakai ' + rp(totS) : 'Atur batas per kategori supaya pengeluaran terkendali') + '</div></div>';
    h += '<button class="rmh-add" data-r="aatur">⚙️ Atur anggaran per kategori</button>';
    if (any) {
      h += '<div class="keu-sec">Per kategori</div><div class="rmh-list">';
      cats.forEach(function (c) {
        var a = D.anggaran[slug(c[0])], lim = a ? +a.limit || 0 : 0; if (!(lim > 0)) return;
        var sp = ms.kat[c[0]] || 0, pct = Math.round(sp / lim * 100), lv = pct >= 100 ? 0 : pct >= 80 ? 1 : 2;
        h += '<div class="rmh-bud lv' + lv + '"><div class="rmh-bud-t"><span>' + c[1] + ' <b>' + esc(c[0]) + '</b></span><em>' + pct + '%</em></div><div class="rmh-bar"><i style="width:' + Math.min(pct, 100) + '%"></i></div><div class="rmh-bud-s">' + rp(sp) + ' dari ' + rp(lim) + ' · ' + (lim - sp >= 0 ? 'sisa ' + rp(lim - sp) : '<b>lebih ' + rp(sp - lim) + '</b>') + '</div></div>';
      });
      h += '</div>';
      var lain = 0; cats.forEach(function (c) { var a = D.anggaran[slug(c[0])]; if (!a || !(+a.limit > 0)) lain += ms.kat[c[0]] || 0; });
      if (lain > 0) h += '<p class="rmh-note">Pengeluaran tanpa anggaran bulan ini: ' + rp(lain) + '</p>';
    } else h += '<div class="keu-empty"><div>📏</div><b>Belum ada anggaran</b><p>Pilih kategori yang ingin dibatasi, mis. Makan dan Belanja. Pengeluaran dari tab Dompet akan terhitung otomatis.</p></div>';
    el.innerHTML = h;
  }

  function renderTabungan() {
    var el = $('rmh-tabungan'); if (!el) return;
    var list = Object.keys(D.tabungan).map(function (id) { var t = D.tabungan[id]; t.id = id; return t; }), h = '', all = 0;
    list.forEach(function (t) { all += sumSetor(t); });
    h += '<div class="keu-total"><div class="keu-total-l">Total tabungan tujuan</div><div class="keu-total-v">' + rp(all) + '</div><div class="keu-total-s">' + list.length + ' tujuan</div></div>';
    h += '<button class="rmh-add" data-r="kbaru">＋ Tujuan tabungan baru</button>';
    if (!list.length) {
      h += '<div class="keu-empty"><div>🎯</div><b>Belum ada tujuan</b><p>Mulai dari yang paling penting:</p><div class="keu-quick">'
        + '<button data-r="kcepat" data-n="Dana darurat" data-i="🛟">🛟 Dana darurat</button><button data-r="kcepat" data-n="Renovasi atap" data-i="🏠">🏠 Renovasi atap</button><button data-r="kcepat" data-n="Pendidikan anak" data-i="🎓">🎓 Pendidikan anak</button></div></div>';
    } else {
      h += '<div class="rmh-list">';
      list.forEach(function (t) {
        var got = sumSetor(t), tgt = +t.target || 0, pct = tgt ? Math.min(100, Math.round(got / tgt * 100)) : 0, extra = '';
        if (tgt && got >= tgt) extra = '🎉 Target tercapai';
        else if (tgt && t.tenggat) {
          var mLeft = Math.max(1, Math.round(diffDays(t.tenggat, today()) / 30));
          extra = diffDays(t.tenggat, today()) < 0 ? 'Tenggat lewat · kurang ' + rp(tgt - got) : 'Sisihkan ±' + rp((tgt - got) / mLeft) + ' per bulan (sampai ' + shortDate(t.tenggat) + ')';
        } else if (tgt) extra = 'Kurang ' + rp(tgt - got);
        h += '<div class="rmh-sv"><div class="rmh-sv-t"><button class="rmh-body" data-r="kedit" data-id="' + t.id + '"><span class="rmh-ik">' + esc(t.ikon || '🎯') + '</span><span class="rmh-m"><b>' + esc(t.nama) + '</b><small>' + rp(got) + (tgt ? ' dari ' + rp(tgt) : '') + '</small></span></button>'
          + '<button class="rmh-do" data-r="ksetor" data-id="' + t.id + '">＋ Setor</button></div>'
          + (tgt ? '<div class="rmh-bar sv"><i style="width:' + pct + '%"></i></div><div class="rmh-bud-s"><b>' + pct + '%</b> · ' + extra + '</div>' : '<div class="rmh-bud-s">Atur target lewat ✎ supaya ada progres</div>') + '</div>';
      });
      h += '</div>';
    }
    el.innerHTML = h;
  }

  /* ---------- pengingat di Beranda ---------- */
  function remindItems() {
    var out = [];
    if (isCouple()) {
      tagihanList().forEach(function (t) { if (t._s.level < 2) out.push({ lv: t._s.level, d: t._s.days, ico: t.ikon || '🧾', title: 'Tagihan ' + t.nama, badge: tLabel(t._s, t), sub: 'tagihan' }); });
      var ms = spentMonth();
      katList().forEach(function (c) { var a = D.anggaran[slug(c[0])], lim = a ? +a.limit || 0 : 0; if (lim > 0) { var pct = Math.round((ms.kat[c[0]] || 0) / lim * 100); if (pct >= 90) out.push({ lv: pct >= 100 ? 0 : 1, d: 0, ico: c[1], title: 'Anggaran ' + c[0] + ' ' + pct + '%', badge: pct >= 100 ? 'Lewat' : 'Hampir habis', sub: 'anggaran' }); } });
    }
    rawatList().forEach(function (p) { if (p._s.level < 2) out.push({ lv: p._s.level, d: p._s.days == null ? 0 : p._s.days, ico: IKON_OBJ[slug(p.objek)] || '🔧', title: (p.objek ? p.objek + ': ' : '') + p.tugas, badge: p._s.txt.split(' · ')[0], sub: 'perawatan' }); });
    return out.sort(function (a, b) { return a.lv - b.lv || a.d - b.d; });
  }
  function renderRemind() {
    var box = $('rumah-remind'); if (!box) return;
    var it = remindItems();
    if (!it.length) { box.innerHTML = ''; return; }
    var f = it[0], more = it.slice(1, 3);
    box.innerHTML = '<button type="button" class="ag-rcard' + (f.lv === 0 ? ' soon' : '') + '" onclick="rmhOpen(\'' + f.sub + '\')"><div class="ag-rtop"><div class="ag-rico" aria-hidden="true">' + esc(f.ico) + '</div><div class="ag-rtxt"><div class="ag-rlabel">PERLU PERHATIAN</div><div class="ag-rtitle">' + esc(f.title) + '</div><div class="ag-rmeta">' + (it.length > 1 ? it.length + ' hal di Rumah &amp; Finansial' : 'Ketuk untuk membuka') + '</div></div><div class="ag-rbadge">' + esc(f.badge) + '</div></div>'
      + (more.length ? '<div class="ag-rmore">' + more.map(function (m) { return '<div class="ag-rline"><span>' + esc(m.title) + '</span><span>' + esc(m.badge) + '</span></div>'; }).join('') + '</div>' : '') + '</button>';
  }
  window.rmhOpen = function (sub) {
    if (sub === 'anggaran') { window.showView('finansial'); var b = document.querySelectorAll('.fin-tab'); for (var i = 0; i < b.length; i++) if (/Anggaran/.test(b[i].textContent)) { window.switchFinTab('anggaran', b[i]); break; } return; }
    st.sub = sub; window.showView('rumah'); renderRumah();
  };

  function renderAll() { renderRumah(); renderAnggaran(); renderTabungan(); renderRemind(); }
  window.rmhRender = renderAll;

  /* ---------- lembar isian ---------- */
  function sheet(html) {
    var s = $('rmh-sheet');
    if (!s) { s = document.createElement('div'); s.id = 'rmh-sheet'; document.body.appendChild(s); s.addEventListener('click', onClick); s.addEventListener('input', onInput); }
    s.innerHTML = html ? '<div class="keu-bg" data-r="tutup"></div><div class="keu-sh" role="dialog" aria-modal="true">' + html + '</div>' : '';
    s.classList.toggle('open', !!html);
    document.body.classList.toggle('keu-lock', !!html);
  }
  function head(title) { return '<div class="keu-sh-h"><b>' + esc(title) + '</b><button data-r="tutup" aria-label="Tutup">✕</button></div>'; }
  function lbl(t) { return '<label class="keu-l">' + t + '</label>'; }
  function money(id, val, ph) { return '<div class="keu-money"><span>Rp</span><input id="' + id + '" class="rmh-money" type="text" inputmode="numeric" placeholder="' + (ph || '0') + '" value="' + esc(fmtIn(val)) + '"></div>'; }
  function text(id, val, ph, extra) { return '<input id="' + id + '" type="text" placeholder="' + esc(ph || '') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '>'; }
  function numIn(id, val, ph, min, max) { return '<input id="' + id + '" type="number" inputmode="numeric" min="' + min + '" max="' + max + '" placeholder="' + esc(ph || '') + '" value="' + esc(val == null || val === 0 ? '' : val) + '">'; }
  function chips(name, opts, cur, icon) {
    return '<div class="' + (icon ? 'keu-ikons' : 'keu-kats') + '">' + opts.map(function (o) { var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<button type="button" class="' + (String(cur) === String(v) ? 'on' : '') + '" data-r="pick" data-n="' + name + '" data-v="' + esc(v) + '">' + esc(l) + '</button>'; }).join('') + '</div>';
  }
  function val(id) { var e = $(id); return e ? e.value : ''; }
  function onInput(e) { if (e.target.classList.contains('rmh-money')) e.target.value = fmtIn(e.target.value); }

  function draw() {
    var f = st.form; if (!f) { sheet(''); return; }
    var d = f.d, h = '';
    switch (f.type) {
      case 'tagihan':
        h = head(f.id ? 'Ubah tagihan' : 'Tagihan baru') + lbl('Nama') + text('rmh-f-nama', d.nama, 'mis. Listrik PLN') + lbl('Ikon') + chips('ikon', IKON_TAG, d.ikon, true)
          + lbl('Jumlah (boleh kosong)') + money('rmh-f-jml', d.jumlah) + lbl('Berulang') + chips('ulang', [['bulanan', 'Tiap bulan'], ['tahunan', 'Tiap tahun']], d.ulang)
          + '<div class="keu-two"><div>' + lbl('Tanggal jatuh tempo') + numIn('rmh-f-hari', d.hari, '1–31', 1, 31) + '</div>'
          + (d.ulang === 'tahunan' ? '<div>' + lbl('Bulan') + '<select id="rmh-f-bulan">' + BULAN.map(function (b, i) { return '<option value="' + (i + 1) + '"' + ((+d.bulan || 1) === i + 1 ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></div>' : '<div></div>') + '</div>'
          + '<div class="keu-btns">' + (f.id ? '<button class="keu-del" data-r="hapus">Hapus</button>' : '') + '<button class="keu-save" data-r="simpan">Simpan</button></div>';
        break;
      case 'perawatan':
        h = head(f.id ? 'Ubah perawatan' : 'Perawatan baru') + lbl('Untuk apa / siapa') + text('rmh-f-objek', d.objek, 'Vixion, Vega, Innova, Rumah…', 'list="rmh-objek"')
          + '<datalist id="rmh-objek">' + objekList().map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>'
          + lbl('Pekerjaan') + text('rmh-f-tugas', d.tugas, 'mis. Ganti oli')
          + '<div class="keu-two"><div>' + lbl('Ulangi tiap (bulan)') + numIn('rmh-f-bln', d.blnInt, 'mis. 3', 0, 120) + '</div><div>' + lbl('Atau tiap (km)') + numIn('rmh-f-kmint', d.kmInt, 'mis. 2000', 0, 200000) + '</div></div>'
          + '<div class="keu-two"><div>' + lbl('Terakhir dikerjakan') + '<input id="rmh-f-terakhir" type="date" value="' + esc(d.terakhir || today()) + '"></div><div>' + lbl('Km saat itu') + numIn('rmh-f-kmterakhir', d.kmTerakhir, 'opsional', 0, 9999999) + '</div></div>'
          + '<div class="keu-btns">' + (f.id ? '<button class="keu-del" data-r="hapus">Hapus</button>' : '') + '<button class="keu-save" data-r="simpan">Simpan</button></div>';
        break;
      case 'odo':
        h = head('Km ' + f.nama + ' sekarang') + lbl('Angka odometer') + '<div class="keu-money"><input id="rmh-f-km" class="rmh-money" type="text" inputmode="numeric" placeholder="0" value="' + esc(fmtIn(d.km)) + '"><span>km</span></div>'
          + '<div class="keu-btns"><button class="keu-save" data-r="simpan">Simpan</button></div>';
        break;
      case 'preset':
        h = head('Contoh jadwal perawatan') + '<p class="rmh-note">Pilih satu, lalu cek angkanya sebelum disimpan.</p>' + '<div class="rmh-presets">' + PRESET_RAWAT.map(function (p, i) {
          return '<button data-r="pakai" data-i="' + i + '"><b>' + (IKON_OBJ[slug(p[0])] || '🔧') + ' ' + esc(p[0]) + '</b><span>' + esc(p[1]) + '</span><small>' + (p[2] ? 'tiap ' + p[2] + ' bln' : '') + (p[3] ? (p[2] ? ' / ' : 'tiap ') + p[3].toLocaleString('id-ID') + ' km' : '') + '</small></button>'; }).join('') + '</div>';
        break;
      case 'anggaran':
        h = head('Anggaran per bulan') + '<p class="rmh-note">Kosongkan kategori yang tidak ingin dibatasi.</p>' + katList().map(function (c) { var a = D.anggaran[slug(c[0])]; return lbl(c[1] + ' ' + esc(c[0])) + money('rmh-a-' + slug(c[0]), a ? a.limit : ''); }).join('')
          + '<div class="keu-btns"><button class="keu-save" data-r="simpan">Simpan semua</button></div>';
        break;
      case 'tabungan':
        h = head(f.id ? 'Ubah tujuan' : 'Tujuan baru') + lbl('Nama tujuan') + text('rmh-f-nama', d.nama, 'mis. Dana darurat') + lbl('Ikon') + chips('ikon', IKON_TAB, d.ikon, true)
          + lbl('Target (boleh kosong)') + money('rmh-f-target', d.target) + lbl('Tenggat (opsional)') + '<input id="rmh-f-tenggat" type="date" value="' + esc(d.tenggat || '') + '">'
          + '<div class="keu-btns">' + (f.id ? '<button class="keu-del" data-r="hapus">Hapus</button>' : '') + '<button class="keu-save" data-r="simpan">Simpan</button></div>';
        break;
      case 'setor':
        var t = D.tabungan[f.id] || {}, hist = Object.keys(t.setor || {}).map(function (k) { return t.setor[k]; }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }).slice(0, 4);
        h = head(esc(t.nama || 'Tabungan')) + '<div class="keu-seg" style="grid-template-columns:1fr 1fr"><button class="' + (d.arah === 'setor' ? 'on masuk' : '') + '" data-r="pick" data-n="arah" data-v="setor">＋ Setor</button><button class="' + (d.arah === 'tarik' ? 'on keluar' : '') + '" data-r="pick" data-n="arah" data-v="tarik">－ Ambil</button></div>'
          + lbl('Jumlah') + money('rmh-f-jml', d.jumlah) + lbl('Tanggal') + '<input id="rmh-f-tgl" type="date" value="' + esc(d.tgl || today()) + '">'
          + '<div class="keu-btns"><button class="keu-save ' + (d.arah === 'tarik' ? 'keluar' : 'masuk') + '" data-r="simpan">Simpan</button></div>'
          + (hist.length ? '<div class="keu-sec">Terakhir</div>' + hist.map(function (x) { return '<div class="rmh-hist"><span>' + shortDate(x.tgl) + '</span><b class="' + (x.jumlah < 0 ? 'neg' : '') + '">' + (x.jumlah < 0 ? '−' : '+') + rp(Math.abs(x.jumlah)).replace('−', '') + '</b></div>'; }).join('') : '');
        break;
    }
    sheet(h);
  }
  function objekList() {
    var o = ['Vixion', 'Vega', 'Innova', 'Rumah'];
    Object.keys(D.perawatan).forEach(function (k) { var n = D.perawatan[k].objek; if (n && o.indexOf(n) < 0) o.push(n); });
    return o;
  }
  function readForm() {
    var f = st.form; if (!f) return; var d = f.d;
    if (f.type === 'tagihan') { d.nama = val('rmh-f-nama'); d.jumlah = num(val('rmh-f-jml')); d.hari = val('rmh-f-hari'); if ($('rmh-f-bulan')) d.bulan = val('rmh-f-bulan'); }
    else if (f.type === 'perawatan') { d.objek = val('rmh-f-objek'); d.tugas = val('rmh-f-tugas'); d.blnInt = val('rmh-f-bln'); d.kmInt = val('rmh-f-kmint'); d.terakhir = val('rmh-f-terakhir'); d.kmTerakhir = val('rmh-f-kmterakhir'); }
    else if (f.type === 'tabungan') { d.nama = val('rmh-f-nama'); d.target = num(val('rmh-f-target')); d.tenggat = val('rmh-f-tenggat'); }
    else if (f.type === 'setor') { d.jumlah = num(val('rmh-f-jml')); d.tgl = val('rmh-f-tgl'); }
  }
  function simpan() {
    readForm(); var f = st.form, d = f.d, id = f.id;
    if (f.type === 'tagihan') {
      if (!d.nama.trim()) { toast('Isi nama tagihan'); return; }
      var hari = Math.min(31, Math.max(1, +d.hari || 1));
      var old = id ? D.tagihan[id] : null;
      var o = { nama: d.nama.trim(), ikon: d.ikon || '🧾', jumlah: d.jumlah || 0, ulang: d.ulang || 'bulanan', hari: hari, bulan: d.ulang === 'tahunan' ? (+d.bulan || 1) : 0, bayar: (old && old.bayar != null) ? old.bayar : null };
      put('tagihan', id || uid(), o);
    } else if (f.type === 'perawatan') {
      if (!d.tugas.trim()) { toast('Isi nama pekerjaan'); return; }
      if (!(+d.blnInt > 0) && !(+d.kmInt > 0)) { toast('Isi interval bulan atau km'); return; }
      var obj = d.objek.trim() || 'Lainnya';
      put('perawatan', id || uid(), { objek: obj, tugas: d.tugas.trim(), blnInt: +d.blnInt || 0, kmInt: +d.kmInt || 0, terakhir: d.terakhir || today(), kmTerakhir: d.kmTerakhir === '' || d.kmTerakhir == null ? null : +d.kmTerakhir });
    } else if (f.type === 'odo') {
      var km = num(val('rmh-f-km')); put('odo', f.k, { nama: f.nama, km: km, tgl: today() });
    } else if (f.type === 'anggaran') {
      katList().forEach(function (c) {
        var key = slug(c[0]), v = num(val('rmh-a-' + key));
        if (v > 0) { D.anggaran[key] = { kat: c[0], limit: v }; if (refs && !localMode.anggaran) refs.anggaran.child(key).set(D.anggaran[key]); }
        else { delete D.anggaran[key]; if (refs && !localMode.anggaran) refs.anggaran.child(key).remove(); }
      });
      if (!refs || localMode.anggaran) saveLocal();
      renderAll();
    } else if (f.type === 'tabungan') {
      if (!d.nama.trim()) { toast('Isi nama tujuan'); return; }
      var ot = id ? D.tabungan[id] : null;
      put('tabungan', id || uid(), { nama: d.nama.trim(), ikon: d.ikon || '🎯', target: d.target || 0, tenggat: d.tenggat || '', setor: ot && ot.setor ? ot.setor : {} });
    } else if (f.type === 'setor') {
      if (!d.jumlah) { toast('Isi jumlah'); return; }
      var t = D.tabungan[id]; if (!t) return; t.setor = t.setor || {};
      t.setor[uid()] = { jumlah: d.arah === 'tarik' ? -d.jumlah : d.jumlah, tgl: d.tgl || today(), ts: Date.now(), oleh: window.currentRole || '' };
      put('tabungan', id, t);
    }
    st.form = null; draw();
  }

  /* ---------- aksi ---------- */
  function onClick(e) {
    var b = e.target.closest('[data-r]'); if (!b) return;
    var a = b.getAttribute('data-r'), id = b.getAttribute('data-id');
    switch (a) {
      case 'sub': st.sub = b.getAttribute('data-v'); renderRumah(); break;
      case 'tutup': st.form = null; draw(); break;
      case 'simpan': simpan(); break;
      case 'hapus': if (st.form && st.form.id) { var tp = st.form.type === 'tagihan' ? 'tagihan' : st.form.type === 'perawatan' ? 'perawatan' : 'tabungan'; if (window.confirm('Hapus data ini? Tidak bisa dibatalkan.')) { del(tp, st.form.id); st.form = null; draw(); } } break;
      case 'pick': readForm(); st.form.d[b.getAttribute('data-n')] = b.getAttribute('data-v'); draw(); break;
      /* tagihan */
      case 'tbaru': st.form = { type: 'tagihan', d: { ulang: 'bulanan', ikon: '🧾', hari: '' } }; draw(); break;
      case 'tcepat': st.form = { type: 'tagihan', d: { nama: b.getAttribute('data-n'), ikon: b.getAttribute('data-i'), ulang: /Pajak/.test(b.getAttribute('data-n')) ? 'tahunan' : 'bulanan', hari: '' } }; draw(); break;
      case 'tedit': var t = D.tagihan[id]; if (t) { st.form = { type: 'tagihan', id: id, d: { nama: t.nama, ikon: t.ikon, jumlah: t.jumlah, ulang: t.ulang || 'bulanan', hari: t.hari, bulan: t.bulan } }; draw(); } break;
      case 'tbayar': var tb = D.tagihan[id]; if (tb) { var s = tStat(tb); tb.bayar = s.per; put('tagihan', id, tb); toast('✓ ' + tb.nama + ' ditandai lunas'); } break;
      /* perawatan */
      case 'pbaru': st.form = { type: 'perawatan', d: { objek: '', tugas: '', blnInt: '', kmInt: '', terakhir: today(), kmTerakhir: '' } }; draw(); break;
      case 'ppreset': st.form = { type: 'preset', d: {} }; draw(); break;
      case 'pakai': var pr = PRESET_RAWAT[+b.getAttribute('data-i')], o0 = D.odo[slug(pr[0])];
        st.form = { type: 'perawatan', d: { objek: pr[0], tugas: pr[1], blnInt: pr[2] || '', kmInt: pr[3] || '', terakhir: today(), kmTerakhir: o0 && o0.km != null ? o0.km : '' } }; draw(); break;
      case 'pedit': var p = D.perawatan[id]; if (p) { st.form = { type: 'perawatan', id: id, d: { objek: p.objek, tugas: p.tugas, blnInt: p.blnInt || '', kmInt: p.kmInt || '', terakhir: p.terakhir, kmTerakhir: p.kmTerakhir == null ? '' : p.kmTerakhir } }; draw(); } break;
      case 'pselesai': var ps = D.perawatan[id]; if (ps) { var od = D.odo[slug(ps.objek)]; ps.terakhir = today(); if (+ps.kmInt > 0 && od && od.km != null) ps.kmTerakhir = +od.km; put('perawatan', id, ps); toast('✓ ' + ps.tugas + ' dicatat selesai'); } break;
      case 'odo': var k = b.getAttribute('data-k'); st.form = { type: 'odo', k: k, nama: b.getAttribute('data-n'), d: { km: D.odo[k] ? D.odo[k].km : '' } }; draw(); break;
      /* belanja */
      case 'badd': addBelanja(); break;
      case 'bcek': var bi = D.belanja[id]; if (bi) { bi.dibeli = !bi.dibeli; put('belanja', id, bi);
        if (bi.dibeli && bi.stok) { try { if (typeof saveBahanItem === 'function') { saveBahanItem(bi.nama, true); if (typeof renderBahanGrid === 'function') renderBahanGrid(); } } catch (x) {} } } break;
      case 'bhapus': del('belanja', id); break;
      case 'bbersih': Object.keys(D.belanja).forEach(function (i) { if (D.belanja[i].dibeli) del('belanja', i); }); break;
      case 'bstok':
        var ada = {}; Object.keys(D.belanja).forEach(function (i) { if (!D.belanja[i].dibeli) ada[String(D.belanja[i].nama).toLowerCase()] = 1; });
        var n = 0; stokHabis().forEach(function (nm) { if (!ada[nm.toLowerCase()]) { put('belanja', uid(), { nama: nm, dibeli: false, stok: true, ts: Date.now() + n, oleh: window.currentRole || '' }); n++; } });
        toast(n + ' bahan ditambahkan'); break;
      /* anggaran & tabungan */
      case 'aatur': st.form = { type: 'anggaran', d: {} }; draw(); break;
      case 'kbaru': st.form = { type: 'tabungan', d: { ikon: '🎯', nama: '', target: '', tenggat: '' } }; draw(); break;
      case 'kcepat': st.form = { type: 'tabungan', d: { ikon: b.getAttribute('data-i'), nama: b.getAttribute('data-n'), target: '', tenggat: '' } }; draw(); break;
      case 'kedit': var kt = D.tabungan[id]; if (kt) { st.form = { type: 'tabungan', id: id, d: { nama: kt.nama, ikon: kt.ikon, target: kt.target, tenggat: kt.tenggat } }; draw(); } break;
      case 'ksetor': st.form = { type: 'setor', id: id, d: { arah: 'setor', jumlah: '', tgl: today() } }; draw(); break;
    }
  }
  function addBelanja() {
    var q = $('rmh-qa'); if (!q) return; var v = q.value.trim(); if (!v) { q.focus(); return; }
    var dup = Object.keys(D.belanja).some(function (i) { return !D.belanja[i].dibeli && String(D.belanja[i].nama).toLowerCase() === v.toLowerCase(); });
    if (dup) { toast('Sudah ada di daftar'); return; }
    q.value = ''; put('belanja', uid(), { nama: v, dibeli: false, ts: Date.now(), oleh: window.currentRole || '' });
    var q2 = $('rmh-qa'); if (q2) q2.focus();
  }

  document.addEventListener('click', function (e) {
    var inRumah = e.target.closest && (e.target.closest('#rmh-root') || e.target.closest('#rmh-tabungan') || e.target.closest('#rmh-anggaran'));
    if (inRumah) onClick(e);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'rmh-qa') { e.preventDefault(); addBelanja(); } });
  document.addEventListener('rumara-unlocked', function () { renderAll(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderAll); else renderAll();
  setInterval(renderRemind, 60 * 60 * 1000);
})();
