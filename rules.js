/* Rules engine for TrailsNTales: SRD 5.2 combat maths. Pure functions; no DOM. */
(function (root) {
  const S = root.SRD;
  const R = {};
  R.rng = Math.random;
  const clone = o => JSON.parse(JSON.stringify(o));
  R.clone = clone;
  R.mod = s => Math.floor((s - 10) / 2);
  R.pb = l => Math.ceil(l / 4) + 1;
  R.sgn = n => (n >= 0 ? '+' : '') + n;
  R.die = n => 1 + Math.floor(R.rng() * n);
  R.uid = () => Date.now().toString(36) + Math.floor(R.rng() * 1e9).toString(36);

  /* ---------- dice ---------- */
  // "2d6+3", "1d4+1d6-1", "1"
  R.parse = expr => {
    const terms = [];
    String(expr).replace(/\s+/g, '').replace(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/gi, (m, s1, n, f, s2, c) => {
      if (f) terms.push({ n: (n ? +n : 1) * (s1 === '-' ? -1 : 1), f: +f });
      else terms.push({ c: +c * (s2 === '-' ? -1 : 1) });
      return '';
    });
    return terms;
  };
  R.validDice = expr => /^\s*[+-]?(\d*d\d+|\d+)(\s*[+-]\s*(\d*d\d+|\d+))*\s*$/i.test(String(expr));
  // opts: crit (double dice), min (GWF floor), twice (roll all dice twice, keep higher set)
  R.roll = (expr, opts) => {
    opts = opts || {};
    const once = () => {
      let total = 0; const shown = [];
      R.parse(expr).forEach(t => {
        if (t.c !== undefined) { total += t.c; return; }
        const count = Math.abs(t.n) * (opts.crit ? 2 : 1), sign = t.n < 0 ? -1 : 1;
        for (let i = 0; i < count; i++) {
          let r = R.die(t.f);
          if (opts.min && r < opts.min) r = opts.min;
          total += sign * r; shown.push(r);
        }
      });
      return { total, shown };
    };
    let a = once();
    if (opts.twice) { const b = once(); if (b.total > a.total) a = b; }
    return { total: Math.max(0, a.total), raw: a.total, rolls: a.shown, expr };
  };
  R.critExpr = (expr) => expr; // crit handled by opts.crit
  R.d20 = o => {
    o = o || {};
    const one = () => { let r = R.die(20); if (o.luck && r === 1) r = R.die(20); return r; };
    const a = one();
    if (o.adv && !o.dis) { const b = one(); return { n: Math.max(a, b), rolls: [a, b], mode: 'adv' }; }
    if (o.dis && !o.adv) { const b = one(); return { n: Math.min(a, b), rolls: [a, b], mode: 'dis' }; }
    return { n: a, rolls: [a], mode: 'flat' };
  };
  R.d20Text = d => d.mode === 'flat' ? 'd20 ' + d.n : (d.mode === 'adv' ? 'adv ' : 'dis ') + d.rolls.join('/');

  /* ---------- conditions ---------- */
  R.has = (t, n) => (t.conds || []).some(c => c.n === n);
  R.cond = (t, n) => (t.conds || []).find(c => c.n === n);
  R.addC = (t, c) => { if (typeof c === 'string') c = { n: c }; t.conds = (t.conds || []).filter(x => !(x.n === c.n && (x.src || '') === (c.src || ''))); t.conds.push(c); };
  R.remC = (t, n, src) => { t.conds = (t.conds || []).filter(c => !(c.n === n && (src === undefined || c.src === src))); };
  R.exh = t => Math.max(0, Math.min(6, t.exh | 0));
  R.exhTxt = t => R.exh(t) ? ' −' + 2 * R.exh(t) + ' exhaustion' : '';
  R.down = t => t.sys === 'cairn' ? (t.dead || (t.conds || []).some(c => c.n === 'Critical Damage')) : (t.dead || t.hp <= 0);
  R.incap = t => R.down(t) || ['Incapacitated', 'Paralyzed', 'Stunned', 'Unconscious'].some(n => R.has(t, n));

  R.dexMod = t => R.mod(t.abil.dex);
  R.acNow = t => {
    let ac = t.ac;
    if (R.has(t, 'Mage Armor') && (t.armorK || 'none') === 'none' && t.kind === 'pc') ac = Math.max(ac, 13 + R.dexMod(t) + (t.shield ? 2 : 0));
    if (R.has(t, 'Shield of Faith')) ac += 2;
    if (R.has(t, 'Shielded')) ac += 5;
    if (R.has(t, 'Hasted')) ac += 2;
    return ac;
  };
  R.maxHpNow = t => t.maxHp + (R.has(t, 'Aided') ? 5 : 0);
  R.speedNow = t => {
    if (['Grappled', 'Restrained', 'Paralyzed', 'Stunned', 'Unconscious', 'Asleep', 'Petrified', 'Held'].some(n => R.has(t, n)) || R.down(t)) return 0;
    if (t.sys === 'bf' && R.has(t, 'Entangled')) return 0;
    let s = t.speed;
    if ((t.alt | 0) > 0 && +t.fly > 0) s = +t.fly; // airborne fliers use their fly rate
    if (t.sys === 'bf') { if (R.has(t, 'Slowed')) s = Math.floor(s / 2); if (R.has(t, 'Webbed')) s = Math.floor(s / 2); if (R.has(t, 'Waddling')) s = Math.floor(s / 2); }
    else if (R.has(t, 'Slowed')) s = Math.max(0, s - 10);
    if (t.sys !== 'bf' && R.has(t, 'Waddling')) s = Math.floor(s / 2);
    s = Math.max(0, s - 5 * R.exh(t));
    if (R.has(t, 'Hasted')) s *= 2;
    return s;
  };

  /* ---------- geometry ---------- */
  R.cells = t => { const out = []; for (let i = 0; i < (t.sz || 1); i++) for (let j = 0; j < (t.sz || 1); j++) out.push([t.x + i, t.y + j]); return out; };
  R.gap = (a, b) => {
    const ax2 = a.x + (a.sz || 1) - 1, ay2 = a.y + (a.sz || 1) - 1, bx2 = b.x + (b.sz || 1) - 1, by2 = b.y + (b.sz || 1) - 1;
    const dx = Math.max(0, b.x - ax2, a.x - bx2), dy = Math.max(0, b.y - ay2, a.y - by2);
    return Math.max(dx, dy);
  };
  // distance counts height too: a creature flying 10' up is out of reach of a sword on the ground
  R.dist = (a, b) => { const h = R.gap(a, b) * 5, v = Math.abs(((a && a.alt) | 0) - ((b && b.alt) | 0)); return v ? Math.round(Math.hypot(h, v) / 5) * 5 : h; };
  R.hostile = (a, b) => a.side !== b.side && a.side !== 'neutral' && b.side !== 'neutral';
  R.ally = (a, b) => a.side === b.side && a.id !== b.id;
  R.cellAt = (map, x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h) ? '#' : map.cells[y * map.w + x];
  R.blocked = (map, x, y) => { const c = R.cellAt(map, x, y); return c === '#' || c === '+' || c === 'S' || !!(R.propBlk && R.propBlk.has(x + ',' + y)); };
  R.opaque = (map, x, y) => { const c = R.cellAt(map, x, y); return c === '#' || c === '+' || c === 'S'; };
  // Thin walls and doors (from Universal VTT maps): map.segs = [[x1, y1, x2, y2, kind, n]] in squares,
  // kind 'w' wall, 'o' object that blocks sight, 'd' door number n (open when map.dopen[n]).
  const SEGC = { segs: null, n: 0, b: null, w: 0 };
  const segBuckets = map => {
    if (SEGC.segs === map.segs && SEGC.w === map.w) return SEGC.b;
    const b = {}; (map.segs || []).forEach((g, i) => {
      const x0 = Math.floor(Math.min(g[0], g[2])) - 1, x1 = Math.floor(Math.max(g[0], g[2])) + 1, y0 = Math.floor(Math.min(g[1], g[3])) - 1, y1 = Math.floor(Math.max(g[1], g[3])) + 1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = x + ',' + y; (b[k] = b[k] || []).push(i); }
    });
    Object.assign(SEGC, { segs: map.segs, w: map.w, b }); return b;
  };
  const cross = (ax, ay, bx, by, cx, cy, dx, dy) => {
    const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
    const d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by), d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy);
    const e = 1e-9; return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e) || Math.abs(d1) <= e || Math.abs(d2) <= e) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e) || Math.abs(d3) <= e || Math.abs(d4) <= e) && !(Math.abs(d1) <= e && Math.abs(d2) <= e);
  };
  // does a thin wall or closed door stand between two points (in squares)?
  R.segHit = (map, ax, ay, bx, by) => {
    if (!map || !map.segs || !map.segs.length) return false;
    const b = segBuckets(map), seen = new Set(), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
    for (let i = 0; i <= n; i++) {
      const k = Math.floor(ax + (bx - ax) * i / n) + ',' + Math.floor(ay + (by - ay) * i / n);
      (b[k] || []).forEach(j => {
        if (seen.has(j)) return; seen.add(j); const g = map.segs[j];
        if (g[4] === 'd' && map.dopen && map.dopen[g[5]]) return;
        if (cross(ax, ay, bx, by, g[0], g[1], g[2], g[3])) seen.add('hit');
      });
      if (seen.has('hit')) return true;
    }
    return false;
  };
  R.rough = (map, x, y) => { const c = R.cellAt(map, x, y); return c === ':' || c === '~' || c === 'm' || c === '=' || !!(R.roughHook && R.roughHook(map, x, y)); };

  R.occ = (all, ignoreId) => {
    const m = {};
    all.forEach(o => { if (o.id === ignoreId || o.dead || (ignoreId && (o.ride === ignoreId || o.rider === ignoreId))) return; R.cells(o).forEach(([x, y]) => { m[x + ',' + y] = o; }); });
    return m;
  };
  // Movement cost map from token t (ft), honoring walls, difficult terrain, hostile spaces
  // Can t stand at x,y? 'full' = room to spare; 'squeeze' = only a space one size smaller is clear
  // (walls may press in, but other creatures still block); false = no.
  R.fitAt = (map, occ, t, x, y, end) => {
    const sz = t.sz || 1;
    const cellOk = (a, b, wallOk) => {
      if (a < 0 || b < 0 || a >= map.w || b >= map.h) return false;
      if (!wallOk && R.blocked(map, a, b)) return false;
      const o = occ[a + ',' + b];
      if (o && (end || R.hostile(t, o)) && !(R.down(o) && !end)) return false;
      return true;
    };
    let full = true;
    for (let i = 0; i < sz; i++) for (let j = 0; j < sz; j++) { if (!cellOk(x + i, y + j, true)) return false; if (R.blocked(map, x + i, y + j)) full = false; }
    if (full) return 'full';
    if (sz < 2) return false;
    for (let oi = 0; oi <= 1; oi++) for (let oj = 0; oj <= 1; oj++) {
      let ok = true;
      for (let i = 0; i < sz - 1 && ok; i++) for (let j = 0; j < sz - 1 && ok; j++) if (R.blocked(map, x + oi + i, y + oj + j)) ok = false;
      if (ok) return 'squeeze';
    }
    return false;
  };
  // Squares a creature can reach with its movement. Diagonals alternate 5 ft and 10 ft (the usual grid rule,
  // so a diagonal dash isn't free), and nobody slips diagonally between two wall corners.
  R.reach = (map, all, t, budget) => {
    const occ = R.occ(all, t.id), sz = t.sz || 1, res = {};
    const fits = (x, y, end) => R.fitAt(map, occ, t, x, y, end);
    const cost = (x, y) => { for (let i = 0; i < sz; i++) for (let j = 0; j < sz; j++) if (R.rough(map, x + i, y + j)) return 10; return 5; };
    const wall = (x, y) => { const c = R.cellAt(map, x, y); return c === '#' || c === 'S' || c === '+'; };
    const best = {}, cell = {}; const q = [[t.x, t.y, 0, 0]]; best[t.x + ',' + t.y + ',0'] = 0; cell[t.x + ',' + t.y] = 0;
    while (q.length) {
      q.sort((a, b) => a[2] - b[2]);
      const [x, y, c, par] = q.shift();
      if (c > best[x + ',' + y + ',' + par]) continue;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy, diag = dx && dy;
        if (diag) { const ex = dx > 0 ? x + sz : x - 1, ey = dy > 0 ? y + sz : y - 1; let cut = false; for (let k2 = 0; k2 < sz && !cut; k2++) if (wall(ex, y + k2) || wall(x + k2, ey)) cut = true; if (cut) continue; }
        const f = fits(nx, ny, false);
        if (!f) continue;
        if (map.segs && R.segHit(map, x + sz / 2, y + sz / 2, nx + sz / 2, ny + sz / 2)) continue;
        if (R.elevBlock && map.elev && R.elevBlock(map, t, x, y, nx, ny)) continue;
        const step = diag ? (par ? 10 : 5) : 5, base = cost(nx, ny), npar = diag ? 1 - par : par;
        const nc = c + (base === 10 ? (diag && par ? 15 : 10) : step) * (f === 'squeeze' ? 2 : 1), k = nx + ',' + ny + ',' + npar;
        if (nc > budget) continue;
        if (best[k] === undefined || nc < best[k]) { best[k] = nc; q.push([nx, ny, nc, npar]); const ck = nx + ',' + ny; if (cell[ck] === undefined || nc < cell[ck]) cell[ck] = nc; }
      }
    }
    Object.keys(cell).forEach(k => { const [x, y] = k.split(',').map(Number); if ((x !== t.x || y !== t.y) && fits(x, y, true)) res[k] = cell[k]; });
    return res;
  };

  R.center = t => [(t.x + (t.sz || 1) / 2) * 5, (t.y + (t.sz || 1) / 2) * 5];
  // Area of effect -> set of "x,y". px,py = target cell. Units ft.
  R.aoe = (map, aoe, caster, px, py) => {
    const out = new Set(), z = aoe.z, [cx, cy] = R.center(caster);
    const tx = (px + 0.5) * 5, ty = (py + 0.5) * 5;
    let dx = tx - cx, dy = ty - cy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const r = (caster.sz || 1) * 2.5;
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const mx = (x + 0.5) * 5, my = (y + 0.5) * 5; let hit = false;
      if (aoe.s === 'sphere') hit = Math.hypot(mx - tx, my - ty) <= z + 0.01;
      else if (aoe.s === 'aura') hit = Math.hypot(mx - cx, my - cy) <= z + r + 0.01;
      else if (aoe.s === 'cube') {
        let ox = tx, oy = ty;
        if (aoe.self) { ox = cx + dx * (r + z / 2); oy = cy + dy * (r + z / 2); }
        hit = Math.abs(mx - ox) <= z / 2 + 0.01 && Math.abs(my - oy) <= z / 2 + 0.01;
      } else if (aoe.s === 'cone') {
        const vx = mx - cx, vy = my - cy, d = Math.hypot(vx, vy);
        hit = d > r - 0.01 && d <= z + r + 2.5 && (vx * dx + vy * dy) / (d || 1) >= Math.cos(Math.atan(0.5)) - 0.02;
      } else if (aoe.s === 'line') {
        const vx = mx - cx, vy = my - cy, along = vx * dx + vy * dy, perp = Math.abs(vx * dy - vy * dx);
        hit = along > r - 0.01 && along <= z + r && perp <= 3.6;
      }
      if (hit && !R.blocked(map, x, y)) out.add(x + ',' + y);
    }
    if (aoe.s !== 'sphere') R.cells(caster).forEach(([x, y]) => out.delete(x + ',' + y));
    return out;
  };
  R.inCells = (all, set) => all.filter(o => !o.dead && R.cells(o).some(([x, y]) => set.has(x + ',' + y)));

  /* ---------- saves & checks ---------- */
  R.saveBonus = (t, ab) => {
    if (t.saveOv && t.saveOv[ab] !== undefined) return t.saveOv[ab];
    return R.mod(t.abil[ab]) + ((t.saves || []).includes(ab) ? t.pb : 0);
  };
  R.skillBonus = (t, sk) => {
    const p = (t.skills || {})[sk] || 0;
    return R.mod(t.abil[S.SKILLS[sk]]) + p * (t.pb || 2);
  };
  R.save = (t, ab, dc, o) => {
    o = o || {};
    if (['str', 'dex'].includes(ab) && ['Paralyzed', 'Stunned', 'Unconscious'].some(n => R.has(t, n)))
      return { ok: false, total: 0, text: 'auto-fail (' + ab.toUpperCase() + ')' };
    const adv = !!o.adv || (ab === 'dex' && R.has(t, 'Dodging')) || (t.species === 'gnome' && ['int', 'wis', 'cha'].includes(ab)) || (ab === 'str' && R.has(t, 'Raging'));
    const dis = !!o.dis || (ab === 'dex' && (R.has(t, 'Restrained') || R.has(t, 'Squeezing')));
    const d = R.d20({ adv, dis, luck: t.species === 'halfling' });
    let total = d.n + R.saveBonus(t, ab) - 2 * R.exh(t), extra = R.exhTxt(t);
    if (R.has(t, 'Blessed')) { const b = R.die(4); total += b; extra += ' +bless ' + b; }
    let ok = total >= dc;
    if (!ok && R.has(t, 'Inspired')) { const c = R.cond(t, 'Inspired'); const b = R.die(c.d || 6); total += b; extra += ' +insp ' + b; R.remC(t, 'Inspired'); ok = total >= dc; }
    return { ok, total, text: ab.toUpperCase() + ' save ' + total + ' (' + R.d20Text(d) + ' ' + R.sgn(R.saveBonus(t, ab)) + extra + ') vs DC ' + dc + (ok ? ' ✓' : ' ✗') };
  };
  R.check = (t, what, o) => {
    o = o || {};
    const isSkill = !!S.SKILLS[what];
    const ab = isSkill ? S.SKILLS[what] : what;
    const bonus = isSkill ? R.skillBonus(t, what) : R.mod(t.abil[ab]);
    const dis = !!o.dis || R.has(t, 'Poisoned') || R.has(t, 'Frightened');
    const adv = !!o.adv || (ab === 'str' && R.has(t, 'Raging'));
    const d = R.d20({ adv, dis, luck: t.species === 'halfling' });
    const total = d.n + bonus - 2 * R.exh(t);
    return { total, nat: d.n, text: (isSkill ? what : S.AB_NAME[ab]) + ' ' + total + ' (' + R.d20Text(d) + ' ' + R.sgn(bonus) + R.exhTxt(t) + ')' };
  };
  R.initBonus = t => R.dexMod(t) + ((t.feats || []).includes('alert') ? t.pb : 0);
  R.rollInit = t => { const d = R.d20({ luck: t.species === 'halfling' }); return d.n + R.initBonus(t) + (R.dexMod(t) + 10) / 1000; };

  /* ---------- advantage ---------- */
  R.advFor = (att, atk, tgt, all) => {
    const adv = [], dis = [];
    const d = R.dist(att, tgt), ranged = !!atk.ranged;
    ['Blinded', 'Poisoned', 'Frightened', 'Restrained', 'Prone'].forEach(n => { if (R.has(att, n)) dis.push(n.toLowerCase()); });
    if (R.has(att, 'Mocked')) dis.push('mocked');
    if (R.has(att, 'Squeezing')) dis.push('squeezing');
    if (R.has(tgt, 'Squeezing')) adv.push('target squeezing');
    if (R.has(att, 'Invisible') || R.has(att, 'Hidden')) adv.push('unseen');
    if (R.has(att, 'Reckless') && atk.abil === 'str' && !ranged) adv.push('reckless');
    if (R.has(att, 'Innate Sorcery') && atk.isSpell) adv.push('innate sorcery');
    ['Blinded', 'Paralyzed', 'Restrained', 'Stunned', 'Unconscious', 'Faerie Fire', 'Guided', 'Reckless'].forEach(n => { if (R.has(tgt, n)) adv.push('target ' + n.toLowerCase()); });
    if (R.has(tgt, 'Dodging') && !R.incap(tgt)) dis.push('dodging');
    if (R.has(tgt, 'Invisible')) dis.push('target invisible');
    if (R.has(tgt, 'Prone') && !R.has(tgt, 'Unconscious')) { if (d <= 5) adv.push('target prone'); else dis.push('target prone'); }
    if (att.pack && all.some(o => R.ally(att, o) && !R.incap(o) && R.dist(o, tgt) <= 5)) adv.push('pack tactics');
    if (ranged) {
      if (all.some(o => R.hostile(att, o) && !R.incap(o) && R.dist(o, att) <= 5)) dis.push('enemy adjacent');
      if (atk.long && d > atk.range) dis.push('long range');
    }
    const autoCrit = d <= 5 && (R.has(tgt, 'Paralyzed') || R.has(tgt, 'Unconscious'));
    return { adv, dis, autoCrit };
  };
  R.inRange = (atk, d) => d <= (atk.long || atk.range || 5);

  /* ---------- damage & healing ---------- */
  const PHYS = ['bludgeoning', 'piercing', 'slashing'];
  R.adjust = (t, amt, type) => {
    const imm = t.imm || [], res = (t.resist || []).slice(), vul = t.vul || [];
    if (R.has(t, 'Raging')) res.push(...PHYS);
    if (imm.includes(type)) return { amt: 0, note: 'immune' };
    let a = amt, note = '';
    if (res.includes(type)) { a = Math.floor(a / 2); note = 'resisted'; }
    if (vul.includes(type)) { a *= 2; note = note ? '' : 'vulnerable'; }
    return { amt: a, note };
  };
  // parts: [{amt,type}] ; mutates t ; returns {taken, lines, concLost}
  R.damage = (t, parts, o) => {
    o = o || {};
    const lines = []; let taken = 0;
    parts.forEach(p => { const r = R.adjust(t, p.amt, p.type); taken += r.amt; if (r.note) lines.push(p.type + ' ' + r.note); });
    t.lastDmg = taken;
    if (taken <= 0 || t.dead) return { taken, lines, concLost: null };
    let concLost = null;
    if (t.hp <= 0 && t.kind === 'pc') {
      t.ds = t.ds || { s: 0, f: 0 };
      if (taken >= R.maxHpNow(t)) { t.dead = true; lines.push('massive damage: dies'); }
      else { t.ds.f += o.crit ? 2 : 1; R.remC(t, 'Stable'); lines.push('death save failure' + (o.crit ? 's ×2' : '')); if (t.ds.f >= 3) { t.dead = true; lines.push('dies'); } }
      return { taken, lines, concLost };
    }
    let rest = taken;
    if (t.tmp > 0) { const a = Math.min(t.tmp, rest); t.tmp -= a; rest -= a; }
    t.hp -= rest;
    if (t.hp <= 0) {
      const over = -t.hp;
      if (t.kind === 'pc') {
        if (over >= R.maxHpNow(t)) { t.hp = 0; t.dead = true; lines.push('massive damage: dies'); }
        else if (t.species === 'orc' && t.flags && t.flags.relentless) { t.hp = 1; t.flags.relentless = false; lines.push('Relentless Endurance: drops to 1 HP instead'); }
        else { t.hp = 0; R.addC(t, 'Unconscious'); R.addC(t, 'Prone'); t.ds = { s: 0, f: 0 }; lines.push('falls unconscious'); }
      } else if (t.fort && !parts.some(p => p.type === 'radiant') && !o.crit) {
        const sv = R.save(t, 'con', 5 + taken);
        if (sv.ok) { t.hp = 1; lines.push('Undead Fortitude: ' + sv.text + ', stays at 1 HP'); }
        else { t.hp = 0; t.dead = true; lines.push('Undead Fortitude failed (' + sv.text + '). Destroyed'); }
      } else { t.hp = 0; t.dead = true; lines.push('drops'); }
    }
    if (t.conc && (t.hp <= 0 || t.dead || R.incap(t))) { concLost = t.conc.k; t.conc = null; lines.push('concentration broken'); }
    else if (t.conc) {
      const sv = R.save(t, 'con', Math.min(30, Math.max(10, Math.floor(taken / 2))));
      if (!sv.ok) { concLost = t.conc.k; t.conc = null; lines.push('concentration lost (' + sv.text + ')'); }
      else lines.push('keeps concentration (' + sv.text + ')');
    }
    return { taken, lines, concLost };
  };
  R.heal = (t, amt) => {
    if (t.dead) return 0;
    const before = t.hp;
    if (t.hp <= 0) { R.remC(t, 'Unconscious'); R.remC(t, 'Stable'); t.ds = { s: 0, f: 0 }; t.hp = 0; }
    t.hp = Math.min(R.maxHpNow(t), t.hp + amt);
    return t.hp - before;
  };
  R.deathSave = t => {
    t.ds = t.ds || { s: 0, f: 0 };
    const d = R.d20({ luck: t.species === 'halfling' }); let txt = 'Death save: d20 ' + d.n;
    if (d.n === 20) { R.heal(t, 1); txt += ', natural 20, regains 1 HP!'; }
    else if (d.n === 1) { t.ds.f += 2; txt += ', two failures'; }
    else if (d.n >= 10) { t.ds.s += 1; txt += ', success'; }
    else { t.ds.f += 1; txt += ', failure'; }
    if (t.ds.f >= 3) { t.dead = true; txt += '. Dies.'; }
    else if (t.ds.s >= 3) { R.addC(t, 'Stable'); t.ds = { s: 0, f: 0 }; txt += '. Stable.'; }
    else txt += ' (' + t.ds.s + '✓ ' + t.ds.f + '✗)';
    return txt;
  };
  // Remove conditions created by caster's concentration spell, across all tokens. Returns changed tokens.
  R.cleanConc = (all, casterId, spellKey) => {
    const out = [];
    all.forEach(o => {
      const before = (o.conds || []).length;
      const conds = (o.conds || []).filter(c => !(c.src === casterId && c.sp === spellKey));
      if (conds.length !== before) { const n = clone(o); n.conds = conds; out.push(n); }
    });
    return out;
  };

  /* ---------- turn bookkeeping ---------- */
  R.freshTs = () => ({ mv: 0, act: 1, bon: 1, rea: 1, atk: 0, bat: 0, sa: 0, sav: 0, dash: 0, tp: 0 });
  R.startTurn = t => {
    t.ts = R.freshTs();
    ['Dodging', 'Reckless', 'Shielded'].forEach(n => R.remC(t, n));
  };
  R.endTurn = t => { ['Slowed', 'Mocked'].forEach(n => R.remC(t, n)); };
  R.attacksPer = t => { if (t.kind !== 'pc') return t.multi || 1; const c = S.CLASSES[t.cls] || {}; if (!c.extra || t.lvl < c.extra) return 1; if (t.cls === 'fighter') return t.lvl >= 20 ? 4 : t.lvl >= 11 ? 3 : 2; return 2; };

  /* ---------- attacks ---------- */
  R.rageDmg = t => (t.lvl >= 16 ? 4 : t.lvl >= 9 ? 3 : 2);
  R.sneakDice = t => Math.ceil(t.lvl / 2) + 'd6';
  // o: {mode:'adv'|'dis'|null, riders:[{n,dice,type,cond}], all}
  R.attack = (att, atk, tgt, o) => {
    o = o || {}; const all = o.all || [];
    att = clone(att); tgt = clone(tgt);
    const a = R.advFor(att, atk, tgt, all);
    if (o.mode === 'adv') a.adv.push('chosen'); if (o.mode === 'dis') a.dis.push('chosen');
    const d = R.d20({ adv: a.adv.length > 0, dis: a.dis.length > 0, luck: att.species === 'halfling' });
    let bonus = atk.bonus - 2 * R.exh(att), extra = R.exhTxt(att);
    if (R.has(att, 'Blessed')) { const b = R.die(4); bonus += b; extra += ' +bless ' + b; }
    let total = d.n + bonus;
    const ac = R.acNow(tgt);
    let crit = d.n === 20, hit = d.n !== 1 && (crit || total >= ac);
    if (!hit && d.n !== 1 && R.has(att, 'Inspired')) {
      const c = R.cond(att, 'Inspired'), b = R.die(c.d || 6); total += b; extra += ' +insp ' + b; R.remC(att, 'Inspired'); hit = total >= ac;
    }
    if (hit && a.autoCrit) crit = true;
    const modeTxt = (a.adv.length && !a.dis.length) ? ' [adv: ' + a.adv.join(', ') + ']' : (a.dis.length && !a.adv.length) ? ' [dis: ' + a.dis.join(', ') + ']' : (a.adv.length && a.dis.length ? ' [adv & dis cancel]' : '');
    const lines = [];
    let head = att.name + ' → ' + tgt.name + ' · ' + atk.n + ': ' + total + ' (' + R.d20Text(d) + ' ' + R.sgn(atk.bonus) + extra + ') vs AC ' + ac + ' · ' + (crit ? 'CRITICAL HIT' : hit ? 'HIT' : 'MISS') + modeTxt;
    // consumed one-shot conditions
    R.remC(att, 'Mocked'); R.remC(att, 'Hidden'); R.remC(tgt, 'Guided');
    const invis = R.cond(att, 'Invisible'); if (invis && invis.sp === 'invisibility') R.remC(att, 'Invisible');
    const used = { sneak: false, savage: false, riders: [] };
    let concLost = null, taken = 0;
    if (hit) {
      const parts = [];
      const first = R.roll(atk.dice, { crit, min: atk.gwf ? 3 : 0, twice: o.savage });
      if (o.savage) used.savage = true;
      let base = first.total + (atk.mod || 0);
      const det = [atk.dice + (atk.mod ? R.sgn(atk.mod) : '') + ' [' + first.rolls.join(',') + ']'];
      if (R.has(att, 'Raging') && atk.abil === 'str' && !atk.isSpell) { base += R.rageDmg(att); det.push('rage +' + R.rageDmg(att)); }
      parts.push({ amt: Math.max(atk.dice === '1' && !atk.mod ? 1 : 0, base), type: o.type || atk.type });
      (atk.extra || []).forEach(([dice, type]) => { const r = R.roll(dice, { crit }); parts.push({ amt: r.total, type }); det.push(dice + ' ' + type + ' [' + r.rolls.join(',') + ']'); });
      // sneak attack
      if (att.cls === 'rogue' && o.sneakAvail && (atk.finesse || atk.ranged) && !atk.isSpell) {
        const netAdv = a.adv.length > 0 && a.dis.length === 0;
        const flank = a.dis.length === 0 && all.some(x => R.ally(att, x) && !R.incap(x) && R.dist(x, tgt) <= 5);
        if (netAdv || flank) { const r = R.roll(R.sneakDice(att), { crit }); parts.push({ amt: r.total, type: atk.type }); det.push('sneak ' + R.sneakDice(att) + ' [' + r.rolls.join(',') + ']'); used.sneak = true; }
      }
      // marks (Hunter's Mark, Hex)
      (tgt.conds || []).filter(c => c.n === 'Marked' && c.src === att.id).forEach(c => { const r = R.roll(c.dice, { crit }); parts.push({ amt: r.total, type: c.type }); det.push(c.lbl + ' ' + c.dice + ' [' + r.rolls.join(',') + ']'); });
      (o.riders || []).forEach(rd => {
        if (rd.dice) { const r = R.roll(rd.dice, { crit }); parts.push({ amt: r.total, type: rd.type }); det.push(rd.n + ' ' + rd.dice + ' [' + r.rolls.join(',') + ']'); }
        if (rd.cond) R.addC(tgt, rd.cond);
        used.riders.push(rd.k);
      });
      const dm = R.damage(tgt, parts, { crit });
      taken = dm.taken; concLost = dm.concLost;
      const byType = {}; parts.forEach(p => { byType[p.type] = (byType[p.type] || 0) + p.amt; });
      lines.push(dm.taken + ' damage (' + Object.keys(byType).map(k => byType[k] + ' ' + k).join(', ') + ') · ' + det.join(' + '));
      dm.lines.forEach(l => lines.push(tgt.name + ': ' + l));
      if (atk.onHit && !tgt.dead && tgt.hp > 0) {
        const oh = atk.onHit;
        if (oh.save) { const sv = R.save(tgt, oh.save, oh.dc); lines.push(tgt.name + ' ' + sv.text + (sv.ok ? '' : ' · ' + oh.cond)); if (!sv.ok) R.addC(tgt, { n: oh.cond, src: att.id }); }
        else { R.addC(tgt, { n: oh.cond, src: att.id }); lines.push(tgt.name + ' is ' + oh.cond); }
      }
      if (atk.onHitCond && !tgt.dead) { R.addC(tgt, { n: atk.onHitCond, src: att.id }); lines.push(tgt.name + ': ' + atk.onHitCond); }
    }
    return { att, tgt, hit, crit, head, lines, used, concLost, taken };
  };

  /* ---------- building characters ---------- */
  R.slotsFor = (cls, lvl) => {
    const c = S.CLASSES[cls]; if (!c || !c.caster) return null;
    if (c.caster === 'pact') { const [n, l] = S.PACT[lvl - 1]; return { P: [n, 0], plv: l }; }
    const row = (c.caster === 'full' ? S.FULL : S.HALF)[lvl - 1]; const o = {};
    row.forEach((n, i) => { o[i + 1] = [n, 0]; }); return o;
  };
  R.maxSpellLvl = (cls, lvl) => {
    const s = R.slotsFor(cls, lvl); if (!s) return 0;
    if (s.P) return s.plv; return Math.max(...Object.keys(s).map(Number));
  };
  R.profWeapon = (cls, w) => {
    const k = S.CLASSES[cls].weap;
    if (w.cat === 'simple' || k === 'martial') return true;
    if (k === 'monk') return w.props.includes('light');
    if (k === 'rogue') return w.props.includes('finesse') || w.props.includes('light');
    return false;
  };
  R.martialDie = lvl => (lvl >= 17 ? 12 : lvl >= 11 ? 10 : lvl >= 5 ? 8 : 6);
  R.buildAttacks = (t, spec) => {
    const out = [], pb = t.pb, mods = {}; S.AB.forEach(a => { mods[a] = R.mod(t.abil[a]); });
    const style = spec.style, monk = spec.cls === 'monk' && (spec.armor || 'none') === 'none' && !spec.shield;
    (spec.weapons || []).forEach(k => {
      const w = S.WEAPONS[k]; if (!w) return;
      const prof = R.profWeapon(spec.cls, w);
      const monkW = monk && (w.cat === 'simple' || w.props.includes('light')) && w.rng === 'melee';
      let ab = w.rng === 'ranged' ? 'dex' : 'str';
      if (w.props.includes('finesse') || monkW) ab = mods.dex > mods.str ? 'dex' : 'str';
      let dice = w.dice;
      const two = w.props.includes('two-handed');
      if (monkW) { const md = R.martialDie(t.lvl); const wd = +(dice.split('d')[1] || 0); if (md > wd) dice = '1d' + md; }
      const base = {
        n: w.n, w: k, abil: ab, bonus: mods[ab] + (prof ? pb : 0) + (style === 'archery' && w.rng === 'ranged' ? 2 : 0),
        dice, mod: mods[ab] + (style === 'dueling' && w.rng === 'melee' && !two ? 2 : 0), type: w.type,
        range: w.props.includes('reach') ? 10 : 5, ranged: w.rng === 'ranged', finesse: w.props.includes('finesse'),
        gwf: style === 'gwf' && w.rng === 'melee' && two, mastery: (S.CLASSES[spec.cls].mastery ? w.mastery : null), props: w.props
      };
      if (w.rng === 'ranged') { base.range = w.range[0]; base.long = w.range[1]; }
      out.push(base);
      if (w.vers && !spec.shield) out.push(Object.assign({}, base, { n: w.n + ' (two hands)', dice: monkW && R.martialDie(t.lvl) > +w.vers.split('d')[1] ? dice : w.vers, gwf: style === 'gwf', mod: mods[ab] }));
      if (w.props.includes('thrown') && w.rng === 'melee') out.push(Object.assign({}, base, { n: w.n + ' (thrown)', ranged: true, range: w.range[0], long: w.range[1], gwf: false, mod: mods[ab] }));
    });
    const ua = monk ? { ab: mods.dex > mods.str ? 'dex' : 'str', dice: '1d' + R.martialDie(t.lvl) } : { ab: 'str', dice: '1' };
    out.push({ n: 'Unarmed Strike', w: 'unarmed', abil: ua.ab, bonus: mods[ua.ab] + pb, dice: ua.dice, mod: mods[ua.ab], type: 'bludgeoning', range: 5, unarmed: true });
    return out;
  };
  R.computeAC = (t, spec) => {
    const dex = R.mod(t.abil.dex), a = S.ARMOR[spec.armor || 'none'] || S.ARMOR.none;
    let ac;
    if (a.cat === 'none') {
      if (spec.cls === 'barbarian') ac = 10 + dex + R.mod(t.abil.con);
      else if (spec.cls === 'monk' && !spec.shield) ac = 10 + dex + R.mod(t.abil.wis);
      else ac = 10 + dex;
    } else ac = a.ac + (a.cat === 'heavy' ? 0 : a.cap === null ? dex : Math.min(dex, a.cap));
    if (spec.shield) ac += 2;
    if (spec.style === 'defense' && a.cat !== 'none') ac += 1;
    return ac;
  };
  R.finalAbil = spec => {
    const ab = {}; S.AB.forEach(a => { ab[a] = Math.min(20, (spec.base[a] || 10) + ((spec.boost || {})[a] || 0)); }); return ab;
  };
  R.buildPC = spec => {
    const c = S.CLASSES[spec.cls], sp = S.SPECIES[spec.species], lvl = spec.lvl || 1;
    const t = {
      kind: 'pc', side: 'party', name: spec.name || 'Adventurer', owner: spec.owner || '', color: spec.color || '#3fa796',
      cls: spec.cls, lvl, species: spec.species, bg: spec.bg, anc: spec.anc || null, giant: spec.giant || null,
      abil: R.finalAbil(spec), pb: R.pb(lvl), saves: c.saves.slice(), skills: {}, x: 1, y: 1, sz: 1, conds: [], tmp: 0,
      feats: [], style: spec.style || null, armorK: spec.armor || 'none', shield: !!spec.shield, weapons: (spec.weapons || []).slice(),
      resist: (sp.res || []).slice(), imm: [], vul: [], flags: {}, ds: { s: 0, f: 0 }, dead: false, ts: R.freshTs(), conc: null, spec: clone(spec)
    };
    const bgd = S.BACKGROUNDS[spec.bg];
    [bgd.feat, spec.humanFeat].forEach(f => { if (f && !t.feats.includes(f)) t.feats.push(f); });
    (bgd.skills || []).concat(spec.skills || []).forEach(s => { t.skills[s] = 1; });
    (spec.expertise || []).forEach(s => { if (t.skills[s]) t.skills[s] = 2; });
    const con = R.mod(t.abil.con);
    let hp = c.hd + con + (lvl - 1) * (c.hd / 2 + 1 + con);
    if (spec.species === 'dwarf') hp += lvl;
    if (t.feats.includes('tough')) hp += 2 * lvl;
    t.maxHp = Math.max(lvl, hp); t.hp = t.maxHp; t.hd = [lvl, 0]; t.hdie = c.hd;
    t.ac = R.computeAC(t, spec);
    let speed = sp.speed;
    const arm = S.ARMOR[t.armorK];
    if (arm.str && t.abil.str < arm.str) speed -= 10;
    if (spec.cls === 'monk' && lvl >= 2 && arm.cat === 'none' && !t.shield) speed += 10;
    if (spec.cls === 'barbarian' && lvl >= 5 && arm.cat !== 'heavy') speed += 10;
    t.speed = speed;
    if (spec.species === 'dragonborn' && spec.anc) t.resist.push(S.DRAGON[spec.anc]);
    if (spec.species === 'orc') t.flags.relentless = true;
    t.attacks = R.buildAttacks(t, spec);
    // casting
    t.spells = (spec.cantrips || []).concat(spec.spells || []);
    if (spec.cls === 'ranger' && !t.spells.includes('hunters_mark')) t.spells.push('hunters_mark');
    if (spec.cls === 'paladin' && lvl >= 2 && !t.spells.includes('divine_smite')) t.spells.push('divine_smite');
    t.miSpells = (spec.miCantrips || []).concat(spec.miSpell ? [spec.miSpell] : []);
    if (c.cast) { t.cast = c.cast; }
    const mi = t.feats.find(f => f.startsWith('mi_'));
    t.miCast = mi ? (c.cast || (S.FEATS[mi].list === 'wizard' ? 'int' : 'wis')) : null;
    const castAb = t.cast || t.miCast;
    if (castAb) { t.satk = t.pb + R.mod(t.abil[castAb]); t.dc = 8 + t.satk; }
    t.slots = R.slotsFor(spec.cls, lvl);
    // resources [max, used]
    const res = {};
    const pb = t.pb;
    if (spec.cls === 'barbarian') res.rage = [lvl >= 17 ? 6 : lvl >= 12 ? 5 : lvl >= 6 ? 4 : lvl >= 3 ? 3 : 2, 0];
    if (spec.cls === 'fighter') { res.sw = [lvl >= 10 ? 4 : lvl >= 4 ? 3 : 2, 0]; if (lvl >= 2) res.as = [lvl >= 17 ? 2 : 1, 0]; }
    if (spec.cls === 'monk' && lvl >= 2) res.focus = [lvl, 0];
    if (spec.cls === 'paladin') res.loh = [5 * lvl, 0];
    if (spec.cls === 'bard') res.bi = [Math.max(1, R.mod(t.abil.cha)), 0];
    if (spec.cls === 'cleric' && lvl >= 2) res.cd = [lvl >= 18 ? 4 : lvl >= 6 ? 3 : 2, 0];
    if (spec.cls === 'sorcerer') { res.is = [2, 0]; if (lvl >= 2) res.sp = [lvl, 0]; }
    if (spec.cls === 'paladin' && lvl >= 2) res.fsmite = [1, 0];
    if (spec.species === 'dragonborn') res.breath = [pb, 0];
    if (spec.species === 'goliath') res.giant = [pb, 0];
    if (spec.species === 'orc') res.adr = [pb, 0];
    if (mi && spec.miSpell) res.mi = [1, 0];
    t.res = res;
    // feature notes for the sheet
    const f = [];
    const add = s => f.push(s);
    if (spec.cls === 'barbarian') { add('Rage: +' + R.rageDmg(t) + ' Str damage, resist B/P/S'); add('Unarmored Defense'); add('Weapon Mastery'); if (lvl >= 2) add('Reckless Attack, Danger Sense'); if (lvl >= 5) add('Extra Attack, Fast Movement'); }
    if (spec.cls === 'bard') { add('Bardic Inspiration d' + (lvl >= 5 ? 8 : 6)); if (lvl >= 2) add('Expertise, Jack of All Trades'); }
    if (spec.cls === 'cleric') { add('Divine Order'); if (lvl >= 2) add('Channel Divinity: Divine Spark, Turn Undead'); }
    if (spec.cls === 'druid') { add('Druidic, Primal Order'); if (lvl >= 2) add('Wild Shape, Wild Companion (narrative)'); }
    if (spec.cls === 'fighter') { add('Fighting Style: ' + (S.STYLES[spec.style] || {}).n); add('Second Wind, Weapon Mastery'); if (lvl >= 2) add('Action Surge, Tactical Mind'); if (lvl >= 5) add('Extra Attack, Tactical Shift'); }
    if (spec.cls === 'monk') { add('Martial Arts d' + R.martialDie(lvl) + ', Unarmored Defense'); if (lvl >= 2) add('Focus: Flurry of Blows, Patient Defense, Step of the Wind; Unarmored Movement'); if (lvl >= 3) add('Deflect Attacks'); if (lvl >= 5) add('Extra Attack, Stunning Strike'); }
    if (spec.cls === 'paladin') { add('Lay on Hands (' + 5 * lvl + ' HP pool), Weapon Mastery'); if (lvl >= 2) add('Fighting Style: ' + ((S.STYLES[spec.style] || {}).n || '—') + ', Paladin\'s Smite'); if (lvl >= 3) add('Channel Divinity'); if (lvl >= 5) add('Extra Attack, Faithful Steed'); }
    if (spec.cls === 'ranger') { add('Favored Enemy (Hunter\'s Mark), Weapon Mastery'); if (lvl >= 2) add('Fighting Style: ' + ((S.STYLES[spec.style] || {}).n || '—') + ', Deft Explorer'); if (lvl >= 5) add('Extra Attack'); }
    if (spec.cls === 'rogue') { add('Sneak Attack ' + R.sneakDice(t) + ', Expertise, Weapon Mastery'); if (lvl >= 2) add('Cunning Action'); if (lvl >= 3) add('Steady Aim'); if (lvl >= 5) add('Cunning Strike, Uncanny Dodge'); }
    if (spec.cls === 'sorcerer') { add('Innate Sorcery'); if (lvl >= 2) add('Font of Magic, Metamagic'); }
    if (spec.cls === 'warlock') { add('Pact Magic, Eldritch Invocation: Agonizing Blast'); if (lvl >= 2) add('Magical Cunning'); }
    if (spec.cls === 'wizard') { add('Ritual Adept, Arcane Recovery'); if (lvl >= 2) add('Scholar'); }
    t.features = f;
    t.traits = sp.traits.slice();
    if (spec.species === 'dragonborn' && spec.anc) t.traits.push('Ancestry: ' + spec.anc + ' (' + S.DRAGON[spec.anc] + ')');
    if (spec.species === 'goliath' && spec.giant) t.traits.push('Giant Ancestry: ' + S.GIANT[spec.giant].n);
    t.glyph = (t.name.replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).map(s => s[0]).join('').slice(0, 2) || 'PC').toUpperCase();
    return t;
  };
  R.monster = (key, o) => {
    const m = S.MONSTERS[key]; o = o || {};
    const abil = {}; S.AB.forEach((a, i) => { abil[a] = m.abil[i]; });
    const hp = o.rollHp ? Math.max(1, R.roll(m.hd).total) : m.hp;
    return {
      kind: 'monster', side: 'enemy', mk: key, name: o.name || m.n, color: '#c9483b', abil, pb: 2, saves: [], saveOv: m.saves || null,
      ac: m.ac, maxHp: hp, hp, tmp: 0, speed: m.speed, sz: m.size, x: 0, y: 0, cr: m.cr,
      attacks: m.attacks.map(a => Object.assign({ mod: 0, abil: a.ranged ? 'dex' : 'str' }, clone(a))), multi: m.multi || 1, pack: !!m.pack, fort: !!m.fort,
      resist: (m.res || []).slice(), imm: (m.imm || []).slice(), vul: (m.vul || []).slice(), note: m.note || '', conds: [], dead: false, ts: R.freshTs(), conc: null,
      glyph: m.n.split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase()
    };
  };
  R.custom = o => {
    const abil = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    if (o.dex !== undefined) abil.dex = o.dex;
    return {
      kind: o.kind || 'npc', side: o.side || 'neutral', name: o.name || 'NPC', color: o.color || '#8a6fd1', abil, pb: 2, saves: [], ac: o.ac || 10,
      maxHp: o.hp || 4, hp: o.hp || 4, tmp: 0, speed: o.speed || 30, sz: o.sz || 1, x: 0, y: 0,
      attacks: o.atkName ? [{ n: o.atkName, bonus: +o.atkBonus || 0, dice: o.atkDice || '1d4', mod: 0, type: o.atkType || 'bludgeoning', range: o.atkRange || 5, ranged: (o.atkRange || 5) > 10, long: (o.atkRange || 5) > 10 ? o.atkRange * 4 : 0, abil: 'str' }] : [],
      multi: 1, resist: [], imm: [], vul: [], conds: [], dead: false, ts: R.freshTs(), conc: null, note: o.note || '',
      glyph: (o.name || 'NPC').split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase()
    };
  };

  /* ---------- spells & features ---------- */
  R.castMod = (t, sp) => R.mod(t.abil[(t.miSpells || []).includes(sp.k) && !(t.spells || []).includes(sp.k) ? t.miCast : (t.cast || t.miCast)] || 10);
  R.spellDC = t => (t.dc || 10) + (R.has(t, 'Innate Sorcery') ? 1 : 0);
  // dice string, count of separate attacks/darts at slot level L
  R.spellPower = (t, sp, L) => {
    let dice = sp.dice || '', count = 1;
    const up = Math.max(0, L - sp.lvl);
    const tier = t.lvl >= 17 ? 4 : t.lvl >= 11 ? 3 : t.lvl >= 5 ? 2 : 1;
    if (sp.scale && tier > 1) dice = dice.replace(/^(\d+)d/, (m, n) => (+n * tier) + 'd');
    if (sp.beams) count = tier;
    if (sp.rays) count = sp.rays + up;
    if (sp.darts) count = sp.darts + up;
    if (sp.up && !sp.rays && !sp.darts && up) {
      const m = /^(\d+)d(\d+)/.exec(sp.up); const b = /^(\d+)d(\d+)(.*)$/.exec(dice);
      if (m && b && m[2] === b[2]) dice = (+b[1] + up * +m[1]) + 'd' + b[2] + b[3]; else dice += '+' + up + 'd' + m[2];
    }
    let mod = 0;
    if (sp.mod) mod = R.castMod(t, sp);
    if (sp.k === 'eldritch_blast') mod = R.mod(t.abil.cha);
    return { dice, count, mod };
  };
  R.slotOptions = (t, sp) => {
    if (!sp.lvl) return [0];
    const out = [];
    if (t.slots) {
      if (t.slots.P) { if (t.slots.plv >= sp.lvl && t.slots.P[1] < t.slots.P[0]) out.push(t.slots.plv); }
      else Object.keys(t.slots).map(Number).sort().forEach(l => { if (l >= sp.lvl && t.slots[l][1] < t.slots[l][0]) out.push(l); });
    }
    if ((t.miSpells || []).includes(sp.k) && t.res && t.res.mi && t.res.mi[1] < t.res.mi[0]) out.push('mi');
    if (sp.k === 'divine_smite' && t.res && t.res.fsmite && t.res.fsmite[1] < t.res.fsmite[0]) out.push('free');
    return out;
  };
  R.spendSlot = (t, L) => {
    if (L === 'mi') { t.res.mi[1]++; return 1; }
    if (L === 'free') { t.res.fsmite[1]++; return 1; }
    if (!L) return 0;
    if (t.slots.P) { t.slots.P[1]++; return t.slots.plv; }
    t.slots[L][1]++; return L;
  };
  // Feature actions available to a token (non-spell)
  R.features = t => {
    const F = [], r = t.res || {}, L = t.lvl || 1, has = k => r[k] && r[k][1] < r[k][0];
    const push = (o) => F.push(Object.assign({ src: 'feat' }, o));
    if (t.kind !== 'pc') return F;
    const c = t.cls;
    if (c === 'fighter') { push({ k: 'second_wind', n: 'Second Wind', time: 'bonus', kind: 'heal', self: true, dice: '1d10', flat: L, res: 'sw', ok: has('sw') }); if (r.as) push({ k: 'action_surge', n: 'Action Surge', time: 'free', kind: 'surge', res: 'as', ok: has('as') }); }
    if (c === 'barbarian') {
      if (R.has(t, 'Raging')) push({ k: 'end_rage', n: 'End Rage', time: 'free', kind: 'uncond', cond: 'Raging', ok: true });
      else push({ k: 'rage', n: 'Rage', time: 'bonus', kind: 'buff', self: true, cond: 'Raging', res: 'rage', ok: has('rage') && (S.ARMOR[t.armorK] || {}).cat !== 'heavy' });
      if (L >= 2) push({ k: 'reckless', n: 'Reckless Attack', time: 'free', kind: 'buff', self: true, cond: 'Reckless', ok: true });
    }
    if (c === 'monk') {
      push({ k: 'ma_bonus', n: 'Bonus Unarmed Strike', time: 'bonus', kind: 'bonusatk', count: 1, ok: true });
      if (L >= 2) {
        push({ k: 'flurry', n: 'Flurry of Blows (1 focus)', time: 'bonus', kind: 'bonusatk', count: 2, res: 'focus', ok: has('focus') });
        push({ k: 'patient', n: 'Patient Defense (1 focus)', time: 'bonus', kind: 'buff', self: true, cond: 'Dodging', res: 'focus', ok: has('focus') });
        push({ k: 'step', n: 'Step of the Wind', time: 'bonus', kind: 'dash', ok: true });
      }
      if (L >= 3) push({ k: 'deflect', n: 'Deflect Attacks', time: 'reaction', kind: 'reduce', dice: '1d10', flat: R.mod(t.abil.dex) + L, ok: true });
    }
    if (c === 'paladin') push({ k: 'loh', n: 'Lay on Hands', time: 'bonus', kind: 'pool', range: 5, res: 'loh', ok: has('loh') });
    if (c === 'bard') push({ k: 'bi', n: 'Bardic Inspiration', time: 'bonus', kind: 'buff', range: 60, cond: 'Inspired', d: L >= 15 ? 12 : L >= 10 ? 10 : L >= 5 ? 8 : 6, targets: 1, res: 'bi', ok: has('bi') });
    if (c === 'cleric' && L >= 2) {
      push({ k: 'spark_heal', n: 'Divine Spark (heal)', time: 'action', kind: 'heal', range: 30, dice: (L >= 18 ? '4d8' : L >= 13 ? '3d8' : L >= 7 ? '2d8' : '1d8'), flat: R.mod(t.abil.wis), res: 'cd', ok: has('cd') });
      push({ k: 'spark_harm', n: 'Divine Spark (harm)', time: 'action', kind: 'save', save: 'con', half: true, range: 30, dice: (L >= 18 ? '4d8' : L >= 13 ? '3d8' : L >= 7 ? '2d8' : '1d8'), flat: R.mod(t.abil.wis), type: 'radiant', res: 'cd', ok: has('cd') });
    }
    if (c === 'rogue' && L >= 2) {
      push({ k: 'c_dash', n: 'Cunning Action: Dash', time: 'bonus', kind: 'dash', ok: true });
      push({ k: 'c_dis', n: 'Cunning Action: Disengage', time: 'bonus', kind: 'note', note: 'disengages', ok: true });
      push({ k: 'c_hide', n: 'Cunning Action: Hide', time: 'bonus', kind: 'hide', ok: true });
    }
    if (c === 'rogue' && L >= 5) push({ k: 'uncanny', n: 'Uncanny Dodge', time: 'reaction', kind: 'halve', ok: true });
    if (c === 'sorcerer') push({ k: 'innate', n: 'Innate Sorcery', time: 'bonus', kind: 'buff', self: true, cond: 'Innate Sorcery', res: 'is', ok: has('is') });
    if (t.species === 'dragonborn' && t.anc) {
      const dice = L >= 17 ? '4d10' : L >= 11 ? '3d10' : L >= 5 ? '2d10' : '1d10', type = S.DRAGON[t.anc], dc = 8 + R.mod(t.abil.con) + t.pb;
      push({ k: 'breath_cone', n: 'Breath Weapon (cone)', time: 'attack', kind: 'save', save: 'dex', half: true, dice, type, dc, aoe: { s: 'cone', z: 15, self: true }, res: 'breath', ok: has('breath') });
      push({ k: 'breath_line', n: 'Breath Weapon (line)', time: 'attack', kind: 'save', save: 'dex', half: true, dice, type, dc, aoe: { s: 'line', z: 30, self: true }, res: 'breath', ok: has('breath') });
    }
    if (t.species === 'goliath') {
      if (t.giant === 'cloud') push({ k: 'cloud', n: "Cloud's Jaunt", time: 'bonus', kind: 'teleport', range: 30, res: 'giant', ok: has('giant') });
      if (t.giant === 'stone') push({ k: 'stone', n: "Stone's Endurance", time: 'reaction', kind: 'reduce', dice: '1d12', flat: R.mod(t.abil.con), res: 'giant', ok: has('giant') });
      if (t.giant === 'storm') push({ k: 'storm', n: "Storm's Thunder", time: 'reaction', kind: 'auto', range: 60, darts: 1, dice: '1d8', type: 'thunder', res: 'giant', ok: has('giant') });
    }
    if (t.species === 'orc') push({ k: 'adrenaline', n: 'Adrenaline Rush', time: 'bonus', kind: 'dash', tmp: t.pb, res: 'adr', ok: has('adr') });
    return F;
  };
  // On-hit riders a token can opt into
  R.riders = t => {
    const out = [], r = t.res || {};
    if (t.giant && ['fire', 'frost', 'hill'].includes(t.giant) && r.giant && r.giant[1] < r.giant[0]) {
      if (t.giant === 'fire') out.push({ k: 'fire', n: "Fire's Burn", dice: '1d10', type: 'fire', res: 'giant' });
      if (t.giant === 'frost') out.push({ k: 'frost', n: "Frost's Chill", dice: '1d6', type: 'cold', cond: 'Slowed', res: 'giant' });
      if (t.giant === 'hill') out.push({ k: 'hill', n: "Hill's Tumble", cond: 'Prone', res: 'giant' });
    }
    return out;
  };
  R.restLong = t => {
    if (t.exh) t.exh = Math.max(0, t.exh - 1);
    t.hp = R.maxHpNow(t); t.tmp = 0; t.ds = { s: 0, f: 0 }; t.dead = false;
    if (t.slots) Object.keys(t.slots).forEach(k => { if (Array.isArray(t.slots[k])) t.slots[k][1] = 0; });
    Object.keys(t.res || {}).forEach(k => { t.res[k][1] = 0; });
    if (t.hd) t.hd[1] = Math.max(0, t.hd[1] - Math.max(1, Math.floor(t.hd[0] / 2)));
    if (t.species === 'orc') { t.flags = t.flags || {}; t.flags.relentless = true; }
    t.conds = (t.conds || []).filter(c => !['Unconscious', 'Stable', 'Raging', 'Innate Sorcery'].includes(c.n));
    t.conc = null;
  };
  R.restShort = t => {
    if (t.slots && t.slots.P) t.slots.P[1] = 0;
    ['as', 'focus', 'cd'].forEach(k => { if (t.res && t.res[k]) t.res[k][1] = 0; });
    if (t.res && t.res.sw && t.res.sw[1] > 0) t.res.sw[1]--;
    if (t.res && t.res.rage && t.res.rage[1] > 0) t.res.rage[1]--;
    if (t.res && t.res.bi && t.lvl >= 5) t.res.bi[1] = 0;
  };
  R.hitDie = t => {
    if (!t.hd || t.hd[1] >= t.hd[0]) return null;
    t.hd[1]++; const r = R.roll('1d' + t.hdie); const amt = Math.max(1, r.total + R.mod(t.abil.con)); R.heal(t, amt);
    return amt;
  };

  root.R = R;
  if (typeof module !== 'undefined') module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
