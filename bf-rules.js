/* Basic Fantasy RPG 4th Edition rules engine for Trails & Tales.
   Rules adapted from the Basic Fantasy Role-Playing Game by Chris Gonnerman, CC BY-SA 4.0. */
(function (root) {
  const R = root.R, D = root.BFD;
  const clone = o => JSON.parse(JSON.stringify(o));
  const BR = {};
  BR.ABIL = ['str', 'int', 'wis', 'dex', 'con', 'cha'];
  BR.ABN = { str: 'Strength', int: 'Intelligence', wis: 'Wisdom', dex: 'Dexterity', con: 'Constitution', cha: 'Charisma' };
  BR.mod = s => s <= 3 ? -3 : s <= 5 ? -2 : s <= 8 ? -1 : s <= 12 ? 0 : s <= 15 ? 1 : s <= 17 ? 2 : 3;
  BR.sg = n => (n >= 0 ? '+' : '') + n;

  /* ---------- races ---------- */
  BR.RACES = {
    human: { n: 'Human', cls: ['cleric', 'fighter', 'mu', 'thief'], min: {}, max: {}, sv: [0, 0, 0, 0, 0], note: 'Learns quickly: +10% to all experience points earned.' },
    dwarf: { n: 'Dwarf', cls: ['cleric', 'fighter', 'thief'], min: { con: 9 }, max: { cha: 17 }, sv: [4, 4, 4, 3, 4], dv: 60, noLarge: ['Two-Handed Sword', 'Pole Arm', 'Longbow'], note: 'Darkvision 60\'. Detects slanting passages, stonework traps, shifting walls and new construction on 1-2 on 1d6 when searching. May not use two-handed swords, pole arms or longbows.' },
    elf: { n: 'Elf', cls: ['cleric', 'fighter', 'mu', 'thief', 'fmu', 'mut'], min: { int: 9 }, max: { con: 17 }, sv: [0, 2, 1, 0, 2], dv: 60, d6: true, note: 'Darkvision 60\'. Finds secret doors on 1-2 on 1d6 (1 on 1d6 with a cursory look). Immune to ghoul paralysis. Surprised less often (reduce the chance by 1). Never rolls larger than d6 for hit points.' },
    halfling: { n: 'Halfling', cls: ['cleric', 'fighter', 'thief'], min: { dex: 9 }, max: { str: 17 }, sv: [4, 4, 4, 3, 4], d6: true, small: true, note: '+1 to attack with ranged weapons. +2 AC when attacked in melee by creatures larger than man-sized. +1 to Initiative. Hides well: 10% chance of detection in forests, 30% elsewhere. May not use Large weapons; Medium weapons need both hands. Never rolls larger than d6 for hit points.' }
  };
  /* ---------- classes ---------- */
  const AB = {
    f: [1, 2, 2, 3, 4, 4, 5, 6, 6, 6, 7, 7, 8, 8, 8, 9, 9, 10, 10, 10],
    ct: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8],
    m: [1, 1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7]
  };
  // saves: [death/poison, wands, paralysis/petrify, dragon breath, spells], rows by level 1,2-3,4-5,...,20
  const SV = {
    c: [[11, 12, 14, 16, 15], [10, 11, 13, 15, 14], [9, 10, 13, 15, 14], [9, 10, 12, 14, 13], [8, 9, 12, 14, 13], [8, 9, 11, 13, 12], [7, 8, 11, 13, 12], [7, 8, 10, 12, 11], [6, 7, 10, 12, 11], [6, 7, 9, 11, 10], [5, 6, 9, 11, 10]],
    f: [[12, 13, 14, 15, 17], [11, 12, 14, 15, 16], [11, 11, 13, 14, 15], [10, 11, 12, 14, 15], [9, 10, 12, 13, 14], [9, 9, 11, 12, 13], [8, 9, 10, 12, 13], [7, 8, 10, 11, 12], [7, 7, 9, 10, 11], [6, 7, 8, 10, 11], [5, 6, 8, 9, 10]],
    m: [[13, 14, 13, 16, 15], [13, 14, 13, 15, 14], [12, 13, 12, 15, 13], [12, 12, 11, 14, 13], [11, 11, 10, 14, 12], [11, 10, 9, 13, 11], [10, 10, 9, 13, 11], [10, 9, 8, 12, 10], [9, 8, 7, 12, 9], [9, 7, 6, 11, 9], [8, 6, 5, 11, 8]],
    t: [[13, 14, 13, 16, 15], [12, 14, 12, 15, 14], [11, 13, 12, 14, 13], [11, 13, 11, 13, 13], [10, 12, 11, 12, 12], [9, 12, 10, 11, 11], [9, 10, 10, 10, 11], [8, 10, 9, 9, 10], [7, 9, 9, 8, 9], [7, 9, 8, 7, 9], [6, 8, 8, 6, 8]],
    nm: [13, 14, 15, 16, 18]
  };
  const svRow = l => l <= 1 ? 0 : Math.min(10, Math.floor(l / 2));
  // the book's five save categories, shown under plain names that say what each one is really for
  BR.SAVES = ['Reflexes & Poison', 'Magic Items', 'Toughness', 'Blasts & Breath', 'Willpower'];
  BR.SAVES_BOOK = ['Death Ray or Poison', 'Magic Wands', 'Paralysis or Petrify', 'Dragon Breath', 'Spells'];
  BR.SAVES_WHAT = ['dodging sudden danger (traps, pits, rockfalls), poison, instant-death effects', 'wands, staffs, rods and other magic devices', 'paralysis, turning to stone, holding your body together', 'breath weapons and area blasts such as fireballs', 'resisting spells: charms, holds, illusions, curses'];
  BR.SAVEK = ['death', 'wands', 'para', 'breath', 'spells'];
  const SLOTS = {
    c: [[0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0], [2, 1, 0, 0, 0, 0], [2, 2, 0, 0, 0, 0], [2, 2, 1, 0, 0, 0], [3, 2, 2, 0, 0, 0], [3, 2, 2, 1, 0, 0], [3, 3, 2, 2, 0, 0], [3, 3, 2, 2, 1, 0], [4, 3, 3, 2, 2, 0], [4, 4, 3, 2, 2, 1], [4, 4, 3, 3, 2, 2], [4, 4, 4, 3, 2, 2], [4, 4, 4, 3, 3, 2], [5, 4, 4, 3, 3, 2], [5, 5, 4, 3, 3, 2], [5, 5, 4, 4, 3, 3], [6, 5, 4, 4, 3, 3], [6, 5, 5, 4, 3, 3]],
    m: [[1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0], [2, 1, 0, 0, 0, 0], [2, 2, 0, 0, 0, 0], [2, 2, 1, 0, 0, 0], [3, 2, 2, 0, 0, 0], [3, 2, 2, 1, 0, 0], [3, 3, 2, 2, 0, 0], [3, 3, 2, 2, 1, 0], [4, 3, 3, 2, 2, 0], [4, 4, 3, 2, 2, 1], [4, 4, 3, 3, 2, 2], [4, 4, 4, 3, 2, 2], [4, 4, 4, 3, 3, 2], [5, 4, 4, 3, 3, 2], [5, 5, 4, 3, 3, 2], [5, 5, 4, 4, 3, 3], [6, 5, 4, 4, 3, 3], [6, 5, 5, 4, 3, 3], [6, 5, 5, 4, 4, 3]]
  };
  const XP = {
    c: [0, 1500, 3000, 6000, 12000, 24000, 48000, 90000, 180000, 270000, 360000, 450000, 540000, 630000, 720000, 810000, 900000, 990000, 1080000, 1170000],
    f: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000, 240000, 360000, 480000, 600000, 720000, 840000, 960000, 1080000, 1200000, 1320000, 1440000, 1560000],
    m: [0, 2500, 5000, 10000, 20000, 40000, 80000, 150000, 300000, 450000, 600000, 750000, 900000, 1050000, 1200000, 1350000, 1500000, 1650000, 1800000, 1950000],
    t: [0, 1250, 2500, 5000, 10000, 20000, 40000, 75000, 150000, 225000, 300000, 375000, 450000, 525000, 600000, 675000, 750000, 825000, 900000, 975000]
  };
  BR.CLASSES = {
    cleric: { n: 'Cleric', parts: ['c'], hd: 6, after9: 1, prime: 'wis', ab: 'ct', armor: 'any', shield: true, weap: 'blunt', caster: 'c', note: 'Turns undead. Casts clerical spells from 2nd level. Any armor; blunt weapons only (warhammer, mace, maul, club, quarterstaff, sling).' },
    fighter: { n: 'Fighter', parts: ['f'], hd: 8, after9: 2, prime: 'str', ab: 'f', armor: 'any', shield: true, weap: 'any', note: 'Best fighter and hardiest of the classes. Any armor and weapon.' },
    mu: { n: 'Magic-User', parts: ['m'], hd: 4, after9: 1, prime: 'int', ab: 'm', armor: 'none', shield: false, weap: 'mu', caster: 'm', note: 'Casts arcane spells from a spellbook; begins knowing read magic and one other first level spell. Dagger and walking staff only; no armor or shield.' },
    thief: { n: 'Thief', parts: ['t'], hd: 4, after9: 2, prime: 'dex', ab: 'ct', armor: 'leather', shield: false, weap: 'any', thief: true, note: 'Thief abilities and Sneak Attack (+4 to hit, double damage, from behind an unaware foe). Any weapon; leather armor only, no shield.' },
    fmu: { n: 'Fighter/Magic-User', parts: ['f', 'm'], hd: 6, after9: 2, prime: 'str', prime2: 'int', ab: 'f', armor: 'any', shield: true, weap: 'any', caster: 'm', elfOnly: true, note: 'Elves only. Fights and casts spells, even in armor. Rolls d6 for hit points. Needs the experience of both classes to advance.' },
    mut: { n: 'Magic-User/Thief', parts: ['m', 't'], hd: 4, after9: 2, prime: 'int', prime2: 'dex', ab: 'ct', armor: 'leather', shield: false, weap: 'any', caster: 'm', thief: true, elfOnly: true, note: 'Elves only. Casts spells in leather armor and has thief abilities. Rolls d4 for hit points. Needs the experience of both classes to advance.' }
  };
  BR.THIEF = {
    n: ['Open Locks', 'Remove Traps', 'Pick Pockets', 'Move Silently', 'Climb Walls', 'Hide', 'Listen'],
    t: [[25, 20, 30, 25, 80, 10, 30], [30, 25, 35, 30, 81, 15, 34], [35, 30, 40, 35, 82, 20, 38], [40, 35, 45, 40, 83, 25, 42], [45, 40, 50, 45, 84, 30, 46], [50, 45, 55, 50, 85, 35, 50], [55, 50, 60, 55, 86, 40, 54], [60, 55, 65, 60, 87, 45, 58], [65, 60, 70, 65, 88, 50, 62], [68, 63, 74, 68, 89, 53, 65], [71, 66, 78, 71, 90, 56, 68], [74, 69, 82, 74, 91, 59, 71], [77, 72, 86, 77, 92, 62, 74], [80, 75, 90, 80, 93, 65, 77], [83, 78, 94, 83, 94, 68, 80], [84, 79, 95, 85, 95, 69, 83], [85, 80, 96, 87, 96, 70, 86], [86, 81, 97, 89, 97, 71, 89], [87, 82, 98, 91, 98, 72, 92], [88, 83, 99, 93, 99, 73, 95]]
  };
  // Clerics vs Undead: columns Skeleton, Zombie, Ghoul, Wight, Wraith, Mummy, Spectre, Vampire, Ghost (0 = No, 1 = T, 99 = D)
  const N = 0, T = 1, Dd = 99;
  BR.TURN_COLS = ['Skeleton', 'Zombie', 'Ghoul', 'Wight', 'Wraith', 'Mummy', 'Spectre', 'Vampire', 'Ghost'];
  BR.TURN = [[13, 17, 19, N, N, N, N, N, N], [11, 15, 18, 20, N, N, N, N, N], [9, 13, 17, 19, N, N, N, N, N], [7, 11, 15, 18, 20, N, N, N, N], [5, 9, 13, 17, 19, N, N, N, N], [3, 7, 11, 15, 18, 20, N, N, N], [2, 5, 9, 13, 17, 19, N, N, N], [T, 3, 7, 11, 15, 18, 20, N, N], [T, 2, 5, 9, 13, 17, 19, N, N], [T, T, 3, 7, 11, 15, 18, 20, N], [Dd, T, 2, 5, 9, 13, 17, 19, N], [Dd, T, T, 3, 7, 11, 15, 18, 20], [Dd, Dd, T, 2, 5, 9, 13, 17, 19], [Dd, Dd, T, T, 3, 7, 11, 15, 18], [Dd, Dd, Dd, T, 2, 5, 9, 13, 17], [Dd, Dd, Dd, T, T, 3, 7, 11, 15], [Dd, Dd, Dd, Dd, T, 2, 5, 9, 13], [Dd, Dd, Dd, Dd, T, T, 3, 7, 11], [Dd, Dd, Dd, Dd, Dd, T, 2, 5, 9], [Dd, Dd, Dd, Dd, Dd, T, T, 3, 7]];

  /* ---------- derived stats ---------- */
  const C = t => BR.CLASSES[t.cls] || BR.CLASSES.fighter;
  BR.lvl = t => Math.max(1, Math.min(20, t.level | 0 || 1));
  BR.ab = t => {
    if (t.kind !== 'pc' || t.sys !== 'bf') return t.ab | 0;
    const c = C(t), l = BR.lvl(t);
    return Math.max(...c.parts.map(p => AB[p === 'f' ? 'f' : p === 'm' ? 'm' : 'ct'][l - 1])) - (t.negLv | 0);
  };
  BR.saveTargets = t => {
    let base;
    if (t.kind === 'pc' && t.sys === 'bf') {
      const c = C(t), l = BR.lvl(t);
      base = [0, 1, 2, 3, 4].map(i => Math.min(...c.parts.map(p => SV[p][svRow(l)][i])));
      const rb = (BR.RACES[t.race] || BR.RACES.human).sv; base = base.map((v, i) => v - rb[i]);
    } else {
      const s = t.svAs || ['f', 1];
      if (s[0] === 'nm' || !s[1]) base = s[0] === 'nm' ? SV.nm.slice() : SV.f[0].slice();
      else base = SV[s[0] === 'mu' ? 'm' : s[0]] ? SV[s[0] === 'mu' ? 'm' : s[0]][svRow(Math.min(20, s[1]))].slice() : SV.f[svRow(Math.min(20, s[1]))].slice();
    }
    return base.map(v => v + (t.negLv | 0));
  };
  BR.armorItems = t => (t.items || []).filter(i => i.kind === 'armor' && !i.off);
  BR.acOf = t => {
    if (!(t.kind === 'pc' && t.sys === 'bf')) return t.ac | 0;
    const arm = BR.armorItems(t); let ac = 11;
    arm.forEach(a => { if (a.n !== 'Shield') ac = Math.max(ac, a.ac + (a.plus | 0)); });
    if (arm.some(a => a.n === 'Shield')) ac += 1 + ((arm.find(a => a.n === 'Shield').plus) | 0);
    ac += BR.mod(t.abil.dex);
    if ((t.conds || []).some(c => c.n === 'Magic Shield')) ac += 3;
    if ((t.conds || []).some(c => c.n === 'Protected')) ac += 2;
    return ac;
  };
  const hasC = (t, n) => (t.conds || []).some(c => c.n === n), cv = (t, n) => ((t.conds || []).find(c => c.n === n) || {}).v || 1;
  BR.acMods = t => (hasC(t, 'Blinded') ? -4 : 0) + (hasC(t, 'Charging') ? -2 : 0) + (hasC(t, 'Diseased') ? -2 : 0);
  BR.weight = t => (t.items || []).reduce((a, i) => a + (+i.wt || 0) * ((i.qty | 0) || 1) * (i.kind === 'armor' && t.race === 'halfling' ? 0.25 : 1), 0) + (t.gold | 0) / 20;
  const CAP = { 3: [25, 60, 20, 40], 5: [35, 90, 30, 60], 8: [50, 120, 40, 80], 12: [60, 150, 50, 100], 15: [65, 165, 55, 110], 17: [70, 180, 60, 120], 18: [80, 195, 65, 130] };
  BR.capacity = t => { const s = t.abil.str; const k = [3, 5, 8, 12, 15, 17, 18].find(x => s <= x) || 18; const r = CAP[k]; return t.race === 'halfling' ? { light: r[2], heavy: r[3] } : { light: r[0], heavy: r[1] }; };
  BR.speedOf = t => {
    if (!(t.kind === 'pc' && t.sys === 'bf')) return t.speed || 40;
    const arm = BR.armorItems(t).filter(a => a.n !== 'Shield');
    const kind = arm.some(a => a.ak === 'metal' && !a.plus) ? 2 : arm.some(a => a.ak === 'leather' || (a.ak === 'metal' && a.plus)) ? 1 : 0;
    const w = BR.weight(t), cap = BR.capacity(t);
    if (w > cap.heavy) return 0; // more than a heavy load: can't move until something is dropped
    const heavy = w > cap.light;
    return [[40, 30], [30, 20], [20, 10]][kind][heavy ? 1 : 0];
  };
  BR.refresh = t => { if (t.kind === 'pc' && t.sys === 'bf') { t.ac = BR.acOf(t); t.speed = BR.speedOf(t); } return t; };
  BR.slots = t => {
    const c = C(t); if (!c.caster) return [0, 0, 0, 0, 0, 0];
    return SLOTS[c.caster][BR.lvl(t) - 1].slice();
  };
  BR.xpNext = t => { const c = C(t), l = BR.lvl(t); if (l >= 20) return null; return c.parts.reduce((a, p) => a + XP[p][l], 0); };
  BR.xpFor = (cls, l) => BR.CLASSES[cls].parts.reduce((a, p) => a + XP[p][l - 1], 0);
  BR.hdDie = t => { const c = C(t); let d = c.hd; if ((BR.RACES[t.race] || {}).d6) d = Math.min(d, 6); return d; };
  BR.thief = t => { if (!C(t).thief) return null; const row = BR.THIEF.t[BR.lvl(t) - 1]; return BR.THIEF.n.map((n, i) => ({ n, v: Math.max(1, row[i] - 5 * (t.negLv | 0)) })); };

  /* ---------- dice ---------- */
  BR.roll = expr => {
    const m = /^\s*(\d*)d(\d+)\s*([+-]\s*\d+)?\s*$/i.exec(String(expr));
    if (!m) { const n = parseInt(expr, 10) || 0; return { total: n, rolls: [], text: String(n) }; }
    const n = +(m[1] || 1), s = +m[2], b = m[3] ? +m[3].replace(/\s/g, '') : 0; const rolls = [];
    for (let i = 0; i < n; i++) rolls.push(R.die(s));
    const total = rolls.reduce((a, x) => a + x, 0) + b;
    return { total, rolls, text: n + 'd' + s + (b ? (b > 0 ? '+' : '') + b : '') + ' [' + rolls.join(', ') + ']' + (b ? (b > 0 ? ' + ' : ' − ') + Math.abs(b) : '') };
  };

  /* ---------- saves, initiative, morale ---------- */
  BR.SAVE_ADJ = { poison: 'con', charm: 'wis', illusion: 'int', dodge: 'dex' };
  // house rule: three saves, each with two abilities (the better bonus counts); targets are the averages of the book saves they replace
  BR.house = { saves3: false };
  BR.SAVES3 = ['Might', 'Mettle', 'Mental'];
  BR.S3AB = [['str', 'dex'], ['con', 'cha'], ['int', 'wis']];
  BR.S3WHAT = ['dodging traps and pits, breath weapons and blasts, breaking free', 'poison, paralysis, turning to stone, death effects, holding on at 0 HP', 'spells, charms, illusions, fear, magic wands and devices'];
  BR.S3BOOK = ['Death Ray (when dodging) and Dragon Breath', 'Death Ray or Poison and Paralysis or Petrify', 'Spells and Magic Wands'];
  BR.save3Targets = t => { const b = BR.saveTargets(t); return [Math.floor((b[0] + b[3]) / 2), Math.floor((b[0] + b[2]) / 2), Math.floor((b[1] + b[4]) / 2)]; };
  // which of the three a book save becomes: Death Ray is Might when dodging, otherwise Mettle (10, 11, 12 ask for Might, Mettle, Mental directly)
  BR.to3 = (i, kind) => i >= 10 ? i - 10 : i === 0 ? (kind === 'dodge' ? 0 : 1) : i === 1 ? 2 : i === 2 ? 1 : i === 3 ? 0 : 2;
  BR.save3Mod = (t, j) => { if (!(t.kind === 'pc' && t.abil)) return { m: 0, k: '' }; const [a, b] = BR.S3AB[j], ma = BR.mod(t.abil[a] | 0), mb = BR.mod(t.abil[b] | 0); return ma >= mb ? { m: ma, k: a } : { m: mb, k: b }; };
  BR.saveName = (i, kind) => BR.house.saves3 ? BR.SAVES3[BR.to3(i, kind)] : BR.SAVES[i];
  BR.save = (t, i, adj, kind) => {
    if (BR.house.saves3 || i >= 10) {
      const j = BR.to3(i, kind), tgt = BR.save3Targets(t)[j], bm = BR.save3Mod(t, j); let a = (adj | 0) + bm.m;
      if ((t.conds || []).some(c => c.n === 'Protected')) a += 2;
      if ((t.conds || []).some(c => c.n === 'Diseased')) a -= 2;
      if ((t.conds || []).some(c => c.n === 'Cursed')) a -= 4;
      const r = R.die(20), ok = r === 20 ? true : r === 1 ? false : r + a >= tgt;
      return { ok, r, tgt, text: BR.SAVES3[j] + ' save: ' + r + (a ? ' ' + BR.sg(a) : '') + (bm.m ? ' (' + bm.k.toUpperCase() + ' ' + BR.sg(bm.m) + ')' : '') + ' vs ' + tgt + (ok ? ' ✓' : ' ✗') };
    }
    adj = adj | 0; const tgt = BR.saveTargets(t)[i];
    const ak = BR.SAVE_ADJ[kind]; let note = '';
    if (ak && t.kind === 'pc' && t.abil) { const m = BR.mod(t.abil[ak] | 0); if (m) { adj += m; note = ' (' + ak.toUpperCase() + ' ' + BR.sg(m) + ')'; } }
    if ((t.conds || []).some(c => c.n === 'Protected')) adj += 2;
    if ((t.conds || []).some(c => c.n === 'Diseased')) adj -= 2;
    if ((t.conds || []).some(c => c.n === 'Cursed')) adj -= 4;
    const r = R.die(20); const ok = r === 20 ? true : r === 1 ? false : r + adj >= tgt;
    return { ok, r, tgt, text: BR.SAVES[i] + ' save: ' + r + (adj ? ' ' + BR.sg(adj) : '') + note + ' vs ' + tgt + (ok ? ' ✓' : ' ✗') };
  };
  BR.init = t => {
    let b = 0; if (t.kind === 'pc' && t.sys === 'bf') { b += BR.mod(t.abil.dex); if (t.race === 'halfling') b += 1; }
    if ((t.conds || []).some(c => c.n === 'Blinded')) b -= 2;
    const r = R.die(6); return { r, total: r + b, b };
  };
  BR.morale = (t, adj) => { const ml = t.ml || 7; if (ml >= 12) return { ok: true, r: 0, text: 'Morale 12: never breaks' }; const a = R.die(6), b = R.die(6), r = a + b; const ok = r <= ml + (adj | 0); return { ok, r, text: 'morale 2d6 = ' + r + ' vs ' + (ml + (adj | 0)) + (ok ? ' ✓ stands' : ' ✗ breaks') }; };
  BR.reaction = chaMod => { const r = R.die(6) + R.die(6) + (chaMod | 0); return { r, res: r <= 2 ? 'Immediate attack' : r <= 7 ? 'Unfavorable' : r <= 11 ? 'Favorable' : 'Very favorable' }; };

  /* ---------- exploration: searching and listening ---------- */
  BR.secretRange = t => { let r = 1; if (t.abil && (t.abil.int | 0) >= 15) r = 2; if (t.race === 'elf') r += 1; return r; };
  BR.trapFind = t => { const th = BR.thief(t); const thiefPct = th ? th.find(a => a.n === 'Remove Traps').v : 0; const dw = t.race === 'dwarf' ? 2 : 1; return { pct: thiefPct, d6: dw, best: thiefPct / 100 > dw / 6 ? 'thief' : 'd6' }; };
  BR.listenFind = t => { const th = BR.thief(t); return th ? { pct: th.find(a => a.n === 'Listen').v } : { d6: 1 }; };

  /* ---------- weapons & attacks ---------- */
  BR.weaponDef = n => D.weapons.find(w => w.n === n);
  BR.weapons = t => {
    if (!(t.kind === 'pc' && t.sys === 'bf')) return (t.attacks || []).map(a => ({ n: a.n, dmg: a.dmg, cnt: a.cnt || 1, note: a.note, natural: true }));
    const ws = (t.items || []).filter(i => i.kind === 'weapon').map(i => {
      const d = BR.weaponDef(i.base || i.n) || {}; return Object.assign({}, d, { n: i.n, id: i.id, dmg: i.dmg || d.dmg, plus: i.plus | 0 });
    });
    ws.push({ n: 'Punch', dmg: '1d3', unarmed: true, sub: true });
    return ws;
  };
  BR.isMissile = w => !!(w.bow);
  BR.canCharge = w => !!w && (w.natural || /spear|lance|pole ?arm|polearm|halberd|pike|glaive|trident/i.test((w.base || '') + ' ' + (w.n || '')));
  BR.rangeBand = (w, ft) => { const r = w.bow || w.thrown; if (!r) return null; return ft <= r[0] ? { m: 1, n: 'short' } : ft <= r[1] ? { m: 0, n: 'medium' } : ft <= r[2] ? { m: -2, n: 'long' } : null; };
  // o: {dist, mode:'melee'|'throw'|'missile', behind, sneak, charge, sub, adj}
  BR.attack = (att, w, tgt, o) => {
    o = o || {}; att = clone(att); tgt = clone(tgt);
    const pc = att.kind === 'pc' && att.sys === 'bf';
    let bonus = BR.ab(att); const parts = ['AB ' + BR.sg(BR.ab(att))];
    const missile = o.mode === 'missile' || o.mode === 'throw';
    if (pc) {
      const m = missile ? BR.mod(att.abil.dex) : BR.mod(att.abil.str);
      if (m) { bonus += m; parts.push((missile ? 'DEX ' : 'STR ') + BR.sg(m)); }
      if (missile && att.race === 'halfling') { bonus += 1; parts.push('halfling +1'); }
    }
    if (missile && o.band) { bonus += o.band.m; if (o.band.m) parts.push(o.band.n + ' range ' + BR.sg(o.band.m)); }
    if (missile && o.engaged) { bonus -= 5; parts.push('engaged −5'); }
    if (w.plus) { bonus += w.plus; parts.push('magic ' + BR.sg(w.plus)); }
    if (o.sneak) { bonus += 4; parts.push('sneak attack +4'); } else if (o.behind) { bonus += 2; parts.push('from behind +2'); }
    if (o.charge) { bonus += 2; parts.push('charge +2'); }
    if (o.sub && !w.unarmed) { bonus -= 4; parts.push('flat of the blade −4'); }
    if (hasC(att, 'Blessed')) { bonus += cv(att, 'Blessed'); parts.push('bless +' + cv(att, 'Blessed')); }
    if (hasC(att, 'Bane')) { bonus -= cv(att, 'Bane'); parts.push('bane −' + cv(att, 'Bane')); }
    if (hasC(att, 'Diseased')) { bonus -= 2; parts.push('diseased −2'); }
    if (hasC(att, 'Cursed')) { bonus -= 4; parts.push('cursed −4'); }
    if (hasC(tgt, 'Invisible') && !hasC(att, 'See Invisible') && !hasC(att, 'True Seeing')) { bonus -= hasC(att, 'Detect Magic') ? 2 : 4; parts.push('invisible target ' + (hasC(att, 'Detect Magic') ? '−2' : '−4')); }
    if ((att.conds || []).some(c => c.n === 'Blinded')) { bonus -= 4; parts.push('blinded −4'); }
    if (o.adj) { bonus += o.adj; parts.push('other ' + BR.sg(o.adj)); }
    let ac = BR.acOf(tgt) + BR.acMods(tgt);
    if (tgt.race === 'halfling' && !missile && (att.sz || 1) > 1) ac += 2;
    if ((tgt.conds || []).some(c => c.n === 'Magic Shield')) ac += missile ? 3 : 0; // +3 melee already in acOf; missiles get +6
    if ((tgt.conds || []).some(c => ['Asleep', 'Paralyzed', 'Unconscious', 'Held'].includes(c.n))) ac = Math.min(ac, 0);
    const mi = (tgt.conds || []).find(c => c.n === 'Mirror Image');
    if (mi && mi.v > 0 && !o.area) { mi.v--; if (!mi.v) tgt.conds = tgt.conds.filter(c => c.n !== 'Mirror Image'); return { att, tgt, hit: false, dmg: 0, head: att.name + ' → ' + tgt.name + ' · ' + w.n + ': strikes a figment', lines: ['The attack strikes one of ' + tgt.name + '\'s mirror images, which vanishes (' + mi.v + ' left).'], roll: 0 }; }
    if (missile && hasC(tgt, 'Missile Ward') && !w.plus && !w.magic && !w.natural) return { att, tgt, hit: false, dmg: 0, head: att.name + ' → ' + tgt.name + ' · ' + w.n + ': warded off', lines: ['Protection from normal missiles turns the ' + (w.n || 'missile') + ' aside.'], roll: 0 };
    const r = R.die(20), total = r + bonus, hit = r === 20 ? true : r === 1 ? false : total >= ac;
    const lines = ['d20 ' + r + ' ' + parts.join(', ') + ' = ' + total + ' vs AC ' + ac + (r === 20 ? ' (natural 20)' : r === 1 ? ' (natural 1)' : '')];
    let dmg = 0;
    if (hit) {
      let expr = w.dmg; if (w.two_dmg && o.twoHand) expr = w.two_dmg;
      const d = BR.roll(expr); let amt = d.total, dl = d.text;
      if (pc && (!missile || o.mode === 'throw' || w.strdmg)) { const sm = BR.mod(att.abil.str); if (sm) { amt += sm; dl += ' ' + BR.sg(sm) + ' STR'; } }
      if (w.plus) { amt += w.plus; dl += ' ' + BR.sg(w.plus) + ' magic'; }
      if ((att.conds || []).some(c => c.n === 'Striking')) { const s = R.die(6); amt += s; dl += ' +' + s + ' striking'; }
      if (o.sneak || o.charge) { amt *= 2; dl += ' ×2'; }
      if (o.sub || w.sub) { amt = Math.floor(amt / (w.unarmed ? 1 : 2)); dl += w.unarmed ? ' (subduing)' : ' ÷2 (subduing)'; }
      amt = Math.max(1, amt); dmg = amt; lines.push('Damage ' + dl + ' = ' + amt);
      if (tgt.magicOnly && !w.plus && !w.natural) { lines.push(tgt.name + ' can only be harmed by magic weapons: no effect.'); dmg = 0; }
      else if (tgt.silverOnly && !w.plus && !w.silver && !w.natural) { lines.push(tgt.name + ' can only be harmed by silver or magic weapons: no effect.'); dmg = 0; }
      if (dmg) BR.damage(tgt, dmg, lines, { sub: o.sub || w.sub });
    }
    const head = att.name + ' → ' + tgt.name + ' · ' + w.n + ': ' + (hit ? (dmg ? 'hit for ' + dmg : 'hit') : 'miss');
    return { att, tgt, hit, dmg, head, lines, roll: r };
  };
  // Apply damage; o.sub for subduing damage. Default rule: 0 HP is death. Optional table rule 'save' (save vs. Death Ray).
  BR.deathRule = 'dead';
  BR.damage = (t, amt, lines, o) => {
    o = o || {}; lines = lines || [];
    if (t.dead || amt <= 0) return lines;
    if (o.sub) t.subDmg = (t.subDmg | 0) + amt; else t.killDmg = (t.killDmg | 0) + amt;
    if ((t.conds || []).some(c => c.n === 'Asleep')) { t.conds = t.conds.filter(c => c.n !== 'Asleep'); lines.push(t.name + ' wakes up.'); }
    const was = t.hp | 0;
    t.hp = was - amt;
    if (t.hp <= 0 && t.kind === 'pc' && BR.deathRule === 'down' && !((t.subDmg | 0) > 0 && (t.killDmg | 0) < (t.maxHp | 0) && !t.knocked && was > 0)) {
      // house rule: unconscious at 0 HP, bleeding 1 HP a round, dead at -10
      if (t.hp <= -10) { t.hp = -10; t.dead = true; remC(t, 'Dying'); remC(t, 'Stable'); lines.push(t.name + ' falls to -10 HP and is dead.'); return lines; }
      const wasDown = was <= 0;
      remC(t, 'Stable'); addC(t, 'Dying'); addC(t, 'Unconscious');
      if (t.spells) t.spells.prep = (t.spells.prep || []).map(p => Object.assign(p, { used: true }));
      lines.push(wasDown ? t.name + ' is hit while down: ' + t.hp + ' HP, still bleeding.' : t.name + ' falls unconscious at ' + t.hp + ' HP and is bleeding (loses 1 HP a round, dies at -10). Bind their wounds or heal them.');
      return lines;
    }
    if (t.hp <= 0) {
      t.hp = 0;
      if ((t.subDmg | 0) > 0 && (t.killDmg | 0) < (t.maxHp | 0) && !t.knocked) { t.knocked = true; addC(t, 'Unconscious'); lines.push(t.name + ' is knocked out (subdued): wakes with 1 HP in 1d4 turns.'); return lines; }
      if (t.kind === 'pc' && BR.deathRule === 'save' && !(t.conds || []).some(c => c.n === 'Dying')) {
        const sv = BR.save(t, 0);
        lines.push(t.name + ' falls · ' + sv.text);
        if (sv.ok) { addC(t, 'Dying'); addC(t, 'Unconscious'); lines.push(t.name + ' clings to life for 2d10 rounds: bind their wounds or heal them in time.'); if (t.spells) t.spells.prep = (t.spells.prep || []).map(p => Object.assign(p, { used: true })); return lines; }
      }
      t.dead = true; lines.push(t.kind === 'pc' ? t.name + ' is dead.' : t.name + ' is slain.');
    }
    return lines;
  };
  BR.heal = (t, amt) => { if (t.dead) return 0; if ((t.hp | 0) < 0) t.hp = 0; remC(t, 'Stable'); const b = t.hp | 0; t.hp = Math.min(t.maxHp, b + amt); if (t.hp > 0) { remC(t, 'Dying'); remC(t, 'Unconscious'); t.knocked = false; } if (t.hp >= t.maxHp) { t.subDmg = 0; t.killDmg = 0; } return t.hp - b; };
  function addC(t, n) { t.conds = t.conds || []; if (!t.conds.some(c => c.n === n)) t.conds.push({ n }); }
  function remC(t, n) { t.conds = (t.conds || []).filter(c => c.n !== n); }
  BR.addC = addC; BR.remC = remC;
  // house rule bleeding: one HP a round while Dying and not yet stable
  BR.bleed = t => { if (BR.deathRule !== 'down' || t.dead || !(t.conds || []).some(c => c.n === 'Dying') || (t.conds || []).some(c => c.n === 'Stable')) return ''; t.hp = (t.hp | 0) - 1; if (t.hp <= -10) { t.hp = -10; t.dead = true; remC(t, 'Dying'); return t.name + ' bleeds out and dies.'; } return t.name + ' bleeds: ' + t.hp + ' HP.'; };
  BR.down = t => t.dead || (t.conds || []).some(c => ['Unconscious', 'Dying', 'Asleep', 'Paralyzed', 'Petrified'].includes(c.n)) || (t.hp | 0) <= 0;

  /* ---------- turning undead ---------- */
  BR.undeadCol = t => {
    const n = (t.mk || t.name || '').replace(/^bf:/, '');
    const i = BR.TURN_COLS.findIndex(c => new RegExp('^' + c, 'i').test(n));
    if (i >= 0) return i;
    if (!t.undead) return -1;
    const hd = Math.floor(t.hd || 1); return Math.max(0, Math.min(8, hd - 1));
  };
  BR.turnUndead = (cleric, undead) => {
    const l = BR.lvl(cleric), row = BR.TURN[l - 1], r = R.die(20);
    const groups = undead.map(u => ({ u, col: BR.undeadCol(u) })).filter(g => g.col >= 0).sort((a, b) => a.col - b.col || (a.u.hd || 1) - (b.u.hd || 1));
    const lines = ['d20 = ' + r]; let pool = null, failed = false; const out = [];
    let dmgRoll = null;
    for (const g of groups) {
      const need = row[g.col];
      if (failed) break;
      if (need === N || (need > 1 && need < 99 && r < need)) { failed = true; lines.push(BR.TURN_COLS[g.col] + ': ' + (need === N ? 'cannot be turned at this level' : 'needed ' + need + ', failed')); break; }
      if (pool === null) { const a = R.die(6), b = R.die(6); pool = a + b; lines.push('2d6 Hit Dice affected: ' + pool); }
      const hd = Math.max(1, Math.floor(g.u.hd || 1));
      if (pool < hd && out.length) { lines.push('Not enough power left for ' + g.u.name + '.'); break; }
      pool -= hd;
      if (need === 99) { if (dmgRoll === null) { let s = 0; for (let i = 0; i < l; i++) s += R.die(8); dmgRoll = s; lines.push('Damage to undead: ' + l + 'd8 = ' + s); } out.push({ id: g.u.id, kind: 'D', dmg: dmgRoll }); }
      else out.push({ id: g.u.id, kind: 'T' });
    }
    if (!groups.length) lines.push('No undead in sight.');
    return { r, lines, out, failed };
  };

  /* ---------- spells ---------- */
  BR.spell = n => D.spells.find(s => s.n.toLowerCase() === String(n).toLowerCase());
  BR.spellLevel = (s, t) => { const c = C(t).caster; return c ? s.cls[c] : null; };
  BR.spellsFor = (t, lv) => D.spells.filter(s => { const c = C(t).caster; return c && s.cls[c] === lv; });
  // How long a spell lasts, in minutes of game time (a round is 10 seconds, a turn 10 minutes); null = instantaneous, permanent or special
  BR.durMin = (dur, l) => {
    const d = String(dur || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim(); l = Math.max(1, l | 0);
    const U = { round: 1 / 6, turn: 10, minute: 1, hour: 60, day: 1440, year: 525600 }, u = w => U[String(w).replace(/s$/, '')];
    const dice = (n, s) => { let t = 0; for (let i = 0; i < (+n || 1); i++) t += R.die(+s); return t; };
    let m;
    if ((m = /^level\s*\+\s*(\d*)d(\d+)\s*(round|turn|minute|hour)s?/.exec(d))) return (l + dice(m[1], m[2])) * u(m[3]);
    if ((m = /^(\d*)d(\d+)\s*(round|turn|minute|hour|day)s?/.exec(d))) return dice(m[1], m[2]) * u(m[3]);
    if ((m = /^(\d+)\s*(round|turn|minute|hour|day|year)s?\s*(?:\/|per)\s*(\d+)\s*levels?/.exec(d))) return Math.max(1, Math.floor(l / +m[3])) * +m[1] * u(m[2]);
    if ((m = /^(\d+)\s*(round|turn|minute|hour|day|year)s?\s*(?:\/|per)\s*level/.exec(d))) return +m[1] * l * u(m[2]);
    if ((m = /^(\d+)\s*(round|turn|minute|hour|day|year)s?\s*\+\s*(\d+)\s*\/\s*level/.exec(d))) return (+m[1] + +m[3] * l) * u(m[2]);
    if ((m = /^(\d+)\s*(round|turn|minute|hour|day|year)s?/.exec(d))) return +m[1] * u(m[2]);
    return null;
  };
  // Automated effects. Anything not listed still shows its text, and spells with a duration get a timer.
  // t: how targets are chosen: 'pick' (default), 'self', 'auto' (worked out from the map), 'touch'
  BR.FX = {
    'Cure Light Wounds': { heal: '1d6+1', touch: true, rev: { touchAtk: true, dmg: '1d6+1' } },
    'Cure Serious Wounds': { heal: '2d6', perLvl: 1, touch: true, rev: { touchAtk: true, dmg: '2d6', perLvl: 1 } },
    'Heal': { healAll: true, touch: true, cure: ['Blinded', 'Diseased', 'Feebleminded', 'Poisoned'], rev: { touchAtk: true, harm: true, max: 1 } },
    'Magic Missile': { missiles: true },
    'Fireball': { area: 'lvl', save: 4, half: true, max: 30 }, 'Lightning Bolt': { area: 'lvl', save: 4, half: true, max: 30 }, 'Ice Storm': { area: '5d6', save: 4, half: true, max: 30 },
    'Sleep': { sleep: true, max: 20, dur: true },
    'Hold Person': { cond: 'Held', save: 4, max: 4, dur: true, humanoid: true }, 'Hold Monster': { cond: 'Held', save: 4, max: 4, dur: true },
    'Charm Person': { cond: 'Charmed', save: 4, max: 1, humanoid: true }, 'Charm Monster': { cond: 'Charmed', save: 4, max: 6 },
    'Charm Animal': { charmAnimal: true, max: 20, dur: true },
    'Confusion': { cond: 'Confused', save: 4, max: 18, dur: true },
    'Disintegrate': { kill: true, save: 0, max: 1 }, 'Flesh to Stone': { cond: 'Petrified', save: 2, max: 1, rev: { clear: ['Petrified'], max: 1 } },
    'Feeblemind': { cond: 'Feebleminded', save: 4, max: 1, casterPenalty: 4, rev: { clear: ['Feebleminded'], max: 1 } },
    'Bless': { bless: true, t: 'auto', dur: true, rev: { bless: true, t: 'auto', dur: true } },
    'Shield': { buff: 'Magic Shield', t: 'self', dur: true },
    'Protection from Evil': { buff: 'Protected', max: 1, touch: true, dur: true, rev: { buff: 'Protected', max: 1, touch: true, dur: true } },
    'Protection from Evil 10\' Radius': { buff: 'Protected', max: 1, touch: true, radius: 10, dur: true, rev: { buff: 'Protected', max: 1, touch: true, radius: 10, dur: true } },
    'Protection from Normal Missiles': { buff: 'Missile Ward', t: 'self', dur: true },
    'Striking': { buff: 'Striking', max: 1, touch: true, dur: true },
    'Haste': { buff: 'Hasted', maxLvl: true, dur: true, rev: { cond: 'Slowed', save: 4, maxLvl: true, dur: true } },
    'Invisibility': { buff: 'Invisible', max: 1, touch: true, durMin: 1440 },
    'Invisibility 10\' Radius': { buff: 'Invisible', max: 1, touch: true, radius: 10, dur: true },
    'Darkvision': { buff: 'Darkvision', max: 1, touch: true, dur: true },
    'Fly': { buff: 'Flying', max: 1, touch: true, dur: true }, 'Levitate': { buff: 'Levitating', max: 1, touch: true, dur: true },
    'Resist Cold': { buff: 'Resist Cold', max: 1, touch: true, dur: true }, 'Resist Fire': { buff: 'Resist Fire', max: 1, touch: true, dur: true },
    'Water Breathing': { buff: 'Water Breathing', max: 12, touch: true, dur: true },
    'True Seeing': { buff: 'True Seeing', max: 1, touch: true, dur: true }, 'Detect Invisible': { buff: 'See Invisible', t: 'self', dur: true },
    'Mirror Image': { mirror: true, t: 'self', dur: true },
    'Remove Fear': { clear: ['Frightened', 'Panicked'], max: 1, touch: true, rev: { cond: 'Fleeing', save: 4, max: 1, durMin: 20, hdImmune: 6 } },
    'Cure Blindness': { clear: ['Blinded'], max: 1, touch: true, rev: { touchAtk: true, cond: 'Blinded' } },
    'Cure Disease': { clear: ['Diseased'], max: 1, touch: true, rev: { touchAtk: true, cond: 'Diseased', durDice: '1d10 days' } },
    'Neutralize Poison': { clear: ['Poisoned'], max: 1, touch: true, rev: { touchAtk: true, save: 0, saveKind: 'poison', kill: true } },
    'Remove Curse': { clear: ['Cursed'], max: 1, touch: true, rev: { cond: 'Cursed', save: 4, max: 1 } },
    'Restoration': { restore: true, max: 1, touch: true },
    'Raise Dead': { raise: true, max: 1, touch: true, dead: true, rev: { touchAtk: true, slay: true } },
    'Dispel Magic': { dispel: true, max: 12 },
    'Death Spell': { deathSpell: true, max: 30 },
    'Cloudkill': { cloudkill: true, max: 30 },
    'Web': { web: true, max: 12, dur: true },
    'Silence 15\' Radius': { cond: 'Silenced', save: 4, max: 12, dur: true, willing: true },
    'Light': { light: true, max: 1, dur: true, rev: { dark: true, max: 1, dur: true } },
    'Continual Light': { light: true, cont: true, max: 1, dur: true, rev: { dark: true, cont: true, max: 1, dur: true } },
    'Find Traps': { findTraps: true, t: 'self', dur: true },
    'Detect Magic': { detectMagic: true, t: 'self', dur: true },
    'Spiritual Hammer': { summon: 'hammer', t: 'self', dur: true },
    'Sticks to Snakes': { summon: 'snakes', t: 'self', dur: true },
    'Animate Dead': { animate: true, max: 20, dead: true },
    'Insect Plague': { summon: 'swarms', t: 'self', dur: true },
    'Conjure Elemental': { summon: 'elemental', t: 'self' },
    'Invisible Stalker': { summon: 'stalker', t: 'self' }
  };
  BR.missiles = l => Math.min(5, 1 + Math.floor((l - 1) / 3));

  /* ---------- characters ---------- */
  BR.maxHp1 = false; // house rule: maximum hit points at first level
  BR.rollHp = (t, first) => { const d = BR.hdDie(t); const r = first && BR.maxHp1 ? d : R.die(d); return { r, hp: Math.max(1, r + BR.mod(t.abil.con)), d }; };
  BR.newItem = (o) => Object.assign({ id: Math.random().toString(36).slice(2, 9), qty: 1 }, o);
  BR.buildPC = g => {
    const t = {
      sys: 'bf', kind: 'pc', side: 'party', name: g.name || 'Adventurer', owner: g.owner || '', color: g.color || '#3fa796',
      race: g.race, cls: g.cls, level: 1, xp: 0, dv: (BR.RACES[g.race] || {}).dv || 0, abil: Object.assign({}, g.abil), hp: g.hp, maxHp: g.hp, hpRolls: [g.hp],
      items: (g.items || []).map(i => BR.newItem(i)), gold: g.gold | 0, langs: g.langs || '',
      spells: { book: (g.book || []).slice(), prep: [] }, notes: g.notes || '', alignment: g.alignment || '',
      speed: 40, x: 1, y: 1, sz: g.race === 'halfling' ? 1 : 1, conds: [], dead: false, ts: R.freshTs(), conc: null, tmp: 0, pb: 0, saves: [],
      glyph: (g.name || 'A').replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).map(s => s[0]).join('').slice(0, 2).toUpperCase() || 'A'
    };
    BR.refresh(t);
    return t;
  };
  BR.levelUp = t => {
    const c = C(t), l = BR.lvl(t); if (l >= 20) return null;
    let gain;
    if (l + 1 <= 9) gain = BR.rollHp(t).hp; else gain = c.after9;
    t.level = l + 1; t.maxHp += gain; t.hp += gain; (t.hpRolls = t.hpRolls || []).push(gain);
    BR.refresh(t);
    return gain;
  };
  BR.monster = (i, o) => {
    const m = D.monsters[i]; o = o || {};
    let hp; if (o.rollHp === false) { const mm = /^(\d+)d8([+-]\d+)?$/.exec(m.hp); hp = mm ? Math.max(1, Math.round(+mm[1] * 4.5) + (+(mm[2] || 0))) : BR.roll(m.hp).total; } else hp = Math.max(1, BR.roll(m.hp).total);
    const undead = /\bundead\b/i.test(m.desc.slice(0, 400)) || /^(Skeleton|Zombie|Ghoul|Wight|Wraith|Mummy|Spectre|Vampire|Ghost|Shadow)/.test(m.n);
    return {
      sys: 'bf', kind: 'monster', side: 'enemy', mi: i, mk: 'bf:' + m.n, name: o.name || m.n, color: '#c9483b',
      hp, maxHp: hp, ac: m.ac, ab: m.ab, hd: m.hd, ml: m.ml, xp: m.xp, svAs: m.sv, attacks: clone(m.atk), speed: m.mv || 40, fly: +((/Fly\s*(\d+)/i.exec(m.mvs || '') || [])[1] || 0),
      magicOnly: m.magic, silverOnly: m.silver, undead, notes: [m.na + ' · ' + m.dmgs, 'Movement ' + m.mvs + ' · Save as ' + m.svs + ' · Morale ' + m.mls + ' · XP ' + m.xp + (m.tt ? ' · Treasure ' + m.tt : '')],
      sz: 1, x: 0, y: 0, conds: [], dead: false, ts: R.freshTs(), conc: null, tmp: 0, pb: 0, saves: [],
      abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, resist: [], imm: [], vul: [],
      glyph: m.n.replace(/[^A-Za-z ,]/g, '').split(/[\s,]+/).filter(Boolean).map(s => s[0]).join('').slice(0, 2).toUpperCase()
    };
  };
  // rest: a night's sleep restores 1 HP (2 with full bedrest) and spell slots
  BR.nightRest = (t, bedrest) => { if (t.dead) return 0; const g = BR.heal(t, bedrest ? 2 : 1); if (t.spells) t.spells.prep = (t.spells.prep || []).map(p => Object.assign(p, { used: false })); return g; };

  /* ---------- treasure (Part 7: Treasure Types, gems, jewelry, magic items) ---------- */
  const pick = (tab, r) => { r = r == null ? R.die(100) : r; for (const [hi, v] of tab) if (r <= hi) return v; return tab[tab.length - 1][1]; };
  const rollN = e => { if (e == null) return 0; if (typeof e === 'number') return e; const m = /^(\d*)d(\d+)(?:x([\d,]+))?$/.exec(String(e).replace(/\s/g, '')); if (!m) return +e || 0; let t = 0; for (let i = 0; i < (+m[1] || 1); i++) t += R.die(+m[2]); return t * (m[3] ? +m[3].replace(/,/g, '') : 1); };
  const pc = p => R.die(100) <= p;
  // [cp, sp, ep, gp, pp] as [chance %, dice]; coins in lair & unguarded tables are hundreds. g = gems, j = jewelry, m = magic
  const LAIR = {
    A: { c: [[50, '5d6'], [60, '5d6'], [40, '5d4'], [70, '10d6'], [50, '1d10']], g: [50, '6d6'], j: [50, '6d6'], m: [30, [['any', 3]]] },
    B: { c: [[75, '5d10'], [50, '5d6'], [50, '5d4'], [50, '3d6'], null], g: [25, '1d6'], j: [25, '1d6'], m: [10, [['weapArm', 1]]] },
    C: { c: [[60, '6d6'], [60, '5d4'], [30, '2d6'], null, null], g: [25, '1d4'], j: [25, '1d4'], m: [15, [['any', '1d2']]] },
    D: { c: [[30, '4d6'], [45, '6d6'], null, [90, '5d8'], null], g: [30, '1d8'], j: [30, '1d8'], m: [20, [['any', '1d2'], ['potion', 1]]] },
    E: { c: [[30, '2d8'], [60, '6d10'], [50, '3d8'], [50, '4d10'], null], g: [10, '1d10'], j: [10, '1d10'], m: [30, [['any', '1d4'], ['scroll', 1]]] },
    F: { c: [null, [40, '3d8'], [50, '4d8'], [85, '6d10'], [70, '2d8']], g: [20, '2d12'], j: [10, '1d12'], m: [35, [['noWeap', '1d4'], ['potion', 1], ['scroll', 1]]] },
    G: { c: [null, null, null, [90, '4d6x10'], [75, '5d8']], g: [25, '3d6'], j: [25, '1d10'], m: [50, [['any', '1d4'], ['scroll', 1]]] },
    H: { dragon: true, c: [[0, '8d10'], [0, '6d10x10'], [0, '3d10x10'], [0, '5d8x10'], [0, '9d8']], g: [0, '1d100'], j: [0, '10d4'], m: [0, [['any', '1d4'], ['potion', 1], ['scroll', 1]]] },
    I: { c: [null, null, null, null, [80, '3d10']], g: [50, '2d6'], j: [50, '2d6'], m: [15, [['any', 1]]] },
    J: { c: [[45, '3d8'], [45, '1d8'], null, null, null] },
    K: { c: [null, [90, '2d10'], [35, '1d8'], null, null] },
    L: { g: [50, '1d4'] },
    M: { c: [null, null, null, [90, '4d10'], [90, '2d8x10']], g: [55, '5d4'], j: [45, '2d6'] },
    N: { m: [40, [['potion', '2d4']]] },
    O: { m: [50, [['scroll', '1d4']]] }
  };
  const INDIV = { // pieces, not hundreds
    P: { c: [[100, '3d8'], null, null, null, null] }, Q: { c: [null, [100, '3d6'], null, null, null] }, R: { c: [null, null, [100, '2d6'], null, null] },
    S: { c: [null, null, null, [100, '2d4'], null] }, T: { c: [null, null, null, null, [100, '1d6']] },
    U: { c: [[50, '1d20'], [50, '1d20'], null, [25, '1d20'], null], g: [5, '1d4'], j: [5, '1d4'], m: [2, [['any', 1]]] },
    V: { c: [null, [25, '1d20'], [25, '1d20'], [50, '1d20'], [25, '1d20']], g: [10, '1d4'], j: [10, '1d4'], m: [5, [['any', 1]]] }
  };
  const UNG = { // unguarded treasure by dungeon level (coins in hundreds)
    1: { c: [[75, '1d8'], [50, '1d6'], [25, '1d4'], [7, '1d4'], [1, '1d4']], g: [7, '1d4'], j: [3, '1d4'], m: [2, [['any', 1]]] },
    2: { c: [[50, '1d10'], [50, '1d8'], [25, '1d6'], [20, '1d6'], [2, '1d4']], g: [10, '1d6'], j: [7, '1d4'], m: [5, [['any', 1]]] },
    3: { c: [[30, '2d6'], [50, '1d10'], [25, '1d8'], [50, '1d6'], [4, '1d4']], g: [15, '1d6'], j: [7, '1d6'], m: [8, [['any', 1]]] },
    4: { c: [[20, '3d6'], [50, '2d6'], [25, '1d10'], [50, '2d6'], [8, '1d4']], g: [20, '1d8'], j: [10, '1d6'], m: [12, [['any', 1]]] },
    6: { c: [[15, '4d6'], [50, '3d6'], [25, '1d12'], [70, '2d8'], [15, '1d4']], g: [30, '1d8'], j: [15, '1d6'], m: [16, [['any', 1]]] },
    8: { c: [[10, '5d6'], [50, '5d6'], [25, '2d8'], [75, '4d6'], [30, '1d4']], g: [40, '1d8'], j: [30, '1d8'], m: [20, [['any', 1]]] }
  };
  BR.COINS = ['cp', 'sp', 'ep', 'gp', 'pp']; BR.COIN_GP = { cp: .01, sp: .1, ep: .5, gp: 1, pp: 5 };
  const GEM_ROWS = [['Ornamental', 10], ['Semiprecious', 50], ['Fancy', 100], ['Precious', 500], ['Gem', 1000], ['Jewel', 5000]];
  const GEM_NAMES = [[5, 'Alexandrite'], [12, 'Amethyst'], [20, 'Aventurine'], [30, 'Chlorastrolite'], [40, 'Diamond'], [43, 'Emerald'], [48, 'Fire Opal'], [57, 'Fluorospar'], [63, 'Garnet'], [68, 'Heliotrope'], [78, 'Malachite'], [88, 'Rhodonite'], [91, 'Ruby'], [95, 'Sapphire'], [100, 'Topaz']];
  const JEWEL_NAMES = [[6, 'Anklet'], [12, 'Belt'], [14, 'Bowl'], [21, 'Bracelet'], [27, 'Brooch'], [32, 'Buckle'], [37, 'Chain'], [40, 'Choker'], [42, 'Circlet'], [47, 'Clasp'], [51, 'Comb'], [52, 'Crown'], [55, 'Cup'], [62, 'Earring'], [65, 'Flagon'], [68, 'Goblet'], [73, 'Knife'], [77, 'Letter Opener'], [80, 'Locket'], [82, 'Medal'], [89, 'Necklace'], [90, 'Plate'], [95, 'Pin'], [96, 'Scepter'], [99, 'Statuette'], [100, 'Tiara']];
  BR.gem = () => {
    let row = pick([[20, 0], [45, 1], [75, 2], [95, 3], [100, 4]]); const adj = R.die(6) + R.die(6); let mult = 1;
    if (adj === 2) row = Math.max(0, row - 1); else if (adj === 3) mult = .5; else if (adj === 4) mult = .75; else if (adj === 10) mult = 1.5; else if (adj === 11) mult = 2; else if (adj === 12) row = Math.min(5, row + 1);
    const val = Math.round(GEM_ROWS[row][1] * mult);
    return { n: pick(GEM_NAMES) + ' (' + GEM_ROWS[row][0].toLowerCase() + ')', val };
  };
  BR.jewel = () => { let v = 0; for (let i = 0; i < 2; i++) v += R.die(8); return { n: pick(JEWEL_NAMES), val: v * 100 }; };
  // ---- magic items ----
  const MW_TYPES = [[2, 'Great Axe'], [9, 'Battle Axe'], [11, 'Hand Axe'], [19, 'Shortbow'], [27, 'Shortbow Arrow'], [31, 'Longbow'], [35, 'Longbow Arrow'], [43, 'Light Quarrel'], [47, 'Heavy Quarrel'], [59, 'Dagger'], [65, 'Shortsword'], [79, 'Longsword'], [81, 'Scimitar'], [83, 'Two-Handed Sword'], [86, 'Warhammer'], [94, 'Mace'], [95, 'Maul'], [96, 'Pole Arm'], [97, 'Sling Bullet'], [100, 'Spear']];
  const ENEMY = ['Dragons', 'Enchanted', 'Lycanthropes', 'Regenerators', 'Spell Users', 'Undead'];
  const ABILITY = [[9, 'Casts Light on Command'], [11, 'Charm Person'], [12, 'Drains Energy'], [16, 'Flames on Command'], [19, 'Locate Objects'], [20, 'Wishes']];
  const weaponDef = n => (D.weapons || []).find(w => w.n.toLowerCase() === n.toLowerCase()) || (D.weapons || []).find(w => w.n.toLowerCase().startsWith(n.toLowerCase().split(' ')[0]));
  const ammoDef = n => (D.ammo || []).find(a => n.toLowerCase().includes(a.n.toLowerCase().replace(/s$/, '')) || a.n.toLowerCase().includes(n.toLowerCase().split(' ')[0]));
  function magicWeapon() {
    const base = pick(MW_TYPES), missile = /Arrow|Quarrel|Bullet/.test(base);
    let note = [], plus, cursed = false, ability = false;
    const bonusRoll = () => { const r = R.die(100); if (missile) return r <= 46 ? [1] : r <= 58 ? [2] : r <= 64 ? [3] : r <= 82 ? [1, 2] : r <= 94 ? [1, 3] : r <= 98 ? [-1] : [-2]; return r <= 40 ? [1] : r <= 50 ? [2] : r <= 55 ? [3] : r <= 57 ? [4] : r <= 58 ? [5] : r <= 75 ? [1, 2] : r <= 85 ? [1, 3] : r <= 95 ? ['again'] : r <= 98 ? [-1] : [-2]; };
    let b = bonusRoll(); while (b[0] === 'again') { ability = true; b = bonusRoll(); }
    plus = b[0]; if (plus < 0) { cursed = true; ability = false; }
    if (b.length > 1) note.push('+' + b[1] + ' vs. ' + ENEMY[R.die(6) - 1]);
    if (ability) note.push(pick(ABILITY, R.die(20)));
    const name = base + ' ' + (plus > 0 ? '+' : '') + plus + (note.length ? ' (' + note.join('; ') + ')' : '');
    if (missile) { const qty = rollN('2d6'); const ad = ammoDef(base) || {}; return { n: name + ' ×' + qty, cursed, data: Object.assign({}, ad, { kind: 'ammo', n: base + ' ' + (plus > 0 ? '+' : '') + plus, plus, qty, note: note.join('; '), magic: true }) }; }
    const wd = weaponDef(base) || {};
    return { n: name, cursed, data: Object.assign({}, wd, { kind: 'weapon', base: wd.n || base, n: base + ' ' + (plus > 0 ? '+' : '') + plus, plus, note: note.join('; '), magic: true }) };
  }
  function magicArmor() {
    const base = pick([[9, 'Leather Armor'], [28, 'Chain Mail'], [43, 'Plate Mail'], [100, 'Shield']]); const r = R.die(100);
    let plus = r <= 50 ? 1 : r <= 80 ? 2 : r <= 90 ? 3 : null, cursed = false, fakeAC11 = false;
    if (plus === null) { cursed = true; if (r >= 96) { fakeAC11 = true; plus = 1; } else { const r2 = R.die(100); plus = -(r2 <= 50 ? 1 : r2 <= 80 ? 2 : 3); } }
    const ad = (D.armor || []).find(a => a.n.toLowerCase() === base.toLowerCase()) || {};
    const data = Object.assign({}, ad, { kind: 'armor', n: base + ' ' + (plus > 0 ? '+' : '') + plus, base: ad.n || base, plus: fakeAC11 ? 0 : plus, magic: true });
    if (fakeAC11) { data.ac = base === 'Shield' ? 0 : 11; data.fakePlus = true; }
    return { n: base + ' ' + (plus > 0 ? '+' : '') + plus, cursed, curseNote: fakeAC11 ? 'cursed: it is really AC 11 though it seems +1' : cursed ? 'cursed' : '', data };
  }
  const POTIONS = [[3, 'Clairaudience'], [6, 'Clairvoyance'], [8, 'Cold Resistance'], [11, 'Control Animal'], [13, 'Control Dragon'], [16, 'Control Giant'], [19, 'Control Human'], [22, 'Control Plant'], [25, 'Control Undead'], [32, 'Delusion'], [35, 'Diminution'], [39, 'Fire Resistance'], [43, 'Flying'], [47, 'Gaseous Form'], [51, 'Giant Strength'], [55, 'Growth'], [59, 'Healing'], [63, 'Heroism'], [68, 'Invisibility'], [72, 'Invulnerability'], [76, 'Levitation'], [80, 'Longevity'], [84, 'Mind Reading'], [86, 'Poison'], [89, 'Polymorph Self'], [97, 'Speed'], [100, 'Treasure Finding']];
  const magicPotion = () => { const n = pick(POTIONS); return { n: 'Potion of ' + n, data: { kind: 'gear', n: 'Potion of ' + n, wt: 0.1, potion: n, magic: true } }; };
  const SPELL_LV = [[30, 1], [55, 2], [75, 3], [88, 4], [97, 5], [100, 6]];
  const scrollSpells = (cls, k) => { const out = []; for (let i = 0; i < k; i++) { const lv = pick(SPELL_LV); const L = (D.spells || []).filter(s => s.cls && s.cls[cls] === lv); if (L.length) out.push(L[R.die(L.length) - 1].n); } return out; };
  function magicScroll() {
    const r = R.die(100);
    const sp = (cls, k) => { const list = scrollSpells(cls, k); const who = cls === 'c' ? 'Cleric' : 'Magic-User'; return { n: who + ' scroll: ' + list.join(', '), data: { kind: 'gear', n: who + ' scroll (' + list.length + ' spell' + (list.length > 1 ? 's' : '') + ')', wt: 0.1, scroll: { cls, spells: list }, note: list.join(', '), magic: true } }; };
    if (r <= 3) return sp('c', 1); if (r <= 6) return sp('c', 2); if (r <= 8) return sp('c', 3); if (r <= 9) return sp('c', 4);
    if (r <= 15) return sp('m', 1); if (r <= 20) return sp('m', 2); if (r <= 25) return sp('m', 3); if (r <= 29) return sp('m', 4); if (r <= 32) return sp('m', 5); if (r <= 34) return sp('m', 6); if (r <= 35) return sp('m', 7);
    const n = r <= 40 ? 'Cursed Scroll' : r <= 46 ? 'Scroll of Protection from Elementals' : r <= 56 ? 'Scroll of Protection from Lycanthropes' : r <= 61 ? 'Scroll of Protection from Magic' : r <= 75 ? 'Scroll of Protection from Undead' : r <= 85 ? 'Treasure Map (Treasure Type A)' : r <= 89 ? 'Treasure Map (Treasure Type E)' : r <= 92 ? 'Treasure Map (Treasure Type G)' : 'Treasure Map (1d4 magic items)';
    return { n, cursed: r <= 40, data: { kind: 'gear', n: r <= 40 ? 'Scroll' : n, wt: 0.1, magic: true } };
  }
  const WANDS = [[8, 'Rod of Cancellation'], [13, 'Snake Staff'], [17, 'Staff of Commanding'], [28, 'Staff of Healing'], [30, 'Staff of Power'], [34, 'Staff of Striking'], [35, 'Staff of Wizardry'], [40, 'Wand of Cold'], [45, 'Wand of Enemy Detection'], [50, 'Wand of Fear'], [55, 'Wand of Fireballs'], [60, 'Wand of Illusion'], [65, 'Wand of Lightning Bolts'], [73, 'Wand of Magic Detection'], [79, 'Wand of Paralysis'], [84, 'Wand of Polymorph'], [92, 'Wand of Secret Door Detection'], [100, 'Wand of Trap Detection']];
  function magicWand() {
    const n = pick(WANDS); let charges = null;
    if (/^Wand/.test(n)) charges = rollN('2d10'); else if (/^Staff/.test(n)) charges = rollN('3d10');
    return { n: n + (charges != null ? ' (' + charges + ' charges)' : ''), data: { kind: 'gear', n, wt: /^Staff/.test(n) ? 4 : 1, charges, magic: true } };
  }
  const MISC1 = [[1, ['Blasting', 'G']], [5, ['Blending', 'F']], [13, ['Cold Resistance', 'F']], [17, ['Comprehension', 'E']], [22, ['Control Animal', 'C']], [29, ['Control Human', 'C']], [35, ['Control Plant', 'C']], [37, ['Courage', 'G']], [40, ['Deception', 'F']], [52, ['Delusion', 'A']], [55, ['Djinni Summoning', 'C']], [56, ['Doom', 'G']], [67, ['Fire Resistance', 'F']], [80, ['Invisibility', 'F']], [85, ['Levitation', 'B']], [95, ['Mind Reading', 'C']], [97, ['Panic', 'G']], [100, ['Penetrating Vision', 'D']]];
  const MISC2 = [[7, ['Protection +1', 'F']], [10, ['Protection +2', 'F']], [11, ['Protection +3', 'F']], [14, ['Protection from Energy Drain', 'F']], [20, ['Protection from Scrying', 'F']], [23, ['Regeneration', 'C']], [29, ['Scrying', 'H']], [32, ['Scrying, Superior', 'H']], [39, ['Speed', 'B']], [42, ['Spell Storing', 'C']], [50, ['Spell Turning', 'F']], [69, ['Stealth', 'B']], [72, ['Telekinesis', 'C']], [74, ['Telepathy', 'C']], [76, ['Teleportation', 'C']], [78, ['True Seeing', 'D']], [88, ['Water Walking', 'B']], [99, ['Weakness', 'C']], [100, ['Wishes', 'C']]];
  const FORMS = { // column → [[high, form]]
    A: [[2, 'Bell'], [5, 'Belt'], [13, 'Boots'], [15, 'Bowl'], [28, 'Cloak'], [31, 'Crystal Ball'], [33, 'Drums'], [38, 'Helm'], [43, 'Horn'], [46, 'Lens'], [49, 'Mirror'], [67, 'Pendant'], [100, 'Ring']],
    B: [[25, 'Boots'], [50, 'Pendant'], [100, 'Ring']], C: [[40, 'Pendant'], [100, 'Ring']],
    D: [[17, 'Lens'], [21, 'Mirror'], [50, 'Pendant'], [100, 'Ring']], E: [[40, 'Helm'], [80, 'Pendant'], [100, 'Ring']],
    F: [[7, 'Belt'], [38, 'Cloak'], [50, 'Pendant'], [100, 'Ring']], G: [[17, 'Bell'], [50, 'Drums'], [100, 'Horn']],
    H: [[17, 'Bowl'], [67, 'Crystal Ball'], [100, 'Mirror']]
  };
  function magicMisc() { const [eff, col] = pick(R.die(100) <= 57 ? MISC1 : MISC2); const form = pick(FORMS[col]); const n = form + ' of ' + eff; return { n, cursed: /Weakness|Doom|Delusion/.test(eff), data: { kind: 'gear', n, wt: /Boots|Cloak|Drums|Bowl|Mirror|Crystal/.test(form) ? 2 : 0.1, magic: true } }; }
  const RARE = [[5, 'Bag of Devouring'], [20, 'Bag of Holding'], [32, 'Boots of Traveling and Leaping'], [47, 'Broom of Flying'], [57, 'ELEM'], [59, 'Efreeti Bottle'], [64, 'Flying Carpet'], [81, 'Gauntlets of Ogre Power'], [86, 'Girdle of Giant Strength'], [88, 'Mirror of Imprisonment'], [100, 'Rope of Climbing']];
  const ELEM = ['Bowl of Summoning Water Elementals', 'Brazier of Summoning Fire Elementals', 'Censer of Summoning Air Elementals', 'Crucible of Summoning Metal Elementals', 'Mallet of Summoning Wood Elementals', 'Marble Plate of Summoning Cold Elementals', 'Rod of Summoning Lightning Elementals', 'Stone of Summoning Earth Elementals'];
  function magicRare() { let n = pick(RARE); if (n === 'ELEM') n = ELEM[R.die(8) - 1]; return { n, cursed: n === 'Bag of Devouring', data: { kind: 'gear', n, wt: 1, magic: true } }; }
  BR.magicItem = kind => {
    if (kind === 'potion') return magicPotion(); if (kind === 'scroll') return magicScroll();
    const r = R.die(100);
    if (kind === 'weapArm') return r <= 70 ? magicWeapon() : magicArmor();
    if (kind === 'noWeap') return r <= 12 ? magicArmor() : r <= 40 ? magicPotion() : r <= 79 ? magicScroll() : r <= 86 ? magicWand() : r <= 96 ? magicMisc() : magicRare();
    return r <= 25 ? magicWeapon() : r <= 35 ? magicArmor() : r <= 55 ? magicPotion() : r <= 85 ? magicScroll() : r <= 90 ? magicWand() : r <= 97 ? magicMisc() : magicRare();
  };
  // ---- whole treasures ----
  function rollSpec(spec, hundreds, o) {
    o = o || {}; const out = { coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, gems: [], jewelry: [], magic: [], lines: [] };
    const chanceOf = p => o.dragon ? o.dragonCoin : p;
    (spec.c || []).forEach((cc, i) => { if (!cc) return; if (pc(chanceOf(cc[0]) || (spec.dragon ? 0 : cc[0]))) out.coins[BR.COINS[i]] += rollN(cc[1]) * (hundreds ? 100 : 1); });
    const gj = (sp, fn, list) => { if (!sp) return; const ch = spec.dragon ? o.dragonGem : sp[0]; if (!pc(ch)) return; const n = Math.min(200, rollN(sp[1])); for (let i = 0; i < n; i++) list.push(fn()); };
    gj(spec.g, BR.gem, out.gems); gj(spec.j, BR.jewel, out.jewelry);
    if (spec.m && pc(spec.dragon ? o.dragonGem : spec.m[0])) spec.m[1].forEach(([kind, cnt]) => { const n = rollN(cnt); for (let i = 0; i < n; i++) out.magic.push(BR.magicItem(kind)); });
    return out;
  }
  const merge = (a, b) => { BR.COINS.forEach(k => { a.coins[k] += b.coins[k]; }); a.gems.push(...b.gems); a.jewelry.push(...b.jewelry); a.magic.push(...b.magic); return a; };
  BR.emptyTreasure = () => ({ coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, gems: [], jewelry: [], magic: [], lines: [] });
  // type: a letter A-V; o.hd for dragons (gems/jewelry/magic 5% per hit die), o.age 2-7 for dragon coin chance
  BR.treasure = (type, o) => {
    o = o || {}; type = String(type || '').toUpperCase();
    if (LAIR[type]) { const sp = LAIR[type]; return rollSpec(sp, true, sp.dragon ? { dragon: true, dragonCoin: o.age ? Math.min(85, 35 + (o.age - 2) * 10) : 60, dragonGem: Math.min(100, 5 * (o.hd || 10)) } : {}); }
    if (INDIV[type]) return rollSpec(INDIV[type], false);
    return BR.emptyTreasure();
  };
  BR.unguarded = lvl => { lvl = Math.max(1, lvl | 0); const k = lvl >= 8 ? 8 : lvl >= 6 ? 6 : lvl >= 4 ? 4 : lvl; return rollSpec(UNG[k], true); };
  // A monster's Treasure Type text: "Q, R each; D, K in lair", "U, Lair G and H", "C in Lair", "C x 2", "E + 1d8x1,000 gp", "None", "Special"...
  BR.parseTT = str => {
    const s = String(str || '').trim(), out = { each: [], lair: [], extraGp: '', note: '' };
    if (!s || /^(none|–|-)/i.test(s.replace(/[–\-\s]+/g, ' ').trim()) || /^– *none/i.test(s)) return out;
    const extra = /\+\s*([\dd]+)\s*x\s*([\d,]+)\s*gp/i.exec(s); if (extra) out.extraGp = extra[1] + 'x' + extra[2].replace(/,/g, '');
    const times = /\b([A-V])\s*x\s*(\d)\b/.exec(s);
    const letters = seg => (seg.replace(/\+.*$/, '').match(/\b[A-V]\b/g) || []);
    const segs = s.split(/;|,\s*(?=lair)/i);
    segs.forEach(seg => {
      const L = letters(seg.replace(/\bLair\b/gi, ' ')); if (!L.length) return;
      if (/lair/i.test(seg) && !/each|individual/i.test(seg)) out.lair.push(...L);
      else if (/each|individual/i.test(seg)) out.each.push(...L);
      else L.forEach(x => (x >= 'P' ? out.each : out.lair).push(x));
    });
    const lairOnly = /lair only/i.test(s); if (lairOnly) { out.lair.push(...out.each); out.each = []; }
    if (/^U, Lair/i.test(s)) { out.each = ['U']; out.lair = letters(s.replace(/^U,/, '')); }
    if (times) { for (let i = 1; i < +times[2]; i++) out.lair.push(times[1]); }
    if (!out.each.length && !out.lair.length && !out.extraGp) out.note = s;
    else if (/special|see below|\(/i.test(s)) out.note = s;
    return out;
  };
  BR.treasureValue = t => BR.COINS.reduce((a, k) => a + t.coins[k] * BR.COIN_GP[k], 0) + t.gems.reduce((a, g) => a + g.val, 0) + t.jewelry.reduce((a, g) => a + g.val, 0);
  // Turn a treasure into loot-box contents: gold (coins at their gold value) and items
  BR.treasureLoot = (t, uid) => {
    const items = [], gold = Math.floor(BR.COINS.reduce((a, k) => a + t.coins[k] * BR.COIN_GP[k], 0));
    const coinTxt = BR.COINS.filter(k => t.coins[k]).map(k => t.coins[k].toLocaleString() + ' ' + k);
    const group = (list, word) => { const m = {}; list.forEach(g => { const k = g.n + '|' + g.val; m[k] = (m[k] || 0) + 1; }); Object.keys(m).forEach(k => { const [n, v] = k.split('|'); const q = m[k]; items.push({ id: uid(), n: (q > 1 ? q + ' × ' : '') + n + ' (' + (+v).toLocaleString() + ' gp' + (q > 1 ? ' each' : '') + ')', data: { kind: 'gear', n: n, wt: 0, qty: q, val: +v, note: word + ', worth ' + (+v).toLocaleString() + ' gp' } }); }); };
    group(t.gems, 'Gem'); group(t.jewelry, 'Jewelry');
    t.magic.forEach(mi => items.push({ id: uid(), n: mi.n, data: Object.assign({}, mi.data), cursed: !!mi.cursed, curseNote: mi.curseNote || '' }));
    return { gold, items, coinTxt };
  };
  root.BR = BR;
  if (typeof module !== 'undefined') module.exports = BR;
})(typeof window !== 'undefined' ? window : globalThis);
