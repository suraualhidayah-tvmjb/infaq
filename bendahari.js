'use strict';
// Halaman ini tidak menyimpan apa-apa data. Semuanya diminta daripada Apps Script surau selepas log masuk.
const $ = s => document.querySelector(s);
const SIMULASI = !location.hostname.endsWith('github.io');
const BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
const MINIT_SENYAP = 15;
const PADANAN = { ada: 'Dijumpai', semak: 'Perlu semak', tiada: 'Tidak dijumpai', tunggu: 'Tunggu senarai bank', berulang: 'Sudah ada resit' };
const PENERANGAN = {
  ada: 'Satu rekod bank sepadan dan belum pernah diberi resit.',
  semak: 'Ada lebih daripada satu rekod, atau nama berbeza. Pilih rekod yang betul.',
  tiada: 'Tiada wang masuk yang sepadan. Cari dalam rekod bank, atau tolak permohonan ini.',
  tunggu: 'Pindahan ini lebih baharu daripada senarai bank yang terakhir. Tunggu fail Excel dikemas kini.',
};
const SEBAB = { tiada: 'Wang tidak dijumpai dalam rekod bank', slip: 'Slip tidak jelas atau tidak lengkap', berulang: 'Permohonan berulang, resit sudah diberi' };

/* alat: semua teks dimasukkan sebagai teks, bukan HTML */
function el(tag, sifat, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(sifat || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'kelas') e.className = v;
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...anak.flat(Infinity).filter(a => a != null && a !== false));
  return e;
}
const rm = n => 'RM' + Number(n).toLocaleString('en-MY', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const tarikh = t => { const [y, b, h] = t.slice(0, 10).split('-'); return +h + ' ' + BULAN[b - 1] + ' ' + y; };
const masa = m => {
  if (!m) return 'tiada masa';
  const [j, n] = m.split(':').map(Number);
  return (j % 12 || 12) + ':' + String(n).padStart(2, '0') + (j < 12 ? ' pagi' : j < 14 ? ' tengah hari' : j < 19 ? ' petang' : ' malam');
};
const saiz = b => b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
const baitAsal = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let masaPesan;
function pesan(t) {
  const p = $('#pesan');
  if (p.matches(':popover-open')) p.hidePopover();
  p.textContent = t; p.showPopover();
  clearTimeout(masaPesan); masaPesan = setTimeout(() => p.hidePopover(), 4500);
}
const simpanan = { // sessionStorage: hilang apabila tab ditutup
  baca() { try { return JSON.parse(sessionStorage.getItem('bendahari')) || {}; } catch { return {}; } },
  tulis(o) { try { sessionStorage.setItem('bendahari', JSON.stringify(o)); } catch { /* pelayar menyekat simpanan */ } },
};

/* pelayan */
let sesi = simpanan.baca(), pelayanContoh;
if (sesi.token && Date.now() - sesi.guna > MINIT_SENYAP * 6e4) sesi = {};
function tukarSesi(s) { sesi = s; simpanan.tulis(s); }
async function minta(aksi, d) {
  const isi = JSON.stringify({ aksi, token: sesi.token, ...d });
  let r;
  if (SIMULASI) { await new Promise(s => setTimeout(s, 250)); r = JSON.parse(pelayanContoh.pos(isi)); }
  else {
    // text/plain supaya pelayar tidak menghantar permintaan OPTIONS, yang tidak disokong oleh Apps Script
    try { r = await (await fetch(RESIT_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: isi })).json(); }
    catch { throw new Error('Tidak dapat menghubungi pelayan. Semak sambungan internet dan cuba lagi.'); }
  }
  if (r.ok) { if (sesi.token) tukarSesi({ ...sesi, guna: Date.now() }); return r; }
  if (r.luput) { tutup(); tukarSesi({}); borangMasuk(r.ralat); throw Object.assign(new Error(''), { luput: true }); }
  throw new Error(r.ralat);
}
/** Kata laluan ditukar kepada kunci dalam pelayar; teks asalnya tidak dihantar. */
async function kunci(pengguna, kata) {
  // Sesetengah bingkai pratonton tidak menyediakan crypto.subtle. Laman sebenar (https) sentiasa ada.
  if (SIMULASI && !crypto.subtle) return [...(kata + ' '.repeat(32)).slice(0, 32)].map(c => (c.charCodeAt(0) & 255).toString(16).padStart(2, '0')).join('');
  const T = new TextEncoder(), k = await crypto.subtle.importKey('raw', T.encode(kata.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: T.encode('surau-alhidayah:' + pengguna), iterations: 310000 }, k, 256);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
/** Kunci butang semasa kerja berjalan dan tunjukkan ralat di tempat yang diberi. */
async function kerja(butang, ralat, f) {
  if (butang.disabled) return;
  const asal = butang.textContent;
  butang.disabled = true; butang.setAttribute('aria-busy', 'true'); butang.textContent = 'Sebentar...';
  if (ralat) ralat.textContent = '';
  try { await f(); } catch (e) { if (!e.luput) { if (ralat) ralat.textContent = e.message; else pesan(e.message); } }
  finally { butang.disabled = false; butang.removeAttribute('aria-busy'); butang.textContent = asal; }
}
const Ralat = () => el('p', { kelas: 'ralat', role: 'alert' });

/* rangka */
let giliran = 0;
function papar(...isi) { giliran++; $('#isi').replaceChildren(...isi); scrollTo(0, 0); return giliran; }
function kepala(semasa) {
  $('#menu').hidden = !sesi.token;
  $('#menu-fail').hidden = sesi.peranan !== 'bendahari';
  $('#menu-masa').hidden = $('#menu-dokumen').hidden = $('#menu-melimpah').hidden = !sesi.dokumen;
  $('#siapa').textContent = sesi.token ? sesi.nama + (sesi.dokumen ? ', Admin' : '') : 'Halaman Admin';
  document.querySelectorAll('[data-pergi]').forEach(b => { if (b.dataset.pergi === semasa) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
}
const T = $('#tetingkap');
function buka(tajuk, lebar, ...isi) { $('#tajuk-tetingkap').textContent = tajuk; T.className = lebar ? 'lebar' : ''; $('#badan').replaceChildren(...isi); if (!T.open) T.showModal(); T.scrollTop = 0; }
function tutup() { if (T.open) T.close(); }
$('#tutup').onclick = tutup;
T.addEventListener('click', e => { if (e.target === T) tutup(); });
T.addEventListener('close', () => $('#badan').replaceChildren());

/* log masuk */
function medan(label, sifat) { const i = el('input', sifat); return [i, el('label', {}, label, i)]; }
function tunjukKata(...i) { return el('label', { kelas: 'lihat' }, el('input', { type: 'checkbox', onchange: e => i.forEach(x => { x.type = e.target.checked ? 'text' : 'password'; }) }), 'Tunjukkan kata laluan'); }

function borangMasuk(makluman) {
  tamatBentang(); simpanFail.clear(); senaraiDokumen = null;
  kepala();
  const r = Ralat(), b = el('button', { kelas: 'butang', type: 'submit' }, 'Log masuk');
  const [n, ln] = medan('Nama pengguna', { name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true, value: SIMULASI ? 'najib' : '' });
  const [k, lk] = medan('Kata laluan', { name: 'password', type: 'password', autocomplete: 'current-password', required: true, value: SIMULASI ? pelayanContoh.kata : '' });
  r.textContent = makluman || '';
  papar(el('form', { kelas: 'kad masuk', onsubmit: e => {
    e.preventDefault();
    kerja(b, r, async () => {
      const pengguna = n.value.trim().toLowerCase(), h = await minta('masuk', { pengguna, kunci: await kunci(pengguna, k.value) });
      tukarSesi({ token: h.token, nama: h.nama, peranan: h.peranan, dokumen: !!h.dokumen, guna: Date.now() });
      selepasMasuk();
    });
  } }, el('h1', {}, 'Log masuk'), SIMULASI && el('p', { kelas: 'petunjuk' }, 'Nama pengguna dan kata laluan contoh sudah diisi. Tekan "Log masuk".'), ln, lk, tunjukKata(k), r, b,
  el('button', { kelas: 'pautan', type: 'button', onclick: lupa }, 'Lupa kata laluan')));
}

function lupa() {
  papar(el('div', { kelas: 'kad masuk' }, el('h1', {}, 'Lupa kata laluan'), el('p', {}, 'Minta pautan baharu daripada pemegang akaun Google surau. Pautan itu sekali guna dan sah selama 24 jam. Selepas menekannya, anda boleh menetapkan kata laluan sendiri.'), el('button', { kelas: 'butang garis', onclick: () => borangMasuk() }, 'Kembali')));
}

function borangTetapkan(pautan) {
  kepala();
  const pengguna = pautan.split('.')[0], r = Ralat(), b = el('button', { kelas: 'butang', type: 'submit' }, 'Simpan kata laluan');
  const [k, lk] = medan('Kata laluan baharu', { type: 'password', autocomplete: 'new-password', required: true }), [u, lu] = medan('Ulang kata laluan', { type: 'password', autocomplete: 'new-password', required: true });
  papar(el('form', { kelas: 'kad masuk', onsubmit: e => {
    e.preventDefault();
    if (k.value.length < 12) { r.textContent = 'Gunakan sekurang-kurangnya 12 aksara, contohnya empat perkataan rawak.'; return; }
    if (k.value.toLowerCase().includes(pengguna) || new Set(k.value).size < 6) { r.textContent = 'Kata laluan ini mudah diteka. Sila pilih yang lain.'; return; }
    if (k.value !== u.value) { r.textContent = 'Dua kata laluan ini tidak sama.'; return; }
    kerja(b, r, async () => { await minta('tetapkan', { pautan, kunci: await kunci(pengguna, k.value) }); borangMasuk(); pesan('Kata laluan disimpan. Sila log masuk.'); });
  } }, el('h1', {}, 'Tetapkan kata laluan'), el('p', {}, 'Nama pengguna: ', el('b', {}, pengguna)), el('input', { type: 'text', name: 'username', autocomplete: 'username', value: pengguna, hidden: true }), lk, lu, tunjukKata(k, u), el('p', { kelas: 'nota' }, 'Sekurang-kurangnya 12 aksara. Jangan guna kata laluan yang sama dengan akaun lain.'), r, b));
}

/* senarai permohonan */
const memuat = t => el('p', { kelas: 'kad kosong', role: 'status' }, t);
function cubaLagi(e, f) { return el('div', { kelas: 'kad kosong' }, el('p', { kelas: 'ralat', role: 'alert' }, e.message), el('button', { kelas: 'butang garis', onclick: f, style: 'margin-top:14px' }, 'Cuba lagi')); }
const lencana = (k, t) => el('span', { kelas: 'st ' + k }, t);
let tab = 'baharu';
const TAB = [['baharu', 'Menunggu', s => s === 'Baharu'], ['hantar', 'Resit dikeluarkan', s => s === 'Resit dihantar' || s === 'Emel gagal'], ['tolak', 'Ditolak', s => s === 'Ditolak']];

async function senarai() {
  kepala('senarai');
  const g = papar(memuat('Memuatkan permohonan dan rekod bank...'));
  let d;
  try { d = await minta('senarai'); } catch (e) { if (!e.luput && g === giliran) papar(cubaLagi(e, senarai)); return; }
  if (g !== giliran) return;
  const lukis = () => {
    const ini = d.senarai.filter(m => TAB.find(t => t[0] === tab)[2](m.status));
    papar(el('h1', {}, 'Permohonan resit'), el('p', { kelas: 'nota' }, d.terkini ? 'Rekod bank terkini: ' + tarikh(d.terkini) + '.' : 'Tiada rekod bank dijumpai dalam folder Kutipan.'),
      el('div', { kelas: 'tab' }, TAB.map(([k, n, f]) => el('button', { kelas: 'butang', 'aria-pressed': String(k === tab), onclick: () => { tab = k; lukis(); } }, `${n} (${d.senarai.filter(m => f(m.status)).length})`)),
        el('button', { kelas: 'butang garis jauh', onclick: () => muatCsv(d.senarai) }, 'Muat turun senarai')),
      el('div', { kelas: 'kad' }, ini.length ? el('table', { kelas: 'senarai' }, el('thead', {}, el('tr', {}, ['Rujukan', 'Nama', 'Jumlah', 'Tarikh pindahan', tab === 'baharu' ? 'Padanan bank' : tab === 'hantar' ? 'Resit' : 'Status', ''].map(t => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, ini.map(m => el('tr', {}, el('td', {}, m.rujukan), el('td', {}, m.nama), el('td', {}, el('b', {}, rm(m.jumlah))), el('td', {}, tarikh(m.tarikh)),
          el('td', {}, m.status === 'Baharu' ? lencana(m.padanan, PADANAN[m.padanan]) : m.status === 'Ditolak' ? lencana('tolak', 'Ditolak') : [m.resit + ' ', m.status === 'Emel gagal' && lencana('gagal', 'Emel gagal')]),
          el('td', { kelas: 'kanan' }, el('button', { kelas: 'pautan', 'aria-label': 'Buka ' + m.rujukan, onclick: () => butiran(m.rujukan) }, 'Buka'))))))
        : el('p', { kelas: 'kosong' }, tab === 'baharu' ? 'Tiada permohonan yang menunggu.' : 'Belum ada rekod di sini.')));
  };
  lukis();
}

function muatCsv(s) {
  const p = v => { v = String(v ?? ''); return '"' + (/^[=+\-@]/.test(v) ? "'" : '') + v.replace(/"/g, '""') + '"'; };
  const b = [['Rujukan', 'Nama', 'Jumlah (RM)', 'Tarikh pindahan', 'Status', 'Nombor resit', 'Disemak'], ...s.map(m => [m.rujukan, m.nama, m.jumlah.toFixed(2), m.tarikh, m.status, m.resit, m.disemak])];
  muatTurun(new Blob(['\ufeff' + b.map(r => r.map(p).join(',')).join('\r\n')], { type: 'text/csv' }), 'Permohonan_Resit.csv');
}
function muatTurun(blob, nama) {
  if (SIMULASI) { pesan('Dalam contoh ini fail tidak dimuat turun. Butang ini berfungsi di laman sebenar.'); return; }
  const url = URL.createObjectURL(blob), a = el('a', { href: url, download: nama });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}

/* PDF dilukis dengan pdf.js kerana banyak telefon tidak memaparkan PDF dalam laman */
let pdfjs;
async function lukisPdf(kotak, bait, maks = 30) {
  pdfjs = pdfjs || import(new URL('pdfjs/pdf.min.js', document.baseURI).href);
  const L = await pdfjs;
  L.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.js', document.baseURI).href;
  const tugas = L.getDocument({ data: bait, isEvalSupported: false }), doc = await tugas.promise;
  kotak.replaceChildren();
  for (let i = 1; i <= Math.min(doc.numPages, maks); i++) {
    if (!kotak.isConnected) break;
    const m = await doc.getPage(i), v0 = m.getViewport({ scale: 1 }), v = m.getViewport({ scale: Math.min(4, Math.max(1190, kotak.clientWidth * 1.5) / v0.width) });
    const c = el('canvas', { width: v.width, height: v.height, role: 'img', 'aria-label': 'Muka surat ' + i });
    kotak.append(c);
    await m.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
  }
  if (doc.numPages > maks) kotak.append(el('p', { kelas: 'kosong' }, `Hanya ${maks} daripada ${doc.numPages} muka surat dipaparkan. Muat turun PDF untuk melihat semuanya.`));
  tugas.destroy();
}
async function lukisFail(kotak, f, maks) {
  if (f.mime === 'application/pdf') return lukisPdf(kotak, baitAsal(f.isi), maks);
  kotak.replaceChildren(el('img', { src: `data:${f.mime};base64,${f.isi}`, alt: 'Slip yang dimuat naik' }));
}
function bukaFail(tajuk, f) {
  const k = el('div', { kelas: 'paparan' });
  buka(tajuk, true, k);
  lukisFail(k, f).catch(() => k.replaceChildren(el('p', { kelas: 'kosong' }, 'Fail ini tidak dapat dipaparkan.')));
}

/* butiran satu permohonan */
async function butiran(rujukan) {
  kepala('senarai');
  let g = papar(memuat('Memuatkan permohonan...'));
  let d;
  try { d = await minta('butiran', { rujukan }); } catch (e) { if (!e.luput && g === giliran) papar(cubaLagi(e, () => butiran(rujukan))); return; }
  if (g !== giliran) return;
  const m = d.mohon, p = d.padanan, kotakSlip = el('div', { kelas: 'slip' }, 'Memuatkan slip...'), besar = el('button', { kelas: 'pautan', disabled: true }, 'Besarkan slip');
  g = papar(el('div', { kelas: 'baris' }, el('button', { kelas: 'pautan', onclick: senarai }, 'Kembali'), el('h1', {}, m.rujukan), p ? lencana(p.status, PADANAN[p.status]) : lencana(m.status === 'Ditolak' ? 'tolak' : m.status === 'Emel gagal' ? 'gagal' : '', m.status)),
    el('div', { kelas: 'butiran' },
      el('section', { kelas: 'kad' }, el('h2', {}, 'Maklumat borang'), el('dl', {}, [['Jumlah', rm(m.jumlah), 'besar'], ['Nama', m.nama], ['Pemilik akaun', m.akaun || 'Sama dengan nama'], ['Tarikh', tarikh(m.tarikh)], ['Masa', masa(m.masa)], ['Emel', m.emel], ['Telefon', '+' + m.telefon], ['Nota', m.nota || '-'], ...(d.batal.length ? [['Resit dibatalkan', d.batal.join(', ')]] : [])].map(([a, b, k]) => [el('dt', {}, a), el('dd', { kelas: k }, b)]))),
      el('section', { kelas: 'kad' }, el('div', { kelas: 'baris' }, el('h2', {}, 'Slip'), el('span', { kelas: 'jauh' }, besar)), kotakSlip),
      p ? kadPadanan(m, p) : kadSelesai(m)));
  try {
    const s = await minta('slip', { rujukan });
    if (g !== giliran) return;
    await lukisFail(kotakSlip, s, 1);
    besar.disabled = false; besar.onclick = () => bukaFail('Slip ' + rujukan, s);
  } catch (e) { if (!e.luput) kotakSlip.textContent = 'Slip tidak dapat dipaparkan.'; }
}

function barisCalon(c, pilih, dipilih) {
  const tanda = (s, ya, tidak) => el('small', { kelas: s === null ? 'biasa' : s ? '' : 'beza' }, s === null ? 'Tidak dapat dibanding' : s ? ya : tidak);
  return el('label', { kelas: 'calon' }, el('input', { type: 'radio', name: 'rekod', disabled: !!c.resit, checked: c.k === dipilih, onchange: () => pilih(c) }),
    el('span', {}, el('b', {}, c.nama), c.resit ? el('small', { kelas: 'beza' }, 'Sudah diberi resit ' + c.resit) : tanda(c.sama.nama, 'Nama sepadan', 'Nama berbeza')),
    el('span', {}, el('b', {}, rm(c.jumlah)), el('small', { kelas: 'biasa' }, c.tabung || 'Tiada tabung')),
    el('span', {}, el('b', {}, tarikh(c.tarikh)), tanda(c.sama.tarikh, 'Tarikh sama', 'Tarikh berbeza')),
    el('span', {}, el('b', {}, masa(c.masa)), tanda(c.sama.masa, 'Masa sepadan', 'Masa berbeza')));
}

function kadPadanan(m, p) {
  let pilihan = p.calon.find(c => c.k === p.pilihan) || null;
  const sah = el('button', { kelas: 'butang emas', disabled: !pilihan, onclick: () => tanyaSah(m, pilihan) }, 'Sahkan dan hantar resit');
  const pilih = c => { pilihan = c; sah.disabled = false; }, kotak = el('div', { role: 'radiogroup', 'aria-label': 'Rekod bank' }, p.calon.map(c => barisCalon(c, pilih, p.pilihan)));
  const isi = [el('h2', {}, 'Rekod bank'), el('p', {}, p.status === 'berulang' ? `Pindahan ini sudah diberi resit ${p.resit}. Satu pindahan hanya boleh mendapat satu resit.` : PENERANGAN[p.status]), kotak];
  if (sesi.peranan === 'bendahari') {
    const r = Ralat(), b = el('button', { kelas: 'butang garis', type: 'submit' }, 'Cari');
    const [n, ln] = medan('Nama dalam rekod bank', { type: 'search', maxLength: 40 }), [j, lj] = medan('Jumlah (RM)', { inputMode: 'decimal', value: String(m.jumlah) }), [t, lt] = medan('Tarikh', { type: 'date' });
    isi.push(el('details', { open: p.status === 'tiada', style: 'margin-top:18px' }, el('summary', { style: 'cursor:pointer;font-weight:600;min-height:32px' }, 'Cari rekod lain'),
      el('form', { kelas: 'cari', onsubmit: e => {
        e.preventDefault();
        kerja(b, r, async () => {
          const h = await minta('cari', { rujukan: m.rujukan, nama: n.value, jumlah: j.value, tarikh: t.value });
          pilihan = null; sah.disabled = true;
          kotak.replaceChildren(el('p', { kelas: 'nota', style: 'margin-top:10px' }, h.bil ? `${h.bil} rekod dijumpai${h.bil > 30 ? ', 30 yang terbaharu dipaparkan' : ''}.` : 'Tiada rekod dijumpai.'), ...h.calon.map(c => barisCalon(c, pilih)));
          kotak.scrollIntoView({ block: 'nearest' });
        });
      } }, ln, lj, lt, b), r));
  }
  isi.push(el('div', { kelas: 'tindakan' }, sah, el('button', { kelas: 'butang merah', onclick: () => tanyaTolak(m, p) }, 'Tolak')));
  return el('section', { kelas: 'kad' }, isi);
}

function tanyaSah(m, c) {
  const r = Ralat(), b = el('button', { kelas: 'butang emas' }, 'Ya, hantar resit');
  const beza = [!c.sama.nama && 'nama', Math.abs(c.jumlah - m.jumlah) > .004 && 'jumlah', !c.sama.tarikh && 'tarikh', c.sama.masa === false && 'masa'].filter(Boolean);
  b.onclick = () => kerja(b, r, async () => {
    const h = await minta('sahkan', { rujukan: m.rujukan, k: c.k });
    buka(h.dihantar ? 'Resit telah dihantar' : 'Resit dibuat, emel gagal', false,
      el('p', {}, el('b', {}, h.nombor), h.dihantar ? ' dihantar ke ' + h.emel + '.' : ' sudah dibuat tetapi emel tidak dapat dihantar. Buka permohonan ini dan tekan "Hantar semula".', SIMULASI && ' Dalam contoh ini tiada emel dihantar.'),
      el('div', { kelas: 'baris' }, el('button', { kelas: 'butang', onclick: () => lihatResit(m.rujukan) }, 'Lihat resit'), el('button', { kelas: 'butang garis', onclick: tutup }, 'Kembali ke senarai')));
    senarai();
  });
  buka('Hantar resit ini?', false, el('dl', {}, [['Jumlah', rm(c.jumlah), 'besar'], ['Nama pada resit', m.nama], ['Rekod bank', c.nama + ', ' + tarikh(c.tarikh)], ['Emel', m.emel]].map(([a, x, k]) => [el('dt', {}, a), el('dd', { kelas: k }, x)])),
    beza.length > 0 && el('p', { kelas: 'amaran' }, 'Semak sekali lagi: ' + beza.join(' dan ') + ' dalam rekod bank berbeza daripada borang.') || '', r, el('div', { kelas: 'baris' }, b, el('button', { kelas: 'butang garis', onclick: tutup }, 'Kembali')));
}

function tanyaTolak(m, p) {
  const r = Ralat(), b = el('button', { kelas: 'butang merah', type: 'submit' }, 'Tolak permohonan');
  const s = el('select', {}, Object.entries(SEBAB).map(([k, t]) => el('option', { value: k, selected: k === (p.status === 'berulang' ? 'berulang' : 'tiada') }, t)));
  buka('Tolak permohonan ini?', false, el('form', { style: 'display:grid;gap:16px', onsubmit: e => {
    e.preventDefault();
    kerja(b, r, async () => { const h = await minta('tolak', { rujukan: m.rujukan, sebab: s.value }); tutup(); senarai(); pesan(h.dihantar ? 'Permohonan ditolak dan penyumbang dimaklumkan.' : 'Permohonan ditolak, tetapi emel kepada penyumbang gagal dihantar.'); });
  } }, el('label', {}, 'Sebab', s), el('p', { kelas: 'nota' }, `Penyumbang akan menerima emel dengan sebab ini di ${m.emel}, dan boleh memohon semula.`), r, el('div', { kelas: 'baris' }, b, el('button', { kelas: 'butang garis', type: 'button', onclick: tutup }, 'Kembali'))));
}

async function lihatResit(rujukan) {
  buka('Resit', true, el('p', {}, 'Memuatkan resit...'));
  try {
    const f = await minta('resit', { rujukan }), k = el('div', { kelas: 'paparan' });
    if (!T.open) return;
    buka(f.nama.replace('.pdf', ''), true, el('button', { kelas: 'butang', onclick: () => muatTurun(new Blob([baitAsal(f.isi)], { type: f.mime }), f.nama) }, 'Muat turun PDF'), k);
    await lukisFail(k, f);
  } catch (e) { if (!e.luput) buka('Resit', false, el('p', { kelas: 'ralat' }, e.message || 'Resit tidak dapat dipaparkan.')); }
}

function kadSelesai(m) {
  const semula = el('button', { kelas: 'butang garis' }, 'Hantar semula');
  semula.onclick = () => kerja(semula, null, async () => { const h = await minta('semula', { rujukan: m.rujukan }); pesan(SIMULASI ? 'Dalam contoh ini tiada emel dihantar.' : 'Resit dihantar semula ke ' + h.emel + '.'); if (m.status === 'Emel gagal') butiran(m.rujukan); });
  return el('section', { kelas: 'kad' }, el('h2', {}, m.resit ? 'Resit ' + m.resit : 'Permohonan ditolak'), el('p', {}, `Disemak oleh ${m.oleh} pada ${tarikh(m.disemak)}, ${masa(m.disemak.slice(11))}.`), m.sebab && el('p', {}, 'Sebab: ' + m.sebab),
    m.resit && el('div', { kelas: 'tindakan' }, el('button', { kelas: 'butang', onclick: () => lihatResit(m.rujukan) }, 'Lihat resit'), semula, el('button', { kelas: 'butang merah', onclick: () => tanyaBatal(m) }, 'Batalkan resit')));
}

function tanyaBatal(m) {
  const r = Ralat(), b = el('button', { kelas: 'butang merah', type: 'submit' }, 'Batalkan resit'), [s, l] = medan('Sebab pembatalan', { maxLength: 200, required: true });
  buka('Batalkan ' + m.resit + '?', false, el('form', { style: 'display:grid;gap:16px', onsubmit: e => {
    e.preventDefault();
    kerja(b, r, async () => { const h = await minta('batal', { rujukan: m.rujukan, sebab: s.value }); tutup(); butiran(m.rujukan); pesan(h.nombor + ' dibatalkan.' + (h.dihantar ? '' : ' Emel makluman gagal dihantar.')); });
  } }, el('p', {}, 'Nombor ini kekal dalam rekod dengan tanda BATAL dan tidak digunakan semula. Penyumbang dimaklumkan melalui emel. Permohonan kembali ke senarai menunggu.'), l, r, el('div', { kelas: 'baris' }, b, el('button', { kelas: 'butang garis', type: 'button', onclick: tutup }, 'Kembali'))));
}

/* rekod bank */
async function fail() {
  kepala('fail');
  const g = papar(memuat('Memuatkan senarai fail...'));
  let d;
  try { d = await minta('fail'); } catch (e) { if (!e.luput && g === giliran) papar(cubaLagi(e, fail)); return; }
  if (g !== giliran) return;
  const kanan = el('section', { kelas: 'kad' }, el('p', { kelas: 'kosong' }, 'Pilih satu fail untuk melihatnya.'));
  const item = (f, excel) => el('button', { kelas: 'item', 'aria-pressed': 'false', onclick: e => {
    document.querySelectorAll('.item').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget)));
    lihatFail(kanan, f, excel);
  } }, el('b', {}, f.nama.replace(/\.(pdf|xlsx)$/i, '').replace(/_/g, ' ')), `${excel ? 'Excel' : 'PDF'}, ${saiz(f.saiz)}, dimuat naik ${tarikh(f.tarikh)}`);
  papar(el('h1', {}, 'Rekod bank dan kutipan'), el('div', { kelas: 'fail' }, el('section', { kelas: 'kad' },
    el('h2', {}, 'Penyata PDF asal'), d.penyata.length ? d.penyata.map(f => item(f, false)) : el('p', { kelas: 'nota' }, 'Belum ada penyata dalam folder.'),
    el('h2', {}, 'Excel disusun'), d.excel.length ? d.excel.map(f => item(f, true)) : el('p', { kelas: 'nota' }, 'Belum ada fail Excel dalam folder.')), kanan));
}

let failSemasa;
async function lihatFail(kanan, f, excel) {
  failSemasa = f.id;
  const k = el('div', { kelas: 'paparan', tabIndex: 0 }, el('p', { kelas: 'kosong' }, 'Memuatkan fail...')), turun = el('button', { kelas: 'butang jauh' }, excel ? 'Muat turun Excel' : 'Muat turun PDF asal');
  let isi;
  turun.onclick = () => kerja(turun, null, async () => { const x = SIMULASI ? {} : await minta('isi', { id: f.id, muatTurun: true }); muatTurun(SIMULASI ? null : new Blob([baitAsal(x.isi)], { type: x.mime }), f.nama); });
  kanan.replaceChildren(el('div', { kelas: 'baris' }, el('h2', {}, f.nama.replace(/\.(pdf|xlsx)$/i, '').replace(/_/g, ' ')), turun), k, el('p', { kelas: 'nota', style: 'margin-top:12px' }, 'Fail ini mengandungi nama penyumbang. Jangan kongsi melalui WhatsApp atau simpan dalam komputer awam.'));
  if (matchMedia('(max-width: 760px)').matches) kanan.scrollIntoView({ behavior: 'smooth' });
  try {
    if (excel) {
      isi = await minta('jadual', { id: f.id });
      if (failSemasa !== f.id) return;
      k.replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ['Tarikh', 'Masa', 'Nama', 'RM', 'Tabung'].map((t, i) => el('th', { scope: 'col', kelas: i === 3 && 'kanan' }, t)))), el('tbody', {}, isi.baris.map(r => el('tr', {}, el('td', {}, tarikh(r.tarikh).slice(0, -5)), el('td', {}, r.masa || '-'), el('td', {}, r.nama), el('td', { kelas: 'kanan' }, rm(r.jumlah).slice(2)), el('td', {}, r.tabung.replace(/^Tabung /, '')))))));
    } else {
      isi = await minta('isi', { id: f.id });
      if (failSemasa === f.id) await lukisFail(k, isi);
    }
  } catch (e) { if (!e.luput && failSemasa === f.id) k.replaceChildren(el('p', { kelas: 'kosong ralat' }, e.message && !e.name.includes('Exception') ? e.message : 'Fail tidak dapat dipaparkan.')); }
}

