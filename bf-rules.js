/* Basic Fantasy RPG 4th Edition rules engine for TrailsNTales.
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
  BR.lvl = t => (t && t.cls === 'classless' && BR.CL && BR.CL.curLv) ? BR.CL.curLv : Math.max(1, Math.min(20, t.level | 0 || 1));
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
  BR.weight = t => (t.items || []).reduce((a, i) => a + (+i.wt || 0) * ((i.qty | 0) || 1) * (i.kind === 'armor' && t.race === 'halfling' ? 0.25 : 1), 0) + (BR.house.classless ? 0 : (t.gold | 0) / 20); // TrailsNTales: money weighs nothing and takes no space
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
  BR.refresh = t => { if (t.kind === 'pc' && t.sys === 'bf') { BR.invFix(t); t.ac = BR.acOf(t); t.speed = BR.speedOf(t); if (t.cls === 'classless' && BR.CL) BR.CL.fix(t); } return t; };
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

  /* ---------- house rules: classless play (skills, three pools) ----------
     No classes or levels: you are your skills and your gear. Every skill has a rank 0-6; a roll is d20 + rank + ability modifier,
     untrained (rank 0) rolls with disadvantage and only penalties count. Pools: Might = STR+DEX, Mettle = CON+CHA (it is the
     character's hit points), Mental = INT+WIS. Skills used well get marked; at a long rest roll d6 per mark, over the rank = +1. */
  BR.CLASSES.classless = { n: 'Adventurer', parts: ['f'], hd: 6, after9: 1, prime: 'str', ab: 'f', armor: 'any', shield: true, weap: 'any', note: 'No class (TrailsNTales): what you can do comes from your skills, and what you wear and carry.' };
  const CL = BR.CL = {};
  CL.RANKS = ['Untrained', 'Novice', 'Apprentice', 'Journeyman', 'Adept', 'Expert', 'Master'];
  const best = (a, b) => t => Math.max(BR.mod(t.abil[a] | 0), BR.mod(t.abil[b] | 0));
  CL.SKILLS = [
    ['Weapons', [['blades', 'Blades', 'str'], ['axes', 'Axes & Hammers', 'str'], ['spears', 'Spears & Polearms', 'str'], ['bows', 'Bows & Crossbows', 'dex'], ['thrown', 'Thrown', 'dex'], ['unarmed', 'Unarmed & Wrestling', 'str']]],
    ['Defense', [['dodge', 'Dodge', 'dex'], ['parry', 'Parry', 'str/dex'], ['block', 'Block', 'str'], ['light', 'Light Armor', null], ['heavy', 'Heavy Armor', null]]],
    ['Saves', [['evade', 'Reflex (Might save)', 'str/dex'], ['endure', 'Resilience (Mettle save)', 'con/cha'], ['resolve', 'Resolve (Mental save)', 'int/wis']]],
    ['Magic', [['destruction', 'Destruction', 'int'], ['restoration', 'Restoration', 'wis'], ['alteration', 'Alteration', 'int'], ['illusion', 'Illusion & Mind', 'int'], ['conjuration', 'Conjuration', 'int'], ['divination', 'Divination', 'wis']]],
    ['Getting around', [['athletics', 'Athletics', 'str'], ['stealth', 'Stealth', 'dex'], ['survival', 'Survival', 'wis'], ['perception', 'Perception', 'wis']]],
    ['Hands and tools', [['locks', 'Locks & Traps', 'dex'], ['sleight', 'Sleight of Hand', 'dex'], ['repair', 'Repair', 'int'], ['healing', 'Healing', 'wis'], ['crafting', 'Crafting', 'int']]],
    ['People and knowledge', [['persuasion', 'Persuasion', 'cha'], ['performance', 'Performance', 'cha'], ['intimidation', 'Intimidation', 'cha'], ['lore', 'Lore', 'int']]]
  ];
  CL.BY = {}; CL.SKILLS.forEach(([g, L]) => L.forEach(([k, n, ab]) => { CL.BY[k] = { k, n, ab, g }; }));
  // what each skill does at the table, in a line (shown when hovering over its name, or tapping it on a phone)
  CL.DESC = {
    blades: 'Attack with daggers, swords and scimitars. Long blades help you parry; daggers and short swords hit hard on someone who doesn\'t see you coming.',
    axes: 'Attack with axes, maces, hammers, clubs and mauls. Axes chew through shields; blunt weapons wear down armor twice as fast.',
    spears: 'Attack with spears, pole arms and staffs. Two-handed spears and pole arms reach an extra square; a staff helps you parry.',
    bows: 'Shoot bows and crossbows. Your Dexterity adds to the roll.',
    thrown: 'Throw daggers, axes, spears and darts, or use a sling.',
    unarmed: 'Punch, grab, pin and wrestle. A good hit can hold a foe in place until they break free.',
    dodge: 'Defend by getting out of the way. +2 more in light or no armor. No gear takes wear.',
    parry: 'Defend by knocking the blow aside with your weapon. The weapon soaks some damage first.',
    block: 'Defend with a shield (+1). The shield soaks some damage first.',
    light: 'Wearing leather and other light armor well: at higher ranks your armor soaks more.',
    heavy: 'Wearing chain and plate well: higher ranks soak more, let you keep your dodge bonus, and ease spellcasting in armor.',
    evade: 'Your Might save: jump clear of a breath weapon, a falling block, a pit opening under you.',
    endure: 'Your Mettle save: shrug off poison, disease, paralysis and turning to stone.',
    resolve: 'Your Mental save: resist charms, fear, sleep and illusions.',
    destruction: 'Magic that hurts: Magic Missile, Fireball, Lightning Bolt. Casting costs Mental.',
    restoration: 'Magic that heals and protects: Cure Wounds, Bless, Remove Fear, Protection from Evil.',
    alteration: 'Magic that changes things: Light, Shield, Knock, Levitate, Fly, Haste.',
    illusion: 'Magic of the mind and senses: Sleep, Charm, Invisibility, Bound Illusion.',
    conjuration: 'Magic that calls things up: Bound Weapon, Bound Companion, Web, raising the dead.',
    divination: 'Magic that finds things out: Detect Magic, Find Traps, Locate Object, Clairvoyance.',
    athletics: 'Climb, swim, jump, run, force a stuck door, hold on when something tries to throw you.',
    stealth: 'Move quietly, hide, sneak up on someone or past a guard.',
    survival: 'Track, forage, find water and shelter, and not get lost in the wilds.',
    perception: 'Spot hidden things: traps, secret doors, ambushes, lies on a face, a sound in the dark.',
    locks: 'Pick locks, find and disarm traps.',
    sleight: 'Pick pockets, palm things, plant an object, cut a purse without being noticed.',
    repair: 'Fix cracked shields, notched weapons and dented armor; restore gear wear.',
    healing: 'First aid: bind wounds and restore a little Mettle, once per wound; stop bleeding.',
    crafting: 'Make and mend things: arrows, tools, traps, simple gear.',
    persuasion: 'Talk people round: haggle, ask a favor, calm a crowd, bluff.',
    performance: 'Play, sing or dance for a crowd: a tavern, a market, a lord\'s hall.',
    intimidation: 'Scare people into backing down, talking, or running away.',
    lore: 'Know things: monsters, history, magic, legends. Also how you learn new spells.'
  };
  CL.MAGIC = ['destruction', 'restoration', 'alteration', 'illusion', 'conjuration', 'divination'];
  CL.RACE_SKILL = { dwarf: 'endure', elf: 'perception', halfling: 'stealth', human: null }; // humans pick any one
  CL.START_RANKS = 10; CL.START_MAX = 2;
  CL.SCHOOL_NAME = { destruction: 'Destruction', restoration: 'Restoration', alteration: 'Alteration', illusion: 'Illusion & Mind', conjuration: 'Conjuration', divination: 'Divination' };
  const MAP = {
Destruction:['Magic Missile','Fireball','Lightning Bolt','Ice Storm','Cloudkill','Wall of Fire','Disintegrate','Death Spell','Blade Barrier','Spiritual Hammer'],
Restoration:['Cure Light Wounds','Cure Serious Wounds','Cure Blindness','Cure Disease','Neutralize Poison','Heal','Regenerate','Restoration','Raise Dead','Remove Curse','Remove Fear','Bless','Protection from Evil',"Protection from Evil 10' Radius",'Dispel Evil','Purify Food and Water','Resist Cold','Resist Fire','Create Food','Create Water'],
Alteration:['Light','Continual Light','Shield','Hold Portal','Wizard Lock','Knock','Levitate','Fly','Haste','Water Breathing','Darkvision','Floating Disc','Protection from Normal Missiles','Passwall','Wall of Stone','Wall of Iron','Lower Water','Polymorph Self','Polymorph Other','Massmorph','Flesh to Stone','Growth of Plants','Growth of Animals','Telekinesis','Dimension Door','Teleport','Word of Recall','Striking','Animate Objects','Anti-Magic Shell','Dispel Magic'],
'Illusion & Mind':['Charm Person','Charm Monster','Charm Animal','Sleep','Hold Person','Hold Monster','Confusion','Feeblemind','Geas','Quest','Phantasmal Force','Hallucinatory Terrain','Invisibility',"Invisibility 10' Radius",'Mirror Image','Ventriloquism','Magic Mouth','Projected Image',"Silence 15' Radius",'Magic Jar','Mind Reading'],
Conjuration:['Conjure Elemental','Invisible Stalker','Animate Dead','Speak with Dead','Reincarnate','Web','Insect Plague','Sticks to Snakes'],
Divination:['Detect Magic','Detect Evil','Detect Invisible','Read Magic','Read Languages','Locate Object','Find Traps','Find the Path','Clairvoyance','Wizard Eye','Commune','True Seeing','Speak with Animals','Speak with Plants','Speak with Monsters']};
  CL.SCHOOLS = { destruction: MAP.Destruction, restoration: MAP.Restoration, alteration: MAP.Alteration, illusion: MAP['Illusion & Mind'], conjuration: MAP.Conjuration, divination: MAP.Divination };
  CL.NEW_SPELLS = { 'Bound Weapon': ['conjuration', 1], 'Bound Companion': ['conjuration', 1], 'Bound Illusion': ['illusion', 1] };
  CL.schoolOf = n => CL.NEW_SPELLS[n] ? CL.NEW_SPELLS[n][0] : Object.keys(CL.SCHOOLS).find(k => CL.SCHOOLS[k].includes(n)) || null;
  CL.levelOf = n => { if (CL.NEW_SPELLS[n]) return CL.NEW_SPELLS[n][1]; const sp = (D.spells || []).find(x => x.n === n); return sp ? Math.min(...Object.values(sp.cls)) : 1; };
  CL.firstSpells = k => (CL.SCHOOLS[k] || []).filter(n => CL.levelOf(n) === 1).concat(Object.keys(CL.NEW_SPELLS).filter(n => CL.NEW_SPELLS[n][0] === k));
  CL.on = t => t && t.cls === 'classless';
  CL.rank = (t, k) => Math.max(0, Math.min(6, ((t.cl || {}).sk || {})[k] | 0));
  CL.abMod = (t, ab) => { if (!ab) return 0; if (ab.includes('/')) { const [a, b] = ab.split('/'); return best(a, b)(t); } return BR.mod(t.abil[ab] | 0); };
  CL.max = t => ({ might: (t.abil.str | 0) + (t.abil.dex | 0), mettle: (t.abil.con | 0) + (t.abil.cha | 0), mental: (t.abil.int | 0) + (t.abil.wis | 0) });
  // make sure a classless character's numbers hang together: Mettle is its hit points
  CL.fix = t => {
    if (!CL.on(t)) return t; const c = t.cl = t.cl || {}; c.sk = c.sk || {}; c.mk = c.mk || {}; const M = CL.max(t);
    c.might = c.might == null ? M.might : Math.min(M.might, c.might); c.mental = c.mental == null ? M.mental : Math.min(M.mental, c.mental);
    t.maxHp = M.mettle; if (t.hp == null || t.hp > M.mettle) t.hp = Math.min(t.hp == null ? M.mettle : t.hp, M.mettle);
    t.level = 1; t.xp = 0;
    if (t.spells && t.spells.book) { const have = (t.spells.prep || []).map(p => p.n).join('|'), want = t.spells.book.join('|'); if (have !== want) t.spells.prep = t.spells.book.map(n => ({ n, lv: CL.levelOf(n) })); }
    return t;
  };
  // ---- symbol dice. Each d6: two blanks, two faces with one symbol, two faces with two symbols; one of those also bears the Flourish star.
  // On ordinary dice: 1–2 blank, 3–4 one symbol, 5 two symbols, 6 two symbols + star.
  // Untrained rolls 3 dice and counts the best 2; each rank adds a die (Novice 4 … Master 9) and counts them all.
  // Ability: each +1 re-rolls a blank once; each −1 cancels a symbol. Situational bonuses add or take away symbols.
  // Fumble: every die blank. Flourish: three stars.
  CL.DIE = { combat: { i: '⚔️', n: 'Combat' }, defense: { i: '🛡️', n: 'Defense' }, might: { i: '💪', n: 'Might' }, mettle: { i: '❤️', n: 'Mettle' }, mental: { i: '🧠', n: 'Mental' }, skill: { i: '✋', n: 'Skill' } };
  CL.dieOf = k => { const g = (CL.BY[k] || {}).g; if (g === 'Weapons') return 'combat'; if (k === 'dodge' || k === 'parry' || k === 'block') return 'defense'; if (k === 'evade' || k === 'athletics') return 'might'; if (k === 'endure') return 'mettle'; if (k === 'resolve' || g === 'Magic') return 'mental'; return 'skill'; };
  CL.POOL_AVG = [3, 4, 5, 6, 7, 8, 9];
  CL.half = v => v ? Math.sign(v) * Math.ceil(Math.abs(v) / 2) : 0;
  CL.faceVal = f => f >= 5 ? 2 : f >= 3 ? 1 : 0;
  CL.faceTxt = (f, ic) => f <= 2 ? '·' : f <= 4 ? ic : f === 5 ? ic + ic : ic + ic + '★';
  // bx: boosts for this roll. bx.help: extra dice lent by a friend (Assist); bx.push: re-roll every blank once more (Push your luck)
  CL.pool = (rank, ab, worse, type, sit, bx) => { rank = Math.max(0, Math.min(6, rank | 0)); ab = ab | 0; sit = sit | 0; const ic = (CL.DIE[type] || CL.DIE.skill).i, help = (bx && bx.help) | 0;
    const n = (rank ? rank + 3 : 3) + help, roll = () => Math.floor(Math.random() * 6) + 1; let dice = Array.from({ length: n }, roll), rer = 0, pushed = 0;
    if (ab > 0) for (let i = 0; i < n && rer < ab; i++) if (dice[i] <= 2) { dice[i] = roll(); rer++; }
    if (bx && bx.push) { dice = dice.map(f => { if (f > 2) return f; pushed++; return roll(); }); if (pushed && bx.pay) bx.pay(); }
    dice.sort((a, b) => b - a); const count = Math.max(1, (rank ? n : 2 + help) - (worse ? 1 : 0)), kept = dice.slice(0, count).reduce((s, f) => s + CL.faceVal(f), 0);
    const stars = dice.filter(f => f === 6).length, crit = stars >= 3, fumble = dice.every(f => f <= 2), total = Math.max(0, kept + sit + (ab < 0 ? ab : 0));
    const mods = []; if (help) mods.push('+' + help + ' die from ' + (bx.by || 'a friend')); if (rer) mods.push('re-rolled ' + rer + ' blank' + (rer > 1 ? 's' : '')); if (bx && bx.push) mods.push(bx.free ? 'tries harder: ' + pushed + ' blank' + (pushed === 1 ? '' : 's') + ' re-rolled' : pushed ? 'tried harder: ' + pushed + ' more blank' + (pushed === 1 ? '' : 's') + ' re-rolled for 2 ' + (bx.push === 'mental' ? 'Mental' : 'Might') : 'no blanks left to re-roll: nothing spent'); if (bx && bx.pushNo) mods.push('too tired to try harder (needs 2 ' + (bx.pushNo === 'mental' ? 'Mental' : 'Might') + ')'); if (ab < 0) mods.push(ab + ' (ability)'); if (sit) mods.push(BR.sg(sit));
    return { dice, kept, n, count, ab, sit, total, rank, crit, fumble, die: crit ? 20 : fumble ? 1 : 10, type,
      text: ic + ' ' + n + ' dice' + (count < n ? ' (best ' + count + ')' : '') + ' [' + dice.map(f => CL.faceTxt(f, ic)).join(' ') + ']' + (mods.length ? ' · ' + mods.join(', ') : '') + ' → ' + total + (rank ? '' : ' (untrained)') + (crit ? ' · FLOURISH!' : fumble ? ' · FUMBLE' : '') }; };
  // a plain handful of symbol dice, all counted (the dice tray uses this)
  CL.symRoll = (n, type) => { const ic = (CL.DIE[type] || CL.DIE.skill).i, dice = Array.from({ length: n }, () => Math.floor(Math.random() * 6) + 1).sort((a, b) => b - a), total = dice.reduce((s, f) => s + CL.faceVal(f), 0), stars = dice.filter(f => f === 6).length, fum = dice.every(f => f <= 2);
    return { total, stars, text: ic + ' ' + n + ' dice [' + dice.map(f => CL.faceTxt(f, ic)).join(' ') + '] → ' + total + (stars ? ' · ' + stars + '★' : '') + (stars >= 3 ? ' · FLOURISH!' : fum ? ' · FUMBLE' : '') }; };
  // a Trailblazer's boosts waiting for their next roll (the game fills in CL.takeBoost; it also spends the Might or Mental)
  CL.boostOf = (t, type) => CL.takeBoost && t && t.id ? CL.takeBoost(t, type) : null;
  CL.poolTxt = (rank, ab, type) => (CL.DIE[type] || CL.DIE.skill).i + ' ' + (rank ? rank + 3 : 3) + (rank ? '' : ' (best 2)') + (ab ? ' ' + BR.sg(ab) : '');
    // a monster's rank: half of (its attack bonus + 1), rounded up: a goblin (+0) or orc (+1) is a Novice, a gnoll (+2) an Apprentice, an ogre (+4) a Journeyman, a troll (+6) an Adept
  CL.monRank = t => Math.max(0, Math.min(6, Math.ceil((((t && t.ab) | 0) + 1) / 2)));
  // Monster strengths and weaknesses: a rank up or down from its usual rank, by what kind of creature it is.
  // Keys: a skill, or 'defense' (Dodge/Parry/Block), 'mental' (magic and Resolve), 'might' (Reflex and Athletics).
  CL.MONSK = [
    [/wolf|dog|hound|jackal|coyote|\bbat\b|bat,|hawk|eagle|owl|\bcats?\b|lion|tiger|panther|cheetah|leopard|lynx|\bfox|deer|antelope|elk|boar|bear/i, { perception: 1 }, 'sharp senses'],
    [/goblin|kobold|boggart|boglin|spider|\bcats?\b|lion|tiger|panther|leopard|cheetah|lynx|thief|assassin|bandit|shadow|ghost|wraith|spectre|snake|viper|cobra|python|weasel|choker|darkmantle|cloaker|doppleganger|deceiver|lurker|mimic|brownie|sprite|pixie/i, { stealth: 1 }, 'sneaky'],
    [/^giant|\bogre|troll|ettin|^bear|^ape|gorilla|minotaur|bugbear|cattle|bison|aurochs|\box\b|elephant|mammoth|rhino|dinosaur|golem|bulette|behemoth|baluchitherium|hippo/i, { athletics: 1, might: 1, stealth: -1, defense: -1 }, 'strong but clumsy'],
    [/zombie|skeleton|golem|ooze|jelly|slime|pudding|mummy|automat|clockwork|animate/i, { defense: -1, perception: -1, resolve: 2 }, 'mindless'],
    [/dragon|lich|naga|sphinx|vampire|beholder|djinni|efreeti|celestial|demon|devil|rakshasa|couatl|medusa|hag|crone|witch|mage|wizard|shaman|priest|cleric/i, { mental: 1, lore: 1 }, 'cunning and magical'],
    [/\belf|sprite|pixie|brownie|dryad|nixie|faerie|fairy|sidhe|centaur/i, { stealth: 1, perception: 1 }, 'fey'],
    [/\brats?\b|\brat,|mouse|beetle|^ants?\b|centipede|cockroach|locust|cicada|fly,|insect|tick|leech/i, { resolve: -1, perception: -1 }, 'dim'],
    [/knight|soldier|guard|veteran|fighter|warrior|hobgoblin|gnoll|\borcs?\b|gladiator|bandit|black knight/i, { defense: 1 }, 'trained fighters'],
    [/snake|viper|cobra|lizard|crocodile|alligator|toad|frog|fish|shark|\beel|dolphin|turtle|crab|octopus|squid|otter|beaver|deep one/i, { athletics: 1 }, 'good swimmers']];
  CL.monProf = t => { const n = String((t && (t.mk || t.name)) || '').replace(/^bf:/, ''), out = { d: {}, why: [] }; if (!n) return out;
    if (CL._mp && CL._mp[n]) return CL._mp[n]; CL.MONSK.forEach(([re, d, why]) => { if (!re.test(n)) return; out.why.push(why); Object.keys(d).forEach(k => { out.d[k] = (out.d[k] || 0) + d[k]; }); });
    Object.keys(out.d).forEach(k => { out.d[k] = Math.max(-2, Math.min(2, out.d[k])); }); (CL._mp || (CL._mp = {}))[n] = out; return out; };
  // a monster's rank for one skill: its usual rank, moved by its strengths and weaknesses (and any the Talebearer set on it)
  CL.monSk = (t, k) => { const d = CL.monProf(t).d, extra = (t && t.msk) || {}, die = CL.BY[k] ? CL.dieOf(k) : k;
    const grp = die === 'defense' ? 'defense' : die === 'mental' ? 'mental' : die === 'might' ? 'might' : null;
    const delta = (d[k] || 0) + (grp && grp !== k ? (d[grp] || 0) : 0) + (extra[k] || 0) + (grp && grp !== k ? (extra[grp] || 0) : 0);
    return Math.max(0, Math.min(6, CL.monRank(t) + delta)); };
  CL.monSkTxt = t => { const d = Object.assign({}, CL.monProf(t).d); Object.keys((t && t.msk) || {}).forEach(k => { d[k] = (d[k] || 0) + t.msk[k]; }); const nm = k => k === 'defense' ? 'Defense' : k === 'mental' ? 'Magic & Resolve' : k === 'might' ? 'Might' : (CL.BY[k] || { n: k }).n;
    const up = Object.keys(d).filter(k => d[k] > 0).map(nm), dn = Object.keys(d).filter(k => d[k] < 0).map(nm); return (up.length ? 'Better at ' + up.join(', ') : '') + (up.length && dn.length ? ' · ' : '') + (dn.length ? 'Worse at ' + dn.join(', ') : ''); };
  // a skill roll: the skill's dice + the ability (re-rolls or cancels); untrained, only a penalty counts. Situational bonuses count half.
  CL.roll = (t, k, bonus) => {
    const s = CL.BY[k], r = CL.rank(t, k), m = CL.abMod(t, s.ab), extra = CL.half(bonus | 0);
    return CL.pool(r, r ? m : Math.min(0, m), false, CL.dieOf(k), r ? extra : Math.min(0, extra), CL.boostOf(t, CL.dieOf(k)));
  };
  // what a creature gets on average, in symbols: used where someone resists without rolling
  CL.abSym = m => m > 0 ? Math.round(m / 2) : m;
  CL.passive = (t, k) => { if (!CL.isCl(t)) return CL.POOL_AVG[t && t.kind === 'pc' ? CL.monRank(t) : CL.monSk(t, k)]; const r = CL.rank(t, k), m = CL.abMod(t, CL.BY[k].ab); return CL.POOL_AVG[r] + (r ? CL.abSym(m) : Math.min(0, m)); };
  // mark a skill for the next long rest: true, or 2 when it came with a Flourish (two tries at the rest)
  CL.markSk = (t, k, fl) => { if (!t || !k) return; t.cl = t.cl || {}; const was = (t.cl.mk || {})[k]; t.cl.mk = Object.assign({}, t.cl.mk, { [k]: fl || was === 2 ? 2 : true }); };
  // long rest: for each marked skill roll 4 dice; more symbols than the rank and it goes up (a Flourish mark gets two tries). Every 5 ranks gained gives an ability point
  CL.longRest = t => {
    const c = t.cl, out = [];
    Object.keys(c.mk || {}).forEach(k => { if (!c.mk[k]) return; const r = CL.rank(t, k); if (r >= 6) { out.push(CL.BY[k].n + ': already a Master'); return; }
      const tries = c.mk[k] === 2 ? 2 : 1; let best = null; for (let i = 0; i < tries; i++) { const P = CL.symRoll(4, CL.dieOf(k)); if (!best || P.total > best.total || P.stars >= 3) best = P; if (P.stars >= 3 || P.total > r) break; }
      const up = best.total > r || best.stars >= 3, how = best.text + (tries > 1 ? ' (a Flourish mark: two tries)' : '');
      if (up) { c.sk[k] = r + 1; c.gain = (c.gain | 0) + 1; if (c.gain % 5 === 0) c.abPts = (c.abPts | 0) + 1; out.push(CL.BY[k].n + ': ' + how + ', more than ' + r + ': now ' + CL.RANKS[r + 1] + ' (' + (r + 1) + ')'); }
      else out.push(CL.BY[k].n + ': ' + how + ', not more than ' + r + ': not this time'); });
    Object.keys(c.mk || {}).forEach(k => { c.mk[k] = false; }); /* set false, not removed: saved changes merge into what's there */ const M = CL.max(t); c.might = M.might; c.mental = M.mental; t.hp = M.mettle; return out;
  };
  CL.shortRest = t => { const c = t.cl, M = CL.max(t); c.might = M.might; c.mental = Math.min(M.mental, (c.mental | 0) + Math.ceil(M.mental / 2)); };
  // gear wear per fight (house rules section 7)
  CL.wearOf = (t, i) => { const n = (i.base || i.n || '').toLowerCase();
    if (i.kind === 'armor') { if (i.ak === 'shield') return 4; const base = /plate/.test(n) ? 6 : /chain/.test(n) ? 4 : 2, sk = /plate|chain/.test(n) ? 'heavy' : 'light', r = CL.rank(t, sk); return base + (r >= 6 ? 2 : r >= 3 ? 1 : 0) + (i.plus | 0); }
    if (i.kind === 'weapon') { if (/bow|sling|crossbow/.test(n)) return 0; return /dagger/.test(n) ? 1 : /axe|mace|hammer|maul|club|cudgel/.test(n) ? 3 : 2; }
    return 0; };

  /* ---------- house rules: classless combat (opposed rolls, fixed damage, gear wear, pools) ---------- */
  // base damage = the average of the book's dice, rounded down (1d6 → 3, 2d6 → 7, 1d8+1 → 5)
  CL.base = expr => { const m = /^(\d*)d(\d+)\s*([+-]\s*\d+)?$/.exec(String(expr || '').replace(/\s/g, '')); if (!m) { const n = parseInt(expr, 10); return isNaN(n) ? 1 : Math.max(0, n); } const k = +(m[1] || 1), d = +m[2], b = +(m[3] || 0); return Math.max(1, Math.floor(k * (d + 1) / 2 + b)); };
  CL.step = m => m <= 0 ? 0 : Math.min(4, Math.ceil(m / 2)); // win by 1–2 symbols: one step of extra damage; 3–4: two; 5–6: three; 7+: four
  // which skill a weapon uses
  CL.wskill = (w, mode) => { const n = ((w.base || '') + ' ' + (w.n || '')).toLowerCase(); if (w.improv) return mode === 'throw' ? 'thrown' : 'axes';
    if (w.bound) return 'conjuration';
    if (w.unarmed || /punch|fist|unarmed/.test(n)) return 'unarmed';
    if (/bow|crossbow/.test(n)) return 'bows';
    if (/sling|dart/.test(n) || mode === 'throw') return 'thrown';
    if (/spear|pole|lance|quarterstaff|halberd|pike/.test(n)) return 'spears';
    if (/axe|mace|hammer|maul|club|cudgel|flail|walking staff|morning/.test(n)) return 'axes';
    return 'blades'; };
  CL.trait = w => { const n = ((w.base || '') + ' ' + (w.n || '')).toLowerCase();
    return { blunt: /mace|hammer|maul|club|cudgel|walking staff/.test(n), hook: /axe/.test(n), quick: /dagger|shortsword|short sword/.test(n), guard: /longsword|long sword|scimitar|quarterstaff/.test(n) }; };
  CL.isCl = t => t && t.cls === 'classless';
  CL.SKILL_WORD = { blades: 'Blades', axes: 'Axes & Hammers', spears: 'Spears & Polearms', bows: 'Bows & Crossbows', thrown: 'Thrown', unarmed: 'Unarmed & Wrestling' };
  CL.wpnTxt = w => { const n = ((w.base || '') + ' ' + (w.n || '')).toLowerCase(), tr = CL.trait(w), d = BR.weaponDef(w.base || w.n) || w, bits = [];
    bits.push('base ' + CL.base(d.dmg || w.dmg)); bits.push(CL.SKILL_WORD[CL.wskill(w)] || '');
    if (tr.quick) bits.push('quick'); if (tr.guard) bits.push('guard +1 parry'); if (tr.blunt) bits.push('blunt'); if (tr.hook) bits.push('hooks shields');
    if (/two-handed|great axe|maul|pole ?arm|halberd/.test(n) || (d.two && !/bow/.test(n))) bits.push('two hands'); if (/two-handed sword/.test(n)) bits.push('sweep');
    if (/pole ?arm|halberd|pike/.test(n) || /^spear/.test(n.trim())) bits.push('reach' + (/spear/.test(n) ? ' in two hands' : ''));
    if (d.thrown && !d.bow) bits.push('can be thrown'); if (/crossbow/.test(n)) bits.push('reload takes an action');
    return bits.filter(Boolean).join(' · '); };
  CL.armorTxt = (t, a) => a.ak === 'shield' ? 'Block +1 · soaks 4 a fight' : 'soaks ' + CL.wearOf(t || {}, Object.assign({ kind: 'armor' }, a)) + ' a fight · ' + (/plate|chain|banded|splint|scale/i.test(a.n || '') ? 'heavy' : 'light') + (/plate/i.test(a.n || '') ? ' · casting −4' : /chain|banded|splint|scale/i.test(a.n || '') ? ' · casting −2' : '');
  // equipped gear and what it soaks per fight
  CL.gear = t => { const it = (t.items || []).filter(i => !i.off && !i.broken), sh = it.find(i => i.kind === 'armor' && i.ak === 'shield'), ar = it.find(i => i.kind === 'armor' && i.ak !== 'shield'),
    wp = it.filter(i => i.kind === 'weapon' && !i.bound).map(i => Object.assign({ it: i }, BR.weaponDef(i.base || i.n) || {})).filter(w => !/bow|crossbow|sling/.test((w.n || '').toLowerCase()))[0];
    return { sh, ar, wp: wp ? wp.it : null }; };
  CL.wearLeft = (t, i) => { if (!i) return 0; const c = t.cl = t.cl || {}; c.wear = c.wear || {}; const full = Math.max(0, CL.wearOf(t, i) - (i.crack | 0)); return c.wear[i.id] == null ? full : Math.min(full, c.wear[i.id]); };
  CL.armorKind = t => { const g = CL.gear(t); if (!g.ar) return 'none'; const n = (g.ar.base || g.ar.n || '').toLowerCase(); return /plate|chain|banded|splint|scale/.test(n) ? 'heavy' : 'light'; };
  // the numbers a sheet shows: how they defend and with what bonus, what their armor and shield soak, and their main attack
  // one way of defending and its bonus (d20 + this), for the "how do you defend?" question
  CL.defBonus = (t, st) => { const g = CL.gear(t), r = CL.rank(t, st), heavyOk = CL.armorKind(t) !== 'heavy' || CL.rank(t, 'heavy') >= 4, mod = st === 'dodge' ? BR.mod(t.abil.dex) : st === 'block' ? BR.mod(t.abil.str) : Math.max(BR.mod(t.abil.str), BR.mod(t.abil.dex));
    const extra = (st === 'dodge' && heavyOk ? 1 : 0) + (st === 'block' ? 1 : 0) + (st === 'parry' && g.wp && CL.trait(g.wp).guard ? 1 : 0) - (t.conds || []).some(c => c.n === 'Off Balance') * 1; return r ? mod + extra : Math.min(0, mod) + Math.min(0, extra); };
  CL.defPool = (t, st) => { const r = CL.rank(t, st), g = CL.gear(t), m = st === 'dodge' ? CL.abMod(t, 'dex') : st === 'block' ? CL.abMod(t, 'str') : CL.abMod(t, 'str/dex'), x = CL.defBonus(t, st) - (r ? m : Math.min(0, m)); return CL.poolTxt(r, r ? m : Math.min(0, m), 'defense') + (x ? ' ' + BR.sg(x) : ''); };
  CL.passDef = (t, st) => CL.isCl(t) ? CL.POOL_AVG[CL.rank(t, st || 'dodge')] + CL.abSym(CL.defBonus(t, st || 'dodge')) : CL.POOL_AVG[CL.monSk(t, 'dodge')] - (hasC(t, 'Off Balance') ? 1 : 0) - (hasC(t, 'Prone') ? 1 : 0);
  CL.defChoices = (t, missile) => { const g = CL.gear(t); return ['dodge', 'parry', 'block'].filter(k => (k !== 'block' || g.sh) && (k !== 'parry' || (g.wp && !missile))); };
  CL.sheetInfo = t => { const g = CL.gear(t); let st = (t.cl && t.cl.def) || 'auto'; if (st === 'block' && !g.sh) st = 'auto'; if (st === 'parry' && !g.wp) st = 'auto';
    if (st === 'auto') st = g.sh ? 'block' : g.wp && CL.rank(t, 'parry') > CL.rank(t, 'dodge') ? 'parry' : 'dodge';
    const r = CL.rank(t, st), heavyOk = CL.armorKind(t) !== 'heavy' || CL.rank(t, 'heavy') >= 4, mod = st === 'dodge' ? BR.mod(t.abil.dex) : st === 'block' ? BR.mod(t.abil.str) : Math.max(BR.mod(t.abil.str), BR.mod(t.abil.dex));
    const extra = (st === 'dodge' && heavyOk ? 1 : 0) + (st === 'block' ? 1 : 0) + (st === 'parry' && g.wp && CL.trait(g.wp).guard ? 1 : 0), def = r ? mod + extra : Math.min(0, mod), defRank = r;
    const soakFull = (g.ar ? CL.wearOf(t, g.ar) : 0), soakLeft = g.ar ? CL.wearLeft(t, g.ar) : 0, shFull = g.sh ? CL.wearOf(t, g.sh) : 0, shLeft = g.sh ? CL.wearLeft(t, g.sh) : 0;
    const w = (BR.weapons(t) || [])[0] || { n: 'Punch' }, ws = CL.wskill(w), wr = CL.rank(t, ws), wm = CL.BY[ws] ? CL.abMod(t, CL.BY[ws].ab) : 0, atk = wr ? wm : Math.min(0, wm);
    return { st, def, defTxt: CL.poolTxt(defRank, def, 'defense'), atkTxt: CL.poolTxt(wr, atk, 'combat'), untrained: !r, soakFull, soakLeft, shFull, shLeft, ar: g.ar, sh: g.sh, w, atk, atkUntrained: !wr }; };
  // the defender's roll. Players defend with their chosen way (dodge, parry or block); monsters have a fixed defense
  CL.defense = (t, missile) => {
    const out = { total: 0, die: null, text: '', stance: null };
    if (hasC(t, 'Asleep') || hasC(t, 'Paralyzed') || hasC(t, 'Unconscious') || hasC(t, 'Held')) { out.total = 0; out.text = t.name + ' can\'t defend'; return out; }
    if (!CL.isCl(t)) { const f = CL.passDef(t); out.total = f; out.text = t.name + '\'s defense ' + f + (hasC(t, 'Off Balance') ? ' (off balance −1)' : '') + (hasC(t, 'Prone') ? ' (prone −1)' : ''); return out; }
    const g = CL.gear(t); let st = (t.cl && (t.cl.defNow || t.cl.def)) || 'auto';
    if (st === 'block' && !g.sh) st = 'auto'; if (st === 'parry' && (!g.wp || missile)) st = 'auto';
    if (hasC(t, 'Spent')) st = 'dodge';
    if (st === 'auto') st = g.sh ? 'block' : (!missile && g.wp && CL.rank(t, 'parry') > CL.rank(t, 'dodge')) ? 'parry' : 'dodge';
    const r = CL.rank(t, st), heavyOk = CL.armorKind(t) !== 'heavy' || CL.rank(t, 'heavy') >= 4;
    let mod = st === 'dodge' ? BR.mod(t.abil.dex) : st === 'block' ? BR.mod(t.abil.str) : Math.max(BR.mod(t.abil.str), BR.mod(t.abil.dex)), extra = 0; const bits = [];
    if (st === 'dodge' && heavyOk) { extra += 1; bits.push('light on feet +1'); }
    if (st === 'block') { extra += 1; bits.push('shield +1'); }
    if (st === 'parry' && g.wp && CL.trait(g.wp).guard) { extra += 1; bits.push('guard +1'); }
    if (hasC(t, 'Off Balance')) { extra -= 1; bits.push('off balance −1'); }
    const P = CL.pool(r, r ? mod : Math.min(0, mod), false, 'defense', r ? extra : Math.min(0, extra), CL.boostOf(t, 'defense'));
    out.die = P.die; out.total = P.total; out.stance = st;
    out.text = t.name + ' ' + { dodge: 'dodges', parry: 'parries', block: 'blocks' }[st] + ': ' + P.text + (bits.length ? ' (' + bits.join(', ') + ')' : '');
    return out;
  };
  // damage soaked by gear before it reaches Mettle; blunt weapons wear armor twice as fast, axes shields
  CL.soak = (t, dmg, stance, tr, lines) => {
    if (!CL.isCl(t)) { const c = t.cl = t.cl || {}; const full = Math.max(0, (t.ac | 0) - 11); if (c.mw == null) c.mw = full; if (!c.mw || dmg <= 0) return dmg;
      const cost = tr.blunt ? 2 : 1, take = Math.min(dmg, Math.floor(c.mw / cost)); c.mw -= take * cost; if (take) lines.push(t.name + '\'s hide and armor soak ' + take + (c.mw ? '' : ' (worn through)')); return dmg - take; }
    const g = CL.gear(t), order = []; if (stance === 'block' && g.sh) order.push([g.sh, tr.hook ? 2 : 1, 'shield']); if (stance === 'parry' && g.wp) order.push([g.wp, 1, 'weapon']); if (g.ar) order.push([g.ar, tr.blunt ? 2 : 1, 'armor']);
    const c = t.cl = t.cl || {}; c.wear = c.wear || {};
    order.forEach(([i, cost, what]) => { if (dmg <= 0) return; const left = CL.wearLeft(t, i); const take = Math.min(dmg, Math.floor(left / cost)); if (!take) return; c.wear[i.id] = left - take * cost; dmg -= take; lines.push(i.n + ' takes ' + take + (cost > 1 ? ' (×2 wear)' : '') + (c.wear[i.id] ? ', ' + c.wear[i.id] + ' wear left' : ', worn through for this fight')); });
    return dmg;
  };

  // saves are skills: Reflex (Might), Resilience (Mettle), Resolve (Mental); d20 + rank + the better of the two abilities, against the danger's number
  CL.SAVE_KEYS = ['evade', 'endure', 'resolve']; CL.DANGER = 4;
  CL.save = (t, j, adj, dn) => {
    const k = CL.SAVE_KEYS[j], name = ['Reflex', 'Resilience', 'Resolve'][j], target = dn || CL.castDN || CL.DANGER; let a = adj | 0; const bits = [];
    if (hasC(t, 'Protected')) a += 2; if (hasC(t, 'Diseased')) a -= 2; if (hasC(t, 'Cursed')) a -= 4;
    let die, txt, total;
    if (t.cls === 'classless' && CL.rank(t, k)) { const r = CL.roll(t, k, a); die = r.die; total = r.total; txt = r.text; }
    else if (t.cls === 'classless') { const m = CL.abMod(t, CL.BY[k].ab), P = CL.pool(0, m, false, CL.dieOf(k), CL.half(a), CL.boostOf(t, CL.dieOf(k))); die = P.die; total = P.total; txt = P.text + ' (anyone can try to save)'; }
    else { const P = CL.pool(t.kind === 'pc' ? Math.min(6, Math.ceil(BR.ab(t) / 2)) : CL.monSk(t, k), 0, false, CL.dieOf(k), CL.half(a)); die = P.die; total = P.total; txt = P.text; }
    const ok = die === 20 ? true : die === 1 ? false : total >= target;
    if (ok && t.cls === 'classless') CL.markSk(t, k, die === 20);
    return { ok, r: die, tgt: target, text: name + ': ' + txt + ' vs ' + target + (ok ? ' ✓' + (t.cls === 'classless' ? ' (marked)' : '') : ' ✗') };
  };
  // a pool reaching 0
  CL.drop = (t, pool, lines) => { lines = lines || []; const c = t.cl || {};
    if (pool === 'might' && !(c.might | 0) && !hasC(t, 'Spent')) { (t.conds = t.conds || []).push({ n: 'Spent', v: 2 }); lines.push(t.name + ' is spent (Might 0): no attacks until the end of their next turn.'); }
    if (pool === 'mental' && !(c.mental | 0) && !hasC(t, 'Dazed')) { const n = Math.floor(Math.random() * 4) + 1; (t.conds = t.conds || []).push({ n: 'Dazed', v: n + 1 }); lines.push(t.name + ' is dazed (Mental 0) for ' + n + ' round' + (n > 1 ? 's' : '') + ': can defend, but no actions or spells.'); }
    return lines; };

  /* ---------- house rules: classless magic ---------- */
  CL.COMPANIONS = [[1, ['Dog (Normal)', 'Owl', 'Badger', 'Skeleton']], [2, ['Wolf, Normal', 'Eagle', 'Horse, Riding', 'Snake, Giant', 'Zombie']], [3, ['Boar', 'Horse, War', 'Wolf, Worg', 'Spider, Giant Black Widow']], [4, ['Bear, Black', 'Eagle, Giant', 'Ape, Gorilla', 'Spider, Giant Tarantula']]];
  CL.ILLUSIONS = [[1, 'Figure', 'One person-sized figure or object (yourself, a guard, a crate, a barking dog)'], [2, 'Large figure', 'Something horse-sized, or up to 3 people'], [3, 'Group', 'A large creature, or a group of up to 6'], [4, 'Scene', 'A crowd, a building front, a collapsed tunnel, a wall of fire that doesn\'t burn']];
  // how the damage and healing spells work here (rank = the caster's school rank)
  CL.SPELL_HERE = {
    'Magic Missile': '4 damage per missile, never misses, no save. 1 missile; 2 at rank 3; 3 at rank 5.',
    'Spiritual Hammer': 'A floating hammer attacks each round with your casting roll: base damage 3, +1 at rank 3 and at rank 5.',
    'Fireball': '4 damage per rank to everyone in the area. A Reflex save against your casting roll halves it.',
    'Lightning Bolt': '4 damage per rank to everyone in the line. A Reflex save against your casting roll halves it.',
    'Ice Storm': '12 + rank damage to everyone in the area. Reflex halves.',
    'Wall of Fire': 'Walking through: 7 + rank. Standing within 10 ft: 5 a round; within 20 ft: 2 a round.',
    'Cloudkill': 'Creatures of 5 Hit Dice or less: Resilience save or fall dead. Others take 3 a round while inside; Resilience halves.',
    'Blade Barrier': 'Walking through: 4 per rank (most 24). Reflex halves.',
    'Death Spell': 'Kills up to 3d12 Hit Dice of creatures within 30 ft, weakest first. Resilience saves.',
    'Disintegrate': 'Resilience save or be destroyed; on a successful save, take 2 per rank.',
    'Insect Plague': 'One swarm per 2 ranks (most 6).',
    'Sleep': 'Creatures with total Hit Dice up to 4 + 2 × rank fall asleep. Resolve saves.',
    'Cure Light Wounds': 'Restore 4 + rank Mettle. The reverse does the same as damage; Resilience halves.',
    'Cure Serious Wounds': 'Restore 7 + 2 × rank Mettle. The reverse likewise.',
    'Striking': 'One weapon does +3 damage for the spell\'s duration, and counts as magic.' };
  // the book's words, put in TrailsNTales terms
  // Basic Fantasy wording turned into TrailsNTales terms: saves, hit points and Hit Dice (Mettle), armor class (Wear), damage dice (fixed damage), dice durations and counts (their average)
  CL.tntText = (txt, dodgeSpells) => { const avg = (n, d, b) => Math.max(1, Math.floor(n * (d + 1) / 2) + (b ? parseInt(b.replace(/\s/g, ''), 10) : 0)), pl = (v, w) => v + ' ' + (v === 1 ? w.replace(/s$/, '') : w.replace(/([^s])$/, '$1s')), sv = k => (/death|poison|paraly|petrif/i.test(k) ? 'Resilience' : /dragon|breath|wand/i.test(k) ? 'Reflex' : dodgeSpells ? 'Reflex' : 'Resolve') + ' save', SAVE = '(Death Ray(?: (?:or|and) Poison)?|Poison|Paralysis(?: (?:or|and) Petrif(?:y|ication))?|Petrification|Petrify|Dragon Breath|Breath Weapons?|Magic Wands?|Wands?|Spells?|Rods?,? Staves(?: and|,)? (?:or )?Spells?)\\b', cap = (m, w) => /^[A-Z]/.test(m) ? w.charAt(0).toUpperCase() + w.slice(1) : w, MD = '(?:Hit Dice|Hit Die|hit dice|hit die|HD)\\b';
    return String(txt || '')
      .replace(new RegExp('\\b(must|may|can|should|to|will|shall) (?:make a )?(?:saving throw|save) (?:vs\\.?|versus|against) ' + SAVE, 'gi'), (m, v, k) => v + ' make a ' + sv(k))
      .replace(new RegExp('\\b(?:a |an )?(successful )?(?:saving throws?|saves?) (?:vs\\.?|versus|against) ' + SAVE, 'gi'), (m, ok, k) => cap(m, (/^an? /i.test(m) ? 'a ' : '') + (ok ? 'successful ' : '') + sv(k)))
      .replace(/\bsaving throws?\b/gi, m => /s$/i.test(m) ? 'saves' : 'save')
      .replace(new RegExp('\\b(\\d+)\\s*(?:\\+\\s*\\d+\\s*)?(?:or (less|fewer|more|lower|higher) )?' + MD + '(?: or (less|fewer|more|lower|higher))?', 'g'), (m, n, q1, q2) => { const q = q1 || q2; return (+n * 6) + ' Mettle' + (q ? ' or ' + (/less|fewer|lower/.test(q) ? 'less' : 'more') : ''); })
      .replace(new RegExp('\\bper ' + MD, 'g'), 'per 6 Mettle').replace(new RegExp('\\b' + MD, 'g'), 'Mettle').replace(/\bhit points?\b/gi, 'Mettle').replace(/\b(?:hp|HP)\b/g, 'Mettle')
      .replace(/\bArmor Class(?:es)? (?:of )?(\d+)\b/gi, (m, n) => 'armor that soaks ' + Math.max(0, n - 11)).replace(/\bAC (\d+)\b/g, (m, n) => 'Wear ' + Math.max(0, n - 11)).replace(/\b(?:Armor Class|armor class|AC)\b/g, 'defense')
      .replace(/\b(\d*)d(\d+)(\s*[+-]\s*\d+)?(\s+(?:points? of\s+)?(?:[a-z]+\s+)?(?:damage|Mettle))/g, (m, n, d, b, rest) => avg(+(n || 1), +d, b) + rest.replace(/\s+points? of/, ''))
      .replace(/\b(\d*)d(\d+)(\s*[+-]\s*\d+)?\s+(rounds?|turns?|minutes?|hours?|days?|weeks?|months?|years?)\b/g, (m, n, d, b, u) => pl(avg(+(n || 1), +d, b), u))
      .replace(/\b(?:able to |will )?surpris(?:e|es|ing) (?:opponents|others|foes|their victims|victims|prey|enemies)? ?on (?:a )?(?:roll of )?1(?:-|–| to |through )(\d)(?: on (?:a )?1?d6)?/gi, (m, k) => /able to/.test(m) ? 'very good at catching others by surprise' : (/surprising/i.test(m) ? 'catching others by surprise' : 'surprise' + (/surprises/i.test(m) ? 's' : '') + ' others easily'))
      .replace(/\b(\d)(?:\s*(?:-|–|to|or|through)\s*(\d))? on (?:a )?1?d6\b/g, (m, a, b) => { const k = (b ? +b - +a + 1 : 1); return k + ' in 6'; })
      .replace(/(^|[^\w.])(?<!\b(?:the|a|Roll|roll|rolls|on) )(\d*)d(\d+)(\s*[+-]\s*\d+)?\b(?!\s*%)/g, (m, pre, n, d, b) => pre + 'about ' + avg(+(n || 1), +d, b))
      .replace(/\bMettle of damage\b/g, 'damage').replace(/\bsave vs\.? (the )/gi, 'save against $1').replace(/\b(\d+'?|one|two|three|an?)((?:\s+(?!\S*\d|one\b|two\b|three\b|an?\b)[^\s.,;:()]+){0,5}?),?\s+per (?:caster )?level(?: of (?:the )?caster| of ability)?\b/gi, (m, n, mid) => { const ft = /'$/.test(n), v = 2 * ({ one: 1, two: 2, three: 3, a: 1, an: 1 }[n.toLowerCase()] || parseInt(n, 10)); const W = mid.trim().split(/\s+/).filter(Boolean);
        const pl = f => f === 'foot' ? 'feet' : f === 'man' ? 'men' : /(ch|sh|x|s)$/.test(f) ? (/s$/.test(f) ? f : f + 'es') : /[^aeiou]y$/.test(f) ? f.slice(0, -1) + 'ies' : f + 's';
        if (v > 1 && W.length && !ft) { const k = W.length > 1 && /^(thick|long|wide|high|deep|tall|away|in|of)$/.test(W[1]) ? 0 : W.length - 1; if (/^[a-z]+$/.test(W[k]) && !/^(of|damage|food|water|feet|in|away|thick|long|wide|high|deep|tall)$/.test(W[k])) W[k] = pl(W[k]); }
        return v + (ft ? "'" : '') + (W.length ? ' ' + W.join(' ') : '') + ' per rank'; })
      .replace(/\bper (?:caster )?level\b/gi, 'twice per rank').replace(/\b(?:the )?caster'?s level\b/gi, 'the caster\'s rank').replace(/\blevel of the caster\b/gi, 'rank of the caster'); };
  // spells that grew with caster level, put in ranks (each rank counts as 2 caster levels)
  const U = '(rounds?|turns?|hours?|minutes?|days?|weeks?|years?|feet|ft\\.?|\'|lbs\\.?|words?|objects?|images?|questions?)';
  const plu = (n, u) => n === 1 ? u.replace(/s$/, '') : /^(\'|feet|ft\.?|lbs\.?)$/.test(u) || /s$/.test(u) ? u : u + 's', sp1 = u => u === "'" ? "'" : ' ' + u;
  CL.lvText = t => String(t || '')
    .replace(new RegExp('(\\d+)\\s*' + U + '\\s*\\+\\s*(\\d+)' + U + '?\\s*\\/\\s*level', 'g'), (m, a, u, b, u2) => a + sp1(plu(+a, u)) + ' + ' + (2 * b) + (u2 ? sp1(plu(2 * b, u2)) : '') + ' per rank')
    .replace(/\blevel\s*\+\s*(\d+)\s*(rounds?|turns?)/g, (m, a, u) => a + ' ' + plu(+a, u) + ' + 2 per rank')
    .replace(new RegExp('(\\d+)\\s*' + U + '\\s*\\/\\s*(\\d+)\\s*levels', 'g'), (m, n, u, L) => +L % 2 ? (2 * n) + sp1(plu(2 * n, u)) + ' per ' + L + ' ranks' : n + sp1(plu(+n, u)) + ' per ' + (L / 2) + ' rank' + (L / 2 === 1 ? '' : 's'))
    .replace(new RegExp('(\\d+)\\s*' + U + '\\s*\\/\\s*level', 'g'), (m, n, u) => (2 * n) + sp1(plu(2 * n, u)) + ' per rank')
    .replace(new RegExp('\\b(\\d+|one|two|three) ' + U + ' per (?:caster )?level(?: of (?:the )?caster| of ability)?\\b', 'g'), (m, n, u) => { const v = 2 * ({ one: 1, two: 2, three: 3 }[n] || +n); return v + ' ' + plu(v, u) + ' per rank'; });
  CL.LVFIX = {
    'Animate Dead': [[/may animate a number of hit dice of undead equal to twice the caster's level of ability, and no more/, 'may animate undead with up to 24 Mettle in all for each rank the caster has in the school, and no more'], [/this means one hit die, regardless of the character level of the deceased/, 'this means 6 Mettle, however skilled they were in life'], [/No character may normally control more hit dice of undead than 4 times their level/, 'No one may normally control more than 48 Mettle of undead per rank in the school']],
    'Animate Objects': [[/one object per level/, 'two objects per rank'], [/up to a maximum of 25 lbs\.? per caster level \(i\.e\.[\s\S]*?and so on\)/, 'up to a maximum of 50 lbs. per rank (300 lbs. at rank 6)']],
    'Blade Barrier': [[/20' long per level of caster/, "40' long per rank"], [/a radius of up to 5' per each two full caster levels \(so[\s\S]*?and so on\)/, "a radius of up to 5' per rank"], [/it suffers 1d6 points of damage per caster level, with a maximum damage of 15d6/, 'it suffers 4 damage per rank (24 at most)']],
    'Bless': [[/Casters of the 7 ?th or higher level/g, 'Casters of rank 4 or higher']],
    'Charm Person': [[/regardless of level of ability/, 'however skilled they are']],
    'Cloudkill': [[/of 3 or fewer hit dice or levels/, 'with 18 Mettle or less'], [/having 4 or more hit dice or levels/, 'with more than 18 Mettle']],
    'Cure Disease': [[/minimum level/, 'minimum rank']], 'Remove Curse': [[/minimum level/, 'minimum rank']],
    'Death Spell': [[/kill 3d12 hit dice or levels of creatures/, 'kill up to 114 Mettle worth of creatures (weakest first)'], [/Excess levels of effectiveness are lost\./, 'Any left over is lost.'], [/Creatures of 8 or more hit dice or levels/, 'Creatures with 48 Mettle or more']],
    'Dispel Magic': [[/having a caster level equal to or less than the dispel magic caster's level/, "cast at the same rank as the dispel magic caster's, or lower"], [/Those created by higher level casters/, 'Those cast at a higher rank'], [/there is a 5% chance the dispel magic will fail for each level the spell effect exceeds the caster level/, "there is a 10% chance the dispel magic will fail for each rank the effect's caster is above the dispeller"], [/For example, a 10 ?th level caster dispelling magic created by a 14 ?th level caster has a 20% chance of failure\./, 'For example, a rank 3 caster dispelling magic made at rank 5 has a 20% chance of failure.']],
    'Geas': [[/one day per caster level/, 'two days per rank'], [/a caster of a higher level than the caster of the geas/, 'a caster of higher rank than the caster of the geas']],
    'Quest': [[/one day per caster level/, 'two days per rank'], [/a caster two or more levels higher than the caster of the quest/, 'a caster at least one rank higher than the caster of the quest']],
    'Growth of Plants': [[/1,000 square feet \(a 10'x100' area or equivalent\) per 5 caster levels/, "400 square feet (a 20'x20' area or equivalent) per rank"]],
    'Insect Plague': [[/one swarm of locusts per three caster levels, with a maximum of 6 swarms/, 'one swarm of locusts per 2 ranks (at least one), with a maximum of 6 swarms']],
    'Light': [[/equal or lower level caster/g, 'caster of equal or lower rank']],
    'Magic Jar': [[/class and level, attack bonus, saving throws/, 'skills, saves']],
    'Magic Missile': [[/For every three caster levels beyond 1 ?st ?, an additional missile is fired:[\s\S]*?or higher\./, 'More missiles come with skill: two at rank 3, three at rank 5.']],
    'Magic Mouth': [[/three words per caster level/, 'six words per rank'], [/class, level, ability scores/, 'skills, ability scores'], [/10 feet per caster level/, '20 feet per rank']],
    'Massmorph': [[/1d4\+1 man-sized \(or smaller\) creatures per four caster levels/, '3 man-sized (or smaller) creatures per 2 ranks']],
    'Mirror Image': [[/1d4 images plus one image per three caster levels \(maximum eight images total\)/, '2 images plus one more per rank after the first (eight at most)']],
    'Passwall': [[/up to 10 feet deep plus an additional 10 feet per three caster levels above 9 ?th \(20 feet at 12 ?th , 30 feet at 15 ?th , 40 feet at 18 ?th \)/, 'up to 10 feet deep (20 feet at rank 6)']],
    'Polymorph Other': [[/can’t have more hit dice than caster’s level/, 'can’t have more than 12 Mettle per rank of the caster'], [/The target creature will have the same number of hit points it previously had, regardless of the hit dice of the form assumed\./, 'The target keeps its own Mettle, whatever form it takes.']],
    'Polymorph Self': [[/may not have more hit dice than the caster has levels/, 'may not have more than 12 Mettle per rank of the caster'], [/one hour per level of ability/, 'two hours per rank']],
    'Raise Dead': [[/more days than the caster has levels/, 'more than two days per rank of the caster'], [/Characters lose one level of ability permanently[\s\S]*?return to 1 ?st level\)\./, 'Coming back costs something for good: the character loses one rank in a skill of their choice (with no ranks to lose, a point of Constitution instead).'], [/Monstrous humanoids \(orcs, goblins, and the like\) lose one hit die[\s\S]*?for this purpose\./, 'Monstrous humanoids (orcs, goblins, and the like) lose 6 Mettle for good (to a minimum of 3).'], [/the target has 1 hit point per level or hit die \(using its current reduced figure, of course\), with a minimum of 1 hit point/, 'the target has 1 Mettle']],
    'Reincarnate': [[/The target loses one level \(or hit die\); this is a real reduction, not a negative level, and is not subject to magical restoration\./, 'The target loses one rank in a skill of their choice (a monster loses 6 Mettle); this loss is permanent.'], [/If the target was 1st level, instead of a hit point reduction its new Constitution score is reduced by 2\./, 'If they have no ranks to lose, their Constitution drops by 2 instead.'], [/such characters will usually be fighters with a level equal to[\s\S]*?or less\./, 'they start as new Trailblazers.']],
    'Restoration': [[/removes a single negative level from a creature who has suffered energy drain\./, 'undoes one energy drain a creature has suffered.'], [/At 16th level, two negative levels may be removed\./, 'At rank 6 it undoes two.'], [/This spell cannot restore any levels lost permanently/, 'This spell cannot restore anything lost permanently']],
    'Speak with Dead': [[/one question per two caster levels/, 'one question per rank']],
    'Spiritual Hammer': [[/It deals 1d6 hit points of damage per strike, \+1 point per three caster levels \(maximum of \+5\)\./, 'It deals 3 damage per strike, +1 at rank 3 and at rank 5.']],
    'Sticks to Snakes': [[/1d4 hit dice worth of normal \(not giant\) snakes per every four caster levels/, 'about 15 Mettle worth of normal (not giant) snakes per 2 ranks']],
    'Fireball': [[/suffer 1d6 points of damage per caster level/, 'suffer 4 damage per rank'], [/suffer 1d6 points of damage per level/, 'suffer 4 damage per rank']],
    'Lightning Bolt': [[/suffer 1d6 points of damage per caster level/, 'suffer 4 damage per rank'], [/suffer 1d6 points of damage per level/, 'suffer 4 damage per rank']],
    'Teleport': [[/(\d+) pounds per (?:caster )?level above 10 ?th/, (m, n) => (2 * n) + ' pounds per rank above rank 5']],
    'Word of Recall': [[/(\d+) pounds per (?:caster )?level above 10 ?th/, (m, n) => (2 * n) + ' pounds per rank above rank 5']],
    'Phantasmal Force': [[/more creatures than the caster's level/, "more creatures than twice the caster's rank"]],
    'Create Food': [[/(?:3|three) men or one horse per (?:caster )?level/, '6 men or 2 horses per rank']],
    'Hallucinatory Terrain': [[/one 10.?yard cube per (?:caster )?level/, 'two 10-yard cubes per rank']],
    'Wizard Lock': [[/a Magic-User three or more levels higher than the caster/, 'a caster at least two ranks higher in the same school']] };
  CL.spellText = (n, txt) => { let t = String(txt || ''); (CL.LVFIX[n] || []).forEach(([a, b]) => { t = t.replace(a, b); }); return CL.tntText(CL.lvText(t), CL.schoolOf(n) === 'destruction'); };
  CL.rdText = t => CL.lvText(CL.tntText(t));
  CL.NEW_TEXT = {
    'Bound Weapon': 'A glowing weapon of your choice appears in your hand for 2 rounds per rank. Base damage 4, it never takes wear, and you attack with your Conjuration rank instead of a weapon skill.',
    'Bound Companion': 'Call a creature from your list to fight or work beside you: 5 rounds per rank in a fight, 10 minutes per rank outside one. Spell level = its Hit Dice, no more than your Conjuration rank. One at a time.',
    'Bound Illusion': 'Make a figure, creature or object that isn\'t there, up to 100 ft per rank away. You move it and speak through it while you concentrate, up to 10 minutes per rank. It can\'t hurt anyone; anyone who touches or attacks it sees through it.'
  };
  CL.NOTE = { 'Magic Missile': '4 damage per missile, never misses; 1 missile, 2 at rank 3, 3 at rank 5.', 'Fireball': '4 damage per rank to everyone in the area; Reflex against the casting roll halves it. Goes past armor.', 'Lightning Bolt': '4 damage per rank to everyone in the line; Reflex against the casting roll halves it. Goes past armor.', 'Ice Storm': '12 + rank damage in the area; Reflex halves it.', 'Cure Light Wounds': 'Restores 4 + rank Mettle.', 'Cure Serious Wounds': 'Restores 7 + 2 × rank Mettle.' };
  CL.schoolAb = k => k === 'restoration' || k === 'divination' ? 'wis' : 'int';
  // armor gets in the way of casting: chain −2, plate −4, a shield −1; Heavy Armor rank 5+ halves the armor part
  CL.armorPen = t => { const g = CL.gear(t); let a = 0; if (g.ar) { const n = (g.ar.base || g.ar.n || '').toLowerCase(); a = /plate/.test(n) ? 4 : /chain|banded|splint|scale/.test(n) ? 2 : 0; if (a && CL.rank(t, 'heavy') >= 5) a = Math.floor(a / 2); } return a + (g.sh ? 1 : 0); };
  // casting: easy spells (rank ≥ 2 × level) always work; with no pressure (outside a fight) the odds of working double
  CL.castRoll = (t, name, level, calm) => {
    const k = CL.schoolOf(name) || 'destruction', r = CL.rank(t, k), m = BR.mod(t.abil[CL.schoolAb(k)] | 0), pen = CL.half(CL.armorPen(t)), target = level + 2;
    if (r && r >= 2 * level) return { k, rank: r, die: 20, total: Math.max(target, CL.POOL_AVG[r] + CL.abSym(m) - pen), target, ok: true, miscast: false, easy: true, text: 'easy for ' + CL.SCHOOL_NAME[k] + ' ' + r + ' (rank at least twice the spell\'s level): it simply works' };
    const abv = r ? m : Math.min(0, m), bx = CL.boostOf(t, 'mental'); let P = CL.pool(r, abv, false, 'mental', -pen, bx), calmTxt = '';
    // no pressure: roll twice and keep the better
    if (calm) { const P2 = CL.pool(r, abv, false, 'mental', -pen, bx && bx.help ? { help: bx.help, by: bx.by } : null); calmTxt = ' · no pressure, two tries: ' + P.total + ' and ' + P2.total; if (P2.total > P.total || P.fumble) P = P2; if (P.fumble) P = Object.assign({}, P, { die: 10, fumble: false }); }
    const ok = P.crit || (!P.fumble && P.total >= target), miscast = P.fumble && !calm;
    const bits = [CL.SCHOOL_NAME[k] + ' ' + r]; if (m) bits.push(CL.schoolAb(k).toUpperCase() + ' ' + BR.sg(m)); if (pen) bits.push('armor −' + pen);
    return { k, rank: r, die: P.die, total: P.total, target, ok, miscast, text: P.text + ' (' + bits.join(', ') + ') vs ' + target + calmTxt + (ok ? ' ✓' : ' ✗') };
  };

  CL.MISCAST = ['Nothing happens, but it costs double Mental', 'The caster is dazed for 1 round', 'The magic snaps back: the caster takes damage (1 + the symbols on two Mental dice, at most 4)', 'The spell goes off on the nearest other creature instead (the Talebearer\'s call what that means)']; // read one die: blank, one symbol, two symbols, the star
  CL.curLv = 0; CL.castDN = 0;
  // book spells with numbers re-set for the pools (rank = school rank)
  CL.fx = (n, rank, base) => {
    rank = Math.max(1, rank | 0); const o = Object.assign({}, base || BR.FX[n] || {});
    if (n === 'Cure Light Wounds') return Object.assign(o, { heal: String(4 + rank), rev: { touchAtk: true, dmg: String(4 + rank) } });
    if (n === 'Cure Serious Wounds') return Object.assign(o, { heal: String(7 + 2 * rank), perLvl: 0, rev: { touchAtk: true, dmg: String(7 + 2 * rank), perLvl: 0 } });
    if (n === 'Magic Missile') return Object.assign(o, { missiles: true, mmN: rank >= 5 ? 3 : rank >= 3 ? 2 : 1, mmDmg: 4 });
    if (n === 'Fireball' || n === 'Lightning Bolt') return Object.assign(o, { area: String(4 * rank), save: 10 });
    if (n === 'Ice Storm') return Object.assign(o, { area: String(12 + rank), save: 10 });
    if (n === 'Bound Weapon') return { bound: 'weapon', t: 'self' };
    if (n === 'Bound Companion') return { bound: 'companion', t: 'self' };
    if (n === 'Bound Illusion') return { bound: 'illusion', t: 'self' };
    return BR.FX[n] ? o : null;
  };
  // monsters can't drop a claw: their own fumbles
  // the fumble tables: roll one die of any kind and read its face. Blank or one symbol is most likely; the star is the worst.
  // tricks in a fight (melee only): win by 2 or more and take one of these instead of the extra damage
  CL.TRICKS = { trip: { n: 'Trip', d: 'knock them prone' }, disarm: { n: 'Disarm', d: 'knock the weapon from their hand' }, push: { n: 'Shove', d: 'push them back 5 ft' }, feint: { n: 'Feint', d: '−1 on their next defense' }, grab: { n: 'Grab', d: 'seize hold: they can\'t move until they break free' } };
  CL.FACE4 = f => f <= 2 ? 0 : f <= 4 ? 1 : f === 5 ? 2 : 3;
  CL.FACE4_TXT = ['blank', 'one symbol', 'two symbols', 'the star'];
  CL.FUMBLE = ['Off balance: −1 on defense until their next turn', 'Weapon stuck or tangled: the next action frees it, or let it go', 'Weapon caught by the opponent: a Might roll against them to pull it free, or let go', 'Hurts themselves: base damage'];
  CL.MFUMBLE = ['gets in its own way, and nothing else happens', 'overreaches: −1 on its defense until its next turn', 'stumbles and falls prone', 'lashes out at the nearest creature of its own side instead: base damage'];
  CL.attack = (att, w, tgt, o) => {
    o = o || {}; att = clone(att); tgt = clone(tgt);
    const missile = o.mode === 'missile' || o.mode === 'throw', clA = CL.isCl(att), tr = CL.trait(w), lines = [], parts = [];
    let bonus = 0, rankA = 0, abA = 0, untrained = false, worse = false, skA = null;
    if (clA) { const sk = skA = CL.wskill(w, o.mode), r = CL.rank(att, sk), m = missile && o.mode !== 'throw' ? BR.mod(att.abil.dex) : o.mode === 'throw' ? BR.mod(att.abil.dex) : BR.mod(att.abil.str);
      rankA = r; abA = r ? m : Math.min(0, m); if (r) { parts.push(CL.BY[sk].n + ' ' + r + (m ? ', ' + (missile ? 'DEX ' : 'STR ') + BR.sg(m) : '')); } else { untrained = true; parts.push('untrained ' + CL.BY[sk].n + (m < 0 ? ', STR/DEX ' + m : '')); } }
    else { rankA = CL.monRank(att); parts.push('rank ' + rankA); }
    const sit = [];
    if (missile && o.band && o.band.m) sit.push([o.band.dis ? -8 : o.band.m, o.band.n + ' range']);
    if (missile && o.band && o.band.dis) { worse = true; parts.push('a long shot: your best die doesn\'t count'); }
    if (missile && o.engaged) sit.push([-5, 'engaged']);
    if (w.plus) sit.push([w.plus, 'magic']);
    if (o.sneak) sit.push([4 + (tr.quick ? 2 : 0), 'sneak attack' + (tr.quick ? ', quick blade' : '')]); else if (o.behind) sit.push([2, 'from behind']);
    if (o.charge) sit.push([2, 'charge']);
    if (hasC(att, 'Blessed')) sit.push([cv(att, 'Blessed'), 'bless']); if (hasC(att, 'Bane')) sit.push([-cv(att, 'Bane'), 'bane']);
    if (hasC(att, 'Blinded')) sit.push([-4, 'blinded']); if (hasC(tgt, 'Invisible') && !hasC(att, 'See Invisible') && !hasC(att, 'True Seeing')) sit.push([-4, 'invisible target']);
    if (tr.quick && !o.sneak && (hasC(tgt, 'Held') || hasC(tgt, 'Prone') || hasC(tgt, 'Surprised'))) sit.push([2, 'quick blade']);
    if (o.cover) sit.push([-o.cover, 'cover']); if (o.unseen) sit.push([2, 'from hiding']); if (o.dark) sit.push([-4, 'in the dark']); if (o.wx) sit.push([-o.wx.v, o.wx.n]); if (hasC(att, 'Enraged')) sit.push([2, 'enraged']);
    if (o.adj) sit.push([o.adj, 'other']);
    sit.forEach(([v0, n]) => { const v = CL.half(v0); if (untrained && v > 0) return; bonus += v; parts.push(n + ' ' + BR.sg(v)); });
    const AP = CL.pool(rankA, abA, worse, 'combat', bonus, clA ? CL.boostOf(att, 'combat') : o.mpush ? { push: 'luck', free: true } : null), die = AP.die;
    if (missile && o.band && o.band.short) { const shortL = [att.name + '\'s ' + w.n.toLowerCase() + ' falls well short: ' + tgt.name + ' is far beyond anything it can reach.']; if (BR.CL && BR.CL.isCl(att) && att.cl) { att.cl.might = Math.max(0, (att.cl.might | 0) - 1); shortL.push(att.name + ' loses 1 Might (' + att.cl.might + ' left)'); } return { att, tgt, hit: false, dmg: 0, head: att.name + ' → ' + tgt.name + ' · ' + w.n + ': falls short', lines: shortL, roll: 0 }; }
    if (tgt.illusion) { tgt.dead = true; tgt.hp = 0; lines.push(att.name + '\'s ' + w.n + ' passes straight through ' + tgt.name + ': it was an illusion, and it fades!'); return { att, tgt, hit: false, dmg: 0, head: att.name + ' → ' + tgt.name + ': an illusion!', lines, roll: die }; }
    const atkTot = AP.total, def = CL.defense(tgt, missile), dd = def.die, margin = atkTot - def.total;
    lines.push(att.name + ' attacks: ' + AP.text + ' (' + parts.join(', ') + ')');
    lines.push(def.text || (tgt.name + ' defense ' + def.total));
    let hit, dmg = 0, base = CL.base(w.two_dmg && o.twoHand ? w.two_dmg : w.dmg), strB = clA && (!missile || o.mode === 'throw') ? BR.mod(att.abil.str) : 0; base = Math.max(1, base + strB + (w.plus | 0) + (hasC(att, 'Striking') ? 3 : 0));
    if (!clA && hasC(att, 'Disarmed') && /weapon/i.test(w.n || '')) { base = 1; att.conds = (att.conds || []).filter(c => c.n !== 'Disarmed'); lines.push(att.name + ' is disarmed: bare hands this time (base 1), and it snatches up another weapon.'); }
    const crackGear = () => { if (!CL.isCl(tgt) || !def.stance) return; const g = CL.gear(tgt), i = def.stance === 'block' ? g.sh : def.stance === 'parry' ? g.wp : g.ar; if (!i) return; const it = (tgt.items || []).find(x => x.id === i.id); it.crack = (it.crack | 0) + 1;
      if (CL.wearOf(tgt, it) - it.crack <= 0) { it.broken = true; it.off = true; it.n = it.n + ' (broken)'; lines.push('💥 ' + tgt.name + '\'s ' + i.n + ' breaks!'); } else lines.push('The blow cracks ' + tgt.name + '\'s ' + i.n + ': 1 less wear until it\'s repaired.'); };
    if (die === 1) { hit = false; }
    else if (dd === 20 && die !== 20) { hit = false; }
    else if (die === 20 && dd === 20) { hit = true; dmg = base; lines.push('Both Flourish: base damage only.'); }
    else if (die === 20) { hit = true; const st = margin > 0 ? CL.step(margin) : 0; dmg = 2 * base + 2 * st; lines.push('Flourish: double damage (' + base + ' × 2' + (st ? ' + step ' + st + ' × 2' : '') + ')'); crackGear(); }
    else if (margin > 0) { hit = true; dmg = base + CL.step(margin); }
    else if (margin === 0) { hit = true; dmg = 1; } // a tie: a glancing blow, 1 damage
    else if (dd === 1) { hit = true; dmg = base; lines.push(tgt.name + ' fumbles the defense: the blow lands anyway'); }
    else hit = false;
    // a trick: win by 2 or more (or Flourish) and trade the extra damage for tripping, disarming, shoving, feinting or grabbing
    let trick = null;
    if (o.trick && !missile && hit) { if (die === 20 || (margin >= 2 && dd !== 1)) { trick = o.trick; if (die !== 20) dmg = base; lines.push('🎭 Trick: ' + CL.TRICKS[trick].n.toLowerCase() + (die === 20 ? ' (on top of the Flourish)' : ' instead of the extra damage') + '.'); } else lines.push('Not enough for the ' + CL.TRICKS[o.trick].n.toLowerCase() + ' (it needs a win by 2): an ordinary hit.'); }
    if (hit && !(die === 20) && !(dd === 1 && margin < 0) && margin !== 0) lines.push('Damage ' + base + (CL.step(margin) && !trick ? ' + ' + CL.step(margin) + ' (won by ' + margin + ')' : '') + ' = ' + dmg);
    // using a skill well marks it: a hit for the attacker, a blow turned aside for a defender who rolled. A Flourish marks it twice.
    if (clA && hit && skA) CL.markSk(att, skA, die === 20);
    if (!hit && CL.isCl(tgt) && def.stance && dd != null) CL.markSk(tgt, def.stance, dd === 20);
    // what else happens around the blow
    if (hit && margin === 0 && die !== 20) lines.push('A tie: a glancing blow for 1 damage, and');
    if (hit && margin >= 0 && margin <= 1 && die !== 20) lines.push('A narrow hit: ' + att.name + ' may push ' + tgt.name + ' back 5 ft.');
    if (dd === 1) { if (!hasC(tgt, 'Off Balance')) (tgt.conds = tgt.conds || []).push({ n: 'Off Balance' }); }
    if (!hit && dd === 20 && die !== 1) { lines.push(tgt.name + ' Flourishes and turns the blow aside!' + (!missile ? ' Counter: ' + att.name + ' takes base damage.' : ' They may slip away a square.'));
      if (!missile && CL.isCl(tgt)) { const g = CL.gear(tgt), tw = g.wp ? Object.assign({}, BR.weaponDef(g.wp.base || g.wp.n) || {}, g.wp) : { dmg: '1d3' }; let cd = Math.max(1, CL.base(tw.dmg) + BR.mod(tgt.abil.str) + (tw.plus | 0)); cd = CL.soak(att, cd, null, CL.trait(tw), lines); if (cd > 0) BR.damage(att, cd, lines); } }
    if (!hit && margin <= -3 && die !== 1 && dd !== 20) { lines.push(att.name + ' is thrown off balance (−1 on their next defense).'); if (!hasC(att, 'Off Balance')) (att.conds = att.conds || []).push({ n: 'Off Balance' }); }
    if (!hit && clA) { const cost = die === 1 ? Math.max(1, CL.step(-margin)) : CL.step(-margin); if (cost) { att.cl.might = Math.max(0, (att.cl.might | 0) - cost); lines.push(att.name + ' loses ' + cost + ' Might (' + att.cl.might + ' left)' + (att.cl.might ? '' : ': spent! No attacks until the end of their next turn')); if (!att.cl.might) CL.drop(att, 'might', []); } }
    if (die === 1 && clA) { const f = CL.FACE4(Math.floor(Math.random() * 6) + 1); lines.push('Fumble! One die shows ' + CL.FACE4_TXT[f] + ': ' + CL.FUMBLE[f] + (f === 3 ? ' (' + base + ')' : '') + '.'); if (f === 3) BR.damage(att, base, lines); if (f === 0 && !hasC(att, 'Off Balance')) (att.conds = att.conds || []).push({ n: 'Off Balance' }); }
    else if (die === 1) { const f = CL.FACE4(Math.floor(Math.random() * 6) + 1); lines.push('Fumble! One die shows ' + CL.FACE4_TXT[f] + ': ' + att.name + ' ' + CL.MFUMBLE[f] + (f === 3 ? ' (' + base + ')' : '') + '.');
      if (f === 1 && !hasC(att, 'Off Balance')) (att.conds = att.conds || []).push({ n: 'Off Balance' }); if (f === 2 && !hasC(att, 'Prone')) (att.conds = att.conds || []).push({ n: 'Prone' }); }
    if (hit && dmg > 0) {
      if (tgt.magicOnly && !w.plus && !w.natural) { lines.push(tgt.name + ' can only be harmed by magic weapons: no effect.'); dmg = 0; }
      else if (tgt.silverOnly && !w.plus && !w.silver && !w.natural) { lines.push(tgt.name + ' can only be harmed by silver or magic weapons: no effect.'); dmg = 0; }
      if (dmg) { const left = CL.soak(tgt, dmg, def.stance, tr, lines); if (left > 0) { BR.damage(tgt, left, lines, { sub: o.sub || w.sub }); } else lines.push('The gear takes it all.'); dmg = left; }
    }
    // a defense used up the Off Balance penalty
    if (dd != null || !CL.isCl(tgt)) tgt.conds = (tgt.conds || []).filter(c => !(c.n === 'Off Balance' && dd !== 1));
    if (trick && !tgt.dead) { if (trick === 'trip') { if (!hasC(tgt, 'Prone')) (tgt.conds = tgt.conds || []).push({ n: 'Prone' }); lines.push(tgt.name + ' goes down: prone.'); }
      if (trick === 'feint') { if (!hasC(tgt, 'Off Balance')) (tgt.conds = tgt.conds || []).push({ n: 'Off Balance' }); lines.push(tgt.name + ' bites on the feint: off balance (−1 on their next defense).'); } }
    const head = att.name + ' → ' + tgt.name + ' · ' + w.n + ': ' + (hit ? (dmg ? 'hit for ' + dmg : 'hit, soaked') : 'miss');
    return { att, tgt, hit, dmg, head, lines, roll: die, stance: def.stance, soaked: hit && !dmg, push: hit && !missile && margin >= 0 && margin <= 1 && die !== 20 && !tgt.dead && !trick, trick: tgt.dead ? null : trick };
  };
  // a monster on a classless table: Mettle = Hit Dice × 6, natural wear from its armor, defense 10 + attack bonus
  // a monster's TrailsNTales numbers, from the book entry or a token: Mettle, fixed defense, natural wear, base damage per attack
  CL.monInfo = m => { const hd = Math.max(.5, +m.hd || 1), hds = m.hds || (m.mi != null && window.BFD && BFD.monsters[m.mi] ? BFD.monsters[m.mi].hds : ''), bonus = (/^[\d.\/]+\s*([+-]\s*\d+)/.exec(String(hds || '')) || [])[1];
    const ab = (m.ab | 0), atk = (m.atk || m.attacks || []).map(a => ({ n: a.n, cnt: a.cnt || 1, base: CL.base(a.dmg), note: a.note || '' }));
    return { hd, mettle: Math.max(2, Math.round(hd * 6) + (bonus ? parseInt(String(bonus).replace(/\s/g, ''), 10) : 0)), def: CL.POOL_AVG[CL.monSk(m, 'dodge')], sk: CL.monSkTxt(m), rank: Math.max(0, Math.min(6, Math.ceil(ab / 2))), wear: Math.max(0, (m.ac | 0) - 11), ab, atk }; };
  CL.atkTxt = I => I.atk.map(a => (a.cnt > 1 ? a.cnt + ' × ' : '') + a.n + ' ' + a.base + (a.note ? ' (' + a.note + ')' : '')).join(', ') || 'none';
  CL.monster = t => { if (!t || t.kind === 'pc' || (t.cl && t.cl.conv)) return t;
    const m = CL.monInfo(t).mettle; t.cl = { conv: true, hp0: t.maxHp, mw: Math.max(0, (t.ac | 0) - 11) }; t.maxHp = m; t.hp = t.dead ? 0 : Math.min(m, Math.max(1, Math.round((t.hp | 0) / Math.max(1, t.cl.hp0) * m))); return t; };

  /* ---------- the paper doll: where each item is worn or carried ---------- */
  BR.SLOTS = ['head', 'neck', 'armor', 'cloak', 'back', 'gloves', 'main', 'off', 'ranged', 'ammo', 'belt', 'boots', 'ring1', 'ring2', 'hook1', 'hook2', 'hook3', 'hook4'];
  BR.SLOT_NAME = { head: 'Head', neck: 'Neck', armor: 'Armor', cloak: 'Cloak', back: 'Pack', gloves: 'Gloves', main: 'Main hand', off: 'Off hand', ranged: 'Ranged', ammo: 'Ammo', belt: 'Belt', boots: 'Boots', hook1: 'Belt hook', hook2: 'Belt hook', hook3: 'Belt hook', hook4: 'Belt hook', ring1: 'Ring', ring2: 'Ring', ready1: 'Ready 1', ready2: 'Ready 2' };
  BR.SLOT_TIP = { head: 'Headgear: helmets, hats, hoods, caps, veils, circlets and crowns', neck: 'Neck: amulets, necklaces, pendants and medallions', armor: 'Body armor: leather, chain mail, plate and the like', cloak: 'Cloak: cloaks, capes and mantles', back: 'Pack: a backpack, satchel, frame pack or sack', gloves: 'Hands: gloves, gauntlets and bracers',
    main: 'Main hand: a weapon', off: 'Off hand: a shield, or a second one-handed weapon', ranged: 'Ranged: bows, crossbows and slings', ammo: 'Ammo: arrows, bolts, sling stones and bullets (or a quiver)', belt: 'Belt: a magic belt or girdle', boots: 'Feet: boots, shoes, sandals and slippers', ring: 'Ring: one ring per hand',
    hook: 'Belt hook: one small or medium thing, like a dagger, sword, sling, quiver, waterskin, lantern, torch, potion, scroll or pouch. Quick to grab in a fight.' };
  BR.slotTip = sl => BR.SLOT_TIP[sl.replace(/2$/, '').replace(/^(ring|hook)\d$/, '$1')] || '';
  BR.isBowItem = i => { const d = BR.weaponDef(i.base || i.n) || {}; return !!d.bow; };
  BR.slotKind = i => { if (!i) return null; const n = ((i.base || '') + ' ' + (i.n || '')).toLowerCase();
    if (i.kind === 'armor') return i.ak === 'shield' ? 'shield' : 'armor';
    if (i.kind === 'weapon') return BR.isBowItem(i) ? 'ranged' : 'weapon';
    if (i.kind === 'ammo') return 'ammo';
    if (BR.packOf(i)) return 'back';
    if (/\bpouch\b/.test(n)) return 'pouch';
    if (/\b(helm|helmet|hat|cap|hood|circlet|crown|coif)\b/.test(n)) return 'head';
    if (/\b(amulet|necklace|pendant|periapt|medallion|torc|scarab)\b/.test(n)) return 'neck';
    if (/\b(cloak|cape|mantle)\b/.test(n)) return 'cloak';
    if (/\b(gloves?|gauntlets?|bracers?)\b/.test(n)) return 'gloves';
    if (/\b(belt|girdle|sash)\b/.test(n)) return 'belt';
    if (/\b(boots|shoes|slippers|sandals)\b/.test(n)) return 'boots';
    if (/\bring\b/.test(n)) return 'ring';
    return 'gear'; };
  // can this item go in that slot? (s2: the second weapon set's hands)
  BR.fits = (i, slot) => { const k = BR.slotKind(i), base = slot.replace(/2$/, '');
    if (/^hook/.test(slot)) { const z = BR.sizeOf(i); if (k === 'pouch' || k === 'ammo') return true; if (k === 'weapon') return z <= 4 && !/two-handed|great axe|maul|pole ?arm|quarterstaff/i.test(i.n || ''); if (k === 'ranged') return /sling/i.test(i.n || ''); return k === 'gear' && z <= 3; }
    if (base === 'main') return k === 'weapon';
    if (base === 'off') return k === 'shield' || k === 'weapon';
    if (base === 'ranged') return k === 'ranged';
    if (slot === 'ammo') return k === 'ammo' || /\b(quiver|bolt case|sling bullets?|stones)\b/i.test(i.n || '');
    if (/^ring/.test(slot)) return k === 'ring';
    return k === slot; };
  BR.handSlots = t => (t.wset | 0) === 2 ? ['main2', 'off2', 'ranged2'] : ['main', 'off', 'ranged'];
  // worn and wielded items are the ones the rules use; everything else is in the pack
  BR.invSync = t => { const hs = BR.handSlots(t);
    (t.items || []).forEach(i => { const k = BR.slotKind(i);
      if (k === 'armor') i.off = i.slot !== 'armor';
      else if (k === 'shield') i.off = !hs.includes(i.slot);
      else if (k === 'weapon' || k === 'ranged') { if (!i.bound) i.off = !hs.includes(i.slot); } }); return t; };
  BR.invFix = t => { if (!t || t.kind !== 'pc' || t.sys !== 'bf') return t;
    if (t.inv) { const pk = (t.items || []).find(i => !i.slot && !i.strap && !i.inPouch && BR.slotKind(i) === 'back'); if (pk && !(t.items || []).some(i => i.slot === 'back')) pk.slot = 'back';
      if ((t.inv | 0) < 4) { const am = (t.items || []).find(i => !i.slot && !i.strap && !i.inPouch && i.kind === 'ammo'); if (am && !(t.items || []).some(i => i.slot === 'ammo')) am.slot = 'ammo'; }
      if ((t.inv | 0) < 3) { (t.items || []).forEach(i => { if (i.slot === 'ready1') i.slot = 'hook1'; else if (i.slot === 'ready2') i.slot = 'hook2'; else if (i.slot === 'belt' && /pouch/i.test(i.n || '')) i.slot = (t.items.some(o => o.slot === 'hook3') ? 'hook4' : 'hook3'); }); } t.inv = 4; }
    if (t.inv) return BR.invSync(t);
    const it = t.items || [], take = (slot, f) => { if (it.some(i => i.slot === slot)) return; const i = it.find(x => !x.slot && f(x)); if (i) i.slot = slot; };
    take('armor', i => BR.slotKind(i) === 'armor' && !i.off); take('off', i => BR.slotKind(i) === 'shield' && !i.off);
    take('main', i => BR.slotKind(i) === 'weapon'); take('ranged', i => BR.slotKind(i) === 'ranged');
    if (!it.some(i => i.slot === 'off')) take('off', i => BR.slotKind(i) === 'weapon' && /dagger|hand axe|club/i.test(i.n || ''));
    ['head', 'neck', 'cloak', 'gloves', 'belt', 'boots', 'back'].forEach(sl => take(sl, i => BR.slotKind(i) === sl));
    take('ring1', i => BR.slotKind(i) === 'ring'); take('ring2', i => BR.slotKind(i) === 'ring');
    take('ammo', i => i.kind === 'ammo');
    take('hook1', i => !!i.potion || /potion|scroll/i.test(i.n || '')); take('hook2', i => !!i.potion || /potion|scroll/i.test(i.n || ''));
    t.wset = 1; t.inv = 4; return BR.invSync(t); };

  /* ---------- packs: how much fits inside, and what can be strapped outside ---------- */
  BR.PACKS = [ // [match, name, space inside, straps]
    [/pack,? small|small pack|satchel/i, 'Small pack', 12, 8],
    [/pack,? large|large pack|frame pack/i, 'Large pack', 36, 8],
    [/^(?!saddle).*\b(backpack|pack)\b/i, 'Backpack', 24, 8],
    [/sack, large|large sack/i, 'Large sack', 20, 0],
    [/sack, small|small sack/i, 'Small sack', 8, 0]];
  BR.packOf = i => i ? (BR.PACKS.find(p => p[0].test(i.n || '')) || null) : null;
  // how much room an item takes inside a pack (a potion is 1)
  BR.sizeOf = i => { if (!i) return 0; if (i.size != null) return +i.size; const n = ((i.base || '') + ' ' + (i.n || '')).toLowerCase(), q = Math.max(1, i.qty | 0);
    if (i.kind === 'armor') return i.ak === 'shield' ? 6 : /plate/.test(n) ? 18 : /chain|banded|splint|scale/.test(n) ? 12 : 8;
    if (i.kind === 'weapon') { if (/pole ?arm|quarterstaff|lance|pike|halberd|ladder/.test(n)) return 8; if (/two-handed|great axe|maul|crossbow|longbow/.test(n)) return 6; if (/shortbow|battle axe|longsword|scimitar|mace|warhammer|spear/.test(n)) return 4; if (/dagger|sling|dart/.test(n)) return /sling/.test(n) ? 1 : 2; return 3; }
    if (i.kind === 'ammo') return Math.max(1, Math.ceil(q / 10));
    if (BR.packOf(i)) return 2;
    const T = [[/\bcoins?\b|gold pieces|silver pieces|copper pieces|platinum pieces/, 0], [/candles?, 12/, 1], [/\bring\b|earring|gem|jewel|pearl|key\b|needle|whistle|quill knife|quill|paper|chalk|die\b|dice/, 0.01], [/candle|holy symbol|amulet|pendant|necklace/, 0.1], [/scroll(?! case)|mirror|ink|whetstone|tinderbox|flint|deck of cards/, 0.5], [/potion|vial|holy water|oil|bottle|padlock/, 1], [/rations?.*week/, 7], [/rations?/, 1], [/torch/, 3], [/waterskin|wineskin/, 2],
      [/rope.*silk/, 3], [/rope/, 5], [/grappling/, 3], [/spikes/, 2], [/lantern/, 3], [/manacles/, 2], [/spellbook|book/, 3], [/map or scroll case|case/, 2], [/blanket|bedroll/, 4], [/tent, small/, 8], [/tent/, 20],
      [/pole|ladder/, 30], [/cloak|clothing|outfit|robe/, 3], [/thieves'? (picks|tools)/, 2], [/belt pouch|pouch/, 1], [/quiver|bolt case/, 2], [/saddle/, 12], [/bit and bridle|horseshoes/, 4]];
    const hit = T.find(([re]) => re.test(n)); if (hit) return Math.round(hit[1] * ((i.kind === 'gear' && q > 1 && hit[1] <= 2) ? q : 1) * 100) / 100;
    return Math.max(1, Math.round(i.wt || 1)); };
  // these can ride on the outside of a pack: a rope, a bedroll, a lantern, a weapon, a shield
  // sizes written the friendly way: ¼, ½, 1½
  BR.sizeTxt = v => { v = +v || 0; if (v > 0 && v < 0.05) return 'tiny'; v = Math.round(v * 10) / 10; const w = Math.floor(v + 1e-9), f = Math.round((v - w) * 100) / 100, fr = f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : f ? null : ''; if (fr === null) return String(Math.round(v * 10) / 10); return (w || !fr ? String(w) : '') + fr; };
  BR.canStrap = i => !!i && (/\bpouch\b/i.test(i.n || '') || i.kind === 'weapon' || (i.kind === 'armor' && i.ak === 'shield') || /rope|blanket|bedroll|tent|lantern|waterskin|wineskin|pole|grappling|quiver|bolt case|torch|shovel|pick\b|ladder/i.test(i.n || ''));
  BR.packInfo = t => { const it = t.items || [], pk = it.find(i => i.slot === 'back'), P = BR.packOf(pk);
    const cap = P ? P[2] : 4, straps = P ? P[3] : 0;
    const loose = it.filter(i => !i.slot && i !== pk && !(i.inPouch && it.some(x => x.id === i.inPouch))), out = loose.filter(i => i.strap), inside = loose.filter(i => !i.strap);
    const used = Math.round(inside.reduce((a, i) => a + BR.sizeOf(i), 0) * 100) / 100;
    return { pack: pk || null, pockets: !P, name: P ? P[1] : 'Pockets', cap, used, straps, strapped: out, inside, over: used > cap || out.length > straps }; };
  // pouches hold small things; a pouch on a belt hook or a pack strap keeps them quick to grab
  BR.POUCH_SPACE = 3;
  BR.fitsPouch = i => !!i && BR.sizeOf(i) <= 1 && !['armor', 'shield', 'back', 'pouch'].includes(BR.slotKind(i));
  BR.pouchInfo = (t, p) => { const inn = (t.items || []).filter(i => i.inPouch === p.id); return { items: inn, used: Math.round(inn.reduce((a, i) => a + BR.sizeOf(i), 0) * 100) / 100, cap: BR.POUCH_SPACE, quick: /^hook/.test(p.slot || '') || !!p.strap || (!p.slot && !(t.items || []).some(i => i.slot === 'back')) }; };
  // small things you can reach in a fight without digging: on a belt hook, or in a pouch on a hook or strap
  BR.quickOf = t => { const it = t.items || [], noPack = !it.some(i => i.slot === 'back'), quickPouch = id => { const p = it.find(x => x.id === id); return p && (/^hook/.test(p.slot || '') || p.strap || (noPack && !p.slot)); };
    const pockets = !it.some(i => i.slot === 'back') ? it.filter(i => !i.slot && !i.strap && !i.inPouch && BR.sizeOf(i) <= 1) : [];
    return it.filter(i => (/^hook/.test(i.slot || '') && BR.slotKind(i) !== 'pouch') || (i.inPouch && quickPouch(i.inPouch))).concat(pockets); };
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
    if (BR.house.classless && BR.CL && (t.cls === 'classless' || t.kind !== 'pc')) return BR.CL.save(t, BR.to3(i, kind), adj);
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
  BR.morale = (t, adj) => { const ml = t.ml || 7; if (ml >= 12) return { ok: true, r: 0, text: 'Morale 12: never breaks' };
    // TrailsNTales: Resolve dice for its rank against 3, a symbol better for every 2 points of morale above 7 (worse below)
    if (BR.house.classless && BR.CL) { const CL = BR.CL, rank = t.mk || t.ab != null ? CL.monSk(t, 'resolve') : 1, sit = Math.round(((ml | 0) - 7) / 2) + CL.half(adj | 0), P = CL.pool(rank, 0, false, 'mental', sit), ok = P.crit || (!P.fumble && P.total >= 3);
      return { ok, r: P.total, text: 'morale: Resolve ' + P.text + ' vs 3' + (ok ? ' ✓ stands' : ' ✗ breaks') }; } const a = R.die(6), b = R.die(6), r = a + b; const ok = r <= ml + (adj | 0); return { ok, r, text: 'morale 2d6 = ' + r + ' vs ' + (ml + (adj | 0)) + (ok ? ' ✓ stands' : ' ✗ breaks') }; };
  BR.reaction = chaMod => { const r = R.die(6) + R.die(6) + (chaMod | 0); return { r, res: r <= 2 ? 'Immediate attack' : r <= 7 ? 'Unfavorable' : r <= 11 ? 'Favorable' : 'Very favorable' }; };

  /* ---------- exploration: searching and listening ---------- */
  BR.secretRange = t => { let r = 1; if (t.abil && (t.abil.int | 0) >= 15) r = 2; if (t.race === 'elf') r += 1; return r; };
  BR.trapFind = t => { const th = BR.thief(t); const thiefPct = th ? th.find(a => a.n === 'Remove Traps').v : 0; const dw = t.race === 'dwarf' ? 2 : 1; return { pct: thiefPct, d6: dw, best: thiefPct / 100 > dw / 6 ? 'thief' : 'd6' }; };
  BR.listenFind = t => { const th = BR.thief(t); return th ? { pct: th.find(a => a.n === 'Listen').v } : { d6: 1 }; };

  /* ---------- weapons & attacks ---------- */
  BR.weaponDef = n => D.weapons.find(w => w.n === n);
  BR.weapons = t => {
    if (!(t.kind === 'pc' && t.sys === 'bf')) return (t.attacks || []).map(a => ({ n: a.n, dmg: a.dmg, cnt: a.cnt || 1, note: a.note, natural: true }));
    const ws = (t.items || []).filter(i => i.kind === 'weapon' && (!t.inv || !i.off || i.bound)).map(i => {
      const d = BR.weaponDef(i.base || i.n) || {}; return Object.assign({}, d, { n: i.n, id: i.id, dmg: i.dmg || d.dmg, plus: i.plus | 0 }, i.bound ? { bound: true } : {}, i.improv ? { improv: true, fragile: !!i.fragile, thrown: i.thrown || null, blunt: true } : {});
    });
    ws.push({ n: 'Punch', dmg: '1d3', unarmed: true, sub: true });
    return ws;
  };
  BR.isMissile = w => !!(w.bow);
  BR.canCharge = w => !!w && (w.natural || /spear|lance|pole ?arm|polearm|halberd|pike|glaive|trident/i.test((w.base || '') + ' ' + (w.n || '')));
  BR.rangeBand = (w, ft) => { const r = w.bow || w.thrown; if (!r) return null; return ft <= r[0] ? { m: 1, n: 'short' } : ft <= r[1] ? { m: 0, n: 'medium' } : ft <= r[2] ? { m: -2, n: 'long' } : ft <= 2 * r[2] ? { m: -5, n: 'beyond long', dis: true } : { m: -5, n: 'hopeless', dis: true, short: true }; };
  // o: {dist, mode:'melee'|'throw'|'missile', behind, sneak, charge, sub, adj}
  BR.attack = (att, w, tgt, o) => {
    if (BR.house.classless && BR.CL && BR.CL.attack) return BR.CL.attack(att, w, tgt, o);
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
    if (o.cover) { bonus -= o.cover; parts.push('cover −' + o.cover); } if (o.unseen) { bonus += 2; parts.push('from hiding +2'); } if (o.dark) { bonus -= 4; parts.push('in the dark −4'); } if (o.wx) { bonus -= o.wx.v; parts.push(o.wx.n + ' −' + o.wx.v); } if (hasC(att, 'Enraged')) { bonus += 2; parts.push('enraged +2'); }
    if (o.adj) { bonus += o.adj; parts.push('other ' + BR.sg(o.adj)); }
    let ac = BR.acOf(tgt) + BR.acMods(tgt);
    if (tgt.race === 'halfling' && !missile && (att.sz || 1) > 1) ac += 2;
    if ((tgt.conds || []).some(c => c.n === 'Magic Shield')) ac += missile ? 3 : 0; // +3 melee already in acOf; missiles get +6
    if ((tgt.conds || []).some(c => ['Asleep', 'Paralyzed', 'Unconscious', 'Held'].includes(c.n))) ac = Math.min(ac, 0);
    const mi = (tgt.conds || []).find(c => c.n === 'Mirror Image');
    if (mi && mi.v > 0 && !o.area) { mi.v--; if (!mi.v) tgt.conds = tgt.conds.filter(c => c.n !== 'Mirror Image'); return { att, tgt, hit: false, dmg: 0, head: att.name + ' → ' + tgt.name + ' · ' + w.n + ': strikes a figment', lines: ['The attack strikes one of ' + tgt.name + '\'s mirror images, which vanishes (' + mi.v + ' left).'], roll: 0 }; }
    if (missile && hasC(tgt, 'Missile Ward') && !w.plus && !w.magic && !w.natural) return { att, tgt, hit: false, dmg: 0, head: att.name + ' → ' + tgt.name + ' · ' + w.n + ': warded off', lines: ['Protection from normal missiles turns the ' + (w.n || 'missile') + ' aside.'], roll: 0 };
    if (missile && o.band && o.band.short) { const shortL = [att.name + '\'s ' + w.n.toLowerCase() + ' falls well short: ' + tgt.name + ' is far beyond anything it can reach.']; if (BR.CL && BR.CL.isCl(att) && att.cl) { att.cl.might = Math.max(0, (att.cl.might | 0) - 1); shortL.push(att.name + ' loses 1 Might (' + att.cl.might + ' left)'); } return { att, tgt, hit: false, dmg: 0, head: att.name + ' → ' + tgt.name + ' · ' + w.n + ': falls short', lines: shortL, roll: 0 }; }
    let r = R.die(20); if (missile && o.band && o.band.dis) { const r2 = R.die(20); parts.push('a long shot: 2d20 low ' + r + '/' + r2); r = Math.min(r, r2); }
    const total = r + bonus, hit = r === 20 ? true : r === 1 ? false : total >= ac;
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
    if (t.cls === 'classless') { const was = t.hp | 0, con = (t.abil && t.abil.con) || 10; t.hp = was - amt;
      if (t.hp <= -con) { t.dead = true; remC(t, 'Dying'); lines.push(t.name + ' is dead (' + t.hp + ' Mettle, past their Constitution of ' + con + ').'); return lines; }
      if (t.hp <= 0) { addC(t, 'Unconscious'); lines.push(was > 0 ? t.name + ' drops: Mettle ' + t.hp + ', knocked out. Dead at −' + con + '.' : t.name + ' is hit while down: Mettle ' + t.hp + ' (dead at −' + con + ').'); }
      return lines; }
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
  BR.nightRest = (t, bedrest) => { if (t.dead) return 0; if (t.cls === 'classless' && BR.CL) { BR.CL.fix(t); const b = t.hp | 0; t.clLast = BR.CL.longRest(t); return (t.hp | 0) - b; } const g = BR.heal(t, bedrest ? 2 : 1); if (t.spells) t.spells.prep = (t.spells.prep || []).map(p => Object.assign(p, { used: false })); return g; };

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
