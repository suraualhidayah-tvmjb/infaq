'use strict';
// Borang permohonan resit. RESIT_API ditetapkan dalam tetapan.js.
const $ = s => document.querySelector(s);
const HAD_SLIP = 8 * 1024 * 1024;
const borang = $('#borang-resit'), slip = $('#r-slip');
const simulasi = !location.hostname.endsWith('github.io');
$('#pratonton-resit').hidden = !simulasi;
$('#r-tarikh').max = new Date(Date.now() + 288e5).toISOString().slice(0, 10); // hari ini, waktu Malaysia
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
    $('#resit-berjaya').hidden = false; $('#resit-berjaya').focus(); scrollTo(0, 0);
  } catch {
    $('#ralat-hantar').textContent = 'Permohonan tidak dapat dihantar. Semak sambungan internet dan cuba lagi, atau hubungi Bendahari di 010-803 8100.';
  } finally { b.disabled = false; b.textContent = 'Hantar permohonan'; }
};
