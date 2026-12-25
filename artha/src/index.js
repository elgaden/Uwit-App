// Artha di Cloudflare: layar Artha, data, dan bot Telegram dalam satu tempat.
import * as D from './data.js';
import { ttd, acak, sidik, sama, cekTelegram, buatSesi, bacaSesi } from './kunci.js';
import { tg, terima, hasilBaca, jalankanBaca, ingatkan, PERINTAH } from './bot.js';
import { halaman, halamanMasuk } from './halaman.js';

const json = (o, status = 200, h = {}) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" };
const BULAN = 30 * 864e5, JALUR = /^(pengaturan|(?:transaksi|ikon)\/[\w-]{1,64})$/;

async function siapa(env, req) { const id = await bacaSesi(env, req); return id === null ? null : env.DB.prepare('SELECT id,nama,pemilik FROM anggota WHERE id=? AND aktif=1').bind(id).first() }
async function tubuh(req, maks = 2e5) { if (+(req.headers.get('content-length') || 0) > maks) return null; const t = await req.text(); if (t.length > maks) return null; try { return JSON.parse(t) } catch { return null } }
const teks = (v, n) => v === undefined || typeof v === 'string' && v.length <= n;
function sah(j, v) { // bentuk data yang boleh disimpan dari layar Artha
  if (v === null) return j !== 'pengaturan';
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const n = JSON.stringify(v).length;
  if (j === 'pengaturan') return n < 6e4 && Array.isArray(v.accs) && v.accs.length > 0 && v.accs.length <= 60 && v.accs.every(a => typeof a?.id === 'string' && typeof a.name === 'string' && Number.isFinite(a.start || 0)) && Array.isArray(v.bills || []) && (v.bills || []).every(b => typeof b?.id === 'string' && typeof b.name === 'string' && b.amt > 0 && b.day >= 1 && b.day <= 31 && /^\d{4}-\d\d$/.test(b.from));
  if (j.startsWith('ikon/')) return n < 1e5 && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v.src || '') && /^#[0-9a-f]{6}$/i.test(v.c || '');
  return n < 4e3 && ['out', 'in', 'move'].includes(v.type) && Number.isFinite(v.amt) && v.amt > 0 && v.amt < 1e13 && /^\d{4}-\d\d-\d\d$/.test(v.date) && typeof v.acc === 'string' && teks(v.note, 200) && teks(v.cat, 40) && teks(v.to, 64) && teks(v.bill, 64) && (v.billM === undefined || /^\d{4}-\d\d$/.test(v.billM));
}