/* ruang pengurusan: dokumen dalaman dan gambar solat melimpah (akaun tertentu sahaja, disemak oleh pelayan) */
const simpanFail = new Map(); // fail yang sudah dibuka, dalam ingatan sahaja sehingga log keluar
let senaraiDokumen = null, failDokumen;
const tajukFail = n => n.replace(/\.(pdf|jpe?g|png)$/i, '').replace(/^(\d{4}-\d\d(-\d\d)?|\d{1,3}\s*[-.]?)\s+/, '').replace(/_/g, ' ');
function ambilFail(f) {
  if (!simpanFail.has(f.id)) {
    const p = minta('bukaDokumen', { id: f.id, melimpah: f.melimpah });
    simpanFail.set(f.id, p); p.catch(() => simpanFail.delete(f.id));
  }
  return simpanFail.get(f.id);
}
async function muatDokumen(nama, tajuk, lukis) {
  kepala(nama);
  const g = papar(memuat(tajuk));
  try {
    if (!senaraiDokumen) {
      const d = await minta('dokumen');
      d.melimpah.forEach(f => { f.melimpah = true; });
      senaraiDokumen = d;
    }
  } catch (e) { if (!e.luput && g === giliran) papar(cubaLagi(e, () => muatDokumen(nama, tajuk, lukis))); return; }
  if (g === giliran) lukis(senaraiDokumen, g);
}
const segarkan = f => el('button', { kelas: 'pautan jauh', onclick: () => { senaraiDokumen = null; simpanFail.clear(); f(); } }, 'Muat semula senarai');

