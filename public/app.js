'use strict';
const AREAS = {
  "Criminal": "bail arrest fir police theft assault murder cheating fraud 498a custody accused charge sheet threat harassment",
  "Family": "divorce custody maintenance alimony dowry marriage wife husband separation child domestic adoption",
  "Property": "land property title tenant rent evict eviction partition registration plot flat builder encroachment boundary will inheritance",
  "Civil & Recovery": "cheque bounce recovery money loan contract agreement dues payment defamation injunction suit",
  "Consumer": "consumer refund defective warranty service product insurance claim rejected delay compensation",
  "Labour & Service": "termination salary pf gratuity employer employee job service dismissal wages union",
  "Corporate & IP": "company startup trademark copyright patent shareholder partnership incorporation brand",
  "Cyber & Fraud": "online cyber hacked scam upi phishing social media morphed data leak account",
  "Motor Accident": "accident vehicle bike car injury mact insurance death compensation hit"
};
const COLORS = ["#0f6b63", "#8a4b9e", "#b0522f", "#2b5fa8", "#7a6a1e", "#a23b5c", "#3a7d44", "#5a4fa0"];
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let ADV = [], me = null;

async function call(method, url, data) {
  try {
    const r = await fetch(url, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, data: j };
  } catch (e) { return { ok: false, data: { error: 'No connection. Check your internet and try again.' } }; }
}

// ---------- filters ----------
function fill(id, first, vals) { $(id).innerHTML = '<option value="">' + first + '</option>' + vals.map(v => `<option>${esc(v)}</option>`).join(''); }
const uniq = k => [...new Set(ADV.flatMap(x => [].concat(x[k])))].filter(Boolean).sort();
function refill() { const c = $('fc').value, l = $('fl').value; fill('fc', 'All cities', uniq('city')); fill('fl', 'Any language', uniq('langs')); $('fc').value = c; $('fl').value = l; }
fill('fa', 'All areas', Object.keys(AREAS));
const EX = ["Tenant not paying rent", "Cheque bounced", "Husband wants divorce", "UPI fraud", "Wrongfully terminated"];
const EXT = ["My tenant has not paid rent for 8 months and refuses to vacate the shop.", "A cheque given to me for a loan has bounced and the person is not paying.", "My husband has asked for divorce and I want custody of our child.", "I lost money in a UPI scam and need to file a complaint.", "My employer terminated me without notice and has not paid my salary."];
$('chips').innerHTML = EX.map((t, i) => `<button class="chip" data-i="${i}">${t}</button>`).join('');
$('chips').addEventListener('click', e => { const i = e.target.dataset.i; if (i !== undefined) { $('q').value = EXT[i]; render(); } });

function detect(text) {
  const w = text.toLowerCase().match(/[a-z0-9]+/g) || [], out = {};
  for (const [a, kw] of Object.entries(AREAS)) { const set = kw.split(' '), hits = w.filter(x => set.includes(x)); if (hits.length) out[a] = [...new Set(hits)]; }
  return out;
}

