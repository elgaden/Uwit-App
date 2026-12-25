// Penyimpanan (D1) dan hitungan uang. Angka dijumlah di database supaya hemat waktu CPU.
const TX = "j>='transaksi/' AND j<'transaksi0' AND isi IS NOT NULL";
const x = f => `json_extract(isi,'$.${f}')`;
const SKEMA = [
  'CREATE TABLE IF NOT EXISTS dok(j TEXT PRIMARY KEY, isi TEXT, rev INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS dok_rev ON dok(rev)',
  'CREATE TABLE IF NOT EXISTS kunci(k TEXT PRIMARY KEY, v TEXT, exp INTEGER)',
  'CREATE TABLE IF NOT EXISTS anggota(id INTEGER PRIMARY KEY, nama TEXT, pemilik INTEGER DEFAULT 0, aktif INTEGER DEFAULT 1)',
  'CREATE TABLE IF NOT EXISTS grup(id INTEGER PRIMARY KEY, nama TEXT)',
  'CREATE TABLE IF NOT EXISTS pesan(chat INTEGER, msg INTEGER, ids TEXT, dari INTEGER, at INTEGER, PRIMARY KEY(chat,msg))',
  'CREATE TABLE IF NOT EXISTS baca(id TEXT PRIMARY KEY, chat INTEGER, msg INTEGER, dari INTEGER, nama TEXT, fid TEXT, pdf INTEGER, teks TEXT, at INTEGER, ambil INTEGER DEFAULT 0, coba INTEGER DEFAULT 0, status TEXT)',
  'CREATE TABLE IF NOT EXISTS upd(id INTEGER PRIMARY KEY, at INTEGER)',
  "INSERT OR IGNORE INTO kunci(k,v) VALUES('rev','0')"
];
let siap = null;
export const buka = db => (siap ||= db.batch(SKEMA.map(s => db.prepare(s))).catch(e => { siap = null; throw e }));

// ---- tanggal, semuanya teks YYYY-MM-DD ----
const p2 = n => String(n).padStart(2, '0');
export const hariIni = env => new Date(Date.now() + (+env.ZONA || 7) * 36e5).toISOString().slice(0, 10);
export const jam = env => new Date(Date.now() + (+env.ZONA || 7) * 36e5).getUTCHours();
const U = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +(s.slice(8) || 1));
export const geser = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
export const mundur = (d, n) => new Date(U(d) - n * 864e5).toISOString().slice(0, 10);
const akhir = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
export const tempo = (m, d) => `${m}-${p2(Math.min(d, akhir(m)))}`;
export const selisih = (a, b) => Math.round((U(a) - U(b)) / 864e5);
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const namaBulan = m => BLN[+m.slice(5, 7) - 1];
export const tglPendek = d => `${+d.slice(8)} ${namaBulan(d)}`;
export const rp = n => (n < 0 ? '-' : '') + 'Rp' + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '.');
export const kapan = n => n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : n === 1 ? 'besok' : `${n} hari lagi`;

// ---- dokumen, dengan nomor revisi supaya layar Artha cukup mengambil yang berubah ----
const NAIK = "UPDATE kunci SET v=CAST(v AS INTEGER)+1 WHERE k='rev'", REV = "(SELECT CAST(v AS INTEGER) FROM kunci WHERE k='rev')";
export const ambil = async (db, j) => { const r = await db.prepare('SELECT isi FROM dok WHERE j=?').bind(j).first(); return r?.isi ? JSON.parse(r.isi) : null };
// daftar: [[jalur, isi|null], ...]. Semuanya tersimpan atau tidak sama sekali.
export async function tulis(db, daftar) {
  await db.batch([db.prepare(NAIK), ...daftar.map(([j, isi]) =>
    db.prepare(`INSERT INTO dok(j,isi,rev) VALUES(?,?,${REV}) ON CONFLICT(j) DO UPDATE SET isi=excluded.isi, rev=excluded.rev`).bind(j, isi === null ? null : JSON.stringify(isi)))]);
}
// tulis pengaturan hanya bila belum diubah orang lain sejak terakhir dibaca
export async function tulisAtur(db, isi, rev) {
  const r = await db.batch([db.prepare(NAIK),
    db.prepare(`INSERT INTO dok(j,isi,rev) SELECT 'pengaturan',?1,${REV} WHERE ?2=COALESCE((SELECT rev FROM dok WHERE j='pengaturan'),0)
      ON CONFLICT(j) DO UPDATE SET isi=excluded.isi, rev=excluded.rev`).bind(JSON.stringify(isi), rev)]);
  return r[1].meta.changes > 0;
}
export const AWAL = { accs: [{ id: 'tunai', name: 'Tunai', start: 0, kind: 'wallet' }, { id: 'bank', name: 'Bank', start: 0, kind: 'bank' }], loan: null, goals: [], bills: [] };
export async function atur(db) {
  const r = await db.prepare("SELECT isi,rev FROM dok WHERE j='pengaturan'").first();
  const c = { ...AWAL, ...(r?.isi ? JSON.parse(r.isi) : {}) };
  if (!c.accs?.length) c.accs = AWAL.accs;
  c.bills ||= [];
  return { cfg: c, rev: r?.rev || 0 };
}