function dokumen() {
  return muatDokumen('dokumen', 'Memuatkan senarai dokumen...', d => {
    const semua = d.kumpulan.flatMap(k => k.fail), kanan = el('section', { kelas: 'kad' }, el('p', { kelas: 'kosong' }, 'Pilih satu dokumen untuk melihatnya.'));
    const item = f => el('button', { kelas: 'item', 'aria-pressed': 'false', onclick: e => {
      document.querySelectorAll('.item').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget)));
      lihatDokumen(kanan, f, semua);
    } }, el('b', {}, tajukFail(f.nama)), `${f.jenis === 'pdf' ? 'PDF' : 'Gambar'}, ${saiz(f.saiz)}`);
    papar(el('div', { kelas: 'baris' }, el('h1', {}, 'Dokumen pengurusan'), segarkan(dokumen)), el('p', { kelas: 'nota' }, 'Hanya akaun ini boleh melihat bahagian ini.'),
      semua.length ? el('div', { kelas: 'fail' }, el('section', { kelas: 'kad' }, el('button', { kelas: 'butang penuh', onclick: () => bentang(semua, 0) }, 'Bentang semua'), d.kumpulan.map(k => [el('h2', {}, tajukFail(k.nama)), k.fail.map(item)])), kanan)
        : el('p', { kelas: 'kad kosong' }, 'Belum ada dokumen dalam folder Drive.'));
  });
}
async function lihatDokumen(kanan, f, semua) {
  failDokumen = f.id;
  const k = el('div', { kelas: 'paparan', tabIndex: 0 }, el('p', { kelas: 'kosong' }, 'Memuatkan dokumen...')), turun = el('button', { kelas: 'butang garis' }, 'Muat turun');
  turun.onclick = () => kerja(turun, null, async () => { const x = await minta('bukaDokumen', { id: f.id, muatTurun: true }); muatTurun(new Blob([baitAsal(x.isi)], { type: x.mime }), f.nama); });
  kanan.replaceChildren(el('h2', {}, tajukFail(f.nama)), el('div', { kelas: 'baris', style: 'margin-top:12px' }, el('button', { kelas: 'butang', onclick: () => bentang(semua, semua.indexOf(f)) }, 'Bentang'), turun), k);
  if (matchMedia('(max-width: 760px)').matches) kanan.scrollIntoView({ behavior: 'smooth' });
  try {
    const isi = await ambilFail(f);
    if (failDokumen === f.id && k.isConnected) await lukisFail(k, isi);
  } catch (e) { if (!e.luput && failDokumen === f.id) k.replaceChildren(el('p', { kelas: 'kosong ralat' }, 'Dokumen tidak dapat dipaparkan. Sila cuba lagi.')); }
}

