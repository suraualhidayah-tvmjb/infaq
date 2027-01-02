'use strict';
// Angka dan senarai penyumbang dibaca daripada Excel kutipan; data.json dan derma.json ialah simpanan jika Excel tidak dapat dibaca.
const $ = (s, a = document) => a.querySelector(s), $$ = (s, a = document) => [...a.querySelectorAll(s)];
const AKAUN = '01041010029289';
const LOT = 50;
// Pada laman sebenar video dimainkan di sini. Pratonton menyekat YouTube, jadi video dibuka di YouTube.
const LAMAN_SEBENAR = location.hostname.endsWith('github.io');
const rm = n => 'RM' + n.toLocaleString('en-MY', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
const tarikhPendek = t => { const [, b, h] = t.split('-'); return +h + ' ' + BULAN[b - 1]; };
function masa12(m) {
  if (!m) return '-';
  const [j, n] = m.split(':').map(Number);
  const w = j < 12 ? 'pagi' : j < 14 ? 'tgh' : j < 19 ? 'ptg' : 'mlm';
  return (j % 12 || 12) + ':' + String(n).padStart(2, '0') + ' ' + w;
}
let masaPesan;
function pesan(teks) {
  const p = $('#pesan');
  // lapisan popover supaya pesanan kelihatan di atas tetingkap
  if (p.hidePopover) { if (p.matches(':popover-open')) p.hidePopover(); p.textContent = teks; p.showPopover(); }
  else { p.textContent = teks; p.hidden = false; }
  clearTimeout(masaPesan);
  masaPesan = setTimeout(() => { if (p.hidePopover) p.hidePopover(); else p.hidden = true; }, 3500);
}

/* angka kutipan: jumlah terkini daripada Excel kutipan (KUTIPAN_API). Sementara menunggu, angka disorok supaya jumlah lama tidak
   disangka jumlah terkini. Jika Excel lambat atau gagal, angka simpanan dipaparkan dengan tajuk "Jumlah setakat <tarikh>". */
let langsung = null, simpanan = 0;
/* roda nombor: setiap angka berpusing di tempatnya sebaik laman dibuka dan berhenti pada jumlah terkini, semuanya dalam 3 saat.
   Jika Excel belum menjawab, angka terakhir yang diketahui dipaparkan dahulu dan hanya angka yang berubah berpusing sekali lagi. */
const TEMPOH_NAIK = 3000, TEMPOH_HENTI = 800, LAJU = 13; // milisaat; LAJU: angka sesaat semasa berpusing
let sasaran = null, nilaiPapar = 0, bingkaiNaik = 0, mulaNaik = 0, roda = [], menuju = null;
const kurangGerak = matchMedia('(prefers-reduced-motion: reduce)').matches;
const menunggu = () => document.documentElement.classList.contains('muat');
let lebarAngka = null;
function ukurAngka() { // lebar setiap angka dalam em, supaya jarak akhir sama dengan tulisan biasa
  const e = buatRoda('span', 'ukur'), p = $('#terkumpul').parentElement, saiz = parseFloat(getComputedStyle(p).fontSize);
  p.append(e);
  lebarAngka = [...'0123456789'].map(a => { e.textContent = a.repeat(10); return e.getBoundingClientRect().width / 10 / saiz; });
  e.remove();
}
function buatRoda(nama, kelas, teks) { const e = document.createElement(nama); e.className = kelas; if (teks) e.textContent = teks; return e; }
// susun roda bagi teks seperti "RM31,126"; roda sedia ada meneruskan pusingannya
function susunRoda(teks) {
  const lama = roda; roda = [];
  if (!lebarAngka) ukurAngka();
  const lebar = Math.max(...lebarAngka);
  $('#terkumpul').replaceChildren(...['RM', ...teks.replace('RM', '')].map(a => {
    if (!/\d/.test(a)) return buatRoda('span', 'tetap', a);
    const e = buatRoda('span', 'roda'), jalur = buatRoda('span', 'jalur-angka');
    jalur.append(...[...'01234567890'].map(n => buatRoda('i', '', n)));
    e.append(jalur); e.style.width = lebar + 'em';
    const i = roda.length;
    roda.push({ e, jalur, angka: +a, p: lama[i] ? lama[i].p : (i * 3.7) % 10, laju: LAJU + i * 1.5 });
    return e;
  }));
}
const lukisRoda = r => { r.jalur.style.transform = 'translateY(' + -(r.p % 10) / 11 * 100 + '%)'; };
// kutipan mengisi Fasa 1 dahulu, kemudian fasa di atasnya; bar mengikut nombor yang sedang bergerak
const isiFasa = (n, i) => {
  const lebih = Math.max(0, n - FASA.slice(0, i).reduce((a, f) => a + f.kos, 0));
  return FASA[i].kos ? Math.min(FASA[i].kos, lebih) : lebih;
};
const lukisBar = n => {
  nilaiPapar = n;
  $$('.m-fasa').forEach(e => {
    const kos = FASA[e.dataset.i].kos, isi = isiFasa(n, +e.dataset.i), p = kos ? isi / kos * 100 : 0;
    $('i', e).style.width = p > 0 ? 'max(.85rem, ' + p + '%)' : '0';
    if (!e.classList.contains('cukup')) $('em', e).textContent = kos || !isi ? Math.floor(p) + '%' : '';
  });
};
function susunFasa(t) {
  const bulat = n => Math.round(n * 100) / 100, bil = n => n.toLocaleString('en-MY') + ' lot';
  let buka = 2; // Fasa 1 dan Fasa 2 sentiasa kelihatan
  while (buka < FASA.length && FASA[buka - 1].kos && isiFasa(t, buka - 1) >= FASA[buka - 1].kos * BUKA_FASA) buka++;
  const aktif = Math.min(buka - 1, FASA.filter((f, i) => f.kos && isiFasa(t, i) >= f.kos).length); // fasa yang sedang diisi: angka lot dibesarkan
  const senarai = FASA.slice(0, buka).map((f, i) => {
    const isi = bulat(isiFasa(t, i)), cukup = f.kos > 0 && isi >= f.kos;
    const kiri = '<b>' + rm(isi) + '</b> / ' + (f.kos ? rm(f.kos) + (f.anggaran ? '*' : '') : 'anggaran menyusul');
    const kanan = !f.kos ? (isi ? '' : 'Baru dibuka')
      : i === aktif ? 'kurang <b>' + rm(bulat(f.kos - isi)) + '</b>' : '<b>' + bil(Math.ceil(f.kos / LOT)) + '</b> diperlukan';
    const sudah = Math.floor(isi / LOT), kira = (n, teks) => '<div><dd><b>' + n.toLocaleString('en-MY') + '</b> lot</dd><dt>' + teks + '</dt></div>';
    const lot = i === aktif && f.kos ? '<dl class="m-lot">' + kira(sudah, 'Telah diwaqafkan') + kira(Math.ceil(f.kos / LOT) - sudah, 'Masih diperlukan') + '</dl>' : '';
    return { nama: f.nama, cukup, html: '<div class="m-fasa' + (cukup ? ' cukup' : '') + '" data-i="' + i + '"><p><span>Fasa ' + (i + 1) + ': <b>' + f.nama + '</b>'
      + (cukup ? ' <small>' + rm(f.kos) + (f.anggaran ? '*' : '') + '</small>' : '') + '</span><em>'
      + (cukup ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>Cukup' : '') + '</em></p>'
      + '<div class="m-bar" aria-hidden="true"><i style="width:0"></i></div>'
      + (cukup ? '' : '<p class="m-baki"><span>' + kiri + '</span><span>' + kanan + '</span></p>' + lot) + '</div>' };
  });
  $('#fasa').innerHTML = senarai.map(x => x.html).reverse().join('');
  const baki = senarai.filter(x => !x.cukup);
  $('#tajuk').textContent = FASA[aktif].tajuk;
  $('#guna-lot').textContent = (baki.length > 1 ? '' : 'untuk ') + baki.map(x => x.nama.toLowerCase()).join(' dan ');
  $('#catatan').textContent = 'Lot Fasa ' + (aktif + 1);
}
// sementara Excel disemak: roda terus berpusing, bar berhenti di bawah 92% angka simpanan
function putarAwal(had) {
  if (kurangGerak || !(had > 0)) return;
  cancelAnimationFrame(bingkaiNaik);
  mulaNaik = 0; nilaiPapar = 0; menuju = null;
  susunRoda('RM00,000');
  document.documentElement.classList.add('naik');
  let dulu = 0;
  const langkah = w => {
    mulaNaik = mulaNaik || w;
    const dt = dulu ? Math.min(.05, (w - dulu) / 1000) : 0; dulu = w;
    roda.forEach(r => { r.p += r.laju * dt; lukisRoda(r); });
    lukisBar(had * .92 * (1 - Math.exp((mulaNaik - w) / 1800)));
    bingkaiNaik = requestAnimationFrame(langkah);
  };
  bingkaiNaik = requestAnimationFrame(langkah);
}
function naikkan() {
  const s = sasaran;
  if (menuju === s.akhir) return; // sedang ke sana atau sudah sampai
  menuju = s.akhir;
  cancelAnimationFrame(bingkaiNaik);
  if (kurangGerak) { lukisBar(s.akhir); $('#terkumpul').textContent = rm(s.akhir); return; }
  if (nilaiPapar > s.akhir) nilaiPapar = 0;
  const dari = nilaiPapar, tempoh = Math.max(TEMPOH_HENTI, TEMPOH_NAIK - (mulaNaik ? performance.now() - mulaNaik : 0));
  susunRoda(rm(s.akhir)); roda.forEach(lukisRoda);
  const akhir = roda.length - 1;
  roda.forEach((r, i) => {
    r.masa = tempoh * (akhir ? .5 + .5 * i / akhir : 1); r.dari = r.p;
    // jarak dipilih supaya roda perlahan daripada laju semasa dan berhenti tepat pada angkanya
    const j = r.p + r.laju * r.masa / 3000;
    r.ke = r.angka + 10 * Math.max(Math.ceil((r.p - r.angka) / 10 - 1e-6), Math.round((j - r.angka) / 10));
  });
  let mula = 0;
  const langkah = w => {
    mula = mula || w;
    const lalu = w - mula, x = Math.min(1, lalu / tempoh);
    roda.forEach(r => {
      const y = Math.min(1, lalu / r.masa);
      r.p = r.dari + (r.ke - r.dari) * (1 - (1 - y) ** 3); lukisRoda(r);
      if (y > .8) r.e.style.width = lebarAngka[r.angka] + 'em';
    });
    lukisBar(x < 1 ? dari + (s.akhir - dari) * (1 - (1 - x) ** 3) : s.akhir);
    if (x < 1) bingkaiNaik = requestAnimationFrame(langkah);
    else setTimeout(() => { if (menuju === s.akhir && sasaran.akhir === s.akhir) $('#terkumpul').textContent = rm(s.akhir); }, 350);
  };
  bingkaiNaik = requestAnimationFrame(langkah);
}
{
  const n = e => Number(e.textContent.replace(/[^\d.]/g, ''));
  if (menunggu()) putarAwal(n($('#terkumpul')));
}
const mulaLaman = performance.now();
function paparKutipan(t, k, tarikh, lama) {
  if (!(t > 0 && k > 0)) return false;
  $('#tajuk-papan').textContent = lama ? 'Jumlah setakat ' + String(tarikh).split(',')[0] : 'Jumlah terkumpul';
  $('#tarikh').textContent = tarikh;
  FASA[0].kos = k;
  susunFasa(t); lukisBar(nilaiPapar);
  sasaran = { akhir: t };
  if (!menunggu()) naikkan();
  return true;
}
// hari terkini yang ada sekurang-kurangnya 10 infaq, daripada senarai sebenar
function paparHari(senarai) {
  const hari = {};
  senarai.forEach(d => { (hari[d.tarikh] = hari[d.tarikh] || []).push(d.rm); });
  const t = Object.keys(hari).sort().reverse().find(x => hari[x].length >= 10);
  if (!t) return;
  const [, b, h] = t.split('-');
  $('#hari-bil').textContent = hari[t].length + ' infaq pada ' + +h + ' ' + BULAN_PENUH[b - 1];
  $('#hari-rm').textContent = 'berjumlah ' + rm(Math.round(hari[t].reduce((a, n) => a + n * 100, 0)) / 100);
}
const ambilJson = (u, o) => fetch(u, o).then(r => r.ok ? r.json() : Promise.reject());
const INGAT = 'kutipan-terakhir';
function kutipanExcel(jawapan) {
  return (jawapan ? jawapan.then(r => r.ok ? r.json() : Promise.reject()) : ambilJson(KUTIPAN_API + '?data=json')).then(d => {
    // jumlah yang lebih rendah daripada data.json bermakna Excel sedang ditukar atau tidak lengkap, jadi angka simpanan kekal
    if (!(Number(d.jumlah) >= simpanan && paparKutipan(Number(d.jumlah), Number(d.kos), d.kemasKiniTeks))) throw Error('tidak lengkap');
    langsung = d.senarai.map(x => ({ tarikh: x.tarikh, masa: x.masa, nama: x.nama, rm: x.jumlah }));
    paparHari(langsung);
    try { localStorage.setItem(INGAT, JSON.stringify({ t: d.jumlah, k: d.kos, tarikh: d.kemasKiniTeks, bil: $('#hari-bil').textContent, rm: $('#hari-rm').textContent })); } catch {}
    dedah();
  });
}
const dedah = () => { if (!menunggu()) return; document.documentElement.classList.remove('muat'); if (sasaran) naikkan(); };
let siapKutipan;
const kutipanSedia = new Promise(r => { siapKutipan = r; }); // senarai penyumbang menunggu ini supaya sama dengan jumlah
/* kaunter pelawat: satu peranti dikira sekali sehari. Yang disimpan hanya tarikh, dalam pelayar pelawat sendiri */
function kiraPelawat() {
  const hari = new Date().toDateString();
  let baharu = 1;
  try { if (localStorage.getItem('lawatan') === hari) baharu = 0; } catch {}
  return ambilJson(KUTIPAN_API + '?lawatan=' + baharu).then(r => {
    try { localStorage.setItem('lawatan', hari); } catch {}
    if (r.pelawat) {
      $('#pelawat').textContent = r.pelawat.toLocaleString('en-MY') + ' pelawat sejak ' + r.sejak;
      $('#pelawat').hidden = false;
    }
    if (r.basi) return kutipanExcel(); // Excel baru ditukar
  });
}
const adaExcel = LAMAN_SEBENAR && KUTIPAN_API;
ambilJson('data.json', { cache: 'no-store' }).then(d => {
  simpanan = Number(d.terkumpul);
  let a = { t: simpanan, k: Number(d.kos), tarikh: d.kemas_kini }; // pelawat ulang: angka terakhir yang dilihat, jika lebih baharu
  try { const b = JSON.parse(localStorage.getItem(INGAT)); if (adaExcel && b && b.t > a.t) a = b; } catch {}
  if (!langsung) {
    paparKutipan(a.t, a.k, a.tarikh, adaExcel);
    if (a.bil) { $('#hari-bil').textContent = a.bil; $('#hari-rm').textContent = a.rm; }
  }
}).catch(() => {}).then(() => {
  if (!adaExcel) { dedah(); return siapKutipan(); }
  setTimeout(dedah, Math.max(0, TEMPOH_NAIK - TEMPOH_HENTI - (performance.now() - mulaLaman)));
  setTimeout(siapKutipan, 8000);
  return kutipanExcel(window.kutipanAwal).catch(() => kutipanExcel()).catch(() => {}).then(() => { dedah(); siapKutipan(); return kiraPelawat(); });
}).catch(() => {});

/* kembali ke laman selepas seminit atau lebih (tab lama di telefon): semak Excel dan putar semula */
let ditinggal = 0;
function putarSemula() {
  if (!sasaran || menunggu()) return;
  putarAwal(sasaran.akhir);
  if (!adaExcel) { setTimeout(naikkan, 800); return; }
  const s = sasaran;
  kutipanExcel().catch(() => { sasaran = s; naikkan(); });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ditinggal = Date.now();
  else if (ditinggal && Date.now() - ditinggal > 60000) putarSemula();
});

/* menu telefon */
const menu = $('#menu'), bukaMenu = $('#buka-menu');
const tetapMenu = b => { menu.classList.toggle('buka', b); bukaMenu.setAttribute('aria-expanded', b); bukaMenu.textContent = b ? 'Tutup' : 'Menu'; };
bukaMenu.onclick = () => tetapMenu(!menu.classList.contains('buka'));
menu.addEventListener('click', e => { if (e.target.closest('a')) tetapMenu(false); });

/* tetingkap */
function buka(d) { d.showModal(); document.body.classList.add('kunci'); }
$$('dialog').forEach(d => {
  d.addEventListener('close', () => document.body.classList.remove('kunci'));
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-tutup]')) d.close(); });
});
$$('[data-qr]').forEach(b => b.onclick = () => buka($('#kod-qr')));
/* salin nombor akaun dan simpan QR */
$$('[data-salin]').forEach(b => b.onclick = async () => {
  try { await navigator.clipboard.writeText(AKAUN); pesan('Nombor akaun disalin'); }
  catch { pesan('Tekan lama pada nombor akaun untuk menyalin'); }
});
$$('[data-simpan]').forEach(a => a.addEventListener('click', e => {
  if (!LAMAN_SEBENAR) { e.preventDefault(); pesan('Dalam pratonton, tekan lama pada kod QR untuk menyimpannya'); }
}));

