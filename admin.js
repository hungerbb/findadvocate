'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function call(method, url, data) {
  try {
    const r = await fetch(url, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined, credentials: 'same-origin' });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch (e) { return { ok: false, status: 0, data: { error: 'No connection.' } }; }
}
const fmt = t => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

function loginView() {
  $('out').hidden = true;
  $('app').innerHTML = `<div class="item" style="max-width:360px"><label class="f">Admin password<input type="password" id="pw" autocomplete="current-password"></label>
  <div id="err" class="err" role="alert"></div><div class="row"><span></span><button class="btn" id="in">Log in</button></div></div>`;
  const go = async () => {
    const r = await call('POST', '/api/admin/login', { password: $('pw').value });
    if (r.ok) overview(); else $('err').textContent = r.data.error || 'Could not log in.';
  };
  $('in').onclick = go;
  $('pw').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

async function overview() {
  const r = await call('GET', '/api/admin/overview');
  if (!r.ok) return loginView();
  $('out').hidden = false;
  const { advocates, reviews, leads } = r.data;
  const pend = advocates.filter(a => a.status !== 'verified'), live = advocates.filter(a => a.status === 'verified');
  const advRow = (a, buttons) => `<div class="item"><b>${esc(a.name)}</b>, ${esc(a.city)}<br>Phone ${esc(a.phone)} · Enrolment <b>${esc(a.enrol)}</b><br>${a.areas.map(esc).join(', ')} · ${a.exp} yrs · ₹${a.fee}<br><span class="note">${esc(a.bio)}</span><div class="row"><span class="note">Joined ${fmt(a.created)}</span><span>${buttons}</span></div></div>`;
  const b = (act, id, label, cls) => `<button class="btn sm ${cls || ''}" data-kind="advocates" data-act="${act}" data-id="${esc(id)}">${label}</button> `;
  $('app').innerHTML = `
  <div class="admin-sec"><h2>Waiting for verification (${pend.length})</h2>
    ${pend.map(a => advRow(a, b('approve', a.id, 'Approve') + b('delete', a.id, 'Reject and delete', 'ghost'))).join('') || '<p class="note">None.</p>'}</div>
  <div class="admin-sec"><h2>Live advocates (${live.length})</h2>
    ${live.map(a => advRow(a, b('suspend', a.id, 'Hide', 'ghost') + b('password', a.id, 'Set new password', 'ghost') + b('delete', a.id, 'Delete', 'ghost'))).join('') || '<p class="note">None.</p>'}</div>
  <div class="admin-sec"><h2>Reviews waiting for approval (${reviews.length})</h2>
    ${reviews.map(v => `<div class="item"><b>${'★'.repeat(v.rating)}</b> for ${esc(v.advName)}<br>${esc(v.text)} <i>by ${esc(v.name)}</i><div class="row"><span></span><span><button class="btn sm" data-kind="reviews" data-act="approve" data-id="${esc(v.id)}">Approve</button> <button class="btn sm ghost" data-kind="reviews" data-act="delete" data-id="${esc(v.id)}">Delete</button></span></div></div>`).join('') || '<p class="note">None.</p>'}</div>
  <div class="admin-sec"><h2>Recent consultation requests (${leads.length})</h2>
    ${leads.map(l => `<div class="item"><b>${esc(l.name)}</b> asked ${esc(l.advName)} <span class="note">${fmt(l.t)}</span><br>${esc(l.note)}</div>`).join('') || '<p class="note">None yet.</p>'}</div>`;
}

$('app').addEventListener('click', async e => {
  const t = e.target, act = t.dataset.act; if (!act) return;
  let body = {};
  if (act === 'password') { const pw = prompt('New password for this advocate (8+ characters):'); if (!pw) return; body = { password: pw }; }
  if (act === 'delete' && !confirm('Delete this permanently?')) return;
  const r = await call('POST', '/api/admin/' + t.dataset.kind + '/' + t.dataset.id + '/' + act, body);
  if (r.ok) overview(); else alert(r.data.error || 'Failed.');
});
$('out').addEventListener('click', async () => { await call('POST', '/api/logout', {}); loginView(); });
overview();