function melimpah() {
  return muatDokumen('melimpah', 'Memuatkan gambar...', async (d, g) => {
    const semua = d.melimpah, kotak = semua.map((f, i) => el('button', { kelas: 'petak', onclick: () => bentang(semua, i) }, el('span', { kelas: 'bingkai' }), el('span', {}, tajukFail(f.nama))));
    papar(el('div', { kelas: 'baris' }, el('h1', {}, 'Solat melimpah'), segarkan(melimpah)), el('p', { kelas: 'nota' }, `${semua.length} gambar. Hanya akaun ini boleh melihatnya.`),
      semua.length ? el('button', { kelas: 'butang', style: 'margin-top:14px', onclick: () => bentang(semua, 0) }, 'Bentang semua') : '', el('div', { kelas: 'galeri' }, kotak));
    const ini = giliran, baris = semua.map((f, i) => [f, i]);
    const pekerja = async () => { // tiga serentak supaya pelayan tidak terbeban
      for (let x; (x = baris.shift()) && ini === giliran;) {
        const [f, i] = x, b = kotak[i].firstChild;
        try { const s = await ambilFail(f); b.replaceChildren(el('img', { src: `data:${s.mime};base64,${s.isi}`, alt: '' })); }
        catch (e) { if (e.luput) return; b.textContent = 'Gagal dimuatkan'; }
      }
    };
    await Promise.all([pekerja(), pekerja(), pekerja()]);
  });
}