/* minta resit: RESIT_API ditetapkan dalam tetapan.js */
const HAD_SLIP = 8 * 1024 * 1024;
const borang = $('#borang-resit'), slip = $('#r-slip');
// Laman sebenar tanpa pautan penyimpanan: butang disorok supaya tiada permohonan yang hilang
const simulasi = !LAMAN_SEBENAR;
// Selepas log masuk: bar atas mendapat Dokumen, Solat melimpah dan Log keluar, dan garis masa mendapat pautan dokumen.
// Senarai dan isi dokumen diminta daripada pelayan dengan sesi; tiada apa-apa tentangnya disimpan dalam laman ini.
const pautanMasuk = $('.masuk-ajk');
function bacaSesi() {
  try { const s = JSON.parse(sessionStorage.getItem('bendahari')) || {}; return s.token && Date.now() - s.guna < 15 * 6e4 ? s : {}; } catch { return {}; }
}
function tamatSesi() { try { sessionStorage.removeItem('bendahari'); sessionStorage.removeItem('kunci-dok'); sessionStorage.removeItem('senarai-dokumen'); } catch { /* tiada simpanan */ } semakSesi(); }
async function mintaSesi(aksi, s) {
  return (await fetch(RESIT_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ aksi, token: s.token }) })).json();
}
let tokenDokumen = '', failDok = null, langkahAwam = null;
function semakSesi() {
  const s = simulasi ? {} : bacaSesi();
  document.documentElement.classList.toggle('ada-sesi', !!s.token);
  $('#m-dokumen').hidden = $('#m-melimpah').hidden = !s.dokumen;
  $('#m-permohonan').hidden = !s.token;
  $('#m-rekod').hidden = !s.token || s.peranan !== 'bendahari';
  pautanMasuk.classList.toggle('sedang-masuk', !!s.token);
  if (s.token) pautanMasuk.replaceChildren(buat('b', '', s.dokumen ? 'Admin' : 'Bendahari'), ' ', buat('small', '', 'Log keluar'));
  else pautanMasuk.textContent = 'Log masuk';
  const t = s.dokumen ? s.token : '';
  if (t !== tokenDokumen) { tokenDokumen = t; failDok = null; statusDok(''); if (t) { failDok = bacaSenarai(t); ambilSenaraiDokumen(s); } else { buangSenarai(); buangBingkai(); } lukisGarisMasa(); }
}
// Senarai (nama fail sahaja) disimpan dalam tab ini sehingga log keluar, supaya pautan terus keluar apabila kembali ke muka depan
function bacaSenarai(t) { try { const x = JSON.parse(sessionStorage.getItem('senarai-dokumen')); return x && x.token === t ? x.fail : null; } catch { return null; } }
function buangSenarai() { try { sessionStorage.removeItem('senarai-dokumen'); } catch { /* tiada simpanan */ } }
function statusDok(teks, cuba) {
  const e = $('#status-dok'); e.hidden = !teks; e.replaceChildren(teks);
  if (cuba) { const b = buat('button', '', 'Cuba lagi'); b.onclick = cuba; e.append(' ', b); }
}
async function ambilSenaraiDokumen(s) {
  if (!failDok) statusDok('Memuatkan dokumen garis masa...');
  try {
    const r = await mintaSesi('dokumen', s);
    if (tokenDokumen !== s.token) return;
    if (r.luput) { tamatSesi(); return; }
    if (!r.ok) throw 0;
    const baharu = r.kumpulan.flatMap(k => k.fail), sama = JSON.stringify(baharu) === JSON.stringify(failDok);
    failDok = baharu; statusDok('');
    try { sessionStorage.setItem('senarai-dokumen', JSON.stringify({ token: s.token, fail: baharu })); } catch { /* tiada simpanan */ }
    if (!sama) lukisGarisMasa();
  } catch { if (tokenDokumen === s.token && !failDok) statusDok('Dokumen garis masa tidak dapat dimuatkan.', () => ambilSenaraiDokumen(s)); }
}
pautanMasuk.onclick = e => {
  const s = bacaSesi();
  if (!s.token) return;
  e.preventDefault();
  mintaSesi('keluar', s).catch(() => {});
  tamatSesi(); pesan('Anda telah log keluar.');
};
// Paparan dokumen dimuat dalam bingkai tersembunyi sebaik log masuk, dan semua dokumen diambil awal di situ supaya terbuka terus apabila ditekan
let bingkaiDok = null, bingkaiSedia = false, tungguBuka = null, asalFokus = null;
function sediaBingkai() {
  if (!bingkaiDok) {
    bingkaiDok = buat('iframe'); bingkaiDok.id = 'bingkai-dokumen'; bingkaiDok.title = 'Dokumen'; bingkaiDok.allow = 'fullscreen'; bingkaiDok.hidden = true;
    bingkaiDok.src = 'admin.html#lihat'; document.body.append(bingkaiDok);
  } else if (bingkaiSedia && failDok) bingkaiDok.contentWindow.sediaFail(failDok);
}
function buangBingkai() { tutupBingkai(); if (bingkaiDok) bingkaiDok.remove(); bingkaiDok = null; bingkaiSedia = false; tungguBuka = null; }
function tutupBingkai() {
  if (!bingkaiDok || bingkaiDok.hidden) return;
  bingkaiDok.hidden = true; document.body.classList.remove('kunci'); if (asalFokus) asalFokus.focus({ preventScroll: true });
}
function lihatDokumen(fail, mula) {
  sediaBingkai(); asalFokus = document.activeElement;
  bingkaiDok.hidden = false; document.body.classList.add('kunci'); bingkaiDok.focus();
  if (bingkaiSedia) bingkaiDok.contentWindow.bentang(fail, mula); else tungguBuka = [fail, mula];
}
addEventListener('message', e => {
  if (!bingkaiDok || e.origin !== location.origin || e.source !== bingkaiDok.contentWindow) return;
  if (e.data === 'bingkai-sedia') {
    bingkaiSedia = true;
    if (tungguBuka) bingkaiDok.contentWindow.bentang(...tungguBuka);
    tungguBuka = null; if (failDok) bingkaiDok.contentWindow.sediaFail(failDok);
  } else if (e.data === 'tutup-dokumen') tutupBingkai();
  else if (e.data === 'sesi-tamat') { buangBingkai(); tamatSesi(); pesan('Sesi telah tamat. Sila log masuk semula.'); }
});
if (!simulasi && !RESIT_API) $$('[data-resit], [data-ada-resit]').forEach(e => { e.hidden = true; });
$('#pratonton-resit').hidden = !simulasi;
// dibuka dalam bingkai (pautan Apps Script lama): log masuk di tab sendiri, dengan alamat laman kelihatan
if (window.top !== window) $$('.masuk-ajk').forEach(a => { a.target = '_blank'; });
// Bingkai pratonton tidak boleh berpindah halaman, jadi contoh halaman Bendahari dibuka dalam tetingkap
if (simulasi) $$('.masuk-ajk').forEach(a => a.onclick = e => {
  e.preventDefault();
  const d = $('#halaman-ajk'), f = document.createElement('iframe');
  f.src = 'bendahari.html'; f.title = 'Halaman Bendahari';
  d.append(f); buka(d);
  d.addEventListener('close', () => f.remove(), { once: true });
});
$$('[data-resit]').forEach(b => b.onclick = () => {
  tetapMenu(false);
  if (!$('#resit-berjaya').hidden) { $('#resit-berjaya').hidden = true; borang.hidden = false; }
  $('#r-tarikh').max = new Date(Date.now() + 288e5).toISOString().slice(0, 10); // hari ini, waktu Malaysia
  buka($('#resit'));
  $('#resit').scrollTop = 0;
});
// pautan terus ke borang, digunakan oleh butang Resit pada laman Apps Script
if (location.hash === '#minta-resit' && (simulasi || RESIT_API)) $('[data-resit]').click();
function nomborTelefon() {
  const kod = $('#r-kod').value;
  let n = $('#r-telefon').value.trim();
  const penuh = n.startsWith('+');
  n = n.replace(/\D/g, '');
  if (penuh || (kod === '60' && n.startsWith('60'))) { if (!n.startsWith(kod)) return ''; n = n.slice(kod.length); }
  n = n.replace(/^0+/, '');
  return (kod === '60' ? /^1\d{8,9}$/ : /^\d{6,12}$/).test(n) && kod.length + n.length <= 15 ? '+' + kod + n : '';
}
const jumlahResit = () => $('#r-jumlah').value.replace(/^\s*rm/i, '').replace(/[\s,]/g, '');
const SEMAK = {
  nama: () => $('#r-nama').value.trim().length < 2 && 'Sila masukkan nama anda.',
  emel: () => !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($('#r-emel').value.trim()) && 'Sila masukkan emel yang betul, contoh nama@gmail.com.',
  telefon: () => !nomborTelefon() && ($('#r-kod').value === '60' ? 'Sila masukkan nombor telefon bimbit yang betul, contoh 012-345 6789.' : 'Sila masukkan nombor telefon yang betul.'),
  slip: () => {
    const f = slip.files[0];
    if (!f) return 'Sila muat naik slip transaksi.';
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(f.type)) return 'Slip mesti gambar JPG, PNG atau fail PDF.';
    return f.size > HAD_SLIP && 'Fail ini melebihi 8 MB. Sila pilih fail yang lebih kecil.';
  },
  jumlah: () => { const j = jumlahResit(); return !(/^\d+(\.\d{1,2})?$/.test(j) && +j > 0 && +j < 1e6) && 'Sila masukkan jumlah dalam angka, contoh 50 atau 50.50.'; },
  tarikh: () => { const v = $('#r-tarikh').validity; return !v.valid && (v.rangeOverflow ? 'Tarikh tidak boleh selepas hari ini.' : 'Sila pilih tarikh pindahan.'); },
  masa: () => !$('#r-masa').value && 'Sila masukkan masa yang tertera pada slip.',
};
function semakMedan(n) {
  const r = SEMAK[n]() || '';
  $('#ralat-' + n).textContent = r;
  if (r) $('#r-' + n).setAttribute('aria-invalid', 'true'); else $('#r-' + n).removeAttribute('aria-invalid');
  return !r;
}
Object.keys(SEMAK).forEach(n => {
  const m = $('#r-' + n);
  m.addEventListener('change', () => { if (m.value || m.hasAttribute('aria-invalid')) semakMedan(n); });
  m.addEventListener('input', () => { if (m.hasAttribute('aria-invalid')) semakMedan(n); });
});
$('#r-kod').onchange = () => { if ($('#r-telefon').value) semakMedan('telefon'); };
let urlSlip = '';
function tunjukSlip() {
  const f = slip.files[0], g = $('#imej-slip');
  if (urlSlip) URL.revokeObjectURL(urlSlip);
  urlSlip = f && f.type.startsWith('image/') ? URL.createObjectURL(f) : '';
  g.hidden = !urlSlip;
  if (urlSlip) g.src = urlSlip; else g.removeAttribute('src');
  $('#nama-slip').textContent = f ? f.name + ' (' + (f.size < 1e6 ? Math.max(1, Math.round(f.size / 1e3)) + ' KB' : (f.size / 1048576).toFixed(1) + ' MB') + '). Tekan untuk tukar.' : 'Pilih gambar atau PDF slip, maksimum 8 MB';
}
slip.addEventListener('change', tunjukSlip);
const keBase64 = f => new Promise((ya, tidak) => { const r = new FileReader(); r.onload = () => ya(r.result.split(',')[1]); r.onerror = tidak; r.readAsDataURL(f); });
async function hantarResit(d) {
  if (simulasi) { await new Promise(r => setTimeout(r, 700)); return { ok: true }; }
  // text/plain supaya pelayar tidak menghantar permintaan OPTIONS, yang tidak disokong oleh Apps Script
  const r = await fetch(RESIT_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...d, slip: await keBase64(slip.files[0]) }) });
  return r.json();
}
borang.onsubmit = async e => {
  e.preventDefault();
  const b = $('#hantar-resit'), salah = Object.keys(SEMAK).filter(n => !semakMedan(n));
  $('#ralat-hantar').textContent = '';
  if (b.disabled) return;
  if (salah.length) { $('#r-' + salah[0]).focus(); return; }
  const nama = $('#r-nama').value.trim(), emel = $('#r-emel').value.trim();
  b.disabled = true; b.textContent = 'Menghantar...';
  try {
    const h = await hantarResit({ nama, emel, telefon: nomborTelefon(), jumlah: jumlahResit(), tarikh: $('#r-tarikh').value, masa: $('#r-masa').value.slice(0, 5), akaun: $('#r-akaun').value.trim(), nota: $('#r-nota').value.trim(), laman: borang.elements.laman.value });
    if (!h.ok) { $('#ralat-hantar').textContent = h.ralat || 'Permohonan tidak dapat dihantar. Sila cuba lagi.'; return; }
    $('#nama-pemohon').textContent = nama;
    $('#butiran-berjaya').textContent = simulasi
      ? 'Ini contoh sahaja, tiada apa yang dihantar. Di laman sebenar, penyumbang akan melihat nombor rujukan dan makluman bahawa resit dihantar ke ' + emel + ' selepas Bendahari mengesahkan pindahan itu.'
      : 'Permohonan anda telah diterima. Nombor rujukan: ' + h.rujukan + '. Resit akan dihantar ke ' + emel + ' selepas Bendahari mengesahkan pindahan anda dalam rekod bank.';
    borang.reset(); tunjukSlip(); borang.hidden = true;
    $('#resit-berjaya').hidden = false; $('#resit-berjaya').focus(); $('#resit').scrollTop = 0;
  } catch {
    $('#ralat-hantar').textContent = 'Permohonan tidak dapat dihantar. Semak sambungan internet dan cuba lagi, atau hubungi Bendahari di 010-803 8100.';
  } finally { b.disabled = false; b.textContent = 'Hantar permohonan'; }
};

