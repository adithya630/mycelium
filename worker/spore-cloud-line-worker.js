// Spore line — voice server for Mycelium (Cloudflare Worker, name: spore-cloud-line)
// One login: the recruiter is signed in to Mycelium; this server checks that sign-in with
// Supabase and hands the browser a short-lived calling token. The Plivo password never
// leaves this server. Secrets needed (already saved on this Worker):
//   PLIVO_AUTH_ID, PLIVO_AUTH_TOKEN, PLIVO_NUMBER, HOOK_SECRET
// Optional, for AI call capture (add one or both as secrets; the key never leaves this server):
//   SONIOX_API_KEY  and/or  SARVAM_API_KEY
// Optional: REC_NOTICE = the sentence played at the start of each call (default below; set to "off" to switch off)
const DEF = {
  SUPABASE_URL: 'https://fkcvjwmpkotoxhhmxyjh.supabase.co',
  SUPABASE_KEY: 'sb_publishable_ICoRmYLwYP6R0tzpJTvFfA_X_Qm-6pU', // publishable key, same as Mycelium's config.js
  ALLOW_ORIGIN: 'https://fancy-wood-0fa0.adithya-42a.workers.dev',
  APP_NAME: 'SporeDialer',
};
const mem = { appId: '', eps: null, epsAt: 0, users: new Map(), nums: null, numsAt: 0 };
const cfg = (env, k) => env[k] || DEF[k];
const digits = (s) => String(s == null ? '' : s).replace(/\D/g, '');
const xmlEsc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const XML = (inner) => new Response('<?xml version="1.0" encoding="UTF-8"?><Response>' + inner + '</Response>', { headers: { 'Content-Type': 'text/xml; charset=utf-8' } });

/** Indian numbers only: 10-digit mobile or landline with STD code. Returns 91XXXXXXXXXX or ''. */
export function indianNumber(raw) {
  let d = digits(String(raw || '').replace(/^sip:/i, '').split('@')[0]);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length === 10 && /^[1-9]/.test(d) ? '91' + d : '';
}
export const ourNumber = (env) => digits(env.PLIVO_NUMBER || '');
export const epAlias = (uid) => 'myc-' + String(uid || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);

function cors(req, env) {
  const o = req.headers.get('Origin') || '', allow = cfg(env, 'ALLOW_ORIGIN').split(',').map((x) => x.trim());
  return { 'Access-Control-Allow-Origin': allow.includes(o) ? o : allow[0], 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}
const J = (req, env, o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(req, env) } });

