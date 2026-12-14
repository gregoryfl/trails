/* SRD 5.2 data for Trails & Tales.
   This work includes material from the System Reference Document 5.2 ("SRD 5.2")
   by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd.
   The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License. */
(function (root) {
  const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const AB_NAME = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

  const SKILLS = {
    'Acrobatics': 'dex', 'Animal Handling': 'wis', 'Arcana': 'int', 'Athletics': 'str', 'Deception': 'cha',
    'History': 'int', 'Insight': 'wis', 'Intimidation': 'cha', 'Investigation': 'int', 'Medicine': 'wis',
    'Nature': 'int', 'Perception': 'wis', 'Performance': 'cha', 'Persuasion': 'cha', 'Religion': 'int',
    'Sleight of Hand': 'dex', 'Stealth': 'dex', 'Survival': 'wis'
  };

  // [name, category, melee|ranged, damage, type, properties, [normal,long] range, versatile die, mastery]
  const W = [
    ['Club', 'simple', 'melee', '1d4', 'bludgeoning', ['light'], null, null, 'Slow'],
    ['Dagger', 'simple', 'melee', '1d4', 'piercing', ['finesse', 'light', 'thrown'], [20, 60], null, 'Nick'],
    ['Greatclub', 'simple', 'melee', '1d8', 'bludgeoning', ['two-handed'], null, null, 'Push'],
    ['Handaxe', 'simple', 'melee', '1d6', 'slashing', ['light', 'thrown'], [20, 60], null, 'Vex'],
    ['Javelin', 'simple', 'melee', '1d6', 'piercing', ['thrown'], [30, 120], null, 'Slow'],
    ['Light Hammer', 'simple', 'melee', '1d4', 'bludgeoning', ['light', 'thrown'], [20, 60], null, 'Nick'],
    ['Mace', 'simple', 'melee', '1d6', 'bludgeoning', [], null, null, 'Sap'],
    ['Quarterstaff', 'simple', 'melee', '1d6', 'bludgeoning', ['versatile'], null, '1d8', 'Topple'],
    ['Sickle', 'simple', 'melee', '1d4', 'slashing', ['light'], null, null, 'Nick'],
    ['Spear', 'simple', 'melee', '1d6', 'piercing', ['thrown', 'versatile'], [20, 60], '1d8', 'Sap'],
    ['Dart', 'simple', 'ranged', '1d4', 'piercing', ['finesse', 'thrown'], [20, 60], null, 'Vex'],
    ['Light Crossbow', 'simple', 'ranged', '1d8', 'piercing', ['ammunition', 'loading', 'two-handed'], [80, 320], null, 'Slow'],
    ['Shortbow', 'simple', 'ranged', '1d6', 'piercing', ['ammunition', 'two-handed'], [80, 320], null, 'Vex'],
    ['Sling', 'simple', 'ranged', '1d4', 'bludgeoning', ['ammunition'], [30, 120], null, 'Slow'],
    ['Battleaxe', 'martial', 'melee', '1d8', 'slashing', ['versatile'], null, '1d10', 'Topple'],
    ['Flail', 'martial', 'melee', '1d8', 'bludgeoning', [], null, null, 'Sap'],
    ['Glaive', 'martial', 'melee', '1d10', 'slashing', ['heavy', 'reach', 'two-handed'], null, null, 'Graze'],
    ['Greataxe', 'martial', 'melee', '1d12', 'slashing', ['heavy', 'two-handed'], null, null, 'Cleave'],
    ['Greatsword', 'martial', 'melee', '2d6', 'slashing', ['heavy', 'two-handed'], null, null, 'Graze'],
    ['Halberd', 'martial', 'melee', '1d10', 'slashing', ['heavy', 'reach', 'two-handed'], null, null, 'Cleave'],
    ['Lance', 'martial', 'melee', '1d10', 'piercing', ['heavy', 'reach', 'two-handed'], null, null, 'Topple'],
    ['Longsword', 'martial', 'melee', '1d8', 'slashing', ['versatile'], null, '1d10', 'Sap'],
    ['Maul', 'martial', 'melee', '2d6', 'bludgeoning', ['heavy', 'two-handed'], null, null, 'Topple'],
    ['Morningstar', 'martial', 'melee', '1d8', 'piercing', [], null, null, 'Sap'],
    ['Pike', 'martial', 'melee', '1d10', 'piercing', ['heavy', 'reach', 'two-handed'], null, null, 'Push'],
    ['Rapier', 'martial', 'melee', '1d8', 'piercing', ['finesse'], null, null, 'Vex'],
    ['Scimitar', 'martial', 'melee', '1d6', 'slashing', ['finesse', 'light'], null, null, 'Nick'],
    ['Shortsword', 'martial', 'melee', '1d6', 'piercing', ['finesse', 'light'], null, null, 'Vex'],
    ['Trident', 'martial', 'melee', '1d8', 'piercing', ['thrown', 'versatile'], [20, 60], '1d10', 'Topple'],
    ['Warhammer', 'martial', 'melee', '1d8', 'bludgeoning', ['versatile'], null, '1d10', 'Push'],
    ['War Pick', 'martial', 'melee', '1d8', 'piercing', ['versatile'], null, '1d10', 'Sap'],
    ['Whip', 'martial', 'melee', '1d4', 'slashing', ['finesse', 'reach'], null, null, 'Slow'],
    ['Blowgun', 'martial', 'ranged', '1', 'piercing', ['ammunition', 'loading'], [25, 100], null, 'Vex'],
    ['Hand Crossbow', 'martial', 'ranged', '1d6', 'piercing', ['ammunition', 'light', 'loading'], [30, 120], null, 'Vex'],
    ['Heavy Crossbow', 'martial', 'ranged', '1d10', 'piercing', ['ammunition', 'heavy', 'loading', 'two-handed'], [100, 400], null, 'Push'],
    ['Longbow', 'martial', 'ranged', '1d8', 'piercing', ['ammunition', 'heavy', 'two-handed'], [150, 600], null, 'Slow'],
    ['Musket', 'martial', 'ranged', '1d12', 'piercing', ['ammunition', 'loading', 'two-handed'], [40, 120], null, 'Slow'],
    ['Pistol', 'martial', 'ranged', '1d10', 'piercing', ['ammunition', 'loading'], [30, 90], null, 'Vex']
  ];
  const WEAPONS = {};
  W.forEach(w => {
    const k = w[0].toLowerCase().replace(/[^a-z]+/g, '_');
    WEAPONS[k] = { k, n: w[0], cat: w[1], rng: w[2], dice: w[3], type: w[4], props: w[5], range: w[6], vers: w[7], mastery: w[8] };
  });

  // base AC, dex cap (null = no cap), category, strength requirement
  const ARMOR = {
    none: { k: 'none', n: 'No armor', ac: 10, cap: null, cat: 'none' },
    padded: { k: 'padded', n: 'Padded', ac: 11, cap: null, cat: 'light' },
    leather: { k: 'leather', n: 'Leather', ac: 11, cap: null, cat: 'light' },
    studded: { k: 'studded', n: 'Studded leather', ac: 12, cap: null, cat: 'light' },
    hide: { k: 'hide', n: 'Hide', ac: 12, cap: 2, cat: 'medium' },
    chain_shirt: { k: 'chain_shirt', n: 'Chain shirt', ac: 13, cap: 2, cat: 'medium' },
    scale: { k: 'scale', n: 'Scale mail', ac: 14, cap: 2, cat: 'medium' },
    breastplate: { k: 'breastplate', n: 'Breastplate', ac: 14, cap: 2, cat: 'medium' },
    half_plate: { k: 'half_plate', n: 'Half plate', ac: 15, cap: 2, cat: 'medium' },
    ring_mail: { k: 'ring_mail', n: 'Ring mail', ac: 14, cap: 0, cat: 'heavy' },
    chain_mail: { k: 'chain_mail', n: 'Chain mail', ac: 16, cap: 0, cat: 'heavy', str: 13 },
    splint: { k: 'splint', n: 'Splint', ac: 17, cap: 0, cat: 'heavy', str: 15 },
    plate: { k: 'plate', n: 'Plate', ac: 18, cap: 0, cat: 'heavy', str: 15 }
  };

  const FULL = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
  const HALF = [[2], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2]];
  const PACT = [[1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5]]; // [count, slot level]

  const CLASSES = {
    barbarian: {
      n: 'Barbarian', hd: 12, saves: ['str', 'con'], armor: ['light', 'medium', 'shield'], weap: 'martial',
      skills: [2, ['Animal Handling', 'Athletics', 'Intimidation', 'Nature', 'Perception', 'Survival']],
      prim: 'str', extra: 5, mastery: true,
      blurb: 'Rage-fuelled front-liner. Huge hit points, resistance to weapon damage while raging.'
    },
    bard: {
      n: 'Bard', hd: 8, saves: ['dex', 'cha'], armor: ['light'], weap: 'simple',
      skills: [3, Object.keys(SKILLS)], prim: 'cha', cast: 'cha', caster: 'full',
      cantrips: [2, 2, 2, 3, 3], prep: [4, 5, 6, 7, 9],
      blurb: 'Support caster. Bardic Inspiration, healing, and control spells.'
    },
    cleric: {
      n: 'Cleric', hd: 8, saves: ['wis', 'cha'], armor: ['light', 'medium', 'shield'], weap: 'simple',
      skills: [2, ['History', 'Insight', 'Medicine', 'Persuasion', 'Religion']], prim: 'wis', cast: 'wis', caster: 'full',
      cantrips: [3, 3, 3, 4, 4], prep: [4, 5, 6, 7, 9],
      blurb: 'Armoured divine caster. Heals, blesses, and burns the undead.'
    },
    druid: {
      n: 'Druid', hd: 8, saves: ['int', 'wis'], armor: ['light', 'shield'], weap: 'simple',
      skills: [2, ['Arcana', 'Animal Handling', 'Insight', 'Medicine', 'Nature', 'Perception', 'Religion', 'Survival']],
      prim: 'wis', cast: 'wis', caster: 'full', cantrips: [2, 2, 2, 3, 3], prep: [4, 5, 6, 7, 9],
      blurb: 'Nature caster. Battlefield control with Entangle, Moonbeam and Call Lightning.'
    },
    fighter: {
      n: 'Fighter', hd: 10, saves: ['str', 'con'], armor: ['light', 'medium', 'heavy', 'shield'], weap: 'martial',
      skills: [2, ['Acrobatics', 'Animal Handling', 'Athletics', 'History', 'Insight', 'Intimidation', 'Persuasion', 'Perception', 'Survival']],
      prim: 'str', extra: 5, mastery: true, style: 1,
      blurb: 'Weapon master. Fighting Style, Second Wind, Action Surge.'
    },
    monk: {
      n: 'Monk', hd: 8, saves: ['str', 'dex'], armor: [], weap: 'monk',
      skills: [2, ['Acrobatics', 'Athletics', 'History', 'Insight', 'Religion', 'Stealth']],
      prim: 'dex', extra: 5,
      blurb: 'Unarmoured striker. Martial Arts bonus strikes and Focus Points.'
    },
    paladin: {
      n: 'Paladin', hd: 10, saves: ['wis', 'cha'], armor: ['light', 'medium', 'heavy', 'shield'], weap: 'martial',
      skills: [2, ['Athletics', 'Insight', 'Intimidation', 'Medicine', 'Persuasion', 'Religion']],
      prim: 'str', cast: 'cha', caster: 'half', extra: 5, mastery: true, style: 2, prep: [2, 3, 4, 5, 6],
      blurb: 'Holy knight. Lay on Hands and Divine Smite.'
    },
    ranger: {
      n: 'Ranger', hd: 10, saves: ['str', 'dex'], armor: ['light', 'medium', 'shield'], weap: 'martial',
      skills: [3, ['Animal Handling', 'Athletics', 'Insight', 'Investigation', 'Nature', 'Perception', 'Stealth', 'Survival']],
      prim: 'dex', cast: 'wis', caster: 'half', extra: 5, mastery: true, style: 2, prep: [2, 3, 4, 5, 6],
      blurb: 'Skirmisher and archer. Hunter\'s Mark is always prepared.'
    },
    rogue: {
      n: 'Rogue', hd: 8, saves: ['dex', 'int'], armor: ['light'], weap: 'rogue',
      skills: [4, ['Acrobatics', 'Athletics', 'Deception', 'Insight', 'Intimidation', 'Investigation', 'Perception', 'Persuasion', 'Sleight of Hand', 'Stealth']],
      prim: 'dex', mastery: true, expertise: 1,
      blurb: 'Precision striker. Sneak Attack, Cunning Action, Uncanny Dodge.'
    },
    sorcerer: {
      n: 'Sorcerer', hd: 6, saves: ['con', 'cha'], armor: [], weap: 'simple',
      skills: [2, ['Arcana', 'Deception', 'Insight', 'Intimidation', 'Persuasion', 'Religion']],
      prim: 'cha', cast: 'cha', caster: 'full', cantrips: [4, 4, 4, 5, 5], prep: [2, 4, 6, 7, 9],
      blurb: 'Innate blaster. Innate Sorcery sharpens every spell.'
    },
    warlock: {
      n: 'Warlock', hd: 8, saves: ['wis', 'cha'], armor: ['light'], weap: 'simple',
      skills: [2, ['Arcana', 'Deception', 'History', 'Intimidation', 'Investigation', 'Nature', 'Religion']],
      prim: 'cha', cast: 'cha', caster: 'pact', cantrips: [2, 2, 2, 3, 3], prep: [2, 3, 4, 5, 6],
      blurb: 'Pact caster. Eldritch Blast with Agonizing Blast, Hex, short-rest slots.'
    },
    wizard: {
      n: 'Wizard', hd: 6, saves: ['int', 'wis'], armor: [], weap: 'simple',
      skills: [2, ['Arcana', 'History', 'Insight', 'Investigation', 'Medicine', 'Nature', 'Religion']],
      prim: 'int', cast: 'int', caster: 'full', cantrips: [3, 3, 3, 4, 4], prep: [4, 5, 6, 7, 9],
      blurb: 'Scholar caster. The widest spell list: Shield, Fireball, Hold Person.'
    }
  };

  const BACKGROUNDS = {
    acolyte: { n: 'Acolyte', abil: ['int', 'wis', 'cha'], skills: ['Insight', 'Religion'], feat: 'mi_cleric' },
    criminal: { n: 'Criminal', abil: ['dex', 'con', 'int'], skills: ['Sleight of Hand', 'Stealth'], feat: 'alert' },
    sage: { n: 'Sage', abil: ['con', 'int', 'wis'], skills: ['Arcana', 'History'], feat: 'mi_wizard' },
    soldier: { n: 'Soldier', abil: ['str', 'dex', 'con'], skills: ['Athletics', 'Intimidation'], feat: 'savage' }
  };

  const FEATS = {
    alert: { n: 'Alert', d: 'Add your Proficiency Bonus to Initiative.' },
    savage: { n: 'Savage Attacker', d: 'Once per turn, roll weapon damage dice twice and use either roll.' },
    tough: { n: 'Tough', d: 'Hit point maximum increases by 2 per level.' },
    mi_cleric: { n: 'Magic Initiate (Cleric)', d: 'Two Cleric cantrips and one level 1 Cleric spell.', list: 'cleric' },
    mi_druid: { n: 'Magic Initiate (Druid)', d: 'Two Druid cantrips and one level 1 Druid spell.', list: 'druid' },
    mi_wizard: { n: 'Magic Initiate (Wizard)', d: 'Two Wizard cantrips and one level 1 Wizard spell.', list: 'wizard' }
  };

  const STYLES = {
    archery: { n: 'Archery', d: '+2 to attack rolls with ranged weapons.' },
    defense: { n: 'Defense', d: '+1 AC while wearing armor.' },
    dueling: { n: 'Dueling', d: '+2 damage with a one-handed melee weapon.' },
    gwf: { n: 'Great Weapon Fighting', d: 'Treat 1s and 2s on two-handed weapon damage dice as 3s.' }
  };

  const DRAGON = {
    black: 'acid', blue: 'lightning', brass: 'fire', bronze: 'lightning', copper: 'acid',
    gold: 'fire', green: 'poison', red: 'fire', silver: 'cold', white: 'cold'
  };
  const GIANT = {
    cloud: { n: "Cloud's Jaunt", d: 'Bonus Action: teleport up to 30 ft.' },
    fire: { n: "Fire's Burn", d: 'On a hit, deal an extra 1d10 fire damage.' },
    frost: { n: "Frost's Chill", d: 'On a hit, extra 1d6 cold damage and the target\'s speed drops 10 ft.' },
    hill: { n: "Hill's Tumble", d: 'On a hit, knock a Large or smaller target Prone.' },
    stone: { n: "Stone's Endurance", d: 'Reaction when you take damage: reduce it by 1d12 + Con.' },
    storm: { n: "Storm's Thunder", d: 'Reaction when damaged by a creature within 60 ft: 1d8 thunder to it.' }
  };

  const SPECIES = {
    dragonborn: { n: 'Dragonborn', speed: 30, size: 'Medium', dv: 60, traits: ['Draconic Ancestry', 'Breath Weapon', 'Damage Resistance', 'Darkvision 60 ft'] },
    dwarf: { n: 'Dwarf', speed: 30, size: 'Medium', dv: 120, res: ['poison'], traits: ['Darkvision 120 ft', 'Dwarven Resilience (poison resistance)', 'Dwarven Toughness (+1 HP per level)', 'Stonecunning'] },
    elf: { n: 'Elf', speed: 30, size: 'Medium', dv: 60, traits: ['Darkvision 60 ft', 'Fey Ancestry', 'Keen Senses', 'Trance'] },
    gnome: { n: 'Gnome', speed: 30, size: 'Small', dv: 60, traits: ['Darkvision 60 ft', 'Gnomish Cunning (advantage on Int, Wis, Cha saves)'] },
    goliath: { n: 'Goliath', speed: 35, size: 'Medium', traits: ['Giant Ancestry', 'Large Form (level 5)', 'Powerful Build'] },
    halfling: { n: 'Halfling', speed: 30, size: 'Small', traits: ['Brave', 'Halfling Nimbleness', 'Luck (reroll natural 1s)', 'Naturally Stealthy'] },
    human: { n: 'Human', speed: 30, size: 'Medium', traits: ['Resourceful', 'Skillful (one extra skill)', 'Versatile (extra origin feat)'] },
    orc: { n: 'Orc', speed: 30, size: 'Medium', dv: 120, traits: ['Adrenaline Rush', 'Darkvision 120 ft', 'Relentless Endurance'] },
    tiefling: { n: 'Tiefling', speed: 30, size: 'Medium', dv: 60, res: ['fire'], traits: ['Darkvision 60 ft', 'Fiendish Legacy (Infernal: fire resistance)', 'Otherworldly Presence'] }
  };

  /* Spells and feature actions share one schema.
     kind: atk (spell/feature attack), save, auto (always hits), heal, buff, mark, smite, util
     time: action | bonus | reaction | free
     aoe: {s:'sphere'|'cube'|'cone'|'line'|'aura', z: size ft, self: originates on caster} */
  const SPELLS = {
    // Cantrips
    fire_bolt: { n: 'Fire Bolt', lvl: 0, cls: ['sorcerer', 'wizard'], kind: 'atk', range: 120, dice: '1d10', type: 'fire', scale: true },
    ray_of_frost: { n: 'Ray of Frost', lvl: 0, cls: ['sorcerer', 'wizard'], kind: 'atk', range: 60, dice: '1d8', type: 'cold', scale: true, onHit: 'Slowed' },
    shocking_grasp: { n: 'Shocking Grasp', lvl: 0, cls: ['sorcerer', 'wizard'], kind: 'atk', range: 5, melee: true, dice: '1d8', type: 'lightning', scale: true, note: 'Target can\'t take Opportunity Attacks.' },
    chill_touch: { n: 'Chill Touch', lvl: 0, cls: ['sorcerer', 'warlock', 'wizard'], kind: 'atk', range: 5, melee: true, dice: '1d10', type: 'necrotic', scale: true, note: 'Target can\'t regain HP until your next turn.' },
    eldritch_blast: { n: 'Eldritch Blast', lvl: 0, cls: ['warlock'], kind: 'atk', range: 120, dice: '1d10', type: 'force', beams: true },
    poison_spray: { n: 'Poison Spray', lvl: 0, cls: ['druid', 'sorcerer', 'warlock', 'wizard'], kind: 'atk', range: 30, dice: '1d12', type: 'poison', scale: true },
    produce_flame: { n: 'Produce Flame', lvl: 0, cls: ['druid'], kind: 'atk', range: 60, dice: '1d8', type: 'fire', scale: true },
    acid_splash: { n: 'Acid Splash', lvl: 0, cls: ['sorcerer', 'wizard'], kind: 'save', save: 'dex', range: 60, dice: '1d6', type: 'acid', scale: true, aoe: { s: 'sphere', z: 5 } },
    sacred_flame: { n: 'Sacred Flame', lvl: 0, cls: ['cleric'], kind: 'save', save: 'dex', range: 60, dice: '1d8', type: 'radiant', scale: true },
    vicious_mockery: { n: 'Vicious Mockery', lvl: 0, cls: ['bard'], kind: 'save', save: 'wis', range: 60, dice: '1d6', type: 'psychic', scale: true, onFail: 'Mocked' },
    guidance: { n: 'Guidance', lvl: 0, cls: ['cleric', 'druid'], kind: 'util', range: 5, note: 'Target adds 1d4 to one ability check of its choice.' },
    light: { n: 'Light', lvl: 0, cls: ['bard', 'cleric', 'sorcerer', 'wizard'], kind: 'util', range: 5, note: 'An object sheds bright light in a 20-ft radius.' },
    mage_hand: { n: 'Mage Hand', lvl: 0, cls: ['bard', 'sorcerer', 'warlock', 'wizard'], kind: 'util', range: 30 },
    minor_illusion: { n: 'Minor Illusion', lvl: 0, cls: ['bard', 'sorcerer', 'warlock', 'wizard'], kind: 'util', range: 30 },
    prestidigitation: { n: 'Prestidigitation', lvl: 0, cls: ['bard', 'sorcerer', 'warlock', 'wizard'], kind: 'util', range: 10 },
    thaumaturgy: { n: 'Thaumaturgy', lvl: 0, cls: ['cleric'], kind: 'util', range: 30 },
    druidcraft: { n: 'Druidcraft', lvl: 0, cls: ['druid'], kind: 'util', range: 30 },
    spare_the_dying: { n: 'Spare the Dying', lvl: 0, cls: ['cleric', 'druid'], kind: 'heal', range: 15, stabilize: true },
    // Level 1
    magic_missile: { n: 'Magic Missile', lvl: 1, cls: ['sorcerer', 'wizard'], kind: 'auto', range: 120, darts: 3, dice: '1d4+1', type: 'force' },
    burning_hands: { n: 'Burning Hands', lvl: 1, cls: ['sorcerer', 'wizard'], kind: 'save', save: 'dex', half: true, dice: '3d6', type: 'fire', up: '1d6', aoe: { s: 'cone', z: 15, self: true } },
    thunderwave: { n: 'Thunderwave', lvl: 1, cls: ['bard', 'druid', 'sorcerer', 'wizard'], kind: 'save', save: 'con', half: true, dice: '2d8', type: 'thunder', up: '1d8', aoe: { s: 'cube', z: 15, self: true }, note: 'Failed saves are pushed 10 ft away.' },
    chromatic_orb: { n: 'Chromatic Orb', lvl: 1, cls: ['sorcerer', 'wizard'], kind: 'atk', range: 90, dice: '3d8', type: 'fire', types: ['acid', 'cold', 'fire', 'lightning', 'poison', 'thunder'], up: '1d8' },
    guiding_bolt: { n: 'Guiding Bolt', lvl: 1, cls: ['cleric'], kind: 'atk', range: 120, dice: '4d6', type: 'radiant', up: '1d6', onHit: 'Guided' },
    inflict_wounds: { n: 'Inflict Wounds', lvl: 1, cls: ['cleric'], kind: 'save', save: 'con', half: true, range: 5, dice: '2d10', type: 'necrotic', up: '1d10' },
    dissonant_whispers: { n: 'Dissonant Whispers', lvl: 1, cls: ['bard'], kind: 'save', save: 'wis', half: true, range: 60, dice: '3d6', type: 'psychic', up: '1d6', note: 'On a failed save the target uses its Reaction to move away.' },
    hellish_rebuke: { n: 'Hellish Rebuke', lvl: 1, cls: ['warlock'], time: 'reaction', kind: 'save', save: 'dex', half: true, range: 60, dice: '2d10', type: 'fire', up: '1d10' },
    cure_wounds: { n: 'Cure Wounds', lvl: 1, cls: ['bard', 'cleric', 'druid', 'paladin', 'ranger'], kind: 'heal', range: 5, dice: '2d8', mod: true, up: '2d8' },
    healing_word: { n: 'Healing Word', lvl: 1, cls: ['bard', 'cleric', 'druid'], time: 'bonus', kind: 'heal', range: 60, dice: '2d4', mod: true, up: '2d4' },
    bless: { n: 'Bless', lvl: 1, cls: ['cleric', 'paladin'], kind: 'buff', range: 30, cond: 'Blessed', targets: 3, conc: true },
    shield_of_faith: { n: 'Shield of Faith', lvl: 1, cls: ['cleric', 'paladin'], time: 'bonus', kind: 'buff', range: 60, cond: 'Shield of Faith', targets: 1, conc: true },
    shield: { n: 'Shield', lvl: 1, cls: ['sorcerer', 'wizard'], time: 'reaction', kind: 'buff', range: 0, cond: 'Shielded', self: true },
    mage_armor: { n: 'Mage Armor', lvl: 1, cls: ['sorcerer', 'wizard'], kind: 'buff', range: 5, cond: 'Mage Armor', targets: 1 },
    hunters_mark: { n: "Hunter's Mark", lvl: 1, cls: ['ranger'], time: 'bonus', kind: 'mark', range: 90, dice: '1d6', type: 'force', conc: true },
    hex: { n: 'Hex', lvl: 1, cls: ['warlock'], time: 'bonus', kind: 'mark', range: 90, dice: '1d6', type: 'necrotic', conc: true },
    divine_smite: { n: 'Divine Smite', lvl: 1, cls: ['paladin'], time: 'bonus', kind: 'smite', dice: '2d8', type: 'radiant', up: '1d8' },
    sleep: { n: 'Sleep', lvl: 1, cls: ['bard', 'sorcerer', 'wizard'], kind: 'save', save: 'wis', range: 60, aoe: { s: 'sphere', z: 5 }, onFail: 'Incapacitated', conc: true, note: 'Repeat the save at the end of its next turn; on a second failure it is Unconscious.' },
    faerie_fire: { n: 'Faerie Fire', lvl: 1, cls: ['bard', 'druid'], kind: 'save', save: 'dex', range: 60, aoe: { s: 'cube', z: 20 }, onFail: 'Faerie Fire', conc: true },
    entangle: { n: 'Entangle', lvl: 1, cls: ['druid', 'ranger'], kind: 'save', save: 'str', range: 90, aoe: { s: 'cube', z: 20 }, onFail: 'Restrained', conc: true },
    detect_magic: { n: 'Detect Magic', lvl: 1, cls: ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'wizard'], kind: 'util', range: 0, conc: true },
    // Level 2
    scorching_ray: { n: 'Scorching Ray', lvl: 2, cls: ['sorcerer', 'wizard'], kind: 'atk', range: 120, dice: '2d6', type: 'fire', rays: 3 },
    shatter: { n: 'Shatter', lvl: 2, cls: ['bard', 'sorcerer', 'wizard'], kind: 'save', save: 'con', half: true, range: 60, dice: '3d8', type: 'thunder', up: '1d8', aoe: { s: 'sphere', z: 10 } },
    hold_person: { n: 'Hold Person', lvl: 2, cls: ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'], kind: 'save', save: 'wis', range: 60, onFail: 'Paralyzed', conc: true, note: 'Humanoids only. The target repeats the save at the end of each of its turns.' },
    spiritual_weapon: { n: 'Spiritual Weapon', lvl: 2, cls: ['cleric'], time: 'bonus', kind: 'atk', range: 60, melee: true, dice: '1d8', mod: true, type: 'force', up: '1d8', conc: true, repeat: 'bonus' },
    moonbeam: { n: 'Moonbeam', lvl: 2, cls: ['druid'], kind: 'save', save: 'con', half: true, range: 120, dice: '2d10', type: 'radiant', up: '1d10', aoe: { s: 'sphere', z: 5 }, conc: true, repeat: 'free' },
    misty_step: { n: 'Misty Step', lvl: 2, cls: ['sorcerer', 'warlock', 'wizard'], time: 'bonus', kind: 'teleport', range: 30 },
    aid: { n: 'Aid', lvl: 2, cls: ['bard', 'cleric', 'druid', 'paladin', 'ranger'], kind: 'buff', range: 30, cond: 'Aided', targets: 3 },
    invisibility: { n: 'Invisibility', lvl: 2, cls: ['bard', 'sorcerer', 'warlock', 'wizard'], kind: 'buff', range: 5, cond: 'Invisible', targets: 1, conc: true, note: 'Ends when the target attacks, deals damage, or casts a spell.' },
    lesser_restoration: { n: 'Lesser Restoration', lvl: 2, cls: ['bard', 'cleric', 'druid', 'paladin', 'ranger'], time: 'bonus', kind: 'cleanse', range: 5, ends: ['Blinded', 'Deafened', 'Paralyzed', 'Poisoned'] },
    // Level 3
    fireball: { n: 'Fireball', lvl: 3, cls: ['sorcerer', 'wizard'], kind: 'save', save: 'dex', half: true, range: 150, dice: '8d6', type: 'fire', up: '1d6', aoe: { s: 'sphere', z: 20 } },
    lightning_bolt: { n: 'Lightning Bolt', lvl: 3, cls: ['sorcerer', 'wizard'], kind: 'save', save: 'dex', half: true, dice: '8d6', type: 'lightning', up: '1d6', aoe: { s: 'line', z: 100, self: true } },
    spirit_guardians: { n: 'Spirit Guardians', lvl: 3, cls: ['cleric'], kind: 'save', save: 'wis', half: true, dice: '3d8', type: 'radiant', up: '1d8', aoe: { s: 'aura', z: 15, self: true }, foesOnly: true, conc: true, repeat: 'free' },
    call_lightning: { n: 'Call Lightning', lvl: 3, cls: ['druid'], kind: 'save', save: 'dex', half: true, range: 120, dice: '3d10', type: 'lightning', up: '1d10', aoe: { s: 'sphere', z: 5 }, conc: true, repeat: 'action' },
    mass_healing_word: { n: 'Mass Healing Word', lvl: 3, cls: ['bard', 'cleric'], time: 'bonus', kind: 'heal', range: 60, dice: '2d4', mod: true, up: '1d4', targets: 6 },
    hypnotic_pattern: { n: 'Hypnotic Pattern', lvl: 3, cls: ['bard', 'sorcerer', 'warlock', 'wizard'], kind: 'save', save: 'wis', range: 120, aoe: { s: 'cube', z: 30 }, onFail: 'Charmed+Incapacitated', conc: true },
    haste: { n: 'Haste', lvl: 3, cls: ['sorcerer', 'wizard'], kind: 'buff', range: 30, cond: 'Hasted', targets: 1, conc: true },
    revivify: { n: 'Revivify', lvl: 3, cls: ['cleric', 'druid', 'paladin', 'ranger'], kind: 'heal', range: 5, revive: true },
    counterspell: { n: 'Counterspell', lvl: 3, cls: ['sorcerer', 'warlock', 'wizard'], time: 'reaction', kind: 'util', range: 60, note: 'The caster makes a Con save against your DC or the spell fails.' },
    dispel_magic: { n: 'Dispel Magic', lvl: 3, cls: ['bard', 'cleric', 'druid', 'paladin', 'sorcerer', 'warlock', 'wizard'], kind: 'util', range: 120 }
  };
  Object.keys(SPELLS).forEach(k => { SPELLS[k].k = k; SPELLS[k].src = 'spell'; if (!SPELLS[k].time) SPELLS[k].time = 'action'; });

  // Conditions and what they do mechanically (rules.js reads these names)
  const CONDITIONS = {
    Blinded: 'Attacks against it have advantage; its attacks have disadvantage.',
    Charmed: 'Can\'t attack the charmer.',
    Deafened: 'Can\'t hear.',
    Frightened: 'Disadvantage on attacks and checks while the source is in sight.',
    Grappled: 'Speed 0.',
    Incapacitated: 'Can\'t take actions or reactions.',
    Invisible: 'Its attacks have advantage; attacks against it have disadvantage.',
    Paralyzed: 'Incapacitated; fails Str/Dex saves; attacks have advantage and hits within 5 ft are critical.',
    Poisoned: 'Disadvantage on attacks and ability checks.',
    Prone: 'Its attacks have disadvantage. Melee attacks within 5 ft have advantage, ranged attacks disadvantage.',
    Restrained: 'Speed 0; attacks against it have advantage; its attacks and Dex saves have disadvantage.',
    Stunned: 'Incapacitated; fails Str/Dex saves; attacks against it have advantage.',
    Unconscious: 'Incapacitated and Prone; fails Str/Dex saves; hits within 5 ft are critical.',
    Blessed: '+1d4 to attack rolls and saving throws.',
    'Shield of Faith': '+2 AC.',
    Shielded: '+5 AC until the start of its next turn.',
    'Mage Armor': 'Base AC 13 + Dex while unarmored.',
    Aided: 'Hit point maximum +5.',
    Hasted: '+2 AC, doubled speed, one extra limited action.',
    Raging: 'Resistance to bludgeoning, piercing and slashing; bonus rage damage on Strength attacks.',
    Reckless: 'Advantage on Strength melee attacks; attacks against it have advantage.',
    Dodging: 'Attacks against it have disadvantage; advantage on Dex saves.',
    Hidden: 'Advantage on its next attack, which reveals it.',
    'Faerie Fire': 'Attacks against it have advantage.',
    Guided: 'The next attack against it has advantage.',
    Mocked: 'Disadvantage on its next attack.',
    Slowed: 'Speed reduced by 10 ft.',
    Inspired: 'Add the Bardic Inspiration die to one failed d20 test.',
    'Innate Sorcery': 'Spell save DC +1 and advantage on spell attacks.',
    Marked: 'Takes extra damage from the marker\'s attacks.',
    Stable: 'At 0 HP but no longer making death saves.',
    Squeezing: 'In a space one size too small: double movement cost, disadvantage on attacks and Dex saves, attacks against it have advantage.'
  };

  // Monsters adapted from SRD 5.2. DMs can edit any value at the table.
  const M = (n, cr, size, ac, hp, hd, speed, abil, attacks, extra) => Object.assign({ n, cr, size, ac, hp, hd, speed, abil, attacks }, extra || {});
  const A = (n, bonus, dice, type, o) => Object.assign({ n, bonus, dice, type, range: 5 }, o || {});
  const MONSTERS = {
    commoner: M('Commoner', '0', 1, 10, 4, '1d8', 30, [10, 10, 10, 10, 10, 10], [A('Club', 2, '1d4', 'bludgeoning')]),
    bandit: M('Bandit', '1/8', 1, 12, 11, '2d8+2', 30, [11, 12, 12, 10, 10, 10], [A('Scimitar', 3, '1d6+1', 'slashing'), A('Light Crossbow', 3, '1d8+1', 'piercing', { ranged: true, range: 80, long: 320 })]),
    cultist: M('Cultist', '1/8', 1, 12, 9, '2d8', 30, [11, 12, 10, 10, 11, 10], [A('Ritual Sickle', 3, '1d4+1', 'slashing', { extra: [['1', 'necrotic']] })]),
    guard: M('Guard', '1/8', 1, 16, 11, '2d8+2', 30, [13, 12, 12, 10, 11, 10], [A('Spear', 3, '1d6+1', 'piercing'), A('Spear (thrown)', 3, '1d6+1', 'piercing', { ranged: true, range: 20, long: 60 })]),
    giant_rat: M('Giant Rat', '1/8', 1, 13, 7, '2d6', 30, [7, 16, 11, 2, 10, 4], [A('Bite', 5, '1d4+3', 'piercing')], { pack: true }),
    kobold_warrior: M('Kobold Warrior', '1/8', 1, 14, 7, '3d6-3', 30, [7, 15, 9, 8, 7, 8], [A('Dagger', 4, '1d4+2', 'piercing'), A('Dagger (thrown)', 4, '1d4+2', 'piercing', { ranged: true, range: 20, long: 60 })], { pack: true }),
    goblin_warrior: M('Goblin Warrior', '1/4', 1, 15, 10, '3d6', 30, [8, 15, 10, 10, 8, 8], [A('Scimitar', 4, '1d6+2', 'slashing'), A('Shortbow', 4, '1d6+2', 'piercing', { ranged: true, range: 80, long: 320 })], { note: 'Nimble Escape: Disengage or Hide as a Bonus Action.' }),
    skeleton: M('Skeleton', '1/4', 1, 14, 13, '2d8+4', 30, [10, 16, 15, 6, 8, 5], [A('Shortsword', 5, '1d6+3', 'piercing'), A('Shortbow', 5, '1d6+3', 'piercing', { ranged: true, range: 80, long: 320 })], { vul: ['bludgeoning'], imm: ['poison'] }),
    zombie: M('Zombie', '1/4', 1, 8, 15, '2d8+6', 20, [13, 6, 16, 3, 6, 5], [A('Slam', 3, '1d8+1', 'bludgeoning')], { imm: ['poison'], fort: true, saves: { wis: 0 } }),
    wolf: M('Wolf', '1/4', 1, 12, 11, '2d8+2', 40, [14, 15, 12, 3, 12, 6], [A('Bite', 4, '1d6+2', 'piercing', { onHit: { cond: 'Prone', save: 'str', dc: 11 } })], { pack: true }),
    tough: M('Tough', '1/2', 1, 12, 32, '5d8+10', 30, [15, 11, 14, 10, 10, 11], [A('Mace', 4, '1d6+2', 'bludgeoning'), A('Heavy Crossbow', 2, '1d10', 'piercing', { ranged: true, range: 100, long: 400 })], { multi: 2 }),
    goblin_boss: M('Goblin Boss', '1', 1, 17, 21, '6d6', 30, [10, 15, 10, 10, 8, 10], [A('Scimitar', 4, '1d6+2', 'slashing'), A('Shortbow', 4, '1d6+2', 'piercing', { ranged: true, range: 80, long: 320 })], { multi: 2 }),
    bugbear_warrior: M('Bugbear Warrior', '1', 1, 14, 33, '6d8+6', 30, [15, 14, 13, 8, 11, 9], [A('Light Hammer', 4, '3d4+2', 'bludgeoning', { range: 10 }), A('Light Hammer (thrown)', 4, '3d4+2', 'bludgeoning', { ranged: true, range: 20, long: 60 })]),
    animated_armor: M('Animated Armor', '1', 1, 18, 33, '6d8+6', 25, [14, 11, 13, 1, 3, 1], [A('Slam', 4, '1d6+2', 'bludgeoning')], { multi: 2, imm: ['poison', 'psychic'] }),
    ghoul: M('Ghoul', '1', 1, 12, 22, '5d8', 30, [13, 15, 10, 7, 10, 6], [A('Bite', 4, '1d6+2', 'piercing', { extra: [['1d6', 'necrotic']] }), A('Claw', 4, '1d4+2', 'slashing', { onHit: { cond: 'Paralyzed', save: 'con', dc: 10 } })], { multi: 2, imm: ['poison'] }),
    dire_wolf: M('Dire Wolf', '1', 2, 14, 22, '3d10+6', 50, [17, 15, 15, 3, 12, 7], [A('Bite', 5, '1d10+3', 'piercing', { onHit: { cond: 'Prone', save: 'str', dc: 13 } })], { pack: true }),
    brown_bear: M('Brown Bear', '1', 2, 11, 22, '3d10+6', 40, [17, 12, 15, 2, 13, 7], [A('Bite', 5, '1d8+3', 'piercing'), A('Claw', 5, '1d4+3', 'slashing')], { multi: 2 }),
    bandit_captain: M('Bandit Captain', '2', 1, 15, 52, '8d8+16', 30, [15, 16, 14, 14, 11, 14], [A('Scimitar', 5, '1d6+3', 'slashing'), A('Pistol', 5, '1d10+3', 'piercing', { ranged: true, range: 30, long: 90 })], { multi: 2, saves: { str: 4, dex: 5, wis: 2 } }),
    ogre: M('Ogre', '2', 2, 11, 68, '8d10+24', 40, [19, 8, 16, 5, 7, 7], [A('Greatclub', 6, '2d8+4', 'bludgeoning'), A('Javelin', 6, '2d6+4', 'piercing', { ranged: true, range: 30, long: 120 })]),
    owlbear: M('Owlbear', '3', 2, 13, 59, '7d10+21', 40, [20, 12, 17, 3, 12, 7], [A('Rend', 7, '2d8+5', 'slashing')], { multi: 2 })
  };

  root.SRD = { AB, AB_NAME, SKILLS, WEAPONS, ARMOR, FULL, HALF, PACT, CLASSES, BACKGROUNDS, FEATS, STYLES, DRAGON, GIANT, SPECIES, SPELLS, CONDITIONS, MONSTERS };
})(typeof window !== 'undefined' ? window : globalThis);