/* senarai penyumbang */
let derma = null, papar = 20;
function tapis() {
  const n = $('#cari').value.trim().toUpperCase().slice(0, 3), t = $('#pilih-tarikh').value;
  return derma.filter(d => (!n || d.nama.startsWith(n)) && (!t || d.tarikh === t));
}
function lukisSenarai() {
  const s = tapis();
  $('#baris').replaceChildren(...s.slice(0, papar).map(d => {
    const tr = document.createElement('tr');
    [tarikhPendek(d.tarikh), masa12(d.masa), d.nama, rm(d.rm).slice(2)].forEach(x => { tr.insertCell().textContent = x; });
    return tr;
  }));
  $('#bil').textContent = s.length ? s.length + ' sumbangan' : 'Tiada sumbangan yang sepadan';
  $('#jumlah-tapis').textContent = rm(s.reduce((a, d) => a + d.rm, 0));
  $('#muat-lagi').hidden = s.length <= papar;
}
function lukisCarta() {
  const hari = {};
  derma.forEach(d => { hari[d.tarikh] = (hari[d.tarikh] || 0) + d.rm; });
  let j = 0;
  const T = Object.keys(hari).sort().map(t => ({ t, rm: hari[t], j: j += hari[t], h: Date.parse(t) / 864e5 }));
  const a = T[0], z = T[T.length - 1], atas = Math.ceil(z.j / 1e4) * 1e4, K = 46, L = 600, Y0 = 280, Y1 = 24;
  const x = h => K + (h - a.h) / (z.h - a.h || 1) * (L - K - 18), y = v => Y0 - v / atas * (Y0 - Y1);
  // garis bertangga: jumlah hanya naik pada hari ada sumbangan
  let garis = 'M' + x(a.h) + ' ' + y(a.j);
  T.slice(1).forEach(p => { garis += 'H' + x(p.h) + 'V' + y(p.j); });
  const paksi = [0, atas / 2, atas].map(v => '<path d="M' + K + ' ' + y(v) + 'H' + L + '" stroke="#cfdccb"/><text x="' + (K - 8) + '" y="' + (y(v) + 5) + '" text-anchor="end">' + v / 1000 + 'k</text>').join('');
  const label = [a, T.find(p => p.h - a.h > (z.h - a.h) * .45) || z, z].map((p, i) => '<text x="' + x(p.h) + '" y="306" text-anchor="' + ['start', 'middle', 'end'][i] + '">' + tarikhPendek(p.t) + '</text>').join('');
  $('#carta').innerHTML = paksi + label + '<path d="' + garis + 'V' + Y0 + 'H' + x(a.h) + 'Z" fill="#e6f1de"/><path d="' + garis + '" fill="none" stroke="#17643a" stroke-width="3"/><path id="tanda" stroke="#0b3322" stroke-width="1.5"/><circle id="titik" r="7" fill="#17643a" stroke="#fff" stroke-width="2"/>';
  const pilih = p => {
    $('#tanda').setAttribute('d', 'M' + x(p.h) + ' ' + Y1 + 'V' + Y0);
    $('#titik').setAttribute('cx', x(p.h)); $('#titik').setAttribute('cy', y(p.j));
    $('#baca').textContent = tarikhPendek(p.t) + ': ' + rm(p.rm) + ' diterima, jumlah terkumpul ' + rm(p.j);
  };
  const ikut = e => { const r = $('#carta').getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 610; pilih(T.reduce((m, p) => Math.abs(x(p.h) - px) < Math.abs(x(m.h) - px) ? p : m)); };
  $('#carta').onpointermove = ikut; $('#carta').onpointerdown = ikut;
  pilih(z);
}
async function bukaPenyumbang() {
  buka($('#penyumbang'));
  if (derma) return;
  try {
    await kutipanSedia;
    derma = langsung || await ambilJson('derma.json', { cache: 'no-store' });
    [...new Set(derma.map(d => d.tarikh))].forEach(t => $('#pilih-tarikh').add(new Option(tarikhPendek(t), t)));
    lukisSenarai(); lukisCarta();
  } catch { derma = null; $('#bil').textContent = 'Senarai tidak dapat dimuatkan. Sila cuba lagi.'; }
}
$$('[data-penyumbang]').forEach(b => b.onclick = bukaPenyumbang);
$('#cari').oninput = $('#pilih-tarikh').onchange = () => { if (derma) { papar = 20; lukisSenarai(); } };
$('#muat-lagi').onclick = () => { papar += 20; lukisSenarai(); };