/* garis masa dengan dokumen: langkah dari garis-masa.json awam, dokumen dari pelayan selepas log masuk.
   Nama fail bermula dengan tarikh ("2026-12-16 Surat ..."). Dokumen masuk ke langkah yang tarikhnya sama (atau disebut dalam butirannya)
   dan berkongsi perkataan; jika tiada, dokumen menjadi langkahnya sendiri pada tarikh itu. */
const tarikhFail = n => (n.match(/^(\d{4}-\d\d(?:-\d\d)?)\s/) || [])[1] || '';
const tarikhMasa = t => t.length > 7 ? tarikh(t) : BULAN[t.slice(5) - 1] + ' ' + t.slice(0, 4);
const perkataan = t => new Set((t.toLowerCase().match(/[a-z]{5,}/g) || []).filter(x => !['surau', 'kerja', 'projek', 'surat'].includes(x)));
function susunMasa(langkah, fail) {
  const L = langkah.map(l => ({ ...l, dok: [] })), tanpa = [];
  for (const f of fail) {
    const t = tarikhFail(f.nama), w = [...perkataan(tajukFail(f.nama))];
    if (!t) { tanpa.push(f); continue; }
    const sebut = t.length > 7 ? new RegExp('(^|\\D)' + tarikh(t).replace(/ \d+$/, '') + '\\w*\\b') : null;
    let terbaik = null, markah = 0;
    for (const l of L) {
      if (l.sendiri || !(l.tarikh === t || sebut && l.tarikh.slice(0, 4) === t.slice(0, 4) && sebut.test(l.butiran || ''))) continue;
      const a = perkataan(l.tajuk), b = perkataan(l.butiran || ''), m = w.reduce((n, x) => n + (a.has(x) ? 2 : b.has(x) ? 1 : 0), 0);
      if (m > markah) { markah = m; terbaik = l; }
    }
    terbaik = terbaik || L.find(l => l.sendiri && l.tarikh === t);
    if (!terbaik) L.push(terbaik = { tarikh: t, tajuk: 'Dokumen', gambar: [], dok: [], sendiri: true });
    terbaik.dok.push(f);
  }
  const kunci = l => l.tarikh.length > 7 ? l.tarikh : l.tarikh + '-99'; // bulan sahaja: selepas semua tarikh bulan itu
  return [L.map((l, i) => [l, i]).sort(([a, i], [b, j]) => kunci(b).localeCompare(kunci(a)) || i - j).map(x => x[0]), tanpa];
}
function garisMasa() {
  return muatDokumen('garisMasa', 'Memuatkan garis masa...', async (d, g) => {
    let langkah;
    try { const r = await fetch('garis-masa.json', { cache: 'no-store' }); if (!r.ok) throw 0; langkah = await r.json(); }
    catch { if (g === giliran) papar(cubaLagi(new Error('Garis masa tidak dapat dimuatkan.'), garisMasa)); return; }
    if (g !== giliran) return;
    const [L, tanpa] = susunMasa(langkah, d.kumpulan.flatMap(k => k.fail)), urut = [...L].reverse().flatMap(l => l.dok).concat(tanpa); // bentang dari yang paling awal
    const butang = f => el('button', { kelas: 'item', onclick: () => bentang(urut, urut.indexOf(f)) }, el('b', {}, tajukFail(f.nama)), `${f.jenis === 'pdf' ? 'PDF' : 'Gambar'}, ${saiz(f.saiz)}`);
    const senaraiDok = k => k.length ? el('div', { kelas: 'dok' }, k.map(butang)) : null;
    papar(el('div', { kelas: 'baris' }, el('h1', {}, 'Garis masa dan dokumen'), segarkan(garisMasa)), el('p', { kelas: 'nota' }, 'Dokumen hanya kelihatan dalam akaun ini. Garis masa di muka depan tidak menunjukkannya.'),
      urut.length ? el('button', { kelas: 'butang', style: 'margin-top:14px', onclick: () => bentang(urut, 0) }, 'Bentang semua ikut tarikh') : el('p', { kelas: 'nota' }, 'Belum ada dokumen dalam folder Drive.'),
      el('ol', { kelas: 'masa' }, L.map(l => el('li', {}, el('span', { kelas: 'bila' }, tarikhMasa(l.tarikh)), el('h2', {}, l.tajuk), l.butiran ? el('p', {}, l.butiran) : null,
        (l.gambar || []).length ? el('div', { kelas: 'gambar' }, l.gambar.slice(0, 4).map(x => el('img', { src: x.replace(/^gambar\/(.+)\.\w+$/, 'gambar/kecil/$1.webp'), alt: '', loading: 'lazy' }))) : null, senaraiDok(l.dok)))),
      tanpa.length ? el('section', {}, el('h2', {}, 'Tanpa tarikh'), senaraiDok(tanpa)) : '');
  });
}