async function plivo(env, method, path, body) {
  const r = await fetch('https://api.plivo.com/v1/Account/' + env.PLIVO_AUTH_ID + path, {
    method, headers: { Authorization: 'Basic ' + btoa(env.PLIVO_AUTH_ID + ':' + env.PLIVO_AUTH_TOKEN), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  let data = {}; try { data = await r.json(); } catch (e) { /* empty body */ }
  return { ok: r.ok, status: r.status, data };
}

/** Who is asking? Checks the Mycelium sign-in with Supabase and that the account is approved. */
async function whoIs(req, env) {
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (tok.length < 20) return null;
  const hit = mem.users.get(tok); if (hit && hit.until > Date.now()) return hit.u;
  const SB = cfg(env, 'SUPABASE_URL'), h = { apikey: cfg(env, 'SUPABASE_KEY'), Authorization: 'Bearer ' + tok };
  const a = await fetch(SB + '/auth/v1/user', { headers: h }); if (!a.ok) return null;
  const au = await a.json(); if (!au || !au.id) return null;
  const p = await fetch(SB + '/rest/v1/profiles?select=name,role,active&id=eq.' + encodeURIComponent(au.id), { headers: h }); if (!p.ok) return null;
  const row = (await p.json())[0]; if (!row || !row.active) return null;
  const u = { id: au.id, name: row.name || au.email || 'User', admin: row.role === 'admin', tok };
  if (mem.users.size > 200) mem.users.clear(); mem.users.set(tok, { u, until: Date.now() + 60000 });
  return u;
}

async function appId(env, origin) {
  if (mem.appId) return mem.appId;
  const name = cfg(env, 'APP_NAME'), base = origin + '/hook/' + env.HOOK_SECRET;
  const want = { answer_url: base + '/answer', answer_method: 'POST', hangup_url: base + '/hangup', hangup_method: 'POST' };
  const list = await plivo(env, 'GET', '/Application/?limit=20');
  const hit = ((list.data && list.data.objects) || []).find((a) => a.app_name === name);
  if (hit) { if (String(hit.answer_url || '').split('?')[0] !== want.answer_url || hit.hangup_url !== want.hangup_url) await plivo(env, 'POST', '/Application/' + hit.app_id + '/', want); await linkNumber(env, String(hit.app_id)); return (mem.appId = String(hit.app_id)); } // the part after ? holds the incoming-call routing and is kept
  const made = await plivo(env, 'POST', '/Application/', { app_name: name, ...want });
  if (!made.ok || !made.data.app_id) throw new Error('Plivo did not create the application (' + made.status + ')');
  await linkNumber(env, String(made.data.app_id));
  return (mem.appId = String(made.data.app_id));
}
/** Calls to the Spore number must reach this server: point the number at our Plivo application (only the main number). */
async function linkNumber(env, app) {
  try {
    const num = ourNumber(env); if (!num || mem.linked === app + num) return;
    const r = await plivo(env, 'GET', '/Number/' + num + '/');
    const cur = String((r.data && r.data.application) || '');
    console.log('linkNumber', JSON.stringify({ num, app, get: r.status, cur }));
    if (r.ok && !cur.includes('/' + app + '/')) { const u = await plivo(env, 'POST', '/Number/' + num + '/', { app_id: app }); console.log('linkNumber update', u.status, JSON.stringify(u.data).slice(0, 300)); }
    mem.linked = app + num;
  } catch (e) { /* calls out still work; incoming waits for the next try */ }
}

/** All Mycelium calling lines (one per approved user who has gone online at least once). */
async function endpoints(env, fresh) {
  if (!fresh && mem.eps && Date.now() - mem.epsAt < 120000) return mem.eps;
  const out = [];
  for (let off = 0; off < 100; off += 20) {
    const r = await plivo(env, 'GET', '/Endpoint/?limit=20&offset=' + off); const objs = (r.data && r.data.objects) || [];
    objs.forEach((e) => { if (String(e.alias || '').startsWith('myc-')) out.push({ username: e.username, alias: e.alias, id: e.endpoint_id, reg: String(e.sip_registered || ''), app: String(e.application || '').split('/').filter(Boolean).pop() || '' }); });
    if (objs.length < 20) break;
  }
  mem.eps = out; mem.epsAt = Date.now(); return out;
}

/** Numbers this Plivo account owns (digits only). The main number always counts. */
async function numbers(env) {
  if (mem.nums && Date.now() - mem.numsAt < 300000) return mem.nums;
  const out = new Set([ourNumber(env)]);
  try { const r = await plivo(env, 'GET', '/Number/?limit=20'); ((r.data && r.data.objects) || []).forEach((n) => { const d = digits(n.number); if (d) out.add(d); }); } catch (e) { /* main number only */ }
  mem.nums = [...out]; mem.numsAt = Date.now(); return mem.nums;
}
/** Admin's team settings kept in Mycelium (Calls > Team): { users: { <user id>: { off, number } } } */
async function lineCfg(env, u) {
  try { const r = await fetch(cfg(env, 'SUPABASE_URL') + '/rest/v1/settings?select=data&id=eq.line', { headers: { apikey: cfg(env, 'SUPABASE_KEY'), Authorization: 'Bearer ' + u.tok } }); const row = r.ok ? (await r.json())[0] : null; return (row && row.data && row.data.users) || {}; } catch (e) { return {}; }
}
/** The number a calling line shows and answers: the last 10 digits kept at the end of its alias, else the main number. */
export const aliasNumber = (alias, env) => { const m = /^myc-[a-zA-Z0-9]{1,8}-(\d{10})$/.exec(String(alias || '')); return m ? '91' + m[1] : ourNumber(env); };
const mine = (eps, uid) => eps.find((e) => e.alias === epAlias(uid) || e.alias.startsWith(epAlias(uid) + '-'));

async function token(req, env, origin) {
  const miss = ['PLIVO_AUTH_ID', 'PLIVO_AUTH_TOKEN', 'PLIVO_NUMBER', 'HOOK_SECRET'].filter((k) => !env[k]);
  if (miss.length) return J(req, env, { ok: false, error: 'The Spore line is not set up yet (' + miss.join(', ') + ')' }, 503);
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium with an approved account' }, 401);
  const mineCfg = (await lineCfg(env, u))[u.id] || {};
  if (mineCfg.off && !u.admin) return J(req, env, { ok: false, error: 'Your calling access is switched off. Ask the admin to switch it on.', off: true }, 403);
  const want = digits(mineCfg.number || ''), num = want && want !== ourNumber(env) && (await numbers(env)).includes(want) ? want : ourNumber(env);
  const app = await appId(env, origin), alias = epAlias(u.id) + (num !== ourNumber(env) ? '-' + num.slice(-10) : '');
  let ep = mine(await endpoints(env), u.id) || mine(await endpoints(env, true), u.id);
  if (ep && ep.alias !== alias && ep.id) { await plivo(env, 'POST', '/Endpoint/' + ep.id + '/', { alias }); ep = { ...ep, alias }; mem.eps = null; }
  if (!ep) {
    const made = await plivo(env, 'POST', '/Endpoint/', { username: 'myc' + alias.slice(4).toLowerCase(), password: crypto.randomUUID().replace(/-/g, ''), alias, app_id: app });
    if (!made.ok || !made.data.username) return J(req, env, { ok: false, error: 'Could not create the calling line (' + made.status + ')' }, 502);
    ep = { username: made.data.username, alias, id: made.data.endpoint_id }; mem.eps = null;
  }
  // Incoming calls need the laptop registered as this SIP line, so it also gets a fresh one-time password (changed at every sign-in).
  let password = '';
  if (ep.id) { const pw = crypto.randomUUID().replace(/-/g, '') + 'Sp1'; const up = await plivo(env, 'POST', '/Endpoint/' + ep.id + '/', { password: pw }); if (up.ok) password = pw; else console.log('endpoint password', up.status, JSON.stringify(up.data).slice(0, 200)); }
  const now = Math.floor(Date.now() / 1000);
  const jwt = await plivo(env, 'POST', '/JWT/Token/', { iss: env.PLIVO_AUTH_ID, sub: ep.username, nbf: now - 30, exp: now + 12 * 3600, per: { voice: { incoming_allow: true, outgoing_allow: true } }, app });
  if (!jwt.ok || !jwt.data.token) return J(req, env, { ok: false, error: 'Plivo did not issue a calling token (' + jwt.status + ')' }, 502);
  return J(req, env, { ok: true, token: jwt.data.token, endpoint: ep.username, password, name: u.name, admin: u.admin, number: num, exp: (now + 12 * 3600) * 1000 });
}

/** Incoming-call routing chosen by the admin in Mycelium (Calls > Incoming calls). It travels in the answer address itself, so this server needs no storage. */
export const pack = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unpack = (s) => { try { return JSON.parse(decodeURIComponent(escape(atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/'))))) || {}; } catch (e) { return {}; } };
/** h = [on, fromMinute, toMinute, dayMask] in India time (bit 0 = Sunday). */
export function openNow(h, at) {
  if (!h || !h[0]) return true;
  const d = new Date((at || Date.now()) + 5.5 * 3600 * 1000), mins = d.getUTCHours() * 60 + d.getUTCMinutes();
  return !!((Number(h[3]) || 0) & (1 << d.getUTCDay())) && mins >= (Number(h[1]) || 0) && mins < (Number(h[2]) || 1440);
}
const speak = (t) => '<Speak>' + xmlEsc(String(t || '').slice(0, 400)) + '</Speak>';
const SORRY = 'Sorry, we could not take your call just now. We will call you back shortly.';
const VM_ASK = 'Sorry, all our recruiters are busy right now. After the beep, please say your name, the job you are looking for, and your area. Then press the hash key or simply hang up. We will call you back.';
/** Nobody could pick up: take a short voice message. It is saved as the recording of this call and shows on the missed call in Mycelium. */
const voicemail = (base, ask) => speak(ask || VM_ASK) + '<Record action="' + xmlEsc(base + '/recorded') + '" method="POST" redirect="false" maxLength="90" finishOnKey="#" playBeep="true" fileFormat="mp3"/>' + speak('Thank you. We will call you back soon.') + '<Hangup/>';
const NOTICE_DEF = 'This call is recorded for quality and record purposes.';
const notice = (env) => { const t = String(env.REC_NOTICE == null ? NOTICE_DEF : env.REC_NOTICE).trim(); return /^(off|no|0|false)?$/i.test(t) ? '' : t.slice(0, 200); };
const lineOf = (eps, uid8) => eps.filter((e) => e.alias === 'myc-' + uid8 || e.alias.startsWith('myc-' + uid8 + '-'));
function ring(env, base, q, eps, From, uuid, timeout, stage) {
  const rec = '<Record action="' + xmlEsc(base + '/recorded') + '" method="POST" redirect="false" startOnDialAnswer="true" maxLength="7200" fileFormat="mp3"/>';
  const act = ' action="' + xmlEsc(base + (stage === true ? '/next' : '/after') + q) + '" method="POST" redirect="true"'; // after the ring: next person, or a voice message if nobody picked up
  return rec + '<Dial timeout="' + timeout + '" callerId="' + (digits(From) || ourNumber(env)) + '" callbackUrl="' + xmlEsc(base + '/dialcb') + '" callbackMethod="POST"' + act + '>' + eps.map((e) => '<User sipHeaders="pu=' + uuid.replace(/[^a-zA-Z0-9]/g, '') + '">sip:' + xmlEsc(e.username) + '@phone.plivo.com</User>').join('') + '</Dial>';
}

/** Plivo asks what to do with a call. Browser → phone: dial out showing that recruiter's number. Phone → a Spore number: follow the routing (hours, menu, chosen recruiter), else ring that number's recruiter(s) or everyone. All recorded. */
async function answer(req, env, base, url, step) {
  const f = await req.formData(), From = String(f.get('From') || ''), To = String(f.get('To') || ''), uuid = String(f.get('CallUUID') || '');
  const raw = String(url.searchParams.get('c') || '').replace(/[^A-Za-z0-9_-]/g, ''), q = raw ? '?c=' + raw : '', rt = unpack(raw);
  if (/^sip:/i.test(From) && !step) {
    const dest = indianNumber(To);
    if (!dest) return XML('<Speak>This number cannot be dialled from the Spore line.</Speak>');
    const user = From.replace(/^sip:/i, '').split('@')[0], line = (await endpoints(env)).find((e) => e.username === user);
    const rec = '<Record action="' + xmlEsc(base + '/recorded') + '" method="POST" redirect="false" startOnDialAnswer="true" maxLength="7200" fileFormat="mp3"/>';
    return XML(rec + '<Dial callerId="' + (line ? aliasNumber(line.alias, env) : ourNumber(env)) + '" timeout="45"><Number>' + dest + '</Number></Dial>');
  }
  console.log('answer', JSON.stringify({ hook: step || 'answer', From, To, dir: String(f.get('Direction') || ''), cfg: rt.m || 'all' }));
  const all = await endpoints(env, step !== 'after'), to = digits(To).slice(-10), own = all.filter((e) => aliasNumber(e.alias, env).slice(-10) === to), everyone = own.length ? own : all; // a number rings its own recruiter(s); if none is assigned it rings everyone
  console.log('lines', JSON.stringify({ all: all.map((e) => [e.alias, e.username, e.reg, e.app]), own: own.length }));
  if (!all.length) return XML(voicemail(base));
  if (step === 'after') { // the ring ended: answered → done; nobody picked up → voice message
    { const o = {}; for (const [k, v] of f.entries()) if (/Dial|BLeg|Hangup|Cause/i.test(k)) o[k] = String(v).slice(0, 100); console.log('ring ended', JSON.stringify(o)); }
    if (String(f.get('DialStatus') || '') === 'completed') return XML('<Hangup/>');
    return XML(voicemail(base));
  }
  if (step === 'next') { // the chosen recruiter did not pick up: try everyone else
    console.log('dial result', JSON.stringify({ status: String(f.get('DialStatus') || ''), hangup: String(f.get('DialHangupCause') || '') }));
    if (String(f.get('DialStatus') || '') === 'completed') return XML('<Hangup/>');
    const rest = all.filter((e) => !lineOf(all, String(rt.p || '')).includes(e));
    return XML(rest.length ? ring(env, base, q, rest, From, uuid, 25) : voicemail(base));
  }
  if (step === 'menu') { // the caller pressed a key
    const row = (rt.n || []).find((x) => String(x[0]) === String(f.get('Digits') || '')), pick = row && row[1] ? lineOf(all, String(row[1])) : [];
    return XML(ring(env, base, q, pick.length ? pick : everyone, From, uuid, 30));
  }
  if (!openNow(rt.h)) return XML(voicemail(base, (rt.a || 'Thank you for calling ' + (env.COMPANY || 'Spore Manpower') + '. Our office is closed now. We will call you back on the next working day.') + ' After the beep, please say your name, the job you are looking for, and your area.'));
  if (rt.m === 'menu' && (rt.n || []).length) {
    const keys = rt.n.map((x) => String(x[0])).join('');
    return XML('<GetDigits action="' + xmlEsc(base + '/menu' + q) + '" method="POST" timeout="6" numDigits="1" retries="2" validDigits="' + xmlEsc(keys) + '">' + speak((rt.g || 'Thank you for calling ' + (env.COMPANY || 'Spore Manpower') + '.') + (notice(env) ? ' ' + notice(env) : '') + ' ' + rt.n.map((x) => 'For ' + x[2] + ', press ' + x[0] + '.').join(' ')) + '</GetDigits>' + ring(env, base, q, everyone, From, uuid, 30));
  }
  const first = rt.m === 'person' && rt.p ? lineOf(all, String(rt.p)) : [];
  const hello = (rt.g ? speak(rt.g) : '') + (notice(env) ? speak(notice(env)) : '');
  if (first.length) return XML(hello + ring(env, base, q, first, From, uuid, 20, true));
  return XML(hello + ring(env, base, q, everyone, From, uuid, 30));
}

/** Admin saves the incoming-call routing: it is written into the answer address of the Plivo application. */
async function routing(req, env, origin) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  if (!u.admin) return J(req, env, { ok: false, error: 'Admin only' }, 403);
  const b = (await req.json().catch(() => ({}))).cfg || {}, id8 = (v) => String(v || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8), txt = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const c = { m: ['all', 'person', 'menu'].includes(b.m) ? b.m : 'all' };
  if (c.m === 'person') c.p = id8(b.p);
  if (Array.isArray(b.h) && b.h[0]) c.h = [1, Math.max(0, Math.min(1439, Number(b.h[1]) || 0)), Math.max(1, Math.min(1440, Number(b.h[2]) || 1440)), (Number(b.h[3]) || 0) & 127];
  if (b.a) c.a = txt(b.a, 240); if (b.g) c.g = txt(b.g, 240);
  if (c.m === 'menu') c.n = (Array.isArray(b.n) ? b.n : []).filter((x) => x && /^[0-9]$/.test(String(x[0])) && txt(x[2], 40)).slice(0, 5).map((x) => [String(x[0]), id8(x[1]), txt(x[2], 40)]);
  if (c.m === 'menu' && !c.n.length) return J(req, env, { ok: false, error: 'Add at least one menu option' }, 400);
  const raw = pack(c); if (raw.length > 1500) return J(req, env, { ok: false, error: 'The messages are too long. Shorten the greeting, the closed message or the menu names.' }, 400);
  const app = await appId(env, origin), r = await plivo(env, 'POST', '/Application/' + app + '/', { answer_url: origin + '/hook/' + env.HOOK_SECRET + '/answer?c=' + raw, answer_method: 'POST' });
  if (!r.ok) return J(req, env, { ok: false, error: 'Plivo did not accept the change (' + r.status + ')' }, 502);
  return J(req, env, { ok: true });
}

/** Play a recording. Only the admin, or the person whose call it was, can listen. */
async function recording(req, env, url) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  const uuid = String(url.searchParams.get('uuid') || ''); if (!/^[0-9a-f-]{32,36}$/i.test(uuid)) return J(req, env, { ok: false, error: 'Bad call id' }, 400);
  if (!u.admin) {
    const r = await fetch(cfg(env, 'SUPABASE_URL') + '/rest/v1/callevents?select=data&data->>uuid=eq.' + encodeURIComponent(uuid), { headers: { apikey: cfg(env, 'SUPABASE_KEY'), Authorization: 'Bearer ' + u.tok } });
    const rows = r.ok ? await r.json() : [];
    if (!rows.some((x) => x.data && x.data.owner === u.name)) return J(req, env, { ok: false, error: 'Only the admin or the person who took this call can listen' }, 403);
  }
  const list = await plivo(env, 'GET', '/Recording/?limit=5&call_uuid=' + encodeURIComponent(uuid)); const o = ((list.data && list.data.objects) || [])[0];
  if (!o || !o.recording_url) return J(req, env, { ok: false, error: 'not_ready' }, 404);
  const a = await fetch(o.recording_url); if (!a.ok) return J(req, env, { ok: false, error: 'not_ready' }, 404);
  return new Response(a.body, { headers: { 'Content-Type': a.headers.get('Content-Type') || 'audio/mpeg', 'Cache-Control': 'private, max-age=600', ...cors(req, env) } });
}

/** Recent calls to the Spore number, so the admin's Mycelium can list the ones nobody picked up. */
async function recent(req, env, url) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  if (!u.admin) return J(req, env, { ok: false, error: 'Admin only' }, 403);
  const since = Math.max(Date.now() - 7 * 864e5, Number(url.searchParams.get('since')) || Date.now() - 864e5);
  const t = new Date(since).toISOString().slice(0, 16).replace('T', ' ');
  const r = await plivo(env, 'GET', '/Call/?limit=20&call_direction=inbound&end_time__gt=' + encodeURIComponent(t));
  if (!r.ok) return J(req, env, { ok: false, error: 'Plivo did not return the call list (' + r.status + ')' }, 502);
  const ours = (await numbers(env)).map((n) => n.slice(-10));
  const calls = ((r.data && r.data.objects) || []).filter((c) => ours.includes(digits(c.to_number).slice(-10))).map((c) => ({ uuid: c.call_uuid, from: digits(c.from_number).slice(-10), to: digits(c.to_number).slice(-10), dur: Number(c.call_duration) || 0, end: Date.parse(String(c.end_time || '').replace(' ', 'T').replace(/([+-]\d\d):?(\d\d)$/, '$1:$2')) || 0 }));
  return J(req, env, { ok: true, calls });
}


/* ---------------- AI call capture ----------------
   The browser asks for a call to be transcribed; this server fetches the Plivo recording and hands it to the chosen
   speech engine (Soniox or Sarvam). The engine keys stay here. A signed ticket ties each job to the person who started it. */
const enc = new TextEncoder();
async function sign(env, s) { const k = await crypto.subtle.importKey('raw', enc.encode('ai:' + env.HOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40); }
export const engines = (env) => [env.SONIOX_API_KEY ? 'soniox' : '', env.SARVAM_API_KEY ? 'sarvam' : ''].filter(Boolean);
const HINTS = ['ta', 'en', 'hi', 'te', 'kn', 'ml'];
async function canHear(req, env, u, uuid) { // same rule as listening to a recording
  if (u.admin) return true;
  const r = await fetch(cfg(env, 'SUPABASE_URL') + '/rest/v1/callevents?select=data&data->>uuid=eq.' + encodeURIComponent(uuid), { headers: { apikey: cfg(env, 'SUPABASE_KEY'), Authorization: 'Bearer ' + u.tok } });
  const rows = r.ok ? await r.json() : []; return rows.some((x) => x.data && x.data.owner === u.name);
}
async function recUrl(env, uuid) { const l = await plivo(env, 'GET', '/Recording/?limit=5&call_uuid=' + encodeURIComponent(uuid)); const o = ((l.data && l.data.objects) || [])[0]; return o && o.recording_url ? o.recording_url : ''; }
const SX = 'https://api.soniox.com/v1', SV = 'https://api.sarvam.ai';
async function jfetch(url, init) { const r = await fetch(url, init); let d = {}; try { d = await r.json(); } catch (e) { /* empty */ } return { ok: r.ok, status: r.status, d }; }
function engineErr(name, r) { const m = (r.d && (r.d.error_message || r.d.message || (r.d.error && (r.d.error.message || r.d.error)))) || ''; return name + (r.status === 401 || r.status === 403 ? ': the key is wrong or switched off' : r.status === 402 ? ': no balance left in the account' : r.status === 429 ? ': too many requests, try again in a minute' : ' error ' + r.status) + (m && typeof m === 'string' ? ' (' + m.slice(0, 120) + ')' : ''); }
async function aiStart(req, env) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  const b = await req.json().catch(() => ({})), uuid = String(b.uuid || ''), have = engines(env);
  if (!have.length) return J(req, env, { ok: false, error: 'no_engine' }, 503);
  const eng = have.includes(b.engine) ? b.engine : have[0];
  if (!/^[0-9a-f-]{32,36}$/i.test(uuid)) return J(req, env, { ok: false, error: 'Bad call id' }, 400);
  if (!(await canHear(req, env, u, uuid))) return J(req, env, { ok: false, error: 'Only the admin or the person who took this call can do this' }, 403);
  const src = await recUrl(env, uuid); if (!src) return J(req, env, { ok: false, error: 'not_ready' }, 404);
  let job = '';
  if (eng === 'soniox') {
    const r = await jfetch(SX + '/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + env.SONIOX_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: env.SONIOX_MODEL || 'stt-async-v6', audio_url: src, language_hints: HINTS, enable_language_identification: true, enable_speaker_diarization: true, client_reference_id: uuid, context: 'Phone call between a recruiter at Spore Manpower, Chennai, and a job candidate. Talk about name, area, job, experience, salary and joining date.' }) });
    if (!r.ok || !r.d.id) return J(req, env, { ok: false, error: engineErr('Soniox', r) }, 502); job = r.d.id;
  } else {
    const H = { 'api-subscription-key': env.SARVAM_API_KEY, 'Content-Type': 'application/json' };
    const a = await jfetch(SV + '/speech-to-text/job/v1', { method: 'POST', headers: H, body: JSON.stringify({ job_parameters: { model: env.SARVAM_MODEL || 'saaras:v4', mode: 'transcribe', language_code: 'unknown', with_diarization: true, num_speakers: 2 } }) });
    if (!a.ok || !a.d.job_id) return J(req, env, { ok: false, error: engineErr('Sarvam', a) }, 502); job = a.d.job_id;
    const l = await jfetch(SV + '/speech-to-text/job/v1/upload-files', { method: 'POST', headers: H, body: JSON.stringify({ job_id: job, files: ['call.mp3'] }) });
    const put = l.ok && l.d.upload_urls && l.d.upload_urls['call.mp3'] && l.d.upload_urls['call.mp3'].file_url; if (!put) return J(req, env, { ok: false, error: engineErr('Sarvam upload', l) }, 502);
    const audio = await fetch(src); if (!audio.ok) return J(req, env, { ok: false, error: 'not_ready' }, 404);
    const up = await fetch(put, { method: 'PUT', body: await audio.arrayBuffer(), headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': 'audio/mpeg' } });
    if (!up.ok) return J(req, env, { ok: false, error: 'Sarvam upload failed (' + up.status + ')' }, 502);
    const st = await jfetch(SV + '/speech-to-text/job/v1/' + encodeURIComponent(job) + '/start', { method: 'POST', headers: H, body: '{}' });
    if (!st.ok) return J(req, env, { ok: false, error: engineErr('Sarvam start', st) }, 502);
  }
  return J(req, env, { ok: true, engine: eng, job, t: await sign(env, eng + '|' + job + '|' + u.id) });
}
/** Speaker turns: [{sp, t, ms, lang, low:[words the engine was unsure of]}] — the same shape for every engine. */
export function turnsSoniox(tokens) {
  const out = []; let cur = null;
  for (const k of tokens || []) {
    if (!k || typeof k.text !== 'string' || k.translation_status === 'translation') continue;
    const sp = String(k.speaker == null ? '?' : k.speaker);
    if (!cur || cur.sp !== sp) { if (cur) out.push(cur); cur = { sp, t: '', ms: Number(k.start_ms) || 0, langs: {}, low: [] }; }
    cur.t += k.text; if (k.language) cur.langs[k.language] = (cur.langs[k.language] || 0) + 1;
    if (typeof k.confidence === 'number' && k.confidence < 0.6 && k.text.trim()) cur.low.push(k.text.trim());
  }
  if (cur) out.push(cur);
  return out.map((x) => ({ sp: x.sp, t: x.t.replace(/\s+/g, ' ').trim(), ms: x.ms, lang: Object.entries(x.langs).sort((a, b) => b[1] - a[1]).map((e) => e[0])[0] || '', low: [...new Set(x.low)].slice(0, 20) })).filter((x) => x.t);
}
export function turnsSarvam(o) {
  const e = (o && o.diarized_transcript && o.diarized_transcript.entries) || [];
  if (!e.length) return o && o.transcript ? [{ sp: '?', t: String(o.transcript).trim(), ms: 0, lang: o.language_code || '', low: [] }] : [];
  const out = []; for (const x of e) { const sp = String(x.speaker_id == null ? '?' : x.speaker_id), t = String(x.transcript || '').trim(); if (!t) continue; const last = out[out.length - 1]; if (last && last.sp === sp) last.t += ' ' + t; else out.push({ sp, t, ms: Math.round((Number(x.start_time_seconds) || 0) * 1000), lang: o.language_code || '', low: [] }); }
  return out;
}
async function aiResult(req, env, url) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  const eng = String(url.searchParams.get('engine') || ''), job = String(url.searchParams.get('job') || '').slice(0, 80), t = String(url.searchParams.get('t') || '');
  if (!engines(env).includes(eng) || !job || t !== (await sign(env, eng + '|' + job + '|' + u.id))) return J(req, env, { ok: false, error: 'Bad ticket' }, 403);
  if (eng === 'soniox') {
    const H = { Authorization: 'Bearer ' + env.SONIOX_API_KEY };
    const s = await jfetch(SX + '/transcriptions/' + encodeURIComponent(job), { headers: H });
    if (!s.ok) return J(req, env, { ok: false, error: engineErr('Soniox', s) }, 502);
    if (s.d.status === 'error') return J(req, env, { ok: false, done: true, error: 'Soniox could not transcribe this call' + (s.d.error_message ? ': ' + String(s.d.error_message).slice(0, 120) : '') });
    if (s.d.status !== 'completed') return J(req, env, { ok: true, done: false });
    const tr = await jfetch(SX + '/transcriptions/' + encodeURIComponent(job) + '/transcript', { headers: H });
    if (!tr.ok) return J(req, env, { ok: false, error: engineErr('Soniox', tr) }, 502);
    await fetch(SX + '/transcriptions/' + encodeURIComponent(job), { method: 'DELETE', headers: H }).catch(() => {}); // the copy at Soniox is removed once we have it
    return J(req, env, { ok: true, done: true, engine: eng, secs: Math.round((Number(s.d.audio_duration_ms) || 0) / 1000), turns: turnsSoniox(tr.d.tokens) });
  }
  const H = { 'api-subscription-key': env.SARVAM_API_KEY, 'Content-Type': 'application/json' };
  const s = await jfetch(SV + '/speech-to-text/job/v1/' + encodeURIComponent(job) + '/status', { headers: H });
  if (!s.ok) return J(req, env, { ok: false, error: engineErr('Sarvam', s) }, 502);
  const state = String(s.d.job_state || '').toLowerCase();
  if (state === 'failed') return J(req, env, { ok: false, done: true, error: 'Sarvam could not transcribe this call' + (s.d.error_message ? ': ' + String(s.d.error_message).slice(0, 120) : '') });
  if (state !== 'completed') return J(req, env, { ok: true, done: false });
  const det = (s.d.job_details || []).find((x) => x.outputs && x.outputs.length && x.state === 'Success'); if (!det) return J(req, env, { ok: false, done: true, error: 'Sarvam returned no transcript for this call' });
  const name = det.outputs[0].file_name, d = await jfetch(SV + '/speech-to-text/job/v1/download-files', { method: 'POST', headers: H, body: JSON.stringify({ job_id: job, files: [name] }) });
  const link = d.ok && d.d.download_urls && d.d.download_urls[name] && d.d.download_urls[name].file_url; if (!link) return J(req, env, { ok: false, error: engineErr('Sarvam download', d) }, 502);
  const o = await jfetch(link, {}); if (!o.ok) return J(req, env, { ok: false, error: 'Sarvam download failed (' + o.status + ')' }, 502);
  return J(req, env, { ok: true, done: true, engine: eng, turns: turnsSarvam(o.d) });
}
/** "This call is recorded" — spoken to both people as soon as an outgoing call is answered. Fixed text only. */
async function announce(req, env) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  const uuid = String((await req.json().catch(() => ({}))).uuid || ''), text = notice(env);
  if (!text) return J(req, env, { ok: true, off: true });
  if (!/^[0-9a-f-]{32,36}$/i.test(uuid)) return J(req, env, { ok: false, error: 'Bad call id' }, 400);
  const r = await plivo(env, 'POST', '/Call/' + uuid + '/Speak/', { text, legs: 'both', mix: true, language: 'en-GB', voice: 'WOMAN' });
  return J(req, env, { ok: r.ok }, r.ok ? 200 : 502);
}

/* ---------- Spore AI Recruiter (Sarvam Voice Agents) ----------
   Off unless AIR_ON = "on" on this Worker AND the owner switches it on in Mycelium.
   Calls only rows an admin queued in air_calls; checks the do-not-call list and calling hours here too.
   Settings (Worker → Settings → Variables): AIR_ON, SARVAM_ORG_ID, SARVAM_WORKSPACE_ID, SARVAM_APP_ID,
   SARVAM_APP_VERSION, SARVAM_CONNECTION_ID, AIR_NUMBER (the AI's own number). Secret: SARVAM_AGENT_KEY
   (the workspace API key from the Sarvam dashboard; falls back to SARVAM_API_KEY). */
const AIR_VARS = ['SARVAM_ORG_ID', 'SARVAM_WORKSPACE_ID', 'SARVAM_APP_ID', 'SARVAM_APP_VERSION', 'SARVAM_CONNECTION_ID', 'AIR_NUMBER'];
const AIR_LANGS = ['Tamil', 'English', 'Hindi', 'Telugu', 'Kannada', 'Malayalam'];
function airMissing(env) { const m = AIR_VARS.filter((k) => !env[k]); if (!(env.SARVAM_AGENT_KEY || env.SARVAM_API_KEY)) m.push('SARVAM_AGENT_KEY'); return m; }
function airState(env) { const m = airMissing(env); return { on: env.AIR_ON === 'on', ready: !m.length, missing: m }; }
function airHours() { // 9:30 am – 7:00 pm IST, Monday – Saturday
  const t = new Date(Date.now() + 5.5 * 3600e3), d = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes();
  return d !== 0 && m >= 570 && m < 1140;
}
async function airCall(req, env, origin) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  if (!u.admin) return J(req, env, { ok: false, error: 'Admin only' }, 403);
  const st = airState(env);
  if (!st.on) return J(req, env, { ok: false, error: 'The AI recruiter is switched off on the voice server (AIR_ON)' }, 403);
  if (!st.ready) return J(req, env, { ok: false, error: 'Not set up yet: ' + st.missing.join(', ') }, 503);
  if (!airHours()) return J(req, env, { ok: false, error: 'Outside calling hours (9:30 am – 7 pm, Monday to Saturday)' }, 403);
  const b = await req.json().catch(() => ({})), ref = String(b.ref || '');
  if (!/^air_[a-z0-9]{8,40}$/i.test(ref)) return J(req, env, { ok: false, error: 'Bad reference' }, 400);
  const SB = cfg(env, 'SUPABASE_URL'), h = { apikey: cfg(env, 'SUPABASE_KEY'), Authorization: 'Bearer ' + u.tok, 'Content-Type': 'application/json' };
  const rr = await fetch(SB + '/rest/v1/air_calls?select=*&ref=eq.' + encodeURIComponent(ref), { headers: h });
  const row = rr.ok ? (await rr.json())[0] : null;
  if (!row) return J(req, env, { ok: false, error: 'This call is not in the AI queue (run 14-ai-recruiter.sql?)' }, 404);
  if (row.status !== 'queued') return J(req, env, { ok: false, error: 'Already called' }, 409);
  const dn = await fetch(SB + '/rest/v1/air_dnc?select=phone&phone=eq.' + row.phone, { headers: h });
  if (dn.ok && (await dn.json()).length) return J(req, env, { ok: false, error: 'This number is on the do-not-call list' }, 403);
  const lang = AIR_LANGS.includes(row.lang) ? row.lang : 'Tamil';
  const body = {
    app_config: {
      app_id: env.SARVAM_APP_ID, app_version: Number(env.SARVAM_APP_VERSION) || 1,
      connection_config: { connection_id: env.SARVAM_CONNECTION_ID, agent_phone_number: env.AIR_NUMBER },
      agent_variables: { candidate_name: row.name || '', start_language: lang, source: row.source || '', call_ref: ref },
      app_overrides: { initial_language_name: lang },
    },
    user_config: { user_phone_number: '+91' + row.phone },
    webhook_config: { url: origin + '/hook/' + env.HOOK_SECRET + '/air', metadata: { ref, tk: row.token } },
  };
  const r = await jfetch('https://apps.sarvam.ai/api/outbounds/v1/orgs/' + encodeURIComponent(env.SARVAM_ORG_ID) + '/workspaces/' + encodeURIComponent(env.SARVAM_WORKSPACE_ID) + '/outbounds',
    { method: 'POST', headers: { 'X-API-Key': env.SARVAM_AGENT_KEY || env.SARVAM_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok || !r.d.attempt_id) {
    console.log('air call failed', r.status, JSON.stringify(r.d).slice(0, 400));
    return J(req, env, { ok: false, error: engineErr('Sarvam agent', r) }, 502);
  }
  await fetch(SB + '/rest/v1/air_calls?ref=eq.' + encodeURIComponent(ref), { method: 'PATCH', headers: h, body: JSON.stringify({ status: 'dialing', attempt_id: r.d.attempt_id, attempts: (row.attempts || 0) + 1, updated_at: new Date().toISOString() }) });
  console.log('air call placed', ref, r.d.attempt_id);
  return J(req, env, { ok: true, attempt: r.d.attempt_id });
}
async function airHook(req, env) {
  const b = await req.json().catch(() => null); if (!b) return new Response('bad', { status: 400 });
  const md = (b.webhook_config && b.webhook_config.metadata) || b.metadata || {};
  const keep = { attempt_id: b.attempt_id, status: b.status, duration: b.duration, interaction_id: b.interaction_id, final_agent_variables: b.final_agent_variables || null, interaction_transcript: (b.interaction_transcript || []).slice(0, 400) };
  const r = await fetch(cfg(env, 'SUPABASE_URL') + '/rest/v1/rpc/air_submit', { method: 'POST', headers: { apikey: cfg(env, 'SUPABASE_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_ref: String(md.ref || ''), p_token: String(md.tk || ''), p_status: String(b.status || ''), p_result: keep }) });
  console.log('air result', md.ref, b.status, r.status);
  return new Response('ok');
}

/** Admin tools for Calls > Team: list the account's numbers, and cut a person's line at once when access is switched off. */
async function admin(req, env, what) {
  const u = await whoIs(req, env); if (!u) return J(req, env, { ok: false, error: 'Sign in to Mycelium' }, 401);
  if (!u.admin) return J(req, env, { ok: false, error: 'Admin only' }, 403);
  if (what === 'numbers') return J(req, env, { ok: true, main: ourNumber(env), numbers: await numbers(env) });
  const body = await req.json().catch(() => ({})), ep = mine(await endpoints(env, true), String(body.id || '').slice(0, 64));
  if (!body.id || !ep) return J(req, env, { ok: true, removed: false });
  if (ep.id) await plivo(env, 'DELETE', '/Endpoint/' + ep.id + '/'); mem.eps = null;
  return J(req, env, { ok: true, removed: true });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req, env) });
      if (p === '/' || p === '/health') return J(req, env, { ok: true, service: 'Spore line for Mycelium', ready: ['PLIVO_AUTH_ID', 'PLIVO_AUTH_TOKEN', 'PLIVO_NUMBER', 'HOOK_SECRET'].every((k) => !!env[k]), ai: engines(env), notice: !!notice(env), air: airState(env) });
      if (p === '/token' && req.method === 'POST') return await token(req, env, url.origin);
      if (p === '/rec' && req.method === 'GET') return await recording(req, env, url);
      if (p === '/calls' && req.method === 'GET') return await recent(req, env, url);
      if (p === '/numbers' && req.method === 'GET') return await admin(req, env, 'numbers');
      if (p === '/admin/kick' && req.method === 'POST') return await admin(req, env, 'kick');
      if (p === '/admin/routing' && req.method === 'POST') return await routing(req, env, url.origin);
      if (p === '/ai/start' && req.method === 'POST') return await aiStart(req, env);
      if (p === '/ai/result' && req.method === 'GET') return await aiResult(req, env, url);
      if (p === '/ai/announce' && req.method === 'POST') return await announce(req, env);
      if (p === '/air/call' && req.method === 'POST') return await airCall(req, env, url.origin);
      const hook = env.HOOK_SECRET && p.startsWith('/hook/' + env.HOOK_SECRET + '/') ? p.slice(('/hook/' + env.HOOK_SECRET + '/').length) : '';
      if ((hook === 'answer' || hook === 'menu' || hook === 'next' || hook === 'after') && req.method === 'POST') return await answer(req, env, url.origin + '/hook/' + env.HOOK_SECRET, url, hook === 'answer' ? '' : hook);
      if (hook === 'dialcb') { try { const f = await req.formData(), o = {}; for (const [k, v] of f.entries()) if (/Dial|Cause|Status|Action|BLeg|To$|From$/i.test(k)) o[k] = String(v).slice(0, 80); console.log('dial event', JSON.stringify(o)); } catch (e) {} return XML(''); }
      if (hook === 'air' && req.method === 'POST') return await airHook(req, env);
      if (hook === 'hangup' || hook === 'recorded') return XML('');
      return J(req, env, { ok: false, error: 'Not found' }, 404);
    } catch (e) { return J(req, env, { ok: false, error: 'Server error: ' + String((e && e.message) || e).slice(0, 200) }, 500); }
  },
};
