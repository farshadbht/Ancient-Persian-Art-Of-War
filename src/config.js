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
        id: 'scimitar', name: 'Persian Scimitar', length: 17, rest: 32,
        light: [
          { startup: 4, active: 3, recovery: 9,  dmg: 8,  reach: 28, kb: 1.6, hitstop: 3, shake: 1.2, lunge: 0.9, arc: [-105, 25],  meter: 5 },
          { startup: 3, active: 3, recovery: 9,  dmg: 9,  reach: 30, kb: 1.8, hitstop: 3, shake: 1.4, lunge: 1.0, arc: [50, -70],   meter: 5 },
          { startup: 5, active: 4, recovery: 18, dmg: 15, reach: 34, kb: 3.8, hitstop: 6, shake: 3.0, lunge: 1.7, arc: [-155, 60], meter: 7, finisher: true },
        ],
        heavy:   { startup: 16, active: 5, recovery: 20, dmg: 26, reach: 34, kb: 5.2, hitstop: 9, shake: 5, lunge: 1.9, arc: [-130, 70], meter: 9, shieldBreak: true, twoHand: true },
        counter: { startup: 3,  active: 4, recovery: 12, dmg: 16, reach: 36, kb: 4.2, hitstop: 8, shake: 4, lunge: 2.6, arc: [-60, 40],  meter: 12, shieldBreak: true },
        dashCut: { startup: 3,  active: 5, recovery: 12, dmg: 13, reach: 40, kb: 3.4, hitstop: 5, shake: 2.5, lunge: 3.6, arc: [-25, 15], meter: 6 },
      },
    },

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
        unlock: 'BRONZE WAR-MACE',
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
