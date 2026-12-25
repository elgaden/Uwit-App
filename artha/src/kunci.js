// Tanda tangan dan masuk. Semua kunci diturunkan dari token bot, jadi tidak ada rahasia lain yang perlu disimpan.
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');
const mac = async (k, s) => { const q = await crypto.subtle.importKey('raw', typeof k === 'string' ? enc.encode(k) : k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return crypto.subtle.sign('HMAC', q, enc.encode(s)) };
export const sama = (a, b) => { a = enc.encode(String(a)); b = enc.encode(String(b)); let d = a.length ^ b.length; for (let i = 0; i < a.length; i++)d |= a[i] ^ b[i % (b.length || 1)]; return d === 0 };
export const ttd = async (env, guna, isi = '') => hex(await mac('artha:' + env.BOT_TOKEN, guna + ':' + isi)).slice(0, 48);
export const acak = () => hex(crypto.getRandomValues(new Uint8Array(20)));
export const sidik = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

export async function cekTelegram(env, data) { // initData dari Mini App
  const p = new URLSearchParams(data), h = p.get('hash'); p.delete('hash');
  if (!h || Date.now() / 1000 - +p.get('auth_date') > 86400) return null;
  const s = [...p].map(([k, v]) => k + '=' + v).sort().join('\n');
  if (!sama(hex(await mac(await mac('WebAppData', env.BOT_TOKEN), s)), h)) return null;
  try { const u = JSON.parse(p.get('user')); return Number.isSafeInteger(u?.id) ? u : null } catch { return null }
}
export const buatSesi = async (env, id, umur) => { const s = `${id}.${Date.now() + umur}`; return s + '.' + await ttd(env, 'sesi', s) };
export async function bacaSesi(env, req) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '') || (req.headers.get('cookie') || '').match(/(?:^|;\s*)artha=([\w.]+)/)?.[1] || '';
  const [id, exp, h] = t.split('.');
  return h && +exp > Date.now() && sama(await ttd(env, 'sesi', id + '.' + exp), h) ? +id : null;
}