/* garis masa: yang terkini di atas, jadi tambah langkah baharu di awal garis-masa.json */
const BULAN_PENUH = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const buat = (nama, kelas, teks) => { const e = document.createElement(nama); if (kelas) e.className = kelas; if (teks) e.textContent = teks; return e; };
function imej(src, alt) { const g = new Image(); g.loading = 'lazy'; g.alt = alt; g.src = src; return g; }
// kad guna salinan kecil dalam gambar/kecil; jika tiada (gambar baru ditambah), guna gambar asal
function gambarKecil(src) {
  const g = imej(src.replace('gambar/', 'gambar/kecil/').replace(/\.\w+$/, '.webp'), '');
  g.onerror = () => { g.onerror = null; g.src = src; };
  return g;
}
function lihatLangkah(l, penuh) {
  $('#tajuk-gambar').textContent = l.tajuk;
  $('#butiran-gambar').textContent = penuh + '. ' + l.butiran;
  $('#gambar-besar').replaceChildren(...l.gambar.map((g, n) => imej(g, l.tajuk + ', gambar ' + (n + 1))));
  buka($('#lihat'));
  $('#lihat').scrollTop = 0;
}
function lukisLangkah(l, terkini) {
  const [t, b, h] = l.tarikh.split('-'), hari = h ? +h + ' ' : '', penuh = hari + BULAN_PENUH[b - 1] + ' ' + t, ada = l.gambar.length;
  const li = buat('li', terkini ? 'terkini' : ''), bila = buat('time', 'bila', penuh);
  bila.dateTime = l.tarikh;
  if (terkini) bila.append(buat('em', '', 'Terkini'));
  const kad = buat(ada ? 'button' : 'div', 'kad'), muka = buat('span', ada ? 'muka ada' : 'muka', ada ? '' : hari + BULAN[b - 1]), isi = buat('span', 'isi-kad');
  if (ada) muka.append(gambarKecil(l.gambar[0])); else muka.setAttribute('aria-hidden', 'true');
  isi.append(buat('b', '', l.tajuk), buat('span', '', l.butiran || ''));
  const dok = l.dok || [];
  if (ada) { if (!dok.length) isi.append(buat('i', '', 'Lihat ' + ada + ' gambar')); kad.onclick = () => lihatLangkah(l, penuh); }
  kad.append(muka, isi);
  if (dok.length) { // log masuk admin sahaja: satu pautan untuk setiap dokumen, kemudian gambar
    const luar = buat('div', 'kad ada-dok'), P = buat('div', 'pautan-dok'), urut = [...dok].sort((a, b) => jenisDok(a) - jenisDok(b));
    urut.forEach((f, i) => {
      const x = buat('button', 'lihat-dok', 'Lihat ' + namaPautan(f, urut, l));
      x.onclick = () => lihatDokumen(urut, i);
      x.onpointerenter = () => { if (bingkaiSedia) bingkaiDok.contentWindow.ambilFail(f).catch(() => {}); };
      P.append(x);
    });
    if (ada) { const x = buat('button', 'lihat-gambar', 'Lihat ' + ada + ' gambar'); x.onclick = kad.onclick; P.append(x); }
    kad.className = 'kad-dalam'; luar.append(kad, P); li.append(bila, luar);
  } else li.append(bila, kad);
  return li;
}
// tayangan gambar terkini: tiga langkah teratas yang ada gambar, jadi ikut sendiri apabila garis-masa.json ditambah
function tayangGambar(L) {
  const kotak = $('#tayang'), filem = $('.filem', kotak), titik = $('.titik-tayang', kotak), henti = $('.t-henti', kotak);
  const S = L.filter(l => l.gambar.length).slice(0, 3).flatMap((l, i) => l.gambar.slice(0, 3).map(g => [l, g, i === 0]));
  if (!S.length) return;
  filem.replaceChildren(...S.map(([l, g, baru]) => {
    const [t, b, h] = l.tarikh.split('-'), penuh = (h ? +h + ' ' : '') + BULAN_PENUH[b - 1] + ' ' + t;
    const e = buat('button', 'bingkai-tayang'), k = buat('span', 'kapsyen'), bila = buat('small', '', penuh);
    if (baru) bila.prepend(buat('em', '', 'Terkini'));
    const kecil = gambarKecil(g); // skrin besar guna gambar asal
    if (innerWidth > 800) kecil.src = g;
    k.append(bila, buat('b', '', l.tajuk)); e.append(kecil, k); e.onclick = () => lihatLangkah(l, penuh);
    return e;
  }));
  titik.replaceChildren(...S.map(() => buat('i')));
  kotak.hidden = false;
  let n = 0, nampak = false, dijeda = matchMedia('(prefers-reduced-motion: reduce)').matches, tunggu = 0;
  const tanda = () => { n = Math.round(filem.scrollLeft / filem.clientWidth) || 0; [...titik.children].forEach((e, i) => e.classList.toggle('kini', i === n)); };
  const butang = () => { kotak.classList.toggle('jeda', dijeda); henti.setAttribute('aria-label', dijeda ? 'Mainkan tayangan' : 'Hentikan tayangan'); };
  filem.addEventListener('scroll', tanda, { passive: true });
  ['pointerdown', 'wheel', 'keydown'].forEach(j => filem.addEventListener(j, () => { tunggu = Date.now() + 8000; }, { passive: true })); // beri masa selepas disentuh
  henti.onclick = () => { dijeda = !dijeda; butang(); };
  new IntersectionObserver(e => { nampak = e[e.length - 1].isIntersecting; }, { threshold: .4 }).observe(kotak);
  setInterval(() => {
    if (dijeda || !nampak || document.hidden || Date.now() < tunggu || kotak.matches(':hover') && matchMedia('(hover: hover)').matches) return;
    const m = (n + 1) % S.length; filem.scrollTo({ left: m * filem.clientWidth, behavior: m ? 'smooth' : 'auto' });
  }, 4000);
  tanda(); butang();
}
/* garis masa selepas log masuk admin: langkah dari garis-masa.json awam, dokumen dari pelayan.
   Nama fail bermula dengan tarikh ("2026-12-16 Surat ..."). Dokumen masuk ke langkah yang tarikhnya sama (atau disebut dalam butirannya)
   dan berkongsi perkataan; jika tiada, dokumen menjadi langkahnya sendiri pada tarikh itu. */