/* mod bentang: satu muka pada satu masa, memenuhi skrin */
let bentangan = null;
function tamatBentang() {
  if (!bentangan) return;
  const b = bentangan; bentangan = null;
  clearInterval(b.jaga); document.removeEventListener('keydown', b.kekunci, true); removeEventListener('resize', b.saiz);
  if (b.doc) b.doc.destroy();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  b.pentas.remove(); document.querySelectorAll('body > header, main').forEach(x => { x.inert = false; }); document.body.style.overflow = '';
  if (b.asal && b.asal.isConnected) b.asal.focus();
}
function bentang(semua, mula) {
  tamatBentang();
  const layar = el('div', { kelas: 'layar', tabIndex: 0 }), label = el('span', { kelas: 'label', role: 'status' });
  const butang = (t, f, s) => el('button', { type: 'button', onclick: f, ...s }, t);
  const b = { i: mula, muka: 1, jumlah: 1, lebar: false, asal: document.activeElement, guna: Date.now(), no: 0 };
  const lebar = butang('Besarkan', () => { b.lebar = !b.lebar; lebar.textContent = b.lebar ? 'Satu muka' : 'Besarkan'; lukis(); });
  b.pentas = el('div', { kelas: 'pentas', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bentangan' }, layar,
    el('div', { kelas: 'bar' }, label, el('span', { kelas: 'kawal' }, butang('Sebelum', () => gerak(-1)), butang('Seterusnya', () => gerak(1), { kelas: 'utama' }), lebar, butang('Tutup', tamatBentang))));
  const hidup = no => bentangan === b && b.no === no;
  async function lukis(akhir) {
    const no = ++b.no, f = semua[b.i];
    label.textContent = tajukFail(f.nama) + ', memuatkan...';
    try {
      if (b.fail !== f) {
        b.muat = true;
        const isi = await ambilFail(f);
        if (!hidup(no)) return;
        if (b.doc) b.doc.destroy();
        b.doc = b.pdf = null; b.fail = null;
        if (isi.mime === 'application/pdf') {
          pdfjs = pdfjs || import(new URL('pdfjs/pdf.min.js', document.baseURI).href);
          const L = await pdfjs;
          L.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.js', document.baseURI).href;
          const tugas = L.getDocument({ data: baitAsal(isi.isi), isEvalSupported: false }), pdf = await tugas.promise;
          if (!hidup(no)) { tugas.destroy(); return; }
          b.doc = tugas; b.pdf = pdf; b.jumlah = pdf.numPages;
        } else b.jumlah = 1;
        b.fail = f; b.isi = isi; b.muat = false;
        if (akhir) b.muka = b.jumlah;
      }
      const L = layar.clientWidth, T = layar.clientHeight;
      let x;
      if (b.pdf) {
        const m = await b.pdf.getPage(b.muka), v0 = m.getViewport({ scale: 1 }), s = b.lebar ? L / v0.width : Math.min(L / v0.width, T / v0.height), v = m.getViewport({ scale: s * Math.min(2, devicePixelRatio || 1) });
        x = el('canvas', { width: v.width, height: v.height, role: 'img', 'aria-label': 'Muka surat ' + b.muka, style: `width:${v0.width * s}px;height:${v0.height * s}px` });
        await m.render({ canvasContext: x.getContext('2d'), viewport: v }).promise;
      } else x = el('img', { src: `data:${b.isi.mime};base64,${b.isi.isi}`, alt: tajukFail(f.nama), kelas: b.lebar ? 'lebar' : '' });
      if (!hidup(no)) return;
      layar.replaceChildren(x); layar.scrollTop = 0;
      label.textContent = tajukFail(f.nama) + (b.jumlah > 1 ? `, muka ${b.muka}/${b.jumlah}` : '') + (semua.length > 1 ? ` (${b.i + 1} daripada ${semua.length})` : '');
      if (semua[b.i + 1]) ambilFail(semua[b.i + 1]).catch(() => {});
    } catch (e) {
      if (e.luput || !hidup(no)) return;
      b.fail = null; b.jumlah = 1; b.muat = false; layar.replaceChildren(el('p', { kelas: 'gagal' }, 'Dokumen ini tidak dapat dipaparkan. Tekan "Seterusnya" untuk teruskan.')); label.textContent = tajukFail(f.nama);
    }
  }
  function gerak(n) {
    b.guna = Date.now();
    if (b.muat) return; // tekan berulang semasa memuatkan tidak melangkau dokumen
    if (b.fail === semua[b.i] && b.muka + n >= 1 && b.muka + n <= b.jumlah) { b.muka += n; return lukis(); }
    if (!semua[b.i + n]) { label.textContent = n > 0 ? 'Ini yang terakhir.' : 'Ini yang pertama.'; return; }
    b.i += n; b.muka = 1; return lukis(n < 0);
  }
  b.kekunci = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') tamatBentang();
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') gerak(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') gerak(-1);
    else if (e.key === 'Tab') { const t = [...b.pentas.querySelectorAll('button')], i = t.indexOf(document.activeElement); t[(i + (e.shiftKey ? -1 : 1) + t.length) % t.length].focus(); }
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  let tunda; b.saiz = () => { clearTimeout(tunda); tunda = setTimeout(() => bentangan === b && lukis(), 200); };
  // Sesi log masuk tamat selepas 15 minit tanpa permintaan. Semasa membentang, kekalkan sesi sehingga sejam selepas muka terakhir ditukar.
  b.jaga = setInterval(() => { if (Date.now() - b.guna < 36e5) minta('dokumen').catch(() => {}); }, 5 * 6e4);
  bentangan = b;
  document.addEventListener('keydown', b.kekunci, true); addEventListener('resize', b.saiz);
  document.querySelectorAll('body > header, main').forEach(x => { x.inert = true; }); document.body.style.overflow = 'hidden';
  document.body.append(b.pentas); layar.focus();
  const penuh = b.pentas.requestFullscreen && b.pentas.requestFullscreen(); // iPhone tiada; paparan tetap memenuhi tetingkap
  if (penuh) penuh.then(() => { b.penuh = true; }).catch(() => {});
  b.pentas.addEventListener('fullscreenchange', () => { if (b.penuh && !document.fullscreenElement) tamatBentang(); });
  lukis();
}

