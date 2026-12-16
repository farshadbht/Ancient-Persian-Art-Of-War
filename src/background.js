/* background.js -- Stage 1 "Sunken Courtyard" backdrop, drawn with fillRect only
   so every pixel stays crisp. Parallax layers: sky/dunes/domes; wall + floor at 1.0. */
PB.Background = (() => {
  const C = PB.CONFIG, P = C.palette, W = C.view.w, H = C.view.h;
  const WALL_TOP = 42, FLOOR_TOP = 112;
  const ARCH_PERIOD = 96, ARCH_R = 22, ARCH_SPRING = 88, RING = 3;

  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const A = hex(a), B = hex(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  const R = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

  // pre-compute sky bands once
  const SKY = Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    return t < 0.55 ? mix(P.skyTop, P.skyMid, t / 0.55) : mix(P.skyMid, P.skyLow, (t - 0.55) / 0.45);
  });

  const halfAt = (y, r) => {
    if (y >= ARCH_SPRING) return r;
    const dy = ARCH_SPRING - y;
    return dy > r ? 0 : Math.floor(Math.sqrt(r * r - dy * dy));
  };

  function drawSky(ctx, cam, clock) {
    for (let i = 0; i < SKY.length; i++) R(ctx, SKY[i], 0, i * 8, W, 8);
    // sun with halo (very slow parallax)
    const sx = Math.round(236 - cam * 0.04), sy = 70;
    for (let r = 20; r > 0; r -= 2) {
      const c = r > 14 ? mix(P.skyLow, '#ffffff', 0.25) : r > 9 ? '#ffe9b0' : P.gold;
      for (let dy = -r; dy <= r; dy += 2) {
        const hw = Math.floor(Math.sqrt(r * r - dy * dy));
        R(ctx, c, sx - hw, sy + dy, hw * 2, 2);
      }
    }
    // distant palace domes + minarets (parallax 0.25)
    const off = -((cam * 0.25) % 180);
    for (let k = -1; k < 4; k++) {
      const bx = Math.round(off + k * 180 + 60);
      R(ctx, '#a4876e', bx - 2, 66, 4, 40);               // minaret
      R(ctx, '#a4876e', bx - 3, 64, 6, 3);
      for (let dy = 0; dy < 12; dy++) {                   // dome
        const hw = Math.floor(Math.sqrt(144 - (12 - dy) * (12 - dy)));
        R(ctx, '#b49478', bx + 40 - hw, 82 + dy, hw * 2, 1);
      }
      R(ctx, '#b49478', bx + 22, 94, 36, 18);
      R(ctx, P.turqDark, bx + 38, 78, 4, 4);
    }
    // dunes (parallax 0.45)
    for (let x = 0; x < W; x += 2) {
      const wx = x + cam * 0.45;
      const h1 = 10 + Math.sin(wx * 0.021) * 6 + Math.sin(wx * 0.057) * 2;
      R(ctx, '#caa263', x, FLOOR_TOP - h1, 2, h1);
      const h2 = 4 + Math.sin(wx * 0.033 + 2) * 4;
      R(ctx, '#b88b50', x, FLOOR_TOP - h2, 2, h2);
    }
  }

  function wallRow(ctx, y, holes, color) {
    let x = 0;
    for (const [a, b] of holes) {
      if (a > x) R(ctx, color, x, y, a - x, 1);
      x = Math.max(x, b);
    }
    if (x < W) R(ctx, color, x, y, W - x, 1);
  }

  function drawWall(ctx, cam, clock) {
    const first = Math.floor((cam - 40) / ARCH_PERIOD) - 1;
    const arches = [];
    for (let k = first; k < first + 6; k++) arches.push(Math.round(k * ARCH_PERIOD + ARCH_PERIOD / 2 - cam));

    // crenellations + cornice + frieze
    for (let x = -((cam) % 16) - 16; x < W; x += 16) { R(ctx, P.sandLight, x, 22, 9, 6); R(ctx, P.sandDark, x + 7, 22, 2, 6); }
    R(ctx, P.sandLight, 0, 28, W, 4); R(ctx, P.sandShadow, 0, 32, W, 1);
    for (let x = -((cam) % 10) - 10; x < W; x += 10) {
      R(ctx, P.turqDark, x, 33, 10, 9); R(ctx, P.turq, x + 1, 34, 8, 7);
      R(ctx, P.turqLight, x + 4, 35, 2, 5); R(ctx, P.turqLight, x + 2, 37, 6, 1); R(ctx, P.gold, x + 4, 37, 2, 1);
    }
    R(ctx, P.gold, 0, 42, W, 1);

    // wall body, arch holes left open (we see the far layer through them)
    for (let y = WALL_TOP + 1; y < FLOOR_TOP; y++) {
      const holes = [];
      for (const cx of arches) { const h = halfAt(y, ARCH_R); if (h > 0) holes.push([cx - h, cx + h]); }
      const shade = y > 100 ? P.sandDark : P.sand;
      wallRow(ctx, y, holes, (y % 8 === 0) ? P.sandDark : shade);
      // stone ring around each arch
      for (const cx of arches) {
        const outer = halfAt(y, ARCH_R + RING), inner = halfAt(y, ARCH_R);
        if (outer <= 0) continue;
        if (inner > 0) {
          R(ctx, P.sandLight, cx - outer, y, outer - inner, 1); R(ctx, P.sandLight, cx + inner, y, outer - inner, 1);
          R(ctx, P.sandShadow, cx - outer, y, 1, 1); R(ctx, P.sandShadow, cx + outer - 1, y, 1, 1);
        } else {
          R(ctx, P.sandLight, cx - outer, y, outer * 2, 1);
          R(ctx, P.turq, cx - 1, y, 3, 1);                // turquoise keystone
        }
      }
    }
    // pillars between arches + braziers
    const pFirst = Math.floor(cam / ARCH_PERIOD) - 1;
    for (let k = pFirst; k < pFirst + 5; k++) {
      const px = Math.round(k * ARCH_PERIOD - cam);
      R(ctx, P.sandLight, px - 7, WALL_TOP + 1, 14, FLOOR_TOP - WALL_TOP - 1);
      R(ctx, P.sand, px + 3, WALL_TOP + 1, 4, FLOOR_TOP - WALL_TOP - 1);
      R(ctx, P.sandShadow, px - 7, WALL_TOP + 1, 1, FLOOR_TOP - WALL_TOP - 1);
      R(ctx, P.turqDark, px - 9, WALL_TOP + 1, 18, 7); R(ctx, P.turq, px - 8, WALL_TOP + 2, 16, 4);
      R(ctx, P.gold, px - 9, WALL_TOP + 7, 18, 1);
      R(ctx, P.sandShadow, px - 9, FLOOR_TOP - 6, 18, 6); R(ctx, P.sandDark, px - 8, FLOOR_TOP - 5, 16, 3);
      if (((k % 2) + 2) % 2 === 0) brazier(ctx, px, FLOOR_TOP - 6, clock + k * 13);
    }
  }

  function brazier(ctx, x, baseY, clock) {
    R(ctx, P.sandShadow, x - 3, baseY - 8, 6, 8);
    R(ctx, P.gold, x - 6, baseY - 12, 12, 4); R(ctx, '#a07d2c', x - 5, baseY - 9, 10, 1);
    const f = Math.floor(clock / 4) % 3, fl = [0, 2, 1][f];
    R(ctx, P.fire, x - 4, baseY - 18 - fl, 8, 6 + fl); R(ctx, P.fireLight, x - 2, baseY - 20 - fl, 4, 7 + fl);
    R(ctx, '#fff3c0', x - 1, baseY - 16, 2, 4);
    ctx.globalAlpha = 0.10;
    R(ctx, P.fireLight, x - 20, baseY - 38, 40, 40); R(ctx, P.fireLight, x - 12, baseY - 30, 24, 28);
    ctx.globalAlpha = 1;
  }

  function drawFloor(ctx, cam) {
    R(ctx, P.sandShadow, 0, FLOOR_TOP, W, 1);
    R(ctx, '#d2b172', 0, FLOOR_TOP + 1, W, H - FLOOR_TOP);
    const bands = [112, 119, 127, 136, 146, 157, 169, 181];
    for (let b = 0; b < bands.length - 1; b++) {
      const y0 = bands[b], y1 = bands[b + 1], tile = 30 + b * 4;
      const off = ((cam % (tile * 2)) + tile * 2) % (tile * 2);
      for (let x = -tile * 2 - off + (b % 2) * tile; x < W + tile; x += tile) {
        if ((Math.round((x + off) / tile) + b) % 2 === 0) R(ctx, P.sand, x, y0 + 1, tile, y1 - y0 - 1);
        R(ctx, P.sandDark, x, y0 + 1, 1, y1 - y0 - 1);
      }
      R(ctx, P.sandDark, 0, y0, W, 1);
    }
    // turquoise skirting along the wall base
    for (let x = -((cam) % 12) - 12; x < W; x += 12) {
      R(ctx, P.turqDark, x, FLOOR_TOP + 1, 12, 4); R(ctx, P.turq, x + 1, FLOOR_TOP + 1, 10, 2);
      R(ctx, P.gold, x + 5, FLOOR_TOP + 2, 2, 1);
    }
    // darker foreground ledge under the lane
    R(ctx, P.sandShadow, 0, 169, W, 11);
    R(ctx, P.sandDark, 0, 168, W, 1);
  }

  return {
    draw(ctx, camX, clock) {
      const cam = Math.round(camX);
      drawSky(ctx, cam, clock);
      drawWall(ctx, cam, clock);
      drawFloor(ctx, cam);
    },
    FLOOR_TOP,
  };
})();
