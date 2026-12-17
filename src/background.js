/* background.js -- themed stage backdrops, drawn with fillRect only so every pixel
   stays crisp. Colors and decor come from PB.CONFIG.themes[stage.theme].
   Parallax: sky/sun/far layer/dunes scroll slower; wall + floor at 1.0. */
PB.Background = (() => {
  const C = PB.CONFIG, W = C.view.w, H = C.view.h;
  const WALL_TOP = 42, FLOOR_TOP = 112;
  const ARCH_PERIOD = 96, ARCH_R = 22, ARCH_SPRING = 88, RING = 3;

  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const A = hex(a), B = hex(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  const R = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

  const skyCache = {};
  const skyFor = (name, T) => skyCache[name] || (skyCache[name] = Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    return t < 0.55 ? mix(T.skyTop, T.skyMid, t / 0.55) : mix(T.skyMid, T.skyLow, (t - 0.55) / 0.45);
  }));

  const halfAt = (y, r) => {
    if (y >= ARCH_SPRING) return r;
    const dy = ARCH_SPRING - y;
    return dy > r ? 0 : Math.floor(Math.sqrt(r * r - dy * dy));
  };

  // ------------------------------------------------------------ far layer ---
  function drawFar(ctx, T, cam, clock) {
    const off = -((cam * 0.25) % 180);
    if (T.decor === 'water') {                           // distant aqueduct arcade
      const o2 = -((cam * 0.25) % 60);
      R(ctx, T.farB, 0, 80, W, 4);
      for (let k = -1; k < 7; k++) {
        const px = Math.round(o2 + k * 60);
        R(ctx, T.farA, px, 84, 6, 26);
        for (let a = 0; a <= 20; a++) { const yy = 84 + Math.round(Math.sqrt(Math.max(0, 400 - (a - 20) * (a - 20)) ) * 0.5); R(ctx, T.farA, px + 6 + a, Math.min(yy, 94), 1, 1); R(ctx, T.farA, px + 34 + a, Math.min(yy, 94), 1, 1); }
        R(ctx, T.farA, px + 6, 90, 28, 1);
      }
    } else if (T.decor === 'banner') {                   // dark inner colonnade with torch glints
      for (let k = -1; k < 5; k++) {
        const bx = Math.round(off + k * 90 + 30);
        R(ctx, T.farA, bx, 50, 10, 62); R(ctx, T.farB, bx + 6, 50, 4, 62); R(ctx, T.farB, bx - 3, 48, 16, 4);
        const f = (Math.floor(clock / 5) + k) % 3; R(ctx, T.fire, bx + 3, 62, 3, 3 + (f === 0 ? 1 : 0)); R(ctx, T.fireLight, bx + 4, 63, 1, 2);
      }
    } else if (T.decor === 'rune') {                     // obsidian spires + ringed black moon
      for (let k = -1; k < 5; k++) {
        const bx = Math.round(off + k * 90 + 20), hgt = 40 + ((k * 37) & 15) * 2;
        for (let y = 0; y < hgt; y += 2) { const w2 = Math.max(2, 14 - Math.floor(y / 4)); R(ctx, k % 2 ? T.farA : T.farB, bx + 7 - Math.floor(w2 / 2), 110 - hgt + y, w2, 2); }
        R(ctx, T.accent, bx + 6, 110 - hgt + 10, 2, 2);
      }
    } else {                                             // palace domes + minarets
      for (let k = -1; k < 4; k++) {
        const bx = Math.round(off + k * 180 + 60);
        R(ctx, T.farA, bx - 2, 66, 4, 40); R(ctx, T.farA, bx - 3, 64, 6, 3);
        for (let dy = 0; dy < 12; dy++) { const hw = Math.floor(Math.sqrt(144 - (12 - dy) * (12 - dy))); R(ctx, T.farB, bx + 40 - hw, 82 + dy, hw * 2, 1); }
        R(ctx, T.farB, bx + 22, 94, 36, 18); R(ctx, T.accentDark, bx + 38, 78, 4, 4);
      }
    }
  }

  function drawSun(ctx, T, cam) {
    const sx = Math.round(236 - cam * 0.04), sy = T.sun === 2 ? 84 : 70, base = T.sun === 2 ? 26 : 20;
    for (let r = base; r > 0; r -= 2) {
      const c = r > base * 0.7 ? mix(T.skyLow, '#ffffff', 0.25) : r > base * 0.45 ? '#ffe9b0' : T.trim;
      for (let dy = -r; dy <= r; dy += 2) { const hw = Math.floor(Math.sqrt(r * r - dy * dy)); R(ctx, c, sx - hw, sy + dy, hw * 2, 2); }
    }
  }

  function drawMoon(ctx, T, cam) {
    const sx = Math.round(236 - cam * 0.04), sy = 58;
    for (let r = 17; r > 0; r -= 1) {
      const c = r > 14 ? T.accentDark : r > 12 ? T.accent : '#0b0610';
      for (let dy = -r; dy <= r; dy += 1) { const hw = Math.floor(Math.sqrt(r * r - dy * dy)); R(ctx, c, sx - hw, sy + dy, hw * 2, 1); }
    }
  }

  function drawSky(ctx, T, name, cam, clock) {
    const SKY = skyFor(name, T);
    for (let i = 0; i < SKY.length; i++) R(ctx, SKY[i], 0, i * 8, W, 8);
    if (T.sun) drawSun(ctx, T, cam);
    if (T.decor === 'rune') drawMoon(ctx, T, cam);
    drawFar(ctx, T, cam, clock);
    for (let x = 0; x < W; x += 2) {                     // dunes / hills / floor reflections
      const wx = x + cam * 0.45;
      const h1 = 10 + Math.sin(wx * 0.021) * 6 + Math.sin(wx * 0.057) * 2;
      R(ctx, T.dune1, x, FLOOR_TOP - h1, 2, h1);
      const h2 = 4 + Math.sin(wx * 0.033 + 2) * 4;
      R(ctx, T.dune2, x, FLOOR_TOP - h2, 2, h2);
    }
    if (T.ash) {                                         // drifting ash
      ctx.globalAlpha = 0.7;
      for (let i = 0; i < 34; i++) {
        const x = ((i * 53 - cam * (0.3 + (i % 3) * 0.15) - clock * 0.15) % W + W) % W;
        const y = ((i * 29 + clock * (0.25 + (i % 4) * 0.12)) % 150);
        R(ctx, i % 5 === 0 ? T.accentLight : '#8a8590', x, y, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  function wallRow(ctx, y, holes, color) {
    let x = 0;
    for (const [a, b] of holes) { if (a > x) R(ctx, color, x, y, a - x, 1); x = Math.max(x, b); }
    if (x < W) R(ctx, color, x, y, W - x, 1);
  }

  // --------------------------------------------------------------- decor ---
  function brazier(ctx, T, x, baseY, clock) {
    R(ctx, T.wallShadow, x - 3, baseY - 8, 6, 8);
    R(ctx, T.trim, x - 6, baseY - 12, 12, 4); R(ctx, T.wallDark, x - 5, baseY - 9, 10, 1);
    const fl = [0, 2, 1][Math.floor(clock / 4) % 3];
    R(ctx, T.fire, x - 4, baseY - 18 - fl, 8, 6 + fl); R(ctx, T.fireLight, x - 2, baseY - 20 - fl, 4, 7 + fl);
    R(ctx, '#fff3c0', x - 1, baseY - 16, 2, 4);
    ctx.globalAlpha = 0.10; R(ctx, T.fireLight, x - 20, baseY - 38, 40, 40); R(ctx, T.fireLight, x - 12, baseY - 30, 24, 28); ctx.globalAlpha = 1;
  }

  function waterfall(ctx, T, px, clock) {
    R(ctx, T.accentDark, px - 4, 50, 8, 5); R(ctx, T.wallShadow, px - 3, 55, 6, 2);
    for (let y = 57; y < FLOOR_TOP - 4; y++) {
      const k = (y + Math.floor(clock * 0.8)) % 7;
      R(ctx, k < 3 ? T.accentLight : T.accent, px - 1 + (k === 5 ? 1 : 0), y, 3, 1);
    }
    R(ctx, T.accentLight, px - 5, FLOOR_TOP - 6, 10, 1); R(ctx, T.accent, px - 6, FLOOR_TOP - 5, 12, 2);
    if (clock % 6 < 3) { R(ctx, '#ffffff', px - 4, FLOOR_TOP - 8, 1, 1); R(ctx, '#ffffff', px + 4, FLOOR_TOP - 9, 1, 1); }
  }

  function banner(ctx, T, px) {
    R(ctx, T.trim, px - 7, 52, 14, 2);
    R(ctx, '#7a1f1f', px - 6, 54, 12, 30); R(ctx, '#a82a2a', px - 5, 54, 10, 28);
    R(ctx, T.trim, px - 6, 54, 1, 30); R(ctx, T.trim, px + 5, 54, 1, 30);
    R(ctx, T.trim, px - 1, 60, 2, 8); R(ctx, T.trim, px - 4, 63, 8, 2);          // blade-cross emblem
    for (let i = 0; i < 6; i++) R(ctx, '#7a1f1f', px - 6 + i * 2, 84, 2, i % 2 ? 2 : 4);
  }

  function sundial(ctx, T, px, clock) {
    const cx = px, cy = 74;
    for (let dy = -9; dy <= 9; dy++) { const hw = Math.floor(Math.sqrt(81 - dy * dy)); R(ctx, T.wallShadow, cx - hw - 1, cy + dy, hw * 2 + 3, 1); }
    for (let dy = -8; dy <= 8; dy++) { const hw = Math.floor(Math.sqrt(64 - dy * dy)); R(ctx, T.wallLight, cx - hw, cy + dy, hw * 2 + 1, 1); }
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; R(ctx, T.accentDark, cx + Math.round(Math.cos(a) * 6), cy + Math.round(Math.sin(a) * 6), 1, 1); }
    const ang = (clock * 0.004) % (Math.PI * 2);                  // slow shadow sweep
    for (let i = 0; i < 7; i++) R(ctx, T.wallShadow, cx + Math.round(Math.cos(ang) * i), cy + Math.round(Math.sin(ang) * i), 1, 1);
    R(ctx, T.trim, cx - 1, cy - 1, 2, 2);
  }

  function rune(ctx, T, px, clock) {
    const pulse = 0.55 + 0.45 * Math.sin(clock * 0.06 + px * 0.05);
    ctx.globalAlpha = 0.35 + 0.5 * pulse;
    R(ctx, T.accentLight, px - 1, 58, 2, 4); R(ctx, T.accent, px - 3, 62, 6, 2); R(ctx, T.accentLight, px - 1, 64, 2, 8);
    R(ctx, T.accent, px - 4, 72, 3, 2); R(ctx, T.accent, px + 1, 72, 3, 2); R(ctx, T.accentLight, px - 1, 74, 2, 3);
    ctx.globalAlpha = 0.1 * pulse; R(ctx, T.accentLight, px - 10, 52, 20, 34); ctx.globalAlpha = 1;
  }

  function drawWall(ctx, T, cam, clock) {
    const first = Math.floor((cam - 40) / ARCH_PERIOD) - 1;
    const arches = [];
    for (let k = first; k < first + 6; k++) arches.push(Math.round(k * ARCH_PERIOD + ARCH_PERIOD / 2 - cam));

    if (T.decor === 'banner') { R(ctx, T.wallShadow, 0, 20, W, 8); R(ctx, T.wallDark, 0, 28, W, 4); }       // ceiling beams
    else for (let x = -((cam) % 16) - 16; x < W; x += 16) { R(ctx, T.wallLight, x, 22, 9, 6); R(ctx, T.wallDark, x + 7, 22, 2, 6); }
    R(ctx, T.wallLight, 0, 28, W, 4); R(ctx, T.wallShadow, 0, 32, W, 1);
    for (let x = -((cam) % 10) - 10; x < W; x += 10) {
      R(ctx, T.accentDark, x, 33, 10, 9); R(ctx, T.accent, x + 1, 34, 8, 7);
      R(ctx, T.accentLight, x + 4, 35, 2, 5); R(ctx, T.accentLight, x + 2, 37, 6, 1); R(ctx, T.trim, x + 4, 37, 2, 1);
    }
    R(ctx, T.trim, 0, 42, W, 1);

    for (let y = WALL_TOP + 1; y < FLOOR_TOP; y++) {
      const holes = [];
      for (const cx of arches) { const h = halfAt(y, ARCH_R); if (h > 0) holes.push([cx - h, cx + h]); }
      wallRow(ctx, y, holes, (y % 8 === 0) ? T.wallDark : (y > 100 ? T.wallDark : T.wall));
      for (const cx of arches) {
        const outer = halfAt(y, ARCH_R + RING), inner = halfAt(y, ARCH_R);
        if (outer <= 0) continue;
        if (inner > 0) {
          R(ctx, T.wallLight, cx - outer, y, outer - inner, 1); R(ctx, T.wallLight, cx + inner, y, outer - inner, 1);
          R(ctx, T.wallShadow, cx - outer, y, 1, 1); R(ctx, T.wallShadow, cx + outer - 1, y, 1, 1);
        } else { R(ctx, T.wallLight, cx - outer, y, outer * 2, 1); R(ctx, T.accent, cx - 1, y, 3, 1); }
      }
    }
    const pFirst = Math.floor(cam / ARCH_PERIOD) - 1;
    for (let k = pFirst; k < pFirst + 5; k++) {
      const px = Math.round(k * ARCH_PERIOD - cam), even = ((k % 2) + 2) % 2 === 0;
      R(ctx, T.wallLight, px - 7, WALL_TOP + 1, 14, FLOOR_TOP - WALL_TOP - 1);
      R(ctx, T.wall, px + 3, WALL_TOP + 1, 4, FLOOR_TOP - WALL_TOP - 1);
      R(ctx, T.wallShadow, px - 7, WALL_TOP + 1, 1, FLOOR_TOP - WALL_TOP - 1);
      R(ctx, T.accentDark, px - 9, WALL_TOP + 1, 18, 7); R(ctx, T.accent, px - 8, WALL_TOP + 2, 16, 4);
      R(ctx, T.trim, px - 9, WALL_TOP + 7, 18, 1);
      R(ctx, T.wallShadow, px - 9, FLOOR_TOP - 6, 18, 6); R(ctx, T.wallDark, px - 8, FLOOR_TOP - 5, 16, 3);
      switch (T.decor) {
        case 'water': waterfall(ctx, T, px, clock + k * 5); break;
        case 'banner': if (even) banner(ctx, T, px); else brazier(ctx, T, px, FLOOR_TOP - 6, clock + k * 13); break;
        case 'sundial': if (even) sundial(ctx, T, px, clock); else brazier(ctx, T, px, FLOOR_TOP - 6, clock + k * 13); break;
        case 'rune': rune(ctx, T, px, clock); if (even) brazier(ctx, T, px, FLOOR_TOP - 6, clock + k * 13); break;
        default: if (even) brazier(ctx, T, px, FLOOR_TOP - 6, clock + k * 13);
      }
    }
  }

  function drawFloor(ctx, T, cam, clock) {
    R(ctx, T.wallShadow, 0, FLOOR_TOP, W, 1);
    R(ctx, T.floorBase, 0, FLOOR_TOP + 1, W, H - FLOOR_TOP);
    const bands = [112, 119, 127, 136, 146, 157, 169, 181];
    for (let b = 0; b < bands.length - 1; b++) {
      const y0 = bands[b], y1 = bands[b + 1], tile = 30 + b * 4;
      const off = ((cam % (tile * 2)) + tile * 2) % (tile * 2);
      for (let x = -tile * 2 - off + (b % 2) * tile; x < W + tile; x += tile) {
        if ((Math.round((x + off) / tile) + b) % 2 === 0) R(ctx, T.floorAlt, x, y0 + 1, tile, y1 - y0 - 1);
        R(ctx, T.floorLine, x, y0 + 1, 1, y1 - y0 - 1);
      }
      R(ctx, T.floorLine, 0, y0, W, 1);
    }
    if (T.decor === 'water') {                                      // flowing channel along the wall base
      R(ctx, T.accentDark, 0, FLOOR_TOP + 1, W, 5);
      for (let x = -((cam * 1.2 + clock) % 14) - 14; x < W; x += 14) { R(ctx, T.accentLight, x, FLOOR_TOP + 2, 6, 1); R(ctx, T.accent, x + 7, FLOOR_TOP + 4, 5, 1); }
    } else {
      for (let x = -((cam) % 12) - 12; x < W; x += 12) {
        R(ctx, T.accentDark, x, FLOOR_TOP + 1, 12, 4); R(ctx, T.accent, x + 1, FLOOR_TOP + 1, 10, 2); R(ctx, T.trim, x + 5, FLOOR_TOP + 2, 2, 1);
      }
    }
    if (T.decor === 'rune') {                                       // glowing cracks in the obsidian
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(clock * 0.05);
      for (let x = -((cam) % 90) - 90; x < W; x += 90) { R(ctx, T.accent, x + 20, 124, 1, 2); R(ctx, T.accent, x + 21, 126, 2, 1); R(ctx, T.accent, x + 55, 142, 1, 3); R(ctx, T.accent, x + 56, 145, 2, 1); }
      ctx.globalAlpha = 1;
    }
    R(ctx, T.ledge, 0, 169, W, 11);
    R(ctx, T.floorLine, 0, 168, W, 1);
  }

  return {
    draw(ctx, camX, clock, themeName = 'courtyard') {
      const T = C.themes[themeName] || C.themes.courtyard, cam = Math.round(camX);
      drawSky(ctx, T, themeName, cam, clock);
      drawWall(ctx, T, cam, clock);
      drawFloor(ctx, T, cam, clock);
    },
    FLOOR_TOP,
  };
})();