export async function saldo(db, cfg) {
  const [a, b] = await db.batch([
    db.prepare(`SELECT ${x('acc')} a, SUM(CASE ${x('type')} WHEN 'in' THEN ${x('amt')} ELSE -${x('amt')} END) n FROM dok WHERE ${TX} GROUP BY 1`),
    db.prepare(`SELECT ${x('to')} a, SUM(${x('amt')}) n FROM dok WHERE ${TX} AND ${x('type')}='move' GROUP BY 1`)]);
  const s = Object.fromEntries(cfg.accs.map(k => [k.id, k.start || 0]));
  for (const r of [...a.results, ...b.results]) if (r.a in s) s[r.a] += r.n;
  return s;
}
export async function tagihan(db, cfg, hari) {
  const [p, l] = await db.batch([
    db.prepare(`SELECT DISTINCT ${x('bill')}||'|'||${x('billM')} k FROM dok WHERE ${TX} AND ${x('bill')} IS NOT NULL`),
    db.prepare(`SELECT COUNT(*) n, MAX(${x('date')}) d FROM dok WHERE ${TX} AND ${x('loan')}=1`)]);
  const lunas = new Set(p.results.map(r => r.k)), kini = hari.slice(0, 7), T = [];
  for (const b of cfg.bills) {
    let m = b.from > kini ? b.from : kini;
    while (lunas.has(b.id + '|' + m)) m = geser(m, 1);
    const due = tempo(m, b.day);
    T.push({ ...b, m, due, n: selisih(due, hari) });
  }
  let cicil = null;
  if (cfg.loan) {
    const { n, d } = l.results[0], sisa = Math.max(0, cfg.loan.left - n), paid = !!d && d.slice(0, 7) === kini;
    cicil = { ...cfg.loan, id: 'loan', sisa, paid, m: kini };
    if (sisa) {
      const m = paid ? geser(kini, 1) : kini, due = cfg.loan.day ? tempo(m, cfg.loan.day) : null;
      T.push({ id: 'loan', name: cfg.loan.name, amt: cfg.loan.amt, day: cfg.loan.day, m, due, n: due ? selisih(due, hari) : null });
    }
  }
  T.sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || b.amt - a.amt);
  return { T, cicil };
}
export async function rekap(db, dari, sampai) {
  const [j, t] = await db.batch([
    db.prepare(`SELECT ${x('type')} t, ${x('cat')} c, SUM(${x('amt')}) n FROM dok WHERE ${TX} AND ${x('date')} BETWEEN ? AND ? AND ${x('type')}<>'move' GROUP BY 1,2`).bind(dari, sampai),
    db.prepare(`SELECT ${x('note')} note, ${x('cat')} cat, ${x('amt')} amt FROM dok WHERE ${TX} AND ${x('date')} BETWEEN ? AND ? AND ${x('type')}='out' ORDER BY ${x('amt')} DESC LIMIT 3`).bind(dari, sampai)]);
  const jml = f => j.results.filter(f).reduce((s, r) => s + r.n, 0);
  return { keluar: jml(r => r.t === 'out'), masuk: jml(r => r.t === 'in'), tetap: jml(r => r.t === 'out' && r.c === 'Biaya Tetap'), besar: t.results };
}
// kantong yang paling sering dipakai orang ini, lalu yang paling sering dipakai semua orang
export async function akunBiasa(db, cfg, dari) {
  const r = await db.prepare(`SELECT a, SUM(w) n FROM (SELECT ${x('acc')} a, CASE WHEN ${x('olehId')}=? THEN 100 ELSE 1 END w FROM dok WHERE ${TX} AND ${x('type')}='out' ORDER BY rev DESC LIMIT 60) GROUP BY a ORDER BY n DESC`).bind(dari ?? 0).all();
  return r.results.map(q => q.a).find(a => cfg.accs.some(k => k.id === a)) || cfg.accs[0].id;
}
export const kembar = (db, t, ids) => db.prepare(`SELECT ${x('note')} note, ${x('oleh')} oleh FROM dok WHERE ${TX} AND ${x('type')}=? AND ${x('amt')}=? AND ${x('date')}=? AND j NOT IN (${ids.map(() => '?').join()}) LIMIT 1`).bind(t.type, t.amt, t.date, ...ids.map(i => 'transaksi/' + i)).first();
export const terakhir = (db, dari, chat) => db.prepare("SELECT ids,msg FROM pesan WHERE chat=? AND dari=? AND ids NOT LIKE 'baca:%' AND ids<>'' AND at>? ORDER BY at DESC, msg DESC LIMIT 1").bind(chat, dari, Date.now() - 864e5).first();

// ---- kunci kecil dengan masa berlaku ----
export const simpanKunci = (db, k, v, umur) => db.prepare('INSERT INTO kunci(k,v,exp) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, exp=excluded.exp').bind(k, String(v), umur ? Date.now() + umur : null).run();
export const lihatKunci = async (db, k) => { const r = await db.prepare('SELECT v FROM kunci WHERE k=? AND (exp IS NULL OR exp>?)').bind(k, Date.now()).first(); return r?.v ?? null };
export const pakaiKunci = async (db, k) => { const r = await db.prepare('DELETE FROM kunci WHERE k=? AND (exp IS NULL OR exp>?) RETURNING v').bind(k, Date.now()).first(); return r?.v ?? null };
export async function bersih(db) {
  const t = Date.now(), h = 864e5;
  await db.batch([db.prepare('DELETE FROM upd WHERE at<?').bind(t - 3 * h), db.prepare('DELETE FROM pesan WHERE at<?').bind(t - 60 * h),
    db.prepare('DELETE FROM baca WHERE at<?').bind(t - 30 * h), db.prepare('DELETE FROM kunci WHERE exp IS NOT NULL AND exp<?').bind(t)]);
}
