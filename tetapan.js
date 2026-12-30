// Pautan web app (apps-script-resit) untuk borang resit dan halaman Bendahari. Isi sebelum laman sebenar dikemas kini.
const RESIT_API = 'https://script.google.com/macros/s/AKfycbxOC98E_9HesohZGyJwiyZwkm6wP5vnl2jMoeTHaXlHfDN9MrOFVgIfRmwuXb-w0TWU/exec';

// Projek Apps Script ketelusan: kutipan terkini daripada Excel dalam folder Drive "Kutipan". Kosong = guna data.json sahaja.
const KUTIPAN_API = 'https://script.google.com/macros/s/AKfycbxV0-Be1ib5ySaOYtx7WCu93p6dNz8hFzLqe6YtyAc__kscED3bqtVNsSwI4hnNENrl/exec';

// Fasa kutipan, dari bawah ke atas dalam kad muka depan. Kos Fasa 1 dibaca daripada Excel.
// Fasa 2: anggaran kasar 2,542 kaki persegi (1,728 lantai baharu + 814 kawasan wuduk wanita) pada RM15 sekaki persegi. Ganti apabila sebut harga diterima.
// Fasa 3: kos 0 = belum ada anggaran, dipapar "anggaran menyusul". Isi kos apabila AJK sudah tetapkan.
// Fasa seterusnya boleh ditambah sebagai baris baharu.
const FASA = [
  { nama: 'Lantai', kos: 31779, tajuk: 'Hadiahkan ruang untuk satu lagi sujud' },
  { nama: 'Bumbung', kos: 38130, anggaran: true, tajuk: 'Hadiahkan teduhan untuk satu lagi sujud' },
  { nama: 'Dinding', kos: 0, anggaran: true, tajuk: 'Hadiahkan ruang untuk satu lagi sujud' },
];
const BUKA_FASA = 0.9; // fasa seterusnya dibuka apabila fasa sebelumnya sampai 90%
