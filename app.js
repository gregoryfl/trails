/* Trails & Tales: table UI, live sync, character creator. */
{
const S = window.SRD, R = window.R;
const $ = s => document.querySelector(s);
// classless games have no class saving throws: every save shows as one of the three save skills (Reflex, Resilience, Resolve)
let CLON = false;
const CL_SAY_TEST = /Death Ray|Wands|Paralysis|Petrif|Breath|Spells|Poison save|Magic Items save|Toughness save|Willpower save|Might save|Mettle save|Mental save|Save as /;
function clSay(x) {
  return x.replace(/(?:a )?(?:saving throws?|saves?)\s+(?:vs\.?|versus|against)\s+Death Ray(?: or Poison)?\s*\((?:\+DEX|DEX bonus added)\)/gi, 'a Reflex save').replace(/(?:saving throws?|saves?)\s+(?:vs\.?|versus|against)\s+(Death Ray(?: or Poison)?|Poison|Magic Wands|Wands|Paralysis(?: or Petrif(?:y|ication))?|Petrif(?:y|ication)|Dragon Breath|Breath Weapons?|Spells)/gi, (m, k) => {
      const n = k.toLowerCase(); return /death/.test(n) ? 'a Resilience save (Reflex if dodging)' : /poison|paraly|petrif/.test(n) ? 'a Resilience save' : /breath|wand/.test(n) ? 'a Reflex save' : 'a Resolve save'; })
    .replace(/Reflexes & Poison save \((?:\+DEX|DEX bonus added|better of STR or DEX bonus)\)|Toughness save \+DEX/g, 'Reflex save').replace(/Reflexes & Poison save/g, 'Resilience save')
    .replace(/Blasts & Breath save|Magic Items save|Might save/g, 'Reflex save').replace(/Toughness save|Mettle save/g, 'Resilience save').replace(/Willpower save|Mental save/g, 'Resolve save')
    .replace(/Save as (?:Fighter|Magic-User|Cleric|Thief)(?::)? ?\d+|Save as Normal Man/g, 'Saves at its attack bonus')
    .replace(/\bDeath Ray(?: or Poison)?\b/g, 'Resilience').replace(/\bDragon Breath\b/g, 'Reflex').replace(/\bMagic Wands\b/g, 'Reflex').replace(/\bParalysis or Petrify\b/g, 'Resilience');
}
const esc = v => { let s = String(v == null ? '' : v); if (CLON && CL_SAY_TEST.test(s)) s = clSay(s); return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); };
const clone = R.clone;
// on/off switch: same look everywhere a setting is turned on or off
const sw = (on, act, label, extra) => '<button type="button" class="sw" role="switch" aria-checked="' + !!on + '" data-a="' + act + '"' + (extra ? ' ' + extra : '') + '><span class="swt"><span class="swk"></span></span><span class="swl">' + label + '</span><span class="sws">' + (on ? 'On' : 'Off') + '</span></button>';
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ================= maps ================= */
const MAPS = {
  crypt: { n: 'Sunken crypt', theme: 'stone', rows: [
    '############################',
    '#......#..........#........#',
    '#......#..........#........#',
    '#......#....::....#........#',
    '#..........::::...#........#',
    '#......#....::....##..######',
    '#......#..........#........#',
    '####.###..........#........#',
    '#.........#....#...........#',
    '#.........#....#...........#',
    '#..~~.....######..:::.....##',
    '#..~~~.................:...#',
    '#...~~......#..#...........#',
    '#######.####....#####.######',
    '#..........#.......#.......#',
    '#..........:.......#.......#',
    '#..........#...............#',
    '############################'] },
  crossroads: { n: 'Ruined crossroads', theme: 'grass', rows: [
    '............................',
    '..##.##..........~~~........',
    '..#...#.........~~~~~.......',
    '..#.............~~~~........',
    '..#####....:.....~~.....::..',
    '..........::.........:::....',
    '............................',
    '.....::.......##.##.........',
    '..............#...#.........',
    '.........:....#...#....##...',
    '...#..........##.##....#....',
    '...#...................#....',
    '...###.........::...........',
    '..............::::......:...',
    '.......~~~.....::......:::..',
    '......~~~~~.................',
    '.......~~~..........#.#.#...',
    '............................'] },
  hall: { n: 'Empty hall', theme: 'stone', w: 24, h: 16, border: true },
  field: { n: 'Open field', theme: 'grass', w: 26, h: 18 }
};
function makeMap(key) {
  const m = MAPS[key];
  if (m.rows) return { w: m.rows[0].length, h: m.rows.length, cells: m.rows.map(r => r.padEnd(m.rows[0].length, '.').slice(0, m.rows[0].length)).join(''), theme: m.theme, name: m.n };
  let cells = '';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) cells += m.border && (x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1) ? '#' : '.';
  return { w: m.w, h: m.h, cells, theme: m.theme, name: m.n };
}
const newTable = () => ({ map: makeMap('crypt'), combat: { on: false, order: [], idx: 0, round: 1 } });

/* ================= store & sync ================= */
const ST = { live: false, db: null, user: null, uid: 'local', owner: true, readOnly: false, tokens: {}, table: null, log: [], secret: [], loaded: false, stale: false, creating: false, logAdds: 0 };
const Q = {};
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function deepMerge(a, b) { Object.keys(b).forEach(k => { if (isObj(b[k]) && isObj(a[k])) deepMerge(a[k], b[k]); else a[k] = b[k] === undefined ? null : clone(b[k]); }); return a; }
function applyLocal(path, kind, data) {
  const [col, id] = path.split('/');
  if (col === 'tokens') {
    if (kind === 'delete') delete ST.tokens[id];
    else if (kind === 'set') ST.tokens[id] = Object.assign(clone(data), { id });
    else if (ST.tokens[id]) deepMerge(ST.tokens[id], data);
  } else if (col === 'table') {
    if (kind === 'set') ST.table = clone(data); else if (ST.table) deepMerge(ST.table, data);
  }
}
function write(path, kind, data) {
  if (ST.readOnly) { toast('You can watch this table, but your access doesn\'t allow changes.'); return; }
  ST.syncSeq = (ST.syncSeq || 0) + 1; applyLocal(path, kind, data);
  if (!ST.live) { saveLocal(); render(); return; }
  const q = Q[path] || (Q[path] = { busy: false, next: null, ov: null });
  // pending job
  if (!q.next || kind === 'set' || kind === 'delete') q.next = { kind, data: kind === 'delete' ? null : clone(data) };
  else if (q.next.kind === 'delete') { /* deletion wins */ }
  else deepMerge(q.next.data, data);
  // overlay for snapshots that predate this write
  if (kind === 'set' || kind === 'delete') q.ov = { kind, data: kind === 'delete' ? null : clone(data) };
  else if (q.ov && q.ov.kind === 'delete') { /* keep */ }
  else if (q.ov) deepMerge(q.ov.data, data);
  else q.ov = { kind: 'update', data: clone(data) };
  pump(path);
  render();
}
async function pump(path) {
  const q = Q[path]; if (q.busy || !q.next) return;
  const job = q.next; q.next = null; q.busy = true;
  const ref = ST.db.doc(path);
  const run = () => job.kind === 'delete' ? ref.delete() : job.kind === 'set' ? ref.set(job.data) : ref.update(job.data);
  try { await run(); }
  catch (e) {
    const code = e && e.code;
    if (code === 'unavailable') { await new Promise(r => setTimeout(r, 400 + Math.random() * 600)); try { await run(); } catch (e2) { toast('Couldn\'t save a change. Check your connection.'); } }
    else if (code === 'invalid_argument' && job.kind === 'update') { /* doc vanished; ignore */ }
    else if (code === 'invalid_argument') { ST.readOnly = true; renderBanner(); }
    else if (code === 'quota_exceeded') toast('The table is full. Clear the log or remove tokens.');
    else toast('A change didn\'t save (' + (code || 'error') + ').');
  }
  q.busy = false;
  if (q.next) pump(path); else q.ov = null;
}
function overlay(path, data) {
  const q = Q[path]; if (!q || !q.ov) return data;
  if (q.ov.kind === 'delete') return null;
  if (q.ov.kind === 'set') return clone(q.ov.data);
  return data ? deepMerge(data, q.ov.data) : null;
}
// what the party could actually see: monsters out of sight are named only in the DM's chat
function partySees(t) {
  if (!t) return false; if (t.kind === 'pc' || t.side === 'party') return true; if (t.hidden) return false;
  try { if (manHidTok(t)) return false; if (!fogOn()) return true; const m = ST.table.map, vis = visGrid(); return R.cells(t).some(([x, y]) => vis[y * m.w + x]); } catch (err) { return true; }
}
const escRx = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function secretNames() {
  if (!ST.table || !ST.table.map || modeOver()) return [];
  const all = toks(), seen = all.filter(partySees).map(t => t.name.toLowerCase());
  return [...new Set(all.filter(t => !partySees(t)).map(t => t.name))].filter(n => n && !seen.some(v => v === n.toLowerCase() || v.includes(n.toLowerCase())));
}
function addLog(e) {
  e = Object.assign({ t: Date.now(), by: ST.uid || '' }, e);
  if (!e.secret && !e.dm && !e.pl && (e.k === 'sys' || e.k === 'roll')) {
    const sec = secretNames();
    if (sec.length) {
      const rx = new RegExp('\\b(' + sec.map(escRx).join('|') + ')\\b'), rxg = new RegExp(rx.source, 'g');
      const head = e.head || '', lines = e.lines || [];
      if (rx.test(head) || lines.some(l => rx.test(l))) {
        const party = toks().filter(t => t.kind === 'pc' || t.side === 'party');
        const touchesParty = e.heard || (e.fx && party.some(p => p.id === e.fx.t)) || party.some(p => new RegExp('\\b' + escRx(p.name) + '\\b').test(head));
        let copy = null;
        if (touchesParty) copy = Object.assign({}, e, { head: head.replace(rxg, 'Something unseen'), lines: lines.map(l => l.replace(rxg, 'something unseen')), pl: true });
        else if (!rx.test(head)) copy = Object.assign({}, e, { lines: lines.filter(l => !rx.test(l)), pl: true });
        if (copy) { delete copy.nar; delete copy.fx; delete copy.tok; }
        addLog(Object.assign({}, e, { dm: true }));
        if (copy) addLog(copy);
        return;
      }
    }
  }
  if (e.secret) { e.id = 's' + R.uid(); ST.secret.push(e); renderLog(); return; }
  if (ST.readOnly) return;
  const id = R.uid(); e.id = id;
  ST.log.push(e); if (ST.log.length > 200) ST.log.shift();
  if (ST.live) {
    const body = Object.assign({}, e); delete body.id;
    ST.db.doc('log/' + id).set(body).catch(err => { if (err && err.code === 'invalid_argument') { ST.readOnly = true; renderBanner(); } });
    if (ST.owner && ++ST.logAdds % 60 === 0) pruneLog();
  } else saveLocal();
  renderLog(); renderBubbles();
}
async function pruneLog() {
  if (!ST.live || !ST.owner) return;
  try {
    const snap = await ST.db.collection('log').orderBy('t', 'desc').limit(1000).get();
    const old = snap.docs.slice(150);
    for (const d of old) { await ST.db.doc('log/' + d.id).delete(); }
  } catch (e) { /* best effort */ }
}
let saveT = null;
function saveLocal() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem('ttg-local', JSON.stringify({ tokens: ST.tokens, table: ST.table, log: ST.log.slice(-120) })); } catch (e) { /* storage unavailable */ } }, 300);
}
function loadLocal() {
  try { const d = JSON.parse(localStorage.getItem('ttg-local') || 'null'); if (d && d.table) { ST.tokens = d.tokens || {}; ST.table = d.table; ST.log = d.log || []; return; } } catch (e) { /* ignore */ }
  ST.table = newTable();
}

/* ================= roles & helpers ================= */
const UI = { sel: null, tab: '', mode: null, tgt: null, hover: null, cs: 0, zoom: 1, adv: 'auto', riders: {}, paint: '#', place: null, dmView: true, cc: null, ccStep: 0, confirm: null, spellCfg: null, lohAmt: 5, fitted: false };
const isDM = () => ST.owner && UI.dmView;
// allToks includes characters who haven't been placed on the map yet (t.off); toks is what's on the map
const allToks = () => Object.values(ST.tokens).filter(t => t.kind !== 'prop' && t.kind !== 'handout' && t.kind !== 'shape');
const toks = () => allToks().filter(t => !t.off);
const tok = id => ST.tokens[id];
/* ---------- fog of war: shared party line of sight ---------- */
const fogCfg = () => (ST.table && ST.table.fog) || {};
const fogOn = () => !!fogCfg().on;
let visCache = { key: '', vis: null };
function losClear(m, ax, ay, tx, ty) {
  const bx = tx + 0.5, by = ty + 0.5, dx = bx - ax, dy = by - ay;
  if (m.segs && R.segHit(m, ax, ay, bx, by)) return false;
  const n = Math.ceil(Math.hypot(dx, dy) * 4);
  for (let i = 1; i < n; i++) {
    const x = Math.floor(ax + dx * i / n), y = Math.floor(ay + dy * i / n);
    if (x === tx && y === ty) return true;
    if (R.opaque(m, x, y)) return false;
  }
  return true;
}
const LIGHT_FT = { '5e': { Torch: 40, Lantern: 60, Candle: 10 }, bf: { Torch: 30, Lantern: 30, Candle: 5 }, cairn: { Torch: 30, Lantern: 40, Candle: 10 } };
function lightFt() { const L = clk().light; if (!L || !(L.left > 0)) return 0; const t = LIGHT_FT[sysC() ? 'cairn' : sysB() ? 'bf' : '5e']; return t[L.n] || 30; }
function sightOf(v, f) {
  let rng = +f.range || 0;
  if (rng === -1) rng = lightFt() || 5; // follows the party's light; in the dark, only arm's reach
  if (!rng) return 0;
  const dv = Math.max(+v.dv || 0, R.has(v, 'Darkvision') ? 60 : 0, v.kind === 'pc' && S.SPECIES[v.species] ? (S.SPECIES[v.species].dv || 0) : 0);
  return f.dv === false ? rng : Math.max(rng, dv);
}
// squares lit by the map's own lights (torches, braziers from a Universal VTT map)
const LIT = { key: '', g: null };
function litGrid(m) {
  const pl = props().filter(p => p.light > 0 && !p.off).map(p => ({ x: p.x + (p.w || 1) / 2, y: p.y + (p.h || 1) / 2, r: p.light }));
  const all = (m.lights || []).concat(pl);
  if (!all.length) return null;
  const key = m.w + 'x' + m.h + JSON.stringify(m.dopen || {}) + JSON.stringify(all) + (m.segs || []).length + m.cells;
  if (LIT.key === key) return LIT.g;
  const g = new Uint8Array(m.w * m.h);
  all.forEach(L => { if (L.off) return; const r = L.r || 4; for (let y = Math.max(0, Math.floor(L.y - r)); y < Math.min(m.h, Math.ceil(L.y + r)); y++) for (let x = Math.max(0, Math.floor(L.x - r)); x < Math.min(m.w, Math.ceil(L.x + r)); x++) { if (Math.hypot(x + .5 - L.x, y + .5 - L.y) > r) continue; if (losClear(m, L.x, L.y, x, y)) g[y * m.w + x] = 1; } });
  LIT.key = key; LIT.g = g; return g;
}
function visGrid() {
  const m = ST.table.map, f = fogCfg();
  const party = toks().filter(t => t.side === 'party' && !t.dead);
  const awake = party.filter(t => isC(t) ? !CR.down(t) : (t.hp > 0 && !R.has(t, 'Unconscious')));
  // if the whole party is down, keep showing what they last could see instead of a black screen
  const viewers = awake.length ? awake : party;
  const key = m.w + 'x' + m.h + m.cells + JSON.stringify(m.dopen || {}) + '|' + (m.lights ? m.lights.length : 0) + props().filter(p => p.light > 0).map(p => p.x + ',' + p.y + (p.off ? 'x' : '')).join(';') + '|' + (f.range || 0) + (+f.range === -1 ? '~' + lightFt() : '') + (f.dv !== false) + '|' + (awake.length ? 'a' : 'd') + party.map(t => t.id + t.x + ',' + t.y).join(';') + '|' + viewers.map(t => t.id + ':' + t.x + ',' + t.y + ',' + (t.sz || 1)).join(';');
  if (key === visCache.key) return visCache.vis;
  const vis = new Uint8Array(m.w * m.h), lamp = litGrid(m);
  viewers.forEach(v => {
    const rng = sightOf(v, f), sz = v.sz || 1, cx = v.x + sz / 2, cy = v.y + sz / 2;
    R.cells(v).forEach(([x, y]) => { vis[y * m.w + x] = 1; });
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x; if (vis[i]) continue;
      if (rng && R.gap(v, { x, y, sz: 1 }) * 5 > rng && !(lamp && lamp[i])) continue;
      if (losClear(m, cx, cy, x, y)) vis[i] = 1;
    }
  });
  party.forEach(v => R.cells(v).forEach(([x, y]) => { vis[y * m.w + x] = 1; }));
  // walls: you see a wall when you can see the floor right in front of it. A straight line to each wall square
  // grazes its neighbors along the same wall, so without this, walls you're looking right at stayed dark.
  const lit = vis.slice();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x; if (vis[i] || !R.opaque(m, x, y)) continue;
    for (let dy = -1; dy <= 1 && !vis[i]; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy; if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      if (lit[ny * m.w + nx] && !R.opaque(m, nx, ny)) { vis[i] = 1; break; }
    }
  }
  visCache = { key, vis };
  noteExplored(vis);
  return vis;
}
// explored cells: server bitmap OR'd with what this client has seen
function seenStr() { const m = ST.table.map, s = fogCfg().seen || ''; return s.length === m.w * m.h ? s : '0'.repeat(m.w * m.h); }
let seenLocal = null, seenT = null, seenEp = null;
function noteExplored(vis) {
  if (!fogOn()) return;
  if (fogCfg().ep !== seenEp) { seenEp = fogCfg().ep; seenLocal = null; }
  const base = seenStr(); let out = seenLocal && seenLocal.length === base.length ? seenLocal.split('') : base.split(''), grew = false;
  for (let i = 0; i < vis.length; i++) if (vis[i] && out[i] !== '1') { out[i] = '1'; grew = true; }
  for (let i = 0; i < base.length; i++) if (base[i] === '1') out[i] = '1';
  seenLocal = out.join('');
  if (grew && !ST.readOnly) { clearTimeout(seenT); seenT = setTimeout(() => { if (seenLocal && seenLocal !== seenStr()) write('table/main', 'update', { fog: { seen: seenLocal } }); }, 900); }
}
function explored(i) { if (fogCfg().mem === false && !isDM()) return false; const s = seenLocal && seenLocal.length === ST.table.map.w * ST.table.map.h ? seenLocal : seenStr(); return s[i] === '1'; }
// can the players see this token?
function seenTok(t) {
  if (t.side === 'party' || canCtl(t)) return true;
  if (manHidTok(t)) return false;
  if (!fogOn()) return true;
  const m = ST.table.map, vis = visGrid();
  return R.cells(t).some(([x, y]) => vis[y * m.w + x]);
}
const playerEyes = () => !isDM();
// hidden monsters vanish for players; hidden party members stay on everyone's map, greyed out
const hidOk = t => !t.hidden || t.kind === 'pc' || t.side === 'party' || canCtl(t);
const canSee = t => isDM() || (hidOk(t) && seenTok(t));
const visible = () => toks().filter(canSee);
// players only know a monster's name once they've identified that kind of creature (the DM marks it known)
const knownKind = t => !t || t.kind === 'pc' || t.side === 'party' || t.kind === 'prop' || !!((ST.table && ST.table.known) || {})[t.mk || t.name];
function unkName(t) { const sz = t.sz || 1, gen = sz >= 3 ? 'Huge unknown creature' : sz === 2 ? 'Large unknown creature' : 'Unknown creature', base = t.baseName || (typeof baseLabel === 'function' ? baseLabel(t.name) : t.name);
  if (base && t.name !== base && t.name.includes(base)) return t.name.replace(base, 'creature'); return gen; } // "Yawning Goblin" → "Yawning creature"
const shownName = t => canSee(t) ? (isDM() || knownKind(t) ? t.name : unkName(t)) : 'Something unseen';
// chat lines written with real names are re-labelled for players who don't know the creature yet
function hideNames(x) {
  if (x == null || isDM() || !ST.tokens) return x; let s2 = String(x); const unk = allToks().filter(t => t.kind !== 'pc' && t.side !== 'party' && !knownKind(t));
  unk.slice().sort((a, b) => (b.name || '').length - (a.name || '').length).forEach(t => { if (t.name) s2 = s2.split(t.name).join(unkName(t)); });
  const bases = [...new Set(unk.map(t => t.baseName || t.name).filter(b => b && b.length > 2))];
  bases.forEach(b => { const e = b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); s2 = s2.replace(new RegExp('\\b' + e + '(e?s)?\\b', 'gi'), (m, pl) => pl ? 'creatures' : 'creature'); });
  return s2;
}
// what a creature looks like, for players who don't know what it is: the DM's own words, or the opening of the book's description with the name taken out
function monLook(t) {
  const own = ((ST.table && ST.table.looks) || {})[t.mk || t.name]; if (own) return own;
  const m = t.mi != null && window.BFD && BFD.monsters[t.mi]; if (!m || !m.desc) return 'You can\'t make out much about it.';
  const names = m.n.split(/[,()]/).map(x => x.trim()).filter(x => x.length > 2), sents = m.desc.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).slice(0, 8);
  const looks = /\b(tall|feet|foot|inches|skin|eyes|colou?r|resembl|appear|look|body|bodies|wings?|legs?|fur|scales?|teeth|claws?|tail|long|small|large|huge|short|beak|face|hair|horns?|shell|weigh)/i, mech = /\b(damage|Magic-User|Cleric|Darkvision|saving throw|hit dice|attack|treasure|XP|level|spell)\b/i;
  // only what the eye can see: no powers, habits or lore the party couldn't know just by looking
  const power = /\b(petrif\w*|gaze|poison\w*|venom\w*|breath\w*|paraly\w*|drain\w*|regenerat\w*|immun\w*|resist\w*|spells?|magic\w*|charm\w*|curse\w*|disease\w*|invisib\w*|telepath\w*|psionic\w*|energy|level|sonar|surprise\w*|lairs?|treasure|feeds?|feeding|hunts?|hunting|eats?|prey|diet|carnivor\w*|habitat\w*|found in|relatives?|variet\w*|species|lives?|living in|dwell\w*|nocturnal|summon\w*|swallow\w*|engulf\w*|dissolv\w*|acid\w*|fire|cold|lightning|said|says|rumou?red|believe\w*|legend\w*|created by|evil|good|wicked|cunning|vicious|aggressive|cowardly|intelligen\w*|language\w*|speak\w*|worship\w*|tribe\w*|clan\w*|packs?|herds?|mate\w*|offspring|young|eggs?)\b/i;
  const scrub = x => x.replace(/,?\s+(that|which|who|whose)\s+[^,.;]*?\b(petrif|gaze|poison|venom|breath|paraly|drain|spell|magic|charm|curse|invisib|feed|hunt|eat|prey|live|dwell|say|plane)[^,.;]*/gi, '').replace(/\s{2,}/g, ' ').trim();
  let pick = sents.map(scrub).filter(x => x.length > 12 && looks.test(x) && !mech.test(x) && !power.test(x)).slice(0, 2);
  if (!pick.length) { const first = scrub(sents[0] || ''); pick = [power.test(first) || mech.test(first) ? 'You can\'t tell much more than its size and shape from here.' : first]; }
  let out = pick.join(' ').replace(/\s+([.,])/g, '$1');
  names.forEach(n => { const e = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); out = out.replace(new RegExp('^(A|An|The)\\s+' + e + '\\b', 'i'), 'This creature').replace(new RegExp('^' + e + '(e?s)\\b', 'i'), 'These creatures').replace(new RegExp('\\b' + e + '(e?s)\\b', 'gi'), 'creatures').replace(new RegExp('\\b' + e + '\\b', 'gi'), 'creature'); });
  out = out.replace(/\b(Wolves|wolves)\b/g, 'creatures');
  return out.length > 300 ? out.slice(0, 297).replace(/\s\S*$/, '') + '…' : out;
}
const canCtl = t => !!t && (isDM() || (t.owner && t.owner === ST.uid));
const cb = () => (ST.table && ST.table.combat) || { on: false, order: [], idx: 0, round: 1 };
const curId = () => { const c = cb(); return c.on && c.order[c.idx] ? c.order[c.idx].id : null; };
const myPCs = () => allToks().filter(t => t.kind === 'pc' && t.owner === ST.uid);
const sideCol = s => s === 'party' ? '#3fb5a3' : s === 'enemy' ? '#e0573f' : '#a48be8';
function diff(a, b) { const p = {}; Object.keys(b).forEach(k => { if (k === 'id') return; if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) p[k] = b[k] === undefined ? null : b[k]; }); return p; }
function saveTok(before, after) { const p = diff(before, after); if (Object.keys(p).length) write('tokens/' + after.id, 'update', p); }
function putTok(t) { const body = clone(t); delete body.id; write('tokens/' + t.id, 'set', body); }
let toastT = null;
// a small rounded note beside a sheet box, kept inside the panel
function slotTipShow(el, tap) { let tip = $('#slotTip'); if (!el || !el.dataset.tip) return slotTipHide();
  const key = el.dataset.v || el.dataset.tip; if (tap && tip && !tip.hidden && tip.dataset.for === key && tip.dataset.tap) return slotTipHide();
  if (!tap && tip && !tip.hidden && tip.dataset.tap) return;
  if (!tip) { tip = document.createElement('div'); tip.id = 'slotTip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  const txt = el.dataset.tip, k = txt.indexOf(':'); tip.innerHTML = k > 0 ? '<b>' + esc(txt.slice(0, k)) + '</b>' + esc(txt.slice(k + 1).trim()) : esc(txt);
  tip.dataset.for = key; tip.dataset.tap = tap ? '1' : ''; tip.hidden = false; const box = (el.closest('#drawer') || document.body).getBoundingClientRect(), r = el.getBoundingClientRect(), w = Math.min(240, box.width - 16);
  tip.style.maxWidth = w + 'px'; const tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = r.left + r.width / 2 - tw / 2; x = Math.max(box.left + 8, Math.min(x, box.right - 8 - tw));
  const top = Math.max(box.top, 0), bot = Math.min(box.bottom, innerHeight); let y = r.top - th - 8; if (y < top + 8) y = r.bottom + 8; if (y + th > bot - 8) y = Math.max(top + 8, bot - 8 - th);
  tip.style.left = x + 'px'; tip.style.top = y + 'px'; }
function slotTipHide() { const tip = $('#slotTip'); if (tip) tip.hidden = true; }
document.addEventListener('pointerover', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el && e.pointerType === 'mouse') slotTipShow(el); });
document.addEventListener('pointerout', e => { const el = e.target.closest && e.target.closest('[data-tip]'); const tip = $('#slotTip'); if (el && e.pointerType === 'mouse' && !el.contains(e.relatedTarget) && tip && !tip.dataset.tap) slotTipHide(); });
document.addEventListener('scroll', slotTipHide, true);
document.addEventListener('pointerdown', e => { if (!(e.target.closest && e.target.closest('[data-tip]'))) slotTipHide(); }, true);
function toast(m) { const el = $('#toast'); el.textContent = m; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3600); }

/* ================= turn economy ================= */
const inCombat = () => cb().on;
function isTurnOf(t) { return inCombat() && curId() === t.id; }
// returns error string or null; mutates t.ts
function spend(t, time, o) {
  o = o || {};
  if (!inCombat()) return null;
  const ts = t.ts || (t.ts = R.freshTs());
  if (time === 'free') return null;
  if (!isTurnOf(t) && time !== 'reaction') return 'It isn\'t ' + t.name + '\'s turn. Only reactions are allowed.';
  if (time === 'reaction') { if (ts.rea < 1) return 'Reaction already used.'; ts.rea--; return null; }
  if (time === 'bonus') { if (ts.bon < 1) return 'Bonus Action already used.'; ts.bon--; return null; }
  if (time === 'action') { if (ts.act < 1) return 'No Action left.'; ts.act--; ts.atk = 0; return null; }
  if (time === 'attack') {
    if (ts.atk > 0) { ts.atk--; return null; }
    if (ts.act < 1) return 'No Action left.';
    ts.act--; ts.atk = R.attacksPer(t) - 1; return null;
  }
  return null;
}
const econ = t => {
  const ts = t.ts || R.freshTs();
  const budget = R.speedNow(t) * (1 + (ts.dash || 0));
  return { ts, moveLeft: Math.max(0, budget - (ts.mv || 0)), budget };
};

/* ================= actions on the table ================= */
function logRoll(head, lines, cls, tokId, nar, fx) { const e = { k: 'roll', head, lines, cls, tok: tokId || null }; if (nar) { e.nar = nar; if (nar.story) e.story = nar.story; } if (fx) e.fx = fx; addLog(e); }
function afterConc(casterId, spellKey) {
  if (!spellKey) return;
  R.cleanConc(toks(), casterId, spellKey).forEach(n => saveTok(tok(n.id), n));
}
function commitPair(beforeA, a, beforeT, t) {
  if (t && a && t.id === a.id) { saveTok(beforeA, t); return; }
  if (a) saveTok(beforeA, a);
  if (t) saveTok(beforeT, t);
}

function doAttack(attId, atk, tgtId) {
  if (pausedBlock()) return;
  if (isC(tok(attId))) return doAttackC(attId, atk, tgtId);
  if (isB(tok(attId))) return doAttackB(attId, atk, tgtId);
  const A0 = tok(attId), T0 = tok(tgtId); if (!A0 || !T0) return;
  if (A0.id === T0.id) return toast('Pick another target.');
  if (T0.dead) return toast(T0.name + ' is already down.');
  const d = R.dist(A0, T0);
  if (!R.inRange(atk, d)) return toast(atk.n + ' reaches ' + (atk.long || atk.range) + ' ft. Target is ' + d + ' ft away.');
  const a = clone(A0);
  let err = null;
  const offTurn = inCombat() && !isTurnOf(a);
  if (offTurn) err = spend(a, 'reaction');
  else if (atk.unarmed && a.ts && a.ts.bat > 0) a.ts.bat--;
  else err = spend(a, atk.time || 'attack');
  if (err) return toast(err);
  const ts = a.ts || R.freshTs();
  // riders
  const riders = [];
  if (UI.riders.smite && !atk.isSpell && !atk.ranged) {
    const opts = R.slotOptions(a, S.SPELLS.divine_smite);
    if (opts.length && (!inCombat() || ts.bon > 0)) {
      const L = opts.includes('free') ? 'free' : opts[0];
      const lvl = L === 'free' || L === 'mi' ? 1 : L;
      riders.push({ k: 'smite', n: 'Divine Smite', dice: (1 + lvl) + 'd8', type: 'radiant', L });
    }
  }
  R.riders(a).forEach(rd => { if (UI.riders[rd.k] && !atk.isSpell) riders.push(rd); });
  const savage = (a.feats || []).includes('savage') && !atk.isSpell && !atk.unarmed && (!inCombat() || !ts.sav);
  const res = R.attack(a, atk, T0, { all: toks(), mode: UI.adv === 'auto' ? null : UI.adv, riders, sneakAvail: !inCombat() || !ts.sa, savage });
  const na = res.att, nt = res.tgt;
  if (res.used.sneak) na.ts.sa = 1;
  if (res.used.savage) na.ts.sav = 1;
  res.used.riders.forEach(k => {
    const rd = riders.find(r => r.k === k);
    if (k === 'smite') { R.spendSlot(na, rd.L); if (inCombat()) na.ts.bon = Math.max(0, na.ts.bon - 1); UI.riders.smite = false; }
    else if (rd && rd.res) { na.res[rd.res][1]++; UI.riders[k] = false; }
  });
  commitPair(A0, na, T0, nt);
  logRoll(res.head, res.lines, res.crit ? 'crit' : res.hit ? 'hit' : 'miss', attId, { a: A0.name, w: atk.n, ty: atk.type, t: T0.name, o: !res.hit ? 'miss' : (nt.dead || nt.hp <= 0) ? 'kill' : res.crit ? 'crit' : 'hit', ranged: !!atk.ranged });
  if (res.concLost) afterConc(nt.id, res.concLost);
  return res;
}

function spellTargetsNeed(act) {
  if (act.kind === 'atk' || act.kind === 'auto') return 'token';
  if (act.kind === 'save') return act.aoe ? (act.aoe.s === 'aura' ? 'none' : 'cell') : 'token';
  if (act.kind === 'heal') return act.self ? 'none' : (act.targets > 1 ? 'tokens' : 'token');
  if (act.kind === 'buff') return act.self ? 'none' : (act.targets > 1 ? 'tokens' : 'token');
  if (['mark', 'cleanse', 'pool'].includes(act.kind)) return 'token';
  if (act.kind === 'teleport') return 'cell';
  return 'none';
}
// Begin using a spell/feature: checks, then targeting or immediate resolution.
function beginAct(casterId, act, L, opts) {
  opts = opts || {};
  const c = tok(casterId); if (!c) return;
  if (act.kind === 'smite') return toast('Tick "Divine Smite on hit" above your weapons, then attack.');
  const need = spellTargetsNeed(act);
  const count = act.src === 'spell' ? R.spellPower(c, act, L || act.lvl).count : (act.darts || 1);
  UI.spellCfg = null;
  if (need === 'none') return resolveAct(casterId, act, L, [], null, opts);
  UI.mode = 'target';
  UI.tgt = { casterId, act, L, need, picked: [], remaining: (act.kind === 'atk' || act.kind === 'auto') ? count : 1, max: act.targets || 1, opts, paid: false };
  render();
}
function cancelMode() { UI.mode = null; UI.tgt = null; UI.place = null; render(); }

function payFor(c, act, L) {
  // economy + resources + slot. mutates c. returns error or null
  const err = spend(c, act.time || 'action');
  if (err) return err;
  if (act.res) { const r = c.res[act.res]; if (!r || r[1] >= r[0]) return 'No uses of ' + act.n + ' left.'; r[1] += (act.cost || 1); }
  if (act.src === 'spell' && act.lvl > 0) {
    if (!L) return 'Choose a spell slot.';
    R.spendSlot(c, L);
  }
  return null;
}

function resolveAct(casterId, act, L, targetIds, cell, opts) {
  opts = opts || {};
  const C0 = tok(casterId); if (!C0) return;
  let c = clone(C0);
  const all = toks();
  const repeat = !!opts.repeat;
  if (repeat) { const err = spend(c, act.repeat === 'free' ? 'free' : act.repeat); if (err) return toast(err); }
  else { const err = payFor(c, act, L); if (err) { toast(err); return cancelMode(); } }
  const lines = []; let head = c.name + ' · ' + act.n + (act.src === 'spell' && act.lvl ? ' (level ' + (L === 'mi' || L === 'free' ? act.lvl : L) + ')' : '');
  const changed = {}; // id -> [before, after]
  const get = id => { if (id === c.id) return c; if (!changed[id]) changed[id] = [tok(id), clone(tok(id))]; return changed[id][1]; };
  let concDrop = [];
  // concentration: end the old spell's effects before applying the new one
  if (act.conc && !repeat) {
    if (C0.conc) { afterConc(C0.id, C0.conc.k); const fresh = tok(casterId); if (fresh) c.conds = clone(fresh.conds || []); lines.push('ends ' + C0.conc.n); }
    c.conc = { k: act.k, n: act.n, L: L || 0 };
  }
  const dc = act.dc || (act.src === 'feat' ? (8 + c.pb + R.mod(c.abil.wis)) : R.spellDC(c));
  const P = act.src === 'spell' ? R.spellPower(c, act, L === 'mi' || L === 'free' ? act.lvl : (L || act.lvl)) : { dice: act.dice, count: 1, mod: act.flat || 0 };
  const dmgType = opts.type || act.type;
  if (act.kind === 'save') {
    let targets = [];
    if (act.aoe) {
      const set = R.aoe(ST.table.map, act.aoe, c, cell ? cell[0] : c.x, cell ? cell[1] : c.y);
      targets = R.inCells(all, set).filter(o => o.id !== c.id && (!act.foesOnly || R.hostile(c, o)));
    } else targets = targetIds.map(tok).filter(Boolean);
    const roll = P.dice ? R.roll(P.dice) : null;
    const dmg = roll ? roll.total + (P.mod || 0) : 0;
    if (roll) head += ' · ' + dmg + ' ' + dmgType + ' (' + P.dice + (P.mod ? R.sgn(P.mod) : '') + ' [' + roll.rolls.join(',') + ']) · DC ' + dc;
    else head += ' · DC ' + dc;
    if (!targets.length) lines.push('No creatures in the area.');
    targets.forEach(o0 => {
      const o = get(o0.id);
      const sv = R.save(o, act.save, dc);
      let line = o.name + ': ' + sv.text;
      if (roll) {
        const amt = sv.ok ? (act.half ? Math.floor(dmg / 2) : 0) : dmg;
        if (amt > 0) { const dm = R.damage(o, [{ amt, type: dmgType }]); line += ' · takes ' + dm.taken + (dm.lines.length ? ' (' + dm.lines.join('; ') + ')' : ''); if (dm.concLost) concDrop.push([o.id, dm.concLost]); }
        else line += ' · no damage';
      }
      if (!sv.ok && act.onFail && !o.dead) act.onFail.split('+').forEach(n => R.addC(o, { n, src: c.id, sp: act.conc ? act.k : undefined }));
      if (!sv.ok && act.onFail) line += ' · ' + act.onFail.replace('+', ', ');
      lines.push(line);
    });
    if (act.note) lines.push(act.note);
  } else if (act.kind === 'heal') {
    const ids = act.self ? [c.id] : targetIds;
    ids.forEach(id => {
      const o = get(id); if (!o) return;
      if (act.revive) { if (o.dead && o.kind === 'pc') { o.dead = false; o.hp = 1; o.ds = { s: 0, f: 0 }; R.remC(o, 'Unconscious'); lines.push(o.name + ' returns to life with 1 HP.'); } else lines.push(o.name + ' isn\'t dead.'); return; }
      if (act.stabilize) { if (o.hp <= 0 && !o.dead) { R.addC(o, 'Stable'); o.ds = { s: 0, f: 0 }; lines.push(o.name + ' is stable.'); } else lines.push('No effect on ' + o.name + '.'); return; }
      const r = R.roll(P.dice); const amt = r.total + (act.mod ? R.castMod(c, act) : 0) + (act.flat || 0);
      const got = R.heal(o, amt);
      lines.push(o.name + ' regains ' + got + ' HP (' + P.dice + ' [' + r.rolls.join(',') + ']' + (act.mod ? R.sgn(R.castMod(c, act)) : '') + (act.flat ? R.sgn(act.flat) : '') + ')');
    });
  } else if (act.kind === 'buff') {
    const ids = act.self ? [c.id] : targetIds;
    ids.forEach(id => {
      const o = get(id); if (!o) return;
      R.addC(o, { n: act.cond, src: c.id, sp: act.conc ? act.k : undefined, d: act.d });
      if (act.cond === 'Aided') { o.hp += 5; }
      lines.push(o.name + ': ' + act.cond);
    });
  } else if (act.kind === 'uncond') { R.remC(c, act.cond); lines.push(c.name + ' is no longer ' + act.cond.toLowerCase() + '.'); }
  else if (act.kind === 'mark') {
    const o = get(targetIds[0]);
    toks().forEach(x => { if ((x.conds || []).some(k => k.n === 'Marked' && k.src === c.id)) { const y = get(x.id); R.remC(y, 'Marked', c.id); } });
    R.addC(o, { n: 'Marked', src: c.id, sp: act.k, dice: act.dice, type: act.type, lbl: act.n });
    lines.push(o.name + ' is marked: +' + act.dice + ' ' + act.type + ' on ' + c.name + '\'s hits.');
  } else if (act.kind === 'cleanse') {
    const o = get(targetIds[0]); const gone = (o.conds || []).filter(k => act.ends.includes(k.n)).map(k => k.n);
    o.conds = (o.conds || []).filter(k => !act.ends.includes(k.n));
    lines.push(gone.length ? o.name + ' is cured of ' + gone.join(', ') : 'Nothing to cure on ' + o.name + '.');
  } else if (act.kind === 'pool') {
    const o = get(targetIds[0]); const r = c.res.loh; r[1] -= 1; // payFor took 1; pool uses amount instead
    const left = r[0] - r[1]; const amt = Math.max(0, Math.min(UI.lohAmt | 0, left, R.maxHpNow(o) - Math.max(0, o.hp)));
    r[1] += amt; R.heal(o, amt); lines.push(o.name + ' regains ' + amt + ' HP (' + (left - amt) + ' left in the pool)');
  } else if (act.kind === 'teleport') {
    c.x = cell[0]; c.y = cell[1]; lines.push(c.name + ' teleports.');
  } else if (act.kind === 'surge') { c.ts.act += 1; lines.push('gains one extra Action this turn.'); }
  else if (act.kind === 'bonusatk') { c.ts.bat = (c.ts.bat || 0) + act.count; lines.push('may make ' + act.count + ' Unarmed Strike' + (act.count > 1 ? 's' : '') + ' (use Unarmed Strike).'); }
  else if (act.kind === 'dash') { c.ts.dash = (c.ts.dash || 0) + 1; if (act.tmp) { c.tmp = Math.max(c.tmp || 0, act.tmp); lines.push('gains ' + act.tmp + ' temporary HP'); } lines.push('dashes (+' + R.speedNow(c) + ' ft).'); }
  else if (act.kind === 'hide') { const ck = R.check(c, 'Stealth'); lines.push(ck.text + ' vs DC 15' + (ck.total >= 15 ? ' · Hidden' : ' · seen')); if (ck.total >= 15) R.addC(c, 'Hidden'); }
  else if (act.kind === 'reduce') { const r = R.roll(act.dice); const amt = Math.min(c.lastDmg || 0, r.total + act.flat); c.hp = Math.min(R.maxHpNow(c), c.hp + amt); if (c.hp > 0) R.remC(c, 'Unconscious'); lines.push('reduces the last hit by ' + amt + ' (' + act.dice + ' [' + r.rolls.join(',') + '] ' + R.sgn(act.flat) + ')'); }
  else if (act.kind === 'halve') { const amt = Math.floor((c.lastDmg || 0) / 2); c.hp = Math.min(R.maxHpNow(c), c.hp + amt); lines.push('halves the last hit: ' + amt + ' damage prevented.'); }
  else if (act.kind === 'note') { lines.push(c.name + ' ' + act.note + '.'); }
  else if (act.kind === 'util') { if (act.note) lines.push(act.note); }
  // concentration cleanup
  const mine = Object.values(changed).map(p => p[1]);
  commitAll(C0, c, changed);
  const tnames = Object.keys(changed).map(id => changed[id][1].name).filter(n => n !== c.name);
  const narOk = ['save', 'heal', 'buff', 'mark', 'teleport', 'cleanse'].includes(act.kind);
  logRoll(head, lines, 'hit', c.id, narOk ? { a: c.name, w: act.n, ty: act.type || '', t: tnames.join(', ') || (act.self ? 'self' : ''), o: act.kind === 'heal' ? 'heal' : 'spell', detail: lines.slice(0, 4).join('; ').slice(0, 300), spell: act.src === 'spell' } : null);
  concDrop.forEach(([id, k]) => afterConc(id, k));
  void mine;
  cancelMode();
}
function commitAll(C0, c, changed) {
  Object.keys(changed).forEach(id => { if (id !== c.id) saveTok(changed[id][0], changed[id][1]); });
  saveTok(C0, c);
}
// spell attacks and darts, one click per ray
function fireRay(t) {
  const g = UI.tgt; const C0 = tok(g.casterId); const act = g.act;
  const T0 = tok(t); if (!T0 || T0.id === C0.id) return;
  const d = R.dist(C0, T0);
  if (d > (act.range || 5)) return toast(act.n + ' range is ' + act.range + ' ft. Target is ' + d + ' ft away.');
  let c = clone(C0);
  if (!g.paid) {
    const err = g.opts.repeat ? spend(c, act.repeat === 'free' ? 'free' : act.repeat) : payFor(c, act, g.L);
    if (err) { toast(err); return cancelMode(); }
    if (act.conc && !g.opts.repeat) { if (c.conc) afterConcLater.push([c.id, c.conc.k]); c.conc = { k: act.k, n: act.n, L: g.L || 0 }; }
    g.paid = true;
  }
  const lvl = g.L === 'mi' || g.L === 'free' ? act.lvl : (g.L || act.lvl);
  const P = act.src === 'spell' ? R.spellPower(c, act, lvl) : { dice: act.dice, mod: act.flat || 0 };
  if (act.kind === 'auto') {
    const t1 = clone(T0); const r = R.roll(P.dice); const dm = R.damage(t1, [{ amt: r.total, type: act.type }]);
    saveTok(C0, c); saveTok(T0, t1);
    logRoll(c.name + ' → ' + t1.name + ' · ' + act.n + ': ' + dm.taken + ' ' + act.type + ' (' + P.dice + ' [' + r.rolls.join(',') + '])', dm.lines.map(l => t1.name + ': ' + l), 'hit', c.id);
    if (dm.concLost) afterConc(t1.id, dm.concLost);
  } else {
    const atk = { n: act.n, bonus: c.satk || 0, dice: P.dice, mod: P.mod || 0, type: g.opts.type || act.type, range: act.range, ranged: !act.melee, isSpell: true, onHitCond: act.onHit, abil: c.cast };
    const res = R.attack(c, atk, T0, { all: toks(), mode: UI.adv === 'auto' ? null : UI.adv });
    commitPair(C0, res.att, T0, res.tgt);
    logRoll(res.head, res.lines, res.crit ? 'crit' : res.hit ? 'hit' : 'miss', c.id, { a: c.name, w: act.n, ty: atk.type, t: T0.name, o: !res.hit ? 'miss' : (res.tgt.dead || res.tgt.hp <= 0) ? 'kill' : res.crit ? 'crit' : 'hit', spell: true });
    if (res.concLost) afterConc(res.tgt.id, res.concLost);
  }
  afterConcLater.splice(0).forEach(([id, k]) => afterConc(id, k));
  g.remaining--;
  if (g.remaining <= 0) cancelMode(); else render();
}
const afterConcLater = [];

// For big creatures, a click means "put it here": find the footprint that covers the clicked square,
// preferring room to spare, then squeezing (a space one size smaller, e.g. Large in a 5-ft hallway).
function anchorFor(t, x, y, ok) {
  const sz = t.sz || 1; if (sz < 2) return [x, y];
  const m = ST.table.map, occ = R.occ(toks(), t.id), c = [];
  for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) c.push([x - i, y - j]);
  for (const want of ['full', 'squeeze']) for (const [a, b] of c) { if (a < 0 || b < 0) continue; if (R.fitAt(m, occ, t, a, b, true) === want && (!ok || ok(a, b))) return [a, b]; }
  return [x, y];
}
const pausedBlock = () => { if (autoPaused() && !ST.owner) { toast('The DM has paused the game.'); return true; } return false; };
// ceilings: m.ceil holds one letter per square ('1'..'9' = 10..90 ft, 'o' = open sky, anything else = the map's normal ceiling)
const SKY_THEMES = ['grass', 'desert', 'snow', 'swamp', 'town'];
function ceilDef(m) { return SKY_THEMES.includes(m && m.theme) ? 0 : 10; } // 0 = open sky
function ceilFt(m, x, y) {
  m = m || ST.table.map; const c = m.ceil && m.ceil.length === m.w * m.h ? m.ceil[y * m.w + x] : null;
  if (c === 'o') return 0; if (c >= '1' && c <= '9') return (+c) * 10; return ceilDef(m);
}
// the highest a creature can fly in the squares it covers: its own height under the lowest ceiling
function maxAlt(t, x, y) {
  const m = ST.table.map; if (!m || modeOver()) return 500; const sz = t.sz || 1; let lo = 500; x = x == null ? t.x : x; y = y == null ? t.y : y;
  for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) { const c = ceilFt(m, x + i, y + j); if (c) lo = Math.min(lo, Math.max(0, c - 5 * Math.min(2, sz))); }
  return lo;
}
const ceilTxt = ft => ft ? ft + ' ft ceiling' : 'open sky';
function moveTok(t, x, y, free) {
  if (!free && pausedBlock()) return;
  const t0 = tok(t.id), n = clone(t0);
  if (t0.locked) return toast(t0.name + ' is locked in place.' + (isDM() ? ' Unlock it from its menu to move it.' : ''));
  if (!moveTok.noTrap) { const hit = trapOnPath(t0, x, y); if (hit) { moveTok.noTrap = true; try { moveTok(t, hit.x, hit.y, free); } finally { moveTok.noTrap = false; } const a = tok(t.id); if (a && a.x === hit.x && a.y === hit.y) trapTrip(a, hit.p); return; } }
  if (!free && inCombat() && !isDM()) {
    if (!isTurnOf(t0)) return toast('Wait for ' + t0.name + '\'s turn to move.');
  }
  if (!free && inCombat() && isTurnOf(t0)) {
    const e = econ(t0); const r = R.reach(ST.table.map, toks(), t0, e.moveLeft);
    if ((t0.sz || 1) > 1 && r[x + ',' + y] === undefined) [x, y] = anchorFor(t0, x, y, (a, b) => r[a + ',' + b] !== undefined);
    const cost = r[x + ',' + y];
    if (cost === undefined) return toast('Out of movement for that square.');
    n.ts.mv = (n.ts.mv || 0) + cost;
  } else {
    const occ = R.occ(toks(), t0.id);
    if ((t0.sz || 1) > 1 && R.fitAt(ST.table.map, occ, t0, x, y, true) !== 'full') [x, y] = anchorFor(t0, x, y);
    if (!R.fitAt(ST.table.map, occ, t0, x, y, true)) return toast('That square is blocked' + ((t0.sz || 1) > 1 ? ', even squeezing.' : '.'));
  }
  const fit = R.fitAt(ST.table.map, R.occ(toks(), t0.id), t0, x, y, true);
  if (fit === 'squeeze' && !R.has(n, 'Squeezing')) { R.addC(n, 'Squeezing'); addLog({ k: 'sys', head: n.name + ' squeezes into the tight space (half speed).' }); }
  if (fit === 'full' && R.has(n, 'Squeezing')) R.remC(n, 'Squeezing');
  clkMove(t0, x, y);
  const engagedBefore = (!free && inCombat() && isTurnOf(t0) && isB(t0)) ? bfEngaged(t0) : [];
  n.x = x; n.y = y;
  if ((n.alt | 0) > 0) { const mx = maxAlt(n, x, y); if (n.alt > mx) { addLog({ k: 'sys', head: n.name + ' drops down to ' + (mx ? mx + ' ft' : 'the ground') + ' to fit under the ceiling.' }); n.alt = mx; if (!mx) n.perch = false; } }
  saveTok(t0, n);
  if (engagedBefore.length) bfPartingShots(n, engagedBefore);
  if (R.has(n, 'Find Traps')) { const k = revealTraps(n, 30); if (k) addLog({ k: 'sys', head: 'A trap glows with a faint blue-green aura near ' + n.name + '.' }); }
}
// Basic Fantasy: foes within 5' of each other are engaged. Fleeing (moving more than half speed away) gives each
// engaged foe a parting shot at +2, one attack only; withdrawing (half speed or less) does not.
function bfEngaged(t) { return toks().filter(o => o.id !== t.id && !o.dead && !BR.down(o) && o.side !== t.side && (o.side === 'enemy' || t.side === 'enemy') && R.dist(o, t) <= 5); }
function bfPartingShots(n, before) {
  const t = tok(n.id); if (!t) return;
  const half = Math.floor((R.speedNow(t) || 40) / 2), moved = (t.ts && t.ts.mv) | 0;
  const done = (t.ts && t.ts.ps) || [];
  before.filter(o => R.dist(tok(o.id) || o, t) > 5 && !done.includes(o.id)).forEach(o0 => {
    const o = tok(o0.id); if (!o || o.dead || BR.down(o)) return;
    if (moved <= half) return; // a withdrawal: no parting shot
    // a player's character gets to choose: ask them (the parting shot is optional)
    if (o.kind === 'pc' || o.side === 'party' || !autoCfg().turns) { askReaction(o, t); const cur = tok(t.id); if (cur) { const c2 = clone(cur); c2.ts = Object.assign({}, c2.ts, { ps: done.concat([o.id]) }); saveTok(cur, c2); done.push(o.id); } return; }
    partingShot(o, t, done);
  });
}
function partingShot(o, t0, done) {
  const t = tok(t0.id); if (!o || !t || t.dead) return;
  {
    const w = BR.weapons(o).find(x => !BR.isMissile(x)) || BR.weapons(o)[0]; if (!w) return;
    const r = BR.attack(o, Object.assign({}, w, { cnt: 1 }), tok(t.id), { mode: 'melee', adj: 2 });
    saveTok(tok(t.id), r.tgt); if (CLON && r.att) saveTok(tok(o.id), r.att);
    logRoll(o.name + ' → ' + t.name + ' · parting shot (+2) with ' + w.n + ': ' + (r.hit ? (r.dmg ? r.dmg + ' damage' : 'hit') : 'miss'), r.lines, r.hit ? 'hit' : 'miss', o.id, null, { a: o.id, t: t.id, k: fxKind(w, 'melee'), hit: r.hit, kill: !!r.tgt.dead });
    if (done) { const cur = tok(t.id); if (cur) { const c2 = clone(cur); c2.ts = Object.assign({}, c2.ts, { ps: done.concat([o.id]) }); saveTok(cur, c2); done.push(o.id); } }
  }
}
/* ---- reactions: a question pops up for the player, and the monsters wait for the answer ---- */
const REACT_SECS = 30;
const reactsOpen = () => Object.values((ST.table && ST.table.reacts) || {}).filter(r => r && !r.ans);
function askReaction(o, t) {
  const rid = R.uid();
  write('table/main', 'update', { reacts: { [rid]: { rid, pc: o.id, foe: t.id, kind: 'parting', at: Date.now(), exp: Date.now() + REACT_SECS * 1000 } } });
  addLog({ k: 'sys', head: t.name + ' turns to flee from ' + o.name + '! ' + o.name + ' may take a parting shot.' });
}
// who answers: the player who controls the character, or the DM if no one has claimed it
const reactMine = r => { const pc = tok(r.pc); if (!pc) return false; return pc.owner ? pc.owner === ST.uid : ST.owner; };
// the DM's device times out unanswered questions so the game never hangs
function reactSweep() {
  if (!ST.owner) return;
  reactsOpen().forEach(r => { if (Date.now() > r.exp) { const o = tok(r.pc), t = tok(r.foe); write('table/main', 'update', { reacts: { [r.rid]: { ans: 'timeout' } } }); if (o && t) addLog({ k: 'sys', head: 'No answer in time: ' + o.name + ' lets ' + t.name + ' go.' }); setTimeout(() => write('table/main', 'update', { reacts: { [r.rid]: null } }), 1500); } });
}
async function waitReactions() { while (reactsOpen().length) { reactSweep(); await sleep(300); } }
function reactPopup() {
  let el = document.getElementById('reactPop');
  const r = reactsOpen().find(reactMine);
  if (!r) { if (el) el.remove(); return; }
  const o = tok(r.pc), t = tok(r.foe); if (!o || !t) return;
  if (!el) { el = document.createElement('div'); el.id = 'reactPop'; el.className = 'reactpop'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-live', 'assertive'); document.body.appendChild(el); }
  const left = Math.max(0, Math.ceil((r.exp - Date.now()) / 1000));
  const key = r.rid + ':' + left; if (el.dataset.k === key) return; el.dataset.k = key;
  const w = BR.weapons(o).find(x => !BR.isMissile(x)) || BR.weapons(o)[0];
  el.innerHTML = '<div class="rp-h">' + (o.kind !== 'pc' && o.side !== 'party' ? 'Monster reaction (you decide)' : 'Reaction') + '</div><p><b>' + esc(t.name) + '</b> is fleeing from <b>' + esc(o.name) + '</b>. Take a parting shot' + (w ? ' with the ' + esc(w.n) : '') + ' at +2 to hit?</p><div class="row"><button class="btn pri" data-a="react" data-id="' + esc(r.rid) + '" data-v="yes">Yes, strike</button><button class="btn" data-a="react" data-id="' + esc(r.rid) + '" data-v="no">No, let it go</button></div><div class="small muted">' + left + ' s to decide</div>';
}
setInterval(() => { try { if (ST.table) { reactPopup(); reactSweep(); paceBanner(); advPopup(); } } catch (e) { /* ignore */ } }, 500);

/* ---------- monster advisor: with autopilot off, the DM gets the likely move for each monster's turn ---------- */
// a monster only loses heart over a fallen ally it can actually see (walls and closed doors hide the body)
function sawFall(t, o) {
  if (!t || !o || t.id === o.id) return true; if (R.has(t, 'Blinded') || R.has(t, 'Blind')) return false;
  const m = ST.table && ST.table.map; if (!m || !m.cells) return true;
  const c = ctr(t); return R.cells(o).some(([x, y]) => losClear(m, c.x, c.y, x, y));
}
function moraleDue(t) {
  if (!isB(t) || tacOf(t) === 'berserk' || R.has(t, 'Fleeing')) return null;
  const side = fighters().filter(o => o.side === t.side && o.kind !== 'pc'), fallen = side.filter(o => (o.dead || BR.down(o)) && sawFall(t, o)).length, mx = R.maxHpNow(t) || t.maxHp, coward = tacOf(t) === 'coward';
  const why = !t.mFirst && fallen >= 1 && side.length > 1 ? ['mFirst', 'an ally has fallen'] : !t.mHalf && side.length > 1 && fallen >= Math.ceil(side.length / 2) ? ['mHalf', 'half their number are down'] : !t.mChk && t.hp <= mx * (coward ? .75 : .5) ? ['mChk', 'it is badly hurt'] : null;
  return why ? { flag: why[0], why: why[1], adj: coward ? -2 : 0 } : null;
}
function advPlan(t) {
  const P = { id: t.id, lines: [], morale: null, dest: null, target: null, breath: null };
  if (isDownAny(t)) { P.lines.push(t.name + ' is down and can\'t act.'); return P; }
  const stuck = DISABLE.find(n => R.has(t, n)); if (stuck) { P.lines.push(t.name + ' is ' + stuck.toLowerCase() + ' and can\'t act. End its turn.'); return P; }
  if (R.has(t, 'Charmed')) P.lines.push('It is charmed: it won\'t attack its charmer or their friends.');
  if (R.has(t, 'Confused')) { P.lines.push('It is confused: roll 1d6. 1-2 it wanders, 3-4 it stands babbling, 5-6 it attacks whoever is nearest.'); return P; }
  P.morale = moraleDue(t);
  const foes = foesOf(t);
  if (R.has(t, 'Fleeing') || R.has(t, 'Turned') || R.has(t, 'Frightened')) { P.lines.push('It is ' + (R.has(t, 'Turned') ? 'turned' : 'fleeing') + ': it runs as far from the party as it can, and only fights if cornered.'); return P; }
  if (!foes.length) { P.lines.push('It sees no one to fight. It waits, searches, or calls for help.'); return P; }
  const br = breathOf(t);
  if (br && (t.breathUsed | 0) < br.uses && !(t.breathRnd && (cb().round | 0) - t.breathRnd < 2)) { let best = null; foes.forEach(aim => { const hit = foes.filter(f => inCone(t, aim, f, br.len, br.wide)); if (hit.length && (!best || hit.length > best.length)) best = hit; }); if (best && best.length) P.breath = { names: best.map(f => f.name), dice: br.dice }; }
  const tac = tacOf(t), r = t.locked || tac === 'guard' ? null : R.reach(ST.table.map, toks(), t, econ(t).moveLeft);
  const target = tac === 'berserk' ? foes.slice().sort((a, b) => R.dist(t, a) - R.dist(t, b))[0] : pickTarget(t, foes, r);
  if (!target) return P; P.target = target.id;
  const why = []; const mx = R.maxHpNow(target) || target.maxHp || 1;
  if (R.dist(t, target) <= 5) why.push('already next to it'); else if (target.id === foes.slice().sort((a, b) => R.dist(t, a) - R.dist(t, b))[0].id) why.push('the nearest');
  if (!isMindless(t) && tac !== 'berserk') { if (target.hp / mx < .5) why.push('badly wounded'); if (isCaster(target)) why.push('a spellcaster'); if ((target.ac || 11) <= 13) why.push('lightly armored'); }
  if (isMindless(t)) why.push('it\'s mindless, so it goes for whoever is closest');
  if (target.id === t.foe) why.push('it was fighting it already');
  const bm = isB(t) && t.mi != null && BD.monsters[t.mi]; const atk = bm ? (bm.na + (bm.dmgs ? ', ' + bm.dmgs : '')).replace(/\s+/g, ' ').slice(0, 60) : '';
  if (tac === 'archer') P.lines.push('Archer: stay out of reach and shoot ' + target.name + '.');
  else if (R.dist(t, target) <= 5) P.lines.push('Attack ' + target.name + (atk ? ' (' + atk + ')' : '') + '.');
  else if (r) { const sq = meleeSquare(t, target, r); P.reach = r; if (sq && walkMap(target)[sq.x + ',' + sq.y] === undefined && walkMap(target)[t.x + ',' + t.y] === undefined) { P.lines.push('There is no open way to ' + target.name + ' from here.'); return P; } if (sq && R.dist(Object.assign({}, t, { x: sq.x, y: sq.y }), target) <= 5) { P.dest = [sq.x, sq.y]; P.lines.push('Move next to ' + target.name + ' (the marked square) and attack' + (atk ? ' (' + atk + ')' : '') + '.'); } else { if (sq) P.dest = [sq.x, sq.y]; P.lines.push('Close in on ' + target.name + ': it can\'t reach this round.'); } }
  else P.lines.push(tac === 'guard' ? 'It guards its post: it only attacks someone who comes next to it.' : 'It can\'t move: it waits for ' + target.name + ' to come close.');
  if (why.length) P.why = target.name + ' ' + why.join(', ') + '.';
  return P;
}
const advOn = () => ST.owner && isDM() && inCombat() && !modeOver() && !autoCfg().turns;
function advPopup() {
  let el = document.getElementById('advPop');
  const t = advOn() ? tok(curId()) : null, c = cb();
  const key = t ? c.round + ':' + c.idx + ':' + t.id : '';
  if (!t || !autoEligible(t) || UI.advHide === key || reactsOpen().length) { if (el) el.remove(); UI.advPlan = null; return; }
  const P = advPlan(t); UI.advPlan = Object.assign(P, { key });
  const html = '<div class="rp-h">Monster turn · ' + esc(t.name) + '</div>' +
    (P.morale ? '<div class="adv-m"><b>Morale check:</b> ' + esc(P.morale.why) + '. Roll 2d6' + (P.morale.adj ? ' (−2, it\'s cowardly)' : '') + ' against its morale of ' + esc(String(t.ml || (BD.monsters[t.mi] || {}).ml || '?')) + '.<div class="row" style="margin-top:4px"><button class="btn sm pri" data-a="advMorale">Roll morale</button><button class="btn sm" data-a="advSkipMorale">Skip</button></div></div>' : '') +
    (P.breath ? '<p style="margin:6px 0"><b>Breath weapon ready:</b> it could breathe (' + esc(P.breath.dice) + ') on ' + esc(P.breath.names.join(', ')) + '.</p>' : '') +
    P.lines.map(l => '<p style="margin:6px 0">' + esc(l) + '</p>').join('') + (P.why ? '<p class="small muted" style="margin:0 0 6px"><b style="color:#e8e2cf">Why:</b> ' + esc(P.why) + '</p>' : '') +
    '<div class="row"><button class="btn pri" data-a="advPlay" title="Let the game play this turn as suggested">Do it</button><button class="btn" data-a="advHide">I\'ll handle it</button></div>';
  if (!el) { el = document.createElement('div'); el.id = 'advPop'; el.className = 'reactpop advpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Suggested monster move'); document.body.appendChild(el); }
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; dirty = true; }
}
function drawAdvice(size) {
  const P = UI.advPlan; if (!P || !advOn() || UI.advHide === P.key) return; const t = tok(P.id), tg = P.target && tok(P.target); if (!t) return;
  ctx.save(); ctx.setLineDash([6, 4]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(242,201,76,.95)';
  const from = P.dest || [t.x, t.y], s = t.sz || 1;
  if (P.dest) { ctx.strokeRect(P.dest[0] * size + 3, P.dest[1] * size + 3, size * s - 6, size * s - 6);
    const pth = P.reach ? legPath([t.x, t.y], P.dest, P.reach) : [[t.x, t.y], P.dest]; ctx.beginPath(); pth.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x + s / 2) * size, (y + s / 2) * size)); ctx.stroke(); }
  // the line to the target only where the monster could actually see or reach it, never through walls
  if (tg && !(R.dist(Object.assign({}, t, { x: from[0], y: from[1] }), tg) <= 5 || losClear(ST.table.map, from[0] + s / 2, from[1] + s / 2, tg.x + (tg.sz || 1) / 2, tg.y + (tg.sz || 1) / 2))) { ctx.setLineDash([]); ctx.strokeStyle = 'rgba(232,90,70,.95)'; ctx.beginPath(); ctx.arc((tg.x + (tg.sz || 1) / 2) * size, (tg.y + (tg.sz || 1) / 2) * size, size * (tg.sz || 1) * .55, 0, 7); ctx.stroke(); }
  else if (tg) { ctx.strokeStyle = 'rgba(232,90,70,.95)'; ctx.beginPath(); ctx.moveTo((from[0] + s / 2) * size, (from[1] + s / 2) * size); ctx.lineTo((tg.x + (tg.sz || 1) / 2) * size, (tg.y + (tg.sz || 1) / 2) * size); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc((tg.x + (tg.sz || 1) / 2) * size, (tg.y + (tg.sz || 1) / 2) * size, size * (tg.sz || 1) * .55, 0, 7); ctx.stroke(); }
  ctx.restore();
}
/* ---------- encounter roster: only the creatures the DM adds take part ---------- */
// in a fight, only its combatants count (for morale and the like); out of one, everyone on the map
// sound travels along passages, not through stone: a shout carries 60 ft by the open way around,
// and every closed door it has to pass through muffles it as much as 20 ft of corridor
const SHOUT_FT = 60;
function hearMap(m, from, maxFt) {
  const out = {}, q = [];
  R.cells(from).forEach(([x, y]) => { out[x + ',' + y] = 0; q.push([x, y, 0]); });
  while (q.length) {
    q.sort((a, b) => a[2] - b[2]); const [x, y, d] = q.shift(); if (d > out[x + ',' + y]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, ny = y + dy, c = R.cellAt(m, nx, ny); if (c == null || c === '#' || c === 'S') continue;
      if (dx && dy && (R.cellAt(m, x + dx, y) === '#' && R.cellAt(m, x, y + dy) === '#')) continue; // no slipping between two wall corners
      if (m.segs && R.segHit(m, x + .5, y + .5, nx + .5, ny + .5)) continue;
      const nd = d + 5 + (c === '+' ? 20 : 0); if (nd > maxFt) continue;
      const k = nx + ',' + ny; if (out[k] === undefined || nd < out[k]) { out[k] = nd; q.push([nx, ny, nd]); }
    }
  }
  return out;
}
const fighters = () => { const c = cb(); return c && c.on ? c.order.map(o => tok(o.id)).filter(t => t && !t.off) : toks(); };
const inFight = id => { const c = cb(); return c.on ? c.order.some(o => o.id === id) : (c.roster || []).includes(id); };
function cbAddIds(ids) {
  ids = ids.filter(id => tok(id) && !tok(id).off && tok(id).kind !== 'prop'); if (!ids.length) return toast('Select tokens on the map first (drag a box, or Shift-click).');
  const c = clone(cb());
  if (c.on) { ids.filter(id => !c.order.some(o => o.id === id)).forEach(id => addToInit(id)); return; }
  const add = ids.filter(id => !(c.roster || []).includes(id)); if (!add.length) return toast('Already in the fight.');
  write('table/main', 'update', { combat: { roster: (c.roster || []).concat(add) } }); toast(add.length === 1 ? tok(add[0]).name + ' is in the fight.' : add.length + ' added to the fight.');
}
function cbDrop(id) {
  const c = clone(cb()); c.roster = (c.roster || []).filter(x => x !== id);
  if (c.on) { const i = c.order.findIndex(o => o.id === id); if (i < 0) return; const cur = c.order[c.idx]; c.order.splice(i, 1); if (!c.order.length) return endCombat(); c.idx = Math.max(0, c.order.indexOf(cur) >= 0 ? c.order.indexOf(cur) : Math.min(i, c.order.length - 1)); addLog({ k: 'sys', head: (tok(id) || {}).name + ' leaves the fight.' }); }
  write('table/main', 'update', { combat: c });
}
function encSetupHtml() {
  const c = cb(), R0 = (c.roster || []).map(tok).filter(Boolean);
  let h = '<h3>In this fight · ' + R0.length + '</h3>';
  h += R0.length ? '<div class="tags" style="margin-bottom:6px">' + R0.map(t => '<span class="tag" style="border-color:' + sideCol(t.side) + '">' + esc(t.name) + (t.hidden ? ' (hidden)' : '') + '<button data-a="cbDrop" data-id="' + esc(t.id) + '" aria-label="Take ' + esc(t.name) + ' out of the fight">×</button></span>').join('') + '</div>'
    : '<p class="small muted" style="margin:0 0 6px">No one yet. Only the creatures you add here roll initiative and take turns; everyone else on the map stays out of it.</p>';
  h += '<div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn sm" data-a="cbAddSel">Add selected tokens</button><button class="btn sm" data-a="cbAddParty">Add the party</button><button class="btn sm" data-a="cbAddNear">Add monsters near the party (60 ft)</button>' + (R0.length ? '<button class="btn sm" data-a="cbClear">Clear</button>' : '') + '</div>';
  h += '<p class="small muted" style="margin:6px 0 0">Tip: select a token and use ⚔ <b>Fight</b> in its menu. Monsters of the same kind (Sleepy Goblin, Grumpy Goblin) share one initiative roll so they act together.</p>';
  return h;
}
function tokPic(t) { if (!isDM() && !knownKind(t)) return '<span class="ib-l">?</span>'; if (typeof t.img === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(t.img)) return '<img src="' + t.img + '" alt="">'; const k = t.icon !== 'letters' && window.tokIconKey && tokIconKey(t); return k ? iconSvg(k) : '<span class="ib-l">' + esc(t.glyph || (t.name || '?')[0]) + '</span>'; }
/* ---------- party portraits down the left (PC) ---------- */
const wideLayout = () => window.matchMedia && matchMedia('(min-width:761px) and (min-height:521px)').matches;
function railParty() { return allToks().filter(t => t.kind === 'pc').sort((a, b) => (a.owner === ST.uid ? 0 : 1) - (b.owner === ST.uid ? 0 : 1) || (a.name || '').localeCompare(b.name || '')); }
function readyOf(t) { return [1, 2, 3, 4].map(k => (t.items || []).find(i => i.slot === 'hook' + k) || null); }
function renderPartyRail() {
  const el = $('#partyRail'); if (!el) return;
  { const wide = wideLayout(), mc = document.querySelector('.mapcol'), st = document.querySelector('.stage');
    if (!wide && mc && el.parentNode !== mc) mc.insertBefore(el, $('#mapScroll')); else if (wide && st && el.parentNode !== st) st.insertBefore(el, st.firstChild);
    el.classList.toggle('prow', !wide); el.hidden = !wide && ((cb() || {}).on || modeOver()); } if (!ST.table || modeOver && modeOver() && false) { el.innerHTML = ''; return; }
  // characters made before the paper doll: sort their gear into slots once (on the DM's device, or the owner's)
  allToks().forEach(t => { if (t.kind === 'pc' && t.sys === 'bf' && (t.inv | 0) < 2 && (ST.owner || canCtl(t)) && !t.dead) { const n = clone(t); BR.refresh(n); if ((n.inv | 0) >= 2) saveTok(t, n); } });
  const c = cb() || {}, cur = c.on ? curId() : null, L = railParty();
  let h = '<div class="pp-h">Party</div>';
  L.forEach(t => { const w = healthWord(t) || ['', '#7fc77a'], rd = readyOf(t);
    h += '<button class="pp' + (UI.sel === t.id ? ' sel' : '') + (t.id === cur ? ' now' : '') + (t.off ? ' off' : '') + '" data-a="ppClick" data-id="' + esc(t.id) + '" title="' + esc(t.name + ': ' + w[0].toLowerCase() + (t.off ? '. Not on the map: click to place.' : '. Click to find' + (canCtl(t) ? ' and act' : '') + '.') + ' Right-click for the sheet.' + (rd[0] || rd[1] ? ' Ready: ' + rd.filter(Boolean).map(i => i.n).join(', ') + '.' : '')) + '">' +
      '<span class="pp-f" style="--ring:' + w[1] + ';background:' + esc(t.color || '#3a4a44') + '">' + tokPic(t) + '</span><span class="pp-n">' + esc(t.name.replace(/^Practice · /, '')) + '</span>' +
      (isB(t) ? '<span class="pp-r">' + rd.map(i => '<i class="' + (i ? 'full' : '') + '" title="' + esc(i ? i.n : 'Empty belt hook') + '">' + (i ? esc((i.n || '?')[0]) : '') + '</i>').join('') + '</span>' : '<span class="pp-w">' + esc(w[0]) + '</span>') + '</button>'; });
  if (!L.length) h += '<div class="pp-tip">No characters yet</div>';
  h += '<div class="pp-tip">' + (wideLayout() ? 'Click: find · act<br>Right-click: sheet' : 'Tap: act · Hold: sheet') + '</div>';
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
}
function ppSheet(id) { const t = tok(id); if (!t) return; UI.sel = t.id; UI.tab = 'sheet'; UI.actFor = null; render(); if (wideLayout() && !UI.zoomed) setTimeout(() => { UI.cs = 0; render(); }, 30); }
let ppLP = null;
document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('#partyRail .pp'); if (!b || e.pointerType === 'mouse') return; clearTimeout(ppLP); ppLP = setTimeout(() => { ppLP = 'fired'; ppSheet(b.dataset.id); }, 480); }, true);
document.addEventListener('pointerup', () => { if (ppLP !== 'fired') clearTimeout(ppLP); }, true);
document.addEventListener('click', e => { if (ppLP === 'fired' && e.target.closest && e.target.closest('#partyRail .pp')) { e.stopPropagation(); e.preventDefault(); ppLP = null; } }, true);
document.addEventListener('contextmenu', e => { const b = e.target.closest && e.target.closest('#partyRail .pp'); if (!b) return; e.preventDefault(); ppSheet(b.dataset.id); });
// the story strip's height: drag its top edge
document.addEventListener('pointerdown', e => { const g = e.target.closest && e.target.closest('.chat .grab'); if (!g || !wideLayout()) return; e.preventDefault(); const st = document.querySelector('.stage'), y0 = e.clientY, h0 = document.querySelector('.chat').offsetHeight;
  const mv = ev => { const hh = Math.max(110, Math.min(window.innerHeight * .7, h0 + (y0 - ev.clientY))); st.style.setProperty('--chh', hh + 'px'); };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); try { localStorage.setItem('ttg-chh', st.style.getPropertyValue('--chh')); } catch (x) { /* fine */ } UI.cs = 0; render(); };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); }, true);
setTimeout(() => { try { const v = localStorage.getItem('ttg-chh'); if (v) document.querySelector('.stage').style.setProperty('--chh', v); } catch (x) { /* fine */ } }, 0);
// carousel of combatants across the top of the map
function renderInitBar() {
  let el = document.getElementById('initBar'); const host = document.querySelector('.mapcol'); if (!host) return;
  const c = cb() || {}, dm = isDM();
  const setup = !c.on && (c.roster || []).length && dm && !modeOver();
  if ((!c.on && !setup) || modeOver()) { if (el) { el.remove(); host.style.removeProperty('--ibh'); } return; }
  if (!el) { el = document.createElement('div'); el.id = 'initBar'; el.className = 'initbar'; el.setAttribute('aria-label', 'Turn order'); host.insertBefore(el, $('#mapScroll')); }
  const ids = c.on ? c.order.map(o => o.id) : c.roster;
  const pic = tokPic;
  // the acting creature's action, reaction and movement (a monster's only for the DM)
  let eco = ''; const ct = c.on && tok(curId());
  if (ct && (dm || ct.kind === 'pc' || ct.side === 'party')) { const e = econ(ct), ts = e.ts, act = Math.max(ts.act | 0, ts.atk | 0), rea = ts.rea | 0, used = Math.min(e.budget, ts.mv | 0);
    eco = ['<span class="ib-e"><b class="' + (act ? '' : 'z') + '">' + act + '</b> action' + (act === 1 ? '' : 's') + ' · <b class="' + (rea ? '' : 'z') + '">' + rea + '</b> reaction</span>', '<span class="ib-mv' + (e.moveLeft ? '' : ' z') + '">Moved ' + used + ' / ' + e.budget + ' ft</span>']; }
  let h = '<div class="ib-l2">' + (eco ? eco[0] : '') + '<span class="ib-r">' + (c.on ? 'Round ' + c.round : 'Ready') + '</span>' + (eco ? eco[1] : '') + '</div><div class="ib-list">';
  ids.forEach((id, i) => { const t = tok(id); if (!t || (!dm && !canSee(t))) return; const cur = c.on && i === c.idx; const mx = R.maxHpNow(t) || t.maxHp || 1;
    const showHp = dm || t.side === 'party' || t.kind === 'pc';
    h += '<button class="ib-t' + (cur ? ' cur' : '') + (t.dead ? ' dead' : '') + (t.hidden ? ' hid' : '') + '" data-a="ibFocus" data-id="' + esc(id) + '" title="' + esc(shownName(t)) + (c.on ? ' · initiative ' + Math.floor(c.order[i].init) : '') + '" style="--ring:' + sideCol(t.side) + '"><span class="ib-p" style="background:' + esc(t.color || sideCol(t.side)) + '">' + pic(t) + (t.dead ? '<span class="ib-x">☠</span>' : '') + '</span>' +
      (showHp && !t.dead ? '<span class="ib-hp"><i style="width:' + Math.max(0, Math.min(100, Math.round(t.hp / mx * 100))) + '%"></i></span>' : '') + '<span class="ib-n">' + (cur && canCtl(t) && isB(t) && !(ST.table.auto && ST.table.auto.turns && t.kind !== 'pc') ? '<b class="ib-go">' + (UI.actFor === t.id ? '✕ Close' : '▶ Act') + '</b>' : esc(shownName ? shownName(t) : t.name)) + '</span></button>'; });
  h += '</div>' + (setup ? '<button class="btn sm pri" data-a="startCombat">Roll initiative</button>' : '');
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; const cur = el.querySelector('.cur'), list = el.querySelector('.ib-list'); if (cur && list && list.scrollTo) list.scrollTo({ left: cur.offsetLeft - list.clientWidth / 2 + cur.offsetWidth / 2, behavior: 'smooth' }); }
  const ibh = el.offsetHeight + 'px'; if (host.style.getPropertyValue('--ibh') !== ibh) host.style.setProperty('--ibh', ibh);
}
// a flashy banner over the token whose turn it is, with its conditions, for five seconds
let turnPopKey = '';
function condLine(t) { const now = absNow(), rs = roundSec() / 60;
  return (t.conds || []).filter(c => c.n !== 'Marked').map(c => { let left = ''; if (c.exp) { const m = c.exp - now; left = m <= 0 ? '' : m < 1.5 ? ' · ' + Math.max(1, Math.ceil(m / rs)) + ' rd' : ' · ' + Math.ceil(m) + ' min'; } return { n: c.n, left }; }); }
// safety net (DM's device): whoever's turn it is starts it fresh, even if the order changed some other way
function turnFreshWatch() {
  if (!ST.owner) return; const c = cb(); if (!c || !c.on || !sysB()) return; const t0 = tok(curId()); if (!t0 || t0.dead) return;
  const k = c.round + ':' + t0.id; if (t0.ts && t0.ts.k === k) return;
  const n = clone(t0); R.startTurn(n); n.ts.k = k; if (R.has(n, 'Hasted')) n.ts.act = 2; saveTok(t0, n);
}
function turnPopWatch() {
  const c = cb(); if (!c || !c.on || modeOver()) { turnPopKey = ''; return; }
  const id = curId(), key = c.round + ':' + c.idx + ':' + id; const t = tok(id); const el = document.getElementById('turnPop');
  if (el && t) placeTurnPop(el, t);
  if (key === turnPopKey) return; turnPopKey = key; if (!t || !canSee(t)) return;
  const inner = $('#mapInner'); if (!inner) return; if (el) el.remove();
  const box = document.createElement('div'); box.id = 'turnPop'; box.className = 'turnpop'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
  const cl = condLine(t), down = (t.hp | 0) <= 0 && !t.dead;
  box.innerHTML = '<div class="tp-n">' + esc(shownName(t)) + '\'s turn!</div>' + (c.idx === 0 ? '<div class="tp-r">Round ' + c.round + '</div>' : '') +
    (cl.length || down ? '<div class="tp-c">' + (down ? '<span class="bad">' + ((t.hp | 0) < 0 ? 'Bleeding · ' + t.hp + ' HP' : 'Down at 0 HP') + '</span>' : '') + cl.map(x => '<span>' + esc(x.n) + '<small>' + esc(x.left) + '</small></span>').join('') + '</div>' : '<div class="tp-ok">No conditions</div>');
  inner.appendChild(box); placeTurnPop(box, t);
  setTimeout(() => { box.classList.add('out'); setTimeout(() => box.remove(), 600); }, 5000);
}
function placeTurnPop(el, t) { const size = cs(), z = t.sz || 1; const W = el.offsetWidth || 220, H = el.offsetHeight || 70; let left = (t.x + z / 2) * size - W / 2, top = t.y * size - H - 14; if (top < 4) top = (t.y + z) * size + 14; el.style.left = Math.round(Math.max(4, left)) + 'px'; el.style.top = Math.round(top) + 'px'; }
setInterval(() => { try { if (ST.table) { turnFreshWatch(); turnPopWatch(); } } catch (e) { /* ignore */ } }, 300);
setInterval(() => { try { if (UNDO) { if (!undoOk()) UNDO = null; renderHint(); } } catch (e) { /* ignore */ } }, 1000);
/* ---------- attack effects: slashes, bonks, arrows, dodges, with sound ---------- */
function fxKind(w, mode) {
  const n = ((w && (w.n || '')) + ' ' + ((w && w.ammo) || '')).toLowerCase();
  if (mode && mode !== 'melee') return /sling|stone|bullet|rock|boulder/.test(n) ? 'stone' : /bow|arrow|bolt|crossbow|dart/.test(n) ? 'arrow' : /axe|hammer|dagger|knife|javelin|spear/.test(n) ? 'throw' : 'arrow';
  if (/mace|hammer|club|staff|flail|morning|maul|punch|fist|kick|slam|crush|sap|cudgel|bludg|butt|tail|hoof|rock|boulder|constrict|squeeze|fist/.test(n)) return 'blunt';
  if (/spear|dagger|lance|pike|trident|rapier|horn|gore|sting|tusk|javelin|fork|pick|beak|peck/.test(n)) return 'pierce';
  if (/bite|jaw|fang/.test(n)) return 'bite';
  return 'slash';
}
const FX = [], FXT = {};
let fxSeen = null;
const fxNow = () => performance.now();
function fxActive() { if (PINGS.length) return true; const n = fxNow(); for (let i = FX.length - 1; i >= 0; i--) if (n - FX[i].t0 > FX[i].dur) FX.splice(i, 1); Object.keys(FXT).forEach(k => { if (n - FXT[k].t0 > FXT[k].dur) delete FXT[k]; }); return FX.length > 0 || Object.keys(FXT).length > 0; }
function playFx(f) {
  if (f && f.trap) return playTrapFx(f);
  if (RM) return; const A1 = tok(f.a), T1 = tok(f.t); if (!T1 || modeOver()) return;
  if (!isDM() && !canSee(T1)) return;
  const n = fxNow(), proj = ['arrow', 'stone', 'throw'].includes(f.k), fly = proj && A1 ? 320 : 0;
  if (proj && A1) FX.push({ k: f.k, a: A1.id, t: T1.id, t0: n, dur: f.hit ? fly : fly + 260, hit: f.hit }); 
  setTimeout(() => {
    const m = fxNow();
    if (f.hit) { if (!proj) FX.push({ k: f.k, t: T1.id, a: A1 && A1.id, t0: m, dur: 520 }); else FX.push({ k: 'impact', t: T1.id, t0: m, dur: 360 }); FXT[T1.id] = { k: 'shake', t0: m, dur: 480 }; if (f.kill) FX.push({ k: 'kill', t: T1.id, t0: m + 150, dur: 700 }); sfx(f.k === 'arrow' || f.k === 'throw' ? 'thunk' : f.k === 'stone' || f.k === 'blunt' ? 'bonk' : f.k === 'pierce' ? 'stab' : f.k === 'bite' ? 'chomp' : 'slash'); }
    else { if (!proj) FX.push({ k: 'swing', t: T1.id, a: A1 && A1.id, t0: m, dur: 380 }); FXT[T1.id] = { k: 'dodge', t0: m, dur: 420 }; sfx('swoosh'); }
    dirty = true;
  }, fly);
  if (proj) sfx('fly');
  dirty = true;
}
setInterval(() => { try {
  if (!ST.log) return; if (!fxSeen) { fxSeen = new Set(ST.log.map(e => e.id)); return; }
  ST.log.forEach(e => { if (!e.id || fxSeen.has(e.id)) return; fxSeen.add(e.id); if (!e.fx || Date.now() - (e.t || 0) > 8000) return; const d = UI.diceAnim && !RM && diceOf(e); const wait = d && d.length ? 820 + (d.length - 1) * 70 + 1000 : 0; if (wait) setTimeout(() => playFx(e.fx), wait); else playFx(e.fx); });
} catch (e) { /* ignore */ } }, 120);
// how a token moves when struck or dodging (applied inside drawTok)
function fxTokXf(t, cx, cy) {
  const f = FXT[t.id]; if (!f) return; const p = Math.min(1, (fxNow() - f.t0) / f.dur);
  if (f.k === 'shake') { const a = Math.sin(p * Math.PI * 7) * (1 - p); ctx.translate(cx + a * 6, cy); ctx.rotate(a * .12); ctx.translate(-cx, -cy); }
  else if (f.k === 'fall') { // drops into the pit, spinning smaller, waits, then pops back out
    const k = p < .35 ? 1 - (p / .35) * .85 : p < .65 ? .15 : p < .85 ? .15 + (p - .65) / .2 * 1.0 : 1.15 - (p - .85) / .15 * .15; ctx.translate(cx, cy); ctx.rotate(p < .35 ? p / .35 * 2.4 : p < .65 ? 2.4 : 2.4 * (1 - Math.min(1, (p - .65) / .2))); ctx.scale(k, k); ctx.translate(-cx, -cy); if (p > .3 && p < .7) ctx.globalAlpha = .55; }
  else if (f.k === 'trip') { const a = p < .3 ? p / .3 : p < .75 ? 1 : 1 - (p - .75) / .25; ctx.translate(cx, cy + a * 4); ctx.rotate(a * 1.35); ctx.translate(-cx, -cy); }
  else if (f.k === 'squeeze') { const a = Math.sin(Math.min(1, p / .3) * Math.PI) * (1 - p * .5); ctx.translate(cx, cy); ctx.scale(1 + a * .12, 1 - a * .25); ctx.translate(-cx, -cy); }
  else { const k = 1 - Math.sin(p * Math.PI) * .22; ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy); }
}
/* ---------- trap effects: what the trap does, played a second after the deciding roll lands ---------- */
function trapFxKind(p) { const n = ((p && p.n) || '').toLowerCase();
  return /pit/.test(n) ? 'pit' : /spike/.test(n) ? 'spikes' : /dart|arrow|crossbow/.test(n) ? 'darts' : /pendulum|blade/.test(n) ? 'blade' : /fire|flame/.test(n) ? 'fire' : /acid/.test(n) ? 'acid' : /bear/.test(n) ? 'bear' : /trip|oil/.test(n) ? 'trip' : 'burst'; }
function playTrapFx(f) {
  if (RM) return; const T1 = tok(f.t), P = tok(f.p); if (!T1 || modeOver()) return;
  if (!isDM() && !canSee(T1)) return;
  const m = fxNow(), k = f.trap, hit = !!f.hit;
  FX.push({ k: 'trap', tk: k, t: T1.id, p: P ? P.id : null, t0: m, dur: k === 'pit' ? 1500 : k === 'darts' ? 700 : k === 'fire' ? 1100 : 900, hit });
  if (hit) {
    const after = k === 'darts' ? 300 : k === 'blade' ? 260 : 120;
    setTimeout(() => { const n = fxNow(); FXT[T1.id] = k === 'pit' ? { k: 'fall', t0: n, dur: 1400 } : k === 'trip' ? { k: 'trip', t0: n, dur: 1100 } : k === 'bear' ? { k: 'squeeze', t0: n, dur: 700 } : { k: 'shake', t0: n, dur: 520 }; dirty = true; }, after);
  } else setTimeout(() => { FXT[T1.id] = { k: 'dodge', t0: fxNow(), dur: 420 }; dirty = true; }, k === 'darts' ? 300 : 150);
  trapSfx(k, hit); dirty = true;
}
function trapSfx(k, hit) {
  if (!SND.on || !SND.init()) return; const c = SND.ctx, t = c.currentTime, out = SND.master;
  const noise = (f0, f1, q, dur, vol, type, delay) => { const s = c.createBufferSource(); s.buffer = SND.noise; const fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q; const g = c.createGain(), t0 = t + (delay || 0); fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t0); s.stop(t0 + dur + .05); };
  const tone = (f0, f1, dur, vol, type, delay) => { const o = c.createOscillator(), g = c.createGain(), t0 = t + (delay || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + .05); };
  if (k === 'pit') { noise(400, 120, .7, .35, .45, 'lowpass'); if (hit) { tone(900, 140, .7, .12, 'sine', .15); tone(90, 40, .3, .6, 'sine', .85); noise(700, 150, .8, .25, .5, 'lowpass', .85); } }
  else if (k === 'spikes') { tone(1400, 1300, .18, .12, 'square'); noise(3000, 1200, 2, .12, .4); if (hit) tone(160, 70, .14, .4, 'sine', .1); }
  else if (k === 'darts') { [0, .07, .14].forEach(d => noise(1500, 3800, 3, .2, .18, 'bandpass', d)); if (hit) tone(180, 70, .1, .35, 'sine', .3); }
  else if (k === 'blade') { noise(500, 2600, 1.4, .3, .4); if (hit) noise(2500, 7000, 1.2, .16, .45, 'bandpass', .25); }
  else if (k === 'fire') { noise(300, 1800, .6, .9, .5, 'lowpass'); noise(2000, 800, .8, .8, .2, 'bandpass', .1); }
  else if (k === 'acid') { noise(5000, 3000, .6, .9, .22, 'highpass'); [0, .15, .32].forEach(d => tone(600 + d * 400, 300, .08, .06, 'sine', d)); }
  else if (k === 'bear') { tone(1800, 1700, .12, .18, 'square'); noise(2500, 900, 2, .1, .5, 'bandpass', .02); tone(300, 120, .12, .3, 'triangle', .04); }
  else if (k === 'trip') { noise(800, 300, 1, .1, .25); if (hit) { tone(120, 50, .25, .55, 'sine', .55); noise(600, 150, .8, .2, .4, 'lowpass', .55); } }
  else { tone(660, 990, .15, .1, 'triangle'); noise(2000, 600, 1, .2, .3); }
}
// drawn inside drawFx for trap entries
function drawTrapFx(f, p, n, size, x, y, r) {
  const P = f.p && tok(f.p), z = P ? propDims(P) : [1, 1], px = P ? (P.x + z[0] / 2) * size : x, py = P ? (P.y + z[1] / 2) * size : y, pr = Math.min(z[0], z[1]) * size / 2;
  const k = f.tk;
  if (k === 'pit') { // the cover gives way: a black hole opens, dust puffs out
    const o = Math.min(1, p / .2), fade = p < .8 ? 1 : 1 - (p - .8) / .2; ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(0,0,0,.85)'; ctx.beginPath(); ctx.ellipse(px, py, pr * .9 * o, pr * .8 * o, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(120,96,70,.9)'; ctx.lineWidth = Math.max(2, pr * .12); ctx.stroke();
    ctx.fillStyle = 'rgba(190,170,140,.55)'; for (let i = 0; i < 8; i++) { const a = i / 8 * 7, d = pr * (.8 + p * 1.2); ctx.globalAlpha = fade * (1 - p) * .9; ctx.beginPath(); ctx.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, pr * (.12 + p * .25), 0, 7); ctx.fill(); }
  } else if (k === 'spikes') { // spikes shoot up out of the floor
    const up = p < .25 ? p / .25 : p < .7 ? 1 : 1 - (p - .7) / .3; ctx.fillStyle = '#d9dde4'; ctx.strokeStyle = '#3a3d44'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const sx = px - pr * .8 + i * pr * .4, sy = py - pr * .3 + j * pr * .6, h = pr * .7 * up; ctx.beginPath(); ctx.moveTo(sx - pr * .1, sy + pr * .15); ctx.lineTo(sx, sy + pr * .15 - h); ctx.lineTo(sx + pr * .1, sy + pr * .15); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  } else if (k === 'darts') { // three darts from the nearest wall
    const m = ST.table.map; let wx = x - r * 4, wy = y; let best = 1e9; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { for (let s = 1; s < 8; s++) { const c = R.cellAt(m, Math.floor(x / size) + dx * s, Math.floor(y / size) + dy * s); if (c === '#') { if (s < best) { best = s; wx = x + dx * s * size; wy = y + dy * s * size; } break; } } });
    for (let i = 0; i < 3; i++) { const q = Math.min(1, Math.max(0, (p - i * .1) / .45)); if (!q) continue; const off = (i - 1) * r * .35, tx = f.hit ? x : x + (y - wy ? 1 : 0) * r * 1.4, ty = f.hit ? y + off * .3 : y + (x - wx ? 1 : 0) * r * 1.4;
      const dx = tx - wx, dy = ty - wy, a = Math.atan2(dy, dx), qx = wx + dx * q + (dy ? off : 0), qy = wy + dy * q + (dx ? off : 0); ctx.globalAlpha = q >= 1 ? Math.max(0, 1 - (p - .55) / .45) : 1;
      ctx.save(); ctx.translate(qx, qy); ctx.rotate(a); ctx.strokeStyle = '#4a3a22'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-size * .3, 0); ctx.lineTo(0, 0); ctx.stroke(); ctx.fillStyle = '#7ad83a'; ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(-4, -2.5); ctx.lineTo(-4, 2.5); ctx.fill(); ctx.fillStyle = '#c33'; ctx.fillRect(-size * .3, -2, 5, 4); ctx.restore(); }
  } else if (k === 'blade') { // a great blade swings down across the square
    const a = -1.2 + Math.min(1, p / .5) * 2.4, piv = [px, py - pr * 2.2], L = pr * 2.6; ctx.globalAlpha = p < .75 ? 1 : 1 - (p - .75) / .25;
    ctx.strokeStyle = '#555a62'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(piv[0], piv[1]); ctx.lineTo(piv[0] + Math.sin(a) * L, piv[1] + Math.cos(a) * L); ctx.stroke();
    ctx.save(); ctx.translate(piv[0] + Math.sin(a) * L, piv[1] + Math.cos(a) * L); ctx.rotate(-a); ctx.fillStyle = '#dfe3ea'; ctx.strokeStyle = '#2a2d33'; ctx.beginPath(); ctx.moveTo(-pr * .7, 0); ctx.quadraticCurveTo(0, pr * .55, pr * .7, 0); ctx.lineTo(0, -pr * .15); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = 'rgba(230,235,240,.5)'; ctx.lineWidth = pr * .15; ctx.beginPath(); ctx.arc(piv[0], piv[1], L, Math.PI / 2 + 1.2, Math.PI / 2 - a + .1, true); ctx.stroke();
  } else if (k === 'fire') { // a roaring column of flame
    const h = p < .2 ? p / .2 : p < .75 ? 1 : 1 - (p - .75) / .25, fl = Math.sin(n / 40) * .08;
    const g = ctx.createRadialGradient(px, py, 1, px, py, pr * 2.2 * h + 1); g.addColorStop(0, 'rgba(255,240,170,.95)'); g.addColorStop(.4, 'rgba(255,140,40,.8)'); g.addColorStop(1, 'rgba(200,40,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, pr * 2.2 * h + 1, 0, 7); ctx.fill();
    for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * .35 + fl, L = pr * (1.6 + (i % 3) * .5) * h; ctx.fillStyle = i % 2 ? 'rgba(255,200,60,.85)' : 'rgba(255,110,30,.8)'; ctx.beginPath(); ctx.moveTo(px - pr * .25, py); ctx.quadraticCurveTo(px + Math.cos(a) * L * .5 - pr * .3, py + Math.sin(a) * L * .5, px + Math.cos(a) * L, py + Math.sin(a) * L); ctx.quadraticCurveTo(px + Math.cos(a) * L * .5 + pr * .3, py + Math.sin(a) * L * .5, px + pr * .25, py); ctx.fill(); }
  } else if (k === 'acid') { // green splash and bubbles
    ctx.globalAlpha = p < .7 ? 1 : 1 - (p - .7) / .3; for (let i = 0; i < 10; i++) { const a = i / 10 * 7 + .3, d = pr * (.3 + Math.min(1, p / .4) * 1.1), up = Math.sin(Math.min(1, p / .5) * Math.PI) * pr * .6; ctx.fillStyle = i % 2 ? '#9cf04a' : '#5fbf2a'; ctx.beginPath(); ctx.arc(px + Math.cos(a) * d, py + Math.sin(a) * d * .6 - up, pr * (.14 - p * .06) + 1, 0, 7); ctx.fill(); }
    if (f.hit) { ctx.strokeStyle = 'rgba(160,255,90,.7)'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + (i - 1) * r * .4, y - r * .6 - p * r * .8, r * .12, 0, 7); ctx.stroke(); } }
  } else if (k === 'bear') { // the jaws snap shut
    const c = Math.min(1, p / .18), fade = p < .7 ? 1 : 1 - (p - .7) / .3; ctx.globalAlpha = fade; ctx.strokeStyle = '#6a6e78'; ctx.lineWidth = Math.max(3, pr * .14); ctx.lineCap = 'round';
    const gap = pr * .9 * (1 - c); [[-1, 1], [1, -1]].forEach(([s]) => { ctx.beginPath(); ctx.arc(px, py + s * gap, pr * .85, s > 0 ? Math.PI + .3 : .3, s > 0 ? -.3 : Math.PI - .3); ctx.stroke();
      for (let i = -3; i <= 3; i++) { const tx = px + i * pr * .22; ctx.beginPath(); ctx.moveTo(tx, py + s * gap - s * pr * .05); ctx.lineTo(tx, py + s * gap + s * pr * .22 * -1); ctx.stroke(); } });
    if (c >= 1 && p < .35) { ctx.fillStyle = '#fff6d0'; for (let i = 0; i < 6; i++) { const a = i / 6 * 7; ctx.beginPath(); ctx.arc(px + Math.cos(a) * pr * (.9 + p), py + Math.sin(a) * pr * .3 * (1 + p * 3), 2, 0, 7); ctx.fill(); } }
  } else if (k === 'trip') { // the wire twangs taut
    const v = Math.sin(p * Math.PI * 10) * (1 - p) * pr * .25; ctx.globalAlpha = 1 - p * .6; ctx.strokeStyle = '#f2ead0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px - pr * 1.6, py); ctx.quadraticCurveTo(px, py + v, px + pr * 1.6, py); ctx.stroke();
  } else { // a click and a burst of sparks
    ctx.globalAlpha = 1 - p; ctx.fillStyle = '#ffd84a'; for (let i = 0; i < 10; i++) { const a = i / 10 * 7, d = pr * (.4 + p * 1.6); ctx.beginPath(); ctx.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, Math.max(1.5, pr * .08), 0, 7); ctx.fill(); }
    ctx.font = '900 ' + Math.max(12, Math.round(pr)) + 'px Georgia,serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#3a1a06'; ctx.strokeText('!', px, py - pr * .6 - p * pr); ctx.fillStyle = '#ffd84a'; ctx.fillText('!', px, py - pr * .6 - p * pr);
  }
}
function drawFx(size) {
  if (!FX.length) return; const n = fxNow();
  const ctrOf = id => { const t = tok(id); if (!t) return null; const z = t.sz || 1; return [(t.x + z / 2) * size, (t.y + z / 2) * size, z * size / 2]; };
  ctx.save();
  FX.forEach(f => {
    const p = Math.max(0, Math.min(1, (n - f.t0) / f.dur)); if (n < f.t0) return; const T = ctrOf(f.t); if (!T) return; const [x, y, r] = T;
    if (f.k === 'trap') { drawTrapFx(f, p, n, size, x, y, r); }
    else if (f.k === 'slash' || f.k === 'bite') { // three glowing claw-like slashes drawn across the token
      const draw = Math.min(1, p / .35), fade = p < .5 ? 1 : 1 - (p - .5) / .5; ctx.globalAlpha = fade; ctx.lineCap = 'round';
      const L = f.k === 'bite' ? [[-.7, -.5, .7, -.3], [-.7, .5, .7, .3]] : [[-1, -.75, .9, .65], [-.8, -.95, 1.05, .4], [-1.05, -.45, .65, .9]];
      L.forEach(([x1, y1, x2, y2], i) => { const q = Math.max(0, Math.min(1, draw * 1.4 - i * .2)); if (!q) return; const ex = x1 + (x2 - x1) * q, ey = y1 + (y2 - y1) * q;
        ctx.strokeStyle = 'rgba(255,60,40,.55)'; ctx.lineWidth = r * .32; ctx.beginPath(); ctx.moveTo(x + x1 * r, y + y1 * r); ctx.lineTo(x + ex * r, y + ey * r); ctx.stroke();
        ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = r * .1; ctx.beginPath(); ctx.moveTo(x + x1 * r, y + y1 * r); ctx.lineTo(x + ex * r, y + ey * r); ctx.stroke(); });
      if (f.k === 'bite') { ctx.fillStyle = '#fffbe8'; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * r * .28 - r * .1, y - r * .4); ctx.lineTo(x + i * r * .28, y - r * .4 + r * .35 * Math.min(1, p * 3)); ctx.lineTo(x + i * r * .28 + r * .1, y - r * .4); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + i * r * .28 - r * .1, y + r * .4); ctx.lineTo(x + i * r * .28, y + r * .4 - r * .35 * Math.min(1, p * 3)); ctx.lineTo(x + i * r * .28 + r * .1, y + r * .4); ctx.fill(); } }
    } else if (f.k === 'blunt' || f.k === 'impact') { // a star-burst bonk above the head
      const big = f.k === 'blunt', sc = Math.sin(Math.min(1, p / .3) * Math.PI / 2) * (1 - Math.max(0, p - .6) / .4 * .3), sy = big ? y - r * .75 : y;
      ctx.globalAlpha = p < .6 ? 1 : 1 - (p - .6) / .4; ctx.save(); ctx.translate(x, sy); ctx.rotate(p * .8); ctx.scale(sc, sc);
      const R1 = r * (big ? .75 : .55), R2 = R1 * .45; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, rr = i % 2 ? R2 : R1 * (i % 4 === 0 ? 1 : .8); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath();
      ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#c2410c'; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, R2 * .8, 0, 7); ctx.fillStyle = '#fff6d0'; ctx.fill(); ctx.restore();
      if (big) { ctx.globalAlpha = p < .7 ? 1 : 1 - (p - .7) / .3; ctx.font = '900 ' + Math.max(11, Math.round(r * .55)) + 'px Georgia,serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#3a1a06'; const ty = sy - r * .7 - p * r * .4; ctx.strokeText('BONK!', x, ty); ctx.fillStyle = '#fff1a8'; ctx.fillText('BONK!', x, ty);
        for (let i = 0; i < 3; i++) { const a = p * 9 + i * 2.1; ctx.fillStyle = '#ffe36b'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * .75, y - r * .95 + Math.sin(a) * r * .22, Math.max(2, r * .09), 0, 7); ctx.fill(); } }
    } else if (f.k === 'pierce') { // a quick thrust from the attacker's side
      const A = f.a && ctrOf(f.a); let dx = A ? x - A[0] : 1, dy = A ? y - A[1] : 0; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const q = Math.min(1, p / .25), back = r * 1.4 * (1 - q), fade = p < .5 ? 1 : 1 - (p - .5) / .5; ctx.globalAlpha = fade;
      ctx.strokeStyle = 'rgba(255,70,50,.5)'; ctx.lineWidth = r * .28; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - dx * (r * 1.5 + back), y - dy * (r * 1.5 + back)); ctx.lineTo(x - dx * back * .2, y - dy * back * .2); ctx.stroke();
      ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = r * .09; ctx.stroke();
      if (q >= 1) { ctx.fillStyle = '#fff6d0'; for (let i = 0; i < 6; i++) { const a = Math.atan2(dy, dx) + (i - 2.5) * .45; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * .35 * (1 + p), y + Math.sin(a) * r * .35 * (1 + p), Math.max(1.5, r * .06), 0, 7); ctx.fill(); } }
    } else if (f.k === 'swing') { // a grey whoosh arc that sweeps past
      const A = f.a && ctrOf(f.a), base = A ? Math.atan2(y - A[1], x - A[0]) : 0; ctx.globalAlpha = 1 - p; ctx.strokeStyle = 'rgba(230,235,240,.85)'; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { ctx.lineWidth = Math.max(1.5, r * (.12 - i * .03)); ctx.beginPath(); ctx.arc(x, y, r * (1.25 + i * .15), base + Math.PI / 2 - 1.1 + p * 1.6, base + Math.PI / 2 - .4 + p * 1.6); ctx.stroke(); }
    } else if (f.k === 'kill') { ctx.globalAlpha = (1 - p) * .8; ctx.fillStyle = 'rgba(200,30,30,.6)'; ctx.beginPath(); ctx.arc(x, y, r * (1 + p * 1.2), 0, 7); ctx.fill(); }
    else if (f.k === 'arrow' || f.k === 'stone' || f.k === 'throw') { // the missile in flight
      const A = ctrOf(f.a); if (!A) return; const fly = f.hit ? f.dur : f.dur - 260; const q = Math.min(1.6, (n - f.t0) / fly);
      let tx = x, ty = y; if (!f.hit) { const sd = (f.t.charCodeAt(0) % 2 ? 1 : -1); tx = x + (y - A[1]) / (Math.hypot(x - A[0], y - A[1]) || 1) * r * 1.2 * sd; ty = y - (x - A[0]) / (Math.hypot(x - A[0], y - A[1]) || 1) * r * 1.2 * sd; }
      const px = A[0] + (tx - A[0]) * q, py = A[1] + (ty - A[1]) * q - Math.sin(Math.min(1, q) * Math.PI) * (f.k === 'arrow' ? r * .4 : r * .8), ang = Math.atan2(ty - A[1], tx - A[0]);
      ctx.globalAlpha = q > 1 ? Math.max(0, 1 - (q - 1) / .6) : 1; ctx.save(); ctx.translate(px, py);
      if (f.k === 'arrow') { ctx.rotate(ang); const L = Math.max(14, size * .55); ctx.strokeStyle = '#6b4426'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(0, 0); ctx.stroke(); ctx.fillStyle = '#d8dde4'; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-5, -4); ctx.lineTo(-5, 4); ctx.fill(); ctx.fillStyle = '#f4f0e6'; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(-L - 6, -4); ctx.lineTo(-L + 4, 0); ctx.lineTo(-L - 6, 4); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-L - 4, 0); ctx.lineTo(-L - 26, 0); ctx.stroke(); }
      else if (f.k === 'stone') { ctx.fillStyle = '#8a8478'; ctx.strokeStyle = '#2a2620'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, Math.max(3, size * .1), 0, 7); ctx.fill(); ctx.stroke(); }
      else { ctx.rotate(q * 14); ctx.strokeStyle = '#c0c4cc'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-size * .2, 0); ctx.lineTo(size * .2, 0); ctx.stroke(); ctx.strokeStyle = '#6b4426'; ctx.beginPath(); ctx.moveTo(-size * .2, 0); ctx.lineTo(-size * .08, 0); ctx.stroke(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}
// combat sounds, made on the fly like the ambience
function sfx(k) {
  if (!SND.on || !SND.init()) return; const c = SND.ctx, t = c.currentTime, out = SND.master;
  const noise = (f0, f1, q, dur, vol, type, delay) => { const s = c.createBufferSource(); s.buffer = SND.noise; const fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q; const g = c.createGain(); const t0 = t + (delay || 0); fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(.03, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t0); s.stop(t0 + dur + .05); };
  const tone = (f0, f1, dur, vol, type, delay) => { const o = c.createOscillator(), g = c.createGain(), t0 = t + (delay || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + .008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + .05); };
  if (k === 'slash') { noise(2500, 7000, 1.2, .16, .5, 'bandpass'); tone(2600, 2400, .35, .07, 'triangle', .02); tone(3900, 3700, .25, .04, 'sine', .02); noise(600, 200, .8, .12, .25, 'lowpass', .05); }
  else if (k === 'bonk') { tone(220, 60, .22, .6, 'sine'); noise(900, 200, .7, .12, .45, 'lowpass'); tone(880, 860, .12, .06, 'square', .01); }
  else if (k === 'stab') { noise(1800, 500, 1.5, .1, .45); tone(160, 70, .14, .4); }
  else if (k === 'chomp') { noise(700, 300, 1, .08, .5); noise(600, 250, 1, .08, .45, 'bandpass', .12); tone(120, 60, .1, .3); }
  else if (k === 'thunk') { tone(180, 70, .12, .5); noise(1500, 400, 2, .06, .35); }
  else if (k === 'fly') { noise(1200, 3500, 3, .28, .22); }
  else if (k === 'ping') { tone(1320, 1310, .5, .12, 'sine'); tone(1980, 1960, .4, .06, 'sine', .08); }
  else if (k === 'talk') { [0, .09, .18].forEach((d, i) => tone(420 + i * 90, 380 + i * 80, .07, .05, 'triangle', d)); }
  else if (k === 'swoosh') { noise(500, 2600, 1.4, .18, .35); noise(2600, 500, 1.4, .2, .3, 'bandpass', .16); }
}
/* ---------- talking heads: when someone speaks in character, a dialogue box with their portrait pops up for everyone ---------- */
const HEADS = { q: [], seen: null, cur: null, timer: 0 };
// the narrator's portrait: an open book pouring out light above a little winding trail
const NARR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><radialGradient id="nb" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#3b4f86"/><stop offset="1" stop-color="#141c36"/></radialGradient><linearGradient id="nr" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></linearGradient></defs>
<rect width="96" height="96" fill="url(#nb)"/>
<path d="M48 48L20 4h14zM48 48L42 0h12zM48 48L62 2h12zM48 48L84 10l4 9zM48 48L8 18l4-8z" fill="url(#nr)"/>
<circle cx="48" cy="44" r="16" fill="#fff3c4" opacity=".35"/><circle cx="48" cy="46" r="8" fill="#fffbe6" opacity=".6"/>
<path d="M0 78q24-10 48 0t48 0v18H0z" fill="#3f7a3a"/><path d="M0 84q24-8 48 0t48 0v12H0z" fill="#356a32"/>
<path d="M26 96C34 91 64 90 58 86S38 80 47 76L50 76C45 79 66 82 63 86S48 92 70 96Z" fill="#dcc183" stroke="#8a6a32" stroke-width="1.2" stroke-linejoin="round"/><path d="M48 95C46 91 60 89 56 86S44 81 48.5 77" fill="none" stroke="#b8965a" stroke-width="1" stroke-dasharray="2 3"/>
<path d="M48 70c-8-5-18-6-28-4v-18c10-2 20-1 28 4z" fill="#f6ecd0" stroke="#3a2a14" stroke-width="2" stroke-linejoin="round"/><path d="M48 70c8-5 18-6 28-4v-18c-10-2-20-1-28 4z" fill="#efe2bf" stroke="#3a2a14" stroke-width="2" stroke-linejoin="round"/>
<path d="M24 54c7-1 14 0 20 3M24 59c7-1 14 0 20 3M52 57c6-3 13-4 20-3M52 62c6-3 13-4 20-3" fill="none" stroke="#a89060" stroke-width="1.3"/>
<path d="M20 66c10-2 20-1 28 4 8-5 18-6 28-4v3c-10-2-20-1-28 4-8-5-18-6-28-4z" fill="#7a3a1c" stroke="#3a2a14" stroke-width="1.5"/>
<circle cx="30" cy="30" r="1.4" fill="#fff"/><circle cx="66" cy="26" r="1.2" fill="#fff"/><circle cx="58" cy="14" r="1" fill="#fff"/><circle cx="38" cy="16" r="1" fill="#fff"/></svg>`;
function tokPortrait(t) {
  if (typeof t.img === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(t.img)) return '<img src="' + t.img + '" alt="">';
  const k = t.icon !== 'letters' && window.tokIconKey && tokIconKey(t); if (k) return iconSvg(k);
  return '<span class="th-l">' + esc(t.glyph || (t.name || '?')[0]) + '</span>';
}
function headsWatch() {
  if (!ST.log) return; if (!HEADS.seen) { HEADS.seen = new Set(ST.log.map(e => e.id)); return; }
  ST.log.forEach(e => { if (!e.id || HEADS.seen.has(e.id)) return; HEADS.seen.add(e.id);
    if (e.k === 'narr' && e.text && Date.now() - (e.t || 0) < 20000 && !UI.noHeads) { HEADS.q.push({ name: 'Narrator', pic: NARR_SVG, text: e.text, col: '#1c2a4a', narr: true }); return; }
    if ((e.k !== 'npc' && e.k !== 'say') || e.emote || !e.text || Date.now() - (e.t || 0) > 20000 || UI.noHeads) return;
    const t = e.tok && tok(e.tok); if (t && !canSee(t) && e.k === 'npc') { HEADS.q.push({ name: 'A voice', pic: '<span class="th-l">?</span>', text: e.text, col: '#8a7a5a' }); return; }
    HEADS.q.push({ tok: t && canSee(t) ? t.id : null, name: e.who || (t && t.name) || 'Someone', pic: t ? tokPortrait(t) : '<span class="th-l">' + esc((e.who || '?')[0]) + '</span>', text: e.text, col: t ? (t.color || sideCol(t.side)) : '#8a7a5a' }); });
  if (!HEADS.cur && HEADS.q.length) headShow(HEADS.q.shift());
}
function headShow(h) {
  HEADS.cur = h; setTimeout(renderBubbles, 0); let el = document.getElementById('talkHead');
  if (!el) { el = document.createElement('div'); el.id = 'talkHead'; el.className = 'talkhead'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-live', 'polite'); el.addEventListener('click', headNext); document.body.appendChild(el); }
  el.classList.toggle('narr', !!h.narr);
  el.innerHTML = '<div class="th-pic" style="--c:' + esc(h.col) + '">' + h.pic + '</div><div class="th-body"><div class="th-name">' + esc(h.name) + '</div><div class="th-text"></div><div class="th-more">Click here to continue</div></div>';
  el.classList.remove('out'); el.hidden = false;
  const box = el.querySelector('.th-text'), txt = h.text; let i = 0;
  clearInterval(HEADS.type); if (RM) box.textContent = txt; else HEADS.type = setInterval(() => { i = Math.min(txt.length, i + 2); box.textContent = txt.slice(0, i); if (i >= txt.length) clearInterval(HEADS.type); }, 22);
  if (SND.on && SND.ctx) sfx('talk');
  clearTimeout(HEADS.timer); HEADS.timer = setTimeout(headNext, Math.max(6000, 2500 + txt.length * 70));
}
function headNext() {
  const el = document.getElementById('talkHead'); clearTimeout(HEADS.timer); clearInterval(HEADS.type);
  if (HEADS.q.length) return headShow(HEADS.q.shift());
  HEADS.cur = null; setTimeout(renderBubbles, 0); if (el) { el.classList.add('out'); setTimeout(() => { if (!HEADS.cur && el) el.hidden = true; }, 350); }
}
setInterval(() => { try { headsWatch(); } catch (e) { /* ignore */ } }, 200);
/* ---------- ping: Alt-click (or the ping tool) sends a ripple everyone sees, with a chime ---------- */
const PINGS = []; let pingSeen = null;
function sendPing(x, y) {
  if (!ST.table || modeOver()) return; const me = myPCs()[0];
  const col = isDM() ? '#f2c94c' : (me && me.color) || '#7fe0cf';
  write('table/main', 'update', { ping: { x, y, col, who: isDM() ? 'DM' : (me ? me.name : 'Player'), t: Date.now(), id: R.uid() } });
}
function pingWatch() {
  if (!ST.table) return; const p = ST.table.ping; if (pingSeen === null) { pingSeen = (p && p.id) || ''; return; } if (!p || !p.id) return; if (p.id === pingSeen) return; pingSeen = p.id;
  if (Date.now() - (p.t || 0) > 6000 || modeOver()) return;
  PINGS.push({ x: p.x, y: p.y, col: p.col, who: p.who, t0: fxNow() }); dirty = true; sfx('ping');
}
function drawPings(size) {
  if (!PINGS.length) return; const n = fxNow(); ctx.save();
  for (let i = PINGS.length - 1; i >= 0; i--) { const P = PINGS[i], age = (n - P.t0) / 1800; if (age >= 1) { PINGS.splice(i, 1); continue; }
    const cx = (P.x + .5) * size, cy = (P.y + .5) * size;
    for (let k = 0; k < 3; k++) { const a = age * 1.6 - k * .22; if (a <= 0 || a >= 1) continue; ctx.globalAlpha = 1 - a; ctx.strokeStyle = P.col; ctx.lineWidth = 4 * (1 - a) + 1; ctx.beginPath(); ctx.arc(cx, cy, size * (.3 + a * 1.6), 0, 7); ctx.stroke(); }
    ctx.globalAlpha = Math.min(1, (1 - age) * 2); ctx.fillStyle = P.col; ctx.beginPath(); ctx.arc(cx, cy, size * .16, 0, 7); ctx.fill();
    ctx.font = '700 ' + Math.max(11, Math.round(size * .3)) + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(P.who, cx, cy - size * .55); ctx.fillStyle = '#fff'; ctx.fillText(P.who, cx, cy - size * .55); }
  ctx.restore();
}
setInterval(() => { try { pingWatch(); } catch (e) { /* ignore */ } }, 150);
/* ---------- take back the last roll: a snapshot of everyone it touched, restorable for 30 seconds ---------- */
let UNDO = null;
function undoPrep(label, ids) { UNDO = { label, snaps: [...new Set(ids)].map(id => tok(id)).filter(Boolean).map(t => clone(t)), t: Date.now(), map: null }; }
function undoKeepMap() { if (UNDO && ST.table && ST.table.map) UNDO.map = ST.table.map.cells; }
const undoOk = () => UNDO && Date.now() - UNDO.t < 30000 && !modeOver();
/* ---------- quick bar: the acting character's attacks, spells and moves, one tap each ---------- */
function renderQuickBar() {
  const host = document.querySelector('.mapcol'); if (!host) return; let el = document.getElementById('quickBar');
  const c = cb() || {}; let a = null;
  if (!modeOver() && ST.table) { if (c.on) { const t = tok(curId()); if (t && canCtl(t) && isB(t) && !t.dead) a = t; } else { const t = tok(UI.sel); const mine = t && canCtl(t) && isB(t) && t.kind === 'pc' && !t.off ? t : (!isDM() ? myPCs().find(x => isB(x) && !x.off) : null); a = mine || null; } }
  if (!a || UI.mode === 'place') { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'quickBar'; el.className = 'quickbar'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Quick actions'); host.appendChild(el); }
  const e0 = econ(a), ts = e0.ts, can = (!c.on || ts.act > 0) && !BR.down(a), conf = UI.qbConfirm && Date.now() - UI.qbConfirm.t < 4000 ? UI.qbConfirm.k : '';
  const b = (act, lab, sub, attrs, dis, cls, on) => '<button class="qb' + (cls ? ' ' + cls : '') + (on ? ' on' : '') + '" data-a="' + act + '" ' + (attrs || '') + (on ? ' aria-pressed="true"' : '') + (dis ? ' disabled' : '') + '><b>' + esc(lab) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>';
  let h = '<span class="qb-who">' + esc(a.name) + '</span><button class="qb-arr l" data-d="-1" title="More to the left">&#9664;</button><div class="qb-scroll">', tail = '';
  if (c.on) {
    const aiming = UI.mode === 'attack' && UI.atk && UI.atk.casterId === a.id ? UI.atk.atk.n : null, casting = UI.mode === 'target' && UI.tgt && UI.tgt.casterId === a.id && UI.tgt.act ? UI.tgt.act.pi : null;
    BR.weapons(a).forEach((w, i) => { const on = aiming === w.n; h += b('qbAtk', on ? 'Aiming…' : w.n, on ? 'pick a target · click to cancel' : w.dmg + (w.bow ? ' · shoot' : ''), 'data-id="' + esc(a.id) + '" data-i="' + i + '"', !can && !on, 'atk', on); });
    ((a.spells && a.spells.prep) || []).forEach((p, pi) => { if (p.used) return; const on = casting === pi, ask = conf === 'cast' + pi; h += b('qbCast', on ? 'Casting…' : ask ? 'Cast ' + p.n + '?' : p.n, on ? 'pick targets · click to cancel' : ask ? 'click again to cast' : 'spell', 'data-id="' + esc(a.id) + '" data-v="' + pi + '"', !can && !on, 'spl', on || ask); });
    const ran = !!ts.ran, canUnrun = ran && (ts.mv | 0) <= R.speedNow(a);
    h += b('qbRun', ran ? 'Running' : 'Run', ran ? (canUnrun ? 'click to undo' : 'already moved too far') : 'double move', 'data-id="' + esc(a.id) + '"', ran ? !canUnrun : !can, '', ran);
    tail = b('qbEnd', conf === 'end' ? 'End turn?' : 'End turn', conf === 'end' ? 'click again to confirm' : '', '', false, 'end', conf === 'end');
  } else {
    h += b('bSearch', 'Search', 'secret doors', 'data-v="doors" data-id="' + esc(a.id) + '"') + b('bSearch', 'Traps', 'search', 'data-v="traps" data-id="' + esc(a.id) + '"') + b('bListen', 'Listen', 'at a door', 'data-id="' + esc(a.id) + '"');
  }
  if (((h.split('<div class="qb-scroll">')[1] || '').match(/class="qb[ "]/g) || []).length % 2) h += '<span class="qb-pad" aria-hidden="true"></span>'; // keep whole pages of two
  h += '</div><button class="qb-arr r" data-d="1" title="More to the right">&#9654;</button>' + tail;
  if (el.dataset.h !== h) { const old = el.querySelector('.qb-scroll'), sl = old ? old.scrollLeft : 0; el.dataset.h = h; el.innerHTML = h; const sc = el.querySelector('.qb-scroll'); sc.scrollLeft = sl; qbEdges(sc); }
  if (!el.dataset.drag) { el.dataset.drag = '1'; qbDragSetup(el); }
}
// the buttons slide like a carousel when they don't all fit: drag them with the mouse or a finger
function qbEdges(sc) { if (!sc) return; const more = sc.scrollWidth > sc.clientWidth + 2, l = more && sc.scrollLeft > 2, r = more && sc.scrollLeft < sc.scrollWidth - sc.clientWidth - 2; sc.classList.toggle('fl', l); sc.classList.toggle('fr', r); const bar = sc.parentElement; if (bar) { bar.classList.toggle('qb-more', more); bar.classList.toggle('qb-l', l); bar.classList.toggle('qb-r', r); } }
function qbDragSetup(el) {
  let D = null;
  el.addEventListener('pointerdown', e => { const sc = e.target.closest('.qb-scroll'); if (!sc || e.button !== 0) return; D = { sc, x: e.clientX, sl: sc.scrollLeft, moved: false, id: e.pointerId }; });
  el.addEventListener('pointermove', e => { if (!D) return; const dx = e.clientX - D.x; if (!D.moved && Math.abs(dx) > 6) { D.moved = true; try { D.sc.setPointerCapture(D.id); } catch (x) { /* fine */ } D.sc.classList.add('drag'); } if (D.moved) { D.sc.scrollLeft = D.sl - dx; qbEdges(D.sc); } });
  // two buttons per page: dragging, the arrows and the wheel all land on a whole page
  const page = (sc, n) => { const w = sc.clientWidth || 1, max = Math.max(0, Math.ceil(sc.scrollWidth / w - 0.01) - 1); n = Math.max(0, Math.min(max, n)); if (sc.scrollTo) sc.scrollTo({ left: n * w, behavior: 'smooth' }); else sc.scrollLeft = n * w; setTimeout(() => qbEdges(sc), 380); };
  const end = () => { if (D && D.moved) { const sc = D.sc, w = sc.clientWidth || 1, dx = sc.scrollLeft - D.sl; sc.classList.remove('drag'); sc.dataset.justDragged = '1'; setTimeout(() => { delete sc.dataset.justDragged; }, 50); const p0 = Math.round(D.sl / w); page(sc, Math.abs(dx) > w * 0.18 ? p0 + Math.sign(dx) : p0); } D = null; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  // a drag is not a click
  el.addEventListener('click', e => { const sc = e.target.closest('.qb-scroll'); if (sc && sc.dataset.justDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  el.addEventListener('click', e => { const ar = e.target.closest('.qb-arr'); if (!ar) return; e.stopPropagation(); e.preventDefault(); const sc = el.querySelector('.qb-scroll'); if (!sc) return; page(sc, Math.round(sc.scrollLeft / (sc.clientWidth || 1)) + (+ar.dataset.d || 1)); });
  el.addEventListener('scroll', e => { if (e.target.classList && e.target.classList.contains('qb-scroll')) qbEdges(e.target); }, true);
  el.addEventListener('wheel', e => { const sc = el.querySelector('.qb-scroll'); if (!sc || sc.scrollWidth <= sc.clientWidth) return; e.preventDefault(); e.stopPropagation(); const now = Date.now(), d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d || now - (sc._wt || 0) < 260) return; sc._wt = now; page(sc, Math.round(sc.scrollLeft / (sc.clientWidth || 1)) + Math.sign(d)); }, { passive: false });
}
/* ---------- the party stash: shared loot nobody has claimed yet ---------- */
const stash = () => Object.assign({ gold: 0, items: [] }, (ST.table && ST.table.stash) || {});
function stashHtml(t) {
  const S0 = stash(), party = allToks().filter(o => o.kind === 'pc' && !o.dead && !o.hire);
  let h = '<h3>Party stash</h3><div class="card" style="padding:8px 10px">';
  h += '<div class="row" style="align-items:center;gap:6px;flex-wrap:wrap"><b>' + (S0.gold || 0) + ' gp</b><input type="number" id="stGold" value="10" min="1" style="width:76px" aria-label="Gold"><button class="btn sm" data-a="stashGold" data-v="in">Put in</button><button class="btn sm" data-a="stashGold" data-v="out">Take out</button>' + ((S0.gold | 0) && party.length > 1 ? '<button class="btn sm" data-a="stashSplit">Split evenly (' + party.length + ')</button>' : '') + '</div>';
  h += (S0.items || []).length ? '<div class="log" style="margin-top:6px">' + S0.items.map(i => '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1">' + esc(i.n) + (i.qty > 1 ? ' ×' + i.qty : '') + (i.from ? ' <span class="small muted">from ' + esc(i.from) + '</span>' : '') + '</span><button class="btn sm" data-a="stashTake" data-id="' + esc(i.id) + '">Take</button></div>').join('') + '</div>' : '<p class="small muted" style="margin:6px 0 0">Empty. Use → Stash on any item to share it with the party.</p>';
  return h + '</div>';
}
/* ---------- campaign backup: everything in one file, and back again ---------- */
function bkData() { return { app: 'trails-and-tales', v: 1, saved: new Date().toISOString(), table: clone(ST.table), tokens: clone(ST.tokens), journal: clone(ST.jr || {}), maps: clone(ST.maps || {}), log: clone((ST.log || []).slice(-200)) }; }
function bkDownload() {
  const d = bkData(), name = ((ST.table && ST.table.campaign && ST.table.campaign.name) || 'campaign').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'campaign';
  const blob = new Blob([JSON.stringify(d)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Campaign saved to your downloads.');
}
function bkLoad(d) {
  if (!d || d.app !== 'trails-and-tales' || !d.table || !d.tokens) return toast('That isn\'t a Trails & Tales campaign file.');
  write('table/main', 'set', d.table);
  Object.keys(ST.tokens).forEach(id => { if (!d.tokens[id]) write('tokens/' + id, 'delete'); });
  Object.keys(d.tokens).forEach(id => write('tokens/' + id, 'set', d.tokens[id]));
  Object.keys(d.journal || {}).forEach(id => { const j = Object.assign({}, d.journal[id]); delete j.id; jrPut(id, j); });
  Object.keys(d.maps || {}).forEach(id => { if (!ST.maps[id]) { ST.maps[id] = d.maps[id]; if (ST.live && ST.db) ST.db.doc('maps/' + id).set(d.maps[id]).catch(() => { /* skip */ }); } }); if (!ST.live) mapsLocalSave();
  staticKey = ''; addLog({ k: 'sys', head: '📦 The campaign was restored from a backup saved ' + (d.saved ? new Date(d.saved).toLocaleString() : 'earlier') + '.' }); render();
}
document.addEventListener('change', e => { if (e.target && e.target.id === 'bkFile' && e.target.files && e.target.files[0]) { const f = e.target.files[0]; if (!isDM()) return; const rd = new FileReader(); rd.onload = () => { try { const d = JSON.parse(rd.result); if (!d || d.app !== 'trails-and-tales') return toast('That isn\'t a Trails & Tales campaign file.'); UI.bkPending = d; render(); } catch (err) { toast('Couldn\'t read that file.'); } }; rd.readAsText(f); e.target.value = ''; } });
/* ---------- "Previously on…": a read-aloud recap on everyone's screen at the start of a session ---------- */
let cineSeen = null;
function cineWatch() {
  if (!ST.table) return; const c = ST.table.cine; if (cineSeen === null) { cineSeen = (c && c.id) || ''; return; } if (!c || !c.id) return; if (c.id === cineSeen) return; cineSeen = c.id;
  if (Date.now() - (c.t || 0) > 120000) return; cineShow(c);
}
function cineShow(c) {
  let el = document.getElementById('cine'); if (!el) { el = document.createElement('div'); el.id = 'cine'; el.className = 'cine'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); el.addEventListener('click', e => { if (e.target === el || (e.target.dataset && e.target.dataset.cine === 'x')) el.remove(); }); }
  el.innerHTML = '<div class="cine-card"><div class="cine-h">' + esc(c.title || 'Previously on…') + '</div>' + (c.camp ? '<div class="cine-c">' + esc(c.camp) + '</div>' : '') + '<div class="cine-t">' + esc(c.text).split(/\n{2,}/).map(p => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('') + '</div><button class="btn pri" data-cine="x">Continue the adventure</button></div>';
  if (SND.on && SND.ctx) sfx('ping');
}
setInterval(() => { try { cineWatch(); } catch (e) { /* ignore */ } }, 400);
/* ---------- combat flow ---------- */
function startCombat() {
  if (sysC()) return startCombatC();
  if (sysB()) return startCombatB();
  const list = toks().filter(t => !t.dead);
  if (!list.length) return toast('Put some tokens on the map first.');
  const order = list.map(t => ({ id: t.id, init: Math.round(R.rollInit(t) * 100) / 100 })).sort((a, b) => b.init - a.init);
  list.forEach(t => { const n = clone(t); n.ts = R.freshTs(); saveTok(t, n); });
  const first = tok(order[0].id); const f2 = clone(first); R.startTurn(f2); saveTok(first, f2);
  write('table/main', 'update', { combat: { on: true, order, idx: 0, round: 1 } });
  addLog({ k: 'sys', head: 'Roll for initiative! ' + order.map(o => (tok(o.id) || {}).name + ' ' + Math.floor(o.init)).join(' · ') });
  addLog({ k: 'sys', head: 'Round 1 · ' + first.name + '\'s turn' });
}
function nextTurn() {
  const c = clone(cb()); if (!c.on || !c.order.length) return;
  const cur = tok(curId()); if (cur) { const n = clone(cur); R.endTurn(n);
    [['Spent', 'might', 'gets their breath back'], ['Dazed', 'mental', 'snaps out of it'], ['Hesitating', null, 'is ready to fight again']].forEach(([cn, pk, say]) => { if (!R.has(n, cn)) return; const sc = n.conds.find(c => c.n === cn); sc.v = (sc.v | 0) - 1;
      if (sc.v <= 0) { R.remC(n, cn); if (pk && n.cl && n.cls === 'classless') n.cl[pk] = Math.max(n.cl[pk] | 0, Math.floor(BR.CL.max(n)[pk] / 2)); addLog({ k: 'sys', head: n.name + ' ' + say + (pk && n.cl && n.cls === 'classless' ? ': ' + pk[0].toUpperCase() + pk.slice(1) + ' ' + n.cl[pk] + '.' : '.') }); } });
    saveTok(cur, n); }
  let tries = 0;
  do { c.idx++; if (c.idx >= c.order.length) { c.idx = 0; c.round++; if (sysB()) bfNewRound(c); clkAdd(roundSec() / 60); } tries++; }
  while (tries <= c.order.length && (!tok(c.order[c.idx].id) || tok(c.order[c.idx].id).dead));
  write('table/main', 'update', { combat: c });
  const nx = tok(c.order[c.idx].id);
  if (nx) {
    const n = clone(nx); R.startTurn(n); n.ts.k = c.round + ':' + n.id; if (R.has(n, 'Charging')) R.remC(n, 'Charging');
    if (isB(n)) { if (R.has(n, 'Hasted')) n.ts.act = 2; if (R.has(n, 'Slowed') && c.round % 2 === 0) { n.ts.act = 0; addLog({ k: 'sys', head: n.name + ' is slowed: no attack this round.' }); }
      if (R.has(n, 'Entangled') && ((n.abil && n.abil.str >= 13) || bfHD(n) >= 4)) { const sv = BR.save(n, 0, 0, 'dodge'); if (sv.ok) { R.remC(n, 'Entangled'); R.addC(n, timed('Webbed', 1, null, 'Web')); } addLog({ k: 'roll', head: n.name + ' strains against the web · ' + sv.text + (sv.ok ? ' · pulls partly free (half speed)' : ' · still stuck'), lines: [], cls: sv.ok ? 'hit' : 'miss' }); } }
    const lost = c.round === 1 && c.order[c.idx].skip; if (lost) { n.ts.act = 0; n.ts.mv = 999; } saveTok(nx, n); if (lost) addLog({ k: 'sys', head: nx.name + ' failed the DEX save and loses this first turn.' });
    addLog({ k: 'sys', head: (c.idx === 0 ? 'Round ' + c.round + ' · ' : '') + nx.name + '\'s turn' + (nx.kind === 'pc' && !isC(nx) && !isB(nx) && nx.hp <= 0 && !nx.dead && !R.has(nx, 'Stable') ? ' (death save!)' : isC(nx) && R.has(nx, 'Critical Damage') ? ' (crawling, needs a bandage!)' : '') });
    UI.sel = nx.id; UI.riders = {};
  }
}
function endCombat() {
  write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1, roster: [] } });
  toks().forEach(t0 => { if (R.has(t0, 'Charging') || R.has(t0, 'Surprised')) { const t = clone(t0); R.remC(t, 'Charging'); R.remC(t, 'Surprised'); saveTok(t0, t); } });
  if (CLON) toks().forEach(t0 => { if (!t0.cl && !R.has(t0, 'Off Balance') && !R.has(t0, 'Spent') && !R.has(t0, 'Dazed')) return; const t = clone(t0); R.remC(t, 'Off Balance');
    if (R.has(t, 'Spent')) { R.remC(t, 'Spent'); if (t.cl && t.cls === 'classless') t.cl.might = Math.max(t.cl.might | 0, Math.floor(BR.CL.max(t).might / 2)); }
    if (R.has(t, 'Dazed')) { R.remC(t, 'Dazed'); if (t.cl && t.cls === 'classless') t.cl.mental = Math.max(t.cl.mental | 0, Math.floor(BR.CL.max(t).mental / 2)); }
    if (t.cl) { t.cl.wear = false; if (t.cl.conv) t.cl.mw = Math.max(0, (t.ac | 0) - 11); } saveTok(t0, t); });
  addLog({ k: 'sys', head: 'Combat ends' + (CLON ? ' · gear wear comes back' : '') });
}
function addToInit(id) {
  const c = clone(cb()); if (!c.on) return;
  if (c.order.some(o => o.id === id)) return toast('Already in the order.');
  const t = tok(id); const mate = c.order.find(o => tok(o.id) && tok(o.id).id !== id && initGroup(tok(o.id)) === initGroup(t));
  const init = mate ? mate.init - 1e-5 : Math.round((isB(t) ? BR.init(t).total + Math.random() / 1000 : R.rollInit(t)) * 1000) / 1000;
  const curT = c.order[c.idx];
  c.order.push({ id, init }); c.order.sort((a, b) => b.init - a.init); c.roster = (c.roster || []).filter(x => x !== id).concat([id]);
  c.idx = c.order.indexOf(curT);
  write('table/main', 'update', { combat: c });
  addLog({ k: 'sys', head: t.name + ' joins the fight (initiative ' + Math.floor(init) + ')' });
}
function removeTok(id) {
  const c = clone(cb());
  if (c.on) { const curT = c.order[c.idx]; c.order = c.order.filter(o => o.id !== id); c.idx = Math.max(0, c.order.indexOf(curT)); if (c.idx < 0) c.idx = 0; write('table/main', 'update', { combat: c }); }
  write('tokens/' + id, 'delete');
  if (UI.sel === id) UI.sel = null;
}
function freeSpot(near, sz) {
  const m = ST.table.map, occ = R.occ(toks());
  const ok = (x, y) => R.cells({ x, y, sz }).every(([a, b]) => !R.blocked(m, a, b) && !occ[a + ',' + b]);
  const [sx, sy] = near || [1, 1];
  for (let r = 0; r < Math.max(m.w, m.h); r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; if (ok(sx + dx, sy + dy)) return [sx + dx, sy + dy]; }
  return [1, 1];
}

/* ================= canvas ================= */
const cv = $('#map'), ctx = cv.getContext ? cv.getContext('2d') : null;
let staticCache = null, staticKey = '', dirty = true;
function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }
function fitCs() {
  const m = ST.table && ST.table.map; if (!m) return 40;
  const sc = $('#mapScroll'); const w = (sc.clientWidth || 800) - 36, h = (sc.clientHeight || 600) - 36;
  return Math.max(22, Math.min(58, Math.floor(Math.min(w / m.w, h / m.h))));
}
function cs() { if (!UI.cs) UI.cs = fitCs(); return UI.cs; }
function pxRatio(W, H) { const d = window.devicePixelRatio || 1; return Math.max(.75, Math.min(d, Math.sqrt(12e6 / Math.max(1, W * H)))); }
/* ---- map looks: a style for the whole map (floor + walls), and floors you can paint square by square ---- */
const STYLES = {
  stone: { n: 'Dungeon stone', floor: 'stone', wall: 'stone' },
  cave: { n: 'Cave', floor: 'cave', wall: 'cave' },
  wood: { n: 'Wooden building', floor: 'w', wall: 'wood' },
  town: { n: 'Town (brick & cobble)', floor: 'c', wall: 'brick' },
  grass: { n: 'Forest & fields', floor: 'g', wall: 'hedge' },
  desert: { n: 'Desert', floor: 'a', wall: 'sandstone' },
  snow: { n: 'Snow & ice', floor: 'n', wall: 'ice' },
  swamp: { n: 'Swamp', floor: 'm', wall: 'swampwood' },
  bright: { n: 'Bright dungeon (colorful)', floor: 'f', wall: 'bright', bright: true }
};
const FLOORS = { w: 'Wood planks', c: 'Cobblestone', d: 'Dirt', g: 'Grass', a: 'Sand', n: 'Snow', m: 'Mud', f: 'Flagstones', t: 'Checker tiles', r: 'Red carpet', x: 'Blue mosaic' };
const styleOf = m => STYLES[m.theme] || STYLES.stone;
function drawFloor(g, kind, x, y, px, py, size) {
  const r = hash(x, y), r2 = hash(y * 7 + 3, x * 5 + 1);
  if (kind === 'stone') { g.fillStyle = `hsl(${70 + r * 40},${6 + r * 5}%,${33 + r * 7}%)`; g.fillRect(px, py, size, size); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(px + 2, py + 2, size - 4, 2); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(px + 2, py + size - 4, size - 4, 2); return; }
  if (kind === 'cave') { g.fillStyle = `hsl(${28 + r * 12},${12 + r * 6}%,${27 + r * 6}%)`; g.fillRect(px, py, size, size); g.fillStyle = 'rgba(0,0,0,.14)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(px + hash(x + i, y * 3) * size, py + hash(x * 3, y + i) * size, size * (.06 + hash(i, x + y) * .08), 0, 7); g.fill(); } return; }
  if (kind === 'f') { // bright flagstones: one warm slab a square, a few split in two
    const r3 = hash(y * 5 + 9, x * 3 + 4); g.fillStyle = 'hsl(32,20%,58%)'; g.fillRect(px, py, size, size);
    const slab = (sx, sy, w, h, k) => { const rr = hash(x * 7 + k, y * 5 + k * 3); g.fillStyle = `hsl(${30 + rr * 18},${24 + rr * 12}%,${66 + rr * 10}%)`; g.fillRect(sx + .6, sy + .6, w - 1.2, h - 1.2); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(sx + 2, sy + 2, w - 4, 1.2); };
    if (r3 < .25) { slab(px, py, size / 2, size, 1); slab(px + size / 2, py, size / 2, size, 2); } else if (r3 < .4) { slab(px, py, size, size / 2, 1); slab(px, py + size / 2, size, size / 2, 2); } else slab(px, py, size, size, 0);
    if (r > .9) { g.strokeStyle = 'rgba(100,65,40,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + size * .2, py + size * .3); g.lineTo(px + size * .5, py + size * .45); g.lineTo(px + size * .65, py + size * .8); g.stroke(); }
    return; }
  if (kind === 't') { // cream and teal checker tiles
    const q = size / 2; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const dark = (x * 2 + i + y * 2 + j) % 2, rr = hash(x * 2 + i, y * 2 + j);
      g.fillStyle = dark ? `hsl(${176 + rr * 8},45%,${40 + rr * 5}%)` : `hsl(42,${50 + rr * 10}%,${82 + rr * 5}%)`; g.fillRect(px + i * q, py + j * q, q, q);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(px + i * q + 1, py + j * q + 1, q - 2, 1.2); }
    g.strokeStyle = 'rgba(60,50,40,.35)'; g.lineWidth = 1; g.strokeRect(px + .5, py + .5, size - 1, size - 1); return; }
  if (kind === 'r') { // red carpet with a gold diamond pattern
    g.fillStyle = `hsl(${352 + r * 6},${58 + r * 8}%,${36 + r * 4}%)`; g.fillRect(px, py, size, size);
    g.strokeStyle = 'hsla(44,80%,62%,.75)'; g.lineWidth = Math.max(1, size * .04); g.beginPath(); g.moveTo(px + size / 2, py + size * .12); g.lineTo(px + size * .88, py + size / 2); g.lineTo(px + size / 2, py + size * .88); g.lineTo(px + size * .12, py + size / 2); g.closePath(); g.stroke();
    g.fillStyle = 'hsla(44,85%,66%,.85)'; g.beginPath(); g.arc(px + size / 2, py + size / 2, size * .07, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(px, py, size, size / 2); return; }
  if (kind === 'x') { // blue mosaic: small glazed tiles
    const n = 3, q = size / n; g.fillStyle = 'hsl(212,30%,46%)'; g.fillRect(px, py, size, size);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const rr = hash(x * 3 + i, y * 3 + j); const hue = rr > .86 ? 44 : 200 + rr * 30;
      g.fillStyle = `hsl(${hue},${rr > .86 ? 70 : 45 + rr * 15}%,${rr > .86 ? 60 : 50 + rr * 14}%)`; g.fillRect(px + i * q + .6, py + j * q + .6, q - 1.2, q - 1.2);
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(px + i * q + 1.5, py + j * q + 1.5, q * .4, 1.2); }
    return; }
  if (kind === 'w') { // wood planks run left-right, three boards to a square
    for (let i = 0; i < 3; i++) { const rr = hash(x * 3 + i, y); g.fillStyle = `hsl(${26 + rr * 8},${42 + rr * 10}%,${38 + rr * 9}%)`; g.fillRect(px, py + i * size / 3, size, size / 3); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(px, py + (i + 1) * size / 3 - 1, size, 1); const jx = px + ((hash(i, x * 7 + y) * size) | 0); g.fillRect(jx, py + i * size / 3, 1, size / 3); g.fillStyle = 'rgba(255,220,170,.06)'; g.fillRect(px, py + i * size / 3, size, 1.5); }
    return;
  }
  if (kind === 'c') { g.fillStyle = `hsl(35,6%,${30 + r * 4}%)`; g.fillRect(px, py, size, size); const n = 3, q = size / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const rr = hash(x * 3 + i, y * 3 + j); g.fillStyle = `hsl(${30 + rr * 20},${5 + rr * 6}%,${40 + rr * 12}%)`; g.beginPath(); if (g.roundRect) g.roundRect(px + i * q + 1.5, py + j * q + 1.5, q - 3, q - 3, q * .35); else g.rect(px + i * q + 1.5, py + j * q + 1.5, q - 3, q - 3); g.fill(); } return; }
  if (kind === 'd') { g.fillStyle = `hsl(${30 + r * 8},${26 + r * 8}%,${27 + r * 6}%)`; g.fillRect(px, py, size, size); g.fillStyle = 'rgba(60,40,20,.35)'; for (let i = 0; i < 5; i++) g.fillRect(px + hash(x + i, y * 5) * size, py + hash(x * 5, y + i) * size, 2, 2); return; }
  if (kind === 'g') { g.fillStyle = `hsl(${100 + r * 14},${28 + r * 8}%,${27 + r * 6}%)`; g.fillRect(px, py, size, size); g.strokeStyle = 'rgba(190,230,140,.18)'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { const bx = px + hash(x + i, y) * size, by = py + hash(x, y + i) * size; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 2, by - 5); g.stroke(); } return; }
  if (kind === 'a') { g.fillStyle = `hsl(${40 + r * 6},${42 + r * 10}%,${58 + r * 6}%)`; g.fillRect(px, py, size, size); g.strokeStyle = 'rgba(150,110,60,.18)'; g.lineWidth = 1; const yy = py + size * (.3 + r2 * .4); g.beginPath(); g.moveTo(px, yy); g.quadraticCurveTo(px + size / 2, yy - size * .12, px + size, yy); g.stroke(); return; }
  if (kind === 'n') { g.fillStyle = `hsl(${205 + r * 10},${18 + r * 10}%,${86 + r * 6}%)`; g.fillRect(px, py, size, size); g.fillStyle = 'rgba(140,170,200,.18)'; g.beginPath(); g.arc(px + r2 * size, py + r * size, size * .2, 0, 7); g.fill(); return; }
  if (kind === 'm') { g.fillStyle = `hsl(${60 + r * 20},${22 + r * 8}%,${20 + r * 5}%)`; g.fillRect(px, py, size, size); g.fillStyle = 'rgba(70,90,60,.45)'; g.beginPath(); g.ellipse(px + r2 * size, py + r * size, size * .22, size * .12, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(160,190,140,.18)'; g.fillRect(px + r * size, py + r2 * size, 3, 1.5); return; }
  drawFloor(g, 'stone', x, y, px, py, size);
}
function drawWall(g, look, x, y, px, py, size, m) {
  const r = hash(x, y), open = (dx, dy) => !R.opaque(m, x + dx, y + dy);
  const base = { stone: `hsl(150,8%,${7 + r * 3}%)`, cave: `hsl(25,10%,${12 + r * 5}%)`, wood: `hsl(24,40%,${14 + r * 4}%)`, brick: `hsl(8,35%,${24 + r * 5}%)`, hedge: `hsl(120,30%,${12 + r * 5}%)`, sandstone: `hsl(32,35%,${36 + r * 6}%)`, ice: `hsl(200,30%,${58 + r * 8}%)`, swampwood: `hsl(70,20%,${12 + r * 4}%)` }[look] || `hsl(150,8%,${7 + r * 3}%)`;
  if (look === 'bright') { // deep slate blocks with a crisp outline where they meet the floor
    g.fillStyle = `hsl(${228 + r * 8},${20 + r * 6}%,${24 + r * 5}%)`; g.fillRect(px, py, size, size);
    const q = size / 2, off = (y % 2) * q / 2; g.strokeStyle = 'rgba(150,165,210,.22)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(px, py + q); g.lineTo(px + size, py + q); for (let i = 0; i < 3; i++) { const xx = px + ((i * q + off) % size); g.moveTo(xx, py + (i % 2 ? q : 0)); g.lineTo(xx, py + (i % 2 ? size : q)); } g.stroke();
    const lw = Math.max(2, size * .07); g.fillStyle = 'hsl(232,30%,12%)';
    if (open(0, 1)) g.fillRect(px, py + size - lw, size, lw); if (open(0, -1)) g.fillRect(px, py, size, lw); if (open(-1, 0)) g.fillRect(px, py, lw, size); if (open(1, 0)) g.fillRect(px + size - lw, py, lw, size);
    g.fillStyle = 'hsla(220,45%,78%,.45)'; if (open(0, 1)) g.fillRect(px, py + size - lw - 2, size, 2); if (open(0, -1)) g.fillRect(px, py + lw, size, 1.5);
    return; }
  g.fillStyle = base; g.fillRect(px, py, size, size);
  g.save(); g.beginPath(); g.rect(px, py, size, size); g.clip();
  if (look === 'brick' || look === 'sandstone') { g.strokeStyle = look === 'brick' ? 'rgba(230,200,180,.25)' : 'rgba(80,50,20,.3)'; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(px, py + i * size / 4); g.lineTo(px + size, py + i * size / 4); g.stroke(); } for (let i = 0; i < 4; i++) { const off = (i % 2) * size / 4; for (let k = 0; k < 2; k++) { const xx = px + off + k * size / 2 + size / 8; g.beginPath(); g.moveTo(xx, py + i * size / 4); g.lineTo(xx, py + (i + 1) * size / 4); g.stroke(); } } }
  else if (look === 'wood' || look === 'swampwood') { g.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 1; i < 4; i++) g.fillRect(px + i * size / 4, py, 1.5, size); g.fillStyle = 'rgba(255,220,170,.07)'; g.fillRect(px, py, size, 2); }
  else if (look === 'cave') { g.fillStyle = 'rgba(255,240,220,.08)'; g.beginPath(); g.arc(px + r * size, py + hash(y, x) * size, size * .35, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(px + hash(y + 3, x) * size, py + hash(x + 5, y) * size, size * .25, 0, 7); g.fill(); }
  else if (look === 'hedge') { [[.3, .3, .32], [.7, .35, .3], [.45, .7, .34], [.8, .78, .26]].forEach(([a, b, s2], i) => { g.fillStyle = `hsl(${110 + hash(x + i, y) * 20},${32 + i * 3}%,${18 + hash(x, y + i) * 8}%)`; g.beginPath(); g.arc(px + a * size, py + b * size, s2 * size, 0, 7); g.fill(); }); }
  else if (look === 'ice') { g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px + r * size, py); g.lineTo(px + size * .5, py + size * .6); g.lineTo(px + hash(y, x) * size, py + size); g.stroke(); }
  g.restore();
  // light top edge and a shadow on the floor below, like the stone walls
  const edge = { ice: 'rgba(255,255,255,.35)', sandstone: 'rgba(255,240,210,.25)', hedge: 'rgba(200,240,160,.12)' }[look] || 'rgba(230,240,225,.13)';
  g.fillStyle = edge; if (open(0, 1)) g.fillRect(px, py + size - 3, size, 3); if (open(0, -1)) g.fillRect(px, py, size, 2);
}
function drawStatic(m, size) {
  const dpr = pxRatio(m.w * size, m.h * size);
  const key = m.cells + m.theme + size + dpr + (m.img ? m.img.key + (MI.img ? 1 : 0) + m.img.grid : '');
  if (key === staticKey && staticCache) return staticCache;
  const c = document.createElement('canvas'); c.width = Math.round(m.w * size * dpr); c.height = Math.round(m.h * size * dpr);
  const g = c.getContext('2d'); if (!g) return null; g.scale(dpr, dpr);
  const grass = m.theme === 'grass';
  const pic = drawMapPicture(g, m, size);
  if (!pic) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const ch = m.cells[y * m.w + x], r = hash(x, y), px = x * size, py = y * size;
    if (ch === '#' || ch === 'S') continue;
    drawFloor(g, FLOORS[ch] ? ch : styleOf(m).floor, x, y, px, py, size);
    if (ch === ':') { g.fillStyle = grass ? 'rgba(92,80,60,.9)' : 'rgba(120,118,104,.9)'; for (let i = 0; i < 6; i++) { const rx = px + 4 + hash(x * 3 + i, y) * (size - 8), ry = py + 4 + hash(x, y * 3 + i) * (size - 8); g.beginPath(); g.arc(rx, ry, 1.5 + hash(i, x + y) * size * .07, 0, 7); g.fill(); } }
    if (ch === '~') { g.fillStyle = styleOf(m).bright ? `hsl(${192 + r * 8},${60 + r * 10}%,${46 + r * 6}%)` : `hsl(198,${38 + r * 8}%,${25 + r * 5}%)`; g.fillRect(px, py, size, size); g.strokeStyle = 'rgba(200,235,255,.28)'; g.lineWidth = 1.4; for (let i = 1; i < 3; i++) { g.beginPath(); const yy = py + size * i / 3; g.moveTo(px + 4, yy); g.quadraticCurveTo(px + size / 2, yy - 4, px + size - 4, yy); g.stroke(); } }
  }
  // walls with light edges
  if (!pic) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.cells[y * m.w + x] !== '#' && m.cells[y * m.w + x] !== 'S') continue;
    const px = x * size, py = y * size;
    drawWall(g, styleOf(m).wall, x, y, px, py, size, m);
    const open = (dx, dy) => { const c = R.cellAt(m, x + dx, y + dy); return c !== '#' && c !== 'S'; };
    g.fillStyle = 'rgba(0,0,0,.35)';
    if (open(0, 1)) g.fillRect(px, py + size, size, Math.min(6, size * .15));
  }
  // doors
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const ch = m.cells[y * m.w + x]; if (ch !== '+' && ch !== '/') continue;
    const px = x * size, py = y * size, wallEW = R.cellAt(m, x - 1, y) === '#' || R.cellAt(m, x + 1, y) === '#';
    g.save(); g.translate(px + size / 2, py + size / 2); if (!wallEW) g.rotate(Math.PI / 2);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-size / 2, -size * .16, size, size * .32);
    if (ch === '+') { g.fillStyle = '#7a4e2a'; g.fillRect(-size / 2 + 1, -size * .13, size - 2, size * .26); g.strokeStyle = '#3a2412'; g.lineWidth = 1.2; g.strokeRect(-size / 2 + 1, -size * .13, size - 2, size * .26); g.beginPath(); g.moveTo(-size / 6, -size * .13); g.lineTo(-size / 6, size * .13); g.moveTo(size / 6, -size * .13); g.lineTo(size / 6, size * .13); g.stroke(); g.fillStyle = '#d6b04a'; g.beginPath(); g.arc(size * .32, 0, size * .05, 0, 7); g.fill(); }
    else { g.fillStyle = '#7a4e2a'; g.fillRect(-size / 2 + 1, -size * .13, size * .14, size * .26); g.fillRect(-size / 2 + 1, size * .13 - 2, size * .14, -size * .7 + 2); }
    g.restore();
  }
  g.strokeStyle = styleOf(m).bright ? 'rgba(30,18,8,.62)' : 'rgba(0,0,0,.33)'; g.lineWidth = styleOf(m).bright ? 1.5 : 1;
  if (!pic) for (let x = 0; x <= m.w; x++) { g.beginPath(); g.moveTo(x * size + .5, 0); g.lineTo(x * size + .5, m.h * size); g.stroke(); }
  if (!pic) for (let y = 0; y <= m.h; y++) { g.beginPath(); g.moveTo(0, y * size + .5); g.lineTo(m.w * size, y * size + .5); g.stroke(); }
  staticCache = c; staticKey = key; return c;
}
function overlayCells() {
  // returns {reach:{}, aoe:Set|null, range:{t,ft}|null}
  const out = { reach: null, aoe: null, range: null };
  const m = ST.table.map;
  if (UI.mode === 'target' && UI.tgt) {
    const c = tok(UI.tgt.casterId); const a = UI.tgt.act;
    if (c) {
      if (a.aoe && UI.hover && !(a.aoe.s === 'aura')) out.aoe = R.aoe(m, a.aoe, c, UI.hover[0], UI.hover[1]);
      if (a.aoe && a.aoe.s === 'aura') out.aoe = R.aoe(m, a.aoe, c, c.x, c.y);
      const rng = a.range || (a.aoe && a.aoe.self ? 0 : 5);
      if (rng && !(a.aoe && a.aoe.self)) out.range = { t: c, ft: rng };
    }
  } else if (UI.mode === 'attack' && UI.atk) {
    const c = tok(UI.atk.casterId); if (c) out.range = { t: c, ft: UI.atk.atk.long || UI.atk.atk.range };
  } else if (!UI.mode && UI.sel) {
    const t = tok(UI.sel);
    if (t && canCtl(t) && !t.locked && !modeOver() && (inCombat() ? isTurnOf(t) : true)) { const P = planOf(t), left = moveBudget(t);
      const key = t.id + '|' + t.x + ',' + t.y + '|' + left + '|' + (P ? JSON.stringify(P.pts) : '') + '|' + toks().map(o => o.x + ',' + o.y + (o.dead ? 'd' : '') + (o.sz || 1)).join(';') + '|' + m.cells.length + JSON.stringify(m.dopen || {});
      if (REACHC.key !== key) { REACHC.key = key; REACHC.r = P && P.pts.length ? planReach(t, P).r : R.reach(m, toks(), t, left); }
      out.reach = REACHC.r; }
  }
  return out;
}
let pulse = 0;
const REACHC = { key: '', r: null };
// a point on the grid (in squares) → where it lands on the map canvas
function scr(gx, gy, size) { return [gx * size, gy * size]; }
// movement squares: a faint wash, a pair of footprints in each square, and a shimmering rim at the edge of the range
const FEETC = { size: 0, img: null };
function feetSprite(size) {
  if (FEETC.size === size && FEETC.img) return FEETC.img;
  const c = document.createElement('canvas'), d = Math.max(8, Math.round(size)); c.width = c.height = d; const g = c.getContext('2d');
  const foot = (x, y, flip) => { g.save(); g.translate(x, y); g.scale(flip ? -1 : 1, 1); g.rotate(-.12);
    g.beginPath(); g.ellipse(0, 0, d * .07, d * .13, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-d * .005, d * .17, d * .05, d * .06, 0, 0, 7); g.fill();
    [[-.06, -.16, .022], [-.025, -.185, .024], [.015, -.19, .024], [.05, -.175, .021], [.075, -.145, .018]].forEach(([tx, ty, r]) => { g.beginPath(); g.arc(tx * d, ty * d, r * d, 0, 7); g.fill(); }); g.restore(); };
  g.fillStyle = 'rgba(160,245,228,.55)'; foot(d * .38, d * .58, false); foot(d * .62, d * .42, true);
  FEETC.size = size; FEETC.img = c; return c;
}
function drawReach(reach, size) {
  const keys = Object.keys(reach); if (!keys.length) return; const set = new Set(keys); const me = tok(UI.sel); if (me) R.cells(me).forEach(([x, y]) => set.add(x + ',' + y));
  ctx.save(); ctx.fillStyle = 'rgba(63,181,163,.14)';
  const fe = size >= 18 ? feetSprite(size) : null;
  keys.forEach(k => { const [x, y] = k.split(',').map(Number); ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2); if (fe) ctx.drawImage(fe, x * size, y * size, size, size); });
  // the rim: every square edge that borders a square it can't reach
  const glow = RM ? .7 : .55 + Math.sin(pulse / 9) * .3; ctx.strokeStyle = 'rgba(127,240,214,' + glow.toFixed(2) + ')'; ctx.lineWidth = 2.5; ctx.shadowColor = 'rgba(127,240,214,.8)'; ctx.shadowBlur = 0;
  ctx.beginPath();
  keys.forEach(k => { const [x, y] = k.split(',').map(Number), X = x * size, Y = y * size;
    if (!set.has(x + ',' + (y - 1))) { ctx.moveTo(X, Y); ctx.lineTo(X + size, Y); } if (!set.has(x + ',' + (y + 1))) { ctx.moveTo(X, Y + size); ctx.lineTo(X + size, Y + size); }
    if (!set.has((x - 1) + ',' + y)) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + size); } if (!set.has((x + 1) + ',' + y)) { ctx.moveTo(X + size, Y); ctx.lineTo(X + size, Y + size); } });
  ctx.stroke(); ctx.restore();
}
// living light: flames flicker. A soft warm glow breathes around every lit torch, brazier, campfire and lamp on the map.
function flames() { return props().filter(p => p.light > 0 && !p.off && !p.hidden); }
let flameN = 0, flameT = 0; const flameCount = () => { const n = performance.now(); if (n - flameT > 1000) { flameT = n; flameN = ST.table && !modeOver() ? flames().length : 0; } return flameN; };
function drawFlames(size) {
  if (RM) return; const L = flames(); if (!L.length) return; const n = performance.now() / 1000;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  L.forEach((p, i) => { const w = p.w || 1, h = p.h || 1, cx = (p.x + w / 2) * size, cy = (p.y + h / 2) * size, seed = (p.x * 13 + p.y * 7 + i) % 10;
    const fl = .75 + .12 * Math.sin(n * 7.3 + seed) + .08 * Math.sin(n * 13.1 + seed * 2) + .05 * Math.sin(n * 23.7 + seed);
    const R0 = size * Math.max(1.2, Math.min(4, p.light * .55)) * fl, warm = /portal|crystal|rune|vat/i.test(p.n || '') ? '120,200,255' : '255,170,70';
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R0); g.addColorStop(0, 'rgba(' + warm + ',' + (.32 * fl).toFixed(3) + ')'); g.addColorStop(.45, 'rgba(' + warm + ',' + (.12 * fl).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + warm + ',0)');
    ctx.fillStyle = g; ctx.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2); });
  ctx.restore();
}
const FOGC = { c: null };
// a put-out lamp or fire: a darker, colder copy of its picture, made once and reused
const DIMS = new WeakMap();
function dimImg(im) { if (!im || !im.complete || !im.naturalWidth) return im; let c = DIMS.get(im); if (c) return c; c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(14,16,24,.55)'; g.fillRect(0, 0, c.width, c.height); DIMS.set(im, c); return c; }
function draw() {
  if (modeOver()) { drawOver(); return; }
  if (!ctx || !ST.table) return;
  const m = ST.table.map, size = cs();
  const W = m.w * size, H = m.h * size, dpr = pxRatio(W, H), PW = Math.round(W * dpr), PH = Math.round(H * dpr);
  if (cv.width !== PW || cv.height !== PH) { cv.width = PW; cv.height = PH; cv.style.width = W + 'px'; cv.style.height = H + 'px'; $('#mapInner').style.width = W + 'px'; $('#mapInner').style.height = H + 'px'; if (!UI.zoomed) centerMap(); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const st = drawStatic(m, size); if (st) ctx.drawImage(st, 0, 0, W, H);
  drawProps(size);
  drawFlames(size);
  drawSegDoors(size);
  if (isDM() && (UI.mode === 'paint' && UI.paint && UI.paint[0] === 'c' && UI.paint.length === 2 || UI.showCeil)) drawCeilings(m, size);
  if (fogOn()) {
    // the fog layer only changes when what the party sees changes: draw it once and reuse it every frame
    const vis = visGrid(), dm = isDM(), seen = dm ? '' : (seenLocal || seenStr()), memo = fogCfg().mem;
    if (!FOGC.c || FOGC.vis !== vis || FOGC.dm !== dm || FOGC.seen !== seen || FOGC.size !== size || FOGC.dpr !== dpr || FOGC.mem !== memo || FOGC.w !== m.w || FOGC.h !== m.h) {
      const c = FOGC.c || (FOGC.c = document.createElement('canvas')); c.width = PW; c.height = PH; const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
        const i = y * m.w + x; if (vis[i]) continue;
        g.fillStyle = dm ? 'rgba(8,10,9,.38)' : explored(i) ? 'rgba(6,8,7,.66)' : '#060807';
        g.fillRect(x * size, y * size, size, size);
      }
      if (dm) { g.strokeStyle = 'rgba(242,233,201,.10)'; g.lineWidth = 1; g.beginPath(); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { if (vis[y * m.w + x]) continue; g.moveTo(x * size + 3, y * size + size - 3); g.lineTo(x * size + size - 3, y * size + 3); } g.stroke(); }
      Object.assign(FOGC, { vis, dm, seen, size, dpr, mem: memo, w: m.w, h: m.h });
    }
    ctx.drawImage(FOGC.c, 0, 0, W, H);
  }

  drawManFog(size);
  drawWallOverlay(size);
  drawDMMarks(size);
  const ov = overlayCells();
  if (ov.reach && inCombat()) drawReach(ov.reach, size); // out of a fight the whole map is in reach; only the route line shows
  if (ov.range) {
    const [cx, cy] = R.center(ov.range.t); ctx.strokeStyle = 'rgba(242,233,201,.55)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx / 5 * size, cy / 5 * size, (ov.range.ft + (ov.range.t.sz || 1) * 2.5) / 5 * size, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  if (ov.aoe) { ctx.fillStyle = 'rgba(224,87,63,.38)'; ov.aoe.forEach(k => { const [x, y] = k.split(',').map(Number); ctx.fillRect(x * size, y * size, size, size); }); }
  if (UI.mode === 'paint' && UI.hover) { ctx.strokeStyle = '#f2e9c9'; ctx.lineWidth = 2; ctx.strokeRect(UI.hover[0] * size + 1, UI.hover[1] * size + 1, size - 2, size - 2); }
  if ((UI.mode === 'place' || (UI.mode === 'target' && UI.tgt && UI.tgt.need === 'cell')) && UI.hover && !ov.aoe) { ctx.strokeStyle = '#f2e9c9'; ctx.lineWidth = 2; ctx.strokeRect(UI.hover[0] * size + 1, UI.hover[1] * size + 1, size - 2, size - 2); }
  drawShapes(size);
  const cur = curId();
  visible().sort((a, b) => (a.dead ? 0 : 1) - (b.dead ? 0 : 1)).forEach(t => drawTok(hopPos(t), size, t.id === cur, t.id === UI.sel || (UI.multi || []).includes(t.id) || t.id === UI.tele));
  drawEnv(size);
  if ((UI.multi || []).length) { ctx.save(); ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); UI.multi.forEach(id => { const t = tok(id); if (!t) return; const z = t.sz || 1; ctx.strokeRect(t.x * size + 2, t.y * size + 2, z * size - 4, z * size - 4); }); ctx.restore(); }
  drawRuler(size);
  drawFx(size);
  drawPings(size);
  drawAdvice(size); drawHunts(size);
  drawPlan(size, ov);
  drawFogCursor(size);
  placeTokMenu();
  if (UI.box) { const x0 = Math.min(UI.box.a[0], UI.box.b[0]), y0 = Math.min(UI.box.a[1], UI.box.b[1]), x1 = Math.max(UI.box.a[0], UI.box.b[0]), y1 = Math.max(UI.box.a[1], UI.box.b[1]); ctx.save(); ctx.fillStyle = 'rgba(242,201,76,.12)'; ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.fillRect(x0 * size, y0 * size, (x1 - x0 + 1) * size, (y1 - y0 + 1) * size); ctx.strokeRect(x0 * size, y0 * size, (x1 - x0 + 1) * size, (y1 - y0 + 1) * size); ctx.restore(); }
}
function squeezeBox(t) {
  const sz = t.sz || 1, m = ST.table.map; if (sz < 2 || !R.has(t, 'Squeezing')) return null;
  for (let oj = 0; oj <= 1; oj++) for (let oi = 0; oi <= 1; oi++) { let ok = true; for (let j = 0; j < sz - 1 && ok; j++) for (let i = 0; i < sz - 1 && ok; i++) if (R.blocked(m, t.x + oi + i, t.y + oj + j)) ok = false; if (ok) return [t.x + oi, t.y + oj, sz - 1]; }
  return null;
}
// squeezing creatures get squashed between the walls, with little pressure marks where they're pinched
function squish(t, sq, cx, cy, r) {
  const m = ST.table.map, [bx, by, n] = sq; let hz = 0, vt = 0;
  for (let k = 0; k < n; k++) { if (!R.blocked(m, bx - 1, by + k)) hz++; if (!R.blocked(m, bx + n, by + k)) hz++; if (!R.blocked(m, bx + k, by - 1)) vt++; if (!R.blocked(m, bx + k, by + n)) vt++; }
  const wob = RM ? 0 : Math.sin(pulse / 14 + t.x * 1.7 + t.y) * .03;
  let sx = .86, sy = .86;
  if (hz > vt) { sx = 1.16 + wob; sy = .7 - wob; } else if (vt > hz) { sx = .7 - wob; sy = 1.16 + wob; }
  ctx.save(); ctx.globalAlpha *= .8; ctx.strokeStyle = '#f2e9c9'; ctx.lineWidth = Math.max(1.5, r * .06); ctx.lineCap = 'round';
  const mark = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  if (sy < sx) [-1, 1].forEach(d => { const y = cy + d * r * sy * 1.02; [-.35, 0, .35].forEach(f => mark(cx + f * r, y + d * r * .16, cx + f * r, y + d * r * .05)); });
  else if (sx < sy) [-1, 1].forEach(d => { const x = cx + d * r * sx * 1.02; [-.35, 0, .35].forEach(f => mark(x + d * r * .16, cy + f * r, x + d * r * .05, cy + f * r)); });
  ctx.restore();
  ctx.translate(cx, cy); ctx.scale(sx, sy); ctx.translate(-cx, -cy);
}
function drawTok(t, size, isCur, isSel) {
  const sq = squeezeBox(t), sz = sq ? sq[2] : (t.sz || 1), r = sz * size / 2 * (sq ? 1.08 : SIZES[sizeOf(t)].scale);
  const cx = ((sq ? sq[0] : t.x) + sz / 2) * size, cy = ((sq ? sq[1] : t.y) + sz / 2) * size;
  ctx.save();
  if (FXT[t.id]) fxTokXf(t, cx, cy);
  if (t.hidden) ctx.globalAlpha = .45;
  if (t.dead) ctx.globalAlpha = .55;
  if (sq) squish(t, sq, cx, cy, r);
  const alt = t.dead ? 0 : (t.alt | 0), ph = ((t.id || '').charCodeAt(1) || 7) * .37;
  let lift = 0, sway = 0;
  if (alt > 0) {
    lift = Math.min(size * .75, size * .26 + Math.min(alt, 120) / 5 * size * .03); const bob = RM ? 0 : Math.sin(pulse / 11 + ph) * r * .05; sway = RM ? 0 : Math.sin(pulse / 19 + ph) * r * .07; const rot = RM ? 0 : Math.sin(pulse / 19 + ph + .6) * .07;
    const sh = Math.max(.45, 1 - alt / 160);
    ctx.save(); ctx.globalAlpha *= .9; ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); const so = Math.min(size * .35, size * .08 + Math.min(alt, 120) / 5 * size * .02); ctx.ellipse(cx + so, cy + r * .25 + so * .5, r * .8 * sh, r * .55 * sh, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(cx + so, cy + r * .25 + so * .5); ctx.lineTo(cx + sway, cy - lift + bob + r * .6); ctx.stroke(); ctx.restore();
    ctx.translate(sway, -lift + bob); ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(-cx, -cy); lift -= bob;
  }
  if (R.has(t, 'Raging') && !t.dead) { const p = RM ? .6 : .5 + .5 * Math.sin(pulse / 6 + t.x); const gr = ctx.createRadialGradient(cx, cy, r * .7, cx, cy, r * 1.35); gr.addColorStop(0, 'rgba(255,90,20,' + (.55 + .3 * p) + ')'); gr.addColorStop(1, 'rgba(255,60,0,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r * 1.35, 0, 7); ctx.fill(); }
  // shadow
  if (!alt) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(cx + 2, cy + 4, r * .86, r * .8, 0, 0, 7); ctx.fill(); }
  // base ring
  const ring = sideCol(t.side);
  ctx.fillStyle = t.dead ? '#555' : ring; ctx.beginPath(); ctx.arc(cx, cy, r * .86, 0, 7); ctx.fill();
  const grd = ctx.createRadialGradient(cx - r * .3, cy - r * .35, r * .1, cx, cy, r * .72);
  grd.addColorStop(0, shade(t.dead ? '#777' : (t.color || ring), 28)); grd.addColorStop(1, shade(t.dead ? '#444' : (t.color || ring), -38));
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(cx, cy, r * .7, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r * .7, Math.PI * 1.1, Math.PI * 1.75); ctx.stroke();
  // portrait (uploaded) or glyph
  const pic = tokImg(t);
  if (pic) {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * .72, 0, 7); ctx.clip();
    ctx.drawImage(pic, cx - r * .72, cy - r * .72, r * 1.44, r * 1.44);
    if (t.dead) { ctx.fillStyle = 'rgba(40,40,40,.55)'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
    ctx.restore();
  } else {
    const ik = window.tokIconKey && tokIconKey(t), ic = ik && propImg(iconSvg(ik));
    if (ic) {
      ctx.save(); if (t.dead) ctx.globalAlpha *= .7;
      ctx.drawImage(ic, cx - r * .66, cy - r * .7, r * 1.32, r * 1.32); ctx.restore();
      // a small letter tag so two of the same kind can be told apart
      if (t.kind !== 'pc' && t.glyph && r > 9) { const fs = Math.max(8, Math.round(r * .3)); ctx.save(); ctx.font = '700 ' + fs + 'px system-ui, sans-serif'; const w = ctx.measureText(t.glyph).width + fs * .7; ctx.fillStyle = 'rgba(10,12,11,.82)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - w / 2, cy + r * .5 - fs * .62, w, fs * 1.24, fs * .62); else ctx.rect(cx - w / 2, cy + r * .5 - fs * .62, w, fs * 1.24); ctx.fill(); ctx.fillStyle = '#fbf6ea'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.glyph, cx, cy + r * .5 + 1); ctx.restore(); }
    } else {
      ctx.fillStyle = '#fbf6ea'; ctx.font = `${Math.round(r * .62)}px "IM Fell English SC", Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t.glyph || '?', cx, cy + 1);
    }
  }
  // hp arc (DM sees all; players see party; foes show bloodied only)
  const showHp = isDM() || t.side === 'party' || canCtl(t);
  const frac = Math.max(0, Math.min(1, t.hp / Math.max(1, R.maxHpNow(t))));
  if (!t.dead) {
    if (showHp) { ctx.strokeStyle = frac > .75 ? '#7fc77a' : frac > .5 ? '#5b9bd5' : frac > .25 ? '#e3b04b' : '#e0573f'; ctx.lineWidth = Math.max(2.5, r * .1); ctx.beginPath(); ctx.arc(cx, cy, r * .93, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke(); }
    else if (frac <= .5) { ctx.strokeStyle = '#e0573f'; ctx.lineWidth = Math.max(2, r * .08); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(cx, cy, r * .93, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  } else { ctx.strokeStyle = '#e0573f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - r * .4, cy - r * .4); ctx.lineTo(cx + r * .4, cy + r * .4); ctx.moveTo(cx + r * .4, cy - r * .4); ctx.lineTo(cx - r * .4, cy + r * .4); ctx.stroke(); }
  if (t.hunt && isDM() && !t.dead) { const bx = cx + r * .72, by = cy - r * .62, q = Math.max(5, r * .22); ctx.save(); ctx.fillStyle = 'rgba(160,40,30,.95)'; ctx.beginPath(); ctx.arc(bx, by, q, 0, 7); ctx.fill(); ctx.font = Math.round(q * 1.15) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('👣', bx, by + 1); ctx.restore(); }
  if (t.locked) { const bx = cx - r * .72, by = cy + r * .62, q = Math.max(4, r * .17); ctx.save(); ctx.fillStyle = '#1b1e1c'; ctx.beginPath(); ctx.arc(bx, by, q * 1.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = Math.max(1.4, q * .35); ctx.strokeRect(bx - q * .7, by - q * .15, q * 1.4, q); ctx.beginPath(); ctx.arc(bx, by - q * .15, q * .48, Math.PI, 0); ctx.stroke(); ctx.restore(); }
  // conditions
  drawCondBadges(t, cx, cy, r);
  if (isSel) { ctx.strokeStyle = '#f2e9c9'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(cx, cy, r * 1.0, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  if (isCur) { const p = RM ? .6 : .5 + .5 * Math.sin(pulse / 9); ctx.strokeStyle = `rgba(255,248,225,${.35 + .55 * p})`; ctx.lineWidth = 3 + 2 * p; ctx.beginPath(); ctx.arc(cx, cy, r * 1.02 + 2, 0, 7); ctx.stroke(); }
  drawLuck(t, cx, cy, r);
  ctx.restore();
  if (alt > 0) altBadge(cx + sway, cy - lift + r * .98, alt, r, t.hidden);
}
// the height tag that hangs under a flying token
function altBadge(x, y, alt, r, faded) {
  const fs = Math.max(10, Math.min(15, r * .42)), txt = '▲ ' + alt + ' ft';
  ctx.save(); if (faded) ctx.globalAlpha = .55; ctx.font = '700 ' + fs + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(txt).width + fs * .9, h = fs * 1.45;
  ctx.fillStyle = 'rgba(14,26,38,.92)'; ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 1.5; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); else ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#cdeeff'; ctx.fillText(txt, x, y + 1); ctx.restore();
}
// Creature sizes (SRD): space on the grid and how big the token looks
const SIZES = {
  tiny: { n: 'Tiny', sz: 1, scale: .58, sp: '2½ ft' }, small: { n: 'Small', sz: 1, scale: .84, sp: '5 ft' }, medium: { n: 'Medium', sz: 1, scale: 1, sp: '5 ft' },
  large: { n: 'Large', sz: 2, scale: 1, sp: '10 ft' }, huge: { n: 'Huge', sz: 3, scale: 1, sp: '15 ft' }, gargantuan: { n: 'Gargantuan', sz: 4, scale: 1, sp: '20 ft' }
};
const SMALL_MON = ['giant_rat', 'kobold_warrior', 'goblin_warrior', 'goblin_boss'];
function sizeOf(t) {
  if (t.size && SIZES[t.size]) return t.size;
  const sz = t.sz || 1; if (sz >= 4) return 'gargantuan'; if (sz === 3) return 'huge'; if (sz === 2) return 'large';
  if (t.kind === 'pc' && S.SPECIES[t.species] && S.SPECIES[t.species].size === 'Small') return 'small';
  if (t.mk && SMALL_MON.includes(t.mk)) return 'small';
  return 'medium';
}
function setSize(id, key) {
  const t0 = tok(id), Z = SIZES[key]; if (!t0 || !Z) return;
  const m = ST.table.map, occ = R.occ(toks(), t0.id);
  const big = Object.assign({}, t0, { sz: Z.sz });
  const fitIs = (x, y, want) => R.fitAt(m, occ, big, x, y, true) === want;
  // stay put if possible: grow around the current square (squeezing into a hallway if needed) before moving it
  let spot = null;
  for (const want of ['full', 'squeeze']) for (let j = 0; j < Z.sz && !spot; j++) for (let i = 0; i < Z.sz && !spot; i++) if (fitIs(t0.x - i, t0.y - j, want)) spot = [t0.x - i, t0.y - j, want];
  for (const want of ['full', 'squeeze']) {
    if (spot) break;
    for (let r = 1; r <= 6 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) === r && fitIs(t0.x + dx, t0.y + dy, want)) spot = [t0.x + dx, t0.y + dy, want]; }
  }
  if (!spot) return toast('There isn\'t room for a ' + Z.n + ' creature here, even squeezing. Move it somewhere wider first.');
  const [x, y, how] = spot;
  const conds = (t0.conds || []).filter(c => c.n !== 'Squeezing'); if (how === 'squeeze') conds.push({ n: 'Squeezing' });
  write('tokens/' + id, 'update', { size: key, sz: Z.sz, x, y, conds });
  if (how === 'squeeze') addLog({ k: 'sys', head: t0.name + ' squeezes into the tight space (half speed).' });
  addLog({ k: 'sys', head: t0.name + ' is now ' + Z.n + (Z.sz > 1 ? ' (' + Z.sz + '×' + Z.sz + ' squares)' : '') + '.' });
}
const IMGS = {};
function tokImg(t) {
  const src = t.img; if (!src || typeof src !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(src)) return null;
  const key = t.id + ':' + src.length + ':' + src.slice(-16);
  let e = IMGS[key];
  if (!e) { const im = new Image(); e = IMGS[key] = { im, ok: false }; im.onload = () => { e.ok = true; dirty = true; }; im.src = src; }
  return e.ok ? e.im : null;
}
// shrink an uploaded picture to a small square portrait (kept inside the token document)
function portraitFrom(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const S2 = 160, c = document.createElement('canvas'); c.width = S2; c.height = S2; const g = c.getContext('2d');
      const side = Math.min(im.width, im.height), sx = (im.width - side) / 2, sy = im.height > im.width ? (im.height - side) * .15 : 0;
      g.drawImage(im, sx, sy, side, side, 0, 0, S2, S2); URL.revokeObjectURL(url);
      let q = .85, out = c.toDataURL('image/jpeg', q); while (out.length > 60000 && q > .4) { q -= .1; out = c.toDataURL('image/jpeg', q); }
      res(out);
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    im.src = url;
  });
}
function shade(hex, pct) {
  const n = parseInt(String(hex).replace('#', ''), 16); if (isNaN(n)) return hex;
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const f = pct / 100;
  const adj = c => Math.round(Math.max(0, Math.min(255, f > 0 ? c + (255 - c) * f : c * (1 + f))));
  return 'rgb(' + adj(r) + ',' + adj(g) + ',' + adj(b) + ')';
}
// a small symbol for each condition, so a token shows what's wrong at a glance
const COND_ICON = {
  Prone: '⬇', Poisoned: '☠', Stunned: '↯', Paralyzed: '⚡', Held: '⛓', Restrained: '⛓', Grappled: '✋', Blinded: '⊘', Deafened: '♪', Frightened: '!', Panicked: '!', Charmed: '♥',
  Incapacitated: '✖', Unconscious: '☾', Asleep: '☾', Petrified: '◆', Invisible: '◌', Hidden: '◐', Confused: '?', Delirious: '?', Fleeing: '➜', Turned: '➜', Squeezing: '⇔',
  Waddling: '🍑', Slowed: '❄', Hasted: '»', Raging: '♨', Reckless: '‼', Dodging: '↔', Blessed: '✚', Aided: '✚', Guided: '✦', Inspired: '♫', Heroic: '★', 'Shield of Faith': '⛨', Shielded: '⛨', 'Magic Shield': '⛨', 'Mage Armor': '⛨',
  'Innate Sorcery': '✧', Marked: '◎', 'Faerie Fire': '✷', Mocked: '☹', Stable: '♥', 'Critical Damage': '✚', Deprived: '⌀', Concentrating: '◉', Exhausted: 'z', Surprised: '‼', Charging: '➶', Protected: '⛨', Striking: '⚔', Dying: '✚', Bane: '✖', Webbed: '#', Entangled: '#', Silenced: '∅', Feebleminded: '?', 'Mirror Image': '◫', 'Missile Ward': '⛨', Darkvision: '◑', Flying: '⇡', Levitating: '⇡', 'Resist Cold': '❄', 'Resist Fire': '♨', 'Water Breathing': '≈', 'True Seeing': '◉', 'See Invisible': '◉', 'Find Traps': '⌕', 'Detect Magic': '✧', Diseased: '☣', Cursed: '☠' };
function condBadgeCol(n) { if (['Stable'].includes(n)) return '#3f8f45'; const c = condCol(n); return c === '#7fc0f0' ? '#3c86c4' : c === '#e3b04b' ? '#c98a1c' : c === '#7fc77a' ? '#3f8f45' : '#c8432f'; }
// how hurt a creature looks, in words anyone at the table can see
function healthWord(t) { if (!t || t.kind === 'prop' || t.illusion) return null; if (t.dead) return ['Dead', '#000']; const f = (t.hp | 0) / Math.max(1, R.maxHpNow(t));
  return f <= 0 || R.has(t, 'Unconscious') ? ['Unconscious', '#9a9a9a'] : f > .75 ? ['Full health', '#7fc77a'] : f > .5 ? ['Minorly hurt', '#5b9bd5'] : f > .25 ? ['Moderately hurt', '#e3b04b'] : ['Majorly hurt', '#e0573f']; }
const healthHtml = t => { const w = healthWord(t); return w ? '<div class="small" style="margin:2px 0 4px"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + w[1] + ';box-shadow:0 0 0 1px rgba(255,255,255,.55);margin-right:6px"></span>' + w[0] + '</div>' : ''; };
function condTip(t, force) {
  const el = $('#condTip'); if (!el) return;
  const ok = t && canSee(t) && !drag && t.kind !== 'prop' && t.kind !== 'handout' && t.kind !== 'shape', names = ok ? condNames(t) : [];
  if (!ok || (UI.tmOpen === t.id && !force) || !healthWord(t) && !names.length) { if (!el.hidden) { el.hidden = true; el.dataset.k = ''; } return; }
  const key = t.id + names.join() + (healthWord(t) || [''])[0] + JSON.stringify((t.cl || {}).wear || 0) + ((t.cl || {}).might | 0) + ((t.cl || {}).mental | 0); if (el.dataset.k === key && !el.hidden) return; el.dataset.k = key;
  el.innerHTML = '<b>' + esc(shownName(t)) + '</b>' + healthHtml(t) + (isDM() || canCtl(t) || t.side === 'party' ? gearStripHtml(t, true) : '') + names.map(n => '<div class="ctl"><span class="cti" style="background:' + condColor(n) + '">' + esc(condIcon(n)) + '</span><div><b>' + esc(n) + '</b> ' + esc(condDesc(n, t)) + '</div></div>').join('');
  el.hidden = false;
  const size = cs(), z = t.sz || 1, mw = ST.table.map.w * size, W = el.offsetWidth || 280, H = el.offsetHeight || 80;
  let left = (t.x + z) * size + 10; if (left + W > mw - 4) left = t.x * size - W - 10;
  const top = Math.max(4, Math.min(ST.table.map.h * size - H - 4, t.y * size - 6));
  el.style.left = Math.max(4, left) + 'px'; el.style.top = top + 'px';
}
function drawCondBadges(t, cx, cy, r) {
  const list = condNames(t).map(n => ({ n })); if (!list.length) return;
  const max = 4, shown = list.length > max ? list.slice(0, max - 1) : list, extra = list.length - shown.length;
  const br = Math.max(7.5, r * .27), ring = r * .98;
  const items = shown.map(c => [condIcon(c.n), condColor(c.n)]); if (extra) items.push(['+' + extra, '#3a4440']);
  ctx.save(); ctx.globalAlpha = 1; ctx.filter = 'none';
  items.forEach(([g, col], i) => {
    const ang = -Math.PI * .42 + i * (Math.PI * .27); // around the upper-right rim, clockwise
    const x = cx + Math.cos(ang) * ring, y = cy + Math.sin(ang) * ring;
    ctx.fillStyle = '#0d100f'; ctx.beginPath(); ctx.arc(x, y, br + 1.5, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, br, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.round(br * (g.length > 1 ? 1 : 1.25)) + 'px "Segoe UI Symbol","Noto Sans Symbols 2","Noto Sans Symbols","Apple Symbols",system-ui,sans-serif';
    ctx.fillText(g, x, y + br * .06);
  });
  ctx.restore();
}
const COND_DESC = { // Basic Fantasy wording
  Blinded: 'Can\'t see: −4 to attack rolls, −4 to Armor Class and −2 to Initiative; surprised on 1-4.',
  Charmed: 'Regards the charmer as a trusted friend and won\'t harm them; may get new saves as time passes.',
  Deafened: 'Can\'t hear: surprised on 1-3 and −1 to Initiative.',
  Frightened: 'Afraid: won\'t willingly approach the source of its fear.',
  Panicked: 'Overcome by fear: it tries to get away and won\'t fight.',
  Grappled: 'Held in a wrestling hold: can\'t move away; may try a Reflexes & Poison save (better of STR or DEX bonus) on its turn to escape.',
  Incapacitated: 'Can\'t act.',
  Invisible: 'Can\'t be seen: attacks against it are at −4.',
  Hidden: 'Out of sight: enemies don\'t know where it is until it moves, attacks or makes noise.',
  Paralyzed: 'Can\'t move or act. Helpless: attacks against it hit easily.',
  Held: 'Magically held fast: can\'t move or act until the spell ends. Helpless: attacks against it hit easily.',
  Petrified: 'Turned to stone: can\'t move or act.',
  Poisoned: 'Suffering from poison.',
  Prone: 'Lying down: must spend movement to stand up.',
  Restrained: 'Can\'t move.',
  Stunned: 'Can\'t move or act this round.',
  Unconscious: 'Out cold and helpless: attacks against it hit easily.',
  Asleep: 'Magically asleep and helpless until it is slapped, kicked or shaken awake (or takes damage).',
  Confused: 'Can\'t act normally: each round it may attack, stand dazed or wander.',
  Delirious: 'Lost in a daze; it can\'t act sensibly until it recovers.',
  Fleeing: 'Lost its nerve (failed morale) and runs from the fight; it won\'t attack.',
  Turned: 'Turned by a cleric: it flees and won\'t come near the cleric or the party for 2d4 turns unless cornered.',
  Squeezing: 'Fitting through a space too small for it: half speed.',
  Slowed: 'Moves and attacks at half rate.',
  Waddling: 'Half movement for 1 minute. The suppository potion is… still settling in.',
  Hasted: 'Hasted: double movement and double the number of attacks.',
  Raging: 'In a rage.',
  Reckless: 'Attacking all-out.',
  Dodging: 'Concentrating on defense.',
  Blessed: 'Blessed: +1 to attack rolls and morale.',
  Aided: 'Extra hit points from magic.',
  Guided: 'Guided by magic.',
  Inspired: 'Inspired.',
  Heroic: 'Heroic.',
  'Shield of Faith': '+2 to Armor Class.',
  Shielded: 'Protected by the shield spell.',
  'Magic Shield': 'Shield spell: +3 to Armor Class against melee attacks and +6 against missiles.',
  'Mage Armor': 'Protected by magical armor.',
  Protected: 'Protection from evil: +2 to Armor Class and +2 to saves against evil creatures.',
  Striking: 'Striking: its weapon deals +1d6 damage.',
  Marked: 'Marked by a foe.',
  'Faerie Fire': 'Outlined in light: it can\'t hide or turn invisible.',
  Mocked: 'Distracted.',
  Stable: 'At 0 hit points but stable.',
  Dying: 'Fallen and dying (optional rule): bind their wounds or heal them within 2d10 rounds.',
  'Critical Damage': 'Out of the fight.',
  Deprived: 'Lacking food, water or sleep: it can\'t recover hit points by resting.',
  Concentrating: 'Holding a spell.',
  Exhausted: 'Worn out: can only walk until it rests a turn.',
  Surprised: 'Caught off guard: can\'t move or attack this round (no penalty to Armor Class).',
  Charging: 'Charged this round: −2 to Armor Class until its next turn.',
  Bane: 'Bane: −1 to attack rolls and morale (−2 to attacks from a 7th level caster).',
  Webbed: 'Pushing through webs: half speed, and it can\'t attack or cast spells.',
  Entangled: 'Stuck fast in webs: can\'t move, attack or cast. Strong creatures (STR 13+ or 4+ HD) may save each round to pull partly free.',
  Silenced: 'In magical silence: can\'t speak or cast spells.',
  Feebleminded: 'Feebleminded: INT and CHA of 1; can\'t cast spells or communicate.',
  'Mirror Image': 'Surrounded by figments: each attack aimed at it destroys one figment instead.',
  'Missile Ward': 'Protection from normal missiles: non-magical arrows, bolts, sling stones and thrown weapons can\'t harm it.',
  Darkvision: 'Can see 60\' in the dark.',
  Flying: 'Can fly at its normal movement rate.',
  Levitating: 'Floats up or down at will.',
  'Resist Cold': 'Immune to normal cold; resists magical cold.',
  'Resist Fire': 'Immune to normal heat and fire; resists magical fire.',
  'Water Breathing': 'Can breathe underwater.',
  'True Seeing': 'Sees things as they truly are: invisible creatures, illusions and disguises.',
  'See Invisible': 'Can see invisible creatures and objects.',
  'Find Traps': 'Traps within 30\' glow faintly as it moves.',
  'Detect Magic': 'Sees enchanted things within 60\' glowing faintly.',
  Diseased: 'Diseased: −2 to attacks, Armor Class and saves; no natural healing.',
  Cursed: 'Cursed: −4 to attack rolls and saves until the curse is removed.'
};
const condNames = t => {
  const out = (t.conds || []).map(c => c.n).filter((n, i, a) => a.indexOf(n) === i);
  if (!isC(t) && !isB(t) && (t.exh | 0) > 0) out.push('Exhaustion ' + Math.min(6, t.exh | 0));
  if (isC(t) && (t.fatigue | 0) > 0) out.push('Fatigue ' + (t.fatigue | 0));
  return out;
};
const condIcon = n => /^Exhaustion /.test(n) ? 'E' + n.slice(11) : /^Fatigue /.test(n) ? 'F' + n.slice(8) : (COND_ICON[n] || n[0]);
const condColor = n => /^Exhaustion /.test(n) ? '#7a4fb0' : /^Fatigue /.test(n) ? '#8a6a3a' : n === 'Raging' ? '#e2621b' : condBadgeCol(n);
function condDesc(n, t) {
  const cd = t && (t.conds || []).find(c => c.n === n); const left = cd && cd.exp ? cd.exp - absNow() : null;
  const base = condDesc0(n, t); return base + (cd && cd.src && cd.src !== n ? ' (' + cd.src + (cd.by ? ', cast by ' + cd.by : '') + ')' : '') + (left != null && left > 0 ? ' · ' + fmtDur(left) + ' left.' : '') + (cd && cd.v > 1 && n === 'Mirror Image' ? ' ' + cd.v + ' figments left.' : '');
}
function condDesc0(n, t) {
  if (n === 'Raging' && t && R.rageDmg) { let b = 0; try { b = R.rageDmg(t); } catch (e) { b = 0; } if (b) return COND_DESC.Raging.replace('Extra damage on Strength attacks', '+' + b + ' damage on Strength attacks'); }
  const m = /^Exhaustion (\d)/.exec(n);
  if (m) { const L = +m[1]; return L >= 6 ? 'Level 6: dies of exhaustion.' : 'Level ' + L + ' of 6: −' + 2 * L + ' to every d20 test (attacks, checks and saves) and −' + 5 * L + ' ft speed. A long rest removes one level; level 6 is death.'; }
  const f = /^Fatigue (\d+)/.exec(n);
  if (f) return 'Carrying ' + f[1] + ' Fatigue: each one fills an inventory slot until a full rest in a safe place. With no free slots, more Fatigue means taking damage instead.';
  return COND_DESC[n] || '';
}
function condCol(n) {
  if (['Blessed', 'Shield of Faith', 'Aided', 'Hasted', 'Inspired', 'Shielded', 'Mage Armor', 'Raging', 'Dodging', 'Innate Sorcery', 'Reckless', 'Hidden', 'Invisible'].includes(n)) return '#7fc0f0';
  if (['Marked', 'Faerie Fire', 'Guided', 'Mocked', 'Slowed'].includes(n)) return '#e3b04b';
  if (n === 'Stable') return '#7fc77a';
  return '#e0573f';
}
function loop() { pulse++; if (fxActive()) dirty = true; if (dirty) OVB.stale = true; if (dirty || (modeOver() && (flipping() || (!RM && !slowDev() && pulse % 4 === 0))) || (!modeOver() && !RM && (inCombat() || envAnimating() || (pulse % 2 === 0 && toks().some(t => R.has(t, 'Raging') || ((t.alt | 0) > 0 && !t.dead))) || (pulse % 3 === 0 && toks().some(t => (t.sz || 1) > 1 && R.has(t, 'Squeezing')))))) { draw(); dirty = false; } requestAnimationFrame(loop); }

function cellFromEvent(e) {
  const rect = cv.getBoundingClientRect(); const size = cs();
  return [Math.floor((e.clientX - rect.left) / size), Math.floor((e.clientY - rect.top) / size)];
}
function tokAt(x, y) {
  const list = visible().filter(t => R.cells(t).some(([a, b]) => a === x && b === y));
  return list.find(t => !t.dead) || list[0] || null;
}
let painting = false, drag = null;
const scroller = () => $('#mapScroll');
// Touch: tap = click; long-press = token menu (or clear the ruler); two fingers = pinch-zoom and pan.
const TOUCH = { sawMouse: false, last: 'mouse', pts: new Map(), lp: null, lpFired: false, pinch: null, pan: null };
const touchy = () => TOUCH.last === 'touch' || TOUCH.last === 'pen' || (TOUCH.last === 'mouse' && !!(window.matchMedia && matchMedia('(pointer:coarse)').matches) && !TOUCH.sawMouse);
window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') TOUCH.sawMouse = true; }, { passive: true });
function lpCancel() { if (TOUCH.lp) { clearTimeout(TOUCH.lp.timer); TOUCH.lp = null; } }
function zoomAround(cx, cy, cellPx) {
  const inner = $('#mapInner'), r0 = inner.getBoundingClientRect(), sc = scroller();
  const fx = (cx - r0.left) / Math.max(1, r0.width), fy = (cy - r0.top) / Math.max(1, r0.height);
  UI.zoomed = true; UI.cs = Math.max(14, Math.min(120, cellPx)); draw(); dirty = true;
  const r1 = inner.getBoundingClientRect();
  sc.scrollLeft += (r1.left + fx * r1.width) - cx; sc.scrollTop += (r1.top + fy * r1.height) - cy;
}
function pinchCommit() { // fingers lifted: turn the stretched picture into a real, sharp redraw at the new size
  const P = TOUCH.pinch; if (!P) return; TOUCH.pinch = null; TOUCH.pinchDone = TOUCH.pts.size > 0;
  if (P.raf) cancelAnimationFrame(P.raf);
  const inner = $('#mapInner'); inner.style.transform = ''; inner.style.transformOrigin = ''; inner.style.willChange = '';
  if (P.over) UI.hexZoom = Math.max(.25, Math.min(5, P.cs * P.k)); else { UI.zoomed = true; UI.cs = Math.max(14, Math.min(120, P.cs * P.k)); }
  draw(); dirty = true;
  const r1 = inner.getBoundingClientRect(), sc = scroller();
  sc.scrollLeft += (r1.left + P.fx * r1.width) - P.x; sc.scrollTop += (r1.top + P.fy * r1.height) - P.y;
}
function pinchInfo() { const p = [...TOUCH.pts.values()]; return { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }; }
const touchSkip = e => e.target && e.target.closest && e.target.closest('#tokmenu,#condTip,button,input,select,textarea,a');
const mapArea = $('#mapScroll');
mapArea.addEventListener('pointerdown', e => {
  TOUCH.last = e.pointerType || 'mouse';
  if (e.pointerType !== 'touch' || touchSkip(e)) return;
  if (e.isPrimary) { if (TOUCH.pinch) pinchCommit(); TOUCH.pts.clear(); TOUCH.pan = null; TOUCH.pinchDone = false; } // a first finger means nothing else is down
  TOUCH.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (TOUCH.pts.size === 2 && ST.table) { // second finger: stop whatever the first finger started and pinch
    lpCancel(); drag = null; TOUCH.pan = null; painting = false; UI.box = null; if (UI.fogDrag) fogEnd(); UI.aoeDrag = null;
    const i = pinchInfo(), inner = $('#mapInner'), r0 = inner.getBoundingClientRect();
    TOUCH.pinch = { d: i.d, x0: i.x, y0: i.y, x: i.x, y: i.y, k: 1, over: modeOver(), cs: modeOver() ? (UI.hexZoom || 1) : cs(), fx: (i.x - r0.left) / Math.max(1, r0.width), fy: (i.y - r0.top) / Math.max(1, r0.height) };
    inner.style.transformOrigin = (i.x - r0.left) + 'px ' + (i.y - r0.top) + 'px'; inner.style.willChange = 'transform';
    try { mapArea.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    e.stopImmediatePropagation(); return;
  }
  if (TOUCH.pts.size > 2) { e.stopImmediatePropagation(); return; }
  TOUCH.lpFired = false; lpCancel();
  if (e.target !== cv) { // finger on the empty space around the map: pan
    TOUCH.pan = { x: e.clientX, y: e.clientY, sl: mapArea.scrollLeft, st: mapArea.scrollTop };
    try { mapArea.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    return;
  }
  if (ST.table && !modeOver() && !UI.mode && (!UI.tool || UI.tool === 'ruler')) {
    const c = cellFromEvent(e);
    TOUCH.lp = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { TOUCH.lp = null; if (TOUCH.pts.size !== 1) return; TOUCH.lpFired = true; drag = null; try { if (navigator.vibrate) navigator.vibrate(15); } catch (x) { /* fine */ } { const ht = tokAt(c[0], c[1]); if (ht) { condTip(ht, true); clearTimeout(condTip.t); condTip.t = setTimeout(() => condTip(null), 3500); } } const pl = planOf(tok(UI.sel)); if (!tokAt(c[0], c[1]) && !UI.mode && !UI.tool && !(pl && pl.pts.length) && !['+', '/'].includes(R.cellAt(ST.table.map, c[0], c[1]))) sendPing(c[0], c[1]); else menuAt(c[0], c[1]); }, 480) };
  }
}, true);
mapArea.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || !TOUCH.pts.has(e.pointerId)) return;
  TOUCH.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (TOUCH.lp && Math.hypot(e.clientX - TOUCH.lp.x, e.clientY - TOUCH.lp.y) > 10) lpCancel();
  if (TOUCH.pinch && TOUCH.pts.size === 2) {
    const i = pinchInfo(), P = TOUCH.pinch, lo = P.over ? .4 : 14, hi = P.over ? 5 : 120;
    P.k = Math.max(lo / P.cs, Math.min(hi / P.cs, i.d / Math.max(1, P.d))); P.x = i.x; P.y = i.y;
    if (!P.raf) P.raf = requestAnimationFrame(() => { P.raf = 0; $('#mapInner').style.transform = 'translate(' + (P.x - P.x0) + 'px,' + (P.y - P.y0) + 'px) scale(' + P.k + ')'; });
    e.stopImmediatePropagation(); return;
  }
  if (TOUCH.pan) { mapArea.scrollLeft = TOUCH.pan.sl - (e.clientX - TOUCH.pan.x); mapArea.scrollTop = TOUCH.pan.st - (e.clientY - TOUCH.pan.y); return; }
  if (TOUCH.lpFired) e.stopImmediatePropagation();
}, true);
function touchEnd(e) {
  if (e.pointerType !== 'touch' || !TOUCH.pts.has(e.pointerId)) return;
  TOUCH.pts.delete(e.pointerId); lpCancel();
  if (!TOUCH.pts.size) TOUCH.pan = null;
  if (TOUCH.pinch) { if (TOUCH.pts.size < 2) pinchCommit(); drag = null; e.stopImmediatePropagation(); return; }
  if (TOUCH.pinchDone) { if (!TOUCH.pts.size) TOUCH.pinchDone = false; drag = null; e.stopImmediatePropagation(); return; }
  if (TOUCH.lpFired) { drag = null; if (!TOUCH.pts.size) TOUCH.lpFired = false; e.stopImmediatePropagation(); }
}
mapArea.addEventListener('pointerup', touchEnd, true);
mapArea.addEventListener('pointercancel', touchEnd, true);
// Left button: a click acts on the map; a press-and-drag pans it.
cv.addEventListener('pointerdown', e => {
  if (!ST.table || e.button !== 0) return;
  if (!modeOver() && UI.tool === 'fog' && isDM()) { const c = cellFromEvent(e); fogStart(c, ptFromEvent(e)); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } return; }
  if (!modeOver() && UI.tool === 'ruler') { rulerDown(e); return; }
  if (!modeOver() && UI.tool === 'aoe') { aoeDown(ptFromEvent(e)); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } return; }
  if (!modeOver() && UI.mode === 'paint') {
    const [x, y] = cellFromEvent(e); const m = ST.table.map;
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
    painting = true; paintAt(x, y); return;
  }
  if (!modeOver() && e.shiftKey && isDM() && !UI.mode) {
    const c = cellFromEvent(e); UI.box = { a: c, b: c, add: true };
    try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    dirty = true; return;
  }
  const sc = scroller();
  drag = { x: e.clientX, y: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop, moved: false };
  try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
});
cv.addEventListener('pointermove', e => {
  if (!ST.table) return;
  if (UI.box) { UI.box.b = cellFromEvent(e); dirty = true; return; }
  if (UI.tool === 'ruler' && UI.ruler.length) { const h = rulerSnap(e), o = UI.rulerHover; if (!o || o[0] !== h[0] || o[1] !== h[1]) { UI.rulerHover = h; dirty = true; } }
  if (UI.aoeDrag) { aoeMove(ptFromEvent(e)); return; }
  if (UI.fogDrag) { const c = cellFromEvent(e); UI.hover = c; fogMove(c, ptFromEvent(e)); return; }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; cv.style.cursor = 'grabbing'; }
    if (drag.moved) { const sc = scroller(); sc.scrollLeft = drag.sl - dx; sc.scrollTop = drag.st - dy; return; }
  }
  if (modeOver()) { overPointer(e, false); return; }
  const c = cellFromEvent(e);
  if (!UI.hover || UI.hover[0] !== c[0] || UI.hover[1] !== c[1]) condTip(tokAt(c[0], c[1]));
  if (!UI.hover || UI.hover[0] !== c[0] || UI.hover[1] !== c[1]) { UI.hover = c; dirty = true; if (painting) paintAt(c[0], c[1]); }
});
cv.addEventListener('pointerup', e => {
  if (UI.box) { finishBox(); return; }
  if (UI.fogDrag) { fogEnd(); return; }
  if (UI.aoeDrag) { aoeUp(); return; }
  const d = drag; drag = null; cv.style.cursor = UI.tool ? 'crosshair' : '';
  if (!d || d.moved || !ST.table) return;
  if (modeOver()) { overPointer(e, true); return; }
  UI.shiftClick = e.shiftKey;
  const [x, y] = cellFromEvent(e); const m = ST.table.map;
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
  if (e.altKey || UI.tool === 'ping' || (e.shiftKey && !UI.mode && !tokAt(x, y))) { sendPing(x, y); return; } // Shift-click an empty square to ping it (Shift-click a token still adds it to a selection)
  if (m.segs && !UI.mode && !UI.tool && segDoorClick(ptFromEvent(e))) return;
  onCell(x, y);
});
function doorToggle(x, y) {
  const m = ST.table.map, ch = R.cellAt(m, x, y), s0 = tok(UI.sel);
  if (ch !== '+' && ch !== '/') return false;
  if (isDM() || (s0 && canCtl(s0) && R.gap(s0, { x, y, sz: 1 }) <= 1)) { const c = m.cells.split(''); c[y * m.w + x] = ch === '+' ? '/' : '+'; write('table/main', 'update', { map: { cells: c.join('') } }); staticKey = ''; addLog({ k: 'sys', head: (s0 && !isDM() ? s0.name + ' ' : 'A door ') + (ch === '+' ? (s0 && !isDM() ? 'opens a door.' : 'opens.') : (s0 && !isDM() ? 'closes a door.' : 'closes.')) }); return true; }
  if (ch === '+') { toast('Move next to the door to open it.'); return true; }
  toast('Move next to the door to close it.'); return true;
}
function menuAt(x, y) {
  if (!tokAt(x, y) && !UI.mode && ['+', '/'].includes(R.cellAt(ST.table.map, x, y)) && doorToggle(x, y)) return;
  if (UI.tool === 'ruler') { rulerClear(); return; }
  if (planOf(tok(UI.sel)) && planOf(tok(UI.sel)).pts.length) { planClear(); toast('Route cleared.'); return; }
  const t = tokAt(x, y);
  if (t && !isDM() && !canCtl(t) && !UI.mode && canSee(t) && t.kind !== 'prop') { lookPop(t); return; }
  if (t && (isDM() || canCtl(t)) && !UI.mode) { UI.sel = t.id; UI.tmOpen = t.id; UI.tmSize = false; UI.tmEdit = null; if (UI.tool === 'fog' || UI.tool === 'aoe') UI.tool = ''; }
  else UI.tmOpen = null;
  render();
}
cv.addEventListener('contextmenu', e => {
  if (!ST.table || modeOver()) return;
  e.preventDefault();
  if (TOUCH.last === 'touch' || TOUCH.last === 'pen') return; // long-press already handled it
  const [x, y] = cellFromEvent(e); menuAt(x, y);
});
cv.addEventListener('pointercancel', () => { drag = null; UI.box = null; if (UI.fogDrag) fogEnd(); UI.aoeDrag = null; dirty = true; });
// Scroll wheel zooms around the pointer
$('#mapScroll').addEventListener('wheel', e => {
  if (!ST.table || e.ctrlKey) return;
  e.preventDefault();
  const inner = $('#mapInner'), r0 = inner.getBoundingClientRect();
  const fx = (e.clientX - r0.left) / Math.max(1, r0.width), fy = (e.clientY - r0.top) / Math.max(1, r0.height);
  const step = Math.exp(-Math.max(-3, Math.min(3, e.deltaY / 100)) * 0.12);
  if (modeOver()) UI.hexZoom = Math.max(.25, Math.min(5, (UI.hexZoom || 1) * step));
  else { UI.zoomed = true; UI.cs = Math.max(14, Math.min(120, cs() * step)); }
  draw(); dirty = true;
  const r1 = inner.getBoundingClientRect(), sc = scroller();
  sc.scrollLeft += (r1.left + fx * r1.width) - e.clientX;
  sc.scrollTop += (r1.top + fy * r1.height) - e.clientY;
}, { passive: false });
window.addEventListener('pointerup', () => { if (painting) { painting = false; flushPaint(); } });
cv.addEventListener('pointerleave', () => { UI.hover = null; dirty = true; condTip(null); });
let paintBuf = null;
let ceilBuf = null;
function paintAt(x, y) {
  const m = ST.table.map;
  if (UI.paint && UI.paint[0] === 'c' && UI.paint.length === 2) { if (!ceilBuf) ceilBuf = (m.ceil && m.ceil.length === m.w * m.h ? m.ceil : '0'.repeat(m.w * m.h)).split(''); ceilBuf[y * m.w + x] = UI.paint[1]; ST.table.map.ceil = ceilBuf.join(''); dirty = true; FP.key = ''; return; }
  if (!paintBuf) paintBuf = m.cells.split('');
  paintBuf[y * m.w + x] = UI.paint; ST.table.map.cells = paintBuf.join(''); staticKey = ''; dirty = true;
}
function flushPaint() { if (ceilBuf) { const ceil = ceilBuf.join(''); ceilBuf = null; write('table/main', 'update', { map: { ceil } }); return; } if (!paintBuf) return; const cells = paintBuf.join(''); paintBuf = null; write('table/main', 'update', { map: { cells } }); }

const segDoors = m => (m.segs || []).filter(g => g[4] === 'd');
function segDoorClick(pt) {
  const m = ST.table.map; let best = null;
  segDoors(m).forEach(g => { const mx = (g[0] + g[2]) / 2, my = (g[1] + g[3]) / 2, d = Math.hypot(pt[0] - mx, pt[1] - my); if (d < .42 && (!best || d < best.d)) best = { g, d, mx, my }; });
  if (!best) return false;
  const s0 = tok(UI.sel), n = best.g[5], open = !!(m.dopen && m.dopen[n]);
  if (!isDM() && !(s0 && canCtl(s0) && Math.hypot(s0.x + (s0.sz || 1) / 2 - best.mx, s0.y + (s0.sz || 1) / 2 - best.my) <= 1.6)) { toast('Move next to the door to ' + (open ? 'close' : 'open') + ' it.'); return true; }
  write('table/main', 'update', { map: { dopen: { [n]: !open } } }); visCache.key = ''; LIT.key = '';
  addLog({ k: 'sys', head: (s0 && !isDM() ? s0.name : 'A door') + (s0 && !isDM() ? (open ? ' closes a door.' : ' opens a door.') : (open ? ' closes.' : ' opens.')) });
  render(); return true;
}
// the DM's view of ceiling heights: a tint per height and the number in each square
function drawCeilings(m, size) {
  const cols = { 0: 'rgba(110,180,255,.28)', 10: 'rgba(0,0,0,0)', 20: 'rgba(242,201,76,.16)', 30: 'rgba(242,150,60,.2)', 50: 'rgba(224,87,63,.22)', 90: 'rgba(180,90,200,.25)' };
  ctx.save(); ctx.font = '600 ' + Math.max(8, Math.round(size * .26)) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const c = R.cellAt(m, x, y); if (c === '#') continue; const f = ceilFt(m, x, y);
    ctx.fillStyle = cols[f] || 'rgba(242,201,76,.2)'; ctx.fillRect(x * size, y * size, size, size);
    if (f !== 10 || size >= 30) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(f ? f + '' : '☁', (x + .5) * size, (y + .5) * size); } }
  ctx.restore();
}
function drawSegDoors(size) {
  const m = ST.table.map; if (!m.segs) return;
  const dm = isDM();
  ctx.save();
  if (dm && (UI.mode === 'paint' || UI.showWalls)) { ctx.strokeStyle = 'rgba(224,87,63,.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; m.segs.forEach(g => { if (g[4] === 'd') return; ctx.beginPath(); ctx.moveTo(g[0] * size, g[1] * size); ctx.lineTo(g[2] * size, g[3] * size); ctx.stroke(); }); }
  segDoors(m).forEach(g => {
    const open = !!(m.dopen && m.dopen[g[5]]), x1 = g[0] * size, y1 = g[1] * size, x2 = g[2] * size, y2 = g[3] * size, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, ang = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
    const th = Math.max(5, size * .2);
    if (open) { ctx.strokeStyle = 'rgba(242,201,76,.8)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.strokeRect(-L / 2, -th / 2, L, th); }
    else { ctx.fillStyle = '#7a5232'; ctx.strokeStyle = '#2b1a0e'; ctx.lineWidth = 1.5; ctx.fillRect(-L / 2, -th / 2, L, th); ctx.strokeRect(-L / 2, -th / 2, L, th); ctx.fillStyle = '#e0b85a'; ctx.beginPath(); ctx.arc(L * .28, 0, Math.max(1.6, th * .22), 0, 7); ctx.fill(); }
    ctx.restore();
  });
  ctx.restore();
}
function onCell(x, y) {
  if (UI.tmOpen) { UI.tmOpen = null; UI.tmSize = false; UI.tmEdit = null; }
  const t = tokAt(x, y);
  if (UI.mode === 'place' && UI.place) { if (UI.place.kind === 'prop') placeProp(x, y); else if (UI.place.kind === 'pcPlace') placePC(x, y); else placeAt(x, y); return; }
  if (UI.mode === 'attack' && UI.atk) {
    if (!t) return toast('Click a creature to attack.');
    const a = UI.atk; UI.mode = null; UI.atk = null;
    const at = tok(a.casterId); if (at && at.kind === 'pc' && isB(at) && t.id !== at.id) { UI.atkQ = { a: a.casterId, w: a.atk, t: t.id }; atkPopup(); render(); return; }
    doAttack(a.casterId, a.atk, t.id); render(); return;
  }
  if (UI.mode === 'target' && UI.tgt) {
    const g = UI.tgt, c = tok(g.casterId);
    if (g.need === 'cell') {
      if (g.act.kind === 'teleport') {
        const d = R.gap(c, { x, y, sz: 1 }) * 5; if (d > g.act.range) return toast('Too far: ' + d + ' ft.');
        const occ = R.occ(toks(), c.id); if (R.cells({ x, y, sz: c.sz }).some(([a, b]) => R.blocked(ST.table.map, a, b) || occ[a + ',' + b])) return toast('Pick an open space.');
        return resolveAct(g.casterId, g.act, g.L, [], [x, y], g.opts);
      }
      if (!(g.act.aoe && g.act.aoe.self)) { const d = R.gap(c, { x, y, sz: 1 }) * 5; if (d > (g.act.range || 0)) return toast('Out of range (' + d + ' ft; range ' + g.act.range + ' ft).'); }
      return resolveAct(g.casterId, g.act, g.L, [], [x, y], g.opts);
    }
    if (!t) return toast('Click a creature.');
    if (g.act.kind === 'atk' || g.act.kind === 'auto') return fireRay(t.id);
    const rng = g.act.range === undefined ? 5 : g.act.range;
    if (R.dist(c, t) > rng) return toast('Out of range (' + R.dist(c, t) + ' ft; range ' + rng + ' ft).');
    if (g.need === 'tokens') {
      const i = g.picked.indexOf(t.id);
      if (i >= 0) g.picked.splice(i, 1); else if (g.picked.length < g.max) g.picked.push(t.id); else toast('Up to ' + g.max + ' targets.');
      render(); return;
    }
    return resolveAct(g.casterId, g.act, g.L, [t.id], null, g.opts);
  }
  // normal mode
  if (t && UI.shiftClick && isDM()) { UI.shiftClick = false; const m = UI.multi || (UI.multi = []); const i = m.indexOf(t.id); if (i >= 0) m.splice(i, 1); else m.push(t.id); render(); return; }
  if (UI.tele && isDM()) { teleTo(x, y); return; }
  if (UI.multi && UI.multi.length) { UI.multi = []; }
  if (t) UI.undoDel = null;
  if (!t) {
    const m = ST.table.map, ch = R.cellAt(m, x, y), s0 = tok(UI.sel);
    // doors open and close with a right-click (long-press on a phone); a left-click on an open doorway just walks there
    if (ch === '+' && !(isDM() && !s0)) return toast(TOUCH.last === 'touch' ? 'Long-press the door to open it.' : 'Right-click the door to open it.');
    if (ch === '+' && isDM() && !s0) { doorToggle(x, y); return; }
    if (ch === 'S' && isDM()) { const c = m.cells.split(''); c[y * m.w + x] = '+'; write('table/main', 'update', { map: { cells: c.join('') } }); staticKey = ''; addLog({ k: 'sys', head: 'A secret door is found!' }); return; }
    const pp = (isDM() || !manAt(x, y)) ? propAt(x, y) : null; if (pp && s0 && tryOpen(pp, s0)) return;
    if (isDM() && !s0) { const p = propAt(x, y); if (p) { UI.prop = p.id; UI.dmSub = 'props'; render(); return; } if (UI.prop) { UI.prop = null; render(); return; } }
  }
  if (t) {
    if (UI.sel === t.id && canCtl(t) && !inCombat()) { UI.sel = null; render(); return; }
    UI.sel = t.id; UI.spellCfg = null; if (UI.tmOpen !== t.id) UI.tmOpen = null; UI.tmSize = false; if (UI.tmEdit !== t.id) UI.tmEdit = null; render(); return;
  }
  const s = tok(UI.sel);
  if (s && canCtl(s)) {
    if (inCombat() && !isTurnOf(s) && !isDM()) return toast('Not ' + s.name + '\'s turn.');
    if (inCombat() && isTurnOf(s) && !s.locked) { planTap(s, x, y); return; }
    if (!inCombat() && !s.locked) { planTap(s, x, y); return; } // exploring: plot a route the same way, tap the end again to walk it
    moveTok(s, x, y, isDM() && (!inCombat() || !isTurnOf(s)));
    return;
  }
  UI.sel = null; render();
}

/* ---------- descriptive names for look-alike creatures ---------- */
const DESCRIPTORS = ['Grumpy', 'Sad', 'Happy', 'Chubby', 'Scrawny', 'Scarred', 'One-Eyed', 'Toothless', 'Hairy', 'Bald', 'Limping', 'Sneaky', 'Twitchy', 'Sleepy', 'Burly', 'Lanky', 'Squinting', 'Grinning', 'Snarling', 'Mangy', 'Hunched', 'Wild-Eyed', 'Nervous', 'Bold', 'Smelly', 'Shaggy', 'Tattered', 'Gaunt', 'Stout', 'Jittery', 'Brooding', 'Cackling', 'Bloated', 'Wiry', 'Crooked', 'Sullen', 'Shifty', 'Pale', 'Ruddy', 'Muddy', 'Rusty', 'Sniffling', 'Grizzled', 'Young', 'Old', 'Tiny', 'Hulking', 'Freckled', 'Bandaged', 'Drooling', 'Mumbling', 'Bug-Eyed', 'Lopsided', 'Sly', 'Cranky', 'Jolly', 'Wheezing', 'Dusty', 'Clumsy', 'Fierce', 'Quiet', 'Lucky', 'Patchy', 'Prickly', 'Moody', 'Proud', 'Restless', 'Greedy', 'Hungry', 'Yawning'];
function baseLabel(n) {
  n = String(n || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^([^,]+),\s*([^,]+)$/.exec(n);
  if (!m) return n;
  return /^(normal|common|ordinary|regular)$/i.test(m[2].trim()) ? m[1].trim() : m[2].trim() + ' ' + m[1].trim();
}
function descName(t) { return t.desc + ' ' + t.baseName; }
// Give a creature a descriptor ("Grumpy Orc") when others of its kind are about; renames a plain twin too.
function nickname(t, pending) {
  const key = t.mk || t.name;
  t.baseName = t.baseName || baseLabel(t.name);
  const kin = toks().filter(o => o.kind !== 'pc' && (o.mk || o.name) === key).concat((pending || []).filter(o => (o.mk || o.name) === key));
  if (!kin.length) return;
  const used = new Set(kin.map(o => o.desc).filter(Boolean)), inits = new Set(kin.map(o => (o.glyph || '')[0]));
  const pick = () => { const free = DESCRIPTORS.filter(d => !used.has(d)); if (!free.length) return null; const fresh = free.filter(d => !inits.has(d[0])); const pool = fresh.length ? fresh : free; const d = pool[Math.floor(Math.random() * pool.length)]; used.add(d); inits.add(d[0]); return d; };
  const glyphOf = o => (o.desc[0] + (o.baseName.replace(/[^A-Za-z]/g, '')[0] || '')).toUpperCase();
  kin.forEach(o => {
    if (o.desc) return;
    const d = pick(); if (!d) return;
    if ((pending || []).includes(o)) { o.baseName = o.baseName || baseLabel(o.name); o.desc = d; o.name = descName(o); o.glyph = glyphOf(o); }
    else { const n = clone(o); n.baseName = n.baseName || baseLabel(n.name); n.desc = d; n.name = descName(n); n.glyph = glyphOf(n); saveTok(o, n); }
  });
  const d = pick();
  if (d) { t.desc = d; t.name = descName(t); t.glyph = glyphOf(t); }
  else t.name = t.baseName + ' ' + (kin.length + 1);
}
/* ================= placement (DM) ================= */
function placeAt(x, y) {
  const p = UI.place; let t;
  if (p.kind === 'bmon') {
    t = mkMon(p.idx, { rollHp: p.rollHp }); nickname(t);
  } else if (p.kind === 'cmon') {
    t = CR.monster(p.idx, { det: p.det });
    if (p.det) { t.name = t.name + ' band'; t.sz = 2; }
    nickname(t);
  } else if (p.kind === 'monster') {
    t = R.monster(p.key, { rollHp: p.rollHp });
    t.mk = t.mk || p.key; t.glyph = S.MONSTERS[p.key].n.split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase();
    nickname(t);
  } else t = R.custom(p.data);
  t.side = p.side || t.side;
  if (p.side === 'party') t.color = '#3fa796'; else if (p.side === 'neutral') t.color = '#8a6fd1';
  t.hidden = !!p.hidden;
  const occ = R.occ(toks());
  if ((t.sz || 1) > 1) [x, y] = anchorFor(t, x, y);
  const fit = R.fitAt(ST.table.map, occ, t, x, y, true);
  if (!fit) return toast('Pick an open space' + ((t.sz || 1) > 1 ? ' (a ' + SIZES[sizeOf(t)].n + ' creature needs at least ' + ((t.sz || 1) - 1) + '×' + ((t.sz || 1) - 1) + ' clear squares to squeeze in).' : '.'));
  if (fit === 'squeeze') R.addC(t, 'Squeezing');
  t.x = x; t.y = y; t.id = R.uid();
  putTok(t);
  if (inCombat()) setTimeout(() => addToInit(t.id), 50);
  if (p.kind === 'custom') { UI.mode = null; UI.place = null; }
  render();
}

/* ================= rendering: panels ================= */
const cache = {};
function setHTML(id, html) {
  if (cache[id] === html) return;
  const el = document.getElementById(id); if (!el) return;
  const a = document.activeElement, aid = a && a.id, s = a && a.selectionStart, e2 = a && a.selectionEnd, scroll = el.scrollTop;
  el.innerHTML = html; cache[id] = html; el.scrollTop = scroll;
  if (aid && el.contains(document.getElementById(aid)) && document.getElementById(aid) !== a) { const n = document.getElementById(aid); n.focus(); try { if (s != null) n.setSelectionRange(s, e2); } catch (x) { /* not text */ } }
}
// the DM's "party in first person" switch: players go into first person while it's on (and no fight is running), and back to the map when it's off
function fpAuto() {
  if (!ST.table || isDM() || UI.home || modeOver()) return; const on = !!ST.table.fpAll;
  if (on !== FP.allSeen) { FP.allSeen = on; FP.optOut = false; }
  if (on && !UI.fp && !FP.optOut && !cb().on && fpWho()) { UI.fp = true; UI.fpFight = false; FP.auto = true; FP.key = ''; }
  if (!on && UI.fp && FP.auto) { UI.fp = false; FP.auto = false; }
}
function render() {
  fpAuto();
  CLON = tntOn(); BR.house.saves3 = !!(ST.table && (ST.table.saves3 || CLON)); // classless play always uses three saves
  BR.house.classless = CLON;
  { const bs = document.querySelector('.brand small'), want = CLON ? 'co-op tactics' : 'co-op tactics · Basic Fantasy'; if (bs && bs.textContent !== want) bs.textContent = want; }
  BR.SAVES3 = CLON ? ['Reflex', 'Resilience', 'Resolve'] : ['Might', 'Mettle', 'Mental'];
  document.body.classList.toggle('on-home', !!UI.home); // in-game pop-ups stay hidden on the start screen
  dirty = true;
  if (ST.table) { bfSync(); try { renderInitBar(); renderQuickBar(); renderPartyRail(); renderActMenu(); } catch (e) { console.warn(e); } }
  rebuildPB();
  trackReveals();
  renderTop(); renderHint(); renderTurn(); renderSheet(); renderDM(); renderSpeak(); renderBubbles(); renderBanner();
  if (!isDM() && UI.tab === 'nar') UI.tab = '';
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === UI.tab)));
  if (!isDM() && UI.tab === 'maps') UI.tab = '';
  ['turn', 'sheet', 'dm', 'nar', 'maps', 'jr', 'books'].forEach(k => { $('#p-' + k).hidden = UI.tab !== k; });
  renderBooks();
  $('#mapsTab').hidden = !isDM();
  renderMaps();
  $('#dmTab').hidden = !ST.owner;
  $('#narTab').hidden = !isDM();
  renderRail();
  renderTokMenu();
  journalWatch();
  renderJournal();
  clockChip();
  clkWatch();
  autoTick();
  SND.refresh();
  renderNar();
  renderHome();
  renderHandout();
  renderLootBox();
}
function renderTop() {
  const c = cb(), cur = tok(curId());
  let h = '';
  const mo = ST.table && ST.table.mode === 'over';
  h = '<button class="btn sm" data-a="home" title="Home screen">⌂ Home</button>' + (ST.owner ? '<div class="seg" role="group" aria-label="Map"><button data-a="mode" data-v="battle" aria-pressed="' + !mo + '">Battle map</button><button data-a="mode" data-v="over" aria-pressed="' + mo + '">Overland</button></div>' : (mo ? '<span class="chip">Overland travel</span>' : '')) + (mo ? '' : h);
  h += ST.owner ? '<div class="seg viewsw" role="group" aria-label="View"><button data-a="dmview" data-v="dm" aria-pressed="' + UI.dmView + '" title="See everything (V)">DM view</button><button data-a="dmview" data-v="pl" aria-pressed="' + !UI.dmView + '" title="See exactly what players see (V)">Player view</button></div>' : '<span class="chip">Player</span>';
  if (!mo) h += '<button class="btn sm fp-tog" data-a="fpToggle" aria-pressed="' + !!UI.fp + '" title="See through your character\'s eyes and walk one square at a time">👁 First person</button>';
  if (!mo && isDM()) h += '<button class="btn sm fp-tog" data-a="fpAll" aria-pressed="' + !!(ST.table && ST.table.fpAll) + '" title="Put every player into first person for exploring. Fights still switch to the map, and players go back into first person when the fight ends. Turn it off to return everyone to the map.">👥 Party 1st person' + (ST.table && ST.table.fpAll ? ': on' : '') + '</button>';
  h += ST.live ? '<span class="chip live" title="Everyone at the table sees changes as they happen">' + (ST.stale ? 'Reconnecting…' : 'Live') + '</span>' : '<span class="chip warn" title="Solo: only this device. Open the published page to play together">Solo</span>';
  setHTML('status', h);
}
function renderBanner() {
  let h = '';
  if (ST.readOnly) h = '<div class="banner">You can watch this table, but your access level can\'t change it. Ask your DM to share the page with you as an <b>Editor</b> (or Contributor on a team plan), then reload.</div>';
  else if (ST.live && !ST.loaded) h = '';
  setHTML('banner', h);
}
function renderHint() {
  if (modeOver()) { setHTML('hint', overHint()); return; }
  let h = '';
  UI.multi = (UI.multi || []).filter(id => tok(id));
  if (UI.multi.length && !UI.mode) { setHTML('hint', '<span><b>' + UI.multi.length + ' token' + (UI.multi.length > 1 ? 's' : '') + ' selected.</b> Press Delete to remove ' + (UI.multi.length > 1 ? 'them' : 'it') + '. Shift-click adds or removes one.</span><button class="btn sm pri" data-a="multiDel">Delete ' + UI.multi.length + '</button><button class="btn sm" data-a="multiClear">Clear selection</button>'); return; }
  if (UI.prop && tok(UI.prop) && isDM() && !UI.mode) { const p = tok(UI.prop); setHTML('hint', '<span><b>' + esc(p.n) + '</b> selected' + (p.hidden ? ' (hidden from players)' : '') + (isTrapProp(p) ? (p.spent ? ' · used up' : ' · armed') : '') + '.</span>' + (isTrapProp(p) && p.spent ? '<button class="btn sm" data-a="trapRearm">Re-arm</button>' : '') + '<button class="btn sm" data-a="propRot">Rotate ↻</button>' + (p.light > 0 ? '<button class="btn sm" data-a="propLight">' + (p.off ? 'Light it' : 'Put out') + '</button>' : '') + '<button class="btn sm" data-a="propHide">' + (p.hidden ? 'Show players' : 'Hide') + '</button><button class="btn sm" data-a="propMove">Move</button><button class="btn sm" data-a="propDel">Delete</button><button class="btn sm" data-a="propDesel">Done</button>'); return; }
  if (undoOk() && !UI.mode && !UI.undoDel && (isDM() || UNDO.snaps.some(s0 => canCtl(tok(s0.id) || s0)))) { const left = Math.ceil((30000 - (Date.now() - UNDO.t)) / 1000); setHTML('hint', '<span>' + esc(UNDO.label.charAt(0).toUpperCase() + UNDO.label.slice(1)) + ' done.</span><button class="btn sm" data-a="undoRoll">↶ Take it back</button><span class="small muted">' + left + ' s</span>'); return; }
  if (UI.undoDel && !UI.mode) { setHTML('hint', '<span>Removed ' + UI.undoDel.length + ' token' + (UI.undoDel.length > 1 ? 's' : '') + '.</span><button class="btn sm" data-a="undoDel">Undo (Ctrl+Z)</button>'); return; }
  if (UI.mode === 'target' && UI.tgt) {
    const g = UI.tgt; const a = g.act;
    const what = g.need === 'cell' ? (a.kind === 'teleport' ? 'an open square' : (a.aoe && a.aoe.self ? 'a direction' : 'where it lands')) : g.need === 'tokens' ? 'up to ' + g.max + ' creatures, then Confirm' : 'a target';
    h = '<span><b>' + esc(a.n) + '</b>: click ' + what + (g.remaining > 1 ? ' · ' + g.remaining + ' left' : '') + '.</span>';
    if (g.need === 'tokens') h += '<button class="btn sm pri" data-a="confirmTargets"' + (g.picked.length ? '' : ' disabled') + '>Confirm ' + g.picked.length + '</button>';
    if (g.paid && g.remaining > 0) h += '<button class="btn sm" data-a="cancel">Done</button>'; else h += '<button class="btn sm" data-a="cancel">Cancel (Esc)</button>';
  } else if (UI.mode === 'attack' && UI.atk) {
    h = '<span><b>' + esc(UI.atk.atk.n) + '</b>: click a creature to attack.</span><button class="btn sm" data-a="cancel">Cancel (Esc)</button>';
  } else if (UI.mode === 'place' && UI.place) {
    h = '<span>Click squares to place <b>' + esc(UI.place.label) + '</b>.</span><button class="btn sm" data-a="cancel">Stop placing</button>';
  } else if (UI.mode === 'paint') {
    h = '<span>Painting <b>' + (({ '#': 'walls', '.': 'floor', ':': 'rubble (difficult)', '~': 'water (difficult)', '+': 'doors', 'S': 'secret doors', c0: 'the normal ceiling', co: 'open sky' })[UI.paint] || (UI.paint[0] === 'c' && UI.paint.length === 2 ? UI.paint[1] + '0 ft ceilings' : FLOORS[UI.paint] || UI.paint)) + '</b>: click or drag on the map.</span><button class="btn sm" data-a="cancel">Done painting</button>';
  } else {
    const s = tok(UI.sel);
    const partyDown = fogOn() && toks().some(t => t.side === 'party' && !t.dead) && !toks().some(t => t.side === 'party' && !t.dead && t.hp > 0 && !R.has(t, 'Unconscious'));
    if (partyDown) h = '<span><b>Everyone in the party is unconscious</b>, so the fog shows only what they last saw. Heal someone (Sheet tab) to see again.</span>';
    else if (s && canCtl(s)) {
      if (inCombat() && isTurnOf(s)) { const P = planOf(s), tp = touchy(); h = P && P.pts.length ? '<span><b>' + esc(s.name) + '</b>: route ' + planUsed(P) + ' ft, ' + (econ(s).moveLeft - planUsed(P)) + ' ft left. ' + (tp ? 'Tap' : 'Click') + ' more squares to turn corners; ' + (tp ? 'tap' : 'click') + ' the last point again to move. ' + (tp ? 'Press and hold' : 'Right-click or Esc') + ' to clear.</span>' : '<span><b>' + esc(s.name) + '</b>: ' + econ(s).moveLeft + ' ft of movement left. ' + (tp ? 'Tap' : 'Click') + ' a lit square to start a route.</span>'; }
      else if (inCombat()) h = '<span><b>' + esc(s.name) + '</b> is waiting. Reactions only until their turn.</span>';
      else h = '<span><b>' + esc(s.name) + '</b> selected: ' + (touchy() ? 'tap' : 'click') + ' any open square to move.</span>';
    } else if (s && s.kind === 'pc' && !s.owner && !isDM()) h = '<span><b>' + esc(s.name) + '</b> selected. No one is playing this character yet.</span><button class="btn sm pri" data-a="claim">Play this character</button><button class="btn sm" data-a="tab" data-v="sheet">See sheet</button>';
    else if (s) h = '<span><b>' + esc(s.name) + '</b> selected' + (isDM() ? '' : (s.side === 'party' ? ', played by someone else' : '')) + '.</span><button class="btn sm" data-a="tab" data-v="sheet">See sheet</button>';
    else if (!myPCs().length && !isDM()) h = '<span>Welcome! Make a character to join the table.</span><button class="btn sm pri" data-a="newPC">Create character</button>';
    else h = '<span class="muted">' + (touchy() ? 'Tap a token to select it, then tap squares to plot a route (you can turn corners); tap the last point again and it walks there, hopping square by square. Tap the token again to put it down. Press and hold a token for its menu, or an empty square to ping it. Pinch to zoom. ' : 'Click a token to select it; right-click it for its menu. Shift-click a square to ping it. ') + (isDM() && !touchy() ? 'Shift-drag to select several, then press Delete to remove them. Use the DM tab to add creatures and paint the map.' : '') + '</span>';
  }
  setHTML('hint', h);
}
function hpLine(t) {
  const showAll = isDM() || canCtl(t) || t.side === 'party';
  if (!showAll) return t.dead ? 'Dead' : (t.hp <= t.maxHp / 2 ? 'Bloodied' : (t.hp < t.maxHp ? 'Wounded' : 'Unhurt'));
  return t.hp + ' / ' + R.maxHpNow(t) + (t.tmp ? ' (+' + t.tmp + ' temp)' : '');
}
function renderTurn() {
  if (modeOver()) { renderTravel(); return; }
  if (UI.tab === 'sheet') { setHTML('p-turn', ''); return; }
  let h = '';
  const c = cb();
  if (c.on) {
    h += '<h2>Initiative</h2><ol class="init">' + c.order.map((o, i) => { const t = tok(o.id); if (!t || !(isDM() || hidOk(t))) return ''; const seen = isDM() || seenTok(t); return '<li class="' + (i === c.idx ? 'cur' : '') + (t.dead ? ' dead' : '') + '"><span class="dot" style="background:' + (seen ? sideCol(t.side) : '#555') + '"></span><button class="n" style="background:none;border:0;text-align:left;padding:0"' + (seen ? ' data-a="sel" data-id="' + esc(t.id) + '"' : '') + '>' + (t.dead ? '☠ ' : '') + esc(shownName(t)) + '</button><span class="v">' + (t.dead ? 'dead' : sysC() ? (o.init >= 2 ? 'Party' : 'Foes') + (o.skip && c.round === 1 ? ' · lost turn' : '') : Math.floor(o.init)) + '</span></li>'; }).join('') + '</ol>';
  }
  // actor
  let actor = tok(UI.sel);
  if (!(actor && canCtl(actor))) { const cur = tok(curId()); actor = cur && canCtl(cur) ? cur : (myPCs()[0] || null); }
  if (!actor) {
    h += '<h2>' + (c.on ? 'Waiting' : 'Your party') + '</h2>';
    if (!isDM()) {
      const mine = myPCs();
      if (!mine.length) h += '<p>You don\'t have a character at this table yet.</p><button class="btn pri" data-a="newPC">Create a character</button>';
      else h += '<p class="muted">Select your token to act.</p>' + mine.map(t => '<button class="btn" data-a="sel" data-id="' + esc(t.id) + '">' + esc(t.name) + '</button>').join(' ');
    } else h += '<p class="muted">Select any token on the map to run it. Monsters and NPCs act from here on their turn.</p><button class="btn" data-a="newPC">Create a character</button>';
    setHTML('p-turn', h); return;
  }
  if (isC(actor)) { setHTML('p-turn', renderTurnC(actor, h)); return; }
  if (isB(actor)) { setHTML('p-turn', renderTurnB(actor, h)); return; }
  setHTML('p-turn', turn5e(actor, h));
}
function turn5e(actor, h) {
  const c = cb();
  const a = actor, mine = isTurnOf(a), off = c.on && !mine;
  const e = econ(a);
  h += '<h2>' + esc(a.name) + (off ? ' <span class="muted small">(off-turn: reactions)</span>' : '') + '</h2>';
  if (c.on) {
    const ts = e.ts; const pip = (ok, lbl) => '<span class="pip ' + (ok ? 'y' : 'n') + '">' + lbl + '</span>';
    h += '<div class="econ">' + pip(ts.act > 0 || ts.atk > 0, 'Action' + (ts.act > 1 ? ' ×' + ts.act : '')) + (ts.atk > 0 ? pip(true, ts.atk + ' attack' + (ts.atk > 1 ? 's' : '') + ' left') : '') + pip(ts.bon > 0, 'Bonus') + pip(ts.rea > 0, 'Reaction') + (ts.bat > 0 ? pip(true, ts.bat + ' bonus strike' + (ts.bat > 1 ? 's' : '')) : '') + '<span class="pip y">Move ' + e.moveLeft + '/' + e.budget + ' ft</span></div>';
  }
  h += '<div class="hp"><i style="width:' + Math.round(100 * Math.max(0, a.hp) / Math.max(1, R.maxHpNow(a))) + '%;background:' + (a.hp > R.maxHpNow(a) / 2 ? 'var(--ok)' : 'var(--foe)') + '"></i></div><div class="row small muted">HP ' + esc(hpLine(a)) + ' · AC ' + R.acNow(a) + ' · Speed ' + R.speedNow(a) + ' ft' + (a.conc ? ' · Concentrating: ' + esc(a.conc.n) : '') + '</div>';
  // death saves
  if (a.kind === 'pc' && a.hp <= 0 && !a.dead && !R.has(a, 'Stable')) {
    h += '<div class="card" style="margin-top:10px"><b>Dying.</b> ' + (a.ds ? a.ds.s + ' successes, ' + a.ds.f + ' failures. ' : '') + '<button class="btn pri" data-a="deathSave" data-id="' + esc(a.id) + '">Roll death save</button></div>';
  }
  h += '<h3>Roll mode</h3><div class="seg" role="group">' + ['auto', 'adv', 'dis'].map(m => '<button data-a="adv" data-v="' + m + '" aria-pressed="' + (UI.adv === m) + '">' + ({ auto: 'Automatic', adv: 'Advantage', dis: 'Disadvantage' })[m] + '</button>').join('') + '</div>';
  // riders
  const riders = [];
  if ((a.spells || []).includes('divine_smite') && R.slotOptions(a, S.SPELLS.divine_smite).length) riders.push({ k: 'smite', n: 'Divine Smite on hit' });
  R.riders(a).forEach(r => riders.push({ k: r.k, n: r.n + ' on hit' }));
  // weapons
  h += '<h3>' + (off ? 'Opportunity attack (uses Reaction)' : 'Attacks' + (a.kind !== 'pc' && (a.multi || 1) > 1 ? ' · Multiattack ×' + a.multi : R.attacksPer(a) > 1 ? ' · Extra Attack ×' + R.attacksPer(a) : '')) + '</h3>';
  if (riders.length) h += '<div class="row" style="margin-bottom:6px">' + riders.map(r => '<label class="pick" style="padding:4px 8px"><input type="checkbox" data-c="rider" data-k="' + r.k + '"' + (UI.riders[r.k] ? ' checked' : '') + '>' + esc(r.n) + '</label>').join('') + '</div>';
  const atks = (a.attacks || []).filter(x => !off || !x.ranged);
  h += '<div class="acts">' + atks.map((x, i) => {
    const can = !c.on || (off ? e.ts.rea > 0 : (e.ts.act > 0 || e.ts.atk > 0 || (x.unarmed && e.ts.bat > 0)));
    return '<button class="btn" data-a="atk" data-id="' + esc(a.id) + '" data-i="' + (a.attacks.indexOf(x)) + '"' + (can && !R.incap(a) ? '' : ' disabled') + '>' + esc(x.n) + '<span class="sub">' + R.sgn(x.bonus) + ' · ' + esc(x.dice) + (x.mod ? R.sgn(x.mod) : '') + ' ' + esc(x.type) + (x.ranged ? ' · ' + x.range + '/' + (x.long || x.range) + ' ft' : x.range > 5 ? ' · reach ' + x.range : '') + '</span></button>';
  }).join('') + '</div>';
  if (a.note) h += '<p class="small muted">' + esc(a.note) + '</p>';
  // spells
  const spells = (a.spells || []).concat((a.miSpells || []).filter(k => !(a.spells || []).includes(k))).map(k => S.SPELLS[k]).filter(Boolean);
  if (spells.length) {
    h += '<h3>Spells' + (a.dc ? ' · attack ' + R.sgn(a.satk) + ', save DC ' + R.spellDC(a) : '') + '</h3>';
    h += slotPips(a);
    if (a.conc) { const sp = S.SPELLS[a.conc.k]; if (sp && sp.repeat) h += '<button class="btn" style="margin:4px 0" data-a="repeat" data-id="' + esc(a.id) + '">Repeat ' + esc(sp.n) + '<span class="sub">' + (sp.repeat === 'free' ? 'when a creature enters or starts its turn there' : 'uses your ' + (sp.repeat === 'bonus' ? 'Bonus Action' : 'Action')) + '</span></button>'; }
    h += '<div class="acts">' + spells.filter(sp => !off || sp.time === 'reaction').map(sp => {
      const opts = R.slotOptions(a, sp); const can = (sp.lvl === 0 || opts.length) && (!c.on || timeOk(e.ts, sp.time, off));
      return '<button class="btn" data-a="spell" data-id="' + esc(a.id) + '" data-k="' + sp.k + '"' + (can && !R.incap(a) ? '' : ' disabled') + '>' + esc(sp.n) + '<span class="sub">' + (sp.lvl ? 'L' + sp.lvl : 'Cantrip') + ' · ' + ({ action: 'Action', bonus: 'Bonus', reaction: 'Reaction' })[sp.time] + (sp.conc ? ' · C' : '') + '</span></button>';
    }).join('') + '</div>';
    if (UI.spellCfg && UI.spellCfg.id === a.id) h += spellCfgHtml(a);
  }
  // features
  const feats = R.features(a).filter(f => !off || f.time === 'reaction');
  if (feats.length) {
    h += '<h3>Features</h3>' + resPips(a) + '<div class="acts">' + feats.map(f => {
      const can = f.ok && (!c.on || timeOk(e.ts, f.time, off));
      return '<button class="btn" data-a="feat" data-id="' + esc(a.id) + '" data-k="' + f.k + '"' + (can ? '' : ' disabled') + '>' + esc(f.n) + '<span class="sub">' + ({ action: 'Action', bonus: 'Bonus', reaction: 'Reaction', free: 'Free', attack: 'Replaces an attack' })[f.time] + '</span></button>';
    }).join('') + '</div>';
    if (a.cls === 'paladin') h += '<label class="f" style="margin-top:6px">Lay on Hands amount <input type="number" id="lohAmt" min="1" value="' + UI.lohAmt + '" data-c="loh"></label>';
  }
  if (!off) {
    h += '<h3>Basic actions</h3><div class="acts">' + [['dash', 'Dash', 'action'], ['dodge', 'Dodge', 'action'], ['disengage', 'Disengage', 'action'], ['hide', 'Hide', 'action'], ['help', 'Help', 'action']].map(([k, n, tm]) => '<button class="btn" data-a="basic" data-id="' + esc(a.id) + '" data-k="' + k + '"' + (!c.on || e.ts.act > 0 ? '' : ' disabled') + '>' + n + '</button>').join('') + '</div>';
  }
  if (c.on && (mine || isDM()) && curId() && canCtl(tok(curId()))) h += '<div class="row" style="margin-top:14px"><button class="btn pri" data-a="endTurn">End ' + esc((tok(curId()) || {}).name || '') + '\'s turn</button></div>';
  return h;
}
function timeOk(ts, time, off) {
  if (off) return time === 'reaction' && ts.rea > 0;
  if (time === 'action') return ts.act > 0;
  if (time === 'bonus') return ts.bon > 0;
  if (time === 'reaction') return ts.rea > 0;
  if (time === 'attack') return ts.act > 0 || ts.atk > 0;
  return true;
}
function slotPips(a) {
  if (!a.slots && !(a.res && a.res.mi)) return '';
  let h = '<div class="econ">';
  if (a.slots && a.slots.P) h += '<span class="pip ' + (a.slots.P[1] < a.slots.P[0] ? 'y' : 'n') + '">Pact slots L' + a.slots.plv + ': ' + (a.slots.P[0] - a.slots.P[1]) + '/' + a.slots.P[0] + '</span>';
  else if (a.slots) Object.keys(a.slots).forEach(l => { const s = a.slots[l]; h += '<span class="pip ' + (s[1] < s[0] ? 'y' : 'n') + '">L' + l + ': ' + (s[0] - s[1]) + '/' + s[0] + '</span>'; });
  if (a.res && a.res.mi) h += '<span class="pip ' + (a.res.mi[1] < a.res.mi[0] ? 'y' : 'n') + '">Free ' + esc((S.SPELLS[(a.miSpells || []).slice(-1)[0]] || {}).n || 'spell') + '</span>';
  return h + '</div>';
}
const RES_N = { rage: 'Rage', sw: 'Second Wind', as: 'Action Surge', focus: 'Focus', loh: 'Lay on Hands', bi: 'Inspiration', cd: 'Channel Divinity', is: 'Innate Sorcery', sp: 'Sorcery Pts', breath: 'Breath', giant: 'Giant Ancestry', adr: 'Adrenaline', fsmite: 'Free Smite', mi: 'Free spell' };
function resPips(a) { const r = a.res || {}; const ks = Object.keys(r).filter(k => k !== 'mi'); if (!ks.length) return ''; return '<div class="econ">' + ks.map(k => '<span class="pip ' + (r[k][1] < r[k][0] ? 'y' : 'n') + '">' + (RES_N[k] || k) + ' ' + (r[k][0] - r[k][1]) + '/' + r[k][0] + '</span>').join('') + '</div>'; }
function spellCfgHtml(a) {
  const sp = S.SPELLS[UI.spellCfg.k]; const opts = R.slotOptions(a, sp);
  let h = '<div class="card" style="margin-top:8px"><b>' + esc(sp.n) + '</b>' + (sp.note ? '<div class="small muted">' + esc(sp.note) + '</div>' : '');
  if (sp.types) h += '<label class="f" style="margin-top:6px">Damage type <select id="dmgType" data-c="dmgType">' + sp.types.map(t => '<option' + (UI.spellCfg.type === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>';
  h += '<div class="row" style="margin-top:8px">' + opts.map(L => '<button class="btn sm pri" data-a="castAt" data-id="' + esc(a.id) + '" data-l="' + L + '">' + (L === 'mi' ? 'Free cast (feat)' : L === 'free' ? 'Free cast' : 'Cast at L' + L) + '</button>').join('') + '<button class="btn sm" data-a="cfgClose">Cancel</button></div></div>';
  return h;
}
/* ---------- Characters: the party, and who else is on the map ---------- */
function charListHtml() { return '';
}
function charListHtmlOld() {
  const seg = UI.charSeg || 'party', party = allToks().filter(t => t.kind === 'pc'), mapL = toks().filter(t => t.kind !== 'pc' && t.kind !== 'prop' && t.kind !== 'handout' && t.kind !== 'shape' && !t.illusion && (isDM() || (canSee(t) && !t.hidden)));
  const L = seg === 'party' ? party : mapL;
  let h = '<div class="chl"><div class="seg" role="group" aria-label="Show"><button data-a="charSeg" data-v="party" aria-pressed="' + (seg === 'party') + '">Party</button><button data-a="charSeg" data-v="map" aria-pressed="' + (seg === 'map') + '">On the map</button></div><div class="chl-l">';
  L.forEach(t => { const w = healthWord(t) || ['', '#7fc77a']; h += '<button class="chl-r' + (UI.sel === t.id ? ' on' : '') + '" data-a="charPick" data-id="' + esc(t.id) + '"><span class="chl-d" style="background:' + esc(t.color || '#3a4a44') + ';border-color:' + w[1] + '"></span><span class="chl-n">' + esc(shownName(t)) + (t.off ? ' <small>(not placed)</small>' : '') + '</span><span class="chl-w" style="color:' + w[1] + '">' + esc(w[0]) + '</span></button>'; });
  if (!L.length) h += '<p class="muted small" style="margin:6px 2px">' + (seg === 'party' ? 'No characters yet.' : 'Nobody else on the map.') + '</p>';
  return h + '</div></div>';
}
function itemRowB(t, i, edit) { const w = bfItemWarn(t, i); return '<div class="le" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' + itemPic(i) + '<span style="flex:1;min-width:140px">' + esc(bfItemLabel(i)) + (i.kind === 'armor' && i.off ? ' <span class="muted small">(not worn)</span>' : '') + (w ? '<span class="small" style="display:block;color:#f3a08f">' + esc(w) + '</span>' : '') + '</span>' + (edit ? (potionUse(i) ? '<button class="btn sm pri" data-a="bUseItem" data-id="' + esc(i.id) + '" title="' + esc(potionUse(i).tip) + '">' + potionUse(i).verb + '</button>' : '') + (i.kind === 'armor' && !t.inv ? '<button class="btn sm" data-a="bWear" data-id="' + esc(i.id) + '">' + (i.off ? 'Wear' : 'Take off') + '</button>' : '') + ((i.qty | 0) > 1 || i.kind === 'ammo' ? '<button class="btn sm" data-a="bQty" data-id="' + esc(i.id) + '" data-v="-1" aria-label="Use one">−1</button>' : '') + '<button class="btn sm" data-a="stashPut" data-id="' + esc(i.id) + '" title="Put it in the party stash">→ Stash</button><button class="btn sm" data-a="bDrop" data-id="' + esc(i.id) + '" aria-label="Drop ' + esc(i.n) + '">Drop</button>' : '') + '</div>'; }
/* ---------- the paper doll: tap an item, then tap where it goes ---------- */
// little line pictures for empty slots (hover, or tap on a phone, says what goes there)
const SLOT_ICON = (() => { const o = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"', w = p => '<svg viewBox="0 0 24 24" width="22" height="22" ' + o + ' aria-hidden="true">' + p + '</svg>';
  return { head: w('<path d="M5 15a7 7 0 0 1 14 0v3H5z"/><path d="M12 8v10M8 15h3M13 15h3"/>'), neck: w('<path d="M6 4c0 7 3 10 6 10s6-3 6-10"/><path d="M12 14l-2 3 2 3 2-3z"/>'),
    armor: w('<path d="M8 3l-4 3 2 4 2-1v11h8V9l2 1 2-4-4-3c-1 2-2 3-4 3S9 5 8 3z"/>'), cloak: w('<path d="M9 4h6l1 3 3 13H5L8 7z"/><path d="M9 4c1 2 5 2 6 0"/>'),
    back: w('<rect x="6" y="6" width="12" height="15" rx="3"/><path d="M9 6V4h6v2M9 13h6v4H9z"/>'), gloves: w('<path d="M7 20v-7l-2-3 1-1 2 2V5a1 1 0 0 1 2 0v5V4a1 1 0 0 1 2 0v6V5a1 1 0 0 1 2 0v6V7a1 1 0 0 1 2 0v8l-2 5z"/>'),
    main: w('<path d="M19 4l-9 9M19 4h-3M19 4v3"/><path d="M8 12l4 4M7 17l3-3M5 19l2-2"/>'), off: w('<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>'),
    ranged: w('<path d="M7 3c6 3 6 15 0 18"/><path d="M7 3v18"/><path d="M4 12h15M16 10l3 2-3 2"/>'), ammo: w('<path d="M5 19L17 7M14 6l3 1 1 3M5 16l3 3M7 14l3 3"/>'),
    belt: w('<rect x="3" y="9" width="18" height="6" rx="1"/><rect x="10" y="8" width="5" height="8" rx="1"/><path d="M12 12h3"/>'), boots: w('<path d="M8 3h5v10l6 3v4H6V13z"/><path d="M6 17h13"/>'),
    ring: w('<circle cx="12" cy="14" r="6"/><path d="M10 6l2-3 2 3-2 2z"/>'), hook: w('<path d="M12 3v8a4 4 0 1 1-4 4"/><circle cx="12" cy="3" r="1"/>') }; })();
const slotIcon = sl => SLOT_ICON[sl.replace(/2$/, '').replace(/^(ring|hook)\d$/, '$1')] || '';
function invDollHtml(t, edit) {
  const it = t.items || [], pick = it.find(i => i.id === UI.invPick), hs = BR.handSlots(t), set2 = (t.wset | 0) === 2;
  const at = sl => it.find(i => i.slot === sl);
  const slot = (sl, label) => { const i = at(sl), glow = pick && pick !== i && BR.fits(pick, sl), on = pick && pick === i;
    const wl = i && CLON && t.cls === 'classless' && (i.kind === 'armor' || i.kind === 'weapon') ? ' · ' + CL.wearLeft(t, i) + '/' + CL.wearOf(t, i) : '';
    const am = i && sl.startsWith('ranged') ? (it.find(a => a.kind === 'ammo' && i.n && new RegExp(((BR.weaponDef(i.base || i.n) || {}).ammo || 'zz'), 'i').test(a.n)) || null) : null;
    return '<button class="iv-s' + (i ? ' full' : '') + (glow ? ' glow' : '') + (on ? ' on' : '') + '" data-a="invSlot" data-v="' + sl + '" data-id="' + esc(t.id) + '"' + (edit ? '' : ' disabled') + (i ? ' title="' + esc(((BR.SLOT_NAME[sl] || BR.SLOT_NAME[sl.replace(/2$/, '')]) || sl) + ': ' + i.n) + (glow ? '. Tap to put ' + esc(pick.n) + ' here.' : '') + '"' : ' data-tip="' + esc(BR.slotTip(sl)) + '"') + (sl === 'ammo' ? ' data-small="1"' : '') + '>' +
      (i ? '<span class="iv-i">' + itemPic(i) + esc(i.n) + (am ? ' <small>· ' + (am.qty | 0) + '</small>' : '') + (wl ? '<small>' + wl + '</small>' : '') + '</span>' : '<span class="iv-e" aria-label="' + esc(BR.slotTip(sl)) + '">' + slotIcon(sl) + '</span>') + '</button>'; };
  const cap = s2 => '<span class="iv-c">' + s2 + '</span>';
  let h = '<div class="iv">';
  if (edit) h += '<div class="iv-hint">' + (pick ? '<b>' + esc(pick.n) + '</b> picked up. ' + (pick.slot || pick.inPouch ? 'Tap a glowing slot to move it, or <button class="btn sm" data-a="invPack" data-id="' + esc(t.id) + '">put it in the backpack</button>' : 'Tap a glowing slot, or tap it again to put it back.') + ' <button class="btn sm" data-a="invPick" data-id="' + esc(t.id) + '" data-i="">Cancel</button>' : 'Tap an item, then tap where it goes.' + (inCombat() ? ' In a fight, getting something out of the pack takes your action (use it next turn); things on your belt, on the straps, in your pockets, or in a pouch on your belt or straps are free to grab.' : '')) + '</div>';
  h += '<div class="iv-doll"><div class="iv-col">' + ['head', 'neck', 'armor', 'cloak', 'back', 'gloves'].map(sl => '<div class="iv-w">' + slot(sl) + '</div>').join('') + '</div>';
  const w = healthWord(t) || ['', '#7fc77a'];
  h += '<div class="iv-mid"><div class="iv-por"><div class="iv-hk">' + slot('hook1', 'Hook') + slot('hook2', 'Hook') + '</div><span class="iv-face" style="background:' + esc(t.color || '#3a4a44') + ';border-color:' + w[1] + '">' + tokPic(t) + '</span><div class="iv-hk">' + slot('hook3', 'Hook') + slot('hook4', 'Hook') + '</div></div><div class="iv-rings"><div class="iv-w">' + slot('ring1') + '</div><div class="iv-w">' + slot('ring2') + '</div></div></div>';
  h += '<div class="iv-col"><div class="seg iv-set" role="group" aria-label="Weapon sets"><button data-a="wsetSwap" data-id="' + esc(t.id) + '" data-v="1" aria-pressed="' + !set2 + '"' + (edit ? '' : ' disabled') + '>Set 1</button><button data-a="wsetSwap" data-id="' + esc(t.id) + '" data-v="2" aria-pressed="' + set2 + '"' + (edit ? '' : ' disabled') + '>Set 2</button></div>' +
    [[hs[0], 'Main hand'], [hs[1], 'Off hand'], [hs[2], 'Ranged'], ['ammo', 'Ammo'], ['belt', 'Belt'], ['boots', 'Boots']].map(([sl, n]) => '<div class="iv-w' + (sl === 'ammo' ? ' iv-am' : '') + '">' + slot(sl, n) + '</div>').join('') + '</div></div>';
  const pack = it.filter(i => (!i.slot || !BR.SLOTS.concat(['main2', 'off2', 'ranged2']).includes(i.slot)) && !i.strap && !(i.inPouch && it.some(x => x.id === i.inPouch))), PI = BR.packInfo(t), pct = Math.min(100, Math.round(PI.used / Math.max(1, PI.cap) * 100));
  h += '<div class="iv-cap' + (PI.used > PI.cap ? ' over' : '') + '"><span>' + esc(PI.name) + '</span><span class="iv-bar"><i style="width:' + pct + '%"></i></span><b>' + PI.used + ' / ' + PI.cap + '</b></div>' + (PI.used > PI.cap ? '<div class="iv-warn">Overfull by ' + (PI.used - PI.cap) + ': drop something, strap it outside, or wear a bigger pack.</div>' : '');
  if (PI.straps || PI.strapped.length) { const canGo = pick && edit && BR.canStrap(pick) && !pick.strap, cells = PI.strapped.map(i => '<button class="iv-p strap' + (pick === i ? ' on' : '') + '" data-a="invPick" data-id="' + esc(t.id) + '" data-i="' + esc(i.id) + '"' + (edit ? '' : ' disabled') + ' title="' + esc(i.n + ' · strapped outside') + '">' + itemPic(i) + '<span>' + esc(i.n) + '</span></button>');
    for (let k = PI.strapped.length; k < PI.straps; k++) cells.push(canGo ? '<button class="iv-p strap empty glow" data-a="invStrapTo" data-id="' + esc(t.id) + '" title="Strap ' + esc(pick.n) + ' here">strap</button>' : '<span class="iv-p strap empty">strap</span>');
    const half = Math.ceil(Math.max(PI.straps, cells.length) / 2);
    h += '<div class="iv-straps"><span class="iv-c">Strapped outside · ' + PI.strapped.length + ' / ' + PI.straps + '</span><div class="iv-side"><span class="iv-c">Left</span><div class="iv-sr">' + cells.slice(0, half).join('') + '</div></div><div class="iv-side"><span class="iv-c">Right</span><div class="iv-sr">' + cells.slice(half).join('') + '</div></div></div>'; }
  it.filter(p => BR.slotKind(p) === 'pouch').forEach(p => { const P = BR.pouchInfo(t, p), where = /^hook/.test(p.slot || '') ? 'on the belt' : p.strap ? 'strapped to the pack' : /^(main|off)/.test(p.slot || '') ? 'in hand' : PI.pockets ? 'in a pocket' : 'inside the pack', canIn = pick && edit && pick !== p && pick.inPouch !== p.id && BR.fitsPouch(pick) && P.used + BR.sizeOf(pick) <= P.cap;
    h += '<div class="iv-pouch"><span class="iv-c">' + esc(p.n) + ' · ' + where + ' · ' + BR.sizeTxt(P.used) + ' / ' + P.cap + (P.quick ? ' · quick to grab' : '') + '</span><div class="iv-sr">' + P.items.map(i => '<button class="iv-p' + (pick === i ? ' on' : '') + '" data-a="invPick" data-id="' + esc(t.id) + '" data-i="' + esc(i.id) + '"' + (edit ? '' : ' disabled') + ' title="' + esc(bfItemLabel(i) + ' · in the pouch') + '">' + itemPic(i) + '<span>' + esc(i.n) + '</span>' + ((i.qty | 0) > 1 ? '<small>' + i.qty + '</small>' : '') + '</button>').join('') + (canIn ? '<button class="iv-p empty glow" data-a="invPouch" data-id="' + esc(t.id) + '" data-p="' + esc(p.id) + '" title="Put ' + esc(pick.n) + ' in the pouch">+</button>' : P.items.length ? '' : '<span class="iv-p empty">empty</span>') + '</div></div>'; });
  h += '<div class="iv-ph"><b>' + (PI.pockets ? 'Pockets' : 'Backpack') + '</b>' + (edit && pack.length > 1 ? '<button class="btn sm" data-a="invSort" data-id="' + esc(t.id) + '" title="Group the pack by kind: weapons, armor, ammunition, potions and scrolls, food and water, light, tools and gear, valuables">⇅ Sort</button>' : '') + (pick && (pick.slot || pick.inPouch) && edit ? '<button class="btn sm" data-a="invPack" data-id="' + esc(t.id) + '">Put ' + esc(pick.n) + ' here</button>' : '') + '</div><div class="iv-pack">';
  pack.forEach(i => { h += '<button class="iv-p' + (pick === i ? ' on' : '') + '" data-a="invPick" data-id="' + esc(t.id) + '" data-i="' + esc(i.id) + '"' + (edit ? '' : ' disabled') + ' title="' + esc(bfItemLabel(i) + ' · takes ' + BR.sizeTxt(BR.sizeOf(i)) + ' space' + (BR.canStrap(i) ? ' · can be strapped outside' : '')) + '">' + itemPic(i) + '<span>' + esc(i.n) + '</span>' + ((i.qty | 0) > 1 ? '<small>' + i.qty + '</small>' : '') + '<em class="iv-sz">' + BR.sizeTxt(BR.sizeOf(i)) + '</em></button>'; });
  { const into = pick && edit && (pick.slot || pick.strap || pick.inPouch); for (let k = pack.length; k < Math.ceil((pack.length + 3) / 5) * 5; k++) h += into ? '<button class="iv-p empty glow" data-a="invPack" data-id="' + esc(t.id) + '" title="Put ' + esc(pick.n) + ' in the pack">+</button>' : '<span class="iv-p empty"></span>'; }
  h += '</div><p class="small muted" style="margin:4px 0 0">' + (PI.pockets ? 'No pack: your pockets hold 4 space of small things (1 space or less each), and they\'re quick to reach. Hang more on your belt hooks, or carry it in your hands.' : 'The squares are just for showing; a pack holds as many different things as its space allows.') + '</p><div>';
  h += '</div>';
  if (pick && edit) { const st = !pick.slot && BR.canStrap(pick) ? (pick.strap ? '<button class="btn sm" data-a="invStrap" data-id="' + esc(t.id) + '" data-v="0">Put inside the pack</button>' : '<button class="btn sm" data-a="invStrap" data-id="' + esc(t.id) + '" data-v="1"' + (PI.strapped.length >= PI.straps ? ' disabled title="No free strap"' : '') + '>Strap outside the pack</button>') : '';
    h += '<div class="log" style="margin-top:8px">' + itemRowB(t, pick, edit) + (st ? '<div class="row" style="margin-top:4px">' + st + '<span class="small muted">Takes ' + BR.sizeTxt(BR.sizeOf(pick)) + ' space inside</span></div>' : '<div class="small muted" style="margin-top:4px">Takes ' + BR.sizeTxt(BR.sizeOf(pick)) + ' space inside a pack</div>') + '</div>'; }
  return h + '</div>';
}
function renderSheet() {
  const t = tok(UI.sel);
  if (!t) { setHTML('p-sheet', charListHtml() + '<h2>Character sheet</h2><p class="muted">Select a token on the map.</p>' + (myPCs().length ? myPCs().map(p => '<button class="btn" data-a="sel" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button> ').join('') : '<button class="btn pri" data-a="newPC">Create a character</button>')); return; }
  const full = isDM() || canCtl(t) || t.side === 'party';
  const edit = canCtl(t);
  const safeImg = typeof t.img === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(t.img);
  let h = '<div class="shead">' + (safeImg ? '<img src="' + t.img + '" alt="" width="44" height="44" style="border-color:' + sideCol(t.side) + '">' : '<span class="tmglyph" style="background:' + esc(t.color || sideCol(t.side)) + '">' + esc(t.glyph || '?') + '</span>') + '<div class="shn"><h2>' + esc(t.name) + '</h2><div class="muted small">' + (isB(t) ? (t.kind === 'pc' ? (CL.on(t) ? 'Trails & Tales · ' + esc(BR.RACES[t.race].n) :  'Basic Fantasy · ' + esc(BR.RACES[t.race].n + ' ' + BR.CLASSES[t.cls].n) + ' ' + BR.lvl(t)) : (tntOn() ? 'Creature · ' : 'Basic Fantasy creature · ') + cap(t.side)) : isC(t) ? (t.kind === 'pc' ? 'Cairn · ' + esc(t.bgName || '') + (t.age ? ' · age ' + t.age : '') : 'Cairn creature · ' + cap(t.side)) : t.kind === 'pc' ? 'Level ' + t.lvl + ' ' + esc(S.SPECIES[t.species].n) + ' ' + esc(S.CLASSES[t.cls].n) + ' · ' + esc(t.bgName || (S.BACKGROUNDS[t.bg] || {}).n || '') + (t.subclass ? ' · ' + esc(t.subclass) : '') : (t.kind === 'monster' ? 'Creature' + (t.cr ? ' · CR ' + esc(t.cr) : '') : 'NPC') + ' · ' + cap(t.side)) + '</div></div>' + sheetQuick(t) + '</div>';
  if (!full) {
    h += healthHtml(t) + (t.kind !== 'pc' ? '<p style="margin:6px 0">' + esc(knownKind(t) ? 'A ' + (t.baseName || t.name) + '.' : monLook(t)) + '</p>' : '') + condTags(t, false);
    setHTML('p-sheet', charListHtml() + h); return;
  }
  if (t.kind === 'pc' && (isDM() || edit)) {
    const glyph = safeImg ? '<img src="' + t.img + '" alt="" width="34" height="34" style="border-radius:50%;border:2px solid ' + sideCol(t.side) + '">' : '<span class="tmglyph" style="width:34px;height:34px;background:' + esc(t.color || sideCol(t.side)) + '">' + esc(t.glyph || '?') + '</span>';
    const placing = UI.mode === 'place' && UI.place && UI.place.kind === 'pcPlace' && UI.place.id === t.id;
    if (t.off) h += '<div class="card" style="margin:10px 0 4px;border-color:#e3b04b;display:flex;gap:10px;align-items:center"><button class="btn' + (placing ? ' on' : ' pri') + '" data-a="pcPlace" data-id="' + esc(t.id) + '" style="display:flex;gap:8px;align-items:center">' + glyph + (placing ? 'Click a square on the map…' : 'Place on the map') + '</button><span class="small muted">' + esc(t.name) + ' isn\'t on the map yet.</span></div>';
    else if (isDM()) h += '<div class="row" style="margin:8px 0 0"><button class="btn sm' + (placing ? ' on' : '') + '" data-a="pcPlace" data-id="' + esc(t.id) + '">' + (placing ? 'Click a square on the map…' : 'Move to another square') + '</button><button class="btn sm" data-a="pcUnplace" data-id="' + esc(t.id) + '">Take off the map</button></div>';
  }
  if (t.kind === 'pc') {
    if (!t.owner && !isDM()) h += '<div class="row" style="margin:10px 0 4px"><button class="btn pri" data-a="claim">Play this character</button><span class="small muted">Makes ' + esc(t.name) + ' yours to control.</span></div>';
    else if (isDM() && t.owner) h += '<p class="small muted sline">Played by ' + (t.owner === ST.uid ? 'you' : 'a player') + ' · <button class="linkbtn" data-a="release">free up for another player</button></p>';
    else if (isDM()) h += '<p class="small muted sline" title="When a player opens this sheet they get a Play this character button.">Not claimed by a player yet.</p>';
  }
  if (t.kind === 'pc' && edit && (t.luck | 0) && UI.luckFor === t.id) h += '<div class="row" style="margin:4px 0;flex-wrap:wrap">' + ['Reroll a roll', 'Turn a miss into a hit', 'Shrug off a blow', 'A lucky break'].map(x => '<button class="btn sm" data-a="luckUse" data-id="' + esc(t.id) + '" data-v="' + esc(x) + '">' + esc(x) + '</button>').join('') + '<button class="btn sm" data-a="luckSpend" data-id="">Cancel</button></div>';
  if (isC(t)) { setHTML('p-sheet', charListHtml() + sheetSections(t, h + sheetC(t, edit))); return; }
  if (isB(t)) { setHTML('p-sheet', charListHtml() + sheetSections(t, h + sheetB(t, edit))); return; }
  h += '<div class="kv kvs"><div><b>' + R.acNow(t) + '</b><span>Armor Class</span></div><div><b>' + Math.max(0, t.hp) + '<small style="font-size:15px">/' + R.maxHpNow(t) + '</small></b><span>Hit Points' + (t.tmp ? ' +' + t.tmp + ' temp' : '') + '</span></div><div><b>' + R.speedNow(t) + '</b><span>Speed (ft)</span></div></div>';
  if (edit) h += '<div class="row hprow"><input type="number" id="hpAmt" min="0" value="5" aria-label="Amount" data-c="noop"><button class="btn sm" data-a="hp" data-v="dmg">Damage</button><button class="btn sm" data-a="hp" data-v="heal">Heal</button><button class="btn sm" data-a="hp" data-v="tmp">Temp HP</button></div>';
  if (edit || isDM()) h += '<h3>Size</h3><div class="row" role="group" aria-label="Size">' + Object.keys(SIZES).map(k => '<button class="btn sm' + (sizeOf(t) === k ? ' on' : '') + '" aria-pressed="' + (sizeOf(t) === k) + '" data-a="size" data-v="' + k + '" title="' + SIZES[k].sp + ' space">' + SIZES[k].n + '</button>').join('') + '</div><p class="small muted" style="margin:4px 0 0">' + SIZES[sizeOf(t)].n + ': ' + SIZES[sizeOf(t)].sp + ' space, ' + (SIZES[sizeOf(t)].sz > 1 ? SIZES[sizeOf(t)].sz + '×' + SIZES[sizeOf(t)].sz + ' squares' : 'one square') + '.</p>';
  if (edit) h += '<h3>Token picture</h3><div class="row"><label class="btn sm" style="cursor:pointer">' + (safeImg ? 'Change picture' : 'Upload a picture') + '<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-c="tokImg" hidden></label>' + (safeImg ? '<button class="btn sm" data-a="imgDel">Use initials instead</button>' : '<span class="small muted">A portrait shows on the token instead of ' + esc(t.glyph || 'initials') + '.</span>') + '</div>';
  h += '<h3>Abilities · click to roll a check</h3><div class="stats">' + S.AB.map(k => '<button data-a="check" data-k="' + k + '"><b>' + k.toUpperCase() + '</b>' + t.abil[k] + ' <span class="muted">(' + R.sgn(R.mod(t.abil[k])) + ')</span></button>').join('') + '</div>';
  h += '<h3>Saving throws</h3><div class="row">' + S.AB.map(k => '<button class="btn sm" data-a="save" data-k="' + k + '">' + k.toUpperCase() + ' ' + R.sgn(R.saveBonus(t, k)) + '</button>').join('') + '</div>';
  if (t.kind === 'pc') h += '<h3>Skills</h3><div class="row">' + Object.keys(S.SKILLS).map(k => '<button class="btn sm' + ((t.skills || {})[k] ? ' on' : '') + '" data-a="skill" data-k="' + esc(k) + '">' + esc(k) + ' ' + R.sgn(R.skillBonus(t, k)) + ((t.skills || {})[k] === 2 ? '★' : '') + '</button>').join('') + '</div>';
  if ((t.kind === 'pc' || isDM()) && (t.exh || edit)) h += '<h3>Exhaustion</h3><div class="row"><span>' + (t.exh ? 'Level ' + t.exh + ' · −' + 2 * t.exh + ' to d20 tests, −' + 5 * t.exh + ' ft speed' : 'None') + '</span>' + (edit ? '<button class="btn sm" data-a="exh" data-v="-1" aria-label="Lower exhaustion">−</button><button class="btn sm" data-a="exh" data-v="1" aria-label="Raise exhaustion">+</button>' : '') + '</div>';
  h += '<h3>Conditions</h3>' + condTags(t, edit);
  if (edit) h += '<div class="row" style="margin-top:6px"><select id="condAdd" aria-label="Add condition">' + Object.keys(S.CONDITIONS).filter(n => n !== 'Marked').map(n => '<option>' + n + '</option>').join('') + '</select><button class="btn sm" data-a="condAdd">Add</button></div>';
  if (t.kind === 'pc') {
    h += '<h3>Features &amp; traits</h3><ul class="small" style="margin:0;padding-left:18px">' + (t.features || []).concat(t.traits || []).concat((t.feats || []).filter(f => S.FEATS[f]).map(f => 'Feat: ' + S.FEATS[f].n)).map(f => '<li>' + esc(f) + '</li>').join('') + '</ul>';
    h += '<h3>Gear</h3><p class="small" style="margin:0">' + esc(S.ARMOR[t.armorK].n) + (t.shield ? ', Shield' : '') + (t.weapons && t.weapons.length ? ' · ' + t.weapons.map(w => S.WEAPONS[w].n + (S.WEAPONS[w].mastery && S.CLASSES[t.cls].mastery ? ' (' + S.WEAPONS[w].mastery + ')' : '')).join(', ') : '') + '</p>';
    h += packHtml(t, edit);
    if (edit) h += '<h3>Rest</h3><div class="row"><button class="btn sm" data-a="rest" data-v="short">Short rest</button><button class="btn sm" data-a="hitdie">Spend Hit Die (' + (t.hd[0] - t.hd[1]) + ' left)</button><button class="btn sm" data-a="rest" data-v="long">Long rest</button></div>';
    if ((t.extraNotes || []).length) h += '<h3>From D&amp;D Beyond · run these by hand</h3><ul class="small" style="margin:0;padding-left:18px">' + t.extraNotes.map(f => '<li>' + esc(f) + '</li>').join('') + '</ul>';
    if (edit) h += '<h3>Character</h3><div class="row">' + (t.imported ? '<span class="small muted">Imported from D&amp;D Beyond; ask Claude to re-import after changes.</span>' : '<button class="btn sm" data-a="editPC">Rebuild / level up</button>') + (UI.confirm === 'retire' ? '<button class="btn sm pri" data-a="retire" data-v="yes">Really remove ' + esc(t.name) + '?</button>' : '<button class="btn sm" data-a="retire">Remove from table</button>') + '</div>';
  } else if (t.note) h += '<p class="small muted">' + esc(t.note) + '</p>';
  if ((t.resist || []).length || (t.imm || []).length || (t.vul || []).length) h += '<p class="small muted">' + ((t.resist || []).length ? 'Resists ' + esc(t.resist.join(', ')) + '. ' : '') + ((t.imm || []).length ? 'Immune to ' + esc(t.imm.join(', ')) + '. ' : '') + ((t.vul || []).length ? 'Vulnerable to ' + esc(t.vul.join(', ')) + '.' : '') + '</p>';
  setHTML('p-sheet', charListHtml() + sheetSections(t, h));
}
/* ---------- character sheet as stacked boxes that open and close ---------- */
const SHEET_SECS = [['stats', 'Stats'], ['skills', 'Skills'], ['abil', 'Abilities'], ['inv', 'Inventory'], ['act', 'Actions'], ['spell', 'Spells'], ['more', 'More']];
try { UI.secOpen = JSON.parse(localStorage.getItem('tt.secs') || '[]'); } catch (e) { UI.secOpen = []; }
function secOf(title) {
  const t = title.toLowerCase().replace(/&amp;/g, '&').trim();
  if (/^luck/.test(t)) return 'head';
  if (/^(abilities · click|abilities$|attributes|saving throws|saves$|exhaustion|conditions|pools)/.test(t)) return 'stats';
  if (/^(skills|thief abilities)/.test(t)) return 'skills';
  if (/^(features|traits|background|bond|omen|turn the undead|about|from d&d beyond)/.test(t)) return 'abil';
  if (/^(gear|pack|equipment|inventory|hireling|party stash)/.test(t)) return 'inv';
  if (/^(attacks?\b|opportunity|roll mode|basic actions|other actions)/.test(t)) return 'act';
  if (/^(spells|cast a spell)/.test(t)) return 'spell';
  return 'more';
}
function splitH3(html) {
  const parts = [], re = /<h3\b[^>]*>([\s\S]*?)<\/h3>/g; let m, last = 0, cur = null, pre = '';
  while ((m = re.exec(html))) { const seg = html.slice(last, m.index); if (cur) cur.html += seg; else pre += seg; cur = { title: m[1].replace(/<[^>]+>/g, ''), head: m[0], html: '' }; parts.push(cur); last = re.lastIndex; }
  const tail = html.slice(last); if (cur) cur.html += tail; else pre += tail;
  return { pre, parts };
}
const balanced = h => (h.match(/<div\b/g) || []).length === (h.match(/<\/div>/g) || []).length;
function sheetSections(t, html) {
  const sp = splitH3(html);
  if (!balanced(sp.pre) || sp.parts.some(p => !balanced(p.html))) return html; // safety: show the plain sheet
  const groups = {}; SHEET_SECS.forEach(([k]) => { groups[k] = []; });
  let head = sp.pre, extra = '';
  // actions and spells come from the same buttons as the Turn panel, for whoever can control this token
  let turnParts = [];
  if (canCtl(t) && UI.tab === 'sheet' && !modeOver()) {
    const th = isC(t) ? renderTurnC(t, '') : isB(t) ? renderTurnB(t, '') : turn5e(t, '');
    const tp = splitH3(th);
    if (balanced(tp.pre) && tp.parts.every(p => balanced(p.html))) {
      const econ = /<div class="econ">[\s\S]*?<\/div>/.exec(tp.pre), dying = /<div class="card" style="margin-top:10px"><b>Dying\.[\s\S]*?<\/div>/.exec(tp.pre);
      extra = (econ ? econ[0] : '') + (dying ? dying[0] : '');
      turnParts = tp.parts.filter(p => !/^saves$/i.test(p.title.trim()));
    }
  }
  const turnHasAct = turnParts.some(p => secOf(p.title) === 'act');
  sp.parts.forEach(p => { const k = secOf(p.title); if (k === 'head') { head += p.head + p.html; return; } if (k === 'act' && turnHasAct) return; groups[k].push(p); });
  turnParts.forEach(p => { const k = secOf(p.title); if (k !== 'head') groups[k].push(p); });
  if (extra) groups.act.unshift({ title: '', head: '', html: extra });
  if (!canCtl(t) && !isC(t) && !isB(t)) {
    if ((t.attacks || []).length && !groups.act.length) groups.act.push({ title: 'Attacks', head: '<h3>Attacks</h3>', html: '<ul class="small" style="margin:0;padding-left:18px">' + t.attacks.map(a => '<li>' + esc(a.n) + (a.bonus != null ? ' ' + R.sgn(a.bonus) + ' to hit' : '') + (a.dmg ? ', ' + esc(a.dmg) : '') + '</li>').join('') + '</ul>' });
    const sps = (t.spells || []).map(k => S.SPELLS[k]).filter(Boolean); if (sps.length && !groups.spell.length) groups.spell.push({ title: 'Spells', head: '<h3>Spells</h3>', html: '<p class="small" style="margin:0">' + sps.map(x => esc(x.n)).join(', ') + '</p>' });
  }
  const empty = { skills: isC(t) ? 'Cairn has no skill list: a character can attempt anything their background, gear and wits allow, and the GM calls for saves when there\'s risk.' : 'No skills to show.', spell: isC(t) ? 'In Cairn, magic comes from Spellbooks carried in the Inventory: each one holds a single spell and casting it costs Fatigue.' : 'No spells.', act: 'Nothing to do right now.', abil: 'No special abilities listed.', inv: 'Carrying nothing.', stats: '', more: '' };
  const mine = inCombat() && isTurnOf(t);
  const hint = { stats: (condNames(t).length ? condNames(t).length + ' condition' + (condNames(t).length > 1 ? 's' : '') : ''), act: mine ? 'Your turn' : '', spell: groups.spell.length ? '' : '' };
  const icon = { stats: '◆', skills: '✦', abil: '★', inv: '⚑', act: '⚔', spell: '✧', more: '⋯' };
  let out = head + '<div class="accall"><button class="linkbtn" data-a="secAll" data-v="open">Open all</button><button class="linkbtn" data-a="secAll" data-v="close">Close all</button></div><div class="acc">';
  SHEET_SECS.forEach(([k, n]) => {
    const parts = groups[k]; if (k === 'more' && !parts.length) return;
    const body = parts.map(p => (parts.length > 1 || (p.title && p.title.toLowerCase() !== n.toLowerCase()) ? p.head : '') + p.html).join('') || '<p class="small muted" style="margin:0">' + esc(empty[k] || 'Nothing here.') + '</p>';
    const open = UI.secOpen.includes(k);
    const sum = hint[k] ? '<span class="accsum' + (k === 'act' && mine ? ' hot' : '') + '">' + esc(hint[k]) + '</span>' : '';
    if (!open) out += '<button class="acch" data-a="secT" data-v="' + k + '" aria-expanded="false"><span class="acci">' + icon[k] + '</span><span class="acct">' + n + '</span>' + sum + '<span class="accc" aria-hidden="true">▾</span></button>';
    else out += '<section class="accp"><div class="acch open"><span class="acci">' + icon[k] + '</span><span class="acct">' + n + '</span>' + sum + '<button class="accx" data-a="secT" data-v="' + k + '" aria-expanded="true" aria-label="Close ' + n + '">✕</button></div><div class="accb">' + body + '</div></section>';
  });
  return out + '</div>';
}
function condTags(t, edit) {
  const cs3 = t.conds || [];
  if (!cs3.length) return '<p class="small muted" style="margin:0">None</p>';
  return '<div class="tags">' + cs3.map((c, i) => '<span class="tag" title="' + esc(S.CONDITIONS[c.n] || '') + '">' + esc(c.n === 'Marked' ? 'Marked (' + (c.lbl || '') + ')' : c.n) + (edit || isDM() ? '<button data-a="condDel" data-i="' + i + '" aria-label="Remove ' + esc(c.n) + '">×</button>' : '') + '</span>').join('') + '</div>';
}
function dmTabs(list) {
  if (!list.some(([k]) => k === UI.dmSub)) UI.dmSub = list[0][0];
  return '<div class="seg" role="tablist" aria-label="DM sections" style="display:flex;margin:0 0 12px;position:sticky;top:-14px;z-index:2;background:var(--p1);padding:6px 0">' + list.map(([k, n]) => '<button role="tab" data-a="dmSub" data-v="' + k + '" aria-pressed="' + (UI.dmSub === k) + '" aria-selected="' + (UI.dmSub === k) + '" style="flex:1">' + n + '</button>').join('') + '</div>';
}
function tableDMHtml(extra) {
  let h = partyDMHtml();
  h += spotlightHtml();
  h += '<h2>Party</h2><div class="row" style="flex-wrap:wrap"><button class="btn sm" data-a="partyRest" data-v="short">Short rest for all</button><button class="btn sm" data-a="partyRest" data-v="long">Long rest for all</button>' + (UI.confirm === 'clearlog' ? '<button class="btn sm pri" data-a="clearLog" data-v="yes">Clear the whole log?</button>' : '<button class="btn sm" data-a="clearLog">Clear log</button>') + '</div>';
  h += extra || '';
  h += handoutDMHtml();
  h += '<h2>Campaign backup</h2><div class="row" style="flex-wrap:wrap"><button class="btn sm" data-a="bkSave">Save campaign file</button><label class="btn sm" style="cursor:pointer">Load campaign file<input type="file" id="bkFile" accept=".json,.ttg" hidden></label></div>' + (UI.bkPending ? '<div class="card" style="margin-top:6px;border-color:#e3b04b"><b>Load the campaign saved ' + esc(UI.bkPending.saved ? new Date(UI.bkPending.saved).toLocaleString() : 'in this file') + '?</b> It replaces the current map, characters and monsters.<div class="row" style="margin-top:6px"><button class="btn sm pri" data-a="bkYes">Yes, load it</button><button class="btn sm" data-a="bkNo">Cancel</button></div></div>' : '') + '<p class="small muted" style="margin:4px 0 0">One file with the map, every character and monster, the journal, your saved maps and the last 200 chat lines. Keep it somewhere safe; loading it puts the whole table back exactly as it was.</p>';
  h += '<p class="small muted" style="margin-top:14px">Rules, new campaigns and new adventures are on the <button class="btn sm" data-a="home">⌂ Home</button> screen. ' + (ST.live ? 'Players join by opening this page; share it with them as <b>Editor</b>.' : 'This copy is running solo on this device; open the published page to play together.') + '</p>';
  return h;
}
function renderDM() {
  if (!ST.owner) { setHTML('p-dm', ''); return; }
  if (ST.table && ST.table.mode === 'over') {
    let h = dmTabs([['table', 'Table'], ['over', 'Overland']].concat(sysB() ? [['rules', 'Rules']] : []));
    if (UI.dmSub === 'over') h += overDMPanel(); else if (UI.dmSub === 'rules') h += bfRulesHtml(); else h += tableDMHtml(sysC() ? cairnDMHtml() : sysB() ? bfDMHtml() : '');
    setHTML('p-dm', h); return;
  }
  const c = cb(); const s = tok(UI.sel);
  let h = dmTabs([['table', 'Table'], ['enc', 'Encounter'], ['map', 'Map'], ['props', 'Props']].concat(sysB() ? [['rules', 'Rules']] : []));
  if (UI.dmSub === 'table') { setHTML('p-dm', h + tableDMHtml('')); return; }
  if (UI.dmSub === 'rules') { setHTML('p-dm', h + bfRulesHtml()); return; }
  if (UI.dmSub === 'enc') {
    h += '<h2 style="margin-top:0">Combat</h2><div class="row">';
    h += c.on ? '<button class="btn pri" data-a="nextTurn">Next turn</button><button class="btn" data-a="cbAddSel">Add selected to the fight</button><button class="btn" data-a="endCombat">End combat</button>' : '<button class="btn pri" data-a="startCombat"' + ((c.roster || []).length ? '' : ' disabled') + '>Roll initiative</button>';
    h += '</div>';
    if (!c.on) h += encSetupHtml();
    h += autoHtml();
  if (c.on) h += '<ol class="init" style="margin-top:8px">' + c.order.map((o, i) => { const t = tok(o.id); if (!t) return ''; return '<li class="' + (i === c.idx ? 'cur' : '') + (t.dead ? ' dead' : '') + '"><span class="dot" style="background:' + sideCol(t.side) + '"></span><span class="n">' + (t.dead ? '☠ ' : '') + esc(t.name) + '</span><input type="number" style="width:64px;min-height:32px" id="init-' + esc(o.id) + '" value="' + (t.dead ? '' : Math.floor(o.init)) + '" data-c="init" data-id="' + esc(o.id) + '" aria-label="Initiative"><button class="btn sm" data-a="initUp" data-i="' + i + '" aria-label="Move up">▲</button></li>'; }).join('') + '</ol>';
    if (sysC()) h += cairnDMHtml();
    if (sysB()) h += bfDMHtml();
  if (s) {
    h += '<h2>Selected: ' + esc(s.name) + '</h2><div class="grid2">' +
      '<label class="f">Name<input type="text" id="edName-' + esc(s.id) + '" value="' + esc(s.name) + '" data-c="ed" data-k="name"></label>' +
      '<label class="f">Side<select id="edSide-' + esc(s.id) + '" data-c="ed" data-k="side">' + ['party', 'enemy', 'neutral'].map(v => '<option value="' + v + '"' + (s.side === v ? ' selected' : '') + '>' + cap(v) + '</option>').join('') + '</select></label>' +
      '<label class="f">AC<input type="number" id="edAc-' + esc(s.id) + '" value="' + s.ac + '" data-c="ed" data-k="ac"></label>' +
      '<label class="f">HP<input type="number" id="edHp-' + esc(s.id) + '" value="' + s.hp + '" data-c="ed" data-k="hp"></label>' +
      '<label class="f">Max HP<input type="number" id="edMax-' + esc(s.id) + '" value="' + s.maxHp + '" data-c="ed" data-k="maxHp"></label>' +
      '<label class="f">Glyph<input type="text" maxlength="2" id="edGl-' + esc(s.id) + '" value="' + esc(s.glyph || '') + '" data-c="ed" data-k="glyph"></label></div>' +
      '<div class="row" style="margin-top:8px"><button class="btn sm" data-a="toggleHide">' + (s.hidden ? 'Reveal to players' : 'Hide from players') + '</button>' + (c.on ? '<button class="btn sm" data-a="addInit">Add to initiative</button>' : '') + (s.dead ? '<button class="btn sm" data-a="revive">Revive</button>' : '') +
      (UI.confirm === 'del' ? '<button class="btn sm pri" data-a="delTok" data-v="yes">Really delete?</button>' : '<button class="btn sm" data-a="delTok">Delete token</button>') + '</div>';
  }
  h += '<h2>Add creatures' + (sysC() ? ' <span class="small muted" style="font:14px var(--body)">· Cairn bestiary</span>' : sysB() ? ' <span class="small muted" style="font:14px var(--body)">· Basic Fantasy bestiary</span>' : '') + '</h2>' + (sysB() ? bfMonFilterHtml() : '') + '<div class="row" style="margin-top:6px"><select id="monKey" aria-label="Creature">' + (sysB() ? bfMonOptions() : sysC() ? CA.monsters.map((m, i) => '<option value="c:' + i + '"' + (UI.monKey === 'c:' + i ? ' selected' : '') + '>' + esc(m.n) + ' (' + m.hp + ' HP, ' + m.armor + ' Armor)</option>').join('') : Object.keys(S.MONSTERS).map(k => '<option value="' + k + '"' + (UI.monKey === k ? ' selected' : '') + '>' + esc(S.MONSTERS[k].n) + ' (CR ' + S.MONSTERS[k].cr + ')</option>').join('')) + '</select></div>';
  h += '<div class="row" style="margin-top:6px"><select id="monSide" aria-label="Side" style="width:auto"><option value="enemy">Enemy</option><option value="neutral">Neutral</option><option value="party">Ally</option></select>' + (sysC() ? '<label class="pick" style="padding:4px 8px" title="A large group fighting as one: individuals\' attacks against it are impaired; its attacks are enhanced and deal blast damage"><input type="checkbox" class="tg" id="monDet"' + (UI.monDet ? ' checked' : '') + ' data-c="monDet">Detachment</label>' : '<label class="pick" style="padding:4px 8px"><input type="checkbox" class="tg" id="monRoll"' + (UI.monRoll ? ' checked' : '') + ' data-c="monRoll">Roll HP</label>') + '<label class="pick" style="padding:4px 8px"><input type="checkbox" class="tg" id="monHidden"' + (UI.monHidden ? ' checked' : '') + ' data-c="monHidden">Hidden</label><button class="btn pri" data-a="placeMon">Place on map</button></div>';
  h += '<details style="margin-top:10px"' + (UI.npcOpen ? ' open' : '') + '><summary data-a="npcToggle">Custom NPC or creature</summary><div class="grid2" style="margin-top:8px">' +
    '<label class="f">Name<input type="text" id="npcName" value="' + esc(UI.npc.name) + '" data-c="npc" data-k="name"></label>' +
    '<label class="f">Side<select id="npcSide" data-c="npc" data-k="side">' + ['neutral', 'enemy', 'party'].map(v => '<option value="' + v + '"' + (UI.npc.side === v ? ' selected' : '') + '>' + ({ neutral: 'Neutral', enemy: 'Enemy', party: 'Ally' })[v] + '</option>').join('') + '</select></label>' +
    '<label class="f">AC<input type="number" id="npcAc" value="' + esc(UI.npc.ac) + '" data-c="npc" data-k="ac"></label>' +
    '<label class="f">HP<input type="number" id="npcHp" value="' + esc(UI.npc.hp) + '" data-c="npc" data-k="hp"></label>' +
    '<label class="f">Attack name<input type="text" id="npcAtk" value="' + esc(UI.npc.atkName) + '" data-c="npc" data-k="atkName"></label>' +
    '<label class="f">To hit<input type="number" id="npcBonus" value="' + esc(UI.npc.atkBonus) + '" data-c="npc" data-k="atkBonus"></label>' +
    '<label class="f">Damage dice<input type="text" id="npcDice" value="' + esc(UI.npc.atkDice) + '" data-c="npc" data-k="atkDice"></label>' +
    '<label class="f">Damage type<select id="npcType" data-c="npc" data-k="atkType">' + ['bludgeoning', 'piercing', 'slashing', 'fire', 'cold', 'lightning', 'poison', 'necrotic', 'radiant', 'psychic', 'force', 'acid', 'thunder'].map(v => '<option' + (UI.npc.atkType === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
    '<label class="f">Range (ft)<input type="number" id="npcRange" value="' + esc(UI.npc.atkRange) + '" data-c="npc" data-k="atkRange"></label>' +
    '<label class="f">Speed<input type="number" id="npcSpeed" value="' + esc(UI.npc.speed) + '" data-c="npc" data-k="speed"></label></div>' +
    '<label class="f" style="margin-top:6px">Notes (who they are, what they want)<input type="text" id="npcNote" value="' + esc(UI.npc.note) + '" data-c="npc" data-k="note"></label><div class="row" style="margin-top:8px"><button class="btn pri" data-a="placeNpc">Place NPC</button></div></details>';
    setHTML('p-dm', h); return;
  }
  if (UI.dmSub === 'map') {
  h += '<p class="small" style="margin:2px 0 10px">Load, save, upload or randomly generate maps from the <button class="btn sm" data-a="tab" data-v="maps">Maps</button> panel.</p>' + envHtml() + clockHtml();
  const fg = fogCfg();
  h += '<h3>Fog of war</h3><div class="row">' + sw(fg.on, 'fog', 'Line-of-sight fog') + '<label class="f" style="grid-auto-flow:column;align-items:center;gap:6px">Party sight <select id="fogRange" data-c="fogRange" style="width:auto">' + [[-1, 'Follows the party\'s light'], [0, 'Unlimited (lit)'], [60, '60 ft'], [30, '30 ft'], [10, '10 ft'], [5, '5 ft (pitch dark)']].map(([v, n]) => '<option value="' + v + '"' + ((+fg.range || 0) === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' +
    '<label class="pick" style="padding:4px 8px"><input type="checkbox" class="tg" data-c="fogDv"' + (fg.dv !== false ? ' checked' : '') + '>Darkvision extends sight</label>' +
    '<label class="pick" style="padding:4px 8px" title="On: places the party has seen stay on the players\' map, dimmed. Off: players see only what their characters can see right now."><input type="checkbox" class="tg" data-c="fogMem"' + (fg.mem !== false ? ' checked' : '') + '>Remember explored areas</label>' +
    (UI.confirm === 'fogreset' ? '<button class="btn sm pri" data-a="fogReset" data-v="yes">Forget explored areas?</button>' : '<button class="btn sm" data-a="fogReset">Reset explored</button>') + '</div>' +
    '<p class="small muted" style="margin:6px 0 0">Walls block sight. Players see what any conscious party member can see; with <b>Remember explored areas</b> on, places they\'ve already seen stay dimmed (moving tokens in DM view counts as the party exploring, so use <b>Reset explored</b> after setting up). You see everything, with unseen squares hatched. Switch to <b>Player view</b> at the top (or press V) to check.</p>';
  const pb = ([k, n]) => '<button class="btn sm' + (UI.mode === 'paint' && UI.paint === k ? ' on' : '') + '" data-a="paint" data-v="' + k + '">' + n + '</button>';
  h += '<h3>Map style</h3>' + (ST.table && ST.table.map.img ? '<p class="small muted" style="margin:0 0 4px">This map is a picture, so its look comes from the picture.</p>' : '<label class="f" style="margin:0 0 6px">Floor and walls <select data-c="mapStyle">' + Object.keys(STYLES).map(k => '<option value="' + k + '"' + ((ST.table.map.theme || 'stone') === k ? ' selected' : '') + '>' + STYLES[k].n + '</option>').join('') + '</select></label>');
  h += '<h3>Paint terrain</h3><div class="row">' + [['#', 'Wall'], ['.', 'Floor'], [':', 'Rubble'], ['~', 'Water'], ['+', 'Door'], ['S', 'Secret door']].map(pb).join('') + '</div><p class="small muted" style="margin:6px 0 2px">Floors (paint over the map style square by square):</p><div class="row">' + Object.keys(FLOORS).map(k => pb([k, FLOORS[k]])).join('') + '</div>';
  h += '<h3>Ceiling height</h3><p class="small muted" style="margin:0 0 4px">How high fliers can go. Paint rooms with a taller ceiling, or open sky. Unpainted squares use the normal ceiling for this map style (' + ceilTxt(ceilDef(ST.table.map)) + '). While you paint, the heights show on the map.</p><div class="row">' + [['c0', 'Normal'], ['c1', '10 ft'], ['c2', '20 ft'], ['c3', '30 ft'], ['c5', '50 ft'], ['c9', '90 ft'], ['co', 'Open sky']].map(pb).join('') + '<button class="btn sm' + (UI.showCeil ? ' on' : '') + '" data-a="showCeil">' + (UI.showCeil ? 'Hide heights' : 'Show heights') + '</button></div>';
    h += mapPaintNote();
    setHTML('p-dm', h); return;
  }
  h += propsDMHtml();
  setHTML('p-dm', h);
}
UI.npc = { name: 'Innkeeper Marla', side: 'neutral', ac: 11, hp: 9, atkName: 'Club', atkBonus: 2, atkDice: '1d4', atkType: 'bludgeoning', atkRange: 5, speed: 30, note: '' };
UI.monKey = 'goblin_warrior'; UI.mapKey = 'crypt';
function renderSpeak() {
  const sel = $('#speakAs'); const prev = sel.value;
  let opts = [];
  if (isDM()) { opts.push(['narr', 'Narrator']); toks().filter(t => t.kind !== 'pc').forEach(t => opts.push(['npc:' + t.id, t.name])); allToks().filter(t => t.kind === 'pc').forEach(t => opts.push(['say:' + t.id, t.name + ' (PC)'])); opts.push(['ooc', 'Out of character']); opts.push(['secret', 'Secret roll / note (only you)']); }
  else { myPCs().forEach(t => opts.push(['say:' + t.id, t.name])); opts.push(['ooc', 'Out of character']); }
  const html = opts.map(([v, n]) => '<option value="' + esc(v) + '">' + esc(n) + '</option>').join('');
  if (cache.speak !== html) { sel.innerHTML = html; cache.speak = html; if (opts.some(o => o[0] === prev) && (UI.speakPicked || prev !== 'ooc' || isDM())) sel.value = prev; }
  if (!sel.dataset.w) { sel.dataset.w = '1'; sel.addEventListener('change', () => { UI.speakPicked = true; }); }
  // follow the selected NPC for the DM
  const s = tok(UI.sel);
  if (isDM() && s && s.kind !== 'pc' && UI.lastSpeakSel !== UI.sel) { sel.value = 'npc:' + s.id; UI.lastSpeakSel = UI.sel; }
}
function renderLog() {
  diceWatch();
  renderChatFrame();
  const hn = handouts().filter(hoForMe).length;
  setHTML('hoBar', (hn || isDM()) ? '<div class="row" style="margin:0 0 8px;flex-wrap:wrap">' + (hn ? '<button class="btn sm" data-a="hoList">📜 Handouts (' + hn + ')</button>' : '') + (isDM() ? (UI.confirm === 'clearlog' ? '<button class="btn sm pri" data-a="clearLog" data-v="yes">Clear the whole log?</button><button class="btn sm" data-a="clearLogNo">Keep it</button>' : '<button class="btn sm" data-a="clearLog">Clear log</button>') : '') + '<span class="small muted" style="margin-left:auto">Click a line to edit or delete it</span></div>' : '<div class="small muted" style="margin:0 0 8px">Click one of your own lines to edit or delete it.</div>');
  const all = ST.log.concat(isDM() ? ST.secret : []).filter(logShown).sort((a, b) => a.t - b.t).slice(-160);
  const el = $('#logList'); const atBottom = el.parentElement.scrollHeight - el.parentElement.scrollTop - el.parentElement.clientHeight < 60;
  const h = all.length ? all.map(e => logLine(e)).join('') : '<p class="muted">' + (UI.logF === 'chat' ? 'No messages yet. Type below to talk; pick who you speak as on the left.' : UI.logF === 'rolls' ? 'No rolls yet. Type /r 1d20 below to roll.' : 'The log is empty. Rolls, speech and narration appear here.') + '</p>';
  const jump = !!UI.chatScroll; if (jump) { UI.chatScroll = false; cache.log = null; }
  if (cache.log !== h) { el.innerHTML = h; cache.log = h; if (atBottom || jump) el.parentElement.scrollTop = el.parentElement.scrollHeight; const ed = $('#logEdit'); if (ed && UI.logEdit) ed.focus(); }
}
const canEditLog = e => isDM() || (e.by && e.by === ST.uid && ['ooc', 'npc', 'say', 'narr', 'dice'].includes(e.k));
function logLine(e) {
  const inner = logLineInner(e);
  const inner2 = e.edited ? inner.replace(/<\/div>$/, ' <span class="small muted">(edited)</span></div>') : inner;
  if (!canEditLog(e)) return inner2;
  const det = / has-det/.test(inner2.slice(0, 80)), sel = det ? !!(UI.logOpen && UI.logOpen[e.id]) && UI.logSel !== 'x' : UI.logSel === e.id;
  let out = det ? inner2 : inner2.replace('<div class="', '<div data-a="logPick" data-id="' + esc(e.id) + '" style="cursor:pointer' + (sel ? ';outline:2px solid #f2c94c;outline-offset:1px' : '') + '" class="');
  if (sel) {
    const textual = e.text != null;
    if (UI.logEdit === e.id) out += '<div class="row" style="margin:4px 0 10px"><textarea id="logEdit" rows="' + (textual ? 2 : 2) + '" style="flex:1" aria-label="Edit log line">' + esc(textual ? e.text : e.head || '') + '</textarea></div><div class="row" style="margin:-4px 0 10px"><button class="btn sm pri" data-a="logSave" data-id="' + esc(e.id) + '">Save</button><button class="btn sm" data-a="logEditX">Cancel</button></div>';
    else out += '<div class="row" style="margin:4px 0 10px"><button class="btn sm" data-a="logEditGo" data-id="' + esc(e.id) + '">Edit</button><button class="btn sm" data-a="logDel" data-id="' + esc(e.id) + '">Delete</button><button class="btn sm" data-a="logPick" data-id="">Done</button></div>';
  }
  if (det) out = out.replace('data-a="logPick" data-id=""', 'data-a="logOpen" data-id="' + esc(e.id) + '"');
  return out;
}
// the lines worth seeing without opening the rolls
const LOG_KEY = /slain|is dead|\bdead\b|drops|knocked out|falls unconscious|spent|dazed|breaks|cracks|push|fumble|miscast|natural 20|illusion|falls short|counter|stumbles|fizzles|vanishes|answers the call|appears|forms in|off balance|heals|restores|gets their breath|snaps out|no effect|turns the blow/i;
try { UI.logDet = !!localStorage.getItem('ttg-logdet'); } catch (e) { /* private mode */ }
function logLineInner(e) {
  {
    const cls = 'le ' + (e.k === 'roll' ? (e.cls || '') : e.k) + (e.secret ? ' secret' : '');
    const H = hideNames;
    if (e.k === 'dice' || (e.k === 'roll' && !(e.lines || []).length)) return '<div class="' + cls + '"><div class="h">' + esc(H(e.head)) + '</div>' + (e.lines || []).map(l => '<div class="l">' + esc(H(l)) + '</div>').join('') + '</div>';
    if (e.k === 'roll') { const L = e.lines || [], open = UI.logDet || (UI.logOpen && UI.logOpen[e.id]);
      const skip = e.story ? /falls short|passes straight through|^.{0,40}(attacks|dodges|parries|blocks|'s defense)|^Damage |^Natural 20: double|can't defend|narrow hit|thrown off balance|^Casting:|^Range |^House rules:|heals \d|fizzles|slain|is dead/i : /^Range |^House rules:/;
      const key = L.flatMap(l => l.split(' · ')).filter(l => LOG_KEY.test(l) && !skip.test(l) && !(e.story && /slain|drops|knocked out/i.test(l) && /falls|goes down/.test(e.story)));
      const top = e.story ? '<div class="h">' + esc(H(e.story)) + '</div>' : '<div class="h">' + esc(H(e.head)) + '</div>';
      const det = (e.story ? '<div class="l">' + esc(H(e.head)) + '</div>' : '') + L.map(l => '<div class="l">' + esc(H(l)) + '</div>').join('');
      return '<div class="' + cls + ' has-det' + (open ? ' open' : '') + '" data-a="logOpen" data-id="' + esc(e.id) + '" role="button" tabindex="0" aria-expanded="' + !!open + '" title="' + (open ? 'Click to hide the numbers' : 'Click to show the numbers') + '">' + top + key.map(l => '<div class="l key">' + esc(H(l)) + '</div>').join('') + '<div class="det">' + det + '</div><span class="ldet" aria-hidden="true">' + (open ? '▾' : 'ⓘ') + '</span></div>'; }
    if (e.k === 'sys' && / turn$|'s turn$|^Round \d+ · /.test(e.head || '')) return '<div class="le sys turnsep">' + esc(H(e.head)) + '</div>';
    if (e.k === 'sys') return '<div class="' + cls + '">' + esc(H(e.head)) + '</div>';
    if (e.k === 'narr') return '<div class="' + cls + '">' + esc(H(e.text)) + '</div>';
    if (e.emote) return '<div class="' + cls + '"><span class="who">' + esc(H(e.who)) + '</span> <i>' + esc(H(e.text)) + '</i></div>';
    return '<div class="' + cls + '"><span class="who">' + esc(H(e.who)) + ':</span> ' + esc(H(e.text)) + '</div>';
  }
}

function renderBubbles() {
  if (modeOver()) { if (cache.bub !== '') { $('#bubbles').innerHTML = ''; cache.bub = ''; } return; }
  const now = Date.now(), size = cs();
  const talking = HEADS.cur && HEADS.cur.tok;
  const list = ST.log.filter(e => (e.k === 'npc' || e.k === 'say') && e.tok && (UI.noHeads || e.emote || e.tok === talking) && now - e.t < Math.min(20000, 6000 + 70 * String(e.text || '').length) && now - e.t > -5000);
  const latest = {}; list.forEach(e => { latest[e.tok] = e; });
  const h = Object.values(latest).map(e => { const t = tok(e.tok); if (!t || !canSee(t)) return ''; return '<div class="bub ' + (e.k === 'say' ? 'pc' : '') + '" style="left:' + ((t.x + (t.sz || 1) / 2) * size) + 'px;top:' + (t.y * size) + 'px"><b>' + esc(t.name) + '</b>' + (e.emote ? '<i>' + esc(e.text) + '</i>' : UI.noHeads ? esc(e.text) : '<span class="bub-talk" aria-label="speaking"><i></i><i></i><i></i></span>') + '</div>'; }).join('');
  if (cache.bub !== h) { $('#bubbles').innerHTML = h; cache.bub = h; }
}
setInterval(renderBubbles, 1000);

/* ================= events ================= */
const A = {};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const f = A[b.dataset.a]; if (!f) return;
  if (b.tagName === 'SUMMARY') e.preventDefault();
  if (!['retire', 'delTok', 'loadMap', 'clearLog', 'fogReset', 'genOver', 'overReset'].includes(b.dataset.a)) UI.confirm = null;
  f(b.dataset, b, e);
});
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset && el.dataset.c; if (!k) return;
  if (k === 'rider') { UI.riders[el.dataset.k] = el.checked; return; }
  if (k === 'dmgType') { UI.spellCfg.type = el.value; return; }
  if (k === 'loh') { UI.lohAmt = Math.max(1, +el.value || 1); return; }
  if (k === 'fogRange') { write('table/main', 'update', { fog: { range: +el.value || 0 } }); visCache.key = ''; return; }
  if (k === 'bMaxHp') { A.bMaxHp(); return; }
  if (k === 'bSaves3') { A.bSaves3(); return; }
  if (k === 'bClassless') { A.bClassless(); return; }
  if (k === 'fogMem') { write('table/main', 'update', { fog: { mem: el.checked } }); visCache.key = ''; dirty = true; return; }
  if (k === 'fogDv') { write('table/main', 'update', { fog: { dv: el.checked } }); visCache.key = ''; return; }
  if (k === 'monRoll') { UI.monRoll = el.checked; return; }
  if (k === 'monDet') { UI.monDet = el.checked; return; }
  if (k === 'monHidden') { UI.monHidden = el.checked; return; }
  if (k === 'npc') { UI.npc[el.dataset.k] = el.type === 'number' ? +el.value : el.value; return; }
  if (k === 'init') { const c = clone(cb()); const o = c.order.find(x => x.id === el.dataset.id); if (o) { const cur = c.order[c.idx]; o.init = +el.value; c.order.sort((a, b) => b.init - a.init); c.idx = c.order.indexOf(cur); write('table/main', 'update', { combat: c }); } return; }
  if (k === 'ed') { const t = tok(UI.sel); if (!t) return; const n = clone(t); const key = el.dataset.k; let v = el.value; if (['ac', 'hp', 'maxHp'].includes(key)) v = Math.max(0, Math.round(+v || 0)); if (key === 'hp' && v > 0) { n.dead = false; } if (key === 'glyph') v = String(v).toUpperCase().slice(0, 2); if (key === 'name') v = String(v).slice(0, 40) || t.name; n[key] = v; saveTok(t, n); return; }
  if (k === 'tokImg') {
    const f = el.files && el.files[0]; const t0 = tok(UI.sel); if (!f || !t0) return;
    if (f.size > 20e6) { toast('That picture is too large. Try one under 20 MB.'); return; }
    portraitFrom(f).then(src => { write('tokens/' + t0.id, 'update', { img: src }); toast('Picture added to ' + t0.name + '\'s token.'); }).catch(() => toast('Couldn\'t read that picture. Try a JPG or PNG.'));
    return;
  }
  if (k === 'nar') { UI.nar[el.dataset.k] = el.value.slice(0, 160); if (el.dataset.k === 'who') { if (el.tagName === 'SELECT') UI.nar.w = ''; renderNar(); } return; }
  if (k === 'season') { write('table/main', 'update', { over: { season: el.value } }); return; }
  if (k === 'owx') { const o = OV(); if (o) { const cur = owxNow(o) || owxRoll(o, null); owxSet(Object.assign({}, cur, { w: el.value, d: owxDir(el.value, cur.w === el.value ? cur.d : null), day: o.day, str: ['storm', 'blizzard', 'wind'].includes(el.value) ? Math.max(.75, cur.str) : cur.str })); } return; }
  if (k === 'wencEnc') { A.wencSet({ k: 'enc' }); return; }
  if (k === 'wencLost') { A.wencSet({ k: 'lost' }); return; }
  if (k === 'owxFx') { write('table/main', 'update', { wxFx: !!el.checked }); return; }
  if (k.startsWith('cg') && cgChange(el)) return;
  if (k.startsWith('bg') && bgChange(el)) return;
  if ((k.startsWith('prop') || k.startsWith('pg') || k.startsWith('dg')) && propChange(el)) return;
  if (k.startsWith('ho') && hoChange(el)) return;
  if (k.startsWith('aoe') && aoeChange(el)) return;
  if (k.startsWith('im') && imChange(el)) return;
  if (k === 'clkPace') { A.clkPace({ v: el.value }); return; }
  if (k === 'gmAct' || k === 'gmEdNpc') return;
  if (k === 'sndVol') { SND.vol = +el.value; try { localStorage.setItem('tt.vol', String(SND.vol)); } catch (e) { /* private */ } if (SND.master) SND.master.gain.value = SND.vol; return; }
  if (k === 'ambSel') { A.ambSet({ v: el.value }); return; }
  if (k === 'mapStyle') { if (isDM() && STYLES[el.value]) { write('table/main', 'update', { map: { theme: el.value } }); staticKey = ''; dirty = true; render(); } return; }
  if (k === 'tmIcon') { const t = tok(UI.tmOpen); if (t && canCtl(t)) { const n = clone(t); n.icon = el.value === 'auto' ? null : el.value; saveTok(t, n); dirty = true; } return; }
  if (k === 'tmTac') { const t = tok(UI.tmOpen); if (t && isDM()) { write('tokens/' + t.id, 'update', { tac: el.value }); toast(t.name + ': ' + TACTICS[el.value]); } return; }
  if (k === 'envLight') { write('table/main', 'update', { env: { light: +el.value } }); return; }
  if (k === 'lootGold' && lootChange(el)) return;
  if (k === 'rcText') { RC.text = el.value; return; }
  if (k === 'cDet') { const t0 = tok(UI.sel); if (t0) write('tokens/' + t0.id, 'update', { det: el.checked }); return; }
  if (k === 'cDeprived') { const t0 = tok(UI.sel); if (t0) { write('tokens/' + t0.id, 'update', { deprived: el.checked }); } return; }
  if (k === 'cGold') { const t0 = tok(UI.sel); if (t0) write('tokens/' + t0.id, 'update', { gold: Math.max(0, Math.round(+el.value || 0)) }); return; }
  if (overChange(el)) return;
  if (k.startsWith('cc')) ccChange(el);
});
document.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.c === 'propQ') { UI.propQ = el.value.slice(0, 40); clearTimeout(UI.propQT); UI.propQT = setTimeout(render, 180); return; } if (el.dataset && el.dataset.c === 'ccName') { UI.cc.name = el.value.slice(0, 40); } if (el.dataset && el.dataset.c === 'nar' && el.tagName === 'INPUT') { UI.nar[el.dataset.k] = el.value.slice(0, 160); } if (el.dataset && el.dataset.c === 'cgNameIn' && UI.cg) { UI.cg.name = el.value.slice(0, 40); } if (el.dataset && el.dataset.c === 'bgName' && UI.bg) { UI.bg.name = el.value.slice(0, 40); } if (el.dataset && el.dataset.c === 'ncName' && UI.nc) { UI.nc.name = el.value.slice(0, 60); } if (el.dataset && el.dataset.c === 'monFind') { UI.monFind = el.value.slice(0, 40); renderDM(); } });
// smooth arrow-key panning: glide while a key is held, starting slow for fine control
const PAN = { keys: new Set(), raf: 0, t: 0, held: 0, fx: 0, fy: 0, fast: false };
function panStart() { if (PAN.raf) return; PAN.t = performance.now(); PAN.held = 0; PAN.fx = 0; PAN.fy = 0; PAN.raf = requestAnimationFrame(panStep); }
function panStep(now) {
  const dt = Math.min(.05, (now - PAN.t) / 1000); PAN.t = now; PAN.held += dt;
  const k = PAN.keys; if (!k.size) { PAN.raf = 0; return; }
  const dx = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0), dy = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
  const speed = (180 + Math.min(1, PAN.held / .8) * 520) * (PAN.fast ? 2.5 : 1); // px per second
  const sc = scroller(); PAN.fx += dx * speed * dt; PAN.fy += dy * speed * dt;
  const mx = Math.trunc(PAN.fx), my = Math.trunc(PAN.fy); if (mx || my) { sc.scrollLeft += mx; sc.scrollTop += my; PAN.fx -= mx; PAN.fy -= my; }
  PAN.raf = requestAnimationFrame(panStep);
}
document.addEventListener('keyup', e => { if (/^Arrow/.test(e.key)) PAN.keys.delete(e.key); if (e.key === 'Shift') PAN.fast = false; });
window.addEventListener('blur', () => PAN.keys.clear());
document.addEventListener('keydown', e => { const tg = e.target && e.target.tagName;
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tg) || (e.target && e.target.isContentEditable);
  if (!typing && e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && $('#cc').hidden && !UI.home && !UI.im && !UI.lbox && !UI.hoShow && !(e.target && e.target.closest && e.target.closest('button,a'))) { e.preventDefault(); if (!UI.chat) A.chat({ v: 'open' }); setTimeout(() => { const s = $('#say'); if (s) s.focus(); }, 30); return; }
  if (e.target && e.target.id === 'say' && e.key === 'Escape') { e.target.blur(); if (!e.target.value) A.chatClose(); return; }
  if (e.target && e.target.id === 'tmName') { if (e.key === 'Enter') { e.preventDefault(); A.tmSave(); } else if (e.key === 'Escape') { UI.tmEdit = null; render(); } return; }
  // arrow keys: shift the grid in the picture-map window, otherwise pan the map
  if (!typing && /^Arrow/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (UI.im && !UI.im.busy) { e.preventDefault(); if (dx) A.imAdj({ k: 'ox', v: dx }); if (dy) A.imAdj({ k: 'oy', v: dy }); return; }
    if ($('#cc').hidden && !UI.home && !UI.lbox && !UI.hoShow && document.querySelectorAll('.modal:not([hidden])').length === 0) {
      e.preventDefault(); PAN.keys.add(e.key); PAN.fast = e.shiftKey; panStart();
      return;
    }
  }
  if (!typing && !UI.fp && !UI.home && !modeOver() && (e.key === 'PageUp' || e.key === 'PageDown') && UI.sel && tok(UI.sel) && canCtl(tok(UI.sel))) { e.preventDefault(); A.tmAlt({ id: UI.sel, v: e.key === 'PageUp' ? 5 : -5 }); return; }
  if (!typing && $('#cc').hidden && !UI.home && !modeOver()) {
    if (UI.tool === 'fog' && isDM() && (e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); A.fogUndo(); return; }
    if (UI.tool === 'aoe' && UI.aoeSel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); A.aoeDel(); return; }
    if (UI.tool === 'ruler' && e.key === 'Escape' && UI.ruler.length) { rulerClear(); return; }
    if (e.key === 'Escape' && planOf(tok(UI.sel)) && planOf(tok(UI.sel)).pts.length) { planClear(); return; }
    if (UI.tool && e.key === 'Escape' && !UI.lbox && !UI.hoShow) { A.tool({ v: '' }); return; }
  }
  if (!typing && $('#cc').hidden && !UI.home && isDM() && !modeOver()) {
    if ((e.key === 'Delete' || e.key === 'Backspace') && UI.prop && tok(UI.prop) && !(UI.multi || []).length) { e.preventDefault(); A.propDel(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && ((UI.multi || []).length || (UI.sel && tok(UI.sel)))) { e.preventDefault(); A.multiDel(); return; }
    if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && UI.undoDel) { e.preventDefault(); A.undoDel(); return; }
  } if ((e.code === 'Space' || e.key === ' ') && !e.ctrlKey && !e.metaKey && !e.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tg) && !(document.activeElement && document.activeElement.isContentEditable) && $('#cc').hidden && !UI.home && ST.owner && !modeOver()) { e.preventDefault(); if (!e.repeat) A.autoPause(); return; } if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tg) && $('#cc').hidden && ST.owner) { A.dmview(); return; } if (e.key === 'Escape') { if (UI.im) A.imClose(); else if (UI.lbox) A.lootClose(); else if (UI.hoShow) A.hoClose(); else if (!$('#cc').hidden) closeCC(); else if (UI.home) A.homeClose(); else cancelMode(); } });
window.addEventListener('resize', () => { if (!UI.zoomed) { UI.cs = 0; } render(); if (UI.im) imPreview(); });

// the map sits in a wide margin so it can be dragged past its edges; this brings it back to the middle
function centerOn(t) { const sc = scroller(), inner = $('#mapInner'); if (!sc || !inner || !t) return; const size = cs(), z = t.sz || 1; sc.scrollTo({ left: inner.offsetLeft + (t.x + z / 2) * size - sc.clientWidth / 2, top: inner.offsetTop + (t.y + z / 2) * size - sc.clientHeight / 2, behavior: 'smooth' }); }
function centerMap() { const sc = scroller(); if (!sc) return; sc.scrollLeft = Math.max(0, (sc.scrollWidth - sc.clientWidth) / 2); sc.scrollTop = Math.max(0, (sc.scrollHeight - sc.clientHeight) / 2); }
A.react = d => {
  const r = ((ST.table && ST.table.reacts) || {})[d.id]; if (!r || r.ans) return;
  write('table/main', 'update', { reacts: { [d.id]: { ans: d.v } } });
  const o = tok(r.pc), t = tok(r.foe);
  if (d.v === 'yes' && o && t) partingShot(o, t, null);
  else if (o && t) addLog({ k: 'sys', head: o.name + ' lets ' + t.name + ' go.' });
  setTimeout(() => { if (ST.owner) write('table/main', 'update', { reacts: { [d.id]: null } }); }, 1500);
  render();
};
A.autoPause = () => { if (!ST.owner) return; const p = !autoPaused(); write('table/main', 'update', { auto: { paused: p } }); addLog({ k: 'sys', head: p ? '⏸ The DM pauses the game.' : '▶ The game resumes.' }); render(); };
A.autoPace = d => { if (!ST.owner) return; write('table/main', 'update', { auto: { pace: d.v } }); render(); };
A.advHide = () => { const P = UI.advPlan; if (P) UI.advHide = P.key; advPopup(); dirty = true; };
A.advMorale = () => { const t0 = tok(curId()); const m = t0 && moraleDue(t0); if (!m) return; const n = clone(t0); n[m.flag] = true; const r = BR.morale(n, m.adj); if (!r.ok) R.addC(n, 'Fleeing'); saveTok(t0, n); logRoll(t0.name + ' · ' + m.why + ' · ' + r.text + (r.ok ? '' : ' · it flees!'), [], r.ok ? 'hit' : 'miss', t0.id); setTimeout(advPopup, 50); };
A.advSkipMorale = () => { const t0 = tok(curId()); const m = t0 && moraleDue(t0); if (!m) return; const n = clone(t0); n[m.flag] = true; saveTok(t0, n); setTimeout(advPopup, 50); };
A.advPlay = () => { const t = tok(curId()), c = cb(); if (!t || !autoEligible(t)) return; const key = c.round + ':' + c.idx + ':' + t.id; UI.advHide = key; advPopup(); AUTO.key = key; autoTurn(t.id, key); };
A.cbAddSel = () => cbAddIds((UI.multi || []).length ? UI.multi.slice() : UI.sel ? [UI.sel] : []);
A.cbAddParty = () => cbAddIds(toks().filter(t => (t.kind === 'pc' || t.side === 'party') && !t.dead).map(t => t.id));
A.cbAddNear = () => { const party = toks().filter(t => (t.kind === 'pc' || t.side === 'party') && !t.dead); if (!party.length) return toast('Place the party first.'); cbAddIds(toks().filter(t => t.side === 'enemy' && !t.dead && party.some(p => R.dist(p, t) <= 60)).map(t => t.id)); };
A.cbClear = () => write('table/main', 'update', { combat: { roster: [] } });
A.cbDrop = d => cbDrop(d.id);
A.tmFight = () => { const t = tok(UI.tmOpen || UI.sel); if (!t || !isDM()) return; if (inFight(t.id)) cbDrop(t.id); else cbAddIds([t.id]); render(); };
A.ibFocus = d => { const t = tok(d.id); if (!t) return; if (isDM() || canCtl(t)) UI.sel = t.id; centerOn(t); if (canCtl(t) && isB(t) && curId() === t.id) UI.actFor = UI.actFor === t.id ? null : t.id; render(); };
A.undoRoll = () => { if (!undoOk()) return toast('Nothing to take back.'); const U = UNDO; UNDO = null;
  U.snaps.forEach(s0 => { const cur = tok(s0.id); if (cur) saveTok(cur, s0); else putTok(s0); });
  addLog({ k: 'sys', head: '↶ Taken back: ' + U.label + '.' }); render(); };
A.stashPut = d => { const t0 = tok(UI.sel); if (!t0 || !canCtl(t0)) return; const it = (t0.items || []).find(x => x.id === d.id); if (!it) return;
  const t = clone(t0); t.items = t.items.filter(x => x.id !== d.id); BR.refresh(t); saveTok(t0, t); const S0 = stash(); S0.items = S0.items.concat([Object.assign({}, it, { from: t0.name })]); write('table/main', 'update', { stash: { items: S0.items } }); addLog({ k: 'sys', head: t0.name + ' puts the ' + it.n + ' in the party stash.' }); };
A.stashTake = d => { const t0 = tok(UI.sel); if (!t0 || !canCtl(t0)) return; const S0 = stash(), it = S0.items.find(x => x.id === d.id); if (!it) return;
  write('table/main', 'update', { stash: { items: S0.items.filter(x => x.id !== d.id) } }); const t = clone(t0); const n = Object.assign({}, it); delete n.from; n.id = R.uid(); t.items = (t.items || []).concat([n]); BR.refresh(t); saveTok(t0, t); addLog({ k: 'sys', head: t0.name + ' takes the ' + it.n + ' from the party stash.' }); };
A.stashGold = d => { const t0 = tok(UI.sel); if (!t0 || !canCtl(t0)) return; const amt = Math.max(1, Math.round(+($('#stGold') || {}).value || 0)), S0 = stash();
  if (d.v === 'in') { if ((t0.gold || 0) < amt) return toast(t0.name + ' only has ' + (t0.gold || 0) + ' gp.'); const t = clone(t0); t.gold = Math.round((t.gold - amt) * 10) / 10; saveTok(t0, t); write('table/main', 'update', { stash: { gold: (S0.gold || 0) + amt } }); addLog({ k: 'sys', head: t0.name + ' puts ' + amt + ' gp in the party stash.' }); }
  else { const take = Math.min(amt, S0.gold || 0); if (!take) return toast('The stash has no gold.'); const t = clone(t0); t.gold = (t.gold || 0) + take; saveTok(t0, t); write('table/main', 'update', { stash: { gold: (S0.gold || 0) - take } }); addLog({ k: 'sys', head: t0.name + ' takes ' + take + ' gp from the party stash.' }); } };
A.stashSplit = () => { const S0 = stash(), party = allToks().filter(o => o.kind === 'pc' && !o.dead && !o.hire); if (!(S0.gold > 0) || !party.length) return; const each = Math.floor(S0.gold / party.length), left = S0.gold - each * party.length;
  party.forEach(o0 => { const o = clone(o0); o.gold = (o.gold || 0) + each; saveTok(o0, o); }); write('table/main', 'update', { stash: { gold: left } }); addLog({ k: 'sys', head: 'The party splits the stash: ' + each + ' gp each' + (left ? ' (' + left + ' gp left over)' : '') + '.' }); };
A.bkSave = () => { if (!isDM()) return; bkDownload(); };
A.bkYes = () => { const d = UI.bkPending; UI.bkPending = null; if (d && isDM()) bkLoad(d); };
A.bkNo = () => { UI.bkPending = null; render(); };
// quick bar: nothing is committed until you finish: attacks and spells only aim (click again to stop),
// running can be taken back until you've used the extra movement, ending the turn asks once
A.qbAtk = d => { if (UI.mode === 'attack' && UI.atk && UI.atk.casterId === d.id) { const w = BR.weapons(tok(d.id))[+d.i]; if (w && UI.atk.atk.n === w.n) { UI.mode = null; UI.atk = null; return render(); } } A.bAtk(d); };
A.qbCast = d => { const t = tok(d.id); if (!t) return; if (UI.mode === 'target' && UI.tgt && UI.tgt.casterId === d.id && UI.tgt.act && UI.tgt.act.pi === +d.v) { UI.mode = null; UI.tgt = null; return render(); }
  const p = t.spells && t.spells.prep[+d.v], fx = p && spellFx(p); const instant = !fx || fx.t === 'self' || fx.t === 'auto';
  if (instant && !(UI.qbConfirm && UI.qbConfirm.k === 'cast' + d.v && Date.now() - UI.qbConfirm.t < 4000)) { UI.qbConfirm = { k: 'cast' + d.v, t: Date.now() }; setTimeout(render, 4100); return render(); }
  UI.qbConfirm = null; A.bCast(d); };
A.qbRun = d => { const t0 = tok(d.id); if (!t0) return; const ts = t0.ts || {};
  if (ts.ran) { if ((ts.mv | 0) > R.speedNow(t0)) return toast(t0.name + ' has already used the extra movement.'); const t = clone(t0); t.ts.dash = Math.max(0, (t.ts.dash | 0) - 1); t.ts.act = 1; t.ts.ran = false; saveTok(t0, t); addLog({ k: 'sys', head: t0.name + ' stops running (can attack again this round).' }); return; }
  A.bRun(d); };
A.qbEnd = () => { if (UI.qbConfirm && UI.qbConfirm.k === 'end' && Date.now() - UI.qbConfirm.t < 4000) { UI.qbConfirm = null; return A.endTurn(); } UI.qbConfirm = { k: 'end', t: Date.now() }; setTimeout(render, 4100); render(); };
/* ---------- hunters: foes the party lost sight of keep coming, moving as the party moves ---------- */
const HUNT = { abs: null, bud: {}, client: Math.random().toString(36).slice(2, 10), ask: '' };
const isHunter = t => !!t && !!t.hunt && !t.dead && !t.off && !isDownAny(t) && !R.has(t, 'Fleeing');
const partyToks = () => toks().filter(t => (t.kind === 'pc' || t.side === 'party') && !t.dead);
// in a fight where the party can no longer see a single foe, offer the DM a way to end it for the players
function lostFoes() {
  const c = cb(); if (!c.on || !fogOn()) return [];
  const foes = (c.order || []).map(o => tok(o.id)).filter(t => t && t.side === 'enemy' && !t.dead && !isDownAny(t));
  if (!foes.length || foes.some(partySees)) return [];
  // not at the very start of an ambush: only once a foe has fallen or a round has passed
  if (!(c.round >= 2 || (c.order || []).some(o => { const t = tok(o.id); return t && t.side === 'enemy' && (t.dead || isDownAny(t)); }))) return [];
  return foes;
}
function huntPopup() {
  let el = document.getElementById('huntPop');
  const foes = isDM() ? lostFoes() : [], key = foes.map(t => t.id).sort().join(',');
  if (!foes.length || HUNT.ask === key) { if (el) el.remove(); return; }
  const live = foes.filter(t => !R.has(t, 'Fleeing')), fled = foes.filter(t => R.has(t, 'Fleeing'));
  const html = '<div class="rp-h">The party has lost sight of their foes</div>' +
    '<p>No enemy in this fight is in view of the party' + (live.length ? '. Still after them: <b>' + esc(live.map(t => t.name).join(', ')) + '</b>' : '') + (fled.length ? '. Fled: ' + esc(fled.map(t => t.name).join(', ')) : '') + '.</p>' +
    '<p class="small muted" style="margin:0 0 8px">End the fight for the players. ' + (live.length ? (live.length > 1 ? 'Those still after them head' : live[0].name + ' heads') + ' for ' + esc((huntGoal(live[0]) || {}).why || 'where the fight was') + ', moving as the dungeon clock runs. If the party sees ' + (live.length > 1 ? 'one of them' : 'it') + ' on the way, the fight starts again; if the party has gone, ' + (live.length > 1 ? 'they stop' : 'it stops') + ' there.' : '') + '</p>' +
    '<div class="row"><button class="btn pri" data-a="huntEnd">' + (live.length ? 'End the fight, ' + (live.length > 1 ? 'they hunt' : 'it hunts') : 'End the fight') + '</button><button class="btn" data-a="huntKeep">Keep fighting</button></div>';
  if (!el) { el = document.createElement('div'); el.id = 'huntPop'; el.className = 'reactpop advpop huntpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'The party lost sight of their foes'); el.dataset.key = key; document.body.appendChild(el); }
  el.dataset.key = key;
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
}
function huntLeader() {
  const L = ST.table && ST.table.huntLead, now = Date.now();
  if (L && L.id !== HUNT.client && now - (L.at || 0) < 6000) return false;
  if (!L || L.id !== HUNT.client || now - (L.at || 0) > 2500) write('table/main', 'update', { huntLead: { id: HUNT.client, at: now } });
  return true;
}
const openAt = (m, x, y) => { const c = m.cells.split(''); c[y * m.w + x] = '/'; return c.join(''); };
// can the hunter and the party see each other? (the party in its light, or the hunter spotting them within 60 ft)
const huntSpots = h => partySees(h) || partyToks().some(p => !p.off && (R.dist(h, p) <= 5 || (R.dist(h, p) <= 60 && !R.has(h, 'Blinded') && monSees(h, p))));
// walk toward the spot it is tracking, square by square along the passages
function huntStep(h, budget) {
  const m = ST.table.map, to = h.huntTo; if (!to) return { h, left: 0, there: true };
  // monsters know the secret ways of their own lair
  const W = walkTo(m, { x: to.x, y: to.y, sz: 1 }, 5000, true), n = clone(h); let left = budget;
  if (W[n.x + ',' + n.y] === undefined) return { h: n, left: 0, there: true, lost: true };
  while (left >= 5 && W[n.x + ',' + n.y] > 0) {
    const occ = R.occ(toks(), n.id); let nxt = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = n.x + dx, y = n.y + dy, w = W[x + ',' + y]; if (w === undefined || w >= W[n.x + ',' + n.y]) continue;
      if (dx && dy && ['#', '+', 'S'].some(c => R.cellAt(m, n.x + dx, n.y) === c || R.cellAt(m, n.x, n.y + dy) === c)) continue;
      if (!R.fitAt(Object.assign({}, m, { cells: ['+', 'S'].includes(R.cellAt(m, x, y)) ? openAt(m, x, y) : m.cells }), occ, n, x, y, true)) continue;
      if (!nxt || w < nxt.w || (w === nxt.w && !(dx && dy))) nxt = { x, y, w };
    }
    if (!nxt) break; // someone is standing in the way: try again later
    if (R.cellAt(ST.table.map, nxt.x, nxt.y) === '+') write('table/main', 'update', { map: { cells: openAt(ST.table.map, nxt.x, nxt.y) } });
    n.x = nxt.x; n.y = nxt.y; left -= 5;
    if (huntSpots(n)) break;
  }
  return { h: n, left, there: W[n.x + ',' + n.y] <= 5 };
}
// feet a hunter covers in the minutes that passed: the same exploring pace the party uses, scaled to its own speed
const huntFeet = (h, min) => min * PACES[clkPace()][1] * (R.speedNow(h) || 30) / 40;
function huntTick() {
  if (!ST.table || !ST.table.map || !ST.owner || cb().on || HUNT.starting || modeOver()) { HUNT.abs = null; return; }
  const hunters = toks().filter(isHunter); if (!hunters.length) { HUNT.abs = null; return; }
  if (!huntLeader()) { HUNT.abs = null; return; }
  const now = absNow(); if (HUNT.abs == null) { HUNT.abs = now; return; }
  const min = Math.min(60, now - HUNT.abs); HUNT.abs = now;
  const spotted = [];
  hunters.forEach(h0 => {
    if (huntSpots(h0)) { spotted.push(h0.id); return; }
    if (!(min > 0)) return;
    const b = (HUNT.bud[h0.id] || 0) + huntFeet(h0, min); if (b < 5) { HUNT.bud[h0.id] = b; return; }
    const r = huntStep(h0, b); HUNT.bud[h0.id] = Math.min(r.left, 5);
    if (huntSpots(r.h)) { if (r.h.x !== h0.x || r.h.y !== h0.y) saveTok(h0, r.h); spotted.push(r.h.id); return; }
    if (r.there) {
      // it got there and nobody is around: the trail goes cold
      const n = clone(r.h); n.hunt = false; delete n.huntTo; saveTok(h0, n); delete HUNT.bud[h0.id];
      addLog({ k: 'sys', dm: true, head: '👣 ' + n.name + (r.lost ? ' can\'t find a way to ' + (h0.huntTo && h0.huntTo.why ? h0.huntTo.why : 'the spot it was tracking') + ' and gives up.' : ' reaches ' + (h0.huntTo && h0.huntTo.why ? h0.huntTo.why : 'the spot it was tracking') + ', finds no one, and stops there.') });
    } else if (r.h.x !== h0.x || r.h.y !== h0.y) saveTok(h0, r.h);
  });
  if (spotted.length) huntFound(spotted);
}
function huntFound(ids) {
  ids.forEach(id => { const t = tok(id); if (t) write('tokens/' + id, 'update', { hunt: false, huntTo: null }); });
  const names = ids.map(id => (tok(id) || {}).name).filter(Boolean);
  addLog({ k: 'sys', head: names.join(' and ') + (names.length > 1 ? ' have' : ' has') + ' caught up with the party!' });
  const roster = ids.concat(partyToks().filter(p => !p.off).map(p => p.id));
  write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1, roster } });
  HUNT.abs = null; if (HUNT.starting) return; HUNT.starting = true; setTimeout(() => { HUNT.starting = false; if (!cb().on) startCombat(); }, 400);
}
// where a hunter heads: the spot where its ally cried out, else where the fight was
function huntGoal(t) {
  if (t.callFrom) return { x: t.callFrom.x, y: t.callFrom.y, why: 'where ' + t.callFrom.by + ' cried out' };
  const c = cb(), fallen = (c.order || []).map(o => tok(o.id)).filter(o => o && o.side === t.side && o.id !== t.id && (o.dead || isDownAny(o)));
  const spot = fallen.sort((a, b) => R.dist(t, a) - R.dist(t, b))[0] || partyToks().filter(p => !p.off).sort((a, b) => R.dist(t, a) - R.dist(t, b))[0];
  return spot ? { x: spot.x, y: spot.y, why: fallen.length ? 'where ' + spot.name + ' fell' : 'where it last knew the party to be' } : null;
}
function drawHunts(size) {
  if (!isDM()) return;
  toks().filter(isHunter).forEach(h => { const to = h.huntTo; if (!to) return; const x = (to.x + .5) * size, y = (to.y + .5) * size, r = size * .28;
    ctx.save(); ctx.strokeStyle = 'rgba(208,90,60,.9)'; ctx.lineWidth = Math.max(2, size * .07); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo((h.x + (h.sz || 1) / 2) * size, (h.y + (h.sz || 1) / 2) * size); ctx.lineTo(x, y); ctx.globalAlpha = .45; ctx.stroke();
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke(); ctx.restore(); });
}
// when the last foe the party can see falls and the rest of the fight is out of sight, the fight ends on its own
function autoLostEnd() {
  if (!ST.owner || !cb().on) { HUNT.lostSince = 0; return; }
  const c = cb(), fell = (c.order || []).some(o => { const t = tok(o.id); return t && t.side === 'enemy' && (t.dead || isDownAny(t)); });
  const foes = fell ? lostFoes() : [];
  if (!foes.length) { HUNT.lostSince = 0; return; }
  if (!HUNT.lostSince) { HUNT.lostSince = Date.now(); return; }
  if (Date.now() - HUNT.lostSince < 2200) return; // let the kill effects play first
  HUNT.lostSince = 0; addLog({ k: 'sys', head: 'No foes in sight. The fight is over.' }); A.huntEnd();
}
setInterval(() => { try { autoLostEnd(); huntPopup(); huntTick(); } catch (e) { /* ignore */ } }, 400);
A.huntEnd = () => {
  const foes = lostFoes(); HUNT.ask = foes.map(t => t.id).sort().join(','); const live = foes.filter(t => !R.has(t, 'Fleeing'));
  live.forEach(t => { const g = huntGoal(t); if (g) write('tokens/' + t.id, 'update', { hunt: true, huntTo: g }); });
  endCombat(); HUNT.abs = null; HUNT.bud = {};
  if (live.length) addLog({ k: 'sys', dm: true, head: live.map(t => t.name).join(', ') + (live.length > 1 ? ' keep' : ' keeps') + ' hunting the party out of sight.' });
  huntPopup();
};
A.huntKeep = () => { HUNT.ask = lostFoes().map(t => t.id).sort().join(','); huntPopup(); };
A.tmHunt = () => { const t = tok(UI.tmOpen || UI.sel); if (!t || !isDM()) return; if (t.hunt) write('tokens/' + t.id, 'update', { hunt: false, huntTo: null }); else { const p = partyToks().filter(q => !q.off).sort((a, b) => R.dist(t, a) - R.dist(t, b))[0]; if (!p) return toast('Put the party on the map first.'); write('tokens/' + t.id, 'update', { hunt: true, huntTo: { x: p.x, y: p.y, why: 'where it heard the party' } }); } toast(t.hunt ? t.name + ' stops hunting.' : t.name + ' heads for where the party is now, moving as time passes.'); render(); };
/* ---------- traps go off when someone in the party steps on one: the DM gets a pop-up to run it ---------- */
const TRAP_RX = /\b(trap|tripwire|dart holes|pendulum|fire jet|acid pool|pressure plate)\b/i;
const isTrapProp = p => !!p && p.kind === 'prop' && (p.trap || TRAP_RX.test(p.n || ''));
// sensible starting points for each kind of trap; the DM can change both in the pop-up
// starting points from the Basic Fantasy rulebook's trap list (GM section); the DM can change any of them in the pop-up
// save: 0 Death Ray/Poison, 1 Wands, 2 Paralysis/Petrify, 3 Dragon Breath, 4 Spells; dex: add the DEX bonus; ab: the trap attacks at this bonus
function trapDefaults(p) {
  const n = (p.n || '').toLowerCase();
  if (/pit/.test(n)) return { resets: true,  save: 0, dex: true, dmg: '1d6', note: 'Book: Reflexes & Poison save (+DEX) or fall in; 1d6 per 10 ft fallen.' };
  if (/dart/.test(n)) return { resets: false,  ab: 1, save: 0, dmg: '1d4', note: 'Book (poison dart): attacks at AB +1 for 1d4; if hit, a Reflexes & Poison save or die.' };
  if (/pendulum|blade/.test(n)) return { resets: true,  ab: 1, save: -1, dmg: '1d8', note: 'Book (blade trap): attacks at AB +1 for 1d8.' };
  if (/spike/.test(n)) return { resets: false,  ab: 1, save: -1, dmg: '1d8', note: 'Like the book\'s blade trap: attacks at AB +1 for 1d8.' };
  if (/arrow|crossbow/.test(n)) return { resets: false,  ab: 1, save: -1, dmg: '1d6+1', note: 'Book (arrow trap): attacks at AB +1 for 1d6+1.' };
  if (/fire/.test(n)) return { resets: false,  save: 3, dmg: '1d6', note: 'Like the book\'s burning gas: Blasts & Breath save to avoid 1d6.' };
  if (/trip|oil/.test(n)) return { resets: false,  save: 0, dex: true, dmg: '', note: 'Like the book\'s oil slick: Reflexes & Poison save (+DEX) or fall prone.' };
  if (/bear/.test(n)) return { resets: false,  save: 0, dex: true, dmg: '1d4', note: 'Not in the book: Reflexes & Poison save (+DEX) to snatch the foot away, or 1d4 and held.' };
  if (/acid/.test(n)) return { resets: true,  save: 0, dex: true, dmg: '1d6', note: 'Not in the book: Reflexes & Poison save (+DEX) to keep out of it, or 1d6.' };
  if (/plate/.test(n)) return { resets: true,  save: 0, dex: true, dmg: '1d6', note: 'A trigger: pick what it sets off (falling stones: Toughness save +DEX or 1d10).' };
  return { resets: false, save: 0, dex: true, dmg: '1d6', note: 'Book: most traps allow a Reflexes & Poison save (+DEX) to avoid them.' };
}
const propCellsOf = p => { const [w, h] = propDims(p), out = []; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) out.push([p.x + i, p.y + j]); return out; };
// the squares a move passes through, start excluded
function movePath(t0, x, y) {
  try {
    const m = ST.table.map, far = Math.max(Math.abs(x - t0.x), Math.abs(y - t0.y)) * 5;
    const r = R.reach(m, toks(), t0, Math.max(30, far * 3 + 20));
    if (r[x + ',' + y] !== undefined) return legPath([t0.x, t0.y], [x, y], r).slice(1);
  } catch (e) { /* fall back to a straight line */ }
  const out = [], n = Math.max(Math.abs(x - t0.x), Math.abs(y - t0.y));
  for (let i = 1; i <= n; i++) out.push([Math.round(t0.x + (x - t0.x) * i / n), Math.round(t0.y + (y - t0.y) * i / n)]);
  return out;
}
// the first armed trap on the way, and the square where the walker steps onto it
function trapOnPath(t0, x, y) {
  if (!t0 || !(t0.kind === 'pc' || t0.side === 'party') || t0.off || canFly(t0) && (t0.alt | 0) > 0) return null;
  const traps = props().filter(p => isTrapProp(p) && !p.spent && !(p.trig && !p.trig.done)); if (!traps.length) return null;
  const at = {}; traps.forEach(p => propCellsOf(p).forEach(([a, b]) => { at[a + ',' + b] = p; }));
  const sz = t0.sz || 1;
  for (const [px, py] of movePath(t0, x, y)) {
    for (let i = 0; i < sz; i++) for (let j = 0; j < sz; j++) { const p = at[(px + i) + ',' + (py + j)]; if (p) return { p, x: px, y: py }; }
  }
  return null;
}
function trapTrip(t, p) {
  write('tokens/' + p.id, 'update', { trig: { by: t.id, who: t.name, at: Date.now(), st: 'ask', done: false } });
  if (!isDM()) toast(t.name + ' stops: something underfoot…');
}
// DM's pop-up for a trap that was stepped on
function trapPopup() {
  let el = document.getElementById('trapPop');
  const p = ST.owner && ST.table ? props().find(q => q.trig && !q.trig.done) : null;
  if (!p) { if (el) el.remove(); return; }
  const g = p.trig, t = tok(g.by), D = trapDefaults(p), who = esc(g.who || (t && t.name) || 'Someone');
  let h = '<div class="rp-h">Trap · ' + esc(p.n || 'trap') + '</div><p style="margin:6px 0"><b>' + who + '</b> stepped on the ' + esc((p.n || 'trap').toLowerCase()) + (g.st === 'ask' ? (p.hidden ? ' (hidden)' : ' (known to the party)') : '') + '. <span class="muted small">' + esc(sv3txt(D.note)) + '</span></p>';
  if (g.st === 'ask') {
    h += (g.roll ? '<p style="margin:4px 0">Spring check: d6 = <b>' + g.roll + '</b> · ' + (g.roll <= 2 ? 'it goes off!' : 'nothing happens this time.') + '</p>' : '<p class="small muted" style="margin:0 0 6px">Basic Fantasy: a trap usually goes off on a 1–2 on a d6 each time someone passes.</p>') +
      '<div class="row" style="flex-wrap:wrap;gap:6px">' + (g.roll ? '' : '<button class="btn" data-a="trapRoll">Roll d6</button>') + '<button class="btn pri" data-a="trapSpring">It goes off</button><button class="btn" data-a="trapNone">Nothing happens</button></div>';
  } else {
    const sv = g.save != null ? g.save : D.save, dx = g.dex != null ? g.dex : !!D.dex;
    if (D.ab != null || g.ares) h += '<div class="trap-g"><label class="small">The trap attacks at AB <input id="trapAb" type="text" value="' + esc(String(g.ab != null ? g.ab : (D.ab != null ? D.ab : 1))) + '" style="width:38px" aria-label="Trap attack bonus"></label> <button class="btn sm" data-a="trapAtk"' + (t ? '' : ' disabled') + '>Roll vs. ' + who + '\'s AC' + (t ? ' ' + esc(String(t.ac || 11)) : '') + '</button>' + (g.ares ? '<p style="margin:4px 0">' + esc(g.ares) + '</p>' : '') + '</div>';
    h += '<div class="trap-g"><label class="small">Saving throw <select id="trapSave">' + (BR.house.saves3 ? [['-1', 'No save']].concat(BR.SAVES3.map((n, j) => [String(10 + j), n + ' (' + BR.S3AB[j].map(k => k.toUpperCase()).join('/') + ')'])) : [['-1', 'No save']].concat(BR.SAVES.map((n, i) => [String(i), n + ' (book: ' + BR.SAVES_BOOK[i] + ')']))).map(([v, n]) => '<option value="' + v + '"' + (+v === (BR.house.saves3 && sv >= 0 && sv < 10 ? 10 + BR.to3(sv, dx ? 'dodge' : '') : sv) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>' + (BR.house.saves3 ? '' : ' <label class="small"><input type="checkbox" id="trapDex"' + (dx ? ' checked' : '') + '> add DEX bonus</label>') +
      '<div class="row" style="gap:6px;margin-top:4px"><button class="btn sm" data-a="trapSaveRoll"' + (t ? '' : ' disabled') + '>Roll it for ' + who + '</button><button class="btn sm" data-a="trapAsk"' + (t ? '' : ' disabled') + '>Ask ' + who + ' to roll</button></div>' +
      (g.sres ? '<p style="margin:4px 0">' + esc(g.sres) + '</p>' : '') + '</div>' +
      '<div class="trap-g"><label class="small">Damage <input id="trapDmg" type="text" value="' + esc(g.dmg || D.dmg) + '" style="width:70px" aria-label="Damage dice"></label> <button class="btn sm" data-a="trapHurt"' + (t ? '' : ' disabled') + '>Roll and apply' + (g.sok ? ' (they saved!)' : g.ahit === false ? ' (it missed!)' : '') + '</button>' + (g.dres ? '<p style="margin:4px 0">' + esc(g.dres) + '</p>' : '') + '</div>' +
      '<label class="small" style="display:block;margin:6px 0"><input type="checkbox" id="trapSpent"' + (g.spent ? ' checked' : '') + '> It\'s used up (won\'t go off again) <span class="muted">· ' + (D.resets ? 'this kind resets itself' : 'this kind only goes off once') + '</span></label>' +
      '<div class="row"><button class="btn pri" data-a="trapDone">Done</button></div>';
  }
  if (!el) { el = document.createElement('div'); el.id = 'trapPop'; el.className = 'reactpop advpop trappop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'A trap was stepped on'); document.body.appendChild(el); }
  if (el.dataset.h !== h) { const sv = $('#trapSave'), dm = $('#trapDmg'), keep = { s: sv && sv.value, d: dm && dm.value }; el.dataset.h = h; el.innerHTML = h; if (keep.d != null && $('#trapDmg') && g.st === 'sprung' && !g.dres) $('#trapDmg').value = keep.d; if (keep.s != null && $('#trapSave') && !g.sres) $('#trapSave').value = keep.s; }
}
setInterval(() => { try { trapPopup(); } catch (e) { /* ignore */ } }, 400);
const trapCur = () => props().find(q => q.trig && !q.trig.done);
const trapSet = (p, o) => write('tokens/' + p.id, 'update', { trig: Object.assign({}, p.trig, o) });
A.trapRoll = () => { const p = trapCur(); if (!p) return; const r = R.die(6); trapSet(p, { roll: r }); addLog({ k: 'roll', dm: true, head: 'Trap check for ' + p.trig.who + ' · d6 = ' + r + (r <= 2 ? ' · it goes off!' : ' · nothing happens'), lines: [], cls: r <= 2 ? 'miss' : 'hit' }); trapPopup(); };
A.trapSpring = () => { const p = trapCur(); if (!p) return; trapSet(p, { st: 'sprung', spent: !trapDefaults(p).resets }); if (p.hidden) write('tokens/' + p.id, 'update', { hidden: false }); addLog({ k: 'sys', head: '⚠ ' + p.trig.who + ' sets off a ' + (p.n || 'trap').toLowerCase() + '!' }); try { sfx && SND && sfx('miss'); } catch (e) { /* quiet */ } trapPopup(); };
A.trapNone = () => { const p = trapCur(); if (!p) return; write('tokens/' + p.id, 'update', { trig: Object.assign({}, p.trig, { done: true }) }); addLog({ k: 'sys', dm: true, head: p.trig.who + ' crosses the ' + (p.n || 'trap').toLowerCase() + ' without setting it off.' }); trapPopup(); };
A.trapSaveRoll = () => { const p = trapCur(), t = p && tok(p.trig.by); if (!t) return; const i = +($('#trapSave') || {}).value; if (!(i >= 0)) return toast('Pick a saving throw first.'); const dex = !!($('#trapDex') || {}).checked, sv = isB(t) ? BR.save(t, i, 0, dex ? 'dodge' : '') : null; if (!sv) return; trapSet(p, { save: i, dex, sres: t.name + ' · ' + sv.text, sok: sv.ok, dmg: ($('#trapDmg') || {}).value }); logRoll(t.name + ' · ' + sv.text, [], sv.ok ? 'hit' : 'miss', t.id, null, p.trig.fxd ? null : { trap: trapFxKind(p), p: p.id, t: t.id, hit: !sv.ok }); if (!p.trig.fxd) trapSet(tok(p.id), { fxd: true }); trapPopup(); };
A.trapAsk = () => { const p = trapCur(), t = p && tok(p.trig.by); if (!t) return; const i = +($('#trapSave') || {}).value; if (!(i >= 0)) return toast('Pick a saving throw first.'); trapSet(p, { save: i, dex: !!($('#trapDex') || {}).checked, sres: 'Asked ' + t.name + ' to roll a ' + BR.saveName(i) + ' save.', dmg: ($('#trapDmg') || {}).value }); const dex = !!($('#trapDex') || {}).checked; addLog({ k: 'sys', head: '🎲 ' + t.name + ', roll a ' + BR.saveName(i) + ' save' + (dex ? ', adding your DEX bonus' : '') + '! (on your sheet, under Saving throws)' }); trapPopup(); };
A.trapAtk = () => { const p = trapCur(), t = p && tok(p.trig.by); if (!t) return; const ab = parseInt((($('#trapAb') || {}).value || '1').replace('+', ''), 10) || 0, r = R.die(20), ac = t.ac || 11, hit = r === 20 || (r !== 1 && r + ab >= ac);
  const txt = (p.n || 'The trap') + ' (trap) attacks ' + t.name + ': d20 ' + r + ' ' + BR.sg(ab) + ' = ' + (r + ab) + ' vs AC ' + ac + (hit ? ' · hit!' : ' · miss');
  trapSet(p, { ab, ares: txt, ahit: hit, fxd: true, dmg: ($('#trapDmg') || {}).value }); logRoll(txt, [], hit ? 'miss' : 'hit', t.id, null, p.trig.fxd ? null : { trap: trapFxKind(p), p: p.id, t: t.id, hit }); trapPopup(); };
A.trapHurt = () => { const p = trapCur(), t0 = p && tok(p.trig.by); if (!t0) return; const ex = (($('#trapDmg') || {}).value || '').trim() || trapDefaults(p).dmg, r = BR.roll(ex); if (!(r.total > 0)) return toast('Type damage like 1d6 or 2d6+1.'); const t = clone(t0), lines = []; BR.damage(t, r.total, lines); saveTok(t0, t); logRoll(t.name + ' takes ' + r.total + ' damage from the ' + (p.n || 'trap').toLowerCase() + ' (' + r.text + ')', lines, 'miss', t.id, null, p.trig.fxd ? null : { trap: trapFxKind(p), p: p.id, t: t.id, hit: true }); trapSet(p, { fxd: true, dmg: ex, dres: t.name + ' takes ' + r.total + ' (' + r.text + '), now ' + t.hp + '/' + t.maxHp + ' HP.' }); trapPopup(); };
A.trapDone = () => { const p = trapCur(); if (!p) return; const spent = !!($('#trapSpent') || {}).checked; write('tokens/' + p.id, 'update', { trig: Object.assign({}, p.trig, { done: true }), spent }); trapPopup(); };
A.trapRearm = () => { const p = tok(UI.prop); if (!p) return; write('tokens/' + p.id, 'update', { spent: false, trig: null }); toast('The ' + (p.n || 'trap').toLowerCase() + ' is armed again.'); render(); };
/* ---------- pop-ups can be dragged from anywhere that isn't a button or field, shrunk to their title, and remember where you put them ---------- */
(() => {
  const key = el => 'tt.pop.' + (el.id || 'x'), MINI = {};
  const place = (el, x, y) => { const W = el.offsetWidth || 300; x = Math.max(4 - W + 80, Math.min(innerWidth - 80, x)); y = Math.max(4, Math.min(innerHeight - 40, y)); Object.assign(el.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto', transform: 'none' }); };
  setInterval(() => { document.querySelectorAll('.reactpop').forEach(el => {
    if (!el.dataset.posd) { el.dataset.posd = '1'; try { const v = JSON.parse(localStorage.getItem(key(el)) || 'null'); if (v) place(el, v[0], v[1]); } catch (e) { /* none */ } }
    el.classList.toggle('mini', !!MINI[el.id]);
    const h = el.querySelector('.rp-h'); if (h && !h.querySelector('.rp-min')) { const bt = document.createElement('button'); bt.className = 'rp-min'; bt.type = 'button'; bt.textContent = MINI[el.id] ? '▢' : '–'; bt.title = MINI[el.id] ? 'Open it again' : 'Shrink to the title bar'; bt.setAttribute('aria-label', bt.title); h.appendChild(bt); }
  }); }, 150);
  document.addEventListener('click', e => { const bt = e.target.closest && e.target.closest('.reactpop .rp-min'); if (!bt) return; e.stopPropagation(); e.preventDefault(); const el = bt.closest('.reactpop'); MINI[el.id] = !MINI[el.id]; el.classList.toggle('mini', MINI[el.id]); bt.remove(); }, true);
  let D = null;
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest && e.target.closest('.reactpop'); if (!el || e.button > 0) return;
    if (e.target.closest('button, input, select, textarea, a, label, option')) return;
    const b = el.getBoundingClientRect(); D = { el, dx: e.clientX - b.left, dy: e.clientY - b.top, x0: e.clientX, y0: e.clientY, moved: false };
    try { el.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } e.preventDefault();
  });
  document.addEventListener('pointermove', e => { if (!D) return; if (!D.moved && Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 4) return; if (!D.moved) { D.moved = true; D.el.classList.add('dragging'); } place(D.el, e.clientX - D.dx, e.clientY - D.dy); e.preventDefault(); });
  const end = () => { if (!D) return; if (D.moved) { const b = D.el.getBoundingClientRect(); try { localStorage.setItem(key(D.el), JSON.stringify([Math.round(b.left), Math.round(b.top)])); } catch (x) { /* private */ } } D.el.classList.remove('dragging'); D = null; };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();
/* ================= overland weather: rolled each day from the season and the land, drawn over the map ================= */
const OWX = { clear: 'Clear skies', rain: 'Rain', storm: 'Thunderstorm', snow: 'Snow', blizzard: 'Blizzard', wind: 'High winds', fog: 'Light fog' };
const OWX_TABLE = {
  spring: { clear: 40, rain: 28, fog: 14, wind: 12, storm: 6 },
  summer: { clear: 52, rain: 14, storm: 14, wind: 12, fog: 8 },
  autumn: { clear: 34, rain: 24, fog: 20, wind: 17, storm: 5 },
  winter: { clear: 34, snow: 32, fog: 12, wind: 12, blizzard: 10 }
};
const DIRS8 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// where the wind comes from, by weather (northern mid-latitudes): rain and snow ride in on east to south winds ahead of a front,
// thunderstorms come with the front from the west and south-west, and clear skies follow on west and north-west winds
// directions: 0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW
const OWX_DIRS = { rain: [0, 1, 3, 4, 3, 1, 0, 0], snow: [0, 2, 4, 3, 1, 0, 0, 0], storm: [0, 0, 0, 0, 2, 4, 3, 1], blizzard: [3, 3, 1, 0, 0, 0, 0, 2], clear: [2, 0, 0, 0, 0, 1, 3, 4], wind: [1, 0, 0, 0, 0, 2, 3, 3], fog: [0, 1, 2, 3, 2, 1, 0, 0] };
function owxDir(w, keep) {
  const T = OWX_DIRS[w] || [1, 1, 1, 1, 1, 1, 1, 1];
  if (keep != null && Math.random() < .7) { const c = [keep, (keep + 1) % 8, (keep + 7) % 8].filter(i => T[i] > 0); if (c.length) return Math.random() < .6 && T[keep] ? keep : c[Math.floor(Math.random() * c.length)]; } // the same weather keeps much the same wind
  let r = Math.random() * T.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 8; i++) { r -= T[i]; if (r <= 0) return i; } return 6;
}
function owxRoll(o, prev) {
  const sea = seasonOf(o), T = Object.assign({}, OWX_TABLE[sea]);
  if (o.climate === 'coast') { T.fog = (T.fog || 0) + 8; T.wind = (T.wind || 0) + 6; }
  if (o.climate === 'highlands') { T.wind = (T.wind || 0) + 10; if (sea === 'autumn') T.snow = 6; }
  if (o.climate === 'marsh') { T.fog = (T.fog || 0) + 15; T.rain = (T.rain || 0) + 5; }
  let w;
  if (prev && T[prev.w] && Math.random() < .45) w = prev.w; // weather tends to hang about
  else { let r = Math.random() * Object.values(T).reduce((a, b) => a + b, 0); for (const k of Object.keys(T)) { r -= T[k]; if (r <= 0) { w = k; break; } } w = w || 'clear'; }
  const d = owxDir(w, prev && prev.w === w ? prev.d : null);
  const str = w === 'storm' || w === 'blizzard' || w === 'wind' ? .7 + Math.random() * .3 : .3 + Math.random() * .5;
  return { w, d, str: Math.round(str * 100) / 100, day: o.day || 1 };
}
const owxNow = o => (o && o.wx) || null;
function owxText(x) { if (!x) return ''; const breezy = x.w !== 'fog' && x.w !== 'clear' ? (x.str > .7 ? ', strong wind from the ' : x.str > .45 ? ', wind from the ' : ', light breeze from the ') + DIRS8[x.d] : x.w === 'clear' && x.str > .6 ? ', breezy from the ' + DIRS8[x.d] : ''; return OWX[x.w] + breezy; }
function owxSet(x, quiet) { write('table/main', 'update', { over: { wx: x } }); if (!quiet) addLog({ k: 'sys', head: '🌦 Day ' + x.day + ' weather: ' + owxText(x) + '.' }); }
// a new day brings new weather; during the day it can turn
function owxNewDay(o, day) { if (!ST.owner || !o) return; owxSet(owxRoll(Object.assign({}, o, { day }), owxNow(o))); }
function owxMaybeTurn(o) { if (!ST.owner || !o) return; const x = owxNow(o); if (!x || x.day !== o.day) return owxNewDay(o, o.day); if (Math.random() < 1 / 8) { const n = owxRoll(o, null); if (n.w !== x.w) { addLog({ k: 'sys', head: '🌦 The weather turns: ' + owxText(n).toLowerCase() + '.' }); owxSet(n, true); } } }
A.owxRoll = () => { const o = OV(); if (o) owxSet(owxRoll(o, null)); };
// phones and tablets: lighter animation and smaller map pictures
function slowDev() { if (slowDev.v == null) { try { slowDev.v = matchMedia('(max-width:640px), (orientation:landscape) and (max-height:520px), (pointer:coarse)').matches; } catch (e) { slowDev.v = false; } } return slowDev.v; }
const WXL = { cv: null, parts: [], blobs: [], kind: '', last: 0, flash: 0, raf: 0 };
function wxLayer() {
  if (WXL.cv && WXL.cv.isConnected) return WXL.cv;
  const col = document.querySelector('.mapcol'); if (!col) return null;
  const c = document.createElement('canvas'); c.id = 'wxLayer'; c.className = 'wxlayer'; c.setAttribute('aria-hidden', 'true'); col.appendChild(c); WXL.cv = c; return c;
}
function wxSeed(kind, W, H) {
  WXL.kind = kind; WXL.parts = []; WXL.blobs = []; const area = W * H / 10000;
  const n = kind === 'rain' ? area * 9 : kind === 'storm' ? area * 15 : kind === 'snow' ? area * 5 : kind === 'blizzard' ? area * 12 : kind === 'wind' ? area * .9 : kind === 'clear' ? area * .15 : 0;
  for (let i = 0; i < Math.min(1400, n); i++) WXL.parts.push({ x: Math.random(), y: Math.random(), s: .6 + Math.random() * .8, p: Math.random() * 6.28, l: Math.random() });
  const nb = kind === 'fog' ? 9 : kind === 'blizzard' ? 6 : kind === 'rain' || kind === 'storm' ? 3 : 0;
  for (let i = 0; i < nb; i++) WXL.blobs.push({ x: Math.random(), y: Math.random(), r: .22 + Math.random() * .25, a: .5 + Math.random() * .5 });
}
function wxFrame(now) {
  WXL.raf = 0;
  if (WXL.slow == null) WXL.slow = slowDev();
  if (WXL.slow && WXL.prev && now - WXL.prev < 31) { if (!RM) WXL.raf = requestAnimationFrame(wxFrame); return; } WXL.prev = now;
  const o = modeOver() ? OV() : null, x = owxNow(o), cv = wxLayer();
  if (!cv) return;
  const sc = scroller(), on = !!(o && x && x.w && !UI.home && sc && (x.w !== 'clear' || x.str > .6) && (ST.table.wxFx !== false));
  cv.hidden = !on; if (!on) { WXL.kind = ''; return; }
  const W = sc.clientWidth, H = sc.clientHeight, dpr = WXL.slow ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
  Object.assign(cv.style, { left: sc.offsetLeft + 'px', top: sc.offsetTop + 'px', width: W + 'px', height: H + 'px' });
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); WXL.kind = ''; }
  if (WXL.kind !== x.w) wxSeed(x.w, W, H);
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const dt = RM ? 0 : Math.min(.05, WXL.last ? (now - WXL.last) / 1000 : 0); WXL.last = now;
  const ang = [-90, -45, 0, 45, 90, 135, 180, -135][x.d] * Math.PI / 180, wx = -Math.cos(ang), wy = -Math.sin(ang); // the wind blows FROM d, so things drift the other way
  const str = x.str || .5, k = x.w;
  // mood: a wash over the land
  const wash = { rain: 'rgba(40,55,80,.18)', storm: 'rgba(25,30,50,.34)', snow: 'rgba(225,232,245,.14)', blizzard: 'rgba(230,236,248,.32)', fog: 'rgba(205,212,218,.12)', wind: 'rgba(0,0,0,0)', clear: 'rgba(0,0,0,0)' }[k];
  g.fillStyle = wash; g.fillRect(0, 0, W, H);
  // soft drifting banks: fog, snow haze, rain curtains
  if (!WXL.slow) WXL.blobs.forEach(b => { b.x += wx * dt * .012 * (k === 'fog' ? .6 : 1.6); b.y += wy * dt * .006; if (b.x > 1.4) b.x = -.4; if (b.x < -.4) b.x = 1.4; if (b.y > 1.4) b.y = -.4; if (b.y < -.4) b.y = 1.4;
    const cx = b.x * W, cy = b.y * H, r = b.r * Math.max(W, H), col = k === 'fog' ? '220,226,230' : k === 'blizzard' ? '240,244,252' : '60,72,95', al = (k === 'fog' ? .38 : k === 'blizzard' ? .35 : .14) * b.a;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2); });
  if (k === 'rain' || k === 'storm') {
    const fall = k === 'storm' ? 900 : 650, side = wx * 260 * str, vy = fall + wy * 120 * str, len = k === 'storm' ? 22 : 16, nx = side / Math.hypot(side, vy), ny = vy / Math.hypot(side, vy);
    g.lineCap = 'round'; g.beginPath();
    WXL.parts.forEach(p => { p.x += side * p.s * dt / W; p.y += vy * p.s * dt / H; if (p.y > 1.05) { p.y -= 1.1; p.x = Math.random(); } if (p.x > 1.05) p.x -= 1.1; if (p.x < -.05) p.x += 1.1; const px = p.x * W, py = p.y * H; g.moveTo(px, py); g.lineTo(px - nx * len * p.s, py - ny * len * p.s); });
    // a thin dark edge under each streak keeps the rain visible over bright grassland as well as dark water
    if (!WXL.slow) { g.strokeStyle = 'rgba(20,35,60,.28)'; g.lineWidth = 2.6; g.stroke(); } g.strokeStyle = k === 'storm' ? 'rgba(225,235,252,.75)' : 'rgba(220,232,250,.68)'; g.lineWidth = WXL.slow ? 1.5 : 1.2; g.stroke();
    if (k === 'storm' && !RM) { if (Math.random() < dt / 6) { WXL.flash = 1; setTimeout(() => { if (modeOver()) SND.thunder(); }, 500 + Math.random() * 1800); } if (WXL.flash > 0) { g.fillStyle = 'rgba(235,240,255,' + (WXL.flash * .45) + ')'; g.fillRect(0, 0, W, H); WXL.flash = Math.max(0, WXL.flash - dt * 3); } }
  } else if (k === 'snow' || k === 'blizzard') {
    const fast = k === 'blizzard' ? 3.2 : 1, side = wx * (k === 'blizzard' ? 220 : 60) * str;
    g.fillStyle = 'rgba(252,253,255,.9)'; g.beginPath();
    WXL.parts.forEach(p => { p.p += dt * 1.6; p.x += (side * p.s + Math.sin(p.p) * 14) * dt / W; p.y += (38 * fast * p.s + wy * 30 * str) * dt / H; if (p.y > 1.03) { p.y -= 1.06; p.x = Math.random(); } if (p.x > 1.03) p.x -= 1.06; if (p.x < -.03) p.x += 1.06; const r = (k === 'blizzard' ? 1.3 : 1.7) * p.s; g.moveTo(p.x * W + r, p.y * H); g.arc(p.x * W, p.y * H, r, 0, 6.29); });
    g.fill();
  }
  // wind: curling streaks sweeping across, and a few leaves (snowless seasons)
  if (k === 'wind' || ((k === 'rain' || k === 'storm' || k === 'blizzard' || k === 'clear') && str > .6)) {
    const list = k === 'wind' || k === 'clear' ? WXL.parts : WXL.parts.slice(0, 26), sp = 300 + 260 * str;
    g.lineCap = 'round';
    // each gust lives a second or two, fading in and out as it sweeps along, then a new one starts somewhere else: a steady stream, never empty
    list.forEach((p, i) => { if (!p.w) { p.w = { x: Math.random(), y: Math.random(), life: 1.2 + Math.random() * 1.4 }; p.w.t = Math.random() * p.w.life; } const q = p.w; q.t += dt; q.x += wx * sp * dt / W * p.s; q.y += wy * sp * dt / H * p.s;
      if (q.t >= q.life || q.x > 1.2 || q.x < -.2 || q.y > 1.2 || q.y < -.2) { q.x = Math.random() * 1.1 - wx * .15; q.y = Math.random() * 1.1 - wy * .15; q.t = 0; q.life = 1.2 + Math.random() * 1.4; }
      const L = 60 * p.s, px = q.x * W, py = q.y * H, nx2 = -wy, ny2 = wx, wob = Math.sin(q.t * 4 + i) * 7;
      g.globalAlpha = Math.max(0, Math.sin(Math.min(1, q.t / q.life) * Math.PI)) * (k === 'wind' ? 1 : .7); g.beginPath(); g.moveTo(px - wx * L, py - wy * L); g.quadraticCurveTo(px - wx * L * .4 + nx2 * wob, py - wy * L * .4 + ny2 * wob, px, py);
      if (i % 3 === 0) { g.moveTo(px, py); g.arc(px + nx2 * 5, py + ny2 * 5, 5, Math.atan2(-ny2, -nx2), Math.atan2(-ny2, -nx2) + 4.2); }
      g.strokeStyle = 'rgba(30,40,35,.25)'; g.lineWidth = 3.6; g.stroke(); g.strokeStyle = 'rgba(250,248,232,.85)'; g.lineWidth = 1.8; g.stroke();
      if (i % 5 === 0 && seasonOf(OV()) !== 'winter') { g.fillStyle = ['#c9822e', '#a8b83a', '#d9a33a'][i % 3]; g.save(); g.translate(px + nx2 * 12, py + ny2 * 12); g.rotate(q.t * 3 + i); g.beginPath(); g.ellipse(0, 0, 4, 2, 0, 0, 6.29); g.fill(); g.restore(); } });
    g.globalAlpha = 1;
  }
  if (!RM) WXL.raf = requestAnimationFrame(wxFrame);
}
setInterval(() => { if (!WXL.raf && document.visibilityState === 'visible') WXL.raf = requestAnimationFrame(wxFrame); }, 500);
// Basic Fantasy wilderness encounter tables (GM section): 2d8, results for 2 to 16
const WENC = {"desert": ["Dragon, Desert", "Hellhound", "Giant, Fire", "Purple Worm", "Fly, Giant", "Scorpion, Giant", "Camel", "Spider, Giant Tarantula", "NPC Party: Merchant", "Hawk", "NPC Party: Bandit", "Ogre", "Griffon", "Gnoll", "Dragon, Mountain"], "grass": ["Dragon, Plains", "Troll", "Fly, Giant", "Scorpion, Giant", "NPC Party: Bandit", "Lion", "Boar, Wild", "NPC Party: Merchant", "Wolf", "Bee, Giant", "Gnoll", "Goblin", "Flicker Beast", "Wolf, Dire", "Giant, Hill"], "town": ["Dragon, Cloud", "Ghoul", "Bugbear", "Goblin", "Centaur", "NPC Party: Bandit", "NPC Party: Merchant", "NPC Party: Pilgrim", "NPC Party: Noble", "Dog", "Gargoyle*", "Gnoll", "Ogre", "Minotaur", "Vampire*"], "jungle": ["Dragon, Forest", "NPC Party: Bandit", "Goblin", "Hobgoblin", "Centipede, Giant", "Snake, Giant Python", "Elephant", "Antelope", "Jaguar", "Stirge", "Beetle, Giant Tiger", "Caecilia, Giant", "Shadow*", "NPC Party: Merchant", "Lycanthrope, Weretiger*"], "hills": ["Dragon, Ice", "Roc (1d6: 1-3 Large, 4-5 Huge, 6 Giant)", "Deceiver", "Lycanthrope, Werewolf*", "Mountain Lion", "Wolf", "Spider, Giant Crab", "Hawk", "Orc", "Bat, Giant", "Hawk, Giant", "Giant, Hill", "Chimera", "Wolf, Dire", "Dragon, Mountain"], "ocean": ["Dragon, Sea", "Hydra", "Whale, Sperm", "Crocodile, Giant", "Crab, Giant", "Whale, Killer", "Octopus, Giant", "Shark, Mako", "NPC Party: Merchant", "NPC Party: Buccaneer (Pirate)", "Shark, Bull", "Roc (1d8: 1-5 Huge, 6-8 Giant)", "Shark, Great White", "Mermaid", "Sea Serpent"], "river": ["Dragon, Swamp", "Fish, Giant Piranha", "Stirge", "Fish, Giant Bass", "NPC Party: Merchant", "Lizard Man", "Crocodile", "Frog, Giant", "Fish, Giant Catfish", "NPC Party: Buccaneer", "Troll", "Jaguar", "Nixie", "Water Termite, Giant", "Dragon, Forest"], "swamp": ["Dragon, Swamp", "Shadow*", "Troll", "Lizard, Giant Draco", "Centipede, Giant", "Leech, Giant", "Lizard Man", "Crocodile", "Stirge", "Orc", "Toad, Giant (see Frog, Giant)", "Lizard Man, Subterranean", "Blood Rose", "Hangman Tree", "Basilisk"], "woods": ["Dragon, Forest", "Alicorn (see Unicorn)", "Treant", "Orc", "Boar, Wild", "Bear, Black", "Hawk, Giant", "Antelope", "Wolf", "Ogre", "Bear, Grizzly", "Wolf, Dire", "Giant, Hill", "Owlbear", "Unicorn"]};
const WENC_N = { desert: 'Desert or Barren', grass: 'Grassland', town: 'Inhabited Territories', jungle: 'Jungle', hills: 'Mountains or Hills', ocean: 'Ocean', river: 'River or Riverside', swamp: 'Swamp', woods: 'Woods or Forest' };
// which table a hex uses: near a town or village counts as inhabited; a river hex is riverside; open water is ocean or lake shore
function wencTable(o, x, y) {
  const c = o.cells[y * o.w + x], near = [[x, y]].concat(hexNbrs(x, y, o.w, o.h)).some(([a, b]) => { const f = (o.feats || {})[hk(a, b)]; return f && /town|village|city|keep|castle|inn/i.test((f.k || '') + ' ' + (FEAT[f.k] || '')); });
  if (c === 'w') return waterKind(o, x, y) === 'Sea' ? 'ocean' : 'river';
  if (near) return 'town';
  if (riverAt(o, x, y) && Math.random() < .5) return 'river';
  return { p: 'grass', f: 'woods', h: 'hills', m: 'hills', s: 'swamp' }[c] || 'grass';
}
const WENC_ALIAS = { 'Hawk': 'Hawk (Normal)', 'Hawk, Giant': 'Hawk (Giant)', 'Boar, Wild': 'Boar', 'Wolf': 'Wolf, Normal', 'Flicker Beast': 'Blink Dog (Flicker Beast)', 'Dog': 'Dog (Normal)', 'Snake, Giant Python': 'Snake, Python', 'Elephant': 'Elephant (African)', 'Antelope': 'Antelope (Herd Animals)', 'Deceiver': 'Deceiver, Common', 'Bat, Giant': 'Giant Bat', 'Crocodile': 'Crocodile (Normal)', 'Crocodile, Giant': 'Crocodile (Giant)', 'Lizard Man': 'Lizard Man (Common)', 'Lizard Man, Subterranean': 'Lizard Man (Subterranean)', 'Frog, Giant': 'Frog, Giant (and Toad, Giant)', 'Toad, Giant': 'Frog, Giant (and Toad, Giant)', 'Basilisk': 'Basilisk (Common)' };
function wencMonster(name) {
  let n = name.replace(/\*/g, '').trim(); const see = (n.match(/\(see ([^)]+)\)/i) || [])[1];
  const roc = n.match(/^Roc \(1d(\d): (.*)\)$/); // the Roc's size is its own little roll
  if (roc) { const r = R.die(+roc[1]), parts = roc[2].split(',').map(x => x.trim().match(/^(\d)(?:-(\d))?\s+(\w+)/)).filter(Boolean), hit = parts.find(m => r >= +m[1] && r <= +(m[2] || m[1])), size = hit ? hit[3] : 'Large';
    return BFD.monsters.find(m => m.n === { Large: 'Roc (Normal)', Huge: 'Roc (Large)', Giant: 'Roc (Giant)' }[size]) || null; }
  n = n.replace(/\s*\(see [^)]+\)/i, '').trim();
  const find = k => k && (BFD.monsters.find(m => m.n === k) || BFD.monsters.find(m => m.n.startsWith(k + ' (')) || BFD.monsters.find(m => m.n.toLowerCase() === k.toLowerCase()));
  return find(WENC_ALIAS[n]) || find(n) || find(see) || null;
}
const wencCfg = () => Object.assign({ enc: true, lost: true }, (ST.table && ST.table.wenc) || {});
// one check: d6, a 1 means something turns up; the DM alone sees the result
/* ---- a wilderness encounter becomes a battle map: the land of the hex, the monsters placed, the party to come in from the south edge ---- */
function wencPopup() {
  let el = document.getElementById('wencPop'); const q = UI.wencQ;
  if (!q || q.shown || !ST.owner || !isDM()) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'wencPop'; el.className = 'reactpop advpop lostpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Wilderness encounter');
    const who = q.mi >= 0 ? q.count + ' × ' + q.name : q.name, land = (TER[q.ter] || TER.p).n;
    el.innerHTML = '<div class="rp-h">⚠ Wilderness encounter</div><p style="margin:6px 0"><b>' + esc(who) + '</b> in the ' + esc(land.toLowerCase()) + ' (' + esc(q.when) + ').</p>' +
      '<p class="small muted" style="margin:0 0 6px">' + (q.ps <= 2 ? 'The party is surprised: the monsters start close.' : q.ms <= 2 ? 'The monsters are surprised: they start farther off and unaware.' : 'Neither side is surprised.') + (q.mi < 0 ? ' This one has no monster card, so the map comes empty for you to fill in.' : '') + '</p>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px"><button class="btn pri" data-a="wencBuild">Build battle map</button>' + (q.mi >= 0 && q.ms > 2 ? '<button class="btn" data-a="wencBuild" data-v="ambush" title="The monsters start hidden, lying in wait">As an ambush</button>' : '') + '<button class="btn" data-a="wencLater">Not now</button></div>';
    document.body.appendChild(el); }
}
setInterval(() => { try { wencPopup(); } catch (e) { /* ignore */ } }, 600);
/* a plain-words line for a spell: who casts what on whom, and what it did to each */
function spellSnap(ids) { const o = {}; (ids || []).forEach(id => { const t = tok(id); if (t) o[id] = { hp: t.hp, dead: !!t.dead, conds: (t.conds || []).map(c => c.n).join('|') }; }); return o; }
function spellStory(c, name, ids, before, fizz) {
  const nm = t => t.id === c.id ? (c.kind === 'pc' ? 'themselves' : 'itself') : t.kind === 'pc' || t.hire ? t.name : 'the ' + t.name;
  if (fizz) return c.name + ' tries to cast ' + name + ', but the spell fizzles.';
  const T = (ids || []).map(id => tok(id)).filter(Boolean), joinL = L => L.length > 2 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L.join(' and ');
  // group same-named targets: "two bugbears"
  const groups = []; T.forEach(t => { const k = nm(t); const g = groups.find(x => x.k === k); if (g) g.n++; else groups.push({ k, n: 1, t }); });
  const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], plural = (k, n) => n === 1 ? k : (NUM[n] || n) + ' ' + k.replace(/^the /, '') + (/s$/.test(k) ? '' : 's');
  const on = joinL(groups.map(g => plural(g.k, g.n)));
  let s = c.name + ' casts ' + name + (on && !(T.length === 1 && T[0].id === c.id) ? ' on ' + on : '') + '.';
  const outs = [];
  T.forEach(t => { const b = before[t.id]; if (!b) return; const N = nm(t).replace(/^themselves$|^itself$/, c.name), d = (b.hp | 0) - (t.hp | 0); let o = null;
    if (t.dead && !b.dead) o = [d > 0 ? 'takes ' + d + ' and falls' : 'falls', d > 0 ? 'take ' + d + ' and fall' : 'fall'];
    else if (d > 0) o = ['takes ' + d + ' damage', 'take ' + d + ' damage each'];
    else if (d < 0) o = ['heals ' + (-d), 'heal ' + (-d) + ' each'];
    else { const nc = (t.conds || []).map(x => x.n).filter(x => !b.conds.split('|').includes(x)).map(x => x.toLowerCase()); if (nc.length) o = ['is ' + nc.join(' and '), 'are ' + nc.join(' and ')]; }
    if (!o) return; const g = outs.find(x => x.N === N && x.o[0] === o[0]); if (g) g.n++; else outs.push({ N, o, n: 1 }); });
  outs.forEach(x => { const subj = x.n === 1 ? x.N : (x.n === 2 ? 'Both ' : 'All ' + (NUM[x.n] || x.n) + ' ') + x.N.replace(/^the /, '') + (/s$/.test(x.N) ? '' : 's'); s += ' ' + subj.charAt(0).toUpperCase() + subj.slice(1) + ' ' + (x.n === 1 ? x.o[0] : x.o[1]) + '.'; });
  return s;
}
/* ---------- a plain-words line for each attack: who swings at whom, how they defend, what happened ---------- */
function attackStory(A0, T0, w, mode, r) {
  const n = (w.n || '').toLowerCase(), an = x => (/^[aeiou]/.test(x) ? 'an ' : 'a ') + x, the = t => t.kind === 'pc' || t.hire || /^[A-Z][a-z]+ /.test(t.name) && !BD.monsters.some(m => m.n === t.name) ? t.name : 'the ' + t.name;
  const A = A0.kind === 'pc' || A0.hire ? A0.name : 'The ' + A0.name, T = the(T0), nat = A0.kind !== 'pc' && !w.base && !A0.hire;
  let s;
  if (mode === 'missile') s = A + ' shoots ' + (/crossbow/.test(n) ? 'a bolt' : /sling/.test(n) ? 'a stone' : /bow/.test(n) ? 'an arrow' : an(n)) + ' at ' + T;
  else if (mode === 'throw') s = A + ' throws ' + an(n) + ' at ' + T;
  else if (w.unarmed || /^punch$/.test(n)) s = A + ' throws a punch at ' + T;
  else if (w.bound) s = A + ' swings a glowing bound weapon at ' + T;
  else if (nat) { const its = 'its ' + n.replace(/^d$|^attack$/, 'attack'), V = [
      [/^weapon$|blade|spear|maul|cane|whip|lance|dagger|staff|bludgeon|tool|sword|axe|club|mace|hammer/, 'swings ' + its + ' at'], [/bite|devour/, 'bites at'], [/claw|talon|slash|pincer/, 'claws at'],
      [/fist|punch|slam|bump|strike|bang|clash/, 'slams ' + its + ' at'], [/kick|hoof|stomp|trample/, 'kicks at'], [/gore|horn|tusk|butt|ram|charge/, 'gores at'], [/sting|spine|quill|thorn/, 'stabs ' + its + ' at'],
      [/tentacle|tendril|grasp|grab|grapple|constrict|hug|choke|strangle|crush|engulf/, 'grabs at'], [/beak|peck/, 'pecks at'], [/tail|wing|flipper/, 'lashes ' + its + ' at'], [/boulder/, 'hurls a boulder at'],
      [/ray|beam|spray|steam|lightning|fire|breath|heat|icy|darkness/, 'turns ' + its + ' on'], [/touch/, 'reaches for']].find(([re]) => re.test(n));
    s = V ? A + ' ' + V[1] + ' ' + T : A + ' attacks ' + T + ' with ' + its; }
  else s = A + ' swings ' + an(n) + ' at ' + T;
  const st = r.stance, Tn = T.charAt(0).toUpperCase() + T.slice(1);
  const ev = (r.lines || []).filter(l => /falls short|illusion/.test(l));
  if (ev.length) return s + '. ' + ev[0].replace(/^[^:]*: /, '');
  if (r.hit) { const crit = r.roll === 20 ? 'A perfect strike! ' : '';
    const def = st === 'dodge' ? ', who tries to dodge' : st === 'parry' ? ', who tries to parry' : st === 'block' ? ', who raises a shield' : '';
    return crit + s + def + '. It lands' + (r.dmg ? ' for ' + r.dmg + ' damage' + (T0.dead || r.tgt && r.tgt.dead ? ', and ' + T + ' falls' : r.tgt && r.tgt.hp <= 0 ? ', and ' + T + ' goes down' : '') : r.soaked ? ', but the ' + (st === 'block' ? 'shield' : st === 'parry' ? 'weapon' : 'armor') + ' takes it all' : '') + '.'; }
  const fum = r.roll === 1;
  const why = st === 'dodge' ? Tn + ' twists out of the way.' : st === 'parry' ? Tn + ' knocks it aside.' : st === 'block' ? Tn + ' catches it on a shield.' : T0.kind === 'pc' || !CLON ? 'It misses.' : Tn + ' fends it off.';
  return s + (fum ? ', but it goes badly wrong. ' : '. ') + (fum ? 'A fumble!' : why);
}
/* ---------- the action menu: opened from your glowing token in the turn carousel, or your portrait ---------- */
function actWho() { const t = tok(UI.actFor); if (!t || !isB(t) || t.dead || t.off || !canCtl(t) || modeOver()) return null; const c = cb() || {}; if (c.on && curId() !== t.id) return null; return t; }
function amPos() { if (UI.amPos) return UI.amPos; try { const v = JSON.parse(localStorage.getItem('ttg-ampos') || 'null'); if (v && isFinite(v.x)) UI.amPos = v; } catch (e) { /* fine */ } return UI.amPos || null; }
// drag the action menu by its top line
document.addEventListener('pointerdown', e => { const h = e.target.closest && e.target.closest('#actMenu .am-h'); if (!h || e.target.closest('button') || !wideLayout()) return; const el = document.getElementById('actMenu'); e.preventDefault();
  const x0 = e.clientX - el.offsetLeft, y0 = e.clientY - el.offsetTop; el.classList.add('drag');
  const host = el.parentNode, mv = ev => { el.style.left = Math.max(0, Math.min(host.clientWidth - el.offsetWidth, ev.clientX - x0)) + 'px'; el.style.top = Math.max(0, Math.min(host.clientHeight - el.offsetHeight, ev.clientY - y0)) + 'px'; };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); el.classList.remove('drag'); UI.amPos = { x: el.offsetLeft, y: el.offsetTop }; try { localStorage.setItem('ttg-ampos', JSON.stringify(UI.amPos)); } catch (x) { /* fine */ } };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); }, true);
function renderActMenu() {
  const host = document.querySelector('.mapcol'); let el = document.getElementById('actMenu'); const a = actWho();
  if (!a || (UI.mode && UI.mode !== 'route')) { if (el) el.remove(); if (!a) UI.actFor = UI.actFor && tok(UI.actFor) && !(cb() || {}).on ? UI.actFor : (a ? UI.actFor : null); return; }
  if (!el) { el = document.createElement('section'); el.id = 'actMenu'; el.className = 'actmenu'; el.setAttribute('aria-label', 'Actions'); host.appendChild(el); }
  const c = cb() || {}, fight = !!c.on, e0 = econ(a), ts = e0.ts, can = (!fight || ts.act > 0) && !BR.down(a), cls = CLON && a.cls === 'classless';
  const B = (act, lab, sub, attrs, dis, extra) => '<button class="am-b' + (extra || '') + '" data-a="' + act + '" ' + (attrs || '') + (dis ? ' disabled' : '') + '><span>' + esc(lab) + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</button>';
  const id = 'data-id="' + esc(a.id) + '"';
  let h = '<div class="am-h" title="Drag here to move this out of the way"><span class="am-grip" aria-hidden="true">⠿</span><b>' + esc(a.name.replace(/^Practice · /, '')) + (fight ? ' · your turn' : '') + '</b><span class="am-e">' + (fight ? (ts.act > 0 ? 'Action ✓' : 'Action used') + ' · Move ' + e0.moveLeft + ' ft' : 'Exploring') + '</span>' +
    (fight ? '<button class="btn sm pri" data-a="endTurn">End turn</button>' : '') + '<button class="ibtn" data-a="actClose" aria-label="Close the action menu" title="Close (or tap the token again)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="am-g">';
  // attacks
  if (fight) { let g = '<div class="am-c"><div class="am-t">Attack</div>';
    BR.weapons(a).forEach((w, i) => { g += B('qbAtk', w.n + (w.bow ? ' · shoot' : ''), esc(cls ? String(CL.base(w.dmg) + (w.unarmed ? 0 : 0)) + ' dmg' : w.dmg), id + ' data-i="' + i + '"', !can); if (w.thrown && !w.bow) g += B('bAtk', w.n + ' · throw', esc(cls ? CL.base(w.dmg) + ' dmg' : w.dmg), id + ' data-i="' + i + '" data-v="throw"', !can); });
    if (a.kind === 'pc' && (a.items || []).some(i => /^(main|off|ranged)2$/.test(i.slot || '') || (i.slot && a.wset === 2))) g += B('wsetSwap', '⇄ Weapon set ' + ((a.wset | 0) === 2 ? 1 : 2), '', id, false, ' am-x');
    g += '<div class="am-m" role="group" aria-label="How">' + [['normal', 'Normal'], ['behind', 'Behind +2'], ['charge', 'Charge']].concat(a.kind === 'pc' && BR.CLASSES[a.cls] && BR.CLASSES[a.cls].thief ? [['sneak', 'Sneak']] : []).map(([k, n]) => '<button data-a="bMode" data-v="' + k + '" aria-pressed="' + ((UI.bmode || 'normal') === k) + '">' + n + '</button>').join('') + '</div></div>';
    h += g; }
  // spells by level
  const prep = ((a.spells && a.spells.prep) || []).map((p, pi) => ({ p, pi })).filter(x => cls || !x.p.used);
  if (prep.length) { const lv = {}; prep.forEach(x => { const l = CL.levelOf(x.p.n); (lv[l] = lv[l] || []).push(x); });
    let g = '<div class="am-c"><div class="am-t">Spells</div>';
    Object.keys(lv).sort((x, y) => x - y).forEach(l => { g += '<div class="am-s">Level ' + l + '</div>'; lv[l].forEach(({ p, pi }) => { let sub = '';
      if (cls) { const k = CL.schoolOf(p.n), r = CL.rank(a, k), easy = r && r >= 2 * l; sub = easy ? '<i class="ok">always works</i>' : 'needs ' + (10 + 2 * l) + '+ · ' + l + ' Mental'; }
      g += B('bCast', p.n, sub, id + ' data-v="' + pi + '"', !can || (cls && ((a.cl || {}).mental | 0) < +l)); }); });
    h += g + '</div>'; }
  // ready items, moving, defending and the rest
  let g = '<div class="am-c"><div class="am-t">Quick items</div>'; const rd = BR.quickOf(a).filter(i => !['weapon', 'ranged', 'ammo', 'pouch', 'shield', 'armor'].includes(BR.slotKind(i)));
  if (rd.length) rd.forEach(i => { if (i) g += B('readyUse', i.n + ((i.qty | 0) > 1 ? ' ×' + i.qty : ''), fight ? 'action' : '', id + ' data-i="' + esc(i.id) + '"', fight && !can); }); else g += '<div class="am-empty" title="Hang things on your belt hooks, keep them in your pockets, or put them in a pouch on your belt or pack (right-click your portrait)">Nothing quick to hand</div>';
  g += '<div class="am-t" style="margin-top:6px">' + (fight ? 'Move · defend · more' : 'Explore') + '</div><div class="am-m">';
  if (fight) { g += '<button data-a="qbRun" ' + id + (can ? '' : ' disabled') + '>' + (ts.ran ? 'Running' : 'Run ×2') + '</button>';
    if (cls) { const gg = CL.gear(a); g += [['dodge', 'Dodge'], ['parry', 'Parry'], ['block', 'Block']].filter(([k]) => k !== 'block' || gg.sh).filter(([k]) => k !== 'parry' || gg.wp).map(([k, n]) => '<button data-a="clDef" data-v="' + k + '" ' + id + ' aria-pressed="' + (((a.cl || {}).def || 'auto') === k) + '">' + n + '</button>').join(''); }
    if (a.cls === 'cleric') g += '<button data-a="bTurn" ' + id + (can ? '' : ' disabled') + '>Turn undead</button>'; }
  else g += '<button data-a="bSearch" data-v="doors" ' + id + '>Search</button><button data-a="bSearch" data-v="traps" ' + id + '>Traps</button><button data-a="bListen" ' + id + '>Listen</button>';
  g += '<button data-a="actAll" ' + id + ' title="Every option, including saves and morale">All options…</button></div></div>';
  h += g + '</div>';
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  if (!wideLayout()) { el.style.left = el.style.top = ''; return; }
  const pos = amPos(), mw = host.clientWidth, mh = host.clientHeight;
  if (pos) { el.style.left = Math.max(0, Math.min(mw - Math.min(el.offsetWidth, mw), pos.x)) + 'px'; el.style.top = Math.max(0, Math.min(mh - Math.min(el.offsetHeight, mh), pos.y)) + 'px'; }
  else { const ib = document.getElementById('initBar'), hint = document.getElementById('hint'); el.style.left = '12px'; el.style.top = ((ib ? ib.offsetTop + ib.offsetHeight : hint && !hint.hidden ? hint.offsetTop + hint.offsetHeight : 0) + 8) + 'px'; }
}
/* ---- pick a target, then confirm ---- */
function atkPopup() {
  let el = document.getElementById('atkPop'); const q = UI.atkQ, a = q && tok(q.a), t = q && tok(q.t);
  if (el) el.remove(); if (!q || !a || !t) { UI.atkQ = null; return; }
  const n = (q.w.n || 'weapon').toLowerCase(), how = q.w.bmode === 'throw' ? 'Throw ' + (/^[aeiou]/.test(n) ? 'an ' : 'a ') + n + ' at ' : q.w.bmode === 'missile' ? 'Shoot at ' : 'Attack ';
  el = document.createElement('div'); el.id = 'atkPop'; el.className = 'reactpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Confirm attack');
  el.innerHTML = '<p style="margin:2px 0 8px">' + esc(how) + '<b>' + esc(t.kind === 'pc' ? t.name : 'the ' + shownName(t)) + '</b>' + (q.w.bmode === 'throw' || q.w.bmode === 'missile' ? '' : ' with ' + esc(q.w.unarmed ? 'a punch' : (/^[aeiou]/.test(n) ? 'an ' : 'a ') + n)) + '?</p><div class="row" style="gap:6px"><button class="btn pri" data-a="atkGo">✓ ' + (q.w.bmode === 'throw' ? 'Throw' : q.w.bmode === 'missile' ? 'Shoot' : 'Attack') + '</button><button class="btn" data-a="atkNo">✕ Cancel</button></div>';
  document.body.appendChild(el); }
A.atkNo = () => { UI.atkQ = null; atkPopup(); render(); };
A.atkGo = () => { const q = UI.atkQ; UI.atkQ = null; atkPopup(); if (!q) return; UI.actFor = null; doAttack(q.a, q.w, q.t); render(); };
/* ---- a shot past long range: ask first ---- */
function farPopup() {
  let el = document.getElementById('farPop'); const q = UI.farQ, a = q && tok(q.a), t = q && tok(q.t);
  if (el) el.remove(); if (!q || !a || !t) { UI.farQ = null; return; }
  const throwIt = q.w.bmode === 'throw' || (!q.w.bow && q.w.thrown), cls = CLON && a.cls === 'classless';
  el = document.createElement('div'); el.id = 'farPop'; el.className = 'reactpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Out of range');
  el.innerHTML = '<div class="rp-h">Out of range</div><p style="margin:6px 0">' + esc(t.name) + ' is <b>' + q.d + ' ft</b> away, and ' + esc(a.name) + '\'s ' + esc(q.w.n.toLowerCase()) + ' only reaches <b>' + q.long + ' ft</b>.</p><p class="small" style="margin:0 0 8px">' + (throwIt ? 'Throw' : 'Shoot') + ' anyway? ' + (q.d > 2 * q.long ? 'That\'s more than twice its range: it <b>will fall short</b>, but ' + esc(a.name) + ' can still try (it uses the attack' + (throwIt ? ' and the ' + esc(q.w.n.toLowerCase()) : '') + ').' : 'It\'s a long shot: roll twice and keep the lower die, at ' + (cls ? '−8' : '−5') + '. A natural 20 still hits.') + '</p><div class="row" style="gap:6px"><button class="btn pri" data-a="farGo">' + (throwIt ? 'Throw' : 'Shoot') + ' anyway</button><button class="btn" data-a="farNo">Cancel</button></div>';
  document.body.appendChild(el); }
A.farNo = () => { UI.farQ = null; farPopup(); UI.mode = null; render(); };
A.farGo = () => { const q = UI.farQ; UI.farQ = null; farPopup(); if (!q) return; doAttackB(q.a, Object.assign(q.w, { farOk: true }), q.t); };
/* ---- house rules: a narrow hit lets the attacker push the target back 5 ft ---- */
function pushSpot(a, t) { if (!a || !t) return null; const dx = Math.sign(t.x - a.x), dy = Math.sign(t.y - a.y); if (!dx && !dy) return null;
  const occ = R.occ(toks().filter(o => o.id !== t.id && !o.dead)), m = ST.table.map, x = t.x + dx, y = t.y + dy;
  if (R.fitAt(m, occ, t, x, y, true) !== 'full') return null; if (m.segs && R.segHit && R.segHit(m, t.x + .5, t.y + .5, x + .5, y + .5)) return null; return { x, y }; }
function pushPopup() {
  let el = document.getElementById('pushPop'); const q = UI.pushQ, a = q && tok(q.a), t = q && tok(q.t);
  if (!q || !a || !t || t.dead || !inCombat()) { if (el) el.remove(); if (q && (!a || !t || !inCombat())) UI.pushQ = null; return; }
  if (el && el.dataset.k === q.a + q.t) return; if (el) el.remove();
  el = document.createElement('div'); el.id = 'pushPop'; el.dataset.k = q.a + q.t; el.className = 'reactpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Push');
  el.innerHTML = '<div class="rp-h">Narrow hit</div><p style="margin:6px 0">Push <b>' + esc(t.name) + '</b> back 5 ft?</p><div class="row" style="gap:6px"><button class="btn pri" data-a="pushGo">Push</button><button class="btn" data-a="pushNo">Leave them</button></div>';
  document.body.appendChild(el); }
setInterval(() => { try { pushPopup(); } catch (e) { /* ignore */ } }, 500);
A.pushNo = () => { UI.pushQ = null; pushPopup(); };
A.pushGo = () => { const q = UI.pushQ; UI.pushQ = null; pushPopup(); if (!q) return; const a = tok(q.a), t = tok(q.t), sp = pushSpot(a, t); if (!sp) return toast('There\'s no room to push them.');
  moveTok(t, sp.x, sp.y, true); addLog({ k: 'sys', head: a.name + ' pushes ' + t.name + ' back 5 ft.' }); render(); };
A.wencLater = () => { if (UI.wencQ) UI.wencQ.shown = true; wencPopup(); render(); };
A.wencBuild = d => { const q = UI.wencQ; if (!q || !ST.owner) return; q.shown = true; buildWildMap(q, d && d.v === 'ambush'); };
function buildWildMap(q, ambush) {
  const W = 24, H = 18, cells = '.'.repeat(W * H).split(''), occ = new Set(), propsOut = [], toPlace = [], ter = q.ter;
  const theme = ter === 's' || q.climate === 'marsh' && ter !== 'm' && ter !== 'h' && R.die(2) === 1 ? 'swamp' : ter === 'm' && R.die(2) === 1 ? 'snow' : 'grass';
  const free = (x, y, w, h) => { for (let j = 0; j < (h || 1); j++) for (let i = 0; i < (w || 1); i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H || occ.has(X + ',' + Y) || cells[Y * W + X] !== '.' && cells[Y * W + X] !== ':') return false; } return true; };
  const keepClear = (x, y) => y >= H - 3 && Math.abs(x - W / 2) < 5; // where the party comes in
  const take = (x, y, w, h) => { for (let j = 0; j < (h || 1); j++) for (let i = 0; i < (w || 1); i++) occ.add((x + i) + ',' + (y + j)); };
  const scatter = (key, n) => { const d = PL[key]; if (!d) return; for (let k = 0, tries = 0; k < n && tries < n * 30; tries++) { const x = R.die(W) - 1, y = R.die(H - 1) - 1; if (keepClear(x, y) || !free(x, y, d.w, d.h)) continue; const def = libDef(key); propsOut.push(makeProp(def, x, y)); take(x, y, def.w, def.h); k++; } };
  const blob = (ch, n, size) => { for (let k = 0; k < n; k++) { let x = R.die(W) - 1, y = R.die(H - 4) - 1; for (let s2 = 0; s2 < size; s2++) { if (x >= 0 && y >= 0 && x < W && y < H && !keepClear(x, y)) cells[y * W + x] = ch; x += R.die(3) - 2; y += R.die(3) - 2; } } };
  if (ter === 'f') { scatter('tree', 9); scatter('pine', 6); scatter('bush', 8); scatter('log', 3); scatter('stump', 3); }
  else if (ter === 'h') { blob(':', 4, 14); scatter('boulder', 8); scatter('rocks', 8); scatter('bush', 5); scatter('tree', 2); }
  else if (ter === 'm') { blob('#', 4, 10); blob(':', 5, 14); scatter('boulder', 10); scatter('rocks', 10); scatter('pine', 3); }
  else if (ter === 's' || theme === 'swamp') { blob('~', 6, 16); blob('m', 5, 12); scatter('deadTree', 5); scatter('tallGrass', 10); scatter('log', 2); scatter('stump', 3); }
  else if (ter === 'w') { for (let y = 0; y < 5 + R.die(3); y++) for (let x = 0; x < W; x++) cells[y * W + x] = '~'; blob('~', 3, 8); scatter('rocks', 5); scatter('tallGrass', 8); scatter('bush', 4); }
  else { blob('g', 3, 10); scatter('tallGrass', 10); scatter('bush', 6); scatter('rocks', 4); scatter('tree', 2); scatter('flowers', 4); }
  // where everyone starts: the party along the south edge, the monsters a distance off depending on surprise
  const dist = q.ps <= 2 ? 4 + R.die(2) : q.ms <= 2 ? 11 + R.die(3) : 7 + R.die(4), gx = Math.max(3, Math.min(W - 4, Math.floor(W / 2) + R.die(9) - 5)), gy = Math.max(1, H - 2 - dist);
  if (q.mi >= 0) {
    const spots = []; for (let r = 0; r < 4 && spots.length < q.count; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = gx + i, y = gy + j; if (Math.max(Math.abs(i), Math.abs(j)) !== r || !free(x, y) || cells[y * W + x] === '~' && !/water|fish|frog|croc|turtle|eel|leech/i.test(q.name)) continue; spots.push([x, y]); }
    spots.slice(0, q.count).forEach(([x, y]) => { const t = mkMon(q.mi, { rollHp: true }); t.x = x; t.y = y; t.side = 'enemy'; t.hidden = !!ambush; toPlace.push(t); take(x, y); });
  }
  // clear the old battle map and put this one down
  shapes().forEach(h => write('tokens/' + h.id, 'delete'));
  toks().filter(t => t.kind !== 'pc').forEach(t => write('tokens/' + t.id, 'delete')); props().forEach(p => write('tokens/' + p.id, 'delete'));
  if (inCombat()) write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1 } });
  seenLocal = null; { const oi = mapImg(); setTimeout(() => releaseImg(oi), 50); }
  const land = (TER[ter] || TER.p).n;
  write('table/main', 'update', { map: { w: W, h: H, cells: cells.join(''), ceil: null, theme, name: 'Encounter: ' + land, rooms: [], img: null, segs: null, dopen: null, lights: null }, fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1 } });
  staticKey = ''; UI.cs = 0; UI.zoomed = false;
  toPlace.forEach((t, i) => nickname(t, toPlace.slice(0, i))); toPlace.forEach(t => { t.id = R.uid(); putTok(t); });
  propsOut.forEach(p => { p.id = R.uid(); putTok(p); });
  // party tokens that are already on the board move to the south edge; others can be placed from the DM tab
  const pcs = toks().filter(t => t.kind === 'pc'); pcs.forEach((t0, i) => { const t = clone(t0); t.x = Math.floor(W / 2) - Math.floor(pcs.length / 2) + i; t.y = H - 1; t.alt = 0; saveTok(t0, t); });
  if (modeOver()) A.mode({ v: 'battle' });
  addLog({ k: 'sys', head: 'Battle map: ' + land.toLowerCase() + (q.mi >= 0 ? '.' : ', ready for the DM to fill.') });
  addLog({ k: 'roll', dm: true, head: 'Encounter set up (only you see this)', lines: [(q.mi >= 0 ? toPlace.length + ' × ' + q.name + (ambush ? ', hidden and lying in wait' : '') : q.name) + ', about ' + (dist * 5) + ' ft from the south edge.', 'Add the party along the south edge (bottom of the map), then roll initiative.'], cls: '' });
  UI.wencQ = null; try { localStorage.removeItem('tt.wencQ'); } catch (e) { /* fine */ }
  render(); toast('Encounter map ready. Add the party at the bottom edge, then roll initiative.');
}
function wencCheck(o, when, x, y) {
  const r = R.die(6); if (r !== 1) { addLog({ k: 'sys', dm: true, head: '🎲 Wilderness check (' + when + '): d6 = ' + r + ', nothing.' }); return; }
  const tb = wencTable(o, x, y), d1 = R.die(8), d2 = R.die(8), name = WENC[tb][d1 + d2 - 2], m = wencMonster(name);
  const app = m && m.app ? (m.app.match(/Wild\s+([0-9d+]+)/i) || m.app.match(/^([0-9d+]+)/) || [])[1] : null, cnt = app ? BR.roll(app) : null;
  const ps = R.die(6), ms = R.die(6), lines = [
    'Table: ' + WENC_N[tb] + ' · 2d8 = ' + d1 + ' + ' + d2 + ' = ' + (d1 + d2),
    'Encounter: ' + name + (cnt ? ' · number appearing ' + cnt.total + ' (' + app + ' in the wild)' : name.startsWith('NPC Party') ? ' · build the party as the book describes' : ''),
    'Surprise: party d6 = ' + ps + (ps <= 2 ? ' (surprised)' : '') + ' · ' + (name.startsWith('NPC') ? 'they' : 'monsters') + ' d6 = ' + ms + (ms <= 2 ? ' (surprised)' : ''),
    ms > 2 ? 'Not surprised, so they may have had time to set an ambush (your choice).' : 'They didn\'t see the party coming.'];
  addLog({ k: 'roll', dm: true, head: '⚠ Wilderness encounter! (' + when + ')', lines, cls: 'miss' });
  if (ST.owner) { UI.wencQ = { name, mi: m ? BD.monsters.indexOf(m) : -1, count: cnt ? Math.max(1, cnt.total) : 1, ter: o.cells[y * o.w + x] || 'p', climate: o.climate, ps, ms, when, at: Date.now() }; try { localStorage.setItem('tt.wencQ', JSON.stringify(UI.wencQ)); } catch (e) { /* fine */ } }
}
// every four hours of travel by day, and three watches by night, as the book suggests
function wencTravel(o, hBefore, hAfter, x, y) {
  if (!ST.owner || !sysB() || !wencCfg().enc) return; const rise = SEASONS[seasonOf(o)].rise; // hBefore and hAfter count hours since the day's march began
  for (let k = Math.floor(hBefore / 4) + 1; k <= Math.floor(hAfter / 4); k++) wencCheck(o, fmtHr(rise + k * 4), x, y);
}
function wencNight(o) { if (!ST.owner || !sysB() || !wencCfg().enc) return; ['first watch', 'middle watch', 'last watch'].forEach(w => wencCheck(o, w, o.party.x, o.party.y)); }
// striking out into trackless land: a secret save for the party's leader, adjusted by Wisdom
function wencLost(o, x, y, cost) {
  if (!ST.owner || !sysB() || !wencCfg().lost) return;
  const c = o.cells[y * o.w + x]; if (!['f', 's', 'h', 'm'].includes(c) || roadSetOf(o).has(hk(x, y)) || riverAt(o, x, y)) return; // roads, rivers, open plains and boats keep you on track
  if (o.lostDay === o.day) return; write('table/main', 'update', { over: { lostDay: o.day } }); // once a day, when they first strike out into trackless country
  const lead = allToks().filter(t => t.kind === 'pc' && isB(t) && !t.dead).sort((a, b) => ((b.abil || {}).wis | 0) - ((a.abil || {}).wis | 0))[0]; if (!lead) return;
  const wm = lead.abil ? BR.mod(lead.abil.wis | 0) : 0, sv = BR.house.saves3 ? BR.save(lead, 12, 0) : BR.save(lead, 0, wm);
  if (sv.ok) return;
  addLog({ k: 'roll', dm: true, head: '🧭 The party is lost! (' + lead.name + ' leading)', lines: [lead.name + ' · ' + sv.text + (BR.house.saves3 ? '' : ' (WIS ' + BR.sg(wm) + ' added)')], cls: 'miss' });
  write('table/main', 'update', { over: { lostQ: { x, y, cost: cost || 1, who: lead.name, roll: sv.text, land: landName(o, x, y).toLowerCase(), day: o.day, t: Date.now() } } });
}
// the DM's pop-up when the party gets lost: they still arrive, but wander for hours first
const LOST_LINES = [
  'The trail you were following splits, and splits again. Twice you pass the same lightning-struck oak before you finally find your way.',
  'Every ridge looks like the last one. It is hours before the land starts to make sense again.',
  'A stream you followed turns out to be the wrong one. By the time you double back and find your bearings, the sun has moved a long way across the sky.',
  'Thick undergrowth forces you off your line, and you spend a long, frustrating stretch circling back to where you meant to go.',
  'Low cloud hides the sun, and with it your sense of direction. You blunder about for hours before a familiar shape on the horizon sets you right.'
];
function lostPopup() {
  let el = document.getElementById('lostPop'); const o = OV(), q = o && o.lostQ;
  if (!q || !ST.owner || !isDM() || !modeOver()) { if (el) el.remove(); return; }
  const hrs = Math.round(q.cost * 8 / legsPerDay(o) * 10) / 10;
  if (!el) { el = document.createElement('div'); el.id = 'lostPop'; el.className = 'reactpop advpop lostpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'The party is lost');
    el.innerHTML = '<div class="rp-h">The party is lost</div><p style="margin:6px 0"><b>' + esc(q.who) + '</b> led them into the ' + esc(q.land) + ' and failed the save: <span class="muted">' + esc(q.roll) + '</span>.</p>' +
      '<p class="small muted" style="margin:0 0 6px">They reach the hex they chose, but wander for about ' + hrs + ' more hour' + (hrs === 1 ? '' : 's') + ' first (another leg of travel). Wilderness checks are rolled for the extra time.</p>' +
      '<label class="small" style="display:block">What the players hear (change it if you like)<textarea id="lostText" rows="3" style="width:100%;margin-top:4px">' + esc(LOST_LINES[Math.floor(Math.random() * LOST_LINES.length)]) + '</textarea></label>' +
      '<div class="row" style="margin-top:6px"><button class="btn pri" data-a="lostTime">They lose time</button><button class="btn" data-a="lostIgnore">Ignore</button></div>';
    document.body.appendChild(el); }
}
setInterval(() => { try { lostPopup(); } catch (e) { /* ignore */ } }, 500);
A.lostTime = () => { const o = OV(), q = o && o.lostQ; if (!q) return; const per = legsPerDay(o), before = (o.used || 0) * 8 / per, used = (o.used || 0) + q.cost, after = used * 8 / per;
  write('table/main', 'update', { over: { used, lostQ: null } });
  addLog({ k: 'sys', head: '🧭 ' + ((($('#lostText') || {}).value || '').trim() || LOST_LINES[0]) });
  addLog({ k: 'sys', dm: true, head: 'Lost: about ' + Math.round((after - before) * 10) / 10 + ' extra hours on the road.' });
  wencTravel(o, before, after, q.x, q.y); lostPopup(); render(); };
A.lostIgnore = () => { write('table/main', 'update', { over: { lostQ: null } }); lostPopup(); };
A.wencSet = d => { write('table/main', 'update', { wenc: { [d.k]: !wencCfg()[d.k] } }); render(); };
A.wencNow = () => { const o = OV(); if (o) wencCheck(o, 'rolled by the DM', o.party.x, o.party.y); };
/* ================= first-person view: step-by-step, through a character's eyes (like the old grid crawlers) ================= */
const FP = { key: '', bump: 0, el: null, pitch: 0 }; // pitch: -1 (looking down) to 1 (looking up)
const FP_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W
const FP_NAMES = ['North', 'East', 'South', 'West'];
const FP_FLOOR = { '.': [112, 108, 100], w: [128, 92, 58], c: [118, 116, 110], d: [118, 94, 66], g: [86, 126, 62], a: [196, 172, 120], n: [226, 230, 238], m: [92, 74, 52], f: [132, 126, 116], t: [150, 150, 150], r: [150, 44, 48], x: [52, 96, 150] };
// whose eyes: the chosen token, else the selected one, else the first character this viewer controls
function fpWho() {
  const ok = t => t && !t.off && !t.dead && (t.kind === 'pc' || t.side === 'party') && (isDM() || canCtl(t));
  let t = tok(UI.fpId); if (ok(t)) return t; t = tok(UI.sel); if (ok(t)) { UI.fpId = t.id; return t; }
  t = toks().find(ok); if (t) UI.fpId = t.id; return t || null;
}
const fpMine = () => toks().filter(t => !t.dead && (t.kind === 'pc' || t.side === 'party') && (isDM() || canCtl(t)));
document.addEventListener('click', e => { const cv = e.target && e.target.id === 'fpCv' ? e.target : null; if (!cv || !FP.hits || Date.now() - (FP.noTap || 0) < 300) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const hit = FP.hits.slice().reverse().find(h => x >= h.x0 && x <= h.x0 + h.w && y >= h.y0 && y <= h.y0 + h.h); if (hit) { const t = tok(hit.id); if (t) lookPop(t); } });
(() => { let d0 = null;
  document.addEventListener('pointerdown', e => { if (e.target && e.target.id === 'fpCv') d0 = { y: e.clientY, p: FP.pitch, moved: false }; });
  document.addEventListener('pointermove', e => { if (!d0) return; const cv = document.getElementById('fpCv'); if (!cv) { d0 = null; return; } const dy = e.clientY - d0.y; if (Math.abs(dy) < 8 && !d0.moved) return; d0.moved = true;
    const np = Math.max(-1, Math.min(1, d0.p + dy / (cv.clientHeight * .45))); if (Math.abs(np) < .06) FP.pitch = 0; else FP.pitch = np; FP.key = ''; });
  document.addEventListener('pointerup', () => { if (d0 && d0.moved) FP.noTap = Date.now(); d0 = null; });
})();
function fpEnsure() {
  let el = document.getElementById('fpWrap'); const col = document.querySelector('.mapcol'); if (!col) return null;
  if (!el) {
    el = document.createElement('div'); el.id = 'fpWrap'; el.className = 'fpwrap';
    el.innerHTML = '<canvas id="fpCv"></canvas><div class="fp-ports" id="fpPorts"></div><div class="fp-face" id="fpFace"></div><button class="btn sm fp-x" data-a="fpToggle" title="Back to the map (M)">🗺 Map</button>' +
      '<div class="fp-pad" role="group" aria-label="Move"><button data-a="fpGo" data-v="tl" title="Turn left (A or ←)">⟲</button><button data-a="fpGo" data-v="f" title="Step forward (W or ↑)">▲</button><button data-a="fpGo" data-v="tr" title="Turn right (D or →)">⟳</button>' +
      '<button data-a="fpGo" data-v="sl" title="Step left (Q)">◀</button><button data-a="fpGo" data-v="b" title="Step back (S or ↓)">▼</button><button data-a="fpGo" data-v="sr" title="Step right (E)">▶</button></div>' +
      '<button class="btn sm fp-use" data-a="fpGo" data-v="use" title="Open or close the door ahead (Space)">🚪 Door</button>' +
      '<button class="btn sm fp-level" id="fpLevel" data-a="fpGo" data-v="level" title="Look straight ahead again" hidden>⊙ Level</button>' +
      '<div class="fp-fly" id="fpFly" role="group" aria-label="Fly" hidden><button data-a="fpGo" data-v="up" title="Fly up 5 ft (Page Up)">⤒</button><button data-a="fpGo" data-v="dn" title="Fly down 5 ft (Page Down)">⤓</button></div>';
    col.appendChild(el);
  }
  return el;
}
function fpFrame() {
  const on = UI.fp && !UI.home && !modeOver() && ST.table && ST.table.map;
  let el = document.getElementById('fpWrap'); document.body.classList.toggle('fp-on', !!on);
  if (!on) { if (el) el.remove(); return; }
  if (cb().on && !UI.fpFight) { UI.fp = false; toast('A fight! Back to the map so you can see the field.'); render(); return; }
  el = fpEnsure(); if (!el) return;
  const sc = scroller(); if (sc) Object.assign(el.style, { left: sc.offsetLeft + 'px', top: sc.offsetTop + 'px', width: sc.clientWidth + 'px', height: sc.clientHeight + 'px' });
  const me = fpWho();
  // portraits along the top left: tap to look through someone else's eyes
  const mine = fpMine(), ph = mine.map(t => '<button class="fp-port' + (me && t.id === me.id ? ' on' : '') + '" data-a="fpWho" data-id="' + esc(t.id) + '" title="See through ' + esc(t.name) + '\'s eyes">' + (typeof t.img === 'string' && /^data:image/.test(t.img) ? '<img src="' + t.img + '" alt="">' : '<b>' + esc((t.name || '?').slice(0, 2)) + '</b>') + '<span>' + esc(t.name) + '</span></button>').join('');
  const pe = document.getElementById('fpPorts'); if (pe && pe.dataset.h !== ph) { pe.dataset.h = ph; pe.innerHTML = ph; }
  const cv = document.getElementById('fpCv'); if (!cv) return;
  const W = el.clientWidth, H = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); FP.key = ''; }
  const fe = document.getElementById('fpFace');
  if (!me) { const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b0d0c'; g.fillRect(0, 0, W, H); g.fillStyle = '#c9bfa6'; g.font = '16px system-ui'; g.textAlign = 'center'; g.fillText(isDM() ? 'Tap a character above, or one of their tokens on the map.' : 'Place your character on the map first.', W / 2, H / 2); if (fe) fe.textContent = ''; return; }
  const face = (me.face | 0) % 4, m = ST.table.map;
  // redraw only when something that shows has changed
  const near = toks().filter(t => Math.abs(t.x - me.x) <= 7 && Math.abs(t.y - me.y) <= 7).map(t => t.id + t.x + ',' + t.y + (t.dead ? 'd' : '') + (t.hidden ? 'h' : '')).join('|');
  const key = [me.id, me.x, me.y, face, W, H, FP.tex, FP.grain ? Math.floor(Date.now() / 140) : 0, lightFt(), envTime(), JSON.stringify([fogCfg().on, fogCfg().range, fogCfg().dv]), !!(mapImg() && MI.img), me.alt | 0, FP.pitch, m.ceil || '', m.cells.length, (m.segs || []).length, JSON.stringify(m.dopen || {}), near, JSON.stringify(ST.table.known || {}), FP.bump > 0 ? Date.now() : 0, isDM(), fpLights(m, me).length ? Math.floor(Date.now() / 120) : 0].join(';') + m.cells.slice(Math.max(0, (me.y - 7) * m.w), (me.y + 8) * m.w);
  const flier = canFly(me) || (me.alt | 0) > 0 || isDM(); if (fe) fe.textContent = 'Facing ' + FP_NAMES[face] + ((me.alt | 0) > 0 ? ' · ▲ ' + me.alt + ' ft' : '') + (flier ? ' · ' + ceilTxt(ceilFt(m, me.x, me.y)) : '') + (() => { const v = fpVision(me, m); if (v.carry > 0 || !ceilFt(m, me.x, me.y)) return ''; return v.dv ? ' · darkvision only' : ' · no light!'; })();
  const lv = document.getElementById('fpLevel'); if (lv) lv.hidden = !FP.pitch;
  // the Door button only shows when a door is right in front of you (5 ft away), where you could reach it
  const ub = el.querySelector('.fp-use'); if (ub) { const [dfx, dfy] = FP_DIRS[face], dc = R.cellAt(m, me.x + dfx, me.y + dfy); const sd = !(dc === '+' || dc === '/') && fpSegDoorAhead(me, dfx, dfy); ub.hidden = !(dc === '+' || dc === '/' || sd); if (!ub.hidden) ub.textContent = (dc === '/' || (sd && sd.open)) ? '🚪 Close door' : '🚪 Open door'; }
  const fly = document.getElementById('fpFly'); if (fly) { fly.hidden = !flier; const [bu, bd] = fly.querySelectorAll('button'); if (bu) bu.disabled = (me.alt | 0) >= maxAlt(me); if (bd) bd.disabled = !(me.alt | 0); }
  if (key === FP.key) return; FP.key = key;
  fpDraw(cv.getContext('2d'), W, H, dpr, me, face, m);
}
// lights for the first-person view: lit props and the map's own lights, with a warm (fire) or cool (magic) colour
const fpCool = n => /portal|crystal|rune|vat|magic|ball/i.test(n || '');
function fpLights(m, me) {
  const L = props().filter(p => p.light > 0 && !p.off && !(p.hidden && !isDM())).map(p => ({ x: p.x + (p.w || 1) / 2, y: p.y + (p.h || 1) / 2, r: p.light, cool: fpCool(p.n) }))
    .concat((m.lights || []).filter(l => !l.off).map(l => ({ x: l.x, y: l.y, r: l.r || 4, cool: false })));
  return L.filter(l => Math.abs(l.x - me.x) < 14 && Math.abs(l.y - me.y) < 14);
}
/* ---- first-person textures: small grey pictures drawn by code (no downloads), tinted by the light ---- */
const FPT = {};
function fpRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fpTex(name) {
  if (FPT[name]) return FPT[name];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = fpRng(name.length * 977 + name.charCodeAt(0) * 31);
  const L = v => 'rgb(' + v + ',' + v + ',' + v + ')', fill = (v, x, y, w, h) => { g.fillStyle = L(v | 0); g.fillRect(x, y, w, h); };
  const speck = (n, lo, hi, sz) => { for (let k = 0; k < n; k++) fill(lo + r() * (hi - lo), r() * 64, r() * 64, sz || 1, sz || 1); };
  const blocks = (rowH, bw, mort, lo, hi) => { fill(150, 0, 0, 64, 64); for (let y = 0, row = 0; y < 64; y += rowH, row++) { const off = row % 2 ? bw / 2 : 0; for (let x = -off; x < 64; x += bw) { fill(lo + r() * (hi - lo), x + mort, y + mort, bw - mort, rowH - mort); fill(255, x + mort, y + mort, bw - mort, 1); } } };
  const planks = (vertical, n) => { const w = 64 / n; for (let k = 0; k < n; k++) { const v = 200 + r() * 40; vertical ? fill(v, k * w, 0, w, 64) : fill(v, 0, k * w, 64, w); g.fillStyle = 'rgba(0,0,0,.35)'; vertical ? g.fillRect(k * w, 0, 1.5, 64) : g.fillRect(0, k * w, 64, 1.5);
    g.strokeStyle = 'rgba(0,0,0,.12)'; for (let j = 0; j < 3; j++) { g.beginPath(); const o = k * w + 3 + r() * (w - 6); if (vertical) { g.moveTo(o, 0); g.bezierCurveTo(o + 2, 20, o - 2, 44, o + 1, 64); } else { g.moveTo(0, o); g.bezierCurveTo(20, o + 2, 44, o - 2, 64, o + 1); } g.stroke(); }
    const ky = r() * 60; g.fillStyle = 'rgba(0,0,0,.25)'; vertical ? g.fillRect(k * w + w / 2 - 1, ky, 2, 2) : g.fillRect(ky, k * w + w / 2 - 1, 2, 2); } };
  const blobs = (base, n, lo, hi, rad) => { fill(base, 0, 0, 64, 64); for (let k = 0; k < n; k++) { g.fillStyle = L((lo + r() * (hi - lo)) | 0); g.beginPath(); const x = r() * 64, y = r() * 64, rr = rad * (.5 + r()); for (const dx of [-64, 0, 64]) for (const dy of [-64, 0, 64]) { g.moveTo(x + dx + rr, y + dy); g.arc(x + dx, y + dy, rr, 0, 7); } g.fill(); } };
  switch (name) {
    case 'stone': blocks(16, 32, 2, 185, 235); speck(160, 150, 255); break;
    case 'brick': blocks(8, 16, 1.5, 175, 230); speck(90, 160, 240); break;
    case 'plank': planks(true, 4); break;
    case 'floorplank': planks(false, 4); break;
    case 'door': planks(true, 4); fill(110, 0, 10, 64, 5); fill(110, 0, 48, 64, 5); g.fillStyle = L(90); g.beginPath(); g.arc(50, 32, 3, 0, 7); g.fill(); break;
    case 'cave': blobs(190, 40, 150, 235, 9); speck(200, 130, 240); g.strokeStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 4; k++) { g.beginPath(); let x = r() * 64, y = r() * 64; g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += r() * 16 - 8; y += r() * 16 - 8; g.lineTo(x, y); } g.stroke(); } break;
    case 'hedge': blobs(120, 120, 140, 250, 4); break;
    case 'flag': fill(140, 0, 0, 64, 64); [[1, 1, 30, 22], [33, 1, 30, 30], [1, 25, 22, 38], [25, 33, 38, 30], [33, 1, 30, 30]].forEach(([x, y, w, h]) => fill(195 + r() * 45, x, y, w - 2, h - 2)); speck(150, 150, 250); break;
    case 'cobble': fill(130, 0, 0, 64, 64); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = L((185 + r() * 60) | 0); g.beginPath(); g.ellipse(x * 16 + 8 + (y % 2) * 4 - 2, y * 16 + 8, 6.5 + r(), 6 + r(), r() * 3, 0, 7); g.fill(); } break;
    case 'grass': fill(185, 0, 0, 64, 64); g.lineWidth = 1; for (let k = 0; k < 260; k++) { g.strokeStyle = L((150 + r() * 105) | 0); const x = r() * 64, y = r() * 64; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 3 - 1.5, y - 3 - r() * 3); g.stroke(); } break;
    case 'tiles': for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) fill((x + y) % 2 ? 160 : 250, x * 32, y * 32, 32, 32); speck(60, 140, 255); break;
    case 'carpet': fill(215, 0, 0, 64, 64); g.strokeStyle = 'rgba(0,0,0,.1)'; for (let k = 0; k < 64; k += 3) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.stroke(); } g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; g.strokeRect(6, 6, 52, 52); break;
    case 'mosaic': for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) fill(170 + r() * 85, x * 8, y * 8, 7, 7); break;
    case 'water': fill(215, 0, 0, 64, 64); g.strokeStyle = 'rgba(255,255,255,.6)'; for (let k = 0; k < 10; k++) { const x = r() * 64, y = r() * 64; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 5, y - 2, x + 10, y); g.stroke(); } break;
    case 'rubble': blobs(160, 30, 140, 245, 6); break;
    default: fill(215, 0, 0, 64, 64); speck(name === 'snow' ? 60 : 500, name === 'snow' ? 200 : 150, 255, name === 'mud' ? 2 : 1); // dirt, sand, snow, mud
  }
  return (FPT[name] = c);
}
const FP_FLOORTEX = { w: 'floorplank', c: 'cobble', d: 'dirt', g: 'grass', a: 'sand', n: 'snow', m: 'mud', f: 'flag', t: 'tiles', r: 'carpet', x: 'mosaic', ':': 'rubble', '~': 'water' };
const FP_WALLTEX = { stone: 'stone', cave: 'cave', wood: 'plank', brick: 'brick', hedge: 'hedge', sandstone: 'brick', ice: 'stone', swampwood: 'plank', bright: 'stone' };
// the map picture under one square, cut out once and kept (for picture maps and .dd2vtt maps)
const FPPIC = { key: '', c: {} };
function fpPicCell(x, y) {
  const mi = mapImg(), im = MI.img; if (!mi || !im || !im.naturalWidth) return null; if (FPPIC.key !== mi.key) { FPPIC.key = mi.key; FPPIC.c = {}; }
  const k = x + ',' + y; if (FPPIC.c[k]) return FPPIC.c[k];
  const f = im.naturalWidth / (mi.iw || im.naturalWidth), c = document.createElement('canvas'); c.width = c.height = 64;
  try { c.getContext('2d').drawImage(im, (mi.ox + x * mi.c) * f, (mi.oy + y * mi.c) * f, mi.c * f, mi.c * f, 0, 0, 64, 64); } catch (e) { return null; }
  return (FPPIC.c[k] = c);
}
// draw a picture onto a triangle (an affine stretch, clipped to the triangle, grown a hair so neighbours meet without seams)
function fpTexTri(g, img, p0, p1, p2, t0, t1, t2) {
  const cxm = (p0[0] + p1[0] + p2[0]) / 3, cym = (p0[1] + p1[1] + p2[1]) / 3, gr = p => { const dx = p[0] - cxm, dy = p[1] - cym, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * .7, p[1] + dy / l * .7]; };
  const [a0, a1, a2] = [gr(p0), gr(p1), gr(p2)], [u0, v0] = t0, [u1, v1] = t1, [u2, v2] = t2, den = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (!den) return;
  const [x0, y0] = p0, [x1, y1] = p1, [x2, y2] = p2;
  const A = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / den, B = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / den, C = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / den, D = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / den;
  const E = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / den, Fq = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / den;
  // fast path: a repeating pattern moved into place, then just fill the triangle (no clipping)
  const pat = fpPat(g, img); if (pat && pat.setTransform && window.DOMMatrix) { pat.setTransform(new DOMMatrix([A, B, C, D, E, Fq])); g.fillStyle = pat; g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.lineTo(a2[0], a2[1]); g.closePath(); g.fill(); return; }
  g.save(); g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.lineTo(a2[0], a2[1]); g.closePath(); g.clip(); g.transform(A, B, C, D, E, Fq); g.drawImage(img, 0, 0); g.restore();
}
const FPPAT = new WeakMap();
// a texture already tinted by light and distance (colours rounded so a few dozen copies cover a whole view)
const FPSH = { m: new Map(), ids: new WeakMap(), n: 0 };
function fpShaded(img, col) {
  const m = /(\d+),(\d+),(\d+)/.exec(col); if (!m) return img; const q = v => Math.min(255, Math.round(+v / 6) * 6);
  let id = FPSH.ids.get(img); if (!id) { id = ++FPSH.n; FPSH.ids.set(img, id); }
  const key = id + ':' + q(m[1]) + ',' + q(m[2]) + ',' + q(m[3]); let c = FPSH.m.get(key); if (c) return c;
  if (FPSH.m.size > 700) FPSH.m.clear();
  c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d');
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(' + q(m[1]) + ',' + q(m[2]) + ',' + q(m[3]) + ')'; g.fillRect(0, 0, c.width, c.height);
  FPSH.m.set(key, c); return c;
}
function fpPat(g, img) { let m = FPPAT.get(img); if (m && m.g === g) return m.p; let p = null; try { p = g.createPattern(img, 'repeat'); } catch (e) { /* none */ } FPPAT.set(img, { g, p }); return p; }
// a whole four-sided patch in one fill: its texture is placed by three corners, so there is no seam down the middle
const fpTexQuad = (g, img, p, t) => {
  const pat = fpPat(g, img); if (!(pat && pat.setTransform && window.DOMMatrix)) { fpTexTri(g, img, p[0], p[1], p[2], t[0], t[1], t[2]); fpTexTri(g, img, p[0], p[2], p[3], t[0], t[2], t[3]); return; }
  // place the texture by the near/bottom corners and the middle of the far edge, which keeps both edges close to right
  const q = [(p[2][0] + p[3][0]) / 2, (p[2][1] + p[3][1]) / 2], tq = [(t[2][0] + t[3][0]) / 2, (t[2][1] + t[3][1]) / 2];
  const [x0, y0] = p[0], [x1, y1] = p[1], [x2, y2] = q, [u0, v0] = t[0], [u1, v1] = t[1], [u2, v2] = tq, den = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (!den) return;
  const A = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / den, B = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / den, C = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / den, D = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / den;
  const E = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / den, Fq = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / den;
  pat.setTransform(new DOMMatrix([A, B, C, D, E, Fq])); g.fillStyle = pat;
  const mx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, my = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
  g.beginPath(); p.forEach(([a, b], k) => { const dx = a - mx, dy = b - my, l = Math.hypot(dx, dy) || 1, X = a + dx / l * .6, Y = b + dy / l * .6; k ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.fill();
};
FP.tex = (() => { try { return localStorage.getItem('tt.fptex') !== '0'; } catch (e) { return true; } })();
const FPG = { c: null, p: null, g: null };
function fpGrain(g) {
  if (!FPG.c) { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'), d = x.createImageData(96, 96);
    for (let k = 0; k < d.data.length; k += 4) { const on = Math.random() < .35, v = Math.random() < .5 ? 0 : 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = on ? 20 + Math.random() * 45 : 0; }
    x.putImageData(d, 0, 0); FPG.c = c; }
  if (FPG.g !== g) { FPG.g = g; FPG.p = g.createPattern(FPG.c, 'repeat'); } return FPG.p;
}
function fpVision(me, m) {
  const f = fogCfg(), party = me.kind === 'pc' || me.side === 'party', carry = party ? lightFt() / 5 : 0;
  const dv = f.dv === false ? 0 : Math.max(+me.dv || 0, R.has(me, 'Darkvision') ? 60 : 0, me.kind === 'pc' && S.SPECIES[me.species] ? (S.SPECIES[me.species].dv || 0) : 0) / 5;
  const t = envTime(), sky = t === 'day' ? 1 : t === 'dawn' || t === 'dusk' ? .55 : .14;
  // a map with no darkness at all (DM switched the rule off): everything shows as before
  // darkness follows the fog setting "sight follows the party's light"; with fog off or a fixed sight range, everything shows as before
  if (!f.on || +f.range !== -1) return { carry: 99, dv: 0, sky: 1, ambient: 1, touch: 1 };
  return { carry, dv, sky, ambient: 0, touch: .1 };
}
function fpDraw(g, W, H, dpr, me, face, m) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const [fx, fy] = FP_DIRS[face], rx = -fy, ry = fx, cx = W / 2 + (FP.bump > 0 ? Math.sin(Date.now() / 18) * 4 : 0), cy = H * .5 + FP.pitch * H * .42, F = Math.min(W, H * 1.4) * .62, NEAR = .2, DEPTH = 6;
  const cellOf = (i, d) => [me.x + rx * i + fx * d, me.y + ry * i + fy * d];
  const solid = c => c === '#' || c === 'S' || c === '+' || c == null || c === undefined;
  const lights = fpLights(m, me), lc = {}, fl = 1 + Math.sin(Date.now() / 90) * .04 + Math.sin(Date.now() / 37) * .03;
  // how much light falls on a square: [warm, cool], fading out a little past the light's radius, blocked by walls
  const litAt = (x, y) => { const k = x + ',' + y; if (lc[k]) return lc[k]; let w = 0, c = 0;
    lights.forEach(l => { const r = l.r + 1.5, dd = Math.hypot(x + .5 - l.x, y + .5 - l.y); if (dd > r) return; if (dd > 1 && !losClear(m, l.x, l.y, x + .5, y + .5)) return; const v = Math.min(1, (1 - dd / r) * 1.4) * fl; if (l.cool) c = Math.max(c, v); else w = Math.max(w, v); });
    return (lc[k] = [w, c]); };
  // what this character can see by: the party's torch or lantern (if they're in the party), lights in the room, daylight under open sky, or darkvision (grey, no colour)
  const vis = fpVision(me, m), seen = {}, greyP = [];
  const seeAt = (x, y) => { const k = x + ',' + y; if (seen[k]) return seen[k]; const dd = Math.hypot(x - me.x, y - me.y), [w, c] = lights.length ? litAt(x, y) : [0, 0];
    const carried = vis.carry > 0 && dd <= vis.carry ? Math.min(1, 1.15 - Math.max(0, dd - vis.carry * .6) / (vis.carry * .4 + .01) * .85) : 0;
    const amb = !hAt(x, y) ? vis.sky : vis.ambient, Lv = Math.max(carried, w, c, amb, dd <= 1.5 ? vis.touch : 0);
    return (seen[k] = { L: Lv, w: Math.max(w, carried * .55), c, grey: Lv < .06 && dd <= vis.dv }); };
  const shade = (rgb, z, x, y) => { let k = Math.max(.08, 1 / (1 + .42 * Math.max(0, z))); if (x == null) return 'rgb(' + rgb.map(v => Math.round(v * k)).join(',') + ')';
    const sa = seeAt(x, y); if (sa.grey) { const l = Math.round((rgb[0] * .3 + rgb[1] * .55 + rgb[2] * .15) * .42 * Math.max(.35, k)); return 'rgb(' + l + ',' + l + ',' + l + ')'; }
    if (sa.L < .06) return 'rgb(4,4,5)';
    const { w, c } = sa, base = Math.min(1.25, k * Math.min(1, sa.L) + (Math.max(w, c) > .3 ? Math.max(w, c) * .2 : 0));
    return 'rgb(' + Math.min(255, Math.round(rgb[0] * base + w * 26)) + ',' + Math.min(255, Math.round(rgb[1] * base + w * 12 + c * 14)) + ',' + Math.min(255, Math.round(rgb[2] * base * (1 - w * .2) + c * 30)) + ')'; };
  const eye = (me.alt | 0) / 10, P = (x, z, y) => [cx + x / z * F, cy + (y + eye) / z * F]; // y: +.5 floor, -.5 a 10 ft ceiling; flying lifts the eye
  const hAt = (x, y) => ceilFt(m, x, y), cy0 = h => .5 - h / 10, sky = !hAt(me.x, me.y);
  const wallTop = (x, y) => cy0(hAt(x, y) || 10); // walls under open sky stand 10 ft
  const quad = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([a, b], k) => k ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fill(); };
  // the light-and-distance tint over a texture: grown a hair so the edges between squares don't show as pale lines
  const tint = (pts, col) => { const mx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4, my = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
    g.globalCompositeOperation = 'multiply'; quad(pts.map(([a, b]) => { const dx = a - mx, dy = b - my, l = Math.hypot(dx, dy) || 1; return [a + dx / l * .6, b + dy / l * .6]; }), col); g.globalCompositeOperation = 'source-over'; };
  g.fillStyle = '#0a0c0b'; g.fillRect(0, 0, W, H);
  if (sky) { const sg = g.createLinearGradient(0, 0, 0, cy + eye * F); sg.addColorStop(0, '#1d2c44'); sg.addColorStop(1, '#4a5a6c'); g.fillStyle = sg; g.fillRect(0, 0, W, Math.max(0, cy + eye * F * .2)); }
  const sty = styleOf(m), stFloor = sty.floor === 'stone' ? 'f' : sty.floor === 'cave' ? 'd' : sty.floor, wallTex = FP_WALLTEX[sty.wall] || 'stone', ceilTex = sty.wall === 'wood' || sty.wall === 'swampwood' ? 'floorplank' : sty.wall === 'cave' ? 'cave' : 'stone';
  // floors and ceilings first, far to near
  for (let d = DEPTH; d >= 0; d--) for (let i = -d - 2; i <= d + 2; i++) {
    const [x, y] = cellOf(i, d), c = R.cellAt(m, x, y); if (solid(c)) continue;
    const z0 = Math.max(NEAR, d - .5), z1 = d + .5, zm = (z0 + z1) / 2, pic = FP.tex && c !== '~' && c !== ':' && fpPicCell(x, y), rgb = pic ? [235, 232, 226] : FP_FLOOR[c] || FP_FLOOR[c === '~' ? 'x' : '.'];
    const hc = hAt(x, y), yc = hc ? cy0(hc) : 0;
    if (FP.tex) { const ft = fpShaded(pic || fpTex(FP_FLOORTEX[c === '.' ? stFloor : c] || 'flag'), shade(rgb.map(v => Math.min(255, v * 1.2)), zm, x, y)), ct = hc && fpShaded(fpTex(ceilTex), shade([70, 64, 60], zm + (hc - 10) / 20, x, y)), n = d <= 1 ? 2 : 1;
      // texture corners follow the world, so the floor doesn't spin when you turn
      const uv = (l, dz) => [(.5 + rx * l + fx * dz) * 64, (.5 + ry * l + fy * dz) * 64];
      for (let k = 0; k < n; k++) { const za = z0 + (z1 - z0) * k / n, zb = z0 + (z1 - z0) * (k + 1) / n, t = [uv(-.5, za - d), uv(.5, za - d), uv(.5, zb - d), uv(-.5, zb - d)];
        fpTexQuad(g, ft, [P(i - .5, za, .5), P(i + .5, za, .5), P(i + .5, zb, .5), P(i - .5, zb, .5)], t);
        if (hc) fpTexQuad(g, ct, [P(i - .5, za, yc), P(i + .5, za, yc), P(i + .5, zb, yc), P(i - .5, zb, yc)], t); }
      if (seeAt(x, y).grey) { greyP.push([P(i - .5, z0, .5), P(i + .5, z0, .5), P(i + .5, z1, .5), P(i - .5, z1, .5)]); if (hc) greyP.push([P(i - .5, z0, yc), P(i + .5, z0, yc), P(i + .5, z1, yc), P(i - .5, z1, yc)]); }
      continue; }
    if (seeAt(x, y).grey) greyP.push([P(i - .5, z0, .5), P(i + .5, z0, .5), P(i + .5, z1, .5), P(i - .5, z1, .5)]);
    quad([P(i - .5, z0, .5), P(i + .5, z0, .5), P(i + .5, z1, .5), P(i - .5, z1, .5)], shade(rgb, zm, x, y));
    if (hc) quad([P(i - .5, z0, yc), P(i + .5, z0, yc), P(i + .5, z1, yc), P(i - .5, z1, yc)], shade([46, 42, 40], zm + (hc - 10) / 20, x, y));
  }
  const stone = [96, 92, 104], doorC = [120, 78, 40];
  const wallFace = (pts, rgb, z, door, lx, ly, rows, zz, uw) => {
    if (lx != null && seeAt(lx, ly).grey) greyP.push(pts);
    if (FP.tex) { // the wall's texture, cut into strips so it keeps its perspective, then tinted by distance and light
      const img = fpShaded(fpTex(rgb === doorC ? 'door' : wallTex), shade(rgb.map(v => Math.min(255, v * 1.9)), z, lx, ly)), [a, b, c2, d2] = pts, nh = zz && Math.abs(zz[0] - zz[1]) > .05 ? Math.min(6, 1 + Math.ceil(Math.abs(zz[0] - zz[1]) * 1.5 / Math.max(.4, Math.min(zz[0], zz[1])))) : 1, nv = 1, V = rgb === doorC ? 64 : 64 * Math.max(1, Math.round((rows || 4) / 4)), U = 64 * (uw || 1);
      const sAt = t => zz && nh > 1 ? (t / zz[1]) / ((1 - t) / zz[0] + t / zz[1]) : t, L2 = (p, q, s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
      for (let h = 0; h < nh; h++) { const s0 = sAt(h / nh), s1 = sAt((h + 1) / nh), tA = L2(a, b, s0), tB = L2(a, b, s1), bA = L2(d2, c2, s0), bB = L2(d2, c2, s1);
        fpTexQuad(g, img, [tA, tB, bB, bA], [[U * h / nh, 0], [U * (h + 1) / nh, 0], [U * (h + 1) / nh, V], [U * h / nh, V]]); }
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.beginPath(); pts.forEach(([p, q], k) => k ? g.lineTo(p, q) : g.moveTo(p, q)); g.closePath(); g.stroke(); return; }
    quad(pts, shade(rgb, z, lx, ly)); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.beginPath(); pts.forEach(([a, b], k) => k ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.stroke();
    if (!door) { // a few mortar lines so the stone reads as stone
      const [a, b, c2, d2] = pts; g.strokeStyle = 'rgba(0,0,0,.18)'; const nr = rows || 4; for (let k = 1; k < nr; k++) { const t = k / nr; g.beginPath(); g.moveTo(a[0] + (d2[0] - a[0]) * t, a[1] + (d2[1] - a[1]) * t); g.lineTo(b[0] + (c2[0] - b[0]) * t, b[1] + (c2[1] - b[1]) * t); g.stroke(); }
    }
  };
  const sprites = [];
  // thin walls and doors (lines between squares, as in .dd2vtt maps): cut into short pieces, each drawn with the row it sits in
  const segRows = {}, ex = me.x + .5, ey = me.y + .5;
  (m.segs || []).forEach(gs => {
    if (gs[4] === 'd' && m.dopen && m.dopen[gs[5]]) return; // an open door leaves a gap
    const L = Math.hypot(gs[2] - gs[0], gs[3] - gs[1]); if (!L) return; const n = Math.max(1, Math.ceil(L / .5)), sdx = (gs[2] - gs[0]) / L, sdy = (gs[3] - gs[1]) / L, side = Math.abs(sdx * fx + sdy * fy) > .7;
    for (let k = 0; k < n; k++) {
      const wx1 = gs[0] + (gs[2] - gs[0]) * k / n, wy1 = gs[1] + (gs[3] - gs[1]) * k / n, wx2 = gs[0] + (gs[2] - gs[0]) * (k + 1) / n, wy2 = gs[1] + (gs[3] - gs[1]) * (k + 1) / n;
      let z1 = (wx1 - ex) * fx + (wy1 - ey) * fy, i1 = (wx1 - ex) * rx + (wy1 - ey) * ry, z2 = (wx2 - ex) * fx + (wy2 - ey) * fy, i2 = (wx2 - ex) * rx + (wy2 - ey) * ry;
      if (z1 < NEAR && z2 < NEAR) continue; if (Math.min(z1, z2) > DEPTH + .5) continue;
      if (z1 < NEAR) { const t = (NEAR - z1) / (z2 - z1); i1 += (i2 - i1) * t; z1 = NEAR; } else if (z2 < NEAR) { const t = (NEAR - z2) / (z1 - z2); i2 += (i1 - i2) * t; z2 = NEAR; }
      if (Math.min(Math.abs(i1) - z1, Math.abs(i2) - z2) > 2 && Math.sign(i1) === Math.sign(i2)) continue; // well off to the side
      const zm = (z1 + z2) / 2;
      const row = Math.max(0, Math.min(DEPTH, Math.round(zm))); (segRows[row] = segRows[row] || []).push({ i1, z1, i2, z2, zm, door: gs[4] === 'd', side, lx: Math.floor(ex + ((wx1 + wx2) / 2 - ex) * .98), ly: Math.floor(ey + ((wy1 + wy2) / 2 - ey) * .98) });
    }
  });
  const drawSegs = d => (segRows[d] || []).sort((a, b) => b.zm - a.zm).forEach(q => {
    const top = wallTop(q.lx, q.ly), t = q.door ? -.5 : top, col = q.door ? doorC : q.side ? [84, 80, 92] : stone;
    if (q.door && top < -.5) wallFace([P(q.i1, q.z1, top), P(q.i2, q.z2, top), P(q.i2, q.z2, -.5), P(q.i1, q.z1, -.5)], stone, q.zm, false, q.lx, q.ly, Math.round((-.5 - top) * 4), [q.z1, q.z2], .5);
    wallFace([P(q.i1, q.z1, t), P(q.i2, q.z2, t), P(q.i2, q.z2, .5), P(q.i1, q.z1, .5)], col, q.zm, true, q.lx, q.ly, Math.round((.5 - t) * 4), [q.z1, q.z2], q.door ? 1 : .5);
  });
  for (let d = DEPTH; d >= 0; d--) {
    const order = []; for (let k = d + 3; k >= 1; k--) { order.push(-k, k); } order.push(0);
    for (const i of order) {
      const [x, y] = cellOf(i, d), c = R.cellAt(m, x, y);
      if (solid(c)) {
        const isDoor = c === '+', z0 = Math.max(NEAR, d - .5), z1 = d + .5;
        if (d >= 1) { const top = wallTop(x - fx, y - fy), rows = Math.round((.5 - top) * 4);
          if (isDoor && top < -.5) wallFace([P(i - .5, d - .5, top), P(i + .5, d - .5, top), P(i + .5, d - .5, -.5), P(i - .5, d - .5, -.5)], stone, d - .5, false, x - fx, y - fy, rows - 4);
          const pts = [P(i - .5, d - .5, isDoor ? -.5 : top), P(i + .5, d - .5, isDoor ? -.5 : top), P(i + .5, d - .5, .5), P(i - .5, d - .5, .5)]; wallFace(pts, isDoor ? doorC : stone, d - .5, isDoor, x - fx, y - fy, rows);
          if (isDoor) { const [a, b, , d2] = pts, w = b[0] - a[0], h = d2[1] - a[1]; g.fillStyle = shade([60, 38, 20], d - .5); for (let k = 1; k < 4; k++) g.fillRect(a[0] + w * k / 4 - 1, a[1], 2, h); g.strokeStyle = shade([40, 26, 14], d); g.lineWidth = Math.max(2, w * .06); g.strokeRect(a[0] + w * .05, a[1] + h * .04, w * .9, h * .96); g.fillStyle = '#c9a24f'; g.beginPath(); g.arc(a[0] + w * .78, a[1] + h * .55, Math.max(1.5, w * .04), 0, 7); g.fill(); } }
        if (i < 0) { const top = wallTop(x + rx, y + ry); wallFace([P(i + .5, z0, top), P(i + .5, z1, top), P(i + .5, z1, .5), P(i + .5, z0, .5)], isDoor ? doorC : [84, 80, 92], (z0 + z1) / 2, true, x + rx, y + ry, Math.round((.5 - top) * 4), [z0, z1], z1 - z0); }
        if (i > 0) { const top = wallTop(x - rx, y - ry); wallFace([P(i - .5, z0, top), P(i - .5, z1, top), P(i - .5, z1, .5), P(i - .5, z0, .5)], isDoor ? doorC : [84, 80, 92], (z0 + z1) / 2, true, x - rx, y - ry, Math.round((.5 - top) * 4), [z0, z1], z1 - z0); }
      } else {
        // where a low ceiling meets a taller one, the wall between them shows above the low one
        const hh = hAt(x, y); if (hh) { const z0 = Math.max(NEAR, d - .5), z1 = d + .5, step = (ox, oy) => { const oc = R.cellAt(m, ox, oy); if (solid(oc)) return 0; const ho = hAt(ox, oy); return ho && ho < hh ? ho : 0; };
          let lo = d >= 1 ? step(x - fx, y - fy) : 0; if (lo) wallFace([P(i - .5, d - .5, cy0(hh)), P(i + .5, d - .5, cy0(hh)), P(i + .5, d - .5, cy0(lo)), P(i - .5, d - .5, cy0(lo))], stone, d - .5, false, x, y, Math.round((hh - lo) / 2.5));
          if (i < 0 && (lo = step(x + rx, y + ry))) wallFace([P(i + .5, z0, cy0(hh)), P(i + .5, z1, cy0(hh)), P(i + .5, z1, cy0(lo)), P(i + .5, z0, cy0(lo))], [84, 80, 92], (z0 + z1) / 2, true, x, y);
          if (i > 0 && (lo = step(x - rx, y - ry))) wallFace([P(i - .5, z0, cy0(hh)), P(i - .5, z1, cy0(hh)), P(i - .5, z1, cy0(lo)), P(i - .5, z0, cy0(lo))], [84, 80, 92], (z0 + z1) / 2, true, x, y); }
        if (c === '/' && d >= 1) { const a = P(i - .5, d - .5, -.5), b = P(i + .5, d - .5, .5), w = b[0] - a[0], h = b[1] - a[1]; g.fillStyle = shade([90, 60, 32], d - .5); g.fillRect(a[0], a[1], w * .1, h); g.fillRect(b[0] - w * .1, a[1], w * .1, h); g.fillRect(a[0], a[1], w, h * .08); }
        if (d >= 1) toks().concat(props()).forEach(t => { if (t.id === me.id || t.off || t.x !== x || t.y !== y) return; if (t.hidden) return; if (t.kind !== 'prop' && !canSee(t)) return; if (!fpLos(me, x, y)) return; /* only what this character could really see: nothing hidden, nothing round a corner */ if (t.kind === 'prop' && t.hidden && !isDM()) return; const sa = seeAt(x, y), glows = t.kind === 'prop' && t.light > 0 && !t.off; if (sa.L < .06 && !sa.grey && !glows) return; sprites.push({ t, i, d, grey: sa.grey && !glows, L: glows ? 1 : sa.L }); });
      }
    }
    drawSegs(d);
    // things standing in this row, drawn after its walls
    sprites.filter(s => s.d === d).sort((a, b) => Math.abs(b.i) - Math.abs(a.i)).forEach(s => { if (s.grey || s.L < .8) { g.save(); g.filter = s.grey ? 'grayscale(1) brightness(.5)' : 'brightness(' + Math.max(.3, s.L).toFixed(2) + ')'; fpSprite(g, s, P, shade, F, cx); g.restore(); } else fpSprite(g, s, P, shade, F, cx); });
    if (d === DEPTH) FP.hits = []; sprites.filter(s => s.d === d && s.t.kind !== 'prop').forEach(s => { const [bx, by] = P(s.i, s.d, .5), h = .9 / s.d * F, w = .62 / s.d * F; FP.hits.push({ id: s.t.id, x0: bx - w / 2, y0: by - h, w, h }); });
  }
  // a soft torchlight vignette
  // darkvision isn't as good as light: a little shimmering grain over what's seen only in grey
  FP.grain = greyP.length > 0;
  if (greyP.length) { const gp = fpGrain(g); if (gp) { g.save(); g.beginPath(); greyP.forEach(q => q.forEach(([a, b], k) => k ? g.lineTo(a, b) : g.moveTo(a, b))); g.clip();
    if (gp.setTransform && window.DOMMatrix) gp.setTransform(new DOMMatrix([1, 0, 0, 1, Math.random() * 96 | 0, Math.random() * 96 | 0])); g.fillStyle = gp; g.globalAlpha = .4; g.fillRect(0, 0, W, H); g.restore(); } }
  const vg = g.createRadialGradient(cx, cy, Math.min(W, H) * .25, cx, cy, Math.max(W, H) * .75); vg.addColorStop(0, 'rgba(255,190,110,.06)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
// a thin-line door (from a .dd2vtt map, or drawn by hand) between you and the square in front of you
function fpSegDoorAhead(me, fx, fy) {
  const m = ST.table.map; if (!m.segs) return null; const ax = me.x + .5, ay = me.y + .5, bx = ax + fx, by = ay + fy;
  const X = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); let best = null;
  segDoors(m).forEach(g => { const a = [g[0], g[1]], b = [g[2], g[3]], P1 = [ax, ay], P2 = [bx, by];
    const hit = X(P1, P2, a) * X(P1, P2, b) <= 0 && X(a, b, P1) * X(a, b, P2) <= 0; if (!hit) return;
    const mx = (g[0] + g[2]) / 2, my = (g[1] + g[3]) / 2, d = Math.hypot(mx - ax, my - ay); if (!best || d < best.d) best = { g, d, mx, my, open: !!(m.dopen && m.dopen[g[5]]) }; });
  return best;
}
const fpLos = (me, x, y) => { const c = ctr(me); return losClear(ST.table.map, c.x, c.y, x, y); };
// what the party calls a creature: its real name once they know what it is, otherwise just "Unknown creature"
const fpLabel = t => knownKind(t) ? t.name : unkName(t);
function lookPop(t) {
  let el = document.getElementById('lookPop'); if (!el) { el = document.createElement('div'); el.id = 'lookPop'; el.className = 'reactpop advpop lookpop'; el.setAttribute('role', 'dialog'); document.body.appendChild(el); }
  const known = knownKind(t);
  el.innerHTML = '<div class="rp-h">' + esc(shownName(t)) + '</div>' + (known ? '' : '<p class="small muted" style="margin:4px 0">You don\'t know what this is. You see:</p>') + '<p style="margin:6px 0">' + esc(known ? 'A ' + (t.baseName || t.name) + '.' : monLook(t)) + '</p>' + healthHtml(t) + '<div class="row"><button class="btn sm" data-a="lookClose">OK</button></div>';
  el.hidden = false; clearTimeout(lookPop.t); lookPop.t = setTimeout(() => { el.remove(); }, 15000);
}
A.lookClose = () => { const el = document.getElementById('lookPop'); if (el) el.remove(); };
A.lookEdit = () => { UI.lookEdit = UI.tmOpen; render(); };
A.lookSave = () => { const t = tok(UI.tmOpen); if (!t) return; write('table/main', 'update', { looks: { [t.mk || t.name]: (($('#lookText') || {}).value || '').trim() || null } }); UI.lookEdit = null; render(); };
A.lookReset = () => { const t = tok(UI.tmOpen); if (!t) return; write('table/main', 'update', { looks: { [t.mk || t.name]: null } }); UI.lookEdit = null; render(); };
A.tmKnow = () => { const t = tok(UI.tmOpen || UI.sel); if (!t || !isDM()) return; const k = t.mk || t.name, on = !knownKind(t); write('table/main', 'update', { known: { [k]: on } }); toast(on ? 'The party now knows what ' + (t.baseName || t.name) + 's are.' : (t.baseName || t.name) + 's are unknown to the party again.'); FP.key = ''; render(); };
function fpSprite(g, s, P, shade, F, cx) {
  const { t, i, d } = s, z = d, sz = t.sz || 1, isProp = t.kind === 'prop';
  const hgt = isProp ? (t.block ? .7 : .35) : .85 * Math.min(1.6, .8 + sz * .2), wid = isProp ? .7 : .62 * Math.min(2, sz);
  const up = !isProp && !t.dead ? (t.alt | 0) / 10 : 0, [bx, by] = P(i, z, .5 - up), h = hgt / z * F, w = wid / z * F, x0 = bx - w / 2, y0 = by - h;
  if (isProp && window.PROPSIDE) { // side-view picture, or lying flat on the floor
    if (PROPSIDE.flat(t.n)) { const tim = t.svg && propImg(t.svg); if (!tim) { FP.key = ''; return; } const zn = Math.max(.3, z - .45), zf = z + .45, [nx, ny] = P(i, zn, .5), [, fy] = P(i, zf, .5), [mx] = P(i, z, .5), fw = .9 / z * F;
      g.save(); g.globalAlpha = (t.dead ? .45 : 1) * (t.hidden ? .55 : 1); g.drawImage(tim, mx - fw / 2, fy, fw, Math.max(2, ny - fy)); g.restore(); fpHalo(g, t, mx, (fy + ny) / 2, fw); return; }
    const sv = PROPSIDE.side(t.n), sim = sv && propImg(sv.svg); if (sv && !sim) { FP.key = ''; return; }
    if (sim) { const hh = sv.hgt / z * F, ww = hh, [sx, sy] = P(i, z, .5 - sv.up); g.save(); if (t.hidden) g.globalAlpha = .55;
      g.fillStyle = 'rgba(0,0,0,.3)'; if (!sv.up) { g.beginPath(); g.ellipse(sx, sy, ww * .4, ww * .08, 0, 0, 7); g.fill(); }
      if (t.flip) { g.translate(sx, 0); g.scale(-1, 1); g.translate(-sx, 0); } g.drawImage(sim, sx - ww / 2, sy - hh, ww, hh); g.restore(); fpHalo(g, t, sx, sy - hh * fpFlameAt(t.n), ww); return; }
  }
  let im = null; if (isProp) im = t.svg && propImg(t.svg); else if (!knownKind(t)) im = null; else { im = tokImg(t); if (!im) { const k = t.icon !== 'letters' && window.tokIconKey && tokIconKey(t); if (k) im = propImg(iconSvg(k)); } }
  g.save(); g.globalAlpha = t.dead ? .45 : 1;
  if (!isProp) { // a standing card: portrait, frame in the side's colour, name below
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(bx, by, w * .45, w * .12, 0, 0, 7); g.fill();
    const col = t.side === 'enemy' ? '#c0503a' : t.side === 'party' || t.kind === 'pc' ? '#4aa3c0' : '#c9a24f';
    g.fillStyle = '#1a1f1c'; g.strokeStyle = col; g.lineWidth = Math.max(1.5, w * .05);
    g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, w, h, w * .12); else g.rect(x0, y0, w, h); g.fill(); g.stroke();
    if (!im && !knownKind(t)) { g.fillStyle = 'rgba(242,201,76,.85)'; g.font = '900 ' + Math.round(h * .42) + 'px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', bx, y0 + h * .4); }
    if (im) { const pad = w * .08, side = Math.min(w - pad * 2, h * .72); g.save(); g.beginPath(); g.rect(x0 + pad, y0 + pad, w - pad * 2, h * .75); g.clip(); g.drawImage(im, bx - side / 2, y0 + pad, side, side); g.restore(); }
    if (w > 28) { const fz = Math.max(9, Math.min(15, w * .16)), lab = fpLabel(t); g.fillStyle = knownKind(t) ? '#efe6cf' : '#f2c94c'; g.font = '700 ' + fz + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(lab.length > 18 ? lab.slice(0, 17) + '…' : lab, bx, by - w * .06);
      if (!knownKind(t) && isDM()) { g.fillStyle = 'rgba(239,230,207,.7)'; g.font = '600 ' + Math.max(8, fz * .8) + 'px system-ui'; g.fillText('(' + (t.baseName || t.name) + ')', bx, by - w * .06 - fz - 2); } }
    if (t.dead) { g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + w, by); g.stroke(); }
  } else if (im) g.drawImage(im, x0, y0, w, h);
  g.restore();
  if (isProp) fpHalo(g, t, bx, y0 + h * .3, w);
}
// where the flame sits on a side picture, as a share of its height from the floor
const fpFlameAt = n => { n = (n || '').toLowerCase(); return /campfire|spit/.test(n) ? .45 : /fireplace/.test(n) ? .25 : /forge|cauldron|vat/.test(n) ? .6 : /crystal|portal|rune/.test(n) ? .5 : /torch/.test(n) ? .95 : .88; };
// a soft flickering glow around anything that gives light
function fpHalo(g, t, x, y, w) {
  if (!(t.light > 0) || t.off) return; const cool = fpCool(t.n), fl = 1 + Math.sin(Date.now() / 80 + x) * .08 + Math.sin(Date.now() / 31) * .05, r = Math.max(8, w * (.55 + t.light * .12)) * fl;
  const gr = g.createRadialGradient(x, y, 0, x, y, r), col = cool ? '120,200,255' : '255,170,70';
  gr.addColorStop(0, 'rgba(' + col + ',.55)'); gr.addColorStop(.35, 'rgba(' + col + ',.22)'); gr.addColorStop(1, 'rgba(' + col + ',0)');
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
}
setInterval(() => { try { fpFrame(); } catch (e) { /* keep going */ } if (FP.bump > 0) FP.bump -= 1; }, 60);
function fpStep(v) {
  const me = fpWho(); if (!me) return; const face = (me.face | 0) % 4;
  if (v === 'tl' || v === 'tr') { write('tokens/' + me.id, 'update', { face: (face + (v === 'tr' ? 1 : 3)) % 4 }); FP.key = ''; return; }
  const [fx, fy] = FP_DIRS[face], rx = -fy, ry = fx, m = ST.table.map;
  if (v === 'lu' || v === 'ld') { FP.pitch = Math.max(-1, Math.min(1, Math.round((FP.pitch + (v === 'lu' ? .25 : -.25)) * 4) / 4)); FP.key = ''; fpFrame(); return; }
  if (v === 'tex') { FP.tex = !FP.tex; try { localStorage.setItem('tt.fptex', FP.tex ? '1' : '0'); } catch (e) { /* fine */ } toast(FP.tex ? 'Textures on.' : 'Textures off (plain colours, faster on old phones).'); FP.key = ''; fpFrame(); return; }
  if (v === 'level') { FP.pitch = 0; FP.key = ''; fpFrame(); return; }
  if (v !== 'up' && v !== 'dn' && v !== 'use') FP.pitch = 0;
  if (v === 'up' || v === 'dn') { A.tmAlt({ id: me.id, v: v === 'up' ? 5 : -5 }); FP.key = ''; return; }
  if (v === 'use') { const x = me.x + fx, y = me.y + fy, c = R.cellAt(m, x, y), sd = fpSegDoorAhead(me, fx, fy); if (c === '+' || c === '/') { SND.door(c === '+'); doorToggle(x, y); } else if (sd) { SND.door(!sd.open); const s0 = UI.sel; UI.sel = me.id; segDoorClick([sd.mx, sd.my]); UI.sel = s0; } else toast('There\'s no door in front of you.'); FP.key = ''; return; }
  const [dx, dy] = v === 'f' ? [fx, fy] : v === 'b' ? [-fx, -fy] : v === 'sl' ? [-rx, -ry] : [rx, ry], nx = me.x + dx, ny = me.y + dy, c = R.cellAt(m, nx, ny);
  if (c === '#' || c == null) { FP.bump = 5; SND.bump(); return; }
  if (c === '+') { FP.bump = 5; SND.bump(); toast('A closed door. Tap 🚪 Open door (or Space) to open it.'); return; }
  if (v === 'f') { const sd = fpSegDoorAhead(me, fx, fy); if (sd && !sd.open) { FP.bump = 5; SND.bump(); toast('A closed door. Tap 🚪 Open door (or Space) to open it.'); return; } }
  const was = [me.x, me.y]; moveTok(me, nx, ny, false); const a = tok(me.id); if (a && a.x === was[0] && a.y === was[1]) FP.bump = 4; else if (!((a && a.alt) | 0)) SND.step(c); FP.key = '';
}
A.fpAll = () => { const on = !(ST.table && ST.table.fpAll); write('table/main', 'update', { fpAll: on }); addLog({ k: 'sys', head: on ? 'The DM switches everyone to first person for exploring.' : 'The DM switches everyone back to the map.' }); };
A.fpToggle = () => { if (UI.fp) { FP.optOut = !!(ST.table && ST.table.fpAll); FP.auto = false; } else FP.optOut = false; UI.fp = !UI.fp; if (UI.fp) { UI.fpFight = false; const t = fpWho(); if (!t) toast(isDM() ? 'Pick a character to look through.' : 'Place your character on the map first.'); } render(); };
A.fpWho = d => { UI.fpId = d.id; UI.sel = d.id; FP.key = ''; render(); };
A.fpGo = d => fpStep(d.v);
A.tmEyes = () => { const t = tok(UI.tmOpen || UI.sel); if (!t) return; UI.fpId = t.id; UI.sel = t.id; UI.fp = true; UI.fpFight = false; UI.tmOpen = null; render(); };
document.addEventListener('keydown', e => {
  if (!UI.fp || UI.home) return; const tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase(), map = { arrowup: 'f', w: 'f', arrowdown: 'b', s: 'b', arrowleft: 'tl', a: 'tl', arrowright: 'tr', d: 'tr', q: 'sl', e: 'sr', ' ': 'use', pageup: 'up', pagedown: 'dn', r: 'lu', f: 'ld', t: 'tex' };
  if (k === 'm' || k === 'escape') { e.preventDefault(); e.stopImmediatePropagation(); A.fpToggle(); return; }
  if (map[k]) { e.preventDefault(); e.stopImmediatePropagation(); fpStep(map[k]); }
}, true);
A.zoom = d => { const v = +d.v; if (modeOver()) { if (v) UI.hexZoom = Math.max(.25, Math.min(4, (UI.hexZoom || 1) * (v > 0 ? 1.2 : 1 / 1.2))); else { UI.hexFit = !(UI.hexFit && !UI.hexZoom); UI.hexZoom = 0; toast(UI.hexFit ? 'Whole map. Press Fit again for the 6-mile hexes.' : 'Close view: each hex is 6 miles, the party token is 1 mile.'); } render(); return; } if (!v) { UI.zoomed = false; UI.cs = fitCs(); requestAnimationFrame(() => requestAnimationFrame(centerMap)); } else { UI.zoomed = true; UI.cs = Math.max(18, Math.min(90, cs() + v * 6)); } render(); };
A.dmview = d => { if (!ST.owner) return; UI.dmView = d && d.v ? d.v === 'dm' : !UI.dmView; UI.mode = null; UI.tgt = null; UI.place = null; cache.speak = ''; render(); renderLog(); toast(UI.dmView ? 'DM view: you see everything.' : fogOn() ? 'Player view: you see what the party sees.' : 'Player view, but fog of war is off, so players see the whole map. Turn it on: DM tab → Map → Fog of war.'); };
A.sel = d => { UI.sel = d.id; render(); };
A.cancel = () => cancelMode();
A.adv = d => { UI.adv = d.v; render(); };
A.atk = d => { const t = tok(d.id); const atk = t.attacks[+d.i]; UI.mode = 'attack'; UI.atk = { casterId: t.id, atk }; UI.tgt = null; render(); };
A.spell = d => {
  const t = tok(d.id), sp = S.SPELLS[d.k];
  if (sp.kind === 'smite') return toast('Tick "Divine Smite on hit" above your weapons, then attack.');
  if (sp.lvl === 0) return beginAct(t.id, sp, 0);
  const opts = R.slotOptions(t, sp);
  if (opts.length === 1 && !sp.types) return beginAct(t.id, sp, opts[0]);
  UI.spellCfg = { id: t.id, k: sp.k, type: sp.type }; render();
};
A.castAt = d => { const sp = S.SPELLS[UI.spellCfg.k]; const L = d.l === 'mi' || d.l === 'free' ? d.l : +d.l; beginAct(d.id, sp, L, { type: UI.spellCfg.type }); };
A.cfgClose = () => { UI.spellCfg = null; render(); };
A.repeat = d => { const t = tok(d.id); const sp = S.SPELLS[t.conc.k]; beginAct(t.id, sp, t.conc.L, { repeat: true }); };
A.feat = d => { const t = tok(d.id); const f = R.features(t).find(x => x.k === d.k); if (!f) return; beginAct(t.id, f, 0); };
A.confirmTargets = () => { const g = UI.tgt; if (!g || !g.picked.length) return; if (g.act.kind === 'cblast') { doAttackC(g.casterId, g.act.w, g.picked.slice()); return; } if (g.act.kind === 'bspell') { castB(g.casterId, g.act.pi, g.picked.slice()); return; } resolveAct(g.casterId, g.act, g.L, g.picked.slice(), null, g.opts); };
A.basic = d => {
  const t0 = tok(d.id), t = clone(t0); const err = spend(t, 'action'); if (err) return toast(err);
  if (d.k === 'dash') t.ts.dash = (t.ts.dash || 0) + 1;
  if (d.k === 'dodge') R.addC(t, 'Dodging');
  let line = '';
  if (d.k === 'hide') { const ck = R.check(t, 'Stealth'); line = ck.text + ' vs DC 15' + (ck.total >= 15 ? ' · Hidden' : ' · seen'); if (ck.total >= 15) R.addC(t, 'Hidden'); }
  saveTok(t0, t);
  logRoll(t.name + ' · ' + ({ dash: 'Dash', dodge: 'Dodge', disengage: 'Disengage', hide: 'Hide', help: 'Help' })[d.k], line ? [line] : [], 'hit', t.id);
};
A.endTurn = () => { if (pausedBlock()) return; nextTurn(); };
A.deathSave = d => { const t0 = tok(d.id), t = clone(t0); const txt = R.deathSave(t); saveTok(t0, t); logRoll(t.name + ' · ' + txt, [], 'hit', t.id); };
A.check = d => { const t = tok(UI.sel); const r = R.check(t, d.k, { adv: UI.adv === 'adv', dis: UI.adv === 'dis' }); logRoll(t.name + ' · ' + r.text, [], 'hit', t.id); };
A.skill = A.check;
A.save = d => { const t = tok(UI.sel); const r = R.save(clone(t), d.k, 0, { adv: UI.adv === 'adv', dis: UI.adv === 'dis' }); logRoll(t.name + ' · ' + r.text.replace(/ vs DC 0.*$/, ''), [], 'hit', t.id); };
A.hp = d => {
  const t0 = tok(UI.sel), t = clone(t0); const amt = Math.max(0, Math.round(+$('#hpAmt').value || 0)); if (!amt) return;
  let line = '';
  if (d.v === 'dmg') { const dm = R.damage(t, [{ amt, type: 'untyped' }]); line = t.name + ' takes ' + dm.taken + ' damage' + (dm.lines.length ? ' · ' + dm.lines.join('; ') : ''); if (dm.concLost) setTimeout(() => afterConc(t.id, dm.concLost), 30); }
  else if (d.v === 'heal') { const g = R.heal(t, amt); line = t.name + ' regains ' + g + ' HP'; }
  else { t.tmp = Math.max(t.tmp || 0, amt); line = t.name + ' has ' + t.tmp + ' temporary HP'; }
  saveTok(t0, t); logRoll(line, [], 'hit', t.id);
};
A.exh = d => { const t0 = tok(UI.sel), t = clone(t0); t.exh = Math.max(0, Math.min(6, (t.exh || 0) + +d.v)); if (t.exh >= 6) t.dead = true; saveTok(t0, t); };
A.condAdd = () => { const t0 = tok(UI.sel), t = clone(t0); const n = $('#condAdd').value; R.addC(t, n); if (n === 'Unconscious') R.addC(t, 'Prone'); saveTok(t0, t); };
A.condDel = d => { const t0 = tok(UI.sel), t = clone(t0); const c = t.conds[+d.i]; t.conds.splice(+d.i, 1); if (c && c.n === 'Raging') { /* rage ended */ } saveTok(t0, t); };
A.rest = d => { const t0 = tok(UI.sel), t = clone(t0); if (d.v === 'long') R.restLong(t); else R.restShort(t); saveTok(t0, t); addLog({ k: 'sys', head: t.name + ' finishes a ' + d.v + ' rest' }); };
A.hitdie = () => { const t0 = tok(UI.sel), t = clone(t0); const g = R.hitDie(t); if (g === null) return toast('No Hit Dice left.'); saveTok(t0, t); logRoll(t.name + ' spends a Hit Die and regains ' + g + ' HP', [], 'hit', t.id); };
A.retire = d => { if (d.v !== 'yes') { UI.confirm = 'retire'; render(); return; } UI.confirm = null; removeTok(UI.sel); };
A.size = d => { if (UI.sel) setSize(UI.sel, d.v); };
A.imgDel = () => { const t0 = tok(UI.sel); if (t0) write('tokens/' + t0.id, 'update', { img: null }); };
A.claim = () => { const t0 = tok(UI.sel); if (!t0 || t0.owner) return; write('tokens/' + t0.id, 'update', { owner: ST.uid }); addLog({ k: 'sys', head: t0.name + ' has joined the table.' }); };
A.release = () => { const t0 = tok(UI.sel); if (t0) write('tokens/' + t0.id, 'update', { owner: '' }); };
A.editPC = () => { const t = tok(UI.sel); openCC(t); };
A.newPC = () => sysC() ? openCG() : sysB() ? openBG() : openCC(null);
A.startCombat = () => startCombat();
A.nextTurn = () => nextTurn();
A.endCombat = () => endCombat();
A.initUp = d => { const c = clone(cb()); const i = +d.i; if (i < 1) return; const cur = c.order[c.idx]; const tmp = c.order[i - 1]; c.order[i - 1] = c.order[i]; c.order[i] = tmp; c.idx = c.order.indexOf(cur); write('table/main', 'update', { combat: c }); };
A.placeMon = () => { const key = $('#monKey').value; if (!key) return toast('Pick a creature first.'); if (key.startsWith('b:')) { const i = +key.slice(2); UI.monKey = key; UI.mode = 'place'; UI.place = { kind: 'bmon', idx: i, rollHp: !!UI.monRoll, side: $('#monSide').value, hidden: !!UI.monHidden, label: BD.monsters[i].n }; render(); return; } if (key.startsWith('c:')) { const i = +key.slice(2); UI.monKey = key; UI.mode = 'place'; UI.place = { kind: 'cmon', idx: i, det: !!UI.monDet, side: $('#monSide').value, hidden: !!UI.monHidden, label: CA.monsters[i].n }; render(); return; } UI.monKey = key; UI.mode = 'place'; UI.place = { kind: 'monster', key, side: $('#monSide').value, rollHp: !!UI.monRoll, hidden: !!UI.monHidden, label: S.MONSTERS[key].n }; render(); };
A.npcToggle = () => { UI.npcOpen = !UI.npcOpen; render(); };
A.placeNpc = () => { const n = clone(UI.npc); if (!R.validDice(n.atkDice)) return toast('Damage dice should look like 1d6+2.'); UI.mode = 'place'; UI.place = { kind: 'custom', data: Object.assign(n, { kind: n.side === 'enemy' ? 'monster' : 'npc' }), side: n.side, label: n.name || 'NPC' }; render(); };
A.toggleHide = () => { const t0 = tok(UI.sel), t = clone(t0); t.hidden = !t.hidden; saveTok(t0, t); };
A.addInit = () => addToInit(UI.sel);
A.sheetRevive = () => { const t0 = tok(UI.sel); if (!t0 || !ST.owner) return; A.revive(); const c = cb(); if (c.on && !c.order.some(o => o.id === t0.id)) addToInit(t0.id); addLog({ k: 'sys', head: '✚ ' + t0.name + ' is brought back to life with 1 HP.' }); render(); };
A.revive = () => { const t0 = tok(UI.sel), t = clone(t0); t.dead = false; t.hp = Math.max(1, t.hp); t.conds = []; t.ds = { s: 0, f: 0 }; saveTok(t0, t); };
function finishBox() {
  const b = UI.box; UI.box = null; if (!b) return;
  const x0 = Math.min(b.a[0], b.b[0]), y0 = Math.min(b.a[1], b.b[1]), x1 = Math.max(b.a[0], b.b[0]), y1 = Math.max(b.a[1], b.b[1]);
  const inside = visible().filter(t => R.cells(t).some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)).map(t => t.id);
  if (x0 === x1 && y0 === y1 && UI.tele) { teleTo(x0, y0); return; }
  if (x0 === x1 && y0 === y1 && !inside.length && !UI.mode) { sendPing(x0, y0); render(); return; }
  if (x0 === x1 && y0 === y1 && inside.length) { const t = tok(inside[inside.length - 1]); UI.tele = t.id; UI.sel = null; UI.multi = []; toast('Click where to put ' + t.name + ' (Esc to cancel).'); render(); return; }
  else UI.multi = Array.from(new Set((UI.multi || []).concat(inside)));
  UI.sel = null; UI.undoDel = null; render();
}
A.multiClear = () => { UI.multi = []; render(); };
A.multiDel = () => {
  const ids = (UI.multi && UI.multi.length ? UI.multi : UI.sel ? [UI.sel] : []).filter(id => tok(id)); if (!ids.length) return;
  UI.undoDel = ids.map(id => clone(tok(id)));
  const c = clone(cb());
  if (c.on) { const curT = c.order[c.idx]; c.order = c.order.filter(o => !ids.includes(o.id)); c.idx = Math.max(0, c.order.indexOf(curT)); if (c.idx < 0) c.idx = 0; UI.undoCombat = clone(cb()); write('table/main', 'update', { combat: c }); } else UI.undoCombat = null;
  ids.forEach(id => write('tokens/' + id, 'delete'));
  if (ids.includes(UI.sel)) UI.sel = null; UI.multi = []; UI.confirm = null;
  toast('Removed ' + ids.length + ' token' + (ids.length > 1 ? 's' : '') + '. Ctrl+Z to undo.'); render();
};
A.undoDel = () => { const list = UI.undoDel; if (!list) return; UI.undoDel = null; list.forEach(t => putTok(t)); if (UI.undoCombat && cb().on) write('table/main', 'update', { combat: UI.undoCombat }); UI.undoCombat = null; toast('Restored ' + list.length + ' token' + (list.length > 1 ? 's' : '') + '.'); render(); };
A.delTok = d => { if (d.v !== 'yes') { UI.confirm = 'del'; render(); return; } UI.confirm = null; removeTok(UI.sel); };
A.loadMap = d => { UI.mapKey = $('#mapKey').value; if (d.v !== 'yes') { UI.confirm = 'map'; render(); return; } UI.confirm = null; const m = makeMap(UI.mapKey); m.rooms = []; m.img = null; const oldImg = mapImg(); setTimeout(() => releaseImg(oldImg), 50); seenLocal = null; shapes().forEach(h => write('tokens/' + h.id, 'delete')); UI.fogUndo = []; write('table/main', 'update', { map: Object.assign(m, { segs: null, dopen: null, lights: null, ceil: m.ceil || null }), fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1, on: true } }); staticKey = ''; UI.cs = 0; UI.zoomed = false; toks().forEach(t => { if (t.x >= m.w || t.y >= m.h || R.blocked(m, t.x, t.y)) { const [x, y] = freeSpot([1, 1], t.sz || 1); const n = clone(t); n.x = x; n.y = y; saveTok(t, n); } }); };
A.showCeil = () => { UI.showCeil = !UI.showCeil; dirty = true; render(); };
A.paint = d => { UI.mode = 'paint'; UI.paint = d.v; render(); };
A.fog = () => { const f = fogCfg(); write('table/main', 'update', { fog: { on: !f.on, range: +f.range || 0, dv: f.dv !== false, seen: f.on ? seenStr() : (f.seen || '') } }); visCache.key = ''; };
A.fogReset = d => { if (d.v !== 'yes') { UI.confirm = 'fogreset'; render(); return; } UI.confirm = null; seenLocal = null; write('table/main', 'update', { fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1 } }); visCache.key = ''; };
A.theme = () => { write('table/main', 'update', { map: { theme: ST.table.map.theme === 'grass' ? 'stone' : 'grass' } }); staticKey = ''; };
A.partyRest = d => { const clLines = []; toks().filter(t => t.kind === 'pc').forEach(t0 => { const t = clone(t0); if (isC(t)) { if (d.v === 'long') CR.nightRest(t); else CR.breather(t); } else if (isB(t)) { if (d.v === 'long') { BR.nightRest(t); if (t.clLast) { if (t.clLast.length) clLines.push(t.name + ': ' + t.clLast.join(' · ')); delete t.clLast; } } else if (CL.on(t)) { CL.fix(t); CL.shortRest(t); } } else if (d.v === 'long') R.restLong(t); else R.restShort(t); saveTok(t0, t); }); addLog({ k: 'sys', head: 'The party takes a ' + d.v + ' rest' }); if (clLines.length) logRoll('Practice pays off? (skills marked before the rest)', clLines, 'hit'); if (!modeOver()) clkAdd(d.v === 'long' ? 480 : (sysC() || sysB() ? 10 : 60)); };
/* ---------- home screen ---------- */
UI.home = true;
const SYSN = { bf: 'Basic Fantasy' };
function renderHome() {
  const el = $('#home'); if (!el) return;
  if (!UI.home || !$('#cc').hidden) { el.hidden = true; return; }
  el.hidden = false;
  const T = ST.table || {}, sys = 'bf', c = cb(), o = T.over, pcs = allToks().filter(t => t.kind === 'pc'), mine = myPCs();
  const card = (title, body) => '<section class="card" style="padding:16px 18px"><h2 style="margin:0 0 8px">' + title + '</h2>' + body + '</section>';
  const camp = T.campaign && T.campaign.name;
  let h = '<div class="sheet" style="width:min(980px,100%);overflow-x:hidden;overflow-y:auto"><div class="hero"><img src="hero.svg" alt="A hooded storyteller with a glowing book leads a party of adventurers down a winding forest trail at dusk"><div class="herotxt"><h2>Trails &amp; Tales</h2><span>co-op tactics for Basic Fantasy</span></div></div><div class="ccbody" style="display:grid;gap:14px">';
  if (ST.owner && UI.nc) { h += newCampaignHtml() + '</div></div>'; setHTML('home', h); return; }
  if (!ST.loaded && ST.live) h += '<p class="muted">Setting up the table…</p>';
  // where things stand
  let st = '<ul class="small" style="margin:0 0 12px;padding-left:18px;line-height:1.7">';
  if (camp) st = st.replace('<ul', '<p style="margin:0 0 6px;font:400 24px var(--title)">' + esc(camp) + '</p><ul');
  st += '<li>Rules: <b>' + SYSN[sys] + '</b></li>';
  st += '<li>Map: <b>' + (T.mode === 'over' && o ? 'Overland travel, day ' + (o.day || 1) : 'Battle map') + '</b>' + (c.on ? ' · <b>a fight is under way</b> (round ' + c.round + ')' : '') + '</li>';
  st += '<li>Characters: ' + (pcs.length ? pcs.map(t => esc(t.name) + (t.dead ? ' (dead)' : '')).join(', ') : '<span class="muted">none yet</span>') + '</li>';
  st += '<li>Creatures on the map: ' + toks().filter(t => t.kind !== 'pc' && !t.dead).length + '</li>';
  { const old = legacyToks(); if (old.length && ST.owner) st += '<li style="color:#f3c08f">' + old.length + ' character' + (old.length > 1 ? 's or creatures' : ' or creature') + ' from the retired rule systems (D&D 5e or Cairn): ' + esc(old.map(t => t.name).slice(0, 8).join(', ')) + (old.length > 8 ? '…' : '') + '. They won\'t work properly under Basic Fantasy. ' + (UI.confirm === 'legacy' ? '<button class="btn sm pri" data-a="legacyDel">Yes, remove them</button> <button class="btn sm" data-a="dgCancel">Keep</button>' : '<button class="btn sm" data-a="legacyAsk">Remove them</button>') + '</li>'; }
  st += '<li>' + (ST.live ? 'Live table: everyone with the link plays together.' : 'Solo: this copy only lives on this device. Click Play online (top right) to play together.') + '</li></ul>';
  st += '<div class="row"><button class="btn pri" data-a="homeClose">' + (toks().length || ST.log.length > 1 ? 'Continue the game' : 'Go to the table') + '</button></div>';
  h += card(ST.owner ? (camp ? 'Current campaign' : 'Your table') : 'Welcome', st);
  if (ST.owner) {
    h += card('New campaign', '<p class="small" style="margin:0 0 10px">Start fresh: name the campaign, then make characters.</p><button class="btn pri" data-a="ncStart">New campaign</button>');
    let g = '<div class="row" style="flex-wrap:wrap"><button class="btn" data-a="homeAdd">Add a character</button><button class="btn" data-a="homeMap" data-v="battle">Battle map</button><button class="btn" data-a="homeMap" data-v="over">Overland map</button></div>';
    g += '<h3>New adventure, same party</h3><p class="small muted" style="margin:0 0 6px">Clears monsters, the log, any fight, the fog and the overland map. Keeps the player characters, fully healed.</p>' + (UI.confirm === 'newgame' ? '<div class="row"><button class="btn sm pri" data-a="newGame" data-v="yes">Yes, start a new adventure</button><button class="btn sm" data-a="newGame" data-v="no">Cancel</button></div>' : '<button class="btn sm" data-a="newGame">Start a new adventure</button>');
    h += card('This campaign', g);
    h += card('Invite your players', '<p class="small" style="margin:0">Use the <b>Share</b> menu on this page and share it with your players as <b>Editors</b>, so they can create characters and act. Each player creates a character, or picks one you made and presses <b>Play this character</b>.</p>');
  } else {
    let p = '';
    if (mine.length) p += '<p class="small" style="margin:0 0 6px">Your characters:</p><div class="row" style="flex-wrap:wrap">' + mine.map(t => '<button class="btn pri" data-a="homePlay" data-id="' + esc(t.id) + '">Play ' + esc(t.name) + '</button>').join('') + '</div>';
    const free = pcs.filter(t => !t.owner && !t.dead);
    if (free.length) p += '<p class="small" style="margin:10px 0 6px">Characters waiting for a player:</p><div class="row" style="flex-wrap:wrap">' + free.map(t => '<button class="btn" data-a="homeClaim" data-id="' + esc(t.id) + '">Play ' + esc(t.name) + '</button>').join('') + '</div>';
    p += '<div class="row" style="margin-top:10px"><button class="btn' + (mine.length ? '' : ' pri') + '" data-a="homeAdd">Create a new character</button></div>';
    h += card('Your character', p);
  }
  h += '<details class="card" style="padding:12px 18px"' + (UI.homeHelp ? ' open' : '') + '><summary data-a="homeHelp" style="cursor:pointer;font:400 22px var(--title)">How to play</summary><div class="small" style="line-height:1.6;margin-top:8px">' +
    '<p><b>Moving around the map.</b> On a computer, scroll the mouse wheel to zoom and drag to pan. On a phone, pinch to zoom and drag with one finger. Tap a token to select it, then tap a square to move it. Right-click a token (or press and hold on a phone) for its menu: rename, hide, size, lock, copy, delete, and <b>Height</b> for flying.</p>' +
    '<p><b>Your turn in a fight.</b> Select your character and tap squares to plot a route: the line shows feet used and feet left, and you can turn corners. Tap the last point again to walk it; long-press (or right-click) clears it. The <b>Turn</b> tab shows what you can do right now: attacks, spells, saves. Pick one, then tap the target. The <b>Sheet</b> tab holds everything else about your character, and <b>Books</b> has the Basic Fantasy rules.</p>' +
    '<p><b>Flying.</b> A creature that can fly (wings, or a Fly or Levitate spell) can rise in 5 ft steps from its token menu. Height counts toward distance: a creature 10 ft up is out of reach of a sword on the ground. The <b>Ruler</b> on the left measures across and up.</p>' +
    '<p><b>Talking and dice.</b> Type in the box at the bottom right; the dice buttons under it roll for you. You can also type <b>/r</b> and a roll, like <b>/r 2d6+3</b>. Everything said and rolled goes to the log.</p>' +
    (ST.owner ? '<p><b>Running the game (DM).</b> The <b>DM</b> tab adds creatures, paints the map, rolls initiative, and handles light, time, treasure and fog of war. Under <b>DM → Map → Fog of war</b>, turn off <b>Remember explored areas</b> if players should only see what they can see right now. Under <b>DM → Encounter → Living world</b>, monsters can take their own turns by the book; set each one\'s tactics from its token menu. Press <b>Space</b> to pause the whole game for everyone (and again to resume), and <b>V</b> to flip between DM view and Player view. <b>Shift-click</b> any token, then click a square, to put it there instantly (Esc cancels). Hold <b>Shift</b> and drag to select several tokens, then press <b>Delete</b> (Ctrl+Z undoes). The <b>Maps</b> tab switches maps and the overland map (travel by 6-mile hexes and the day clock). At the end of a session, the <b>Session summary</b> tab writes up what happened from the chat.</p>' : '') +
    '</div></details>';
  h += '</div></div>';
  setHTML('home', h);
}
const SYSD = {
  '5e': 'The 2024 fifth edition rules from the System Reference Document 5.2: classes, species, spells and monsters, with full turn economy.',
  cairn: 'A light, deadly game of exploration: three attributes, no classes, attacks always hit, inventory slots and Fatigue, and Warden\'s Guide wilderness procedures.',
  bf: 'Classic old-school fantasy: race and class, d20 versus Armor Class, five saving throws, initiative rerolled every round, prepared spells.'
};
function newCampaignHtml() {
  const g = UI.nc, pcs = toks().filter(t => t.kind === 'pc');
  let b = '<section class="card" style="padding:16px 18px"><h2 style="margin:0 0 6px">New campaign</h2><nav class="steps" style="padding:0 0 10px;border:0">' + [['Name', 0], ['Start', 2]].map(([n, i], j) => '<button data-a="ncStep" data-v="' + i + '" aria-current="' + (g.step === i) + '">' + (j + 1) + '. ' + n + '</button>').join('') + '</nav>';
  if (g.step === 0) b += '<label class="f">Campaign name<input type="text" id="ncName" data-c="ncName" value="' + esc(g.name) + '" maxlength="60" placeholder="e.g. The Sunless Marches"></label><div class="row" style="margin-top:12px"><button class="btn pri" data-a="ncStep" data-v="2">Next</button><button class="btn" data-a="ncCancel">Cancel</button></div>';
  else if (g.step === 1) b += '<div class="choices">' + Object.keys(SYSN).map(k => '<button class="choice" data-a="ncSys" data-v="' + k + '" aria-pressed="' + (g.sys === k) + '"><b>' + SYSN[k] + '</b><span>' + esc(SYSD[k]) + '</span></button>').join('') + '</div><div class="row" style="margin-top:12px"><button class="btn" data-a="ncStep" data-v="0">Back</button><button class="btn pri" data-a="ncStep" data-v="2"' + (g.sys ? '' : ' disabled') + '>Next</button></div>';
  else b += '<p style="margin:0 0 8px"><b>' + esc(g.name) + '</b> · ' + SYSN[g.sys] + '</p><p class="small muted" style="margin:0 0 10px">Starting a new campaign clears the table: monsters, the log, any fight, the fog and the overland map' + (pcs.length ? ', <b style="color:#f3a08f">and the ' + pcs.length + ' current character' + (pcs.length > 1 ? 's' : '') + ' (' + esc(pcs.map(t => t.name).join(', ')) + ')</b>' : '') + '. Then you\'ll make the first character.</p><div class="row"><button class="btn" data-a="ncStep" data-v="1">Back</button><button class="btn pri" data-a="ncGo">Start the campaign</button></div>';
  return b + '</section>';
}
A.ncStart = () => { UI.nc = { step: 0, name: '', sys: 'bf' }; render(); setTimeout(() => { const i = $('#ncName'); if (i) i.focus(); }, 30); };
A.ncCancel = () => { UI.nc = null; render(); };
A.ncStep = d => { if (+d.v === 1) d = { v: 2 }; UI.nc.sys = 'bf'; const i = $('#ncName'); if (i) UI.nc.name = i.value.slice(0, 60); if (+d.v > 0 && !UI.nc.name.trim()) { toast('Give the campaign a name.'); return; } if (+d.v > 1 && !UI.nc.sys) { toast('Choose a game system.'); return; } UI.nc.step = +d.v; render(); };
A.ncSys = d => { UI.nc.sys = d.v; render(); };
A.ncGo = async () => {
  const g = UI.nc; if (!g || !g.name.trim() || !g.sys) return;
  UI.nc = null; UI.multi = []; UI.undoDel = null; UI.mode = null; UI.sel = null; UI.confirm = null;
  toks().forEach(t => write('tokens/' + t.id, 'delete')); props().forEach(p => write('tokens/' + p.id, 'delete')); handouts().forEach(h => write('tokens/' + h.id, 'delete')); shapes().forEach(h => write('tokens/' + h.id, 'delete'));
  seenLocal = null;
  write('table/main', 'update', { system: g.sys, recapAt: 0, campaign: { name: g.name.trim(), started: Date.now() }, combat: { on: false, order: [], idx: 0, round: 1 }, mode: 'battle', over: null, fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1, on: true }, bfDeath: 'dead' });
  await A.clearLog({ v: 'yes' });
  addLog({ k: 'sys', head: 'A new campaign begins: ' + g.name.trim() + ' (' + SYSN[g.sys] + ').' });
  UI.home = false; UI.tab = 'dm'; render();
  setTimeout(() => A.newPC(), 60);
};
A.home = () => { UI.home = true; render(); };
A.homeClose = () => { UI.home = false; UI.confirm = null; render(); };
A.homeHelp = () => { UI.homeHelp = !UI.homeHelp; const d = document.querySelector('#home details'); if (d) { d.open = UI.homeHelp; if (UI.homeHelp) setTimeout(() => d.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); } };
A.homeAdd = () => { UI.home = false; A.newPC(); render(); };
A.homeMap = d => { UI.home = false; A.mode(d); render(); };
A.homePlay = d => { UI.home = false; UI.sel = d.id; UI.tab = ''; render(); };
A.homeClaim = d => { UI.sel = d.id; A.claim(); UI.home = false; UI.tab = 'sheet'; render(); };
function sysLabel(t) { return isB(t) && CL.on(t) ? 'Trails & Tales · ' + BR.RACES[t.race].n : isB(t) ? 'Basic Fantasy · ' + BR.RACES[t.race].n + ' ' + BR.CLASSES[t.cls].n + ' ' + BR.lvl(t) : isC(t) ? 'Cairn · ' + (t.bgName || '') : 'D&D 5e · ' + ((S.CLASSES[t.cls] || {}).n || '') + ' ' + (t.lvl || ''); }
function partyDMHtml() {
  const pcs = allToks().filter(t => t.kind === 'pc');
  let h = '<h2>Characters</h2>';
  h += pcs.length ? '<div class="log">' + pcs.map(t => '<div class="le" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:150px"><b>' + esc(t.name) + '</b>' + (t.dead ? ' <span class="small" style="color:#f3a08f">(dead)</span>' : '') + '<span class="l" style="display:block">' + esc(sysLabel(t)) + ' · ' + (t.hire ? 'hireling of ' + esc((tok(t.hire.by) || {}).name || '?') : t.owner ? (t.owner === ST.uid ? 'played by you' : 'claimed by a player') : 'not claimed') + '</span></span><button class="btn sm" data-a="sel" data-id="' + esc(t.id) + '">Select</button>' + (UI.confirm === 'rm:' + t.id ? '<button class="btn sm pri" data-a="rmPC" data-id="' + esc(t.id) + '" data-v="yes">Really remove?</button><button class="btn sm" data-a="rmPC" data-id="' + esc(t.id) + '" data-v="no">Keep</button>' : '<button class="btn sm" data-a="rmPC" data-id="' + esc(t.id) + '" aria-label="Remove ' + esc(t.name) + '">Remove</button>') + '</div>').join('') + '</div>' : '<p class="small muted" style="margin:0">No characters yet.</p>';
  h += '<div class="row" style="margin-top:8px"><button class="btn pri" data-a="newPC">Add a character</button><span class="small muted">uses this campaign\'s rules: ' + SYSN[(ST.table && ST.table.system) || '5e'] + '</span></div>';
  return h;
}
A.rmPC = d => { if (d.v === 'no') { UI.confirm = null; render(); return; } if (d.v !== 'yes') { UI.confirm = 'rm:' + d.id; render(); return; } UI.confirm = null; const t = tok(d.id); if (!t) return; removeTok(t.id); addLog({ k: 'sys', head: t.name + ' leaves the table.' }); render(); };
A.newGame = async d => {
  if (d.v === 'no') { UI.confirm = null; render(); return; }
  if (d.v !== 'yes') { UI.confirm = 'newgame'; render(); return; }
  UI.confirm = null; UI.multi = []; UI.undoDel = null; UI.mode = null; UI.sel = null;
  toks().filter(t => t.kind !== 'pc').forEach(t => write('tokens/' + t.id, 'delete'));
  props().forEach(p => write('tokens/' + p.id, 'delete')); shapes().forEach(p => write('tokens/' + p.id, 'delete'));
  const start = firstFloor(); const placed = [];
  toks().filter(t => t.kind === 'pc').forEach(t0 => {
    const t = clone(t0); t.dead = false; t.conds = []; t.ts = R.freshTs(); t.tmp = 0; t.conc = null;
    if (isB(t)) { BR.nightRest(t); t.hp = t.maxHp; t.subDmg = 0; t.killDmg = 0; t.knocked = false; }
    else if (isC(t)) { t.deprived = false; t.fatigue = 0; CR.recoverAttrs(t); t.hp = t.maxHp; }
    else { try { R.restLong(t); } catch (e) { /* older sheet */ } t.hp = t.maxHp; t.exh = 0; t.ds = { s: 0, f: 0 }; }
    t.hp = Math.max(1, t.hp);
    const occ = R.occ(placed); const m = ST.table.map; let spot = null;
    for (let r = 0; r < 12 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) { const x = start[0] + dx, y = start[1] + dy; if (x >= 0 && y >= 0 && x < m.w && y < m.h && R.cells({ x, y, sz: t.sz || 1 }).every(([a, b]) => !R.blocked(m, a, b) && !occ[a + ',' + b])) spot = [x, y]; }
    if (spot) { t.x = spot[0]; t.y = spot[1]; }
    placed.push(t); saveTok(t0, t);
  });
  seenLocal = null;
  write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1 }, mode: 'battle', over: null, fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1, on: true } });
  await A.clearLog({ v: 'yes' });
  addLog({ k: 'sys', head: 'A new adventure begins.' });
  UI.tab = 'dm'; render(); toast('New adventure started.');
};
A.clearLog = async d => {
  if (d.v !== 'yes') { UI.confirm = 'clearlog'; render(); renderLog(); return; } UI.confirm = null;
  const ids = ST.log.map(e => e.id); ST.log = []; ST.secret = []; renderLog();
  if (ST.live) { try { const snap = await ST.db.collection('log').limit(1000).get(); await Promise.all(snap.docs.map(doc => ST.db.doc('log/' + doc.id).delete())); ST.log = []; renderLog(); } catch (e) { toast('Couldn\'t clear the whole log.'); } }
  else saveLocal();
  void ids;
};

$('#composer').addEventListener('submit', e => {
  e.preventDefault();
  const txt = $('#say').value.trim(); if (!txt) return;
  const as = $('#speakAs').value || 'ooc';
  const who = (as.includes(':') ? (tok(as.split(':')[1]) || {}).name : null) || (isDM() ? 'DM' : 'Player');
  const m = /^\/r(?:oll)?\s+(.+)$/i.exec(txt);
  if (m) {
    const expr = m[1].replace(/\s+/g, '');
    if (!R.validDice(expr)) { toast('Try something like /r 2d6+3'); return; }
    const r = R.roll(expr);
    addLog({ k: 'dice', head: who + ' rolls ' + expr + ': ' + r.raw, lines: [r.rolls.length ? '[' + r.rolls.join(', ') + ']' : ''], secret: as === 'secret' });
  } else if (as === 'narr') addLog({ k: 'narr', text: txt });
  else if (as === 'secret') addLog({ k: 'ooc', who: 'Note to self', text: txt, secret: true });
  else if (as.startsWith('npc:') || as.startsWith('say:')) { const me = /^\/(?:e|me)\s+(.+)$/i.exec(txt); addLog({ k: as.startsWith('npc:') ? 'npc' : 'say', who, text: me ? me[1] : txt, emote: !!me, tok: as.split(':')[1] }); }
  else addLog({ k: 'ooc', who: isDM() ? 'DM' : (myPCs()[0] ? myPCs()[0].name : 'Player'), text: txt });
  $('#say').value = '';
});

/* ================= character creator ================= */
const STEPS = ['Class', 'Origin', 'Abilities', 'Skills', 'Gear', 'Spells', 'Review'];
const COLORS = ['#3fa796', '#4f86c6', '#c27c3a', '#b04f7a', '#6f9e3f', '#8f6bd6', '#c9a227', '#9aa3a8'];
function defaultCC() {
  return { name: '', color: COLORS[0], cls: null, lvl: 1, bg: null, boostMode: '21', b2: null, b1: null, species: null, anc: 'red', giant: 'stone', humanFeat: 'tough', keen: 'Perception', humanSkill: null,
    method: 'array', arr: { str: null, dex: null, con: null, int: null, wis: null, cha: null }, pbuy: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 }, manual: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    skills: [], expertise: [], style: null, armor: 'none', shield: false, weapons: [], cantrips: [], spells: [], miCantrips: [], miSpell: null };
}
function openCC(t) { UI.cc = t && t.cc ? clone(t.cc) : defaultCC(); UI.ccFor = t ? t.id : null; UI.ccStep = t ? 6 : 0; $('#cc').hidden = false; renderCC(); }
function closeCC() { $('#cc').hidden = true; UI.cc = null; UI.cg = null; UI.bg = null; }
const PB_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
function ccBase(cc) { return cc.method === 'array' ? Object.fromEntries(S.AB.map(a => [a, cc.arr[a] || 8])) : cc.method === 'buy' ? clone(cc.pbuy) : clone(cc.manual); }
function ccBoost(cc) {
  const bg = S.BACKGROUNDS[cc.bg]; const o = {}; if (!bg) return o;
  if (cc.boostMode === '111') bg.abil.forEach(a => { o[a] = 1; });
  else { if (cc.b2) o[cc.b2] = 2; if (cc.b1 && cc.b1 !== cc.b2) o[cc.b1] = (o[cc.b1] || 0) + 1; }
  return o;
}
function ccMI(cc) { const bgF = cc.bg ? S.BACKGROUNDS[cc.bg].feat : null; if (bgF && bgF.startsWith('mi_')) return bgF; if (cc.species === 'human' && cc.humanFeat && cc.humanFeat.startsWith('mi_')) return cc.humanFeat; return null; }
function ccSpec(cc) {
  const extra = [];
  if (cc.species === 'human' && cc.humanSkill) extra.push(cc.humanSkill);
  if (cc.species === 'elf' && cc.keen) extra.push(cc.keen);
  return { name: cc.name.trim() || 'Adventurer', color: cc.color, cls: cc.cls, lvl: cc.lvl, species: cc.species, bg: cc.bg, anc: cc.anc, giant: cc.giant,
    humanFeat: cc.species === 'human' ? cc.humanFeat : null, base: ccBase(cc), boost: ccBoost(cc), skills: cc.skills.concat(extra), expertise: cc.expertise, style: cc.style,
    armor: cc.armor, shield: cc.shield, weapons: cc.weapons, cantrips: cc.cantrips, spells: cc.spells, miCantrips: ccMI(cc) ? cc.miCantrips : [], miSpell: ccMI(cc) ? cc.miSpell : null, owner: ST.uid };
}
function classSpells(cls, lv) { return Object.values(S.SPELLS).filter(s => s.cls.includes(cls) && s.lvl === lv); }
function ccAuto(cc) { const a = []; if (cc.cls === 'ranger') a.push('hunters_mark'); if (cc.cls === 'paladin' && cc.lvl >= 2) a.push('divine_smite'); return a; }
function ccLimits(cc) {
  const c = S.CLASSES[cc.cls] || {}; const i = cc.lvl - 1;
  return { cantrips: c.cantrips ? c.cantrips[i] : 0, prep: c.prep ? c.prep[i] : 0, maxL: cc.cls ? R.maxSpellLvl(cc.cls, cc.lvl) : 0,
    skills: c.skills ? c.skills[0] : 0, exp: cc.cls === 'rogue' ? 2 : (cc.cls === 'bard' && cc.lvl >= 2 ? 2 : 0), style: cc.cls === 'fighter' || ((cc.cls === 'paladin' || cc.cls === 'ranger') && cc.lvl >= 2) };
}
function ccProblems(cc) {
  const p = [], L = ccLimits(cc);
  if (!cc.cls) p.push('Choose a class.');
  if (!cc.bg) p.push('Choose a background.');
  if (!cc.species) p.push('Choose a species.');
  if (cc.bg && cc.boostMode === '21' && (!cc.b2 || !cc.b1 || cc.b1 === cc.b2)) p.push('Pick +2 and +1 abilities from your background.');
  if (cc.method === 'array' && S.AB.some(a => !cc.arr[a])) p.push('Assign all six standard-array scores.');
  if (cc.method === 'buy') { const spent = S.AB.reduce((s, a) => s + PB_COST[cc.pbuy[a]], 0); if (spent > 27) p.push('Point buy is over 27 points.'); }
  if (cc.cls && cc.skills.length !== L.skills) p.push('Choose ' + L.skills + ' class skills (' + cc.skills.length + ' chosen).');
  if (cc.species === 'human' && !cc.humanSkill) p.push('Choose your Skillful bonus skill.');
  if (L.exp && cc.expertise.length !== L.exp) p.push('Choose ' + L.exp + ' Expertise skills.');
  if (L.style && !cc.style) p.push('Choose a Fighting Style.');
  if (cc.cls && !cc.weapons.length && !['monk'].includes(cc.cls)) p.push('Pick at least one weapon.');
  if (L.cantrips && cc.cantrips.length !== L.cantrips) p.push('Choose ' + L.cantrips + ' cantrips (' + cc.cantrips.length + ' chosen).');
  if (L.prep && cc.spells.length !== L.prep) p.push('Prepare ' + L.prep + ' spells (' + cc.spells.length + ' chosen).');
  if (ccMI(cc) && (cc.miCantrips.length !== 2 || !cc.miSpell)) p.push('Pick 2 cantrips and 1 level 1 spell for Magic Initiate.');
  return p;
}
function ccStepDone(cc, i) {
  const L = ccLimits(cc);
  if (i === 0) return !!cc.cls;
  if (i === 1) return !!cc.bg && !!cc.species && (cc.boostMode === '111' || (cc.b2 && cc.b1 && cc.b1 !== cc.b2));
  if (i === 2) return cc.method !== 'array' || S.AB.every(a => cc.arr[a]);
  if (i === 3) return cc.cls && cc.skills.length === L.skills && (!L.exp || cc.expertise.length === L.exp) && (!L.style || cc.style) && (cc.species !== 'human' || cc.humanSkill);
  if (i === 4) return cc.weapons.length > 0 || cc.cls === 'monk';
  if (i === 5) return (!L.cantrips || cc.cantrips.length === L.cantrips) && (!L.prep || cc.spells.length === L.prep) && (!ccMI(cc) || (cc.miCantrips.length === 2 && cc.miSpell));
  return ccProblems(cc).length === 0;
}
function choice(attr, v, on, title, sub) { return '<button class="choice" data-a="cc" data-f="' + attr + '" data-v="' + esc(v) + '" aria-pressed="' + on + '"><b>' + esc(title) + '</b><span>' + esc(sub || '') + '</span></button>'; }
function pick(f, v, on, label, sub, dis) { return '<label class="pick' + (dis ? ' dis' : '') + '"><input type="checkbox" data-c="ccPick" data-f="' + f + '" data-v="' + esc(v) + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><span>' + esc(label) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></label>'; }
function renderCC() {
  const cc = UI.cc; if (!cc) return; const st = UI.ccStep; const L = ccLimits(cc);
  let b = '';
  if (st === 0) {
    b += '<div class="grid2"><label class="f">Character name<input type="text" id="ccName" value="' + esc(cc.name) + '" data-c="ccName" maxlength="40" placeholder="e.g. Brakka Stonefist"></label><label class="f">Level<select id="ccLvl" data-c="ccLvl">' + [1, 2, 3, 4, 5].map(l => '<option' + (cc.lvl === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div>';
    b += '<h3>Token colour</h3><div class="swatches">' + COLORS.map(c => '<button data-a="cc" data-f="color" data-v="' + c + '" aria-pressed="' + (cc.color === c) + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>').join('') + '</div>';
    b += '<h3>Class</h3><div class="choices">' + Object.keys(S.CLASSES).map(k => { const c = S.CLASSES[k]; return choice('cls', k, cc.cls === k, c.n, 'd' + c.hd + ' · ' + S.AB_NAME[c.prim] + '. ' + c.blurb); }).join('') + '</div>';
  } else if (st === 1) {
    b += '<h3>Background (sets your ability boosts and origin feat)</h3><div class="choices">' + Object.keys(S.BACKGROUNDS).map(k => { const g = S.BACKGROUNDS[k]; return choice('bg', k, cc.bg === k, g.n, g.abil.map(a => a.toUpperCase()).join(', ') + ' · ' + g.skills.join(', ') + ' · ' + S.FEATS[g.feat].n); }).join('') + '</div>';
    if (cc.bg) {
      const g = S.BACKGROUNDS[cc.bg];
      b += '<h3>Ability boosts</h3><div class="row"><div class="seg">' + [['21', '+2 / +1'], ['111', '+1 / +1 / +1']].map(([v, n]) => '<button data-a="cc" data-f="boostMode" data-v="' + v + '" aria-pressed="' + (cc.boostMode === v) + '">' + n + '</button>').join('') + '</div>';
      if (cc.boostMode === '21') b += '<label class="f">+2 to<select data-c="ccSel" data-f="b2" id="ccB2"><option value="">—</option>' + g.abil.map(a => '<option value="' + a + '"' + (cc.b2 === a ? ' selected' : '') + '>' + S.AB_NAME[a] + '</option>').join('') + '</select></label><label class="f">+1 to<select data-c="ccSel" data-f="b1" id="ccB1"><option value="">—</option>' + g.abil.filter(a => a !== cc.b2).map(a => '<option value="' + a + '"' + (cc.b1 === a ? ' selected' : '') + '>' + S.AB_NAME[a] + '</option>').join('') + '</select></label>';
      b += '</div>';
    }
    b += '<h3>Species</h3><div class="choices">' + Object.keys(S.SPECIES).map(k => { const s = S.SPECIES[k]; return choice('species', k, cc.species === k, s.n, s.size + ' · speed ' + s.speed + ' ft · ' + s.traits.slice(0, 2).join(', ')); }).join('') + '</div>';
    if (cc.species === 'dragonborn') b += '<label class="f" style="margin-top:10px">Draconic ancestry<select data-c="ccSel" data-f="anc" id="ccAnc">' + Object.keys(S.DRAGON).map(k => '<option value="' + k + '"' + (cc.anc === k ? ' selected' : '') + '>' + cap(k) + ' (' + S.DRAGON[k] + ')</option>').join('') + '</select></label>';
    if (cc.species === 'goliath') b += '<label class="f" style="margin-top:10px">Giant ancestry<select data-c="ccSel" data-f="giant" id="ccGiant">' + Object.keys(S.GIANT).map(k => '<option value="' + k + '"' + (cc.giant === k ? ' selected' : '') + '>' + S.GIANT[k].n + ': ' + S.GIANT[k].d + '</option>').join('') + '</select></label>';
    if (cc.species === 'human') { const bgF = cc.bg ? S.BACKGROUNDS[cc.bg].feat : ''; b += '<label class="f" style="margin-top:10px">Versatile: extra origin feat<select data-c="ccSel" data-f="humanFeat" id="ccHF">' + Object.keys(S.FEATS).filter(k => k !== bgF && !(bgF.startsWith('mi_') && k.startsWith('mi_'))).map(k => '<option value="' + k + '"' + (cc.humanFeat === k ? ' selected' : '') + '>' + S.FEATS[k].n + ': ' + S.FEATS[k].d + '</option>').join('') + '</select></label>'; }
    if (cc.species === 'elf') b += '<label class="f" style="margin-top:10px">Keen Senses skill<select data-c="ccSel" data-f="keen" id="ccKeen">' + ['Insight', 'Perception', 'Survival'].map(k => '<option' + (cc.keen === k ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></label>';
  } else if (st === 2) {
    b += '<div class="seg">' + [['array', 'Standard array'], ['buy', 'Point buy'], ['manual', 'Rolled / manual']].map(([v, n]) => '<button data-a="cc" data-f="method" data-v="' + v + '" aria-pressed="' + (cc.method === v) + '">' + n + '</button>').join('') + '</div>';
    const boost = ccBoost(cc), base = ccBase(cc);
    if (cc.method === 'buy') b += '<p class="small muted">Points spent: ' + S.AB.reduce((s, a) => s + PB_COST[cc.pbuy[a]], 0) + ' / 27</p>';
    else if (cc.method === 'array') b += '<p class="small muted">Assign 15, 14, 13, 12, 10 and 8, once each.' + (cc.cls ? ' ' + S.CLASSES[cc.cls].n + 's lean on ' + S.AB_NAME[S.CLASSES[cc.cls].prim] + '.' : '') + '</p>';
    else b += '<p class="small muted">Enter scores you rolled at the table (3–18).</p>';
    b += '<div class="abtbl">' + S.AB.map(a => {
      let ctl;
      if (cc.method === 'array') { const used = S.AB.filter(x => x !== a).map(x => cc.arr[x]); ctl = '<select data-c="ccArr" data-f="' + a + '" id="ccArr-' + a + '" aria-label="' + S.AB_NAME[a] + '"><option value="">—</option>' + [15, 14, 13, 12, 10, 8].filter(v => !used.includes(v) || cc.arr[a] === v).map(v => '<option' + (cc.arr[a] === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select>'; }
      else if (cc.method === 'buy') ctl = '<div class="row" style="justify-content:center"><button class="btn sm" data-a="ccBuy" data-f="' + a + '" data-v="-1" aria-label="Lower ' + S.AB_NAME[a] + '">−</button><span>' + cc.pbuy[a] + '</span><button class="btn sm" data-a="ccBuy" data-f="' + a + '" data-v="1" aria-label="Raise ' + S.AB_NAME[a] + '">+</button></div>';
      else ctl = '<input type="number" min="3" max="18" value="' + cc.manual[a] + '" data-c="ccMan" data-f="' + a + '" id="ccMan-' + a + '" style="width:100%" aria-label="' + S.AB_NAME[a] + '">';
      const fin = Math.min(20, base[a] + (boost[a] || 0));
      return '<div><b>' + a.toUpperCase() + '</b>' + ctl + '<span class="fin">' + fin + '</span><span class="small muted">' + R.sgn(R.mod(fin)) + (boost[a] ? ' (incl. +' + boost[a] + ')' : '') + '</span></div>';
    }).join('') + '</div>';
  } else if (st === 3) {
    if (!cc.cls) b += '<p>Choose a class first.</p>';
    else {
      const bgSk = cc.bg ? S.BACKGROUNDS[cc.bg].skills : [];
      b += '<h3>Class skills · choose ' + L.skills + ' (' + cc.skills.length + ' chosen)</h3><div class="picks">' + S.CLASSES[cc.cls].skills[1].map(s => { const fromBg = bgSk.includes(s); return pick('skills', s, cc.skills.includes(s) || fromBg, s, fromBg ? 'from background' : S.AB_NAME[S.SKILLS[s]], fromBg || (!cc.skills.includes(s) && cc.skills.length >= L.skills)); }).join('') + '</div>';
      if (bgSk.length) b += '<p class="small muted">Background skills: ' + esc(bgSk.join(', ')) + (cc.species === 'elf' ? ' · Keen Senses: ' + esc(cc.keen) : '') + '</p>';
      if (cc.species === 'human') b += '<label class="f">Skillful: one extra skill<select data-c="ccSel" data-f="humanSkill" id="ccHS"><option value="">—</option>' + Object.keys(S.SKILLS).filter(s => !bgSk.includes(s) && !cc.skills.includes(s)).map(s => '<option' + (cc.humanSkill === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label>';
      if (L.exp) { const have = bgSk.concat(cc.skills, cc.humanSkill ? [cc.humanSkill] : [], cc.species === 'elf' ? [cc.keen] : []); b += '<h3>Expertise · choose ' + L.exp + '</h3><div class="picks">' + have.map(s => pick('expertise', s, cc.expertise.includes(s), s, 'double proficiency', !cc.expertise.includes(s) && cc.expertise.length >= L.exp)).join('') + '</div>'; }
      if (L.style) b += '<h3>Fighting Style</h3><div class="choices">' + Object.keys(S.STYLES).map(k => choice('style', k, cc.style === k, S.STYLES[k].n, S.STYLES[k].d)).join('') + '</div>';
    }
  } else if (st === 4) {
    if (!cc.cls) b += '<p>Choose a class first.</p>';
    else {
      const c = S.CLASSES[cc.cls];
      b += '<div class="grid2"><label class="f">Armor<select data-c="ccSel" data-f="armor" id="ccArmor">' + Object.values(S.ARMOR).filter(a => a.cat === 'none' || c.armor.includes(a.cat)).map(a => '<option value="' + a.k + '"' + (cc.armor === a.k ? ' selected' : '') + '>' + a.n + (a.cat !== 'none' ? ' (AC ' + a.ac + (a.cap === null ? ' + Dex' : a.cap ? ' + Dex max 2' : '') + ')' : '') + '</option>').join('') + '</select></label>';
      b += c.armor.includes('shield') ? '<label class="pick" style="align-self:end"><input type="checkbox" class="tg" data-c="ccShield"' + (cc.shield ? ' checked' : '') + '>Shield (+2 AC)</label>' : '<span></span>';
      b += '</div><h3>Weapons · up to 4 (' + cc.weapons.length + ' chosen)</h3><div class="picks">' + Object.values(S.WEAPONS).sort((a, b2) => (R.profWeapon(cc.cls, b2) - R.profWeapon(cc.cls, a))).map(w => { const prof = R.profWeapon(cc.cls, w); return pick('weapons', w.k, cc.weapons.includes(w.k), w.n + (prof ? '' : ' (not proficient)'), w.dice + ' ' + w.type + (w.props.length ? ' · ' + w.props.join(', ') : '') + (c.mastery ? ' · ' + w.mastery : ''), !cc.weapons.includes(w.k) && cc.weapons.length >= 4); }).join('') + '</div>';
      if (cc.cls === 'monk') b += '<p class="small muted">Monks fight unarmored. Simple and Light martial melee weapons use your Martial Arts die.</p>';
    }
  } else if (st === 5) {
    const mi = ccMI(cc);
    if (!L.cantrips && !L.prep && !mi) b += '<p>' + (cc.cls ? S.CLASSES[cc.cls].n + 's don\'t cast spells at this level.' : 'Choose a class first.') + ' Move on to Review.</p>';
    if (L.cantrips) b += '<h3>Cantrips · choose ' + L.cantrips + ' (' + cc.cantrips.length + ')</h3><div class="picks">' + classSpells(cc.cls, 0).map(s => pick('cantrips', s.k, cc.cantrips.includes(s.k), s.n, spellSub(s), !cc.cantrips.includes(s.k) && cc.cantrips.length >= L.cantrips)).join('') + '</div>';
    if (L.prep) {
      const auto = ccAuto(cc);
      b += '<h3>Prepared spells · choose ' + L.prep + ' (' + cc.spells.length + ')' + (auto.length ? ' · always prepared: ' + auto.map(k => S.SPELLS[k].n).join(', ') : '') + '</h3>';
      for (let lv = 1; lv <= L.maxL; lv++) b += '<p class="small muted" style="margin:8px 0 4px">Level ' + lv + '</p><div class="picks">' + classSpells(cc.cls, lv).filter(s => !auto.includes(s.k)).map(s => pick('spells', s.k, cc.spells.includes(s.k), s.n, spellSub(s), !cc.spells.includes(s.k) && cc.spells.length >= L.prep)).join('') + '</div>';
    }
    if (mi) {
      const list = S.FEATS[mi].list;
      b += '<h3>' + esc(S.FEATS[mi].n) + ' · 2 cantrips and 1 level 1 spell (free once per long rest)</h3><div class="picks">' + classSpells(list, 0).map(s => pick('miCantrips', s.k, cc.miCantrips.includes(s.k), s.n, spellSub(s), !cc.miCantrips.includes(s.k) && cc.miCantrips.length >= 2)).join('') + '</div><div class="picks" style="margin-top:6px">' + classSpells(list, 1).map(s => pick('miSpell', s.k, cc.miSpell === s.k, s.n, spellSub(s), false)).join('') + '</div>';
    }
    b += '<p class="small muted">This prototype carries the combat-ready part of the SRD spell list. Roleplay any other spell with the DM.</p>';
  } else {
    const probs = ccProblems(cc);
    if (cc.cls && cc.species && cc.bg) {
      const t = R.buildPC(ccSpec(cc));
      b += '<div class="grid2"><div class="card"><h2 style="margin:0">' + esc(t.name) + '</h2><p class="muted small" style="margin:2px 0 8px">Level ' + t.lvl + ' ' + esc(S.SPECIES[t.species].n) + ' ' + esc(S.CLASSES[t.cls].n) + ' · ' + esc(S.BACKGROUNDS[t.bg].n) + '</p><div class="kv"><div><b>' + t.ac + '</b><span>AC</span></div><div><b>' + t.maxHp + '</b><span>HP</span></div><div><b>' + t.speed + '</b><span>Speed</span></div></div><div class="stats">' + S.AB.map(a => '<div style="background:var(--p3);border-radius:8px;padding:5px 0"><b>' + a.toUpperCase() + '</b>' + t.abil[a] + '</div>').join('') + '</div></div>';
      b += '<div class="card"><h3 style="margin-top:0">Attacks</h3>' + t.attacks.map(a => '<div class="small">' + esc(a.n) + ' ' + R.sgn(a.bonus) + ', ' + esc(a.dice) + (a.mod ? R.sgn(a.mod) : '') + ' ' + esc(a.type) + '</div>').join('') + (t.spells.length || t.miSpells.length ? '<h3>Spells' + (t.dc ? ' · DC ' + t.dc + ', ' + R.sgn(t.satk) : '') + '</h3><div class="small">' + t.spells.concat(t.miSpells).map(k => esc(S.SPELLS[k].n)).join(', ') + '</div>' : '') + '<h3>Features</h3><div class="small">' + esc(t.features.concat(t.feats.map(f => S.FEATS[f].n)).join(' · ')) + '</div></div></div>';
    }
    b += probs.length ? '<div class="probs" style="margin-top:12px"><b>Still to do:</b><ul>' + probs.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul></div>' : '<p style="margin-top:12px">Ready for the table.</p>';
  }
  const probs = ccProblems(cc);
  const h = '<div class="sheet"><header><h2>' + (UI.ccFor ? 'Rebuild character' : 'New character') + '</h2><button class="btn sm" data-a="ccClose">Close</button></header>' +
    '<nav class="steps">' + STEPS.map((s, i) => '<button data-a="ccStep" data-v="' + i + '" aria-current="' + (i === st) + '" class="' + (i !== st && ccStepDone(cc, i) ? 'done' : '') + '">' + (i + 1) + '. ' + s + '</button>').join('') + '</nav>' +
    '<div class="ccbody">' + b + '</div><div class="ccfoot"><button class="btn" data-a="ccStep" data-v="' + Math.max(0, st - 1) + '"' + (st === 0 ? ' disabled' : '') + '>Back</button>' +
    (st < 6 ? '<button class="btn pri" data-a="ccStep" data-v="' + (st + 1) + '">Next: ' + STEPS[st + 1] + '</button>' : '<button class="btn pri" data-a="ccSave"' + (probs.length ? ' disabled' : '') + '>' + (UI.ccFor ? 'Save changes' : 'Enter the table') + '</button>') + '</div></div>';
  const el = $('#cc'); const a = document.activeElement, aid = a && a.id; const sc = el.scrollTop;
  el.innerHTML = h; el.scrollTop = sc;
  if (aid && document.getElementById(aid)) document.getElementById(aid).focus();
}
function spellSub(s) { return (s.lvl ? 'L' + s.lvl : 'Cantrip') + ' · ' + ({ atk: 'attack', save: (s.save || '').toUpperCase() + ' save', auto: 'auto-hit', heal: 'healing', buff: 'buff', mark: 'mark', smite: 'smite', util: 'utility', teleport: 'teleport', cleanse: 'cure' })[s.kind] + (s.dice ? ' · ' + s.dice + (s.type ? ' ' + s.type : '') : '') + (s.conc ? ' · conc.' : ''); }
A.cc = d => {
  const cc = UI.cc; const f = d.f, v = d.v;
  if (f === 'cls' && cc.cls !== v) { cc.cls = v; cc.skills = []; cc.expertise = []; cc.style = null; cc.cantrips = []; cc.spells = []; cc.weapons = []; cc.armor = 'none'; cc.shield = false; }
  else if (f === 'bg' && cc.bg !== v) { cc.bg = v; cc.b2 = null; cc.b1 = null; cc.miCantrips = []; cc.miSpell = null; cc.skills = cc.skills.filter(s => !S.BACKGROUNDS[v].skills.includes(s)); }
  else if (f === 'species') { cc.species = v; }
  else cc[f] = v;
  renderCC();
};
A.ccStep = d => { UI.ccStep = +d.v; renderCC(); $('#cc').scrollTop = 0; };
A.ccClose = () => closeCC();
A.ccBuy = d => { const cc = UI.cc; const n = cc.pbuy[d.f] + +d.v; if (n < 8 || n > 15) return; const t = Object.assign({}, cc.pbuy, { [d.f]: n }); if (S.AB.reduce((s, a) => s + PB_COST[t[a]], 0) > 27) return toast('That would go over 27 points.'); cc.pbuy = t; renderCC(); };
A.ccSave = () => {
  const cc = UI.cc; if (ccProblems(cc).length) return;
  const t = R.buildPC(ccSpec(cc)); t.cc = clone(cc);
  if (UI.ccFor && tok(UI.ccFor)) {
    const old = tok(UI.ccFor); t.id = old.id; t.x = old.x; t.y = old.y; t.owner = old.owner || ST.uid; t.conds = old.conds || []; t.ts = old.ts || R.freshTs();
    if (old.lvl === t.lvl) { t.hp = Math.min(t.maxHp, old.hp); }
    putTok(t); addLog({ k: 'sys', head: t.name + ' is now a level ' + t.lvl + ' ' + S.CLASSES[t.cls].n });
  } else {
    t.id = R.uid();
    t.x = -9; t.y = -9; t.off = true;
    putTok(t); addLog({ k: 'sys', head: t.name + ', ' + S.SPECIES[t.species].n + ' ' + S.CLASSES[t.cls].n + ', joins the party', lines: ['Place them on the map from their character sheet.'] });
  }
  UI.sel = t.id; closeCC(); UI.tab = 'sheet'; render();
};
// where a newly made character appears: beside the party, else in room 1 of a generated dungeon, else the first open square
function partySpot() { const pc = toks().find(t => t.kind === 'pc' && !t.dead && t.x != null); if (pc) return [pc.x, pc.y];
  const m = ST.table.map, r = m.rooms && m.rooms[0]; if (r && r.w) { const cx = r.x + Math.floor(r.w / 2), cy = r.y + Math.floor(r.h / 2); if (!R.blocked(m, cx, cy)) return [cx, cy]; }
  return firstFloor(); }
function firstFloor() { const m = ST.table.map; for (let y = 1; y < m.h; y++) for (let x = 1; x < m.w; x++) if (!R.blocked(m, x, y)) return [x, y]; return [1, 1]; }
function ccChange(el) {
  const cc = UI.cc; const k = el.dataset.c, f = el.dataset.f;
  if (k === 'ccLvl') { cc.lvl = +el.value; cc.spells = []; cc.cantrips = []; cc.expertise = []; if (!ccLimits(cc).style) cc.style = null; }
  else if (k === 'ccSel') { cc[f] = el.value || null; if (f === 'b2' && cc.b1 === cc.b2) cc.b1 = null; }
  else if (k === 'ccArr') cc.arr[f] = el.value ? +el.value : null;
  else if (k === 'ccMan') cc.manual[f] = Math.max(3, Math.min(18, Math.round(+el.value || 10)));
  else if (k === 'ccShield') cc.shield = el.checked;
  else if (k === 'ccPick') {
    const v = el.dataset.v;
    if (f === 'miSpell') cc.miSpell = el.checked ? v : null;
    else { const arr = cc[f]; const i = arr.indexOf(v); if (el.checked && i < 0) arr.push(v); if (!el.checked && i >= 0) arr.splice(i, 1); if (f === 'skills') cc.expertise = cc.expertise.filter(s => cc.skills.includes(s) || (cc.bg && S.BACKGROUNDS[cc.bg].skills.includes(s)) || s === cc.humanSkill || s === cc.keen); }
  }
  renderCC();
}

/* ================= overland hex travel ================= */
const TER = {
  p: { n: 'Plains', cost: 1, c1: '#b8d46a', c2: '#93bb4c' },
  f: { n: 'Forest', cost: 2, c1: '#5fa653', c2: '#3f8a42' },
  h: { n: 'Hills', cost: 2, c1: '#dcc078', c2: '#c3a259' },
  m: { n: 'Mountains', cost: 3, c1: '#b9b6b0', c2: '#94918b' },
  s: { n: 'Swamp', cost: 2, c1: '#7fa27a', c2: '#5f8762' },
  w: { n: 'Water', cost: 0, c1: '#4fb0de', c2: '#2f8cc4' }
};
const FEAT = { town: 'Town', village: 'Village', ruin: 'Ruins', tower: 'Tower', cave: 'Cave', shrine: 'Shrine', camp: 'Camp', lair: 'Lair' };
const PACE = { fast: { n: 'Fast', legs: 5, miles: 30 }, normal: { n: 'Normal', legs: 4, miles: 24 }, slow: { n: 'Slow', legs: 3, miles: 18 } };
const CLIMATE = { temperate: 'Temperate wilds', coast: 'Coastline', highlands: 'Highlands', marsh: 'Marshlands' };
const OV = () => ST.table && ST.table.over;
const modeOver = () => !!(ST.table && ST.table.mode === 'over' && OV());
const hk = (x, y) => x + ',' + y;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hexNbrs(x, y, w, h) {
  const d = (y & 1) ? [[1, 0], [-1, 0], [1, -1], [0, -1], [1, 1], [0, 1]] : [[1, 0], [-1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]];
  return d.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < w && b < h);
}
function hexDist(a, b) {
  const cube = (x, y) => { const q = x - (y - (y & 1)) / 2; return [q, y, -q - y]; };
  const A = cube(a[0], a[1]), B = cube(b[0], b[1]);
  return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2]));
}
function genRegion(seed, w, h, climate) {
  const rnd = mulberry(seed);
  const noise = (scale) => {
    const gw = Math.ceil(w / scale) + 2, gh = Math.ceil(h / scale) + 2, g = [];
    for (let i = 0; i < gw * gh; i++) g.push(rnd());
    return (x, y) => {
      const fx = x / scale, fy = y / scale, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const s = t => t * t * (3 - 2 * t), v = (a, b) => g[b * gw + a];
      const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * s(tx), b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * s(tx);
      return a + (b - a) * s(ty);
    };
  };
  const e1 = noise(7), e2 = noise(3.5), e3 = noise(1.8), m1 = noise(6), m2 = noise(2.5);
  const P = { temperate: { sea: .3, hill: .6, mtn: .7, forest: .52, swamp: .72, eb: 0, mb: 0 }, coast: { sea: .33, hill: .68, mtn: .8, forest: .54, swamp: .72, eb: 0, mb: 0 }, highlands: { sea: .24, hill: .55, mtn: .69, forest: .55, swamp: .85, eb: .05, mb: -.03 }, marsh: { sea: .3, hill: .66, mtn: .76, forest: .5, swamp: .6, eb: -.03, mb: .1 } }[climate] || {};
  const elev = [], moist = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let e = e1(x, y) * .55 + e2(x, y) * .3 + e3(x, y) * .15 + P.eb;
    if (climate === 'coast') e += (x / w - .42) * .75;
    else { const dx = x / w - .5, dy = y / h - .5; e -= Math.max(0, Math.hypot(dx, dy) - .42) * .9; }
    elev.push(e); moist.push(m1(x, y) * .65 + m2(x, y) * .35 + P.mb);
  }
  let cells = '';
  for (let i = 0; i < w * h; i++) {
    const e = elev[i], m = moist[i];
    cells += e < P.sea ? 'w' : e > P.mtn ? 'm' : e > P.hill ? 'h' : (m > P.swamp && e < P.sea + .14) ? 's' : m > P.forest ? 'f' : 'p';
  }
  const at = (x, y) => cells[y * w + x];
  const land = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (at(x, y) === 'p' || at(x, y) === 'h' || at(x, y) === 'f') land.push([x, y]);
  if (!land.length) { cells = cells.replace(/w/g, 'p'); return genRegion(seed + 1, w, h, 'temperate'); }
  // settlements
  const near = (x, y, k) => hexNbrs(x, y, w, h).some(([a, b]) => at(a, b) === k);
  const score = ([x, y]) => (at(x, y) === 'p' ? 2 : 0) + (near(x, y, 'w') ? 1.5 : 0) + rnd();
  const spaced = (list, p, d) => list.every(q => hexDist(q, p) >= d);
  const towns = [];
  land.slice().sort((a, b) => score(b) - score(a)).forEach(p => { if (towns.length < 3 && spaced(towns, p, 7)) towns.push(p); });
  const villages = [];
  land.slice().sort(() => rnd() - .5).forEach(p => { if (villages.length < 4 && at(p[0], p[1]) !== 'm' && spaced(towns.concat(villages), p, 4)) villages.push(p); });
  // roads: cheapest paths linking each settlement to the network
  const roadCost = k => ({ p: 1, f: 2, h: 2, s: 3, m: 6, w: 999 })[k];
  const path = (a, b) => {
    const dist = {}, prev = {}, q = [[0, a[0], a[1]]]; dist[hk(a[0], a[1])] = 0;
    while (q.length) {
      q.sort((u, v) => u[0] - v[0]); const [d, x, y] = q.shift();
      if (x === b[0] && y === b[1]) break;
      if (d > dist[hk(x, y)]) continue;
      hexNbrs(x, y, w, h).forEach(([nx, ny]) => { const c = roadCost(at(nx, ny)); if (c >= 999) return; const nd = d + c + (roadSet.has(hk(nx, ny)) ? -0.6 : 0); const k = hk(nx, ny); if (dist[k] === undefined || nd < dist[k]) { dist[k] = nd; prev[k] = hk(x, y); q.push([nd, nx, ny]); } });
    }
    const out = []; let k = hk(b[0], b[1]); if (!prev[k] && k !== hk(a[0], a[1])) return [];
    while (k) { out.unshift(k); k = prev[k]; } return out;
  };
  const roadSet = new Set(), roads = [];
  const settled = towns.concat(villages);
  for (let i = 1; i < settled.length; i++) {
    const p = settled[i]; const target = settled.slice(0, i).sort((a, b) => hexDist(a, p) - hexDist(b, p))[0];
    const pth = path(target, p); if (pth.length > 1 && pth.length < 26) { roads.push(pth); pth.forEach(k => roadSet.add(k)); }
  }
  // rivers flow downhill from high ground to water
  const rivers = []; const tops = land.filter(([x, y]) => at(x, y) === 'h' || at(x, y) === 'm').sort(() => rnd() - .5);
  for (const src of tops) {
    if (rivers.length >= 3) break;
    if (rivers.some(r => r.includes(hk(src[0], src[1])))) continue;
    const rv = [hk(src[0], src[1])]; let [x, y] = src;
    for (let s = 0; s < 40; s++) {
      const nb = hexNbrs(x, y, w, h).filter(([a, b]) => !rv.includes(hk(a, b))).sort((A, B) => elev[A[1] * w + A[0]] - elev[B[1] * w + B[0]]);
      if (!nb.length) break; [x, y] = nb[0]; rv.push(hk(x, y));
      if (at(x, y) === 'w' || x === 0 || y === 0 || x === w - 1 || y === h - 1) break;
    }
    if (rv.length >= 5 && at(x, y) === 'w') rivers.push(rv);
  }
  // names and points of interest
  const syl = ['ash', 'bel', 'cor', 'dun', 'el', 'fen', 'gar', 'hol', 'iv', 'kel', 'lor', 'mar', 'nor', 'ost', 'pen', 'rath', 'sel', 'tor', 'ul', 'val', 'wyn', 'yar', 'bram', 'cald'];
  const suf = ['ford', 'wick', 'dale', 'mere', 'holt', 'burg', 'stead', 'wood', 'by', 'ton', 'haven', 'moor', 'crest', 'fall', 'brook', 'field'];
  const pick = a => a[Math.floor(rnd() * a.length)];
  const used = new Set();
  const townName = () => { for (let i = 0; i < 20; i++) { const n = cap(pick(syl)) + pick(suf); if (!used.has(n)) { used.add(n); return n; } } return 'Newtown'; };
  const ADJ = ['Sunken', 'Broken', 'Whispering', 'Ashen', 'Hollow', 'Pale', 'Thorned', 'Silent', 'Weeping', 'Crooked', 'Old', 'Grey'];
  const NOUN = { ruin: ['Keep', 'Abbey', 'Ruins', 'Hall', 'Manor'], tower: ['Spire', 'Tower', 'Watch'], cave: ['Caves', 'Grotto', 'Hollow', 'Barrow'], shrine: ['Shrine', 'Altar', 'Stones', 'Cairn'], camp: ['Camp', 'Encampment', 'Waystation'], lair: ['Lair', 'Den', 'Nest'] };
  const feats = {};
  towns.forEach(p => { feats[hk(p[0], p[1])] = { k: 'town', n: townName() }; });
  villages.forEach(p => { feats[hk(p[0], p[1])] = { k: 'village', n: townName() }; });
  const poi = land.concat([]).sort(() => rnd() - .5); const taken = towns.concat(villages);
  const want = Math.round(w * h / 38);
  let placed = 0;
  for (const p of poi) {
    if (placed >= want) break; if (!spaced(taken, p, 3)) continue;
    const t = at(p[0], p[1]);
    const k = t === 'h' || t === 'm' ? pick(['cave', 'tower', 'ruin', 'lair', 'shrine']) : t === 'f' ? pick(['ruin', 'shrine', 'camp', 'lair', 'cave']) : pick(['ruin', 'tower', 'shrine', 'camp']);
    feats[hk(p[0], p[1])] = { k, n: 'The ' + pick(ADJ) + ' ' + pick(NOUN[k]) }; taken.push(p); placed++;
  }
  const start = towns[0] || land[0];
  const rev = Array(w * h).fill('0'); rev[start[1] * w + start[0]] = '1';
  return { w, h, cells, roads: roads.map(r => r.join(';')), rivers: rivers.map(r => r.join(';')), feats, notes: {}, rev: rev.join(''), party: { x: start[0], y: start[1] }, day: 1, used: 0, pace: 'normal', seed, climate, nbr: false, miles: 6 };
}

/* ----- geometry on screen ----- */
const HEX_MILE_S = Math.round(28 * 6 / Math.sqrt(3)); // hex size where a 1-mile token is about 28 px across
function hexSize() {
  const o = OV(); const sc = $('#mapScroll'); const cw = (sc.clientWidth || 900) - 36, ch = (sc.clientHeight || 600) - 36;
  const fit = Math.max(12, Math.min(46, Math.min(cw / (Math.sqrt(3) * (o.w + .5)), ch / (1.5 * o.h + .5))));
  // default: the 6-mile hex is six party tokens across, each token ~28 px; "Fit" shows the whole map instead
  const base = UI.hexFit ? fit : Math.max(fit, HEX_MILE_S);
  return UI.hexZoom ? Math.max(8, Math.min(400, base * UI.hexZoom)) : base;
}
function hexCenter(x, y, s) { return [Math.sqrt(3) * s * (x + .5 * (y & 1)) + Math.sqrt(3) * s / 2, 1.5 * s * y + s]; }
function hexAt(px, py, s) {
  const x = px - Math.sqrt(3) * s / 2, y = py - s;
  let q = (Math.sqrt(3) / 3 * x - y / 3) / s, r = (2 / 3 * y) / s, cz = -q - r;
  let rq = Math.round(q), rr = Math.round(r), rz = Math.round(cz);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), dz = Math.abs(rz - cz);
  if (dq > dr && dq > dz) rq = -rr - rz; else if (dr > dz) rr = -rq - rz;
  return [rq + (rr - (rr & 1)) / 2, rr];
}
function hexPath(g, cx, cy, s) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); const px = cx + s * Math.cos(a), py = cy + s * Math.sin(a); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); }

/* ----- travel rules ----- */
const roadSetOf = o => { const s = new Set(); (o.roads || []).forEach(r => r.split(';').forEach(k => s.add(k))); return s; };
function legCost(o, from, to) {
  const t = o.cells[to[1] * o.w + to[0]];
  if (t === 'w') return null;
  const rs = roadSetOf(o);
  if (rs.has(hk(from[0], from[1])) && rs.has(hk(to[0], to[1])) && (o.roads || []).some(r => { const a = r.split(';'); for (let i = 1; i < a.length; i++) if ((a[i - 1] === hk(from[0], from[1]) && a[i] === hk(to[0], to[1])) || (a[i] === hk(from[0], from[1]) && a[i - 1] === hk(to[0], to[1]))) return true; return false; })) return 1;
  return TER[t].cost;
}
const legsPerDay = o => (PACE[o.pace] || PACE.normal).legs;
// Daylight for a temperate, Sword Coast-like latitude (no daylight saving: days centred on noon)
const SEASONS = { spring: { n: 'Spring', rise: 6, set: 18 }, summer: { n: 'Summer', rise: 4.5, set: 19.5 }, autumn: { n: 'Autumn', rise: 6, set: 18 }, winter: { n: 'Winter', rise: 7.5, set: 16.5 } };
const seasonOf = o => (o && SEASONS[o.season]) ? o.season : 'spring';
function fmtHr(hrs) { hrs = ((hrs % 24) + 24) % 24; let h = Math.floor(hrs), m = Math.round((hrs - h) * 60); if (m === 60) { h = (h + 1) % 24; m = 0; } const ap = h >= 12 ? 'pm' : 'am'; return (((h + 11) % 12) + 1) + ':' + String(m).padStart(2, '0') + ' ' + ap; }
const hourNow = o => SEASONS[seasonOf(o)].rise + (o.used || 0) * 8 / legsPerDay(o);
const isDark = o => { const S2 = SEASONS[seasonOf(o)], h = hourNow(o); return h > S2.set + 0.01 || h < S2.rise; };
function clockText(o) { return fmtHr(hourNow(o)); }
const overSeen = (o, x, y) => o.rev[y * o.w + x] === '1';
function travelTo(x, y) {
  const o = OV(); if (!o) return;
  const p = o.party;
  if (hexDist([p.x, p.y], [x, y]) !== 1) return toast('Move one hex at a time: click a hex next to the party.');
  const cost = legCost(o, [p.x, p.y], [x, y]);
  if (cost === null) return toast('That\'s open water. The party needs a boat to cross it.');
  const per = legsPerDay(o), left = per - (o.used || 0);
  const hBefore = (o.used || 0) * 8 / per, hAfter = ((o.used || 0) + cost) * 8 / per;
  if (cost > left && !o.forced) return toast(left > 0 ? 'The party is nearly spent: that hex takes ' + cost * 8 / per + ' more hours of marching and they only have ' + left * 8 / per + ' left in their legs today. Make camp, or Push on (forced march).' : 'The party has marched a full 8 hours and is worn out. Make camp to rest, or Push on (forced march) from the Travel tab.');
  if (hAfter > 16) return toast('The party can\'t march for more than 16 hours straight. Make camp.');
  const rev = o.rev.split(''); const newly = [];
  const flip = (a, b) => { const i = b * o.w + a; if (rev[i] !== '1') { rev[i] = '1'; newly.push([a, b]); } };
  const darkThen = isDark(Object.assign({}, o, { used: (o.used || 0) + cost }));
  flip(x, y); if (o.nbr && !darkThen) hexNbrs(x, y, o.w, o.h).forEach(([a, b]) => flip(a, b));
  const used = (o.used || 0) + cost;
  const leg = { n: ((o.leg && o.leg.n) || 0) + 1, road: cost === 1 && TER[o.cells[y * o.w + x]].cost > 1 || (roadSetOf(o).has(hk(p.x, p.y)) && roadSetOf(o).has(hk(x, y))), known: overSeen(o, x, y), dark: darkThen, x, y };
  write('table/main', 'update', { over: { party: { x, y }, rev: rev.join(''), used, leg } });
  const t = TER[o.cells[y * o.w + x]], f = (o.feats || {})[hk(x, y)];
  const after = Object.assign({}, o, { used });
  const when = 'Day ' + o.day + ', ' + clockText(after) + (isDark(after) ? ' (after dark)' : '');
  const road = cost === 1 && t.cost > 1 ? ' along the road' : '';
  const lines = [];
  if (f && f.k) lines.push('They come upon ' + (f.k === 'town' || f.k === 'village' ? 'the ' + FEAT[f.k].toLowerCase() + ' of ' + f.n : f.n + ' (' + FEAT[f.k].toLowerCase() + ')') + '.');
  if (newly.length > 1) lines.push(newly.length + ' hexes revealed.');
  addLog({ k: 'roll', head: when + ' · The party travels 6 miles' + road + ' into ' + (t.n === 'Hills' || t.n === 'Mountains' || t.n === 'Plains' ? 'the ' : 'a ') + t.n.toLowerCase() + (newly.length ? '' : ' (already explored)'), lines, cls: 'hit' });
  owxMaybeTurn(Object.assign({}, o, { used }));
  wencLost(o, x, y, cost); wencTravel(o, hBefore, hAfter, x, y);
  if (sysC() && hAfter > 8 && hBefore <= 8) cairnNightMarch(when);
  if (hAfter > 8) forcedSaves(hBefore, hAfter, when);
  else if (used >= legsPerDay(o)) addLog({ k: 'sys', head: 'The party has marched 8 hours and their legs are spent. Make camp, or push on with a forced march.' });
}
// Forced march: Con save at the end of each hour past 8 (DC 10 + 1 per hour past 8); failure = 1 exhaustion level
function forcedSaves(hBefore, hAfter, when) {
  const pcs = toks().filter(t => t.kind === 'pc' && t.side === 'party' && !t.dead && !isC(t) && !isB(t));
  for (let hr = Math.floor(hBefore) + 1; hr <= Math.floor(hAfter + 1e-9); hr++) {
    if (hr <= 8) continue;
    const dc = 10 + (hr - 8), lines = [];
    pcs.forEach(t0 => {
      const cur = tok(t0.id); if (!cur || cur.dead) return;
      const t = clone(cur); const sv = R.save(t, 'con', dc);
      let line = t.name + ': ' + sv.text;
      if (!sv.ok) { t.exh = Math.min(6, (t.exh || 0) + 1); line += ' · exhaustion ' + t.exh; if (t.exh >= 6) { t.dead = true; line += ' · dies of exhaustion'; } }
      saveTok(cur, t); lines.push(line);
    });
    addLog({ k: 'roll', head: 'Forced march, hour ' + hr + ' of travel · Constitution saves DC ' + dc, lines: lines.length ? lines : ['No characters at the table to roll.'], cls: 'miss' });
  }
}
function makeCamp(fire) {
  const o = OV(); if (!o) return;
  const next = (o.day || 1) + 1;
  const camps = Object.assign({}, o.camps || {}); camps[hk(o.party.x, o.party.y)] = { day: o.day, fire: !!fire };
  write('table/main', 'update', { over: { day: next, used: 0, forced: false, lit: false, camps } });
  addLog({ k: 'sys', head: (fire ? 'The party makes camp around a crackling campfire. Its light keeps the dark at bay, and can be seen from far off.' : 'The party makes a cold camp, without a fire, and huddles in the dark.') + ' Day ' + next + ' begins at sunrise, ' + fmtHr(SEASONS[seasonOf(o)].rise) + '.' });
  if (sysC()) cairnCamp(next, o);
  owxNewDay(Object.assign({}, o, { day: next }), next);
  wencNight(o);
  if (sysB()) { const lines = toks().filter(t => t.kind === 'pc' && isB(t) && !t.dead).map(t0 => { const t = clone(t0); const g = BR.nightRest(t); const cl = t.clLast; delete t.clLast; saveTok(t0, t); return t.name + ': +' + g + (CL.on(t) ? ' Mettle, pools full' + (cl && cl.length ? ' · ' + cl.join(' · ') : '') : ' HP') + (BR.slots(t).some(Boolean) ? ', spells prepared' : ''); }); if (lines.length) addLog({ k: 'roll', head: 'A night\'s sleep', lines, cls: 'hit' }); }
  if (fire && ST.owner) ST.secret.push({ k: 'ooc', who: 'DM reminder', text: 'A campfire can be seen for miles at night. Anything nearby may come to investigate.', secret: true, t: Date.now(), id: 's' + R.uid() });
}

/* ----- reveal tracking: flip animation + DM notes ----- */
const FLIP_MS = 650;
const flips = {}; let lastRev = null, lastRevKey = '';
function trackReveals() {
  const o = OV(); if (!o) { lastRev = null; return; }
  cairnWatch(o);
  const key = o.seed + ':' + o.w + 'x' + o.h;
  if (key !== lastRevKey || !lastRev || lastRev.length !== o.rev.length) { lastRev = o.rev; lastRevKey = key; return; }
  if (lastRev === o.rev) return;
  const now = performance.now();
  for (let i = 0; i < o.rev.length; i++) {
    if (o.rev[i] === '1' && lastRev[i] !== '1') {
      const x = i % o.w, y = Math.floor(i / o.w); flips[hk(x, y)] = now;
      const note = (o.notes || {})[hk(x, y)];
      if (ST.owner && note) { ST.secret.push({ k: 'ooc', who: 'DM note for ' + ((o.feats || {})[hk(x, y)] || {}).n || TER[o.cells[i]].n, text: note, secret: true, t: Date.now(), id: 's' + R.uid() }); renderLog(); toast('DM note: ' + note.slice(0, 90)); }
    }
  }
  lastRev = o.rev;
}
const flipping = () => { const now = performance.now(); return Object.keys(flips).some(k => now - flips[k] < FLIP_MS); };

/* ----- drawing ----- */
function drawTerrainArt(g, t, cx, cy, s, x, y) {
  const r = (i) => hash(x * 7 + i, y * 13 + i);
  g.save();
  if (t === 'p') {
    g.strokeStyle = 'rgba(60,80,30,.55)'; g.lineWidth = Math.max(1, s * .05);
    for (let i = 0; i < 4; i++) { const px = cx + (r(i) - .5) * s * 1.1, py = cy + (r(i + 9) - .5) * s * .9; g.beginPath(); g.moveTo(px - s * .08, py); g.lineTo(px - s * .04, py - s * .14); g.moveTo(px, py); g.lineTo(px + s * .02, py - s * .18); g.moveTo(px + s * .08, py); g.lineTo(px + s * .07, py - s * .12); g.stroke(); }
  } else if (t === 'f') {
    for (let i = 0; i < 5; i++) {
      const px = cx + (r(i) - .5) * s * 1.05, py = cy + (r(i + 5) - .5) * s * .8 + s * .1, z = s * (.22 + r(i + 2) * .1);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(px + z * .2, py + z * .15, z * .7, z * .25, 0, 0, 7); g.fill();
      g.fillStyle = '#5b3d22'; g.fillRect(px - z * .08, py - z * .2, z * .16, z * .35);
      g.fillStyle = i % 2 ? '#2f7a3a' : '#3f9448'; g.beginPath(); g.moveTo(px, py - z * 1.5); g.lineTo(px + z * .62, py - z * .15); g.lineTo(px - z * .62, py - z * .15); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(px, py - z * 1.5); g.lineTo(px - z * .62, py - z * .15); g.lineTo(px - z * .2, py - z * .15); g.closePath(); g.fill();
    }
  } else if (t === 'h') {
    for (let i = 0; i < 3; i++) {
      const px = cx + (i - 1) * s * .45 + (r(i) - .5) * s * .15, py = cy + (i === 1 ? -s * .12 : s * .15), z = s * (.34 + r(i + 4) * .1);
      g.fillStyle = '#c9a85a'; g.beginPath(); g.ellipse(px, py, z, z * .62, 0, Math.PI, 0); g.fill();
      g.fillStyle = 'rgba(255,245,200,.22)'; g.beginPath(); g.ellipse(px - z * .25, py - z * .1, z * .55, z * .4, 0, Math.PI, Math.PI * 1.6); g.fill();
      g.strokeStyle = 'rgba(60,50,20,.5)'; g.lineWidth = 1; g.beginPath(); g.ellipse(px, py, z, z * .62, 0, Math.PI, 0); g.stroke();
    }
  } else if (t === 'm') {
    const peaks = [[-.38, .2, .55], [.05, -.05, .8], [.42, .22, .5]];
    peaks.forEach(([dx, dy, k], i) => {
      const px = cx + dx * s, py = cy + dy * s + s * .35, z = s * k;
      g.fillStyle = '#8e8a84'; g.beginPath(); g.moveTo(px - z * .6, py); g.lineTo(px, py - z); g.lineTo(px + z * .6, py); g.closePath(); g.fill();
      g.fillStyle = '#66625c'; g.beginPath(); g.moveTo(px, py - z); g.lineTo(px + z * .6, py); g.lineTo(px + z * .1, py); g.closePath(); g.fill();
      g.fillStyle = '#eeeae0'; g.beginPath(); g.moveTo(px, py - z); g.lineTo(px + z * .2, py - z * .66); g.lineTo(px + z * .04, py - z * .72); g.lineTo(px - z * .1, py - z * .62); g.lineTo(px - z * .2, py - z * .66); g.closePath(); g.fill();
    });
  } else if (t === 's') {
    g.fillStyle = 'rgba(40,70,70,.65)';
    for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(cx + (r(i) - .5) * s, cy + (r(i + 3) - .5) * s * .8, s * .22, s * .08, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#3d4a2b'; g.lineWidth = Math.max(1, s * .05);
    for (let i = 0; i < 5; i++) { const px = cx + (r(i + 6) - .5) * s * 1.1, py = cy + (r(i + 11) - .5) * s * .8; g.beginPath(); g.moveTo(px, py); g.lineTo(px - s * .05, py - s * .22); g.moveTo(px, py); g.lineTo(px + s * .06, py - s * .18); g.stroke(); }
  } else if (t === 'w') {
    g.strokeStyle = 'rgba(210,235,250,.35)'; g.lineWidth = Math.max(1, s * .05);
    for (let i = 0; i < 3; i++) { const px = cx + (r(i) - .5) * s * .9, py = cy + (i - 1) * s * .35; g.beginPath(); g.moveTo(px - s * .22, py); g.quadraticCurveTo(px - s * .11, py - s * .09, px, py); g.quadraticCurveTo(px + s * .11, py + s * .09, px + s * .22, py); g.stroke(); }
  }
  g.restore();
}
function drawFeature(g, f, cx, cy, s) {
  const k = f.k, z = s * .5;
  g.save(); g.translate(cx, cy);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, z * .55, z * .8, z * .22, 0, 0, 7); g.fill();
  const house = (dx, dy, sc) => { const w = z * .55 * sc; g.fillStyle = '#e9dfc8'; g.fillRect(dx - w / 2, dy - w * .5, w, w * .7); g.fillStyle = '#a5452f'; g.beginPath(); g.moveTo(dx - w * .62, dy - w * .45); g.lineTo(dx, dy - w * 1.05); g.lineTo(dx + w * .62, dy - w * .45); g.closePath(); g.fill(); g.fillStyle = '#3b2a1c'; g.fillRect(dx - w * .1, dy - w * .05, w * .2, w * .25); };
  if (k === 'town') { g.fillStyle = '#7d7464'; g.fillRect(-z * .85, z * .1, z * 1.7, z * .35); house(-z * .45, z * .1, 1); house(z * .45, z * .12, .95); house(0, -z * .15, 1.25); g.fillStyle = '#d9cfb6'; g.fillRect(z * .55, -z * .7, z * .2, z * .6); }
  else if (k === 'village') { house(-z * .3, z * .25, 1); house(z * .35, z * .3, .85); }
  else if (k === 'tower') { g.fillStyle = '#b9b0a0'; g.fillRect(-z * .22, -z * .9, z * .44, z * 1.3); g.fillStyle = '#8b8273'; for (let i = 0; i < 3; i++) g.fillRect(-z * .22 + i * z * .17, -z * 1.05, z * .1, z * .16); g.fillStyle = '#2d241a'; g.fillRect(-z * .06, -z * .55, z * .12, z * .2); }
  else if (k === 'ruin') { g.fillStyle = '#b3ab9b'; [[-.5, .9], [-.18, .55], [.15, .75], [.48, .35]].forEach(([dx, hgt]) => g.fillRect(dx * z - z * .1, z * .4 - hgt * z, z * .2, hgt * z)); g.fillRect(-z * .62, z * .3, z * 1.25, z * .14); }
  else if (k === 'cave') { g.fillStyle = '#7a6d55'; g.beginPath(); g.ellipse(0, z * .45, z * .85, z * .8, 0, Math.PI, 0); g.fill(); g.fillStyle = '#17130e'; g.beginPath(); g.ellipse(0, z * .45, z * .32, z * .42, 0, Math.PI, 0); g.fill(); }
  else if (k === 'shrine') { g.fillStyle = '#cfc6b0'; g.fillRect(-z * .55, -z * .4, z * .18, z * .85); g.fillRect(z * .37, -z * .4, z * .18, z * .85); g.fillRect(-z * .65, -z * .55, z * 1.3, z * .16); g.fillStyle = '#e5c66c'; g.beginPath(); g.arc(0, z * .05, z * .16, 0, 7); g.fill(); }
  else if (k === 'camp') { g.fillStyle = '#c9a56b'; g.beginPath(); g.moveTo(-z * .6, z * .45); g.lineTo(-z * .1, -z * .4); g.lineTo(z * .4, z * .45); g.closePath(); g.fill(); g.fillStyle = '#5b4325'; g.beginPath(); g.moveTo(-z * .1, z * .45); g.lineTo(-z * .1, -z * .4); g.lineTo(z * .1, z * .45); g.closePath(); g.fill(); g.fillStyle = '#e8743b'; g.beginPath(); g.arc(z * .6, z * .35, z * .12, 0, 7); g.fill(); }
  else if (k === 'lair') { g.fillStyle = '#efe7d6'; g.beginPath(); g.arc(0, -z * .1, z * .32, 0, 7); g.fill(); g.fillRect(-z * .18, z * .1, z * .36, z * .22); g.fillStyle = '#231a12'; g.beginPath(); g.arc(-z * .12, -z * .12, z * .08, 0, 7); g.arc(z * .12, -z * .12, z * .08, 0, 7); g.fill(); g.strokeStyle = '#efe7d6'; g.lineWidth = z * .1; g.beginPath(); g.moveTo(-z * .6, z * .55); g.lineTo(z * .6, z * .1); g.moveTo(z * .6, z * .55); g.lineTo(-z * .6, z * .1); g.stroke(); }
  g.restore();
}
function drawHexFace(g, o, x, y, cx, cy, s, dimForDM) {
  const t = o.cells[y * o.w + x], T = TER[t];
  hexPath(g, cx, cy, s * .985);
  const gr = g.createLinearGradient(cx, cy - s, cx, cy + s); gr.addColorStop(0, shade(T.c1, 8)); gr.addColorStop(1, T.c2);
  g.fillStyle = gr; g.fill();
  g.save(); hexPath(g, cx, cy, s * .985); g.clip(); drawTerrainArt(g, t, cx, cy, s, x, y); g.restore();
  g.strokeStyle = 'rgba(40,50,30,.18)'; g.lineWidth = 1; hexPath(g, cx, cy, s * .985); g.stroke();
  if (t !== 'w') { // sandy shore and white surf where land meets water
    const nb = (y & 1) ? [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]] : [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
    nb.forEach(([dx, dy], i) => { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= o.w || ny >= o.h || o.cells[ny * o.w + nx] !== 'w') return;
      const a1 = Math.PI / 180 * (60 * i - 30), a2 = Math.PI / 180 * (60 * i + 30), R1 = s * .985, R2 = s * .86;
      g.beginPath(); g.moveTo(cx + R1 * Math.cos(a1), cy + R1 * Math.sin(a1)); g.lineTo(cx + R1 * Math.cos(a2), cy + R1 * Math.sin(a2)); g.lineTo(cx + R2 * Math.cos(a2), cy + R2 * Math.sin(a2)); g.lineTo(cx + R2 * Math.cos(a1), cy + R2 * Math.sin(a1)); g.closePath(); g.fillStyle = 'rgba(244,226,170,.9)'; g.fill();
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.2, s * .05); g.beginPath(); g.moveTo(cx + R1 * Math.cos(a1), cy + R1 * Math.sin(a1)); g.lineTo(cx + R1 * Math.cos(a2), cy + R1 * Math.sin(a2)); g.stroke(); });
  }
  if (dimForDM) { hexPath(g, cx, cy, s * .985); g.fillStyle = 'rgba(10,12,11,.22)'; g.fill(); }
}
function drawHexBack(g, cx, cy, s, x, y) {
  hexPath(g, cx, cy, s * .985);
  const gr = g.createLinearGradient(cx - s, cy - s, cx + s, cy + s); gr.addColorStop(0, '#2b3530'); gr.addColorStop(1, '#1a211d');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(224,205,150,.16)'; g.lineWidth = 1; hexPath(g, cx, cy, s * .72); g.stroke();
  g.fillStyle = 'rgba(224,205,150,.12)'; g.beginPath(); g.moveTo(cx, cy - s * .28); g.lineTo(cx + s * .18, cy); g.lineTo(cx, cy + s * .28); g.lineTo(cx - s * .18, cy); g.closePath(); g.fill();
  g.strokeStyle = '#0b0e0c'; g.lineWidth = 1.5; hexPath(g, cx, cy, s * .985); g.stroke();
}
function overCenterParty(s) { const o = OV(), sc = scroller(); if (!o || !sc || !o.party) return; const [px, py] = hexCenter(o.party.x, o.party.y, s), mi = $('#mapInner'), ox = mi ? mi.offsetLeft : 0, oy = mi ? mi.offsetTop : 0; sc.scrollLeft = Math.max(0, ox + px - sc.clientWidth / 2); sc.scrollTop = Math.max(0, oy + py - sc.clientHeight / 2); }
const OVB = { c: null, stale: true };
function drawOver() {
  const o = OV(); if (!ctx || !o) return;
  const s = hexSize();
  const W = Math.ceil(Math.sqrt(3) * s * (o.w + .5)), H = Math.ceil(s * (1.5 * o.h + .5)), dpr = Math.min(pxRatio(W, H), slowDev() ? Math.max(1, Math.min(2, Math.sqrt(5e6 / Math.max(1, W * H)))) : 9), PW = Math.round(W * dpr), PH = Math.round(H * dpr);
  if (cv.width !== PW || cv.height !== PH) { cv.width = PW; cv.height = PH; cv.style.width = W + 'px'; cv.style.height = H + 'px'; $('#mapInner').style.width = W + 'px'; $('#mapInner').style.height = H + 'px'; if (!UI.hexZoom) { if (UI.hexFit) centerMap(); else overCenterParty(s); } }
  const dm = isDM(), now = performance.now(), fl = flipping();
  if (!OVB.stale && !fl && OVB.c && OVB.c.width === PW && OVB.c.height === PH) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(OVB.c, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawOverTop(o, s, dm); return; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0d110f'; ctx.fillRect(0, 0, W, H);
  const rs = roadSetOf(o);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    const [cx, cy] = hexCenter(x, y, s); const seen = overSeen(o, x, y); const fs = flips[hk(x, y)];
    if (fs !== undefined && now - fs < FLIP_MS) {
      const p = (now - fs) / FLIP_MS, sc = Math.abs(Math.cos(p * Math.PI));
      ctx.save(); ctx.translate(cx, cy); ctx.scale(Math.max(.02, sc), 1); ctx.translate(-cx, -cy);
      if (p < .5) drawHexBack(ctx, cx, cy, s, x, y); else drawHexFace(ctx, o, x, y, cx, cy, s, false);
      ctx.restore(); continue;
    }
    if (seen || dm) drawHexFace(ctx, o, x, y, cx, cy, s, dm && !seen); else drawHexBack(ctx, cx, cy, s, x, y);
  }
  const shown = (k) => { const [x, y] = k.split(',').map(Number); if (dm) return true; if (!overSeen(o, x, y)) return false; const fs = flips[k]; return fs === undefined || now - fs >= FLIP_MS; };
  // rivers then roads, drawn on revealed hexes only
  // smooth curves through hex centres: each visible run is drawn as one path, outline first
  const line = (list, layers) => {
    const pts = list.map(k => { const [a, b] = k.split(',').map(Number); return { k, p: hexCenter(a, b, s) }; });
    const runs = []; let cur = [];
    // a road or river that runs on into unexplored hexes still reaches the edge of the last revealed hex, so players can see which way it goes
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    pts.forEach((q, i) => {
      if (shown(q.k)) { if (!cur.length && i > 0) cur.push(mid(pts[i - 1].p, q.p)); cur.push(q.p); if (i < pts.length - 1 && !shown(pts[i + 1].k)) cur.push(mid(q.p, pts[i + 1].p)); }
      else { if (cur.length > 1) runs.push(cur); cur = []; }
      if (i === pts.length - 1 && cur.length > 1) runs.push(cur);
    });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    runs.forEach(rp => layers.forEach(([col, wdt, dash]) => { ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(rp[0][0], rp[0][1]);
      for (let i = 1; i < rp.length - 1; i++) { const mx = (rp[i][0] + rp[i + 1][0]) / 2, my = (rp[i][1] + rp[i + 1][1]) / 2; ctx.quadraticCurveTo(rp[i][0], rp[i][1], mx, my); }
      const L = rp[rp.length - 1]; ctx.lineTo(L[0], L[1]); ctx.stroke(); }));
    ctx.setLineDash([]);
  };
  (o.rivers || []).forEach(r => line(r.split(';'), [['rgba(25,80,120,.55)', Math.max(3, Math.min(14, s * .24))], ['#3fa6e0', Math.max(2, Math.min(10, s * .17))], ['rgba(200,240,255,.7)', Math.max(1, Math.min(3, s * .05))]]));
  (o.roads || []).forEach(r => line(r.split(';'), [['rgba(90,60,30,.55)', Math.max(2.5, Math.min(8, s * .15))], ['#f0d9a0', Math.max(1.5, Math.min(5, s * .1)), [Math.min(16, s * .22), Math.min(9, s * .12)]]]));
  void rs;
  // features and labels
  Object.keys(o.feats || {}).forEach(k => {
    const f = o.feats[k]; if (!f || !f.k || !shown(k)) return;
    const [x, y] = k.split(',').map(Number); const [cx, cy] = hexCenter(x, y, s);
    drawFeature(ctx, f, cx, cy, s);
    if (s >= 16 && (f.k === 'town' || f.k === 'village' || dm || s >= 26)) {
      const fz = Math.max(10, Math.min(18, Math.round(s * .36))); ctx.font = '600 ' + fz + 'px "Alegreya Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const tw = ctx.measureText(f.n).width; ctx.fillStyle = 'rgba(12,14,12,.72)'; ctx.fillRect(cx - tw / 2 - 4, cy + s * .55, tw + 8, fz + 4);
      ctx.fillStyle = overSeen(o, x, y) ? '#f3ead4' : '#b8b0a0'; ctx.fillText(f.n, cx, cy + s * .58);
    }
  });
  // old campsites: a ring of stones, with embers where a fire burned
  Object.keys(o.camps || {}).forEach(k => {
    const cp = o.camps[k]; if (!cp || !shown(k)) return;
    const [x, y] = k.split(',').map(Number); const [cx0, cy0] = hexCenter(x, y, s); const cx = cx0 + s * .42, cy = cy0 + s * .38, z = s * .16;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(cx, cy + z * .3, z * 1.2, z * .5, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.fillStyle = '#9a9384'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * z, cy + Math.sin(a) * z * .5, z * .22, 0, 7); ctx.fill(); }
    if (cp.fire) { ctx.fillStyle = '#e8743b'; ctx.beginPath(); ctx.moveTo(cx - z * .45, cy); ctx.quadraticCurveTo(cx, cy - z * 1.6, cx + z * .45, cy); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f6d36b'; ctx.beginPath(); ctx.moveTo(cx - z * .22, cy); ctx.quadraticCurveTo(cx, cy - z * .9, cx + z * .22, cy); ctx.closePath(); ctx.fill(); }
  });
  if (!fl) { if (!OVB.c) OVB.c = document.createElement('canvas'); if (OVB.c.width !== PW || OVB.c.height !== PH) { OVB.c.width = PW; OVB.c.height = PH; } const bg = OVB.c.getContext('2d'); bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, PW, PH); bg.drawImage(cv, 0, 0); OVB.stale = false; }
  drawOverTop(o, s, dm);
}
// what sits on top of the land: reachable hexes, hover labels, the party marker and its glow
function drawOverTop(o, s, dm) {
  // reachable neighbours
  const p = o.party;
  if (!UI.overEdit && (ST.owner || !ST.readOnly)) {
    const left = legsPerDay(o) - (o.used || 0);
    hexNbrs(p.x, p.y, o.w, o.h).forEach(([x, y]) => {
      const c = legCost(o, [p.x, p.y], [x, y]); const [cx, cy] = hexCenter(x, y, s);
      const ok = c !== null && c <= left;
      hexPath(ctx, cx, cy, s * .9); ctx.strokeStyle = ok ? 'rgba(242,233,201,.85)' : 'rgba(224,87,63,.6)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
      if (UI.hoverHex && UI.hoverHex[0] === x && UI.hoverHex[1] === y) { hexPath(ctx, cx, cy, s * .9); ctx.fillStyle = ok ? 'rgba(242,233,201,.18)' : 'rgba(224,87,63,.18)'; ctx.fill(); }
      if (s >= 14) { ctx.font = '700 ' + Math.max(10, Math.min(17, Math.round(s * .34))) + 'px "Alegreya Sans", system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const lbl = c === null ? 'boat' : (c * 8 / legsPerDay(o)) + 'h'; const tw = ctx.measureText(lbl).width; ctx.fillStyle = 'rgba(10,12,11,.8)'; ctx.fillRect(cx - tw / 2 - 4, cy - s * .62, tw + 8, s * .42); ctx.fillStyle = ok ? '#f2e9c9' : '#f3a08f'; ctx.fillText(lbl, cx, cy - s * .41); }
      // players can make out the land in the hexes next to them before stepping in; a place there is only a "Landmark" until they arrive
      if (!dm && !overSeen(o, x, y) && s >= 34) { const fk = ((o.feats || {})[hk(x, y)] || {}).k, t1 = landName(o, x, y), t2 = fk ? 'Landmark' : '', fz = Math.max(11, Math.min(14, Math.round(s * .16)));
        ctx.font = '700 ' + fz + 'px "Alegreya Sans", system-ui'; const w = Math.max(ctx.measureText(t1).width, t2 ? ctx.measureText(t2).width : 0) + 14, bh = t2 ? fz * 2 + 10 : fz + 8, by = cy + s * .08;
        ctx.fillStyle = 'rgba(14,18,16,.88)'; ctx.strokeStyle = 'rgba(242,233,201,.35)'; ctx.lineWidth = 1; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - w / 2, by, w, bh, 6); else ctx.rect(cx - w / 2, by, w, bh); ctx.fill(); ctx.stroke();
        ctx.textBaseline = 'middle'; ctx.fillStyle = '#e9e0c6'; ctx.fillText(t1, cx, by + fz / 2 + 4); if (t2) { ctx.fillStyle = '#f2c94c'; ctx.fillText(t2, cx, by + fz * 1.5 + 6); } }
    });
  }
  if (UI.overEdit && UI.overSel) { const [cx, cy] = hexCenter(UI.overSel[0], UI.overSel[1], s); hexPath(ctx, cx, cy, s * .95); ctx.strokeStyle = '#f2e9c9'; ctx.lineWidth = 3; ctx.stroke(); }
  // hovering a hex names its land (players: only hexes they have seen; the DM: any hex)
  if (UI.hoverHex && !UI.overEdit) { const [hx, hy] = UI.hoverHex; if (hx < o.w && hy < o.h && (dm || overSeen(o, hx, hy))) {
    const f = (o.feats || {})[hk(hx, hy)], t1 = landName(o, hx, hy), t2 = f && f.k && (dm || overSeen(o, hx, hy)) ? f.n : '', [cx, cy] = hexCenter(hx, hy, s);
    ctx.font = '700 14px "Alegreya Sans", system-ui'; const w1 = ctx.measureText(t1).width; ctx.font = '500 12px "Alegreya Sans", system-ui'; const w2 = t2 ? ctx.measureText(t2).width : 0;
    const bw = Math.max(w1, w2) + 18, bh = t2 ? 38 : 24, bx = cx - bw / 2, by = cy - s * .72;
    ctx.fillStyle = 'rgba(14,18,16,.92)'; ctx.strokeStyle = 'rgba(242,233,201,.55)'; ctx.lineWidth = 1; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 7); else ctx.rect(bx, by, bw, bh); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f3ead4'; ctx.font = '700 14px "Alegreya Sans", system-ui'; ctx.fillText(t1, cx, by + 12);
    if (t2) { ctx.fillStyle = '#c9bfa6'; ctx.font = '500 12px "Alegreya Sans", system-ui'; ctx.fillText(t2, cx, by + 27); }
    if (dm && !overSeen(o, hx, hy)) { ctx.fillStyle = '#e0a04f'; ctx.font = '600 10px system-ui'; ctx.fillText('hidden from players', cx, by - 8); }
  } }
  // keep the party in view as it travels at the close scale
  { const pk = p.x + ',' + p.y; if (UI.ovPk !== pk) { const first = UI.ovPk == null; UI.ovPk = pk; if (!first && !UI.hexFit) { const sc = scroller(), mi = $('#mapInner'); if (sc && mi) { const [qx, qy] = hexCenter(p.x, p.y, s), vx = mi.offsetLeft + qx - sc.scrollLeft, vy = mi.offsetTop + qy - sc.scrollTop; if (vx < s * 2 || vy < s * 2 || vx > sc.clientWidth - s * 2 || vy > sc.clientHeight - s * 2) overCenterParty(s); } } } }
  // party token: banner disc
  const onPlace = !!((o.feats || {})[hk(p.x, p.y)] || {}).k && (isDM() || overSeen(o, p.x, p.y));
  let [px, py] = hexCenter(p.x, p.y, s); const r = Math.max(6, Math.sqrt(3) * s / 12); if (onPlace) { px -= s * .42; py -= s * .38; }
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(px + 2, py + 4, r, r * .9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#3fb5a3'; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#1c5c52'; ctx.beginPath(); ctx.arc(px, py, r * .78, 0, 7); ctx.fill();
  ctx.strokeStyle = '#f4efe1'; ctx.lineWidth = Math.max(1.5, r * .1); ctx.beginPath(); ctx.moveTo(px - r * .25, py + r * .5); ctx.lineTo(px - r * .25, py - r * .55); ctx.stroke();
  ctx.fillStyle = '#e0573f'; ctx.beginPath(); ctx.moveTo(px - r * .25, py - r * .55); ctx.lineTo(px + r * .45, py - r * .35); ctx.lineTo(px - r * .25, py - r * .12); ctx.closePath(); ctx.fill();
  const pl = RM || slowDev() ? .7 : .5 + .5 * Math.sin(pulse / 12); ctx.strokeStyle = 'rgba(255,248,225,' + (.3 + .5 * pl) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, r + 3, 0, 7); ctx.stroke();
}
function overPointer(e, down) {
  const o = OV(); const s = hexSize(); const rect = cv.getBoundingClientRect();
  const [x, y] = hexAt(e.clientX - rect.left, e.clientY - rect.top, s);
  if (x < 0 || y < 0 || x >= o.w || y >= o.h) { if (!down) { UI.hoverHex = null; dirty = true; renderHint(); } return; }
  if (!down) { if (!UI.hoverHex || UI.hoverHex[0] !== x || UI.hoverHex[1] !== y) { UI.hoverHex = [x, y]; dirty = true; renderHint(); } return; }
  if (e.pointerType === 'touch' || (e.touches || e.changedTouches)) { UI.hoverHex = [x, y]; dirty = true; renderHint(); clearTimeout(UI.hoverT); UI.hoverT = setTimeout(() => { UI.hoverHex = null; dirty = true; renderHint(); }, 2500); } // phones: a tap names the land for a moment
  if (UI.overEdit && isDM()) { UI.overSel = [x, y]; UI.tab = 'dm'; render(); return; }
  if (ST.readOnly) return toast('You can watch, but your access can\'t move the party.');
  travelTo(x, y);
}
// plain land names for players: grassland, woodland, marsh, lake or sea, with any river through it
const LAND = { p: 'Grassland', f: 'Woodland', h: 'Hills', m: 'Mountains', s: 'Marsh' };
let WATER_C = { key: '', map: null };
function waterKind(o, x, y) {
  if (WATER_C.key !== o.cells) { // flood-fill each body of water once: big or touching the map's edge is sea, otherwise a lake
    const m = new Array(o.w * o.h).fill(null), seen = new Set();
    for (let i = 0; i < o.w * o.h; i++) { if (o.cells[i] !== 'w' || seen.has(i)) continue; const q = [i], body = []; seen.add(i); let edge = false;
      while (q.length) { const j = q.pop(); body.push(j); const jx = j % o.w, jy = (j / o.w) | 0; if (jx === 0 || jy === 0 || jx === o.w - 1 || jy === o.h - 1) edge = true;
        hexNbrs(jx, jy, o.w, o.h).forEach(([a, b]) => { const k = b * o.w + a; if (o.cells[k] === 'w' && !seen.has(k)) { seen.add(k); q.push(k); } }); }
      const kind = edge || body.length >= 14 ? 'Sea' : 'Lake'; body.forEach(j => { m[j] = kind; }); }
    WATER_C = { key: o.cells, map: m };
  }
  return WATER_C.map[y * o.w + x] || 'Lake';
}
const riverAt = (o, x, y) => (o.rivers || []).some(r => r.split(';').includes(hk(x, y)));
function landName(o, x, y) { const c = o.cells[y * o.w + x]; return (c === 'w' ? waterKind(o, x, y) : LAND[c] || TER[c].n) + (c !== 'w' && riverAt(o, x, y) ? ' with a river' : ''); }
function hexLabel(o, x, y, full) {
  const t = TER[o.cells[y * o.w + x]], f = (o.feats || {})[hk(x, y)];
  if (!full && !overSeen(o, x, y)) return 'Unexplored';
  void t; return landName(o, x, y) + (f && f.k ? ' · ' + f.n + ' (' + FEAT[f.k].toLowerCase() + ')' : '') + (roadSetOf(o).has(hk(x, y)) ? ' · road' : '');
}
function overHint() {
  const o = OV(); let h = '<span>';
  h += '<b>Day ' + o.day + ', ' + clockText(o) + '</b> · ' + SEASONS[seasonOf(o)].n + (owxNow(o) ? ' · ' + esc(owxText(owxNow(o))) : '') + (isDark(o) ? ' · dark' : '') + ' · ' + PACE[o.pace].n + ' pace';
  if (UI.hoverHex) { const [x, y] = UI.hoverHex; h += ' · ' + esc(hexLabel(o, x, y, isDM())) + (isDM() && !overSeen(o, x, y) ? ' (hidden from players)' : ''); }
  else h += UI.overEdit ? ' · Edit mode: click a hex to change it' : ' · Click a dashed hex next to the party to travel';
  return h + '</span>' + (UI.overEdit ? '<button class="btn sm" data-a="overEdit">Done editing</button>' : '');
}
function renderTravel() {
  const o = OV();
  if (!o) { setHTML('p-turn', '<h2>Overland travel</h2><p class="muted">The DM hasn\'t set up an overland map yet.</p>'); return; }
  const per = legsPerDay(o), used = o.used || 0, hrsLeft = (per - used) * 8 / per;
  const SN = SEASONS[seasonOf(o)], dark = isDark(o), toSet = SN.set - hourNow(o);
  let h = '<h2>Day ' + o.day + ' · ' + SN.n + '</h2><div class="kv"><div><b>' + clockText(o) + '</b><span>' + (dark ? 'After dark' : toSet <= 1 ? 'Dusk' : 'Daylight') + '</span></div><div><b>' + (hrsLeft <= 0 ? '0' : hrsLeft % 1 ? hrsLeft.toFixed(1) : hrsLeft) + 'h</b><span>Marching left</span></div><div><b>' + PACE[o.pace].miles + '</b><span>Miles / day</span></div></div>';
  h += '<div class="econ">' + Array.from({ length: per }, (_, i) => '<span class="pip ' + (i < used ? 'n' : 'y') + '">' + (i < used ? 'Travelled' : 'Leg ' + (i + 1)) + '</span>').join('') + (used > per ? '<span class="pip" style="border-color:var(--foe)">+' + ((used - per) * 8 / per) + 'h forced</span>' : '') + '</div>';
  h += '<p class="small" style="margin:2px 0 0">☀ Sunrise ' + fmtHr(SN.rise) + ' · Sunset ' + fmtHr(SN.set) + ' · ' + (SN.set - SN.rise) + ' hours of daylight' + (dark ? ' · <b style="color:#f3a08f">marching in the dark</b>' : '') + '</p>';
  if (dark || toSet <= 2 || o.lit) {
    const dv = partyDarkvision();
    h += '<div class="card" style="margin-top:8px"><b>Light</b><p class="small muted" style="margin:4px 0 8px">' + (o.lit ? 'Torches or lanterns are lit: the party sees its own surroundings, but nothing on the horizon except other lights.' : 'No light: the party can\'t make out what lies ahead after dark' + (dv.length ? ', though ' + dv.join(' and ') + (dv.length > 1 ? ' see' : ' sees') + ' nearby shapes in shades of grey with darkvision' : '') + '.') + '</p>' + sw(o.lit, 'lit', 'Torches or lanterns lit') + '</div>';
  }
  if (isDM()) h += '<div class="row" style="margin-top:8px"><label class="f" style="grid-auto-flow:column;align-items:center;gap:6px">Season <select id="season" data-c="season" style="width:auto">' + Object.keys(SEASONS).map(k => '<option value="' + k + '"' + (seasonOf(o) === k ? ' selected' : '') + '>' + SEASONS[k].n + '</option>').join('') + '</select></label><label class="f" style="grid-auto-flow:column;align-items:center;gap:6px">Weather <select data-c="owx" style="width:auto">' + Object.keys(OWX).map(k => '<option value="' + k + '"' + ((owxNow(o) || {}).w === k ? ' selected' : '') + '>' + OWX[k] + '</option>').join('') + '</select></label><button class="btn sm" data-a="owxRoll" title="Roll new weather for the season">Reroll</button><label class="pick" style="padding:2px 8px"><input type="checkbox" class="tg" data-c="owxFx"' + (ST.table.wxFx !== false ? ' checked' : '') + '>Show weather</label></div>';
  if (isDM() && sysB()) { const wc = wencCfg(); h += '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px"><label class="pick" style="padding:2px 8px" title="Basic Fantasy: a d6 every 4 hours of travel and 3 times a night; a 1 means an encounter from the 2d8 table for the land. Only you see the rolls."><input type="checkbox" class="tg" data-c="wencEnc"' + (wc.enc ? ' checked' : '') + '>Wilderness encounters</label><label class="pick" style="padding:2px 8px" title="Basic Fantasy: striking out into trackless forest, swamp, hills or mountains, the leader makes a secret save (adjusted by Wisdom) or the party gets lost. Once a day."><input type="checkbox" class="tg" data-c="wencLost"' + (wc.lost ? ' checked' : '') + '>Getting lost</label><button class="btn sm" data-a="wencNow">Roll a check now</button></div>'; }
  if (sysC()) h += cairnTravelHtml(o);
  h += '<h3>Pace</h3><div class="seg" role="group">' + Object.keys(PACE).map(k => '<button data-a="pace" data-v="' + k + '" aria-pressed="' + (o.pace === k) + '">' + PACE[k].n + ' · ' + PACE[k].legs + ' hexes</button>').join('') + '</div>';
  h += '<p class="small muted">Each hex is 6 miles. Plains and roads take one leg; forest, hills and swamp take two; mountains three. Water needs a boat.</p>';
  if (used >= per || o.forced) {
    const extra = Math.max(0, used * 8 / per - 8);
    h += '<div class="card" style="margin-top:10px"><b>Forced march</b><p class="small muted" style="margin:4px 0 8px">The party has the stamina for about 8 hours of marching a day. Pushing on past that wears them down: At the end of each extra hour every character makes a Constitution save (DC 10 + 1 per hour past 8) or gains a level of exhaustion.' + (extra ? ' Pushed ' + (extra % 1 ? extra.toFixed(1) : extra) + 'h so far.' : '') + '</p>' + sw(o.forced, 'forced', 'Forced march') + '</div>';
  }
  h += '<h3>Make camp (starts day ' + (o.day + 1) + ')</h3><div class="row"><button class="btn pri" data-a="camp" data-v="fire">Camp with a campfire</button><button class="btn" data-a="camp" data-v="cold">Cold camp, no fire</button></div><p class="small muted" style="margin:4px 0 0">A campfire lights the camp through the night but can be seen from far away. A cold camp stays hidden in the dark.</p>';

  const p = o.party; h += '<h3>Party location</h3><p style="margin:0">' + esc(hexLabel(o, p.x, p.y, false)) + '</p>';
  const found = Object.keys(o.feats || {}).filter(k => { const f = o.feats[k]; if (!f || !f.k) return false; const [x, y] = k.split(',').map(Number); return overSeen(o, x, y); });
  h += '<h3>Places discovered (' + found.length + ')</h3>' + (found.length ? '<ul class="small" style="margin:0;padding-left:18px">' + found.map(k => '<li>' + esc(o.feats[k].n) + ' · ' + FEAT[o.feats[k].k] + '</li>').join('') + '</ul>' : '<p class="small muted" style="margin:0">Nothing yet.</p>');
  const n = o.rev.split('').filter(c => c === '1').length;
  h += '<p class="small muted">' + n + ' of ' + o.w * o.h + ' hexes explored (' + Math.round(n * 31) + ' square miles).</p>';
  setHTML('p-turn', h);
}
function overDMPanel() {
  const o = OV();
  let h = '<h2>Overland map</h2>';
  h += '<div class="grid2"><label class="f">Region type<select id="genClimate" data-c="genClimate">' + Object.keys(CLIMATE).map(k => '<option value="' + k + '"' + ((UI.genClimate || 'temperate') === k ? ' selected' : '') + '>' + CLIMATE[k] + '</option>').join('') + '</select></label>' +
    '<label class="f">Size<select id="genSize" data-c="genSize">' + [['20x14', 'Small · 120 × 84 mi'], ['26x18', 'Medium · 156 × 108 mi'], ['34x22', 'Large · 204 × 132 mi']].map(([v, n]) => '<option value="' + v + '"' + ((UI.genSize || '26x18') === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div>';
  h += '<div class="row" style="margin-top:8px">' + (o && UI.confirm === 'gen' ? '<button class="btn sm pri" data-a="genOver" data-v="yes">Replace the whole region?</button>' : '<button class="btn sm' + (o ? '' : ' pri') + '" data-a="genOver">' + (o ? 'Generate a new region' : 'Generate a region') + '</button>') + '</div>';
  if (!o) return h + '<p class="small muted">I\'ll lay out terrain, rivers, roads, towns and points of interest. You can change any hex afterwards.</p>';
  h += '<p class="small" style="margin:10px 0 0"><b>Day ' + (o.day || 1) + ', ' + fmtHr(hourNow(o)) + '</b></p>' + waitHtml(true);
  if (UI.wencQ) h += '<div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap;align-items:center"><span class="small">Last encounter: <b>' + esc((UI.wencQ.mi >= 0 ? UI.wencQ.count + ' × ' : '') + UI.wencQ.name) + '</b></span><button class="btn sm pri" data-a="wencBuild">Build battle map</button>' + (UI.wencQ.mi >= 0 && UI.wencQ.ms > 2 ? '<button class="btn sm" data-a="wencBuild" data-v="ambush">As an ambush</button>' : '') + '</div>';
  h += '<div class="row" style="margin-top:8px">' + sw(UI.overEdit, 'overEdit', 'Edit hexes (click the map)') + '<label class="pick" style="padding:4px 8px"><input type="checkbox" class="tg" data-c="overNbr"' + (o.nbr ? ' checked' : '') + '>Also reveal neighbouring hexes</label>' +
    (UI.confirm === 'overReset' ? '<button class="btn sm pri" data-a="overReset" data-v="yes">Hide everything again?</button>' : '<button class="btn sm" data-a="overReset">Reset explored</button>') + '</div>';
  const sel = UI.overSel;
  if (UI.overEdit && sel) {
    const [x, y] = sel, k = hk(x, y), f = (o.feats || {})[k] || {}, roadOn = roadSetOf(o).has(k);
    h += '<h3>Hex ' + x + ', ' + y + (overSeen(o, x, y) ? ' · revealed' : ' · hidden') + '</h3><div class="grid2">' +
      '<label class="f">Terrain<select id="hxT" data-c="hxT">' + Object.keys(TER).map(t => '<option value="' + t + '"' + (o.cells[y * o.w + x] === t ? ' selected' : '') + '>' + TER[t].n + '</option>').join('') + '</select></label>' +
      '<label class="f">Place<select id="hxF" data-c="hxF"><option value="">None</option>' + Object.keys(FEAT).map(t => '<option value="' + t + '"' + (f.k === t ? ' selected' : '') + '>' + FEAT[t] + '</option>').join('') + '</select></label>' +
      '<label class="f" style="grid-column:1/-1">Name<input type="text" id="hxN-' + k + '" value="' + esc(f.n || '') + '" data-c="hxN" maxlength="40"></label>' +
      '<label class="f" style="grid-column:1/-1">DM note (shown only to you when the party reveals this hex)<input type="text" id="hxNote-' + k + '" value="' + esc((o.notes || {})[k] || '') + '" data-c="hxNote" maxlength="300"></label></div>' +
      '<div class="row" style="margin-top:8px"><button class="btn sm" data-a="hxRev">' + (overSeen(o, x, y) ? 'Hide from players' : 'Reveal to players') + '</button><button class="btn sm" data-a="hxParty">Move party here</button>' + (roadOn ? '' : '') + '</div>';
  } else if (UI.overEdit) h += '<p class="small muted">Click any hex on the map to change its terrain, add a town or ruin, name it, or leave yourself a note.</p>';
  h += '<p class="small muted" style="margin-top:12px">Seed ' + o.seed + ' · ' + CLIMATE[o.climate] + '. Players follow whichever map you switch to at the top.</p>';
  return h;
}
A.mode = d => { if (!ST.owner) return; if (d.v === 'over' && !modeOver()) clkToOver(); else if (d.v === 'battle' && modeOver()) clkFromOver(); if (d.v === 'over' && !OV()) { UI.tab = 'dm'; UI.dmSub = 'over'; write('table/main', 'update', { mode: 'over' }); toast('Generate a region in the DM tab to start.'); return; } write('table/main', 'update', { mode: d.v }); UI.hexZoom = 0; };
A.genOver = d => { setTimeout(() => { const o = OV(); if (o && !owxNow(o)) owxNewDay(o, o.day || 1); }, 120);
  if (OV() && d.v !== 'yes') { UI.confirm = 'gen'; render(); return; } UI.confirm = null;
  const [w, h] = (UI.genSize || '26x18').split('x').map(Number);
  const o = genRegion(Math.floor(Math.random() * 1e9), w, h, UI.genClimate || 'temperate'); o.season = seasonOf(OV());
  write('table/main', 'set', Object.assign(clone(ST.table), { over: o, mode: 'over' }));
  lastRev = null; UI.overSel = null; UI.hexZoom = 0;
  addLog({ k: 'sys', head: 'A new region lies before the party. Day 1 begins in ' + ((o.feats[hk(o.party.x, o.party.y)] || {}).n || 'the wilds') + '.' });
};
A.overEdit = () => { UI.overEdit = !UI.overEdit; if (!UI.overEdit) UI.overSel = null; render(); };
A.overReset = d => { if (d.v !== 'yes') { UI.confirm = 'overReset'; render(); return; } UI.confirm = null; const o = OV(); const rev = Array(o.w * o.h).fill('0'); rev[o.party.y * o.w + o.party.x] = '1'; lastRev = null; write('table/main', 'update', { over: { rev: rev.join('') } }); };
A.pace = d => write('table/main', 'update', { over: { pace: d.v, used: Math.min(OV().used || 0, PACE[d.v].legs) } });
A.camp = d => makeCamp(d && d.v === 'fire');
A.lit = () => { const o = OV(); write('table/main', 'update', { over: { lit: !o.lit } }); addLog({ k: 'sys', head: o.lit ? 'The party puts out its lights.' : 'The party lights torches against the dark.' }); };
function partyDarkvision() { return toks().filter(t => t.kind === 'pc' && t.side === 'party' && !t.dead && ((S.SPECIES[t.species] && S.SPECIES[t.species].dv) || t.dv)).map(t => t.name); }
A.forced = () => { const o = OV(); write('table/main', 'update', { over: { forced: !o.forced } }); if (!o.forced) addLog({ k: 'sys', head: 'The party pushes on into a forced march.' }); };
A.hxRev = () => { const o = OV(), [x, y] = UI.overSel, i = y * o.w + x; const rev = o.rev.split(''); rev[i] = rev[i] === '1' ? '0' : '1'; write('table/main', 'update', { over: { rev: rev.join('') } }); };
A.hxParty = () => { const o = OV(), [x, y] = UI.overSel; const rev = o.rev.split(''); rev[y * o.w + x] = '1'; write('table/main', 'update', { over: { party: { x, y }, rev: rev.join('') } }); };
function overChange(el) {
  const k = el.dataset.c, o = OV();
  if (k === 'genClimate') { UI.genClimate = el.value; return true; }
  if (k === 'genSize') { UI.genSize = el.value; return true; }
  if (!o) return false;
  if (k === 'overNbr') { write('table/main', 'update', { over: { nbr: el.checked } }); return true; }
  if (!UI.overSel) return false;
  const [x, y] = UI.overSel, key = hk(x, y);
  if (k === 'hxT') { const c = o.cells.split(''); c[y * o.w + x] = el.value; write('table/main', 'update', { over: { cells: c.join('') } }); return true; }
  if (k === 'hxF') { const f = (o.feats || {})[key] || {}; const nf = el.value ? { k: el.value, n: f.n || FEAT[el.value] } : null; write('table/main', 'update', { over: { feats: { [key]: nf } } }); return true; }
  if (k === 'hxN') { const f = (o.feats || {})[key]; if (!f || !f.k) { toast('Pick a place type first.'); return true; } write('table/main', 'update', { over: { feats: { [key]: { k: f.k, n: el.value.slice(0, 40) || FEAT[f.k] } } } }); return true; }
  if (k === 'hxNote') { write('table/main', 'update', { over: { notes: { [key]: el.value.slice(0, 300) } } }); return true; }
  return false;
}

/* ----- DM-only scene descriptions (Claude) ----- */
const SC = { sample: null, doc: null, ctl: null, busy: false, text: '', err: '', lastKey: null, hist: [], season: 'spring', auto: true, loaded: false };
const DIRS = y => (y & 1) ? [['east', 1, 0], ['west', -1, 0], ['north-east', 1, -1], ['north-west', 0, -1], ['south-east', 1, 1], ['south-west', 0, 1]] : [['east', 1, 0], ['west', -1, 0], ['north-east', 0, -1], ['north-west', -1, -1], ['south-east', 0, 1], ['south-west', -1, 1]];
function sceneSave() { if (SC.doc) SC.doc.set({ hist: SC.hist, season: SC.season, auto: SC.auto }).catch(() => { /* best effort */ }); }
async function sceneBoot(cl) {
  try { SC.sample = await cl.use('sample'); } catch (e) { SC.sample = null; }
  if (ST.live && ST.uid && ST.uid !== 'anon') {
    try {
      SC.doc = ST.db.doc('data/users/' + ST.uid + '/scene');
      const d = await SC.doc.get();
      if (d.exists) { const v = d.data(); SC.hist = Array.isArray(v.hist) ? clone(v.hist).slice(-15) : []; SC.season = v.season || 'spring'; if (OV() && !OV().season && v.season && SEASONS[v.season]) write('table/main', 'update', { over: { season: v.season } }); SC.auto = v.auto !== false; }
    } catch (e) { SC.doc = null; }
  }
  SC.loaded = true; render();
}

function renderNar() {
  if (!ST.owner) { setHTML('p-nar', ''); return; }
  const h = recapHtml();
  setHTML('p-nar', h);
}
/* ================= Cairn (2nd Edition) mode ================= */
// Rules and content from Cairn by Yochai Gal (cairnrpg.com), CC BY-SA 4.0.
const CA = window.CAIRN || { monsters: [], spellbooks: [], backgrounds: [], items: [] }, CR = window.CR || new Proxy({}, { get: () => () => ({ ok: false, text: '', lines: [] }) }); // Cairn is retired; its files are no longer loaded
const sysC = () => false; // Cairn has been retired: Basic Fantasy is the only system
const isC = t => false;
const RANGED_RX = /bow|sling|crossbow|blunderbuss|dart|thrown|javelin|pistol|musket|breath|spit|squirt|spray|ray|bolt/i;
UI.cmode = 'normal';

/* ---------- generator ---------- */
function openCG() { UI.cg = { step: 0, bg: null, name: '', color: '#3fa796', rolled: false, swapped: false, picks: [], traits: {}, bond: null, omen: null, youngest: false, extra: [], drop: [] }; $('#cc').hidden = false; renderCG(); }
const CG_STEPS = ['Background', 'Roll', 'Story', 'Review'];
function cgRollStats() { const g = UI.cg; g.str = CR.roll3d6(); g.dex = CR.roll3d6(); g.wil = CR.roll3d6(); g.hp = R.die(6); g.age = R.die(20) + R.die(20) + 10; g.gold = CR.roll3d6(); g.rolled = true; g.swapped = false; g.orig = { str: g.str, dex: g.dex, wil: g.wil }; }
function cgRollAllStory() {
  const g = UI.cg, bg = CR.bg(g.bg);
  bg.tables.forEach((T, i) => { if (g.picks[i] == null && T.rows.length) g.picks[i] = R.die(T.rows.length) - 1; });
  Object.keys(CA.traits).forEach(k => { if (!g.traits[k]) g.traits[k] = CA.traits[k][R.die(10) - 1]; });
  if (g.bond == null) g.bond = R.die(20) - 1;
  if (g.youngest && g.omen == null) g.omen = R.die(20) - 1;
}
function cgProblems(g) {
  const p = [];
  if (!g.bg) p.push('Choose or roll a background.');
  if (!g.name.trim()) p.push('Pick a name.');
  if (!g.rolled) p.push('Roll attributes and Hit Protection.');
  if (g.bg) CR.bg(g.bg).tables.forEach((T, i) => { if (T.rows.length && g.picks[i] == null) p.push('Roll: ' + T.q); });
  if (Object.keys(CA.traits).some(k => !g.traits[k])) p.push('Roll your traits.');
  if (g.bond == null) p.push('Roll a bond.');
  return p;
}
function cgBuild() {
  const g = UI.cg;
  const t = CR.buildPC({ bg: g.bg, name: g.name.trim(), color: g.color, str: g.str, dex: g.dex, wil: g.wil, hp: g.hp, age: g.age, gold: g.gold, picks: g.picks, traits: g.traits, bond: g.bond, omen: g.youngest ? g.omen : null, owner: ST.uid });
  t.items = t.items.filter((it, i) => !g.drop.includes(i)).concat(g.extra.map(x => CR.makeItem(x)));
  return t;
}
function renderCG() {
  const g = UI.cg; if (!g) return; const st = g.step; let b = '';
  if (st === 0) {
    b += '<div class="row"><button class="btn pri" data-a="cgRollBg">Roll a d20 background</button><span class="small muted">or choose one below</span></div><div class="choices" style="margin-top:10px">' + CA.bgs.map((bg, i) => '<button class="choice" data-a="cgBg" data-v="' + bg.k + '" aria-pressed="' + (g.bg === bg.k) + '"><b>' + (i + 1) + '. ' + esc(bg.n) + '</b><span>' + esc((bg.blurb || '').slice(0, 120)) + ((bg.blurb || '').length > 120 ? '…' : '') + '</span></button>').join('') + '</div>';
    if (g.bg) { const bg = CR.bg(g.bg); b += '<h3>Name</h3><div class="row">' + bg.names.map(n => '<button class="btn sm' + (g.name === n ? ' on' : '') + '" data-a="cgName" data-v="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div><label class="f" style="margin-top:8px">Or your own<input type="text" id="cgNameIn" value="' + esc(g.name) + '" data-c="cgNameIn" maxlength="40"></label>'; }
    b += '<h3>Token colour</h3><div class="swatches">' + COLORS.map(c => '<button data-a="cgColor" data-v="' + c + '" aria-pressed="' + (g.color === c) + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>').join('') + '</div>';
  } else if (st === 1) {
    if (!g.rolled) b += '<p>Roll 3d6 for Strength, Dexterity and Willpower, in that order, then 1d6 for Hit Protection. You may swap any two attributes afterwards.</p><button class="btn pri" data-a="cgRoll">Roll the dice</button>';
    else {
      b += '<div class="abtbl" style="grid-template-columns:repeat(3,minmax(0,1fr))">' + CR.ATTRS.map(a => '<div><b>' + a.toUpperCase() + '</b><span class="fin">' + g[a] + '</span><span class="small muted">' + CR.NAMES[a] + '</span></div>').join('') + '</div>';
      b += '<div class="kv"><div><b>' + g.hp + '</b><span>Hit Protection (1d6)</span></div><div><b>' + g.age + '</b><span>Age (2d20+10)</span></div><div><b>' + g.gold + '</b><span>Gold (3d6)</span></div></div>';
      if (!g.swapped) b += '<h3>Swap two attributes (optional, once)</h3><div class="row"><select id="cgSwA" style="width:auto">' + CR.ATTRS.map(a => '<option value="' + a + '">' + a.toUpperCase() + '</option>').join('') + '</select><span>with</span><select id="cgSwB" style="width:auto">' + CR.ATTRS.map((a, i) => '<option value="' + a + '"' + (i === 1 ? ' selected' : '') + '>' + a.toUpperCase() + '</option>').join('') + '</select><button class="btn sm" data-a="cgSwap">Swap</button></div>';
      else b += '<p class="small muted">Swapped. <button class="btn sm" data-a="cgUnswap">Undo swap</button></p>';
      b += '<p class="small muted" style="margin-top:10px">Cairn says to roll once and live with it. <button class="btn sm" data-a="cgRoll">Reroll anyway (DM\'s call)</button></p>';
    }
  } else if (st === 2) {
    const bg = CR.bg(g.bg);
    b += '<div class="row"><button class="btn pri" data-a="cgRollAll">Roll everything left</button></div>';
    bg.tables.forEach((T, i) => {
      b += '<div class="card" style="margin-top:10px"><b>' + esc(T.q) + '</b>' + (T.text ? '<p class="small muted" style="margin:4px 0">' + esc(T.text) + '</p>' : '');
      if (T.rows.length) {
        b += '<div class="row" style="margin-top:6px"><button class="btn sm" data-a="cgPick" data-t="' + i + '" data-v="roll">Roll d' + T.rows.length + '</button><select data-c="cgPick" data-t="' + i + '" id="cgPick' + i + '" style="width:auto;max-width:100%"><option value="">Choose…</option>' + T.rows.map((r, ri) => '<option value="' + ri + '"' + (g.picks[i] === ri ? ' selected' : '') + '>' + esc(r.r) + '. ' + esc(r.text.slice(0, 60)) + '</option>').join('') + '</select></div>';
        if (g.picks[i] != null) { const row = T.rows[g.picks[i]]; b += '<p style="margin:8px 0 0">' + esc(row.text) + '</p>' + (row.items.length ? '<p class="small muted" style="margin:4px 0 0">Adds: ' + esc(row.items.map(it => it.gold ? it.gold + ' gp' : it.n).join(', ')) + '</p>' : ''); }
      }
      b += '</div>';
    });
    b += '<h3>Traits</h3><div class="grid2">' + Object.keys(CA.traits).map(k => '<div class="row" style="justify-content:space-between;background:var(--p2);border-radius:8px;padding:6px 10px"><span><span class="muted small">' + esc(k) + '</span> ' + esc(g.traits[k] || '—') + '</span><button class="btn sm" data-a="cgTrait" data-v="' + esc(k) + '">Roll</button></div>').join('') + '</div>';
    b += '<div class="card" style="margin-top:10px"><b>Bond</b> <button class="btn sm" data-a="cgBond">Roll d20</button>' + (g.bond != null ? '<p style="margin:6px 0 0">' + esc(CA.bonds[g.bond].text) + '</p>' : '') + '</div>';
    b += '<div class="card" style="margin-top:10px"><label class="pick" style="padding:0;border:0;background:none"><input type="checkbox" class="tg" data-c="cgYoung"' + (g.youngest ? ' checked' : '') + '>I\'m the youngest in the party: roll an Omen and read it aloud</label>' + (g.youngest ? ' <button class="btn sm" data-a="cgOmen">Roll d20</button>' + (g.omen != null ? '<p style="margin:6px 0 0">' + esc(CA.omens[g.omen]) + '</p>' : '') : '') + '</div>';
  } else {
    const probs = cgProblems(g);
    if (!probs.length) {
      const t = CR.buildPC({ bg: g.bg, name: g.name, str: g.str, dex: g.dex, wil: g.wil, hp: g.hp, age: g.age, gold: g.gold, picks: g.picks, traits: g.traits, bond: g.bond, omen: g.youngest ? g.omen : null });
      const all = t.items;
      const kept = all.filter((it, i) => !g.drop.includes(i)).concat(g.extra);
      const used = kept.reduce((a, it) => a + CR.slotsOf(it), 0);
      b += '<div class="grid2"><div class="card"><h2 style="margin:0">' + esc(g.name) + '</h2><p class="muted small" style="margin:2px 0 8px">' + esc(CR.bg(g.bg).n) + ' · age ' + g.age + '</p><div class="kv"><div><b>' + g.hp + '</b><span>HP</span></div><div><b>' + CR.armorOf({ kind: 'pc', items: kept }) + '</b><span>Armor</span></div><div><b>' + t.gold + '</b><span>Gold</span></div></div><div class="kv">' + CR.ATTRS.map(a => '<div><b>' + g[a] + '</b><span>' + a.toUpperCase() + '</span></div>').join('') + '</div><p class="small">' + esc(Object.keys(g.traits).map(k => g.traits[k]).join(', ')) + '</p></div>';
      b += '<div class="card"><b>Inventory · ' + used + ' / 10 slots</b><ul class="small" style="margin:6px 0 0;padding-left:18px">' + all.map((it, i) => g.drop.includes(i) ? '' : '<li>' + esc(itemLabel(it)) + ' <button class="btn sm" style="min-height:24px;padding:0 6px" data-a="cgDrop" data-v="' + i + '" aria-label="Remove ' + esc(it.n) + '">×</button></li>').join('') + g.extra.map((it, i) => '<li>' + esc(itemLabel(it)) + ' <button class="btn sm" style="min-height:24px;padding:0 6px" data-a="cgDropX" data-v="' + i + '">×</button></li>').join('') + '</ul>' +
        '<div class="row" style="margin-top:8px"><input type="text" id="cgItem" placeholder="Add an item, e.g. Short sword (d8)" style="flex:1"><button class="btn sm" data-a="cgAddItem">Add</button></div><p class="small muted" style="margin:6px 0 0">Some background results describe gear in words. Add anything they mention here. Format: Name (d8, bulky, 2 Armor, 3 uses, petty).</p></div></div>';
      b += used >= 10 ? '<p class="probs">That\'s a full inventory: a full pack drops HP to 0. Remove something.</p>' : '<p>Ready for the Wood.</p>';
    } else b += '<div class="probs"><b>Still to do:</b><ul>' + probs.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul></div>';
  }
  const ok = !cgProblems(g).length;
  const h = '<div class="sheet"><header><h2>New Cairn character</h2><button class="btn sm" data-a="ccClose">Close</button></header><nav class="steps">' + CG_STEPS.map((s, i) => '<button data-a="cgStep" data-v="' + i + '" aria-current="' + (i === st) + '"' + ((i === 1 && !g.bg) || (i === 2 && !g.bg) ? ' disabled' : '') + '>' + (i + 1) + '. ' + s + '</button>').join('') + '</nav><div class="ccbody">' + b + '</div><div class="ccfoot"><button class="btn" data-a="cgStep" data-v="' + Math.max(0, st - 1) + '"' + (st === 0 ? ' disabled' : '') + '>Back</button>' + (st < 3 ? '<button class="btn pri" data-a="cgStep" data-v="' + (st + 1) + '"' + (!g.bg ? ' disabled' : '') + '>Next: ' + CG_STEPS[st + 1] + '</button>' : '<button class="btn pri" data-a="cgSave"' + (ok ? '' : ' disabled') + '>Enter the Wood</button>') + '</div></div>';
  const el = $('#cc'); const a = document.activeElement, aid = a && a.id; const sc = el.scrollTop; el.innerHTML = h; el.scrollTop = sc; if (aid && document.getElementById(aid)) document.getElementById(aid).focus();
}
function itemLabel(it) {
  if (it.spell) { const t = []; if (it.kind === 'scroll') t.push('petty'); return (it.kind === 'scroll' ? 'Scroll' : 'Spellbook') + ': ' + it.spell + (t.length ? ' (' + t.join(', ') + ')' : ''); }
  const t = []; if (it.kind === 'relic') t.push('relic'); if (it.dmg) t.push(it.dmg); if (it.armor) t.push((it.n.match(/shield|helmet|gambeson/i) ? '+' : '') + it.armor + ' Armor'); if (it.blast) t.push('blast'); if (it.bulky) t.push('bulky'); if (it.petty) t.push('petty'); if (it.uses != null) t.push((it.usesMax ? it.uses + '/' + it.usesMax : it.uses) + (it.charges ? ' charges' : ' uses'));
  return it.n + (t.length ? ' (' + t.join(', ') + ')' : '');
}
function parseItemText(s) {
  s = String(s || '').trim().slice(0, 80); if (!s) return null;
  const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(s); const it = { n: (m ? m[1] : s).trim() || 'Item' };
  if (m) m[2].split(',').map(x => x.trim()).forEach(p => {
    if (/^\d*d\d+(\+d\d+)?$/i.test(p)) it.dmg = p.toLowerCase(); else if (/^\+?\d\s*armor$/i.test(p)) it.armor = parseInt(p.replace('+', ''), 10);
    else if (/^bulky$/i.test(p)) it.bulky = true; else if (/^petty$/i.test(p)) it.petty = true; else if (/^blast$/i.test(p)) it.blast = true;
    else if (/^\d+\s*uses?$/i.test(p)) it.uses = parseInt(p, 10); else it.note = (it.note ? it.note + ', ' : '') + p;
  });
  return it;
}
A.cgRollBg = () => { const bg = CA.bgs[R.die(20) - 1]; UI.cg.bg = bg.k; UI.cg.picks = []; UI.cg.drop = []; renderCG(); toast('d20: ' + bg.n); };
A.cgBg = d => { if (UI.cg.bg !== d.v) { UI.cg.picks = []; UI.cg.drop = []; } UI.cg.bg = d.v; renderCG(); };
A.cgName = d => { UI.cg.name = d.v; renderCG(); };
A.cgColor = d => { UI.cg.color = d.v; renderCG(); };
A.cgStep = d => { UI.cg.step = +d.v; renderCG(); $('#cc').scrollTop = 0; };
A.cgRoll = () => { cgRollStats(); renderCG(); };
A.cgSwap = () => { const g = UI.cg, a = $('#cgSwA').value, b2 = $('#cgSwB').value; if (a === b2) return toast('Pick two different attributes.'); const t = g[a]; g[a] = g[b2]; g[b2] = t; g.swapped = true; renderCG(); };
A.cgUnswap = () => { const g = UI.cg; Object.assign(g, g.orig); g.swapped = false; renderCG(); };
A.cgPick = d => { const T = CR.bg(UI.cg.bg).tables[+d.t]; UI.cg.picks[+d.t] = R.die(T.rows.length) - 1; UI.cg.drop = []; renderCG(); };
A.cgTrait = d => { UI.cg.traits[d.v] = CA.traits[d.v][R.die(10) - 1]; renderCG(); };
A.cgBond = () => { UI.cg.bond = R.die(20) - 1; UI.cg.drop = []; renderCG(); };
A.cgOmen = () => { UI.cg.omen = R.die(20) - 1; renderCG(); };
A.cgRollAll = () => { cgRollAllStory(); UI.cg.drop = []; renderCG(); };
A.cgDrop = d => { UI.cg.drop.push(+d.v); renderCG(); };
A.cgDropX = d => { UI.cg.extra.splice(+d.v, 1); renderCG(); };
A.cgAddItem = () => { const it = parseItemText($('#cgItem').value); if (it) UI.cg.extra.push(it); renderCG(); };
A.cgSave = () => {
  if (cgProblems(UI.cg).length) return;
  const t = cgBuild(); t.id = R.uid(); t.x = -9; t.y = -9; t.off = true; CR.checkLoad(t);
  putTok(t); addLog({ k: 'sys', head: t.name + ' the ' + t.bgName + ' steps out of the Wood.' + (t.omen ? ' Omen: ' + t.omen : '') });
  if (inCombat()) setTimeout(() => addToInit(t.id), 60);
  UI.sel = t.id; UI.cg = null; $('#cc').hidden = true; UI.tab = 'sheet'; render();
};
function cgChange(el) {
  const k = el.dataset.c, g = UI.cg; if (!g) return false;
  if (k === 'cgPick') { g.picks[+el.dataset.t] = el.value === '' ? null : +el.value; g.drop = []; renderCG(); return true; }
  if (k === 'cgYoung') { g.youngest = el.checked; renderCG(); return true; }
  if (k === 'cgNameIn') { g.name = el.value.slice(0, 40); return true; }
  return false;
}

function itemBlurb(it) {
  const L = t => '<span class="l" style="display:block">' + esc(t) + '</span>';
  let h = '';
  if (it.spell) { h += L(CR.spellText(it)); if (it.desc && it.kind !== 'scroll') h += '<span class="l" style="display:block;font-style:italic">' + esc(it.desc) + '</span>'; return h; }
  if (it.desc) h += L(it.desc.slice(0, 260));
  if (it.note) h += L(it.note);
  if (it.recharge) h += L('Recharge: ' + it.recharge);
  return h;
}
/* ---------- sheet ---------- */
function sheetC(t, edit) {
  const pc = t.kind === 'pc', arm = CR.armorOf(t);
  let h = '<div class="kv kvs"><div><b>' + arm + '</b><span>Armor</span></div><div><b>' + Math.max(0, t.hp) + '<small style="font-size:15px">/' + t.maxHp + '</small></b><span>Hit Protection</span></div><div><b>' + (pc ? CR.slotsUsed(t) + '<small style="font-size:15px">/10</small>' : (t.speed || 40)) + '</b><span>' + (pc ? 'Slots used' : 'Speed (ft)') + '</span></div></div>';
  if (edit) h += '<div class="row hprow"><input type="number" id="hpAmt" min="0" value="3" aria-label="Amount"><button class="btn sm" data-a="cHp" data-v="dmg" title="Damage after armor">Damage</button><button class="btn sm" data-a="cHp" data-v="heal">Restore HP</button></div>';
  h += '<h3>Attributes · click to save</h3><div class="kv">' + CR.ATTRS.map(a => '<div><button class="btn" style="width:100%;text-align:center" data-a="cSave" data-v="' + a + '"><b style="font:400 24px var(--title)">' + t[a] + '</b><span class="small muted">/' + t.max[a] + ' ' + a.toUpperCase() + '</span></button>' + (edit ? '<div class="row" style="justify-content:center;margin-top:4px"><button class="btn sm" data-a="cAttr" data-k="' + a + '" data-v="-1" aria-label="Lower ' + a + '">−</button><button class="btn sm" data-a="cAttr" data-k="' + a + '" data-v="1" aria-label="Raise ' + a + '">+</button></div>' : '') + '</div>').join('') + '</div>';
  if (pc) {
    h += '<h3>Inventory · ' + CR.slotsUsed(t) + ' of 10 slots (backpack holds 6)</h3>';
    if (CR.slotsUsed(t) >= 10) h += '<p class="small" style="color:#f3a08f;margin:0 0 6px">Full inventory: HP is 0 until something is dropped.</p>';
    h += '<div class="log">' + (t.items || []).map(it => '<div class="le" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:140px">' + esc(itemLabel(it)) + (it.armor && it.off ? ' <span class="muted small">(not worn)</span>' : '') + itemBlurb(it) + '</span>' + (edit ? (it.spell ? '<button class="btn sm' + (it.kind === 'scroll' ? '' : ' pri') + '" data-a="cCast" data-id="' + esc(it.id) + '" title="' + (it.kind === 'scroll' ? 'Read aloud. The scroll vanishes; no Fatigue.' : 'Hold in both hands and read aloud. Adds 1 Fatigue.') + '">' + (it.kind === 'scroll' ? 'Read scroll' : 'Cast') + '</button>' : '') + (it.uses != null ? '<button class="btn sm" data-a="cUse" data-id="' + esc(it.id) + '" data-v="-1"' + (it.uses <= 0 ? ' disabled' : '') + '>Use</button>' : '') + (it.charges && it.uses < it.usesMax ? '<button class="btn sm" data-a="cRecharge" data-id="' + esc(it.id) + '" title="' + esc(it.recharge || 'Recharge') + '">Recharge</button>' : '') + (it.armor ? '<button class="btn sm" data-a="cWear" data-id="' + esc(it.id) + '">' + (it.off ? 'Wear' : 'Take off') + '</button>' : '') + (it.id !== 'pack' ? '<button class="btn sm" data-a="cDrop" data-id="' + esc(it.id) + '" aria-label="Drop ' + esc(it.n) + '">Drop</button>' : '') : '') + '</div>').join('') + (t.fatigue ? Array.from({ length: t.fatigue }, () => '<div class="le" style="border-left-color:var(--foe)">Fatigue</div>').join('') : '') + '</div>';
    if (edit) h += '<div class="row" style="margin-top:8px"><input type="text" id="cItem" placeholder="Add: Long sword (d10, bulky)" style="flex:1"><button class="btn sm" data-a="cAdd">Add item</button><button class="btn sm' + (UI.shop ? ' on' : '') + '" data-a="cShop" aria-expanded="' + !!UI.shop + '">Marketplace</button></div>';
    if (edit && UI.shop) h += shopHtml(t);
    h += '<div class="row" style="margin-top:8px"><span>Fatigue ' + (t.fatigue | 0) + '</span>' + (edit ? '<button class="btn sm" data-a="cFat" data-v="1">Add Fatigue</button><button class="btn sm" data-a="cFat" data-v="-1">Remove</button>' : '') + '<label class="pick" style="padding:4px 8px"><input type="checkbox" class="tg" data-c="cDeprived"' + (t.deprived ? ' checked' : '') + (edit ? '' : ' disabled') + '>Deprived</label><span>Gold ' + (t.gold | 0) + '</span>' + (edit ? '<input type="number" id="cGold" value="' + (t.gold | 0) + '" style="width:90px" data-c="cGold" aria-label="Gold">' : '') + '</div>';
    if (edit) h += '<h3>Rest &amp; recovery</h3><div class="row"><button class="btn sm" data-a="cRest" data-v="breather" title="A few moments and a drink of water">Catch breath (restore HP)</button><button class="btn sm" data-a="cRest" data-v="night">Full night\'s rest</button><button class="btn sm" data-a="cRest" data-v="week">Week of rest (attributes)</button>' + (R.has(t, 'Critical Damage') ? '<button class="btn sm pri" data-a="cBandage">Bandage (stabilize)</button>' : '') + '</div>' + (t.deprived ? '<p class="small muted" style="margin:4px 0 0">Deprived characters can\'t recover HP, attributes, or Fatigue.</p>' : '');
  }
  if (edit || isDM()) h += '<h3>Size</h3><div class="row" role="group" aria-label="Size">' + Object.keys(SIZES).map(k => '<button class="btn sm' + (sizeOf(t) === k ? ' on' : '') + '" data-a="size" data-v="' + k + '">' + SIZES[k].n + '</button>').join('') + '</div>';
  if (edit) h += '<h3>Token picture</h3><div class="row"><label class="btn sm" style="cursor:pointer">Upload a picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-c="tokImg" hidden></label>' + (t.img ? '<button class="btn sm" data-a="imgDel">Use initials instead</button>' : '') + '</div>';
  h += '<h3>Conditions</h3>' + condTags(t, edit);
  if (edit) h += '<div class="row" style="margin-top:6px"><select id="condAdd" aria-label="Add condition">' + ['Critical Damage', 'Deprived', 'Fleeing', 'Panicked', 'Paralyzed', 'Delirious', 'Prone', 'Hidden', 'Squeezing', 'Blinded', 'Restrained'].map(n => '<option>' + n + '</option>').join('') + '</select><button class="btn sm" data-a="condAdd">Add</button></div>';
  if (pc) {
    if (t.traits) h += '<h3>Traits</h3><p class="small" style="margin:0">' + esc(Object.keys(t.traits).map(k => k + ': ' + t.traits[k]).join(' · ')) + '</p>';
    if ((t.notes || []).length) h += '<h3>Background</h3><ul class="small" style="margin:0;padding-left:18px">' + t.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>';
    if (t.bond) h += '<h3>Bond</h3><p class="small" style="margin:0">' + esc(t.bond) + '</p>';
    if (t.omen) h += '<h3>Omen</h3><p class="small" style="margin:0">' + esc(t.omen) + '</p>';
    if (edit) h += '<h3>Character</h3><div class="row">' + (UI.confirm === 'retire' ? '<button class="btn sm pri" data-a="retire" data-v="yes">Really remove ' + esc(t.name) + '?</button>' : '<button class="btn sm" data-a="retire">Remove from table</button>') + '</div>';
  } else {
    h += '<h3>Attacks</h3><p class="small" style="margin:0">' + esc((t.attacks || []).map(a => a.n + ' (' + a.dmg + (a.blast ? ', blast' : '') + ')').join(', ') || 'none') + '</p>';
    if (isDM()) h += '<div class="row" style="margin-top:8px"><label class="pick" style="padding:4px 8px"><input type="checkbox" class="tg" data-c="cDet"' + (t.det ? ' checked' : '') + '>Fights as a detachment</label></div>' + (t.det ? '<p class="small muted" style="margin:4px 0 0">Individuals\' attacks against it are impaired (blast excepted). Its attacks on individuals are enhanced and deal blast damage. Critical Damage routs it; STR 0 destroys it.</p>' : '');
    const crit = (t.notes || []).filter(n => /critical damage/i.test(n));
    if (crit.length && isDM()) h += '<div class="card" style="margin-top:8px;border-color:var(--foe)"><b>On Critical Damage</b><p class="small" style="margin:4px 0 0">' + esc(crit.join(' ')) + '</p></div>';
    if ((t.notes || []).length) h += '<h3>Notes</h3><ul class="small" style="margin:0;padding-left:18px">' + t.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>';
  }
  return h;
}
const cEdit = fn => () => { const t0 = tok(UI.sel); if (!t0) return; const t = clone(t0); const msg = fn(t); CR.checkLoad(t); saveTok(t0, t); if (msg) logRoll(msg, [], 'hit', t.id); };
A.cHp = d => { const amt = Math.max(0, Math.round(+$('#hpAmt').value || 0)); const t0 = tok(UI.sel); if (!t0 || !amt) return; const t = clone(t0); let head, lines = [];
  if (d.v === 'heal') { t.hp = Math.min(t.maxHp, t.hp + amt); head = t.name + ' recovers ' + amt + ' HP'; }
  else { const r = CR.damage(t, amt); head = t.name + ' takes ' + amt + ' damage'; lines = r.lines; }
  saveTok(t0, t); logRoll(head, lines, 'hit', t.id); };
A.cSave = d => { const t = tok(UI.sel); if (!t) return; const sv = CR.save(t, d.v); logRoll(t.name + ' · ' + sv.text, [], sv.ok ? 'hit' : 'miss', t.id); };
A.cAttr = d => cEdit(t => { t[d.k] = Math.max(0, Math.min(20, t[d.k] + +d.v)); if (+d.v > 0 && t[d.k] > t.max[d.k]) t.max[d.k] = t[d.k];
  if (t.str <= 0 && t.kind === 'pc') { t.dead = true; return t.name + ' has STR 0 and dies.'; }
  if (t.dex <= 0) R.addC(t, 'Paralyzed'); else R.remC(t, 'Paralyzed'); if (t.wil <= 0) R.addC(t, 'Delirious'); else R.remC(t, 'Delirious'); return ''; })();
A.cUse = d => cEdit(t => { const it = t.items.find(i => i.id === d.id); if (!it || it.uses == null || it.uses <= 0) return ''; it.uses = Math.max(0, it.uses - 1); if (it.charges) return t.name + ' draws on the ' + it.n + (it.desc ? ': ' + it.desc : '') + ' (' + it.uses + ' charge' + (it.uses === 1 ? '' : 's') + ' left' + (it.uses ? '' : '. Recharge: ' + (it.recharge || 'ask the Warden')) + ').'; if (it.uses === 0) { t.items = t.items.filter(i => i !== it); return t.name + ' uses the last of the ' + it.n + '.'; } return t.name + ' uses ' + it.n + ' (' + it.uses + ' left).'; })();
A.cRecharge = d => cEdit(t => { const it = t.items.find(i => i.id === d.id); if (!it || !it.charges) return ''; it.uses = it.usesMax; return 'The ' + it.n + ' is recharged (' + it.usesMax + ' charges).' + (it.recharge ? ' ' + it.recharge : ''); })();
/* ---------- marketplace ---------- */
const SHOP_ITEMS = new Set(['Armor', 'Weapons', 'Gear']);
function shopList() {
  if (shopList.c) return shopList.c;
  const out = [];
  Object.keys(CA.shop).forEach(cat => CA.shop[cat].forEach(e => {
    if (cat === 'Weapons' && /,/.test(e.n)) e.n.replace(/,?\s*etc\.?/, '').split(',').map(x => x.trim()).filter(Boolean).forEach(n => out.push(Object.assign({}, e, { n, cat })));
    else { const o = Object.assign({}, e, { cat }); if (/\(petty/.test(o.note || '')) { o.note = o.note.replace(/\)\s*\(petty/, ''); o.petty = true; } out.push(o); }
  }));
  return (shopList.c = out);
}
function shopHtml(t) {
  const L = shopList(), cats = Object.keys(CA.shop), cat = cats.includes(UI.shop) ? UI.shop : cats[0];
  let h = '<div class="card" style="margin-top:8px"><div class="row" style="justify-content:space-between"><b>Marketplace</b><span class="small">' + (t.gold | 0) + ' gp to spend</span></div><div class="seg" role="group" style="margin:6px 0;flex-wrap:wrap">' + cats.map(c => '<button data-a="cShopCat" data-v="' + esc(c) + '" aria-pressed="' + (c === cat) + '">' + esc(c.replace(/ \(.*\)/, '')) + '</button>').join('') + '</div><div class="log" style="max-height:260px;overflow:auto">';
  L.forEach((e, i) => { if (e.cat !== cat) return; const it = Object.assign({}, e); delete it.cost; delete it.cat;
    const goods = SHOP_ITEMS.has(cat) || it.uses || cat === 'Transport' && /cart/i.test(it.n);
    h += '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1">' + esc(goods ? itemLabel(it) : it.n) + (it.note ? ' <span class="muted small">· ' + esc(it.note) + '</span>' : '') + '</span><b class="small">' + e.cost + ' gp</b><button class="btn sm" data-a="cBuy" data-v="' + i + '"' + ((t.gold | 0) < e.cost ? ' disabled' : '') + '>' + (goods ? 'Buy' : 'Pay') + '</button></div>'; });
  return h + '</div><p class="small muted" style="margin:6px 0 0">Services and hirelings are paid for and noted in the log; the Warden plays out what you get.</p></div>';
}
A.cShop = () => { UI.shop = UI.shop ? null : Object.keys(CA.shop)[0]; render(); };
A.cShopCat = d => { UI.shop = d.v; render(); };
A.cBuy = d => cEdit(t => {
  const e = shopList()[+d.v]; if (!e) return ''; if ((t.gold | 0) < e.cost) { toast('Not enough gold.'); return ''; }
  const it = Object.assign({}, e); delete it.cost; delete it.cat;
  const goods = SHOP_ITEMS.has(e.cat) || it.uses || e.cat === 'Transport' && /cart/i.test(it.n);
  if (goods) { if (CR.slotsUsed(t) + CR.slotsOf(it) > 10) { toast('No room: drop something first.'); return ''; } t.items.push(CR.makeItem(it)); }
  t.gold = (t.gold | 0) - e.cost;
  return t.name + (goods ? ' buys ' + itemLabel(it) : ' pays for ' + it.n + (it.note ? ' (' + it.note + ')' : '')) + ' for ' + e.cost + ' gp (' + t.gold + ' left).';
})();
A.cCast = d => cEdit(t => {
  const it = t.items.find(i => i.id === d.id); if (!it || !it.spell) return '';
  if (CR.down(t)) { toast(t.name + ' is in no state to read a spell.'); return ''; }
  const risky = t.deprived || inCombat();
  if (inCombat() && isTurnOf(t)) { const err = spend(t, 'action'); if (err) { toast(err); return ''; } }
  const r = CR.cast(t, it, risky);
  addLog({ k: 'roll', tok: t.id, head: t.name + (it.kind === 'scroll' ? ' reads a scroll of ' : ' reads aloud from the spellbook of ') + it.spell, lines: r.lines, cls: r.ok ? 'hit' : 'miss', nar: { a: t.name, w: it.spell, ty: 'spell', t: '', o: r.ok ? 'hit' : 'miss' } });
  if (CR.slotsUsed(t) >= 10) addLog({ k: 'sys', head: t.name + '\'s inventory is full of Fatigue: HP drops to 0.' });
  return '';
})();
A.cWear = d => cEdit(t => { const it = t.items.find(i => i.id === d.id); if (it) it.off = !it.off; return ''; })();
A.cDrop = d => cEdit(t => { const it = t.items.find(i => i.id === d.id); t.items = t.items.filter(i => i.id !== d.id); if (CR.slotsUsed(t) < 10 && t.hp === 0 && !t.deprived) { /* HP returns with rest */ } return it ? t.name + ' drops the ' + it.n + '.' : ''; })();
A.cAdd = () => { const it = parseItemText($('#cItem').value); if (!it) return; cEdit(t => { if (CR.slotsUsed(t) + CR.slotsOf(it) > 10) { toast('No room: drop something first.'); return ''; } t.items.push(CR.makeItem(it)); return t.name + ' picks up ' + itemLabel(it) + '.'; })(); };
A.cFat = d => cEdit(t => { if (+d.v > 0) { if (CR.slotsUsed(t) >= 10) { toast('No free slot for Fatigue: drop an item first.'); return ''; } t.fatigue = (t.fatigue | 0) + 1; return t.name + ' gains a Fatigue.'; } t.fatigue = Math.max(0, (t.fatigue | 0) - 1); return ''; })();
A.cRest = d => cEdit(t => {
  if (t.deprived) { toast(t.name + ' is Deprived and can\'t recover.'); return ''; }
  if (d.v === 'breather') { CR.breather(t); return t.name + ' catches their breath and drinks: HP restored.'; }
  if (d.v === 'night') { CR.nightRest(t); return t.name + ' gets a full night\'s rest: HP restored, Fatigue cleared.'; }
  CR.recoverAttrs(t); return t.name + ' spends a week recovering: attributes restored.';
})();
A.cBandage = () => cEdit(t => { R.remC(t, 'Critical Damage'); return t.name + ' is bandaged and stabilized.'; })();

/* ---------- turn panel & combat ---------- */
function renderTurnC(a, head) {
  const c = cb(), mine = isTurnOf(a), e = econ(a), ts = e.ts;
  let h = head + '<h2>' + esc(a.name) + (c.on && !mine ? ' <span class="muted small">(waiting)</span>' : '') + '</h2>';
  if (c.on) h += '<div class="econ"><span class="pip ' + (ts.act > 0 ? 'y' : 'n') + '">Action</span><span class="pip y">Move ' + e.moveLeft + '/' + e.budget + ' ft</span></div>';
  h += '<div class="hp"><i style="width:' + Math.round(100 * Math.max(0, a.hp) / Math.max(1, a.maxHp)) + '%;background:' + (a.hp > a.maxHp / 2 ? 'var(--ok)' : 'var(--foe)') + '"></i></div><div class="row small muted">HP ' + Math.max(0, a.hp) + '/' + a.maxHp + ' · Armor ' + CR.armorOf(a) + ' · STR ' + a.str + ' DEX ' + a.dex + ' WIL ' + a.wil + (a.kind === 'pc' ? ' · ' + CR.slotsUsed(a) + '/10 slots' : '') + '</div>';
  if (R.has(a, 'Critical Damage')) h += '<div class="card" style="margin-top:8px"><b>Critical Damage.</b> ' + esc(a.name) + ' can only crawl weakly and dies within the hour unless someone bandages them.</div>';
  if (R.has(a, 'Fleeing')) h += '<p class="small" style="color:#f3a08f">Fleeing: failed morale.</p>';
  h += '<h3>Attack</h3><div class="seg" role="group">' + [['normal', 'Normal'], ['impaired', 'Impaired (d4)'], ['enhanced', 'Enhanced (d12)']].map(([k, n]) => '<button data-a="cMode" data-v="' + k + '" aria-pressed="' + (UI.cmode === k) + '">' + n + '</button>').join('') + '</div>';
  const ws = CR.weapons(a), can = (!c.on || (mine && ts.act > 0)) && !CR.down(a);
  h += '<div class="acts" style="margin-top:8px">' + ws.map((w, i) => '<button class="btn" data-a="cAtk" data-id="' + esc(a.id) + '" data-i="' + i + '"' + (can ? '' : ' disabled') + '>' + esc(w.n) + '<span class="sub">' + esc(w.dmg) + (w.blast ? ' · blast' : '') + (RANGED_RX.test(w.n) || w.blast ? ' · ranged' : ' · melee') + '</span></button>').join('') + '</div>';
  h += '<p class="small muted" style="margin:6px 0 0">Attacks always hit: roll the weapon die, minus the target\'s Armor. Impaired for cover or bound hands; Enhanced for a helpless foe or a daring move.</p>';
  h += '<h3>Saves</h3><div class="row">' + CR.ATTRS.map(k => '<button class="btn sm" data-a="cSaveA" data-id="' + esc(a.id) + '" data-v="' + k + '">' + k.toUpperCase() + ' ' + a[k] + '</button>').join('') + '</div>';
  if (!c.on || mine) h += '<h3>Other actions</h3><div class="acts"><button class="btn" data-a="basic" data-id="' + esc(a.id) + '" data-k="dash"' + (!c.on || ts.act > 0 ? '' : ' disabled') + '>Move again<span class="sub">another 40 ft</span></button><button class="btn" data-a="cRetreat" data-id="' + esc(a.id) + '">Retreat<span class="sub">DEX save, needs a safe place</span></button></div>';
  if (!c.on && a.kind === 'pc' && !modeOver()) { const sr = BR.secretRange(a), tf = BR.trapFind(a), lf = BR.listenFind(a);
    h += '<h3>Explore</h3><div class="acts"><button class="btn" data-a="bSearch" data-v="doors" data-id="' + esc(a.id) + '">Search for secret doors<span class="sub">10 ft of wall · 1 turn · ' + sr + ' in 6</span></button><button class="btn" data-a="bSearch" data-v="traps" data-id="' + esc(a.id) + '">Search for traps<span class="sub">10 ft square · 1 turn · ' + (tf.best === 'thief' ? tf.pct + '%' : tf.d6 + ' in 6') + '</span></button><button class="btn" data-a="bListen" data-id="' + esc(a.id) + '">Listen at a door<span class="sub">' + (lf.pct ? lf.pct + '%' : '1 in 6') + '</span></button></div>'; }
  if (c.on && curId() && canCtl(tok(curId()))) h += '<div class="row" style="margin-top:14px"><button class="btn pri" data-a="endTurn">End ' + esc((tok(curId()) || {}).name || '') + '\'s turn</button></div>';
  return h;
}
A.cMode = d => { UI.cmode = d.v; renderTurn(); };
A.cAtk = d => {
  const t = tok(d.id); const w = CR.weapons(t)[+d.i]; if (!w) return;
  if (w.blast) { UI.mode = 'target'; UI.tgt = { casterId: t.id, act: { n: w.n, kind: 'cblast', w, range: 9999 }, need: 'tokens', picked: [], remaining: 1, max: 12, opts: {}, paid: false }; render(); return; }
  UI.mode = 'attack'; UI.atk = { casterId: t.id, atk: Object.assign({ cairn: true, range: RANGED_RX.test(w.n) ? 9999 : 5 }, w) }; UI.tgt = null; render();
};
A.cSaveA = d => { const t = tok(d.id); const sv = CR.save(t, d.v); logRoll(t.name + ' · ' + sv.text, [], sv.ok ? 'hit' : 'miss', t.id); };
A.cRetreat = d => { const t = tok(d.id); const sv = CR.save(t, 'dex'); logRoll(t.name + ' tries to retreat · ' + sv.text, [sv.ok ? 'Gets away, if there is somewhere safe to run.' : 'Can\'t break away this round.'], sv.ok ? 'hit' : 'miss', t.id); };
function doAttackC(attId, w, tgtIds) {
  const A0 = tok(attId); if (!A0) return;
  if (CR.down(A0)) return toast(A0.name + ' can only crawl and can\'t attack.');
  const ids = [].concat(tgtIds).filter(id => id !== attId && tok(id) && !tok(id).dead);
  if (!ids.length) return toast('Pick a living target.');
  if (!w.blast && !RANGED_RX.test(w.n)) { const d = R.dist(A0, tok(ids[0])); if (d > 5) return toast(w.n + ' is a melee attack: get adjacent first (' + d + ' ft away).'); }
  let a = clone(A0); const err = spend(a, 'action'); if (err) return toast(err);
  saveTok(A0, a);
  ids.forEach(id => {
    const T0 = tok(id); let mode = UI.cmode, note = '';
    if (R.has(A0, 'Panicked') && mode !== 'impaired') { mode = 'impaired'; note = 'Panicked: attacks are impaired.'; }
    else if (T0.det && !A0.det && !w.blast && mode !== 'impaired') { mode = 'impaired'; note = 'Attacking a detachment alone: impaired.'; }
    else if (A0.det && !T0.det && mode !== 'enhanced') { mode = 'enhanced'; note = 'A detachment against an individual: enhanced, blast damage.'; }
    const res = CR.attack(tok(attId), w, T0, mode); if (note) res.lines.unshift(note);
    const nt = res.tgt;
    // a lone foe dropped to 0 HP checks morale
    if (nt.kind !== 'pc' && !nt.dead && nt.hp === 0 && !toks().some(o => o.id !== nt.id && o.side === nt.side && !o.dead && !CR.down(o))) {
      const mv = CR.morale(nt); res.lines.push(nt.name + ' morale · ' + mv.text + (mv.ok ? '' : ' · flees!')); if (!mv.ok) R.addC(nt, 'Fleeing');
    }
    saveTok(T0, nt);
    const out = res.dmg <= 0 ? 'miss' : nt.dead ? 'kill' : R.has(nt, 'Critical Damage') ? 'crit' : 'hit';
    logRoll(res.head, res.lines, res.dmg > 0 ? 'hit' : 'miss', attId, { a: A0.name, w: w.n, ty: '', t: T0.name, o: out, ranged: RANGED_RX.test(w.n) });
    if (nt.dead && T0.side !== 'party') moraleHint(T0.side);
  });
  UI.mode = null; UI.atk = null; UI.tgt = null; render();
}
// Group morale: first casualty, then half lost
function moraleHint(side) {
  const c = cb(); if (!c.on) return;
  const all = toks().filter(t => t.side === side && t.kind !== 'pc'), dead = all.filter(t => t.dead).length;
  if (dead === 1 && all.length > 1) addLog({ k: 'sys', head: 'First casualty! The ' + (side === 'enemy' ? 'enemies' : 'others') + ' must pass a WIL save or flee (DM tab → Morale check).' });
  else if (all.length > 1 && dead === Math.ceil(all.length / 2)) addLog({ k: 'sys', head: 'Half their number has fallen. Another morale check (DM tab → Morale check).' });
}
function startCombatC() {
  const list = toks().filter(t => !t.dead);
  if (!list.length) return toast('Put some tokens on the map first.');
  const party = list.filter(t => t.side === 'party'), foes = list.filter(t => t.side !== 'party');
  const lines = []; const order = [];
  party.forEach(t => {
    const n = clone(t); n.ts = R.freshTs(); let skip = false;
    if (t.kind === 'pc' && isC(t)) { const sv = CR.save(t, 'dex'); lines.push(t.name + ': ' + sv.text + (sv.ok ? '' : ' · loses the first turn')); skip = !sv.ok; }
    saveTok(t, n); order.push({ id: t.id, init: 2, skip });
  });
  foes.forEach(t => { const n = clone(t); n.ts = R.freshTs(); saveTok(t, n); order.push({ id: t.id, init: 1 }); });
  const c = { on: true, order, idx: 0, round: 1 };
  write('table/main', 'update', { combat: c });
  addLog({ k: 'roll', head: 'Combat! Round 1: each PC makes a DEX save to act', lines: lines.length ? lines : ['No player characters on the field.'], cls: 'hit' });
  const first = tok(order[0].id); const f2 = clone(first); R.startTurn(f2); if (order[0].skip) { f2.ts.act = 0; f2.ts.mv = 999; } saveTok(first, f2);
  addLog({ k: 'sys', head: 'Round 1 · The party acts first, then their foes' });
}
A.cMorale = () => {
  const foes = toks().filter(t => t.side === 'enemy' && !t.dead && !CR.down(t) && isC(t)); if (!foes.length) return toast('No enemies to check.');
  const lines = foes.map(t0 => { const t = clone(t0); const sv = CR.morale(t); if (!sv.ok) R.addC(t, 'Fleeing'); saveTok(t0, t); return t.name + ': ' + sv.text + (sv.ok ? ' · holds' : ' · flees!'); });
  addLog({ k: 'roll', head: 'Morale check (WIL saves)', lines, cls: 'hit' });
};
A.cReaction = () => { const r = R.die(6) + R.die(6); const res = r <= 2 ? 'Hostile' : r <= 5 ? 'Wary' : r <= 8 ? 'Curious' : r <= 11 ? 'Kind' : 'Helpful'; addLog({ k: 'ooc', who: 'Reaction roll (only you see this)', text: '2d6 = ' + r + ': ' + res, secret: true }); toast('Reaction: ' + res + ' (' + r + ')'); };
A.cFate = () => { const r = R.die(6); addLog({ k: 'dice', head: 'Die of Fate: ' + r + (r >= 4 ? ' (fortune favors the party)' : ' (bad luck for the party)'), lines: [] }); };
A.sysSet = () => { if (ST.table && ST.table.system !== 'bf') write('table/main', 'update', { system: 'bf' }); };
function cairnDMHtml() {
  let h = '<h3>Cairn tools</h3><div class="row"><button class="btn sm" data-a="cMorale">Morale check (enemies)</button><button class="btn sm" data-a="cReaction">Reaction roll (2d6)</button><button class="btn sm" data-a="cFate">Die of Fate (d6)</button></div>';
  const s = tok(UI.sel);
  h += '<h3>Dungeon</h3><div class="row"><button class="btn sm" data-a="cDEvent" title="Roll when they linger, move fast, enter a new area, or make noise">Dungeon event (d6)</button><button class="btn sm" data-a="cTrap" title="An unwitting character springs a trap on a 2-in-6">Trap check (2-in-6)</button><button class="btn sm" data-a="cPanic"' + (s && isC(s) ? '' : ' disabled') + ' title="Surrounded, in darkness, or facing their greatest fear">Panic check' + (s && isC(s) ? ': ' + esc(s.name) : ' (select a character)') + '</button></div>';
  h += '<h3>Treasure &amp; magic</h3><div class="row"><button class="btn sm" data-a="cLoot" data-v="book">Random spellbook (d100)</button><button class="btn sm" data-a="cLoot" data-v="scroll">Random scroll</button><button class="btn sm" data-a="cLoot" data-v="relic">Random relic</button></div>';
  h += '<div class="row" style="margin-top:6px"><select id="cBookPick" aria-label="Choose a spell" style="flex:1"><option value="">…or choose a spell / relic</option><optgroup label="Spellbooks">' + CA.spellbooks.map((b, i) => '<option value="b' + i + '">' + esc(b.n) + '</option>').join('') + '</optgroup><optgroup label="Relics">' + CA.relics.map((r, i) => '<option value="r' + i + '">' + esc(r.n) + '</option>').join('') + '</optgroup></select><button class="btn sm" data-a="cLootPick">Take</button></div>';
  if (UI.loot) {
    const pcs = toks().filter(t => t.kind === 'pc' && isC(t) && !t.dead);
    h += '<div class="card" style="margin-top:8px"><b>' + esc(itemLabel(UI.loot)) + '</b>' + itemBlurb(UI.loot) + '<div class="row" style="margin-top:6px">' + (pcs.length ? '<select id="cLootTo" aria-label="Give to">' + pcs.map(t => '<option value="' + esc(t.id) + '"' + (s && s.id === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('') + '</select><button class="btn sm pri" data-a="cGive">Give</button>' : '<span class="small muted">No Cairn characters to give it to.</span>') + '<button class="btn sm" data-a="cLootX">Discard</button></div></div>';
  }
  return h;
}
A.cDEvent = () => { const e = CR.event(CA.dungeonEvents); addLog({ k: 'ooc', who: 'Dungeon event (only you see this)', text: 'd6 = ' + e.r + ': ' + e.n + '. ' + e.d, secret: true }); toast(e.n); };
A.cTrap = () => { const r = R.die(6); addLog({ k: 'ooc', who: 'Trap check (only you see this)', text: 'd6 = ' + r + (r <= 2 ? ': the trap is sprung!' : ': they slip past it, for now.'), secret: true }); };
A.cPanic = () => { const t0 = tok(UI.sel); if (!t0 || !isC(t0)) return; const t = clone(t0); const sv = CR.save(t, 'wil'); if (!sv.ok) { R.addC(t, 'Panicked'); t.hp = 0; } saveTok(t0, t); logRoll(t.name + ' fights down panic · ' + sv.text, [sv.ok ? 'Keeps it together.' : 'Panicked: 0 HP, loses the first round of combat, attacks are impaired. WIL save as an action to recover.'], sv.ok ? 'hit' : 'miss', t.id); };
A.cLoot = d => { UI.loot = d.v === 'relic' ? CR.randRelic() : d.v === 'scroll' ? CR.randScroll() : CR.randSpellbook(); render(); };
A.cLootPick = () => { const v = $('#cBookPick').value; if (!v) return; const i = +v.slice(1); if (v[0] === 'b') { const b = CA.spellbooks[i]; UI.loot = { n: 'Spellbook', spell: b.n, kind: 'book', desc: b.q }; } else UI.loot = clone(CA.relics[i]); render(); };
A.cLootX = () => { UI.loot = null; render(); };
A.cGive = () => { const it = UI.loot, id = $('#cLootTo').value, t0 = tok(id); if (!it || !t0) return; const t = clone(t0);
  if (CR.slotsUsed(t) + CR.slotsOf(it) > 10) return toast(t.name + ' has no room. Drop something first.');
  t.items = (t.items || []).concat([CR.makeItem(it)]); CR.checkLoad(t); saveTok(t0, t); UI.loot = null;
  addLog({ k: 'sys', head: t.name + ' takes the ' + itemLabel(it) + '.' }); render(); };

/* ---------- wilderness procedures (Cairn) ---------- */
function cairnWeather(o) { return o.cw && o.cw.day === o.day ? o.cw : null; }
function rollWeatherFor(o, day) {
  const prev = o.cw ? o.cw.w : null; const w = CR.weatherRoll(seasonOf(o), prev); const fx = CA.weatherFx[w] || {};
  write('table/main', 'update', { over: { cw: { day, w } } });
  addLog({ k: 'sys', head: 'Day ' + day + ' weather: ' + w + (fx.ex ? ' (' + fx.ex.toLowerCase() + ')' : '') + '. ' + (fx.d || '') });
}
A.cWeather = () => { const o = OV(); if (o) rollWeatherFor(o, o.day); };
let lastLegSeen = null;
function cairnWatch(o) {
  const L = o.leg, key = o.seed + ':' + (L ? L.n : 0);
  if (lastLegSeen === null || !L) { lastLegSeen = key; return; }
  if (key === lastLegSeen) return; lastLegSeen = key;
  if (!sysC() || !ST.owner) return;
  if (L.explore) { const e = CR.event(CA.wildEvents); addLog({ k: 'roll', head: 'Explore (only you see this)', lines: ['Reveal a hidden location or feature in this hex.', 'Wilderness event: d6 = ' + e.r + ' · ' + e.n + '. ' + e.d], cls: '', secret: true }); return; }
  const path = L.road ? 'road' : L.known ? 'trail' : 'wild', odds = CR.lostOdds(path), lines = [];
  if (odds) { const r = R.die(6); lines.push('Getting lost (' + (path === 'trail' ? 'known ground' : 'trackless wilds') + ', ' + odds + '-in-6): rolled ' + r + (r <= odds ? '. LOST: they must spend a watch to find their way, or drift them into a neighbouring hex.' : '. On course.')); }
  else lines.push('On the road: no chance of getting lost.');
  const n = L.dark ? 2 : 1; for (let i = 0; i < n; i++) { const e = CR.event(CA.wildEvents); lines.push((L.dark ? 'Night event ' + (i + 1) : 'Wilderness event') + ': d6 = ' + e.r + ' · ' + e.n + '. ' + e.d); }
  addLog({ k: 'roll', head: 'Wilderness rolls (only you see this)', lines, cls: '', secret: true });
  if (!cairnWeather(o)) setTimeout(() => { const o2 = OV(); if (o2 && !cairnWeather(o2)) rollWeatherFor(o2, o2.day); }, 50);
}
function cairnPCs() { return toks().filter(t => t.kind === 'pc' && isC(t) && !t.dead); }
function cairnNightMarch(when) {
  const lines = cairnPCs().map(t0 => { const t = clone(t0); t.fatigue = (t.fatigue | 0) + 1; CR.checkLoad(t); saveTok(t0, t); return t.name + ': +1 Fatigue (' + t.fatigue + ')'; });
  addLog({ k: 'roll', head: when + ' · Marching into the night watch wears the party down', lines: lines.length ? lines : ['No Cairn characters to tire.'], cls: 'miss' });
}
function cairnCamp(day, o) {
  const lines = cairnPCs().map(t0 => {
    const t = clone(t0); const r = (t.items || []).find(i => /ration/i.test(i.n) && (i.uses == null || i.uses > 0));
    if (!r) { t.deprived = true; saveTok(t0, t); return t.name + ': no Rations. Deprived: no recovery tonight.'; }
    if (r.uses != null) { r.uses--; if (r.uses <= 0) t.items = t.items.filter(i => i !== r); }
    t.deprived = false; const f = t.fatigue | 0; CR.nightRest(t); CR.checkLoad(t); saveTok(t0, t);
    return t.name + ': eats a Ration' + (r.uses > 0 ? ' (' + r.uses + ' left)' : ' (the last of it)') + ', HP restored' + (f ? ', ' + f + ' Fatigue cleared' : '') + '.';
  });
  if (lines.length) addLog({ k: 'roll', head: 'Make camp: each character eats a Ration and rests', lines, cls: 'hit' });
  setTimeout(() => { const o2 = OV(); if (o2) rollWeatherFor(o2, day); }, 50);
}
function cairnTravelHtml(o) {
  const cw = cairnWeather(o), fx = cw ? CA.weatherFx[cw.w] || {} : null;
  let h = '<div class="card" style="margin-top:10px"><b>Cairn wilderness</b>';
  h += '<p class="small" style="margin:4px 0">' + (cw ? 'Weather: <b>' + esc(cw.w) + '</b>' + (fx.ex ? ' · ' + esc(fx.ex.toLowerCase()) : '') + '<br><span class="muted">' + esc(fx.d || '') + '</span>' : '<span class="muted">No weather rolled for today yet.</span>') + '</p>';
  if (isDM()) h += '<div class="row"><button class="btn sm" data-a="cWeather">' + (cw ? 'Reroll weather' : 'Roll today\'s weather') + '</button><button class="btn sm" data-a="cPartyFat" title="Weather or hardship: the Warden\'s call">Everyone +1 Fatigue</button></div>';
  h += '<div class="row" style="margin-top:6px"><button class="btn sm" data-a="cExplore" title="Search the area for hidden places and features">Explore</button><label class="small" style="display:flex;gap:4px;align-items:center">Foragers <input type="number" id="cSupN" min="1" max="5" value="' + Math.max(1, Math.min(5, cairnPCs().length || 1)) + '" style="width:56px"></label><button class="btn sm" data-a="cSupply" title="Hunt, fish or forage for Rations">Supply</button></div>';
  h += '<p class="small muted" style="margin:6px 0 0">Each hex entered counts as a Travel action: the Warden secretly rolls for getting lost (none on roads, 2-in-6 on known ground, 3-in-6 in unexplored wilds) and a wilderness event, twice after dark. Making camp eats a Ration each and clears Fatigue; no Ration means deprived. Marching past 8 hours adds a Fatigue.</p></div>';
  return h;
}
A.cPartyFat = () => { const lines = cairnPCs().map(t0 => { const t = clone(t0); t.fatigue = (t.fatigue | 0) + 1; CR.checkLoad(t); saveTok(t0, t); return t.name + ': ' + t.fatigue + ' Fatigue'; }); addLog({ k: 'roll', head: 'The going is hard: everyone adds a Fatigue', lines, cls: 'miss' }); };
A.cExplore = () => { const o = OV(); if (!o) return; write('table/main', 'update', { over: { leg: { n: ((o.leg && o.leg.n) || 0) + 1, explore: true } } }); addLog({ k: 'sys', head: 'The party spends a watch exploring the area around ' + hexLabel(o, o.party.x, o.party.y, false) + '.' }); };
A.cSupply = () => {
  const n = Math.max(1, Math.min(5, +($('#cSupN') || {}).value || 1)), die = [4, 6, 8, 10, 12][n - 1], got = R.die(die);
  const pcs = cairnPCs(); const lines = []; let left = got;
  for (let pass = 0; left > 0 && pass < 10; pass++) { let gave = false; pcs.forEach(t0 => { if (left <= 0) return; const cur = tok(t0.id); const t = clone(cur); if (CR.slotsUsed(t) + 1 > 9) return; t.items.push(CR.makeItem({ n: 'Rations', uses: 3 })); saveTok(cur, t); left--; gave = true; lines.push(t.name + ' carries a Ration (3 uses)'); }); if (!gave) break; }
  if (left > 0) lines.push(left + ' Ration' + (left > 1 ? 's' : '') + ' left behind: no room to carry ' + (left > 1 ? 'them' : 'it') + '.');
  addLog({ k: 'roll', head: (n > 1 ? n + ' foragers spend' : 'One forager spends') + ' a watch gathering food: d' + die + ' = ' + got + ' Rations', lines, cls: 'hit' });
};

/* ================= Basic Fantasy RPG mode ================= */
const BD = window.BFD, BR = window.BR;
const sysB = () => !!ST.table; // Basic Fantasy is the only system
const isB = t => !!t && t.sys === 'bf';
const bfSync = () => { BR.deathRule = (ST.table && ST.table.bfDeath) || 'dead'; BR.maxHp1 = !!(ST.table && ST.table.bfMaxHp); };
const wtNum = w => w === '*' ? 0.1 : w === '**' ? 0 : w === '½' ? 0.5 : (parseFloat(w) || 0);
function bfShopList() {
  if (bfShopList.c) return bfShopList.c;
  const L = [];
  BD.weapons.forEach(w => L.push({ cat: 'Weapons', n: w.n, cost: w.cost, item: { kind: 'weapon', n: w.n, base: w.n, dmg: w.dmg, wt: w.wt }, tag: w.dmg + (w.two ? ', two-handed' : '') + (w.bow ? ', missile' : w.thrown ? ', can be thrown' : '') + ' · ' + w.sz }));
  BD.ammo.forEach(a => { const silver = /Silver/.test(a.n); const q = silver ? 1 : 20; L.push({ cat: 'Ammunition', n: a.n + (q > 1 ? 's ×' + q : ''), cost: Math.round(a.cost * q * 10) / 10, item: { kind: 'ammo', n: a.n, qty: q, wt: 0.1, dmg: a.dmg, silver }, tag: a.dmg }); });
  BD.armor.forEach(a => L.push({ cat: 'Armor', n: a.n, cost: a.cost, item: { kind: 'armor', n: a.n, ac: a.ac, ak: a.kind, wt: a.wt }, tag: a.kind === 'shield' ? '+1 AC' : 'AC ' + a.ac }));
  BD.gear.forEach(g => { const P = BR.packOf({ n: g.n }); L.push({ cat: 'Gear', n: g.n, cost: g.cost, item: { kind: 'gear', n: /^Backpack/.test(g.n) ? 'Backpack' : g.n, wt: wtNum(g.wt) }, tag: P ? 'holds ' + P[2] + ' inside' + (P[3] ? ', ' + P[3] + ' strap' + (P[3] > 1 ? 's' : '') + ' outside' : '') : '' }); });
  [['Pack, Small (satchel)', 2, 1], ['Pack, Large (frame)', 8, 4], ['Bedroll', 0.5, 5]].forEach(([n, cost, wt]) => { const P = BR.packOf({ n }); L.push({ cat: 'Gear', n, cost, item: { kind: 'gear', n, wt }, tag: P ? 'holds ' + P[2] + ' inside, ' + P[3] + ' strap' + (P[3] > 1 ? 's' : '') + ' outside' : 'straps to a pack' }); });
  POTION_ITEMS.forEach(e => L.push({ cat: 'Potions', n: e.n, cost: e.cost, item: Object.assign({ kind: 'gear', wt: 0.1 }, e.item), tag: e.tag }));
  return (bfShopList.c = L);
}
// potions you can buy and use from the sheet
const POTION_ITEMS = [
  { n: 'Potion of Healing', cost: 50, tag: 'heals 1d6+1', item: { n: 'Potion of Healing', potion: 'Healing', use: 'heal' } },
  { n: 'Suppository Healing Potion', cost: 40, tag: 'heals 2 × (1d6+1) · half movement for 1 minute', item: { n: 'Suppository Healing Potion', potion: 'Suppository Healing', use: 'heal2', pic: 'supp' } }
];
function potionUse(i) {
  if (!i) return null;
  if (i.use === 'heal2' || /suppository/i.test(i.n || '')) return { k: 'heal2', verb: 'Use', tip: 'Heals twice as much as a normal healing potion: 2 × (1d6+1). Then half movement for 1 minute.' };
  if (i.use === 'heal' || /^potion of healing\b/i.test(i.n || '')) return { k: 'heal', verb: 'Drink', tip: 'Heals 1d6+1 hit points.' };
  return null;
}
// little pictures for items that have one
function itemPic(i) {
  const k = i && (i.pic || (/suppository/i.test(i.n || '') ? 'supp' : /^potion of healing\b/i.test(i.n || '') ? 'heal' : ''));
  if (k === 'supp') return '<svg class="itempic" viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><defs><linearGradient id="spG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7ee"/><stop offset=".45" stop-color="#f4dcc8"/><stop offset="1" stop-color="#c99f86"/></linearGradient></defs><path d="M5 6.5 Q4 6.5 4 8 L4 16 Q4 17.5 5 17.5 L22 17.5 Q34 17.5 37 12 Q34 6.5 22 6.5 Z" fill="url(#spG)" stroke="#8a6550" stroke-width="1"/><path d="M7 9 L22 9 Q30 9 33 11" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".85"/><rect x="11" y="10.4" width="6" height="3.2" rx=".6" fill="#d23a3a"/><rect x="12.4" y="9" width="3.2" height="6" rx=".6" fill="#d23a3a"/><circle cx="31" cy="5" r="1.2" fill="#9be7ff"/><circle cx="35" cy="20" r=".9" fill="#9be7ff"/></svg>';
  if (k === 'heal') return '<svg class="itempic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="9" y="2" width="6" height="5" rx="1" fill="#b98a5a"/><path d="M9 7 L9 9 Q4 11 4 16 Q4 22 12 22 Q20 22 20 16 Q20 11 15 9 L15 7 Z" fill="#e0465a" stroke="#6a1a24"/><path d="M8 13 Q9 11 11 10.5" stroke="#ffd0d6" fill="none" stroke-width="1.4" stroke-linecap="round"/></svg>';
  return '';
}
A.bUseItem = d => { const t0 = tok(UI.sel); if (!t0) return; const t = clone(t0), it = (t.items || []).find(x => x.id === d.id), u = potionUse(it); if (!u) return;
  if (t.dead) return toast(t.name + ' is beyond the help of potions.');
  const r = BR.roll('1d6+1'), amt = u.k === 'heal2' ? r.total * 2 : r.total, b = t.hp | 0; BR.heal(t, amt); const got = (t.hp | 0) - Math.max(0, b);
  if ((it.qty | 0) > 1) it.qty -= 1; else t.items = t.items.filter(x => x.id !== it.id);
  const lines = [];
  if (u.k === 'heal2') { R.addC(t, timed('Waddling', 1, null, 'Suppository Healing Potion')); lines.push('Twice the healing (' + r.text + ' × 2 = ' + amt + '), but half movement for 1 minute.'); }
  BR.refresh(t); saveTok(t0, t);
  logRoll(u.k === 'heal2' ? t.name + ' discreetly uses a Suppository Healing Potion and regains ' + got + ' HP' : t.name + ' drinks a Potion of Healing and regains ' + got + ' HP (' + r.text + ')', lines, 'hit', t.id);
};
const fmtGp = c => c >= 1 ? (Math.round(c * 10) / 10) + ' gp' : Math.round(c * 10) + ' sp';
function bfItemLabel(i) {
  if (i.kind === 'weapon' && tntOn()) return i.n + (i.plus ? ' ' + BR.sg(i.plus) : '') + ' (base ' + (BR.CL.base((BR.weaponDef(i.base || i.n) || i).dmg || i.dmg) + (i.plus | 0)) + ')';
  if (i.kind === 'armor' && tntOn()) return i.n + (i.plus ? ' ' + BR.sg(i.plus) : '') + ' (' + (i.ak === 'shield' ? 'Block +1, soaks 4' : 'soaks ' + BR.CL.wearOf({}, i)) + ')';
  if (i.kind === 'weapon') return i.n + (i.plus ? ' ' + BR.sg(i.plus) : '') + ' (' + (i.dmg || '') + ')';
  if (i.kind === 'armor') return i.n + (i.plus ? ' ' + BR.sg(i.plus) : '') + ' (' + (i.ak === 'shield' ? '+1 AC' : 'AC ' + i.ac) + ')';
  if (i.kind === 'ammo') return i.n + ' ×' + (i.qty | 0);
  return i.n + ((i.qty | 0) > 1 ? ' ×' + i.qty : '');
}
// class/race restriction warnings
function bfItemWarn(t, i) {
  const c = BR.CLASSES[t.cls] || {}, r = BR.RACES[t.race] || {};
  if (i.kind === 'armor') {
    if (i.ak === 'shield' && !c.shield) return c.n + 's can\'t use shields';
    if (c.armor === 'none' && i.ak !== 'shield') return c.n + 's can\'t wear armor';
    if (c.armor === 'leather' && i.ak === 'metal') return c.n + 's may only wear leather';
  }
  if (i.kind === 'weapon') {
    const w = BR.weaponDef(i.base || i.n) || {};
    if (c.weap === 'blunt' && !w.blunt) return 'Clerics use blunt weapons only';
    if (c.weap === 'mu' && !/Dagger|Walking Staff|Cudgel/.test(i.base || i.n)) return 'Magic-Users use only daggers and walking staves';
    if (r.small && w.sz === 'L') return 'Halflings can\'t use Large weapons';
    if (r.noLarge && r.noLarge.includes(w.n)) return 'Dwarves can\'t use this (over four feet long)';
  }
  return '';
}

/* ---------- character generator ---------- */
const BG_STEPS = ['Abilities', 'Race & class', 'Equipment', 'Review'];
function openBG() { UI.bg = { step: 0, abil: null, race: null, cls: null, name: '', color: '#3fa796', gold: null, items: [], book: [], hp: null, shopCat: 'Weapons', alignment: '', cl: tntOn(), sk: {}, raceSk: null }; $('#cc').hidden = false; renderBG(); }
const CL = BR.CL;
const clSpent = g => Object.values(g.sk || {}).reduce((a, b) => a + (b | 0), 0);
const clRaceSk = g => g.race ? (CL.RACE_SKILL[g.race] || g.raceSk) : null;
// the classless builder's middle step: race, then 10 skill ranks (no more than 2 in any one), then first spells for a magic school
function clBuildStep(g) {
  let b = '<h3>Race</h3><div class="choices">' + Object.keys(BR.RACES).map(rk => { const r = BR.RACES[rk], ok = bgRaceOk(g, rk); return '<button class="choice" data-a="bgRace" data-v="' + rk + '" aria-pressed="' + (g.race === rk) + '"' + (ok ? '' : ' disabled') + '><b>' + r.n + '</b><span class="small muted">' + (rk === 'human' ? 'Adaptable.' : esc(r.note.split('. ')[0]) + '.') + (CL.RACE_SKILL[rk] ? ' Starts with ' + CL.BY[CL.RACE_SKILL[rk]].n + ' 1.' : ' Starts with one skill of your choice at 1.') + '</span></button>'; }).join('') + '</div>';
  if (g.race === 'human') b += '<label class="f" style="margin-top:6px">Human: your free starting skill<select data-c="clRaceSk" id="clRaceSk"><option value="">Choose…</option>' + Object.keys(CL.BY).map(k => '<option value="' + k + '"' + (g.raceSk === k ? ' selected' : '') + '>' + esc(CL.BY[k].n) + '</option>').join('') + '</select></label>';
  const left = CL.START_RANKS - clSpent(g), rs = clRaceSk(g);
  b += '<h3>Skills · ' + left + ' of ' + CL.START_RANKS + ' ranks left</h3><p class="small muted" style="margin:0 0 6px">No more than ' + CL.START_MAX + ' in any one skill. Anything untrained can still be tried, but with disadvantage (2d20, take the lower) and no positive bonuses: only penalties count.</p>';
  CL.SKILLS.forEach(([grp, L]) => { b += '<div class="small" style="margin:8px 0 2px;font-weight:700">' + grp + '</div><div class="clsk">' + L.map(([k, n]) => { const v = g.sk[k] | 0, bonus = rs === k ? 1 : 0;
    return '<div class="clrow"><button class="linkbtn cldesc" data-a="clInfo" data-v="' + k + '" title="' + esc(CL.DESC[k] || '') + '">' + esc(n) + '</button><button class="btn sm" data-a="clSk" data-v="' + k + '" data-n="-1"' + (v ? '' : ' disabled') + ' aria-label="Less ' + esc(n) + '">−</button><b>' + (v + bonus) + (bonus ? '<small class="muted"> (+1 race)</small>' : '') + '</b><button class="btn sm" data-a="clSk" data-v="' + k + '" data-n="1"' + (v < CL.START_MAX && left > 0 ? '' : ' disabled') + ' aria-label="More ' + esc(n) + '">+</button></div>'; }).join('') + '</div>'; });
  const schools = CL.MAGIC.filter(k => (g.sk[k] | 0) + (rs === k ? 1 : 0) > 0);
  if (schools.length) {
    b += '<h3>First spells</h3><p class="small muted" style="margin:0 0 6px">With a rank in a magic school you start knowing two first-level spells of it (or one, if the school has only one).</p>';
    schools.forEach(k => { const L = CL.firstSpells(k), mine = (g.book || []).filter(n => CL.schoolOf(n) === k), need = Math.min(2, L.length);
      b += '<div class="small" style="margin:6px 0 2px"><b>' + CL.SCHOOL_NAME[k] + '</b> · ' + mine.length + ' of ' + need + '</div><div class="row" style="flex-wrap:wrap;gap:6px">' + L.map(n => '<button class="btn sm' + (mine.includes(n) ? ' on' : '') + '" data-a="clSpell" data-v="' + esc(n) + '"' + (!mine.includes(n) && mine.length >= need ? ' disabled' : '') + '>' + esc(n) + '</button>').join('') + '</div>'; });
  }
  if (g.abil) { const M = CL.max(g); b += '<p class="small" style="margin-top:10px">Pools: <b>Might ' + M.might + '</b> (STR+DEX) · <b>Mettle ' + M.mettle + '</b> (CON+CHA, your hit points) · <b>Mental ' + M.mental + '</b> (INT+WIS)</p>'; }
  return b;
}
A.clSk = d => { const g = UI.bg, k = d.v, n = +d.n, v = g.sk[k] | 0; if (n > 0 && (v >= CL.START_MAX || clSpent(g) >= CL.START_RANKS)) return; g.sk[k] = Math.max(0, v + n); if (!g.sk[k]) delete g.sk[k];
  if (CL.MAGIC.includes(k) && !g.sk[k] && clRaceSk(g) !== k) g.book = (g.book || []).filter(s2 => CL.schoolOf(s2) !== k); renderBG(); };
A.clInfo = d => { if (TOUCH.last === 'touch') toast(CL.BY[d.v].n + ': ' + (CL.DESC[d.v] || '')); }; // on a phone there's no hovering, so a tap shows it
A.clSpell = d => { const g = UI.bg; g.book = g.book || []; const i = g.book.indexOf(d.v); if (i >= 0) g.book.splice(i, 1); else g.book.push(d.v); renderBG(); };
function bgRoll() { const g = UI.bg; g.abil = {}; BR.ABIL.forEach(k => { g.abil[k] = R.die(6) + R.die(6) + R.die(6); }); g.race = null; g.cls = null; g.hp = null; }
const bgRaceOk = (g, rk) => { const r = BR.RACES[rk]; return Object.keys(r.min).every(k => g.abil[k] >= r.min[k]) && Object.keys(r.max).every(k => g.abil[k] <= r.max[k]); };
const bgClsOk = (g, ck) => { const c = BR.CLASSES[ck]; return g.abil[c.prime] >= 9 && (!c.prime2 || g.abil[c.prime2] >= 9); };
function bgProblems(g) {
  const p = [];
  if (g.cl) {
    if (!g.abil) p.push('Roll ability scores.'); if (!g.race) p.push('Choose a race.'); if (g.race === 'human' && !g.raceSk) p.push('Choose the human\'s free starting skill.');
    const left = CL.START_RANKS - clSpent(g); if (left > 0) p.push('Spend your last ' + left + ' skill rank' + (left === 1 ? '' : 's') + '.');
    CL.MAGIC.forEach(k => { if ((g.sk[k] | 0) + (clRaceSk(g) === k ? 1 : 0) > 0) { const need = Math.min(2, CL.firstSpells(k).length), have = (g.book || []).filter(n => CL.schoolOf(n) === k).length; if (have < need) p.push('Pick ' + (need - have) + ' more ' + CL.SCHOOL_NAME[k] + ' spell' + (need - have === 1 ? '' : 's') + '.'); } });
    if (g.gold == null) p.push('Roll starting gold.'); if (!g.name.trim()) p.push('Pick a name.'); return p;
  }
  if (!g.abil) p.push('Roll ability scores.');
  if (!g.race) p.push('Choose a race.');
  if (!g.cls) p.push('Choose a class.');
  if (g.race && g.cls && !BR.RACES[g.race].cls.includes(g.cls)) p.push(BR.RACES[g.race].n + 's can\'t be ' + BR.CLASSES[g.cls].n + 's.');
  if (g.hp == null) p.push('Roll hit points.');
  if (g.gold == null) p.push('Roll starting gold.');
  if (g.cls && BR.CLASSES[g.cls].caster === 'm' && g.book.length < 2) p.push('Choose a first level spell for the spellbook.');
  if (!g.name.trim()) p.push('Pick a name.');
  return p;
}
function bgSpent(g) { return Math.round(g.items.reduce((a, i) => a + (i.cost || 0), 0) * 10) / 10; }
function bgBuild() {
  const g = UI.bg;
  if (g.cl) { const M = CL.max(g), sk = Object.assign({}, g.sk), rs = clRaceSk(g); if (rs) sk[rs] = (sk[rs] | 0) + 1;
    const t = BR.buildPC({ name: g.name.trim(), color: g.color, race: g.race, cls: 'classless', abil: g.abil, hp: M.mettle, gold: Math.round((g.gold - bgSpent(g)) * 10) / 10, items: g.items.map(i => Object.assign({}, i.item)), book: (g.book || []).slice(), alignment: g.alignment });
    t.cl = { sk, mk: {}, might: M.might, mental: M.mental, gain: 0 }; BR.refresh(t); return t; }
  return BR.buildPC({ name: g.name.trim(), color: g.color, race: g.race, cls: g.cls, abil: g.abil, hp: g.hp, gold: Math.round((g.gold - bgSpent(g)) * 10) / 10, items: g.items.map(i => { const o = Object.assign({}, i.item); return o; }), book: g.book, owner: ST.uid, alignment: g.alignment, langs: BR.RACES[g.race].n === 'Human' ? 'Common' : 'Common, ' + BR.RACES[g.race].n + (g.race === 'elf' ? 'ish' : g.race === 'dwarf' ? 'ish' : '') });
}
function renderBG() {
  const g = UI.bg; if (!g) return; const st = g.step; let b = '';
  if (st === 0) {
    b += '<p>Roll 3d6 for each ability, in order. If you\'re unhappy with the scores, ask your Game Master: they may allow some swapping.</p><div class="row"><button class="btn pri" data-a="bgRoll">' + (g.abil ? 'Roll again (GM\'s call)' : 'Roll 3d6 × 6') + '</button></div>';
    if (g.abil) {
      b += '<div class="abtbl" style="grid-template-columns:repeat(6,minmax(0,1fr));margin-top:10px">' + BR.ABIL.map(k => '<div><b>' + k.toUpperCase() + '</b><span class="fin">' + g.abil[k] + '</span><span class="small muted">' + BR.sg(BR.mod(g.abil[k])) + '</span></div>').join('') + '</div>';
      b += '<h3>Swap two scores (if your GM allows)</h3><div class="row"><select id="bgSwA" style="width:auto">' + BR.ABIL.map(a => '<option value="' + a + '">' + a.toUpperCase() + '</option>').join('') + '</select><span>with</span><select id="bgSwB" style="width:auto">' + BR.ABIL.map((a, i) => '<option value="' + a + '"' + (i === 1 ? ' selected' : '') + '>' + a.toUpperCase() + '</option>').join('') + '</select><button class="btn sm" data-a="bgSwap">Swap</button></div>';
    }
  } else if (st === 1 && g.cl) {
    b += clBuildStep(g);
  } else if (st === 1) {
    b += '<h3>Race</h3><div class="choices">' + Object.keys(BR.RACES).map(rk => { const r = BR.RACES[rk], ok = bgRaceOk(g, rk); return '<button class="choice" data-a="bgRace" data-v="' + rk + '" aria-pressed="' + (g.race === rk) + '"' + (ok ? '' : ' disabled') + '><b>' + r.n + '</b><span>' + esc(ok ? r.note.slice(0, 130) + (r.note.length > 130 ? '…' : '') : 'Needs ' + Object.keys(r.min).map(k => k.toUpperCase() + ' ' + r.min[k] + '+').concat(Object.keys(r.max).map(k => k.toUpperCase() + ' ' + r.max[k] + ' or less')).join(', ')) + '</span></button>'; }).join('') + '</div>';
    b += '<h3>Class</h3><div class="choices">' + Object.keys(BR.CLASSES).map(ck => { const c = BR.CLASSES[ck], ok = bgClsOk(g, ck) && (!g.race || BR.RACES[g.race].cls.includes(ck)); const why = !bgClsOk(g, ck) ? 'Needs ' + c.prime.toUpperCase() + (c.prime2 ? ' and ' + c.prime2.toUpperCase() : '') + ' 9+' : !ok ? 'Not open to ' + BR.RACES[g.race].n + 's' : ''; return '<button class="choice" data-a="bgCls" data-v="' + ck + '" aria-pressed="' + (g.cls === ck) + '"' + (ok ? '' : ' disabled') + '><b>' + c.n + ' · d' + c.hd + '</b><span>' + esc(why || c.note.slice(0, 130) + (c.note.length > 130 ? '…' : '')) + '</span></button>'; }).join('') + '</div>';
    if (g.race && g.cls) {
      const tmp = { kind: 'pc', sys: 'bf', race: g.race, cls: g.cls, level: 1, abil: g.abil };
      const d = BR.hdDie(tmp);
      b += '<h3>Hit points</h3><div class="row"><button class="btn' + (g.hp == null ? ' pri' : '') + '" data-a="bgHp">Roll 1d' + d + ' ' + BR.sg(BR.mod(g.abil.con)) + ' CON</button>' + (g.hp != null ? '<b style="font-size:20px">' + g.hp + ' HP</b>' : '') + '</div>';
      const sv = BR.saveTargets(tmp);
      b += '<p class="small muted" style="margin-top:8px">Attack bonus ' + BR.sg(BR.ab(tmp)) + ' · Saves: ' + saveList(tmp).map(o => o.n + ' ' + o.tgt).join(' · ') + '</p>';
    }
  } else if (st === 2) {
    if (g.gold == null) b += '<p>Starting money is 3d6 × 10 gold pieces.</p><button class="btn pri" data-a="bgGold">Roll 3d6 × 10 gp</button>';
    else {
      const left = Math.round((g.gold - bgSpent(g)) * 10) / 10;
      b += '<div class="row" style="justify-content:space-between"><b>' + left + ' gp left</b><span class="small muted">of ' + g.gold + ' gp</span></div>';
      const tmp = { race: g.race, cls: g.cls };
      if (g.items.length) b += '<div class="log" style="margin-top:6px">' + g.items.map((it, i) => { const w = bfItemWarn(tmp, it.item); return '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1">' + esc(bfItemLabel(it.item)) + (w ? ' <span class="small" style="color:#f3a08f">· ' + esc(w) + '</span>' : '') + '</span><span class="small">' + fmtGp(it.cost) + '</span><button class="btn sm" data-a="bgUnbuy" data-v="' + i + '" aria-label="Return ' + esc(it.item.n) + '">×</button></div>'; }).join('') + '</div>';
      const L = bfShopList(), cats = ['Weapons', 'Ammunition', 'Armor', 'Gear'];
      b += '<div class="seg" role="group" style="margin:10px 0 6px">' + cats.map(c => '<button data-a="bgCat" data-v="' + c + '" aria-pressed="' + (g.shopCat === c) + '">' + c + '</button>').join('') + '</div><div class="log" style="max-height:300px;overflow:auto">';
      L.forEach((e, i) => { if (e.cat !== g.shopCat) return; const w = bfItemWarn(tmp, e.item); b += '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1">' + esc(e.n) + shopTag(e, tmp) + (w ? '<span class="small" style="display:block;color:#f3a08f">' + esc(w) + '</span>' : '') + '</span><b class="small">' + fmtGp(e.cost) + '</b><button class="btn sm" data-a="bgBuy" data-v="' + i + '"' + (left < e.cost ? ' disabled' : '') + '>Buy</button></div>'; });
      b += '</div>';
    }
    if (g.cls && BR.CLASSES[g.cls].caster === 'm') {
      const first = BD.spells.filter(s => s.cls.m === 1 && s.n !== 'Read Magic');
      b += '<div class="card" style="margin-top:10px"><b>Spellbook</b><p class="small muted" style="margin:4px 0">You know <i>read magic</i> and one other first level spell. Your GM may choose or roll it.</p><div class="row"><button class="btn sm" data-a="bgSpellRoll">Roll one</button><select data-c="bgSpell" id="bgSpell" style="width:auto"><option value="">Choose…</option>' + first.map(s => '<option' + (g.book[1] === s.n ? ' selected' : '') + '>' + esc(s.n) + '</option>').join('') + '</select></div>' + (g.book[1] ? '<p class="small" style="margin:6px 0 0"><b>' + esc(g.book[1]) + ':</b> ' + esc(BR.spell(g.book[1]).text.slice(0, 260)) + '…</p>' : '') + '</div>';
    }
  } else {
    const probs = bgProblems(g).filter(p => !/name/.test(p));
    b += '<label class="f">Name<input type="text" id="bgName" data-c="bgName" value="' + esc(g.name) + '" maxlength="40"></label>';
    b += '<label class="f" style="margin-top:8px">Alignment (optional)<select data-c="bgAlign" id="bgAlign"><option value="">—</option>' + ['Law', 'Neutrality', 'Chaos'].map(a => '<option' + (g.alignment === a ? ' selected' : '') + '>' + a + '</option>').join('') + '</select></label>';
    b += '<h3>Token colour</h3><div class="swatches">' + COLORS.map(c => '<button data-a="bgColor" data-v="' + c + '" aria-pressed="' + (g.color === c) + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>').join('') + '</div>';
    if (!probs.length) {
      const t = bgBuild();
      b += '<div class="card" style="margin-top:10px"><b>' + esc(g.name || 'Your character') + '</b> <span class="muted small">' + BR.RACES[g.race].n + ' ' + (g.cl ? 'adventurer (classless)' : BR.CLASSES[g.cls].n + ' 1') + '</span><div class="kv"><div><b>' + t.hp + '</b><span>' + (g.cl ? 'Mettle' : 'HP') + '</span></div><div><b>' + BR.acOf(t) + '</b><span>AC</span></div><div><b>' + BR.sg(BR.ab(t)) + '</b><span>Attack bonus</span></div><div><b>' + BR.speedOf(t) + '\'</b><span>Move</span></div></div><p class="small" style="margin:4px 0">' + esc(t.items.map(bfItemLabel).join(', ') || 'No equipment') + ' · ' + t.gold + ' gp</p></div>';
    }
    if (probs.length) b += '<div class="probs"><b>Still to do:</b><ul>' + probs.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul></div>';
  }
  const ok = !bgProblems(g).filter(p => !/name/.test(p)).length;
  const h = '<div class="sheet"><header><h2>New ' + (g.cl ? 'Trails &amp; Tales' : 'Basic Fantasy') + ' character</h2><button class="btn sm" data-a="ccClose">Close</button></header><nav class="steps">' + (g.cl ? ['Abilities', 'Race & skills', 'Equipment', 'Review'] : BG_STEPS).map((s, i) => '<button data-a="bgStep" data-v="' + i + '" aria-current="' + (i === st) + '"' + (i > 0 && !g.abil ? ' disabled' : '') + '>' + (i + 1) + '. ' + s + '</button>').join('') + '</nav><div class="ccbody">' + b + '</div><div class="ccfoot"><button class="btn" data-a="bgStep" data-v="' + Math.max(0, st - 1) + '"' + (st === 0 ? ' disabled' : '') + '>Back</button>' + (st < 3 ? '<button class="btn pri" data-a="bgStep" data-v="' + (st + 1) + '"' + (!g.abil ? ' disabled' : '') + '>Next</button>' : '<button class="btn pri" data-a="bgSave"' + (ok ? '' : ' disabled') + '>Create character</button>') + '</div></div>';
  const el = $('#cc'); const a = document.activeElement, aid = a && a.id; const sc = el.scrollTop; el.innerHTML = h; el.scrollTop = sc; if (aid && document.getElementById(aid)) document.getElementById(aid).focus();
}
A.bgRoll = () => { bgRoll(); renderBG(); };
A.bgSwap = () => { const g = UI.bg, a = $('#bgSwA').value, b2 = $('#bgSwB').value; if (a === b2) return toast('Pick two different scores.'); const t = g.abil[a]; g.abil[a] = g.abil[b2]; g.abil[b2] = t; g.race = null; g.cls = null; g.hp = null; renderBG(); };
A.bgRace = d => { const g = UI.bg; g.race = d.v; if (g.cl) { if (d.v !== 'human') g.raceSk = null; renderBG(); return; } if (g.cls && !BR.RACES[d.v].cls.includes(g.cls)) g.cls = null; g.hp = null; renderBG(); };
A.bgCls = d => { const g = UI.bg; g.cls = d.v; g.hp = null; g.book = BR.CLASSES[d.v].caster === 'm' ? ['Read Magic'] : []; renderBG(); };
A.bgHp = () => { const g = UI.bg; const tmp = { kind: 'pc', sys: 'bf', race: g.race, cls: g.cls, abil: g.abil }; bfSync(); const r = BR.rollHp(tmp, true); g.hp = r.hp; toast(BR.maxHp1 ? 'Maximum hit points (house rule): ' + r.d + ' → ' + r.hp + ' HP' : '1d' + r.d + ' = ' + r.r + ' → ' + r.hp + ' HP'); renderBG(); };
A.bgGold = () => { UI.bg.gold = (R.die(6) + R.die(6) + R.die(6)) * 10; renderBG(); };
A.bgCat = d => { UI.bg.shopCat = d.v; renderBG(); };
A.bgBuy = d => { const g = UI.bg, e = bfShopList()[+d.v]; if (!e) return; if (g.gold - bgSpent(g) < e.cost) return toast('Not enough gold.'); g.items.push({ cost: e.cost, item: Object.assign({}, e.item) }); renderBG(); };
A.bgUnbuy = d => { UI.bg.items.splice(+d.v, 1); renderBG(); };
A.bgSpellRoll = () => { const first = BD.spells.filter(s => s.cls.m === 1 && s.n !== 'Read Magic'); UI.bg.book = ['Read Magic', first[R.die(first.length) - 1].n]; renderBG(); };
A.bgStep = d => { UI.bg.step = +d.v; renderBG(); $('#cc').scrollTop = 0; };
A.bgColor = d => { UI.bg.color = d.v; renderBG(); };
A.bgSave = () => {
  const ni = $('#bgName'); if (ni) UI.bg.name = ni.value.slice(0, 40);
  if (!UI.bg.name.trim()) { toast('Give your character a name.'); if (ni) ni.focus(); return; }
  if (bgProblems(UI.bg).length) return;
  const t = bgBuild(); t.id = R.uid(); t.x = -9; t.y = -9; t.off = true;
  // merge duplicate ammo / gear
  const merged = []; t.items.forEach(i => { const m = (i.kind === 'ammo' || i.kind === 'gear') && merged.find(o => o.kind === i.kind && o.n === i.n); if (m) m.qty = (m.qty | 0) + (i.qty | 0 || 1); else merged.push(i); }); t.items = merged;
  // equip the best armor and a shield
  const arms = t.items.filter(i => i.kind === 'armor'); arms.forEach(a => { a.off = true; });
  const best = arms.filter(a => a.ak !== 'shield').sort((a, b) => b.ac - a.ac)[0]; if (best) best.off = false; const sh = arms.find(a => a.ak === 'shield'); if (sh) sh.off = false;
  BR.refresh(t);
  putTok(t); addLog({ k: 'sys', head: t.name + ', ' + BR.RACES[t.race].n.toLowerCase() + ' ' + BR.CLASSES[t.cls].n.toLowerCase() + ', joins the party.' });
  if (inCombat()) setTimeout(() => addToInit(t.id), 60);
  UI.sel = t.id; UI.bg = null; $('#cc').hidden = true; UI.tab = 'sheet'; render();
};
function bgChange(el) {
  const k = el.dataset.c, g = UI.bg; if (!g) return false;
  if (k === 'bgName') { g.name = el.value.slice(0, 40); return true; }
  if (k === 'bgAlign') { g.alignment = el.value; return true; }
  if (k === 'clRaceSk') { g.raceSk = el.value || null; renderBG(); return true; }
  if (k === 'bgSpell') { g.book = el.value ? ['Read Magic', el.value] : ['Read Magic']; renderBG(); return true; }
  return false;
}

/* ---------- sheet ---------- */
function sheetB(t, edit) {
  const pc = t.kind === 'pc'; bfSync();
  const sv = BR.saveTargets(t); let h;
  const tm = !pc && tntOn() && t.sys === 'bf' ? (t.cl && t.cl.conv ? t : CL.monster(clone(t))) : null, tI = tm && CL.monInfo(tm);
  if (tm) { const wl = tm.cl.mw == null ? tI.wear : tm.cl.mw; h = '<div class="kv kvs"><div title="Monsters don\'t roll to defend: 10 + attack bonus"><b>' + tI.def + '</b><span>Defense</span></div><div><b' + ((tm.hp | 0) < 0 ? ' style="color:#f3a08f"' : '') + '>' + Math.max(0, tm.hp | 0) + '<small style="font-size:15px">/' + tm.maxHp + '</small></b><span>Mettle</span></div><div title="Hide and armor soak this much damage each fight before Mettle"><b>' + wl + (wl !== tI.wear ? '<small style="font-size:15px">/' + tI.wear + '</small>' : '') + '</b><span>Wear</span></div><div><b>' + BR.speedOf(t) + '\'</b><span>Move</span></div></div>' + (tm === t ? '' : '<p class="small muted" style="margin:4px 0 0">Set for Trails &amp; Tales when the fight starts.</p>'); }
  else h = '<div class="kv kvs"><div><b>' + BR.acOf(t) + '</b><span>Armor Class</span></div><div><b' + ((t.hp | 0) < 0 ? ' style="color:#f3a08f"' : '') + '>' + ((t.hp | 0) < 0 ? t.hp : Math.max(0, t.hp)) + '<small style="font-size:15px">/' + t.maxHp + '</small></b><span>' + (CL.on(t) ? 'Mettle' : 'Hit points') + ((t.hp | 0) < 0 && !t.dead ? (R.has(t, 'Stable') ? ' · stable' : ' · bleeding') : '') + '</span></div><div><b>' + BR.sg(BR.ab(t)) + '</b><span>Attack bonus</span></div><div><b>' + BR.speedOf(t) + '\'</b><span>Move</span></div></div>';
  if (edit) h += '<div class="row hprow"><input type="number" id="hpAmt" min="0" value="3" aria-label="Amount"><button class="btn sm" data-a="bHp" data-v="dmg">Damage</button><button class="btn sm" data-a="bHp" data-v="heal">Heal</button>' + (t.dead && ST.owner ? '<button class="btn sm pri" data-a="sheetRevive">Revive</button>' : '') + '</div>';
  if (pc && CL.on(t)) { h += clSheetHtml(t, edit); }
  else if (pc) {
    if (isDM() && tntOn()) h += '<div class="row"><button class="btn sm" data-a="clConvert" data-id="' + esc(t.id) + '" title="Drop the class and level: pools from the ability scores, skills set by hand">Convert to Trails &amp; Tales</button></div>';
    const nxt = BR.xpNext(t);
    if (edit && nxt && (t.xp | 0) >= nxt) h += '<div class="row"><button class="btn sm pri" data-a="bLevel">Level up!</button></div>';
    h += '<h3>Experience</h3><p class="small" style="margin:6px 0">' + esc(BR.RACES[t.race].n + ' ' + BR.CLASSES[t.cls].n) + ' · level ' + BR.lvl(t) + ' · ' + (t.xp | 0).toLocaleString() + ' XP' + (nxt ? ' (next level at ' + nxt.toLocaleString() + ')' : '') + (t.alignment ? ' · ' + esc(t.alignment) : '') + '</p>';
    if (edit) h += '<div class="row"><input type="number" id="bXp" min="0" value="100" aria-label="Experience points" style="width:110px"><button class="btn sm" data-a="bXp">Add XP</button>' + (nxt && (t.xp | 0) >= nxt ? '<button class="btn sm pri" data-a="bLevel">Level up!</button>' : '') + '</div>';
    h += '<h3>Abilities</h3><div class="kv" style="grid-template-columns:repeat(6,minmax(0,1fr))">' + BR.ABIL.map(k => '<div><b>' + t.abil[k] + '</b><span>' + k.toUpperCase() + ' ' + BR.sg(BR.mod(t.abil[k])) + '</span></div>').join('') + '</div>';
  }
  if (!CL.on(t) && !tm) h += '<h3>Saving throws · click to roll</h3><div class="acts">' + saveList(t).map(o => '<button class="btn" data-a="bSave" data-id="' + esc(t.id) + '" data-v="' + o.id + '" title="' + esc(o.tip) + '">' + esc(o.n) + '<span class="sub">' + o.tgt + '+ on d20 · ' + esc(o.sub) + '</span></button>').join('') + '</div>';
  if (pc) {
    const th = BR.thief(t);
    if (th) h += '<h3>Thief abilities · d100</h3><div class="acts">' + th.map((s, i) => '<button class="btn sm" data-a="bThief" data-id="' + esc(t.id) + '" data-v="' + i + '">' + s.n + '<span class="sub">' + s.v + '%</span></button>').join('') + '</div>';
    if (CL.on(t)) h += clSpellsHtml(t, edit);
    else if (t.cls === 'cleric') h += '<h3>Turn the undead</h3><div class="row"><button class="btn" data-a="bTurn" data-id="' + esc(t.id) + '">Brandish holy symbol (d20)</button></div>';
    if (!CL.on(t)) h += bfSpellsHtml(t, edit);
    const wt = Math.round(BR.weight(t)), cap = BR.capacity(t);
    h += '<h3>Equipment · ' + wt + ' lb (light up to ' + cap.light + ', heavy ' + cap.heavy + ')</h3>' + (t.inv ? invDollHtml(t, edit) : '<div class="log">' + (t.items || []).map(i => itemRowB(t, i, edit)).join('') + '</div>');
    h += '<div class="row" style="margin-top:8px"><span>' + (t.gold || 0) + ' gp</span>' + (edit ? '<input type="number" id="bGold" value="10" style="width:90px" aria-label="Gold"><button class="btn sm" data-a="bGold" data-v="1">Gain</button><button class="btn sm" data-a="bGold" data-v="-1">Spend</button><button class="btn sm' + (UI.bshop ? ' on' : '') + '" data-a="bShop">Buy equipment</button>' : '') + '</div>';
    if (edit && UI.bshop) h += bfShopHtml(t);
    if (edit && t.kind === 'pc') h += stashHtml(t);
    if (edit && CL.on(t)) h += '<h3>Rest</h3><div class="row"><button class="btn sm" data-a="clRest" data-v="short" title="About 10 minutes: Might back in full, half your Mental back">Short rest</button><button class="btn sm" data-a="clRest" data-v="long" title="A night\'s sleep: all pools in full, and each marked skill gets its roll to improve">Long rest (sleep)</button></div>';
    else if (edit) h += '<h3>Rest</h3><div class="row"><button class="btn sm" data-a="bRest" data-v="night" title="Recover 1 HP and prepare spells again">Night\'s sleep</button><button class="btn sm" data-a="bRest" data-v="bed" title="Full bedrest: 2 HP a day">Day of bedrest</button>' + (R.has(t, 'Dying') ? '<button class="btn sm pri" data-a="bBind">Bind wounds</button>' : '') + '</div>';
    h += hireHtml(t, edit);
    h += '<h3>About</h3><p class="small" style="margin:0">' + esc(BR.RACES[t.race].note) + '</p><p class="small" style="margin:6px 0 0">' + esc(BR.CLASSES[t.cls].note) + '</p>' + (t.langs ? '<p class="small muted" style="margin:6px 0 0">Languages: ' + esc(t.langs) + '</p>' : '');
  } else {
    if (tm) { h += '<h3>Attacks</h3><p class="small" style="margin:0">' + esc(CL.atkTxt(tI)) + ' <span class="muted">(base damage)</span></p><p class="small muted" style="margin:6px 0 0">Attack +' + tI.ab + ' · saves d20 + ' + tI.ab + ' · HD ' + (t.hd || '?') + ' · Morale ' + (t.ml || '?') + (t.magicOnly ? ' · hit only by magic weapons' : t.silverOnly ? ' · hit only by silver or magic weapons' : '') + (t.undead ? ' · undead' : '') + '</p>'; }
    else h += '<h3>Attacks</h3><p class="small" style="margin:0">' + esc((t.attacks || []).map(a => (a.cnt > 1 ? a.cnt + ' × ' : '') + a.n + ' ' + a.dmg + (a.note ? ' ' + a.note : '')).join(', ') || 'none') + '</p>';
    if (!tm) h += '<p class="small muted" style="margin:6px 0 0">HD ' + (t.hd || '?') + ' · Morale ' + (t.ml || '?') + (t.magicOnly ? ' · hit only by magic weapons' : t.silverOnly ? ' · hit only by silver or magic weapons' : '') + (t.undead ? ' · undead' : '') + '</p>';
    if (isDM() && t.mi != null && BD.monsters[t.mi]) h += '<details style="margin-top:8px"><summary>Description</summary><p class="small" style="margin:6px 0 0">' + esc(BD.monsters[t.mi].desc) + '</p></details>';
    if ((t.notes || []).length && !tm) h += '<ul class="small" style="margin:6px 0 0;padding-left:18px">' + t.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>';
  }
  if (edit || isDM()) h += '<h3>Size</h3><div class="row" role="group" aria-label="Size">' + Object.keys(SIZES).map(k => '<button class="btn sm' + (sizeOf(t) === k ? ' on' : '') + '" data-a="size" data-v="' + k + '">' + SIZES[k].n + '</button>').join('') + '</div>';
  if (edit) h += '<h3>Token picture</h3><div class="row"><label class="btn sm" style="cursor:pointer">Upload a picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-c="tokImg" hidden></label>' + (t.img ? '<button class="btn sm" data-a="imgDel">Use initials instead</button>' : '') + '</div>';
  h += '<h3>Conditions</h3>' + condTags(t, edit);
  if (edit) h += '<div class="row" style="margin-top:6px"><select id="condAdd" aria-label="Add condition">' + ['Blinded', 'Blessed', 'Charmed', 'Confused', 'Dying', 'Frightened', 'Held', 'Invisible', 'Paralyzed', 'Petrified', 'Asleep', 'Turned', 'Unconscious', 'Surprised'].map(n => '<option>' + n + '</option>').join('') + '</select><button class="btn sm" data-a="condAdd">Add</button></div>';
  if (pc && edit) h += '<h3>Character</h3><div class="row">' + (UI.confirm === 'retire' ? '<button class="btn sm pri" data-a="retire" data-v="yes">Really remove ' + esc(t.name) + '?</button>' : '<button class="btn sm" data-a="retire">Remove from table</button>') + '</div>';
  return h;
}
// what the shop says about an item, in the table's rules
function shopTag(e, t) { const tg = !tntOn() ? e.tag : e.cat === 'Weapons' ? BR.CL.wpnTxt(e.item) : e.cat === 'Armor' ? BR.CL.armorTxt(t, e.item) : e.cat === 'Ammunition' ? (/arrow/i.test(e.n) ? 'for bows' : /quarrel|bolt/i.test(e.n) ? 'for crossbows' : 'for slings') : e.tag;
  return tg ? ' <span class="muted small">· ' + esc(tg) + '</span>' : ''; }
function bfShopHtml(t) {
  const L = bfShopList(), cats = ['Weapons', 'Ammunition', 'Armor', 'Gear', 'Potions'], cat = cats.includes(UI.bshop) ? UI.bshop : 'Weapons';
  let h = '<div class="card" style="margin-top:8px"><div class="seg" role="group" style="margin-bottom:6px">' + cats.map(c => '<button data-a="bShopCat" data-v="' + c + '" aria-pressed="' + (c === cat) + '">' + c + '</button>').join('') + '</div><div class="log" style="max-height:260px;overflow:auto">';
  L.forEach((e, i) => { if (e.cat !== cat) return; const w = bfItemWarn(t, e.item); h += '<div class="le" style="display:flex;gap:8px;align-items:center">' + itemPic(e.item) + '<span style="flex:1">' + esc(e.n) + shopTag(e, t) + (w ? '<span class="small" style="display:block;color:#f3a08f">' + esc(w) + '</span>' : '') + '</span><b class="small">' + fmtGp(e.cost) + '</b><button class="btn sm" data-a="bBuy" data-v="' + i + '"' + ((t.gold || 0) < e.cost ? ' disabled' : '') + '>Buy</button></div>'; });
  return h + '</div></div>';
}
/* ---- classless sheet: pools, skills (roll, mark), ability points, gear wear, spells known ---- */
function clSheetHtml(t, edit) {
  const c = t.cl || {}, M = CL.max(t), dm = isDM();
  const pool = (k, n, cur, max, tip) => '<div class="clpool" title="' + tip + '"><span>' + n + '</span><b>' + cur + '<small>/' + max + '</small></b><i style="width:' + Math.max(0, Math.min(100, cur / max * 100)) + '%"></i>' +
    (edit || dm ? '<span class="row" style="gap:4px;justify-content:center"><button class="btn sm" data-a="clPool" data-v="' + k + '" data-n="-1" aria-label="' + n + ' minus 1">−</button><button class="btn sm" data-a="clPool" data-v="' + k + '" data-n="1" aria-label="' + n + ' plus 1">+</button></span>' : '') + '</div>';
  let h = '<h3>Pools</h3><div class="clpools">' + pool('might', 'Might', c.might | 0, M.might, 'STR + DEX: effort and stamina. Missing an attack or pushing hard costs Might.') + pool('mettle', 'Mettle', Math.max(0, t.hp | 0), M.mettle, 'CON + CHA: health and grit. Hits that get past your gear come off Mettle (these are your hit points).') + pool('mental', 'Mental', c.mental | 0, M.mental, 'INT + WIS: focus and will. Casting spells and mind attacks cost Mental.') + '</div>';
  { const g = CL.gear(t), cur = c.def || 'auto', opts = [['auto', 'Best'], ['dodge', 'Dodge'], ['parry', 'Parry'], ['block', 'Block']].filter(([k]) => k !== 'block' || g.sh).filter(([k]) => k !== 'parry' || g.wp);
    const tip = { auto: 'Uses your shield if you carry one, otherwise whichever of Parry or Dodge you are better at.', dodge: 'd20 + Dodge + DEX, +2 more unless in heavy armor. No gear takes wear.', parry: 'd20 + Parry + the better of STR or DEX. Your weapon takes wear first. Not against arrows.', block: 'd20 + Block + STR, +1. Your shield takes wear first.' };
    h += '<div class="row" style="gap:6px;margin-top:8px;align-items:center;flex-wrap:wrap"><b class="small">Defend by</b>' + opts.map(([k, n]) => '<button class="btn sm' + (cur === k ? ' on' : '') + '" data-a="clDef" data-v="' + k + '" data-id="' + esc(t.id) + '" aria-pressed="' + (cur === k) + '" title="' + esc(tip[k]) + '">' + n + '</button>').join('') + (R.has(t, 'Spent') ? '<span class="small" style="color:var(--bad,#c9483b)">Spent: dodge only, no attacks</span>' : '') + (R.has(t, 'Off Balance') ? '<span class="small muted">Off balance: −2 on the next defense</span>' : '') + '</div>'; }
  h += '<h3>Abilities</h3><div class="kv" style="grid-template-columns:repeat(6,minmax(0,1fr))">' + BR.ABIL.map(k => '<div><b>' + t.abil[k] + '</b><span>' + k.toUpperCase() + ' ' + BR.sg(BR.mod(t.abil[k])) + '</span>' + ((c.abPts | 0) > 0 && edit && t.abil[k] < 18 ? '<button class="btn sm pri" data-a="clAb" data-v="' + k + '" title="Spend an ability point: +1">+1</button>' : '') + '</div>').join('') + '</div>';
  if ((c.abPts | 0) > 0) h += '<p class="small" style="margin:4px 0 0"><b>' + c.abPts + ' ability point' + (c.abPts > 1 ? 's' : '') + ' to spend</b> (from every 5 skill ranks gained): raise one that fits the skills you\'ve been using.</p>';
  const showAll = UI.clAll, marks = Object.keys(c.mk || {}).filter(k => c.mk[k]).length;
  h += '<h3>Skills · click to roll</h3><p class="small muted" style="margin:0 0 6px">d20 + rank + ability. Untrained: 2d20, take the lower, and no positive bonuses (only penalties count). Tick <b>☐</b> when a skill succeeded when it mattered; at a long rest each ticked skill rolls d6 to improve.' + (marks ? ' <b>' + marks + ' marked.</b>' : '') + '</p>';
  CL.SKILLS.forEach(([grp, L]) => { const rows = L.filter(([k]) => showAll || CL.rank(t, k) > 0 || (c.mk || {})[k]); if (!rows.length) return;
    h += '<div class="small" style="margin:8px 0 2px;font-weight:700">' + grp + '</div><div class="clsk">' + rows.map(([k, n, ab]) => { const r = CL.rank(t, k), mk = !!(c.mk || {})[k], m = CL.abMod(t, ab);
      return '<div class="clrow">' + (ab ? '<button class="linkbtn" data-a="clRoll" data-v="' + k + '" data-id="' + esc(t.id) + '" title="' + esc((CL.DESC[k] || '') + ' Click to roll.') + '">' + esc(n) + '</button>' : '<span title="' + esc(CL.DESC[k] || '') + '">' + esc(n) + '</span>') + '<span class="small muted">' + CL.RANKS[r] + '</span><b>' + (ab ? (r ? BR.sg(r + m) : 'dis.') : r) + '</b>' +
        (edit || dm ? '<button class="btn sm' + (mk ? ' on' : '') + '" data-a="clMark" data-v="' + k + '" aria-pressed="' + mk + '" title="' + (mk ? 'Marked to improve at the next long rest' : 'Mark: it succeeded when it mattered') + '">' + (mk ? '☑' : '☐') + '</button>' : '') +
        (dm ? '<button class="btn sm" data-a="clRank" data-v="' + k + '" data-n="-1" title="DM: rank down">−</button><button class="btn sm" data-a="clRank" data-v="' + k + '" data-n="1" title="DM: rank up">+</button>' : '') + '</div>'; }).join('') + '</div>'; });
  h += '<div class="row" style="margin-top:6px"><button class="linkbtn" data-a="clAll">' + (showAll ? 'Show only trained skills' : 'Show all skills') + '</button></div>';
  const wear = (t.items || []).filter(i => !i.off && (i.kind === 'armor' || i.kind === 'weapon')).map(i => [i.n, CL.wearOf(t, i), i.kind === 'armor' ? (i.ak === 'shield' ? 'when blocking' : 'always') : 'when parrying', i]).filter(x => x[1] > 0);
  if (wear.length) h += '<h3>Gear wear · per fight</h3><p class="small" style="margin:0">' + wear.map(([n, w, when, i]) => esc(n) + ' <b>' + (c.wear && c.wear[i.id] != null ? c.wear[i.id] + '/' : '') + w + '</b> <span class="muted">(' + when + ')</span>').join(' · ') + '</p><p class="small muted" style="margin:4px 0 0">Damage from a hit comes off the shield or parrying weapon first, then armor, then Mettle. Wear comes back after the fight.</p>';
  return h;
}
function clSpellsHtml(t, edit) {
  const L = ((t.spells || {}).book || []); if (!L.length) return '';
  const can = edit || isDM(), mental = (t.cl || {}).mental | 0, pen = CL.armorPen(t);
  let h = '<h3>Spells known · Mental ' + mental + '</h3>';
  h += L.map((n, pi) => { const k = CL.schoolOf(n), lv = CL.levelOf(n), r = CL.rank(t, k), var_ = n === 'Bound Companion' || n === 'Bound Illusion', s = BR.spell(n);
    const tip = esc((s ? s.text.slice(0, 260) : CL.NEW_TEXT[n] || '') + ' Casting roll: d20 + ' + CL.SCHOOL_NAME[k] + ' rank + ' + CL.schoolAb(k).toUpperCase() + ' vs ' + (10 + 2 * lv) + '.');
    const open = UI.spInfo === t.id + ':' + n, here = CL.SPELL_HERE[n], body = s ? CL.spellText(n, s.text) : (CL.NEW_TEXT[n] || ''), scal = s && /caster level|per level|each level|level of the caster/i.test(s.text);
    const info = open ? '<div class="spinfo">' + (here ? '<p><b>Here:</b> ' + esc(here) + '</p>' : '') + (scal ? '<p class="small muted"><b>Caster level:</b> each rank counts as 2, so you cast this at level ' + (2 * r) + '. "Per level" means per 2 ranks.</p>' : '') + (s ? '<p class="small muted">Range ' + esc(s.range || '–') + ' · Duration ' + esc(s.dur || '–') + '</p>' : '') + '<p class="small">' + (here && s ? '<span class="muted">From the book (where it differs, the line above wins):</span> ' : '') + esc(body) + '</p></div>' : '';
    return '<div class="row" style="margin-top:4px;gap:6px"><span style="flex:1"><button class="linkish" data-a="spInfo" data-v="' + esc(t.id + ':' + n) + '" aria-expanded="' + open + '" title="What it does">' + (open ? '▾ ' : '▸ ') + esc(n) + '</button> <span class="small muted">' + esc(CL.SCHOOL_NAME[k] || '?') + ' ' + r + ' · level ' + (var_ ? '1–' + Math.max(1, Math.min(4, n === 'Bound Companion' ? r : 4)) : lv) + ' · ' + (!var_ && r >= 2 * lv ? '<b>always works</b>' : 'needs ' + (var_ ? '12+' : 10 + 2 * lv)) + ' · costs ' + (var_ ? 'its level' : lv) + ' Mental</span></span>' +
      (can ? '<button class="btn sm pri" data-a="bCast" data-id="' + esc(t.id) + '" data-v="' + pi + '"' + (mental < lv || R.has(t, 'Dazed') ? ' disabled' : '') + '>Cast</button>' : '') + '</div>' + info; }).join('');
  if (L.includes('Bound Companion')) { const kn = ((t.cl || {}).comp || []); h += '<p class="small" style="margin:6px 0 0"><b>Companions known:</b> ' + (kn.length ? kn.map(n => esc(n.replace(/\s*\(.*\)/, ''))).join(', ') : '<span class="muted">none yet (the first casting picks one)</span>') + '</p>'; }
  h += '<p class="small muted" style="margin:6px 0 0">Roll d20 + the school\'s rank + INT (WIS for Restoration and Divination) against 10 + 2 × the spell\'s level. A spell at no more than half your rank always works. Outside a fight, with no pressure, the chance of it working doubles. It costs Mental equal to its level, half that if it fizzles; Mental 0 leaves you dazed. Spell damage goes past shields and armor, and a save against your casting roll halves it.' + (pen ? ' <b>Your armor and shield give −' + pen + ' to cast.</b>' : '') + '</p>';
  return h;
}
A.spInfo = d => { UI.spInfo = UI.spInfo === d.v ? null : d.v; render(); };
const clEdit = fn => d => { const t0 = tok((d && d.id) || UI.sel); if (!t0 || !CL.on(t0)) return; const t = clone(t0); CL.fix(t); const msg = fn(t, d); BR.refresh(t); saveTok(t0, t); if (msg) logRoll(msg.head || msg, msg.lines || [], 'hit', t.id); };
A.clPool = clEdit((t, d) => { const n = +d.n, M = CL.max(t); if (d.v === 'mettle') { t.hp = Math.min(M.mettle, (t.hp | 0) + n); return ''; } t.cl[d.v] = Math.max(0, Math.min(M[d.v], (t.cl[d.v] | 0) + n)); if (!t.cl[d.v] && n < 0) { const L = CL.drop(t, d.v, []); if (L.length) return { head: L[0] }; } return ''; });
A.clDef = clEdit((t, d) => { t.cl.def = d.v; return ''; });
A.clMark = clEdit((t, d) => { t.cl.mk = t.cl.mk || {}; t.cl.mk[d.v] = !t.cl.mk[d.v]; return ''; });
A.clRank = d => { if (!isDM()) return; clEdit((t, d2) => { t.cl.sk[d2.v] = Math.max(0, Math.min(6, CL.rank(t, d2.v) + (+d2.n))); return ''; })(d); };
A.clAb = clEdit((t, d) => { if (!(t.cl.abPts > 0) || t.abil[d.v] >= 18) return ''; t.abil[d.v] += 1; t.cl.abPts -= 1; if (d.v === 'con' || d.v === 'cha') t.hp = (t.hp | 0) + 1; else if (d.v === 'str' || d.v === 'dex') t.cl.might += 1; else t.cl.mental += 1; return t.name + ' grows: ' + d.v.toUpperCase() + ' is now ' + t.abil[d.v] + '.'; });
A.clAll = () => { UI.clAll = !UI.clAll; render(); };
A.clRoll = d => { const t = tok(d.id || UI.sel); if (!t || !CL.on(t)) return; const r = CL.roll(t, d.v), s = CL.BY[d.v];
  logRoll(t.name + ' · ' + s.n + ': ' + r.total, [r.text + (r.rank ? ' · ' + CL.RANKS[r.rank] : '')], r.die === 20 ? 'crit' : r.die === 1 ? 'miss' : '', t.id); };
A.clRest = clEdit((t, d) => { if (d.v === 'short') { CL.shortRest(t); return t.name + ' takes a short rest: Might back in full, Mental ' + t.cl.mental + '.'; }
  const lines = CL.longRest(t); return { head: t.name + ' sleeps: all pools back in full' + (lines.length ? ', and practice pays off?' : '.'), lines }; });
A.clConvert = d => { const t0 = tok(d.id || UI.sel); if (!t0 || t0.kind !== 'pc' || !isB(t0) || CL.on(t0)) return; const t = clone(t0); t.cls = 'classless'; t.cl = { sk: {}, mk: {}, gain: 0 }; t.hp = null; CL.fix(t); t.hp = t.maxHp; BR.refresh(t); saveTok(t0, t);
  addLog({ k: 'sys', head: t.name + ' becomes classless: Mettle ' + t.maxHp + '. Give them ' + CL.START_RANKS + ' skill ranks (the DM can set ranks with − and +).' }); render(); };
function bfSpellsHtml(t, edit) {
  const slots = BR.slots(t); if (!slots.some(Boolean) && !(t.spells && t.spells.book && t.spells.book.length)) return '';
  const c = BR.CLASSES[t.cls]; const prep = (t.spells && t.spells.prep) || [];
  let h = '<h3>Spells' + (c.caster === 'm' ? ' · spellbook: ' + esc(((t.spells && t.spells.book) || []).join(', ')) : '') + '</h3>';
  if (!slots.some(Boolean)) return h + '<p class="small muted" style="margin:0">' + (c.caster === 'c' ? 'Clerics receive spells from 2nd level.' : 'No spell slots yet.') + '</p>';
  slots.forEach((n, i) => {
    if (!n) return; const lv = i + 1, mine = prep.map((p, pi) => Object.assign({ pi }, p)).filter(p => p.lv === lv);
    h += '<div class="card" style="margin-top:6px"><b>Level ' + lv + '</b> <span class="small muted">' + mine.length + ' of ' + n + ' prepared</span>';
    h += mine.map(p => '<div class="row" style="margin-top:4px"><span style="flex:1;' + (p.used ? 'text-decoration:line-through;opacity:.6' : '') + '">' + esc(p.n) + (p.rev ? ' (reversed)' : '') + '</span>' + (edit ? (p.used ? '' : '<button class="btn sm pri" data-a="bCast" data-id="' + esc(t.id) + '" data-v="' + p.pi + '">Cast</button>') + '<button class="btn sm" data-a="bUnprep" data-v="' + p.pi + '" aria-label="Forget ' + esc(p.n) + '">×</button>' : '') + '</div>').join('');
    if (edit && mine.length < n) {
      const avail = c.caster === 'c' ? BR.spellsFor(t, lv) : BR.spellsFor(t, lv).filter(s => ((t.spells && t.spells.book) || []).includes(s.n));
      h += '<div class="row" style="margin-top:6px"><select id="bPrep' + lv + '" aria-label="Prepare a level ' + lv + ' spell"><option value="">Prepare…</option>' + avail.map(s => '<option>' + esc(s.n) + '</option>').join('') + (avail.some(s => s.rev) ? '<optgroup label="Reversed">' + avail.filter(s => s.rev).map(s => '<option value="rev:' + esc(s.n) + '">' + esc(s.n) + ' (reversed)</option>').join('') + '</optgroup>' : '') + '</select><button class="btn sm" data-a="bPrep" data-v="' + lv + '">Prepare</button></div>';
      if (c.caster === 'm' && !avail.length) h += '<p class="small muted" style="margin:4px 0 0">No level ' + lv + ' spells in the spellbook yet.</p>';
    }
    h += '</div>';
  });
  if (edit && c.caster === 'm') h += '<div class="row" style="margin-top:6px"><select id="bLearn" aria-label="Copy a spell into the spellbook"><option value="">Copy a spell into the spellbook…</option>' + BD.spells.filter(s => s.cls.m && !(t.spells.book || []).includes(s.n)).map(s => '<option>' + esc(s.n) + ' (' + s.cls.m + ')</option>').join('') + '</select><button class="btn sm" data-a="bLearn">Add</button></div>';
  return h;
}
const bEdit = fn => () => { const t0 = tok(UI.sel); if (!t0) return; const t = clone(t0); const msg = fn(t); BR.refresh(t); saveTok(t0, t); if (msg) logRoll(msg, [], 'hit', t.id); };
A.bHp = d => { bfSync(); const amt = Math.max(0, Math.round(+$('#hpAmt').value || 0)); const t0 = tok(UI.sel); if (!t0 || !amt) return; undoPrep((d.v === 'heal' ? 'healing ' : 'damage to ') + t0.name, [t0.id]); const t = clone(t0); let lines = [];
  if (d.v === 'heal') {
    if (t0.dead) return toast(t0.name + ' is dead, and healing can\'t reach the dead.' + (ST.owner ? ' Press Revive to bring them back.' : ' Only the DM (or a Raise Dead spell) can bring them back.'));
    if ((t0.hp | 0) >= t0.maxHp) return toast(t0.name + ' is already at full health (' + t0.hp + '/' + t0.maxHp + ' HP).');
    const g = BR.heal(t, amt); saveTok(t0, t); return logRoll(t.name + ' recovers ' + g + ' HP (now ' + t.hp + '/' + t.maxHp + ')', [], 'hit', t.id); }
  BR.damage(t, amt, lines); saveTok(t0, t); logRoll(t.name + ' takes ' + amt + ' damage', lines, 'miss', t.id); };
// the saves this table uses: the book's five, or the three house-rule saves (ids 10-12)
// book-save wording turned into the three-save house rule's names when it is on
const sv3txt = x => !BR.house.saves3 ? x : String(x).replace(/Reflexes & Poison save \(\+DEX\)|Reflexes & Poison save \(DEX bonus added\)|Toughness save \+DEX/g, 'Might save').replace(/Blasts & Breath save/g, 'Might save').replace(/Reflexes & Poison save \(better of STR or DEX bonus\)/g, 'Might save').replace(/Reflexes & Poison save/g, 'Mettle save').replace(/Toughness save/g, 'Mettle save').replace(/Magic Items save|Willpower save/g, 'Mental save');
// the book's own text keeps its save names; with the three-save rule on, the matching save is added after each one
function bookSv(x) {
  if (!BR.house.saves3) return x;
  return String(x).replace(/(sav(?:e|ing throw)s?\s+(?:vs\.?|versus|against)\s+)(Death Ray(?: or Poison)?|Poison|Magic Wands|Wands|Paralysis(?: or Petrif(?:y|ication))?|Petrif(?:y|ication)|Dragon Breath|Breath Weapons?|Spells)/gi, (m, a, k) => {
    const n = k.toLowerCase(), [mi, me, mn] = BR.SAVES3, to = /death/.test(n) ? me + '; ' + mi + ' if dodging' : /poison|paraly|petrif/.test(n) ? me : /breath/.test(n) ? mi : mn;
    return m + ' [' + to + ']';
  });
}
function saveList(t) {
  if (BR.house.saves3) { const tg = BR.save3Targets(t); return BR.SAVES3.map((n, j) => { const bm = BR.save3Mod(t, j); return { id: 10 + j, n, tgt: tg[j], sub: BR.S3AB[j].map(k => k.toUpperCase()).join('/') + (bm.m ? ' ' + BR.sg(bm.m) : ''), tip: 'For ' + BR.S3WHAT[j] + '. Adds the better of ' + BR.S3AB[j].map(k => k.toUpperCase()).join(' or ') + '. (Book: ' + BR.S3BOOK[j] + ')' }; }); }
  const tg = BR.saveTargets(t); return BR.SAVES.map((n, i) => ({ id: i, n, tgt: tg[i], sub: 'book: ' + BR.SAVES_BOOK[i], tip: 'For ' + BR.SAVES_WHAT[i] + '. (Book name: ' + BR.SAVES_BOOK[i] + ')' }));
}
A.bRules = d => { const on = d.v === 'tnt'; if (on === tntOn()) return; write('table/main', 'update', { classless: on }); addLog({ k: 'sys', head: on ? 'Rules: Trails & Tales. Skills and three pools (Might, Mettle, Mental), no classes or levels.' : 'Rules: classic Basic Fantasy, with classes, levels and hit points.' }); render(); };
A.bClassless = () => { const on = !tntOn(); write('table/main', 'update', { classless: on }); addLog({ k: 'sys', head: on ? 'Rules: Trails & Tales. No classes or levels: skills and three pools (Might, Mettle, Mental).' : 'New characters use the book\'s classes again.' }); render(); };
A.bSaves3 = () => { const on = !(ST.table && ST.table.saves3); write('table/main', 'update', { saves3: on }); BR.house.saves3 = on; addLog({ k: 'sys', head: on ? 'House rule: three saving throws. Might (STR/DEX), Mettle (CON/CHA) and Mental (INT/WIS).' : 'Back to the book\'s five saving throws.' }); render(); };
A.bSave = d => { const t = tok(d.id); if (!t) return; const sv = BR.save(t, +d.v, 0, d.k || ''); logRoll(t.name + ' · ' + sv.text, [], sv.ok ? 'hit' : 'miss', t.id); };
A.bThief = d => { const t = tok(d.id); if (!t) return; const s = BR.thief(t)[+d.v]; const r = R.die(100); const ok = r <= s.v; const gm = ['Remove Traps', 'Move Silently', 'Hide', 'Listen'].includes(s.n);
  addLog({ k: 'dice', head: t.name + ' · ' + s.n + ': d100 ' + r + ' vs ' + s.v + '%' + (ok ? ' ✓' : ' ✗'), lines: [gm ? 'The GM usually makes this roll in secret.' : ''], secret: gm && isDM() }); };
A.bXp = () => bEdit(t => { const n = Math.max(0, Math.round(+$('#bXp').value || 0)); const got = t.race === 'human' ? Math.round(n * 1.1) : n; t.xp = (t.xp | 0) + got; const nx = BR.xpNext(t); return t.name + ' gains ' + got + ' XP' + (t.race === 'human' && n ? ' (human +10%)' : '') + '.' + (nx && t.xp >= nx ? ' Enough to reach level ' + (BR.lvl(t) + 1) + '!' : ''); })();
A.bLevel = () => bEdit(t => { const g = BR.levelUp(t); return g == null ? '' : t.name + ' reaches level ' + t.level + ' (+' + g + ' HP).'; })();
A.bWear = d => bEdit(t => { const i = t.items.find(x => x.id === d.id); if (!i) return ''; if (t.inv) { if (i.slot) i.slot = null; else { const sl = i.ak === 'shield' ? BR.handSlots(t)[1] : 'armor'; t.items.forEach(o => { if (o.slot === sl) o.slot = null; }); i.slot = sl; } BR.refresh(t); return ''; } if (i.off && i.ak !== 'shield') t.items.forEach(o => { if (o.kind === 'armor' && o.ak !== 'shield') o.off = true; }); i.off = !i.off; return ''; })();
A.bQty = d => bEdit(t => { const i = t.items.find(x => x.id === d.id); if (!i) return ''; i.qty = Math.max(0, (i.qty | 0) - 1); if (!i.qty) t.items = t.items.filter(x => x !== i); return ''; })();
A.bDrop = d => bEdit(t => { const i = t.items.find(x => x.id === d.id); t.items = t.items.filter(x => x.id !== d.id); return i ? t.name + ' drops the ' + i.n + '.' : ''; })();
A.bGold = d => bEdit(t => { const n = Math.max(0, +$('#bGold').value || 0) * +d.v; t.gold = Math.round(((t.gold || 0) + n) * 10) / 10; return ''; })();
A.bShop = () => { UI.bshop = UI.bshop ? null : 'Weapons'; render(); };
A.bShopCat = d => { UI.bshop = d.v; render(); };
A.bBuy = d => bEdit(t => { const e = bfShopList()[+d.v]; if (!e) return ''; if ((t.gold || 0) < e.cost) { toast('Not enough gold.'); return ''; } t.gold = Math.round((t.gold - e.cost) * 10) / 10; const ex = (e.item.kind === 'ammo' || e.item.kind === 'gear') && t.items.find(o => o.kind === e.item.kind && o.n === e.item.n); if (ex) ex.qty = (ex.qty | 0 || 1) + (e.item.qty | 0 || 1); else { const it = BR.newItem(Object.assign({}, e.item)); if (it.kind === 'armor') it.off = true; t.items.push(it); } return t.name + ' buys ' + e.n + ' for ' + fmtGp(e.cost) + '.'; })();
A.bRest = d => bEdit(t => { const g = BR.nightRest(t, d.v === 'bed'); return t.name + (d.v === 'bed' ? ' rests in bed all day' : ' sleeps the night') + ': +' + g + ' HP' + (BR.slots(t).some(Boolean) ? ', spells prepared again' : '') + '.'; })();
A.bBind = () => bEdit(t => { R.remC(t, 'Dying'); R.addC(t, 'Stable'); return t.name + '\'s wounds are bound: stable at ' + Math.min(0, t.hp | 0) + ' HP' + ((t.hp | 0) < 0 ? ', no longer bleeding' : '') + '.'; })();
// an ally binds a fallen friend's wounds (uses their attack in combat)
A.bBindAlly = d => { const a0 = tok(d.id), o0 = tok(d.v); if (!a0 || !o0) return;
  if (inCombat()) { if (!isTurnOf(a0)) return toast('Not ' + a0.name + '\'s turn.'); const a = clone(a0); const err = spend(a, 'action'); if (err) return toast(err); saveTok(a0, a); }
  const o = clone(o0); R.remC(o, 'Dying'); R.addC(o, 'Stable'); saveTok(o0, o);
  logRoll(a0.name + ' binds ' + o.name + '\'s wounds', [o.name + ' is stable at ' + Math.min(0, o.hp | 0) + ' HP: unconscious, but no longer bleeding. Healing wakes them.'], 'hit', o.id); };
A.bPrep = d => bEdit(t => { const lv = +d.v, v = $('#bPrep' + lv).value; if (!v) return ''; const rev = v.startsWith('rev:'); const n = rev ? v.slice(4) : v; t.spells = t.spells || { book: [], prep: [] }; t.spells.prep = t.spells.prep || []; if (t.spells.prep.filter(p => p.lv === lv).length >= BR.slots(t)[lv - 1]) return ''; t.spells.prep.push({ n, lv, used: false, rev }); return ''; })();
A.bUnprep = d => bEdit(t => { t.spells.prep.splice(+d.v, 1); return ''; })();
A.bLearn = () => bEdit(t => { const v = $('#bLearn').value; if (!v) return ''; const n = v.replace(/ \(\d\)$/, ''); t.spells.book = (t.spells.book || []).concat([n]); return t.name + ' copies ' + n + ' into the spellbook.'; })();

/* ---------- turning undead ---------- */
A.bTurn = d => {
  const c0 = tok(d.id); if (!c0) return;
  if (inCombat() && isTurnOf(c0)) { const c = clone(c0); const err = spend(c, 'action'); if (err) return toast(err); saveTok(c0, c); }
  const und = toks().filter(t => !t.dead && t.id !== c0.id && isB(t) && t.kind !== 'pc' && (t.undead || BR.undeadCol(t) >= 0 && t.undead) && R.dist(c0, t) <= 60 && t.side !== c0.side);
  const res = BR.turnUndead(c0, und);
  res.out.forEach(o => { const u0 = tok(o.id); const u = clone(u0); if (o.kind === 'D') { const L = []; BR.damage(u, o.dmg, L); res.lines.push(u.name + ': ' + (u.dead ? 'destroyed!' : 'damaged and turned')); if (!u.dead) R.addC(u, 'Turned'); } else { R.addC(u, 'Turned'); res.lines.push(u.name + ' is turned and flees.'); } saveTok(u0, u); });
  logRoll(c0.name + ' brandishes a holy symbol: Turn the Undead', res.lines, res.out.length ? 'hit' : 'miss', c0.id, { a: c0.name, w: 'Turn Undead', ty: 'spell', t: und.map(u => u.name).join(', '), o: res.out.length ? 'hit' : 'miss' });
};

/* ---------- turn panel ---------- */
/* house rules: how much wear the shield, weapon and armor have left this fight, plus Might and Mental, at a glance */
function gearStripHtml(t, tight) {
  if (!CLON || !t || t.cls !== 'classless') return '';
  const g = CL.gear(t), M = CL.max(t), c = t.cl || {}, bar = (v, mx, col) => '<span class="gbar"><i style="width:' + Math.round(100 * Math.max(0, v) / Math.max(1, mx)) + '%;background:' + col + '"></i></span>';
  const col = f => f > .75 ? '#7fc77a' : f > .5 ? '#5b9bd5' : f > .25 ? '#e3b04b' : '#e0573f';
  const row = (ic, name, i) => { if (!i) return ''; const full = CL.wearOf(t, i), left = CL.wearLeft(t, i), crack = i.crack | 0;
    return '<div class="gitem" title="' + esc(name + ': ' + i.n + ', ' + left + ' of ' + full + ' wear left this fight' + (crack ? '. Cracked ×' + crack + ' (needs repair)' : '')) + '"><span class="gic" aria-hidden="true">' + ic + '</span><span class="gname">' + esc(tight ? name : i.n) + (left || !full ? '' : ' <span class="gspent">· spent</span>') + '</span>' + bar(left, Math.max(1, full), col(left / Math.max(1, full))) + (left ? '<span class="gnum">' + left + '/' + full + (crack ? ' ⚠' : '') + '</span>' : '<span class="gnum gspent">' + (crack ? '⚠ ' : '') + '0/' + full + '</span>') + '</div>' + (left || !full ? '' : '<div class="gnote">' + ({ Shield: 'Soaked all it can this fight. Still blocks blows; hits that land go past it.', Weapon: 'Soaked all it can this fight. Still parries; hits that land go past it.', Armor: 'Soaked all it can this fight. Hits that land go straight to Mettle.' })[name] + '</div>'); };
  const pool = (ic, name, v, mx) => '<div class="gitem" title="' + name + ' ' + v + ' of ' + mx + '"><span class="gic" aria-hidden="true">' + ic + '</span><span class="gname">' + name + '</span>' + bar(v, mx, col(v / Math.max(1, mx))) + '<span class="gnum">' + v + '/' + mx + '</span></div>';
  return '<div class="gstrip">' + row('🛡', 'Shield', g.sh) + row('⚔', 'Weapon', g.wp) + row('🥋', 'Armor', g.ar) + (!g.sh && !g.wp && !g.ar ? '<div class="small muted">No shield, weapon or armor to soak hits.</div>' : '') + pool('💪', 'Might', c.might | 0, M.might) + pool('✨', 'Mental', c.mental | 0, M.mental) + '</div>';
}
function renderTurnB(a, head) {
  const c = cb(), mine = isTurnOf(a), e = econ(a), ts = e.ts; bfSync();
  let h = head + '<h2>' + esc(a.name) + (c.on && !mine ? ' <span class="muted small">(waiting)</span>' : '') + '</h2>';
  if (c.on) h += '<div class="econ"><span class="pip ' + (ts.act > 0 ? 'y' : 'n') + '">Attack or spell</span><span class="pip ' + (e.moveLeft > 0 ? 'y' : 'n') + '">Move ' + e.moveLeft + '/' + e.budget + ' ft</span></div>';
  h += '<div class="hp"><i style="width:' + Math.round(100 * Math.max(0, a.hp) / Math.max(1, a.maxHp)) + '%;background:' + (a.hp > a.maxHp / 2 ? 'var(--ok)' : 'var(--foe)') + '"></i></div><div class="row small muted">HP ' + ((a.hp | 0) < 0 ? a.hp : Math.max(0, a.hp)) + '/' + a.maxHp + ' · AC ' + BR.acOf(a) + ' · AB ' + BR.sg(BR.ab(a)) + (a.kind === 'pc' ? ' · ' + esc(BR.CLASSES[a.cls].n) + ' ' + BR.lvl(a) : ' · Morale ' + (a.ml || '?')) + '</div>';
  h += gearStripHtml(a);
  if (BR.down(a) && !a.dead) h += '<div class="card" style="margin-top:8px"><b>' + esc((a.conds || []).map(x => x.n).filter(n => ['Dying', 'Unconscious', 'Asleep', 'Paralyzed', 'Petrified'].includes(n)).join(', ') || 'Down') + '.</b> ' + esc(a.name) + ' can\'t act.</div>';
  const can = (!c.on || (mine && ts.act > 0)) && !BR.down(a);
  if (can) { const near = toks().filter(o => o.id !== a.id && isB(o) && !o.dead && R.has(o, 'Dying') && !R.has(o, 'Stable') && o.side === a.side && R.dist(a, o) <= 5);
    if (near.length) h += '<div class="card" style="margin-top:8px;border-color:var(--foe)"><b>A friend is bleeding.</b><div class="row" style="margin-top:6px">' + near.map(o => '<button class="btn sm pri" data-a="bBindAlly" data-id="' + esc(a.id) + '" data-v="' + esc(o.id) + '">Bind ' + esc(o.name) + '\'s wounds (' + o.hp + ' HP)</button>').join('') + '</div></div>'; }
  const modes = [['normal', 'Normal'], ['behind', 'From behind +2'], ['charge', 'Charge']].concat(a.kind === 'pc' && BR.CLASSES[a.cls].thief ? [['sneak', 'Sneak attack']] : []).concat(a.kind === 'pc' ? [['sub', 'Subdue']] : []);
  h += '<h3>Attack</h3><div class="seg" role="group" style="flex-wrap:wrap">' + modes.map(([k, n]) => '<button data-a="bMode" data-v="' + k + '" aria-pressed="' + ((UI.bmode || 'normal') === k) + '">' + n + '</button>').join('') + '</div>';
  const ws = BR.weapons(a);
  h += '<div class="acts" style="margin-top:8px">' + ws.map((w, i) => { const sub = (w.cnt > 1 ? w.cnt + '× ' : '') + w.dmg + (w.bow ? ' · missile' : w.thrown ? ' · melee or throw' : '') + (w.note ? ' · ' + w.note : ''); return '<button class="btn" data-a="bAtk" data-id="' + esc(a.id) + '" data-i="' + i + '"' + (can ? '' : ' disabled') + '>' + esc(w.n) + '<span class="sub">' + esc(sub) + '</span></button>' + (w.thrown ? '<button class="btn" data-a="bAtk" data-id="' + esc(a.id) + '" data-i="' + i + '" data-v="throw"' + (can ? '' : ' disabled') + '>Throw ' + esc(w.n) + '<span class="sub">' + (w.thrown || []).join('/') + ' ft</span></button>' : ''); }).join('') + (a.kind !== 'pc' && ws.length > 1 || ws.some(w => w.cnt > 1) && a.kind !== 'pc' ? '<button class="btn pri" data-a="bAll" data-id="' + esc(a.id) + '"' + (can ? '' : ' disabled') + '>All attacks<span class="sub">full routine at one target</span></button>' : '') + '</div>';
  h += '<p class="small muted" style="margin:6px 0 0">d20 + attack bonus (+STR in melee, +DEX with missiles) against AC. Natural 20 always hits, natural 1 always misses. After attacking you can\'t move again this round.</p>';
  if (a.kind === 'pc' && a.spells && (a.spells.prep || []).some(p => !p.used)) h += '<h3>Cast a spell</h3><div class="acts">' + a.spells.prep.map((p, pi) => p.used ? '' : '<button class="btn" data-a="bCast" data-id="' + esc(a.id) + '" data-v="' + pi + '"' + (can ? '' : ' disabled') + '>' + esc(p.n) + (p.rev ? ' (rev.)' : '') + '<span class="sub">level ' + p.lv + (BR.FX[p.n] ? ' · automated' : '') + '</span></button>').join('') + '</div>';
  if (a.kind === 'pc' && a.cls === 'cleric') h += '<div class="row" style="margin-top:8px"><button class="btn" data-a="bTurn" data-id="' + esc(a.id) + '"' + (can ? '' : ' disabled') + '>Turn the undead</button></div>';
  h += '<h3>Saves</h3><div class="row" style="flex-wrap:wrap">' + saveList(a).map(o => '<button class="btn sm" data-a="bSave" data-id="' + esc(a.id) + '" data-v="' + o.id + '" title="' + esc(o.tip) + '">' + esc(o.n) + ' ' + o.tgt + '</button>').join('') + (!BR.house.saves3 && a.kind === 'pc' && a.abil && BR.mod(a.abil.con) ? '<button class="btn sm" data-a="bSave" data-id="' + esc(a.id) + '" data-v="0" data-k="poison" title="Poison saves add the Constitution modifier">Poison (CON ' + BR.sg(BR.mod(a.abil.con)) + ')</button>' : '') + '</div>';
  if (a.kind !== 'pc') h += '<div class="row" style="margin-top:6px"><button class="btn sm" data-a="bMoraleOne" data-id="' + esc(a.id) + '">Morale check (2d6 vs ' + (a.ml || 7) + ')</button></div>';
  if (!c.on || mine) h += '<h3>Other actions</h3><div class="acts"><button class="btn" data-a="bRun" data-id="' + esc(a.id) + '"' + (!c.on || ts.act > 0 ? '' : ' disabled') + '>Run<span class="sub">double move, no attack</span></button><button class="btn" data-a="bWithdraw" data-id="' + esc(a.id) + '">Withdraw / flee<span class="sub">see disengaging rules</span></button></div>';
  if (c.on && curId() && canCtl(tok(curId()))) h += '<div class="row" style="margin-top:14px"><button class="btn pri" data-a="endTurn">End ' + esc((tok(curId()) || {}).name || '') + '\'s turn</button></div>';
  return h;
}
A.bMode = d => { UI.bmode = d.v; renderTurn(); };
A.bRun = d => { const t0 = tok(d.id); if (!t0) return; const t = clone(t0); if (inCombat()) { if (!isTurnOf(t)) return toast('Not ' + t.name + '\'s turn.'); if (t.ts.act < 1) return toast('Already attacked this round.'); t.ts.act = 0; t.ts.dash = (t.ts.dash || 0) + 1; t.ts.ran = true; } saveTok(t0, t); addLog({ k: 'sys', head: t.name + ' runs (double move, no attack this round).' }); };
A.bWithdraw = d => { const t = tok(d.id); addLog({ k: 'sys', head: t.name + ' disengages', lines: ['Withdraw: back away up to half movement, and may still attack later this round. Flee: turn and move away more than half movement; every engaged foe gets a parting shot at +2.'] }); };
A.bMoraleOne = d => { const t0 = tok(d.id); if (!t0) return; const t = clone(t0); const m = BR.morale(t); if (!m.ok) R.addC(t, 'Fleeing'); saveTok(t0, t); logRoll(t.name + ' · ' + m.text, [], m.ok ? 'hit' : 'miss', t.id); };
A.bAtk = d => {
  const t = tok(d.id); const w = BR.weapons(t)[+d.i]; if (!w) return;
  const mode = d.v === 'throw' ? 'throw' : w.bow ? 'missile' : 'melee';
  if (mode === 'missile' && w.ammo && t.kind === 'pc') { const am = (t.items || []).find(i => i.kind === 'ammo' && i.n.replace(/^Silver /, '') === w.ammo && (i.qty | 0) > 0); if (!am) return toast('No ' + w.ammo.toLowerCase() + 's left.'); }
  if (w.reload && (t.reloadAt | 0) > (cb().round | 0) && inCombat()) return toast(w.n + ' is still being reloaded.');
  UI.mode = 'attack'; UI.atk = { casterId: t.id, atk: Object.assign({ bf: true, bmode: mode, range: mode === 'melee' ? 5 : 9999 }, w) }; UI.tgt = null; render();
};
A.bAll = d => { const t = tok(d.id); UI.mode = 'attack'; UI.atk = { casterId: t.id, atk: { bf: true, all: true, n: 'All attacks', bmode: 'melee', range: 5 } }; render(); };
function doAttackB(attId, w, tgtId) {
  if (pausedBlock()) return;
  bfSync();
  const A0 = tok(attId), T0 = tok(tgtId); if (!A0 || !T0) return;
  if (A0.id === T0.id) return toast('Pick another target.');
  if (T0.dead) return toast(T0.name + ' is already down.');
  if (BR.down(A0)) return toast(A0.name + ' can\'t act.');
  const d = R.dist(A0, T0), m = UI.bmode || 'normal';
  const mode = w.bmode || 'melee';
  let band = null;
  if (mode === 'melee' && d <= 5 && ST.table.map.segs && R.segHit(ST.table.map, A0.x + (A0.sz || 1) / 2, A0.y + (A0.sz || 1) / 2, T0.x + (T0.sz || 1) / 2, T0.y + (T0.sz || 1) / 2)) return toast('A wall is in the way.');
  if (mode === 'melee' && d > 5) { const up = Math.abs((T0.alt | 0) - (A0.alt | 0)); if (up >= 10 && R.gap(A0, T0) <= 1) return toast(T0.name + ' is ' + up + ' ft ' + ((T0.alt | 0) > (A0.alt | 0) ? 'up, out of reach' : 'below, out of reach') + ' of ' + w.n + '. Use a missile weapon, or fly up.'); return toast(w.n + ' is a melee attack: get adjacent first (' + d + ' ft away).'); }
  if (mode !== 'melee') { band = BR.rangeBand(w, d); if (!band) return toast('That weapon can\'t be thrown or shot.'); }
  if (band && band.dis && !w.farOk) { UI.farQ = { a: attId, t: tgtId, w: clone(w), d, long: (w.bow || w.thrown)[2] }; farPopup(); return; }
  if (m === 'sneak' && mode !== 'melee') return toast('A sneak attack must be made in melee.');
  if (m === 'charge') { if (mode !== 'melee') return toast('A charge is a melee attack.'); if (!w.all && !BR.canCharge(w)) return toast('Only a spear, lance or pole arm (or a natural attack like horns) can be used to charge.'); if (inCombat() && ((A0.ts && A0.ts.mv) | 0) < 10) return toast('A charge needs a run of at least 10 feet toward the target first.'); }
  if (R.has(A0, 'Hesitating')) return toast(A0.name + ' hesitates after its fumble: no attack this turn.');
  if (R.has(A0, 'Dazed')) return toast(A0.name + ' is dazed (Mental 0): they can defend but not act.');
  if (R.has(A0, 'Spent')) return toast(A0.name + ' is spent (Might 0): no attacks until the end of their next turn. They can still move and dodge.');
  const stuck = ['Entangled', 'Webbed', 'Held', 'Asleep', 'Paralyzed'].find(n => R.has(A0, n)); if (stuck) return toast(A0.name + ' can\'t attack while ' + stuck.toLowerCase() + '.');
  undoPrep(A0.name + '\'s attack on ' + T0.name, [A0.id, T0.id]);
  const a = clone(A0); const err = spend(a, 'action'); if (err) { UNDO = null; return toast(err); }
  if (inCombat()) a.ts.mv = 9999;
  if (R.has(a, 'Invisible')) { R.remC(a, 'Invisible'); addLog({ k: 'sys', head: a.name + ' attacks and becomes visible.' }); }
  if (m === 'charge') R.addC(a, 'Charging');
  const engaged = mode !== 'melee' && toks().some(o => !o.dead && o.side !== A0.side && o.id !== A0.id && R.dist(A0, o) <= 5);
  const list = w.all ? BR.weapons(A0).flatMap(x => Array.from({ length: x.cnt || 1 }, () => x)) : [w];
  // ammo / thrown weapon / reload bookkeeping
  if (A0.kind === 'pc' && mode === 'missile' && w.ammo) { const am = a.items.find(i => i.kind === 'ammo' && i.n.replace(/^Silver /, '') === w.ammo && (i.qty | 0) > 0); if (am) { am.qty--; if (am.silver) w = Object.assign({}, w, { silver: true }); if (!am.qty) a.items = a.items.filter(i => i !== am); } }
  if (w.reload && inCombat()) a.reloadAt = (cb().round | 0) + w.reload + 1;
  saveTok(A0, a);
  let tgt = T0; const allLines = [], stories = []; let anyHit = false, totDmg = 0, lastOut = 'miss'; let pushAsk = null;
  list.forEach((wx, k) => {
    if (tgt.dead) return;
    const r = BR.attack(tok(attId), Object.assign({}, wx, w.silver ? { silver: true } : {}), tgt, { mode, band, engaged, behind: m === 'behind', sneak: m === 'sneak', charge: m === 'charge', sub: m === 'sub' });
    tgt = r.tgt; if (r.hit) anyHit = true; totDmg += r.dmg;
    if (CLON && r.att) saveTok(tok(attId), r.att);
    if (CLON && r.push && A0.kind === 'pc' && mode === 'melee') pushAsk = { a: attId, t: T0.id };
    allLines.push((list.length > 1 ? wx.n + ': ' : '') + r.lines.join(' · '));
    stories.push(attackStory(A0, T0, wx, mode, r));
    lastOut = !r.hit ? 'miss' : tgt.dead ? 'kill' : 'hit';
  });
  saveTok(T0, tgt);
  const head = A0.name + ' → ' + T0.name + ' · ' + w.n + ': ' + (anyHit ? (totDmg ? totDmg + ' damage' : 'hit') : 'miss') + (tgt.dead ? ' · ' + T0.name + (T0.kind === 'pc' ? ' falls' : ' is slain') : '');
  logRoll(head, allLines, anyHit ? 'hit' : 'miss', attId, { a: A0.name, w: w.n, ty: '', t: T0.name, o: lastOut, ranged: mode !== 'melee', story: stories.join(' ') }, { a: attId, t: T0.id, k: fxKind(w.all ? (list.find(x => x) || w) : w, mode), hit: anyHit, kill: !!tgt.dead });
  if (tgt.dead && T0.side !== 'party') bfMoraleHint(T0.side);
  UI.pushQ = pushAsk && !tgt.dead && pushSpot(tok(attId), tok(T0.id)) ? pushAsk : null;
  UI.mode = null; UI.atk = null; UI.tgt = null; render();
}
function bfMoraleHint(side) {
  if (!inCombat()) return;
  const all = fighters().filter(t => t.side === side && t.kind !== 'pc' && isB(t)), dead = all.filter(t => t.dead || BR.down(t)).length;
  if (dead === 1 && all.length > 1) addLog({ k: 'sys', head: 'First blood. A morale check may be due (DM tab → Morale check).' });
  else if (all.length > 1 && dead === Math.ceil(all.length / 2)) addLog({ k: 'sys', head: 'Half their number has fallen: check morale (DM tab → Morale check).' });
}

/* ---------- spells ---------- */
function spellRangeFt(s, l) {
  const r = (s.range || '').toLowerCase();
  if (/touch/.test(r)) return 5; if (/^self|^0/.test(r)) return 0;
  const m = /(\d+)'\s*(?:\+\s*(\d+)'\s*\/\s*level)?/.exec(r); if (m) return +m[1] + (m[2] ? +m[2] * l : 0);
  const m2 = /(\d+)'\s*(?:per|\/)\s*level/.exec(r); if (m2) return +m2[1] * l;
  return 9999;
}
const clCaster = t => CLON && t && t.cls === 'classless';
const fxFor = (t, p) => clCaster(t) ? CL.fx(p.n, CL.rank(t, CL.schoolOf(p.n))) : spellFx(p);
A.bCast = d => {
  const t = tok(d.id); if (!t || !t.spells) return; const p = t.spells.prep[+d.v]; if (!p || (p.used && !clCaster(t))) return;
  if (clCaster(t)) { if (R.has(t, 'Dazed')) return toast(t.name + ' is dazed (Mental 0) and can\'t cast.'); const lv = CL.levelOf(p.n); if (((t.cl || {}).mental | 0) < lv) return toast(t.name + ' needs ' + lv + ' Mental to cast ' + p.n + '.');
    if (p.n === 'Bound Companion' || p.n === 'Bound Illusion') { if (inCombat() && !isTurnOf(t) && !isDM()) return toast('Wait for ' + t.name + '\'s turn.'); UI.clPick = { id: t.id, pi: +d.v, n: p.n }; clPickPopup(); return; }
    CL.curLv = 2 * Math.max(1, CL.rank(t, CL.schoolOf(p.n))); }
  try {
  if (BR.down(t)) return toast(t.name + ' can\'t cast right now.');
  const gag = ['Silenced', 'Entangled', 'Webbed', 'Feebleminded'].find(n => R.has(t, n)); if (gag) return toast(t.name + ' can\'t cast while ' + gag.toLowerCase() + '.');
  if (inCombat() && !isTurnOf(t) && !isDM()) return toast('Wait for ' + t.name + '\'s turn.');
  if (inCombat() && isTurnOf(t) && t.ts.act < 1) return toast('Already acted this round.');
  const s = BR.spell(p.n) || { range: 'self' }, fx = fxFor(t, p), l = BR.lvl(t);
  if (!fx || fx.t === 'self' || fx.t === 'auto') return castB(t.id, +d.v, fx && fx.t === 'self' ? [t.id] : []);
  const range = fx.touch || fx.touchAtk ? 5 : spellRangeFt(s, l);
  const max = fx.missiles ? (fx.mmN || BR.missiles(l)) : fx.maxLvl ? l : fx.max || 1;
  UI.mode = 'target'; UI.tgt = { casterId: t.id, act: { n: p.n, kind: 'bspell', pi: +d.v, range: Math.max(5, range) }, need: 'tokens', picked: [], remaining: 1, max, opts: {}, paid: false };
  render(); toast('Pick ' + (fx.missiles ? 'up to ' + max + ' targets (one per missile)' : fx.dead ? 'a body' + (max > 1 ? ' (or several)' : '') : max > 1 ? 'targets (up to ' + max + ')' : 'a target') + ', then confirm.');
  } finally { CL.curLv = 0; }
};
const spellFx = p => { const f = BR.FX[p.n]; if (!f) return null; return p.rev ? (f.rev || null) : f; };
function castB(cid, pi, ids) {
  if (pausedBlock()) return;
  bfSync();
  if (clCaster(tok(cid))) return castCL(cid, pi, ids);
  const c0 = tok(cid); if (!c0) return; const c = clone(c0); const p = c.spells.prep[pi]; if (!p || p.used) return; undoPrep(c0.name + '\'s ' + p.n, [cid].concat(ids || []).concat(toks().filter(o => R.dist(o, c0) <= 120).map(o => o.id)));
  if (inCombat() && isTurnOf(c)) { const err = spend(c, 'action'); if (err) return toast(err); c.ts.mv = 9999; }
  p.used = true; if (R.has(c, 'Invisible')) { R.remC(c, 'Invisible'); } saveTok(c0, c);
  const s = BR.spell(p.n), fx = spellFx(p), l = BR.lvl(c), name = p.n + (p.rev ? ' (reversed)' : '');
  const lines = []; let outc = 'hit';
  const minutes = fx ? (fx.durMin || (fx.durDice ? BR.durMin(fx.durDice, l) : fx.dur ? BR.durMin(s.dur, l) : null)) : BR.durMin(s.dur, l);
  const snap = spellSnap(ids);
  if (fx) outc = bfSpellFX(c, p, s, fx, ids, lines, minutes) || 'hit';
  else if (minutes) { const cc = clone(tok(cid)); R.addC(cc, timed(name, minutes, c, p.n)); saveTok(tok(cid), cc); lines.push('Timer: ' + fmtDur(minutes) + '.'); }
  lines.push('Range ' + s.range + ' · Duration ' + s.dur);
  lines.push(bookSv((p.rev ? '(Reversed) ' : '') + s.text.slice(0, 420) + (s.text.length > 420 ? '…' : '')));
  logRoll(c.name + ' casts ' + name, lines, outc, cid, { story: spellStory(c, name, ids, snap) });
  UI.mode = null; UI.tgt = null; render();
}
/* ---- house rules: casting with a roll and Mental ---- */
function castCL(cid, pi, ids, pick) {
  const c0 = tok(cid); if (!c0) return; const c = clone(c0); CL.fix(c); const p = c.spells.prep[pi]; if (!p) return;
  const lv = pick && pick.lv ? pick.lv : CL.levelOf(p.n); if ((c.cl.mental | 0) < lv) return toast(c.name + ' needs ' + lv + ' Mental.');
  undoPrep(c0.name + '\'s ' + p.n, [cid].concat(ids || []).concat(toks().filter(o => R.dist(o, c0) <= 120).map(o => o.id)));
  if (inCombat() && isTurnOf(c)) { const err = spend(c, 'action'); if (err) { UNDO = null; return toast(err); } c.ts.mv = 9999; }
  if (R.has(c, 'Invisible')) R.remC(c, 'Invisible');
  const roll = CL.castRoll(c, p.n, lv, !inCombat()), lines = ['Casting: ' + roll.text];
  let cost = roll.ok ? lv : Math.floor(lv / 2); if (roll.miscast) { const f = Math.floor(Math.random() * 6); lines.push('Miscast! d6 ' + (f + 1) + ': ' + CL.MISCAST[f] + '.'); if (f === 5) cost *= 2; if (f === 0) BR.damage(c, R.die(4), lines); if (f === 2) R.addC(c, { n: 'Dazed', v: 2 }); }
  c.cl.mental = Math.max(0, (c.cl.mental | 0) - cost); lines.push(cost ? '−' + cost + ' Mental (' + c.cl.mental + ' left)' + (roll.ok ? '' : ', half the cost for a fizzle') : 'A fizzle this small costs no Mental'); if (!c.cl.mental) CL.drop(c, 'mental', lines);
  if (roll.ok && !roll.easy) { c.cl.mk = c.cl.mk || {}; c.cl.mk[roll.k] = true; }
  saveTok(c0, c);
  if (!roll.ok) { logRoll(c.name + ' tries to cast ' + p.n + ': it fizzles', lines, 'miss', cid, { story: spellStory(c, p.n, [], {}, true) }); UI.mode = null; UI.tgt = null; render(); return; }
  const rank = Math.max(1, roll.rank), s = BR.spell(p.n) || { range: 'self', dur: '', text: CL.NEW_TEXT[p.n] || '' }, fx = CL.fx(p.n, rank);
  CL.curLv = 2 * rank; CL.castDN = roll.total; let outc = 'hit'; const snap = spellSnap(ids);
  try {
    const l = BR.lvl(c), rs = roundSec() / 60;
    if (fx && fx.bound === 'weapon') {
      const mins = 2 * rank * rs, cc = clone(tok(cid)); cc.items = (cc.items || []).filter(i => !i.bound);
      cc.items.push(BR.newItem({ kind: 'weapon', n: 'Bound Weapon', base: 'Longsword', dmg: '1d8', bound: true, exp: absNow() + mins })); R.addC(cc, timed('Bound Weapon', mins, c, p.n)); saveTok(tok(cid), cc);
      lines.push('A glowing weapon forms in ' + c.name + '\'s hand for ' + 2 * rank + ' rounds: base damage 4, attacks with Conjuration ' + rank + ', never takes wear.');
    } else if (fx && fx.bound === 'companion') {
      const mi = BD.monsters.findIndex(m => m.n === pick.what); if (mi < 0) { lines.push('No such creature.'); }
      else { const [x, y] = freeSpot([c.x, c.y], 1) || [c.x, c.y], mins = inCombat() ? 5 * rank * rs : 10 * rank;
        toks().filter(o => o.summoned && o.by === cid && o.bound).forEach(o => write('tokens/' + o.id, 'delete'));
        const t = CL.monster(BR.monster(mi)); Object.assign(t, { x, y, side: c.side, owner: c.owner || '', summoned: true, bound: true, by: c.id, summonExp: absNow() + mins, name: 'Bound ' + (n0 => { const q = n0.replace(/\s*\(.*\)/, '').split(', '); return q[1] && q[1] !== 'Normal' ? q[1] + ' ' + q[0] : q[0]; })(t.name) }); t.id = R.uid(); putTok(t);
        if (inCombat()) addToInit(t.id);
        lines.push(t.name + ' answers the call (Mettle ' + t.maxHp + ') for ' + (inCombat() ? 5 * rank + ' rounds' : fmtDur(mins)) + '. It acts on ' + c.name + '\'s orders and fades when its Mettle reaches 0.'); }
    } else if (fx && fx.bound === 'illusion') {
      const [x, y] = freeSpot([c.x, c.y], 1) || [c.x, c.y], mins = 10 * rank, desc = pick.what || 'Illusion';
      const t = { kind: 'monster', sys: 'bf', name: 'Illusion: ' + desc, side: c.side, owner: c.owner || '', x, y, sz: pick.lv >= 3 ? 2 : 1, hp: 1, maxHp: 1, ac: 10, ab: 0, hd: 0, ml: 12, speed: 120, attacks: [], illusion: true, summoned: true, by: c.id, summonExp: absNow() + mins, conds: [], dead: false, ts: R.freshTs(), abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, color: '#9b7fd1', glyph: '✨', notes: ['An illusion: no smell, no touch. Anyone who touches it, attacks it or has real reason to doubt it rolls Perception against ' + roll.total + '.'] };
      t.id = R.uid(); putTok(t);
      lines.push('An illusion (' + desc + ') appears beside ' + c.name + '. Drag it anywhere within ' + 100 * rank + ' ft. It lasts while ' + c.name + ' concentrates, up to ' + fmtDur(mins) + '. Doubters roll Perception against ' + roll.total + '.');
    } else {
      const minutes = fx ? (fx.durMin || (fx.durDice ? BR.durMin(fx.durDice, l) : fx.dur ? BR.durMin(s.dur, l) : null)) : BR.durMin(s.dur, l);
      if (fx) outc = bfSpellFX(tok(cid), p, s, fx, ids || [], lines, minutes) || 'hit';
      else if (minutes) { const cc = clone(tok(cid)); R.addC(cc, timed(p.n, minutes, c, p.n)); saveTok(tok(cid), cc); lines.push('Timer: ' + fmtDur(minutes) + '.'); }
      if (s.range) lines.push('Range ' + s.range + (s.dur ? ' · Duration ' + s.dur : '') + ' · counts as caster level ' + l + ' (2 × rank)');
      if (CL.NOTE[p.n]) lines.push('Trails & Tales: ' + CL.NOTE[p.n]); else if (s.text) lines.push(bookSv(s.text.slice(0, 380) + (s.text.length > 380 ? '…' : '')));
    }
  } finally { CL.curLv = 0; CL.castDN = 0; }
  logRoll(c.name + ' casts ' + p.n + (pick && pick.lv ? ' (level ' + pick.lv + ')' : ''), lines, outc, cid, { story: spellStory(c, p.n, ids, snap) });
  UI.mode = null; UI.tgt = null; render();
}
function clPickPopup() {
  let el = document.getElementById('clPickPop'); const q = UI.clPick, t = q && tok(q.id);
  if (!q || !t) { if (el) el.remove(); UI.clPick = null; return; }
  if (el && el.dataset.k === q.id + q.n) return; if (el) el.remove();
  const rank = CL.rank(t, CL.schoolOf(q.n)), mental = (t.cl || {}).mental | 0; let opts = [];
  const known = ((t.cl || {}).comp || []), first = !known.length, nice = n => { const q2 = n.replace(/\s*\(.*\)/, '').split(', '); return q2[1] && q2[1] !== 'Normal' ? q2[1] + ' ' + q2[0] : q2[0]; };
  if (q.n === 'Bound Companion') CL.COMPANIONS.forEach(([lv, L]) => L.forEach(n => { if (first || known.includes(n)) opts.push({ lv, what: n, label: nice(n) + ' · ' + lv + ' HD' }); }));
  const teach = q.n === 'Bound Companion' && isDM() && !first ? CL.COMPANIONS.flatMap(([lv, L]) => L.filter(n => !known.includes(n)).map(n => ({ lv, what: n, label: nice(n) + ' · ' + lv + ' HD' }))) : [];
  if (q.n !== 'Bound Companion') opts = CL.ILLUSIONS.map(([lv, n, d]) => ({ lv, what: n, label: n + ' · level ' + lv, tip: d }));
  el = document.createElement('div'); el.id = 'clPickPop'; el.dataset.k = q.id + q.n; el.className = 'reactpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', q.n); el.style.maxWidth = '420px';
  el.innerHTML = '<div class="rp-h">' + esc(q.n) + '</div><p class="small" style="margin:6px 0">' + (q.n === 'Bound Companion' ? (first ? '<b>Choose your first creature: once called, it\'s yours to call again.</b> ' : '') + 'Pick a creature. Its Hit Dice are the spell level (target 10 + 2 × level, costs that much Mental), and it can\'t have more Hit Dice than your Conjuration rank (' + rank + ').' : 'Pick how big. The level sets the target (10 + 2 × level) and the Mental it costs.') + ' Mental: ' + mental + '.</p>' +
    (q.n === 'Bound Illusion' ? '<label class="f small">What it looks like<input id="clIllName" placeholder="e.g. Me, outside the gate" maxlength="40"></label>' : '') +
    '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">' + opts.map((o, i) => { const ok = mental >= o.lv && (q.n !== 'Bound Companion' || o.lv <= Math.max(rank, isDM() ? 6 : 0)); return '<button class="btn sm" data-a="clPick" data-v="' + i + '"' + (ok ? '' : ' disabled') + (o.tip ? ' title="' + esc(o.tip) + '"' : '') + '>' + esc(o.label) + '</button>'; }).join('') + '</div>' +
    (teach.length ? '<p class="small muted" style="margin:8px 0 4px">DM: teach ' + esc(t.name) + ' a new creature (after studying one, or seeing one up close)</p><div class="row" style="flex-wrap:wrap;gap:4px">' + teach.map((o, i) => '<button class="btn sm" data-a="clTeach" data-v="' + i + '">+ ' + esc(o.label) + '</button>').join('') + '</div>' : '') +
    '<div class="row" style="margin-top:8px"><button class="btn" data-a="clPickNo">Cancel</button></div>';
  el._teach = teach; el._opts = opts; document.body.appendChild(el); }
A.clTeach = d => { const q = UI.clPick, el = document.getElementById('clPickPop'); if (!q || !el) return; const o = el._teach[+d.v], t0 = tok(q.id); if (!o || !t0) return; const t = clone(t0); t.cl.comp = (t.cl.comp || []).concat([o.what]); saveTok(t0, t);
  addLog({ k: 'sys', head: t.name + ' learns to call a ' + o.label.split(' · ')[0].toLowerCase() + ' with Bound Companion.' }); el.remove(); clPickPopup(); };
A.clPickNo = () => { UI.clPick = null; clPickPopup(); };
A.clPick = d => { const q = UI.clPick, el = document.getElementById('clPickPop'); if (!q || !el) return; const o = el._opts[+d.v]; if (!o) return;
  const nm = q.n === 'Bound Illusion' ? ((document.getElementById('clIllName') || {}).value || '').trim() : ''; UI.clPick = null; clPickPopup();
  if (q.n === 'Bound Companion') { const t0 = tok(q.id), t = clone(t0); t.cl.comp = t.cl.comp || []; if (!t.cl.comp.includes(o.what)) { t.cl.comp.push(o.what); saveTok(t0, t); } }
  castCL(q.id, q.pi, [], { lv: o.lv, what: q.n === 'Bound Illusion' ? (nm || o.what) : o.what }); };
// a condition that runs out on the game clock
function timed(n, minutes, caster, spell, extra) { return Object.assign({ n, src: spell || n, by: caster ? caster.name : '', lv: caster ? BR.lvl(caster) : 1 }, minutes ? { exp: absNow() + minutes } : {}, extra || {}); }
const bfHD = t => t.kind === 'pc' ? BR.lvl(t) : Math.max(0.5, +t.hd || 1);
const isHumanoid = t => t.kind === 'pc' || /\b(human|humanoid|orc|goblin|kobold|gnoll|hobgoblin|bugbear|lizard ?man|elf|dwarf|halfling|bandit|brigand|ogre|troll|giant|merm|sprite|pixie|ghoul)\b/i.test((t.mk || '') + ' ' + t.name + ' ' + ((BD.monsters[t.mi] || {}).desc || '').slice(0, 200));
const isAnimal = t => t.kind !== 'pc' && /\b(animal|beast|wolf|bear|boar|cat|lion|tiger|ape|bat|rat|snake|spider|lizard|horse|hawk|eagle|dog|weasel|ferret|crab|shark|leech|ant|beetle|centipede)\b/i.test((t.mk || '') + ' ' + t.name);
function bfSpellFX(c, p, s, fx, ids, lines, minutes) {
  const l = BR.lvl(c), spell = p.n, cid = c.id; let outc = 'hit';
  const tg = ids.map(id => tok(id)).filter(t => t && (!t.dead || fx.dead));
  const upd = (t0, fn) => { const cur = tok(t0.id); if (!cur) return; const t = clone(cur); fn(t); saveTok(cur, t); return t; };
  const near = (o, ft, pred) => toks().filter(t => !t.dead && R.dist(o, t) <= ft && (!pred || pred(t)));
  const touchHit = t0 => { const w = { n: 'touch', dmg: '0', natural: true }; const r = BR.attack(tok(cid), w, t0, { mode: 'melee' }); lines.push('Touch attack: ' + r.lines[0]); return r.hit; };
  const tm = (n, extra) => timed(n, minutes, c, spell, extra);
  // healing and its reverse
  if (fx.heal || fx.healAll) tg.forEach(t0 => upd(t0, t => { let amt; if (fx.healAll) amt = Math.max(0, R.maxHpNow(t) - R.die(4) - t.hp); else { const r = BR.roll(fx.heal); amt = r.total + (fx.perLvl ? l : 0); } if (t.undead) { BR.damage(t, amt, lines); lines.push(t.name + ' is undead and takes ' + amt + ' damage instead!'); } else { const g = BR.heal(t, amt); lines.push(t.name + ' heals ' + g + ' HP (now ' + t.hp + '/' + t.maxHp + ')'); } (fx.cure || []).forEach(n => R.remC(t, n)); }));
  else if (fx.touchAtk && (fx.dmg || fx.cond || fx.kill || fx.slay || fx.harm)) tg.slice(0, 1).forEach(t0 => {
    if (!touchHit(t0)) { lines.push('The touch misses; the spell is wasted.'); outc = 'miss'; return; }
    upd(t0, t => {
      if (fx.dmg) { const amt = BR.roll(fx.dmg).total + (fx.perLvl ? l : 0); if (t.undead) { BR.heal(t, amt); lines.push(t.name + ' is undead and is healed ' + amt + ' instead.'); } else { lines.push(t.name + ' takes ' + amt + ' damage'); BR.damage(t, amt, lines); } }
      if (fx.cond) { R.addC(t, timed(fx.cond, fx.durDice ? BR.durMin(fx.durDice, l) : null, c, spell)); lines.push(t.name + ' is ' + fx.cond.toLowerCase() + (fx.cond === 'Diseased' ? ' (−2 to attacks, AC and saves; no natural healing)' : '') + '.'); }
      if (fx.kill) { const sv = BR.save(t, fx.save || 0, 0, fx.saveKind || ''); lines.push(t.name + ' · ' + sv.text); if (!sv.ok) { t.hp = 0; t.dead = true; lines.push(t.name + ' dies.'); } }
      if (fx.harm) { const left = R.die(4); if (t.undead) { BR.heal(t, R.maxHpNow(t)); lines.push(t.name + ' is undead and is fully healed instead.'); } else if (t.hp > left) { const amt = t.hp - left; lines.push(t.name + ' is left with ' + left + ' HP (' + amt + ' damage)'); BR.damage(t, amt, lines); } else lines.push(t.name + ' already has ' + t.hp + ' HP or fewer; harm does nothing more.'); }
      if (fx.slay) { const sv = BR.save(t, 4); lines.push(t.name + ' · ' + sv.text); if (!sv.ok) { t.hp = 0; t.dead = true; lines.push(t.name + ' is slain outright.'); } else { const d = BR.roll('2d6').total; BR.damage(t, d, lines); lines.push(t.name + ' takes ' + d + ' damage instead.'); } }
    });
  });
  else if (fx.missiles) { const n = fx.mmN || BR.missiles(l); for (let i = 0; i < n; i++) { const t0 = tok(ids[i % ids.length]); if (!t0 || t0.dead) continue; const t = clone(t0); if (R.has(t, 'Magic Shield')) { lines.push('Missile ' + (i + 1) + ' → ' + t.name + ': blocked by shield'); continue; } if (mirrorEat(t, lines)) { saveTok(t0, t); continue; } const r = BR.roll(fx.mmDmg ? String(fx.mmDmg) : '1d6+1'); lines.push('Missile ' + (i + 1) + ' → ' + t.name + ': ' + r.total); BR.damage(t, r.total, lines); saveTok(t0, t); } }
  else if (fx.area) { const r = BR.roll(fx.area === 'lvl' ? Math.min(l, 20) + 'd6' : fx.area); lines.push('Damage roll ' + r.text + ' = ' + r.total); tg.forEach(t0 => upd(t0, t => { const sv = BR.save(t, fx.save); const amt = sv.ok && fx.half ? Math.floor(r.total / 2) : r.total; lines.push(t.name + ' · ' + sv.text + ' · takes ' + amt); BR.damage(t, amt, lines); })); }
  else if (fx.sleep) { let pool = BR.roll('2d8').total; const single = tg.length === 1; lines.push('Sleep affects ' + (single ? 'one creature of up to 4 HD' : pool + ' HD of creatures of 3 HD or less') + '.'); tg.slice().sort((a, b) => bfHD(a) - bfHD(b)).forEach(t0 => upd(t0, t => { const hd = bfHD(t); if (t.undead || hd > 4 || (hd > 3 && !single)) { lines.push(t.name + ' is unaffected (' + (t.undead ? 'undead' : hd + ' HD') + ')'); return; } if (!single) { if (hd > pool) { lines.push(t.name + ': not enough power left'); return; } pool -= hd; } R.addC(t, tm('Asleep')); lines.push(t.name + ' falls asleep'); })); }
  else if (fx.bless) { const rev = p.rev, v = l >= 7 ? 2 : 1; const who = near(c, 50, t => rev ? R.hostile(c, t) : (t.side === c.side)); who.forEach(t0 => upd(t0, t => R.addC(t, tm(rev ? 'Bane' : 'Blessed', { v })))); lines.push((rev ? 'Bane on ' : 'Blessed: ') + (who.map(t => t.name).join(', ') || 'nobody in range') + ' (' + (rev ? '−' : '+') + v + ' to attacks' + (rev ? ', −1 morale' : ', +1 morale') + ')'); }
  else if (fx.buff) { let who = tg.length ? tg : [c]; if (fx.radius) who = who.concat(near(who[0], fx.radius, t => t.side === who[0].side && !who.includes(t))); who.forEach(t0 => upd(t0, t => R.addC(t, tm(fx.buff)))); lines.push(fx.buff + ': ' + who.map(t => t.name).join(', ') + (minutes ? ' for ' + fmtDur(minutes) : '') + '.'); if (fx.buff === 'Invisible') lines.push('It ends if they attack or cast a spell.'); }
  else if (fx.mirror) { const n = Math.min(8, R.die(4) + Math.floor(l / 3)); upd(c, t => R.addC(t, tm('Mirror Image', { v: n }))); lines.push(n + ' figments swirl around ' + c.name + '. Each attack aimed at them destroys one instead.'); }
  else if (fx.clear) { tg.forEach(t0 => upd(t0, t => { const had = fx.clear.filter(n => R.has(t, n)); fx.clear.forEach(n => R.remC(t, n)); lines.push(t.name + (had.length ? ': no longer ' + had.join(', ').toLowerCase() : ': nothing to cure') + '.'); })); }
  else if (fx.cond || fx.kill) tg.forEach(t0 => upd(t0, t => {
    if (fx.humanoid && !isHumanoid(t)) { lines.push(t.name + ' is not a humanoid: unaffected.'); return; }
    if (fx.hdImmune && bfHD(t) >= fx.hdImmune) { lines.push(t.name + ' is too powerful to be affected (' + bfHD(t) + ' HD).'); return; }
    if ((fx.cond === 'Charmed' || fx.cond === 'Held') && t.undead) { lines.push(t.name + ' is undead: unaffected.'); return; }
    if (fx.willing && t.side === c.side) { R.addC(t, tm(fx.cond)); lines.push(t.name + ' is ' + fx.cond.toLowerCase() + '.'); return; }
    const adj = (spell === 'Hold Person' && tg.length === 1 ? -2 : 0) - (fx.casterPenalty && (t.spells || BR.CLASSES[t.cls] && BR.CLASSES[t.cls].caster) ? fx.casterPenalty : 0);
    const kind = /^Charm|Confusion|Feeblemind/.test(spell) ? 'charm' : '';
    if (kind === 'charm' && R.has(t, 'Protected')) { lines.push(t.name + ' is protected from evil: the charm fails.'); return; }
    const sv = BR.save(t, fx.save, adj, kind);
    if (sv.ok) { lines.push(t.name + ' · ' + sv.text + ' · resists'); return; }
    lines.push(t.name + ' · ' + sv.text);
    if (fx.kill) { t.hp = 0; t.dead = true; lines.push(t.name + ' is destroyed.'); return; }
    R.addC(t, tm(fx.cond, fx.cond === 'Charmed' ? { charmer: c.id } : {})); lines.push(t.name + ' is ' + fx.cond.toLowerCase() + (minutes ? ' for ' + fmtDur(minutes) : '') + '.');
  }));
  else if (fx.charmAnimal) { let pool = l; tg.forEach(t0 => upd(t0, t => { if (!isAnimal(t)) { lines.push(t.name + ' is not an animal: unaffected.'); return; } const hd = bfHD(t); if (hd > pool) { lines.push(t.name + ': not enough power left (' + pool + ' HD)'); return; } pool -= hd; R.addC(t, tm('Charmed', { charmer: c.id })); lines.push(t.name + ' is charmed.'); })); }
  else if (fx.restore) tg.forEach(t0 => upd(t0, t => { const n = Math.min(t.negLv | 0, l >= 16 ? 2 : 1); if (!n) { lines.push(t.name + ' has no negative levels to restore.'); return; } const lost = t.negHp | 0, back = Math.round(lost / (t.negLv | 0) * n); t.negLv -= n; t.negHp = Math.max(0, lost - back); t.maxHp += back; lines.push(t.name + ' regains ' + n + ' level' + (n > 1 ? 's' : '') + ' and ' + back + ' maximum HP.'); }));
  else if (fx.raise) tg.forEach(t0 => upd(t0, t => {
    if (!t.dead) { lines.push(t.name + ' isn\'t dead.'); return; } if (t.undead) { lines.push('The undead can\'t be raised.'); return; }
    t.dead = false; t.conds = []; t.knocked = false;
    if (t.kind === 'pc' && isB(t)) { if (BR.lvl(t) > 1) { const last = (t.hpRolls || []).pop() || 0; t.level = BR.lvl(t) - 1; t.maxHp = Math.max(1, t.maxHp - last); t.xp = BR.xpFor(t.cls, t.level); lines.push(t.name + ' loses a level (now level ' + t.level + ').'); } else { t.nm = true; t.xp = 0; lines.push(t.name + ' is reduced to Normal Man status (1,000 XP to return to 1st level).'); } t.hp = Math.max(1, BR.lvl(t)); if (t.spells) t.spells.prep = (t.spells.prep || []).map(x => Object.assign(x, { used: true })); }
    else { t.hd = Math.max(0.5, (+t.hd || 1) - 1); t.hp = Math.max(1, Math.floor(t.hd)); }
    lines.push(t.name + ' returns to life with ' + t.hp + ' HP, and needs two weeks of bed rest to recover fully.');
  }));
  else if (fx.dispel) tg.forEach(t0 => upd(t0, t => { const gone = [], stay = []; (t.conds || []).forEach(cd => { if (!cd.src || cd.n === 'Cursed' || !BR.spell(cd.src)) return; const over = Math.max(0, (cd.lv || 1) - l); if (R.die(100) > over * 5) gone.push(cd.n); else stay.push(cd.n); }); t.conds = (t.conds || []).filter(cd => !gone.includes(cd.n)); if (t.summoned) { t.dead = true; t.hp = 0; gone.push('summoned'); } lines.push(t.name + ': ' + (gone.length ? 'dispelled ' + gone.join(', ') : 'no magic to dispel') + (stay.length ? '; resisted: ' + stay.join(', ') : '') + '.'); }));
  else if (fx.deathSpell) { let pool = BR.roll('3d12').total; lines.push('Death spell: ' + pool + ' HD of effect.'); tg.slice().sort((a, b) => bfHD(a) - bfHD(b)).forEach(t0 => upd(t0, t => { const hd = bfHD(t); if (t.undead || hd >= 8) { lines.push(t.name + ' is immune.'); return; } if (hd > pool) { lines.push(t.name + ': the spell is spent.'); return; } pool -= hd; const sv = BR.save(t, 0); lines.push(t.name + ' · ' + sv.text); if (!sv.ok) { t.hp = 0; t.dead = true; lines.push(t.name + ' dies.'); } })); }
  else if (fx.cloudkill) { tg.forEach(t0 => upd(t0, t => { if (t.undead) { lines.push(t.name + ' is not alive: unaffected.'); return; } const hd = bfHD(t); if (hd <= 3) { t.hp = 0; t.dead = true; lines.push(t.name + ' (' + hd + ' HD) is killed by the gas.'); return; } const sv = BR.save(t, 0, 0, 'poison'); lines.push(t.name + ' · ' + sv.text); if (!sv.ok) { t.hp = 0; t.dead = true; lines.push(t.name + ' dies.'); } })); lines.push('The cloud lingers for ' + fmtDur(minutes || 1) + ', drifting 10\' a round.'); }
  else if (fx.web) { tg.forEach(t0 => upd(t0, t => { const sv = BR.save(t, 0, 0, 'dodge'); lines.push(t.name + ' · ' + sv.text); R.addC(t, tm(sv.ok ? 'Webbed' : 'Entangled')); lines.push(t.name + (sv.ok ? ' pushes through at half speed, but can\'t attack or cast.' : ' is stuck fast.')); })); }
  else if (fx.light || fx.dark) {
    const t0 = tg[0], word = fx.dark ? (fx.cont ? 'continual darkness' : 'darkness') : (fx.cont ? 'continual light' : 'light');
    if (t0 && R.hostile(c, t0)) { upd(t0, t => { const sv = BR.save(t, 0, 0, 'dodge'); lines.push(t.name + ' · ' + sv.text); if (sv.ok) { lines.push('The ' + word + ' misses ' + t.name + '\'s eyes.'); return; } R.addC(t, tm('Blinded')); lines.push(t.name + ' is blinded' + (minutes && !fx.cont ? ' for ' + fmtDur(minutes) : '') + '.'); }); }
    else if (!fx.dark) { write('table/main', 'update', { clock: { light: { n: fx.cont ? 'Continual Light' : 'Light spell', left: Math.round(minutes || 60) } } }); lines.push((fx.cont ? 'Daylight' : 'Torchlight') + ' fills a 30\' radius around ' + ((t0 || c).name) + (fx.cont ? '' : ' for ' + fmtDur(minutes)) + '.'); }
    else lines.push('An area of magical darkness forms: it blocks Darkvision and snuffs out ordinary light within 30\'.');
  }
  else if (fx.findTraps) { upd(c, t => R.addC(t, tm('Find Traps'))); const n = revealTraps(c, 30); lines.push('Traps within 30\' glow faintly' + (n ? ': ' + n + ' found.' : '.') + ' The glow appears as ' + c.name + ' moves, for ' + fmtDur(minutes) + '.'); }
  else if (fx.detectMagic) { upd(c, t => R.addC(t, tm('Detect Magic'))); const found = []; props().forEach(pr => { if (R.dist(c, pr) > 60) return; const m = ((pr.loot || {}).items || []).filter(i => (i.data || {}).magic); if (m.length) found.push('the ' + pr.n.toLowerCase() + ' (' + m.length + ' magic item' + (m.length > 1 ? 's' : '') + ')'); }); toks().forEach(t => { if (t.dead === undefined || R.dist(c, t) > 60) return; const m = (t.items || []).filter(i => i.magic || (i.plus | 0)); const sp = (t.conds || []).filter(cd => cd.src && BR.spell(cd.src)); if (m.length || sp.length) found.push(t.name + (m.length ? ' (' + m.map(i => i.n).join(', ') + ')' : '') + (sp.length ? ' (under ' + sp.map(cd => cd.src).join(', ') + ')' : '')); }); lines.push('Within 60\', glowing: ' + (found.length ? found.join('; ') : 'nothing') + '.'); }
  else if (fx.summon || fx.animate) bfSummon(c, fx, p, ids, lines, minutes);
  return outc;
}
// figments from mirror image soak up attacks aimed at the caster
function mirrorEat(t, lines) { const mi = (t.conds || []).find(cd => cd.n === 'Mirror Image'); if (!mi || !(mi.v > 0)) return false; mi.v--; lines.push('It strikes a figment of ' + t.name + ' instead (' + mi.v + ' left).'); if (!mi.v) R.remC(t, 'Mirror Image'); return true; }
function revealTraps(c, ft) { let n = 0; props().forEach(pr => { if (isTrapProp(pr) && pr.hidden && R.dist(c, pr) <= ft) { write('tokens/' + pr.id, 'update', { hidden: false }); n++; } }); return n; }
function bfSummon(c, fx, p, ids, lines, minutes) {
  const l = BR.lvl(c), place = (mi, extra) => { const [x, y] = freeSpot([c.x, c.y], 1) || [c.x, c.y]; const t = BR.monster(mi); Object.assign(t, { x, y, side: c.side, owner: c.owner || '', summoned: true, by: c.id }, minutes ? { summonExp: absNow() + minutes } : {}, extra || {}); t.id = R.uid(); putTok(t); return t; };
  const find = n => BD.monsters.findIndex(m => m.n === n);
  if (fx.animate) {
    let pool = 2 * l; ids.map(id => tok(id)).filter(t => t && t.dead).forEach(body => { const hd = body.kind === 'pc' || isHumanoid(body) ? 1 : Math.max(1, Math.floor(+body.hd || 1)); const zombie = body.kind === 'pc' || isHumanoid(body); const cost = zombie ? hd + 1 : hd; if (cost > pool) { lines.push(body.name + ': not enough power left (' + pool + ' HD).'); return; } pool -= cost; const mi = find(zombie ? 'Zombie' : 'Skeleton'); const u = place(mi, { name: (zombie ? 'Zombie ' : 'Skeleton ') + body.name, x: body.x, y: body.y }); write('tokens/' + body.id, 'delete'); lines.push(body.name + ' rises as a ' + (zombie ? 'zombie' : 'skeleton') + ' under ' + c.name + '\'s command.'); });
    if (!ids.length) lines.push('Choose bodies to animate.');
    return;
  }
  if (fx.summon === 'hammer') { const plus = Math.min(5, Math.floor(l / 3)); const t = { kind: 'monster', sys: 'bf', name: 'Spiritual Hammer', side: c.side, owner: c.owner || '', x: 0, y: 0, hp: 999, maxHp: 999, ac: 30, ab: BR.ab(c), hd: l, ml: 12, speed: 0, attacks: [{ n: 'hammer', dmg: '1d6' + (plus ? '+' + plus : ''), cnt: 1 }], magicOnly: true, summoned: true, by: c.id, summonExp: absNow() + (minutes || 1), conds: [], dead: false, ts: R.freshTs(), glyph: 'SH', color: '#9fd3ff', abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, notes: ['A floating hammer of force. It strikes any foe within 30\' of the cleric once per round (move it next to the foe, then attack). Magical; immune to normal attacks.'] }; const [x, y] = freeSpot([c.x, c.y], 1) || [c.x, c.y]; t.x = x; t.y = y; t.id = R.uid(); putTok(t); lines.push('A spiritual hammer appears beside ' + c.name + ' (1d6' + (plus ? '+' + plus : '') + ', magical).'); return; }
  if (fx.summon === 'snakes') { let hd = 0; for (let i = 0; i < Math.max(1, Math.floor(l / 4)); i++) hd += R.die(4); const mi = find('Snake, Normal'); for (let i = 0; i < hd; i++) place(mi); lines.push(hd + ' snakes writhe from the sticks, obeying ' + c.name + '.'); return; }
  if (fx.summon === 'swarms') { const n = Math.min(6, Math.max(1, Math.floor(l / 3))); const mi = find('Insect Swarm'); for (let i = 0; i < n; i++) place(mi, { side: 'neutral' }); lines.push(n + ' swarm' + (n > 1 ? 's' : '') + ' of locusts descend.'); return; }
  if (fx.summon === 'elemental') { const kinds = ['Air', 'Earth', 'Fire', 'Water']; const k = kinds[R.die(4) - 1]; const mi = find('Elemental, ' + k + ' (Spell)'); place(mi); lines.push('A ' + k.toLowerCase() + ' elemental (16 HD) answers the call. It serves while ' + c.name + ' concentrates; if concentration breaks, it turns on its summoner.'); return; }
  if (fx.summon === 'stalker') { place(find('Invisible Stalker'), { hidden: false }); lines.push('An invisible stalker comes to do ' + c.name + '\'s bidding until its task is done.'); return; }
}
// run out timed effects and summons as game time passes (DM's device)
function expireTimed() {
  if (!ST.owner || !ST.table) return; const now = absNow(); const gone = [];
  allToks().concat(props()).forEach(t0 => {
    if (t0.summonExp && t0.summonExp <= now) { write('tokens/' + t0.id, 'delete'); gone.push(t0.name + ' vanishes'); return; }
    if ((t0.items || []).some(i => i.bound && i.exp && i.exp <= now)) { const t = clone(t0); t.items = t.items.filter(i => !(i.bound && i.exp && i.exp <= now)); saveTok(t0, t); gone.push(t0.name + '\'s bound weapon fades'); }
    const ex = (t0.conds || []).filter(cd => cd.exp && cd.exp <= now); if (!ex.length) return;
    const t = clone(t0); t.conds = t.conds.filter(cd => !(cd.exp && cd.exp <= now)); saveTok(t0, t); ex.forEach(cd => gone.push(t0.name + ': ' + (cd.src && cd.src !== cd.n ? cd.src + ' (' + cd.n.toLowerCase() + ')' : cd.n) + ' wears off'));
  });
  if (gone.length) addLog({ k: 'sys', head: '⏳ ' + gone.join('; ') + '.' });
}

/* ---------- combat ---------- */
// monsters of the same kind on the same side ("Sleepy Goblin", "Grumpy Goblin") roll one initiative together
const initGroup = t => t.kind === 'pc' || t.hire || t.side === 'party' ? 'i:' + t.id : (t.mi != null ? 'm' + t.mi : (t.mk || t.name.replace(/^\S+\s+(?=\S)/, '')).toLowerCase()) + ':' + t.side;
function bfRollOrder(prev, roster) {
  // the fallen stay in the order (at the bottom, their turns skipped) until the DM deletes them
  const was = new Set((prev || []).map(o => o.id)), inR = roster && roster.length ? new Set(roster) : null;
  const pool = toks().filter(t => !inR || inR.has(t.id));
  const list = pool.filter(t => !t.dead), fallen = pool.filter(t => t.dead && was.has(t.id));
  const lines = [], groups = new Map();
  list.forEach(t => { const k = initGroup(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
  const order = [];
  groups.forEach(G => { const r = BR.init(G[0]), jit = Math.random() / 1000;
    lines.push((G.length > 1 ? G[0].name.replace(/^\S+\s+(?=\S)/, '') + ' ×' + G.length + ' (' + G.map(t => t.name.split(' ')[0]).join(', ') + ')' : G[0].name) + ': d6 ' + r.r + (r.b ? ' ' + BR.sg(r.b) : '') + ' = ' + r.total);
    G.forEach((t, i) => order.push({ id: t.id, init: r.total + (t.side === 'party' ? 0.01 : 0) + jit - i * 1e-6 })); });
  order.sort((a, b) => b.init - a.init);
  fallen.forEach(t => order.push({ id: t.id, init: -99 }));
  return { order, lines };
}
function startCombatB() {
  const roster = (cb().roster || []).filter(id => tok(id) && !tok(id).off);
  if (!roster.length) { UI.tab = 'dm'; UI.dmSub = 'enc'; render(); return toast('Add the creatures in this fight first: select them and click "Add to combat".'); }
  if (!roster.some(id => !tok(id).dead)) return toast('Everyone in the fight is dead.');
  if (CLON) { const cv = []; roster.forEach(id => { const t0 = tok(id); if (t0 && t0.kind !== 'pc' && isB(t0) && !(t0.cl && t0.cl.conv)) { const n = BR.CL.monster(clone(t0)); saveTok(t0, n); cv.push(n.name + ': Mettle ' + n.maxHp + (n.cl.mw ? ', natural wear ' + n.cl.mw : '') + ', defense ' + (10 + (n.ab | 0))); } });
    if (cv.length) addLog({ k: 'sys', head: 'Monsters set for Trails & Tales (Mettle = Hit Dice × 6, wear = AC − 11)', lines: cv }); }
  const { order, lines } = bfRollOrder(null, roster);
  order.forEach(o => { const t0 = tok(o.id); const n = clone(t0); n.ts = R.freshTs(); if (o.id === order[0].id) n.ts.k = '1:' + n.id; if (R.has(n, 'Surprised')) { n.ts.act = 0; n.ts.mv = 9999; } saveTok(t0, n); });
  write('table/main', 'update', { combat: { on: true, order, idx: 0, round: 1, roster } });
  addLog({ k: 'roll', head: 'Combat! Initiative (1d6 + DEX, rolled every round; monsters of a kind roll together)', lines, cls: 'hit' });
  addLog({ k: 'sys', head: 'Round 1 · ' + tok(order[0].id).name + '\'s turn' });
  UI.sel = order[0].id;
}
function bfNewRound(c) {
  const { order, lines } = bfRollOrder(c.order, c.roster);
  c.order = order; c.idx = 0;
  toks().forEach(t0 => { if (R.has(t0, 'Surprised')) { const t = clone(t0); R.remC(t, 'Surprised'); saveTok(t0, t); } });
  addLog({ k: 'roll', head: 'Round ' + c.round + ' initiative', lines, cls: 'hit' });
  bfSync(); const bl = [];
  toks().forEach(t0 => { if (!isB(t0) || t0.dead || !R.has(t0, 'Dying') || R.has(t0, 'Stable')) return; const t = clone(t0); const m = BR.bleed(t); if (m) { bl.push(m); saveTok(t0, t); } });
  if (bl.length) addLog({ k: 'roll', head: 'Bleeding', lines: bl.concat(['Bind their wounds (an ally next to them, using their attack) or heal them.']), cls: 'miss' });
}
A.bMorale = () => { const foes = fighters().filter(t => t.side === 'enemy' && !t.dead && !BR.down(t) && isB(t)); if (!foes.length) return toast('No enemies to check.');
  const fallen = fighters().filter(o => o.side === 'enemy' && o.kind !== 'pc' && (o.dead || BR.down(o)));
  const unaware = fallen.length ? foes.filter(t => !fallen.some(o => sawFall(t, o)) && t.hp > (R.maxHpNow(t) || t.maxHp) / 2) : [];
  const chk = foes.filter(t => !unaware.includes(t)); if (!chk.length) return toast('None of them can see a fallen ally, so no one checks.');
  const lines = chk.map(t0 => { const t = clone(t0); const m = BR.morale(t); if (!m.ok) R.addC(t, 'Fleeing'); saveTok(t0, t); return t.name + ': ' + m.text; }).concat(unaware.length ? [unaware.map(t => t.name).join(', ') + ': can\'t see the fallen, no check'] : []);
  addLog({ k: 'roll', head: 'Morale check (2d6 ≤ morale to stand)', lines, cls: 'hit' }); };
A.bReaction = () => { const pc = toks().find(t => t.kind === 'pc' && isB(t) && !t.dead); const m = pc ? BR.mod(pc.abil.cha) : 0; const r = BR.reaction(m); addLog({ k: 'ooc', who: 'Reaction roll (only you see this)', text: '2d6' + (m ? ' ' + BR.sg(m) + ' CHA' : '') + ' = ' + r.r + ': ' + r.res, secret: true }); toast('Reaction: ' + r.res); };
A.bSurprise = d => { // 1-2 on 1d6 (elves 1 only, blinded 1-4); ambushers surprise on 1-4
  const amb = d && d.v; const pr = R.die(6), mr = R.die(6), lines = [];
  const party = toks().filter(t => (t.kind === 'pc' || t.side === 'party') && !t.dead), foes = toks().filter(t => t.side === 'enemy' && !t.dead);
  const mark = (t0, on) => { const t = clone(t0); if (on) R.addC(t, 'Surprised'); else R.remC(t, 'Surprised'); saveTok(t0, t); };
  const pRange = t => (amb === 'foes' ? 4 : 2) + (R.has(t, 'Blinded') ? 2 : 0) - (t.race === 'elf' ? 1 : 0);
  const caught = party.filter(t => pr <= pRange(t));
  party.forEach(t => mark(t, caught.includes(t)));
  lines.push('Party rolls ' + pr + (amb === 'foes' ? ' (ambushed: 1-4)' : ' (1-2)') + ': ' + (caught.length ? caught.map(t => t.name).join(', ') + ' surprised' : 'nobody surprised'));
  const mRange = amb === 'party' ? 4 : 2, mCaught = mr <= mRange;
  foes.forEach(t => mark(t, mCaught));
  lines.push('Monsters roll ' + mr + (amb === 'party' ? ' (ambushed: 1-4)' : ' (1-2)') + ': ' + (mCaught ? 'surprised' : 'ready'));
  lines.push('Surprised creatures can\'t move or attack in the first round (no penalty to AC).');
  addLog({ k: 'roll', head: 'Surprise', lines, cls: 'hit' }); render();
};
A.bWander = () => { const r = R.die(6); addLog({ k: 'ooc', who: 'Wandering monster check (only you see this)', text: 'd6 = ' + r + (r === 1 ? ': a wandering monster appears!' : ': nothing.'), secret: true }); };
/* ---------- placing a character from their sheet ---------- */
A.pcPlace = d => { const t = tok(d.id); if (!t || !(isDM() || (canCtl(t) && t.off))) return;
  if (UI.mode === 'place' && UI.place && UI.place.kind === 'pcPlace' && UI.place.id === t.id) { UI.mode = null; UI.place = null; return render(); }
  if (modeOver()) return toast('Switch to the battle map first.');
  UI.mode = 'place'; UI.place = { kind: 'pcPlace', id: t.id, label: t.name }; if (window.innerWidth < 760) UI.tab = null; render(); toast('Click a square on the map to place ' + t.name + '. Esc to cancel.'); };
A.pcUnplace = d => { const t0 = tok(d.id); if (!t0 || !isDM()) return; const t = clone(t0); t.off = true; t.x = -9; t.y = -9; saveTok(t0, t); addLog({ k: 'sys', head: t.name + ' is taken off the map.' }); };
function placePC(x, y) {
  const t0 = tok(UI.place.id); if (!t0) { UI.mode = null; UI.place = null; return render(); }
  const m = ST.table.map; const busy = toks().some(o => o.id !== t0.id && o.x === x && o.y === y && !o.dead);
  if (R.blocked(m, x, y) || busy) return toast('Pick an open square.');
  const wasOff = !!t0.off; const t = clone(t0); t.x = x; t.y = y; t.off = false; saveTok(t0, t);
  UI.mode = null; UI.place = null; UI.sel = t.id;
  // their hirelings come along beside them
  allToks().filter(o => o.off && o.hire && o.hire.by === t.id).forEach(o0 => { const [hx, hy] = freeSpot([x, y], 1); const o = clone(o0); o.x = hx; o.y = hy; o.off = false; saveTok(o0, o); });
  if (wasOff) { addLog({ k: 'sys', head: t.name + ' enters the map.' }); if (inCombat()) setTimeout(() => addToInit(t.id), 60); }
  render();
}
A.bDeath = d => { write('table/main', 'update', { bfDeath: d.v }); addLog({ k: 'sys', head: d.v === 'save' ? 'Optional rule: characters at 0 HP make a Reflexes & Poison save to cling to life for 2d10 rounds.' : d.v === 'down' ? 'House rule: characters (and hirelings) at 0 HP fall unconscious and bleed 1 HP a round. Bind their wounds or heal them before they reach -10 HP.' : 'Standard rule: 0 hit points means death.' }); };
A.bMaxHp = () => { const on = !(ST.table && ST.table.bfMaxHp); write('table/main', 'update', { bfMaxHp: on }); const lines = [];
  if (on) { BR.maxHp1 = true; toks().forEach(t0 => { if (!isB(t0) || t0.kind !== 'pc' || t0.dead || BR.lvl(t0) !== 1) return; const t = clone(t0); const top = t.hire && t.hire.type === 'torch' ? 4 : BR.hdDie(t); const full = Math.max(1, top + (t.hire && t.hire.type === 'torch' ? 0 : BR.mod(t.abil.con))); if (full <= t.maxHp) return; const gain = full - t.maxHp; t.maxHp = full; t.hp = (t.hp | 0) + gain; t.hpRolls = [full]; saveTok(t0, t); lines.push(t.name + ': ' + full + ' HP (+' + gain + ')'); }); }
  addLog({ k: 'sys', head: on ? 'House rule: maximum hit points at 1st level.' : 'Standard rule: 1st-level hit points are rolled.', lines }); };
A.bAward = () => { const n = Math.max(0, Math.round(+$('#bAwardXp').value || 0)); const pcs = allToks().filter(t => t.kind === 'pc' && isB(t) && !t.dead && (!t.hire || t.hire.type === 'ret')); if (!n || !pcs.length) return; const shares = pcs.reduce((a, t) => a + (t.hire ? 0.5 : 1), 0), each = Math.floor(n / shares);
  const lines = pcs.map(t0 => { const t = clone(t0); const sh = t.hire ? Math.floor(each / 2) : each; const got = t.race === 'human' ? Math.round(sh * 1.1) : sh; t.xp = (t.xp | 0) + got; saveTok(t0, t); const nx = BR.xpNext(t); return t.name + ' +' + got + ' XP' + (nx && t.xp >= nx ? ' · ready to level up!' : ''); });
  addLog({ k: 'roll', head: n + ' XP shared among ' + pcs.length + ' characters', lines, cls: 'hit' }); };
/* ---------- hirelings (Basic Fantasy retainers, plus house-rule men-at-arms) ---------- */
const HIRE_TYPES = [
  { k: 'torch', n: 'Torchbearer', cls: 'fighter', wage: 1, gear: ['Dagger', 'Torches, 6', 'Backpack (Standard or Halfling)'], note: 'Carries light and loot. 1d4 HP, avoids fighting.' },
  { k: 'foot', n: 'Man-at-arms', cls: 'fighter', wage: 2, gear: ['Leather Armor', 'Shield', 'Spear'], note: '1st-level fighter: leather, shield and spear.' },
  { k: 'archer', n: 'Archer', cls: 'fighter', wage: 3, gear: ['Leather Armor', 'Shortbow', 'Shortbow Arrow', 'Shortsword'], note: '1st-level fighter: shortbow and shortsword.' },
  { k: 'heavy', n: 'Heavy foot', cls: 'fighter', wage: 4, gear: ['Chain Mail', 'Shield', 'Longsword'], note: '1st-level fighter: chain mail, shield and longsword.' },
  { k: 'ret', n: 'Retainer', ret: true, wage: 0, gear: [], note: '1st-level adventurer who shares in the treasure (15%) and earns half an XP share. Needs an employer of level 2 or higher.' }
];
const HIRE_NAMES = ['Aldo', 'Bran', 'Cora', 'Dunstan', 'Edda', 'Fen', 'Garrick', 'Hild', 'Ivo', 'Jory', 'Kett', 'Lisle', 'Merrin', 'Nob', 'Osric', 'Pell', 'Quill', 'Rook', 'Sabine', 'Tamsin', 'Ulf', 'Wren', 'Yarrow', 'Bertram', 'Mags', 'Odo', 'Tilda', 'Hobb'];
const RET_CLS = { fighter: ['Leather Armor', 'Shield', 'Longsword'], cleric: ['Leather Armor', 'Shield', 'Mace'], thief: ['Leather Armor', 'Shortsword', 'Dagger'], mu: ['Dagger', 'Walking Staff'] };
const hiresOf = e => toks().filter(t => t.hire && t.hire.by === e.id);
const hireMax = e => Math.max(1, 4 + BR.mod(e.abil.cha));
const shopItem = n => { const e = bfShopList().find(x => x.item.n === n || x.n === n || x.n.startsWith(n + 's ')); return e ? Object.assign({}, e.item) : null; };
const gearCost = L => L.reduce((a, n) => { const e = bfShopList().find(x => x.item.n === n || x.n === n || x.n.startsWith(n + 's ')); return a + (e ? e.cost : 0); }, 0);
function hireHtml(t, edit) {
  if (t.hire) { const e = tok(t.hire.by); const ty = HIRE_TYPES.find(h => h.k === t.hire.type) || {};
    let h = '<h3>Hireling</h3><p class="small" style="margin:0">' + esc(ty.n || 'Hireling') + ' in the service of <b>' + esc(e ? e.name : 'nobody') + '</b> · loyalty ' + t.hire.loyal + (t.hire.wage ? ' · ' + t.hire.wage + ' gp a day' : ' · 15% share of treasure') + (t.hire.owed ? ' · <span style="color:#f3a08f">unpaid ' + t.hire.owed + ' gp</span>' : '') + '</p>';
    if (edit || isDM()) h += '<div class="row" style="margin-top:6px"><button class="btn sm" data-a="hireLoyal" data-id="' + esc(t.id) + '">Loyalty check (2d6 vs ' + t.hire.loyal + ')</button>' + (UI.confirm === 'dismiss' + t.id ? '<button class="btn sm pri" data-a="hireDismiss" data-id="' + esc(t.id) + '" data-v="yes">Really let ' + esc(t.name) + ' go?</button>' : '<button class="btn sm" data-a="hireDismiss" data-id="' + esc(t.id) + '">Dismiss</button>') + '</div>';
    return h; }
  const mine = hiresOf(t), max = hireMax(t);
  let h = '<h3>Hirelings · ' + mine.length + ' of ' + max + '</h3>';
  if (mine.length) h += '<div class="log">' + mine.map(o => '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1">' + esc(o.name) + ' <span class="muted small">· ' + esc((HIRE_TYPES.find(x => x.k === o.hire.type) || {}).n || '') + ' · ' + (o.dead ? 'dead' : Math.max(0, o.hp) + '/' + o.maxHp + ' HP') + ' · loyalty ' + o.hire.loyal + (o.hire.wage ? ' · ' + o.hire.wage + ' gp/day' : ' · treasure share') + '</span></div>').join('') + '</div>';
  const daily = mine.reduce((a, o) => a + (o.dead ? 0 : o.hire.wage | 0), 0);
  if (edit && daily) h += '<div class="row" style="margin-top:6px"><input type="number" id="hireDays" value="1" min="1" style="width:70px" aria-label="Days to pay"><button class="btn sm" data-a="hirePay">Pay wages (' + daily + ' gp a day)</button></div>';
  if (edit) h += '<div class="row" style="margin-top:6px"><button class="btn sm' + (UI.hire ? ' on' : '') + '" data-a="hireOpen" aria-expanded="' + !!UI.hire + '">Hire someone</button></div>';
  if (edit && UI.hire) {
    const lvl = BR.lvl(t);
    h += '<div class="card" style="margin-top:6px"><p class="small muted" style="margin:0 0 6px">You pay the first day up front. The GM\'s reaction roll (2d6 + your Charisma) decides if they take the job: 9 or more accepts, 6-8 wants a better offer.</p>';
    HIRE_TYPES.forEach(ty => {
      const locked = ty.ret && lvl < 2 && !isDM();
      if (ty.ret) h += '<div class="le"><b>' + ty.n + '</b> <span class="muted small">· ' + esc(ty.note) + '</span><div class="row" style="margin-top:4px">' + Object.keys(RET_CLS).map(c => '<button class="btn sm" data-a="hireDo" data-v="ret" data-k="' + c + '"' + (locked ? ' disabled' : '') + '>' + BR.CLASSES[c].n + ' · gear ' + gearCost(RET_CLS[c]) + ' gp</button>').join('') + '</div></div>';
      else h += '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1"><b>' + ty.n + '</b> <span class="muted small">· ' + esc(ty.note) + '</span></span><b class="small">' + ty.wage + ' gp/day</b><button class="btn sm" data-a="hireDo" data-v="' + ty.k + '">Interview</button></div>';
    });
    if (UI.hireTry) h += '<div class="card" style="margin-top:6px;border-color:#e3b04b"><b>' + esc(UI.hireTry.name) + ' hesitates.</b> <span class="small">Sweeten the deal?</span><div class="row" style="margin-top:4px"><button class="btn sm pri" data-a="hireSweet">Offer +1 gp a day (+1 to the roll)</button><button class="btn sm" data-a="hireNo">Walk away</button></div></div>';
    h += '</div>';
  }
  return h;
}
A.hireOpen = () => { UI.hire = !UI.hire; UI.hireTry = null; render(); };
A.hireNo = () => { UI.hireTry = null; render(); };
A.hireDo = d => hireRoll({ type: d.v, cls: d.k || null, bonus: 0, extra: 0 });
A.hireSweet = () => { const o = UI.hireTry; if (!o) return; hireRoll({ type: o.type, cls: o.cls, bonus: o.bonus + 1, extra: o.extra + 1, name: o.name }); };
function hireRoll(o) {
  const e0 = tok(UI.sel); if (!e0 || !isB(e0) || e0.hire) return;
  if (hiresOf(e0).filter(x => !x.dead).length >= hireMax(e0)) return toast(e0.name + ' already has as many hirelings as their Charisma allows (' + hireMax(e0) + ').');
  const ty = HIRE_TYPES.find(h => h.k === o.type); if (!ty) return;
  const gear = ty.ret ? RET_CLS[o.cls] : ty.gear, wage = ty.ret ? 0 : ty.wage + o.extra;
  const cost = ty.ret ? gearCost(gear) : wage;
  if ((e0.gold || 0) < cost) return toast(e0.name + ' needs ' + cost + ' gp ' + (ty.ret ? 'to equip a retainer' : 'for the first day\'s pay') + '.');
  const used = new Set(toks().map(t => t.name)); const name = o.name || (HIRE_NAMES.filter(n => !used.has(n))[R.die(HIRE_NAMES.length) - 1] || HIRE_NAMES[R.die(HIRE_NAMES.length) - 1]) || 'Hireling';
  const cha = BR.mod(e0.abil.cha), pen = e0.hirePen | 0;
  const a = R.die(6), b = R.die(6), tot = a + b + cha + o.bonus - pen;
  const head = 'Hiring ' + name + ' (' + (ty.ret ? BR.CLASSES[o.cls].n.toLowerCase() + ' retainer' : ty.n.toLowerCase()) + '): 2d6 ' + a + '+' + b + (cha ? ' ' + BR.sg(cha) + ' CHA' : '') + (o.bonus ? ' +' + o.bonus + ' better offer' : '') + (pen ? ' -' + pen + ' bad word' : '') + ' = ' + tot;
  if (tot >= 6 && tot <= 8) { UI.hireTry = { type: o.type, cls: o.cls, bonus: o.bonus, extra: o.extra, name }; logRoll(head, [name + ' wants a better offer.'], 'miss', e0.id); return render(); }
  UI.hireTry = null;
  if (tot <= 5) { if (tot <= 2) { const e = clone(e0); e.hirePen = pen + 1; saveTok(e0, e); } logRoll(head, [name + ' turns the job down.' + (tot <= 2 ? ' Word spreads: -1 on further hiring rolls here.' : '')], 'miss', e0.id); return render(); }
  bfSync();
  const abil = {}; BR.ABIL.forEach(k => { abil[k] = R.die(6) + R.die(6) + R.die(6); });
  const cls = ty.ret ? o.cls : ty.cls; abil[BR.CLASSES[cls].prime || 'str'] = Math.max(abil[BR.CLASSES[cls].prime || 'str'], 9);
  const tmp = { kind: 'pc', sys: 'bf', race: 'human', cls, abil };
  const hp = ty.k === 'torch' ? Math.max(1, BR.maxHp1 ? 4 : R.die(4)) : BR.rollHp(tmp, true).hp;
  const items = gear.map(shopItem).filter(Boolean);
  const t = BR.buildPC({ name, color: e0.color, race: 'human', cls, abil, hp, items, owner: e0.owner || '', langs: 'Common', book: cls === 'mu' ? ['Read Magic', 'Magic Missile'] : [] });
  t.id = R.uid(); t.hire = { by: e0.id, type: ty.k, wage, loyal: Math.min(12, 7 + cha + (tot >= 12 ? 1 : 0)), owed: 0 };
  t.items.filter(i => i.kind === 'armor').forEach(i => { i.off = false; }); BR.refresh(t);
  if (e0.off) { t.x = -9; t.y = -9; t.off = true; } else { const [x, y] = freeSpot([e0.x, e0.y], 1); t.x = x; t.y = y; }
  putTok(t);
  const e = clone(e0); e.gold = Math.round(((e.gold || 0) - cost) * 10) / 10; saveTok(e0, e);
  logRoll(head, [name + ' accepts' + (tot >= 12 ? ' eagerly (+1 loyalty)' : '') + '. ' + (ty.ret ? e0.name + ' pays ' + cost + ' gp for their gear; they expect 15% of the treasure.' : e0.name + ' pays the first day (' + wage + ' gp).'), name + ': ' + hp + ' HP, AC ' + BR.acOf(t) + ', loyalty ' + t.hire.loyal + '. ' + e0.name + '\'s player controls them.'], 'hit', e0.id);
  if (inCombat() && !t.off) setTimeout(() => addToInit(t.id), 60);
  render();
}
// paying: pay what is owed plus the days asked; if the purse is short, the hirelings grumble
function hirePayFor(e0, days, lines) {
  const mine = hiresOf(e0).filter(o => !o.dead && o.hire.wage); if (!mine.length) return;
  const due = mine.reduce((a, o) => a + o.hire.wage * days + (o.hire.owed | 0), 0);
  if ((e0.gold || 0) >= due) {
    const e = clone(e0); e.gold = Math.round((e.gold - due) * 10) / 10; saveTok(e0, e);
    mine.forEach(o0 => { if (o0.hire.owed) { const o = clone(o0); o.hire.owed = 0; saveTok(o0, o); } });
    lines.push(e0.name + ' pays ' + due + ' gp to ' + mine.map(o => o.name).join(', ') + ' (' + e.gold + ' gp left).'); return;
  }
  lines.push(e0.name + ' can\'t pay ' + due + ' gp (has ' + (e0.gold || 0) + '). The hirelings check their loyalty at -2:');
  mine.forEach(o0 => { const o = clone(o0); o.hire.owed = (o.hire.owed | 0) + o.hire.wage * days; const m = BR.morale({ ml: o.hire.loyal }, -2);
    if (m.ok) { lines.push(o.name + ': ' + m.text + ' · stays on, owed ' + o.hire.owed + ' gp.'); saveTok(o0, o); }
    else { lines.push(o.name + ': ' + m.text + ' · quits and walks off.'); removeTok(o.id); } });
}
A.hirePay = () => { const e0 = tok(UI.sel); if (!e0) return; const days = Math.max(1, Math.round(+($('#hireDays') || {}).value || 1)); const lines = []; hirePayFor(e0, days, lines); if (lines.length) addLog({ k: 'roll', head: 'Wages: ' + days + ' day' + (days > 1 ? 's' : ''), lines, cls: 'hit' }); };
A.hirePayAll = () => { const lines = []; toks().filter(t => isB(t) && t.kind === 'pc' && !t.hire).forEach(e => hirePayFor(tok(e.id), 1, lines)); if (!lines.length) return toast('No one has paid hirelings.'); addLog({ k: 'roll', head: 'Pay day', lines, cls: 'hit' }); };
function loyalCheck(o0, lines) { const o = clone(o0); const a = R.die(6), b = R.die(6), r = a + b, ok = o.hire.loyal >= 12 || r <= o.hire.loyal;
  let txt = o.name + ': 2d6 ' + r + ' vs loyalty ' + o.hire.loyal + (ok ? ' · stands firm' : ' · breaks and flees');
  if (r === 2 && o.hire.loyal < 12) { o.hire.loyal++; txt += ' · loyalty rises to ' + o.hire.loyal; }
  if (!ok) R.addC(o, 'Fleeing'); else R.remC(o, 'Fleeing'); saveTok(o0, o); lines.push(txt); return ok; }
A.hireLoyal = d => { const o = tok(d.id); if (!o || !o.hire) return; const lines = []; const ok = loyalCheck(o, lines); logRoll('Loyalty check', lines, ok ? 'hit' : 'miss', o.id); };
A.hireLoyalAll = () => { const L = toks().filter(t => t.hire && !t.dead); if (!L.length) return toast('No hirelings on the table.'); const lines = []; L.forEach(o => loyalCheck(o, lines)); addLog({ k: 'roll', head: 'Loyalty check (2d6 ≤ loyalty to stay)', lines, cls: 'hit' }); };
A.hireDismiss = d => { const o = tok(d.id); if (!o) return; if (d.v !== 'yes') { UI.confirm = 'dismiss' + o.id; return render(); } UI.confirm = null; const e = tok(o.hire.by); removeTok(o.id); addLog({ k: 'sys', head: o.name + ' leaves ' + (e ? e.name + '\'s' : 'the party\'s') + ' service.' + (o.hire.owed ? ' Still owed ' + o.hire.owed + ' gp.' : '') }); };
// which rules the table plays by: Trails & Tales unless the DM picked classic Basic Fantasy (older tables full of classic characters stay classic until switched)
function tntOn() { const tb = ST.table; if (!tb) return false; if (tb.classless === true) return true; if (tb.classless === false) return false;
  return !allToks().some(t => t.kind === 'pc' && t.sys === 'bf' && t.cls && t.cls !== 'classless'); }
// table-wide rules: on the DM's Rules tab
function bfRulesHtml() {
  const rule = (ST.table && ST.table.bfDeath) || 'dead', tnt = tntOn();
  let h = '<h2>Rules</h2><div class="seg" role="group" aria-label="Rules" style="flex-wrap:wrap"><button data-a="bRules" data-v="tnt" aria-pressed="' + tnt + '">Trails &amp; Tales</button><button data-a="bRules" data-v="bf" aria-pressed="' + !tnt + '">Classic Basic Fantasy</button></div>';
  h += '<p class="small muted" style="margin:6px 0 10px">' + (tnt ? 'Skills ranked Novice to Master, three pools (Might, Mettle, Mental), opposed rolls, gear that soaks damage, and magic paid for with Mental. No classes or levels.' : 'The Basic Fantasy book as written: classes, levels, hit points and saving throw tables.') + '</p>';
  if (tnt) { const old = allToks().filter(t => t.kind === 'pc' && t.sys === 'bf' && t.cls && t.cls !== 'classless');
    if (old.length) h += '<div class="card" style="margin-bottom:10px"><b>' + old.length + ' character' + (old.length > 1 ? 's were' : ' was') + ' made with classic rules:</b> ' + old.map(t => esc(t.name)).join(', ') + '. Open a sheet and use <b>Convert to Trails &amp; Tales</b> to give them skills and pools.</div>'; }
  else {
    h += '<h3>At 0 hit points</h3><div class="seg" role="group" style="flex-wrap:wrap"><button data-a="bDeath" data-v="dead" aria-pressed="' + (rule === 'dead') + '">Dead (standard)</button><button data-a="bDeath" data-v="save" aria-pressed="' + (rule === 'save') + '">' + (BR.house.saves3 ? 'Mettle' : 'Reflexes & Poison') + ' save (optional)</button><button data-a="bDeath" data-v="down" aria-pressed="' + (rule === 'down') + '">Unconscious, dead at −10</button></div>';
    h += '<h3>Options</h3><div class="row"><label class="pick" style="padding:4px 8px"><input type="checkbox" class="tg" data-c="bMaxHp"' + (ST.table && ST.table.bfMaxHp ? ' checked' : '') + '>Maximum hit points at 1st level</label><label class="pick" style="padding:4px 8px" title="Might (STR/DEX): dodging, blasts, breaking free. Mettle (CON/CHA): poison, paralysis, death. Mental (INT/WIS): spells, charms, wands."><input type="checkbox" class="tg" data-c="bSaves3"' + (ST.table && ST.table.saves3 ? ' checked' : '') + '>Three saves (Might, Mettle, Mental)</label></div>';
  }
  { const pr = ST.table && ST.table.practice; h += '<div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap">' + (pr && pr.on ? '<b class="small">Practice fight running</b><button class="btn sm" data-a="practiceRestart" title="Fresh characters and monsters, back to round 1">↻ Restart the fight</button><button class="btn sm pri" data-a="practiceEnd">End practice and put everything back</button>' :
    '<span class="small muted">Try the Trails &amp; Tales rules on a test map:</span>' + PRACTICE_FOES.map((f, i) => '<button class="btn sm" data-a="practiceStart" data-v="' + i + '" title="Saves your map and sets everyone aside, then sets a practice party of four against these. End practice puts it all back.">⚔ ' + esc(f[0]) + '</button>').join('')) + '</div>'; }
  return h;
}
function bfDMHtml() {
  const rule = (ST.table && ST.table.bfDeath) || 'dead';
  let h = '<h3>' + (tntOn() ? 'Table tools' : 'Basic Fantasy tools') + '</h3><div class="row"><button class="btn sm" data-a="bMorale">Morale check (enemies)</button><button class="btn sm" data-a="bReaction">Reaction roll (2d6)</button><button class="btn sm" data-a="bSurprise">Surprise check</button><button class="btn sm" data-a="bSurprise" data-v="party" title="The party is hidden and lying in wait: monsters are surprised on 1-4">Party ambushes</button><button class="btn sm" data-a="bSurprise" data-v="foes" title="The monsters are hidden and lying in wait: the party is surprised on 1-4">Monsters ambush</button><button class="btn sm" data-a="bWander">Wandering monster (1 in 6)</button></div>';
  h += '<div class="row" style="margin-top:6px"><input type="number" id="bAwardXp" value="100" min="0" style="width:100px" aria-label="Experience points to share"><button class="btn sm" data-a="bAward">Share XP among the party</button></div>';
  h += '<h3>Hirelings</h3><div class="row"><button class="btn sm" data-a="hireLoyalAll">Loyalty check (all hirelings)</button><button class="btn sm" data-a="hirePayAll">Pay day: every hireling, 1 day</button></div><p class="small muted" style="margin:4px 0 0">Players hire from their own character sheet. Roll loyalty when things go badly and at the end of each adventure.</p>';
  return h;
}

/* ================= props ================= */
const PL = window.PROPLIB;
const props = () => Object.values(ST.tokens).filter(t => t.kind === 'prop');
const propSeen = p => !p.hidden || isDM();
function rebuildPB() {
  const s = new Set();
  props().forEach(p => { if (!p.block || p.hidden) return; const [w, h] = propDims(p); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) s.add((p.x + i) + ',' + (p.y + j)); });
  R.propBlk = s;
}
const propDims = p => (p.rot | 0) % 2 ? [p.h || 1, p.w || 1] : [p.w || 1, p.h || 1];
const propAt = (x, y) => props().filter(propSeen).reverse().find(p => { const [w, h] = propDims(p); return x >= p.x && x < p.x + w && y >= p.y && y < p.y + h; });
const imgCache = {};
function propImg(svg) {
  let im = imgCache[svg]; if (im) return im.complete && im.naturalWidth ? im : null;
  im = new Image(); im.onload = () => { dirty = true; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); imgCache[svg] = im; return null;
}
function drawProps(size) {
  props().forEach(p => {
    if (!propSeen(p)) return;
    const im = propImg(p.svg); const [w, h] = propDims(p);
    ctx.save();
    ctx.translate((p.x + w / 2) * size, (p.y + h / 2) * size);
    ctx.rotate((p.rot | 0) * Math.PI / 2); if (p.flip) ctx.scale(-1, 1);
    if (p.hidden) ctx.globalAlpha = 0.55;
    const pw = (p.w || 1) * size, ph = (p.h || 1) * size;
    if (im) ctx.drawImage(p.off && p.light > 0 ? dimImg(im) : im, -pw / 2, -ph / 2, pw, ph); else { ctx.fillStyle = 'rgba(138,90,50,.6)'; ctx.fillRect(-pw / 2 + 4, -ph / 2 + 4, pw - 8, ph - 8); }
    ctx.restore();
    if (p.hidden && isDM()) { ctx.save(); ctx.strokeStyle = '#e0573f'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5; ctx.strokeRect(p.x * size + 1, p.y * size + 1, w * size - 2, h * size - 2); ctx.restore(); }
    if (UI.prop === p.id && isDM()) { ctx.save(); ctx.strokeStyle = '#f2c94c'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2.5; ctx.strokeRect(p.x * size + 2, p.y * size + 2, w * size - 4, h * size - 4); ctx.restore(); }
  });
}
// DM-only marks: secret doors and room numbers
function drawDMMarks(size) {
  if (!isDM()) return; const m = ST.table.map;
  ctx.save();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.cells[y * m.w + x] === 'S') { ctx.strokeStyle = '#f2c94c'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.strokeRect(x * size + 3, y * size + 3, size - 6, size - 6); ctx.setLineDash([]); ctx.fillStyle = '#f2c94c'; ctx.font = 'bold ' + Math.round(size * .45) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('S', x * size + size / 2, y * size + size / 2); }
  (m.rooms || []).forEach(r => { ctx.fillStyle = 'rgba(10,14,12,.7)'; const cx = (r.x + 0.5) * size, cy = (r.y + 0.5) * size; ctx.beginPath(); ctx.arc(cx, cy, size * .34, 0, 7); ctx.fill(); ctx.fillStyle = '#f2e9c9'; ctx.font = 'bold ' + Math.round(size * .36) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(r.i), cx, cy + 1); });
  ctx.restore();
}
function cleanSvg(txt) {
  const m = /<svg[\s\S]*?<\/svg>/i.exec(String(txt || '')); if (!m) return null;
  let s = m[0]; if (s.length > 16000) return null;
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '').replace(/<\/?(iframe|image|use|a|foreignObject|script|style|animate\w*|set)\b[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/\s(?:xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '').replace(/url\(\s*(?!['"]?#)[^)]*\)/gi, 'none');
  if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return s;
}
function libDef(k) { const d = PL[k]; return { n: d.n, w: d.w, h: d.h, svg: propSvg(d.svg, d.w, d.h), block: !!d.block, hidden: !!d.trap, trap: !!d.trap, light: d.light || 0 }; }
function makeProp(def, x, y, extra) { return Object.assign({ kind: 'prop', n: def.n, w: def.w || 1, h: def.h || 1, rot: 0, flip: false, svg: def.svg, block: !!def.block, light: def.light || 0, hidden: !!def.hidden, trap: !!def.trap, note: def.note || '', x, y }, extra || {}); }
A.pgToggle = d => { UI.pgOpen = UI.pgOpen || {}; UI.pgOpen[d.v] = !UI.pgOpen[d.v]; render(); };
A.propPick = d => { if (!isDM()) return; const def = libDef(d.v); UI.mode = 'place'; UI.place = { kind: 'prop', def, label: def.n }; UI.prop = null; render(); toast('Click the map to place the ' + def.n.toLowerCase() + '. Esc when done.'); };
A.propGenPlace = () => { const g = UI.pgen; if (!g || !g.svg) return; UI.mode = 'place'; UI.place = { kind: 'prop', def: { n: g.name || 'Prop', w: g.w, h: g.h, svg: g.svg, block: false, hidden: false }, label: g.name || 'prop' }; render(); toast('Click the map to place it. Esc when done.'); };
function placeProp(x, y) {
  const p = UI.place; const def = p.def; const m = ST.table.map;
  if (x + (def.w || 1) > m.w || y + (def.h || 1) > m.h) return toast('It doesn\'t fit there.');
  if (p.moveId) { const t0 = tok(p.moveId); if (t0) { const n = clone(t0); n.x = x; n.y = y; saveTok(t0, n); } UI.mode = null; UI.place = null; UI.prop = p.moveId; render(); return; }
  const t = makeProp(def, x, y); t.id = R.uid(); putTok(t); UI.prop = t.id; UI.dmSub = 'props'; render();
}
const propEdit = fn => { const p0 = tok(UI.prop); if (!p0) return; const p = clone(p0); fn(p); saveTok(p0, p); render(); };
A.propRot = () => propEdit(p => { p.rot = ((p.rot | 0) + 1) % 4; });
A.propLight = () => propEdit(p => { p.off = !p.off; addLog({ k: 'sys', head: 'The ' + p.n.toLowerCase() + (p.off ? ' goes out.' : ' is lit.') }); });
A.propFlip = () => propEdit(p => { p.flip = !p.flip; });
A.propHide = () => propEdit(p => { p.hidden = !p.hidden; });
A.propBlock = () => propEdit(p => { p.block = !p.block; });
A.propSize = d => propEdit(p => { const [k, v] = d.v.split(':'); p[k] = Math.max(1, Math.min(8, (p[k] || 1) + +v)); });
A.propMove = () => { const p = tok(UI.prop); if (!p) return; UI.mode = 'place'; UI.place = { kind: 'prop', moveId: p.id, def: p, label: p.n }; render(); toast('Click where the ' + p.n.toLowerCase() + ' should go.'); };
A.propDup = () => { const p = tok(UI.prop); if (!p) return; UI.mode = 'place'; UI.place = { kind: 'prop', def: Object.assign({}, p), label: p.n }; render(); toast('Click the map to place a copy.'); };
A.propDel = () => { const p = tok(UI.prop); if (!p) return; UI.undoDel = [clone(p)]; UI.undoCombat = null; write('tokens/' + p.id, 'delete'); UI.prop = null; toast('Removed the ' + p.n.toLowerCase() + '. Ctrl+Z to undo.'); render(); };
A.propDesel = () => { UI.prop = null; render(); };
A.propReveal = () => { const p = tok(UI.prop); if (!p) return; propEdit(q => { q.hidden = false; }); addLog({ k: 'sys', head: 'The party discovers ' + (/^[aeiou]/i.test(p.n) ? 'an ' : 'a ') + p.n.toLowerCase() + '!' }); };
function propChange(el) {
  const k = el.dataset.c;
  if (k === 'propName') { propEdit(p => { p.n = el.value.slice(0, 40) || 'Prop'; }); return true; }
  if (k === 'propNote') { propEdit(p => { p.note = el.value.slice(0, 600); }); return true; }
  if (k === 'pgDesc') { UI.pgen = Object.assign(UI.pgen || { w: 1, h: 1 }, { desc: el.value.slice(0, 400) }); return true; }
  if (k === 'pgName') { UI.pgen = Object.assign(UI.pgen || { w: 1, h: 1 }, { name: el.value.slice(0, 40) }); return true; }
  if (k === 'pgW' || k === 'pgH') { UI.pgen = Object.assign(UI.pgen || { w: 1, h: 1 }); UI.pgen[k === 'pgW' ? 'w' : 'h'] = Math.max(1, Math.min(6, +el.value || 1)); return true; }
  if (k.startsWith('dg')) { UI.dg = UI.dg || dgDefaults(); UI.dg[k.slice(2)] = el.type === 'checkbox' ? el.checked : el.value; return true; }
  return false;
}
async function genPropArt() {
  const g = UI.pgen || (UI.pgen = { w: 1, h: 1 });
  const di = $('#pgDesc'); if (di) g.desc = di.value.slice(0, 400);
  const ni = $('#pgName'); if (ni) g.name = ni.value.slice(0, 40);
  if (!g.desc || !g.desc.trim()) return toast('Describe the prop first.');
  if (!SC.sample) { g.err = ST.live ? 'Claude isn\'t available in this view, so props can\'t be drawn from a description. Use the ready-made props below.' : 'Open the published page to draw props from a description.'; render(); return; }
  g.busy = true; g.err = ''; g.svg = null; render();
  const W = 64 * g.w, H = 64 * g.h;
  const prompt = 'Draw a single prop for a top-down tabletop battle map, as an SVG image.\n\nThe prop: ' + g.desc.trim() + '\n\n' +
    'Requirements:\n- Root element: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '">. It covers ' + g.w + ' by ' + g.h + ' grid squares (64 units per square).\n' +
    '- Seen from directly above (bird\'s-eye view), like a token on a battle map. The object fills most of the box with a little margin.\n' +
    '- Transparent background: no full-size background rectangle.\n- Flat, readable shapes with a few shading details. Muted, earthy fantasy colors. Dark brown outlines (#1a120c, stroke-width about 2).\n' +
    '- Use only basic shapes and paths (rect, circle, ellipse, path, polygon, line, g, linearGradient, radialGradient). No text, no images, no scripts, no external links, no CSS.\n- Keep it under 4000 characters.\n\nReply with only the SVG code, nothing else.';
  try {
    const { text } = await SC.sample(prompt, { modelTier: 'quick', cache: false });
    const svg = cleanSvg(text);
    if (!svg) { g.err = 'That drawing didn\'t come out right. Try again, or reword the description.'; }
    else { g.svg = svg; if (!g.name) g.name = g.desc.trim().split(/[,.;]/)[0].slice(0, 30).replace(/^(a|an|the)\s+/i, '').replace(/^./, c => c.toUpperCase()); }
  } catch (e) { g.err = e && ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(e.code) ? 'Claude isn\'t allowed for this page. Allow it when asked to draw props.' : 'Couldn\'t draw that just now. Try again.'; }
  g.busy = false; render();
}
A.propGen = () => genPropArt();
function propsDMHtml() {
  let h = '<h2>Props &amp; traps</h2>';
  const p = tok(UI.prop);
  if (p && p.kind === 'prop') {
    h += '<div class="card" style="border-color:#f2c94c"><div class="row"><b style="flex:1">Selected: ' + esc(p.n) + '</b><button class="btn sm" data-a="propDesel">Done</button></div>' +
      '<label class="f" style="margin-top:6px">Name<input type="text" id="propName" data-c="propName" value="' + esc(p.n) + '" maxlength="40"></label>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap"><span class="small">Width ' + (p.w || 1) + '</span><button class="btn sm" data-a="propSize" data-v="w:-1" aria-label="Narrower">−</button><button class="btn sm" data-a="propSize" data-v="w:1" aria-label="Wider">+</button><span class="small">Length ' + (p.h || 1) + '</span><button class="btn sm" data-a="propSize" data-v="h:-1" aria-label="Shorter">−</button><button class="btn sm" data-a="propSize" data-v="h:1" aria-label="Longer">+</button><button class="btn sm" data-a="propRot">Rotate ↻</button><button class="btn sm" data-a="propFlip">Flip</button></div>' +
      '<div class="row" style="margin-top:6px;flex-wrap:wrap">' + sw(p.hidden, 'propHide', 'Hidden from players') + '' + (p.hidden ? '<button class="btn sm pri" data-a="propReveal">Reveal to the party</button>' : '') + '' + sw(p.block, 'propBlock', 'Blocks movement') + '</div>' +
      '<label class="f" style="margin-top:6px">DM note (only you see it)<textarea id="propNote" data-c="propNote" rows="2" maxlength="600">' + esc(p.note || '') + '</textarea></label>' +
      lootHtml(p) +
      '<div class="row" style="margin-top:6px"><button class="btn sm" data-a="propMove">Move</button><button class="btn sm" data-a="propDup">Duplicate</button><button class="btn sm" data-a="propDel">Delete</button></div></div>';
  }
  h += '<p class="small muted" style="margin:6px 0">Pick one, then click the map to place it (Esc to stop). Click a placed prop to rotate, resize, hide or delete it. Traps start hidden from players.</p>';
  const PGROUPS = ['Furniture', 'Tavern & kitchen', 'Library & magic', 'Storage', 'Treasure', 'Light', 'Dungeon', 'Traps', 'Nature', 'Town & camp', 'Water & docks'];
  const propBtn = k => '<button class="btn sm" data-a="propPick" data-v="' + k + '" title="' + esc(PL[k].n) + (PL[k].light ? ' (gives light)' : '') + (PL[k].block ? ' (blocks movement)' : '') + '" style="display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 6px;min-width:64px"><img alt="" src="data:image/svg+xml;charset=utf-8,' + encodeURIComponent(propSvg(PL[k].svg, PL[k].w, PL[k].h)) + '" style="width:36px;height:36px;object-fit:contain"><span style="font-size:12px">' + esc(PL[k].n) + '</span></button>';
  h += '<input type="search" id="propQ" data-c="propQ" placeholder="Search ' + Object.keys(PL).length + ' props (e.g. barrel, boat, altar)" value="' + esc(UI.propQ || '') + '" style="width:100%;margin:2px 0 6px" aria-label="Search props">';
  const pq = (UI.propQ || '').trim().toLowerCase();
  if (pq) { const ks = Object.keys(PL).filter(k => (PL[k].n + ' ' + (PL[k].g || '') + ' ' + k).toLowerCase().includes(pq)); h += ks.length ? '<div class="row" style="flex-wrap:wrap;gap:6px;margin:6px 0 4px">' + ks.map(propBtn).join('') + '</div>' : '<p class="small muted">No props match "' + esc(pq) + '". Try "Describe a prop" below.</p>'; }
  else PGROUPS.concat(['Other']).forEach(g => { const ks = Object.keys(PL).filter(k => (PL[k].g || 'Other') === g); if (!ks.length) return; h += '<details class="pgrp"' + (UI.pgOpen && UI.pgOpen[g] ? ' open' : '') + '><summary data-a="pgToggle" data-v="' + esc(g) + '">' + esc(g) + ' <span class="small muted">' + ks.length + '</span></summary><div class="row" style="flex-wrap:wrap;gap:6px;margin:6px 0 4px">' + ks.map(propBtn).join('') + '</div></details>'; });
  const g = UI.pgen || { w: 1, h: 1 };
  h += '<div class="card" style="margin-top:10px"><b>Describe a prop</b><p class="small muted" style="margin:4px 0 6px">Claude draws a simple top-down tile from your description.</p><label class="f">What is it?<textarea id="pgDesc" data-c="pgDesc" rows="2" maxlength="400" placeholder="e.g. a cracked stone sarcophagus with a carved knight on the lid">' + esc(g.desc || '') + '</textarea></label>' +
    '<div class="row" style="margin-top:6px"><label class="small">Squares wide <select id="pgW" data-c="pgW" style="width:auto">' + [1, 2, 3, 4, 5, 6].map(n => '<option' + (g.w === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label><label class="small">long <select id="pgH" data-c="pgH" style="width:auto">' + [1, 2, 3, 4, 5, 6].map(n => '<option' + (g.h === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label><button class="btn sm pri" data-a="propGen"' + (g.busy ? ' disabled' : '') + '>' + (g.busy ? 'Drawing…' : g.svg ? 'Draw again' : 'Draw it') + '</button></div>';
  if (g.err) h += '<p class="small" style="color:#f3a08f;margin:6px 0 0">' + esc(g.err) + '</p>';
  if (g.svg) h += '<div class="row" style="margin-top:8px;align-items:center"><img alt="Preview of the drawn prop" src="data:image/svg+xml;charset=utf-8,' + encodeURIComponent(g.svg) + '" style="width:' + Math.min(160, 64 * g.w) + 'px;max-height:160px;background:repeating-conic-gradient(#2a332d 0 25%,#222a25 0 50%) 0 0/16px 16px;border-radius:6px"><div style="flex:1"><label class="f">Name<input type="text" id="pgName" data-c="pgName" value="' + esc(g.name || '') + '" maxlength="40"></label><button class="btn sm pri" data-a="propGenPlace" style="margin-top:6px">Place on the map</button></div></div>';
  h += '</div>';
  return h;
}

/* ================= random dungeon ================= */
const DG_SIZES = { small: [31, 23], medium: [41, 29], large: [55, 39] };
function dgDefaults() { return { size: 'medium', rooms: 'normal', corr: 'winding', dead: 'some', secret: 'some', theme: 'mixed', mon: true, traps: true, loot: true, furn: true }; }
function genDungeonMap(o) {
  const [W, H] = DG_SIZES[o.size] || DG_SIZES.medium;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const reg = Array.from({ length: H }, () => Array(W).fill(-1));
  let nreg = -1; const rooms = [];
  const rnd = n => Math.floor(Math.random() * n), odd = (a, b) => a + 2 * rnd(Math.floor((b - a) / 2) + 1);
  const attempts = { sparse: 60, normal: 140, dense: 320 }[o.rooms] || 140;
  for (let k = 0; k < attempts; k++) {
    const w = odd(3, 9), h = odd(3, 7); const x = odd(1, W - w - 1), y = odd(1, H - h - 1);
    if (x + w >= W - 1 || y + h >= H - 1) continue;
    if (rooms.some(r => x <= r.x + r.w && x + w >= r.x && y <= r.y + r.h && y + h >= r.y)) continue;
    nreg++; rooms.push({ x, y, w, h, reg: nreg });
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { g[j][i] = '.'; reg[j][i] = nreg; }
  }
  const wind = { labyrinth: 0.15, winding: 0.5, straight: 0.9 }[o.corr] || 0.5;
  const D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let y = 1; y < H; y += 2) for (let x = 1; x < W; x += 2) {
    if (g[y][x] !== '#') continue;
    nreg++; const cells = [[x, y]]; g[y][x] = '.'; reg[y][x] = nreg; let last = null;
    while (cells.length) {
      const c = cells[cells.length - 1];
      const opts = D4.filter(([dx, dy]) => { const nx = c[0] + dx * 2, ny = c[1] + dy * 2; return nx > 0 && ny > 0 && nx < W - 1 && ny < H - 1 && g[ny][nx] === '#'; });
      if (!opts.length) { cells.pop(); last = null; continue; }
      const d = last && opts.some(q => q[0] === last[0] && q[1] === last[1]) && Math.random() < wind ? last : opts[rnd(opts.length)];
      g[c[1] + d[1]][c[0] + d[0]] = '.'; reg[c[1] + d[1]][c[0] + d[0]] = nreg;
      g[c[1] + d[1] * 2][c[0] + d[0] * 2] = '.'; reg[c[1] + d[1] * 2][c[0] + d[0] * 2] = nreg;
      cells.push([c[0] + d[0] * 2, c[1] + d[1] * 2]); last = d;
    }
  }
  // connect regions
  const isRoom = new Set(rooms.map(r => r.reg));
  const conns = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (g[y][x] !== '#') continue;
    const rs = new Set(); D4.forEach(([dx, dy]) => { const r = reg[y + dy][x + dx]; if (r >= 0) rs.add(r); });
    if (rs.size >= 2) conns.push({ x, y, rs: [...rs] });
  }
  const merged = Array.from({ length: nreg + 1 }, (_, i) => i);
  const find = a => { while (merged[a] !== a) a = merged[a] = merged[merged[a]]; return a; };
  const secretP = { none: 0, some: 0.12, many: 0.3 }[o.secret] || 0;
  const doorAt = (x, y, rs) => { const room = rs.some(r => isRoom.has(r)); if (!room) return '.'; const v = Math.random(); return v < secretP ? 'S' : v < secretP + 0.55 ? '+' : '/'; };
  let open = conns.slice().sort(() => Math.random() - 0.5);
  while (open.length) {
    const c = open.pop(); const roots = [...new Set(c.rs.map(find))];
    if (roots.length < 2) { if (Math.random() < 0.03) g[c.y][c.x] = doorAt(c.x, c.y, c.rs); continue; }
    g[c.y][c.x] = doorAt(c.x, c.y, c.rs);
    roots.forEach(r => { merged[find(r)] = find(roots[0]); });
  }
  // remove dead ends
  const deadP = { keep: 0, some: 0.6, all: 1 }[o.dead];
  if (deadP) {
    let changed = true, guard = 0;
    while (changed && guard++ < 400) {
      changed = false;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (g[y][x] !== '.' || rooms.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
        const exits = D4.filter(([dx, dy]) => g[y + dy][x + dx] !== '#').length;
        if (exits <= 1 && (deadP >= 1 || hash(x * 7 + guard, y) < deadP)) { g[y][x] = '#'; changed = true; }
      }
    }
  }
  // doors must sit between two open squares
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if ('+/S'.includes(g[y][x])) {
    const ew = g[y][x - 1] !== '#' && g[y][x + 1] !== '#', ns = g[y - 1][x] !== '#' && g[y + 1][x] !== '#';
    if (!ew && !ns) g[y][x] = '#';
  }
  return { w: W, h: H, cells: g.map(r => r.join('')).join(''), rooms };
}
function partyLevel() {
  const pcs = toks().filter(t => t.kind === 'pc' && !t.dead); if (!pcs.length) return 1;
  return Math.max(1, Math.round(pcs.reduce((a, t) => a + (isB(t) ? BR.lvl(t) : isC(t) ? 1 : (t.lvl || 1)), 0) / pcs.length));
}
const THEMES = {
  mixed: null,
  undead: /skeleton|zombie|ghoul|ghast|wight|wraith|mummy|ghost|spectre|shadow|vampire|zombraire|bone/i,
  humanoid: /goblin|orc|kobold|bandit|gnoll|hobgoblin|bugbear|lizard|cultist|thug|guard|tough|brigand|knight|ogre|troll|barkling|urgoblin|gnome/i,
  vermin: /rat|spider|centipede|beetle|bat|snake|ant\b|ant,|stirge|wolf|weasel|leech|fly|locust|scorpion|shrew|rot grub/i,
  beasts: /bear|wolf|boar|lion|tiger|cat|dog|ape|hyena|lizard|owlbear|panther|jaguar|leopard/i
};
const AQUA = /whale|shark|squid|octopus|fish|barracuda|sea |sea,|dragon turtle|roc\b|roc \(|mermaid|nixie|crab|turtle|elephant|mammoth|titanothere|purple worm|dinosaur|rhinoceros|camel|donkey|mule|horse|pony|cattle|antelope|ostrich|parrot|falcon|hawk|eagle|owl$/i;
function pickMonsters(theme, lvl) {
  const re = THEMES[theme] || null; const sys = 'bf';
  if (sys === 'bf') {
    let pool = BD.monsters.map((m, i) => ({ m, i })).filter(({ m }) => m.hd <= lvl + 1 && !AQUA.test(m.n) && m.ab >= 0);
    if (re) { const f = pool.filter(({ m }) => re.test(m.n)); if (f.length) pool = f; }
    const { m, i } = pool[Math.floor(Math.random() * pool.length)]; const n = m.hd <= 1 ? 2 + R.die(4) : m.hd <= lvl ? 1 + R.die(3) : 1;
    return { name: m.n, count: Math.min(n, 6), make: () => mkMon(i, { rollHp: true }) };
  }
  if (sys === 'cairn') {
    let pool = CA.monsters.map((m, i) => ({ m, i })).filter(({ m }) => m.hp <= 4 + lvl * 4 && !AQUA.test(m.n));
    if (re) { const f = pool.filter(({ m }) => re.test(m.n)); if (f.length) pool = f; }
    if (!pool.length) pool = CA.monsters.map((m, i) => ({ m, i }));
    const { m, i } = pool[Math.floor(Math.random() * pool.length)]; const n = m.hp <= 4 ? 1 + R.die(4) : m.hp <= 8 ? 1 + R.die(2) : 1;
    return { name: m.n, count: n, make: () => CR.monster(i) };
  }
  const crv = c => c.includes('/') ? 1 / +c.split('/')[1] : +c;
  let pool = Object.keys(S.MONSTERS).filter(k => crv(S.MONSTERS[k].cr) <= Math.max(0.25, lvl * 0.75) && crv(S.MONSTERS[k].cr) > 0);
  if (re) { const f = pool.filter(k => re.test(S.MONSTERS[k].n)); if (f.length) pool = f; }
  if (!pool.length) pool = ['goblin_warrior'];
  const k = pool[Math.floor(Math.random() * pool.length)]; const cr = crv(S.MONSTERS[k].cr); const n = cr <= 0.25 ? 2 + R.die(3) : cr <= lvl / 2 ? 1 + R.die(2) : 1;
  return { name: S.MONSTERS[k].n, count: n, make: () => R.monster(k, { rollHp: true }) };
}
A.dgGen = d => {
  if (!ST.owner) return;
  const o = Object.assign(dgDefaults(), UI.dg || {});
  ['size', 'rooms', 'corr', 'dead', 'secret', 'theme'].forEach(k => { const el = $('#dg' + k); if (el) o[k] = el.value; });
  ['mon', 'traps', 'loot', 'furn'].forEach(k => { const el = $('#dg' + k); if (el) o[k] = el.checked; });
  UI.dg = o;
  shapes().forEach(h => write('tokens/' + h.id, 'delete')); UI.fogUndo = [];
  const others = toks().filter(t => t.kind !== 'pc').length + props().length;
  if (others && d.v !== 'yes') { UI.confirm = 'dungeon'; render(); return; }
  UI.confirm = null;
  const G = genDungeonMap(o); if (G.rooms.length < 2) return toast('That came out too small. Try again.');
  toks().filter(t => t.kind !== 'pc').forEach(t => write('tokens/' + t.id, 'delete')); props().forEach(p => write('tokens/' + p.id, 'delete'));
  if (inCombat()) write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1 } });
  const rooms = G.rooms.slice().sort((a, b) => (a.x + a.y) - (b.x + b.y));
  const lvl = partyLevel(); const toPlace = [], propsOut = [], notes = [];
  const occ = new Set(); const cellsOf = r => { const out = []; for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) out.push([i, j]); return out; };
  const freeIn = (r, n) => cellsOf(r).filter(([x, y]) => !occ.has(x + ',' + y)).sort(() => Math.random() - 0.5).slice(0, n);
  const edgeIn = r => cellsOf(r).filter(([x, y]) => (x === r.x || x === r.x + r.w - 1 || y === r.y || y === r.y + r.h - 1) && !occ.has(x + ',' + y)).sort(() => Math.random() - 0.5)[0];
  const addProp = (k, x, y, ex) => { const def = libDef(k); propsOut.push(Object.assign(makeProp(def, x, y), ex || {})); const [w, h] = [def.w, def.h]; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) occ.add((x + i) + ',' + (y + j)); };
  const out = rooms.map((r, idx) => {
    const R1 = { i: idx + 1, x: r.x, y: r.y, w: r.w, h: r.h, note: '' }; const bits = [];
    if (idx === 0) { const c = edgeIn(r); if (c) addProp('stairsUp', c[0], c[1]); bits.push('Entrance. The stairs lead back up.'); R1.note = bits.join(' '); return R1; }
    if (idx === rooms.length - 1) { const c = edgeIn(r); if (c) addProp('stairsDown', c[0], c[1]); bits.push('Stairs lead deeper down.'); }
    // room contents by the book's stocking table (Part 8): empty, unguarded treasure, monster, monster with treasure, special, trap, trap with treasure
    const d = R.die(100), kind = d <= 16 ? 'empty' : d <= 20 ? 'unguarded' : d <= 60 ? 'monster' : d <= 84 ? 'monsterT' : d <= 88 ? 'special' : d <= 96 ? 'trap' : 'trapT';
    let lootKinds = null; // what to roll for this room's treasure
    if ((kind === 'monster' || kind === 'monsterT') && o.mon) {
      const mon = pickMonsters(o.theme, lvl); const spots = freeIn(r, mon.count); let first = null;
      spots.forEach(([x, y]) => { const t = mon.make(); t.x = x; t.y = y; t.hidden = true; t.side = 'enemy'; toPlace.push(t); occ.add(x + ',' + y); if (!first) first = t; });
      bits.push(spots.length + ' × ' + mon.name + ' (placed, hidden).');
      if (kind === 'monsterT') { const mm = first && first.mi != null ? BD.monsters[first.mi] : null; const tt = BR.parseTT(mm ? mm.tt : ''); lootKinds = tt.lair.length ? tt.lair : ['u' + lvl]; }
    } else if ((kind === 'trap' || kind === 'trapT') && o.traps) {
      const k = ['pit', 'spikes', 'plate'][R.die(3) - 1]; const c = freeIn(r, 1)[0];
      if (c) { addProp(k, c[0], c[1], { note: k === 'pit' ? '10\' pit: Reflexes & Poison save (DEX bonus added) or fall for 1d6 damage.' : k === 'spikes' ? 'Spikes spring up: Reflexes & Poison save or take 1d6.' : 'Pressure plate: sets off something nasty (a dart, a falling block, an alarm).' }); bits.push('A hidden ' + PL[k].n.toLowerCase() + '.'); }
      if (kind === 'trapT') lootKinds = ['u' + lvl];
    } else if (kind === 'special' && o.furn) {
      const k = ['altar', 'statue', 'well', 'coffin', 'bookshelf'][R.die(5) - 1]; const c = k === 'altar' || k === 'bookshelf' ? (r.w >= 3 ? [r.x + Math.floor((r.w - 2) / 2), r.y] : null) : freeIn(r, 1)[0];
      if (c) { addProp(k, c[0], c[1]); bits.push('Something odd: ' + PL[k].n.toLowerCase() + '.'); }
    } else if (kind === 'unguarded') lootKinds = ['u' + lvl];
    else bits.push('Empty, or so it seems.');
    if (lootKinds && o.loot) { const c = edgeIn(r); if (c) {
      const lt = { gold: 0, items: [] }, labels = [];
      lootKinds.forEach(k => { const x = rollLoot(k); lt.gold += x.gold; lt.items = lt.items.concat(x.items); labels.push(x.label); });
      addProp(R.die(3) === 1 ? 'treasure' : 'chest', c[0], c[1], { loot: lt, locked: R.die(4) === 1 });
      bits.push('Treasure (' + labels.join(', ') + '): ' + lt.gold.toLocaleString() + ' gp in coins' + (lt.items.length ? '; ' + lt.items.map(i => i.n).join('; ') : '') + '.'); } }
    if (o.furn && r.w * r.h >= 20 && R.die(3) === 1) { [[r.x + 1, r.y + 1], [r.x + r.w - 2, r.y + 1], [r.x + 1, r.y + r.h - 2], [r.x + r.w - 2, r.y + r.h - 2]].forEach(([x, y]) => { if (!occ.has(x + ',' + y)) addProp('pillar', x, y); }); }
    else if (o.furn && R.die(3) === 1) { const set = [['barrel', 'crate', 'sack'], ['bones', 'skeleton', 'urn'], ['torch', 'cellCot', 'manacles'], ['bookStack', 'scrolls', 'lectern'], ['cauldron', 'potsPans', 'bucket'], ['rubble', 'crack', 'mushrooms'], ['weaponPile', 'armorStand', 'dummy']][R.die(7) - 1].filter(k => PL[k]); freeIn(r, 1 + R.die(2)).forEach(([x, y], i) => { const k = set[i % set.length]; if (k && (PL[k].w || 1) === 1 && (PL[k].h || 1) === 1) addProp(k, x, y); }); }
    R1.note = bits.join(' ');
    return R1;
  });
  seenLocal = null;
  { const oi = mapImg(); setTimeout(() => releaseImg(oi), 50); }
  { const pool = ['f', 'f', 't', 'r', 'x', 'w', 'f', 'x', 't']; const cc = G.cells.split('');
    rooms.forEach((r, i) => { const k = i === 0 ? 'f' : pool[R.die(pool.length) - 1]; if (k === 'f') return; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (cc[y * G.w + x] === '.') cc[y * G.w + x] = k; });
    G.cells = cc.join(''); }
  // ceilings: corridors are 10 ft; rooms vary, and the bigger the room the taller it tends to be
  const ceil = '1'.repeat(G.w * G.h).split(''); rooms.forEach(r => { const a = r.w * r.h, roll = Math.random(); const ft = a >= 40 ? (roll < .3 ? 2 : roll < .7 ? 3 : roll < .9 ? 5 : 9) : a >= 20 ? (roll < .45 ? 1 : roll < .85 ? 2 : 3) : (roll < .75 ? 1 : 2);
    for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) ceil[j * G.w + i] = String(ft); });
  write('table/main', 'update', { map: { w: G.w, h: G.h, cells: G.cells, ceil: ceil.join(''), theme: 'bright', name: 'Random dungeon', rooms: out, img: null, segs: null, dopen: null, lights: null }, fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1, on: true, range: fogCfg().range == null || +fogCfg().range === 60 || +fogCfg().range === 10 ? -1 : fogCfg().range } });
  staticKey = ''; UI.cs = 0; UI.zoomed = false;
  // party to the entrance
  const ent = rooms[0]; const free = cellsOf(ent).filter(([x, y]) => !occ.has(x + ',' + y));
  toks().filter(t => t.kind === 'pc').forEach((t0, i) => { const c = free[i % free.length]; if (!c) return; const t = clone(t0); t.x = c[0]; t.y = c[1]; saveTok(t0, t); });
  toPlace.forEach((t, i) => nickname(t, toPlace.slice(0, i)));
  toPlace.forEach(t => { t.id = R.uid(); putTok(t); });
  propsOut.forEach(p => { p.id = R.uid(); putTok(p); });
  addLog({ k: 'sys', head: 'A new dungeon: ' + out.length + ' rooms.' });
  addLog({ k: 'roll', head: 'Dungeon key (only you see this)', lines: out.map(r => r.i + '. ' + r.w + '×' + r.h + ' · ' + r.note), cls: '', secret: true });
  if (UI.tab !== 'maps') UI.tab = 'dm'; render();
};
function dungeonDMHtml() {
  const o = Object.assign(dgDefaults(), UI.dg || {});
  const sel = (k, opts) => '<select id="dg' + k + '" data-c="dg' + k + '" style="width:auto">' + opts.map(([v, n]) => '<option value="' + v + '"' + (o[k] === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>';
  const chk = (k, n) => '<label class="pick" style="padding:4px 8px"><input type="checkbox" id="dg' + k + '" data-c="dg' + k + '"' + (o[k] ? ' checked' : '') + '>' + n + '</label>';
  let h = '<h2>Random dungeon</h2><div class="grid2">' +
    '<label class="f">Size ' + sel('size', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]) + '</label>' +
    '<label class="f">Rooms ' + sel('rooms', [['sparse', 'Few'], ['normal', 'Some'], ['dense', 'Many']]) + '</label>' +
    '<label class="f">Corridors ' + sel('corr', [['labyrinth', 'Labyrinth'], ['winding', 'Winding'], ['straight', 'Straight']]) + '</label>' +
    '<label class="f">Dead ends ' + sel('dead', [['keep', 'Keep them'], ['some', 'Remove some'], ['all', 'Remove all']]) + '</label>' +
    '<label class="f">Secret doors ' + sel('secret', [['none', 'None'], ['some', 'Some'], ['many', 'Many']]) + '</label>' +
    '<label class="f">Inhabitants ' + sel('theme', [['mixed', 'Mixed'], ['humanoid', 'Humanoids'], ['undead', 'Undead'], ['vermin', 'Vermin'], ['beasts', 'Beasts']]) + '</label></div>';
  h += '<div class="row" style="margin-top:6px;flex-wrap:wrap">' + chk('mon', 'Monsters') + chk('traps', 'Traps') + chk('loot', 'Treasure') + chk('furn', 'Furnishings') + '</div>';
  h += UI.confirm === 'dungeon' ? '<div class="row" style="margin-top:8px"><button class="btn sm pri" data-a="dgGen" data-v="yes">Replace the map, monsters and props?</button><button class="btn sm" data-a="dgCancel">Cancel</button></div>' : '<div class="row" style="margin-top:8px"><button class="btn pri" data-a="dgGen">Generate dungeon</button></div>';
  h += '<p class="small muted" style="margin:6px 0 0">Monsters come from the current rules\' bestiary, matched to the party\'s level, and start hidden. The party starts in room 1. Room numbers and secret doors (S) show only in DM view; the full key goes to your private log. Fog of war is switched on so the party explores room by room. Click a door to open or close it; click a secret door to reveal it.</p>';
  const rooms = (ST.table && ST.table.map && ST.table.map.rooms) || [];
  if (rooms.length) h += '<details style="margin-top:8px"><summary>Room key (' + rooms.length + ' rooms)</summary><ol class="small" style="margin:6px 0 0;padding-left:22px">' + rooms.map(r => '<li>' + esc(r.note || '') + '</li>').join('') + '</ol></details>';
  return h;
}
A.dgCancel = () => { UI.confirm = null; render(); };

A.dmSub = d => { UI.dmSub = d.v; render(); const el = $('#p-dm'); if (el) el.scrollTop = 0; };
// a Basic Fantasy monster, set up for whichever rules the table uses
function mkMon(mi, o) { const t = BR.monster(mi, o); return tntOn() ? BR.CL.monster(t) : t; }
function bfMonList() {
  const q = (UI.monFind || '').trim().toLowerCase(), src = UI.monSrc || 'all';
  return BD.monsters.map((m, i) => ({ m, i })).filter(({ m }) => (src === 'all' || m.src === src) && (!q || m.n.toLowerCase().includes(q)));
}
function bfMonOptions() {
  const L = bfMonList();
  if (!L.length) return '<option value="">No creatures match</option>';
  if (!L.some(({ i }) => UI.monKey === 'b:' + i)) UI.monKey = 'b:' + L[0].i;
  return L.map(({ m, i }) => '<option value="b:' + i + '"' + (UI.monKey === 'b:' + i ? ' selected' : '') + '>' + esc(m.n) + (tntOn() ? (I => ' (HD ' + esc(m.hds.replace(/\s*\(.*$/, '')) + ' · Mettle ' + I.mettle + ' · Def ' + I.def + ' · Wear ' + I.wear + ')')(BR.CL.monInfo(m)) : ' (HD ' + esc(m.hds.replace(/\s*\(.*$/, '')) + ', AC ' + m.ac + ')') + (m.src === 'fg' ? ' · Field Guide' : '') + '</option>').join('');
}
function bfMonFilterHtml() {
  const src = UI.monSrc || 'all', n = bfMonList().length;
  return '<div><div class="seg" role="group" aria-label="Bestiary source" style="display:flex">' + [['all', 'All books'], ['core', 'Core rules'], ['fg', 'Field Guide']].map(([k, t]) => '<button data-a="monSrc" data-v="' + k + '" aria-pressed="' + (src === k) + '" style="flex:1">' + t + '</button>').join('') + '</div><div class="row" style="margin-top:6px"><input type="search" id="monFind" data-c="monFind" placeholder="Search ' + BD.monsters.length + ' creatures…" value="' + esc(UI.monFind || '') + '" style="flex:1" aria-label="Search creatures"><span class="small muted">' + n + ' shown</span></div></div>';
}
A.monSrc = d => { UI.monSrc = d.v; render(); };
/* ================= storytelling: handouts & recaps ================= */
const handouts = () => Object.values(ST.tokens).filter(t => t.kind === 'handout').sort((a, b) => (a.t || 0) - (b.t || 0));
const hoForMe = h => ST.owner || h.to === 'all' || (Array.isArray(h.to) && h.to.includes(ST.uid));
const HO_KEY = 'ttg-ho-seen:' + location.pathname;
let hoSeen = {}; try { hoSeen = JSON.parse(localStorage.getItem(HO_KEY) || '{}'); } catch (e) { hoSeen = {}; }
const hoMark = h => { hoSeen[h.id] = h.shown || 0; try { localStorage.setItem(HO_KEY, JSON.stringify(hoSeen)); } catch (e) { /* storage unavailable */ } };
function handoutImg(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const max = 1000, k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let q = .85, out = c.toDataURL('image/jpeg', q); while (out.length > 380000 && q > .35) { q -= .1; out = c.toDataURL('image/jpeg', q); }
      res(out);
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    im.src = url;
  });
}
function handoutDMHtml() {
  const f = UI.hoForm || (UI.hoForm = { title: '', text: '', img: '', to: 'all' });
  const pcs = allToks().filter(t => t.kind === 'pc' && t.owner);
  let h = '<h2>Handouts</h2><p class="small muted" style="margin:0 0 6px">Letters, notes, riddles, maps: anything you want to put in the players\' hands. It pops up on their screens, and they can reread it later from the Log tab.</p>';
  h += '<label class="f">Title<input type="text" id="hoTitle" data-c="hoTitle" value="' + esc(f.title) + '" maxlength="80" placeholder="e.g. A letter sealed with black wax"></label>';
  h += '<label class="f" style="margin-top:6px">Text<textarea id="hoText" data-c="hoText" rows="5" maxlength="4000" placeholder="What does it say?">' + esc(f.text) + '</textarea></label>';
  h += '<div class="row" style="margin-top:6px"><label class="btn sm" style="cursor:pointer">' + (f.img ? 'Change picture' : 'Add a picture') + '<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-c="hoImg" hidden></label>' + (f.img ? '<img src="' + f.img + '" alt="Handout picture" style="height:48px;border-radius:4px"><button class="btn sm" data-a="hoImgX">Remove picture</button>' : '') + '</div>';
  h += '<h3>Who gets it</h3><div class="row" style="flex-wrap:wrap"><label class="pick" style="padding:4px 8px"><input type="checkbox" data-c="hoAll"' + (f.to === 'all' ? ' checked' : '') + '>Everyone</label>' + (f.to === 'all' ? '' : pcs.map(t => '<label class="pick" style="padding:4px 8px"><input type="checkbox" data-c="hoTo" value="' + esc(t.owner) + '"' + ((f.to || []).includes(t.owner) ? ' checked' : '') + '>' + esc(t.name) + '</label>').join('') + (pcs.length ? '' : '<span class="small muted">No player has claimed a character yet.</span>')) + '</div>';
  h += '<div class="row" style="margin-top:8px"><button class="btn pri" data-a="hoSend">Show to ' + (f.to === 'all' ? 'everyone' : 'the chosen players') + '</button>' + (f.title || f.text || f.img ? '<button class="btn sm" data-a="hoClear">Clear</button>' : '') + '</div>';
  const L = handouts();
  if (L.length) h += '<h3>Shared so far</h3><div class="log">' + L.slice().reverse().map(x => '<div class="le" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:140px"><b>' + esc(x.title || 'Untitled') + '</b><span class="l" style="display:block">' + (x.to === 'all' ? 'Everyone' : esc(toks().filter(t => (x.to || []).includes(t.owner)).map(t => t.name).join(', ') || 'chosen players')) + '</span></span><button class="btn sm" data-a="hoOpen" data-id="' + esc(x.id) + '">View</button><button class="btn sm" data-a="hoAgain" data-id="' + esc(x.id) + '">Show again</button><button class="btn sm" data-a="hoDel" data-id="' + esc(x.id) + '" aria-label="Delete handout">Delete</button></div>').join('') + '</div>';
  return h;
}
function hoChange(el) {
  const k = el.dataset.c, f = UI.hoForm || (UI.hoForm = { title: '', text: '', img: '', to: 'all' });
  if (k === 'hoTitle') { f.title = el.value.slice(0, 80); return true; }
  if (k === 'hoText') { f.text = el.value.slice(0, 4000); return true; }
  if (k === 'hoAll') { f.to = el.checked ? 'all' : []; render(); return true; }
  if (k === 'hoTo') { const s = new Set(Array.isArray(f.to) ? f.to : []); if (el.checked) s.add(el.value); else s.delete(el.value); f.to = [...s]; render(); return true; }
  if (k === 'hoImg') { const file = el.files && el.files[0]; if (!file) return true; handoutImg(file).then(u => { f.img = u; render(); }).catch(() => toast('That picture couldn\'t be read.')); return true; }
  return false;
}
A.hoImgX = () => { UI.hoForm.img = ''; render(); };
A.hoClear = () => { UI.hoForm = { title: '', text: '', img: '', to: 'all' }; render(); };
A.hoSend = () => {
  const f = UI.hoForm || {}; const ti = $('#hoTitle'), tx = $('#hoText'); if (ti) f.title = ti.value.slice(0, 80); if (tx) f.text = tx.value.slice(0, 4000);
  if (!f.title.trim() && !f.text.trim() && !f.img) return toast('Write something or add a picture first.');
  if (f.to !== 'all' && !(f.to || []).length) return toast('Pick who gets it.');
  const now = Date.now(); const h = { kind: 'handout', id: R.uid(), title: f.title.trim() || 'A handout', text: f.text, img: f.img || '', to: f.to === 'all' ? 'all' : f.to.slice(), t: now, shown: now };
  putTok(h); hoMark(h);
  addLog({ k: 'sys', head: '📜 ' + (h.to === 'all' ? 'The DM shares a handout: ' : 'The DM passes a private handout to ' + toks().filter(t => h.to.includes(t.owner)).map(t => t.name).join(', ') + ': ') + h.title });
  UI.hoForm = { title: '', text: '', img: '', to: f.to }; render(); toast('Handout shared.');
};
A.hoAgain = d => { const h0 = tok(d.id); if (!h0) return; const h = clone(h0); h.shown = Date.now(); saveTok(h0, h); hoMark(h); addLog({ k: 'sys', head: '📜 The DM shows the handout again: ' + h.title }); };
A.hoDel = d => { const h = tok(d.id); if (!h) return; write('tokens/' + h.id, 'delete'); render(); };
A.hoOpen = d => { UI.hoShow = d.id; renderHandout(); };
A.hoList = () => { UI.hoShow = 'list'; renderHandout(); };
A.hoClose = () => { const h = tok(UI.hoShow); if (h) hoMark(h); UI.hoShow = null; renderHandout(); };
// pop new handouts on players' screens
function pendingHandout() { if (ST.owner) return null; return handouts().find(h => hoForMe(h) && (h.shown || 0) > (hoSeen[h.id] || 0)); }
function renderHandout() {
  const el = $('#ho'); if (!el) return;
  if (!UI.hoShow) { const p = pendingHandout(); if (p) UI.hoShow = p.id; }
  if (!UI.hoShow) { el.hidden = true; el.innerHTML = ''; return; }
  let h;
  if (UI.hoShow === 'list') {
    const L = handouts().filter(hoForMe);
    h = '<div class="sheet" style="width:min(560px,100%)"><header><h2>Handouts</h2><button class="btn sm" data-a="hoClose">Close</button></header><div class="ccbody">' + (L.length ? '<div class="log">' + L.slice().reverse().map(x => '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1"><b>' + esc(x.title) + '</b></span><button class="btn sm" data-a="hoOpen" data-id="' + esc(x.id) + '">Read</button></div>').join('') + '</div>' : '<p class="muted">Nothing yet. When the DM shares a letter, note or map, it lands here.</p>') + '</div></div>';
  } else {
    const x = tok(UI.hoShow); if (!x) { UI.hoShow = null; el.hidden = true; return; }
    h = '<div class="parch" role="document"><button class="btn sm parchx" data-a="hoClose" aria-label="Close handout">Close</button><h2>' + esc(x.title) + '</h2>' + (x.img ? '<img src="' + x.img + '" alt="' + esc(x.title) + '">' : '') + (x.text ? '<div class="parchtext">' + esc(x.text).replace(/\n/g, '<br>') + '</div>' : '') + '</div>';
  }
  if (el.dataset.k !== UI.hoShow + ':' + h.length) { el.innerHTML = h; el.dataset.k = UI.hoShow + ':' + h.length; }
  el.hidden = false;
}

/* ---------- session recap ---------- */
const RC = { text: '', busy: false, err: '', range: 'last', ctl: null };
function transcript(since) {
  const L = ST.log.filter(e => !e.secret && (e.t || 0) >= since);
  return L.map(e => {
    if (e.k === 'roll' || e.k === 'dice') return '- ' + e.head;
    if (e.k === 'sys') return '- ' + e.head;
    if (e.k === 'narr') return 'Narrator: ' + e.text;
    return (e.who || '?') + ': ' + e.text;
  }).join('\n').slice(-14000);
}
function recapSince() {
  const T = ST.table || {}; const now = Date.now();
  if (RC.range === 'last') return T.recapAt || 0;
  if (RC.range === '3h') return now - 3 * 3600e3;
  return 0;
}
function whoDesc(t) { if (!t) return ''; if (t.kind === 'pc' && isB(t)) return BR.RACES[t.race].n.toLowerCase() + ' ' + BR.CLASSES[t.cls].n.toLowerCase(); return t.kind === 'monster' ? 'creature' : 'person'; }
async function writeRecap() {
  if (!SC.sample) { RC.err = 'To write summaries, add your Anthropic API key under Play online (top right).'; renderNar(); return; }
  const tr = transcript(recapSince());
  if (tr.split('\n').length < 3) { RC.err = 'There isn\'t enough in the log for that stretch of time yet.'; renderNar(); return; }
  if (RC.ctl) RC.ctl.abort();
  const ctl = new AbortController(); RC.ctl = ctl; RC.busy = true; RC.err = ''; RC.text = ''; renderNar();
  const camp = (ST.table && ST.table.campaign && ST.table.campaign.name) || 'the campaign';
  const party = toks().filter(t => t.kind === 'pc').map(t => t.name + ' (' + whoDesc(t) + ')').join('; ');
  const prompt = 'You are the chronicler for a tabletop fantasy roleplaying campaign called "' + camp + '". Below is everything typed into the table\'s chat for a stretch of play, in order: what people said, dice results and game events.\n\nThe party: ' + (party || 'unknown') + '.\n\nCHAT LOG:\n' + tr + '\n\nRetell this session as a story, the way a bard would recount it, in the past tense, for the players to read before the next game.\n- No game mechanics at all: never mention dice, rolls, numbers, hit points, damage totals, Armor Class, initiative, rounds, turns, saving throws, morale checks or rules. Turn every result into what happened in the world: a hit is a blow that lands (a cleaving axe, a blade biting home), a miss is a swing that goes wide or is dodged, heavy damage is a grievous wound, a creature reduced to nothing falls dead or collapses, a failed morale check is a creature losing its nerve and fleeing for its life, a failed save is a spell taking hold, a successful one is the creature shrugging it off.\n- When a player described how their character acted (an uppercut with the axe, a war cry, a taunt), use their words and imagery for that moment. Otherwise describe each action plainly and vividly in keeping with the weapon or spell named.\n- Keep the story faithful: every event, character, creature, place and outcome must come from the log, in the order it happened. You may add atmosphere and sensory color (the clatter of mandibles, torchlight on wet stone), but do not invent new events, names, items or dialogue that the log doesn\'t support.\n- Use the characters\' names. Write in flowing paragraphs, no lists or headings, no more than about 350 words unless the session was long.\n- End with a short paragraph beginning "Still unresolved:" for any open threads, written in the same storytelling voice, and leave it out if there are none.\n- Reply with just the story.';
  try {
    const { text } = await SC.sample(prompt, { signal: ctl.signal, modelTier: 'quick', cache: false, onText: ({ text }) => { if (RC.ctl === ctl) { RC.text = text; renderNar(); } } });
    if (RC.ctl !== ctl) return; RC.text = text.trim();
  } catch (e) {
    if (RC.ctl !== ctl) return;
    if (e && e.code === 'cancelled') RC.text = e.text || '';
    else if (e && ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(e.code)) RC.err = 'Claude isn\'t allowed for this page. Allow it when asked.';
    else if (e && e.code === 'rate_limited') RC.err = 'Claude is busy or you\'ve hit a usage limit. Try again shortly.';
    else RC.err = 'Couldn\'t write the recap just now. Try again.';
  }
  RC.busy = false; RC.ctl = null; renderNar();
}
function recapHtml() {
  let h = '<h2 style="margin-top:4px">Session summary</h2><p class="small muted" style="margin:0 0 6px">At the end of a session, Claude reads the chat (what was said, the rolls and events) and retells it as a story, with no dice or rules talk: hits become blows that land, a failed morale check becomes a monster fleeing. Describe your actions in the chat (\'Dvalon brings his axe up in a brutal uppercut\') and the story uses your words. You can edit it, save it to the Journal, or share it with the players.</p>';
  h += '<div class="seg" role="group" aria-label="Recap covers" style="display:flex">' + [['last', ST.table && ST.table.recapAt ? 'Since the last recap' : 'The whole log'], ['3h', 'Last 3 hours'], ['all', 'Everything']].filter((x, i, a) => !(x[0] === 'all' && !(ST.table && ST.table.recapAt))).map(([k, n]) => '<button data-a="rcRange" data-v="' + k + '" aria-pressed="' + (RC.range === k) + '" style="flex:1">' + n + '</button>').join('') + '</div>';
  h += '<div class="row" style="margin-top:8px"><button class="btn pri" data-a="rcWrite"' + (RC.busy ? ' disabled' : '') + '>' + (RC.busy ? 'Writing…' : RC.text ? 'Write it again' : 'Write a summary') + '</button>' + (RC.busy ? '<button class="btn sm" data-a="rcStop">Stop</button>' : '') + '</div>';
  { const last = Object.values(ST.jr || {}).filter(j => j.k === 'sess' && j.text).sort((a, b) => (b.t || 0) - (a.t || 0))[0];
    h += '<h3>Start of a session</h3><div class="row" style="flex-wrap:wrap;align-items:center;gap:6px"><button class="btn sm pri" data-a="prevOn"' + (last || RC.text ? '' : ' disabled') + '>📜 Show "Previously on…" to everyone</button><span class="small muted">' + (last ? 'Uses the last saved session (' + esc(fmtDate(last.t)) + ')' : RC.text ? 'Uses the summary below' : 'Save a session summary to the Journal first') + '</span></div>'; }
  if (RC.err) h += '<p class="small" style="color:#f3a08f;margin:6px 0 0">' + esc(RC.err) + '</p>';
  if (RC.text || RC.busy) {
    h += '<textarea id="rcText" data-c="rcText" rows="9" style="margin-top:8px;width:100%" aria-label="Recap text">' + esc(RC.text) + '</textarea>';
    if (!RC.busy) h += '<div class="row" style="margin-top:6px;flex-wrap:wrap"><button class="btn sm pri" data-a="rcShare">Share with players as a handout</button><button class="btn sm" data-a="jrRecap">Save to Journal</button><button class="btn sm" data-a="rcPost">Post to the log</button><button class="btn sm" data-a="rcCopy">Copy</button></div>';
  }
  return h;
}
A.prevOn = () => { if (!isDM()) return; const last = Object.values(ST.jr || {}).filter(j => j.k === 'sess' && j.text).sort((a, b) => (b.t || 0) - (a.t || 0))[0]; const text = (last && last.text) || RC.text; if (!text) return toast('Save a session summary first.');
  write('table/main', 'update', { cine: { id: R.uid(), t: Date.now(), title: 'Previously on…', camp: (ST.table.campaign || {}).name || '', text: text.slice(0, 6000) } }); };
A.rcRange = d => { RC.range = d.v; renderNar(); };
A.rcWrite = () => writeRecap();
A.rcStop = () => { if (RC.ctl) RC.ctl.abort(); };
const rcBody = () => { const t = $('#rcText'); if (t) RC.text = t.value; return RC.text.trim(); };
A.rcShare = () => { const txt = rcBody(); if (!txt) return; const camp = ST.table && ST.table.campaign && ST.table.campaign.name; const now = Date.now(); const h = { kind: 'handout', id: R.uid(), title: 'Previously' + (camp ? ' in ' + camp : '') + '…', text: txt, img: '', to: 'all', t: now, shown: now }; putTok(h); hoMark(h); write('table/main', 'update', { recapAt: now }); addLog({ k: 'sys', head: '📜 The DM shares the session recap.' }); toast('Recap shared.'); };
A.rcPost = () => { const txt = rcBody(); if (!txt) return; addLog({ k: 'narr', text: txt }); write('table/main', 'update', { recapAt: Date.now() }); toast('Posted to the log.'); };
A.rcCopy = () => { const txt = rcBody(); try { navigator.clipboard.writeText(txt); toast('Copied.'); } catch (e) { toast('Select the text and copy it.'); } };

/* ---------- speech helpers ---------- */
A.speakAs = d => { const sel = $('#speakAs'); if (!sel) return; const v = (tok(d.id) || {}).kind === 'pc' ? 'say:' + d.id : 'npc:' + d.id; if ([...sel.options].some(o => o.value === v)) sel.value = v; const say = $('#say'); if (say) { say.focus(); say.placeholder = 'Speak as ' + ((tok(d.id) || {}).name || '') + '… (start with /e for an action)'; } };

/* ================= players: loot, spotlight, luck ================= */
const sysNow = () => 'bf';
const LOOT_5E = ['Potion of Healing (2d4+2)', 'a silver ring set with a moonstone (50 gp)', 'a jeweled dagger hilt (75 gp)', 'a pouch of garnets (100 gp)', 'a tarnished gold locket (25 gp)', 'a scroll case holding a faded map', 'a vial of antitoxin', 'a fine silk cloak (15 gp)', 'an ivory dice set (10 gp)', 'a brass compass that always points to the nearest water', 'a carved bone flute (5 gp)', 'a sealed letter bearing a noble crest', 'a silvered short sword', 'Potion of Climbing', 'a bag of 50 ball bearings', 'a pearl the size of a thumbnail (100 gp)', 'an engraved silver goblet (30 gp)', 'a book of forgotten prayers', 'Spell Scroll (1st level)', 'a set of thieves\' tools'];
const GEMS = ['a polished agate (10 gp)', 'a bloodstone (50 gp)', 'a small pearl (100 gp)', 'a piece of amber (100 gp)', 'a gold signet ring (50 gp)', 'a silver chalice (75 gp)', 'an onyx (50 gp)', 'a jade figurine (150 gp)'];
const pickOne = a => a[Math.floor(Math.random() * a.length)];
function rollLoot(kind) { // kind: 'u<level>' (unguarded, by dungeon level) or a Treasure Type letter A-V
  kind = kind || ('u' + Math.max(1, partyLevel()));
  const t = /^u\d+$/.test(kind) ? BR.unguarded(+kind.slice(1)) : BR.treasure(kind);
  const L = BR.treasureLoot(t, R.uid);
  const label = /^u/.test(kind) ? 'unguarded treasure, dungeon level ' + kind.slice(1) : 'Treasure Type ' + kind;
  const curses = L.items.filter(i => i.cursed).map(i => i.n + (i.curseNote ? ' (' + i.curseNote + ')' : ' (cursed)'));
  return { gold: L.gold, items: L.items, label, coinTxt: L.coinTxt, curses, value: Math.round(BR.treasureValue(t)) };
}
function lootSummary(r) { return 'Rolled ' + r.label + ': ' + (r.coinTxt.length ? r.coinTxt.join(', ') + ' (worth ' + r.gold.toLocaleString() + ' gp)' : 'no coins') + (r.items.length ? '; ' + r.items.map(i => i.n).join('; ') : '') + (r.curses.length ? '. Cursed: ' + r.curses.join('; ') : '') + '.'; }
const TT_OPTS = () => '<optgroup label="Unguarded (by dungeon level)">' + [1, 2, 3, 4, 6, 8].map(l => '<option value="u' + l + '"' + (('u' + Math.max(1, Math.min(8, partyLevel()))) === 'u' + l ? ' selected' : '') + '>Unguarded, level ' + (l === 4 ? '4-5' : l === 6 ? '6-7' : l === 8 ? '8+' : l) + '</option>').join('') + '</optgroup>' +
  '<optgroup label="Lair treasure">' + 'ABCDEFGHIJKLMNO'.split('').map(k => '<option value="' + k + '">Type ' + k + (k === 'H' ? ' (dragon hoard)' : '') + '</option>').join('') + '</optgroup>' +
  '<optgroup label="Carried by individuals">' + 'PQRSTUV'.split('').map(k => '<option value="' + k + '">Type ' + k + '</option>').join('') + '</optgroup>';
// give an item to a character in whichever rules they use
function giveItem(t, li) {
  const d = Object.assign({}, li.data || {}); if (!d.n) d.n = li.n;
  if (isB(t)) { const it = BR.newItem(Object.assign({ kind: 'gear', wt: 1 }, d)); if (it.kind === 'armor') it.off = true; const ex = (it.kind === 'ammo' || it.kind === 'gear') && t.items.find(o => o.kind === it.kind && o.n === it.n); if (ex) ex.qty = (ex.qty | 0 || 1) + (it.qty | 0 || 1); else t.items.push(it); BR.refresh(t); return ''; }
  if (isC(t)) { const src = d.spell || d.kind || d.dmg || d.armor || d.uses ? d : parseItemText(d.n); const it = CR.makeItem(Object.assign({}, src, { n: src.n || d.n })); if (CR.slotsUsed(t) + CR.slotsOf(it) > 10) return 'no room'; t.items.push(it); CR.checkLoad(t); return ''; }
  (t.bag = t.bag || []).push({ id: R.uid(), n: d.n }); return '';
}
const LOOTABLE = /chest|treasure|coffin|crate|barrel|sarcoph|urn|box|bag|pile|altar|bookshelf/i;
function lootHtml(p) {
  const L = p.loot || { gold: 0, items: [] };
  let h = '<h3>Contents</h3>';
  h += '<div class="row" style="flex-wrap:wrap"><label class="small">Gold <input type="number" id="lootGold" data-c="lootGold" min="0" value="' + (L.gold | 0) + '" style="width:90px"></label><select id="lootTT" aria-label="Treasure to roll">' + TT_OPTS() + '</select><button class="btn sm" data-a="lootRoll">Roll treasure</button>' + sw(p.locked, 'lootLock', 'Locked') + '</div>';
  h += (L.items || []).length ? '<ul class="small" style="margin:6px 0 0;padding-left:18px">' + L.items.map(i => '<li>' + esc(i.n) + ' <button class="btn sm" data-a="lootRm" data-id="' + esc(i.id) + '" aria-label="Remove ' + esc(i.n) + '">×</button></li>').join('') + '</ul>' : '<p class="small muted" style="margin:6px 0 0">Nothing inside yet.</p>';
  h += '<div class="row" style="margin-top:6px"><input type="text" id="lootAdd" placeholder="Add an item, e.g. a silver key" style="flex:1"><button class="btn sm" data-a="lootAdd">Add</button></div>';
  h += '<p class="small muted" style="margin:6px 0 0">A player whose character stands next to it can click it to open it and take what\'s inside.</p>';
  return h;
}
const lootEdit = fn => { const p0 = tok(UI.prop); if (!p0) return; const p = clone(p0); p.loot = p.loot || { gold: 0, items: [] }; fn(p); saveTok(p0, p); render(); };
A.lootRoll = () => { const el = $('#lootTT'), r = rollLoot(el ? el.value : ''); lootEdit(p => { p.loot.gold = (p.loot.gold | 0) + r.gold; p.loot.items = (p.loot.items || []).concat(r.items); }); addLog({ k: 'sys', head: '🔒 ' + lootSummary(r) + ' (only the DM sees this)', dm: true }); };
A.lootLock = () => lootEdit(p => { p.locked = !p.locked; });
A.lootRm = d => lootEdit(p => { p.loot.items = p.loot.items.filter(i => i.id !== d.id); });
A.lootAdd = () => { const el = $('#lootAdd'); const v = el && el.value.trim(); if (!v) return; lootEdit(p => { p.loot.items.push({ id: R.uid(), n: v.slice(0, 80), data: {} }); }); };
function lootChange(el) { if (el.dataset.c === 'lootGold') { lootEdit(p => { p.loot.gold = Math.max(0, Math.round(+el.value || 0)); }); return true; } return false; }
// player side: open a container
function tryOpen(p, s0) {
  if (!s0 || !canCtl(s0)) return false;
  if (!(p.loot || LOOTABLE.test(p.n))) return false;
  const [w, h] = propDims(p);
  const near = R.gap(s0, { x: p.x, y: p.y, sz: Math.max(w, h) }) <= 1 || R.cells(s0).some(([x, y]) => x >= p.x - 1 && x <= p.x + w && y >= p.y - 1 && y <= p.y + h);
  if (!near) { toast('Move next to the ' + p.n.toLowerCase() + ' first.'); return true; }
  if (p.locked) { toast('The ' + p.n.toLowerCase() + ' is locked.'); addLog({ k: 'sys', head: s0.name + ' tries the ' + p.n.toLowerCase() + ': it\'s locked.' }); return true; }
  if (!p.openedBy) { const p2 = clone(p); p2.openedBy = s0.id; saveTok(p, p2); addLog({ k: 'sys', head: s0.name + ' opens the ' + p.n.toLowerCase() + '.' }); }
  UI.lbox = { pid: p.id, cid: s0.id }; renderLootBox(); return true;
}
function renderLootBox() {
  const el = $('#lootbox'); if (!el) return;
  const L = UI.lbox && tok(UI.lbox.pid), c = UI.lbox && tok(UI.lbox.cid);
  if (!L || !c) { el.hidden = true; el.innerHTML = ''; UI.lbox = null; return; }
  const box = L.loot || { gold: 0, items: [] };
  const empty = !(box.gold | 0) && !(box.items || []).length;
  let h = '<div class="sheet" style="width:min(480px,100%)"><header><h2>' + esc(L.n) + '</h2><button class="btn sm" data-a="lootClose">Close</button></header><div class="ccbody">';
  h += empty ? '<p class="muted">Empty. Someone got here first, or it was never full.</p>' : '';
  if (box.gold | 0) { const pcs = toks().filter(t => t.kind === 'pc' && !t.dead); h += '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1"><b>' + box.gold + ' gold</b></span><button class="btn sm pri" data-a="lootGoldTake">' + esc(c.name) + ' takes it</button>' + (pcs.length > 1 ? '<button class="btn sm" data-a="lootGoldSplit">Split among ' + pcs.length + '</button>' : '') + '</div>'; }
  (box.items || []).forEach(i => { h += '<div class="le" style="display:flex;gap:8px;align-items:center"><span style="flex:1">' + esc(i.n) + '</span><button class="btn sm" data-a="lootTake" data-id="' + esc(i.id) + '">Take</button></div>'; });
  h += '<p class="small muted" style="margin:8px 0 0">Taking for <b>' + esc(c.name) + '</b>.</p></div></div>';
  if (el.dataset.k !== h) { el.innerHTML = h; el.dataset.k = h; }
  el.hidden = false;
}
A.lootClose = () => { UI.lbox = null; renderLootBox(); };
A.lootTake = d => {
  const p0 = tok(UI.lbox.pid), c0 = tok(UI.lbox.cid); if (!p0 || !c0) return;
  const li = ((p0.loot || {}).items || []).find(i => i.id === d.id); if (!li) return;
  const c = clone(c0); const err = giveItem(c, li); if (err === 'no room') return toast(c.name + ' has no room. Drop something first.');
  const p = clone(p0); p.loot.items = p.loot.items.filter(i => i.id !== d.id);
  saveTok(c0, c); saveTok(p0, p); addLog({ k: 'sys', head: c.name + ' takes ' + li.n + ' from the ' + p.n.toLowerCase() + '.' }); renderLootBox();
};
const addGold = (t, n) => { t.gold = Math.round(((+t.gold || 0) + n) * 10) / 10; };
A.lootGoldTake = () => { const p0 = tok(UI.lbox.pid), c0 = tok(UI.lbox.cid); if (!p0 || !c0) return; const n = (p0.loot || {}).gold | 0; if (!n) return; const c = clone(c0); addGold(c, n); const p = clone(p0); p.loot.gold = 0; saveTok(c0, c); saveTok(p0, p); addLog({ k: 'sys', head: c.name + ' scoops up ' + n + ' gold.' }); renderLootBox(); };
A.lootGoldSplit = () => { const p0 = tok(UI.lbox.pid); if (!p0) return; const n = (p0.loot || {}).gold | 0; const pcs = toks().filter(t => t.kind === 'pc' && !t.dead); if (!n || !pcs.length) return; const each = Math.floor(n / pcs.length), rest = n - each * pcs.length; pcs.forEach((t0, i) => { const t = clone(t0); addGold(t, each + (i === 0 ? rest : 0)); saveTok(t0, t); }); const p = clone(p0); p.loot.gold = 0; saveTok(p0, p); addLog({ k: 'sys', head: n + ' gold is split among the party: ' + each + ' each.' }); renderLootBox(); };
// 5e pack (taken treasure)
function packHtml(t, edit) {
  const bag = t.bag || [];
  let h = '<h3>Pack &amp; treasure</h3><div class="row"><span>' + (+t.gold || 0) + ' gp</span></div>';
  h += bag.length ? '<ul class="small" style="margin:6px 0 0;padding-left:18px">' + bag.map(i => '<li>' + esc(i.n) + (edit ? ' <button class="btn sm" data-a="bagDrop" data-id="' + esc(i.id) + '" aria-label="Drop ' + esc(i.n) + '">Drop</button>' : '') + '</li>').join('') + '</ul>' : '<p class="small muted" style="margin:4px 0 0">Nothing picked up yet.</p>';
  return h;
}
A.bagDrop = d => { const t0 = tok(UI.sel); if (!t0) return; const t = clone(t0); const i = (t.bag || []).find(x => x.id === d.id); t.bag = (t.bag || []).filter(x => x.id !== d.id); saveTok(t0, t); if (i) addLog({ k: 'sys', head: t.name + ' drops ' + i.n + '.' }); };

/* ---------- spotlight ---------- */
const SPOT_WIN = { '15': 15, '30': 30, '60': 60, all: 0 };
function spotlight() {
  const win = SPOT_WIN[UI.spotWin || '30'], since = win ? Date.now() - win * 60e3 : 0;
  const pcs = toks().filter(t => t.kind === 'pc' && !t.hire);
  const cnt = {}; pcs.forEach(t => { cnt[t.id] = 0; });
  ST.log.forEach(e => { if ((e.t || 0) < since || e.secret) return; let id = e.tok; if (!id || cnt[id] == null) { const p = pcs.find(t => t.name === e.who || (e.head && e.head.startsWith(t.name + ' '))); id = p && p.id; } if (id && cnt[id] != null) cnt[id]++; });
  const max = Math.max(1, ...Object.values(cnt)), avg = pcs.length ? Object.values(cnt).reduce((a, b) => a + b, 0) / pcs.length : 0;
  return pcs.map(t => ({ t, n: cnt[t.id], f: cnt[t.id] / max, quiet: pcs.length > 1 && cnt[t.id] <= avg / 2 })).sort((a, b) => a.n - b.n);
}
function spotlightHtml() {
  const S2 = spotlight(); if (!S2.length) return '';
  let h = '<h2>Spotlight</h2><p class="small muted" style="margin:0 0 6px">How much each character has done in the log (speech, rolls, actions). Quiet ones may want a turn in the light.</p>';
  h += '<div class="seg" role="group" aria-label="Spotlight window" style="display:flex;margin-bottom:8px">' + [['15', '15 min'], ['30', '30 min'], ['60', '1 hour'], ['all', 'All']].map(([k, n]) => '<button data-a="spotWin" data-v="' + k + '" aria-pressed="' + ((UI.spotWin || '30') === k) + '" style="flex:1">' + n + '</button>').join('') + '</div>';
  h += S2.map(x => '<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><span style="width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" class="small">' + esc(x.t.name) + '</span><span style="flex:1;height:10px;border-radius:5px;background:#ffffff14;overflow:hidden"><i style="display:block;height:100%;width:' + Math.max(3, Math.round(x.f * 100)) + '%;background:' + (x.quiet ? '#e3b04b' : 'var(--ok)') + '"></i></span><span class="small" style="width:56px;text-align:right">' + x.n + (x.quiet ? ' · quiet' : '') + '</span></div>').join('');
  return h;
}
A.spotWin = d => { UI.spotWin = d.v; render(); };

/* ---------- luck tokens ---------- */
const LUCK_MAX = 3;
function sheetQuick(t) {
  let h = '<div class="sq">';
  if (t.kind === 'pc') {
    const n = t.luck | 0, edit = canCtl(t);
    h += '<span class="luckc" title="Luck tokens: the DM awards them for great play; spend one to reroll, turn a miss into a hit, shrug off a blow or get a lucky break.">' + (n ? '★'.repeat(n) : '<span class="muted">☆</span>') + '</span>';
    if (isDM()) h += '<button class="ib" data-a="luck" data-id="' + esc(t.id) + '" data-v="1" title="Award a luck token"' + (n >= LUCK_MAX ? ' disabled' : '') + '>+★</button>' + (n ? '<button class="ib" data-a="luck" data-id="' + esc(t.id) + '" data-v="-1" title="Take a luck token back">−★</button>' : '');
    if (edit && n) h += '<button class="ib pri" data-a="luckSpend" data-id="' + esc(t.id) + '" title="Spend a luck token">Spend</button>';
  }
  if (t.kind !== 'pc' ? isDM() : canCtl(t)) h += '<button class="ib" data-a="speakAs" data-id="' + esc(t.id) + '" title="Speak as ' + esc(t.name) + '" aria-label="Speak as ' + esc(t.name) + '">💬</button>';
  return h + '</div>';
}
function luckHtml(t, edit) {
  const n = t.luck | 0;
  let h = '<h3>Luck</h3><div class="row" style="align-items:center"><span aria-label="' + n + ' luck tokens" style="font-size:20px;letter-spacing:2px">' + (n ? '★'.repeat(n) : '<span class="small muted">none</span>') + '</span>';
  if (isDM()) h += '<button class="btn sm" data-a="luck" data-id="' + esc(t.id) + '" data-v="1"' + (n >= LUCK_MAX ? ' disabled' : '') + '>Award ★</button>' + (n ? '<button class="btn sm" data-a="luck" data-id="' + esc(t.id) + '" data-v="-1">Take one back</button>' : '');
  if (edit && n) h += '<button class="btn sm pri" data-a="luckSpend" data-id="' + esc(t.id) + '">Spend ★</button>';
  h += '</div>';
  if (edit && n && UI.luckFor === t.id) h += '<div class="row" style="margin-top:6px;flex-wrap:wrap">' + ['Reroll a roll', 'Turn a miss into a hit', 'Shrug off a blow', 'A lucky break'].map(x => '<button class="btn sm" data-a="luckUse" data-id="' + esc(t.id) + '" data-v="' + esc(x) + '">' + esc(x) + '</button>').join('') + '<button class="btn sm" data-a="luckSpend" data-id="">Cancel</button></div>';
  if (!n && !isDM()) h += '<p class="small muted" style="margin:4px 0 0">The DM hands out luck for great roleplay, clever ideas and brave choices.</p>';
  return h;
}
A.luck = d => { const t0 = tok(d.id); if (!t0) return; const t = clone(t0); t.luck = Math.max(0, Math.min(LUCK_MAX, (t.luck | 0) + +d.v)); saveTok(t0, t); if (+d.v > 0) addLog({ k: 'sys', head: '★ ' + t.name + ' earns a luck token!' }); };
A.luckSpend = d => { UI.luckFor = d.id || null; render(); };
A.luckUse = d => { const t0 = tok(d.id); if (!t0 || !(t0.luck | 0)) return; const t = clone(t0); t.luck--; saveTok(t0, t); UI.luckFor = null; addLog({ k: 'sys', head: '★ ' + t.name + ' spends a luck token: ' + d.v.toLowerCase() + '!' }); };
function drawLuck(t, cx, cy, r) {
  const n = t.luck | 0; if (!n || t.dead) return;
  ctx.save(); ctx.font = 'bold ' + Math.max(10, Math.round(r * .46)) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const x = cx - r * .72, y = cy - r * .72; ctx.fillStyle = '#1a140a'; ctx.beginPath(); ctx.arc(x, y, Math.max(7, r * .3), 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c94c'; ctx.fillText(n > 1 ? '★' + n : '★', x, y + 1); ctx.restore();
}

A.logPick = d => { UI.logSel = d.id && UI.logSel !== d.id ? d.id : null; UI.logEdit = null; renderLog(); };
A.logEditGo = d => { UI.logEdit = d.id; renderLog(); };
A.logEditX = () => { UI.logEdit = null; renderLog(); };
A.clearLogNo = () => { UI.confirm = null; render(); renderLog(); };
function logFind(id) { return ST.log.find(x => x.id === id) || ST.secret.find(x => x.id === id); }
A.logSave = d => {
  const e = logFind(d.id), ta = $('#logEdit'); if (!e || !ta) return;
  const v = ta.value.trim(); if (!v) return A.logDel(d);
  if (e.text != null) e.text = v.slice(0, 2000); else e.head = v.slice(0, 400);
  e.edited = true; UI.logEdit = null; UI.logSel = null;
  if (!e.secret) { if (ST.live) { const body = Object.assign({}, e); delete body.id; ST.db.doc('log/' + e.id).set(body).catch(() => toast('Couldn\'t save that edit.')); } else saveLocal(); }
  cache.log = ''; renderLog(); renderBubbles();
};
A.logDel = d => {
  const e = logFind(d.id); if (!e) return;
  UI.logSel = null; UI.logEdit = null;
  if (e.secret) ST.secret = ST.secret.filter(x => x.id !== e.id);
  else { ST.log = ST.log.filter(x => x.id !== e.id); if (ST.live) ST.db.doc('log/' + e.id).delete().catch(() => toast('Couldn\'t delete that line.')); else saveLocal(); }
  cache.log = ''; renderLog(); renderBubbles();
};
/* ================= side rail, drawer, map tools (fog brush, area shapes) ================= */
try { UI.dock = localStorage.getItem('tt.dock') === '1'; } catch (e) { UI.dock = false; }
UI.tool = ''; UI.fogMode = 'hide'; UI.fogBrush = 1; UI.fogUndo = []; UI.aoeKind = 'circle'; UI.aoeCol = '#e0573f'; UI.aoeSel = null; UI.logSeen = 0;
const TAB_NAMES = { turn: 'Turn', sheet: 'Sheet', log: 'Log', dm: 'DM', nar: 'Summary', maps: 'Maps', jr: 'Journal', books: 'Books' };
function renderRail() {
  const st = document.querySelector('.stage'); if (!st) return;
  if (!isDM() && UI.tab === 'nar') UI.tab = '';
  if (!ST.owner && UI.tab === 'dm') UI.tab = '';
  if (!isDM() && UI.tab === 'maps') UI.tab = '';
  const open = !!UI.tab;
  st.classList.toggle('open', open); st.classList.toggle('docked', !!UI.dock);
  const tn = modeOver() ? 'Travel' : 'Turn';
  const tb = document.querySelector('#tabs [data-v=turn]'); if (tb) { tb.title = tn; tb.setAttribute('aria-label', tn); const l = tb.querySelector('.rlab'); if (l) l.textContent = tn; }
  $('#dTitle').textContent = UI.tab === 'turn' ? tn : (TAB_NAMES[UI.tab] || '');
  const db = $('#dockBtn'); db.setAttribute('aria-pressed', String(!!UI.dock)); db.title = UI.dock ? 'Unpin: float over the map' : 'Pin open beside the map';
  // badges: your turn, unread log
  const me = tok(curId()); $('#bTurn').hidden = !(me && me.kind === 'pc' && me.owner === ST.uid && UI.tab !== 'turn');
  renderChatFrame();
  // tools
  if (UI.tool === 'fog' && !isDM()) UI.tool = '';
  if (modeOver() && UI.tool && UI.tool !== 'snd') UI.tool = '';
  $('#fogTool').hidden = !isDM();
  $('#tools').hidden = modeOver();
  document.querySelectorAll('#tools [data-a=tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === UI.tool)));
  cv.style.cursor = (UI.tool === 'fog' || UI.tool === 'aoe' || UI.tool === 'ruler') ? 'crosshair' : '';
  document.querySelectorAll('#sndGrp [data-a=tool]').forEach(b => b.setAttribute('aria-pressed', String(UI.tool === 'snd')));
  renderFlyout();
}
const isPhone = () => { try { return !!(window.matchMedia && (matchMedia('(max-width:640px)').matches || matchMedia('(orientation:landscape) and (max-height:520px)').matches)); } catch (e) { return false; } };
if (isPhone()) UI.tab = '';
// the phone's ☰ menu: the top bar's switches, opened from the tool bar
(function () { const b = $('#menuBtn'); if (!b) return; const set = on => { if (on) { const r = b.closest('.rail'), land = matchMedia('(orientation:landscape) and (max-height:520px)').matches; if (r && !land) document.documentElement.style.setProperty('--menub', (innerHeight - r.getBoundingClientRect().top + 8) + 'px'); }
    document.body.classList.toggle('menu-open', on); b.setAttribute('aria-expanded', String(on)); };
  const cl = $('#menuClose'); if (cl) cl.addEventListener('click', e => { e.stopPropagation(); set(false); });
  b.addEventListener('click', e => { e.stopPropagation(); set(!document.body.classList.contains('menu-open')); });
  document.addEventListener('click', e => { if (!document.body.classList.contains('menu-open')) return; const t = e.target; if (t.closest && t.closest('#menuBtn')) return; if (t.closest && t.closest('#topbar') && !t.closest('button')) return; setTimeout(() => set(false), 0); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); }); })();
// Full screen: hides the browser's address bar and the phone's status bar where the browser allows it
(function () {
  const b = $('#fsBtn'); if (!b) return;
  const d = document, fsEl = () => d.fullscreenElement || d.webkitFullscreenElement;
  if (!(d.fullscreenEnabled || d.webkitFullscreenEnabled)) { b.hidden = true; return; }
  b.hidden = false;
  const upd = () => { const on = !!fsEl(); b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Exit full screen' : 'Full screen'; b.setAttribute('aria-label', b.title); };
  b.addEventListener('click', () => {
    try {
      if (fsEl()) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const el = d.documentElement, r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => toast('This browser won\'t go full screen here.')); }
    } catch (e) { toast('This browser won\'t go full screen here.'); }
  });
  const ch = () => { upd(); setTimeout(() => { if (!UI.zoomed) UI.cs = 0; render(); }, 200); };
  d.addEventListener('fullscreenchange', ch); d.addEventListener('webkitfullscreenchange', ch); upd();
})();
A.actClose = () => { UI.actFor = null; render(); };
A.actAll = d => { UI.sel = d.id; UI.tab = 'turn'; UI.actFor = null; render(); if (wideLayout() && !UI.zoomed) setTimeout(() => { UI.cs = 0; render(); }, 30); };
A.readyUse = d => { const t0 = tok(d.id); if (!t0) return; const it = (t0.items || []).find(i => i.id === d.i); if (!it) return;
  if (inCombat()) { if (!isTurnOf(t0)) return toast('Not ' + t0.name + '\'s turn.'); const t = clone(t0), err = spend(t, 'action'); if (err) return toast(err); saveTok(t0, t); }
  if (potionUse(it)) { const keep = UI.sel; UI.sel = t0.id; A.bUseItem({ id: it.id }); UI.sel = keep; }
  else { addLog({ k: 'roll', tok: t0.id, head: t0.name + ' uses ' + it.n, lines: [it.note || 'The DM decides what happens.'], story: t0.name + ' uses ' + (/^[aeiou]/i.test(it.n) ? 'an ' : 'a ') + it.n + '.' }); }
  UI.actFor = null; render(); };
A.invPick = d => { const t = tok(d.id); if (!t) return; UI.invPick = d.i && UI.invPick !== d.i ? d.i : null; render(); };
function invMove(t0, fn) { if (!canCtl(t0)) return; if (inCombat() && inFight(t0.id)) { if (!isTurnOf(t0)) return toast('Wait for ' + t0.name + '\'s turn to change gear.'); }
  const t = clone(t0), res = fn(t); if (res === false) return; BR.refresh(t);
  if (inCombat() && inFight(t0.id) && res !== 'free') { const err = spend(t, 'action'); if (err) return toast('Getting something out of the pack takes an action, and ' + t.name + ' has already used theirs. Try next turn.'); addLog({ k: 'sys', head: t.name + ' digs into the pack (their action). It\'s ready to use next turn.' }); }
  saveTok(t0, t); UI.invPick = null; render(); }
A.invSlot = d => { const t0 = tok(d.id); if (!t0) return; const sl = d.v, it = t0.items || [], pick = it.find(i => i.id === UI.invPick), here = it.find(i => i.slot === sl);
  if (!pick) { if (here) { UI.invPick = here.id; render(); } else slotTipShow(document.querySelector('.iv-s[data-v="' + sl + '"]'), true); return; }
  if (pick === here) { UI.invPick = null; return render(); }
  if (!BR.fits(pick, sl)) return toast(pick.n + ' doesn\'t go there.');
  const fromPack = !pick.slot && !pick.strap && !BR.quickOf(t0).includes(pick), readyOnly = false;
  invMove(t0, t => { const p = t.items.find(i => i.id === pick.id), h = here && t.items.find(i => i.id === here.id), from = p.slot || null;
    if (h) h.slot = from && BR.fits(h, from) ? from : null; p.slot = sl; p.strap = false; p.inPouch = null; return readyOnly ? 'free' : fromPack ? 'pack' : 'free'; }); };
A.invPack = d => { const t0 = tok(d.id); if (!t0) return; const pick = (t0.items || []).find(i => i.id === UI.invPick); if (!pick) return;
  const PI = BR.packInfo(t0), room = PI.cap - PI.used, sz = BR.sizeOf(pick);
  if (PI.pockets && sz > 1) return toast('Only small things fit in pockets. Hang ' + pick.n + ' on a belt hook, hold it, or drop it.');
  if (sz > room) { if (BR.canStrap(pick) && PI.strapped.length < PI.straps) { invMove(t0, t => { const p = t.items.find(i => i.id === pick.id); p.slot = null; p.strap = true; return 'free'; }); return toast('No room inside, so ' + pick.n + ' is strapped to the outside of the pack.'); }
    return toast(pick.n + ' takes ' + BR.sizeTxt(sz) + ' space and the pack has ' + BR.sizeTxt(Math.max(0, room)) + ' left. ' + (BR.canStrap(pick) ? 'Every strap is in use, too.' : 'Make room first, or wear a bigger pack.')); }
  invMove(t0, t => { const p = t.items.find(i => i.id === pick.id); p.slot = null; p.strap = false; p.inPouch = null; return 'free'; }); };
A.invPouch = d => { const t0 = tok(d.id); if (!t0) return; const it = t0.items || [], pick = it.find(i => i.id === UI.invPick), pp = it.find(i => i.id === d.p); if (!pick || !pp) return;
  if (!BR.fitsPouch(pick)) return toast('Only small things go in a pouch.'); const P = BR.pouchInfo(t0, pp); if (P.used + BR.sizeOf(pick) > P.cap) return toast('The pouch is full.');
  const slow = !pick.slot && !pick.strap && !BR.quickOf(t0).includes(pick);
  invMove(t0, t => { const p = t.items.find(i => i.id === pick.id); p.slot = null; p.strap = false; p.inPouch = pp.id; return slow ? 'pack' : 'free'; }); };
// group what's in the pack by kind, then by name
function invCat(i) { const n = (i.n || '').toLowerCase(), k = BR.slotKind(i);
  if (k === 'weapon' || k === 'ranged') return 0; if (k === 'armor' || k === 'shield') return 1; if (k === 'ammo' || /quiver|bolt case/.test(n)) return 2;
  if (i.potion || /potion|elixir|scroll|wand|holy water/.test(n)) return 3; if (/ration|food|bread|cheese|meat|waterskin|wineskin|wine|ale/.test(n)) return 4;
  if (/torch|lantern|candle|oil|tinderbox|flint/.test(n)) return 5; if (/\bring\b|gem|jewel|pearl|necklace|amulet|coin|gold|silver/.test(n)) return 7; return 6; }
A.invSort = d => { const t0 = tok(d.id); if (!t0 || !canCtl(t0)) return; const t = clone(t0), loose = t.items.filter(i => !i.slot), worn = t.items.filter(i => i.slot);
  loose.sort((a, b) => invCat(a) - invCat(b) || (a.n || '').localeCompare(b.n || '')); t.items = worn.concat(loose); saveTok(t0, t); render(); };
A.invStrapTo = d => A.invStrap({ id: d.id, v: '1' });
A.invStrap = d => { const t0 = tok(d.id); if (!t0) return; const pick = (t0.items || []).find(i => i.id === UI.invPick); if (!pick) return; const PI = BR.packInfo(t0);
  if (d.v === '1' && PI.strapped.length >= PI.straps) return toast(PI.straps ? 'Every strap on the pack is in use.' : 'Wear a pack with straps first.');
  if (d.v !== '1' && PI.cap - PI.used < BR.sizeOf(pick)) return toast('There isn\'t room inside for ' + pick.n + '.');
  invMove(t0, t => { const p = t.items.find(i => i.id === pick.id); p.strap = d.v === '1'; p.slot = null; p.inPouch = null; return 'free'; }); };
A.wsetSwap = d => { const t0 = tok(d.id); if (!t0 || !canCtl(t0)) return; const t = clone(t0), want = d.v ? +d.v : ((t.wset | 0) === 2 ? 1 : 2); if ((t.wset | 0 || 1) === want) return; t.wset = want; BR.refresh(t); saveTok(t0, t); toast(t.name + ' switches to weapon set ' + want + '.'); render(); };
A.tmSheet = () => { const t = tmTok(); if (!t) return; UI.tmOpen = null; ppSheet(t.id); };
A.charSeg = d => { UI.charSeg = d.v; render(); };
A.charPick = d => { const t = tok(d.id); if (!t) return; UI.sel = t.id; if (!t.off) centerOn(t); render(); };
A.ppClick = d => { const t = tok(d.id); if (!t) return;
  if (t.off) { if (isDM() || canCtl(t)) return A.pcPlace({ id: t.id }); return toast(t.name + ' isn\'t on the map yet.'); }
  if (isDM() || canCtl(t)) UI.sel = t.id; centerOn(t);
  if (canCtl(t) && isB(t)) { UI.actFor = UI.actFor === t.id ? null : t.id; }
  render(); };
A.tab = d => { if (d.v === 'log') { A.chat({ v: 'open' }); return; } UI.tab = (UI.tab === d.v && (!UI.dock || wideLayout())) ? '' : d.v; if (UI.tab && isPhone()) UI.chat = false; render(); if (wideLayout() && !UI.zoomed) setTimeout(() => { UI.cs = 0; render(); }, 30); };
/* ---------- chat panel on the right: the whole table log, filters, unread count ---------- */
try { const c = localStorage.getItem('tt.chat'); UI.chat = c == null ? window.innerWidth >= 1400 : c === '1'; UI.cdock = localStorage.getItem('tt.cdock') === '1'; } catch (e) { UI.chat = false; UI.cdock = false; }
UI.logF = 'all'; UI.chatSeen = null;
const CHAT_K = ['say', 'npc', 'ooc', 'narr'], ROLL_K = ['roll', 'dice'];
const logShown = e => (e.dm && !isDM()) || (e.pl && isDM()) ? false : UI.logF === 'chat' ? CHAT_K.includes(e.k) : UI.logF === 'rolls' ? ROLL_K.includes(e.k) : true;
function chatSave() { try { localStorage.setItem('tt.chat', UI.chat ? '1' : '0'); localStorage.setItem('tt.cdock', UI.cdock ? '1' : '0'); } catch (e) { /* private mode */ } }
function renderChatFrame() {
  const st = document.querySelector('.stage'); if (!st) return;
  const wasOpen = st.classList.contains('copen');
  st.classList.toggle('copen', !!UI.chat); st.classList.toggle('cdock', !!UI.cdock); st.classList.toggle('ctall', !!UI.chatTall);
  const db = $('#chatDockBtn'); if (db) { db.setAttribute('aria-pressed', String(!!UI.cdock)); db.title = UI.cdock ? 'Unpin: float over the map' : 'Pin open beside the map'; }
  setHTML('chatF', [['all', 'All'], ['chat', 'Chat'], ['rolls', 'Rolls']].map(([k, n]) => '<button data-a="logF" data-v="' + k + '" aria-pressed="' + (UI.logF === k) + '">' + n + '</button>').join('') + '<button data-a="logDet" aria-pressed="' + !!UI.logDet + '" title="Show every roll in full, or just what happened (tap ▸ rolls on any line to see its dice)">Details</button>');
  // unread: messages and rolls since the panel was last open
  const count = ST.log.filter(e => e.k !== 'sys').length;
  if (UI.chat || UI.chatSeen === null) UI.chatSeen = count;
  const n = Math.max(0, count - UI.chatSeen), el = $('#chatN'), tab = $('#chatTab');
  if (el) { el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n); }
  if (tab && n > (UI.chatPing || 0)) { tab.classList.remove('ping'); void tab.offsetWidth; tab.classList.add('ping'); }
  UI.chatPing = n;
  if (UI.chat && !wasOpen) { UI.chatScroll = true; setTimeout(renderLog, 0); }
}
A.chatTall = () => { if (wideLayout()) return; UI.chatTall = !UI.chatTall; renderChatFrame(); const g = document.querySelector('.chat .grab'); if (g) g.setAttribute('aria-label', UI.chatTall ? 'Make the chat shorter' : 'Make the chat taller'); };
A.chat = d => { UI.chat = d && d.v === 'open' ? true : !UI.chat; if (UI.chat && isPhone()) UI.tab = ''; chatSave(); render(); if (UI.cdock && !UI.zoomed) setTimeout(() => { UI.cs = 0; render(); }, 30); };
A.chatClose = () => { UI.chat = false; chatSave(); render(); if (UI.cdock && !UI.zoomed) setTimeout(() => { UI.cs = 0; render(); }, 30); };
A.chatDock = () => { UI.cdock = !UI.cdock; chatSave(); render(); setTimeout(() => { if (!UI.zoomed) UI.cs = 0; render(); }, 30); };
A.logOpen = d => { UI.logOpen = UI.logOpen || {}; UI.logOpen[d.id] = !UI.logOpen[d.id]; cache.log = null; renderLog(); };
A.logDet = () => { UI.logDet = !UI.logDet; try { localStorage.setItem('ttg-logdet', UI.logDet ? '1' : ''); } catch (e) { /* private mode */ } cache.log = null; render(); renderLog(); };
A.logF = d => { UI.logF = d.v; UI.chatScroll = true; render(); renderLog(); };
A.tabClose = () => { UI.tab = ''; render(); };
A.dock = () => { UI.dock = !UI.dock; try { localStorage.setItem('tt.dock', UI.dock ? '1' : '0'); } catch (e) { /* private mode */ } render(); setTimeout(() => { if (!UI.zoomed) UI.cs = 0; render(); }, 30); };
A.tool = d => { const v = d.v || ''; UI.tool = (UI.tool === v) ? '' : v; UI.ruler = []; UI.rulerHover = null; UI.aoeSel = null; UI.fogDrag = null; UI.aoeDrag = null; if (UI.tool && UI.tool !== 'snd') { UI.mode = null; UI.tgt = null; UI.place = null; UI.box = null; } render(); };

/* ---------- pointer helpers ---------- */
function ptFromEvent(e) { const r = cv.getBoundingClientRect(), size = cs(); return [(e.clientX - r.left) / size, (e.clientY - r.top) / size]; }

/* ---------- manual fog ---------- */
function manStr() { const m = ST.table.map, s = (fogCfg().man || ''); return s.length === m.w * m.h ? s : ''; }
const manPart = () => fogCfg().part || {};
// a square counts as hidden for tokens and clicks only when the whole square is fogged
function manAt(x, y) { const m = ST.table.map, s = manStr(); if (!s || x < 0 || y < 0 || x >= m.w || y >= m.h) return false; const i = y * m.w + x; return s[i] === '1' && !manPart()[i]; }
function manHidTok(t) { if (!manStr()) return false; return R.cells(t).every(([x, y]) => manAt(x, y)); }

/* ---- picture maps: fog stops at the drawn wall inside a square ---- */
const FM = { key: null, W: 0, H: 0, s: 0, n: 32, wall: null, reg: {}, masks: {} };
function fmReady() {
  const mi = mapImg(), im = MI.img; if (!mi || !im) return false;
  if (FM.key === mi.key) return !!FM.wall;
  FM.key = mi.key; FM.wall = null; FM.reg = {}; FM.masks = {};
  const s = FM.n / mi.c, iw = mi.iw || im.naturalWidth, ih = mi.ih || im.naturalHeight, W = Math.max(1, Math.round(iw * s)), H = Math.max(1, Math.round(ih * s));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (!g) return false;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
  let d; try { d = g.getImageData(0, 0, W, H).data; } catch (e) { return false; }
  const dark = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) dark[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000 < 105 ? 1 : 0;
  // keep thick strokes (walls), drop thin ones (grid lines, cracks): erode then dilate
  const er = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; er[i] = dark[i] & dark[i - 1] & dark[i + 1] & dark[i - W] & dark[i + W] & dark[i - W - 1] & dark[i - W + 1] & dark[i + W - 1] & dark[i + W + 1]; }
  const wall = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (er[i]) { wall[i] = 1; wall[i - 1] = 1; wall[i + 1] = 1; wall[i - W] = 1; wall[i + W] = 1; wall[i - W - 1] = 1; wall[i - W + 1] = 1; wall[i + W - 1] = 1; wall[i + W + 1] = 1; } }
  Object.assign(FM, { W, H, s, wall });
  return true;
}
function fmBox(cx, cy) { const mi = mapImg(); return [Math.round((mi.ox + cx * mi.c) * FM.s), Math.round((mi.oy + cy * mi.c) * FM.s)]; }
// pixels of square (cx,cy) reachable from the point (fx,fy) without crossing a wall line
function fmRegion(cx, cy, fx, fy) {
  const key = cx + ',' + cy + ',' + fx + ',' + fy; if (FM.reg[key]) return FM.reg[key];
  const n = FM.n, [x0, y0] = fmBox(cx, cy), W = FM.W, H = FM.H, wall = FM.wall, out = new Uint8Array(n * n);
  const isWall = (x, y) => { const X = x0 + x, Y = y0 + y; return X < 0 || Y < 0 || X >= W || Y >= H ? false : wall[Y * W + X] === 1; };
  let sx = Math.min(n - 1, Math.max(0, Math.round(fx * n))), sy = Math.min(n - 1, Math.max(0, Math.round(fy * n)));
  if (isWall(sx, sy)) { let best = null; for (let r = 1; r <= 6 && !best; r++) for (let dy = -r; dy <= r && !best; dy++) for (let dx = -r; dx <= r && !best; dx++) { const x = sx + dx, y = sy + dy; if (x >= 0 && y >= 0 && x < n && y < n && !isWall(x, y)) best = [x, y]; } if (best) [sx, sy] = best; }
  let cnt = 0, open = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!isWall(x, y)) open++;
  if (!isWall(sx, sy)) { const st = [sy * n + sx]; out[sy * n + sx] = 1; while (st.length) { const q = st.pop(); cnt++; const x = q % n, y = (q / n) | 0; [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach(([a, b]) => { if (a < 0 || b < 0 || a >= n || b >= n) return; const k = b * n + a; if (!out[k] && !isWall(a, b)) { out[k] = 1; st.push(k); } }); } }
  return (FM.reg[key] = { m: out, cnt, open });
}
// does a wall split this square, and is the point on a part smaller than the whole?
function fmSplit(cx, cy, fx, fy) { if (!fmReady()) return false; const r = fmRegion(cx, cy, fx, fy); return r.open > 0 && r.cnt > 0 && r.cnt < r.open * .9; }
const q10 = v => Math.min(.95, Math.max(.05, Math.round(v * 10) / 10));
const specList = sp => (sp || '').split(';').filter(Boolean).map(x => { const neg = x[0] === '!', [a, b] = (neg ? x.slice(1) : x).split(',').map(Number); return { neg, fx: a, fy: b }; });
const specStr = L => L.map(o => (o.neg ? '!' : '') + o.fx + ',' + o.fy).join(';');
function inSeedRegion(cx, cy, o, fx, fy) { const r = fmRegion(cx, cy, o.fx, o.fy), n = FM.n, x = Math.min(n - 1, Math.max(0, Math.round(fx * n))), y = Math.min(n - 1, Math.max(0, Math.round(fy * n))); if (r.m[y * n + x]) return true; for (let d = 1; d <= 2; d++) for (const [a, b] of [[x - d, y], [x + d, y], [x, y - d], [x, y + d]]) if (a >= 0 && b >= 0 && a < n && b < n && r.m[b * n + a]) return true; return false; }
// fogged part of a square as an alpha mask (n×n), from its seed list
function fmMask(idx, cx, cy, sp, dm) {
  const key = idx + '|' + sp + '|' + dm; if (FM.masks[key]) return FM.masks[key];
  const n = FM.n, L = specList(sp), pos = L.filter(o => !o.neg), neg = L.filter(o => o.neg);
  const a = new Uint8Array(n * n);
  if (pos.length) pos.forEach(o => { const r = fmRegion(cx, cy, o.fx, o.fy).m; for (let i = 0; i < n * n; i++) if (r[i]) a[i] = 1; });
  else a.fill(1);
  if (pos.length) { const b = a.slice(); for (let pass = 0; pass < 3; pass++) { const c2 = b.slice(); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (c2[i]) continue; if ((x > 0 && c2[i - 1]) || (x < n - 1 && c2[i + 1]) || (y > 0 && c2[i - n]) || (y < n - 1 && c2[i + n])) b[i] = 1; } } a.set(b); } // reach into the wall line so no gap shows
  neg.forEach(o => { const r = fmRegion(cx, cy, o.fx, o.fy).m; for (let i = 0; i < n * n; i++) if (r[i]) a[i] = 0; });
  const c = document.createElement('canvas'); c.width = n; c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (!a[i]) continue; const p = i * 4; if (dm) { const hatch = ((x + y) % 9) === 0; im.data[p] = hatch ? 120 : 30; im.data[p + 1] = hatch ? 100 : 22; im.data[p + 2] = hatch ? 200 : 58; im.data[p + 3] = 145; } else { im.data[p] = 6; im.data[p + 1] = 8; im.data[p + 2] = 7; im.data[p + 3] = 255; } }
  g.putImageData(im, 0, 0);
  return (FM.masks[key] = c);
}
function drawManFog(size) {
  const s = (UI.fogDrag && UI.fogDrag.buf) ? UI.fogDrag.buf.join('') : manStr(); if (!s && !UI.fogDrag) return;
  const part = (UI.fogDrag && UI.fogDrag.part) || manPart();
  const m = ST.table.map, dm = isDM(), canPart = fmReady();
  ctx.save();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x; if (s[i] !== '1') continue;
    const sp = part[i];
    if (sp && canPart) { ctx.imageSmoothingEnabled = true; ctx.drawImage(fmMask(i, x, y, sp, dm), x * size, y * size, size, size); continue; }
    if (dm) { ctx.fillStyle = 'rgba(30,22,58,.55)'; ctx.fillRect(x * size, y * size, size, size); ctx.strokeStyle = 'rgba(170,150,255,.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x * size, y * size + size / 2); ctx.lineTo(x * size + size / 2, y * size); ctx.moveTo(x * size + size / 2, y * size + size); ctx.lineTo(x * size + size, y * size + size / 2); ctx.stroke(); }
    else { ctx.fillStyle = '#060807'; ctx.fillRect(x * size - .5, y * size - .5, size + 1, size + 1); }
  }
  // walls are hidden too unless the players can see (or have seen) open floor right next to them,
  // so a fogged room doesn't leave its outline behind. Unexplored floor counts as hidden for players.
  const los = !dm && fogOn(), vis = los ? visGrid() : null;
  const floorHidden = j => (s[j] === '1' && !part[j]) || (los && !vis[j] && !explored(j));
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x; if (s[i] === '1' || !R.opaque(m, x, y)) continue;
    let open = 0, hid = 0, fogged = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= m.w || b >= m.h || R.opaque(m, a, b)) continue; open++; const j = b * m.w + a; if (floorHidden(j)) hid++; if (s[j] === '1') fogged++; }
    if (!open || hid < open || !fogged) continue;
    if (dm) { ctx.fillStyle = 'rgba(30,22,58,.45)'; ctx.fillRect(x * size, y * size, size, size); }
    else { ctx.fillStyle = '#060807'; ctx.fillRect(x * size - .5, y * size - .5, size + 1, size + 1); }
  }
  if (UI.fogDrag && UI.fogDrag.rect) {
    const [a, b] = UI.fogDrag.rect, x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
    ctx.strokeStyle = UI.fogMode === 'hide' ? '#b9a8ff' : '#f2e9c9'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.fillStyle = UI.fogMode === 'hide' ? 'rgba(30,22,58,.45)' : 'rgba(242,233,201,.12)';
    ctx.fillRect(x0 * size, y0 * size, (x1 - x0 + 1) * size, (y1 - y0 + 1) * size); ctx.strokeRect(x0 * size, y0 * size, (x1 - x0 + 1) * size, (y1 - y0 + 1) * size);
  }
  ctx.restore();
}
function drawFogCursor(size) {
  if (UI.tool !== 'fog' || !UI.hover || UI.fogBrush === 'rect' || (UI.fogDrag && UI.fogDrag.rect)) return;
  const r = UI.fogBrush === 3 ? 1 : 0, [x, y] = UI.hover;
  ctx.save(); ctx.strokeStyle = UI.fogMode === 'hide' ? '#b9a8ff' : '#f2e9c9'; ctx.lineWidth = 2; ctx.strokeRect((x - r) * size + 1, (y - r) * size + 1, (2 * r + 1) * size - 2, (2 * r + 1) * size - 2); ctx.restore();
}
// paint one square; with a point (fx,fy) inside a wall-split square, only that side changes
function fogPaintOne(d, x, y, fx, fy) {
  const m = ST.table.map, i = y * m.w + x, hide = UI.fogMode === 'hide';
  const cur = d.buf[i] === '1', sp = d.part[i] || null;
  if (fx != null && fmSplit(x, y, fx, fy)) {
    fx = q10(fx); fy = q10(fy);
    let L = specList(sp); const pos = L.filter(o => !o.neg);
    if (hide) {
      if (!cur) { d.buf[i] = '1'; L = [{ neg: false, fx, fy }]; }
      else if (sp) {
        const n = L.findIndex(o => o.neg && inSeedRegion(x, y, o, fx, fy));
        if (n >= 0) L.splice(n, 1); else if (pos.length && !pos.some(o => inSeedRegion(x, y, o, fx, fy))) L.push({ neg: false, fx, fy });
      }
    } else if (cur) {
      const p = L.findIndex(o => !o.neg && inSeedRegion(x, y, o, fx, fy));
      if (p >= 0) L.splice(p, 1); else if (!L.some(o => o.neg && inSeedRegion(x, y, o, fx, fy))) L.push({ neg: true, fx, fy });
      if (!L.some(o => !o.neg) && sp && specList(sp).some(o => !o.neg)) { d.buf[i] = '0'; L = []; }
    }
    d.part[i] = L.length ? specStr(L) : null; return;
  }
  d.buf[i] = hide ? '1' : '0'; d.part[i] = null;
}
function fogPaintCell(d, x, y, pt) {
  const m = ST.table.map, r = UI.fogBrush === 3 ? 1 : 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= m.w || b >= m.h) continue; const own = pt && dx === 0 && dy === 0; fogPaintOne(d, a, b, own ? pt[0] - x : (r ? .5 : null), own ? pt[1] - y : (r ? .5 : null)); }
}
function fogLine(d, a, b, pt) { // paint every square between two points so fast drags don't skip
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1);
  for (let i = 1; i <= n; i++) { const x = Math.round(a[0] + (b[0] - a[0]) * i / n), y = Math.round(a[1] + (b[1] - a[1]) * i / n); fogPaintCell(d, x, y, i === n ? pt : null); }
}
function fogStart(c, pt) {
  const m = ST.table.map, base = manStr() || '0'.repeat(m.w * m.h), part = Object.assign({}, manPart());
  UI.fogDrag = { base, basePart: Object.assign({}, part), buf: base.split(''), part, last: c, rect: UI.fogBrush === 'rect' ? [c, c] : null };
  if (!UI.fogDrag.rect) fogPaintCell(UI.fogDrag, c[0], c[1], pt);
  dirty = true;
}
function fogMove(c, pt) { const d = UI.fogDrag; if (!d) return; if (d.rect) d.rect[1] = c; else if (c[0] !== d.last[0] || c[1] !== d.last[1]) { fogLine(d, d.last, c, pt); d.last = c; } dirty = true; }
function fogEnd() {
  const d = UI.fogDrag; UI.fogDrag = null; if (!d) return;
  if (d.rect) { const m = ST.table.map, [a, b] = d.rect, v = UI.fogMode === 'hide' ? '1' : '0'; for (let y = Math.max(0, Math.min(a[1], b[1])); y <= Math.min(m.h - 1, Math.max(a[1], b[1])); y++) for (let x = Math.max(0, Math.min(a[0], b[0])); x <= Math.min(m.w - 1, Math.max(a[0], b[0])); x++) { const i = y * m.w + x; d.buf[i] = v; d.part[i] = null; } }
  setMan(d.buf.join(''), d.base, d.part, d.basePart);
}
// write fog: the squares string plus the per-square wall-side details (keys set to null are removed)
function partPatch(next, prev) { const p = {}; Object.keys(prev || {}).forEach(k => { if (!next[k]) p[k] = null; }); Object.keys(next || {}).forEach(k => { if (next[k] && next[k] !== (prev || {})[k]) p[k] = next[k]; }); return p; }
function setMan(next, prev, nextPart, prevPart) {
  if (prev == null) prev = manStr() || '0'.repeat(ST.table.map.w * ST.table.map.h);
  if (prevPart == null) prevPart = Object.assign({}, manPart());
  if (nextPart == null) nextPart = {};
  Object.keys(nextPart).forEach(k => { if (!nextPart[k] || next[+k] !== '1') delete nextPart[k]; });
  const pp = partPatch(nextPart, prevPart);
  if (next === prev && !Object.keys(pp).length) { dirty = true; return; }
  UI.fogUndo.push({ man: prev, part: prevPart }); if (UI.fogUndo.length > 40) UI.fogUndo.shift();
  write('table/main', 'update', { fog: { man: /1/.test(next) ? next : '', part: pp } }); FM.masks = {}; visCache.key = ''; render();
}
A.fogMode = d => { UI.fogMode = d.v; render(); };
A.fogBrush = d => { UI.fogBrush = d.v === 'rect' ? 'rect' : +d.v; render(); };
A.fogUndo = () => { const p = UI.fogUndo.pop(); if (p == null) return; const man = typeof p === 'string' ? p : p.man, part = typeof p === 'string' ? {} : (p.part || {}); write('table/main', 'update', { fog: { man: /1/.test(man) ? man : '', part: partPatch(part, manPart()) } }); FM.masks = {}; render(); };
A.fogAll = d => { const m = ST.table.map; setMan((d.v === 'hide' ? '1' : '0').repeat(m.w * m.h), null, {}); toast(d.v === 'hide' ? 'Whole map hidden from players. Reveal areas as they explore.' : 'Painted fog cleared.'); };

/* ---------- area shapes ---------- */
const shapes = () => Object.values(ST.tokens).filter(t => t.kind === 'shape');
const AOE_COLS = ['#e0573f', '#f2c94c', '#3fb5a3', '#6b8cff', '#b26bff', '#f2e9c9'];
const AOE_N = { square: 'Square', circle: 'Circle', cone: 'Cone', line: 'Line' };
const canShape = s => isDM() || (s && s.by === ST.uid);
const snapTo = (v, q) => Math.round(v / q) * q;
function shapePoly(s) {
  const L = s.len / 5, a = s.ang || 0, c = Math.cos(a), n = Math.sin(a);
  if (s.st === 'square') return [[s.x, s.y], [s.x + L, s.y], [s.x + L, s.y + L], [s.x, s.y + L]];
  if (s.st === 'cone') { const bx = s.x + c * L, by = s.y + n * L, h = L / 2; return [[s.x, s.y], [bx - n * h, by + c * h], [bx + n * h, by - c * h]]; }
  if (s.st === 'line') { const h = (s.w || 5) / 10, ex = s.x + c * L, ey = s.y + n * L; return [[s.x - n * h, s.y + c * h], [ex - n * h, ey + c * h], [ex + n * h, ey - c * h], [s.x + n * h, s.y - c * h]]; }
  return null;
}
function inPoly(p, x, y) { let inside = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; } return inside; }
function inShape(s, x, y) { if (s.st === 'circle') return Math.hypot(x - s.x, y - s.y) <= s.len / 5 + 1e-6; const p = shapePoly(s); return p ? inPoly(p, x, y) : false; }
function shapeCells(s) {
  const m = ST.table.map, out = [], L = s.len / 5 + 1;
  for (let y = Math.max(0, Math.floor(s.y - L)); y <= Math.min(m.h - 1, Math.ceil(s.y + L)); y++) for (let x = Math.max(0, Math.floor(s.x - L)); x <= Math.min(m.w - 1, Math.ceil(s.x + L)); x++) if (inShape(s, x + .5, y + .5)) out.push([x, y]);
  return out;
}
function shapeHandle(s) { const L = s.len / 5, a = s.ang || 0; if (s.st === 'square') return [s.x + L, s.y + L]; return [s.x + Math.cos(a) * L, s.y + Math.sin(a) * L]; }
function shapeCaught(s) { const set = {}; shapeCells(s).forEach(([x, y]) => { set[x + ',' + y] = 1; }); return visible().filter(t => !t.dead && R.cells(t).some(([x, y]) => set[x + ',' + y])); }
function liveShape(id) { return (UI.aoeDrag && UI.aoeDrag.s && UI.aoeDrag.s.id === id) ? UI.aoeDrag.s : tok(id); }
function drawShapes(size) {
  const list = shapes().map(s => liveShape(s.id)); if (UI.aoeDrag && UI.aoeDrag.isNew) list.push(UI.aoeDrag.s);
  ctx.save();
  list.forEach(s => {
    if (!s || (s.hid && !isDM())) return;
    const col = s.col || '#e0573f', sel = s.id === UI.aoeSel || (UI.aoeDrag && UI.aoeDrag.s === s);
    ctx.globalAlpha = s.hid ? .6 : 1;
    ctx.fillStyle = col + '22'; shapeCells(s).forEach(([x, y]) => ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2));
    ctx.beginPath();
    if (s.st === 'circle') ctx.arc(s.x * size, s.y * size, s.len / 5 * size, 0, Math.PI * 2);
    else { const p = shapePoly(s); ctx.moveTo(p[0][0] * size, p[0][1] * size); p.slice(1).forEach(q => ctx.lineTo(q[0] * size, q[1] * size)); ctx.closePath(); }
    ctx.fillStyle = col + '40'; ctx.fill();
    ctx.lineWidth = sel ? 3 : 2; ctx.strokeStyle = col; if (s.hid || sel) ctx.setLineDash([7, 5]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s.x * size, s.y * size, 4, 0, 7); ctx.fill();
    if (sel || s.lbl) {
      const [hx, hy] = shapeHandle(s);
      if (sel && UI.tool === 'aoe' && canShape(s)) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx * size, hy * size, 7, 0, 7); ctx.fill(); ctx.stroke(); }
      const txt = (s.lbl ? s.lbl + ' · ' : '') + s.len + ' ft' + (s.st === 'line' ? ' × ' + (s.w || 5) : '') + (s.st === 'circle' ? ' radius' : '');
      ctx.font = '600 13px system-ui, sans-serif'; const tw = ctx.measureText(txt).width;
      const lx = (s.st === 'square' ? s.x + s.len / 10 : s.st === 'circle' ? s.x : (s.x + hx) / 2) * size, ly = (s.st === 'square' ? s.y + s.len / 10 : s.st === 'circle' ? s.y - s.len / 5 : (s.y + hy) / 2) * size - (s.st === 'circle' ? 12 : 0);
      ctx.fillStyle = 'rgba(10,12,11,.82)'; ctx.fillRect(lx - tw / 2 - 6, ly - 11, tw + 12, 22); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, lx, ly);
    }
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}
function shapeFromDrag(kind, a, b) {
  const s = { kind: 'shape', st: kind, col: UI.aoeCol, by: ST.uid, t: Date.now(), w: 5, ang: 0 };
  if (kind === 'square') { const o = [Math.round(a[0]), Math.round(a[1])], dx = b[0] - o[0], dy = b[1] - o[1], L = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy)))); s.len = L * 5; s.x = dx < 0 ? o[0] - L : o[0]; s.y = dy < 0 ? o[1] - L : o[1]; return s; }
  if (kind === 'circle') { s.x = Math.round(a[0]); s.y = Math.round(a[1]); s.len = Math.max(1, Math.round(Math.hypot(b[0] - s.x, b[1] - s.y))) * 5; return s; }
  s.x = snapTo(a[0], .5); s.y = snapTo(a[1], .5); s.len = Math.max(1, Math.round(Math.hypot(b[0] - s.x, b[1] - s.y))) * 5; s.ang = Math.atan2(b[1] - s.y, b[0] - s.x); return s;
}
const AOE_DEF = { square: 15, circle: 20, cone: 15, line: 30 };
function aoeDown(p) {
  // grab a handle, then a shape body, else start drawing a new one
  const size = cs(), sel = UI.aoeSel && tok(UI.aoeSel);
  if (sel && canShape(sel)) { const [hx, hy] = shapeHandle(sel); if (Math.hypot(hx - p[0], hy - p[1]) * size < 12) { UI.aoeDrag = { mode: 'handle', s: clone(sel), p0: p }; return; } }
  const hit = shapes().filter(s => canShape(s) && (!s.hid || isDM()) && inShape(s, p[0], p[1])).sort((a, b) => (b.t || 0) - (a.t || 0))[0];
  if (hit) { UI.aoeSel = hit.id; UI.aoeDrag = { mode: 'move', s: clone(hit), o: clone(hit), p0: p }; render(); return; }
  UI.aoeSel = null;
  UI.aoeDrag = { mode: 'new', isNew: true, a: p, s: Object.assign(shapeFromDrag(UI.aoeKind, p, p), { id: 'new' }), p0: p };
  render();
}
function aoeMove(p) {
  const d = UI.aoeDrag; if (!d) return;
  d.moved = d.moved || Math.hypot(p[0] - d.p0[0], p[1] - d.p0[1]) > .25;
  if (d.mode === 'new') d.s = Object.assign(shapeFromDrag(UI.aoeKind, d.a, p), { id: 'new', col: UI.aoeCol });
  else if (d.mode === 'move') { const q = (d.o.st === 'square' || d.o.st === 'circle') ? 1 : .5; d.s.x = d.o.x + snapTo(p[0] - d.p0[0], q); d.s.y = d.o.y + snapTo(p[1] - d.p0[1], q); }
  else if (d.mode === 'handle') {
    const s = d.s;
    if (s.st === 'square') s.len = Math.max(1, Math.round(Math.max(p[0] - s.x, p[1] - s.y))) * 5;
    else { s.len = Math.max(1, Math.round(Math.hypot(p[0] - s.x, p[1] - s.y))) * 5; if (s.st !== 'circle') s.ang = Math.atan2(p[1] - s.y, p[0] - s.x); }
  }
  dirty = true;
}
function aoeUp() {
  const d = UI.aoeDrag; UI.aoeDrag = null; if (!d) return;
  if (d.mode === 'new') {
    const s = d.s; delete s.id; s.col = UI.aoeCol;
    if (!d.moved) { s.len = AOE_DEF[s.st]; if (s.st === 'square') { s.x = Math.floor(d.a[0]) - 1; s.y = Math.floor(d.a[1]) - 1; } }
    const id = 'sh' + R.uid(); write('tokens/' + id, 'set', Object.assign(s, { id })); UI.aoeSel = id;
  } else if (d.moved) { const s = d.s; write('tokens/' + s.id, 'update', { x: s.x, y: s.y, len: s.len, ang: s.ang || 0 }); }
  render();
}
A.aoeKind = d => { UI.aoeKind = d.v; render(); };
A.aoeCol = d => { UI.aoeCol = d.v; const s = UI.aoeSel && tok(UI.aoeSel); if (s && canShape(s)) write('tokens/' + s.id, 'update', { col: d.v }); render(); };
A.aoeDel = () => { const s = UI.aoeSel && tok(UI.aoeSel); if (s && canShape(s)) write('tokens/' + s.id, 'delete'); UI.aoeSel = null; render(); };
A.aoeHide = () => { const s = UI.aoeSel && tok(UI.aoeSel); if (s && isDM()) write('tokens/' + s.id, 'update', { hid: !s.hid }); render(); };
A.aoeDesel = () => { UI.aoeSel = null; render(); };
A.aoeClear = d => { shapes().filter(s => d.v === 'all' ? isDM() : s.by === ST.uid).forEach(s => write('tokens/' + s.id, 'delete')); UI.aoeSel = null; render(); };
function aoeChange(el) {
  const k = el.dataset.c, s = UI.aoeSel && tok(UI.aoeSel); if (!s || !canShape(s)) return true;
  if (k === 'aoeLen') write('tokens/' + s.id, 'update', { len: Math.max(5, Math.min(500, Math.round((+el.value || 5) / 5) * 5)) });
  if (k === 'aoeW') write('tokens/' + s.id, 'update', { w: Math.max(5, Math.min(60, Math.round((+el.value || 5) / 5) * 5)) });
  if (k === 'aoeLbl') write('tokens/' + s.id, 'update', { lbl: el.value.slice(0, 30) });
  return true;
}

/* ---------- flyout ---------- */
const SVGI = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
const AOE_ICON = { square: SVGI('<rect x="4" y="4" width="16" height="16" rx="1"/>'), circle: SVGI('<circle cx="12" cy="12" r="8"/>'), cone: SVGI('<path d="M12 4l8 16H4z"/>'), line: SVGI('<path d="M4 20L20 4"/>') };
function renderFlyout() {
  let h = '';
  if (UI.tool === 'ruler') h = '<h3>Ruler</h3><p class="small" style="margin:0 0 6px">' + (UI.ruler.length > 1 ? 'Total: <b>' + rulerTotal() + ' ft</b> over ' + (UI.ruler.length - 1) + ' leg' + (UI.ruler.length > 2 ? 's' : '') + '.' : UI.ruler.length ? (touchy() ? 'Now tap where to measure to.' : 'Now click where to measure to.') : (touchy() ? 'Tap a starting point (a token or a square).' : 'Click a starting point (a token or a square).')) + '</p><p class="small muted" style="margin:0 0 6px">' + (touchy() ? 'Each tap adds a leg and keeps a running total. Press and hold, or tap Clear, to clear it.' : 'Each click adds a leg and keeps a running total. Right-click or Esc clears it.') + ' Diagonals count 5 ft per square, the same as movement.</p>' + (UI.ruler.length ? '<button class="btn sm" data-a="rulerClear">Clear</button>' : '');
  else if (UI.tool === 'snd') h = soundFlyHtml();
  else if (UI.tool === 'fog' && isDM()) {
    const has = !!manStr();
    h = '<h3>Fog of war brush</h3><div class="fgrid" style="grid-template-columns:1fr 1fr"><button data-a="fogMode" data-v="hide" aria-pressed="' + (UI.fogMode === 'hide') + '">Hide</button><button data-a="fogMode" data-v="reveal" aria-pressed="' + (UI.fogMode === 'reveal') + '">Reveal</button></div>' +
      '<div class="fgrid" style="grid-template-columns:repeat(3,1fr)"><button data-a="fogBrush" data-v="1" aria-pressed="' + (UI.fogBrush === 1) + '">1 square</button><button data-a="fogBrush" data-v="3" aria-pressed="' + (UI.fogBrush === 3) + '">3×3</button><button data-a="fogBrush" data-v="rect" aria-pressed="' + (UI.fogBrush === 'rect') + '">Box</button></div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-a="fogUndo"' + (UI.fogUndo.length ? '' : ' disabled') + '>Undo (Ctrl+Z)</button><button class="btn sm" data-a="fogAll" data-v="hide">Hide all</button><button class="btn sm" data-a="fogAll" data-v="reveal"' + (has ? '' : ' disabled') + '>Reveal all</button></div>' +
      '<p class="small muted" style="margin:8px 0 0">Click or drag across squares. Painted squares look shaded to you and are pitch black to players; creatures in them are hidden. This works with or without the automatic line-of-sight fog.</p>';
  } else if (UI.tool === 'aoe') {
    const s = UI.aoeSel && tok(UI.aoeSel);
    h = '<h3>Area shapes</h3><div class="fgrid">' + ['square', 'circle', 'cone', 'line'].map(k => '<button data-a="aoeKind" data-v="' + k + '" aria-pressed="' + (UI.aoeKind === k) + '" title="' + AOE_N[k] + '" aria-label="' + AOE_N[k] + '">' + AOE_ICON[k] + '</button>').join('') + '</div>' +
      '<div class="row" style="gap:6px;margin-bottom:8px">' + AOE_COLS.map(c => '<button class="swatch" data-a="aoeCol" data-v="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '" aria-pressed="' + ((s ? s.col : UI.aoeCol) === c) + '"></button>').join('') + '</div>';
    if (s && canShape(s)) {
      const caught = shapeCaught(s);
      h += '<div style="border-top:1px solid var(--line);padding-top:8px"><b>' + AOE_N[s.st] + '</b>' + (s.hid ? ' <span class="muted small">(hidden from players)</span>' : '') +
        '<div class="row" style="gap:6px;margin:6px 0;flex-wrap:wrap"><label class="small">' + (s.st === 'circle' ? 'Radius' : s.st === 'square' ? 'Side' : 'Length') + ' <input type="number" step="5" min="5" data-c="aoeLen" value="' + s.len + '"> ft</label>' +
        (s.st === 'line' ? '<label class="small">Width <input type="number" step="5" min="5" data-c="aoeW" value="' + (s.w || 5) + '"> ft</label>' : '') + '</div>' +
        '<input type="text" data-c="aoeLbl" placeholder="Label (e.g. Fireball)" value="' + esc(s.lbl || '') + '" maxlength="30" style="width:100%;margin-bottom:6px">' +
        (caught.length ? '<p class="small" style="margin:0 0 6px">In the area: ' + caught.map(t => esc(shownName(t))).join(', ') + '</p>' : '<p class="small muted" style="margin:0 0 6px">No one in the area.</p>') +
        '<div class="row" style="gap:6px;flex-wrap:wrap">' + (isDM() ? '<button class="btn sm" data-a="aoeHide">' + (s.hid ? 'Show players' : 'Hide from players') + '</button>' : '') + '<button class="btn sm" data-a="aoeDel">Delete</button><button class="btn sm" data-a="aoeDesel">Done</button></div></div>';
    } else h += '<p class="small muted" style="margin:0 0 8px">Drag on the map to draw a shape: from a corner for a square, from the centre for a circle, from the point of origin for a cone or line. Click without dragging for a standard size. Drag a shape to move it; drag its white dot to resize or turn it.</p>';
    const mine = shapes().filter(x => x.by === ST.uid).length, all = shapes().length;
    h += '<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">' + (mine ? '<button class="btn sm" data-a="aoeClear" data-v="mine">Clear my shapes</button>' : '') + (isDM() && all ? '<button class="btn sm" data-a="aoeClear" data-v="all">Clear all (' + all + ')</button>' : '') + '</div>';
  }
  const f = $('#flyout'); f.hidden = !h; setHTML('flyout', h);
}

/* ================= picture maps: upload a PNG/JPG, line up the grid, detect walls ================= */
const MI = { key: null, img: null, loading: null, mem: {} };
const CHUNK = 180000;
function mapImg() { const m = ST.table && ST.table.map; return m && m.img && m.img.key ? m.img : null; }
// fetch the picture for the current map (chunked in db docs, or memory/localStorage when solo)
function ensureMapImg() {
  const mi = mapImg(); if (!mi) { MI.key = null; MI.img = null; return null; }
  if (MI.key === mi.key && MI.img) return MI.img;
  if (MI.loading === mi.key) return null;
  MI.loading = mi.key; MI.img = null;
  (async () => {
    let src = MI.mem[mi.key];
    if (!src && !ST.live) { try { src = localStorage.getItem('ttg-mapimg-' + mi.key); } catch (e) { /* none */ } }
    if (!src && ST.live && ST.db) {
      const parts = [];
      for (let i = 0; i < (mi.n || 1); i++) { const d = await ST.db.doc('mapimg/' + mi.key + '_' + i).get(); const v = d.exists && d.data(); if (!v) throw new Error('missing part'); parts.push(v.d); }
      src = parts.join('');
    }
    if (!src) throw new Error('no picture');
    const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = src; });
    MI.mem[mi.key] = src;
    if (MI.loading === mi.key) { MI.img = im; MI.key = mi.key; MI.loading = null; staticKey = ''; dirty = true; }
  })().catch(() => { if (MI.loading === mi.key) { MI.loading = null; MI.key = mi.key; MI.img = null; MI.failed = mi.key; } });
  return null;
}
async function saveMapImg(key, src) {
  MI.mem[key] = src;
  const n = Math.ceil(src.length / CHUNK);
  if (!ST.live) { try { localStorage.setItem('ttg-mapimg-' + key, src); } catch (e) { toast('This device is out of room to keep the picture after a reload; it works until you close the page.'); } return n; }
  for (let i = 0; i < n; i++) await ST.db.doc('mapimg/' + key + '_' + i).set({ k: key, i, n, d: src.slice(i * CHUNK, (i + 1) * CHUNK) });
  return n;
}
async function dropMapImg(mi) {
  if (!mi) return;
  if (!ST.live) { try { localStorage.removeItem('ttg-mapimg-' + mi.key); } catch (e) { /* none */ } delete MI.mem[mi.key]; return; }
  if (!ST.db) return;
  for (let i = 0; i < (mi.n || 1); i++) { try { await ST.db.doc('mapimg/' + mi.key + '_' + i).delete(); } catch (e) { /* already gone */ } }
}
// draw the picture under the grid; returns true when drawn
function drawMapPicture(g, m, size) {
  const mi = mapImg(), im = ensureMapImg();
  if (!mi) return false;
  g.fillStyle = '#1b1e1c'; g.fillRect(0, 0, m.w * size, m.h * size);
  if (!im) { g.fillStyle = '#c9c2a8'; g.font = '16px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(MI.failed === mi.key ? 'Couldn\'t load the map picture.' : 'Loading the map picture…', m.w * size / 2, m.h * size / 2); return true; }
  const k = im.naturalWidth / (mi.iw || im.naturalWidth);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, mi.ox * k, mi.oy * k, m.w * mi.c * k, m.h * mi.c * k, 0, 0, m.w * size, m.h * size);
  if (mi.grid) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (let x = 0; x <= m.w; x++) { g.beginPath(); g.moveTo(x * size + .5, 0); g.lineTo(x * size + .5, m.h * size); g.stroke(); } for (let y = 0; y <= m.h; y++) { g.beginPath(); g.moveTo(0, y * size + .5); g.lineTo(m.w * size, y * size + .5); g.stroke(); } }
  return true;
}
// DM aid: tint the squares the game treats as walls / water / rubble
function drawWallOverlay(size) {
  if (!mapImg() || !isDM() || !(UI.mode === 'paint' || UI.showWalls)) return;
  const m = ST.table.map; ctx.save();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const ch = m.cells[y * m.w + x], px = x * size, py = y * size;
    if (ch === '#') { ctx.fillStyle = 'rgba(224,87,63,.38)'; ctx.fillRect(px + 1, py + 1, size - 2, size - 2); }
    else if (ch === '~') { ctx.fillStyle = 'rgba(80,150,230,.35)'; ctx.fillRect(px + 1, py + 1, size - 2, size - 2); }
    else if (ch === ':') { ctx.fillStyle = 'rgba(227,176,75,.35)'; ctx.fillRect(px + 1, py + 1, size - 2, size - 2); }
  }
  ctx.restore();
}

/* ---------- analysis (runs on a grey copy of the picture) ---------- */
function greyOf(im, maxSide) {
  const s = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
  const W = Math.round(im.naturalWidth * s), H = Math.round(im.naturalHeight * s);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) a[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
  return { W, H, a, s };
}
// find the grid spacing and offset from thin lines between light pixels
function detectGrid(G) {
  const { W, H, a } = G, k = Math.max(2, Math.round(Math.min(W, H) / 900));
  const vx = new Float64Array(W), vy = new Float64Array(H);
  // only long straight runs count, so hatching and furniture don't look like grid lines
  const RUN = Math.max(10, Math.round(Math.min(W, H) / 120));
  const ridgeV = (x, y) => { const l = a[y * W + x - 3 * k], r = a[y * W + x + 3 * k]; if (l < 190 || r < 190) return 0; const v = (l + r) / 2 - a[y * W + x]; return v > 30 ? v : 0; };
  const ridgeH = (x, y) => { const u = a[(y - 3 * k) * W + x], dn = a[(y + 3 * k) * W + x]; if (u < 190 || dn < 190) return 0; const v = (u + dn) / 2 - a[y * W + x]; return v > 30 ? v : 0; };
  for (let x = 3 * k; x < W - 3 * k; x++) { let run = 0, sum = 0; for (let y = 0; y <= H; y++) { const v = y < H ? Math.max(ridgeV(x, y), x > 3 * k ? ridgeV(x - 1, y) * .5 : 0) : 0; if (v) { run++; sum += v; } else { if (run >= RUN) vx[x] += sum; run = 0; sum = 0; } } }
  for (let y = 3 * k; y < H - 3 * k; y++) { let run = 0, sum = 0; for (let x = 0; x <= W; x++) { const v = x < W ? Math.max(ridgeH(x, y), y > 3 * k ? ridgeH(x, y - 1) * .5 : 0) : 0; if (v) { run++; sum += v; } else { if (run >= RUN) vy[y] += sum; run = 0; sum = 0; } } }
  const comb = (prof, p) => { const nb = Math.round(p), h = new Float64Array(nb + 1); let tot = 0; for (let i = 0; i < prof.length; i++) { if (!prof[i]) continue; h[Math.round(i % p) % nb] += prof[i]; tot += prof[i]; } let o = 0; for (let i = 1; i < nb; i++) if (h[i] + h[(i + 1) % nb] * .5 > h[o] + h[(o + 1) % nb] * .5) o = i; return { s: tot ? (h[o] + h[(o + 1) % nb] + h[(o + nb - 1) % nb]) / tot : 0, o }; };
  const lo = Math.max(12, Math.min(W, H) / 80), hi = Math.min(W, H) / 4;
  const cands = [];
  for (let p = lo; p <= hi; p += .05) { const A = comb(vx, p), B = comb(vy, p); cands.push({ s: A.s + B.s, p, ox: A.o, oy: B.o }); }
  const top = Math.max(...cands.map(c => c.s)); if (!(top >= .12)) return null;
  // a real grid has a line at (nearly) every tooth; a half-size guess misses every other one
  const hitRate = (prof, p, o) => {
    let mx = 0; for (let i = 0; i < prof.length; i++) mx = Math.max(mx, prof[i]);
    const span = []; for (let i = 0; i < prof.length; i++) if (prof[i] > mx * .1) span.push(i);
    if (!span.length) return 0; const a = span[0], z = span[span.length - 1];
    const teeth = []; for (let x = o; x < prof.length; x += p) if (x >= a - 1 && x <= z + 1) { let v = 0; for (let d = -2; d <= 2; d++) { const k = Math.round(x) + d; if (k >= 0 && k < prof.length) v = Math.max(v, prof[k]); } teeth.push(v); }
    if (teeth.length < 3) return 0; const ref = teeth.slice().sort((q, r) => r - q)[Math.floor(teeth.length * .25)];
    return teeth.filter(v => v > ref * .12).length / teeth.length;
  };
  let best = null;
  cands.filter(c => c.s >= top * .6).forEach(c => { c.f = c.s * Math.pow(hitRate(vx, c.p, c.ox) * hitRate(vy, c.p, c.oy), 1.5); if (!best || c.f > best.f * 1.04) best = c; });
  if (!best) return null;
  // refine each offset to the centre of mass of the line peak
  const refine = (prof, p, o) => { let sw = 0, sx = 0; for (let i = 0; i < prof.length; i++) { if (!prof[i]) continue; let d = ((i - o) % p + p) % p; if (d > p / 2) d -= p; if (Math.abs(d) < 2.5) { sw += prof[i]; sx += prof[i] * d; } } return ((o + (sw ? sx / sw : 0)) % p + p) % p; };
  return { c: best.p, ox: refine(vx, best.p, best.ox), oy: refine(vy, best.p, best.oy) };
}
// sort each square into floor or wall
function detectWalls(G, c, ox, oy, w, h, sens) {
  const { W, a } = G, light = new Float32Array(w * h), grid = new Float32Array(w * h);
  const px = (x, y) => a[Math.min(G.H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))];
  const r = Math.max(3, Math.round(c * .08));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let n = 0, l = 0;
    for (let v = .2; v <= .8; v += .05) for (let u = .2; u <= .8; u += .05) { n++; if (px(ox + (i + u) * c, oy + (j + v) * c) > 200) l++; }
    light[j * w + i] = l / n;
    let hits = 0, tries = 0;
    for (let k = 0; k < 4; k++) for (let t = .2; t <= .81; t += .1) {
      let mn = 255, e0, e1;
      if (k < 2) { const x = ox + (i + k) * c, y = oy + (j + t) * c; e0 = px(x - r, y); e1 = px(x + r, y); for (let d = -r + 1; d < r; d++) mn = Math.min(mn, px(x + d, y)); }
      else { const y = oy + (j + k - 2) * c, x = ox + (i + t) * c; e0 = px(x, y - r); e1 = px(x, y + r); for (let d = -r + 1; d < r; d++) mn = Math.min(mn, px(x, y + d)); }
      tries++; if (mn < 170 && e0 > 195 && e1 > 195) hits++;
    }
    grid[j * w + i] = hits / tries;
  }
  const lt = .6 - (sens - 5) * .04;
  let F = Array.from(light, (l, i) => l > lt && grid[i] >= .12);
  const nb = (F2, i) => { const x = i % w, y = (i / w) | 0; let s = 0; if (x > 0 && F2[i - 1]) s++; if (x < w - 1 && F2[i + 1]) s++; if (y > 0 && F2[i - w]) s++; if (y < h - 1 && F2[i + w]) s++; return s; };
  for (let it = 0; it < 3; it++) { const N = F.slice(); for (let i = 0; i < w * h; i++) if (!F[i] && light[i] > lt && grid[i] > 0 && nb(F, i) >= 2) N[i] = true; F = N; }
  // drop specks: floor patches of 1–2 squares are usually stray marks
  const seen = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!F[i] || seen[i]) continue;
    const st = [i], comp = []; seen[i] = 1;
    while (st.length) { const q = st.pop(); comp.push(q); const x = q % w; [q - 1, q + 1, q - w, q + w].forEach((z, k) => { if (z < 0 || z >= w * h || (k === 0 && x === 0) || (k === 1 && x === w - 1)) return; if (F[z] && !seen[z]) { seen[z] = 1; st.push(z); } }); }
    if (comp.length <= 2) comp.forEach(q => { F[q] = false; });
  }
  return F.map(f => f ? '.' : '#').join('');
}

/* ---------- setup window ---------- */
A.imPick = () => { const f = $('#imFile'); if (f) f.click(); };
// Universal VTT (.dd2vtt from Dungeondraft or Dungeon Alchemist, .df2vtt, .uvtt): picture + walls + doors + lights in one file
async function imLoadUvtt(file) {
  if (file.size > 80e6) { toast('That file is too large (over 80 MB).'); return; }
  let j; try { j = JSON.parse(await file.text()); } catch (e) { toast('Couldn\'t read that file as a Universal VTT map.'); return; }
  const res = j && j.resolution, img = j && j.image;
  if (!res || !res.map_size || !img) { toast('That file has no map picture or size in it.'); return; }
  const ox = (res.map_origin && +res.map_origin.x) || 0, oy = (res.map_origin && +res.map_origin.y) || 0;
  const w = Math.round(+res.map_size.x), h = Math.round(+res.map_size.y);
  if (!(w > 0 && h > 0) || w > 160 || h > 160) { toast('That map is ' + w + ' × ' + h + ' squares; the game handles up to 160 × 160.'); return; }
  const b64 = String(img).replace(/^data:[^,]*,/, '').replace(/\s+/g, ''), mime = b64.startsWith('/9j/') ? 'image/jpeg' : b64.startsWith('UklGR') ? 'image/webp' : 'image/png';
  const im = new Image();
  try { await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = 'data:' + mime + ';base64,' + b64; }); } catch (e) { toast('Couldn\'t open the picture inside that file.'); return; }
  const r1 = v => Math.round(v * 100) / 100, P = p => [r1(+p.x - ox), r1(+p.y - oy)];
  const segs = [];
  const addLines = (polys, kind) => (polys || []).forEach(poly => { for (let i = 1; i < (poly || []).length; i++) { const a = P(poly[i - 1]), b = P(poly[i]); if (a[0] !== b[0] || a[1] !== b[1]) segs.push([a[0], a[1], b[0], b[1], kind]); } });
  addLines(j.line_of_sight, 'w'); addLines(j.objects_line_of_sight, 'o');
  const dopen = {}; let nd = 0;
  (j.portals || []).forEach(pt => { const bd = pt.bounds || []; if (bd.length < 2) return; const a = P(bd[0]), b = P(bd[1]); segs.push([a[0], a[1], b[0], b[1], 'd', nd]); if (pt.closed === false) dopen[nd] = true; nd++; });
  const lights = (j.lights || []).map(L => { const p = P(L.position || {}); return { x: p[0], y: p[1], r: Math.max(1, Math.min(30, +L.range || 4)) }; }).filter(L => isFinite(L.x) && isFinite(L.y));
  const G = greyOf(im, 2400), c = G.W / w;
  const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40) || 'Battle map';
  UI.im = { im, G, name, sens: 5, walls: 'uvtt', grid: false, busy: false, c, ox: 0, oy: 0, found: true, uvtt: { w, h, segs, dopen, lights, doors: nd } };
  imRedetect();
}
async function imLoadFile(file) {
  if (!file) return;
  if (/\.(dd2vtt|df2vtt|uvtt|json)$/i.test(file.name)) return imLoadUvtt(file);
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { toast('Pick a PNG, JPG or WebP picture, or a Universal VTT file (.dd2vtt).'); return; }
  if (file.size > 40e6) { toast('That picture is too large. Try one under 40 MB.'); return; }
  const url = URL.createObjectURL(file), im = new Image();
  try { await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; }); } catch (e) { toast('Couldn\'t read that picture.'); return; }
  const G = greyOf(im, 2400);
  const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40) || 'Picture map';
  UI.im = { im, G, name, sens: 5, walls: 'auto', grid: false, busy: true };
  renderImSetup();
  await new Promise(r => setTimeout(r, 30));
  const g = detectGrid(G);
  if (g) Object.assign(UI.im, { c: g.c, ox: g.ox, oy: g.oy, found: true });
  else Object.assign(UI.im, { c: Math.max(20, Math.round(G.W / 30)), ox: 0, oy: 0, found: false });
  imRedetect();
}
function imDims(s) { if (s.uvtt) return [s.uvtt.w, s.uvtt.h]; const w = Math.floor((s.G.W - s.ox + 1) / s.c), h = Math.floor((s.G.H - s.oy + 1) / s.c); return [Math.max(1, Math.min(120, w)), Math.max(1, Math.min(120, h))]; }
function imRedetect() {
  const s = UI.im; if (!s) return; const [w, h] = imDims(s);
  const gk = [s.c, s.ox, s.oy].map(v => v.toFixed(2)).join();
  if (s.gridKey !== gk) { s.edits = {}; s.gridKey = gk; }
  const base = s.walls === 'auto' && !s.uvtt ? detectWalls(s.G, s.c, s.ox, s.oy, w, h, s.sens) : '.'.repeat(w * h);
  const arr = base.split(''); Object.keys(s.edits || {}).forEach(i => { if (+i < arr.length) arr[+i] = s.edits[i]; });
  s.cells = arr.join(''); s.base = base;
  s.w = w; s.h = h; s.busy = false; renderImSetup();
}
function renderImSetup() {
  const el = $('#imset'), s = UI.im; if (!el) return;
  if (!s) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  if (!el.dataset.built) {
    el.dataset.built = '1';
    el.innerHTML = '<div class="sheet" style="max-width:1100px;width:96vw"><header><h2>Picture map</h2><button class="btn sm" data-a="imClose" aria-label="Close">✕</button></header><div class="imbody"><div class="imprev"><canvas id="imCv" style="cursor:crosshair;touch-action:none"></canvas></div><div class="imside" id="imSide"></div></div></div>';
    const cvp = $('#imCv');
    const cellAtPv = e => { const S = UI.im; if (!S || !S.pk) return null; const r = cvp.getBoundingClientRect(), f = cvp.width / r.width; const x = Math.floor(((e.clientX - r.left) * f - S.ox * S.pk) / (S.c * S.pk)), y = Math.floor(((e.clientY - r.top) * f - S.oy * S.pk) / (S.c * S.pk)); return x >= 0 && y >= 0 && x < S.w && y < S.h ? y * S.w + x : null; };
    const paintPv = i => { const S = UI.im; if (i == null || !S.cells || !S.pv) return; if (S.cells[i] === S.pv) return; S.edits = S.edits || {}; if (S.base && S.base[i] === S.pv) delete S.edits[i]; else S.edits[i] = S.pv; S.cells = S.cells.slice(0, i) + S.pv + S.cells.slice(i + 1); imPreview(); };
    cvp.addEventListener('pointerdown', e => { const S = UI.im, i = cellAtPv(e); if (!S || i == null || !S.cells || S.busy) return; S.pv = S.cells[i] === '#' ? '.' : '#'; try { cvp.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } paintPv(i); });
    cvp.addEventListener('pointermove', e => { const S = UI.im; if (S && S.pv) paintPv(cellAtPv(e)); });
    const end = () => { const S = UI.im; if (S && S.pv) { S.pv = null; renderImSetup(); } };
    cvp.addEventListener('pointerup', end); cvp.addEventListener('pointercancel', end);
  }
  let h = '';
  if (s.busy) h = '<p>Looking for the grid…</p>';
  else if (s.uvtt) {
    const u = s.uvtt, nw = u.segs.filter(g => g[4] !== 'd').length;
    h = '<p class="small" style="margin:0 0 8px"><b>Universal VTT map</b>: <b>' + u.w + ' × ' + u.h + '</b> squares, ' + nw + ' wall section' + (nw === 1 ? '' : 's') + ', ' + u.doors + ' door' + (u.doors === 1 ? '' : 's') + ' and ' + u.lights.length + ' light' + (u.lights.length === 1 ? '' : 's') + ', all taken from the file. Walls (red) block movement and sight; doors (brown) open and close with a tap; lit areas can be seen from a distance.</p>' +
      '<label class="f">Map name<input type="text" data-c="imName" value="' + esc(s.name) + '" maxlength="40"></label>' +
      '<label class="pick" style="margin-top:6px"><input type="checkbox" class="tg" data-c="imGrid"' + (s.grid ? ' checked' : '') + '>Draw the game\'s grid on top (for maps without one)</label>' +
      '<div class="row" style="margin-top:12px;gap:8px">' + (UI.confirm === 'imgo' ? '<button class="btn pri" data-a="imGo" data-v="yes">Replace the current map?</button>' : '<button class="btn pri" data-a="imGo">Use this map</button>') + '<button class="btn" data-a="imClose">Cancel</button></div>';
  } else {
    const sq = s.c / s.G.s;
    h = '<p class="small" style="margin:0 0 8px">' + (s.found ? 'Found a grid of <b>' + s.w + ' × ' + s.h + '</b> squares. Check that the blue lines sit on the picture\'s grid.' : '<b>No grid found.</b> Set the square size so the blue lines match your map.') + '</p>' +
      '<label class="f">Map name<input type="text" data-c="imName" value="' + esc(s.name) + '" maxlength="40"></label>' +
      '<h3>Grid</h3><div class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><span class="small">Square size</span><button class="btn sm" data-a="imAdj" data-k="c" data-v="-1">−</button><input type="number" step="0.1" data-c="imC" value="' + sq.toFixed(1) + '" style="width:80px"><button class="btn sm" data-a="imAdj" data-k="c" data-v="1">+</button><span class="small muted">px</span></div>' +
      '<div class="row" style="gap:6px;align-items:center;margin-top:6px;flex-wrap:wrap"><span class="small">Shift grid</span><button class="btn sm" data-a="imAdj" data-k="ox" data-v="-1">←</button><button class="btn sm" data-a="imAdj" data-k="ox" data-v="1">→</button><button class="btn sm" data-a="imAdj" data-k="oy" data-v="-1">↑</button><button class="btn sm" data-a="imAdj" data-k="oy" data-v="1">↓</button><button class="btn sm" data-a="imFind">Find grid again</button></div>' +
      '<label class="pick" style="margin-top:6px"><input type="checkbox" class="tg" data-c="imGrid"' + (s.grid ? ' checked' : '') + '>Draw the game\'s grid on top (for maps without one)</label>' +
      '<h3>Walls</h3><div class="seg" role="group"><button data-a="imWalls" data-v="auto" aria-pressed="' + (s.walls === 'auto') + '">Detect walls</button><button data-a="imWalls" data-v="open" aria-pressed="' + (s.walls === 'open') + '">All open ground</button></div>' +
      (s.walls === 'auto' ? '<label class="f" style="margin-top:6px">Floor sensitivity <input type="range" min="1" max="9" data-c="imSens" value="' + s.sens + '"></label><p class="small muted" style="margin:2px 0 0">Red squares will block movement and sight. Raise sensitivity if floor is marked red; lower it if rock is left clear.</p>' : '<p class="small muted" style="margin:6px 0 0">Nothing blocks movement or sight. Good for outdoor battle maps; you can paint walls later.</p>') +
      '<p class="small" style="margin:10px 0 0"><b>Click a square on the picture</b> to switch it between wall (red) and floor (clear). Drag to fix several at once.' + (Object.keys(s.edits || {}).length ? ' <button class="btn sm" data-a="imUndoEdits">Undo my ' + Object.keys(s.edits).length + ' fix' + (Object.keys(s.edits).length > 1 ? 'es' : '') + '</button>' : '') + '</p>' +
      '<p class="small" style="margin:8px 0 0">After loading, fix any square with <b>DM → Map → Paint terrain</b> (walls show tinted while you paint), and add doors there too.</p>' +
      '<div class="row" style="margin-top:12px;gap:8px">' + (UI.confirm === 'imgo' ? '<button class="btn pri" data-a="imGo" data-v="yes">Replace the current map?</button>' : '<button class="btn pri" data-a="imGo">Use this map</button>') + '<button class="btn" data-a="imClose">Cancel</button></div>';
  }
  setHTML('imSide', h);
  imPreview();
}
function imPreview() {
  const s = UI.im, cvp = $('#imCv'); if (!s || !cvp || s.busy) return;
  const box = cvp.parentElement, maxW = Math.max(300, box.clientWidth - 4), maxH = Math.max(300, (window.innerHeight || 800) * .72);
  const k = Math.min(maxW / s.G.W, maxH / s.G.H), W = Math.round(s.G.W * k), H = Math.round(s.G.H * k); s.pk = k;
  cvp.width = W; cvp.height = H; const g = cvp.getContext('2d'); if (!g) return;
  g.drawImage(s.im, 0, 0, W, H);
  const c = s.c * k, ox = s.ox * k, oy = s.oy * k;
  if (s.cells) for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.cells[y * s.w + x] === '#') { g.fillStyle = 'rgba(224,87,63,.4)'; g.fillRect(ox + x * c, oy + y * c, c, c); }
  if (s.uvtt) {
    g.lineCap = 'round'; s.uvtt.segs.forEach(q => { g.strokeStyle = q[4] === 'd' ? '#c98a3e' : q[4] === 'o' ? 'rgba(255,170,90,.9)' : 'rgba(235,70,50,.95)'; g.lineWidth = q[4] === 'd' ? 5 : 3; g.beginPath(); g.moveTo(q[0] * c, q[1] * c); g.lineTo(q[2] * c, q[3] * c); g.stroke(); });
    s.uvtt.lights.forEach(L => { g.fillStyle = 'rgba(255,214,110,.9)'; g.beginPath(); g.arc(L.x * c, L.y * c, Math.max(3, c * .18), 0, 7); g.fill(); g.strokeStyle = 'rgba(255,214,110,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(L.x * c, L.y * c, L.r * c, 0, 7); g.stroke(); });
    return;
  }
  g.strokeStyle = 'rgba(40,110,255,.75)'; g.lineWidth = 1;
  for (let x = 0; x <= s.w; x++) { g.beginPath(); g.moveTo(ox + x * c + .5, oy); g.lineTo(ox + x * c + .5, oy + s.h * c); g.stroke(); }
  for (let y = 0; y <= s.h; y++) { g.beginPath(); g.moveTo(ox, oy + y * c + .5); g.lineTo(ox + s.w * c, oy + y * c + .5); g.stroke(); }
}
let imT = null;
const imLater = () => { clearTimeout(imT); imT = setTimeout(imRedetect, 120); };
A.imAdj = d => { const s = UI.im; if (!s) return; const v = +d.v; if (d.k === 'c') s.c = Math.max(8, s.c + v * .1 * s.G.s * 2); else s[d.k] = ((s[d.k] + v * Math.max(1, s.c / 30)) % s.c + s.c) % s.c; s.found = true; imLater(); imQuick(); };
function imQuick() { const s = UI.im; const [w, h] = imDims(s); if (w !== s.w || h !== s.h) s.cells = null; s.w = w; s.h = h; imPreview(); }
A.imFind = () => { const s = UI.im; if (!s) return; const g = detectGrid(s.G); if (g) Object.assign(s, { c: g.c, ox: g.ox, oy: g.oy, found: true }); else toast('Couldn\'t find a grid. Set the square size by hand.'); imRedetect(); };
A.imUndoEdits = () => { if (UI.im) { UI.im.edits = {}; imRedetect(); } };
A.imWalls = d => { if (UI.im) { UI.im.walls = d.v; imRedetect(); } };
A.imClose = () => { UI.im = null; UI.confirm = null; renderImSetup(); };
function imChange(el) {
  const s = UI.im, k = el.dataset.c;
  if (k === 'imFile') { imLoadFile(el.files && el.files[0]); el.value = ''; return true; }
  if (!s) return false;
  if (k === 'imName') { s.name = el.value.slice(0, 40); return true; }
  if (k === 'imC') { const v = +el.value; if (v >= 8) { s.c = v * s.G.s; s.found = true; imRedetect(); } return true; }
  if (k === 'imSens') { s.sens = +el.value; imRedetect(); return true; }
  if (k === 'imGrid') { s.grid = el.checked; return true; }
  return false;
}
A.imGo = async d => {
  const s = UI.im; if (!s || s.busy || !s.cells) return;
  if (d.v !== 'yes' && (toks().some(t => t.kind !== 'pc') || props().length)) { UI.confirm = 'imgo'; renderImSetup(); return; }
  UI.confirm = null; s.busy = true; renderImSetup();
  // store the picture at about 56 px per square, at most 2600 px on its long side
  const target = Math.min(1, 56 / (s.c / s.G.s), 2600 / Math.max(s.im.naturalWidth, s.im.naturalHeight));
  const W = Math.round(s.im.naturalWidth * target), H = Math.round(s.im.naturalHeight * target);
  const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const g2 = c2.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, W, H); g2.imageSmoothingQuality = 'high'; g2.drawImage(s.im, 0, 0, W, H);
  let src = c2.toDataURL('image/webp', .85); if (!/^data:image\/webp/.test(src) || src.length > 2.4e6) src = c2.toDataURL('image/jpeg', .82);
  const f = W / s.G.W, key = 'm' + R.uid();
  let n;
  try { n = await saveMapImg(key, src); } catch (e) { s.busy = false; renderImSetup(); toast('Couldn\'t save the picture. Try a smaller one.'); return; }
  const old = mapImg();
  const m = { w: s.w, h: s.h, cells: s.cells, theme: 'image', name: s.name || 'Picture map', rooms: [], img: { key, n, iw: W, ih: H, c: s.c * f, ox: s.ox * f, oy: s.oy * f, grid: !!s.grid }, segs: s.uvtt ? s.uvtt.segs : null, dopen: s.uvtt ? s.uvtt.dopen : null, lights: s.uvtt ? s.uvtt.lights : null };
  shapes().forEach(x => write('tokens/' + x.id, 'delete')); UI.fogUndo = [];
  seenLocal = null;
  write('table/main', 'update', { map: m, fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1, on: true } });
  staticKey = ''; UI.cs = 0; UI.zoomed = false;
  toks().forEach(t => { if (t.x >= m.w || t.y >= m.h || R.blocked(m, t.x, t.y)) { const [x, y] = freeSpot([Math.floor(m.w / 2), Math.floor(m.h / 2)], t.sz || 1); const nt = clone(t); nt.x = x; nt.y = y; saveTok(t, nt); } });
  if (old && old.key !== key) dropMapImg(old);
  UI.im = null; renderImSetup(); UI.dmSub = 'map'; render();
  toast('Map loaded: ' + m.w + ' × ' + m.h + ' squares. Paint any walls or doors the detection missed.');
};
A.showWalls = () => { UI.showWalls = !UI.showWalls; dirty = true; render(); };
A.imToggleGrid = () => { const mi = mapImg(); if (mi) { write('table/main', 'update', { map: { img: { grid: !mi.grid } } }); staticKey = ''; } };
function imDMHtml() {
  const mi = mapImg();
  let h = '<h3>Your own map picture</h3><p class="small muted" style="margin:0 0 6px">Load a PNG or JPG battle map (the game finds its grid and works out the walls, then you touch it up), or a <b>Universal VTT</b> file (.dd2vtt from Dungeon Alchemist or Dungeondraft), which brings its walls, doors and lights with it.</p><div class="row"><button class="btn sm pri" data-a="imPick">Load a picture or .dd2vtt…</button><input type="file" id="imFile" data-c="imFile" accept="image/png,image/jpeg,image/webp,.dd2vtt,.df2vtt,.uvtt" hidden>';
  if (mi) h += '' + sw(UI.showWalls, 'showWalls', 'Show wall squares') + '' + sw(mi.grid, 'imToggleGrid', 'Grid lines') + '';
  return h + '</div>';
}

/* ================= Maps panel: saved map library, picture maps, random dungeons, templates ================= */
ST.maps = {};
function mapsLocalLoad() { try { ST.maps = JSON.parse(localStorage.getItem('ttg-maps') || '{}') || {}; } catch (e) { ST.maps = {}; } }
function mapsLocalSave() { try { localStorage.setItem('ttg-maps', JSON.stringify(ST.maps)); } catch (e) { toast('This device is out of room for saved maps.'); } }
const libMaps = () => Object.values(ST.maps || {}).sort((a, b) => (b.t || 0) - (a.t || 0));
function imgInUse(key) { const cur = mapImg(); return (cur && cur.key === key) || libMaps().some(e => e.map && e.map.img && e.map.img.key === key); }
// called after the table's map is replaced: drop the old picture unless something still uses it
function releaseImg(old) { if (old && old.key && !imgInUse(old.key)) dropMapImg(old); }
function mapThumb() {
  const m = ST.table.map, size = 12, c = document.createElement('canvas'); c.width = m.w * size; c.height = m.h * size;
  const g = c.getContext('2d'); if (!g) return '';
  if (!drawMapPicture(g, m, size)) { const st = drawStatic(m, size); if (st) g.drawImage(st, 0, 0, c.width, c.height); staticKey = ''; }
  const k = Math.min(1, 220 / c.width, 150 / c.height), t = document.createElement('canvas'); t.width = Math.round(c.width * k); t.height = Math.round(c.height * k);
  t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  try { return t.toDataURL('image/jpeg', .7); } catch (e) { return ''; }
}
/* ---------- house rules: a practice fight on a test map, then everything put back ---------- */
const PRACTICE_FOES = [['6 goblins', [['Goblin', 6]]], ['4 orcs', [['Orc', 4]]], ['3 bugbears', [['Bugbear', 3]]], ['2 ogres', [['Ogre', 2]]], ['A troll', [['Troll', 1]]]];
const PRACTICE_PARTY = [
  { name: 'Practice · Brann', race: 'dwarf', color: '#c0803a', abil: { str: 15, dex: 11, con: 14, int: 9, wis: 10, cha: 10 }, sk: { blades: 2, block: 2, heavy: 2, parry: 1, endure: 1, athletics: 1, perception: 1 }, gear: ['Chain Mail', 'Shield', 'Longsword'] },
  { name: 'Practice · Wren', race: 'halfling', color: '#3fa796', abil: { str: 10, dex: 16, con: 12, int: 11, wis: 10, cha: 12 }, sk: { blades: 2, dodge: 2, stealth: 2, evade: 1, light: 1, locks: 1, bows: 1 }, gear: ['Leather Armor', 'Shortsword', 'Dagger'] },
  { name: 'Practice · Mother Rue', race: 'human', color: '#c9b458', abil: { str: 13, dex: 9, con: 12, int: 10, wis: 15, cha: 11 }, sk: { axes: 2, block: 2, restoration: 2, resolve: 1, heavy: 1, healing: 1, lore: 1 }, gear: ['Chain Mail', 'Shield', 'Mace'], book: ['Cure Light Wounds', 'Protection from Evil'] },
  { name: 'Practice · Ilse', race: 'elf', color: '#7d6bd1', abil: { str: 9, dex: 13, con: 11, int: 16, wis: 12, cha: 10 }, sk: { destruction: 2, conjuration: 2, dodge: 2, evade: 1, illusion: 1, lore: 1, perception: 1 }, gear: ['Walking Staff', 'Dagger'], book: ['Magic Missile', 'Bound Weapon', 'Bound Companion', 'Sleep'], comp: ['Wolf, Normal'] }];
function practiceItem(n) { const e = bfShopList().find(x => x.n === n) || bfShopList().find(x => x.n.startsWith(n)); return e ? Object.assign({}, e.item) : null; }
function practiceSpawn(foe, W, H) {
  CLON = true; BR.house.classless = true; const ids = [];
  PRACTICE_PARTY.forEach((pp, i) => { const items = pp.gear.map(practiceItem).filter(Boolean), M = CL.max({ abil: pp.abil });
    const t = BR.buildPC({ name: pp.name, color: pp.color, race: pp.race, cls: 'classless', abil: pp.abil, hp: M.mettle, gold: 0, items, book: (pp.book || []).slice(), owner: ST.uid });
    t.cl = { sk: Object.assign({}, pp.sk), mk: {}, might: M.might, mental: M.mental, gain: 0, comp: (pp.comp || []).slice() }; BR.refresh(t); t.x = 3; t.y = 4 + i * 2; t.practice = true; t.id = R.uid(); putTok(t); ids.push(t.id); });
  let n = 0; foe[1].forEach(([nm, cnt]) => { const mi = BD.monsters.findIndex(m => m.n === nm); if (mi < 0) return; for (let k = 0; k < cnt; k++) { const t = CL.monster(BR.monster(mi)); t.x = W - 4 - (n % 2) * 2; t.y = 3 + Math.floor(n / 2) * 3 + (n % 2); if (t.y >= H - 1) t.y = H - 2; t.side = 'foe'; t.practice = true; t.id = R.uid(); putTok(t); ids.push(t.id); n++; } });
  return ids;
}
A.practiceStart = d => {
  if (!isDM()) return; const foe = PRACTICE_FOES[+d.v]; if (!foe) return; if (ST.table.practice && ST.table.practice.on) return toast('A practice fight is already running.');
  // 1. remember the map (in your maps list) and where everyone stood
  const mid = 'map' + R.uid(), now0 = new Date(), e = { id: mid, name: 'Before practice ' + now0.toLocaleDateString() + ' ' + now0.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), t: Date.now(), map: clone(ST.table.map), props: props().map(p => { const q = clone(p); delete q.id; return q; }), thumb: mapThumb() };
  ST.maps[mid] = e; if (ST.live && ST.db) ST.db.doc('maps/' + mid).set(e).catch(() => toast('Couldn\'t save the map first. Practice not started.')); else mapsLocalSave();
  const keep = {}; toks().forEach(t => { keep[t.id] = { x: t.x, y: t.y, hidden: !!t.hidden }; });
  if (inCombat()) write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1 } });
  write('table/main', 'update', { practice: { on: true, foe: +d.v, map: mid, keep, fog: clone(ST.table.fog || {}), classless: tntOn(), fp: !!ST.table.fpAll }, classless: true, fpAll: false });
  toks().forEach(t => write('tokens/' + t.id, 'update', { hidden: true, x: 0, y: 0 })); props().forEach(p => write('tokens/' + p.id, 'delete')); shapes().forEach(p => write('tokens/' + p.id, 'delete'));
  // 2. a stone arena with a few pillars
  const W = 22, H = 14, cells = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cells.push(x === 0 || y === 0 || x === W - 1 || y === H - 1 || ((x === 7 || x === 14) && (y === 4 || y === 9)) ? '#' : '.');
  write('table/main', 'update', { map: { w: W, h: H, cells: cells.join(''), ceil: null, theme: 'dungeon', name: 'Practice arena', rooms: [], img: null, segs: null, dopen: null, lights: null }, fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1, on: false } });
  // 3. the practice party (classless) and the foes
  const ids = practiceSpawn(foe, W, H);
  write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1, roster: ids } });
  staticKey = ''; UI.cs = 0; UI.zoomed = false; UI.tab = '';
  addLog({ k: 'sys', head: '⚔ Practice fight: four classless adventurers against ' + foe[0] + '. Your map is saved as "' + e.name + '"; End practice (DM → Rules) puts everything back.', lines: ['Brann: chain, shield and longsword (blocks). Wren: leather and shortsword (dodges). Mother Rue: chain, shield, mace and healing. Ilse: robes, staff and spells (Magic Missile, Bound Weapon, Bound Companion: wolf, Sleep).', 'Open each sheet to set how they defend. Turn on monster turns (Auto) to let the foes fight back by themselves.'] });
  render(); setTimeout(() => { try { startCombat(); } catch (er) { /* the DM can start it */ } }, 300);
};
A.practiceRestart = () => {
  if (!isDM()) return; const pr = ST.table.practice; if (!pr || !pr.on) return; const was = allToks().find(t => t.practice && t.side === 'foe'), fi = pr.foe != null ? pr.foe | 0 : Math.max(0, PRACTICE_FOES.findIndex(f => was && f[1][0][0] === was.name)), foe = PRACTICE_FOES[fi];
  write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1, roster: [] } });
  const pid = new Set(toks().filter(t => t.practice).map(t => t.id)); allToks().forEach(t => { if (t.practice || (t.summoned && pid.has(t.by))) write('tokens/' + t.id, 'delete'); });
  const m = ST.table.map, ids = practiceSpawn(foe, m.w, m.h);
  write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1, roster: ids } });
  addLog({ k: 'sys', head: '↻ Practice fight restarted: fresh characters against ' + foe[0] + '.' }); render();
  setTimeout(() => { try { startCombat(); } catch (er) { /* the DM can start it */ } }, 300);
};
A.practiceEnd = () => {
  if (!isDM()) return; const pr = ST.table.practice; if (!pr || !pr.on) return;
  if (inCombat()) write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1, roster: [] } });
  const pid = new Set(toks().filter(t => t.practice).map(t => t.id)); allToks().forEach(t => { if (t.practice || (t.summoned && pid.has(t.by))) write('tokens/' + t.id, 'delete'); });
  const e = ST.maps[pr.map];
  if (e) { const m = clone(e.map); if (!m.img) m.img = null; props().forEach(p => write('tokens/' + p.id, 'delete')); shapes().forEach(p => write('tokens/' + p.id, 'delete'));
    write('table/main', 'update', { map: Object.assign({ segs: null, dopen: null, lights: null, ceil: null }, m, { rooms: m.rooms || [] }) }); (e.props || []).forEach(p => { const id = 'p' + R.uid(); write('tokens/' + id, 'set', Object.assign(clone(p), { id })); }); }
  else toast('The saved map is gone from your maps list; the practice arena stays.');
  write('table/main', 'update', { fog: Object.assign({ seen: '', man: '', part: null }, pr.fog || {}, { ep: (fogCfg().ep || 0) + 1 }), classless: !!pr.classless, fpAll: !!pr.fp, practice: false });
  Object.keys(pr.keep || {}).forEach(id => { if (ST.tokens[id]) write('tokens/' + id, 'update', pr.keep[id]); });
  if (e) { delete ST.maps[pr.map]; if (ST.live && ST.db) ST.db.doc('maps/' + pr.map).delete().catch(() => { /* gone */ }); else mapsLocalSave(); }
  staticKey = ''; seenLocal = null; UI.cs = 0; UI.zoomed = false; addLog({ k: 'sys', head: 'Practice over: map, fog and everyone\'s places are back as they were.' }); render();
};
A.mapSave = () => {
  const el = $('#mapSaveName'), name = ((el && el.value) || ST.table.map.name || 'Map').trim().slice(0, 50);
  const id = 'map' + R.uid();
  const e = { id, name, t: Date.now(), map: clone(ST.table.map), props: props().map(p => { const q = clone(p); delete q.id; return q; }), thumb: mapThumb() };
  ST.maps[id] = e;
  if (ST.live && ST.db) ST.db.doc('maps/' + id).set(e).catch(() => toast('Couldn\'t save that map.')); else mapsLocalSave();
  toast('Saved "' + name + '" to your maps.'); render();
};
A.mapLoad = d => {
  const e = ST.maps[d.id]; if (!e) return;
  if (d.v !== 'yes') { UI.confirm = 'mapload:' + d.id; render(); return; }
  UI.confirm = null;
  const old = mapImg(), m = clone(e.map); if (!m.img) m.img = null;
  if (inCombat()) write('table/main', 'update', { combat: { on: false, order: [], idx: 0, round: 1 } });
  props().forEach(p => write('tokens/' + p.id, 'delete')); shapes().forEach(p => write('tokens/' + p.id, 'delete'));
  seenLocal = null; UI.fogUndo = []; UI.prop = null;
  write('table/main', 'update', { map: Object.assign({ segs: null, dopen: null, lights: null, ceil: null }, m, { rooms: m.rooms || [] }), fog: { seen: '', man: '', part: null, ep: (fogCfg().ep || 0) + 1, on: true } });
  (e.props || []).forEach(p => { const id = 'p' + R.uid(); write('tokens/' + id, 'set', Object.assign(clone(p), { id })); });
  staticKey = ''; UI.cs = 0; UI.zoomed = false;
  toks().forEach(t => { if (t.x >= m.w || t.y >= m.h || R.blocked(m, t.x, t.y)) { const [x, y] = freeSpot([Math.floor(m.w / 2), Math.floor(m.h / 2)], t.sz || 1); const n = clone(t); n.x = x; n.y = y; saveTok(t, n); } });
  if (old && (!m.img || m.img.key !== old.key)) releaseImg(old);
  toast('Loaded "' + e.name + '".'); render();
};
A.mapDel = d => {
  const e = ST.maps[d.id]; if (!e) return;
  if (d.v !== 'yes') { UI.confirm = 'mapdel:' + d.id; render(); return; }
  UI.confirm = null; delete ST.maps[d.id];
  if (ST.live && ST.db) ST.db.doc('maps/' + d.id).delete().catch(() => { /* gone */ }); else mapsLocalSave();
  if (e.map && e.map.img) releaseImg(e.map.img);
  render();
};
A.mapNo = () => { UI.confirm = null; render(); };
function renderMaps() {
  if (!ST.table || UI.tab !== 'maps') return;
  const m = ST.table.map, lib = libMaps();
  let h = '<h3 style="margin-top:2px">On the table now</h3><p style="margin:0 0 6px"><b>' + esc(m.name || 'Untitled map') + '</b> <span class="muted small">' + m.w + ' × ' + m.h + ' squares' + (m.img ? ' · picture map' : '') + '</span></p>' +
    '<div class="row" style="flex-wrap:nowrap"><input type="text" id="mapSaveName" placeholder="Name to save as" value="' + esc(m.name || '') + '" maxlength="50"><button class="btn sm pri" data-a="mapSave">Save to my maps</button></div>' +
    '<p class="small muted" style="margin:4px 0 0">Saves the walls, doors, picture and furniture/props. Monsters and characters aren\'t saved with the map.</p>';
  h += '<h2>My maps</h2>';
  if (!lib.length) h += '<p class="small muted">No saved maps yet. Save the current map above, or load a picture or make a random dungeon below and save that.</p>';
  else h += '<div class="maplib">' + lib.map(e => {
    const conf = UI.confirm === 'mapload:' + e.id ? '<button class="btn sm pri" data-a="mapLoad" data-id="' + e.id + '" data-v="yes">Replace current map?</button><button class="btn sm" data-a="mapNo">Cancel</button>'
      : UI.confirm === 'mapdel:' + e.id ? '<button class="btn sm pri" data-a="mapDel" data-id="' + e.id + '" data-v="yes">Delete for good?</button><button class="btn sm" data-a="mapNo">Cancel</button>'
      : '<button class="btn sm pri" data-a="mapLoad" data-id="' + e.id + '">Load</button><button class="btn sm" data-a="mapDel" data-id="' + e.id + '">Delete</button>';
    return '<div class="mapcard">' + (e.thumb && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(e.thumb) ? '<img src="' + e.thumb + '" alt="">' : '<div class="nothumb"></div>') + '<div><b>' + esc(e.name) + '</b><div class="small muted">' + e.map.w + ' × ' + e.map.h + (e.map.img ? ' · picture' : '') + ((e.props || []).length ? ' · ' + e.props.length + ' props' : '') + '</div><div class="row" style="gap:6px;margin-top:6px">' + conf + '</div></div></div>';
  }).join('') + '</div>';
  h += '<h2>New map</h2>' + imDMHtml();
  h += dungeonDMHtml();
  h += '<h3>Ready-made layouts</h3><div class="row"><select id="mapKey" aria-label="Map template" style="width:auto">' + Object.keys(MAPS).map(k => '<option value="' + k + '"' + (UI.mapKey === k ? ' selected' : '') + '>' + esc(MAPS[k].n) + '</option>').join('') + '</select>' + (UI.confirm === 'map' ? '<button class="btn sm pri" data-a="loadMap" data-v="yes">Replace the current map?</button>' : '<button class="btn sm" data-a="loadMap">Load layout</button>') + '</div>';
  setHTML('p-maps', h);
}

function mapPaintNote() { return mapImg() ? '<p class="small muted" style="margin:6px 0 0">On a picture map, the squares the game treats as walls are tinted red while you paint. Use <b>Show walls</b> in the Maps panel to check them any time.</p>' : ''; }

/* ================= token quick menu: click a token for Hide, Size, Lock, Copy, Delete, Edit ================= */
const TMI = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
const TM_ICON = {
  hide: TMI('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  shown: TMI('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.4 6.4C3.7 8.2 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 5.6-1.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  size: TMI('<path d="M4 20l7-7M4 20v-5M4 20h5M20 4l-7 7M20 4h-5M20 4v5"/>'),
  lock: TMI('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  unlock: TMI('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>'),
  copy: TMI('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  del: TMI('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  sheet: TMI('<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>'),
  edit: TMI('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>'),
  x: TMI('<path d="M6 6l12 12M18 6L6 18"/>')
};
function tmTok() {
  const t = UI.sel && tok(UI.sel);
  if (!t || !ST.table || modeOver() || UI.mode || UI.tool === 'fog' || UI.tool === 'aoe' || UI.tool === 'ruler' || (UI.multi || []).length || UI.home) return null;
  if (!(isDM() || canCtl(t)) || UI.tmOpen !== t.id) return null;
  return t;
}
function renderTokMenu() {
  const el = $('#tokmenu'); if (!el) return;
  const t = tmTok(); if (!t) { el.hidden = true; UI.tmSize = false; return; }
  el.hidden = false;
  const dm = isDM(), mx = R.maxHpNow ? R.maxHpNow(t) : t.maxHp;
  let h = '<div class="tmhead"><span class="tmglyph" style="background:' + esc(t.color || sideCol(t.side)) + '">' + esc(t.glyph || '?') + '</span><div class="tmname">';
  if (UI.tmEdit === t.id) h += '<div class="row" style="flex-wrap:nowrap;gap:4px"><input type="text" id="tmName" value="' + esc(t.name) + '" maxlength="40" aria-label="Token name"><button class="btn sm pri" data-a="tmSave">Save</button></div>';
  else h += '<b title="' + esc(t.name) + '">' + esc(t.name) + '</b><button class="tmpen" data-a="tmEdit" title="Rename" aria-label="Rename">' + TM_ICON.edit + '</button>';
  h += '<div class="small muted">' + (t.dead ? 'Dead' : (CLON && t.cls === 'classless' ? 'Mettle ' : 'HP ') + t.hp + '/' + mx + ' · ' + (healthWord(t) || [''])[0].toLowerCase()) + (t.hidden ? ' · hidden' : '') + (t.locked ? ' · locked' : '') + '</div>' + (condNames(t).length ? '<div class="tmconds">' + condNames(t).map(n => '<span title="' + esc(condDesc(n, t) || n) + '" style="background:' + condColor(n) + '">' + esc(condIcon(n)) + ' ' + esc(n) + '</span>').join('') + '</div>' : '') + '</div><button class="tmx" data-a="tmClose" aria-label="Close menu">' + TM_ICON.x + '</button></div>';
  const btn = (a, ic, lab, on, title) => '<button data-a="' + a + '"' + (on ? ' aria-pressed="true"' : '') + ' title="' + esc(title || lab) + '">' + ic + '<span>' + lab + '</span></button>';
  if (dm && t.kind !== 'pc' && t.side !== 'party' && !knownKind(t)) h += UI.lookEdit === t.id ? '<div class="tmlook"><b>Players see "' + esc(unkName(t)) + '"</b><textarea id="lookText" rows="3" aria-label="What players see">' + esc(monLook(t)) + '</textarea><div class="row"><button class="btn sm pri" data-a="lookSave">Save</button><button class="btn sm" data-a="lookReset">Book text</button></div></div>'
    : '<div class="tmlook"><b>Players see "' + esc(unkName(t)) + '":</b> <span>' + esc(monLook(t)) + '</span> <button class="btn sm" data-a="lookEdit">Edit</button></div>';
  h += '<div class="tmrow">';
  h += btn('tmSheet', '<span style="font-size:14px;line-height:1">📜</span>', 'Sheet', UI.tab === 'sheet' && UI.sel === t.id, 'Open ' + t.name + '\'s sheet beside the map');
  if (dm) h += btn('tmHide', t.hidden ? TM_ICON.shown : TM_ICON.hide, t.hidden ? 'Show' : 'Hide', t.hidden, t.hidden ? 'Show to players' : 'Hide from players');
  if (dm) h += btn('tmSize', TM_ICON.size, 'Size', UI.tmSize, 'Change size (' + SIZES[sizeOf(t)].n + ')');
  if (!modeOver() && (t.kind === 'pc' || t.side === 'party') && !t.off && (dm || canCtl(t))) h += btn('tmEyes', '<span style="font-size:14px;line-height:1">👁</span>', 'Eyes', false, 'See through ' + t.name + '\'s eyes');
  if (dm && t.kind !== 'pc' && t.side !== 'party') h += btn('tmKnow', '<span style="font-size:14px;line-height:1">' + (knownKind(t) ? '📖' : '❔') + '</span>', knownKind(t) ? 'Known' : 'Unknown', knownKind(t), knownKind(t) ? 'The party knows what this is. Tap to make it unknown again.' : 'The party doesn\'t know what this is (shows as "Unknown creature" in first person). Tap when they identify it.');
  if (dm && !modeOver()) h += btn('tmFight', '<span style="font-size:15px;line-height:1">⚔</span>', inFight(t.id) ? 'In fight' : 'Fight', inFight(t.id), inFight(t.id) ? 'Take it out of the fight' : 'Add it to the fight');
  if (dm && !modeOver() && t.kind !== 'pc' && t.side !== 'party' && !inFight(t.id)) h += btn('tmHunt', '<span style="font-size:14px;line-height:1">👣</span>', t.hunt ? 'Hunting' : 'Hunt', !!t.hunt, t.hunt ? 'Stop hunting the party' : 'Hunt: heads for where the party is now, as time passes');
  if (dm) h += btn('tmLock', t.locked ? TM_ICON.lock : TM_ICON.unlock, t.locked ? 'Unlock' : 'Lock', t.locked, t.locked ? 'Allow moving again' : 'Stop anyone moving it');
  if (dm) h += btn('tmCopy', TM_ICON.copy, 'Copy', false, 'Place a copy next to it');
  if (dm) h += btn('tmDel', TM_ICON.del, 'Delete', false, 'Remove from the map (Ctrl+Z to undo)');
  h += btn('tmSheet', TM_ICON.sheet, 'Sheet', false, 'Open its sheet');
  h += '</div>';
  if (dm && isB(t) && t.kind === 'monster' && t.mi != null && BD.monsters[t.mi]) { const tt = BD.monsters[t.mi].tt || 'None', P = BR.parseTT(tt); h += '<div class="tmtreas"><span title="Treasure Type from the monster\'s entry">Treasure: ' + esc(tt) + '</span>' + (P.each.length ? '<button data-a="tmTreas" data-v="each" title="Roll what this one carries (Type ' + P.each.join(', ') + ') and leave it here">Search the body</button>' : '') + (P.lair.length || P.extraGp ? '<button data-a="tmTreas" data-v="lair" title="Roll its lair treasure (Type ' + P.lair.join(', ') + (P.extraGp ? ' + ' + P.extraGp + ' gp' : '') + ') as a hoard nearby">Lair hoard</button>' : '') + '</div>'; }
  if ((dm || canCtl(t)) && (canFly(t) || (t.alt | 0) > 0 || dm)) { const a = t.alt | 0; h += '<div class="tmalt" title="Height above the ground. It counts toward distance: a creature 10 ft up is out of reach of a sword on the ground.">' + (canFly(t) ? '' : '<span class="small muted" title="It can\'t fly on its own (no wings or Fly/Levitate spell). Raising it places it somewhere high, like a ledge, balcony or tree, and it stays there until you lower it.">⚠</span>') + '<span>Height</span><button data-a="tmAlt" data-v="-5" aria-label="Lower 5 ft"' + (a ? '' : ' disabled') + '>▼</button><b>' + (a ? a + ' ft' : 'Ground') + '</b><button data-a="tmAlt" data-v="5" aria-label="Raise 5 ft"' + (a >= maxAlt(t) ? ' disabled' : '') + '>▲</button>' + (a ? '<button data-a="tmAlt" data-v="land">Land</button>' : '') + '<span class="small muted" style="margin-left:4px">' + ceilTxt(ceilFt(ST.table.map, t.x, t.y)) + '</span></div>'; }
  if ((dm || canCtl(t)) && window.TOKICONS && !tokImg(t)) { const cur = t.icon || 'auto', auto = (() => { const k = tokIconKey(Object.assign({}, t, { icon: null })); return k ? TOKICONS[k].n : 'letters'; })(); h += '<label class="tmicon">Picture <select data-c="tmIcon"><option value="auto"' + (cur === 'auto' ? ' selected' : '') + '>Auto (' + esc(auto) + ')</option><option value="letters"' + (cur === 'letters' ? ' selected' : '') + '>Letters</option>' + Object.keys(TOKICONS).map(k => '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + esc(TOKICONS[k].n) + '</option>').join('') + '</select></label>'; }
  if (dm && t.kind !== 'pc' && t.side !== 'party') h += '<label class="tmtac" title="How it fights when monsters take their own turns (DM tab → Living world)">Tactics <select data-c="tmTac">' + Object.keys(TACTICS).map(k => '<option value="' + k + '"' + (tacOf(t) === k ? ' selected' : '') + '>' + TACTICS[k].split(':')[0].replace(/ \(.*/, '') + '</option>').join('') + '</select></label>';
  if (dm && !isC(t) && !isB(t)) h += '<div class="tmexh"><span>Exhaustion</span><button data-a="tmExh" data-v="-1" aria-label="Less exhaustion"' + ((t.exh | 0) ? '' : ' disabled') + '>−</button><b>' + (t.exh | 0) + '</b><button data-a="tmExh" data-v="1" aria-label="More exhaustion"' + ((t.exh | 0) >= 6 ? ' disabled' : '') + '>+</button><span class="muted small">' + ((t.exh | 0) ? '−' + 2 * (t.exh | 0) + ' d20, −' + 5 * (t.exh | 0) + ' ft' : 'none') + '</span></div>';
  if (UI.tmSize && dm) h += '<div class="tmsizes">' + Object.keys(SIZES).map(k => '<button data-a="size" data-v="' + k + '" aria-pressed="' + (sizeOf(t) === k) + '">' + SIZES[k].n + '</button>').join('') + '</div>';
  setHTML('tokmenu', h);
  placeTokMenu();
  if (UI.tmEdit === t.id) { const i = $('#tmName'); if (i && document.activeElement !== i) { i.focus(); i.select(); } }
}
// keep the menu beside its token as the map zooms, pans or the token moves
function placeTokMenu() {
  const el = $('#tokmenu'), t = tmTok(); if (!el || el.hidden || !t) return;
  const size = cs(), z = t.sz || 1, W = el.offsetWidth || 300, H = el.offsetHeight || 110;
  const mw = ST.table.map.w * size, mh = ST.table.map.h * size;
  let left = (t.x + z / 2) * size - W / 2, top = t.y * size - H - 10;
  if (top < 4) top = (t.y + z) * size + 10;               // no room above: go below
  left = Math.max(4, Math.min(mw - W - 4, left)); top = Math.max(4, Math.min(Math.max(4, mh - H - 4), top));
  const L = Math.round(left) + 'px', T = Math.round(top) + 'px';
  if (el.style.left !== L) el.style.left = L; if (el.style.top !== T) el.style.top = T;
}
A.tmClose = () => { UI.tmOpen = null; UI.tmEdit = null; UI.tmSize = false; render(); };
A.tmEdit = () => { UI.tmEdit = UI.sel; render(); };
A.tmSave = () => {
  const t = tok(UI.sel), i = $('#tmName'); UI.tmEdit = null;
  if (t && i && canCtl(t)) { const v = i.value.trim().slice(0, 40); if (v && v !== t.name) { const n = clone(t); n.name = v; if (!n.img && t.kind !== 'pc') n.glyph = v.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || t.glyph; saveTok(t, n); } }
  render();
};
A.tmHide = () => { const t = tok(UI.sel); if (t && isDM()) write('tokens/' + t.id, 'update', { hidden: !t.hidden }); render(); };
A.tmSize = () => { UI.tmSize = !UI.tmSize; render(); };
A.tmLock = () => { const t = tok(UI.sel); if (t && isDM()) { write('tokens/' + t.id, 'update', { locked: !t.locked }); toast(t.locked ? t.name + ' can move again.' : t.name + ' is locked in place.'); } render(); };
A.tmDel = () => { if (isDM()) A.multiDel(); };
A.tmExh = d => { const t0 = tok(UI.sel); if (!t0 || !isDM()) return; const t = clone(t0); t.exh = Math.max(0, Math.min(6, (t.exh | 0) + +d.v)); if (t.exh >= 6) t.dead = true; saveTok(t0, t); addLog({ k: 'sys', head: t.name + (t.exh >= 6 ? ' dies of exhaustion.' : ' · exhaustion level ' + t.exh + '.') }); render(); };
A.tmSheet = () => { UI.tab = 'sheet'; render(); };
A.tmCopy = () => {
  const t = tok(UI.sel); if (!t || !isDM()) return;
  const n = clone(t); delete n.id; n.id = 'c' + R.uid(); n.owner = null; n.locked = false; n.conds = []; n.conc = null;
  if (t.kind === 'pc') n.name = t.name + ' (copy)';
  else if (t.desc) { n.desc = null; n.name = t.baseName || baseLabel(t.name); }
  const [x, y] = freeSpot([t.x + (t.sz || 1), t.y], t.sz || 1); n.x = x; n.y = y;
  if (t.kind !== 'pc') nickname(n, [n]);
  putTok(n); UI.sel = n.id; UI.tmOpen = n.id; toast('Placed ' + n.name + '.'); render();
};

/* ================= living world: time of day & weather on the battle map ================= */
const envCfg = () => (ST.table && ST.table.env) || {};
const ENV = { parts: [], kind: '', last: 0, flash: 0, fogBlobs: [], dark: null };
const TIMES = { auto: 'Follow the clock', day: 'Day', dawn: 'Dawn', dusk: 'Dusk', night: 'Night' };
// 'Follow the clock' turns the hour of the game clock into dawn, day, dusk or night
function envTime() { const t = envCfg().time || 'auto'; if (t !== 'auto') return t; if (!['grass', 'swamp', 'desert', 'snow', 'town'].includes(((ST.table || {}).map || {}).theme)) return 'day'; const h = ((absNow() % 1440) + 1440) % 1440 / 60; return h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 17.5 ? 'day' : h >= 17.5 && h < 20 ? 'dusk' : 'night'; }
const WEATHERS = { clear: 'Clear', rain: 'Rain', storm: 'Storm', snow: 'Snow', fog: 'Fog', wind: 'Wind' };
const envAnimating = () => { const e = envCfg(); return !RM && !modeOver() && ((e.weather && e.weather !== 'clear') || envTime() === 'night' || flameCount() > 0); };
function envSeed(kind, W, H, size) {
  ENV.kind = kind; ENV.parts = []; ENV.fogBlobs = [];
  const cells = (W / size) * (H / size);
  const n = kind === 'rain' ? Math.min(650, cells * 1.1) : kind === 'storm' ? Math.min(900, cells * 1.6) : kind === 'snow' ? Math.min(380, cells * .6) : kind === 'wind' ? Math.min(60, cells * .08) : 0;
  for (let i = 0; i < n; i++) ENV.parts.push({ x: Math.random(), y: Math.random(), s: .6 + Math.random() * .8, p: Math.random() * 6.28 });
  if (kind === 'fog') for (let i = 0; i < 12; i++) ENV.fogBlobs.push({ x: Math.random(), y: Math.random(), r: .18 + Math.random() * .22, v: (Math.random() - .5) * .012, a: .12 + Math.random() * .1 });
}
function lightSources() {
  const out = [], e = envCfg(), rad = e.light == null ? 30 : +e.light;
  if (rad) toks().filter(t => (t.side === 'party' || t.kind === 'pc') && !t.dead).forEach(t => { const z = t.sz || 1; out.push([t.x + z / 2, t.y + z / 2, rad / 5 + z / 2]); });
  props().forEach(p => { if (/torch|campfire|brazier|candle|fire|lantern/i.test(p.n || '')) out.push([p.x + (p.w || 1) / 2, p.y + (p.h || 1) / 2, /campfire|brazier/i.test(p.n) ? 7 : 4.5]); });
  return out;
}
function drawEnv(size) {
  const e = envCfg(), m = ST.table.map, W = m.w * size, H = m.h * size;
  const now = performance.now(), dt = Math.min(.05, ENV.last ? (now - ENV.last) / 1000 : 0); ENV.last = now;
  const time = envTime(), wx = e.weather || 'clear';
  ctx.save();
  // time-of-day colour
  if (time === 'dusk') { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(255,196,150)'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(120,40,60,.10)'; ctx.fillRect(0, 0, W, H); }
  if (time === 'dawn') { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(225,210,255)'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(255,200,170,.08)'; ctx.fillRect(0, 0, W, H); }
  if (time === 'night') {
    const k = .5, dw = Math.max(1, Math.round(W * k)), dh = Math.max(1, Math.round(H * k));
    if (!ENV.dark) ENV.dark = document.createElement('canvas');
    const dc = ENV.dark; if (dc.width !== dw || dc.height !== dh) { dc.width = dw; dc.height = dh; }
    const g = dc.getContext('2d');
    if (g) {
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, dw, dh);
      g.fillStyle = isDM() ? 'rgba(6,10,28,.5)' : 'rgba(4,7,20,.86)'; g.fillRect(0, 0, dw, dh);
      g.globalCompositeOperation = 'destination-out';
      lightSources().forEach(([lx, ly, lr], i) => {
        const fl = RM ? 1 : 1 + Math.sin(now / 130 + i * 2.1) * .025 + Math.sin(now / 57 + i) * .015;
        const cx = lx * size * k, cy = ly * size * k, r = lr * size * k * fl;
        const gr = g.createRadialGradient(cx, cy, r * .15, cx, cy, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.55, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      });
      ctx.drawImage(dc, 0, 0, W, H);
      // warm glow inside the light
      ctx.globalCompositeOperation = 'soft-light';
      lightSources().forEach(([lx, ly, lr]) => { const cx = lx * size, cy = ly * size, r = lr * size; const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(255,190,110,.55)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); ctx.fillStyle = gr; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); });
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  // weather
  if (wx !== 'clear') {
    if (ENV.kind !== wx || (!ENV.parts.length && !ENV.fogBlobs.length && wx !== 'clear')) envSeed(wx, W, H, size);
    const move = RM ? 0 : dt;
    if (wx === 'rain' || wx === 'storm') {
      const heavy = wx === 'storm', vy = (heavy ? 1.5 : 1.1), vx = heavy ? .35 : .12, len = size * (heavy ? .55 : .42);
      ctx.strokeStyle = heavy ? 'rgba(190,210,235,.42)' : 'rgba(190,210,235,.34)'; ctx.lineWidth = Math.max(1, size / 36); ctx.beginPath();
      ENV.parts.forEach(p => { p.y += vy * p.s * move * (size * 14 / H); p.x += vx * p.s * move * (size * 14 / W); if (p.y > 1) { p.y -= 1; p.x = Math.random(); } if (p.x > 1) p.x -= 1; const x = p.x * W, y = p.y * H; ctx.moveTo(x, y); ctx.lineTo(x - vx * len, y - len); });
      ctx.stroke();
      ctx.fillStyle = 'rgba(30,40,60,.10)'; ctx.fillRect(0, 0, W, H);
      if (heavy && !RM) {
        if (Math.random() < dt / 7) { ENV.flash = 1; const d = 400 + Math.random() * 1800; setTimeout(() => SND.thunder(), d); }
        if (ENV.flash > 0) { ctx.fillStyle = 'rgba(235,240,255,' + (ENV.flash * .5) + ')'; ctx.fillRect(0, 0, W, H); ENV.flash = Math.max(0, ENV.flash - dt * 3.2); }
      }
    } else if (wx === 'snow') {
      ctx.fillStyle = 'rgba(235,240,250,.07)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(250,252,255,.85)'; ctx.beginPath();
      ENV.parts.forEach(p => { p.p += move * 1.4; p.y += .18 * p.s * move * (size * 4 / H); p.x += Math.sin(p.p) * .0006 * (move ? 1 : 0) + .04 * move * (size / W); if (p.y > 1) { p.y -= 1; p.x = Math.random(); } if (p.x > 1) p.x -= 1; const x = p.x * W, y = p.y * H, r = Math.max(1, size / 26) * p.s; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); });
      ctx.fill();
    } else if (wx === 'fog') {
      ctx.fillStyle = 'rgba(200,208,214,.16)'; ctx.fillRect(0, 0, W, H);
      ENV.fogBlobs.forEach(b => { b.x += b.v * move; if (b.x > 1.3) b.x = -.3; if (b.x < -.3) b.x = 1.3; const cx = b.x * W, cy = b.y * H, r = b.r * Math.max(W, H); const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(215,222,228,' + b.a + ')'); gr.addColorStop(1, 'rgba(215,222,228,0)'); ctx.fillStyle = gr; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); });
    } else if (wx === 'wind') {
      ctx.strokeStyle = 'rgba(230,225,200,.28)'; ctx.lineWidth = Math.max(1, size / 30); ctx.lineCap = 'round'; ctx.beginPath();
      ENV.parts.forEach(p => { p.x += .9 * p.s * move * (size * 10 / W); p.p += move * 3; if (p.x > 1.1) { p.x = -.1; p.y = Math.random(); } const x = p.x * W, y = p.y * H + Math.sin(p.p) * size * .15, L = size * 1.2 * p.s; ctx.moveTo(x, y); ctx.quadraticCurveTo(x - L / 2, y - size * .08, x - L, y); });
      ctx.stroke();
    }
  } else ENV.kind = '';
  ctx.restore();
}
A.envSet = d => { if (!ST.owner) return; write('table/main', 'update', { env: { [d.k]: d.v } }); ENV.kind = ''; SND.refresh(); render(); };
function envHtml() {
  const e = envCfg(), seg = (k, map, cur) => '<div class="seg" role="group" style="flex-wrap:wrap">' + Object.keys(map).map(v => '<button data-a="envSet" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (cur === v) + '">' + map[v] + '</button>').join('') + '</div>';
  return '<h3>Time of day</h3>' + seg('time', TIMES, e.time || 'auto') +
    (envTime() === 'night' ? '<label class="f" style="margin-top:6px;grid-auto-flow:column;align-items:center;justify-content:start;gap:8px">Party carries <select data-c="envLight" style="width:auto">' + [[0, 'No light'], [10, 'Candles (10 ft)'], [30, 'Torches (30 ft)'], [60, 'Lanterns (60 ft)']].map(([v, n]) => '<option value="' + v + '"' + ((e.light == null ? 30 : +e.light) === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label><p class="small muted" style="margin:2px 0 0">Wall torches, campfires and braziers on the map give light too.</p>' : '') +
    '<h3>Weather</h3>' + seg('weather', WEATHERS, e.weather || 'clear') +
    '<p class="small muted" style="margin:6px 0 0">Shown on the battle map for everyone. Storms bring lightning and thunder (for players with sound on).</p>';
}

/* ================= living world: monsters that act on their own ================= */
const autoCfg = () => (ST.table && ST.table.auto) || {};
const AUTO = { key: '', busy: false };
const autoEligible = t => t && t.kind !== 'pc' && t.side !== 'party' && !t.owner && !t.dead;
const isDownAny = t => !t || t.dead || (isC(t) ? CR.down(t) : isB(t) ? BR.down(t) : t.hp <= 0);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// how long the monsters linger on each step, so everyone can follow along
const MPACE = { quick: { start: 700, move: 650, act: 1100, idle: 500 }, normal: { start: 1500, move: 1800, act: 3000, idle: 1400 }, slow: { start: 2500, move: 3000, act: 5000, idle: 2200 } };
const pace = k => (MPACE[autoCfg().pace || 'normal'] || MPACE.normal)[k];
const autoPaused = () => !!autoCfg().paused;
async function waitWhilePaused() { while (autoPaused() && inCombat()) await sleep(300); }
function paceBanner() {
  let el = document.getElementById('paceBan');
  const monTurn = inCombat() && autoCfg().turns && autoEligible(tok(curId())) && !modeOver();
  if (!monTurn && !autoPaused()) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'paceBan'; el.className = 'paceban'; el.setAttribute('aria-live', 'polite'); const ms = document.getElementById('mapScroll'), host = (ms && ms.parentElement) || document.body; if (host !== document.body && getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.appendChild(el); }
  const t = tok(curId());
  const txt = autoPaused() ? '⏸ Game paused' + (ST.owner ? ' · Space to resume' : ' by the DM') : esc(t.name) + (AUTO.step ? ' ' + esc(AUTO.step) : '\'s turn');
  const html = '<span>' + txt + '</span>' + (ST.owner ? '<button class="btn sm" data-a="autoPause" title="Space bar">' + (autoPaused() ? 'Resume' : 'Pause') + '</button>' : '');
  el.classList.toggle('paused', autoPaused());
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
}
function autoTick() {
  if (!ST.owner || !autoCfg().turns || !inCombat() || modeOver()) return;
  const c = cb(), id = curId(), t = tok(id); if (!autoEligible(t)) return;
  if (autoPaused()) return;
  // nobody left to fight: stop, rather than letting the monsters take turns forever
  const standing = toks().some(o => (o.kind === 'pc' || o.side === 'party') && !o.dead && !isDownAny(o));
  if (!standing) { if (AUTO.stopped !== c.round + ':' + c.idx) { AUTO.stopped = c.round + ':' + c.idx; if (!AUTO.stopMsg) { AUTO.stopMsg = true; addLog({ k: 'sys', head: 'No one on the party\'s side is still standing, so the monsters stop taking turns. Revive a character, or press End combat.' }); } } return; }
  AUTO.stopMsg = false;
  const key = c.round + ':' + c.idx + ':' + id; if (AUTO.key === key) return;
  AUTO.key = key; AUTO.step = ''; setTimeout(() => autoTurn(id, key), pace('start'));
}
const stillTurn = (id, key) => { const c = cb(); return inCombat() && curId() === id && (c.round + ':' + c.idx + ':' + id) === key; };
/* ---- flight ---- */
// natural fliers (a "Fly" movement rate in the book), or anyone under Fly or Levitate
const flyRate = t => { if (!t) return 0; if (t.fly) return +t.fly || 1; const m = isB(t) && t.mi != null && BD.monsters[t.mi]; const mm = m && /Fly\s*(\d+)/i.exec(m.mvs || ''); return mm ? +mm[1] : 0; };
const canFly = t => !!t && !t.dead && (flyRate(t) > 0 || R.has(t, 'Flying') || R.has(t, 'Levitating'));
const ALOFT_BLOCK = ['Held', 'Asleep', 'Paralyzed', 'Petrified', 'Unconscious', 'Entangled'];
// creatures that can no longer stay up fall: 1d6 per 10 feet (Basic Fantasy)
function partyWatch() {
  toks().forEach(t0 => {
    if (t0.kind !== 'pc' && t0.side !== 'party') return;
    if (t0.dead && !t0.deathNoted) { const t = clone(t0); t.deathNoted = true; saveTok(t0, t); addLog({ k: 'sys', head: '☠ ' + t0.name + ' has fallen!' }); toast(t0.name + ' has fallen!'); }
    else if (!t0.dead && t0.deathNoted) { const t = clone(t0); t.deathNoted = false; saveTok(t0, t); }
  });
}
function flyCheck() {
  toks().forEach(t0 => {
    const a = t0.alt | 0; if (!a || (t0.perch && !t0.dead)) return;
    const lev = R.has(t0, 'Levitating') && !t0.dead, ok = !t0.dead && !BR.down(t0) && (lev || ((flyRate(t0) || R.has(t0, 'Flying')) && !ALOFT_BLOCK.some(n => R.has(t0, n))));
    if (ok) return;
    const t = clone(t0); t.alt = 0; const lines = []; let dmg = 0;
    if (!t0.dead && a >= 10) { const r = BR.roll(Math.floor(a / 10) + 'd6'); dmg = r.total; lines.push('Falling ' + a + ' ft: ' + r.text + ' = ' + dmg); BR.damage(t, dmg, lines); }
    saveTok(t0, t); addLog({ k: 'sys', head: t0.name + ' falls ' + a + ' ft' + (dmg ? ' and takes ' + dmg + ' damage' : '') + '!', lines });
  });
}
A.tmAlt = d => {
  const t0 = tok(d.id || UI.tmOpen || UI.sel); if (!t0 || !canCtl(t0)) return;
  const a0 = t0.alt | 0, top = maxAlt(t0); let a = d.v === 'land' ? 0 : Math.max(0, Math.min(500, a0 + (+d.v)));
  if (a > a0 && a > top) { const cf = ceilFt(ST.table.map, t0.x, t0.y); if (a0 >= top) return toast(cf ? 'The ceiling is only ' + cf + ' ft high here.' : 'That\'s as high as it goes.'); a = top; }
  if (a === a0) return;
  if (a > a0 && !canFly(t0) && !isDM()) return toast(t0.name + ' can\'t fly.');
  if (a > a0 && !isDM() && ALOFT_BLOCK.some(n => R.has(t0, n))) return toast(t0.name + ' can\'t fly right now.');
  const t = clone(t0); t.alt = a;
  // the DM lifting a creature that can't fly puts it somewhere high (a ledge, a balcony, a tree, climbing): it stays there
  if (a === 0) t.perch = false; else if (a > a0) t.perch = !canFly(t0) && isDM();
  // in combat, climbing or diving uses movement like any other move
  if (inCombat() && isTurnOf(t0) && !isDM()) { const e = econ(t0), cost = Math.abs(a - a0); if (cost > e.moveLeft) return toast('Not enough movement left (' + e.moveLeft + ' ft).'); t.ts = Object.assign({}, t.ts, { mv: ((t.ts && t.ts.mv) | 0) + cost }); }
  else if (inCombat() && isTurnOf(t0)) { const cost = Math.abs(a - a0); t.ts = Object.assign({}, t.ts, { mv: ((t.ts && t.ts.mv) | 0) + cost }); }
  saveTok(t0, t); dirty = true; render();
};
/* ---- tactics: how a monster thinks ---- */
const TACTICS = { normal: 'Fights normally', guard: 'Guards its post (won\'t leave its square)', archer: 'Archer: shoots from a distance (short bow)', berserk: 'Berserk: charges the nearest foe, never breaks', coward: 'Cowardly: breaks easily' };
const tacOf = t => (t && t.tac) || 'normal';
const MINDLESS_RX = /\b(skeleton|zombie|ooze|jelly|slime|pudding|mold|golem|automat|insect|beetle|ant|centipede|spider|leech|worm|cube)\b/i;
const isMindless = t => isAnimal(t) || MINDLESS_RX.test((t.mk || '') + ' ' + t.name);
const isCaster = t => !!t && t.kind === 'pc' && (['mu', 'magicuser', 'cleric'].includes(t.cls) || t.race === 'elf' || !!(t.spells && (t.spells.prep || []).length));
const DISABLE = ['Held', 'Asleep', 'Paralyzed', 'Petrified', 'Entangled', 'Unconscious', 'Surprised'];
const ctr = t => ({ x: t.x + (t.sz || 1) / 2, y: t.y + (t.sz || 1) / 2 });
const monSees = (t, f) => losClear(ST.table.map, ctr(t).x, ctr(t).y, f.x, f.y);
function foesOf(t) {
  const sees = R.has(t, 'See Invisible') || R.has(t, 'True Seeing');
  return toks().filter(o => (o.side === 'party' || o.kind === 'pc') && !o.dead && !o.hidden && !isDownAny(o) && (sees || !R.has(o, 'Invisible')));
}
// breath weapons: dragons breathe 1d8 per hit die, as many times a day as they have hit dice, at most every other round;
// other breathers use the damage in their entry, three times a day. Save vs. Dragon Breath for half.
function breathOf(t) {
  if (!isB(t) || t.mi == null || !BD.monsters[t.mi]) return null; const m = BD.monsters[t.mi];
  if (!/breath/i.test(m.na + ' ' + m.dmgs)) return null;
  const dragon = /^Dragon,/.test(m.n); let dice = null;
  if (dragon) dice = Math.max(1, Math.round(+t.hd || m.hd)) + 'd8';
  else { const mm = /(\d+d\d+)\s+(?:[a-z]+\s+){0,2}breath/i.exec(m.dmgs) || /breath[^,]*?(\d+d\d+)/i.exec(m.dmgs); dice = mm ? mm[1] : null; }
  if (!dice) return null;
  return { dice, uses: dragon ? Math.max(1, Math.round(+t.hd || m.hd)) : 3, len: dragon ? 50 + 10 * Math.max(0, Math.round(+t.hd || m.hd) - 6) : 50, wide: 30 };
}
const inCone = (t, aim, f, len, wide) => { const o = ctr(t), ax = aim.x + .5 - o.x, ay = aim.y + .5 - o.y, fx = f.x + .5 - o.x, fy = f.y + .5 - o.y, L = Math.hypot(ax, ay) || 1, along = (fx * ax + fy * ay) / L, side = Math.abs(fx * ay - fy * ax) / L; return along > 0 && along * 5 <= len && side * 5 <= 2.5 + (wide / 2 - 1) * Math.min(1, along * 5 / len); };
async function autoBreath(t, foes) {
  const br = breathOf(t); if (!br) return false;
  const used = t.breathUsed | 0, rnd = cb().round | 0; if (used >= br.uses || (t.breathRnd && rnd - t.breathRnd < 2)) return false;
  let best = null; foes.forEach(aim => { const hit = foes.filter(f => inCone(t, aim, f, br.len, br.wide)); const sc = hit.length * 10 + hit.filter(isCaster).length * 3; if (hit.length && (!best || sc > best.sc)) best = { aim, hit, sc }; });
  if (!best) return false;
  if (!(best.hit.length >= 2 || !t.breathRnd || Math.random() < .5)) return false;
  const r = BR.roll(br.dice); const lines = ['Breath ' + r.text + ' = ' + r.total + ' damage · ' + sv3txt('Blasts & Breath save') + ' for half'];
  best.hit.forEach(f0 => { const f = clone(tok(f0.id)); const sv = BR.save(f, 3); const amt = sv.ok ? Math.floor(r.total / 2) : r.total; lines.push(f.name + ' · ' + sv.text + ' → ' + amt + ' damage'); BR.damage(f, amt, lines); saveTok(tok(f0.id), f); });
  const n = clone(tok(t.id)); n.breathUsed = used + 1; n.breathRnd = rnd; spend(n, 'action'); saveTok(tok(t.id), n);
  logRoll(t.name + ' breathes on ' + best.hit.map(f => f.name).join(', ') + '!', lines, 'hit', t.id);
  return true;
}
// who to fight: engaged monsters fight whoever is next to them (walking away invites parting shots);
// thinking monsters go after the wounded, the lightly armored and spellcasters; mindless ones take the nearest
function pickTarget(t, foes, r) {
  const sqs = r ? Object.keys(r).map(k => k.split(',').map(Number)) : [];
  const altFor = f => canFly(t) ? (f.alt | 0) : (t.alt | 0);
  const reachable = f => R.dist(Object.assign({}, t, { alt: altFor(f) }), f) <= 5 || sqs.some(([x, y]) => R.dist(Object.assign({}, t, { x, y, alt: altFor(f) }), f) <= 5);
  const adj = foes.filter(f => R.dist(t, f) <= 5), pool = adj.length ? adj : foes, smart = !isMindless(t) && tacOf(t) !== 'berserk';
  const sc = f => { let s = R.dist(t, f) / 5; if (f.id === t.foe) s -= 2; if (smart) { const mx = R.maxHpNow(f) || f.maxHp || 1; s -= (1 - f.hp / mx) * 6; if (isCaster(f)) s -= 4; s += ((f.ac || 11) - 13) * .4; if (!monSees(t, f)) s += 4; if (r && !reachable(f)) s += 8; } return s; };
  return pool.slice().sort((a, b) => sc(a) - sc(b) || a.hp - b.hp)[0];
}
// walking distance to a creature through the dungeon's passages (doors count as open: monsters can open them)
function walkTo(m, target, maxFt, lair) {
  const out = {}, q = []; R.cells(target).forEach(([x, y]) => { out[x + ',' + y] = 0; q.push([x, y, 0]); });
  let h = 0;
  while (h < q.length) { const [x, y, d] = q[h++]; if (d > out[x + ',' + y]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, ny = y + dy, c = R.cellAt(m, nx, ny); if (c === '#' || (c === 'S' && !lair)) continue;
      if (dx && dy && (R.cellAt(m, x + dx, y) === '#' || R.cellAt(m, x, y + dy) === '#')) continue;
      if (m.segs && R.segHit(m, x + .5, y + .5, nx + .5, ny + .5)) continue;
      const nd = d + 5; if (nd > maxFt) continue; const k = nx + ',' + ny; if (out[k] === undefined || nd < out[k]) { out[k] = nd; q.push([nx, ny, nd]); } } }
  return out;
}
const WALKC = { key: '', w: null };
function walkMap(target) { const m = ST.table.map, key = target.id + '|' + target.x + ',' + target.y + '|' + m.cells.length + JSON.stringify(m.dopen || {}) + (m.segs ? m.segs.length : 0); if (WALKC.key !== key) { WALKC.key = key; WALKC.w = walkTo(m, target, 2000); } return WALKC.w; }
function meleeSquare(t, target, r) {
  const W = walkMap(target);
  const smart = !isMindless(t), allies = toks().filter(o => o.id !== t.id && o.side === t.side && !o.dead && R.dist(o, target) <= 5);
  const otherFoes = foesOf(t).filter(f => f.id !== target.id);
  let best = null;
  Object.keys(r).forEach(k => {
    const [x, y] = k.split(',').map(Number), at = Object.assign({}, t, { x, y, alt: canFly(t) ? (target.alt | 0) : (t.alt | 0) }), d = R.dist(at, target);
    const wd = W[k]; let s = d <= 5 ? r[k] / 10 : 1000 + (wd !== undefined ? wd : 5000 + d);
    if (d <= 5) {
      // surround: prefer the side of the target away from allies already fighting it
      allies.forEach(a => { const v1x = a.x - target.x, v1y = a.y - target.y, v2x = x - target.x, v2y = y - target.y; const dot = v1x * v2x + v1y * v2y; s += dot < 0 ? -2 : dot > 0 ? .8 : -1; });
      if (smart) s += otherFoes.filter(f => R.dist(at, f) <= 5).length * 1.5;
    }
    if (!best || s < best.s) best = { x, y, s };
  });
  return best;
}
const archerBow = () => Object.assign({}, BR.weaponDef('Shortbow') || { dmg: '1d6', bow: [50, 100, 150] }, { n: 'Short bow', bmode: 'missile', natural: false });
async function autoTurn(id, key) {
  if (AUTO.busy) return; AUTO.busy = true;
  // every pause scales with the chosen pace; reactions and the Pause button hold the turn
  const done = async ms => { await sleep(Math.round((ms || 500) / 1100 * pace('act'))); await waitReactions(); await waitWhilePaused(); AUTO.step = ''; if (stillTurn(id, key)) nextTurn(); };
  try {
    let t = tok(id); if (!t || !stillTurn(id, key)) return;
    UI.riders = {}; UI.sel = id;
    if (isDownAny(t) || t.hidden) return await done(t.hidden ? 300 : 500);
    const stuck = DISABLE.find(n => R.has(t, n));
    if (stuck) { addLog({ k: 'sys', head: t.name + (stuck === 'Surprised' ? ' is caught by surprise and can\'t act.' : ' is ' + stuck.toLowerCase() + ' and can\'t act.') }); return await done(600); }
    const charm = (t.conds || []).find(c => c.n === 'Charmed');
    if (charm) { const by = charm.charmer && tok(charm.charmer); addLog({ k: 'sys', head: t.name + ' is charmed' + (by ? ' by ' + by.name : '') + ' and won\'t attack ' + (by ? by.name + ' or their friends' : 'its new friends') + '.' }); return await done(700); }
    if (R.has(t, 'Confused')) {
      const r = R.die(6);
      if (r <= 2) { const rr = R.reach(ST.table.map, toks(), t, econ(t).moveLeft), ks = Object.keys(rr); if (ks.length) { const [x, y] = ks[Math.floor(Math.random() * ks.length)].split(',').map(Number); moveTok(t, x, y); } addLog({ k: 'sys', head: t.name + ' is confused and wanders off.' }); return await done(800); }
      if (r <= 4) { addLog({ k: 'sys', head: t.name + ' is confused and stands babbling.' }); return await done(700); }
      const any = toks().filter(o => o.id !== id && !o.dead && !o.hidden && R.dist(t, o) <= 5); if (any.length) { const v = any[Math.floor(Math.random() * any.length)]; addLog({ k: 'sys', head: t.name + ' lashes out in confusion at ' + v.name + '!' }); doAttackB(id, { bf: true, all: true, n: 'All attacks', bmode: 'melee', range: 5 }, v.id); }
      return await done(1000);
    }
    // shout for help: hidden allies nearby join in, once per creature
    if (!t.called && foesOf(t).some(f => R.dist(t, f) <= 60)) {
      const heard = hearMap(ST.table.map, t, SHOUT_FT); const pals = toks().filter(o => o.id !== id && o.hidden && autoEligible(o) && o.side === t.side && R.cells(o).some(([x, y]) => heard[x + ',' + y] !== undefined));
      write('tokens/' + id, 'update', { called: true });
      if (pals.length && !isMindless(t)) { pals.forEach(p => { write('tokens/' + p.id, 'update', { hidden: false, callFrom: { x: t.x, y: t.y, by: t.name } }); setTimeout(() => addToInit(p.id), 60); }); addLog({ k: 'sys', head: t.name + ' shouts for help!', heard: true }); addLog({ k: 'sys', head: pals.map(p => p.name).join(', ') + (pals.length > 1 ? ' answer' : ' answers') + ' the call.' }); await sleep(500); }
    }
    // morale (Basic Fantasy): check when the side first loses a member, when half have fallen, and when badly hurt
    t = tok(id);
    if (isB(t) && tacOf(t) !== 'berserk' && !R.has(t, 'Fleeing')) {
      const side = fighters().filter(o => o.side === t.side && o.kind !== 'pc'), fallen = side.filter(o => (o.dead || BR.down(o)) && sawFall(t, o)).length, mx = R.maxHpNow(t) || t.maxHp;
      const coward = tacOf(t) === 'coward', why = !t.mFirst && fallen >= 1 && side.length > 1 ? ['mFirst', 'an ally has fallen'] : !t.mHalf && side.length > 1 && fallen >= Math.ceil(side.length / 2) ? ['mHalf', 'half their number are down'] : !t.mChk && t.hp <= mx * (coward ? .75 : .5) ? ['mChk', 'badly hurt'] : null;
      if (why) { const n = clone(t); n[why[0]] = true; const r = BR.morale(n, coward ? -2 : 0); if (!r.ok) R.addC(n, 'Fleeing'); saveTok(t, n); logRoll(t.name + ' · ' + why[1] + ' · ' + r.text + (r.ok ? '' : ' · it flees!'), [], r.ok ? 'hit' : 'miss', id); await sleep(600); }
    }
    t = tok(id); if (!stillTurn(id, key)) return;
    let foes = foesOf(t);
    const reach = () => R.reach(ST.table.map, toks(), tok(id), econ(tok(id)).moveLeft);
    if (R.has(t, 'Fleeing') || R.has(t, 'Turned') || R.has(t, 'Frightened')) {
      if (foes.length && !t.locked) { const r = reach(); let best = null; Object.keys(r).forEach(k => { const [x, y] = k.split(',').map(Number); const dmin = Math.min(...foes.map(f => R.dist(Object.assign({}, t, { x, y }), f))); const hid = foes.every(f => !monSees(Object.assign({}, t, { x, y }), f)); const sc = dmin + (hid ? 30 : 0); if (!best || sc > best.d || (sc === best.d && r[k] < best.c)) best = { x, y, d: sc, c: r[k] }; }); const now = Math.min(...foes.map(f => R.dist(t, f))); if (best && (best.x !== t.x || best.y !== t.y) && best.d >= now) { AUTO.step = 'flees'; moveTok(t, best.x, best.y); await sleep(pace('move')); await waitReactions(); addLog({ k: 'sys', head: t.name + ' flees.' }); } const tf = tok(id); if (tf && canFly(tf) && (tf.alt | 0) < 30 && !ALOFT_BLOCK.some(n => R.has(tf, n))) { const n = clone(tf); n.alt = 30; saveTok(tf, n); addLog({ k: 'sys', head: tf.name + ' climbs out of reach (30 ft up).' }); } }
      return await done(900);
    }
    if (!foes.length) return await done(500);
    if (await autoBreath(t, foes)) { AUTO.step = 'breathes!'; return await done(1200); }
    t = tok(id); const tac = tacOf(t);
    const target = tac === 'berserk' ? foes.slice().sort((a, b) => R.dist(t, a) - R.dist(t, b))[0] : pickTarget(t, foes, t.locked || tac === 'guard' || tac === 'archer' ? null : reach());
    if (t.foe !== target.id) write('tokens/' + id, 'update', { foe: target.id });
    const melee = () => { const tg = tok(target.id); if (tg && !isDownAny(tg) && R.dist(tok(id), tg) <= 5) { AUTO.step = 'attacks ' + tg.name; doAttackB(id, { bf: true, all: true, n: 'All attacks', bmode: 'melee', range: 5 }, tg.id); return true; } return false; };
    // archers: shoot from a distance, never from inside a melee
    if (tac === 'archer') {
      const bow = archerBow(), adjFoe = foes.find(f => R.dist(t, f) <= 5);
      if (adjFoe) { doAttackB(id, { bf: true, all: true, n: 'All attacks', bmode: 'melee', range: 5 }, adjFoe.id); return await done(1100); }
      const good = (at, f) => { const d = R.dist(at, f); return d <= bow.bow[2] && monSees(at, f); };
      if (!good(t, target) || R.dist(t, target) > bow.bow[1]) {
        const r = reach(); let best = null;
        if (!t.locked) Object.keys(r).forEach(k => { const [x, y] = k.split(',').map(Number), at = Object.assign({}, t, { x, y }); const near = Math.min(...foes.map(f => R.dist(at, f))); if (near <= 5) return; const d = R.dist(at, target); const s = (good(at, target) ? 0 : 500) + (d > bow.bow[1] ? 40 : d > bow.bow[0] ? 10 : 0) + (near < 20 ? 20 - near : 0) + r[k] / 10; if (!best || s < best.s) best = { x, y, s }; });
        if (best && (best.x !== t.x || best.y !== t.y)) { AUTO.step = 'moves toward ' + (tok(target.id) || target).name; moveTok(tok(id), best.x, best.y); await sleep(pace('move')); await waitReactions(); await waitWhilePaused(); }
      }
      t = tok(id); if (stillTurn(id, key) && good(t, target) && !foes.some(f => R.dist(t, f) <= 5)) { AUTO.step = 'shoots at ' + target.name; doAttackB(id, bow, target.id); }
      return await done(1100);
    }
    if (tac === 'guard' || t.locked) { if (!melee()) { const adj = foes.find(f => R.dist(t, f) <= 5); if (adj) doAttackB(id, { bf: true, all: true, n: 'All attacks', bmode: 'melee', range: 5 }, adj.id); } return await done(1000); }
    if (!isB(t)) { const list = t.attacks || []; const pick = list.find(a => R.inRange(a, R.dist(t, target))) || list[0]; if (pick && R.dist(t, target) > (pick.reach || 5) && !R.inRange(pick, R.dist(t, target))) { const best = meleeSquare(t, target, reach()); if (best && (best.x !== t.x || best.y !== t.y)) { AUTO.step = 'moves toward ' + (tok(target.id) || target).name; moveTok(tok(id), best.x, best.y); await sleep(pace('move')); await waitReactions(); await waitWhilePaused(); } } if (pick && tok(target.id) && (R.inRange(pick, R.dist(tok(id), target)) || R.dist(tok(id), target) <= 5)) doAttack(id, pick, target.id); return await done(1100); }
    if (canFly(t) && (t.alt | 0) !== Math.min(target.alt | 0, maxAlt(t)) && !ALOFT_BLOCK.some(n => R.has(t, n))) { const a0 = t.alt | 0, n = clone(t); n.alt = Math.min(target.alt | 0, maxAlt(t)); saveTok(t, n); addLog({ k: 'sys', head: t.name + (n.alt > a0 ? ' flies up to ' + n.alt + ' ft.' : n.alt ? ' dives to ' + n.alt + ' ft.' : ' swoops down to the ground.') }); t = tok(id); }
    if (R.dist(t, target) > 5) {
      const best = meleeSquare(t, target, reach());
      if (best && (best.x !== t.x || best.y !== t.y)) { AUTO.step = 'moves toward ' + (tok(target.id) || target).name; moveTok(tok(id), best.x, best.y); await sleep(pace('move')); await waitReactions(); await waitWhilePaused(); }
    }
    t = tok(id); if (!stillTurn(id, key)) return;
    if (!melee()) { const adj = foesOf(t).find(f => R.dist(t, f) <= 5); if (adj) doAttackB(id, { bf: true, all: true, n: 'All attacks', bmode: 'melee', range: 5 }, adj.id); }
    await done(1100);
  } catch (err) { console.warn('autopilot', err); setTimeout(() => { if (stillTurn(id, key)) nextTurn(); }, 300); } finally { AUTO.busy = false; setTimeout(() => { render(); }, 50); }
}

// idle wandering outside combat; DMs get a private note when a wanderer spots the party
setInterval(() => {
  if (!ST.owner || !autoCfg().wander || !ST.table || inCombat() || modeOver() || document.hidden) return;
  const m = ST.table.map, party = toks().filter(t => (t.side === 'party' || t.kind === 'pc') && !t.dead && !t.hidden);
  const list = toks().filter(t => autoEligible(t) && !t.locked && !R.has(t, 'Fleeing') && t.wander !== false);
  for (let n = 0; n < Math.min(2, list.length); n++) {
    const t = list[Math.floor(Math.random() * list.length)]; const home = t.home || [t.x, t.y];
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => [t.x + dx, t.y + dy]).filter(([x, y]) => Math.abs(x - home[0]) <= 3 && Math.abs(y - home[1]) <= 3 && R.fitAt(m, R.occ(toks(), t.id), t, x, y, true) === 'full' && !party.some(p => R.dist(Object.assign({}, t, { x, y }), p) <= 5));
    if (!opts.length || Math.random() < .3) continue;
    const [x, y] = opts[Math.floor(Math.random() * opts.length)];
    if (!t.home) write('tokens/' + t.id, 'update', { home });
    moveTok(t, x, y, true);
    const sees = party.find(p => R.dist(tok(t.id), p) <= 30 && losClear(m, x + (t.sz || 1) / 2, y + (t.sz || 1) / 2, p.x, p.y));
    if (sees && !t.spotted) { write('tokens/' + t.id, 'update', { spotted: true }); addLog({ k: 'sys', head: t.name + ' has spotted ' + sees.name + '!', secret: true }); toast(t.name + ' has spotted the party (DM only).'); }
  }
}, 4000);
A.autoSet = d => { if (!ST.owner) return; const cur = d.k === 'wcheck' ? autoCfg().wcheck !== false : !!autoCfg()[d.k]; write('table/main', 'update', { auto: { [d.k]: !cur } }); AUTO.key = ''; render(); };
function autoHtml() {
  const a = autoCfg();
  return '<h3>Living world</h3><div class="row" style="flex-wrap:wrap;gap:6px">' + sw(a.turns, 'autoSet', 'Monsters take their own turns', 'data-k="turns"') + (a.turns ? '' : '<span class="small muted" style="flex-basis:100%">Off: on each monster\'s turn you get a suggested move to use or ignore.</span>') + '' + sw(a.wcheck !== false, 'autoSet', 'Wandering monster checks (every 3 turns)', 'data-k="wcheck"') + sw(a.wander, 'autoSet', 'Idle monsters wander', 'data-k="wander"') + '</div>' +
    '</div><div class="row" style="margin-top:6px;flex-wrap:wrap;gap:6px;align-items:center"><span class="small">Monster pace</span><div class="seg" role="group" aria-label="Monster pace">' + [['quick', 'Quick'], ['normal', 'Normal'], ['slow', 'Slow']].map(([k, n]) => '<button data-a="autoPace" data-v="' + k + '" aria-pressed="' + ((autoCfg().pace || 'normal') === k) + '">' + n + '</button>').join('') + '</div><button class="btn sm" data-a="autoPause">' + (autoPaused() ? '▶ Resume game (Space)' : '⏸ Pause game (Space)') + '</button></div>' + '<p class="small muted" style="margin:6px 0 0">In combat, monsters and enemy NPCs fight by the book. A monster already in melee fights whoever is next to it rather than invite parting shots. Thinking monsters go after the wounded, the lightly armored and spellcasters, and spread out to surround a foe; mindless ones (animals, skeletons, oozes) just take the nearest. Dragons and other breathers use their breath when it will catch the most foes. Morale is checked when the first ally falls, when half are down and when badly hurt. Held, sleeping, webbed, surprised and charmed monsters don\'t act; confused ones act at random. Set each monster\'s tactics (guard, archer, berserk, cowardly) from its token menu. Out of combat, wanderers drift around where you put them and you get a private note when one spots the party.</p>';
}

/* ================= atmosphere: procedural ambient sound ================= */
const SND = { ctx: null, master: null, cur: null, curKey: '', timer: null, on: false, vol: .6, noise: null };
try { SND.on = localStorage.getItem('tt.snd') === '1'; SND.vol = +(localStorage.getItem('tt.vol') || .6); UI.diceAnim = localStorage.getItem('tt.dice') !== '0'; } catch (e) { UI.diceAnim = true; }
const AMBS = { auto: 'Automatic', none: 'Silence', forest: 'Forest', night: 'Night crickets', cave: 'Cave', tavern: 'Tavern', rain: 'Rain', storm: 'Storm', fire: 'Campfire', wind: 'Wind', sea: 'Sea shore' };
SND.init = () => {
  if (SND.ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  SND.ctx = new AC(); SND.master = SND.ctx.createGain(); SND.master.gain.value = SND.vol; SND.master.connect(SND.ctx.destination);
  const len = SND.ctx.sampleRate * 12, b = SND.ctx.createBuffer(1, len, SND.ctx.sampleRate), d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = w * .5 + last * 3; }
  SND.noise = b; return true;
};
function sNoise(out, type, f, q, gain) { const c = SND.ctx, s = c.createBufferSource(); s.buffer = SND.noise; s.loop = true; s.playbackRate.value = .9 + Math.random() * .2; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || .7; const g = c.createGain(); g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(out); s.start(0, Math.random() * 11); return { s, fl, g }; }
function sLfo(param, rate, depth, base) { const c = SND.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); param.value = base; o.start(); return o; }
function sBlip(out, f0, f1, dur, vol, type) { const c = SND.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.02, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05); }
function sBurst(out, f, q, dur, vol) { const c = SND.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = SND.noise; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 3); s.stop(t + dur + .05); }
function buildAmb(key) {
  const c = SND.ctx, out = c.createGain(); out.gain.value = 0; out.connect(SND.master); out.gain.linearRampToValueAtTime(1, c.currentTime + 2);
  const nodes = [], ev = [];
  const add = n => { nodes.push(n); return n; };
  if (key === 'forest') { const w = add(sNoise(out, 'lowpass', 500, .5, .22)); add({ s: sLfo(w.g.gain, .08, .1, .2) }); ev.push([.35, () => { const f = 2600 + Math.random() * 2200; for (let i = 0, n = 1 + (Math.random() * 4 | 0); i < n; i++) setTimeout(() => SND.ctx && sBlip(out, f * (1 + Math.random() * .15), f * (.75 + Math.random() * .5), .08 + Math.random() * .1, .05), i * 120); }]); }
  if (key === 'night') { add(sNoise(out, 'lowpass', 350, .5, .12)); ev.push([1.8, () => { for (let i = 0; i < 6; i++) setTimeout(() => SND.ctx && sBlip(out, 4300, 4200, .03, .025, 'triangle'), i * 55); }]); ev.push([.08, () => sBlip(out, 300, 250, .4, .03)]); }
  if (key === 'cave') { add(sNoise(out, 'lowpass', 160, .8, .3)); const o = c.createOscillator(); o.frequency.value = 55; const og = c.createGain(); og.gain.value = .035; o.connect(og); og.connect(out); o.start(); add({ s: o }); const dl = c.createDelay(1); dl.delayTime.value = .32; const fb = c.createGain(); fb.gain.value = .38; dl.connect(fb); fb.connect(dl); dl.connect(out); ev.push([.55, () => { const f = 900 + Math.random() * 900; sBlip(dl, f, f * 1.6, .09, .09); sBlip(out, f, f * 1.6, .09, .06); }]); }
  if (key === 'tavern') { const m = add(sNoise(out, 'bandpass', 650, .9, .3)); add({ s: sLfo(m.g.gain, 1.7, .12, .28) }); add({ s: sLfo(m.fl.frequency, .6, 180, 650) }); ev.push([.6, () => { const f = 2800 + Math.random() * 1800; sBlip(out, f, f, .25, .03, 'triangle'); sBlip(out, f * 2.7, f * 2.7, .18, .012); }]); ev.push([.15, () => sBurst(out, 220, 3, .5, .08)]); }
  if (key === 'rain' || key === 'storm') { add(sNoise(out, 'highpass', 900, .4, key === 'storm' ? .32 : .24)); add(sNoise(out, 'lowpass', 1600, .5, .14)); ev.push([3, () => sBurst(out, 3000 + Math.random() * 3000, 8, .03, .05)]); if (key === 'storm') { const w = add(sNoise(out, 'bandpass', 400, .8, .12)); add({ s: sLfo(w.fl.frequency, .12, 250, 400) }); } }
  if (key === 'fire') { add(sNoise(out, 'lowpass', 220, .6, .2)); ev.push([7, () => sBurst(out, 1500 + Math.random() * 3500, 1.2, .015 + Math.random() * .03, .1 + Math.random() * .15)]); ev.push([.3, () => sBurst(out, 400, 2, .25, .08)]); }
  if (key === 'wind') {
    // three layers of the same rushing air: a low body, a moving howl, and a thin hiss; gusts come and go at random
    const body = add(sNoise(out, 'lowpass', 380, .5, .16)), howl = add(sNoise(out, 'bandpass', 520, 1.5, .07)), hiss = add(sNoise(out, 'highpass', 2600, .5, .02));
    const gust = () => { const t = c.currentTime, g = Math.random() < .15 ? .85 + Math.random() * .15 : .2 + Math.random() * .55, tc = .7 + Math.random() * 2.2;
      body.g.gain.setTargetAtTime(.1 + .24 * g, t, tc); body.fl.frequency.setTargetAtTime(260 + 320 * g, t, tc);
      howl.g.gain.setTargetAtTime(.025 + .13 * g * g, t, tc); howl.fl.frequency.setTargetAtTime(330 + 650 * g + Math.random() * 120, t, tc * 1.3);
      hiss.g.gain.setTargetAtTime(.008 + .05 * g * g, t, tc); };
    gust(); ev.push([.9, gust]);
  }
  if (key === 'sea') { const w = add(sNoise(out, 'lowpass', 700, .6, .3)); add({ s: sLfo(w.g.gain, .09, .22, .2) }); add({ s: sLfo(w.fl.frequency, .09, 450, 800) }); ev.push([.15, () => sBlip(out, 1500, 1200, .2, .015)]); }
  const timer = setInterval(() => { if (!SND.ctx) return; ev.forEach(([rate, f]) => { if (Math.random() < rate * .25) f(); }); }, 250);
  return { stop() { clearInterval(timer); const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 1.2); setTimeout(() => { nodes.forEach(n => { try { (n.s || n).stop(); } catch (e) { /* stopped */ } }); out.disconnect(); }, 1400); } };
}
function ambAuto() {
  const e = envCfg(), pick = e.amb || 'auto'; if (pick !== 'auto') return pick;
  if (e.weather === 'storm') return 'storm'; if (e.weather === 'rain') return 'rain'; if (e.weather === 'wind' || e.weather === 'snow') return 'wind';
  if (modeOver()) { const o = OV(), ter = o && o.cells ? o.cells[o.party.y * o.w + o.party.x] : 'p', f = o && o.feats && o.feats[hk(o.party.x, o.party.y)]; if (f && (f.k === 'town' || f.k === 'village')) return 'tavern'; if (ter === 'f' || ter === 's') return envTime() === 'night' ? 'night' : 'forest'; if (ter === 'w') return 'sea'; if (ter === 'h' || ter === 'm') return 'wind'; return envTime() === 'night' ? 'night' : 'wind'; }
  const m = ST.table && ST.table.map; if (!m) return 'none';
  if (props().some(p => /campfire/i.test(p.n || ''))) return 'fire';
  if (m.theme === 'grass' || m.theme === 'swamp' || m.theme === 'desert' || m.theme === 'snow') return m.theme === 'snow' || m.theme === 'desert' ? 'wind' : envTime() === 'night' ? 'night' : 'forest';
  if (m.theme === 'town' || m.theme === 'wood') return 'tavern';
  return 'cave';
}
SND.refresh = () => {
  if (!SND.on || !SND.ctx) return;
  const key = ambAuto(); if (key === SND.curKey) return;
  if (SND.cur) SND.cur.stop(); SND.cur = null; SND.curKey = key;
  if (key !== 'none') SND.cur = buildAmb(key);
};
SND.thunder = () => { if (!SND.on || !SND.ctx) return; const c = SND.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = SND.noise; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(900, t); fl.frequency.exponentialRampToValueAtTime(90, t + 3); const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.9, t + .08); g.gain.exponentialRampToValueAtTime(.0001, t + 4.5); s.connect(fl); fl.connect(g); g.connect(SND.master); s.start(t, Math.random()); s.stop(t + 4.6); };
SND.dice = n => { if (!SND.on || !SND.ctx) return; for (let i = 0; i < Math.min(4, n + 2); i++) setTimeout(() => SND.ctx && sBurst(SND.master, 2500 + Math.random() * 2500, 4, .04, .25), i * (70 + Math.random() * 90)); };
A.sndToggle = () => {
  SND.on = !SND.on; try { localStorage.setItem('tt.snd', SND.on ? '1' : '0'); } catch (e) { /* private */ }
  if (SND.on) { if (!SND.init()) { SND.on = false; toast('This browser can\'t play sound.'); render(); return; } SND.ctx.resume(); SND.curKey = ''; SND.refresh(); }
  else { if (SND.cur) SND.cur.stop(); SND.cur = null; SND.curKey = ''; }
  render();
};
A.ambSet = d => { if (!ST.owner) return; write('table/main', 'update', { env: { amb: d.v } }); setTimeout(SND.refresh, 50); render(); };
/* ---- first-person sounds: footsteps that match the floor, creaking doors, crackling fires nearby, drips in the dark ---- */
const fpSndOk = () => SND.on && SND.ctx && UI.fp && !UI.home;
SND.step = c => {
  if (!fpSndOk()) return; const m = ST.table.map, f = c === '.' ? (styleOf(m).floor || 'stone') : c, o = SND.master;
  const one = () => {
    if (f === '~') { sBurst(o, 900 + Math.random() * 500, 1.2, .22, .22); sBurst(o, 2600, 2, .12, .08); return; }                 // splash
    if (f === 'w' || f === 'wood') { sBlip(o, 150 + Math.random() * 20, 90, .09, .25, 'triangle'); sBurst(o, 1100, 3, .04, .1); return; } // hollow boards
    if (f === 'g' || f === 'grass') { sBurst(o, 2200 + Math.random() * 800, .8, .08, .06); return; }                          // swish
    if (f === 'n') { for (let k = 0; k < 3; k++) setTimeout(() => SND.ctx && sBurst(o, 3200 + Math.random() * 1500, 3, .02, .07), k * 18); return; } // crunch
    if (f === 'd' || f === 'm' || f === 'cave' || f === 'a') { sBurst(o, 500 + Math.random() * 200, .9, .08, .14); return; } // soft earth
    sBurst(o, 1500 + Math.random() * 600, 2.5, .035, .16); sBlip(o, 95, 60, .05, .12);                                    // stone
  };
  one(); setTimeout(() => SND.ctx && one(), 240 + Math.random() * 40);
};
SND.door = open => {
  if (!fpSndOk()) return; const o = SND.master, c = SND.ctx, t = c.currentTime, osc = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
  osc.type = 'sawtooth'; fl.type = 'bandpass'; fl.frequency.value = 900; fl.Q.value = 6; const f0 = open ? 210 : 260, f1 = open ? 150 : 190;
  osc.frequency.setValueAtTime(f0, t); osc.frequency.linearRampToValueAtTime(f1 + 30, t + .35); osc.frequency.linearRampToValueAtTime(f1, t + .7);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.09, t + .08); g.gain.setValueAtTime(.09, t + .5); g.gain.exponentialRampToValueAtTime(.0001, t + .75);
  osc.connect(fl); fl.connect(g); g.connect(o); osc.start(t); osc.stop(t + .8);
  if (!open) setTimeout(() => SND.ctx && (sBlip(o, 110, 55, .18, .35), sBurst(o, 700, 1, .1, .15)), 720); // thud as it shuts
};
SND.bump = () => { if (fpSndOk()) { sBlip(SND.master, 80, 45, .14, .3); sBurst(SND.master, 400, 1, .08, .12); } };
setInterval(() => {
  if (!fpSndOk()) return; const me = fpWho(); if (!me) return; const m = ST.table.map, o = SND.master;
  // fires near you crackle (louder the closer you are)
  let near = 99; props().forEach(p => { if (p.light > 0 && !p.off && !fpCool(p.n)) near = Math.min(near, Math.hypot(p.x - me.x, p.y - me.y)); });
  if (near < 4.5 && Math.random() < .55) { const v = (1 - near / 4.5); sBurst(o, 1500 + Math.random() * 3500, 1.2, .012 + Math.random() * .03, (.05 + Math.random() * .12) * v); if (Math.random() < .15) sBurst(o, 300, 1.5, .3, .05 * v); }
  // under a roof in a stone or cave dungeon: now and then a drip somewhere in the dark
  const th = styleOf(m).wall; if (ceilFt(m, me.x, me.y) && (th === 'stone' || th === 'cave' || th === 'bright' || th === 'brick') && Math.random() < .03) { const f = 1400 + Math.random() * 1200; sBlip(o, f, f * .45, .09, .05); setTimeout(() => SND.ctx && sBlip(o, f * .9, f * .4, .08, .018), 180); }
}, 300);
A.diceToggle = () => { UI.diceAnim = !UI.diceAnim; try { localStorage.setItem('tt.dice', UI.diceAnim ? '1' : '0'); } catch (e) { /* private */ } render(); };
function soundFlyHtml() {
  const e = envCfg(), now = SND.on ? AMBS[ambAuto()] : '';
  let h = '<h3>Sound &amp; dice</h3><div class="row" style="gap:6px;flex-wrap:wrap">' + sw(SND.on, 'sndToggle', 'Sound') + '' + sw(UI.diceAnim, 'diceToggle', 'Rolling dice') + '</div>';
  h += '<label class="f" style="margin-top:8px">Volume<input type="range" min="0" max="1" step="0.05" data-c="sndVol" value="' + SND.vol + '"></label>';
  if (SND.on) h += '<p class="small" style="margin:4px 0 0">Playing: <b>' + esc(now) + '</b></p>';
  if (ST.owner) h += '<h3>Table ambience</h3><select data-c="ambSel" style="width:100%">' + Object.keys(AMBS).map(k => '<option value="' + k + '"' + ((e.amb || 'auto') === k ? ' selected' : '') + '>' + AMBS[k] + (k === 'auto' ? ' (follows weather, terrain and map)' : '') + '</option>').join('') + '</select><p class="small muted" style="margin:4px 0 0">Everyone who turns sound on hears what you choose. Sounds are made live in the browser, so nothing to download.</p>';
  else h += '<p class="small muted" style="margin:6px 0 0">Your DM chooses the ambience; sound plays only on your device and only after you turn it on.</p>';
  return h;
}

/* ================= atmosphere: animated dice ================= */
const DICE = { seen: null, q: [] };
const DSHAPE = { 20: '<polygon points="50,4 93,28 93,72 50,96 7,72 7,28"/><path class="fc" d="M50,4 L27,58 L73,58 Z M7,28 L27,58 L7,72 M93,28 L73,58 L93,72 M27,58 L50,96 L73,58" fill="none"/>', 6: '<rect x="10" y="10" width="80" height="80" rx="14"/>', 8: '<polygon points="50,4 94,50 50,96 6,50"/><path class="fc" d="M6,50 L94,50" fill="none"/>', 4: '<polygon points="50,6 95,88 5,88"/>', 10: '<polygon points="50,4 92,40 74,92 26,92 8,40"/><path class="fc" d="M8,40 L50,60 L92,40 M50,60 L50,96" fill="none"/>', 12: '<polygon points="50,4 90,22 96,64 70,95 30,95 4,64 10,22"/>', 100: '<polygon points="50,4 92,40 74,92 26,92 8,40"/>' };
function diceOf(e) {
  const txt = (e.head || '') + ' ' + (e.lines || []).join(' ');
  if (/initiative/i.test(txt)) return null;
  const out = [];
  const d20 = /\bd20 (\d+)/.exec(txt); if (d20) out.push({ s: 20, v: +d20[1] });
  const re = /(\d*)d(4|6|8|10|12|100) \[([\d,\s]+)\]/g; let m;
  while ((m = re.exec(txt)) && out.length < 4) m[3].split(',').map(v => +v.trim()).filter(v => v).slice(0, 4 - out.length).forEach(v => out.push({ s: +m[2], v }));
  if (!out.length && e.k === 'dice') { const ex = /rolls (\d*)d(\d+)/.exec(txt), arr = /\[([\d,\s]+)\]/.exec(txt); if (ex && arr) arr[1].split(',').map(v => +v.trim()).slice(0, 4).forEach(v => out.push({ s: +ex[2], v })); }
  return out.length ? out : null;
}
function diceWatch() {
  if (DICE.seen === null) { DICE.seen = new Set(ST.log.map(e => e.id)); return; }
  ST.log.forEach(e => {
    if (DICE.seen.has(e.id)) return; DICE.seen.add(e.id);
    if (!UI.diceAnim || e.secret || (e.dm && !isDM()) || (e.pl && isDM()) || Date.now() - (e.t || 0) > 15000) return;
    const d = diceOf(e); if (d) showDice(d, e);
  });
}
function showDice(list, e) {
  const tray = $('#diceTray'); if (!tray) return;
  const who = String(e.head || '').split(/[·:→]/)[0].trim().slice(0, 40);
  const grp = document.createElement('div'); grp.className = 'dgrp';
  const lab = document.createElement('div'); lab.className = 'dlab'; lab.textContent = who; grp.appendChild(lab);
  const row = document.createElement('div'); row.className = 'drow'; grp.appendChild(row);
  list.forEach((d, i) => {
    const el = document.createElement('div'); el.className = 'die' + (d.s === 20 && d.v === 20 ? ' crit' : d.s === 20 && d.v === 1 ? ' fumble' : '');
    el.style.setProperty('--dx', (-160 - Math.random() * 160) + 'px'); el.style.setProperty('--dr', (-540 - Math.random() * 360) + 'deg'); el.style.animationDelay = (i * 70) + 'ms';
    el.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + (DSHAPE[d.s] || DSHAPE[6]) + '</svg><b></b>';
    const num = el.querySelector('b'); num.textContent = '?';
    row.appendChild(el);
    if (RM) { num.textContent = d.v; return; }
    const iv = setInterval(() => { num.textContent = 1 + Math.floor(Math.random() * d.s); }, 55);
    setTimeout(() => { clearInterval(iv); num.textContent = d.v; el.classList.add('land'); }, 820 + i * 70);
  });
  tray.appendChild(grp);
  while (tray.children.length > 3) tray.removeChild(tray.firstChild);
  SND.dice(list.length);
  setTimeout(() => { grp.classList.add('out'); setTimeout(() => grp.remove(), 500); }, 3200);
}

/* ================= between sessions: journal (sessions, places, people) ================= */
ST.jr = {};
function jrLocalLoad() { try { ST.jr = JSON.parse(localStorage.getItem('ttg-journal') || '{}') || {}; } catch (e) { ST.jr = {}; } }
function jrPut(id, data) { ST.jr[id] = Object.assign({ id }, data); if (ST.live && ST.db) ST.db.doc('journal/' + id).set(data).catch(() => toast('Couldn\'t save that to the journal.')); else { try { localStorage.setItem('ttg-journal', JSON.stringify(ST.jr)); } catch (e) { /* full */ } } }
function jrPatch(id, patch) { const cur = ST.jr[id]; if (!cur) return; const n = Object.assign({}, cur, patch); delete n.id; jrPut(id, n); }
function jrDel(id) { delete ST.jr[id]; if (ST.live && ST.db) ST.db.doc('journal/' + id).delete().catch(() => { /* gone */ }); else { try { localStorage.setItem('ttg-journal', JSON.stringify(ST.jr)); } catch (e) { /* full */ } } }
const jrList = k => Object.values(ST.jr).filter(e => e.k === k).sort((a, b) => (b.t || 0) - (a.t || 0));
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
const fmtDate = t => { try { return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return ''; } };
const canEditJr = e => isDM() || (e.by && e.by === ST.uid);
function whereNow() { if (modeOver()) { const o = OV(), f = o.feats && o.feats[hk(o.party.x, o.party.y)]; return f && f.n ? f.n : (TER[o.cells ? o.cells[o.party.y * o.w + o.party.x] : 'p'] || {}).n || 'the wilds'; } return (ST.table && ST.table.map && ST.table.map.name) || ''; }
// DM's client notes places and people as they happen
const JRW = { map: null, npc: null, hex: null };
function journalWatch() {
  if (!ST.owner || !ST.table || ST.readOnly || (ST.live && !ST.loaded)) return;
  const camp = (ST.table.campaign || {}).name || '';
  if (!modeOver()) {
    const m = ST.table.map, key = m.name + '|' + m.w + 'x' + m.h;
    if (JRW.map !== key) {
      const first = JRW.map === null; JRW.map = key;
      if (m.name && !/^untitled$/i.test(m.name)) {
        const id = 'pl-' + slug(m.name), cur = ST.jr[id];
        if (!cur) jrPut(id, { k: 'place', name: m.name, kind: m.img ? 'picture map' : m.name === 'Random dungeon' ? 'dungeon' : 'battle map', t: Date.now(), last: Date.now(), visits: 1, note: '', camp, thumb: '' });
        else if (!first) jrPatch(id, { last: Date.now(), visits: (cur.visits || 1) + 1 });
        setTimeout(() => { const c = ST.jr[id]; if (c && !c.thumb && (!m.img || MI.img)) { const th = mapThumb(); if (th) jrPatch(id, { thumb: th }); } }, 2500);
      }
    }
  } else {
    const o = OV(), k = hk(o.party.x, o.party.y), f = o.feats && o.feats[k];
    if (JRW.hex !== k) {
      JRW.hex = k;
      if (f && f.n) { const id = 'pl-' + slug(f.n); const cur = ST.jr[id]; if (!cur) jrPut(id, { k: 'place', name: f.n, kind: (FEAT[f.k] || 'place').toLowerCase(), t: Date.now(), last: Date.now(), visits: 1, day: o.day, note: '', camp }); else jrPatch(id, { last: Date.now(), visits: (cur.visits || 1) + 1 }); }
    }
  }
  if (JRW.npc === null) { JRW.npc = new Set(ST.log.map(e => e.id)); return; }
  ST.log.forEach(e => {
    if (JRW.npc.has(e.id)) return; JRW.npc.add(e.id);
    if (e.k !== 'npc' || !e.who) return;
    const t = tok(e.tok), id = 'np-' + slug(e.who); if (ST.jr[id]) return;
    jrPut(id, { k: 'npc', name: e.who, t: Date.now(), where: whereNow(), glyph: t ? t.glyph : (e.who[0] || '?'), color: t ? (t.color || sideCol(t.side)) : '#8a6fd1', att: t && t.side === 'enemy' ? 'hostile' : 'neutral', known: '', secret: '', camp, quote: String(e.text || '').slice(0, 140) });
  });
}
UI.jrSub = 'sess';
A.jrSub = d => { UI.jrSub = d.v; UI.jrEdit = null; render(); };
A.jrNew = () => { const id = 'se-' + R.uid(); jrPut(id, { k: 'sess', title: 'Session · ' + fmtDate(Date.now()), text: '', t: Date.now(), by: ST.uid, dm: isDM() }); UI.jrEdit = id; render(); };
A.jrRecap = () => { if (!RC.text) return toast('Write a summary first (Summary tab).'); const id = 'se-' + R.uid(); jrPut(id, { k: 'sess', title: 'Session summary · ' + fmtDate(Date.now()), text: RC.text, t: Date.now(), by: ST.uid, dm: true }); toast('Saved to the Journal under Sessions.'); render(); };
A.jrEdit = d => { UI.jrEdit = d.id; render(); };
A.jrCancel = () => { UI.jrEdit = null; render(); };
A.jrSave = d => {
  const e = ST.jr[d.id]; if (!e || !canEditJr(e)) return;
  const v = k => { const el = $('#jr-' + k); return el ? el.value : undefined; };
  const p = {};
  ['title', 'text', 'name', 'note', 'known', 'secret', 'att', 'where'].forEach(k => { const x = v(k); if (x !== undefined) p[k] = x.slice(0, k === 'text' ? 20000 : k === 'title' || k === 'name' ? 80 : 4000); });
  jrPatch(d.id, p); UI.jrEdit = null; render();
};
A.jrDel = d => { const e = ST.jr[d.id]; if (!e || !canEditJr(e)) return; if (d.v !== 'yes') { UI.confirm = 'jrdel:' + d.id; render(); return; } UI.confirm = null; jrDel(d.id); render(); };
A.jrNo = () => { UI.confirm = null; render(); };
A.jrAddPlace = () => { const id = 'pl-' + R.uid(); jrPut(id, { k: 'place', name: 'New place', kind: 'place', t: Date.now(), last: Date.now(), visits: 1, note: '', camp: (ST.table.campaign || {}).name || '' }); UI.jrEdit = id; render(); };
A.jrAddPerson = () => { const t = tok(UI.sel); const id = 'np-' + (t ? slug(t.name) : R.uid()); if (ST.jr[id]) { UI.jrEdit = id; render(); return; } jrPut(id, { k: 'npc', name: t ? t.name : 'New person', t: Date.now(), where: whereNow(), glyph: t ? t.glyph : '?', color: t ? (t.color || sideCol(t.side)) : '#8a6fd1', att: t && t.side === 'enemy' ? 'hostile' : 'neutral', known: '', secret: '', camp: (ST.table.campaign || {}).name || '' }); UI.jrEdit = id; render(); };
const ATT = { friendly: ['Friendly', '#7fc77a'], neutral: ['Neutral', '#c9c2a8'], wary: ['Wary', '#e3b04b'], hostile: ['Hostile', '#e0573f'] };
const paras = s => esc(s || '').split(/\n{2,}/).map(p => '<p style="margin:0 0 8px">' + p.replace(/\n/g, '<br>') + '</p>').join('');
function delBtns(e) { return UI.confirm === 'jrdel:' + e.id ? '<button class="btn sm pri" data-a="jrDel" data-id="' + e.id + '" data-v="yes">Delete for good?</button><button class="btn sm" data-a="jrNo">Cancel</button>' : '<button class="btn sm" data-a="jrDel" data-id="' + e.id + '">Delete</button>'; }
function renderJournal() {
  if (UI.tab !== 'jr' || !ST.table) return;
  const ae = document.activeElement; if (UI.jrEdit && ae && ae.closest && ae.closest('#p-jr') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  const sub = UI.jrSub, dm = isDM();
  let h = '<div class="seg" role="group" style="margin-bottom:10px"><button data-a="jrSub" data-v="sess" aria-pressed="' + (sub === 'sess') + '">Sessions</button><button data-a="jrSub" data-v="place" aria-pressed="' + (sub === 'place') + '">Places</button><button data-a="jrSub" data-v="npc" aria-pressed="' + (sub === 'npc') + '">People</button></div>';
  if (sub === 'sess') {
    h += '<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm pri" data-a="jrNew">New entry</button>' + (dm && RC.text ? '<button class="btn sm" data-a="jrRecap">Add the latest recap</button>' : '') + '</div><p class="small muted" style="margin:4px 0 10px">Everyone can read the journal and add notes; you can edit or delete your own' + (dm ? ', and as DM, any entry' : '') + '.</p>';
    const L = jrList('sess'); if (!L.length) h += '<p class="small muted">No entries yet. Add one after each session, or write one on the Summary tab and save it here.</p>';
    L.forEach(e => {
      if (UI.jrEdit === e.id && canEditJr(e)) { h += '<div class="card jr"><input type="text" id="jr-title" value="' + esc(e.title) + '" maxlength="80" style="margin-bottom:6px"><textarea id="jr-text" rows="9" style="width:100%">' + esc(e.text) + '</textarea><div class="row" style="margin-top:6px;gap:6px"><button class="btn sm pri" data-a="jrSave" data-id="' + e.id + '">Save</button><button class="btn sm" data-a="jrCancel">Cancel</button></div></div>'; return; }
      h += '<div class="card jr"><div class="row" style="justify-content:space-between;align-items:baseline"><b class="jrt">' + esc(e.title) + '</b><span class="small muted">' + fmtDate(e.t) + (e.dm ? '' : ' · player note') + '</span></div><div class="small" style="margin-top:6px">' + (e.text ? paras(e.text) : '<span class="muted">Empty.</span>') + '</div>' + (canEditJr(e) ? '<div class="row" style="gap:6px">' + '<button class="btn sm" data-a="jrEdit" data-id="' + e.id + '">Edit</button>' + delBtns(e) + '</div>' : '') + '</div>';
    });
  } else if (sub === 'place') {
    h += dm ? '<div class="row"><button class="btn sm" data-a="jrAddPlace">Add a place</button></div><p class="small muted" style="margin:4px 0 10px">Maps you load and named places the party reaches on the overland map are added automatically.</p>' : '<p class="small muted" style="margin:0 0 10px">Places the party has been.</p>';
    const L = jrList('place'); if (!L.length) h += '<p class="small muted">Nowhere yet.</p>';
    L.forEach(e => {
      const img = e.thumb && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(e.thumb) ? '<img src="' + e.thumb + '" alt="">' : '<div class="nothumb"></div>';
      if (UI.jrEdit === e.id && dm) { h += '<div class="card jr"><label class="f">Name<input type="text" id="jr-name" value="' + esc(e.name) + '" maxlength="80"></label><label class="f">Notes<textarea id="jr-note" rows="4" style="width:100%">' + esc(e.note || '') + '</textarea></label><div class="row" style="gap:6px"><button class="btn sm pri" data-a="jrSave" data-id="' + e.id + '">Save</button><button class="btn sm" data-a="jrCancel">Cancel</button></div></div>'; return; }
      h += '<div class="mapcard">' + img + '<div><b>' + esc(e.name) + '</b><div class="small muted">' + esc(cap(e.kind || 'place')) + ' · first visited ' + fmtDate(e.t) + (e.day ? ' (day ' + e.day + ')' : '') + ((e.visits || 1) > 1 ? ' · ' + e.visits + ' visits' : '') + '</div>' + (e.note ? '<div class="small" style="margin-top:4px">' + paras(e.note) + '</div>' : '') + (dm ? '<div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-a="jrEdit" data-id="' + e.id + '">Edit</button>' + delBtns(e) + '</div>' : '') + '</div></div>';
    });
  } else {
    h += dm ? '<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-a="jrAddPerson">' + (tok(UI.sel) ? 'Add ' + esc(tok(UI.sel).name) : 'Add a person') + '</button></div><p class="small muted" style="margin:4px 0 10px">Anyone you voice as an NPC is added the first time they speak. Players see everything here except your secret notes.</p>' : '<p class="small muted" style="margin:0 0 10px">People the party has met.</p>';
    const L = jrList('npc'); if (!L.length) h += '<p class="small muted">No one yet.</p>';
    L.forEach(e => {
      const a = ATT[e.att] || ATT.neutral;
      if (UI.jrEdit === e.id && dm) { h += '<div class="card jr"><label class="f">Name<input type="text" id="jr-name" value="' + esc(e.name) + '" maxlength="80"></label><label class="f">Attitude<select id="jr-att">' + Object.keys(ATT).map(k => '<option value="' + k + '"' + (e.att === k ? ' selected' : '') + '>' + ATT[k][0] + '</option>').join('') + '</select></label><label class="f">Met at<input type="text" id="jr-where" value="' + esc(e.where || '') + '" maxlength="80"></label><label class="f">What the party knows<textarea id="jr-known" rows="3" style="width:100%">' + esc(e.known || '') + '</textarea></label><label class="f">Secret DM notes (hidden from players)<textarea id="jr-secret" rows="3" style="width:100%">' + esc(e.secret || '') + '</textarea></label><div class="row" style="gap:6px"><button class="btn sm pri" data-a="jrSave" data-id="' + e.id + '">Save</button><button class="btn sm" data-a="jrCancel">Cancel</button></div></div>'; return; }
      h += '<div class="card jr npc"><span class="tmglyph" style="background:' + esc(e.color || '#8a6fd1') + '">' + esc(e.glyph || '?') + '</span><div style="min-width:0;flex:1"><div class="row" style="justify-content:space-between;align-items:baseline;gap:6px"><b>' + esc(e.name) + '</b><span class="chip" style="color:' + a[1] + ';border-color:' + a[1] + '">' + a[0] + '</span></div><div class="small muted">Met ' + (e.where ? 'at ' + esc(e.where) + ', ' : '') + fmtDate(e.t) + '</div>' + (e.quote ? '<div class="small" style="margin-top:4px;font-style:italic">“' + esc(e.quote) + '”</div>' : '') + (e.known ? '<div class="small" style="margin-top:4px">' + paras(e.known) + '</div>' : '') + (dm && e.secret ? '<div class="small" style="margin-top:4px;color:#c8b8ff"><b>Secret:</b> ' + esc(e.secret) + '</div>' : '') + (dm ? '<div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-a="jrEdit" data-id="' + e.id + '">Edit</button>' + delBtns(e) + '</div>' : '') + '</div></div>';
    });
  }
  setHTML('p-jr', h);
}

A.secT = d => { const i = UI.secOpen.indexOf(d.v); if (i >= 0) UI.secOpen.splice(i, 1); else UI.secOpen.push(d.v); try { localStorage.setItem('tt.secs', JSON.stringify(UI.secOpen)); } catch (e) { /* private */ } render(); };
A.secAll = d => { UI.secOpen = d.v === 'open' ? SHEET_SECS.map(([k]) => k) : []; try { localStorage.setItem('tt.secs', JSON.stringify(UI.secOpen)); } catch (e) { /* private */ } render(); };
/* ================= dungeon clock: time spent on battle maps ================= */
const clk = () => (ST.table && ST.table.clock) || {};
const roundSec = () => (sysB() || sysC()) ? 10 : 6;
const PACES = { careful: ['Careful: 120 ft per 10 minutes (searching and mapping)', 12], steady: ['Steady: 30 ft per minute', 30], quick: ['Hurried: 300 ft per minute', 300] };
const lightKinds = () => ({ torch: ['Torch', 60], lantern: ['Lantern', sysB() ? 240 : 360], candle: ['Candle', 60] });
const clkPace = () => clk().pace || ((sysB() || sysC()) ? 'careful' : 'steady');
const siteKey = () => { const m = ST.table && ST.table.map; return m ? (m.name || 'map') + '|' + m.w + 'x' + m.h : ''; };
function overAbs() { const o = OV(); return o ? ((o.day || 1) - 1) * 1440 + Math.round(hourNow(o) * 60) : 540; }
const absNow = () => { const c = clk(); return c.abs != null ? c.abs : overAbs(); };
function fmtDur(m) { if (m > 0 && m < 1) { const r = Math.round(m * 6); return r + ' round' + (r === 1 ? '' : 's'); } m = Math.max(0, Math.round(m)); if (m < 60) return m + ' min'; const h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + r + ' min' : ''); }
const clkWhen = a => 'Day ' + (Math.floor(a / 1440) + 1) + ', ' + fmtHr((a % 1440) / 60);
const siteMins = () => { const c = clk(); return c.site === siteKey() && c.siteStart != null ? absNow() - c.siteStart : 0; };
function clkAdd(min) {
  if (!ST.table || !(min > 0) || ST.readOnly) return;
  const c = clk(), a0 = absNow(), a1 = a0 + min, patch = { abs: a1, pending: (c.pending || 0) + min };
  if (c.site !== siteKey()) { patch.site = siteKey(); patch.siteStart = a0; }
  if (c.light && c.light.left > 0) {
    const left = c.light.left - min, nm = c.light.n.toLowerCase();
    patch.light = { n: c.light.n, left: Math.max(0, left) };
    if (c.light.left > 10 && left <= 10 && left > 0) addLog({ k: 'sys', head: '🔥 The ' + nm + ' is guttering: about ' + Math.ceil(left) + ' minutes of light left.' });
    if (left <= 0) addLog({ k: 'sys', head: '🔥 The ' + nm + ' burns out. Darkness closes in.' });
  }
  write('table/main', 'update', { clock: patch });
  // dungeon turns (10 minutes each): Basic Fantasy has the GM check for wandering monsters every 3 turns, 1 in 6
  const outdoor = ['grass', 'swamp', 'desert', 'snow', 'town'].includes((ST.table.map || {}).theme);
  if (!modeOver() && !outdoor && (ST.table.auto || {}).wcheck !== false) {
    const s0 = c.site !== siteKey() ? a0 : (c.siteStart != null ? c.siteStart : a0), t0 = Math.floor((a0 - s0) / 10), t1 = Math.floor((a1 - s0) / 10);
    for (let k = t0 + 1; k <= t1; k++) if (k % 3 === 0) { const r = R.die(6); addLog({ k: 'sys', dm: true, head: (r === 1 ? '🔔 Wandering monster! ' : '') + 'Wandering monster check (turn ' + (k + 1) + '): d6 = ' + r + (r === 1 ? '. Something is coming: see Books → Dungeon Encounters for the table by dungeon level.' : ', all quiet.') }); if (r === 1 && isDM()) toast('🔔 Wandering monster! (only you see this)'); }
  }
}
// party movement outside combat spends time at the exploring pace
function clkMove(t0, x, y) {
  if (inCombat() || modeOver() || !(t0.kind === 'pc' || t0.side === 'party')) return;
  const ft = Math.max(Math.abs(x - t0.x), Math.abs(y - t0.y)) * 5; if (!ft) return;
  const n = Math.max(1, toks().filter(t => (t.kind === 'pc' || t.side === 'party') && !t.dead).length);
  clkAdd(ft / PACES[clkPace()][1] / n);
}
// DM's client: new map starts the "time here" count; wandering checks every 3 turns (30 minutes), as the book says
function clkWatch() {
  if (!ST.owner || !ST.table || modeOver() || ST.readOnly) return;
  expireTimed(); flyCheck(); partyWatch();
  const c = clk();
  if (c.site !== siteKey()) { write('table/main', 'update', { clock: { site: siteKey(), siteStart: absNow(), abs: absNow(), lastChk: absNow() } }); return; }
  if (c.wander) {
    let last = c.lastChk != null ? c.lastChk : absNow(), n = 0; const a = absNow(), hits = [];
    while (a - last >= 30 && n < 24) { last += 30; n++; if (R.die(6) === 1) hits.push(last); }
    if (n) {
      write('table/main', 'update', { clock: { lastChk: last } });
      hits.forEach(at => { addLog({ k: 'sys', head: 'Wandering monster check (' + fmtHr((at % 1440) / 60) + '): rolled a 1. Something is coming.', secret: true }); toast('Wandering monster! (only you see this)'); });
    }
  }
}
A.clkAdd = d => { if (!ST.owner) return; clkAdd(+d.v); render(); };
A.clkPace = d => { write('table/main', 'update', { clock: { pace: d.v } }); render(); };
A.clkLight = d => { let L = lightKinds()[d.v]; const had = clk().light;
  if (L && d.v === 'torch') L = [L[0], (R.die(4) + 4) * 10]; // torch: 1d4+4 turns
  if (L && d.v === 'lantern') L = [L[0], (R.die(6) + 18) * 10]; // a flask of oil: 1d6+18 turns
  write('table/main', 'update', { clock: { light: L ? { n: L[0], left: L[1] } : null } }); if (L) addLog({ k: 'sys', head: '🔥 A ' + L[0].toLowerCase() + ' is lit (' + fmtDur(L[1]) + ' of light' + (+fogCfg().range === -1 ? ', ' + lightFt() + ' ft of sight' : '') + ').' }); else if (had && had.left > 0) addLog({ k: 'sys', head: 'The ' + had.n.toLowerCase() + ' is put out.' }); UI.lightPop = false; visCache.key = ''; render(); };
A.lightPop = () => { UI.lightPop = !UI.lightPop; render(); };
A.clkWander = () => { if (!ST.owner) return; write('table/main', 'update', { clock: { wander: !clk().wander, lastChk: absNow() } }); render(); };
A.clkReset = () => { if (!ST.owner) return; write('table/main', 'update', { clock: { siteStart: absNow() } }); render(); };
// leaving a map for the overland map hands the time spent back to the day's travel clock, and the reverse
function clkToOver() { const c = clk(), o = OV(); if (!o || !(c.pending > 0)) return; write('table/main', 'update', { over: { used: (o.used || 0) + c.pending / 60 * legsPerDay(o) / 8 }, clock: { pending: 0 } }); if (c.pending >= 1) addLog({ k: 'sys', head: fmtDur(c.pending) + ' spent at ' + (ST.table.map.name || 'the site') + ' is added to the day.' }); }
function clkFromOver() { if (OV()) write('table/main', 'update', { clock: { abs: overAbs(), pending: 0, site: siteKey(), siteStart: overAbs(), lastChk: overAbs() } }); }
function clockChip() {
  const el = $('#clockChip'); if (!el) return;
  if (!ST.table || modeOver()) { el.hidden = true; return; }
  const c = clk(), L = c.light;
  el.hidden = false;
  const follow = +fogCfg().range === -1 && fogOn(), lk = lightKinds();
  setHTML('clockChip', '<button class="ccbtn" data-a="lightPop" aria-expanded="' + !!UI.lightPop + '" title="Time and light: click to light or put out a torch, lantern or candle"><span>⏱ ' + esc(clkWhen(absNow())) + '</span><span>' + (['grass', 'swamp', 'desert', 'snow', 'town'].includes((ST.table.map || {}).theme) ? '' : 'Turn ' + (Math.floor(siteMins() / 10) + 1) + ' · ') + esc(fmtDur(siteMins())) + ' here</span>' + (L && L.left > 0 ? '<span class="' + (L.left <= 10 ? 'low' : '') + '">🔥 ' + esc(L.n) + ' ' + fmtDur(L.left) + '</span>' : '<span class="out">' + (L ? '🔥 ' + esc(L.n) + ' out' : 'No light') + '</span>') + (follow ? '<span>👁 ' + (lightFt() || 5) + ' ft</span>' : '') + '</button>' +
    (UI.lightPop ? '<div class="lightpop">' + Object.keys(lk).map(k => '<button class="btn sm" data-a="clkLight" data-v="' + k + '">Light a ' + lk[k][0].toLowerCase() + ' (' + fmtDur(lk[k][1]) + ')</button>').join('') + (L && L.left > 0 ? '<button class="btn sm" data-a="clkLight" data-v="none">Put it out</button>' : '') + '</div>' : ''));
}
// waiting: jump ahead to a time of day, or by hours; and a DM rewind for mistakes
const WAITS = [['dawn', 'Dawn'], ['morning', 'Morning'], ['noon', 'Noon'], ['dusk', 'Dusk'], ['night', 'Nightfall'], ['midnight', 'Midnight']];
function waitHtml(over) {
  return '<h3>Wait</h3><p class="small muted" style="margin:0 0 6px">Time passes for everyone: ' + (over ? 'the weather moves on and wilderness encounters are checked every 4 hours waited.' : 'torches burn down and wandering monsters are checked as usual.') + '</p>' +
    '<div class="row" style="gap:6px;flex-wrap:wrap">' + WAITS.map(([k, n]) => '<button class="btn sm" data-a="waitUntil" data-v="' + k + '">' + n + '</button>').join('') + '</div>' +
    '<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px"><label class="f" style="grid-auto-flow:column;align-items:center;gap:6px;margin:0">Wait <input type="number" id="waitH" min="0.5" max="72" step="0.5" value="' + (UI.waitH || 2) + '" style="width:70px"> hours</label><button class="btn sm" data-a="waitHours">Wait</button></div>' +
    '<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px"><span class="small muted">Turn back the clock (to fix a mistake):</span><button class="btn sm" data-a="timeBack" data-v="10">−10 min</button><button class="btn sm" data-a="timeBack" data-v="60">−1 hour</button></div>';
}
function waitTarget(k, over) {
  if (over) { const S0 = SEASONS[seasonOf(OV())]; return { dawn: S0.rise, morning: S0.rise + 1.5, noon: 12, dusk: S0.set, night: S0.set + 1.5, midnight: 0 }[k]; }
  return { dawn: 5, morning: 7, noon: 12, dusk: 17.5, night: 20, midnight: 0 }[k];
}
function waitMins(mins, label) {
  if (!ST.owner || !(mins > 0)) return; const name = label ? ', until ' + label.toLowerCase() : '';
  if (modeOver()) {
    const o = OV(); if (!o) return; const L = legsPerDay(o), rise = SEASONS[seasonOf(o)].rise, h0 = hourNow(o); let h1 = h0 + mins / 60, day = o.day || 1;
    while (h1 >= 24) { h1 -= 24; day++; }
    write('table/main', 'update', { over: { day, used: (h1 - rise) * L / 8 } });
    addLog({ k: 'sys', head: '⏳ The party waits ' + fmtDur(mins) + name + '. It is now ' + fmtHr(h1) + (day !== (o.day || 1) ? ' on day ' + day : '') + '.' });
    if (day !== (o.day || 1)) owxNewDay(Object.assign({}, o, { day }), day);
    if (sysB() && wencCfg().enc) for (let k = 1; k <= Math.floor(mins / 240); k++) wencCheck(o, 'while waiting, ' + fmtHr(h0 + k * 4), o.party.x, o.party.y);
  } else {
    const a1 = absNow() + mins; addLog({ k: 'sys', head: '⏳ The party waits ' + fmtDur(mins) + name + '. It is now ' + clkWhen(a1) + '.' });
    clkAdd(mins);
  }
  render();
}
A.waitUntil = d => { const over = modeOver(), t = waitTarget(d.v, over); if (t == null) return; const h = over ? hourNow(OV()) : ((absNow() % 1440) + 1440) % 1440 / 60;
  let dh = ((t - h) % 24 + 24) % 24; if (dh < 1 / 60) dh = 24; waitMins(Math.round(dh * 60), (WAITS.find(w => w[0] === d.v) || [])[1]); };
A.waitHours = () => { const el = document.getElementById('waitH'), v = Math.max(.5, Math.min(72, +(el && el.value) || UI.waitH || 2)); UI.waitH = v; waitMins(Math.round(v * 60)); };
A.timeBack = d => {
  if (!ST.owner) return; const m = +d.v;
  if (modeOver()) { const o = OV(); if (!o) return; const L = legsPerDay(o), rise = SEASONS[seasonOf(o)].rise, h1 = Math.max(0, hourNow(o) - m / 60); write('table/main', 'update', { over: { used: (h1 - rise) * L / 8 } }); toast('Clock turned back to ' + fmtHr(h1) + '. Torches, rolls and the like are not undone.'); }
  else { const c = clk(), a1 = Math.max(0, absNow() - m); write('table/main', 'update', { clock: { abs: a1, pending: Math.max(0, (c.pending || 0) - m) } }); toast('Clock turned back to ' + clkWhen(a1) + '. Torches, rolls and the like are not undone.'); }
  addLog({ k: 'sys', dm: true, head: '⏪ DM turned the clock back ' + fmtDur(m) + '.' }); render();
};
function clockHtml() {
  const c = clk(), L = c.light, lk = lightKinds();
  return '<h3>Dungeon clock</h3><p class="small" style="margin:0 0 6px"><b>' + esc(clkWhen(absNow())) + '</b> · ' + fmtDur(siteMins()) + ' on this map' + (OV() ? ' · added to the overland day when you go back to travel' : '') + '</p>' +
    '<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-a="clkAdd" data-v="1">+1 min</button><button class="btn sm" data-a="clkAdd" data-v="10">+10 min (a turn)</button><button class="btn sm" data-a="clkAdd" data-v="60">+1 hour</button><button class="linkbtn" data-a="clkReset">reset "time here"</button></div>' + waitHtml(false) +
    '<label class="f" style="margin-top:8px">Exploring pace <select data-c="clkPace">' + Object.keys(PACES).map(k => '<option value="' + k + '"' + (clkPace() === k ? ' selected' : '') + '>' + PACES[k][0] + '</option>').join('') + '</select></label>' +
    '<p class="small muted" style="margin:2px 0 6px">Time passes as the party moves outside combat, ' + roundSec() + ' seconds per combat round, and with rests.</p>' +
    '<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="small">Light:</span>' + Object.keys(lk).map(k => '<button class="btn sm" data-a="clkLight" data-v="' + k + '">' + lk[k][0] + ' (' + fmtDur(lk[k][1]) + ')</button>').join('') + (L ? '<button class="btn sm" data-a="clkLight" data-v="none">Put out</button>' : '') + '</div>' +
    (L ? '<p class="small" style="margin:4px 0 0">' + esc(L.n) + ': ' + (L.left <= 0 ? 'burnt out' : fmtDur(L.left) + ' left') + '</p>' : '') +
    '<div class="row" style="margin-top:8px">' + sw(c.wander, 'clkWander', 'Wandering monster checks (1 in 6 every 3 turns)') + '</div>';
}

/* ================= ruler: click points to measure, right-click to clear ================= */
UI.ruler = []; UI.rulerHover = null;
function rulerSnap(e) {
  const [cx, cy] = cellFromEvent(e), t = tokAt(cx, cy);
  if (t) { const z = t.sz || 1; return [t.x + z / 2, t.y + z / 2, t.alt | 0]; }
  return [cx + .5, cy + .5, 0];
}
const legGround = (a, b) => { const dx = Math.round(Math.abs(b[0] - a[0])), dy = Math.round(Math.abs(b[1] - a[1])), d = Math.min(dx, dy); return (Math.max(dx, dy) + Math.floor(d / 2)) * 5; }; // diagonals alternate 5 and 10 ft
const legUp = (a, b) => Math.abs((b[2] | 0) - (a[2] | 0));
const legFt = (a, b) => { const h = legGround(a, b), v = legUp(a, b); return v ? Math.round(Math.hypot(h, v) / 5) * 5 : h; };
function rulerTotal(extra) { const P = extra ? UI.ruler.concat([extra]) : UI.ruler; let s = 0; for (let i = 1; i < P.length; i++) s += legFt(P[i - 1], P[i]); return s; }
function drawRuler(size) {
  if (UI.tool !== 'ruler' || !UI.ruler.length) return;
  const P = UI.ruler.slice(), hov = UI.rulerHover && (UI.rulerHover[0] !== P[P.length - 1][0] || UI.rulerHover[1] !== P[P.length - 1][1]) ? UI.rulerHover : null;
  if (hov) P.push(hov);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const SP = P.map(([x, y]) => scr(x, y, size));
  const path = () => { ctx.beginPath(); SP.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); };
  path(); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 7; ctx.stroke();
  path(); ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.stroke(); ctx.setLineDash([]);
  SP.forEach(([x, y], i) => { ctx.fillStyle = i === P.length - 1 && hov ? 'rgba(242,201,76,.6)' : '#f2c94c'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.stroke(); });
  const tag = (x, y, txt, big) => { ctx.font = (big ? '700 15px' : '600 13px') + ' system-ui, sans-serif'; const w = ctx.measureText(txt).width + 14, h = big ? 26 : 22; ctx.fillStyle = big ? 'rgba(242,201,76,.95)' : 'rgba(10,12,11,.85)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 6); else ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill(); ctx.fillStyle = big ? '#1b1408' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y + 1); };
  if (P.length > 2) for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], f = legFt(a, b); if (f) tag((SP[i - 1][0] + SP[i][0]) / 2, (SP[i - 1][1] + SP[i][1]) / 2, f + ' ft'); }
  const last = P[P.length - 1], tot = rulerTotal(hov);
  const sl = SP[SP.length - 1];
  if (P.length > 1) { const a = P[P.length - 2], up = legUp(a, last); tag(sl[0], sl[1] - 24, (P.length > 2 ? 'Total ' : '') + tot + ' ft', true); if (up) tag(sl[0], sl[1] + 6, legGround(a, last) + ' ft across · ' + up + ' ft ' + ((last[2] | 0) > (a[2] | 0) ? 'up' : 'down')); }
  ctx.restore();
}
function rulerDown(e) { UI.ruler.push(rulerSnap(e)); dirty = true; renderFlyout(); }
function rulerClear() { UI.ruler = []; UI.rulerHover = null; dirty = true; renderFlyout(); }
A.rulerClear = () => rulerClear();

/* ================= combat routes: tap squares to plan a move, tap the last point again to go ================= */
// Works the same for 5e, Cairn and Basic Fantasy. Each leg is measured the way the creature would walk it,
// around walls and through rough ground, so a route around a corner costs what it should.
const turnKey = () => { const c = ST.table && ST.table.combat; return c && c.on ? c.round + ':' + c.idx : ''; };
function planOf(t) { const P = UI.plan; if (!P || !t || P.id !== t.id || P.turn !== turnKey() || P.fx !== t.x || P.fy !== t.y || UI.sel !== t.id) return null; return P; }
const planEnd = (t, P) => P.pts.length ? P.pts[P.pts.length - 1] : [t.x, t.y];
const planUsed = P => P.costs.reduce((a, b) => a + b, 0);
const EXPLORE_FT = 400; // out of a fight, a route can run as far as this per click-and-go
const moveBudget = t => inCombat() ? econ(t).moveLeft : EXPLORE_FT;
function planReach(t, P) { const [x, y] = planEnd(t, P), left = moveBudget(t) - planUsed(P); return { left, r: R.reach(ST.table.map, toks(), Object.assign({}, t, { x, y }), Math.max(0, left)) }; }
const legWall = (x, y) => { const c = R.cellAt(ST.table.map, x, y); return c === '#' || c === 'S' || c === '+'; };
function legPath(from, to, r) { // walk back downhill through the cost map to draw the real route
  // of all equally short routes, keep the one hugging the straight line between the two points (no detours into side passages)
  const [fx, fy] = from, [tx, ty] = to, L = Math.hypot(tx - fx, ty - fy) || 1;
  const off = (x, y) => Math.abs((x - fx) * (ty - fy) - (y - fy) * (tx - fx)) / L;
  const out = [to]; let [x, y] = to, c = r[x + ',' + y], guard = 0, pdx = 0, pdy = 0;
  while ((x !== fx || y !== fy) && guard++ < 300) {
    let cands = [], low = Infinity, home = false;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy;
      if (dx && dy && (legWall(nx, y) || legWall(x, ny))) continue; // never cut a wall corner
      if (nx === fx && ny === fy) { home = true; continue; }
      const k = r[nx + ',' + ny]; if (k === undefined || k >= c) continue;
      if (k < low) { low = k; cands = []; } if (k === low) cands.push([nx, ny, k, dx, dy]);
    }
    if (home && (c <= 10 || !cands.length || low >= c - 5)) { out.push([fx, fy]); break; }
    if (!cands.length) return [from, to];
    cands.sort((a, b) => (off(a[0], a[1]) + (a[3] === pdx && a[4] === pdy ? 0 : .35)) - (off(b[0], b[1]) + (b[3] === pdx && b[4] === pdy ? 0 : .35)));
    const best = cands[0]; pdx = best[3]; pdy = best[4]; x = best[0]; y = best[1]; c = best[2]; out.push([x, y]);
  }
  return out.reverse();
}
function planShare(id, P) { // the DM sees players' routes while they plan
  const t = tok(id); if (!t || !ST.live) return;
  const v = P && P.pts.length ? { turn: P.turn, fx: P.fx, fy: P.fy, pts: P.pts, costs: P.costs, paths: P.paths } : null;
  if (!v && !t.route) return;
  write('tokens/' + id, 'update', { route: v });
}
function planClear() { if (!UI.plan) return false; const id = UI.plan.id; UI.plan = null; planShare(id, null); dirty = true; render(); return true; }
function planTap(s, x, y) {
  if (WALK.id === s.id) walkStop();
  let P = planOf(s);
  if (!P) P = UI.plan = { id: s.id, turn: turnKey(), fx: s.x, fy: s.y, pts: [], costs: [], paths: [] };
  const i = P.pts.findIndex(p => p[0] === x && p[1] === y);
  if (i >= 0 && i === P.pts.length - 1) return planGo(s, P);           // tapped the end again: go
  if (i >= 0) { P.pts.length = P.costs.length = P.paths.length = i + 1; planShare(s.id, P); dirty = true; render(); return; } // tapped an earlier point: back up to it
  const from = planEnd(s, P), q = planReach(s, P), r = q.r;
  if ((s.sz || 1) > 1 && r[x + ',' + y] === undefined) [x, y] = anchorFor(Object.assign({}, s, { x: from[0], y: from[1] }), x, y, (a, b) => r[a + ',' + b] !== undefined);
  const c = r[x + ',' + y];
  if (c === undefined) return toast(q.left <= 0 ? 'No movement left this turn.' : 'Can\'t get there with ' + q.left + ' ft left.');
  P.pts.push([x, y]); P.costs.push(c); P.paths.push(legPath(from, [x, y], r));
  planShare(s.id, P); dirty = true; render();
}
// walking a planned route: one square at a time, at an easy walking pace, so traps, doors, time and fog all happen on the way
const WALK = { id: null, timer: null };
const WALK_MS = 330;
function walkStop() { if (WALK.timer) clearInterval(WALK.timer); WALK.timer = null; WALK.id = null; }
function planGo(s, P) {
  UI.plan = null; planShare(s.id, null); walkStop();
  const cells = []; let at = [s.x, s.y];
  P.paths.forEach(path => path.slice(1).forEach(c => { if (c[0] !== at[0] || c[1] !== at[1]) { cells.push(c); at = c; } }));
  if (!cells.length) return;
  const fight = inCombat(), id = s.id; let i = 0; WALK.id = id;
  const step = () => {
    const t = tok(id); if (!t || WALK.id !== id || inCombat() !== fight || pausedBlock && pausedBlock()) return walkStop();
    const [x, y] = cells[i]; moveTok(t, x, y, false); const a = tok(id);
    if (!a || a.x !== x || a.y !== y) { walkStop(); dirty = true; render(); return; } // a trap, a door or someone in the way stopped them
    i++; if (i >= cells.length) { walkStop(); dirty = true; render(); }
  };
  step(); if (WALK.id) WALK.timer = setInterval(step, WALK_MS);
}
// DM: shift-click a token, then click anywhere, and it's simply there (no walking, no time)
function teleTo(x, y) {
  const t = tok(UI.tele); UI.tele = null; if (!t) return render();
  moveTok(t, x, y, true); const a = tok(t.id); if (a && (a.x !== t.x || a.y !== t.y)) write('tokens/' + t.id, 'update', { tp: Date.now() });
  HOP.snap[t.id] = true; dirty = true; render();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI.tele) { UI.tele = null; toast('Cancelled.'); render(); } });
/* ---- hopping: whenever a token moves (here or on someone else's screen), it hops along the way instead of jumping ---- */
const HOP = { pos: {}, path: {}, snap: {}, t0: {}, tp: {} };
const HOP_MS = 320; // just under the walking pace, so each hop runs straight into the next with no stop
function hopRoute(from, to) { // a short walkable route for the animation (around walls and closed doors)
  const m = ST.table.map, [fx, fy] = from, [tx, ty] = to, key = (x, y) => x + ',' + y, prev = { [key(fx, fy)]: null }, q = [[fx, fy]];
  const wall = (x, y) => { const c = R.cellAt(m, x, y); return c == null || c === '#' || c === 'S' || c === '+'; };
  for (let k = 0; k < q.length && k < 900; k++) { const [x, y] = q[k]; if (x === tx && y === ty) break;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy, kk = key(nx, ny);
      if (kk in prev || Math.abs(nx - fx) > 16 || Math.abs(ny - fy) > 16) continue; if (wall(nx, ny) && !(nx === tx && ny === ty)) continue; if (dx && dy && (wall(nx, y) || wall(x, ny))) continue;
      prev[kk] = [x, y]; q.push([nx, ny]); } }
  if (!(key(tx, ty) in prev)) return [from, to]; const out = []; let c = [tx, ty]; while (c) { out.push(c); c = prev[key(c[0], c[1])]; } return out.reverse();
}
function hopPos(t) {
  if (RM || !t || t.id == null) return t; const id = t.id, now = performance.now(), cur = HOP.pos[id];
  if (!cur) { HOP.pos[id] = [t.x, t.y]; HOP.tp[id] = t.tp || 0; return t; }
  const p = HOP.path[id];
  if (!p || p[p.length - 1][0] !== t.x || p[p.length - 1][1] !== t.y) { // it has moved since we last drew it
    if (cur[0] === t.x && cur[1] === t.y && !p) return t;
    const from = p ? hopAt(id, now).xy : cur, far = Math.max(Math.abs(t.x - from[0]), Math.abs(t.y - from[1]));
    if (HOP.snap[id] || (t.tp || 0) !== HOP.tp[id] || far > 14 || (t.sz || 1) > 1 && far > 6) { HOP.snap[id] = false; HOP.tp[id] = t.tp || 0; HOP.path[id] = null; HOP.pos[id] = [t.x, t.y]; return t; }
    const fr = [Math.round(from[0]), Math.round(from[1])];
    HOP.path[id] = (t.sz || 1) > 1 ? [fr, [t.x, t.y]] : hopRoute(fr, [t.x, t.y]); HOP.t0[id] = now;
  }
  const h = hopAt(id, now); if (h.done) { HOP.path[id] = null; HOP.pos[id] = [t.x, t.y]; return t; }
  dirty = true; return Object.assign({}, t, { x: h.xy[0], y: h.xy[1] - h.lift, _hop: h.lift });
}
function hopAt(id, now) {
  const p = HOP.path[id]; if (!p || p.length < 2) return { xy: HOP.pos[id] || [0, 0], lift: 0, done: true };
  const k = (now - HOP.t0[id]) / HOP_MS, seg = Math.floor(k); if (seg >= p.length - 1) return { xy: p[p.length - 1], lift: 0, done: true };
  const f = k - seg, a = p[seg], b = p[seg + 1]; return { xy: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], lift: Math.sin(Math.PI * f) * .2, done: false };
}
function sharedRoute() { // a player's route, as the DM sees it
  if (!isDM() || !inCombat()) return null;
  const t = tok(curId()), v = t && t.route;
  if (!v || v.turn !== turnKey() || v.fx !== t.x || v.fy !== t.y || !Array.isArray(v.pts) || !v.pts.length) return null;
  if (planOf(tok(UI.sel)) && UI.sel === t.id) return null;
  return { t, P: { pts: v.pts, costs: v.costs || [], paths: v.paths || [] } };
}
function drawPlan(size, ov) {
  let s = tok(UI.sel), P = planOf(s), other = false;
  if (!P || !P.pts.length) { const sh = sharedRoute(); if (sh) { s = sh.t; P = sh.P; other = true; } }
  if (!P) return;
  const sz = s.sz || 1, cx = p => scr(p[0] + sz / 2, p[1] + sz / 2, size)[0], cy = p => scr(p[0] + sz / 2, p[1] + sz / 2, size)[1];
  const route = [[s.x, s.y]]; P.paths.forEach(path => path.slice(1).forEach(c => route.push(c)));
  const left = moveBudget(s) - planUsed(P), end = planEnd(s, P);
  const hov = !other && UI.hover && !touchy() && ov && ov.reach && ov.reach[UI.hover[0] + ',' + UI.hover[1]] !== undefined && (UI.hover[0] !== end[0] || UI.hover[1] !== end[1]) ? UI.hover : null;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const line = (pts, col, w, dash) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(cx(p), cy(p)) : ctx.moveTo(cx(p), cy(p))); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = w + 4; ctx.setLineDash(dash || []); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]); };
  const tag = (x, y, txt, big) => { ctx.font = (big ? '700 14px' : '600 12px') + ' system-ui, sans-serif'; const w = ctx.measureText(txt).width + 14, h = big ? 24 : 20; ctx.fillStyle = big ? 'rgba(127,224,207,.96)' : 'rgba(10,12,11,.85)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 8); else ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill(); ctx.fillStyle = big ? '#06231e' : '#e8f6f2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y + 1); };
  if (route.length > 1) line(route, '#7fe0cf', 4);
  if (hov) { const pth = legPath(end, hov, ov.reach); line(pth, 'rgba(127,224,207,.75)', 3, [8, 6]); tag(cx(hov), cy(hov) - size * sz / 2 - 12, (planUsed(P) + ov.reach[hov[0] + ',' + hov[1]]) + ' ft'); }
  let run = 0;
  P.pts.forEach((p, i) => {
    run += P.costs[i]; const last = i === P.pts.length - 1;
    ctx.fillStyle = last ? '#7fe0cf' : '#e8f6f2'; ctx.strokeStyle = '#06231e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx(p), cy(p), last ? 8 : 5, 0, 7); ctx.fill(); ctx.stroke();
    if (!last) tag(cx(p), cy(p) - 16, run + ' ft');
  });
  if (P.pts.length) tag(cx(end), cy(end) - size * sz / 2 - 16, (other ? s.name + ': ' : '') + planUsed(P) + ' ft' + (inCombat() ? ' · ' + left + ' left' : ' · tap again to go'), true);
  ctx.restore();
}

/* ================= dice roller: tap dice, set a bonus, roll ================= */
const DICE_SIDES = [4, 6, 8, 10, 12, 20];
const DIE_SVG = {
  4: '<path d="M12 3 21 19H3z"/><path d="M12 3v16"/>',
  6: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><circle cx="9" cy="9" r=".9" fill="currentColor"/><circle cx="15" cy="15" r=".9" fill="currentColor"/>',
  8: '<path d="M12 2 21 12 12 22 3 12z"/><path d="M3 12h18"/>',
  10: '<path d="M12 2 21 10 12 22 3 10z"/><path d="M3 10l9 3 9-3M12 13v9"/>',
  12: '<path d="M12 2.5 21 9l-3.4 10.5H6.4L3 9z"/><path d="M12 7l4.3 3.1-1.6 5H9.3l-1.6-5z"/>',
  20: '<path d="M12 2 20.7 7v10L12 22 3.3 17V7z"/><path d="M12 7l5 8.5H7z"/>'
};
const DB = { pool: {}, bonus: 0, open: true };
try { DB.open = localStorage.getItem('tt.dice') !== '0'; } catch (e) { DB.open = true; }
function diceExpr() {
  const parts = DICE_SIDES.slice().reverse().filter(d => DB.pool[d] > 0).map(d => DB.pool[d] + 'd' + d);
  if (!parts.length) return '';
  return parts.join('+') + (DB.bonus > 0 ? '+' + DB.bonus : DB.bonus < 0 ? String(DB.bonus) : '');
}
function renderDiceBar() {
  const el = $('#diceBar'); if (!el) return;
  const ex = diceExpr();
  let h = '<div class="drow">' + DICE_SIDES.map(d => { const n = DB.pool[d] || 0; return '<div class="dz"><button type="button" class="dbtn' + (n ? ' on' : '') + '" data-dz="add" data-d="' + d + '" aria-label="Add a d' + d + (n ? ' (' + n + ' chosen)' : '') + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + DIE_SVG[d] + '</svg>d' + d + '</button>' + (n ? '<span class="cnt">' + n + '</span><button type="button" class="dminus" data-dz="sub" data-d="' + d + '" aria-label="Remove a d' + d + '">−</button>' : '') + '</div>'; }).join('') + '</div>';
  if (ex) h += '<div class="dfoot"><div class="bon" role="group" aria-label="Bonus"><button type="button" data-dz="bm" aria-label="Lower the bonus">−</button><span>' + (DB.bonus > 0 ? '+' : '') + DB.bonus + '</span><button type="button" data-dz="bp" aria-label="Raise the bonus">+</button></div>' +
    '<span class="dexpr">' + esc(ex) + '</span><button type="button" class="btn sm dclr" data-dz="clr" aria-label="Clear">✕</button><button type="button" class="btn pri droll" data-dz="roll">Roll</button></div>';
  el.innerHTML = h;
}
$('#diceBar').addEventListener('click', e => {
  const b = e.target.closest('[data-dz]'); if (!b) return; e.preventDefault();
  const k = b.dataset.dz, d = +b.dataset.d;
  if (k === 'tog') { DB.open = !DB.open; try { localStorage.setItem('tt.dice', DB.open ? '1' : '0'); } catch (x) { /* fine */ } }
  if (k === 'add') DB.pool[d] = Math.min(20, (DB.pool[d] || 0) + 1);
  if (k === 'sub') DB.pool[d] = Math.max(0, (DB.pool[d] || 0) - 1);
  if (k === 'bp') DB.bonus = Math.min(30, DB.bonus + 1);
  if (k === 'bm') DB.bonus = Math.max(-30, DB.bonus - 1);
  if (k === 'clr') { DB.pool = {}; DB.bonus = 0; }
  if (k === 'roll') {
    const ex = diceExpr(); if (!ex) { toast('Tap a die first.'); return; }
    const say = $('#say'), keep = say.value; say.value = '/r ' + ex;
    const f = $('#composer'); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true }));
    say.value = keep; DB.pool = {}; DB.bonus = 0;
  }
  renderDiceBar();
});
renderDiceBar();

/* ================= Basic Fantasy only: leftovers from the retired systems ================= */
const legacyToks = () => toks().filter(t => (t.kind === 'pc' || t.kind === 'monster') && t.sys !== 'bf');
A.legacyAsk = () => { UI.confirm = 'legacy'; render(); };
A.legacyDel = () => { const old = legacyToks(); old.forEach(t => write('tokens/' + t.id, 'delete')); UI.confirm = null; if (old.length) addLog({ k: 'sys', head: 'Removed ' + old.length + ' character' + (old.length > 1 ? 's and creatures' : '') + ' from the retired rule systems.' }); render(); };

/* ================= Books: the Basic Fantasy rulebook, readable in the game ================= */
// two books: the Core Rules and the Field Guide Omnibus (more monsters); each loads the first time it's opened
const BOOKS = [{ id: 'tnt', short: 'Trails & Tales rules' }, { id: 'core', short: 'Basic Fantasy Core Rules' }, { id: 'fg', short: 'Field Guide (monsters)' }];
const BK = { loading: false, err: false, key: '', idx: {}, timer: 0 };
const BOOKUI = { book: 'tnt', ch: null, q: '', at: '', pos: {} };
try { const v = JSON.parse(localStorage.getItem('tt.book') || '{}'); BOOKUI.book = ['fg', 'core', 'tnt'].includes(v.book) ? v.book : 'tnt'; BOOKUI.pos = v.pos || { core: { ch: v.ch, at: v.at } }; const ps = BOOKUI.pos[BOOKUI.book] || {}; BOOKUI.ch = ps.ch == null ? null : +ps.ch; BOOKUI.at = ps.at || ''; } catch (e) { /* fresh */ }
const bookSave = () => { BOOKUI.pos[BOOKUI.book] = { ch: BOOKUI.ch, at: BOOKUI.at }; try { localStorage.setItem('tt.book', JSON.stringify({ book: BOOKUI.book, pos: BOOKUI.pos })); } catch (e) { /* fine */ } };
const bookData = () => window.TT_BOOKS && window.TT_BOOKS[BOOKUI.book];
function bookLoad() {
  if (bookData() || BK.loading) return; BK.loading = true; BK.err = false;
  const sc = document.createElement('script'); sc.src = 'book-' + BOOKUI.book + '.js';
  sc.onload = () => { BK.loading = false; BK.key = ''; renderBooks(); };
  sc.onerror = () => { BK.loading = false; BK.err = true; BK.key = ''; sc.remove(); renderBooks(); };
  document.head.appendChild(sc);
}
const unent = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");
function bookIndex() { // every heading starts a searchable section
  if (BK.idx[BOOKUI.book]) return BK.idx[BOOKUI.book]; const B = bookData(); const IDX = BK.idx[BOOKUI.book] = [];
  B.chapters.forEach((c, ci) => c.html.split(/(?=<h[234] id=")/).forEach(pt => {
    const m = /^<h[234] id="([^"]+)">([\s\S]*?)<\/h[234]>/.exec(pt);
    const text = unent(pt.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); if (!text) return;
    const title = m ? unent(m[2].replace(/<[^>]+>/g, '')).trim() : c.t;
    IDX.push({ ci, id: m ? m[1] : '', title, text, low: text.toLowerCase(), tlow: title.toLowerCase() });
  }));
  return IDX;
}
function bookSearch(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(w => w.length > 1); if (!terms.length) return [];
  const hits = [];
  bookIndex().forEach(s => { if (!terms.every(t => s.low.includes(t))) return; let sc = 0; terms.forEach(t => { if (s.tlow.includes(t)) sc += 10; sc += Math.min(5, s.low.split(t).length - 1); }); if (s.tlow === q.toLowerCase()) sc += 50; hits.push([sc, s]); });
  return hits.sort((a, b) => b[0] - a[0]).slice(0, 60).map(h => h[1]);
}
function bookSnippet(s, q) {
  const t = q.toLowerCase().split(/\s+/).filter(w => w.length > 1)[0] || '', i = Math.max(0, s.low.indexOf(t));
  const a = Math.max(0, i - 70), raw = (a ? '…' : '') + s.text.slice(a, i + 150) + (i + 150 < s.text.length ? '…' : '');
  let h = esc(raw); q.split(/\s+/).filter(w => w.length > 1).forEach(w => { h = h.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); });
  return h;
}
function renderBooks() {
  if (UI.tab !== 'books') return;
  const body = $('#bookBody'); if (!body) return;
  const B = bookData();
  const pick = '<div class="seg bkpick" role="group" aria-label="Which book">' + BOOKS.map(b => '<button data-a="bookPick" data-v="' + b.id + '" aria-pressed="' + (BOOKUI.book === b.id) + '">' + b.short + '</button>').join('') + '</div>';
  if (!B) {
    bookLoad(); const k = BOOKUI.book + ':load' + BK.err; if (BK.key === k) return; BK.key = k;
    body.innerHTML = pick + (BK.err ? '<p>Couldn\'t open the book. <button class="btn sm" data-a="bookRetry">Try again</button></p>' : '<p class="muted">Opening the book…</p>'); $('#bookNav').innerHTML = ''; return;
  }
  const q = (BOOKUI.q || '').trim(), k = BOOKUI.book + (q.length >= 2 ? 'q:' + q : 'c:' + BOOKUI.ch);
  if (BK.key === k) return; BK.key = k;
  let h = '', nav = '';
  if (q.length >= 2) {
    const r = bookSearch(q);
    h = pick + '<p class="small muted" style="margin:0 0 8px">' + (r.length ? r.length + (r.length === 60 ? '+' : '') + ' place' + (r.length > 1 ? 's' : '') + ' in the book' : 'Nothing found for "' + esc(q) + '".') + '</p><div class="bkres">' +
      r.map(s => '<button type="button" data-a="bookGo" data-ch="' + s.ci + '" data-id="' + esc(s.id) + '"><b>' + esc(s.title) + '</b><span>' + esc(B.chapters[s.ci].t) + '</span><span>' + bookSnippet(s, q) + '</span></button>').join('') + '</div>';
  } else if (BOOKUI.ch == null || !B.chapters[BOOKUI.ch]) {
    h = pick + '<div class="bkcover"><h2>' + esc(B.title) + '</h2><p class="small muted">' + esc(B.ed) + '</p></div><div class="bklist">' +
      B.chapters.map((c, i) => '<button type="button" data-a="bookCh" data-v="' + i + '">' + esc(c.t) + (c.p ? '<span>pages ' + c.p[0] + (c.p[1] !== c.p[0] ? '–' + c.p[1] : '') + '</span>' : '') + '</button>').join('') + '</div>' +
      '<p class="bkcredit">' + esc(B.credit) + '</p>';
  } else {
    const c = B.chapters[BOOKUI.ch], n = B.chapters.length;
    nav = '<div class="bkhead"><button class="btn sm" data-a="bookHome">‹ Contents</button><select id="bookSec" aria-label="Jump to a section"><option value="">' + esc(c.t) + '</option>' + c.toc.map(([lv, id, tx]) => '<option value="' + esc(id) + '">' + (lv === 'h3' ? '  ' : lv === 'h4' ? '    ' : '') + esc(tx.slice(0, 60)) + '</option>').join('') + '</select></div>';
    h = '<h2 style="margin:6px 0 4px">' + esc(c.t) + '</h2><article class="bk">' + c.html + '</article>' +
      '<div class="bknav">' + (BOOKUI.ch > 0 ? '<button class="btn sm" data-a="bookCh" data-v="' + (BOOKUI.ch - 1) + '">‹ ' + esc(B.chapters[BOOKUI.ch - 1].t) + '</button>' : '<span></span>') + (BOOKUI.ch < n - 1 ? '<button class="btn sm" data-a="bookCh" data-v="' + (BOOKUI.ch + 1) + '">' + esc(B.chapters[BOOKUI.ch + 1].t) + ' ›</button>' : '') + '</div>' +
      '<p class="bkcredit">' + esc(B.credit) + '</p>';
  }
  body.innerHTML = bookSv(h); $('#bookNav').innerHTML = nav;
  if (q.length < 2 && BOOKUI.ch != null) setTimeout(() => bookJump(BOOKUI.at, false), 0); else $('#p-books').scrollTop = 0;
}
function bookJump(id, flash) {
  const p = $('#p-books'); if (!p) return;
  const el = id ? document.getElementById(id) : null;
  if (!el) { p.scrollTop = 0; return; }
  const bar = p.querySelector('.bkbar'), off = el.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop - (bar ? bar.offsetHeight : 0) - 8;
  p.scrollTop = Math.max(0, off);
  if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
}
A.bookCh = d => { BOOKUI.ch = +d.v; BOOKUI.at = ''; BOOKUI.q = ''; const i = $('#bookQ'); if (i) i.value = ''; bookSave(); BK.key = ''; renderBooks(); };
A.bookHome = () => { BOOKUI.ch = null; BOOKUI.at = ''; bookSave(); BK.key = ''; renderBooks(); };
A.bookGo = d => { BOOKUI.ch = +d.ch; BOOKUI.at = d.id || ''; BOOKUI.q = ''; const i = $('#bookQ'); if (i) i.value = ''; bookSave(); BK.key = ''; renderBooks(); setTimeout(() => bookJump(BOOKUI.at, true), 30); };
A.bookPick = d => { if (BOOKUI.book === d.v) { A.bookHome(); return; } bookSave(); BOOKUI.book = d.v; const ps = BOOKUI.pos[d.v] || {}; BOOKUI.ch = ps.ch == null ? null : +ps.ch; BOOKUI.at = ps.at || ''; bookSave(); BK.key = ''; BK.err = false; renderBooks(); };
A.bookRetry = () => { BK.err = false; BK.key = ''; renderBooks(); };
$('#bookQ').addEventListener('input', e => { clearTimeout(BK.timer); BK.timer = setTimeout(() => { BOOKUI.q = e.target.value; renderBooks(); }, 220); });
$('#p-books').addEventListener('change', e => { if (e.target.id === 'bookSec') { BOOKUI.at = e.target.value; bookSave(); bookJump(BOOKUI.at, true); e.target.value = ''; } });
$('#p-books').addEventListener('scroll', () => { // remember roughly where you were reading
  if (BOOKUI.ch == null || (BOOKUI.q || '').trim().length >= 2) return;
  clearTimeout(BK.st); BK.st = setTimeout(() => { const p = $('#p-books'), top = p.getBoundingClientRect().top + 60; let best = ''; p.querySelectorAll('.bk [id]').forEach(h => { if (h.getBoundingClientRect().top <= top) best = h.id; }); if (best !== BOOKUI.at) { BOOKUI.at = best; bookSave(); } }, 300);
}, { passive: true });

/* ================= exploring by the book: searching and listening ================= */
// Secret doors: 1 turn per 10' of wall, 1 in 6 (INT 15+: 1-2; elves +1). Traps: 1 turn per 10' square, 1 in 6,
// thieves use Remove Traps, dwarves 1-2 (stonework); each character searches an area for traps only once.
A.bSearch = d => {
  const t0 = tok(d.id); if (!t0 || !ST.table || modeOver()) return; if (!canCtl(t0)) return toast('That isn\'t your character.');
  const m = ST.table.map, near = (x, y) => Math.max(Math.abs(x - t0.x), Math.abs(y - t0.y)) <= 2;
  clkAdd(10);
  if (d.v === 'doors') {
    const range = BR.secretRange(t0), found = [], rolls = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (R.cellAt(m, x, y) === 'S' && near(x, y)) { const r = R.die(6); rolls.push(r); if (r <= range) found.push([x, y]); }
    if (found.length) { const c = m.cells.split(''); found.forEach(([x, y]) => { c[y * m.w + x] = '+'; }); write('table/main', 'update', { map: { cells: c.join('') } }); staticKey = ''; }
    addLog({ k: 'sys', head: t0.name + ' searches the nearby walls for a turn' + (found.length ? ' and finds ' + (found.length > 1 ? found.length + ' secret doors!' : 'a secret door!') : ', but finds nothing.') });
    if (rolls.length && !found.length) addLog({ k: 'sys', head: '🔒 A secret door was within reach of ' + t0.name + ': rolled ' + rolls.join(', ') + ', needed ' + range + ' or less (only the DM sees this)', dm: true });
  } else {
    const key = Math.round(t0.x / 2) + ',' + Math.round(t0.y / 2), done = (t0.trapSearched || []);
    if (done.includes(key)) return toast(t0.name + ' has already searched here for traps. Someone else can try.');
    const tf = BR.trapFind(t0), traps = props().filter(p => isTrapProp(p) && p.hidden && near(p.x, p.y)), found = [];
    traps.forEach(p => { const ok = tf.best === 'thief' ? R.die(100) <= tf.pct : R.die(6) <= tf.d6; if (ok) found.push(p); });
    found.forEach(p => write('tokens/' + p.id, 'update', { hidden: false }));
    const n = clone(t0); n.trapSearched = done.concat([key]).slice(-60); saveTok(t0, n);
    addLog({ k: 'sys', head: t0.name + ' searches for traps for a turn' + (found.length ? ' and finds ' + found.map(p => p.n || 'a trap').join(', ') + '!' : ', but finds nothing.') });
  }
  render();
};
A.bListen = d => {
  const t0 = tok(d.id); if (!t0) return; const lf = BR.listenFind(t0), ok = lf.pct ? R.die(100) <= lf.pct : R.die(6) <= 1;
  // the GM rolls: the player only learns what they hear, so a silent room gives nothing away
  const near = toks().filter(o => !o.dead && o.side !== 'party' && o.kind !== 'pc' && R.dist(o, t0) <= 60 && (o.hidden || !seenTok(o)));
  addLog({ k: 'sys', head: t0.name + ' listens carefully…' });
  addLog({ k: 'sys', head: '🔒 Listen (' + t0.name + '): ' + (ok ? 'success' : 'fails') + (near.length ? ' · out of sight within 60 ft: ' + near.map(o => o.name).join(', ') : ' · nothing out of sight nearby') + ' (only the DM sees this)', dm: true });
  if (!isDM()) toast('The DM will tell you what you hear.');
};

/* ================= a monster's treasure, by its Treasure Type ================= */
A.tmTreas = d => {
  const t = tok(UI.tmOpen); if (!t || !isDM() || t.mi == null) return;
  const P = BR.parseTT((BD.monsters[t.mi] || {}).tt), kinds = d.v === 'each' ? P.each : P.lair;
  if (!kinds.length && !(d.v === 'lair' && P.extraGp)) return toast(P.note ? 'Special treasure: ' + P.note + ' (see its entry in Books → Monsters).' : 'No treasure of that kind.');
  const lt = { gold: 0, items: [] }, labels = [], curses = [];
  kinds.forEach(k => { const x = rollLoot(k); lt.gold += x.gold; lt.items = lt.items.concat(x.items); labels.push(x.label); curses.push(...x.curses); });
  if (d.v === 'lair' && P.extraGp) { const m = /^(\d*)d(\d+)x(\d+)$/.exec(P.extraGp); if (m) { let n = 0; for (let i = 0; i < (+m[1] || 1); i++) n += R.die(+m[2]); lt.gold += n * +m[3]; labels.push('+' + (n * +m[3]).toLocaleString() + ' gp'); } }
  const [x, y] = freeSpot([t.x, t.y], 1) || [t.x, t.y];
  const def = libDef(d.v === 'each' ? 'treasure' : 'chest');
  const p = makeProp(def, x, y, { n: d.v === 'each' ? 'Treasure pile (' + t.name + ')' : 'Treasure chest (' + t.name + '\'s lair)', loot: lt });
  p.id = R.uid(); putTok(p);
  addLog({ k: 'sys', head: '🔒 ' + t.name + ' · ' + (d.v === 'each' ? 'carried treasure' : 'lair hoard') + ' (' + labels.join(', ') + '): ' + lt.gold.toLocaleString() + ' gp in coins' + (lt.items.length ? '; ' + lt.items.map(i => i.n).join('; ') : '') + (curses.length ? '. Cursed: ' + curses.join('; ') : '') + ' (only the DM sees this)', dm: true });
  toast(d.v === 'each' ? 'Its treasure is in a pile next to it.' : 'The hoard is in a chest next to it.');
  UI.tmOpen = null; render();
};

/* ================= boot ================= */
async function boot() {
  loadLocal();
  render(); requestAnimationFrame(loop);
  const cl = window.claude;
  if (!cl || !cl.use) { finishLocal(); return; }
  let db = null, user = null;
  try { [db, user] = await Promise.all([cl.use('db'), cl.use('user')]); } catch (e) { db = null; }
  if (!db) { finishLocal(); sceneBoot(cl); return; }
  ST.live = true; ST.db = db; ST.user = user;
  try { ST.uid = (user && await user.id()) || 'anon'; } catch (e) { ST.uid = 'anon'; }
  try { ST.owner = user ? !!(await user.isOwner()) : false; } catch (e) { ST.owner = false; }
  UI.dmView = ST.owner;
  try { const w = user && user.can ? await user.can('data.write') : null; if (w === false) ST.readOnly = true; } catch (e) { /* not told */ }
  ST.tokens = {}; ST.log = []; ST.table = ST.table || newTable();
  const timer = setTimeout(() => { ST.stale = true; renderTop(); toast('The table is slow to load. Showing what we have.'); }, 10000);
  const done = () => { clearTimeout(timer); ST.stale = false; };
  db.doc('table/main').onSnapshot(s => { ST.syncSeq = (ST.syncSeq || 0) + 1;
    if (!s.metadata.fromCache) done();
    if (!s.exists) {
      const ov = overlay('table/main', null);
      if (ov) ST.table = ov;
      else if (!s.metadata.fromCache && ST.owner && !ST.creating && !ST.readOnly) { ST.creating = true; write('table/main', 'set', newTable()); }
    } else ST.table = overlay('table/main', clone(s.data()));
    ST.loaded = true; if (!UI.zoomed) UI.cs = 0; render();
  }, err => { done(); toast('Lost the table connection (' + (err && err.code) + ').'); });
  db.collection('tokens').onSnapshot(snap => { ST.syncSeq = (ST.syncSeq || 0) + 1;
    if (!snap.metadata.fromCache) done();
    const next = {};
    snap.docs.forEach(d => { const v = overlay('tokens/' + d.id, Object.assign(clone(d.data()), { id: d.id })); if (v) next[d.id] = Object.assign(v, { id: d.id }); });
    Object.keys(Q).forEach(p => { if (p.startsWith('tokens/')) { const id = p.slice(7); const q = Q[p]; if (q.ov && q.ov.kind === 'set' && !next[id]) next[id] = Object.assign(clone(q.ov.data), { id }); } });
    ST.tokens = next;
    if (UI.sel && !next[UI.sel]) UI.sel = null;
    if (!UI.sel) { const mine = myPCs()[0]; if (mine && !ST.owner) UI.sel = mine.id; }
    render();
  }, () => { done(); });
  db.collection('journal').onSnapshot(snap => { const n = {}; snap.docs.forEach(d => { n[d.id] = Object.assign(clone(d.data()), { id: d.id }); }); ST.jr = n; renderJournal(); }, () => { /* journal optional */ });
  if (ST.owner) db.collection('maps').onSnapshot(snap => { const n = {}; snap.docs.forEach(d => { n[d.id] = Object.assign(clone(d.data()), { id: d.id }); }); ST.maps = n; renderMaps(); }, () => { /* library optional */ });
  db.collection('log').orderBy('t', 'desc').limit(150).onSnapshot(snap => {
    ST.log = snap.docs.map(d => Object.assign(clone(d.data()), { id: d.id })).reverse();
    renderLog(); renderBubbles();
  }, () => { /* log is optional */ });
  if (ST.owner) { setTimeout(pruneLog, 4000); sceneBoot(cl); }
  // catch up if this screen dozed off: phones and background tabs can miss live updates while asleep
  const resync = async quiet => {
    if (ST.resyncing) return; ST.resyncing = true;
    try {
      const seq0 = ST.syncSeq || 0;
      const [ts, tk] = await Promise.all([db.doc('table/main').get(), db.collection('tokens').get()]);
      // anything written or received while we were asking may be newer than this answer: throw it away and look again shortly
      if ((ST.syncSeq || 0) !== seq0 || Object.keys(Q).some(k => Q[k].busy || Q[k].next)) { ST.resyncing = false; setTimeout(() => resync(true), 3000); return; }
      let changed = false;
      if (ts && ts.exists) { const nt = overlay('table/main', clone(ts.data())); if (JSON.stringify(nt) !== JSON.stringify(ST.table)) { ST.table = nt; changed = true; } }
      if (tk && tk.docs) { const next = {}; tk.docs.forEach(d => { const v = overlay('tokens/' + d.id, Object.assign(clone(d.data()), { id: d.id })); if (v) next[d.id] = Object.assign(v, { id: d.id }); });
        Object.keys(Q).forEach(p => { if (p.startsWith('tokens/')) { const id = p.slice(7), q = Q[p]; if (q.ov && q.ov.kind === 'set' && !next[id]) next[id] = Object.assign(clone(q.ov.data), { id }); } });
        if (JSON.stringify(next) !== JSON.stringify(ST.tokens)) { ST.tokens = next; changed = true; } }
      ST.lastSync = Date.now();
      if (changed) { render(); if (!quiet) toast('Caught up with the table.'); }
    } catch (e) { /* try again next time */ }
    ST.resyncing = false;
  };
  ST.resync = resync;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resync(); });
  window.addEventListener('focus', () => { if (Date.now() - (ST.lastSync || 0) > 3000) resync(); });
  window.addEventListener('online', () => resync());
  setInterval(() => { if (document.visibilityState === 'visible') resync(true); }, 15000);
  render();
}
function finishLocal() {
  ST.live = false; ST.owner = true; UI.dmView = true; ST.uid = 'local'; mapsLocalLoad(); jrLocalLoad();
  if (!toks().length && !ST.log.length) addLog({ k: 'sys', head: 'Welcome to Trails & Tales. Create a character, add some goblins from the DM tab, and roll initiative.' });
  render(); renderLog();
}
boot();
// the play area fills exactly the space under the header, even when the header wraps onto two lines
// on phones the quick bar sits just above the clock and chat buttons so it never covers them
setInterval(() => { const st = document.querySelector('.stage'), qb = document.getElementById('quickBar'); if (!st || !qb || qb.hidden || innerWidth > 640) return;
  const host = qb.parentElement, sb = host.getBoundingClientRect(); let top = sb.bottom - 8;
  ['.clockchip', '.chattab', '.zoom'].forEach(sel => { const e = st.querySelector(sel); if (!e || e.hidden || !e.offsetParent) return; const b = e.getBoundingClientRect(); if (b.height && b.top < top) top = b.top; });
  const v = Math.max(8, Math.round(sb.bottom - top + 6)) + 'px'; if (host.style.getPropertyValue('--qbb') !== v) host.style.setProperty('--qbb', v); }, 400);
(() => { const hd = document.querySelector('header'); if (!hd) return; const set = () => { const v = (document.body.classList.contains('menu-open') || getComputedStyle(hd).position === 'fixed' ? 0 : hd.offsetHeight) + 'px'; if (document.documentElement.style.getPropertyValue('--hdh') !== v) document.documentElement.style.setProperty('--hdh', v); }; set(); if (window.ResizeObserver) new ResizeObserver(set).observe(hd); else window.addEventListener('resize', set); })();
// the pop-out panels start just below the instruction line, so they never cover it
(() => { const h = document.getElementById('hint'), st = document.querySelector('.stage'); if (!h || !st) return; const set = () => { const v = h.offsetHeight + 'px'; if (st.style.getPropertyValue('--hinth') !== v) st.style.setProperty('--hinth', v); }; set(); if (window.ResizeObserver) new ResizeObserver(set).observe(h); else setInterval(set, 1000); })();
window.TTG = { FP, fpFrame, MI, SND, buildAmb, WXL: typeof WXL !== "undefined" ? WXL : null, WENC: typeof WENC !== "undefined" ? WENC : null, bkData, clkAdd, RC, drawMap: draw, drawStatic, moveTok, sfx, SND, addLog, partySees, logShown, econ, menuAt, planOf, planClear, sharedRoute, ST, UI, A, R, S, render, SC, fmReady, fmSplit, fmRegion, manAt, detectGrid, detectWalls, greyOf, imLoadFile, mapImg, MI, doAttack, beginAct, resolveAct, onCell, startCombat, nextTurn, travelTo, makeCamp, visible, shapes, shapeCells, manStr };
}
