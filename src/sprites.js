/* sprites.js -- procedural pixel-art characters (no image assets required).
   All parts are drawn with integer fillRects into a small off-screen buffer, then
   blitted (optionally white-flashed). Local space: feet at (0,0), facing +x. */
PB.Sprites = (() => {
  const C = PB.CONFIG, P = C.palette;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);
  const rad = d => d * Math.PI / 180;

  const BUF = document.createElement('canvas');
  BUF.width = BUF.height = 128;
  const bctx = BUF.getContext('2d');
  const AX = 64, AY = 104;

  const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
  function line(c, col, x0, y0, x1, y1, s = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    c.fillStyle = col;
    for (let n = 0; n < 200; n++) {
      c.fillRect(x0, y0, s, s);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function blit(ctx, sx, sy, face, flash, drawFn) {
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, BUF.width, BUF.height);
    bctx.save();
    bctx.translate(AX, AY);
    if (face < 0) bctx.scale(-1, 1);
    drawFn(bctx);
    bctx.restore();
    if (flash > 0) {
      bctx.globalCompositeOperation = 'source-atop';
      bctx.fillStyle = `rgba(255,255,255,${flash})`;
      bctx.fillRect(0, 0, BUF.width, BUF.height);
      bctx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(BUF, Math.round(sx) - AX, Math.round(sy) - AY);
  }

  function shadow(ctx, sx, sy, hw) {
    ctx.fillStyle = 'rgba(27,20,23,0.34)';
    ctx.fillRect(Math.round(sx - hw + 1), Math.round(sy - 1), hw * 2 - 2, 1);
    ctx.fillRect(Math.round(sx - hw), Math.round(sy), hw * 2, 1);
    ctx.fillRect(Math.round(sx - hw + 1), Math.round(sy + 1), hw * 2 - 2, 1);
  }

  // ---------------------------------------------------------------- HERO ---
  function attackAngle(a, rest) {
    const d = a.def, a0 = d.arc[0], a1 = d.arc[1], t = a.t, s = d.startup, e = s + d.active;
    if (t < s) return lerp(rest, a0, ease(clamp(t / s, 0, 1)));
    if (t < e) return lerp(a0, a1, clamp((t - s) / d.active, 0, 1));
    return lerp(a1, rest, ease(clamp((t - e) / d.recovery, 0, 1)));
  }

  function heroPose(h, clock, weapon) {
    const p = { bob: 0, crouch: 0, lean: 0, step: 0, walk: false, sword: weapon.rest, arm: null,
                twoHand: false, roll: false, dead: false, stance: 0, glow: h.heroic.active };
    const breathe = Math.floor(clock / 28) % 2;
    switch (h.state) {
      case 'idle': p.bob = breathe; p.sword = weapon.rest + (breathe ? 4 : 0); break;
      case 'walk':
        p.walk = true; p.step = clock * 0.24; p.bob = Math.floor(p.step / Math.PI) % 2;
        p.sword = weapon.rest + Math.sin(p.step) * 6; break;
      case 'attack': {
        const a = h.atk, d = a.def;
        p.sword = attackAngle(a, weapon.rest); p.twoHand = !!(d.twoHand || weapon.twoHand);
        p.lean = a.t < d.startup ? -1 : 2; p.stance = a.t >= d.startup ? 1 : 0;
        p.crouch = d.twoHand ? 2 : 0; break; }
      case 'block': p.sword = -82; p.arm = -28; p.crouch = 1; p.lean = -1; break;
      case 'roll': p.roll = true; break;
      case 'hurt': p.lean = -2; p.sword = 75; p.crouch = 1; break;
      case 'heroicStart': p.sword = -100 + Math.sin(clock * 0.5) * 3; p.lean = -1; p.glow = true; break;
      case 'dead': p.dead = true; break;
    }
    return p;
  }

  function armGeometry(p, oy, ox) {
    const sx = 1 + ox, sy = -25 + oy;
    const armA = rad(p.arm !== null ? p.arm : p.sword);
    const hx = Math.round(sx + Math.cos(armA) * 7), hy = Math.round(sy + Math.sin(armA) * 7);
    return { sx, sy, hx, hy, armA };
  }

  /** world-space-ish blade tip (relative to feet, already mirrored by face) */
  function heroTip(h, clock, weapon) {
    const p = heroPose(h, clock, weapon);
    if (p.roll || p.dead) return null;
    const g = armGeometry(p, p.bob + p.crouch, p.lean);
    const th = rad(p.sword) + rad(-14);
    return { x: (g.hx + Math.cos(th) * weapon.length) * h.face, y: g.hy + Math.sin(th) * weapon.length };
  }

  // Each weapon style has its own silhouette. (hx,hy) is the grip; th0 the arm angle.
  function drawBlade(c, g, p, weapon, clock) {
    const L = weapon.length, th0 = rad(p.sword), st = weapon.style;
    const at = (i, th) => ({ x: g.hx + Math.cos(th) * i, y: g.hy + Math.sin(th) * i });
    if (p.glow) {
      c.globalAlpha = 0.35;
      for (let i = 3; i <= L + 3; i += 2) { const q = at(i, th0 + rad(-14) * Math.pow(i / L, 1.5)); R(c, P.heroic, q.x - 2, q.y - 2, 5, 5); }
      c.globalAlpha = 1;
    }
    if (st === 'mace') {                                   // wooden haft + bronze flanged head
      for (let i = 0; i <= L - 3; i++) { const q = at(i, th0); R(c, i < 3 ? P.belt : '#7a5a35', q.x, q.y, 2, 2); }
      const h = at(L, th0);
      R(c, '#7a4f1d', h.x - 3, h.y - 3, 7, 7); R(c, '#c58a3a', h.x - 3, h.y - 3, 6, 6); R(c, '#f0c060', h.x - 2, h.y - 2, 2, 2);
      R(c, '#7a4f1d', h.x - 1, h.y - 5, 3, 1); R(c, '#7a4f1d', h.x - 1, h.y + 4, 3, 1); R(c, '#7a4f1d', h.x + 4, h.y - 1, 1, 3); R(c, '#7a4f1d', h.x - 4, h.y - 1, 1, 3);
      return;
    }
    if (st === 'halberd') {                                // long shaft, crescent axe blade, spear tip
      for (let i = 0; i <= L - 8; i++) { const q = at(i - 5, th0); R(c, i < 2 ? P.belt : '#6b4a2b', q.x, q.y, 2, 2); }
      const nx = -Math.sin(th0), ny = Math.cos(th0);
      for (let i = L - 9; i <= L - 1; i++) {
        const q = at(i, th0), wd = i < L - 5 ? 5 : Math.max(1, L - i - 1) + 1, k = Math.abs(i - (L - 6));
        const bw = Math.max(2, 5 - k);
        for (let j = 1; j <= bw; j++) R(c, j === bw ? P.steelLight : P.steel, q.x + nx * j, q.y + ny * j, 2, 2);
        R(c, P.steelLight, q.x, q.y, 2, 2);
      }
      const tip = at(L + 3, th0); R(c, '#ffffff', tip.x, tip.y, 2, 2); R(c, P.steelLight, at(L, th0).x, at(L, th0).y, 2, 2);
      R(c, P.gold, at(L - 10, th0).x, at(L - 10, th0).y, 3, 2);
      return;
    }
    const drawKhanjar = (gx, gy, th, len) => {            // short curved dagger
      for (let i = 0; i <= len; i++) {
        const t2 = th + rad(-10) * Math.pow(i / len, 1.5), px = gx + Math.cos(t2) * i, py = gy + Math.sin(t2) * i;
        if (i < 2) { R(c, P.belt, px, py, 2, 2); continue; }
        if (i === 2) R(c, P.gold, px - 1, py - 1, 4, 3);
        R(c, P.steelLight, px, py, 2, 2); if (i % 2 === 0) R(c, '#ffffff', px, py, 1, 1);
      }
    };
    if (st === 'dual') {
      drawKhanjar(g.hx, g.hy, th0, L);
      // off-hand dagger mirrors the main one with its own swing phase
      const sx = -3 + (p.lean || 0), sy = -25 + p.bob + p.crouch;
      const alt = p.sword === weapon.rest ? weapon.rest + 40 : p.sword + 55;
      const bx = sx + Math.cos(rad(alt)) * 6, by = sy + Math.sin(rad(alt)) * 6;
      line(c, P.steel, sx, sy, bx, by, 2);
      drawKhanjar(bx, by, rad(alt) - rad(10), L - 1);
      return;
    }
    for (let i = 0; i <= L; i++) {                         // scimitar
      const th = th0 + rad(-14) * Math.pow(i / L, 1.5);
      const px = g.hx + Math.cos(th) * i, py = g.hy + Math.sin(th) * i;
      if (i < 3) { R(c, P.belt, px, py, 2, 2); continue; }
      if (i === 3) { const nx = -Math.sin(th) * 2, ny = Math.cos(th) * 2; line(c, P.gold, px - nx, py - ny, px + nx + 1, py + ny + 1, 1); }
      R(c, P.steelLight, px, py, 2, 2);
      if (i % 2 === 0) R(c, '#ffffff', px, py, 1, 1);
      if (i > L - 3) R(c, P.steel, px + 1, py + 1, 1, 1);
    }
  }

  /** tiny pixel icon for the HUD weapon bar / unlock card (cx,cy = centre; k = scale) */
  function weaponIcon(ctx, cx, cy, weapon, bright, k = 1) {
    const q = (x, y, w, h, col) => R(ctx, col, cx + x * k, cy + y * k, w * k, h * k);
    const dim = bright ? 1 : 0.75;
    ctx.globalAlpha = dim;
    if (weapon.style === 'mace') {
      for (let i = 0; i < 6; i++) q(-3 + i, 3 - i, 1, 1, '#7a5a35');
      q(0, -5, 4, 4, '#c58a3a'); q(1, -4, 2, 2, '#f0c060');
    } else if (weapon.style === 'dual') {
      for (let i = 0; i < 6; i++) { q(-4 + i, 3 - i, 1, 1, P.steelLight); q(-1 + i, 4 - i, 1, 1, P.steel); }
      q(-4, 3, 2, 1, P.gold); q(-1, 4, 2, 1, P.gold);
    } else if (weapon.style === 'halberd') {
      for (let i = 0; i < 9; i++) q(-4 + i, 4 - i, 1, 1, '#8a6a43');
      q(2, -5, 3, 3, P.steelLight); q(3, -6, 2, 1, '#ffffff'); q(1, -3, 2, 1, P.steel); q(4, -3, 1, 2, P.steel);
    } else {
      for (let i = 0; i < 7; i++) q(-4 + i, 3 - i, 1, 1, P.steelLight);
      q(2, -4, 2, 1, P.steelLight); q(3, -5, 1, 1, '#ffffff'); q(-5, 3, 3, 1, P.gold); q(-4, 4, 1, 1, P.belt);
    }
    ctx.globalAlpha = 1;
  }

  function drawHeroBody(c, h, clock, weapon) {
    const p = heroPose(h, clock, weapon);
    if (p.roll) return drawRoll(c, h);
    if (p.dead) return drawDead(c);
    const ox = p.lean, oy = p.bob + p.crouch;

    if (p.glow) {                                         // heroic aura: soft pixel ellipse behind the body
      const pulse = 0.5 + 0.5 * Math.sin(clock * 0.3);
      for (let dy = -44; dy <= 2; dy++) {
        const k = (dy + 21) / 23, hw = Math.floor(11 * Math.sqrt(Math.max(0, 1 - k * k)));
        if (hw < 1) continue;
        c.globalAlpha = 0.14 + 0.08 * pulse; R(c, P.heroic, -hw - 1, dy, hw * 2 + 2, 1);
        c.globalAlpha = 0.12; R(c, P.fireLight, -Math.max(0, hw - 3), dy, Math.max(0, hw - 3) * 2 + 1, 1);
      }
      c.globalAlpha = 1;
    }
    // cape (rows follow shoulders at top, stay planted at the hem)
    const trail = h.capeTrail || 0, rows = 22;
    for (let r = 0; r < rows; r++) {
      const k = r / rows, y = -27 + Math.round(oy * (1 - k)) + r;
      const wave = Math.sin(clock * 0.11 + r * 0.32) * (0.4 + k * 1.8);
      const back = Math.round(-5 + ox * (1 - k) - k * 1.5 - trail * k * 1.7 + wave);
      const front = Math.round(1 + ox * (1 - k));
      const col = r > rows - 3 ? P.cloakDark : (r % 6 === 0 ? P.cloakLight : P.cloak);
      R(c, col, back, y, front - back, 1);
      if (k > 0.3 && r % 2 === 0) R(c, P.cloakDark, back + 2, y, 1, 1);
    }
    // legs
    let lb = -3, lf = 2, liftB = 0, liftF = 0;
    if (p.walk) { const s = Math.sin(p.step); lb = -1 - Math.round(s * 3); lf = 1 + Math.round(s * 3); liftB = s < -0.5 ? 1 : 0; liftF = s > 0.5 ? 1 : 0; }
    if (p.stance) { lb = -5; lf = 4; }
    if (p.crouch >= 2) { lb = -6; lf = 5; }
    const leg = (x, lift) => {
      R(c, P.pants, x, -15, 3, 6);
      R(c, P.steel, x, -9 - lift, 3, 6); R(c, P.steelLight, x, -9 - lift, 1, 6); R(c, P.steelDark, x + 2, -9 - lift, 1, 6);
      R(c, P.steelLight, x, -10 - lift, 3, 2);
      R(c, P.boot, x, -3 - lift, 5, 3); R(c, P.steelDark, x, -3 - lift, 4, 1);
    };
    leg(lb, liftB);
    // back arm (behind torso)
    const g = armGeometry(p, oy, ox);
    if (!p.twoHand) { line(c, P.tunic, -3 + ox, -25 + oy, -3 + ox - 1, -18 + oy, 2); R(c, P.steel, -4 + ox, -19 + oy, 2, 3); }
    leg(lf, liftF);
    // torso, belt, collar
    R(c, P.tunic, -4 + ox, -27 + oy, 8, 12); R(c, P.tunicLight, 1 + ox, -26 + oy, 2, 6);
    R(c, P.belt, -4 + ox, -17 + oy, 8, 2); R(c, P.steel, ox, -17 + oy, 2, 2);
    R(c, P.cloakDark, -4 + ox, -15 + oy, 3, 5);                       // coat flap
    R(c, P.cloak, -6 + ox, -28 + oy, 11, 3); R(c, P.cloakLight, -5 + ox, -28 + oy, 9, 1);
    R(c, P.clasp, 2 + ox, -27 + oy, 2, 2);
    // head: far horn, hair, face, ear, near horn
    const hx = ox, hy = oy;
    [[1, -38, 2], [2, -39, 2], [2, -40, 2], [3, -41, 1], [3, -42, 1], [2, -43, 1]].forEach(([x, y, w]) => R(c, P.horn, x + hx, y + hy, w, 1));
    R(c, P.hairShade, -5 + hx, -36 + hy, 3, 9);
    R(c, P.hair, -4 + hx, -38 + hy, 8, 6);
    R(c, P.skin, -1 + hx, -33 + hy, 5, 5);
    R(c, P.hair, 1 + hx, -33 + hy, 3, 2); R(c, P.hairShade, 3 + hx, -32 + hy, 1, 1);
    R(c, P.ink, 2 + hx, -31 + hy, 1, 1); R(c, P.eye, 3 + hx, -31 + hy, 1, 1);
    R(c, P.skinShade, -1 + hx, -29 + hy, 5, 1);
    R(c, P.skin, -3 + hx, -32 + hy, 2, 1); R(c, P.skin, -4 + hx, -33 + hy, 1, 1); R(c, P.skinShade, -5 + hx, -34 + hy, 1, 1);
    [[-2, -38, 3], [-3, -39, 3], [-4, -40, 3], [-5, -41, 2], [-5, -42, 2], [-4, -43, 2], [-3, -44, 1]].forEach(([x, y, w], i) => {
      R(c, P.horn, x + hx, y + hy, w, 1); if (i > 0) R(c, P.hornLight, x + hx, y + hy, 1, 1);
    });
    // sword arm + blade last (always in front)
    const upper = { x: g.sx + Math.cos(g.armA + 0.4) * 4, y: g.sy + Math.sin(g.armA + 0.4) * 4 };
    line(c, P.tunic, g.sx, g.sy, upper.x, upper.y, 2);
    line(c, P.steel, upper.x, upper.y, g.hx, g.hy, 2); R(c, P.steelLight, g.hx, g.hy - 1, 2, 1);
    if (p.twoHand) { line(c, P.tunic, -3 + ox, -25 + oy, g.hx - 1, g.hy + 1, 2); }
    drawBlade(c, g, p, weapon, clock);
  }

  function drawRoll(c, h) {
    const k = Math.floor(h.t / 4) % 4;
    const m = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]][k];
    c.save(); c.translate(0, -8); c.transform(m[0], m[1], m[2], m[3], 0, 0);
    R(c, P.cloak, -5, -6, 10, 12); R(c, P.cloak, -6, -5, 12, 10);
    R(c, P.cloakDark, -5, 3, 10, 3); R(c, P.cloakLight, -4, -5, 6, 1);
    R(c, P.hair, -5, -6, 6, 4); R(c, P.horn, 0, -8, 2, 3);
    R(c, P.steel, 2, 2, 4, 4); R(c, P.steelLight, 2, 2, 4, 1); R(c, P.tunic, -2, -1, 4, 3);
    c.restore();
  }
  function drawDead(c) {
    R(c, P.cloak, -13, -7, 20, 7); R(c, P.cloakDark, -13, -2, 20, 2);
    R(c, P.tunic, 4, -9, 8, 4); R(c, P.hair, 10, -11, 6, 6); R(c, P.skin, 14, -9, 3, 3);
    R(c, P.horn, 11, -14, 2, 3); R(c, P.steel, -17, -5, 5, 4);
  }

  function drawHero(ctx, sx, sy, h, clock, weapon) {
    const flash = h.flash > 0 ? 0.75 : 0;
    const blink = h.invul > 0 && h.invul < 200 && h.state !== 'roll' && h.state !== 'dead' && h.state !== 'heroicStart' && (clock >> 2) % 2 === 0;
    if (blink && !flash) return;
    blit(ctx, sx, sy, h.face, flash, c => drawHeroBody(c, h, clock, weapon));
  }

  // ------------------------------------------------------------- ENEMIES ---
  const WEAPON_REST = { sword: 35, club: 42, bow: -4, spear: -52, censer: 40, blade: 30 };

  function enemyPose(e, clock) {
    const d = e.def, v = d.visual, a = e.atk || d.attack, rest = WEAPON_REST[v.weapon];
    const p = { step: 0, walk: false, sword: rest, lean: 0, crouch: 0, lying: false, bob: 0, stars: false, pull: 0, thrust: 0, glow: false };
    const moving = Math.abs(e.vx) + Math.abs(e.vy) > 0.15;
    const kind = a.kind;
    switch (e.state) {
      case 'enter': case 'approach':
        if (moving) { p.walk = true; p.step = clock * 0.2; p.bob = Math.floor(p.step / Math.PI) % 2; }
        if (v.weapon !== 'bow') p.sword = rest + Math.sin(clock * 0.2) * 5;
        break;
      case 'telegraph': {
        const k = ease(clamp(e.t / a.startup, 0, 1));
        if (v.weapon === 'bow') { p.pull = k; p.lean = -1; }
        else if (v.weapon === 'spear') { p.sword = -6; p.pull = k; p.lean = -2; }
        else if (kind === 'slam') { p.sword = lerp(rest, -128, k); p.lean = -1; p.crouch = k > 0.5 ? 0 : 1; }
        else if (kind === 'dash') { p.sword = lerp(rest, 165, k); p.lean = -3; p.crouch = 1; p.glow = true; }
        else if (kind === 'wave' || kind === 'summon') { p.sword = lerp(rest, -112, k); p.lean = -1; p.glow = true; }
        else { p.sword = lerp(rest, -118, k); p.lean = -2; }
        break; }
      case 'attack': {
        const k = clamp(e.t / Math.max(1, a.active), 0, 1);
        if (v.weapon === 'bow') { p.pull = 0; p.lean = 1; }
        else if (v.weapon === 'spear') { p.sword = -6; p.thrust = 1; p.lean = 3; }
        else if (kind === 'slam') { p.sword = lerp(-128, 70, k); p.lean = 3; p.crouch = 1; }
        else if (kind === 'dash') { p.sword = -6; p.lean = 4; p.glow = true; }
        else if (kind === 'wave' || kind === 'summon') { p.sword = lerp(-112, 40, k); p.lean = 2; p.glow = true; }
        else { p.sword = lerp(-118, 62, k); p.lean = 2; }
        break; }
      case 'recover': { const k = ease(clamp(e.t / Math.max(1, a.recovery), 0, 1)); p.sword = lerp(kind === 'slam' ? 70 : 62, rest, k); p.lean = 1; if (v.weapon === 'spear') { p.sword = -6; p.thrust = 1 - k; } break; }
      case 'hurt': p.lean = -2; p.sword = 70; break;
      case 'stun': p.lean = -1; p.crouch = 1; p.sword = 80; p.stars = true; break;
      case 'getup': p.crouch = 2; break;
      case 'evade': p.lean = -3; p.crouch = 1; p.sword = 20; break;
      case 'phaseShift': p.sword = -112; p.glow = true; p.lean = -1; break;
      case 'knocked': case 'dead': p.lying = true; break;
    }
    return p;
  }

  function drawEnemyBody(c, e, clock) {
    const d = e.def, v = d.visual, pal = d.palette, p = enemyPose(e, clock), sc = v.scale || 1;
    if (sc !== 1) c.scale(sc, sc);
    const robe = v.body === 'robe', heavy = v.body === 'heavy', armorBody = v.body === 'armor';
    if (p.lying) {
      const air = e.z > 1, body = armorBody ? pal.armor : pal.cloth;
      R(c, body, air ? -8 : -12, air ? -10 : -7, 18, 7); R(c, pal.clothDark, air ? -8 : -12, air ? -4 : -2, 18, 2);
      R(c, pal.skin, 6, air ? -12 : -9, 4, 4); R(c, armorBody ? pal.armorLight : (pal.wrap || pal.cloth), 5, air ? -14 : -11, 5, 3);
      return;
    }
    const tw = v.tw || 8, th = v.th || 11, hw = Math.floor(tw / 2);
    const ox = p.lean, oy = p.bob + p.crouch, top = -14 - th + oy;

    // aura / glow for casters
    if (d.boss || p.glow) {
      const ph2 = e.phase === 2, col = ph2 ? '#ff5a5a' : pal.glow || P.heroic, pulse = 0.5 + 0.5 * Math.sin(clock * 0.2);
      for (let dy = -50; dy <= 2; dy++) {
        const k = (dy + 24) / 26, w2 = Math.floor((d.boss ? 13 : 9) * Math.sqrt(Math.max(0, 1 - k * k)));
        if (w2 < 1) continue;
        c.globalAlpha = (d.boss ? 0.12 : 0.1) + 0.07 * pulse + (ph2 ? 0.05 : 0); R(c, col, -w2 - 1, dy, w2 * 2 + 2, 1);
      }
      c.globalAlpha = 1;
    }

    // ---- lower body ----
    if (robe) {
      for (let r = 0; r < 14; r++) {
        const y = -14 + r + Math.round(oy * (1 - r / 14)), sway = Math.sin(clock * 0.1 + r * 0.4) * (0.4 + r * 0.06) + (p.walk ? Math.sin(p.step) * (r * 0.15) : 0);
        const w1 = 5 + Math.floor(r * 0.45);
        R(c, r > 11 ? pal.clothDark : pal.cloth, Math.round(-w1 + ox * (1 - r / 14) + sway), y, w1 * 2 - 1, 1);
        if (r % 4 === 0) R(c, pal.clothDark, Math.round(-w1 + 2 + sway), y, 1, 1);
      }
      if (d.boss) R(c, pal.sash, -5, -3, 10, 1);
    } else {
      let lb = -3, lf = 2;
      if (p.walk) { const s = Math.sin(p.step); lb = -1 - Math.round(s * 3); lf = 1 + Math.round(s * 3); }
      const lw = heavy ? 4 : 3;
      const leg = x => { R(c, pal.clothDark, x, -13, lw, 10); R(c, armorBody ? pal.armor : pal.cloth, x, -13, lw, 6); R(c, P.boot, x, -3, lw + 2, 3); };
      leg(lb - (heavy ? 1 : 0));
      // (front leg drawn after the torso, below)
      e._lf = lf;
    }

    // ---- torso ----
    if (robe) {
      R(c, pal.cloth, -hw + ox, top, tw, th); R(c, pal.clothDark, -hw + ox, top, 2, th); R(c, pal.sash, -hw + ox, -17 + oy, tw, 2);
      R(c, pal.clothDark, -hw - 1 + ox, top - 1, tw + 2, 3);
      if (!d.boss) R(c, P.gold, ox, top + 3, 2, 2);
    } else if (armorBody) {
      R(c, pal.armor, -hw - 1 + ox, top, tw + 2, th); R(c, pal.armorLight, -hw + ox, top + 1, 2, th - 4);
      R(c, v.band || P.turq, -hw - 1 + ox, -17 + oy, tw + 2, 2); R(c, pal.clothDark, -hw - 1 + ox, -15 + oy, tw + 2, 4);
    } else if (heavy) {
      R(c, pal.skin, -hw + ox, top, tw, th); R(c, pal.cloth, -hw + ox, top + 3, tw, th - 3); R(c, pal.clothDark, -hw + ox, top + 3, 2, th - 3);
      R(c, pal.sash, -hw + ox, -16 + oy, tw, 2);                             // belt
      R(c, pal.sash, -hw + 1 + ox, top + 3, 1, 6); R(c, pal.sash, hw - 2 + ox, top + 3, 1, 6);   // straps
      if (e.armored) {
        R(c, pal.armor, -hw - 2 + ox, top - 1, 5, 5); R(c, pal.armor, hw - 3 + ox, top - 1, 5, 5);       // pauldrons
        R(c, pal.armorLight, -hw - 2 + ox, top - 1, 5, 1); R(c, pal.armorLight, hw - 3 + ox, top - 1, 5, 1);
        R(c, pal.armor, -hw + 1 + ox, top + 3, tw - 2, th - 6); R(c, pal.armorLight, -hw + 2 + ox, top + 4, 2, th - 9);   // breastplate
      } else {
        R(c, pal.clothDark, -hw + ox + 2, top + 5, 1, 3); R(c, pal.clothDark, ox + 1, top + 7, 1, 2);            // scars where plate broke
      }
    } else {
      R(c, pal.cloth, -hw + ox, top, tw, th); R(c, pal.clothDark, -hw + ox, top, 2, th);
      R(c, pal.sash, -hw + ox, -16 + oy, tw, 2); R(c, pal.sash, -hw - 2 + ox + (Math.sin(clock * 0.2) > 0 ? 0 : -1), -14 + oy, 2, 5);
    }
    if (!robe) {
      const lw = heavy ? 4 : 3, x = e._lf - (heavy ? 0 : 0);
      R(c, pal.clothDark, x, -13, lw, 10); R(c, armorBody ? pal.armor : pal.cloth, x, -13, lw, 6); R(c, P.boot, x, -3, lw + 2, 3);
    }

    // ---- head ----
    const hy = top + oy * 0, hx = ox;
    switch (v.head) {
      case 'turban':
        R(c, pal.skin, -2 + hx, hy - 6, 5, 5); R(c, pal.wrap, -3 + hx, hy - 9, 7, 4); R(c, pal.sash, -3 + hx, hy - 6, 7, 1);
        R(c, pal.wrap, -2 + hx, hy - 3, 5, 2); R(c, P.white, 1 + hx, hy - 5, 2, 1); R(c, P.ink, 2 + hx, hy - 5, 1, 1); break;
      case 'helm':
        R(c, pal.skin, 0 + hx, hy - 6, 4, 4); R(c, P.ink, 3 + hx, hy - 5, 1, 1);
        R(c, pal.armor, -4 + hx, hy - 11, 9, 6); R(c, pal.armorLight, -3 + hx, hy - 11, 4, 1); R(c, pal.armor, -4 + hx, hy - 5, 3, 4);
        R(c, pal.plume, -1 + hx, hy - 15, 3, 4); R(c, pal.plume, -3 + hx, hy - 13, 2, 2); break;
      case 'mask':
        R(c, pal.wrap, -3 + hx, hy - 9, 7, 8); R(c, pal.skin, 0 + hx, hy - 6, 4, 2); R(c, P.white, 2 + hx, hy - 6, 2, 1); R(c, P.ink, 3 + hx, hy - 6, 1, 1);
        R(c, pal.cloth, -3 + hx, hy - 9, 7, 2); R(c, pal.sash, -3 + hx, hy - 7, 7, 1); R(c, pal.cloth, -6 + hx, hy - 6, 3, 2); break;
      case 'golden':
        R(c, pal.skin, 1 + hx, hy - 6, 3, 3); R(c, P.ink, 3 + hx, hy - 5, 1, 1);
        R(c, pal.armor, -4 + hx, hy - 11, 9, 7); R(c, pal.armorLight, -3 + hx, hy - 11, 5, 1); R(c, pal.armor, 1 + hx, hy - 4, 4, 3);
        R(c, pal.plume, -2 + hx, hy - 16, 3, 5); R(c, pal.plume, 0 + hx, hy - 18, 2, 3); break;
      case 'bald':
        R(c, pal.skin, -3 + hx, hy - 9, 8, 8); R(c, pal.skin, -4 + hx, hy - 6, 1, 2); R(c, pal.wrap, -3 + hx, hy - 4, 8, 3);       // beard
        R(c, pal.sash, -3 + hx, hy - 8, 8, 1); R(c, P.white, 2 + hx, hy - 6, 2, 1); R(c, P.ink, 3 + hx, hy - 6, 1, 1); break;
      case 'hood':
        R(c, pal.clothDark, -4 + hx, hy - 11, 9, 11); R(c, pal.cloth, -3 + hx, hy - 12, 7, 3); R(c, pal.wrap, -1 + hx, hy - 9, 5, 6);
        R(c, pal.glow, 1 + hx, hy - 7, 1, 1); R(c, pal.glow, 3 + hx, hy - 7, 1, 1); R(c, pal.skin, 0 + hx, hy - 3, 4, 3); R(c, '#cfcad6', 0 + hx, hy - 2, 4, 2);
        R(c, pal.clothDark, -5 + hx, hy - 10, 1, 8); break;
    }

    // ---- shield (guard) ----
    if (v.shield && e.shield) {
      const sx0 = 6 + ox, sy0 = -19 + oy, flash = e.shieldFlash > 0;
      const disc = (r, col) => { for (let dy = -r; dy <= r; dy++) { const w2 = Math.floor(Math.sqrt(r * r - dy * dy + 0.5)); R(c, col, sx0 - w2, sy0 + dy, w2 * 2 + 1, 1); } };
      disc(8, flash ? P.white : P.turqDark); disc(7, flash ? P.white : P.turq); disc(5, flash ? P.white : P.sandLight);
      disc(3, P.turqDark); disc(2, P.gold); R(c, P.white, sx0 - 1, sy0 - 1, 1, 1);
    }
    // ---- boss guard barrier ----
    if (d.boss && e.shield) {
      const fl = (clock >> 1) % 2, col = e.shieldFlash > 0 ? P.white : pal.glow;
      for (let y = -40; y < -2; y += 2) { const bx = 8 + Math.round(2.5 * Math.sin((y + 21) / 12)) + ox; c.globalAlpha = 0.55; R(c, col, bx, y + (fl ? 0 : 1), 2, 2); }
      c.globalAlpha = 0.18; R(c, col, 8 + ox, -40, 4, 38); c.globalAlpha = 1;
    }

    // ---- weapon arm + weapon ----
    const armA = rad(p.sword), sx = 1 + ox, sy = top + 2 + oy * 0;
    const reachArm = v.weapon === 'bow' ? 6 : 6;
    const hx2 = sx + Math.cos(armA) * reachArm, hy2 = sy + Math.sin(armA) * reachArm;
    line(c, armorBody ? pal.armor : (heavy ? pal.skin : (robe ? pal.clothDark : pal.skin)), sx, sy, hx2, hy2, heavy ? 3 : 2);
    const L = d.weaponLen;
    const dirx = Math.cos(armA), diry = Math.sin(armA);
    switch (v.weapon) {
      case 'club':
        for (let i = 0; i <= L; i++) { const th2 = armA + rad(-8) * (i / L); R(c, i < 2 ? P.belt : pal.blade, hx2 + Math.cos(th2) * i, hy2 + Math.sin(th2) * i, 3, 3); }
        { const ex = hx2 + Math.cos(armA - 0.14) * L, ey = hy2 + Math.sin(armA - 0.14) * L; R(c, '#8a8f94', ex - 2, ey - 2, 6, 6); R(c, '#c4ccd1', ex - 2, ey - 2, 2, 2); R(c, P.ink, ex, ey - 3, 1, 1); R(c, P.ink, ex + 4, ey, 1, 1); R(c, P.ink, ex, ey + 4, 1, 1); }
        break;
      case 'bow': {
        const bx = hx2 + 2, by = hy2;
        for (let i = -9; i <= 9; i++) R(c, pal.blade, bx + Math.round(3.4 * (1 - (i / 9) * (i / 9))), by + i, 1, 1);
        const nx = bx - 1 - p.pull * 6, ny = by;
        line(c, P.white, bx, by - 9, nx, ny, 1); line(c, P.white, nx, ny, bx, by + 9, 1);
        if (p.pull > 0.05) { line(c, '#c9a96c', nx, ny, bx + 9, ny, 1); R(c, P.steelLight, bx + 9, ny - 1, 2, 3); R(c, pal.skin, nx - 1, ny - 1, 2, 2); }
        if (e.state === 'attack' && e.t < 3) R(c, P.fireLight, bx + 5, by - 1, 4, 2);
        break; }
      case 'spear': {
        const s0 = -9 - p.pull * 5 + p.thrust * 10;
        for (let i = 0; i < L; i++) { const t2 = s0 + i; R(c, i > L - 6 ? P.steelLight : '#8a6a43', hx2 + dirx * t2, hy2 + diry * t2, 2, 2); }
        const tip = s0 + L; R(c, '#ffffff', hx2 + dirx * tip, hy2 + diry * tip, 2, 2);
        R(c, pal.plume, hx2 + dirx * (s0 + L - 7) - 1, hy2 + diry * (s0 + L - 7) + 1, 2, 3);
        break; }
      case 'censer': {
        const n = 10;
        for (let i = 2; i <= n; i += 2) { const t2 = armA + rad(-10) * (i / n); R(c, P.steel, hx2 + Math.cos(t2) * i, hy2 + Math.sin(t2) * i, 1, 1); }
        const ex = hx2 + Math.cos(armA - 0.17) * (n + 2), ey = hy2 + Math.sin(armA - 0.17) * (n + 2);
        R(c, pal.blade, ex - 3, ey - 3, 6, 6); R(c, '#a07d2c', ex - 3, ey + 2, 6, 1); R(c, P.ink, ex - 1, ey - 1, 2, 2);
        const fl = Math.floor(clock / 3) % 3; R(c, P.fire, ex - 2, ey - 6 - fl, 4, 3 + fl); R(c, P.fireLight, ex - 1, ey - 7 - fl, 2, 3);
        break; }
      case 'blade':
        for (let i = 0; i <= L; i++) {
          const t2 = armA + rad(-12) * Math.pow(i / L, 1.5), px = hx2 + Math.cos(t2) * i, py = hy2 + Math.sin(t2) * i;
          R(c, i < 3 ? P.belt : '#2a1f3a', px, py, 2, 2); if (i >= 3) R(c, pal.blade, px + 1, py - (i % 2), 1, 1);
        }
        if (p.glow) { c.globalAlpha = 0.4; for (let i = 4; i <= L; i += 3) R(c, pal.glow, hx2 + Math.cos(armA) * i - 2, hy2 + Math.sin(armA) * i - 2, 5, 5); c.globalAlpha = 1; }
        break;
      default:
        for (let i = 0; i <= L; i++) { const th2 = armA + rad(-12) * Math.pow(i / L, 1.5); R(c, i < 2 ? P.belt : pal.blade, hx2 + Math.cos(th2) * i, hy2 + Math.sin(th2) * i, 2, 2); }
    }
    if (p.stars) for (let i = 0; i < 3; i++) { const a2 = clock * 0.15 + i * 2.1; R(c, P.fireLight, Math.cos(a2) * 6, top - 12 + Math.sin(a2) * 2, 2, 2); }
  }

  function drawEnemy(ctx, sx, sy, e, clock) {
    let flash = e.flash > 0 ? 0.8 : 0;
    const a = e.atk || e.def.attack;
    if (!flash && e.state === 'telegraph' && (e.t % 8) < 3 && a.kind !== 'arrow') flash = 0.5;
    if (e.state === 'dead' && (e.t > 22) && (clock >> 1) % 2 === 0) return;
    blit(ctx, sx, sy, e.face, flash, c => drawEnemyBody(c, e, clock));
  }

  return { drawHero, drawEnemy, shadow, heroPose, heroTip, line, R, weaponIcon };
})();