const tajukFail = n => n.replace(/\.(pdf|jpe?g|png)$/i, '').replace(/^\d{4}-\d\d(-\d\d)?\s+/, '').replace(/_/g, ' ');
const tarikhFail = n => (n.match(/^(\d{4}-\d\d(?:-\d\d)?)\s/) || [])[1] || '';
const perkataan = t => new Set((t.toLowerCase().match(/[a-z]{5,}/g) || []).filter(x => !['surau', 'kerja', 'projek', 'surat'].includes(x)));
function susunMasa(langkah, fail) {
  const L = langkah.map(l => ({ ...l, dok: [] })), tanpa = [];
  for (const f of fail) {
    const t = tarikhFail(f.nama), w = [...perkataan(tajukFail(f.nama))];
    if (!t) { tanpa.push(f); continue; }
    const sebut = t.length > 7 ? new RegExp('(^|\\D)' + tarikhPendek(t) + '\\w*\\b') : null;
    // surat jemputan masuk ke kad mesyuaratnya sendiri, walaupun tarikh suratnya lebih awal
    const undang = (tajukFail(f.nama).match(/^Jemputan (mesyuarat [a-z]+)\b(?!-)/) || [])[1];
    let terbaik = undang && L.find(l => !l.sendiri && l.tajuk.toLowerCase() === undang) || null, markah = terbaik ? 99 : 0;
    for (const l of L) {
      if (l.sendiri || !(l.tarikh === t || sebut && l.tarikh.slice(0, 4) === t.slice(0, 4) && sebut.test(l.butiran || ''))) continue;
      const a = perkataan(l.tajuk), b = perkataan(l.butiran || ''), m = w.reduce((n, x) => n + (a.has(x) ? 2 : b.has(x) ? 1 : 0), 0);
      if (m > markah) { markah = m; terbaik = l; }
    }
    // dokumen sokongan masuk ke peristiwanya: sebut harga ke mesyuarat yang menilainya, resit bayaran ke pelantikan kontraktor, makluman projek ke kelulusan
    const n = tajukFail(f.nama), awam = L.filter(l => !l.sendiri);
    if (!terbaik && /^Sebut harga/.test(n)) terbaik = awam.filter(l => /^Mesyuarat/.test(l.tajuk) && l.tarikh >= t).pop();
    if (!terbaik && /^Resit bayaran/.test(n)) terbaik = awam.find(l => /^Kontraktor/.test(l.tajuk) && l.tarikh <= t);
    if (!terbaik && /^Makluman/.test(n)) terbaik = awam.find(l => /meluluskan kerja/.test(l.tajuk) && l.tarikh <= t);
    const kutipan = /^(Permohonan kebenaran kutipan|Ajakan|Penghargaan)/.test(n);
    if (!terbaik && kutipan) { terbaik = L.find(l => l.kutipan); if (terbaik && t > terbaik.tarikh) terbaik.tarikh = t; }
    terbaik = terbaik || L.find(l => l.sendiri && !l.kutipan && !kutipan && l.tarikh === t);
    if (!terbaik) L.push(terbaik = { tarikh: t, tajuk: 'Dokumen', gambar: [], dok: [], sendiri: true, kutipan });
    terbaik.dok.push(f);
  }
  const kunci = l => l.tarikh.length > 7 ? l.tarikh : l.tarikh + '-99'; // bulan sahaja: selepas semua tarikh bulan itu
  return [L.map((l, i) => [l, i]).sort(([a, i], [b, j]) => kunci(b).localeCompare(kunci(a)) || i - j).map(x => x[0]), tanpa];
}
const jenisDok = f => { const n = tajukFail(f.nama); return /^Jemputan/.test(n) ? 0 : /^Minit/.test(n) ? 1 : 2; };
const kecilAwal = t => /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
function namaPautan(f, semua, l) {
  const n = tajukFail(f.nama), j = jenisDok(f);
  if (l.sendiri && semua.length === 1) return /^(Resit|Sebut)/.test(n) ? kecilAwal(n.split(' ')[0]) + (/^Sebut/.test(n) ? ' harga' : '') : 'surat';
  if (j < 2 && semua.filter(x => jenisDok(x) === j).length === 1) return j ? 'minit mesyuarat' : 'surat jemputan';
  if (/^Surat kebenaran/.test(n)) return 'surat kelulusan Pengarah';
  if (/^Pelantikan/.test(n)) return 'surat pelantikan';
  if (/^Surat setuju terima/.test(n)) return 'surat setuju terima';
  const t = tarikhFail(f.nama), bila = t.length > 7 && t !== l.tarikh ? ' (' + tarikhPendek(t) + ')' : '', m = n.replace(/ \(\d+\)$/, '');
  if (/^Resit bayaran pendahuluan/.test(n)) return 'resit bayaran pendahuluan' + bila;
  if (/^(Makluman|Ajakan|Permohonan|Penghargaan)/.test(n)) return 'surat ' + kecilAwal(m) + bila;
  return kecilAwal(n);
}
function tajukKad(l) {
  const n = l.dok.map(f => tajukFail(f.nama));
  if (l.kutipan) return 'Surat kutipan dan sumbangan';
  if (n.length === 1) return n[0];
  if (n.every(x => /^Sebut harga/.test(x))) return 'Sebut harga kontraktor';
  if (n.every(x => /^Jemputan/.test(x))) return 'Surat jemputan mesyuarat';
  return l.tarikh.length > 7 ? 'Dokumen projek' : 'Dokumen perancangan projek';
}
function lukisGarisMasa() {
  if (!langkahAwam) return;
  let L = langkahAwam;
  if (failDok) {
    L = susunMasa(langkahAwam, failDok)[0]; // dokumen tanpa tarikh kekal dalam tab Dokumen sahaja
    L.filter(l => l.sendiri).forEach(l => { l.tajuk = tajukKad(l); });
    sediaBingkai();
  }
  const terkini = langkahAwam[0].tarikh + langkahAwam[0].tajuk;
  $('#garis-masa').replaceChildren(...L.map(l => lukisLangkah(l, l.tarikh + l.tajuk === terkini)));
}
fetch('garis-masa.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject())
  .then(L => { langkahAwam = L; lukisGarisMasa(); tayangGambar(L); })
  .catch(() => $('#garis-masa').replaceWith(buat('p', '', 'Garis masa tidak dapat dimuatkan. Sila muat semula laman.')));
semakSesi(); setInterval(semakSesi, 2e4); addEventListener('pageshow', semakSesi);

/* sebab bertukar */
const sebab = $$('.sebab > div'), titik = $$('.pilih-sebab button');
let kini = 0;
const tukarSebab = i => { kini = i; sebab.forEach((d, n) => d.classList.toggle('kini', n === i)); titik.forEach((b, n) => b.setAttribute('aria-pressed', n === i)); };
let putar = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : setInterval(() => tukarSebab((kini + 1) % sebab.length), 7000);
titik.forEach((b, i) => b.onclick = () => { clearInterval(putar); tukarSebab(i); });

/* plan 3D: model dimuat hanya apabila diminta */
const pentas = $('#pentas');
let fasa = 2;
let bingkai = null, sedia = false;
const hantar = m => { if (sedia) bingkai.contentWindow.postMessage({ surau: m }, '*'); };
function muatModel() {
  if (bingkai) return;
  $('#mula-3d').textContent = 'Memuatkan model...'; $('#mula-3d').disabled = true;
  bingkai = document.createElement('iframe');
  bingkai.title = 'Model 3D surau baharu'; bingkai.src = 'model.html?v=f8#benam';
  pentas.prepend(bingkai);
}
addEventListener('message', e => {
  if (!bingkai || e.source !== bingkai.contentWindow || !e.data) return;
  const s = e.data.surau;
  if (s === 'sedia') { sedia = true; $('#poster').hidden = $('#mula-3d').hidden = true; hantar({ fasa }); }
  if (s === 'gagal') { bingkai.remove(); bingkai = null; $('#mula-3d').textContent = 'Model 3D tidak disokong pada peranti ini'; }
  if (s === 'fasa' && sedia) tandaFasa(e.data.fasa);
  if (s === 'penuh') penuh(!pentas.classList.contains('penuh'));
});
// kad di bawah model dan panel dalam model sentiasa menunjukkan fasa yang sama
function tandaFasa(n) { fasa = n; $$('[data-fasa]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.fasa === n)); }
$('#mula-3d').onclick = muatModel;
$$('[data-fasa]').forEach(b => b.onclick = () => {
  tandaFasa(+b.dataset.fasa); muatModel(); hantar({ fasa });
  pentas.scrollIntoView({ block: 'nearest' });
});
function penuh(b) { pentas.classList.toggle('penuh', b); document.body.classList.toggle('kunci', b); hantar({ penuh: b }); }
addEventListener('keydown', e => { if (e.key === 'Escape' && pentas.classList.contains('penuh')) penuh(false); });

/* video */
$$('.main').forEach(a => a.addEventListener('click', e => {
  if (!LAMAN_SEBENAR) return;
  e.preventDefault();
  const f = document.createElement('iframe'), d = document.createElement('div');
  f.src = 'https://www.youtube-nocookie.com/embed/' + a.dataset.video + '?autoplay=1&rel=0';
  f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.title = a.getAttribute('aria-label');
  d.className = 'main jalan'; d.append(f); a.replaceWith(d);
}));

/* doa */
$('#amin').onclick = e => { e.target.textContent = 'Amin, ya Rabb'; e.target.disabled = true; $('#terima').hidden = false; };

/* pilih lot */
function pilihLot(n) {
  n = Math.max(1, Math.min(636, Math.floor(n) || 1));
  $('#ringgit').textContent = rm(n * LOT);
  $('#kira').textContent = n + ' lot, setiap lot RM' + LOT;
}
$$('.lot button').forEach(b => b.onclick = () => {
  $$('.lot button').forEach(x => x.setAttribute('aria-pressed', x === b));
  const lain = !b.dataset.lot;
  $('.lain').hidden = !lain;
  pilihLot(lain ? $('#bil-lot').value : +b.dataset.lot);
  if (lain) $('#bil-lot').focus();
});
$('#bil-lot').oninput = e => pilihLot(e.target.value);

/* pasang sebagai app: Android dan Chrome memberi isyarat apabila laman boleh dipasang; iPhone perlu melalui menu Kongsi */
const kadApp = $('#pasang-app'), butangApp = $('button', kadApp);
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  kadApp.hidden = false;
  butangApp.onclick = async () => { kadApp.hidden = true; await e.prompt(); };
});
addEventListener('appinstalled', () => { kadApp.hidden = true; pesan('App sudah dipasang'); });
if (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone && window.top === window) {
  $('p', kadApp).textContent = 'Dalam Safari, tekan ikon Kongsi, kemudian pilih "Add to Home Screen".';
  butangApp.hidden = true;
  kadApp.hidden = false;
}

/* bar bawah telefon hanya selepas muka depan, supaya butang di muka depan tidak terlindung */
new IntersectionObserver(e => $('#bar-bawah').classList.toggle('sorok', e.at(-1).isIntersecting), { threshold: .05 }).observe($('#kutipan'));

/* kotak makluman: satu infaq RM1 dan satu RM5 dahulu, kemudian 18 infaq RM50 ke atas. Semuanya dipilih rawak daripada senarai
   sebenar pada setiap kunjungan, dan kotak pertama tidak sama dengan kunjungan sebelumnya. Berhenti jika ditutup pelawat */
function bilaInfaq(d) {
  const kini = Date.now(), hari = 864e5, waktu = Date.parse(d.tarikh + 'T' + (d.masa || '00:00') + ':00+08:00');
  const beza = Math.floor((kini + 288e5) / hari) - Date.parse(d.tarikh) / hari; // hari kalendar waktu Malaysia
  if (beza > 1) return beza + ' hari lepas';
  if (beza === 1) return 'semalam';
  const minit = d.masa ? Math.floor((kini - waktu) / 6e4) : -1;
  return minit < 1 ? 'hari ini' : minit < 60 ? minit + ' minit lepas' : Math.floor(minit / 60) + ' jam lepas';
}
const kocok = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function pilihInfaq(semua) {
  const teks = d => d.nama + d.rm + d.tarikh;
  let dulu = '';
  try { dulu = localStorage.getItem('makluman-dulu'); } catch {}
  const kecil = kocok([1, 5].map(n => kocok(semua.filter(d => d.rm === n && teks(d) !== dulu))[0]).filter(Boolean));
  const pilihan = [...kecil, ...kocok(semua.filter(d => d.rm >= 50).slice(0, 60)).slice(0, 18)];
  try { if (pilihan[0]) localStorage.setItem('makluman-dulu', teks(pilihan[0])); } catch {}
  return pilihan;
}
async function maklumInfaq() {
  const m = $('#makluman'), tunggu = ms => new Promise(r => setTimeout(r, ms));
  let tutup = false;
  try { tutup = sessionStorage.getItem('makluman') === 'tutup'; } catch {}
  if (tutup) return;
  $('button', m).onclick = () => {
    tutup = true; m.classList.remove('papar');
    try { sessionStorage.setItem('makluman', 'tutup'); } catch {}
  };
  await tunggu(5000);
  await kutipanSedia;
  const senarai = pilihInfaq(langsung || await ambilJson('derma.json'));
  for (const d of senarai) {
    while (document.hidden || $('dialog[open]')) await tunggu(1000);
    if (tutup) return;
    $('b', m).textContent = d.nama + ' telah infaq ' + rm(d.rm);
    $('span', m).textContent = 'Pembangunan surau, ' + bilaInfaq(d);
    m.classList.add('papar');
    await tunggu(6000);
    m.classList.remove('papar');
    await tunggu(3000);
  }
}
maklumInfaq().catch(() => {});

/* video surau baharu: dimuat selepas laman siap, main sendiri tanpa suara dalam skrin, berhenti di luar skrin */
(() => {
  const v = $('#v-surau'), kotak = v.parentElement, suara = $('#v-suara'), henti = $('#v-henti'), masa = $('.v-masa', kotak);
  const jimat = navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let nampak = false, dijeda = jimat;
  const muat = () => { if (!v.src) { v.preload = 'auto'; v.src = v.dataset.src; } };
  const main = () => { muat(); v.play().catch(() => { kotak.classList.add('jeda'); }); };
  const siap = () => {
    new IntersectionObserver(e => { if (e.at(-1).isIntersecting && !jimat) muat(); }, { rootMargin: '600px 0px' }).observe(v);
    new IntersectionObserver(e => {
      nampak = e.at(-1).isIntersecting;
      if (!nampak) v.pause(); else if (!dijeda) main();
    }, { threshold: .5 }).observe(v);
  };
  if (document.readyState === 'complete') siap(); else addEventListener('load', siap);
  kotak.classList.toggle('jeda', dijeda);
  v.onplay = () => kotak.classList.remove('jeda');
  v.onpause = () => kotak.classList.add('jeda');
  const tukar = () => { if (v.paused) { dijeda = false; main(); } else { dijeda = true; v.pause(); } henti.setAttribute('aria-label', v.paused ? 'Mainkan video' : 'Hentikan video'); };
  const bunyi = hidup => {
    v.muted = !hidup; suara.classList.toggle('bunyi', hidup); suara.setAttribute('aria-label', hidup ? 'Tutup suara' : 'Buka suara');
    if (hidup) { v.currentTime = 0; dijeda = false; main(); }
  };
  suara.onclick = () => bunyi(v.muted);
  henti.onclick = tukar;
  v.onclick = () => v.muted && !v.paused ? bunyi(true) : tukar();
  v.ontimeupdate = () => { masa.style.transform = `scaleX(${v.duration ? v.currentTime / v.duration : 0})`; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) v.pause(); else if (nampak && !dijeda) main(); });
})();
