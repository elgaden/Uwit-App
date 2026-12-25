// Bot Telegram: menerima pesan grup, mencatat, menjawab, mengingatkan.
import Obrolan from '../public/bot/obrolan.js';
import * as D from './data.js';
import { ttd, acak, sidik } from './kunci.js';

export async function tg(env, cara, isi) {
  const r = await fetch(`${env.TELEGRAM_API || 'https://api.telegram.org'}/bot${env.BOT_TOKEN}/${cara}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(isi || {}) });
  const j = await r.json().catch(() => ({ ok: false, description: 'HTTP ' + r.status }));
  if (!j.ok) { const e = Error(`Telegram ${cara}: ${j.description}`); e.kode = j.error_code; throw e }
  return j.result;
}
const diam = p => p.catch(e => console.warn(e.message));
const kirim = (env, chat, teks, o = {}) => tg(env, 'sendMessage', { chat_id: chat, text: teks.slice(0, 4000), link_preview_options: { is_disabled: true }, ...(o.balas ? { reply_parameters: { message_id: o.balas, allow_sending_without_reply: true } } : {}), ...(o.tombol ? { reply_markup: { inline_keyboard: o.tombol } } : {}) });
const reaksi = (env, chat, msg, e) => diam(tg(env, 'setMessageReaction', { chat_id: chat, message_id: msg, reaction: e ? [{ type: 'emoji', emoji: e }] : [] }));
const tb = (text, callback_data) => ({ text, callback_data });
const nama = u => [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 40) || 'Anggota';
const ingat = (env, chat, msg, ids, dari) => env.DB.prepare('INSERT OR REPLACE INTO pesan(chat,msg,ids,dari,at) VALUES(?,?,?,?,?)').bind(chat, msg, ids, dari, Date.now()).run();

export const PERINTAH = [['tagihan', 'Tagihan berikutnya'], ['saldo', 'Saldo semua kantong'], ['rekap', 'Pengeluaran bulan ini'], ['batal', 'Hapus catatan terakhirmu'], ['pengingat', 'Nyalakan atau matikan pengingat tagihan'], ['artha', 'Buka aplikasi Artha'], ['bantuan', 'Contoh cara mencatat']];
const CONTOH = 'Kirim foto bukti bayar, atau tulis seperti chat biasa:\n\nkopi 25rb pakai gopay\ngajian 12jt masuk bca\npindah 500rb dari bca ke gopay\nbayar netflix\ntambah tagihan Netflix 186rb tanggal 5\ntagihan berikutnya apa?\n\nKalau salah, balas pesanku dengan nominal atau kantong yang benar.';

// ---- mencatat ----
const namaAcc = (cfg, i) => cfg.accs.find(a => a.id === i)?.name || 'kantong terhapus';
export const baris = (cfg, t) => t.type === 'move' ? `Pindah ${D.rp(t.amt)} dari ${namaAcc(cfg, t.acc)} ke ${namaAcc(cfg, t.to)}` : `${t.note || t.cat} ${t.type === 'in' ? '+' : ''}${D.rp(t.amt)}\n${t.cat}, ${t.type === 'in' ? 'masuk ke' : 'dari'} ${namaAcc(cfg, t.acc)}`;
const tombolCatat = t => [[tb('Batal', 'batal'), ...(t ? [tb('Ganti kantong', 'kantong')] : []), ...(t?.type === 'out' ? [tb(t.cat === 'Jajan' ? 'Jadikan tetap' : 'Jadikan jajan', 'jenis')] : [])]];
const isiCatat = (cfg, L, hari, awal = 'Tercatat') => (L.length > 1 ? `${L.length} catatan tersimpan\n\n${L.map(t => baris(cfg, t)).join('\n\n')}` : `${awal}: ${baris(cfg, L[0])}`) + (L.some(t => t.date !== hari) ? `\nTanggal ${D.tglPendek(L[0].date)}` : '');

export async function catat(env, k, L, o) { // k: {cfg,hari}, o: {chat,msg,dari,nama,awal,fid,catatan}
  const ids = L.map((_, i) => `t${Math.abs(o.chat)}-${o.msg}-${i}`), at = Date.now();
  if (o.fid) for (const [i, t] of L.entries()) { t.fid = o.fid; t.foto = `${o.asal}/foto/${ids[i]}?s=${await ttd(env, 'foto', ids[i])}` }
  await D.tulis(env.DB, L.map((t, i) => ['transaksi/' + ids[i], { ...t, at: at + i, oleh: o.nama, olehId: o.dari }]));
  const mirip = L.length === 1 && !L[0].bill ? await D.kembar(env.DB, L[0], ids) : null;
  const m = await kirim(env, o.chat, isiCatat(k.cfg, L, k.hari, o.awal) + (o.catatan ? '\n\n' + o.catatan : '') + (mirip ? `\n\nSudah ada catatan dengan nominal dan tanggal yang sama${mirip.oleh ? ` dari ${mirip.oleh}` : ''}. Kalau ini dobel, tekan Batal.` : ''), { balas: o.msg, tombol: tombolCatat(L.length === 1 ? L[0] : null) });
  await ingat(env, o.chat, m.message_id, ids.join(), o.dari);
}
async function hapus(env, chat, msg, ids) {
  await D.tulis(env.DB, ids.split(',').map(i => ['transaksi/' + i, null]));
  await env.DB.prepare('DELETE FROM pesan WHERE chat=? AND msg=?').bind(chat, msg).run();
  await diam(tg(env, 'editMessageText', { chat_id: chat, message_id: msg, text: 'Catatan ini dibatalkan.' }));
}
async function ubah(env, chat, msg, id, ganti) {
  const t = await D.ambil(env.DB, 'transaksi/' + id); if (!t) return null;
  const { cfg } = await D.atur(env.DB), b = { ...t, ...ganti };
  if (b.type === 'move' && b.acc === b.to) return null;
  await D.tulis(env.DB, [['transaksi/' + id, b]]);
  await diam(tg(env, 'editMessageText', { chat_id: chat, message_id: msg, text: isiCatat(cfg, [b], D.hariIni(env), 'Sudah diganti'), reply_markup: { inline_keyboard: tombolCatat(b) } }));
  return b;
}
const dariTagihan = (b, acc, hari) => ({ type: 'out', cat: 'Biaya Tetap', amt: b.amt, note: b.name, date: hari, acc, ...(b.id === 'loan' ? { loan: true } : { bill: b.id, billM: b.m }) });

// ---- menjawab ----
const brTagihan = b => `${b.name} ${D.rp(b.amt)}${b.n === null ? '' : `, ${D.kapan(b.n)} (${D.tglPendek(b.due)})`}`;
export function jawabTagihan(T, cicil, id) {
  const b = id && T.find(b => b.id === id);
  if (b) return { teks: b.id === 'loan' ? `${b.name} ${D.rp(b.amt)} per bulan, sisa ${cicil.sisa} bulan.${cicil.paid ? ' Bulan ini sudah dibayar.' : ''}` : brTagihan(b) + '.', tombol: b.id === 'loan' && cicil.paid ? null : [[tb('Sudah dibayar', `lunas:${b.id}:${b.m}`)]] };
  const J = T.filter(b => b.n !== null); if (!J.length) return { teks: 'Belum ada tagihan. Tulis misalnya: tambah tagihan Netflix 186rb tanggal 5' };
  const d = J.filter(b => b.n <= 30);
  return { teks: `Berikutnya: ${brTagihan(J[0])}.` + (J.length > 1 ? `\n\nSetelah itu\n${J.slice(1, 6).map(brTagihan).join('\n')}` : '') + (d.length > 1 ? `\n\nTotal 30 hari ke depan ${D.rp(d.reduce((s, b) => s + b.amt, 0))}.` : ''), tombol: [[tb(`${J[0].name} sudah dibayar`.slice(0, 60), `lunas:${J[0].id}:${J[0].m}`)]] };
}
async function jawab(env, k, h, o) {
  const { cfg, hari, T, cicil } = k;
  if (h.aksi === 'tagihan') return jawabTagihan(T, cicil, h.bill);
  if (h.aksi === 'saldo') { const s = await D.saldo(env.DB, cfg); return { teks: h.acc ? `Saldo ${namaAcc(cfg, h.acc)} ${D.rp(s[h.acc])}.` : `Total ${D.rp(Object.values(s).reduce((a, b) => a + b, 0))}\n\n` + cfg.accs.map(a => `${a.name} ${D.rp(s[a.id])}`).join('\n') } }
  if (h.aksi === 'rekap') {
    const a = h.jangka === 'hari' ? hari : h.jangka === 'minggu' ? D.mundur(hari, 6) : hari.slice(0, 8) + '01', r = await D.rekap(env.DB, a, hari);
    return { teks: `${{ hari: 'Hari ini', minggu: '7 hari terakhir', bulan: 'Bulan ini' }[h.jangka]}\nKeluar ${D.rp(r.keluar)}\nMasuk ${D.rp(r.masuk)}` + (r.keluar ? `\n\nBiaya tetap ${D.rp(r.tetap)}\nJajan ${D.rp(r.keluar - r.tetap)}\n\nPaling besar\n${r.besar.map(t => `${t.note || t.cat} ${D.rp(t.amt)}`).join('\n')}` : '') };
  }
  if (h.aksi === 'tagihan-baru') {
    if (!h.day) return { teks: `Jatuh temponya tiap tanggal berapa? Tulis lengkap, misalnya: tambah tagihan ${h.name} ${D.rp(h.amt)} tanggal 20` };
    const kini = hari.slice(0, 7), b = { id: 'k' + Date.now().toString(36), name: h.name.slice(0, 40), amt: h.amt, day: h.day, cat: 'Rumah tangga', from: D.tempo(kini, h.day) < hari ? D.geser(kini, 1) : kini, acc: '' };
    if (cfg.bills.some(q => q.name.toLowerCase() === b.name.toLowerCase())) return { teks: `Tagihan ${b.name} sudah ada. Ubah nominal atau tanggalnya di Artha.` };
    for (let i = 0; i < 3; i++) { const c = await D.atur(env.DB); if (await D.tulisAtur(env.DB, { ...c.cfg, bills: [...c.cfg.bills, b] }, c.rev)) return { teks: `Tagihan ${b.name} ${D.rp(b.amt)} ditambahkan. Pertama jatuh tempo ${D.tglPendek(D.tempo(b.from, b.day))}.` } }
    return { teks: 'Tagihannya belum tersimpan. Coba kirim sekali lagi.' };
  }
  if (h.aksi === 'urung') { const t = await D.terakhir(env.DB, o.dari, o.chat); if (!t) return { teks: 'Tidak ada catatanmu dalam 24 jam terakhir. Untuk catatan lama, hapus lewat Artha.' }; await hapus(env, o.chat, t.msg, t.ids); return { teks: 'Catatan terakhirmu sudah dihapus.' } }
  if (h.aksi === 'bantu') return { teks: h.makasih ? 'Sama-sama.' : CONTOH };
  return { teks: 'Aku belum menangkap nominalnya. Coba tulis seperti ini: makan siang 35rb' };
}
export async function konteks(env, dari) {
  const { cfg } = await D.atur(env.DB), hari = D.hariIni(env), [{ T, cicil }, akun] = await Promise.all([D.tagihan(env.DB, cfg, hari), D.akunBiasa(env.DB, cfg, dari)]);
  return { cfg, hari, T, cicil, akun, accs: cfg.accs, bills: T };
}
const rapikan = (k, { aksi, bill, ...t }) => { const b = bill && k.T.find(q => q.id === bill); if (t.note) t.note = t.note.slice(0, 120); return !b || t.type !== 'out' ? t : b.id === 'loan' ? { ...t, note: t.note || b.name, loan: true } : { ...t, note: b.name, bill, billM: b.m } };

// Di grup, obrolan biasa tidak boleh ikut tercatat. Angka tanpa satuan hanya diterima bila mirip harga.
const SATUAN = /(?:rp\.?\s*\d)|\d\s*(?:rb|ribu|rebu|k|jt|juta)\b|\d{1,3}(?:[.,]\d{3})+(?!\d)|\b(?:ribu|juta|seribu|sejuta|goceng|ceban|noceng|gocap|seceng)\b/i;
export function layak(teks, H) {
  if (/\?/.test(teks) || teks.split(/\s+/).length > 12 * H.length) return false;
  if (/\b(harganya|katanya|kalo|kalau|mau|pengen|pengin|rencana|nanti|besok|bakal|kira-kira|sekitar|butuh|diskon|gimana|kayaknya|utang|hutang)\b/i.test(teks)) return false;
  return H.every(h => h.aksi === 'catat' && (h.note || h.type === 'move' || h.type === 'in')) && (SATUAN.test(teks) || H.every(h => h.amt >= 1000 && h.amt < 1e7 && h.amt % 100 === 0 && !(h.amt >= 1900 && h.amt <= 2100)));
}
const TANYA = /\?|\bberapa\b|\bkapan\b|\bapa(?: aja| saja)?\b|\bcek\b|\blihat\b/i;

// ---- foto bukti bayar ----
export async function antreFoto(env, m, o, teks) {
  const f = m.photo ? m.photo[m.photo.length - 1] : m.document, id = `${Math.abs(o.chat)}-${o.msg}`;
  if (f.file_size > 19e6) return kirim(env, o.chat, 'Berkasnya terlalu besar untuk kubaca (batasnya 20 MB). Kirim sebagai foto biasa, ya.', { balas: o.msg });
  await env.DB.prepare("INSERT OR IGNORE INTO baca(id,chat,msg,dari,nama,fid,pdf,teks,at,status) VALUES(?,?,?,?,?,?,?,?,?,'antre')").bind(id, o.chat, o.msg, o.dari, o.nama, f.file_id, m.document?.mime_type === 'application/pdf' ? 1 : 0, teks.slice(0, 300), Date.now()).run();
  await reaksi(env, o.chat, o.msg, '👀');
  await jalankanBaca(env, o.asal);
}
// Membuka halaman pembaca di peramban milik Cloudflare. Halaman itu menghabiskan antrean, lalu mengirim hasilnya ke sini.
export async function jalankanBaca(env, asal) {
  if (!env.BROWSER?.quickAction) return;
  const exp = Date.now() + 18e4, url = `${asal}/baca/otomatis.html#${exp}.${await ttd(env, 'baca', exp)}`;
  try {
    const r = await env.BROWSER.quickAction('content', { url, gotoOptions: { waitUntil: 'domcontentloaded', timeout: 30000 }, waitForSelector: { selector: '#selesai', timeout: 55000 } });
    if (r && !r.ok) console.warn('peramban', r.status); await r?.body?.cancel?.();
  } catch (e) { console.warn('peramban', e.message) }
}
const caption = (k, teks) => { if (!teks) return {}; const h = Obrolan.paham(`${teks.replace(/\n/g, ' ')} 1rb`, k)[0]; return h?.aksi === 'catat' ? h : {} };
export async function hasilBaca(env, asal, j, r) { // r: {total,yakin,tanggal,tempat,jenis,teks,n} dari halaman pembaca
  const o = { chat: j.chat, msg: j.msg, dari: j.dari, nama: j.nama, fid: j.fid, asal }, k = await konteks(env, j.dari), c = caption(k, j.teks);
  if (!r?.total) {
    await reaksi(env, j.chat, j.msg, '');
    if (r && r.n < 4 && !j.teks && j.chat < 0) return; // foto biasa, bukan bukti bayar
    const m = await kirim(env, j.chat, r ? 'Totalnya tidak ketemu di foto ini. Balas pesan ini dengan nominalnya, misalnya: belanja 87.500' : 'Foto ini belum bisa kubaca. Balas pesan ini dengan nominalnya, misalnya: belanja 87.500', { balas: j.msg });
    return ingat(env, j.chat, m.message_id, 'baca:' + j.id, j.dari);
  }
  const A = Obrolan.cari(String(r.teks || '').replace(/\b(sumber|pindah|transfer)\s+dana\b/gi, ' '), k.accs), tpt = (r.tempat || '').toLowerCase(), b = c.bill ? k.T.find(q => q.id === c.bill) : tpt && k.T.find(q => q.id !== 'loan' && q.name.toLowerCase() === tpt);
  const disebut = j.teks && Obrolan.cari(j.teks, k.accs).length, acc = disebut && c.acc ? c.acc : A.length === 1 ? A[0].x.id : b?.acc && k.accs.some(a => a.id === b.acc) ? b.acc : k.akun;
  const t = { type: c.type || 'out', amt: r.total, date: r.tanggal && r.tanggal <= k.hari ? r.tanggal : c.date || k.hari, acc, note: (c.note || r.tempat || 'Bukti bayar').slice(0, 120) };
  if (t.type === 'move') t.to = c.to; else t.cat = t.type === 'in' ? c.cat : c.note && c.cat === 'Biaya Tetap' || b ? 'Biaya Tetap' : r.jenis;
  if (b && t.type === 'out') { t.note = b.name; if (b.id === 'loan') t.loan = true; else { t.bill = b.id; t.billM = b.m } }
  if (t.type === 'move' && t.acc === t.to) t.acc = c.acc;
  await catat(env, k, [t], { ...o, awal: r.yakin ? 'Tercatat' : 'Tercatat, tapi tolong cek nominalnya' });
  await reaksi(env, j.chat, j.msg, '👌');
}

// ---- pesan masuk ----
async function pemilikBaru(env, m, kode) {
  const u = m.from;
  if (!kode || !await D.pakaiKunci(env.DB, 'pemilik:' + await sidik(kode))) return kirim(env, m.chat.id, 'Kodenya sudah dipakai atau kedaluwarsa. Buka lagi halaman pemasangan untuk mendapat kode baru.');
  await env.DB.batch([env.DB.prepare('UPDATE anggota SET pemilik=0'), env.DB.prepare('INSERT INTO anggota(id,nama,pemilik,aktif) VALUES(?,?,1,1) ON CONFLICT(id) DO UPDATE SET pemilik=1, aktif=1, nama=excluded.nama').bind(u.id, nama(u))]);
  const bot = await tg(env, 'getMe');
  return kirim(env, m.chat.id, `Halo ${nama(u)}, sekarang kamu pemilik bot ini.\n\nLangkah terakhir: masukkan aku ke grup keuanganmu, lalu jadikan aku admin supaya foto dan chat di grup bisa kubaca.\n\nKamu juga bisa mencatat langsung di sini.`, { tombol: [[{ text: 'Masukkan ke grup', url: `https://t.me/${bot.username}?startgroup=artha&admin=manage_chat` }]] });
}
async function bukaArtha(env, asal, m) {
  if (m.chat.type !== 'private') { const b = await tg(env, 'getMe'); return kirim(env, m.chat.id, 'Artha dibuka lewat chat pribadi denganku. Setelah masuk, tekan tombol Artha di kiri bawah.', { balas: m.message_id, tombol: [[{ text: 'Chat dengan bot', url: `https://t.me/${b.username}?start=artha` }]] }) }
  const k = acak(); await D.simpanKunci(env.DB, 'masuk:' + await sidik(k), m.from.id, 6e5);
  return kirim(env, m.chat.id, 'Buka Artha di dalam Telegram, atau di peramban supaya bisa dipasang di layar utama HP. Tautan peramban berlaku 10 menit dan hanya sekali pakai, jangan diteruskan ke orang lain.', { tombol: [[{ text: 'Buka Artha', web_app: { url: asal + '/' } }], [{ text: 'Buka di peramban', url: `${asal}/masuk#${k}` }]] });
}
async function pesan(env, asal, m) {
  const chat = m.chat.id, grup = m.chat.type !== 'private', db = env.DB;
  if (m.migrate_to_chat_id) return db.prepare('UPDATE OR REPLACE grup SET id=? WHERE id=?').bind(m.migrate_to_chat_id, chat).run();
  if (m.migrate_from_chat_id) return;
  if (m.left_chat_member && !m.left_chat_member.is_bot) return db.prepare('UPDATE anggota SET aktif=0 WHERE id=? AND pemilik=0').bind(m.left_chat_member.id).run();
  const admin = grup && m.sender_chat?.id === chat, u = m.from; if (!u || u.is_bot && !admin) return;
  let teks = (m.text || m.caption || '').trim(); const cmd = teks.match(/^\/([a-z]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/i);
  if (!grup && cmd?.[1] === 'start' && cmd[3] && cmd[3] !== 'artha') return pemilikBaru(env, m, cmd[3].trim());

  const [a, g] = await db.batch([db.prepare('SELECT * FROM anggota WHERE id=?').bind(u.id), db.prepare('SELECT 1 FROM grup WHERE id=?').bind(chat)]).then(r => r.map(q => q.results[0]));
  if (grup && cmd?.[1] === 'start') return; // dikirim Telegram sendiri saat bot ditambahkan
  if (grup) { if (!g) { if (a?.pemilik && cmd) return sambungGrup(env, m.chat, false); return } }
  else if (!a?.aktif) return kirim(env, chat, 'Bot ini milik pribadi, jadi aku hanya melayani pemilik dan anggota grupnya.');
  if (grup && !admin && (!a || !a.aktif || a.nama !== nama(u))) await db.prepare('INSERT INTO anggota(id,nama) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET nama=excluded.nama, aktif=1').bind(u.id, nama(u)).run();
  const o = { chat, msg: m.message_id, dari: admin ? 0 : u.id, nama: admin ? 'Admin grup' : nama(u), asal };

  // memperbaiki catatan dengan membalas pesan bot, atau memberi nominal untuk foto yang gagal dibaca
  const re = m.reply_to_message; let foto = null;
  if (re && teks && !cmd) {
    const p = await db.prepare('SELECT ids FROM pesan WHERE chat=? AND msg=?').bind(chat, re.message_id).first();
    const jid = p?.ids.startsWith('baca:') ? p.ids.slice(5) : !p && (re.photo || re.document) ? `${Math.abs(chat)}-${re.message_id}` : null;
    if (jid) foto = await db.prepare("SELECT * FROM baca WHERE id=? AND status='gagal'").bind(jid).first();
    else if (p) {
      const { cfg } = await D.atur(db), n = Obrolan.nominal(teks), A = Obrolan.cari(teks, cfg.accs), satu = !p.ids.includes(',');
      if (/^\W*(batal|batalkan|hapus|salah|gak jadi|ga jadi|nggak jadi)\W*$/i.test(teks)) return hapus(env, chat, re.message_id, p.ids);
      let sisa = teks.toLowerCase().replace(/\b(salah|harusnya|seharusnya|bukan|ganti|jadi|jadiin|nominalnya|totalnya|yang|bener|benar|koreksi|ralat|pakai|pake|dari|via|lewat|ke|itu|ya|rp|rb|ribu|jt|juta|k)\b/g, ' ').replace(/\d+(?:[.,]\d+)*\s*(?:rb|ribu|jt|juta|k)?/g, ' ');
      for (const q of A) sisa = sisa.replace(q.n, ' ');
      if (satu && (n || A.length === 1) && !/\p{L}{2}/u.test(sisa)) { const b = await ubah(env, chat, re.message_id, p.ids, { ...(n ? { amt: n } : {}), ...(A.length === 1 ? { acc: A[0].x.id } : {}) }); if (b) return reaksi(env, chat, m.message_id, '👌') }
    }
  }

  const berkas = m.photo || /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(m.document?.mime_type || '');
  if (berkas) {
    if (teks && Obrolan.nominal(teks)) { const k = await konteks(env, u.id), H = Obrolan.paham(teks, k); if (H.every(h => h.aksi === 'catat')) return catat(env, k, H.map(h => rapikan(k, h)), { ...o, fid: (m.photo?.at(-1) || m.document).file_id }) }
    return antreFoto(env, m, o, teks);
  }
  if (!teks) return;
  if (cmd) {
    const c = cmd[1].toLowerCase();
    if (c === 'artha' || c === 'buka' || c === 'start' && cmd[3] === 'artha') return bukaArtha(env, asal, m);
    if (c === 'pengingat') { const on = (await D.lihatKunci(db, 'pengingat')) !== 'mati', mau = /mati|off/i.test(cmd[3] || '') ? false : /nyala|on/i.test(cmd[3] || '') ? true : !on; await D.simpanKunci(db, 'pengingat', mau ? 'nyala' : 'mati'); return kirim(env, chat, mau ? 'Pengingat tagihan nyala. Aku mengabari jam 8 pagi: 3 hari sebelumnya, sehari sebelumnya, dan di hari jatuh tempo.' : 'Pengingat tagihan mati. Kirim /pengingat lagi untuk menyalakannya.', { balas: o.msg }) }
    const h = { tagihan: { aksi: 'tagihan' }, saldo: { aksi: 'saldo' }, rekap: { aksi: 'rekap', jangka: /hari/.test(cmd[3]) ? 'hari' : /minggu/.test(cmd[3]) ? 'minggu' : 'bulan' }, batal: { aksi: 'urung' }, bantuan: { aksi: 'bantu' }, start: { aksi: 'bantu' }, help: { aksi: 'bantu' } }[c];
    if (!h) return; const j = await jawab(env, await konteks(env, u.id), h, o); return kirim(env, chat, j.teks, { balas: o.msg, tombol: j.tombol });
  }
  // dipanggil langsung: "@bot", "artha ...", atau membalas pesan bot
  const sebut = teks.match(/^\s*(?:hai |halo |hey )?arth?a\b[\s,:!]*/i) || teks.match(/@\w*bot\b\s*/i), panggil = !grup || !!sebut || re?.from?.is_bot || !!foto;
  if (sebut) teks = teks.replace(sebut[0], '').trim() || 'bantuan';
  const k = await konteks(env, u.id), H = Obrolan.paham(teks, k), C = H.filter(h => h.aksi === 'catat');
  if (C.length === H.length) {
    if (!panggil && !layak(teks, H)) return;
    if (panggil && /\?\s*$/.test(teks)) return kirim(env, chat, 'Kalau itu pengeluaran, tulis tanpa tanda tanya supaya kucatat.', { balas: o.msg });
    const L = C.map(h => rapikan(k, h)); if (foto && !L[0].note) L[0].note = 'Bukti bayar';
    await catat(env, k, L, foto ? { ...o, msg: foto.msg, fid: foto.fid } : o);
    if (foto) await db.prepare("UPDATE baca SET status='selesai' WHERE id=?").bind(foto.id).run();
    return;
  }
  const h = H[0], pendek = teks.split(/\s+/).length <= 8;
  if (h.aksi === 'bayar' && (panggil || pendek)) {
    const b = k.T.find(q => q.id === h.bill); if (!b) return;
    if (b.id === 'loan' && k.cicil.paid) return kirim(env, chat, `${b.name} bulan ini sudah tercatat lunas.`, { balas: o.msg });
    return catat(env, k, [dariTagihan(b, h.acc || (k.accs.some(a => a.id === b.acc) ? b.acc : k.akun), h.date)], { ...o, awal: `Tagihan ${D.namaBulan(b.m)} lunas` });
  }
  const tanya = pendek && TANYA.test(teks) && (/\b(tagihan|cicilan|jatuh tempo|saldo|pengeluaran|pemasukan|rekap|laporan)\b/i.test(teks)) && ['tagihan', 'saldo', 'rekap'].includes(h.aksi);
  if (!panggil && !tanya && !(h.aksi === 'tagihan-baru' && pendek) && !(pendek && /^\W*(tagihan|saldo|rekap)(\s+(berikutnya|bulan ini|minggu ini|hari ini))?\W*$/i.test(teks))) return;
  const j = await jawab(env, k, h, o); return kirim(env, chat, j.teks, { balas: o.msg, tombol: j.tombol });
}

// ---- tombol ----
async function tombol(env, q) {
  const db = env.DB, u = q.from, m = q.message, chat = m?.chat?.id, beres = s => diam(tg(env, 'answerCallbackQuery', { callback_query_id: q.id, ...(s ? { text: s } : {}) }));
  if (!chat) return beres();
  const [a, g, p] = await db.batch([db.prepare('SELECT * FROM anggota WHERE id=? AND aktif=1').bind(u.id), db.prepare('SELECT 1 FROM grup WHERE id=?').bind(chat), db.prepare('SELECT * FROM pesan WHERE chat=? AND msg=?').bind(chat, m.message_id)]).then(r => r.map(z => z.results[0]));
  if (m.chat.type === 'private' ? !a : !g) return beres('Kamu belum terdaftar di sini.');
  const [aksi, id, bln] = q.data.split(':');
  if (aksi === 'lunas') {
    const k = await konteks(env, u.id), b = k.T.find(z => z.id === id);
    if (!b || b.m !== bln || id === 'loan' && k.cicil.paid) return beres('Tagihan ini sudah tercatat lunas.');
    // satu kunci per tagihan per bulan, supaya dua orang yang menekan bersamaan tidak mencatat dua kali
    const r = await db.prepare('INSERT INTO kunci(k,v,exp) VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(`lunas:${id}:${bln}`, '1', Date.now() + 15000).run(); if (!r.meta.changes) return beres('Sedang dicatat.');
    await catat(env, k, [dariTagihan(b, k.accs.some(z => z.id === b.acc) ? b.acc : k.akun, k.hari)], { chat, msg: m.message_id, dari: u.id, nama: nama(u), awal: `Tagihan ${D.namaBulan(b.m)} lunas` });
    return beres('Tercatat lunas');
  }
  if (!p || p.ids.startsWith('baca:')) return beres('Catatan ini sudah tidak ada.');
  if (aksi === 'batal') { await hapus(env, chat, m.message_id, p.ids); return beres('Dibatalkan') }
  const papan = K => diam(tg(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: m.message_id, reply_markup: { inline_keyboard: K } }));
  if (aksi === 'kantong') { const { cfg } = await D.atur(db), B = cfg.accs.slice(0, 40).filter(z => z.id.length < 50).map(z => tb(z.name, 'k:' + z.id)), K = []; while (B.length) K.push(B.splice(0, 2)); await papan([...K, [tb('Kembali', 'kembali')]]); return beres() }
  const t = await D.ambil(db, 'transaksi/' + p.ids); if (!t) return beres('Catatan ini sudah dihapus.');
  if (aksi === 'kembali') { await papan(tombolCatat(t)); return beres() }
  if (aksi === 'k') { const { cfg } = await D.atur(db); if (!cfg.accs.some(z => z.id === id)) return beres('Kantong itu sudah tidak ada.'); return beres(await ubah(env, chat, m.message_id, p.ids, { acc: id }) ? `Dipindah ke ${namaAcc(cfg, id)}` : 'Kantong asal dan tujuan tidak boleh sama.') }
  if (aksi === 'jenis' && t.type === 'out') { await ubah(env, chat, m.message_id, p.ids, { cat: t.cat === 'Jajan' ? 'Biaya Tetap' : 'Jajan' }); return beres('Jenisnya diganti') }
  return beres();
}

// ---- masuk dan keluar grup ----
async function sambungGrup(env, chat, sudahAdmin) {
  await env.DB.prepare('INSERT INTO grup(id,nama) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET nama=excluded.nama').bind(chat.id, chat.title || 'Grup').run();
  const bot = await tg(env, 'getMe'); let baca = sudahAdmin || bot.can_read_all_group_messages;
  if (!baca) baca = (await tg(env, 'getChatMember', { chat_id: chat.id, user_id: bot.id }).catch(() => null))?.status === 'administrator';
  return kirim(env, chat.id, baca ? `Aku siap mencatat untuk grup ini.\n\n${CONTOH}` : 'Halo! Satu langkah lagi: jadikan aku admin grup ini supaya foto dan chat kalian bisa kubaca. Tidak perlu izin apa pun, cukup status adminnya.');
}
async function statusBot(env, c) {
  const st = c.new_chat_member.status, lama = c.old_chat_member.status, db = env.DB; if (c.chat.type === 'private' || c.chat.type === 'channel') return;
  if (st === 'left' || st === 'kicked') return db.prepare('DELETE FROM grup WHERE id=?').bind(c.chat.id).run();
  const ada = await db.prepare('SELECT 1 FROM grup WHERE id=?').bind(c.chat.id).first();
  if (!ada) { const a = await db.prepare('SELECT pemilik FROM anggota WHERE id=?').bind(c.from.id).first(); if (!a?.pemilik) { await diam(kirim(env, c.chat.id, 'Bot ini milik pribadi, jadi aku pamit. Hanya pemiliknya yang bisa memasukkanku ke grup.')); return diam(tg(env, 'leaveChat', { chat_id: c.chat.id })) } }
  if (!ada || st === 'administrator' && lama !== 'administrator') return sambungGrup(env, c.chat, st === 'administrator');
}

export async function terima(env, asal, up) {
  const baru = await env.DB.prepare('INSERT OR IGNORE INTO upd(id,at) VALUES(?,?)').bind(up.update_id, Date.now()).run();
  if (!baru.meta.changes) return; // kiriman ulang dari Telegram
  if (up.message) return pesan(env, asal, up.message);
  if (up.callback_query) return tombol(env, up.callback_query);
  if (up.my_chat_member) return statusBot(env, up.my_chat_member);
}

// ---- pengingat jam 8 pagi ----
export async function ingatkan(env) {
  const db = env.DB, hari = D.hariIni(env); if (D.jam(env) < 8 || D.jam(env) > 20) return;
  if (await D.lihatKunci(db, 'diingatkan') === hari) return; await D.simpanKunci(db, 'diingatkan', hari);
  if (await D.lihatKunci(db, 'pengingat') === 'mati') return;
  const { cfg } = await D.atur(db), { T } = await D.tagihan(db, cfg, hari), L = T.filter(b => b.n !== null && ([3, 1, 0].includes(b.n) || b.n < 0 && -b.n % 3 === 1)); if (!L.length) return;
  let tuju = (await db.prepare('SELECT id FROM grup').all()).results; if (!tuju.length) tuju = (await db.prepare('SELECT id FROM anggota WHERE pemilik=1').all()).results;
  for (const g of tuju) await diam(kirim(env, g.id, `Pengingat tagihan\n\n${L.map(brTagihan).join('\n')}${L.length > 1 ? `\n\nTotal ${D.rp(L.reduce((s, b) => s + b.amt, 0))}` : ''}`, { tombol: L.slice(0, 8).map(b => [tb(`${b.name} sudah dibayar`.slice(0, 60), `lunas:${b.id}:${b.m}`)]) }));
}
