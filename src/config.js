/* ==========================================================================
   config.js  --  ALL game data and tuning lives here. No logic, no DOM.
   Frames are 60 fps ticks. Angles are degrees (0 = forward, +90 = down,
   -90 = straight up). Add weapons / enemies / stages by adding entries.
   ========================================================================== */
window.PB = window.PB || {};

PB.CONFIG = (() => {
  // ---- helper to build a rhythmic row of spike plates (pure data) ----------
  // n plates, each `step` px apart, each delayed `offStep` frames from the last
  const spikeRow = (x0, n, step, w, offStep, y0, y1, baseOff = 0, altLane = false) =>
    Array.from({ length: n }, (_, i) => {
      let a = y0, b = y1;
      if (altLane) { // checkerboard across the belt lane: top half / bottom half
        const mid = Math.round((y0 + y1) / 2);
        if (i % 2 === 0) b = mid; else a = mid;
      }
      return { x: x0 + i * step, w, y0: a, y1: b, off: baseOff + i * offStep };
    });

  return {
    view: { w: 320, h: 180 },
    lane: { top: 118, bottom: 164, tolerance: 11 },   // feet-y range & hit depth

    // Palette sampled from the supplied character sheet + Persian environment
    palette: {
      // hero (from character-reference.jpeg)
      hair: '#e6e8ee', hairShade: '#a3a8b8',
      horn: '#3b2a28', hornLight: '#6b5750',
      skin: '#dfb59b', skinShade: '#bc8a70', eye: '#f0d24a',
      cloak: '#7a5f4c', cloakDark: '#55402f', cloakLight: '#977b64',
      tunic: '#3e383e', tunicLight: '#534f56',
      pants: '#2f2a30',
      steel: '#8f8a93', steelLight: '#d5d9de', steelDark: '#5d5358',
      belt: '#553c37', clasp: '#c2a566', boot: '#4a4044',
      // environment
      sand: '#d8b97a', sandLight: '#ecd29a', sandDark: '#a98852', sandShadow: '#7a6040',
      turq: '#2aa3a0', turqDark: '#17706f', turqLight: '#6fd6cf',
      gold: '#e5b84b', fire: '#f08a2a', fireLight: '#ffd25a',
      skyTop: '#2d8ea3', skyMid: '#8fc7c0', skyLow: '#f2d7a0',
      ink: '#1b1417', white: '#ffffff', red: '#c8402f', hp: '#d8453a', hpDark: '#6d1f1c',
      heroic: '#ffcf4a', heroicBlue: '#5ad7ff',
    },

    hero: {
      maxHp: 100, speed: 1.3, laneSpeed: 0.85, halfW: 6, height: 38,
      parryWindow: 9,          // frames after pressing block that count as a parry
      guardCooldown: 10,       // frames before block can be re-pressed after release
      blockDmgMul: 0.15,       // chip damage while blocking
      roll: { duration: 26, iStart: 1, iEnd: 20, speed: 3.1, cooldown: 16, dashCutFrom: 12 },
      hurtFrames: 18, invulAfterHit: 50, spikeDamage: 12,
    },

    heroic: { max: 100, duration: 480, dmgMul: 1.5, speedMul: 1.25, autoTrigger: false },

    combat: {
      comboTimeout: 110, comboWindow: 14, counterWindow: 50, counterMul: 1.6,
      meterOnHit: { light: 5, heavy: 9, counter: 12 }, meterOnParry: 24, meterOnBlock: 3,
      maxAttackers: 2, inputBuffer: 8,
    },

    // ---- WEAPONS --------------------------------------------------------
    // light[]  : chain steps, heavy : fierce attack (shield break),
    // counter  : move unlocked by a parry, dashCut : light pressed out of a roll.
    weapons: {
      scimitar: {
        id: 'scimitar', name: 'Persian Scimitar', style: 'curved', length: 17, rest: 32, weight: 0.45,
        fxColor: '#ffffff', fxColor2: '#6fd6cf',
        card: { dmg: 3, reach: 3, speed: 4, brk: 2 },
        tip: 'BALANCED. PARRY THEN J FOR A GUARD-BREAKING COUNTER.',
        light: [
          { startup: 4, active: 3, recovery: 9,  dmg: 8,  reach: 28, kb: 1.6, hitstop: 3, shake: 1.2, lunge: 0.9, arc: [-105, 25],  meter: 5 },
          { startup: 3, active: 3, recovery: 9,  dmg: 9,  reach: 30, kb: 1.8, hitstop: 3, shake: 1.4, lunge: 1.0, arc: [50, -70],   meter: 5 },
          { startup: 5, active: 4, recovery: 18, dmg: 15, reach: 34, kb: 3.8, hitstop: 6, shake: 3.0, lunge: 1.7, arc: [-155, 60], meter: 7, finisher: true },
        ],
        heavy:   { startup: 16, active: 5, recovery: 20, dmg: 26, reach: 34, kb: 5.2, hitstop: 9, shake: 5, lunge: 1.9, arc: [-130, 70], meter: 9, shieldBreak: true, twoHand: true },
        counter: { startup: 3,  active: 4, recovery: 12, dmg: 16, reach: 36, kb: 4.2, hitstop: 8, shake: 4, lunge: 2.6, arc: [-60, 40],  meter: 12, shieldBreak: true },
        dashCut: { startup: 3,  active: 5, recovery: 12, dmg: 13, reach: 40, kb: 3.4, hitstop: 5, shake: 2.5, lunge: 3.6, arc: [-25, 15], meter: 6 },
      },
      // Heavy wind-up, big hit-stop, every hit shatters a shield, huge knockback.
      mace: {
        id: 'mace', name: 'Bronze War-Mace', style: 'mace', length: 13, rest: 42, weight: 0.85, twoHandHeavy: true,
        fxColor: '#ffd25a', fxColor2: '#f08a2a', hitFx: 'shock',
        card: { dmg: 5, reach: 2, speed: 1, brk: 5 },
        tip: 'ANY HIT SHATTERS A SHIELD. SLOW - ROLL OUT OF TROUBLE.',
        light: [
          { startup: 9,  active: 3, recovery: 13, dmg: 14, reach: 25, kb: 3.4, hitstop: 7,  shake: 3.0, lunge: 0.8, arc: [-100, 40],  meter: 6, shieldBreak: true },
          { startup: 12, active: 4, recovery: 24, dmg: 22, reach: 27, kb: 6.2, hitstop: 11, shake: 5.0, lunge: 1.2, arc: [-150, 70], meter: 8, shieldBreak: true, finisher: true },
        ],
        heavy:   { startup: 26, active: 5, recovery: 26, dmg: 40, reach: 29, kb: 8.0, hitstop: 14, shake: 8, lunge: 1.4, arc: [-165, 75], meter: 10, shieldBreak: true, twoHand: true },
        counter: { startup: 5,  active: 4, recovery: 15, dmg: 24, reach: 30, kb: 6.4, hitstop: 12, shake: 6, lunge: 2.2, arc: [-80, 50],  meter: 14, shieldBreak: true },
        dashCut: { startup: 6,  active: 5, recovery: 16, dmg: 18, reach: 32, kb: 5.0, hitstop: 8,  shake: 4, lunge: 3.0, arc: [-60, 30], meter: 7, shieldBreak: true },
      },
      // Five-hit flurry, short reach, fast Heroic gain, lightning dash-strike.
      khanjars: {
        id: 'khanjars', name: 'Twin Khanjars', style: 'dual', length: 10, rest: 28, weight: 0.1, meterMul: 1.5,
        fxColor: '#d5d9de', fxColor2: '#c8402f', hitFx: 'flurry',
        card: { dmg: 2, reach: 1, speed: 5, brk: 1 },
        tip: 'MASH J FOR 5 HITS. FILLS HEROIC FAST. DASH-CUT IS A LONG LUNGE.',
        light: [
          { startup: 2, active: 2, recovery: 5, dmg: 4, reach: 20, kb: 0.9, hitstop: 2, shake: 0.6, lunge: 0.7, arc: [-60, 20],  meter: 4 },
          { startup: 2, active: 2, recovery: 5, dmg: 4, reach: 20, kb: 0.9, hitstop: 2, shake: 0.6, lunge: 0.7, arc: [40, -50],  meter: 4 },
          { startup: 2, active: 2, recovery: 5, dmg: 5, reach: 21, kb: 1.0, hitstop: 2, shake: 0.8, lunge: 0.8, arc: [-80, 30],  meter: 4 },
          { startup: 2, active: 2, recovery: 6, dmg: 5, reach: 21, kb: 1.0, hitstop: 3, shake: 0.9, lunge: 0.8, arc: [30, -60],  meter: 5 },
          { startup: 3, active: 3, recovery: 15, dmg: 11, reach: 24, kb: 4.0, hitstop: 6, shake: 2.6, lunge: 1.8, arc: [-130, 50], meter: 8, finisher: true },
        ],
        heavy:   { startup: 12, active: 4, recovery: 15, dmg: 20, reach: 26, kb: 4.4, hitstop: 7, shake: 3.5, lunge: 1.8, arc: [-110, 60], meter: 10, shieldBreak: true },
        counter: { startup: 2,  active: 4, recovery: 9,  dmg: 14, reach: 26, kb: 3.6, hitstop: 7, shake: 3,   lunge: 2.8, arc: [-60, 30],  meter: 16, shieldBreak: true },
        dashCut: { startup: 1,  active: 6, recovery: 9,  dmg: 12, reach: 52, kb: 3.0, hitstop: 4, shake: 2,   lunge: 5.4, arc: [-15, 10],  meter: 10 },
      },
      // Long reach, wide sweeping arc, crowd control, big knockback.
      halberd: {
        id: 'halberd', name: 'Satrap Halberd', style: 'halberd', length: 27, rest: -38, weight: 0.7, twoHand: true,
        fxColor: '#c9e8f0', fxColor2: '#2aa3a0', hitFx: 'sweep',
        card: { dmg: 3, reach: 5, speed: 2, brk: 3 },
        tip: 'WIDE SWEEPS HIT EVERYONE IN THE LANE. KEEP YOUR DISTANCE.',
        light: [
          { startup: 8,  active: 4, recovery: 12, dmg: 10, reach: 46, laneTol: 17, kb: 3.6, hitstop: 4, shake: 2.2, lunge: 0.6, arc: [-120, 55], meter: 5 },
          { startup: 8,  active: 4, recovery: 12, dmg: 10, reach: 46, laneTol: 17, kb: 3.6, hitstop: 4, shake: 2.2, lunge: 0.6, arc: [60, -105], meter: 5 },
          { startup: 11, active: 5, recovery: 22, dmg: 18, reach: 50, laneTol: 19, kb: 6.0, hitstop: 7, shake: 4,   lunge: 1.0, arc: [-170, 85], meter: 8, finisher: true },
        ],
        heavy:   { startup: 20, active: 6, recovery: 24, dmg: 28, reach: 52, laneTol: 19, kb: 6.8, hitstop: 10, shake: 6, lunge: 1.2, arc: [-175, 90], meter: 10, shieldBreak: true, twoHand: true },
        counter: { startup: 4,  active: 5, recovery: 14, dmg: 18, reach: 50, laneTol: 18, kb: 5.6, hitstop: 8,  shake: 4, lunge: 1.6, arc: [-100, 50], meter: 14, shieldBreak: true },
        dashCut: { startup: 4,  active: 5, recovery: 14, dmg: 14, reach: 54, laneTol: 15, kb: 4.0, hitstop: 5,  shake: 3, lunge: 3.0, arc: [-30, 20],  meter: 7 },
      },
    },
    weaponOrder: ['scimitar', 'mace', 'khanjars', 'halberd'],
    // Switch-Strike: swap weapons within `window` frames of landing a Fierce (heavy) hit.
    switchStrike: { juggle: true, window: 36, startup: 2, active: 5, recovery: 10, dmg: 15, reach: 66, kb: 4.2, hitstop: 7, shake: 4, lunge: 5.0, arc: [-70, 40], meter: 12, shieldBreak: true },
    switchCooldown: 8,

    // ---- ENEMIES --------------------------------------------------------
    // attack.kind: 'melee' | 'arrow' | 'slam' (ground shockwave) | 'dash' | 'wave' | 'summon'
    // visual: { body, head, weapon, scale, tw, th } read by sprites.js
    // armor: light hits only chip it (no flinch); a shield-breaking hit (K, parry counter, mace) shatters it.
    enemies: {
      skirmisher: {
        name: 'Sand Skirmisher', hp: 28, speed: 0.95, laneSpeed: 0.65, halfW: 6, height: 33, score: 100,
        hurtStun: 16, weaponLen: 11, visual: { body: 'light', head: 'turban', weapon: 'sword' },
        attack: { kind: 'melee', startup: 24, active: 4, recovery: 24, dmg: 7, reach: 24, range: 22, kb: 2.2, lunge: 2.4, cooldown: [50, 100] },
        palette: { skin: '#a9784f', cloth: '#cdb07a', clothDark: '#a98852', sash: '#b6482f', wrap: '#e6d7a8', blade: '#d6dde1' },
      },
      guard: {
        name: 'Palace Shield-Guard', hp: 62, speed: 0.55, laneSpeed: 0.45, halfW: 8, height: 36, score: 200,
        hurtStun: 12, weaponLen: 12, shield: { breakStun: 110, blockPush: 0.9 }, breakStun: 110,
        visual: { body: 'armor', head: 'helm', weapon: 'sword', th: 12, shield: true },
        attack: { kind: 'melee', startup: 34, active: 5, recovery: 30, dmg: 12, reach: 27, range: 25, kb: 4.0, lunge: 1.8, cooldown: [70, 130] },
        palette: { skin: '#a9784f', cloth: '#7d5a2b', clothDark: '#553c1f', armor: '#b8863b', armorLight: '#e0b062', plume: '#c8402f', blade: '#c4ccd1' },
      },
      bowman: {
        name: 'Desert Bowman', hp: 22, speed: 0.7, laneSpeed: 0.7, halfW: 6, height: 33, score: 150,
        hurtStun: 16, weaponLen: 10, ai: 'ranged', keep: [84, 140],
        visual: { body: 'light', head: 'turban', weapon: 'bow' },
        attack: { kind: 'arrow', startup: 40, active: 2, recovery: 24, dmg: 9, reach: 0, range: 190, kb: 2.2, lunge: 0, cooldown: [70, 120], speed: 2.5 },
        palette: { skin: '#a9784f', cloth: '#3f8a86', clothDark: '#2a6461', sash: '#c8402f', wrap: '#e6d7a8', blade: '#c9a96c' },
      },
      brute: {
        name: 'Heavy Brute', hp: 120, speed: 0.45, laneSpeed: 0.4, halfW: 9, height: 40, score: 300,
        hurtStun: 14, weaponLen: 13, armor: true, breakStun: 120,
        visual: { body: 'heavy', head: 'bald', weapon: 'club', tw: 12, th: 14 },
        attack: { kind: 'melee', startup: 44, active: 5, recovery: 34, dmg: 18, reach: 28, range: 26, kb: 5.0, lunge: 2.0, cooldown: [90, 150] },
        palette: { skin: '#9a6a46', cloth: '#5a3d2e', clothDark: '#3e2a20', armor: '#8f969c', armorLight: '#c4ccd1', sash: '#7a2a24', wrap: '#2a2024', blade: '#6b4a2b' },
      },
      duelist: {
        name: 'Crimson Duelist', hp: 42, speed: 1.15, laneSpeed: 0.8, halfW: 6, height: 34, score: 220,
        hurtStun: 12, weaponLen: 13, ai: 'duelist', evadeChance: 0.45,
        visual: { body: 'light', head: 'mask', weapon: 'sword' },
        attack: { kind: 'melee', startup: 14, active: 3, recovery: 12, dmg: 8, reach: 26, range: 24, kb: 2.0, lunge: 2.8, cooldown: [32, 70], combo: 2, comboStartup: 9 },
        palette: { skin: '#b5835a', cloth: '#a8322b', clothDark: '#6d1f1c', sash: '#e5b84b', wrap: '#2a2024', blade: '#e0e6ea' },
      },
      censer: {
        name: 'Censer Bearer', hp: 48, speed: 0.6, laneSpeed: 0.5, halfW: 7, height: 35, score: 250,
        hurtStun: 14, weaponLen: 15, deathBlast: { radius: 34, delay: 38, dmg: 14 },
        visual: { body: 'robe', head: 'turban', weapon: 'censer' },
        attack: { kind: 'melee', startup: 30, active: 5, recovery: 28, dmg: 11, reach: 40, range: 36, kb: 3.2, lunge: 1.0, cooldown: [70, 120] },
        palette: { skin: '#a9784f', cloth: '#e4d3a0', clothDark: '#a98852', sash: '#2aa3a0', wrap: '#7a5f4c', blade: '#e5b84b' },
      },
      immortal: {
        name: 'Immortal Spearman', hp: 64, speed: 0.75, laneSpeed: 0.55, halfW: 7, height: 37, score: 260,
        hurtStun: 12, weaponLen: 30, spacing: 0.85,
        visual: { body: 'armor', head: 'golden', weapon: 'spear', th: 12, band: '#f5dd8a' },
        attack: { kind: 'melee', startup: 26, active: 5, recovery: 26, dmg: 12, reach: 52, range: 48, kb: 3.0, lunge: 1.2, cooldown: [60, 110] },
        palette: { skin: '#a9784f', cloth: '#2c4a8a', clothDark: '#1e3260', armor: '#d6b04a', armorLight: '#f5dd8a', plume: '#c8402f', blade: '#dde2e6' },
      },
      juggernaut: {
        name: 'Sand Juggernaut', hp: 190, speed: 0.38, laneSpeed: 0.35, halfW: 12, height: 62, score: 500,
        hurtStun: 14, weaponLen: 12, armor: true, breakStun: 130,
        visual: { body: 'heavy', head: 'helm', weapon: 'club', tw: 12, th: 14, scale: 2 },
        attack: { kind: 'slam', startup: 60, active: 6, recovery: 44, dmg: 22, reach: 0, radius: 40, range: 36, kb: 6.0, lunge: 0, cooldown: [100, 160] },
        palette: { skin: '#8a5e3e', cloth: '#7a5a3a', clothDark: '#4e3724', armor: '#8c8378', armorLight: '#bdb4a4', plume: '#7a2a24', sash: '#b6482f', wrap: '#4e3724', blade: '#6b4a2b' },
      },
      vizier: {
        name: 'The Vizier of Ash', hp: 380, speed: 0.85, laneSpeed: 0.7, halfW: 7, height: 42, score: 2000, boss: true,
        hurtStun: 0, weaponLen: 17, ai: 'boss', guardMax: 70, summonEvery: 560, breakStun: 150,
        visual: { body: 'robe', head: 'hood', weapon: 'blade' },
        attack: { kind: 'melee', startup: 22, active: 4, recovery: 12, dmg: 9, reach: 32, range: 30, kb: 2.4, lunge: 2.2, cooldown: [45, 90] },
        combo: [
          { kind: 'melee', startup: 22, active: 4, recovery: 8,  dmg: 9,  reach: 32, range: 30, kb: 2.4, lunge: 2.2 },
          { kind: 'melee', startup: 14, active: 4, recovery: 8,  dmg: 9,  reach: 32, range: 30, kb: 2.4, lunge: 2.2 },
          { kind: 'melee', startup: 26, active: 5, recovery: 30, dmg: 15, reach: 38, range: 30, kb: 5.2, lunge: 3.0 },
        ],
        dash:   { kind: 'dash',   startup: 42, active: 14, recovery: 36, dmg: 18, reach: 14, kb: 5.0, speed: 6.4 },
        wave:   { kind: 'wave',   startup: 46, active: 2,  recovery: 38, dmg: 16, kb: 4.0, speed: 2.3 },
        summon: { kind: 'summon', startup: 54, active: 2,  recovery: 44, types: ['skirmisher', 'duelist'] },
        palette: { skin: '#b9a99a', cloth: '#3a2a4a', clothDark: '#241830', sash: '#8a4bd8', wrap: '#1a1220', blade: '#c79bff', glow: '#b05cff' },
      },
    },

    // ---- HAZARD TIMING (one cycle, frames) --------------------------------
    hazards: {
      spikes: { period: 150, safe: 78, warn: 30, up: 28, damage: 12, enemyDamage: 10 },
      blades: { period: 150, safe: 66, warn: 30, up: 40, damage: 13, enemyDamage: 14 },
      embers: { period: 170, safe: 86, warn: 34, up: 36, damage: 11, enemyDamage: 12 },
    },

    // ---- BACKGROUND THEMES (colors read by background.js) -------------------
    themes: {
      courtyard: { decor: 'brazier', sun: 1, skyTop: '#2d8ea3', skyMid: '#8fc7c0', skyLow: '#f2d7a0', farA: '#a4876e', farB: '#b49478', dune1: '#caa263', dune2: '#b88b50',
        wall: '#d8b97a', wallLight: '#ecd29a', wallDark: '#a98852', wallShadow: '#7a6040', accent: '#2aa3a0', accentDark: '#17706f', accentLight: '#6fd6cf', trim: '#e5b84b',
        floorBase: '#d2b172', floorAlt: '#d8b97a', floorLine: '#a98852', ledge: '#7a6040', fire: '#f08a2a', fireLight: '#ffd25a' },
      aqueduct: { decor: 'water', sun: 1, skyTop: '#3b7fb5', skyMid: '#8fcbe6', skyLow: '#e8f3ee', farA: '#6f8f9a', farB: '#86a5ad', dune1: '#5f9a8a', dune2: '#4b8577',
        wall: '#a3ae9f', wallLight: '#c9d3c4', wallDark: '#7e8a7c', wallShadow: '#5a665a', accent: '#2e86c1', accentDark: '#1b5a8a', accentLight: '#7fd0f0', trim: '#d8c98a',
        floorBase: '#8f9e92', floorAlt: '#a3b1a5', floorLine: '#6c796d', ledge: '#4a574d', fire: '#f08a2a', fireLight: '#ffd25a' },
      hall: { decor: 'banner', sun: 0, skyTop: '#1a0f14', skyMid: '#3b1b1f', skyLow: '#5a2a26', farA: '#2c171b', farB: '#3a1f22', dune1: '#33191c', dune2: '#26130f',
        wall: '#8a3d30', wallLight: '#b5604a', wallDark: '#5f261f', wallShadow: '#3c1713', accent: '#d8a93a', accentDark: '#8a6a1d', accentLight: '#ffe08a', trim: '#e5b84b',
        floorBase: '#3f2a2a', floorAlt: '#4d3333', floorLine: '#2a1a1a', ledge: '#1d1213', fire: '#f08a2a', fireLight: '#ffd25a' },
      ramparts: { decor: 'sundial', sun: 2, skyTop: '#c4553a', skyMid: '#ef8d4e', skyLow: '#ffd58a', farA: '#9a5a4a', farB: '#b36c55', dune1: '#b9794d', dune2: '#9b5f3b',
        wall: '#cda06a', wallLight: '#e8c48a', wallDark: '#a87b4a', wallShadow: '#6e4b2c', accent: '#2aa3a0', accentDark: '#17706f', accentLight: '#6fd6cf', trim: '#e5b84b',
        floorBase: '#c49a63', floorAlt: '#d2ab74', floorLine: '#936b3e', ledge: '#6e4b2c', fire: '#f08a2a', fireLight: '#ffd25a' },
      sanctum: { decor: 'rune', sun: 0, ash: 1, skyTop: '#0f0914', skyMid: '#2a1538', skyLow: '#4d2a5e', farA: '#201530', farB: '#2b1c40', dune1: '#2a1b3a', dune2: '#1d1329',
        wall: '#3a3044', wallLight: '#5a4c6a', wallDark: '#261f30', wallShadow: '#171120', accent: '#8a4bd8', accentDark: '#4b2585', accentLight: '#c79bff', trim: '#b9a5d8',
        floorBase: '#241c2e', floorAlt: '#2f2640', floorLine: '#171120', ledge: '#0f0a16', fire: '#9a4bff', fireLight: '#d8b0ff' },
    },

    // ---- STAGES -----------------------------------------------------------
    // Each stage is a standalone mission. `unlock` = weapon id awarded on clear;
    // `unlockStage` = stage id opened on clear (stage select also opens stage n+1 after stage n is cleared).
    stages: [
      {
        id: 1, name: 'SUNKEN COURTYARD', sub: 'GATE AND GUARD BASICS', length: 1840, theme: 'courtyard',
        unlock: 'mace',
        waves: [
          { at: 100,  hint: 'J: LIGHT COMBO - TAP 3 TIMES', spawns: [
            { type: 'skirmisher', side: 'right', delay: 0,  y: 140 },
            { type: 'skirmisher', side: 'right', delay: 80, y: 154 } ] },
          { at: 740,  hint: 'GUARDS BLOCK LIGHT HITS - USE K OR PARRY WITH L', spawns: [
            { type: 'guard',      side: 'right', delay: 0,   y: 144 },
            { type: 'skirmisher', side: 'left',  delay: 60,  y: 130 },
            { type: 'skirmisher', side: 'right', delay: 160, y: 156 } ] },
          { at: 1520, hint: '', spawns: [
            { type: 'guard',      side: 'right', delay: 0,   y: 138 },
            { type: 'guard',      side: 'left',  delay: 30,  y: 156 },
            { type: 'skirmisher', side: 'right', delay: 110, y: 146 },
            { type: 'skirmisher', side: 'left',  delay: 170, y: 132 } ] },
        ],
        traps: [
          { kind: 'spikes', cells: spikeRow(500, 5, 34, 28, 24, 118, 164) },
          { kind: 'spikes', cells: spikeRow(1060, 6, 30, 26, 38, 118, 164, 10, true) },
          { kind: 'spikes', cells: [ { x: 1664, w: 28, y0: 118, y1: 164, off: 0 }, { x: 1700, w: 28, y0: 118, y1: 164, off: 75 } ] },
        ],
        rank: { time: [80, 120], combo: [10, 6], damage: [10, 40] },
      },
      {
        id: 2, name: 'WHISPERING AQUEDUCT', sub: 'ARROW VOLLEYS AND BRUTES', length: 2300, theme: 'aqueduct',
        unlock: 'khanjars',
        waves: [
          { at: 90, hint: 'ARROWS! PRESS L JUST BEFORE IMPACT TO REFLECT THEM', spawns: [
            { type: 'bowman', side: 'right', delay: 0,   y: 140 },
            { type: 'bowman', side: 'right', delay: 70,  y: 152 },
            { type: 'skirmisher', side: 'left', delay: 120, y: 132 } ] },
          { at: 720, hint: 'BRUTES WEAR ARMOR - K OR A PARRY COUNTER SHATTERS IT', spawns: [
            { type: 'brute',      side: 'right', delay: 0,   y: 146 },
            { type: 'bowman',     side: 'left',  delay: 90,  y: 132 },
            { type: 'skirmisher', side: 'right', delay: 150, y: 156 } ] },
          { at: 1380, hint: '', spawns: [
            { type: 'bowman',     side: 'left',  delay: 0,   y: 134 },
            { type: 'bowman',     side: 'right', delay: 20,  y: 154 },
            { type: 'guard',      side: 'right', delay: 80,  y: 144 },
            { type: 'skirmisher', side: 'left',  delay: 140, y: 150 } ] },
          { at: 1980, hint: '', spawns: [
            { type: 'brute',  side: 'right', delay: 0,   y: 140 },
            { type: 'brute',  side: 'left',  delay: 40,  y: 156 },
            { type: 'bowman', side: 'right', delay: 130, y: 132 } ] },
        ],
        traps: [
          { kind: 'arrowfire', side: 'right', y: 128, period: 210, off: 0 },
          { kind: 'arrowfire', side: 'right', y: 154, period: 210, off: 105 },
        ],
        rank: { time: [100, 150], combo: [8, 5], damage: [20, 55] },
      },
      {
        id: 3, name: 'HALL OF WHIRLING BLADES', sub: 'DUELISTS AND ROLLING BLADES', length: 2400, theme: 'hall',
        unlock: 'halberd',
        waves: [
          { at: 100, hint: 'DUELISTS DODGE BACK WHEN HIT - KEEP THE PRESSURE ON', spawns: [
            { type: 'duelist',    side: 'right', delay: 0,   y: 140 },
            { type: 'duelist',    side: 'left',  delay: 50,  y: 154 },
            { type: 'skirmisher', side: 'right', delay: 110, y: 130 } ] },
          { at: 760, hint: 'CENSER BEARERS EXPLODE WHEN SLAIN - BACK AWAY', spawns: [
            { type: 'censer',  side: 'right', delay: 0,   y: 144 },
            { type: 'guard',   side: 'left',  delay: 40,  y: 134 },
            { type: 'duelist', side: 'right', delay: 100, y: 156 } ] },
          { at: 1480, hint: '', spawns: [
            { type: 'censer',  side: 'left',  delay: 0,   y: 140 },
            { type: 'censer',  side: 'right', delay: 30,  y: 154 },
            { type: 'duelist', side: 'right', delay: 80,  y: 132 },
            { type: 'duelist', side: 'left',  delay: 140, y: 150 } ] },
          { at: 2050, hint: '', spawns: [
            { type: 'guard',   side: 'right', delay: 0,   y: 138 },
            { type: 'duelist', side: 'left',  delay: 30,  y: 152 },
            { type: 'censer',  side: 'right', delay: 90,  y: 146 },
            { type: 'duelist', side: 'right', delay: 150, y: 130 } ] },
        ],
        traps: [
          { kind: 'blades', cells: [ { x: 470, w: 170, y0: 118, y1: 141, off: 0 }, { x: 470, w: 170, y0: 141, y1: 164, off: 75 } ] },
          { kind: 'blades', cells: [ { x: 1130, w: 190, y0: 118, y1: 141, off: 75 }, { x: 1130, w: 190, y0: 141, y1: 164, off: 0 } ] },
          { kind: 'blades', cells: spikeRow(1760, 5, 34, 28, 24, 118, 164, 0, true) },
        ],
        rank: { time: [110, 160], combo: [10, 6], damage: [25, 60] },
      },
      {
        id: 4, name: 'SUN-DIAL RAMPARTS', sub: 'SIEGE OF THE SUN-DIAL', length: 2600, theme: 'ramparts',
        unlockStage: 5,
        waves: [
          { at: 100, hint: 'IMMORTALS THRUST FROM FAR AWAY - ROLL IN OR HOLD YOUR GROUND', spawns: [
            { type: 'immortal',   side: 'right', delay: 0,   y: 140 },
            { type: 'immortal',   side: 'right', delay: 60,  y: 156 },
            { type: 'skirmisher', side: 'left',  delay: 120, y: 130 } ] },
          { at: 800, hint: 'JUGGERNAUT: WATCH THE RED CIRCLE, THEN ROLL OUT', spawns: [
            { type: 'juggernaut', side: 'right', delay: 0,  y: 144 },
            { type: 'bowman',     side: 'left',  delay: 80, y: 132 } ] },
          { at: 1500, hint: '', spawns: [
            { type: 'immortal', side: 'left',  delay: 0,   y: 134 },
            { type: 'immortal', side: 'right', delay: 30,  y: 152 },
            { type: 'guard',    side: 'right', delay: 90,  y: 142 },
            { type: 'censer',   side: 'left',  delay: 140, y: 150 } ] },
          { at: 2200, hint: 'FINAL SIEGE WAVE', spawns: [
            { type: 'juggernaut', side: 'right', delay: 0,   y: 146 },
            { type: 'immortal',   side: 'left',  delay: 60,  y: 136 },
            { type: 'immortal',   side: 'right', delay: 100, y: 156 },
            { type: 'bowman',     side: 'right', delay: 160, y: 128 } ] },
        ],
        traps: [
          { kind: 'embers', cells: spikeRow(420, 6, 32, 24, 20, 118, 164, 0, true) },
          { kind: 'embers', cells: spikeRow(1180, 5, 36, 28, 26, 118, 164) },
          { kind: 'embers', cells: spikeRow(1900, 6, 32, 24, 20, 118, 164, 30, true) },
        ],
        rank: { time: [130, 190], combo: [10, 6], damage: [30, 70] },
      },
      {
        id: 5, name: 'OBSIDIAN SANCTUM', sub: 'THE VIZIER OF ASH', length: 1500, theme: 'sanctum', boss: true,
        waves: [
          { at: 100, hint: 'THE SANCTUM GUARD BARS THE WAY', spawns: [
            { type: 'skirmisher', side: 'right', delay: 0,  y: 140 },
            { type: 'duelist',    side: 'left',  delay: 50, y: 154 },
            { type: 'guard',      side: 'right', delay: 90, y: 132 } ] },
          { at: 760, hint: 'BREAK THE VIZIER\'S GUARD: K, MACE, OR PARRY COUNTER', spawns: [
            { type: 'vizier', side: 'right', delay: 70, y: 144 } ] },
        ],
        traps: [],
        rank: { time: [90, 150], combo: [8, 4], damage: [40, 90] },
      },
    ],
  };
})();