// ---------- results ----------
function render() {
  const text = $('q').value.trim(), det = detect(text), detAreas = Object.keys(det).sort((a, b) => det[b].length - det[a].length);
  const fa = $('fa').value, fc = $('fc').value, fl = $('fl').value, fe = +$('fe').value, fs = $('fs').value;
  let rows = ADV.filter(x => (!fa || x.areas.includes(fa)) && (!fc || x.city === fc) && (!fl || x.langs.includes(fl)) && x.exp >= fe).map(x => {
    let s = 40; const why = [];
    detAreas.forEach((a, i) => { if (x.areas.includes(a)) { s += i === 0 ? 35 : 15; why.push('Handles ' + a.toLowerCase() + ' cases'); } });
    if (text && !detAreas.length) s -= 10;
    s += Math.min(x.exp, 25) * 0.4 + ((x.rating || 4) - 4) * 8;
    if (fc && x.city === fc) why.push('In ' + x.city);
    if (fl && x.langs.includes(fl)) why.push('Speaks ' + fl);
    if (x.exp >= 15) why.push(x.exp + ' years of practice');
    return { ...x, score: Math.max(30, Math.min(99, Math.round(s))), why };
  });
  rows.sort({ match: (a, b) => b.score - a.score, exp: (a, b) => b.exp - a.exp, rating: (a, b) => (b.rating || 0) - (a.rating || 0), fee: (a, b) => a.fee - b.fee }[fs]);
  $('count').textContent = rows.length + (rows.length === 1 ? ' advocate' : ' advocates');
  $('detected').innerHTML = text ? (detAreas.length ? `<div class="detected">Your description looks like a <b>${detAreas.slice(0, 2).map(esc).join('</b> or <b>')}</b> matter. Advocates in ${detAreas.length > 1 ? 'these areas are' : 'this area is'} ranked first. Use the practice area filter if that’s wrong.</div>` : `<div class="detected">We couldn’t tell the practice area from your description. Add details such as who is involved and what happened, or pick a practice area above.</div>`) : '';
  $('list').innerHTML = rows.length ? rows.map((x, i) => `<article class="card">
    <div class="av" style="background:${COLORS[i % COLORS.length]}" aria-hidden="true">${esc(x.name.split(' ').map(p => p[0]).join('').slice(0, 2))}</div>
    <div><h3>${esc(x.name)}</h3><div class="line">${esc(x.city)} · ${x.exp} years${x.courts ? ' · ' + esc(x.courts) : ''}</div>
      <p style="margin:8px 0 0">${esc(x.bio)}</p>
      <div class="tags">${x.areas.map(a => `<span class="tag">${esc(a)}</span>`).join('')}${x.langs.map(a => `<span class="tag">${esc(a)}</span>`).join('')}<span class="tag why">Enrolment verified</span></div>
      ${text && x.why.length ? `<div class="tags">${x.why.map(w => `<span class="tag why">${esc(w)}</span>`).join('')}</div>` : ''}</div>
    <div class="side">${text ? `<div class="score">${x.score}%<small>match</small></div>` : `<div class="score">${x.rating ? x.rating.toFixed(1) : 'New'}<small>rating</small></div>`}
      <button class="btn" data-id="${esc(x.id)}">View profile</button></div>
  </article>`).join('') : `<div class="empty">${ADV.length ? 'No advocates match these filters. Clear a filter or widen the city and language.' : 'No advocates have joined yet. Check back soon.'}</div>`;
}
$('list').addEventListener('click', e => { const id = e.target.dataset.id; if (id) openProfile(ADV.find(a => a.id === id)); });
['fa', 'fc', 'fl', 'fe', 'fs'].forEach(i => $(i).addEventListener('change', render));
$('go').addEventListener('click', render);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) render(); });
$('reset').addEventListener('click', () => { ['fa', 'fc', 'fl'].forEach(i => $(i).value = ''); $('fe').value = '0'; $('fs').value = 'match'; $('q').value = ''; render(); });

