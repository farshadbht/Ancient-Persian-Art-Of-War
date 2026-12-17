/* game.js -- fixed-timestep loop, combat, enemy AI, traps, juice, HUD, screens.
   Everything tunable lives in config.js; rendering helpers live in sprites.js /
   background.js. Classic script (no modules) so index.html works from file://. */
(() => {
  'use strict';
  const C = PB.CONFIG, W = C.view.w, H = C.view.h, P = C.palette;
  const LT = C.lane.top, LB = C.lane.bottom, TOL = C.lane.tolerance;
  const HC = C.hero, CB = C.combat;
  const In = PB.Input, Au = PB.Audio, Font = PB.Font, Spr = PB.Sprites, Bg = PB.Background;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const sgn = v => (v < 0 ? -1 : 1);
  const setS = (o, s) => { o.state = s; o.t = 0; };
  const R = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const pad = (n, l) => String(n).padStart(l, '0');
  const BUF = CB.inputBuffer;
  const CLEAR_BTN = { x: 96, y: 143, w: 128, h: 14 };

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      this.ctx.imageSmoothingEnabled = false;
      this.scene = 'title';
      this.clock = 0;
      this.paused = false;
      this.debug = false;
      this.save = this.loadSave();
      this.devUnlockAll = false;
      this.weapon = C.weapons.scimitar;
      this.swapT = 0; this.resetArm = 0; this.newUnlock = null;
      canvas.addEventListener('pointerdown', e => {
        Au.unlock();
        const r = canvas.getBoundingClientRect();
        this.onPointer((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
      });
      this.titleCam = 0;
      this.fps = 60; this._fpsT = performance.now(); this._fpsN = 0;
      this.resize();
      window.addEventListener('resize', () => this.resize());
      document.addEventListener('visibilitychange', () => { if (document.hidden && this.scene === 'play') this.paused = true; });
    }

    // ============================================================ SAVE ======
    loadSave() {
      let d = null;
      try { d = JSON.parse(localStorage.getItem('pb_save_v1')); } catch (e) { d = null; }
      if (!d || typeof d !== 'object') d = {};
      const unlocked = Array.isArray(d.unlocked) ? d.unlocked.filter(id => C.weapons[id]) : [];
      if (!unlocked.includes('scimitar')) unlocked.unshift('scimitar');
      return { unlocked, cleared: Array.isArray(d.cleared) ? d.cleared : [], medals: (d.medals && typeof d.medals === 'object') ? d.medals : {} };
    }
    writeSave() { try { localStorage.setItem('pb_save_v1', JSON.stringify(this.save)); } catch (e) { /* storage blocked: play on */ } }
    isUnlocked(id) { return this.devUnlockAll || this.save.unlocked.includes(id); }

    onPointer(x, y) {
      const B = CLEAR_BTN;
      if (this.scene === 'title') this.openSelect();
      else if (this.scene === 'select') {
        const i = Math.floor((y - 29) / 26);
        if (i >= 0 && i < C.stages.length && x >= 20 && x <= 300) { if (i === this.selIdx && this.isStageUnlocked(i)) this.startStage(i); else { this.selIdx = i; Au.play('select'); } }
      }
      else if (this.scene === 'clear' && this.endT > 50 && x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h) this.nextStage();
      else if (this.scene === 'over' && this.endT > 50) this.startStage(this.stageIndex);
    }

    isStageUnlocked(i) { return i === 0 || this.devUnlockAll || this.save.cleared.includes(C.stages[i - 1].id); }

    nextStage() {
      if (this.newUnlock) this.weapon = C.weapons[this.newUnlock];          // equip the fresh reward
      const i = this.stageIndex + 1;
      if (i < C.stages.length) this.startStage(i); else { this.scene = 'select'; this.selIdx = this.stageIndex; In.consumeAll(); }
    }

    resize() {
      let s = Math.min(window.innerWidth / W, window.innerHeight / H);
      if (s >= 1) s = Math.floor(s);
      this.canvas.style.width = Math.floor(W * s) + 'px';
      this.canvas.style.height = Math.floor(H * s) + 'px';
    }

    // ============================================================ SETUP =====
    startStage(i) {
      this.stageIndex = i;
      this.stage = C.stages[i];
      this.cam = 0; this.camGoal = 0;
      this.frame = 0;
      this.hero = this.makeHero();
      this.enemies = []; this.particles = []; this.popups = []; this.fx = [];
      this.waves = this.stage.waves.map(w => ({ ...w, timer: 0, spawns: w.spawns.map(s => ({ ...s, done: false })) }));
      this.waveIdx = 0; this.activeWave = null;
      this.plates = []; this.arrowTraps = []; this.projectiles = []; this.blasts = []; this.pickups = [];
      this.bossIntro = null;
      this.stage.traps.forEach(t => {
        if (t.kind === 'arrowfire') this.arrowTraps.push({ ...t, warn: 0 });
        else t.cells.forEach(c => this.plates.push({ ...c, kind: t.kind, tm: C.hazards[t.kind], id: this.plates.length, state: 'down', prev: 'down', ph: 0, cycle: 0 }));
      });
      this.stats = { time: 0, maxCombo: 0, damage: 0, kills: 0, score: 0 };
      this.combo = 0; this.comboT = 0;
      this.hitstop = 0; this.shake = 0; this.flashT = 0; this.flashCol = '#fff';
      this.introT = 170; this.clearT = 0; this.deadT = 0; this.endT = 0;
      this.hint = { text: i === 0 ? 'D: WALK RIGHT   W/S: MOVE IN THE LANE' : 'MISSION ' + this.stage.id + ' - ' + this.stage.name, t: 260 };
      this.paused = false;
      if (!this.isUnlocked(this.weapon.id)) this.weapon = C.weapons.scimitar;
      this.newUnlock = null;
      this.scene = 'play';
      In.consumeAll();
      Au.play('select');
    }

    makeHero() {
      return {
        x: 60, y: 142, vx: 0, vy: 0, face: 1, halfW: HC.halfW,
        hp: HC.maxHp, state: 'idle', t: 0, invul: 0, flash: 0,
        meter: 0, heroic: { active: false, t: 0 },
        atk: null, comboStep: 0, comboTimer: 0,
        rollCd: 0, rollDir: { x: 1, y: 0 }, guardCd: 0, blockT: 0, parryUsed: false, counterT: 0, parryFlash: 0,
        capeTrail: 0, trail: [], spk: {}, hpGhost: HC.maxHp, swapCd: 0, lastHeavyHit: -999,
      };
    }

    spawnEnemy(type, side, y, atX) {
      const d = C.enemies[type];
      const e = {
        type, def: d, x: side === 'left' ? atX - 14 : atX + W + 14, y,
        vx: 0, vy: 0, z: 0, vz: 0, push: 0, face: side === 'left' ? 1 : -1, halfW: d.halfW,
        hp: d.hp, maxHp: d.hp, state: 'enter', t: 0, cd: randi(25, 60), flash: 0, shieldFlash: 0,
        shield: !!d.shield || !!d.guardMax, stunT: 0, hitDone: false, barT: 0, landed: false, spk: {},
        armored: !!d.armor, atk: null, phase: 1, guard: d.guardMax || 0, summonT: d.summonEvery || 0,
        comboLeft: 0, comboQueue: [],
      };
      if (d.boss) this.bossIntro = { t: 170, name: d.name };
      this.enemies.push(e);
      return e;
    }

    // ============================================================ LOOP ======
    start() {
      let last = performance.now(), acc = 0;
      const STEP = 1000 / 60;
      const frame = now => {
        acc += Math.min(100, now - last); last = now;
        let n = 0;
        while (acc >= STEP && n < 5) { this.update(); acc -= STEP; n++; }
        if (n === 5) acc = 0;
        this.render();
        this._fpsN++;
        if (now - this._fpsT > 500) { this.fps = Math.round(this._fpsN * 1000 / (now - this._fpsT)); this._fpsN = 0; this._fpsT = now; }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }

    update() {
      this.clock++;
      if (In.buffered('mute', 0)) { In.consume('mute'); Au.toggleMute(); }
      if (In.buffered('debug', 0)) { In.consume('debug'); this.debug = !this.debug; }
      if (In.buffered('unlock', 0)) {
        In.consume('unlock'); this.devUnlockAll = !this.devUnlockAll; Au.play('unlock');
        if (this.scene === 'play') this.hint = { text: this.devUnlockAll ? 'DEV: ALL WEAPONS UNLOCKED' : 'DEV UNLOCK OFF', t: 140 };
      }
      if (this.swapT > 0) this.swapT--;
      this.frozen = false;
      if (this.scene === 'title') this.updateTitle();
      else if (this.scene === 'select') this.updateSelect();
      else if (this.scene === 'play') this.updatePlay();
      else this.updateEnd();
      if (!this.frozen) In.endTick();     // input buffer ages in sim frames, not during hit-stop/pause
    }

    handleReset() {
      if (this.resetArm > 0) this.resetArm--;
      if (In.buffered('reset', 0)) {
        In.consume('reset');
        if (this.resetArm > 0) { this.save = { unlocked: ['scimitar'], cleared: [], medals: {} }; this.weapon = C.weapons.scimitar; this.writeSave(); this.resetArm = 0; this.resetMsg = 90; this.selIdx = 0; Au.play('locked'); }
        else { this.resetArm = 120; Au.play('select'); }
      }
      if (this.resetMsg > 0) this.resetMsg--;
    }

    openSelect() {
      let best = 0; for (let i = 0; i < C.stages.length; i++) if (this.isStageUnlocked(i)) best = i;
      this.selIdx = Math.min(best, (this.selIdx | 0) || best); this.selIdx = best;
      this.scene = 'select'; In.consumeAll(); Au.play('select');
    }

    updateTitle() {
      this.titleCam += 0.35;
      this.handleReset();
      if (In.buffered('confirm', 0) || In.buffered('light', 0) || In.buffered('roll', 0)) this.openSelect();
    }

    updateSelect() {
      this.titleCam += 0.35;
      this.handleReset();
      const n = C.stages.length;
      if (In.buffered('up', 0) || In.buffered('left', 0)) { In.consume('up'); In.consume('left'); this.selIdx = (this.selIdx + n - 1) % n; Au.play('select'); }
      if (In.buffered('down', 0) || In.buffered('right', 0)) { In.consume('down'); In.consume('right'); this.selIdx = (this.selIdx + 1) % n; Au.play('select'); }
      if (In.buffered('confirm', 0) || In.buffered('light', 0)) {
        In.consume('confirm'); In.consume('light');
        if (this.isStageUnlocked(this.selIdx)) this.startStage(this.selIdx); else Au.play('locked');
      }
      if (In.buffered('pause', 0)) { In.consume('pause'); this.scene = 'title'; }
    }

    updateEnd() {
      this.endT++;
      this.fadeParticles();
      if (this.endT > 50) {
        if (In.buffered('confirm', 0) || In.buffered('light', 0)) { if (this.scene === 'clear') this.nextStage(); else this.startStage(this.stageIndex); }
        else if (In.buffered('pause', 0)) { In.consume('pause'); this.scene = 'select'; this.selIdx = Math.min(this.stageIndex + (this.scene === 'clear' ? 0 : 0), C.stages.length - 1); }
      }
    }

    updatePlay() {
      if (In.buffered('pause', 0)) { In.consume('pause'); this.paused = !this.paused; Au.play('select'); }
      if (this.paused) { this.frozen = true; if (In.buffered('confirm', 0)) { In.consume('confirm'); this.paused = false; this.scene = 'select'; this.selIdx = this.stageIndex; } return; }
      this.shake *= 0.82; if (this.shake < 0.15) this.shake = 0;
      if (this.flashT > 0) this.flashT--;
      if (this.hitstop > 0) { this.hitstop--; this.frozen = true; return; }       // HIT-STOP: freeze the simulation
      this.frame++;
      if (this.clearT === 0 && this.hero.state !== 'dead') this.stats.time++;
      if (this.introT > 0) this.introT--;
      if (this.hint.t > 0) this.hint.t--;

      this.updatePlates();
      this.updateArrowTraps();
      this.updateHero();
      this.updateWaves();
      for (const e of this.enemies) this.updateEnemy(e);
      this.separate();
      this.updateProjectiles();
      this.updateBlasts();
      this.updatePickups();
      if (this.bossIntro && --this.bossIntro.t <= 0) this.bossIntro = null;
      this.enemies = this.enemies.filter(e => !(e.state === 'dead' && e.t > 46));
      this.updateCamera();
      this.updateFx();
      if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;

      if (this.clearT > 0 && --this.clearT === 0) { this.scene = 'clear'; this.endT = 0; Au.play('clear'); this.rank = this.computeRank(); this.grantUnlock(); }
      if (this.hero.state === 'dead' && ++this.deadT > 100) { this.scene = 'over'; this.endT = 0; this.deaths = (this.deaths || 0) + 1; }
    }

    // ============================================================ TRAPS =====
    updatePlates() {
      for (const p of this.plates) {
        const S = p.tm, t = this.frame + p.off;
        p.ph = t % S.period; p.cycle = Math.floor(t / S.period);
        p.state = p.ph < S.safe ? 'down' : p.ph < S.safe + S.warn ? 'warn' : p.ph < S.safe + S.warn + S.up ? 'up' : 'down';
        if (p.state !== p.prev) {
          const near = p.x - this.cam > -20 && p.x - this.cam < W + 20;
          if (near && p.state === 'warn' && p.id % 2 === 0) Au.play('spikeWarn');
          if (near && p.state === 'up') { Au.play(p.kind === 'blades' ? 'bladeUp' : p.kind === 'embers' ? 'flame' : 'spikeUp'); this.dust(p.x + Math.min(p.w, 40) / 2, (p.y0 + p.y1) / 2, 3, 0); }
          p.prev = p.state;
        }
        if (p.state !== 'up') continue;
        const hit = (o, halfW) => Math.abs(o.x - (p.x + p.w / 2)) <= p.w / 2 + halfW * 0.5 && o.y >= p.y0 - 2 && o.y <= p.y1 + 2 && o.spk[p.id] !== p.cycle;
        const h = this.hero;
        if (h.state !== 'dead' && hit(h, h.halfW) && !(h.state === 'roll' && h.t >= HC.roll.iStart && h.t <= HC.roll.iEnd) && h.invul <= 0) {
          h.spk[p.id] = p.cycle;
          this.hurtHero(S.damage, h.x - h.face, 1.2);
        }
        for (const e of this.enemies) {
          if (e.state === 'dead' || e.state === 'enter' || e.z > 3 || !hit(e, e.halfW)) continue;
          e.spk[p.id] = p.cycle;
          this.damageEnemy(e, S.enemyDamage, { spike: true });
        }
      }
    }

    // Wall-fired arrow volleys (Aqueduct): rhythmic, telegraphed along the lane.
    updateArrowTraps() {
      if (this.clearT > 0) return;
      for (const t of this.arrowTraps) {
        const ph = (this.frame + t.off) % t.period;
        t.warn = ph >= t.period - 38 ? ph - (t.period - 38) + 1 : 0;
        if (ph === 0 && this.frame > 60) {
          const right = t.side === 'right';
          this.projectiles.push({ x: right ? this.cam + W + 6 : this.cam - 6, y: t.y, vx: right ? -2.8 : 2.8, kind: 'arrow', owner: 'enemy', dmg: 9, kb: 2.4, t: 0, trap: true });
          Au.play('arrow');
        }
      }
    }

    // ============================================================ PROJECTILES ==
    updateProjectiles() {
      const h = this.hero, cam = this.cam;
      for (const p of this.projectiles) {
        p.x += p.vx; p.t++;
        if (p.x < cam - 40 || p.x > cam + W + 40 || p.t > 500) { p.dead = true; continue; }
        if (p.owner === 'enemy') {
          const hw = p.kind === 'wave' ? 8 : 7, hh = p.kind === 'wave' ? 16 : 9;
          if (h.state !== 'dead' && this.clearT === 0 && Math.abs(p.x - h.x) <= hw && Math.abs(p.y - h.y) <= hh) this.projectileHitsHero(p);
        } else {
          for (const e of this.enemies) {
            if (e.state === 'dead' || e.state === 'enter' || e.state === 'phaseShift' || e.state === 'evade') continue;
            if (Math.abs(p.x - e.x) <= e.halfW + 3 && Math.abs(p.y - e.y) <= 10) { this.reflectedHit(p, e); break; }
          }
        }
        if (this.frame % 2 === 0 && !p.dead) this.particles.push({ x: p.x - Math.sign(p.vx) * 4, y: p.y - 22, vx: 0, vy: 0, g: 0, life: 8, max: 8, c: p.kind === 'wave' ? P.heroic : (p.owner === 'hero' ? P.heroic : '#e6d7a8'), s: 1 });
      }
      this.projectiles = this.projectiles.filter(p => !p.dead);
    }

    projectileHitsHero(p) {
      const h = this.hero;
      if (h.invul > 0) return;                                                     // brief i-frames: it flies through
      if (h.state === 'roll' && h.t >= HC.roll.iStart && h.t <= HC.roll.iEnd) return;   // dodged
      const front = (p.x - h.x) * h.face > 0;
      if (h.state === 'block' && front) {
        if (p.kind === 'arrow' && h.blockT <= HC.parryWindow + 3 && !h.parryUsed) { this.deflect(p); return; }
        const dmg = Math.max(1, Math.round(p.dmg * HC.blockDmgMul));
        h.hp -= dmg; this.stats.damage += dmg; h.parryFlash = 6; h.vx = -h.face * p.kb * 0.4;
        this.hitstop = Math.max(this.hitstop, 3); this.shake = Math.max(this.shake, 1.8);
        this.spark(h.x + h.face * 8, h.y - 22, 8, P.white, 2.4, 12);
        this.addMeter(CB.meterOnBlock); Au.play('block'); p.dead = true;
        if (h.hp <= 0) this.killHero();
        return;
      }
      p.dead = true;
      this.hurtHero(p.dmg, p.x, p.kb);
    }

    deflect(p) {
      const h = this.hero;
      h.parryUsed = true; h.counterT = CB.counterWindow; h.parryFlash = 14;
      this.addMeter(CB.meterOnParry);
      this.hitstop = Math.max(this.hitstop, 8); this.shake = Math.max(this.shake, 3);
      this.flashT = 3; this.flashCol = P.white;
      this.spark(h.x + h.face * 8, h.y - 24, 14, P.white, 3.2, 14); this.spark(h.x + h.face * 8, h.y - 24, 6, P.heroic, 2.6, 14);
      this.popup(h.x, h.y - 48, 'DEFLECT!', P.heroic, 1);
      p.owner = 'hero'; p.vx = -p.vx * 1.5; p.dmg = 24; p.reflected = true; p.t = 0;
      this.combo++; this.comboT = CB.comboTimeout; this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
      Au.play('parry');
    }

    reflectedHit(p, e) {
      const h = this.hero, front = (h.x - e.x) * e.face > 0;
      p.dead = true;
      if (e.shield && front) { e.shieldFlash = 6; this.spark(p.x, p.y - 22, 8, P.white, 2.4, 12); this.popup(e.x, e.y - 40, 'BLOCKED', P.steel, 1); Au.play('clang'); return; }
      const dmg = e.armored ? Math.round(p.dmg * 0.4) : p.dmg;
      this.damageEnemy(e, dmg, { from: h, def: { hitstop: 6, kb: 3.2 }, counter: !e.armored, cx: p.x, cy: p.y - 22 });
      this.hitstop = Math.max(this.hitstop, 6); this.shake = Math.max(this.shake, 3);
      this.popup(e.x, e.y - 50, 'REFLECTED!', P.heroic, 1);
      if (e.def.boss) this.checkBossPhase(e);
    }

    // ============================================================ BLASTS =======
    updateBlasts() {
      const h = this.hero;
      for (const b of this.blasts) {
        b.t++;
        if (b.t === b.delay) {
          this.shake = Math.max(this.shake, 5); this.hitstop = Math.max(this.hitstop, 5);
          this.fx.push({ kind: 'ring', x: b.x, y: b.y - 4, r0: 4, r1: b.radius + 6, t: 0, life: 14, col: P.fire, col2: P.fireLight, sy: 0.5 });
          this.spark(b.x, b.y - 10, 22, P.fireLight, 3.4, 22); this.spark(b.x, b.y - 10, 10, P.red, 2.6, 18);
          Au.play('blast');
          if (h.state !== 'dead' && h.invul <= 0 && !(h.state === 'roll' && h.t >= HC.roll.iStart && h.t <= HC.roll.iEnd) && Math.abs(h.x - b.x) <= b.radius && Math.abs(h.y - b.y) <= TOL + 8) this.hurtHero(b.dmg, b.x, 4);
          for (const e of this.enemies) if (e.state !== 'dead' && !e.def.boss && Math.abs(e.x - b.x) <= b.radius && Math.abs(e.y - b.y) <= TOL + 8) this.damageEnemy(e, b.dmg, { spike: true });
        }
      }
      this.blasts = this.blasts.filter(b => b.t < b.delay + 8);
    }

    // ============================================================ HERO ======
    updateHero() {
      const h = this.hero, w = this.weapon;
      if (h.invul > 0) h.invul--;
      if (h.flash > 0) h.flash--;
      if (h.counterT > 0) h.counterT--;
      if (h.rollCd > 0) h.rollCd--;
      if (h.guardCd > 0) h.guardCd--;
      if (h.parryFlash > 0) h.parryFlash--;
      if (h.comboTimer > 0 && --h.comboTimer === 0) h.comboStep = 0;
      h.hpGhost += (h.hp - h.hpGhost) * 0.04; if (h.hpGhost < h.hp) h.hpGhost = h.hp;
      h.t++;

      if (h.heroic.active) {
        h.heroic.t--;
        h.meter = C.heroic.max * h.heroic.t / C.heroic.duration;
        if (this.frame % 3 === 0) this.spark(h.x + rand(-6, 6), h.y - rand(4, 34), 1, P.heroic, 0.8, 18);
        if (h.heroic.t <= 0) { h.heroic.active = false; h.meter = 0; Au.play('heroicEnd'); }
      } else if (C.heroic.autoTrigger && h.meter >= C.heroic.max && h.state !== 'dead') this.activateHeroic();

      const mx = (In.down('right') ? 1 : 0) - (In.down('left') ? 1 : 0);
      const my = (In.down('down') ? 1 : 0) - (In.down('up') ? 1 : 0);
      const adv = h.heroic.active ? C.heroic.speedMul : 1;

      this.handleWeaponSwitch(h);
      switch (h.state) {
        case 'idle': case 'walk': this.heroFree(h, mx, my); break;
        case 'attack': this.heroAttack(h, mx, my, adv); break;
        case 'block': this.heroBlock(h, mx, my); break;
        case 'roll': this.heroRoll(h); break;
        case 'hurt': h.vx *= 0.82; if (h.t >= HC.hurtFrames) setS(h, 'idle'); break;
        case 'heroicStart': h.vx *= 0.8; if (h.t >= 26) setS(h, 'idle'); break;
        case 'dead': h.vx *= 0.9; break;
      }
      if (h.state !== 'walk' && h.state !== 'idle' && h.state !== 'roll' && h.state !== 'attack') h.vy = 0;

      // integrate + bounds
      h.x += h.vx; h.y += h.vy;
      const nw = this.activeWave || this.waves[this.waveIdx];
      const right = nw ? nw.at + W - 8 : this.stage.length - 8;
      h.x = clamp(h.x, this.cam + 8, right);
      h.y = clamp(h.y, LT, LB);

      // cape + blade trail
      const fwd = clamp(h.vx * h.face * 1.8, 0, 5);
      h.capeTrail += (fwd - h.capeTrail) * 0.2;
      const tracing = h.state === 'attack' || h.heroic.active;
      if (tracing && h.state !== 'dead') {
        const tip = Spr.heroTip(h, this.clock, w);
        if (tip) h.trail.push({ x: h.x + tip.x, y: h.y + tip.y });
      }
      const maxTrail = h.heroic.active ? 14 : 8;
      while (h.trail.length > maxTrail || (!tracing && h.trail.length)) h.trail.shift();
    }

    heroFree(h, mx, my) {
      if (In.buffered('heroic', 6) && h.meter >= C.heroic.max && !h.heroic.active) { In.consume('heroic'); this.activateHeroic(); return; }
      if (In.buffered('roll', BUF) && h.rollCd <= 0) { this.startRoll(h, mx, my); return; }
      if (In.buffered('heavy', BUF)) { In.consume('heavy'); this.startAttack(h, 'heavy', mx); return; }
      if (In.buffered('light', BUF)) {
        In.consume('light');
        if (h.counterT > 0) this.startAttack(h, 'counter', mx);
        else this.startAttack(h, 'light', mx, h.comboTimer > 0 ? h.comboStep : 0);
        return;
      }
      if (In.down('block') && h.guardCd <= 0) { this.startBlock(h); return; }
      h.vx = mx * HC.speed; h.vy = my * HC.laneSpeed;
      if (mx) h.face = mx;
      const moving = mx !== 0 || my !== 0;
      if (moving && h.state !== 'walk') { h.state = 'walk'; }
      if (!moving && h.state !== 'idle') { h.state = 'idle'; }
      if (moving && this.frame % 11 === 0) this.dust(h.x - h.face * 3, h.y, 1, -h.face);
    }

    startAttack(h, kind, mx, step = 0) {
      const w = this.weapon;
      let def;
      step = Math.min(step, w.light.length - 1);
      if (kind === 'light') def = w.light[step];
      else if (kind === 'heavy') def = w.heavy;
      else if (kind === 'counter') def = w.counter;
      else if (kind === 'switch') def = C.switchStrike;
      else def = w.dashCut;
      h.atk = { kind, step, last: w.light.length - 1, def, t: 0, hit: new Set(), counter: kind === 'counter', fx: false, blocked: false };
      if (kind === 'counter') h.counterT = 0;
      if (mx) h.face = mx;
      setS(h, 'attack');
      Au.play(kind === 'heavy' || kind === 'counter' || kind === 'switch' ? 'swingHeavy' : 'swingLight', w.weight);
    }

    heroAttack(h, mx, my, adv) {
      const a = h.atk, d = a.def;
      a.t += adv;
      const s = d.startup, e = s + d.active, tot = e + d.recovery;
      if (a.t >= s - 1 && a.t < e) h.vx = h.face * d.lunge; else h.vx *= 0.7;
      h.vy = 0;
      if (!a.fx && a.t >= s) { a.fx = true; this.spawnSlash(h, a); }
      if (a.t >= s && a.t < e) this.heroHitscan(h, a);

      if (a.t >= e) {
        const late = a.t >= e + d.recovery * 0.55;
        if (In.buffered('roll', BUF) && h.rollCd <= 0) { this.startRoll(h, mx, my); return; }
        if (In.buffered('heavy', BUF) && a.kind !== 'heavy') { In.consume('heavy'); this.startAttack(h, 'heavy', mx); return; }
        if (In.buffered('light', BUF)) {
          if (a.kind === 'light' && a.step < a.last && a.t >= e + 1) { In.consume('light'); this.startAttack(h, 'light', mx, a.step + 1); return; }
          if ((a.kind !== 'light' || a.step >= a.last) && late) { In.consume('light'); this.startAttack(h, 'light', mx, 0); return; }
        }
        if (In.down('block') && h.guardCd <= 0 && late) { this.startBlock(h); return; }
      }
      if (a.t >= tot) {
        const chain = a.kind === 'light' && a.step < a.last;
        h.comboStep = chain ? a.step + 1 : 0;
        h.comboTimer = chain ? CB.comboWindow : 0;
        h.atk = null;
        setS(h, 'idle');
      }
    }

    startBlock(h) { setS(h, 'block'); h.blockT = 0; h.parryUsed = false; h.vx = 0; h.vy = 0; }

    heroBlock(h, mx, my) {
      h.blockT++; h.vx *= 0.6; h.vy = 0;
      if (mx) h.face = mx;
      if (h.counterT > 0 && In.buffered('light', BUF)) { In.consume('light'); this.startAttack(h, 'counter', mx); return; }
      if (In.buffered('roll', BUF) && h.rollCd <= 0) { this.startRoll(h, mx, my); return; }
      if (!In.down('block') && h.blockT >= 4) { h.guardCd = HC.guardCooldown; setS(h, 'idle'); }
    }

    startRoll(h, mx, my) {
      In.consume('roll');
      let dx = mx, dy = my * 0.6;
      if (!mx && !my) dx = h.face;
      h.rollDir = { x: dx, y: dy };
      if (dx) h.face = sgn(dx);
      h.atk = null;
      setS(h, 'roll');
      h.rollCd = HC.roll.duration + HC.roll.cooldown;
      this.dust(h.x, h.y, 4, -h.face);
      Au.play('roll');
    }

    heroRoll(h) {
      const r = HC.roll, k = 1 - (h.t / r.duration) * 0.55;
      h.vx = h.rollDir.x * r.speed * k; h.vy = h.rollDir.y * r.speed * k;
      if (h.t % 5 === 0) this.dust(h.x, h.y, 1, -h.face);
      if (h.t >= r.dashCutFrom && In.buffered('light', BUF)) { In.consume('light'); this.startAttack(h, 'dash', 0); return; }
      if (h.t >= r.duration) { h.vx = h.vy = 0; setS(h, 'idle'); }
    }

    activateHeroic() {
      const h = this.hero;
      h.heroic = { active: true, t: C.heroic.duration };
      h.meter = C.heroic.max;
      h.atk = null;
      setS(h, 'heroicStart');
      h.invul = 40;
      this.hitstop = 8; this.shake = 6; this.flashT = 10; this.flashCol = P.heroic;
      this.fx.push({ kind: 'ring', x: h.x, y: h.y - 14, r0: 4, r1: 96, t: 0, life: 22 });
      this.spark(h.x, h.y - 20, 36, P.heroic, 3.2, 26);
      for (const e of this.enemies) {
        if (e.state === 'dead' || e.state === 'enter' || e.def.boss || e.state === 'phaseShift' || Math.abs(e.x - h.x) > 100) continue;
        e.vx = sgn(e.x - h.x) * 4; e.state = 'hurt'; e.t = 0; e.flash = 6;
        e.hp -= 5; if (e.hp <= 0) this.killEnemy(e, {});
      }
      this.popup(h.x, h.y - 46, 'HEROIC MODE!', P.heroic, 1);
      Au.play('heroic');
    }

    addMeter(n) {
      const h = this.hero;
      if (h.heroic.active) return;
      const before = h.meter;
      h.meter = Math.min(C.heroic.max, h.meter + n);
      if (before < C.heroic.max && h.meter >= C.heroic.max) { this.popup(h.x, h.y - 46, 'HEROIC READY - E', P.heroic, 1); Au.play('select'); }
    }

    // ---- hero offence --------------------------------------------------
    heroHitscan(h, a) {
      const d = a.def;
      for (const e of this.enemies) {
        if (a.hit.has(e) || e.state === 'dead' || (e.state === 'knocked' && !d.juggle) || e.state === 'getup' || e.state === 'enter' || e.state === 'evade' || e.state === 'phaseShift') continue;
        const fwd = (e.x - h.x) * h.face;
        if (fwd < -3 || fwd - e.halfW > d.reach || Math.abs(e.y - h.y) > (d.laneTol || TOL)) continue;
        a.hit.add(e);
        this.heroHitEnemy(h, a, e);
      }
    }

    heroHitEnemy(h, a, e) {
      const d = a.def, heroic = h.heroic.active;
      const front = (h.x - e.x) * e.face > 0;
      const breaks = !!d.shieldBreak;
      const cx = e.x - h.face * e.halfW * 0.5, cy = e.y - 20;

      let forceBreak = false;
      if (e.def.boss && e.shield && front && e.state !== 'stun' && e.state !== 'phaseShift') {     // Vizier: guard METER
        e.guard -= a.counter ? 70 : breaks ? 36 : 7; e.shieldFlash = 6; e.push = h.face * 0.6;
        if (e.guard > 0) {
          h.vx = -h.face * 1.2; a.blocked = true;
          this.hitstop = Math.max(this.hitstop, breaks ? 6 : 3); this.shake = Math.max(this.shake, breaks ? 3 : 1.5);
          this.spark(cx, cy, breaks ? 12 : 8, P.white, 2.8, 12); this.spark(cx, cy, 5, e.def.palette.glow, 2.2, 12);
          this.popup(e.x, e.y - 52, 'GUARD ' + Math.max(0, Math.round(100 * e.guard / e.def.guardMax)) + '%', e.def.palette.glow, 1);
          this.addMeter(breaks ? 3 : 1); Au.play('clang');
          return;
        }
        e.guard = 0; forceBreak = true;
      } else if (e.shield && front && e.state !== 'stun' && !breaks) {          // CLANG
        e.shieldFlash = 6; e.push = h.face * C.enemies.guard.shield.blockPush * 2;
        h.vx = -h.face * 1.4; a.blocked = true;
        this.hitstop = Math.max(this.hitstop, 3); this.shake = Math.max(this.shake, 1.5);
        this.spark(cx, cy, 8, P.white, 2.6, 12); this.spark(cx, cy, 4, P.fireLight, 2, 10);
        this.popup(e.x, e.y - 40, 'BLOCKED', P.steel, 1);
        this.addMeter(1);
        Au.play('clang');
        return;
      }
      if (e.armored && e.state !== 'stun' && !breaks) {                      // ARMOR soaks light hits, no flinch
        const ad = Math.max(1, Math.round(d.dmg * 0.35 * (heroic ? C.heroic.dmgMul : 1)));
        e.hp -= ad; e.flash = 4; e.barT = 120; e.push = h.face * 0.5;
        this.hitstop = Math.max(this.hitstop, 3); this.shake = Math.max(this.shake, 1.2);
        this.spark(cx, cy, 6, P.steelLight, 2.4, 10);
        this.popup(e.x, e.y - e.def.height - 2, String(ad), P.steel, 1);
        this.combo++; this.comboT = CB.comboTimeout; this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
        this.addMeter(2); Au.play('clang');
        if (e.hp <= 0) this.killEnemy(e, {});
        return;
      }
      let dmg = Math.round(d.dmg * (heroic ? C.heroic.dmgMul : 1) * (a.counter ? CB.counterMul : 1));
      const armorBreak = e.armored && breaks;
      const guardBroke = forceBreak || !!(e.shield && front && breaks) || armorBreak;     // also true on a parried (stunned) guard
      if (guardBroke) { e.shield = false; e.armored = false; if (!forceBreak) dmg = Math.round(dmg * 0.5); }
      else if (e.def.boss && e.state === 'stun') dmg = Math.round(dmg * 1.25);              // staggered Vizier takes extra
      this.damageEnemy(e, dmg, { from: h, def: d, counter: a.counter, guardBroke, heroic, cx, cy, breakText: armorBreak ? 'ARMOR BREAK!' : 'GUARD BREAK!' });

      this.hitstop = Math.max(this.hitstop, d.hitstop + (guardBroke ? 5 : 0) + (heroic ? 1 : 0));
      this.shake = Math.max(this.shake, d.shake * (guardBroke ? 1.4 : 1));
      this.combo++; this.comboT = CB.comboTimeout; this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
      this.addMeter((a.counter ? CB.meterOnHit.counter : d.meter || CB.meterOnHit.light) * (this.weapon.meterMul || 1));
      if (a.kind === 'heavy') h.lastHeavyHit = this.frame;
      this.weaponHitFx(h, e, d, cx, cy);
      if (e.def.boss) this.checkBossPhase(e);
    }

    weaponHitFx(h, e, d, cx, cy) {
      const w = this.weapon;
      if (w.hitFx === 'shock') this.fx.push({ kind: 'ring', x: e.x, y: e.y - 6, r0: 2, r1: d.kb >= 6 ? 30 : 18, t: 0, life: 12, col: w.fxColor, col2: w.fxColor2, sy: 0.45 });
      else if (w.hitFx === 'flurry') { this.spark(cx, cy, 5, w.fxColor2, 3.2, 10); this.spark(cx, cy, 3, P.white, 3.6, 8); }
      else if (w.hitFx === 'sweep') { this.dust(e.x, e.y, 5, h.face); this.spark(cx, cy, 4, w.fxColor2, 2.6, 12); }
    }

    // ---- weapon switching ---------------------------------------------------------
    handleWeaponSwitch(h) {
      if (h.swapCd > 0) h.swapCd--;
      if (h.state === 'hurt' || h.state === 'roll' || h.state === 'dead' || h.state === 'heroicStart') return;
      const ids = C.weaponOrder;
      let target = null, key = null;
      for (let i = 0; i < ids.length; i++) if (In.buffered('w' + (i + 1), BUF)) { target = ids[i]; key = 'w' + (i + 1); }
      if (!target && In.buffered('cycle', BUF)) {
        key = 'cycle';
        const cur = ids.indexOf(this.weapon.id);
        for (let k = 1; k <= ids.length; k++) { const id = ids[(cur + k) % ids.length]; if (this.isUnlocked(id)) { target = id; break; } }
      }
      if (!target) return;
      if (target === this.weapon.id) { In.consume(key); return; }
      if (!this.isUnlocked(target)) { In.consume(key); this.popup(h.x, h.y - 46, 'LOCKED', P.red, 1); Au.play('locked'); return; }
      if (h.swapCd > 0) return;
      if (h.state === 'attack' && h.atk && h.atk.t < h.atk.def.startup + h.atk.def.active) return;   // swap cancels recovery only
      In.consume(key);
      this.weapon = C.weapons[target];
      h.swapCd = C.switchCooldown; h.comboStep = 0; h.comboTimer = 0; h.trail.length = 0; h.atk = null;
      if (h.state === 'attack' || h.state === 'block') setS(h, 'idle');
      this.swapT = 14;
      Au.play('switchWeapon');
      this.spark(h.x + h.face * 6, h.y - 24, 6, this.weapon.fxColor, 2, 10);
      if (this.frame - h.lastHeavyHit <= C.switchStrike.window) {            // SWITCH-STRIKE
        h.lastHeavyHit = -999;
        this.startAttack(h, 'switch', 0);
        this.popup(h.x, h.y - 52, 'SWITCH-STRIKE!', P.heroic, 1);
        this.hitstop = Math.max(this.hitstop, 4); this.flashT = 4; this.flashCol = P.heroic;
        Au.play('switchStrike');
      } else this.popup(h.x, h.y - 46, this.weapon.name, P.sandLight, 1);
    }

    // generic damage (hero attacks, spikes, ring)
    damageEnemy(e, dmg, o) {
      const h = this.hero, d = o.def;
      e.hp -= dmg; e.flash = 5; e.barT = 120;
      const x = o.cx ?? e.x, y = o.cy ?? e.y - 18;
      if (o.spike) {
        this.spark(e.x, e.y - 4, 8, P.white, 2.2, 14); this.spark(e.x, e.y - 4, 4, P.red, 2, 12);
        this.popup(e.x, e.y - 38, String(dmg), P.red, 1);
        Au.play('hit');
        if (e.hp <= 0) { this.killEnemy(e, { spike: true }); return; }
        if (e.state !== 'stun' && !e.def.boss && !e.armored) { setS(e, 'hurt'); e.vx = 0; }
        return;
      }
      this.popup(e.x, e.y - 40, o.counter ? 'COUNTER ' + dmg : String(dmg), o.counter || o.heroic ? P.heroic : P.white, 1);
      const heavy = d.hitstop >= 6;
      this.spark(x, y, heavy ? 14 : 8, P.white, heavy ? 3.4 : 2.4, 14);
      this.spark(x, y, 5, o.heroic ? P.heroic : P.fireLight, 2.2, 12);
      this.dust(e.x, e.y, heavy ? 4 : 2, h.face);
      Au.play(heavy ? 'hitHeavy' : 'hit');
      if (e.hp <= 0) { this.killEnemy(e, o); return; }
      if (o.guardBroke) {
        setS(e, 'stun'); e.atk = null; e.comboQueue = []; e.comboLeft = 0; e.stunT = e.def.breakStun || C.enemies.guard.shield.breakStun; e.vx = 0; e.push = h.face * 2;
        this.popup(e.x, e.y - 50, o.breakText || 'GUARD BREAK!', P.turqLight, 1);
        for (let i = 0; i < 12; i++) this.particles.push({ x: e.x + e.face * 5, y: e.y - 19 + rand(-5, 5), vx: rand(-2.5, 2.5) + h.face, vy: rand(-3, -0.5), g: 0.2, life: 34, max: 34, c: i % 2 ? P.turq : P.gold, s: 2 });
        Au.play('guardBreak');
        return;
      }
      if (e.state === 'stun') { e.vx = 0; e.push = h.face * 0.8; return; }        // already helpless
      if (e.def.boss) { e.push = h.face * 0.5; return; }                             // the Vizier never flinches
      if (e.armored) return;                                                         // armor: no flinch / knockdown
      if (d.finisher || d.kb >= 4 || o.counter || (o.heroic && d.kb >= 3)) {      // knockdown
        e.state = 'knocked'; e.t = 0; e.z = Math.max(e.z, 0.1); e.vz = d.juggle ? 3.1 : 2.7; e.vx = h.face * (d.kb + 0.8); e.landed = false; e.hitDone = true;
      } else { setS(e, 'hurt'); e.vx = h.face * d.kb * 0.7; }
    }

    maybeDrop(e) {
      if (e.def.boss || this.pickups.length >= 2) return;
      const low = this.hero.hp < C.hero.maxHp * 0.4;
      const chance = low ? 0.5 : e.def.armored || e.def.score >= 200 ? 0.28 : 0.12;
      if (Math.random() > chance) return;
      this.pickups.push({ x: e.x, y: clamp(e.y, 120, 162), t: 0, life: 900, heal: 22 });
      Au.play('drop');
    }

    updatePickups() {
      const h = this.hero;
      for (const p of this.pickups) {
        p.t++;
        if (h.state !== 'dead' && Math.abs(p.x - h.x) < 14 && Math.abs(p.y - h.y) < 12 && p.t > 12) {
          const gain = Math.min(p.heal, C.hero.maxHp - h.hp);
          p.t = p.life;
          if (gain > 0) { h.hp += gain; this.popup(h.x, h.y - 50, '+' + gain + ' HP', '#7dff8a', 1); this.spark(h.x, h.y - 20, 10, '#7dff8a', 2, 20); }
          else { this.popup(h.x, h.y - 50, 'FULL HP', P.sandLight, 1); }
          Au.play('heal');
        }
      }
      this.pickups = this.pickups.filter(p => p.t < p.life);
    }

    killEnemy(e, o) {
      const h = this.hero;
      e.hp = 0; e.state = 'dead'; e.t = 0; e.z = 0.1; e.vz = 2.6; e.landed = false;
      e.vx = (o.spike ? sgn(e.x - h.x) : h.face) * 3.2;
      this.stats.kills++; this.stats.score += e.def.score;
      this.popup(e.x, e.y - 52, '+' + e.def.score, P.fireLight, 1);
      Au.play('kill');
      const w = this.activeWave;
      const others = this.enemies.some(x => x !== e && x.state !== 'dead');
      const lastOne = w && w.spawns.every(s => s.done) && !others;
      this.hitstop = Math.max(this.hitstop, lastOne ? 16 : 5);
      this.shake = Math.max(this.shake, lastOne ? 6 : 3);
      this.spark(e.x, e.y - 18, lastOne ? 24 : 12, P.sandLight, 3, 22);
      if (lastOne) { this.flashT = 6; this.flashCol = P.white; }
      this.maybeDrop(e);
      if (e.def.deathBlast) this.blasts.push({ x: e.x, y: e.y, t: 0, ...e.def.deathBlast });
      if (e.def.boss) {
        this.projectiles.length = 0;
        for (const x of this.enemies) if (x !== e && x.state !== 'dead') { x.hp = 0; x.state = 'dead'; x.t = 0; x.z = 0.1; x.vz = 2.4; x.landed = false; x.vx = sgn(x.x - e.x) * 2; this.spark(x.x, x.y - 18, 10, P.sandLight, 2.5, 18); }
        this.hitstop = Math.max(this.hitstop, 28); this.shake = Math.max(this.shake, 10); this.flashT = 14; this.flashCol = P.heroic;
        this.spark(e.x, e.y - 22, 40, e.def.palette.glow, 3.6, 30); this.spark(e.x, e.y - 22, 20, P.white, 3, 24);
        this.fx.push({ kind: 'ring', x: e.x, y: e.y - 20, r0: 4, r1: 150, t: 0, life: 30, col: e.def.palette.glow, col2: P.white });
        this.popup(e.x, e.y - 62, 'THE VIZIER FALLS!', P.heroic, 1);
      }
    }

    checkBossPhase(e) {
      if (!e.def.boss || e.phase !== 1 || e.hp <= 0 || e.hp > e.maxHp * 0.5) return;
      e.phase = 2; e.shield = false; e.atk = null; e.comboQueue = []; e.comboLeft = 0; e.push = 0; e.vx = 0;
      setS(e, 'phaseShift'); e.summonT = 40;
      this.hitstop = Math.max(this.hitstop, 16); this.shake = Math.max(this.shake, 8); this.flashT = 10; this.flashCol = e.def.palette.glow;
      this.fx.push({ kind: 'ring', x: e.x, y: e.y - 20, r0: 4, r1: 130, t: 0, life: 26, col: e.def.palette.glow, col2: P.white });
      this.spark(e.x, e.y - 22, 30, e.def.palette.glow, 3.4, 26);
      this.popup(e.x, e.y - 60, 'PHASE 2', P.heroic, 2);
      this.hint = { text: 'THE VIZIER UNLEASHES THE ASH!', t: 200 };
      Au.play('roar');
    }

    spawnSlash(h, a) {
      const d = a.def;
      const w = this.weapon, sw = a.kind === 'switch';
      this.fx.push({ kind: 'arc', owner: h, face: h.face, a0: d.arc[0], a1: d.arc[1], r: Math.min(d.reach * 0.82, 46), t: 0, life: w.style === 'dual' ? 6 : 9, heroic: h.heroic.active, heavy: !!d.twoHand || d.dmg >= 15, col: sw ? P.heroic : w.fxColor, col2: sw ? P.fireLight : w.fxColor2 });
    }

    // ---- hero defence --------------------------------------------------
    hurtHeroFrom(e, a) {
      const h = this.hero;
      if (h.state === 'dead' || this.clearT > 0) return true;
      if (h.invul > 0) return false;
      if (h.state === 'roll' && h.t >= HC.roll.iStart && h.t <= HC.roll.iEnd) return false;     // dodged
      const front = (e.x - h.x) * h.face >= -3;
      if (h.state === 'block' && front) {
        if (h.blockT <= HC.parryWindow && !h.parryUsed) this.doParry(e);
        else this.doBlock(e, a);
        return true;
      }
      this.hurtHero(a.dmg, e.x, a.kb);
      return true;
    }

    doParry(e) {
      const h = this.hero;
      h.parryUsed = true; h.counterT = CB.counterWindow; h.parryFlash = 14;
      this.addMeter(CB.meterOnParry);
      this.hitstop = Math.max(this.hitstop, 10); this.shake = Math.max(this.shake, 4);
      this.flashT = 3; this.flashCol = P.white;
      const px = h.x + h.face * 8, py = h.y - 24;
      this.spark(px, py, 18, P.white, 3.6, 16); this.spark(px, py, 8, P.turqLight, 2.8, 14);
      this.popup(h.x, h.y - 48, 'PARRY!', P.heroic, 1);
      e.state = 'stun'; e.t = 0; e.atk = null; e.comboQueue = []; e.comboLeft = 0; e.stunT = e.type === 'guard' ? 90 : 70; e.vx = 0; e.push = -e.face * 1.6;
      this.combo++; this.comboT = CB.comboTimeout; this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
      Au.play('parry');
    }

    doBlock(e, a) {
      const h = this.hero;
      const dmg = Math.max(1, Math.round(a.dmg * HC.blockDmgMul));
      h.hp -= dmg; this.stats.damage += dmg;
      h.vx = -h.face * a.kb * 0.5; h.parryFlash = 6;
      this.hitstop = Math.max(this.hitstop, 3); this.shake = Math.max(this.shake, 1.8);
      this.spark(h.x + h.face * 8, h.y - 22, 8, P.white, 2.4, 12);
      this.addMeter(CB.meterOnBlock);
      Au.play('block');
      if (h.hp <= 0) this.killHero();
    }

    hurtHero(dmg, fromX, kb) {
      const h = this.hero;
      h.hp -= dmg; this.stats.damage += dmg;
      h.atk = null; setS(h, 'hurt');
      h.vx = (h.x >= fromX ? 1 : -1) * kb; h.vy = 0; h.invul = HC.invulAfterHit; h.flash = 6;
      this.combo = 0; this.comboT = 0; h.comboStep = 0; h.comboTimer = 0;
      this.hitstop = Math.max(this.hitstop, 5); this.shake = Math.max(this.shake, 4);
      this.flashT = 5; this.flashCol = P.red;
      this.spark(h.x, h.y - 20, 10, P.white, 2.6, 14); this.spark(h.x, h.y - 20, 6, P.red, 2.2, 14);
      this.popup(h.x, h.y - 44, String(dmg), P.red, 1);
      Au.play('hurt');
      if (h.hp <= 0) this.killHero();
    }

    killHero() {
      const h = this.hero;
      h.hp = 0; h.atk = null; h.heroic.active = false; setS(h, 'dead'); h.vx = -h.face * 2.5; h.invul = 0;
      this.hitstop = 12; this.shake = 6; this.deadT = 0;
      Au.play('death');
    }

    // ============================================================ ENEMIES ===
    attackers() { return this.enemies.filter(e => (e.state === 'telegraph' || e.state === 'attack') && (e.atk || e.def.attack).kind !== 'arrow' && !e.def.boss).length; }
    shooters() { return this.enemies.filter(e => (e.state === 'telegraph' || e.state === 'attack') && (e.atk || e.def.attack).kind === 'arrow').length; }

    toApproach(e, lo = 15, hi = 40) { setS(e, 'approach'); e.atk = null; e.cd = randi(lo, hi); }
    beginAttack(e, atk) { e.atk = atk; setS(e, 'telegraph'); e.vx = 0; e.hitDone = false; }

    updateEnemy(e) {
      const h = this.hero, d = e.def, a = e.atk || d.attack;
      e.t++;
      if (e.flash > 0) e.flash--;
      if (e.shieldFlash > 0) e.shieldFlash--;
      if (e.barT > 0) e.barT--;
      if (e.cd > 0) e.cd--;
      const dx = h.x - e.x, dy = h.y - e.y, ad = Math.abs(dx);
      if (d.boss) this.bossTick(e);

      switch (e.state) {
        case 'enter':
          e.face = e.x < this.cam + W / 2 ? 1 : -1;
          e.vx = e.face * d.speed * 1.6; e.vy = 0;
          if (e.x > this.cam + 16 && e.x < this.cam + W - 16) setS(e, 'approach');
          break;
        case 'approach': this.enemyApproach(e, dx, dy, ad); break;
        case 'telegraph':
          e.vx *= 0.8; e.vy = 0;
          if (e.t === 1) Au.play(a.kind === 'slam' || a.kind === 'dash' || a.kind === 'wave' ? 'bossWarn' : 'telegraph');
          if (e.t >= a.startup) { setS(e, 'attack'); e.hitDone = false; this.attackStart(e, a); }
          break;
        case 'attack': this.attackTick(e, a, dx, dy); break;
        case 'recover':
          e.vx *= 0.75; e.vy = 0;
          if (e.t >= a.recovery) this.afterRecover(e, a);
          break;
        case 'hurt':
          e.vx *= 0.82; e.vy = 0;
          if (e.t >= d.hurtStun) {
            if (d.evadeChance && Math.random() < d.evadeChance) { setS(e, 'evade'); e.atk = null; e.vx = -e.face * 3.6; this.dust(e.x, e.y, 3, e.face); }
            else this.toApproach(e, 15, 40);
          }
          break;
        case 'evade':
          e.vx *= 0.9; e.vy = 0;
          if (e.t >= 14) this.toApproach(e, 6, 18);
          break;
        case 'stun':
          e.vx *= 0.8; e.vy = 0;
          if (e.t >= e.stunT) { if (d.boss) e.guard = d.guardMax; this.toApproach(e, 30, 60); }
          break;
        case 'phaseShift':
          e.vx = 0; e.vy = 0;
          if (e.t >= 90) this.toApproach(e, 20, 30);
          break;
        case 'knocked': case 'dead':
          e.z += e.vz; e.vz -= 0.2;
          if (e.z <= 0) {
            e.z = 0;
            if (!e.landed && Math.abs(e.vz) > 0.8) { e.vz = -e.vz * 0.35; this.shake = Math.max(this.shake, 1.5); }
            else { e.vz = 0; if (!e.landed) { e.landed = true; e.landT = e.t; this.dust(e.x, e.y, 5, 0); } }
          }
          e.vx *= e.z > 0 ? 0.985 : 0.86; e.vy = 0;
          if (e.state === 'knocked' && e.landed && e.t - e.landT > 26) setS(e, 'getup');
          break;
        case 'getup':
          e.vx *= 0.8;
          if (e.t >= 18) this.toApproach(e, 30, 60);
          break;
      }
      e.x += e.vx + e.push; e.y += e.vy; e.push *= 0.8;
      e.y = clamp(e.y, LT, LB);
      if (e.state !== 'enter') e.x = clamp(e.x, this.cam + 6, this.cam + W - 6);
    }

    // What happens on the first active frame of an attack.
    attackStart(e, a) {
      const h = this.hero;
      switch (a.kind) {
        case 'arrow':
          this.projectiles.push({ x: e.x + e.face * 10, y: e.y, vx: e.face * a.speed, kind: 'arrow', owner: 'enemy', dmg: a.dmg, kb: a.kb, t: 0 });
          Au.play('arrow'); break;
        case 'wave':
          this.projectiles.push({ x: e.x + e.face * 12, y: e.y, vx: e.face * a.speed, kind: 'wave', owner: 'enemy', dmg: a.dmg, kb: a.kb, t: 0 });
          Au.play('wave'); break;
        case 'slam': {
          const cx = e.x + e.face * 18;
          this.fx.push({ kind: 'ring', x: cx, y: e.y - 3, r0: 3, r1: a.radius + 4, t: 0, life: 14, col: P.sandLight, col2: P.white, sy: 0.4 });
          this.shake = Math.max(this.shake, 5); this.dust(cx, e.y, 8, 0); Au.play('slam');
          if (h.state !== 'dead' && Math.abs(h.x - cx) <= a.radius && Math.abs(h.y - e.y) <= TOL + 4) this.hurtHeroFrom(e, a);
          e.hitDone = true; break; }
        case 'summon': this.summonAdds(e, a); break;
        case 'dash': Au.play('wave'); break;
      }
    }

    attackTick(e, a, dx, dy) {
      const h = this.hero;
      e.vy = 0;
      if (a.kind === 'melee') {
        e.vx = e.t <= a.active ? e.face * a.lunge : e.vx * 0.7;
        if (!e.hitDone) {
          const fwd = (h.x - e.x) * e.face;
          if (fwd > -4 && fwd - h.halfW <= a.reach && Math.abs(dy) <= TOL) { if (this.hurtHeroFrom(e, a)) e.hitDone = true; }
        }
      } else if (a.kind === 'dash') {
        e.vx = e.t <= a.active ? e.face * a.speed : e.vx * 0.7;
        if (this.frame % 2 === 0) this.spark(e.x, e.y - 18, 2, e.def.palette.glow, 1.6, 10);
        if (!e.hitDone && e.t <= a.active && (h.x - e.x) * e.face > -6 && Math.abs(h.x - e.x) - h.halfW <= a.reach && Math.abs(dy) <= TOL) { if (this.hurtHeroFrom(e, a)) e.hitDone = true; }
      } else e.vx *= 0.7;
      if (e.t >= a.active) setS(e, 'recover');
    }

    afterRecover(e, a) {
      const d = e.def;
      if (e.comboLeft > 0) { e.comboLeft--; this.beginAttack(e, { ...d.attack, startup: d.attack.comboStartup || 10 }); return; }
      if (e.comboQueue.length) { this.beginAttack(e, e.comboQueue.shift()); return; }
      const cdr = a.cooldown || d.attack.cooldown, k = e.phase === 2 ? 0.6 : 1;
      this.toApproach(e, Math.round(cdr[0] * k), Math.round(cdr[1] * k));
    }

    enemyApproach(e, dx, dy, ad) {
      const d = e.def, a = d.attack, h = this.hero;
      e.face = dx >= 0 ? 1 : -1;
      if (d.ai === 'ranged') return this.rangedApproach(e, dx, dy, ad);
      if (d.ai === 'boss') return this.bossApproach(e, dx, dy, ad);
      const standOff = a.range * (d.spacing || 0.8);
      if (h.state !== 'dead' && ad <= a.range + h.halfW && Math.abs(dy) <= TOL - 3 && e.cd <= 0 && this.attackers() < CB.maxAttackers) {
        e.comboLeft = (a.combo || 1) - 1; this.beginAttack(e, a); return;
      }
      e.vx = ad > standOff ? e.face * d.speed : 0;
      if (e.cd > 0 && ad < 40) e.vx = -e.face * d.speed * 0.6;
      if (this.attackers() >= CB.maxAttackers && ad < 56) e.vx = -e.face * d.speed * 0.5;
      e.vy = Math.abs(dy) > 3 ? sgn(dy) * d.laneSpeed : 0;
    }

    // Bowmen hold range, line up with the hero's lane, and loose telegraphed arrows.
    rangedApproach(e, dx, dy, ad) {
      const d = e.def, a = d.attack, h = this.hero, [kmin, kmax] = d.keep;
      e.vy = Math.abs(dy) > 3 ? sgn(dy) * d.laneSpeed : 0;
      if (ad < kmin) e.vx = -e.face * d.speed * 1.1; else if (ad > kmax) e.vx = e.face * d.speed; else e.vx = 0;
      if (h.state !== 'dead' && e.cd <= 0 && ad <= a.range && ad >= 28 && Math.abs(dy) <= 6 && this.shooters() < 2) this.beginAttack(e, a);
    }

    // ---- The Vizier of Ash ---------------------------------------------------
    bossTick(e) {
      if (e.summonT > 0) e.summonT--;
      // phase 1 keeps a guard up while walking / winding up; attacking and recovering open him up
      e.shield = e.phase === 1 && e.guard > 0 && (e.state === 'approach' || e.state === 'telegraph' || e.state === 'enter');
    }

    bossApproach(e, dx, dy, ad) {
      const d = e.def, h = this.hero;
      e.vy = Math.abs(dy) > 3 ? sgn(dy) * d.laneSpeed : 0;
      if (h.state === 'dead') { e.vx = 0; return; }
      const adds = this.enemies.filter(x => !x.def.boss && x.state !== 'dead').length;
      const close = ad <= d.attack.range + h.halfW + 6 && Math.abs(dy) <= TOL - 3;
      const startCombo = () => { e.comboQueue = d.combo.slice(1); this.beginAttack(e, d.combo[0]); };
      if (e.cd <= 0) {
        if (e.phase === 2) {
          const r = Math.random();
          if (e.summonT <= 0 && adds < 2) { e.summonT = d.summonEvery; this.beginAttack(e, d.summon); return; }
          if (close && r < 0.45) { startCombo(); return; }
          if (ad > 60 && Math.abs(dy) <= TOL - 2 && r < 0.7) { this.beginAttack(e, d.dash); return; }
          if (ad > 50 && r < 0.95) { this.beginAttack(e, d.wave); return; }
          if (close) { startCombo(); return; }
        } else if (close) { startCombo(); return; }
      }
      e.vx = ad > 26 ? e.face * d.speed : 0;
      if (e.cd > 0 && ad < 30) e.vx = -e.face * d.speed * 0.5;
    }

    summonAdds(e, a) {
      const adds = this.enemies.filter(x => !x.def.boss && x.state !== 'dead').length;
      const n = Math.max(1, Math.min(2, 3 - adds));
      for (let i = 0; i < n; i++) this.spawnEnemy(a.types[randi(0, a.types.length - 1)], i % 2 ? 'left' : 'right', randi(130, 156), this.cam);
      this.fx.push({ kind: 'ring', x: e.x, y: e.y - 18, r0: 3, r1: 60, t: 0, life: 18, col: e.def.palette.glow, col2: P.white });
      this.spark(e.x, e.y - 22, 18, e.def.palette.glow, 2.8, 20);
      this.popup(e.x, e.y - 58, 'THE ASH RISES', e.def.palette.glow, 1);
      Au.play('roar');
    }

    separate() {
      const list = this.enemies.filter(e => e.state === 'approach' || e.state === 'enter' || e.state === 'recover');
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y;
        if (Math.abs(dx) < 11 && Math.abs(dy) < 5) { const s = dx === 0 ? 1 : sgn(dx); a.push -= 0.35 * s; b.push += 0.35 * s; }
      }
    }

    // ============================================================ WAVES =====
    updateWaves() {
      if (this.clearT > 0) return;
      if (!this.activeWave) {
        const w = this.waves[this.waveIdx];
        if (w && this.camGoal >= w.at) {
          this.activeWave = w; w.timer = 0;
          if (w.hint) this.hint = { text: w.hint, t: 260 };
        }
      }
      const w = this.activeWave;
      if (!w) return;
      w.timer++;
      for (const s of w.spawns) if (!s.done && w.timer >= s.delay) { s.done = true; this.spawnEnemy(s.type, s.side, s.y, w.at); }
      if (w.spawns.every(s => s.done) && !this.enemies.some(e => e.state !== 'dead')) {
        this.activeWave = null; this.waveIdx++;
        if (this.waveIdx >= this.waves.length) { this.clearT = 100; this.hero.invul = 9999; }
        else this.hint = { text: 'GO >', t: 120 };
      }
    }

    updateCamera() {
      const h = this.hero, len = this.stage.length;
      const raw = clamp(h.x - 140, 0, len - W);
      this.camGoal = Math.max(raw, this.cam);
      let target = this.camGoal;
      const nw = this.activeWave || this.waves[this.waveIdx];
      if (nw) target = Math.min(target, nw.at);
      this.cam += (target - this.cam) * 0.15;
      if (Math.abs(target - this.cam) < 0.05) this.cam = target;
    }

    grantUnlock() {
      const id = this.stage.unlock;
      this.newUnlock = null;
      if (id && !this.save.unlocked.includes(id)) { this.save.unlocked.push(id); this.newUnlock = id; setTimeout(() => Au.play('unlock'), 900); }
      if (!this.save.cleared.includes(this.stage.id)) this.save.cleared.push(this.stage.id);
      const order = ['BRONZE', 'SILVER', 'GOLD'], prev = this.save.medals[this.stage.id];
      if (!prev || order.indexOf(this.rank.medal) > order.indexOf(prev)) this.save.medals[this.stage.id] = this.rank.medal;
      this.writeSave();
    }

    computeRank() {
      const r = this.stage.rank, s = this.stats, t = s.time / 60;
      const pts = (v, [g, sl], lowerBetter) => lowerBetter ? (v <= g ? 2 : v <= sl ? 1 : 0) : (v >= g ? 2 : v >= sl ? 1 : 0);
      const total = pts(t, r.time, true) + pts(s.maxCombo, r.combo, false) + pts(s.damage, r.damage, true);
      return { total, medal: total >= 5 ? 'GOLD' : total >= 3 ? 'SILVER' : 'BRONZE', time: t };
    }

    // ============================================================ FX ========
    spark(x, y, n, col, sp = 2.5, life = 14) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2), s = rand(0.4, 1) * sp;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.3, g: 0.12, life: randi(life * 0.6, life), max: life, c: col, s: Math.random() < 0.3 ? 2 : 1 });
      }
    }
    dust(x, y, n, dir) {
      for (let i = 0; i < n; i++) this.particles.push({ x: x + rand(-2, 2), y: y - 1, vx: dir * rand(0.1, 0.8) + rand(-0.3, 0.3), vy: rand(-0.5, -0.1), g: -0.01, life: randi(14, 24), max: 24, c: i % 2 ? '#ead6a4' : '#c9a96c', s: 2 });
    }
    popup(x, y, text, color, scale) {
      let off = 0;
      for (const q of this.popups) if (q.t < 24 && Math.abs(q.x - x) < 30 && Math.abs(q.y - (y - off)) < 7) off += 7;
      this.popups.push({ x, y: y - off, text, color, scale, t: 0, life: 44 });
    }
    fadeParticles() { this.updateFx(); }
    updateFx() {
      for (const p of this.particles) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.97; p.life--; }
      this.particles = this.particles.filter(p => p.life > 0);
      for (const p of this.popups) { p.t++; p.y -= 0.35; }
      this.popups = this.popups.filter(p => p.t < p.life);
      for (const f of this.fx) f.t++;
      this.fx = this.fx.filter(f => f.t < f.life);
    }

    // ============================================================ RENDER ====
    render() {
      const ctx = this.ctx;
      ctx.imageSmoothingEnabled = false;
      if (this.scene === 'title') { this.drawTitle(ctx); return; }
      if (this.scene === 'select') { this.drawSelect(ctx); return; }
      ctx.save();
      const sh = this.shake;
      ctx.translate(sh ? Math.round(rand(-sh, sh)) : 0, sh ? Math.round(rand(-sh, sh)) : 0);
      Bg.draw(ctx, this.cam, this.clock, this.stage.theme);
      this.drawPlates(ctx);
      this.drawEntities(ctx);
      this.drawFxLayer(ctx);
      ctx.restore();
      if (this.flashT > 0) { ctx.globalAlpha = 0.12 + this.flashT * 0.03; R(ctx, this.flashCol, 0, 0, W, H); ctx.globalAlpha = 1; }
      this.drawHud(ctx);
      if (this.scene === 'play' && this.introT > 0) this.drawIntro(ctx);
      if (this.paused) this.drawPause(ctx);
      if (this.scene === 'clear') this.drawClear(ctx);
      if (this.scene === 'over') this.drawOver(ctx);
      if (this.debug) this.drawDebug(ctx);
    }

    drawPlates(ctx) {
      const cam = Math.round(this.cam);
      for (const p of this.plates) {
        const sx = Math.round(p.x - cam), S = p.tm;
        if (sx > W || sx + p.w < 0) continue;
        const y0 = p.y0, hgt = p.y1 - p.y0, k = p.kind;
        R(ctx, k === 'blades' ? P.gold : k === 'embers' ? '#7a2a24' : P.sandShadow, sx - 1, y0 - 1, p.w + 2, hgt + 2);
        R(ctx, k === 'blades' ? '#2b1d1d' : k === 'embers' ? '#241616' : '#5b4833', sx, y0, p.w, hgt);
        const warnGlow = p.state === 'warn' && ((this.clock >> 2) % 2 === 0);
        let sp = 0;
        if (p.state === 'warn') sp = 1;
        else if (p.state === 'up') sp = Math.min(k === 'embers' ? 10 : 7, (p.ph - S.safe - S.warn) * 2 + 3);
        const rot = (this.clock >> 1) % 2;
        for (let cx = sx + 4; cx < sx + p.w - 2; cx += 8) {
          if (cx < -8 || cx > W + 8) continue;
          for (let cy = y0 + 7; cy < p.y1 - 1; cy += 11) {
            R(ctx, P.ink, cx - 1, cy - 1, 5, 3);                           // pit / slot / vent
            if (p.state === 'warn') { R(ctx, warnGlow ? P.fireLight : P.fire, cx, cy - 1, 3, 2); R(ctx, P.steelLight, cx + 1, cy - 2, 1, 1); }
            if (p.state === 'up') {
              if (k === 'blades') {
                const mx = cx + 1, my = cy - 3;
                if (rot) { R(ctx, P.steelLight, mx - 3, my, 7, 1); R(ctx, P.steelLight, mx, my - 3, 1, 7); }
                else for (let i = -2; i <= 2; i++) { R(ctx, P.steelLight, mx + i, my + i, 1, 1); R(ctx, P.steelLight, mx + i, my - i, 1, 1); }
                R(ctx, P.steel, mx - 1, my - 1, 3, 3); R(ctx, P.white, mx, my, 1, 1);
              } else if (k === 'embers') {
                const fl = (this.clock >> 2) % 2;
                R(ctx, P.fire, cx, cy - sp + 1 - fl, 3, sp + fl); R(ctx, P.fireLight, cx + 1, cy - sp + 3 - fl, 1, Math.max(1, sp - 3)); R(ctx, '#fff3c0', cx + 1, cy - 1, 1, 1);
              } else {
                R(ctx, P.steel, cx, cy - sp + 1, 3, sp); R(ctx, P.steelLight, cx, cy - sp + 1, 1, sp);
                R(ctx, '#ffffff', cx + 1, cy - sp, 1, 2);
              }
            }
          }
        }
        if (p.state === 'warn') { ctx.globalAlpha = 0.18; R(ctx, P.fire, sx, y0, p.w, hgt); ctx.globalAlpha = 1; }
        if (p.state === 'up') { ctx.globalAlpha = 0.12; R(ctx, P.red, sx, y0, p.w, hgt); ctx.globalAlpha = 1; }
      }
      for (const t of this.arrowTraps) {                                                         // volley telegraph
        if (t.warn <= 0) continue;
        const flick = (t.warn >> 2) % 2 === 0, x = t.side === 'right' ? W - 10 : 4;
        ctx.globalAlpha = 0.25 + 0.2 * flick;
        for (let xx = 0; xx < W; xx += 6) R(ctx, P.red, xx, t.y - 22, 3, 1);
        ctx.globalAlpha = 1;
        Font.draw(ctx, t.side === 'right' ? '<' : '>', x, t.y - 26, { color: flick ? P.red : P.fireLight, scale: 2 });
      }
    }

    ellipse(ctx, cx, cy, rx, ry, col, alpha) {
      ctx.globalAlpha = alpha; ctx.fillStyle = col;
      for (let dy = -ry; dy <= ry; dy++) { const hw = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry)))); ctx.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 + 1, 1); }
      ctx.globalAlpha = 1;
    }

    // Ground / lane indicators that show where a big attack will land.
    drawTelegraphs(ctx, cam) {
      for (const e of this.enemies) {
        if (e.state !== 'telegraph') continue;
        const a = e.atk || e.def.attack, k = clamp(e.t / a.startup, 0, 1), flick = (e.t >> 2) % 2 === 0;
        if (a.kind === 'slam') {
          const cx = e.x + e.face * 18 - cam, ry = Math.round(a.radius * 0.38);
          this.ellipse(ctx, cx, e.y - 2, a.radius, ry, P.red, 0.12);
          this.ellipse(ctx, cx, e.y - 2, Math.round(a.radius * k), Math.max(1, Math.round(ry * k)), P.red, 0.28 + 0.2 * flick);
          this.pixelArc(ctx, cx, e.y - 2, a.radius, 0, 360, 1, flick ? P.fireLight : P.red, 1, 0.38);
        } else if (a.kind === 'dash') {
          const len = a.speed * a.active, x0 = e.face > 0 ? e.x - cam : e.x - cam - len;
          ctx.globalAlpha = 0.14 + 0.2 * k; R(ctx, P.red, x0, e.y - 7, len, 9); ctx.globalAlpha = 1;
          R(ctx, flick ? P.fireLight : P.red, x0, e.y - 8, len, 1); R(ctx, flick ? P.fireLight : P.red, x0, e.y + 1, len, 1);
        } else if (a.kind === 'wave' && k > 0.3) {
          ctx.globalAlpha = 0.4; for (let i = 0; i < 150; i += 6) R(ctx, e.def.palette.glow, e.x - cam + e.face * (14 + i), e.y - 22, 3, 1); ctx.globalAlpha = 1;
        } else if (a.kind === 'arrow' && k > 0.45) {
          ctx.globalAlpha = 0.45 * (k - 0.3); for (let i = 0; i < 130; i += 6) R(ctx, P.red, e.x - cam + e.face * (14 + i), e.y - 22, 3, 1); ctx.globalAlpha = 1;
        }
      }
    }

    drawEntities(ctx) {
      const cam = Math.round(this.cam), h = this.hero;
      const list = [h, ...this.enemies].sort((a, b) => a.y - b.y);
      for (const o of list) Spr.shadow(ctx, o.x - cam, o.y, o === h ? 8 : Math.max(5, Math.round(o.halfW) + 1 - Math.round((o.z || 0) / 5)));
      this.drawTelegraphs(ctx, cam);
      for (const o of list) {
        if (o === h) {
          Spr.drawHero(ctx, h.x - cam, h.y, h, this.clock, this.weapon);
          if (h.state === 'block' && h.blockT <= HC.parryWindow) {                     // parry-window twinkle
            const px = h.x - cam + h.face * 8;
            R(ctx, P.white, px, h.y - 28, 1, 5); R(ctx, P.white, px - 2, h.y - 26, 5, 1);
          }
          if (h.parryFlash > 0) { ctx.globalAlpha = h.parryFlash / 14; R(ctx, P.white, h.x - cam + h.face * 9 - 1, h.y - 30, 3, 14); ctx.globalAlpha = 1; }
        } else {
          Spr.drawEnemy(ctx, o.x - cam, o.y - o.z, o, this.clock);
          if (o.state === 'telegraph' && o.t < 18) { const f = o.t % 6 < 3; Font.draw(ctx, '!', o.x - cam - 2, o.y - o.def.height - 14, { color: f ? P.red : P.fireLight, scale: 2 }); }
          if (o.barT > 0 && o.state !== 'dead' && !o.def.boss) {
            const bx = Math.round(o.x - cam) - 8, by = Math.round(o.y - o.def.height - 8);
            R(ctx, P.ink, bx - 1, by - 1, 18, 4); R(ctx, P.hpDark, bx, by, 16, 2);
            R(ctx, o.state === 'stun' ? P.fireLight : P.hp, bx, by, Math.max(0, Math.ceil(16 * o.hp / o.maxHp)), 2);
          }
        }
      }
    }

    pixelArc(ctx, cx, cy, r, aA, aB, face, col, th, sy = 1) {
      const steps = Math.max(6, Math.ceil(Math.abs(aB - aA) / 4));
      ctx.fillStyle = col;
      for (let i = 0; i <= steps; i++) {
        const a = (aA + (aB - aA) * (i / steps)) * Math.PI / 180;
        ctx.fillRect(Math.round(cx + face * Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * sy), th, th);
      }
    }

    drawPickups(ctx) {
      const cam = this.cam;
      for (const p of this.pickups) {
        if (p.life - p.t < 150 && (p.t >> 2) % 2) continue;
        const x = Math.round(p.x - cam), bob = Math.round(Math.sin(p.t * 0.12) * 2), y = Math.round(p.y);
        ctx.globalAlpha = 0.35; R(ctx, '#000', x - 4, y - 1, 9, 2); ctx.globalAlpha = 1;
        const by = y - 9 + bob;
        R(ctx, '#3a0d18', x - 4, by, 8, 8); R(ctx, '#c4243c', x - 3, by + 1, 6, 6); R(ctx, '#e8506a', x - 2, by + 1, 2, 2);
        R(ctx, '#6b8f2e', x - 1, by - 2, 3, 2); R(ctx, '#f4c542', x, by - 3, 1, 1);
        if ((p.t >> 4) % 4 === 0) R(ctx, P.white, x + 3, by - 2, 1, 1);
      }
    }

    drawFxLayer(ctx) {
      this.drawPickups(ctx);
      const cam = Math.round(this.cam), h = this.hero;
      // blade trail
      if (h.trail.length > 1) {
        for (let i = 1; i < h.trail.length; i++) {
          const a = h.trail[i - 1], b = h.trail[i], k = i / h.trail.length;
          ctx.globalAlpha = 0.15 + k * 0.7;
          Spr.line(ctx, h.heroic.active ? P.heroic : P.turqLight, a.x - cam, a.y, b.x - cam, b.y, h.heroic.active ? 2 : 1);
        }
        ctx.globalAlpha = 1;
      }
      for (const f of this.fx) {
        const k = f.t / f.life;
        if (f.kind === 'arc') {
          const o = f.owner, cx = o.x - cam, cy = o.y - 22;
          const head = f.a0 + (f.a1 - f.a0) * clamp(k * 2.2, 0, 1);
          const tail = f.a0 + (f.a1 - f.a0) * clamp((k - 0.15) * 1.5, 0, 1);
          ctx.globalAlpha = 1 - k * 0.8;
          const col = f.heroic ? P.heroic : (f.col || P.white);
          this.pixelArc(ctx, cx, cy, f.r, tail, head, f.face, col, f.heavy ? 3 : 2);
          this.pixelArc(ctx, cx, cy, f.r - 3, tail, head, f.face, f.heroic ? P.fireLight : (f.col2 || P.turqLight), 1);
          ctx.globalAlpha = 1;
        } else if (f.kind === 'ring') {
          const r = f.r0 + (f.r1 - f.r0) * Math.sqrt(k);
          ctx.globalAlpha = 1 - k;
          this.pixelArc(ctx, f.x - cam, f.y, r, 0, 360, 1, f.col || P.heroic, 2, f.sy);
          this.pixelArc(ctx, f.x - cam, f.y, r - 3, 0, 360, 1, f.col2 || P.white, 1, f.sy);
          ctx.globalAlpha = 1;
        }
      }
      for (const b of this.blasts) {                                                              // censer death-blast warning
        if (b.t >= b.delay) continue;
        const k = b.t / b.delay, flick = (b.t >> 2) % 2 === 0;
        this.ellipse(ctx, b.x - cam, b.y - 2, b.radius, Math.round(b.radius * 0.45), P.fire, 0.1 + 0.12 * k);
        this.pixelArc(ctx, b.x - cam, b.y - 2, b.radius, 0, 360, 1, flick ? P.fireLight : P.red, 1, 0.45);
        this.pixelArc(ctx, b.x - cam, b.y - 2, Math.max(2, b.radius * k), 0, 360, 1, P.fireLight, 1, 0.45);
      }
      for (const p of this.projectiles) {
        const dir = sgn(p.vx), px = Math.round(p.x - cam), py = Math.round(p.y - 22);
        if (p.kind === 'wave') {
          const glow = '#b05cff';
          ctx.globalAlpha = 0.9;
          for (let i = -11; i <= 11; i++) { const xo = Math.round(5 * (1 - (i / 11) * (i / 11))) * -dir; R(ctx, glow, px + xo, py + i, 2, 1); R(ctx, i % 2 ? '#ffffff' : '#d8b0ff', px + xo + dir, py + i, 1, 1); }
          ctx.globalAlpha = 0.25; R(ctx, glow, px - 8, py - 12, 16, 24); ctx.globalAlpha = 1;
        } else {
          const back = dir > 0 ? px - 9 : px, hd = dir > 0 ? px + 1 : px - 3, mine = p.owner === 'hero';
          if (mine) { ctx.globalAlpha = 0.35; R(ctx, P.heroic, back - 2, py - 3, 14, 7); ctx.globalAlpha = 1; }
          R(ctx, mine ? P.heroic : '#c9a96c', back, py, 10, 1);
          R(ctx, P.steelLight, hd, py - 1, 3, 3); R(ctx, '#ffffff', hd + (dir > 0 ? 1 : 0), py, 1, 1);
          R(ctx, mine ? P.white : P.red, dir > 0 ? back : back + 8, py - 1, 2, 3);
        }
      }
      for (const p of this.particles) {
        const s = p.life < p.max * 0.3 ? 1 : p.s;
        R(ctx, p.c, p.x - cam, p.y, s, s);
      }
      for (const p of this.popups) {
        const a = p.t > p.life - 10 ? (p.life - p.t) / 10 : 1;
        ctx.globalAlpha = a;
        Font.draw(ctx, p.text, p.x - cam, p.y, { color: p.color, scale: p.scale, align: 'center' });
        ctx.globalAlpha = 1;
      }
    }

    // ---- HUD ---------------------------------------------------------------
    drawHud(ctx) {
      const h = this.hero;
      // HP
      Font.draw(ctx, 'HP', 6, 6, { color: P.sandLight });
      R(ctx, P.ink, 17, 4, 88, 9); R(ctx, P.hpDark, 18, 5, 86, 7);
      R(ctx, P.white, 18, 5, Math.round(86 * h.hpGhost / HC.maxHp), 7);
      R(ctx, h.hp / HC.maxHp > 0.3 ? P.hp : P.red, 18, 5, Math.round(86 * h.hp / HC.maxHp), 7);
      R(ctx, 'rgba(255,255,255,0.25)', 18, 5, Math.round(86 * h.hp / HC.maxHp), 2);
      // Heroic
      const full = h.meter >= C.heroic.max, act = h.heroic.active;
      Font.draw(ctx, 'HE', 6, 17, { color: P.heroic });
      R(ctx, P.ink, 17, 15, 88, 8); R(ctx, '#1d2b3a', 18, 16, 86, 6);
      const mw = Math.round(86 * h.meter / C.heroic.max);
      R(ctx, act ? P.heroic : (full && (this.clock >> 3) % 2 ? P.white : P.heroicBlue), 18, 16, mw, 6);
      R(ctx, 'rgba(255,255,255,0.3)', 18, 16, mw, 2);
      if (full && !act) Font.draw(ctx, 'E: HEROIC!', 110, 17, { color: (this.clock >> 3) % 2 ? P.heroic : P.white });
      else if (act) Font.draw(ctx, 'HEROIC MODE', 110, 17, { color: P.heroic });
      ctx.globalAlpha = 0.6; R(ctx, P.ink, 4, 25, Font.width(this.weapon.name) + 4, 8); ctx.globalAlpha = 1;
      Font.draw(ctx, this.weapon.name, 6, 27, { color: this.swapT > 0 && (this.swapT >> 1) % 2 ? P.white : P.steelLight });
      this.drawWeaponBar(ctx);
      // score + combo
      Font.draw(ctx, 'SCORE ' + pad(this.stats.score, 6), W - 6, 6, { color: P.white, align: 'right' });
      if (this.combo >= 2) {
        const pulse = this.combo > 0 && this.comboT > CB.comboTimeout - 6 ? 3 : 2;
        Font.draw(ctx, this.combo + ' HITS', W - 6, 15, { color: this.combo >= 8 ? P.heroic : P.white, scale: pulse, align: 'right' });
        R(ctx, P.ink, W - 46, 31, 40, 3); R(ctx, P.fireLight, W - 45, 32, Math.round(38 * this.comboT / CB.comboTimeout), 1);
      }
      // hint
      if (this.hint.t > 0 && this.scene === 'play' && this.introT <= 0) {
        const tw = Font.width(this.hint.text) + 8, a = clamp(this.hint.t / 20, 0, 1);
        ctx.globalAlpha = 0.8 * a; R(ctx, P.ink, Math.round(W / 2 - tw / 2), 64, tw, 11); ctx.globalAlpha = a;
        Font.draw(ctx, this.hint.text, W / 2, 67, { color: P.sandLight, align: 'center', shadow: null });
        ctx.globalAlpha = 1;
      }
      // boss bar
      const boss = this.scene === 'play' || this.scene === 'clear' ? this.enemies.find(e => e.def.boss && e.state !== 'dead') : null;
      if (boss) {
        const bd = boss.def, bx = 96, bw = 176;
        Font.draw(ctx, bd.name + (boss.phase === 2 ? '  - PHASE 2' : ''), bx + bw / 2, 36, { color: boss.phase === 2 ? '#ff7a7a' : P.white, align: 'center' });
        R(ctx, P.ink, bx - 1, 43, bw + 2, 7); R(ctx, P.hpDark, bx, 44, bw, 5); R(ctx, boss.phase === 2 ? '#ff5a5a' : P.hp, bx, 44, Math.ceil(bw * boss.hp / boss.maxHp), 5);
        R(ctx, P.white, bx + bw / 2, 43, 1, 7);
        if (boss.phase === 1) { R(ctx, P.ink, bx - 1, 51, bw + 2, 4); R(ctx, '#2a1f3a', bx, 52, bw, 2); R(ctx, bd.palette.glow, bx, 52, Math.round(bw * boss.guard / bd.guardMax), 2); }
        if (boss.state === 'stun') Font.draw(ctx, 'STAGGERED - ATTACK!', bx + bw / 2, 56, { color: (this.clock >> 3) % 2 ? P.heroic : P.white, align: 'center' });
      }
      if (this.bossIntro && this.introT <= 0 && this.scene === 'play') {
        const t = this.bossIntro.t, a = t > 150 ? (170 - t) / 20 : t < 30 ? t / 30 : 1;
        ctx.globalAlpha = 0.6 * a; R(ctx, P.ink, 0, 78, W, 30); ctx.globalAlpha = a;
        R(ctx, '#b05cff', 0, 78, W, 1); R(ctx, '#b05cff', 0, 107, W, 1);
        Font.draw(ctx, 'BOSS', W / 2, 82, { color: '#ff7a7a', align: 'center' });
        Font.draw(ctx, this.bossIntro.name, W / 2, 92, { color: P.white, scale: 2, align: 'center' });
        ctx.globalAlpha = 1;
      }
      // GO arrow
      if (this.scene === 'play' && !this.activeWave && this.waveIdx < this.waves.length && this.clearT === 0 && (this.clock >> 4) % 2 === 0 && this.introT <= 0)
        Font.draw(ctx, 'GO >', W - 10, 70, { color: P.heroic, scale: 2, align: 'right' });
      // legend strip
      ctx.globalAlpha = 0.85; R(ctx, P.ink, 0, 171, W, 9); ctx.globalAlpha = 1;
      Font.draw(ctx, 'WASD MOVE  J LIGHT  K HEAVY  L BLOCK  SPACE ROLL  E HEROIC  1-4/Q WEAPON', W / 2, 174, { color: '#d8c8a0', align: 'center', shadow: null });
      Font.draw(ctx, Au.isMuted() ? 'MUTE' : 'M', W - 3, 174, { color: Au.isMuted() ? P.red : '#8a7a5a', align: 'right', shadow: null });
    }

    drawWeaponBar(ctx) {
      const ids = C.weaponOrder;
      for (let i = 0; i < ids.length; i++) {
        const w = C.weapons[ids[i]], open = this.isUnlocked(ids[i]), on = this.weapon.id === ids[i];
        const x = 6 + i * 20, y = 34;
        R(ctx, on ? P.gold : P.ink, x - 1, y - 1, 20, 15);
        R(ctx, on ? '#4a3a1a' : open ? '#243038' : '#17131a', x, y, 18, 13);
        if (on && this.swapT > 0) { ctx.globalAlpha = this.swapT / 14; R(ctx, P.white, x, y, 18, 13); ctx.globalAlpha = 1; }
        Font.draw(ctx, String(i + 1), x + 2, y + 2, { color: on ? P.heroic : open ? P.sandLight : '#5a5058', shadow: null });
        if (open) Spr.weaponIcon(ctx, x + 12, y + 7, w, on);
        else { R(ctx, '#6a6068', x + 9, y + 6, 6, 5); R(ctx, '#6a6068', x + 10, y + 3, 1, 3); R(ctx, '#6a6068', x + 13, y + 3, 1, 3); R(ctx, '#6a6068', x + 10, y + 3, 4, 1); R(ctx, P.ink, x + 11, y + 8, 2, 2); }
      }
    }

    drawIntro(ctx) {
      const t = this.introT, a = t > 150 ? (170 - t) / 20 : t < 30 ? t / 30 : 1;
      ctx.globalAlpha = 0.55 * a; R(ctx, P.ink, 0, 62, W, 46); ctx.globalAlpha = a;
      R(ctx, P.gold, 0, 62, W, 1); R(ctx, P.gold, 0, 107, W, 1);
      Font.draw(ctx, this.stage.boss ? 'FINAL STAGE' : 'STAGE ' + this.stage.id, W / 2, 68, { color: this.stage.boss ? '#ff7a7a' : P.heroic, scale: 3, align: 'center' });
      Font.draw(ctx, this.stage.name, W / 2, 88, { color: P.white, scale: 2, align: 'center' });
      Font.draw(ctx, this.stage.sub, W / 2, 100, { color: P.turqLight, align: 'center' });
      ctx.globalAlpha = 1;
    }

    drawPause(ctx) {
      ctx.globalAlpha = 0.7; R(ctx, P.ink, 0, 0, W, H); ctx.globalAlpha = 1;
      Font.draw(ctx, 'PAUSED', W / 2, 62, { color: P.heroic, scale: 4, align: 'center' });
      Font.draw(ctx, 'P / ESC: RESUME   ENTER: STAGE SELECT   M: MUTE', W / 2, 98, { color: P.white, align: 'center' });
      Font.draw(ctx, 'TIP: L JUST BEFORE A HIT OR ARROW = PARRY / REFLECT', W / 2, 112, { color: P.turqLight, align: 'center' });
      Font.draw(ctx, 'TIP: K BREAKS GUARDS - SO DOES A PARRY COUNTER', W / 2, 122, { color: P.turqLight, align: 'center' });
    }

    drawMedal(ctx, x, y, medal) {
      const col = medal === 'GOLD' ? P.gold : medal === 'SILVER' ? '#c9d2d8' : '#b9794a';
      for (let dy = -9; dy <= 9; dy++) { const hw = Math.floor(Math.sqrt(81 - dy * dy)); R(ctx, P.ink, x - hw - 1, y + dy, hw * 2 + 3, 1); }
      for (let dy = -8; dy <= 8; dy++) { const hw = Math.floor(Math.sqrt(64 - dy * dy)); R(ctx, col, x - hw, y + dy, hw * 2 + 1, 1); }
      for (let dy = -5; dy <= 5; dy++) { const hw = Math.floor(Math.sqrt(25 - dy * dy)); R(ctx, 'rgba(255,255,255,0.35)', x - hw, y + dy, hw * 2 + 1, 1); }
      Font.draw(ctx, medal[0], x - 1, y - 2, { color: P.ink, shadow: null, scale: 1 });
    }

    drawPanel(ctx, y0, y1) {
      ctx.globalAlpha = 0.8; R(ctx, P.ink, 0, 0, W, H); ctx.globalAlpha = 1;
      R(ctx, P.turqDark, 50, y0, 220, y1 - y0); R(ctx, P.ink, 52, y0 + 2, 216, y1 - y0 - 4);
      R(ctx, P.gold, 50, y0, 220, 1); R(ctx, P.gold, 50, y1 - 1, 220, 1);
    }

    drawClear(ctx) {
      this.drawPanel(ctx, 6, 174);
      const s = this.stats, r = this.rank, t = r.time, B = CLEAR_BTN, st = this.stage;
      Font.draw(ctx, st.boss ? 'VICTORY!' : 'MISSION COMPLETE', W / 2, 13, { color: P.heroic, scale: 2, align: 'center' });
      Font.draw(ctx, 'STAGE ' + st.id + ' - ' + st.name, W / 2, 30, { color: P.turqLight, align: 'center' });
      R(ctx, P.turqDark, 58, 41, 100, 75); R(ctx, '#121015', 59, 42, 98, 73);
      const row = (label, val, y) => { Font.draw(ctx, label, 63, y, { color: P.sandLight }); Font.draw(ctx, val, 152, y, { color: P.white, align: 'right' }); };
      row('TIME', Math.floor(t / 60) + ':' + pad(Math.floor(t % 60), 2), 46);
      row('MAX COMBO', String(s.maxCombo), 56);
      row('DAMAGE', String(s.damage), 66);
      row('SCORE', String(s.score), 76);
      this.drawMedal(ctx, 78, 98, r.medal);
      Font.draw(ctx, r.medal, 96, 96, { color: P.white });
      const w = C.weapons[st.unlock], fresh = !!this.newUnlock, nextSt = st.unlockStage ? C.stages.find(x => x.id === st.unlockStage) : null;
      R(ctx, fresh || nextSt || st.boss ? P.gold : P.turqDark, 164, 41, 100, 75); R(ctx, '#121015', 165, 42, 98, 73);
      let tip, tip2 = 'KEYS 1-4 OR Q SWITCH WEAPONS - SWAP RIGHT AFTER A K HIT FOR A SWITCH-STRIKE';
      if (w) {
        Font.draw(ctx, fresh ? 'WEAPON UNLOCKED!' : 'WEAPON OWNED', 214, 45, { color: fresh && (this.clock >> 3) % 2 ? P.white : P.heroic, align: 'center' });
        Spr.weaponIcon(ctx, 178, 66, w, true, 2);
        Font.draw(ctx, w.name, 192, 59, { color: P.white });
        const stat = (label, n, y) => { Font.draw(ctx, label, 170, y, { color: P.sandLight, shadow: null }); for (let i = 0; i < 5; i++) R(ctx, i < n ? P.heroic : '#3a3238', 212 + i * 9, y, 7, 4); };
        stat('DAMAGE', w.card.dmg, 77); stat('REACH', w.card.reach, 87); stat('SPEED', w.card.speed, 97); stat('BREAK', w.card.brk, 107);
        tip = 'TIP: ' + w.tip;
      } else if (nextSt) {
        Font.draw(ctx, 'STAGE UNLOCKED!', 214, 45, { color: (this.clock >> 3) % 2 ? P.white : P.heroic, align: 'center' });
        Font.draw(ctx, String(nextSt.id), 214, 62, { color: P.heroic, scale: 4, align: 'center' });
        Font.draw(ctx, nextSt.name, 214, 88, { color: P.white, align: 'center' });
        Font.draw(ctx, nextSt.sub, 214, 98, { color: P.turqLight, align: 'center' });
        Font.draw(ctx, 'BOSS MISSION', 214, 107, { color: '#ff7a7a', align: 'center' });
        tip = 'THE VIZIER OF ASH WAITS BEYOND THE OBSIDIAN GATE.'; tip2 = 'PARRY COUNTERS AND HEAVY HITS STAGGER HIM.';
      } else {
        Font.draw(ctx, 'THE VIZIER FALLS', 214, 45, { color: P.heroic, align: 'center' });
        Font.draw(ctx, 'PERSIA', 214, 62, { color: P.white, scale: 3, align: 'center' });
        Font.draw(ctx, 'ENDURES', 214, 84, { color: P.white, scale: 3, align: 'center' });
        Font.draw(ctx, 'ALL MISSIONS REPLAYABLE', 214, 107, { color: P.turqLight, align: 'center' });
        tip = 'TRY FOR GOLD MEDALS WITH EVERY WEAPON.'; tip2 = 'STAGE SELECT: REPLAY ANY CLEARED MISSION.';
      }
      Font.draw(ctx, tip, W / 2, 122, { color: P.turqLight, align: 'center', shadow: null });
      Font.draw(ctx, tip2, W / 2, 131, { color: '#8a7a5a', align: 'center', shadow: null });
      const more = this.stageIndex + 1 < C.stages.length;
      if (this.endT > 50) {
        const pulse = (this.clock >> 4) % 2 === 0;
        R(ctx, P.gold, B.x - 1, B.y - 1, B.w + 2, B.h + 2); R(ctx, pulse ? P.turqDark : '#0f4b4a', B.x, B.y, B.w, B.h);
        Font.draw(ctx, more ? 'NEXT STAGE >' : 'STAGE SELECT >', B.x + B.w / 2, B.y + 4, { color: P.white, align: 'center' });
        Font.draw(ctx, 'ENTER / CLICK     ESC: STAGE SELECT', W / 2, 162, { color: '#8a7a5a', align: 'center', shadow: null });
      }
    }

    drawOver(ctx) {
      ctx.globalAlpha = Math.min(0.78, this.endT / 40); R(ctx, P.ink, 0, 0, W, H); ctx.globalAlpha = 1;
      if (this.endT < 12) return;
      const st = this.stage, tips = [
        'PRESS L JUST BEFORE A HIT LANDS TO PARRY - THEN COUNTER WITH K.',
        'SPACE ROLLS THROUGH ATTACKS, TRAPS AND SLAMS.',
        'ARMORED FOES SOAK LIGHT HITS - BREAK THEM WITH K OR THE MACE.',
        'PICK UP POMEGRANATES TO RESTORE HEALTH.',
        'FILL THE HEROIC METER, THEN PRESS E FOR A SURGE OF POWER.',
        'SWAP WEAPONS RIGHT AFTER A K HIT FOR A SWITCH-STRIKE.',
      ], tip = tips[(st.id + (this.deaths || 0)) % tips.length];
      Font.draw(ctx, 'DEFEATED', W / 2, 40, { color: P.red, scale: 4, align: 'center' });
      Font.draw(ctx, 'STAGE ' + st.id + ' - ' + st.name, W / 2, 70, { color: P.turqLight, align: 'center' });
      Font.draw(ctx, 'THE SANDS CLAIM ANOTHER WARRIOR', W / 2, 82, { color: P.sandLight, align: 'center', shadow: null });
      R(ctx, P.turqDark, 70, 96, 180, 24); R(ctx, '#121015', 71, 97, 178, 22);
      Font.draw(ctx, 'SCORE ' + this.stats.score, 78, 101, { color: P.white });
      Font.draw(ctx, 'FOES ' + this.stats.kills, 78, 110, { color: P.white, shadow: null });
      Font.draw(ctx, 'BEST COMBO ' + this.stats.maxCombo, 242, 101, { color: P.heroic, align: 'right' });
      Font.draw(ctx, 'DAMAGE ' + this.stats.damage, 242, 110, { color: P.sandLight, align: 'right', shadow: null });
      Font.draw(ctx, 'TIP: ' + tip, W / 2, 128, { color: P.turqLight, align: 'center', shadow: null });
      if (this.endT > 50 && (this.clock >> 4) % 2 === 0) Font.draw(ctx, 'ENTER: RETRY     ESC: STAGE SELECT', W / 2, 148, { color: P.heroic, align: 'center' });
    }

    drawSelect(ctx) {
      const stages = C.stages, sel = stages[this.selIdx];
      Bg.draw(ctx, this.titleCam, this.clock, sel.theme);
      ctx.globalAlpha = 0.62; R(ctx, P.ink, 0, 0, W, H); ctx.globalAlpha = 1;
      Font.draw(ctx, 'SELECT MISSION', W / 2, 9, { color: P.heroic, scale: 2, align: 'center', shadow: P.turqDark });
      R(ctx, P.gold, 70, 24, 180, 1);
      for (let i = 0; i < stages.length; i++) {
        const st = stages[i], open = this.isStageUnlocked(i), on = i === this.selIdx, x = 20, y = 30 + i * 26, w = 280, h = 22;
        R(ctx, on ? P.gold : P.turqDark, x - 1, y - 1, w + 2, h + 2); R(ctx, on ? '#2a2214' : '#121015', x, y, w, h);
        R(ctx, open ? (st.boss ? '#8a4bd8' : P.turq) : '#3a3238', x + 4, y + 4, 14, 14);
        Font.draw(ctx, String(st.id), x + 9, y + 8, { color: open ? P.white : '#6a6068', shadow: null });
        Font.draw(ctx, st.name, x + 24, y + 4, { color: open ? (on ? P.heroic : P.white) : '#6a6068' });
        Font.draw(ctx, st.sub, x + 24, y + 13, { color: open ? P.sandLight : '#4a4248', shadow: null });
        if (open) {
          const rw = st.unlock ? 'REWARD: ' + C.weapons[st.unlock].name : st.unlockStage ? 'OPENS STAGE ' + st.unlockStage : st.boss ? 'FINAL BOSS' : '';
          Font.draw(ctx, rw, x + w - 28, y + 4, { color: st.boss ? '#ff7a7a' : P.heroic, align: 'right', shadow: null });
          const m = this.save.medals[st.id];
          if (m) this.drawMedal(ctx, x + w - 12, y + 11, m);
          else if (this.save.cleared.includes(st.id)) Font.draw(ctx, 'CLEARED', x + w - 28, y + 13, { color: P.turqLight, align: 'right', shadow: null });
          else Font.draw(ctx, 'NEW', x + w - 28, y + 13, { color: (this.clock >> 4) % 2 ? P.white : P.sandLight, align: 'right', shadow: null });
        } else {
          R(ctx, '#6a6068', x + w - 18, y + 10, 8, 6); R(ctx, '#6a6068', x + w - 16, y + 6, 1, 4); R(ctx, '#6a6068', x + w - 11, y + 6, 1, 4); R(ctx, '#6a6068', x + w - 16, y + 6, 6, 1);
          Font.draw(ctx, 'CLEAR STAGE ' + (i) + ' TO OPEN', x + w - 24, y + 9, { color: '#5a5058', align: 'right', shadow: null });
        }
      }
      const msg = this.resetMsg > 0 ? 'PROGRESS RESET' : this.resetArm > 0 ? 'PRESS R AGAIN TO RESET PROGRESS' : 'W/S SELECT  ENTER START  ESC TITLE  R: RESET PROGRESS  U: UNLOCK ALL';
      Font.draw(ctx, msg, W / 2, 168, { color: this.resetArm > 0 ? P.red : '#d8c8a0', align: 'center', shadow: null });
    }

    drawTitle(ctx) {
      Bg.draw(ctx, this.titleCam, this.clock);
      ctx.globalAlpha = 0.55; R(ctx, P.ink, 0, 0, W, H); ctx.globalAlpha = 1;
      const bob = Math.sin(this.clock * 0.03) * 2;
      Font.draw(ctx, 'ART OF WAR', W / 2, 18 + bob, { color: P.heroic, scale: 4, align: 'center', shadow: P.turqDark });
      Font.draw(ctx, 'ANCIENT PERSIA', W / 2, 44, { color: P.turqLight, scale: 2, align: 'center' });
      R(ctx, P.gold, 70, 40, 180, 1);
      // hero showcase (3x)
      const fake = { state: 'idle', face: 1, heroic: { active: false }, capeTrail: 1.5, flash: 0, invul: 0, t: 0, atk: null };
      Spr.shadow(ctx, 54, 150, 14);
      ctx.save(); ctx.scale(3, 3); Spr.drawHero(ctx, 54 / 3, 150 / 3, fake, this.clock, this.weapon); ctx.restore();
      const lines = ['J/Z  LIGHT COMBO (3 HITS)', 'K/X  HEAVY - BREAKS GUARDS', 'L/C  BLOCK - TAP TO PARRY', 'SHIFT/SPACE  ROLL', '1-4 / Q  SWITCH WEAPON', 'E  HEROIC MODE   M  MUTE'];
      lines.forEach((l, i) => Font.draw(ctx, l, 120, 72 + i * 9, { color: i % 2 ? P.sandLight : P.white }));
      if ((this.clock >> 5) % 2 === 0) Font.draw(ctx, 'ENTER: SELECT MISSION', W / 2 + 50, 140, { color: P.heroic, scale: 1, align: 'center' });
      Font.draw(ctx, this.resetMsg > 0 ? 'PROGRESS RESET' : this.resetArm > 0 ? 'PRESS R AGAIN TO RESET SAVE' : 'ARSENAL ' + this.save.unlocked.length + '/' + C.weaponOrder.length + '   R: RESET SAVE', W / 2 + 50, 158, { color: this.resetArm > 0 ? P.red : P.sandLight, align: 'center' });
    }

    drawDebug(ctx) {
      const cam = Math.round(this.cam), h = this.hero;
      ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 1;
      ctx.strokeRect(h.x - cam - h.halfW + 0.5, h.y - 36 + 0.5, h.halfW * 2, 36);
      if (h.atk && h.state === 'attack') { const d = h.atk.def; ctx.strokeStyle = '#ff3366'; ctx.strokeRect(Math.min(h.x, h.x + h.face * d.reach) - cam + 0.5, h.y - 30 + 0.5, d.reach, 30); }
      for (const e of this.enemies) {
        ctx.strokeStyle = '#ffaa00'; ctx.strokeRect(e.x - cam - e.halfW + 0.5, e.y - e.z - e.def.height + 0.5, e.halfW * 2, e.def.height);
        Font.draw(ctx, e.state, e.x - cam, e.y + 3, { color: '#ffaa00', align: 'center' });
      }
      Font.draw(ctx, 'FPS ' + this.fps + ' ' + h.state + ' CAM ' + Math.round(this.cam) + ' HS ' + this.hitstop, 6, 160, { color: '#00ff88' });
    }
  }

  window.addEventListener('load', () => {
    const canvas = document.getElementById('game');
    const g = new Game(canvas);
    PB.game = g; PB.Game = Game;
    g.start();
  });
})();
