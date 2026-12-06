'use strict';
// Advocate Finder API for Vercel. Data lives in a hosted Redis (Upstash) reached over HTTPS, so no npm packages are needed.
const crypto = require('crypto');

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SECRET = process.env.SECRET;
const AREAS = ['Criminal', 'Family', 'Property', 'Civil & Recovery', 'Consumer', 'Labour & Service', 'Corporate & IP', 'Cyber & Fraud', 'Motor Accident'];

// ---------- database (Redis over REST) ----------
async function rest(path, payload) {
  const r = await fetch(REDIS_URL.replace(/\/$/, '') + path, { method: 'POST', headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const j = await r.json();
  if (!r.ok) throw new Error('db ' + r.status);
  return j;
}
async function R(...cmd) { const j = await rest('', cmd); if (j.error) throw new Error(j.error); return j.result; }
async function P(cmds) { const j = await rest('/pipeline', cmds); return j.map(x => { if (x.error) throw new Error(x.error); return x.result; }); }
const pairs = f => Array.isArray(f) ? f.filter((_, i) => i % 2) : Object.values(f || {});
const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const getAdv = async id => { const s = id && await R('HGET', 'adv', String(id)); return s ? parse(s) : null; };
const putAdv = a => R('HSET', 'adv', a.id, JSON.stringify(a));
const allAdv = async () => pairs(await R('HGETALL', 'adv')).map(parse).filter(Boolean);

// ---------- helpers ----------
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', SECRET).update(b).digest('base64url'); };
function verify(tok) {
  if (!tok || !tok.includes('.')) return null;
  const [b, m] = tok.split('.');
  if (!same(m, crypto.createHmac('sha256', SECRET).update(b).digest('base64url'))) return null;
  try { const p = JSON.parse(Buffer.from(b, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch (e) { return null; }
}
const cookiesOf = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(c => c[0]).map(c => [c[0], c.slice(1).join('=')]));
function setCookie(req, res, payload, days) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', 'sid=' + (payload ? sign({ ...payload, exp: Date.now() + days * 864e5 }) : '') + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + (payload ? days * 86400 : 0) + secure);
}
async function limited(key, max, sec) { const k = 'rl:' + key; const [n] = await P([['INCR', k], ['EXPIRE', k, sec, 'NX']]); return n > max; }
const ipOf = req => String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
function phoneOf(v) { let d = String(v || '').replace(/\D/g, ''); if (d.length === 10) d = '91' + d; return d.length >= 11 && d.length <= 15 ? d : null; }
function profileFrom(b) {
  return {
    name: str(b.name, 80), enrol: str(b.enrol, 40), city: str(b.city, 60), areas: (Array.isArray(b.areas) ? b.areas : []).filter(a => AREAS.includes(a)),
    langs: (Array.isArray(b.langs) ? b.langs : []).map(x => str(x, 30)).filter(Boolean).slice(0, 6),
    exp: Math.min(60, Math.max(0, parseInt(b.exp, 10) || 0)), fee: Math.min(100000, Math.max(0, parseInt(b.fee, 10) || 0)),
    courts: str(b.courts, 100), bio: str(b.bio, 500)
  };
}
const problem = p => !p.name ? 'Enter your name.' : !p.enrol ? 'Enter your Bar Council enrolment number.' : !p.city ? 'Enter your city.' : !p.areas.length ? 'Choose at least one practice area.' : null;
const publicAdv = a => ({ id: a.id, name: a.name, city: a.city, areas: a.areas, langs: a.langs, exp: a.exp, fee: a.fee, courts: a.courts, bio: a.bio, whatsapp: a.whatsapp, rating: a.rcount ? a.rsum / a.rcount : null, count: a.rcount || 0, reviews: (a.recent || []).slice(0, 5) });
const selfAdv = a => ({ id: a.id, phone: a.phone, status: a.status, name: a.name, enrol: a.enrol, city: a.city, areas: a.areas, langs: a.langs, exp: a.exp, fee: a.fee, courts: a.courts, bio: a.bio });
function bodyOf(req) {
  let b; try { b = req.body; } catch (e) { return null; }
  if (b == null || b === '') return {};
  if (Buffer.isBuffer(b)) b = b.toString();
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { return null; } }
  return b && typeof b === 'object' ? b : null;
}
const send = (res, code, obj, cache) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', cache || 'no-store'); res.end(JSON.stringify(obj)); };

// ---------- routes ----------
async function route(req, res, url) {
  const m = req.method, p = url.pathname.replace(/\/$/, '');
  const write = m === 'POST' || m === 'PUT';
  if (write && !(req.headers['content-type'] || '').includes('application/json')) return send(res, 415, { error: 'Bad request.' });
  const b = write ? bodyOf(req) : {};
  if (b === null) return send(res, 400, { error: 'Bad request.' });
  const ip = ipOf(req), s = verify(cookiesOf(req).sid);

  if (m === 'GET' && p === '/api/advocates') return send(res, 200, (await allAdv()).filter(a => a.status === 'verified').map(publicAdv), 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');

  if (m === 'POST' && p === '/api/register') {
    if (await limited('reg' + ip, 5, 3600)) return send(res, 429, { error: 'Too many attempts. Try again later.' });
    const phone = phoneOf(b.phone), pr = profileFrom(b);
    if (!phone) return send(res, 400, { error: 'Enter a valid mobile number.' });
    if (str(b.password, 200).length < 8) return send(res, 400, { error: 'Password must be at least 8 characters.' });
    const bad = problem(pr); if (bad) return send(res, 400, { error: bad });
    const id = crypto.randomUUID();
    if (!(await R('HSETNX', 'phone', phone, id))) return send(res, 409, { error: 'This number is already registered. Log in instead.' });
    const salt = crypto.randomBytes(16).toString('hex');
    const a = { id, phone, whatsapp: phone, salt, hash: hashPw(b.password, salt), status: 'pending', created: Date.now(), ...pr };
    await putAdv(a); setCookie(req, res, { role: 'adv', id }, 14);
    return send(res, 200, selfAdv(a));
  }
  if (m === 'POST' && p === '/api/login') {
    const phone = phoneOf(b.phone);
    if (await limited('login' + ip, 20, 900) || (phone && await limited('loginp' + phone, 8, 900))) return send(res, 429, { error: 'Too many attempts. Wait 15 minutes.' });
    const id = phone && await R('HGET', 'phone', phone), a = await getAdv(id);
    if (!a || !same(a.hash, hashPw(b.password, a.salt))) return send(res, 401, { error: 'Wrong number or password.' });
    setCookie(req, res, { role: 'adv', id: a.id }, 14);
    return send(res, 200, selfAdv(a));
  }
  if (m === 'POST' && p === '/api/logout') { setCookie(req, res, null); return send(res, 200, { ok: true }); }

  if (p === '/api/me') {
    const a = s && s.role === 'adv' ? await getAdv(s.id) : null;
    if (!a) return send(res, 401, { error: 'Not logged in.' });
    if (m === 'GET') return send(res, 200, selfAdv(a));
    if (m === 'PUT') {
      const pr = profileFrom(b), bad = problem(pr); if (bad) return send(res, 400, { error: bad });
      if (pr.enrol !== a.enrol || pr.name !== a.name) a.status = 'pending';
      Object.assign(a, pr);
      if (b.password) { if (str(b.password, 200).length < 8) return send(res, 400, { error: 'Password must be at least 8 characters.' }); a.salt = crypto.randomBytes(16).toString('hex'); a.hash = hashPw(b.password, a.salt); }
      await putAdv(a); return send(res, 200, selfAdv(a));
    }
  }

  if (m === 'POST' && p === '/api/reviews') {
    if (await limited('rev' + ip, 5, 3600)) return send(res, 429, { error: 'Too many reviews from this device. Try later.' });
    const a = await getAdv(b.advocateId), rating = parseInt(b.rating, 10);
    if (!a || a.status !== 'verified' || !(rating >= 1 && rating <= 5)) return send(res, 400, { error: 'Choose a rating from 1 to 5.' });
    if ((await R('HLEN', 'revp')) > 500) return send(res, 429, { error: 'Try again later.' });
    const id = crypto.randomUUID();
    await R('HSET', 'revp', id, JSON.stringify({ id, adv: a.id, rating, text: str(b.text, 200), name: str(b.name, 40) || 'Client', t: Date.now() }));
    return send(res, 200, { ok: true });
  }
  if (m === 'POST' && p === '/api/leads') {
    if (await limited('lead' + ip, 30, 3600)) return send(res, 429, { error: 'Too many requests.' });
    const a = await getAdv(b.advocateId); if (!a) return send(res, 400, { error: 'Unknown advocate.' });
    await P([['LPUSH', 'leads', JSON.stringify({ adv: a.id, advName: a.name, name: str(b.name, 60), note: str(b.note, 800), t: Date.now() })], ['LTRIM', 'leads', 0, 1999]]);
    return send(res, 200, { ok: true });
  }

  // ----- admin -----
  if (m === 'POST' && p === '/api/admin/login') {
    if (await limited('adm' + ip, 6, 900)) return send(res, 429, { error: 'Too many attempts. Wait 15 minutes.' });
    const h = x => crypto.createHash('sha256').update(String(x)).digest('hex');
    if (!same(h(b.password), h(ADMIN_PASSWORD))) return send(res, 401, { error: 'Wrong password.' });
    setCookie(req, res, { role: 'admin' }, 1); return send(res, 200, { ok: true });
  }
  if (p.startsWith('/api/admin/')) {
    if (!s || s.role !== 'admin') return send(res, 401, { error: 'Admin login required.' });
    if (m === 'GET' && p === '/api/admin/overview') {
      const advs = (await allAdv()).sort((x, y) => y.created - x.created);
      const names = Object.fromEntries(advs.map(a => [a.id, a.name]));
      const reviews = pairs(await R('HGETALL', 'revp')).map(parse).filter(Boolean).map(r => ({ ...r, advName: names[r.adv] || '' }));
      const leads = ((await R('LRANGE', 'leads', 0, 99)) || []).map(parse).filter(Boolean);
      return send(res, 200, { advocates: advs.map(a => ({ ...selfAdv(a), created: a.created })), reviews, leads });
    }
    const x = p.match(/^\/api\/admin\/(advocates|reviews)\/([\w-]+)\/(\w+)$/);
    if (m === 'POST' && x) {
      const [, kind, id, act] = x;
      if (kind === 'advocates') {
        const a = await getAdv(id); if (!a) return send(res, 404, { error: 'Not found.' });
        if (act === 'approve') { a.status = 'verified'; await putAdv(a); }
        else if (act === 'suspend') { a.status = 'pending'; await putAdv(a); }
        else if (act === 'password') {
          if (str(b.password, 200).length < 8) return send(res, 400, { error: 'Password must be at least 8 characters.' });
          a.salt = crypto.randomBytes(16).toString('hex'); a.hash = hashPw(b.password, a.salt); await putAdv(a);
        } else if (act === 'delete') {
          await P([['HDEL', 'adv', id], ['HDEL', 'phone', a.phone]]);
          for (const r of pairs(await R('HGETALL', 'revp')).map(parse).filter(Boolean)) if (r.adv === id) await R('HDEL', 'revp', r.id);
        } else return send(res, 400, { error: 'Unknown action.' });
      } else {
        const r = parse(await R('HGET', 'revp', id)); if (!r) return send(res, 404, { error: 'Not found.' });
        if (act === 'approve') {
          const a = await getAdv(r.adv);
          if (a) { a.rsum = (a.rsum || 0) + r.rating; a.rcount = (a.rcount || 0) + 1; a.recent = [{ s: r.rating, t: r.text, n: r.name }, ...(a.recent || [])].slice(0, 5); await putAdv(a); }
          await R('HDEL', 'revp', id);
        } else if (act === 'delete') await R('HDEL', 'revp', id);
        else return send(res, 400, { error: 'Unknown action.' });
      }
      return send(res, 200, { ok: true });
    }
  }
  return send(res, 404, { error: 'Not found.' });
}

module.exports = async (req, res) => {
  try {
    if (!REDIS_URL || !REDIS_TOKEN || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10 || !SECRET || SECRET.length < 16) return send(res, 500, { error: 'Server is not configured yet.' });
    const u = new URL(req.url, 'http://x');
    const q = u.searchParams.get('path'); // set by the rewrite in vercel.json
    if (q !== null) u.pathname = '/api/' + q.replace(/^\/+/, '');
    return await route(req, res, u);
  } catch (e) { console.error(e); return send(res, 500, { error: 'Server error.' }); }
};