async function api(env, req, url) {
  const db = env.DB, p = url.pathname;
  if (p === '/api/masuk' && req.method === 'POST') { // dari Mini App Telegram (data) atau tautan sekali pakai (kode)
    const b = await tubuh(req, 1e4); let id = null;
    if (typeof b?.data === 'string') id = (await cekTelegram(env, b.data))?.id ?? null;
    else if (typeof b?.kode === 'string' && /^[0-9a-f]{40}$/.test(b.kode)) { const v = await D.pakaiKunci(db, 'masuk:' + await sidik(b.kode)); id = v === null ? null : +v }
    const u = id && await db.prepare('SELECT id,nama FROM anggota WHERE id=? AND aktif=1').bind(id).first();
    if (!u) return json({ galat: 'Akun Telegram ini belum terdaftar, atau tautannya sudah kedaluwarsa.' }, 403);
    const t = await buatSesi(env, u.id, b.data ? 864e5 : BULAN);
    return b.data ? json({ kunci: t, nama: u.nama }) : json({ nama: u.nama }, 200, { 'set-cookie': `artha=${t}; Path=/; Max-Age=${BULAN / 1000}; HttpOnly; Secure; SameSite=Lax` });
  }
  const u = await siapa(env, req); if (!u) return json({ galat: 'Belum masuk' }, 401);
  if (p === '/api/data' && req.method === 'GET') {
    const s = Math.max(0, parseInt(url.searchParams.get('sejak')) || 0);
    const [r, d] = await db.batch([db.prepare("SELECT v FROM kunci WHERE k='rev'"), db.prepare('SELECT j,isi,rev FROM dok WHERE rev>?').bind(s)]);
    return json(`{"rev":${+r.results[0].v},"dok":[${d.results.map(q => `[${JSON.stringify(q.j)},${q.rev},${q.isi ?? 'null'}]`).join()}]}`);
  }
  if (p === '/api/dok' && req.method === 'POST') {
    if (req.headers.get('x-artha') !== '1') return json({ galat: 'Ditolak' }, 403); // situs lain tidak bisa mengirim tajuk ini
    const b = await tubuh(req); if (!b || !JALUR.test(b.j) || !sah(b.j, b.isi)) return json({ galat: 'Data tidak sah' }, 400);
    if (b.j === 'pengaturan') return await D.tulisAtur(db, b.isi, +b.rev || 0) ? json({ ok: 1 }) : json({ galat: 'Sudah diubah dari tempat lain' }, 409);
    let isi = b.isi;
    if (isi && b.j.startsWith('transaksi/')) { // tanda pencatat dan foto dijaga di sini, bukan dikirim dari layar
      const l = await D.ambil(db, b.j); for (const k of ['oleh', 'olehId', 'fid', 'foto']) delete isi[k];
      isi = { ...isi, ...(l ? Object.fromEntries(['oleh', 'olehId', 'fid', 'foto'].filter(k => l[k] !== undefined).map(k => [k, l[k]])) : { oleh: u.nama, olehId: u.id }) };
    }
    await D.tulis(db, [[b.j, isi]]); return json({ ok: 1 });
  }
  if (p === '/api/keluar' && req.method === 'POST') return json({ ok: 1 }, 200, { 'set-cookie': 'Artha=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });
  return json({ galat: 'Tidak ada' }, 404);
}

async function berkas(env, fid) {
  const f = await tg(env, 'getFile', { file_id: fid }), r = await fetch(`${env.TELEGRAM_API || 'https://api.telegram.org'}/file/bot${env.BOT_TOKEN}/${f.file_path}`);
  if (!r.ok) throw Error('berkas ' + r.status);
  const e = f.file_path.split('.').pop().toLowerCase(), jenis = { pdf: 'application/pdf', png: 'image/png', webp: 'image/webp' }[e] || 'image/jpeg';
  return new Response(r.body, { headers: { 'content-type': jenis, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'cross-origin-resource-policy': 'same-origin' } });
}
// Halaman pembaca mengambil foto satu per satu dari antrean, lalu mengirim hasilnya. Kuncinya berlaku 3 menit.
async function antre(env, req, url) {
  const db = env.DB, [exp, h] = (req.headers.get('x-baca') || '').split('.');
  if (!h || +exp < Date.now() || !sama(await ttd(env, 'baca', exp), h)) return json({ galat: 'Ditolak' }, 403);
  if (url.pathname === '/antre/ambil') {
    const t = Date.now(), j = await db.prepare("UPDATE baca SET status='baca', ambil=?1, coba=coba+1 WHERE id=(SELECT id FROM baca WHERE status='antre' ORDER BY at LIMIT 1) AND status='antre' RETURNING id,pdf").bind(t).first();
    return json(j ? { id: j.id, pdf: !!j.pdf, hari: D.hariIni(env) } : {});
  }
  const id = url.searchParams.get('id') || '', j = await db.prepare("SELECT * FROM baca WHERE id=? AND status='baca'").bind(id).first(); if (!j) return json({ galat: 'Tidak ada' }, 404);
  if (url.pathname === '/antre/foto') return berkas(env, j.fid);
  if (url.pathname === '/antre/hasil' && req.method === 'POST') {
    const b = await tubuh(req, 2e4), r = b && !b.gagal ? { total: Number.isSafeInteger(b.total) && b.total > 0 && b.total < 1e13 ? b.total : null, yakin: b.yakin === true, tanggal: /^\d{4}-\d\d-\d\d$/.test(b.tanggal) ? b.tanggal : null, tempat: String(b.tempat || '').slice(0, 80), jenis: b.jenis === 'Biaya Tetap' ? 'Biaya Tetap' : 'Jajan', teks: String(b.teks || '').slice(0, 4000), n: +b.n || 0 } : null;
    const q = await db.prepare("UPDATE baca SET status=? WHERE id=? AND status='baca'").bind(r?.total ? 'selesai' : 'gagal', id).run();
    if (q.meta.changes) await hasilBaca(env, url.origin, j, r);
    return json({ ok: 1 });
  }
  return json({ galat: 'Tidak ada' }, 404);
}

async function pasang(env, req, url) {
  const kurang = [!/^\d+:[\w-]{30,}$/.test(env.BOT_TOKEN || '') && 'BOT_TOKEN', !(env.SANDI?.length >= 12) && 'SANDI'].filter(Boolean);
  if (req.method !== 'POST') return new Response(halaman({ kurang }), { headers: HTML });
  if (kurang.length) return new Response(halaman({ kurang }), { status: 400, headers: HTML });
  const db = env.DB, kali = +(await D.lihatKunci(db, 'coba') || 0); if (kali >= 10) return new Response(halaman({ galat: 'Terlalu banyak percobaan. Coba lagi satu jam lagi.' }), { status: 429, headers: HTML });
  const f = await req.formData().catch(() => null);
  if (!sama(String(f?.get('sandi') || ''), env.SANDI)) { await D.simpanKunci(db, 'coba', kali + 1, 36e5); return new Response(halaman({ galat: 'Sandinya belum cocok dengan SANDI yang kamu isi di Cloudflare.' }), { status: 403, headers: HTML }) }
  try {
    const bot = await tg(env, 'getMe');
    await tg(env, 'setWebhook', { url: url.origin + '/tg', secret_token: await ttd(env, 'webhook'), allowed_updates: ['message', 'callback_query', 'my_chat_member'], max_connections: 20 });
    await tg(env, 'setMyCommands', { commands: PERINTAH.map(([command, description]) => ({ command, description })) });
    await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Artha', web_app: { url: url.origin + '/' } } });
    await D.simpanKunci(db, 'asal', url.origin);
    const k = acak(); await D.simpanKunci(db, 'pemilik:' + await sidik(k), 1, 9e5);
    return new Response(halaman({ bot: bot.username, kode: k }), { headers: HTML });
  } catch (e) { return new Response(halaman({ galat: `Telegram menolak: ${e.message.replace(/^Telegram \w+: /, '')}. Biasanya karena BOT_TOKEN salah salin.` }), { status: 502, headers: HTML }) }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    try {
      if (p === '/masuk') return new Response(halamanMasuk(), { headers: HTML });
      await D.buka(env.DB);
      if (p === '/pasang') return await pasang(env, req, url);
      if (!env.BOT_TOKEN) return json({ galat: 'Belum dipasang. Buka /pasang' }, 503);
      if (p === '/tg') {
        if (req.method !== 'POST' || !sama(req.headers.get('x-telegram-bot-api-secret-token') || '', await ttd(env, 'webhook'))) return json({ galat: 'Ditolak' }, 403);
        const up = await req.json();
        try { await terima(env, url.origin, up) } catch (e) { console.error('pesan gagal', e.message); await env.DB.prepare('DELETE FROM upd WHERE id=?').bind(up.update_id).run(); if (!(e.kode >= 400 && e.kode < 429)) return json({ galat: 1 }, 500) } // Telegram mengirim ulang; nomor catatannya tetap sama, jadi tidak dobel
        return json({ ok: 1 });
      }
      if (p.startsWith('/api/')) return await api(env, req, url);
      if (p.startsWith('/antre/')) return await antre(env, req, url);
      if (p.startsWith('/foto/')) {
        const id = p.slice(6); if (!/^[\w-]{1,64}$/.test(id) || !sama(await ttd(env, 'foto', id), url.searchParams.get('s') || '')) return json({ galat: 'Tidak ada' }, 404);
        const t = await D.ambil(env.DB, 'transaksi/' + id); return t?.fid ? await berkas(env, t.fid) : json({ galat: 'Fotonya sudah tidak ada' }, 404);
      }
      return env.ASSETS.fetch(req);
    } catch (e) { console.error(p, e.message); return json({ galat: 'Server sedang bermasalah' }, 500) }
  },
  async scheduled(_, env) {
    if (!env.BOT_TOKEN) return; await D.buka(env.DB); const db = env.DB, t = Date.now(), asal = await D.lihatKunci(db, 'asal'); if (!asal) return;
    // foto yang macet diantrekan lagi. Setelah 3 kali gagal, pengirimnya diminta menulis nominalnya
    await db.prepare("UPDATE baca SET status='antre' WHERE status='baca' AND ambil<? AND coba<3").bind(t - 9e4).run();
    const G = (await db.prepare("UPDATE baca SET status='gagal' WHERE (status='baca' AND ambil<?1) OR (status='antre' AND at<?2) RETURNING *").bind(t - 9e4, t - 9e5).all()).results;
    for (const j of G) await hasilBaca(env, asal, j, null).catch(e => console.warn(e.message));
    if (await db.prepare("SELECT 1 FROM baca WHERE status='antre' AND at<? LIMIT 1").bind(t - 45e3).first()) await jalankanBaca(env, asal);
    await ingatkan(env); if (Math.random() < .01) await D.bersih(db);
  }
};