// ---------- profile + WhatsApp ----------
function openProfile(x) {
  if (!x) return;
  $('dbody').innerHTML = `<h2>${esc(x.name)}</h2><div class="line">${esc(x.city)}${x.courts ? ' · ' + esc(x.courts) : ''}</div><p style="margin:0">${esc(x.bio)}</p>
  <div class="stats"><div><b>${x.exp} yrs</b>experience</div><div><b>${x.rating ? x.rating.toFixed(1) : 'New'}</b>${x.count} review${x.count === 1 ? '' : 's'}</div><div><b>₹${x.fee.toLocaleString('en-IN')}</b>first consult</div></div>
  ${x.reviews.map(r => `<div class="note"><b>${'★'.repeat(r.s)}</b> ${esc(r.t)} <i>${esc(r.n)}</i></div>`).join('')}
  <label class="f">Your name<input type="text" id="cn" maxlength="60"></label>
  <label class="f">Short note about your case<textarea id="cm" maxlength="800" style="border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--surface);color:var(--ink)">${esc($('q').value)}</textarea></label>
  <div id="cerr" class="err" role="alert"></div>
  <div class="row"><button class="btn ghost" id="cx">Close</button><button class="btn" id="cs">Request consultation on WhatsApp</button></div>
  <p class="note">This opens WhatsApp with a ready message to the advocate. We never share your number.</p>
  <details><summary>Rate this advocate</summary><div class="row" style="margin-top:8px"><select id="rs" aria-label="Rating"><option value="5">5 stars</option><option value="4">4 stars</option><option value="3">3 stars</option><option value="2">2 stars</option><option value="1">1 star</option></select><input type="text" id="rtx" maxlength="200" placeholder="One line about your experience" aria-label="Review" style="flex:1;min-width:160px"><button class="btn ghost" id="rsv">Post review</button></div></details>`;
  $('dlg').showModal();
  $('cx').onclick = () => $('dlg').close();
  $('cs').onclick = () => {
    const n = $('cn').value.trim();
    if (!n) { $('cerr').textContent = 'Enter your name.'; return; }
    const note = $('cm').value.trim().slice(0, 800);
    const msg = 'Hello ' + x.name + ', I found your profile on Advocate Finder. My name is ' + n + '.' + (note ? ' About my case: ' + note : '') + ' Could we talk about a consultation?';
    const url = 'https://wa.me/' + encodeURIComponent(x.whatsapp) + '?text=' + encodeURIComponent(msg);
    call('POST', '/api/leads', { advocateId: x.id, name: n, note });
    window.open(url, '_blank', 'noopener');
    $('dbody').innerHTML = `<h2>Continue on WhatsApp</h2><p style="margin:0">Your message to ${esc(x.name)} is ready. If WhatsApp did not open, tap the button below.</p><div class="row"><button class="btn ghost" id="cx2">Close</button><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open WhatsApp</a></div>`;
    $('cx2').onclick = () => $('dlg').close();
  };
  $('rsv').onclick = async () => {
    const r = await call('POST', '/api/reviews', { advocateId: x.id, rating: $('rs').value, text: $('rtx').value, name: $('cn').value });
    $('cerr').textContent = r.ok ? 'Thanks. Your review will appear after approval.' : (r.data.error || 'Could not post the review.');
  };
}

// ---------- advocate login / join / profile ----------
function profileFields(v) {
  v = v || {};
  return `<label class="f">Full name<input type="text" id="pn" maxlength="80" value="${esc(v.name)}"></label>
  <label class="f">Bar Council enrolment no.<input type="text" id="pe" maxlength="40" value="${esc(v.enrol)}"></label>
  <label class="f">City<input type="text" id="pc" maxlength="60" value="${esc(v.city)}"></label>
  <fieldset><legend class="note">Practice areas</legend><div class="tags">${Object.keys(AREAS).map(a => `<label class="tag"><input type="checkbox" class="pa" value="${esc(a)}" ${(v.areas || []).includes(a) ? 'checked' : ''}> ${esc(a)}</label>`).join('')}</div></fieldset>
  <label class="f">Languages, separated by commas<input type="text" id="pl" value="${esc((v.langs || []).join(', '))}"></label>
  <label class="f">Years of practice<input type="text" inputmode="numeric" id="py" value="${esc(v.exp || '')}"></label>
  <label class="f">First consultation fee in ₹<input type="text" inputmode="numeric" id="pf" value="${esc(v.fee || '')}"></label>
  <label class="f">Courts you appear in<input type="text" id="pco" maxlength="100" value="${esc(v.courts)}"></label>
  <label class="f">About you<textarea id="pb" maxlength="500" style="border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--surface);color:var(--ink)">${esc(v.bio)}</textarea></label>`;
}
function readProfile() {
  return { name: $('pn').value, enrol: $('pe').value, city: $('pc').value, areas: [...document.querySelectorAll('.pa:checked')].map(i => i.value), langs: $('pl').value.split(',').map(x => x.trim()).filter(Boolean), exp: $('py').value, fee: $('pf').value, courts: $('pco').value, bio: $('pb').value };
}
function closeBtn() { $('cx').onclick = () => $('dlg').close(); }