/* mula */
// admin.html#dokumen dan seterusnya: pautan terus daripada bar admin di muka depan
const TUJU = { permohonan: senarai, rekod: fail, garismasa: garisMasa, dokumen, melimpah };
const tuju = () => TUJU[location.hash.slice(1)];
// Akaun yang melihat dokumen kembali ke muka depan; pautan dalam emel makluman (bendahari.html) terus ke permohonan
function selepasMasuk() {
  if (tuju()) tuju()();
  else if (sesi.dokumen && /\/admin(\.html)?$/.test(location.pathname)) location.replace('index.html');
  else senarai();
}
document.querySelectorAll('[data-pergi]').forEach(b => { b.onclick = () => ({ senarai, fail, garisMasa, dokumen, melimpah })[b.dataset.pergi](); });
$('#keluar').onclick = async () => { try { await minta('keluar'); } catch { /* sesi sudah tamat */ } tukarSesi({}); borangMasuk('Anda telah log keluar.'); };
setInterval(() => { if (sesi.token && Date.now() - sesi.guna > MINIT_SENYAP * 6e4) { tutup(); minta('keluar').catch(() => {}); tukarSesi({}); borangMasuk('Tiada aktiviti selama 15 minit. Sila log masuk semula.'); } }, 2e4);

(async () => {
  $('#contoh').hidden = !SIMULASI;
  if (SIMULASI) {
    await new Promise((ya, tidak) => document.head.append(el('script', { src: 'bendahari-contoh.js', onload: ya, onerror: tidak })));
    pelayanContoh = await contohPelayan(kunci); // sesi contoh hidup dalam ingatan sahaja
    sesi = {};
  } else if (!RESIT_API) { papar(el('div', { kelas: 'kad masuk' }, el('h1', {}, 'Belum dibuka'), el('p', {}, 'Halaman ini belum disambungkan.'))); return; }
  const pautan = location.hash.match(/^#tetapkan=([a-z0-9]+\.[0-9a-f]+)$/);
  if (pautan) { history.replaceState(null, '', location.pathname); tukarSesi({}); borangTetapkan(pautan[1]); }
  else if (sesi.token && location.hash === '#keluar') { try { await minta('keluar'); } catch { /* sesi sudah tamat */ } tukarSesi({}); location.replace('index.html'); }
  else if (sesi.token) (tuju() || (sesi.dokumen ? garisMasa : senarai))();
  else borangMasuk();
})();
