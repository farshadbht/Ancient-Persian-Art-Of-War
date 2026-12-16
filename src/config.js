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
    enemies: {
      skirmisher: {
        name: 'Sand Skirmisher', hp: 28, speed: 0.95, laneSpeed: 0.65, halfW: 6, height: 33, score: 100,
        hurtStun: 16, weaponLen: 11,
        attack: { startup: 24, active: 4, recovery: 24, dmg: 7, reach: 24, range: 22, kb: 2.2, lunge: 2.4, cooldown: [50, 100] },
        palette: { skin: '#a9784f', cloth: '#cdb07a', clothDark: '#a98852', sash: '#b6482f', wrap: '#e6d7a8', blade: '#d6dde1' },
      },
      guard: {
        name: 'Palace Shield-Guard', hp: 62, speed: 0.55, laneSpeed: 0.45, halfW: 8, height: 36, score: 200,
        hurtStun: 12, weaponLen: 12, shield: { breakStun: 110, blockPush: 0.9 },
        attack: { startup: 34, active: 5, recovery: 30, dmg: 12, reach: 27, range: 25, kb: 4.0, lunge: 1.8, cooldown: [70, 130] },
        palette: { skin: '#a9784f', cloth: '#7d5a2b', clothDark: '#553c1f', armor: '#b8863b', armorLight: '#e0b062', plume: '#c8402f', blade: '#c4ccd1' },
      },
    },

    // ---- SPIKE TRAP TIMING (one cycle, frames) ---------------------------
    spikes: { period: 150, safe: 78, warn: 30, up: 28, damage: 10 },

    // ---- STAGES -----------------------------------------------------------
    stages: [
      {
        id: 1, name: 'SUNKEN COURTYARD', sub: 'GATE AND GUARD BASICS', length: 1840,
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
          { kind: 'spikes', cells: spikeRow(500, 5, 34, 28, 24, 118, 164) },                    // rolling sweep
          { kind: 'spikes', cells: spikeRow(1060, 6, 30, 26, 38, 118, 164, 10, true) },        // lane checkerboard
          { kind: 'spikes', cells: [ { x: 1664, w: 28, y0: 118, y1: 164, off: 0 },
                                     { x: 1700, w: 28, y0: 118, y1: 164, off: 75 } ] },        // inside final arena
        ],
        rank: { time: [80, 120], combo: [10, 6], damage: [10, 40] },   // [gold, silver] thresholds
      },
    ],
  };
})();
