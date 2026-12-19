/* TrailsNTales — standalone online play.
   Replaces claude.ai's shared table with Firebase Realtime Database (free Spark plan),
   players join anonymously by invite link, and Claude as GM uses the DM's own Anthropic API key. */
(function () {
  'use strict';
  const LS = 'ttg-net', AK = 'ttg-ak', AM = 'ttg-am';
  const b64e = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  const load = () => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } };
  const save = v => { try { if (v) localStorage.setItem(LS, JSON.stringify(v)); else localStorage.removeItem(LS); } catch (e) { /* private mode */ } };
  const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const r = crypto.getRandomValues(new Uint32Array(n)); for (let i = 0; i < n; i++) s += a[r[i] % a.length]; return s; };

  // an invite link carries the (public) Firebase web config and the room id
  const m = /[#&]join=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (m) { try { const j = JSON.parse(b64d(m[1])); if (j && j.c && j.r) { const cur = load(); save({ cfg: j.c, room: j.r, name: j.n || '', dmCode: cur && cur.room === j.r ? cur.dmCode : undefined }); } } catch (e) { /* bad link */ } history.replaceState(null, '', location.pathname + location.search); }
  const NET = load();
  const NS = window.TTNET = { cfg: NET, status: NET && NET.room ? 'connecting' : 'solo', uid: null, owner: false, meta: null, err: '' };

  /* ---------- JSON-safe storage on Realtime Database ----------
     Each document is a node; each top-level field is stored as a JSON string, so arrays, empty
     objects and nulls round-trip exactly and a change to one field only sends that field. */
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  function merge(a, b) { Object.keys(b).forEach(k => { const v = b[k]; if (v === null || v === undefined) delete a[k]; else if (isObj(v) && isObj(a[k])) merge(a[k], v); else a[k] = clone(v); }); return a; }
  function strip(v) { if (Array.isArray(v)) return v.map(strip); if (isObj(v)) { const o = {}; Object.keys(v).forEach(k => { if (v[k] !== null && v[k] !== undefined) o[k] = strip(v[k]); }); return o; } return v; }
  const safeKey = k => /^[^.$#\[\]\/]+$/.test(k) && k.length < 700;
  function encode(data) { const n = { _e: true }; Object.keys(data || {}).forEach(k => { if (data[k] === undefined || data[k] === null || !safeKey(k)) return; n[k] = JSON.stringify(strip(data[k])); }); if (typeof data.t === 'number') n._t = data.t; return n; }
  function decode(v) { if (!v) return null; const o = {}; Object.keys(v).forEach(k => { if (k === '_e' || k === '_t') return; try { o[k] = JSON.parse(v[k]); } catch (e) { o[k] = v[k]; } }); return o; }
  const errOf = e => { const s = String((e && (e.code || e.message)) || e || ''); const x = new Error(s); x.code = /PERMISSION|permission/.test(s) ? 'permission_denied' : /disconnect|network|unavailable/i.test(s) ? 'unavailable' : 'error'; return x; };

  let fb = null, rdb = null, auth = null, ready = null, base = '';
  function path(p) { // claude.ai-style paths to database paths
    const seg = String(p).split('/').filter(Boolean);
    if (seg[0] === 'data' && seg[1] === 'users') return base + '/priv/' + seg.slice(2).join('/');
    return base + '/d/' + seg.join('/');
  }
  function docSnap(id, snap) { const v = snap.val(); const ex = !!(v && v._e); return { id, exists: ex, data: () => ex ? decode(v) : undefined, metadata: { fromCache: false, hasPendingWrites: false } }; }
  function docRef(p) {
    const ref = rdb.ref(path(p)), id = String(p).split('/').pop();
    return {
      id,
      get: () => ref.once('value').then(s => docSnap(id, s)).catch(e => { throw errOf(e); }),
      set: data => ref.set(encode(data)).catch(e => { throw errOf(e); }),
      delete: () => ref.remove().catch(e => { throw errOf(e); }),
      async update(data) {
        const ex = await ref.child('_e').once('value').catch(e => { throw errOf(e); });
        if (!ex.exists()) { const x = new Error('missing'); x.code = 'invalid_argument'; throw x; }
        const flat = {}, jobs = [];
        Object.keys(data || {}).forEach(k => {
          if (!safeKey(k)) return; const v = data[k];
          if (v === null || v === undefined) flat[k] = null;
          else if (isObj(v)) jobs.push(ref.child(k).transaction(cur => { let o = null; try { o = cur ? JSON.parse(cur) : null; } catch (e) { o = null; } return JSON.stringify(isObj(o) ? merge(o, v) : strip(v)); }, null, false));
          else flat[k] = JSON.stringify(strip(v));
        });
        if (typeof data.t === 'number') flat._t = data.t;
        if (Object.keys(flat).length) jobs.push(ref.update(flat));
        try { await Promise.all(jobs); } catch (e) { throw errOf(e); }
      },
      onSnapshot(next, fail) { const h = s => next(docSnap(id, s)); ref.on('value', h, e => fail && fail(errOf(e))); return () => ref.off('value', h); }
    };
  }
  function colRef(p, q) {
    q = q || {};
    const ref = rdb.ref(path(p));
    const query = () => { let r = ref; if (q.order) r = r.orderByChild('_t'); if (q.limit) r = q.desc ? r.limitToLast(q.limit) : r.limitToFirst(q.limit); return r; };
    const toSnap = s => { const docs = []; s.forEach(c => { const v = c.val(); if (v && v._e) docs.push({ id: c.key, exists: true, data: () => decode(v) }); }); if (q.desc) docs.reverse(); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false }, docChanges: () => [] }; };
    return {
      orderBy: (f, dir) => colRef(p, Object.assign({}, q, { order: f, desc: dir === 'desc' })),
      limit: n => colRef(p, Object.assign({}, q, { limit: n })),
      doc: id => docRef(p + '/' + id),
      get: () => query().once('value').then(toSnap).catch(e => { throw errOf(e); }),
      onSnapshot(next, fail) { const r = query(), h = s => next(toSnap(s)); r.on('value', h, e => fail && fail(errOf(e))); return () => r.off('value', h); }
    };
  }
  const DB = { doc: p => docRef(p), collection: p => colRef(p) };

  async function connect() {
    if (!window.firebase) throw new Error('The online library didn\'t load.');
    fb = firebase.apps.length ? firebase.app() : firebase.initializeApp(NET.cfg);
    auth = firebase.auth(fb); rdb = firebase.database(fb);
    base = 'rooms/' + NET.room;
    if (!auth.currentUser) await auth.signInAnonymously();
    await new Promise(r => { const u = auth.onAuthStateChanged(x => { if (x) { u(); r(); } }); });
    NS.uid = auth.currentUser.uid;
    const metaRef = rdb.ref(base + '/meta');
    let meta = (await metaRef.once('value')).val();
    if (!meta && NET.creating) {
      const key = NET.dmCode || rid(10);
      await rdb.ref(base + '/keys/' + key).set(true);
      meta = { owner: NS.uid, name: NET.name || 'Our table', created: Date.now() };
      await metaRef.set(meta);
      NET.dmCode = key; delete NET.creating; save(NET);
    }
    if (!meta) throw new Error('That game room doesn\'t exist (or the link is from another project).');
    NS.meta = meta; NS.owner = meta.owner === NS.uid; NS.status = 'online';
    rdb.ref('.info/connected').on('value', s => { NS.status = s.val() ? 'online' : 'reconnecting'; paint(); });
    metaRef.on('value', s => { const v = s.val(); if (v) { NS.meta = v; const was = NS.owner; NS.owner = v.owner === NS.uid; if (was !== NS.owner) location.reload(); } paint(); });
  }
  if (NET && NET.room && NET.cfg) ready = connect().catch(e => { NS.status = 'error'; NS.err = (e && e.message) || String(e); paint(); throw e; });

  /* ---------- Claude as GM through the DM's own API key ---------- */
  function sampler() {
    let key = ''; try { key = localStorage.getItem(AK) || ''; } catch (e) { key = ''; }
    if (!key) return null;
    return async function sample(prompt, opts) {
      opts = opts || {};
      let model = 'claude-sonnet-5-5'; try { model = localStorage.getItem(AM) || model; } catch (e) { /* default */ }
      if (opts.modelTier === 'quick') model = 'claude-haiku-5-5';
      const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: opts.signal, headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model, max_tokens: 1600, messages: [{ role: 'user', content: String(prompt) }] }) });
      if (!res.ok) { let msg = res.status + ''; try { const j = await res.json(); msg = (j.error && j.error.message) || msg; } catch (e) { /* plain */ } const x = new Error(msg); x.code = res.status === 401 ? 'not_granted' : 'error'; throw x; }
      const j = await res.json(); const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
      if (opts.onText) { try { opts.onText({ text }); } catch (e) { /* display only */ } }
      return { text };
    };
  }

  /* ---------- what the game sees: the same interface as on claude.ai ---------- */
  if (NET && NET.room) {
    window.claude = {
      async use(name) {
        try { await ready; } catch (e) { return null; }
        if (name === 'db') return DB;
        if (name === 'user') return { id: async () => NS.uid, isOwner: async () => NS.owner, can: async () => true };
        if (name === 'sample') return NS.owner ? sampler() : null;
        return null;
      }
    };
  }

  /* ---------- online panel: set up Firebase, create a room, invite players, API key ---------- */
  const RULES = JSON.stringify({ rules: { rooms: { $room: {
    d: { '.read': 'auth != null', '.write': 'auth != null' },
    priv: { $uid: { '.read': 'auth != null && auth.uid === $uid', '.write': 'auth != null && auth.uid === $uid' } },
    meta: { '.read': 'auth != null', '.write': "auth != null && newData.child('owner').val() === auth.uid && (!data.exists() || data.child('owner').val() === auth.uid || root.child('rooms').child($room).child('keys').child(newData.child('claim').val() + '').exists())" },
    keys: { $k: { '.read': false, '.write': "auth != null && !data.exists() && (!root.child('rooms').child($room).child('meta').exists() || root.child('rooms').child($room).child('meta/owner').val() === auth.uid)" } }
  } } } }, null, 2);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function parseCfg(txt) {
    const g = k => { const r = new RegExp('["\']?' + k + '["\']?\\s*:\\s*["\']([^"\']+)["\']').exec(txt); return r ? r[1] : ''; };
    const c = { apiKey: g('apiKey'), authDomain: g('authDomain'), databaseURL: g('databaseURL'), projectId: g('projectId'), appId: g('appId') };
    return c.apiKey && c.projectId ? c : null;
  }
  const invite = () => location.origin + location.pathname + '#join=' + b64e(JSON.stringify({ c: NET.cfg, r: NET.room, n: (NS.meta && NS.meta.name) || NET.name || '' }));
  let open = false, step = NET && NET.cfg && !NET.room ? 2 : 1, draftCfg = NET && NET.cfg && !NET.room ? NET.cfg : null, note = '';
  function ui() {
    if (!document.getElementById('netBtn')) {
      const top = document.querySelector('header') || document.body;
      const b = document.createElement('button'); b.id = 'netBtn'; b.type = 'button'; b.className = 'netbtn';
      b.addEventListener('click', () => { open = !open; paint(); });
      top.appendChild(b);
      const pnl = document.createElement('div'); pnl.id = 'netPanel'; pnl.className = 'modal'; pnl.hidden = true; pnl.setAttribute('role', 'dialog'); pnl.setAttribute('aria-label', 'Play online');
      pnl.addEventListener('click', onClick); document.body.appendChild(pnl);
      const st = document.createElement('style'); st.textContent = '.netbtn{margin-left:8px;min-height:36px;padding:4px 12px;border-radius:999px;border:1px solid var(--line,#33403b);background:var(--p2,#1c2421);color:var(--ink,#eee);font-size:14px;cursor:pointer}.netbtn .dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:#888}.netbtn .on{background:#5fbf6a}.netbtn .bad{background:#e0573f}.netbtn .wait{background:#e3b04b}#netPanel .sheet{max-width:640px}#netPanel textarea{width:100%;font-family:ui-monospace,monospace;font-size:12px}#netPanel ol{padding-left:20px}#netPanel li{margin:6px 0}#netPanel .lnk{word-break:break-all;font-size:13px;background:var(--p1,#141a18);padding:8px;border-radius:8px;border:1px solid var(--line,#33403b)}#netPanel pre{max-height:180px;overflow:auto;font-size:11px;background:var(--p1,#141a18);padding:8px;border-radius:8px}';
      document.head.appendChild(st);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { open = false; paint(); } });
    }
  }
  function body() {
    if (NET && NET.room) {
      const live = NS.status === 'online', host = NS.owner;
      let h = '<p>' + (NS.status === 'error' ? '<b style="color:#f3a08f">Couldn\'t connect:</b> ' + esc(NS.err) : 'Game room <b>' + esc((NS.meta && NS.meta.name) || NET.name || NET.room) + '</b> · ' + (live ? 'connected' : NS.status === 'reconnecting' ? 'reconnecting…' : 'connecting…') + (host ? ' · you are the Talebearer' : ' · you are a Trailblazer')) + '</p>';
      if (host || NS.status === 'error') h += '<h3>Invite your Trailblazers</h3><p class="small">Send this link. Trailblazers just open it: no account, no install.</p><div class="lnk" id="netInv">' + esc(invite()) + '</div><div class="row" style="margin-top:6px"><button class="btn sm pri" data-n="copyInv">Copy invite link</button></div>';
      if (host) {
        h += '<h3>Your Talebearer code</h3><p class="small">Keep this private. It lets you take the Talebearer seat on another computer or browser (open the invite link there, then enter the code).</p><div class="lnk">' + esc(NET.dmCode || '(made on another device)') + '</div>';
        let k = ''; try { k = localStorage.getItem(AK) || ''; } catch (e) { k = ''; }
        h += '<h3>Session summaries with Claude (optional)</h3><p class="small">Lets Claude write your end-of-session summary from the chat, and draw props from a description. Uses your own Anthropic API key, kept only in this browser; pay-as-you-go, about a cent or two per summary. Create a key at console.anthropic.com → API keys. Everything else works without it.</p>' +
          '<div class="row" style="flex-wrap:nowrap;gap:6px"><input type="password" id="netAk" placeholder="' + (k ? 'Key saved (' + esc(k.slice(0, 7)) + '…)' : 'sk-ant-…') + '" autocomplete="off"><button class="btn sm" data-n="saveAk">' + (k ? 'Replace' : 'Save key') + '</button>' + (k ? '<button class="btn sm" data-n="dropAk">Remove</button>' : '') + '</div>';
      } else if (NS.status !== 'error') h += '<h3>Are you the Talebearer?</h3><p class="small">Enter your Talebearer code to take the Talebearer seat on this device.</p><div class="row" style="flex-wrap:nowrap;gap:6px"><input type="text" id="netClaim" placeholder="Talebearer code"><button class="btn sm" data-n="claim">Become Talebearer</button></div>';
      h += '<h3>Leave</h3><div class="row"><button class="btn sm" data-n="leave">Leave this room (play solo on this device)</button></div>';
      return h;
    }
    if (step === 1) return '<p>Play with friends over the internet for free. You set this up once; after that you just send Trailblazers a link.</p>' +
      '<ol><li>Go to <b>console.firebase.google.com</b>, sign in with a Google account and click <b>Create a project</b> (any name; you can turn Google Analytics off).</li>' +
      '<li>In the left menu open <b>Databases &amp; Storage</b> (older screens: <b>Build</b>) → <b>Realtime Database</b> → <b>Create database</b>. Pick the location nearest you and <b>Start in locked mode</b>.</li>' +
      '<li>On the database\'s <b>Rules</b> tab, replace everything with the rules below and click <b>Publish</b>.</li>' +
      '<li>Open <b>Security</b> (older screens: <b>Build</b>) → <b>Authentication</b> → <b>Get started</b> → <b>Sign-in method</b> → <b>Anonymous</b> → turn it on → <b>Save</b>.</li>' +
      '<li>Click the gear ⚙ → <b>Project settings</b>. Under <b>Your apps</b> click the <b>&lt;/&gt;</b> (web) icon, give it any nickname and <b>Register app</b> (no hosting needed). Copy the <b>firebaseConfig</b> block it shows and paste it below.</li></ol>' +
      '<details><summary class="small">Database rules to paste in step 3</summary><pre id="netRules">' + esc(RULES) + '</pre><button class="btn sm" data-n="copyRules">Copy rules</button></details>' +
      '<label class="f" style="margin-top:10px">Your firebaseConfig<textarea id="netCfg" rows="8" placeholder="const firebaseConfig = { apiKey: &quot;…&quot;, authDomain: &quot;…&quot;, databaseURL: &quot;…&quot;, projectId: &quot;…&quot;, … };"></textarea></label>' +
      '<label class="f">Database URL (only if your config has no databaseURL line; it\'s shown at the top of the Realtime Database page)<input type="text" id="netUrl" placeholder="https://your-project-default-rtdb.firebaseio.com"></label>' +
      (note ? '<p class="small" style="color:#f3a08f">' + esc(note) + '</p>' : '') + '<div class="row"><button class="btn pri" data-n="saveCfg">Next</button></div>';
    return '<p>Firebase is set up. Now create the game room your Trailblazers will join.</p><label class="f">Room name<input type="text" id="netName" maxlength="40" placeholder="Tuesday Night"></label>' +
      '<p class="small muted">Everything currently on this device (solo play) stays here; the online room starts fresh. You can create a new campaign inside it from Home.</p>' +
      '<div class="row" style="gap:6px"><button class="btn pri" data-n="create">Create the game room</button><button class="btn" data-n="back">Back</button></div>';
  }
  function paint() {
    ui();
    const b = document.getElementById('netBtn');
    if (b) b.innerHTML = NET && NET.room ? '<span class="dot ' + (NS.status === 'online' ? 'on' : NS.status === 'error' ? 'bad' : 'wait') + '"></span>' + (NS.status === 'online' ? 'Online' : NS.status === 'error' ? 'Offline' : 'Connecting…') : '<span class="dot"></span>Play online';
    const p = document.getElementById('netPanel'); if (!p) return;
    p.hidden = !open;
    if (open) { const a = document.activeElement, keep = a && p.contains(a) && /INPUT|TEXTAREA/.test(a.tagName); if (!keep) p.innerHTML = '<div class="sheet"><header><h2>Play online</h2><button class="btn sm" data-n="close" aria-label="Close">✕</button></header><div style="padding:14px 18px">' + body() + '</div></div>'; }
  }
  async function onClick(e) {
    if (e.target === e.currentTarget) { open = false; paint(); return; }
    const t = e.target.closest('[data-n]'); if (!t) return; const n = t.dataset.n;
    const v = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    if (n === 'close') { open = false; paint(); }
    if (n === 'copyInv') { try { await navigator.clipboard.writeText(invite()); t.textContent = 'Copied!'; } catch (x) { t.textContent = 'Select the link and copy it'; } }
    if (n === 'copyRules') { try { await navigator.clipboard.writeText(RULES); t.textContent = 'Copied!'; } catch (x) { /* manual */ } }
    if (n === 'saveCfg') { const c = parseCfg(v('netCfg')); if (!c) { note = 'That doesn\'t look like a firebaseConfig block. Copy the whole thing, from { to }.'; paint(); return; } if (!c.databaseURL) c.databaseURL = v('netUrl'); if (!/^https:\/\/.+(firebaseio\.com|firebasedatabase\.app)/.test(c.databaseURL || '')) { note = 'Add your Realtime Database URL (it ends in firebaseio.com or firebasedatabase.app).'; paint(); return; } note = ''; draftCfg = c; save({ cfg: c }); step = 2; paint(); }
    if (n === 'back') { step = 1; paint(); }
    if (n === 'create') { const c = draftCfg || (load() || {}).cfg; if (!c) { step = 1; paint(); return; } save({ cfg: c, room: rid(14), name: v('netName') || 'Our table', creating: true }); location.reload(); }
    if (n === 'leave') { if (!confirm('Leave this game room on this device? The room itself stays online, and the invite link still works.')) return; const c = NET.cfg; save({ cfg: c }); location.reload(); }
    if (n === 'saveAk') { const k = v('netAk'); if (!/^sk-ant-/.test(k)) { alert('That doesn\'t look like an Anthropic API key (they start with sk-ant-).'); return; } try { localStorage.setItem(AK, k); } catch (x) { /* private */ } if (window.TTG && window.TTG.SC) { window.TTG.SC.sample = sampler(); window.TTG.render(); } paint(); }
    if (n === 'dropAk') { try { localStorage.removeItem(AK); } catch (x) { /* private */ } if (window.TTG && window.TTG.SC) { window.TTG.SC.sample = null; window.TTG.render(); } paint(); }
    if (n === 'claim') { const code = v('netClaim'); if (!code) return; try { const metaRef = rdb.ref(base + '/meta'); const cur = (await metaRef.once('value')).val() || {}; await metaRef.set(Object.assign({}, cur, { owner: NS.uid, claim: code })); await metaRef.set(Object.assign({}, cur, { owner: NS.uid })); NET.dmCode = code; save(NET); location.reload(); } catch (x) { alert('That code didn\'t work.'); } }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
})();