function loginView() {
  $('dbody').innerHTML = `<h2>Advocate login</h2>
  <label class="f">Mobile number<input type="tel" id="lp" autocomplete="username" placeholder="10-digit number"></label>
  <label class="f">Password<input type="password" id="lw" autocomplete="current-password"></label>
  <div id="cerr" class="err" role="alert"></div>
  <div class="row"><button class="btn ghost" id="cx">Close</button><button class="btn" id="ls">Log in</button></div>
  <p class="note">New here? <button class="chip" id="tj">Create an advocate account</button></p>`;
  $('dlg').showModal(); closeBtn();
  $('tj').onclick = joinView;
  $('ls').onclick = async () => {
    const r = await call('POST', '/api/login', { phone: $('lp').value, password: $('lw').value });
    if (!r.ok) { $('cerr').textContent = r.data.error || 'Could not log in.'; return; }
    me = r.data; setAdvBtn(); profileView();
  };
}
function joinView() {
  $('dbody').innerHTML = `<h2>Join as an advocate</h2><p class="note" style="margin:0">Your profile goes live after we check your Bar Council enrolment number. Clients will message you on this mobile number’s WhatsApp.</p>
  <label class="f">Mobile number (also your WhatsApp)<input type="tel" id="jp" autocomplete="username" placeholder="10-digit number"></label>
  <label class="f">Password (8+ characters)<input type="password" id="jw" autocomplete="new-password"></label>
  ${profileFields()}
  <div id="cerr" class="err" role="alert"></div>
  <div class="row"><button class="btn ghost" id="cx">Cancel</button><button class="btn" id="js">Create account</button></div>`;
  closeBtn();
  $('js').onclick = async () => {
    const r = await call('POST', '/api/register', { phone: $('jp').value, password: $('jw').value, ...readProfile() });
    if (!r.ok) { $('cerr').textContent = r.data.error || 'Could not create the account.'; return; }
    me = r.data; setAdvBtn(); profileView();
  };
}
function profileView() {
  const live = me.status === 'verified';
  $('dbody').innerHTML = `<h2>My profile</h2>
  <div class="status ${live ? 'ok' : ''}">${live ? 'Your profile is live and visible to clients.' : 'Waiting for verification. Your profile is not visible to clients yet.'}</div>
  <p class="note" style="margin:0">Login and WhatsApp number: ${esc(me.phone)}. Changing your name or enrolment number sends the profile back for verification.</p>
  ${profileFields(me)}
  <label class="f">New password (leave empty to keep the current one)<input type="password" id="np" autocomplete="new-password"></label>
  <div id="cerr" class="err" role="alert"></div>
  <div class="row"><button class="btn ghost" id="lo">Log out</button><span><button class="btn ghost" id="cx">Close</button> <button class="btn" id="ps">Save changes</button></span></div>`;
  $('dlg').showModal(); closeBtn();
  $('ps').onclick = async () => {
    const r = await call('PUT', '/api/me', { ...readProfile(), password: $('np').value });
    if (!r.ok) { $('cerr').textContent = r.data.error || 'Could not save.'; return; }
    me = r.data; load(); profileView(); $('cerr').textContent = 'Saved.';
  };
  $('lo').onclick = async () => { await call('POST', '/api/logout', {}); me = null; setAdvBtn(); $('dlg').close(); };
}
function setAdvBtn() { $('adv').textContent = me ? 'My profile' : 'Advocate login / Join'; }
$('adv').addEventListener('click', () => me ? profileView() : loginView());

async function load() {
  const r = await call('GET', '/api/advocates');
  if (r.ok) { ADV = r.data; refill(); }
  render();
}
(async () => {
  const m = await call('GET', '/api/me'); if (m.ok) { me = m.data; setAdvBtn(); }
  await load();
})();
