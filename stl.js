/* TrailsNTales · turning a 3D miniature (.stl) into token pictures, all in the browser.
   STLR.parse(arrayBuffer) reads binary or text STL; STLR.render(model, opts) draws it shaded onto a canvas. */
(function () {
  'use strict';
  function parse(buf) {
    const dv = new DataView(buf), n0 = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    let pos;
    if (buf.byteLength >= 84 && 84 + n0 * 50 === buf.byteLength) { // binary
      pos = new Float32Array(n0 * 9);
      for (let i = 0, o = 84; i < n0; i++, o += 50) for (let k = 0; k < 9; k++) pos[i * 9 + k] = dv.getFloat32(o + 12 + k * 4, true);
    } else { // text
      const txt = new TextDecoder().decode(new Uint8Array(buf)), re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g, v = []; let m;
      while ((m = re.exec(txt))) v.push(+m[1], +m[2], +m[3]);
      if (!v.length || v.length % 9) throw new Error('not an stl');
      pos = new Float32Array(v);
    }
    const n = pos.length / 9; if (!n) throw new Error('empty');
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const a = pos[i + k]; if (a < mn[k]) mn[k] = a; if (a > mx[k]) mx[k] = a; }
    return { pos, n, mn, mx };
  }
  const FIN = { stone: [143, 138, 128, 0], bronze: [176, 122, 58, .55], bone: [216, 207, 181, .1], grey: [167, 169, 171, .15], iron: [120, 124, 130, .45] };
  const hex = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [150, 150, 150]; const v = parseInt(m[1], 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
  // opts: { w, h, view: 'top'|'front', yaw (degrees), stand: 'z'|'y'|'-y'|'x', flip, finish, color, ss (supersample) }
  function render(M, o) {
    const W = o.w, H = o.h, ss = o.ss || 2, SW = W * ss, SH = H * ss;
    const c = [(M.mn[0] + M.mx[0]) / 2, (M.mn[1] + M.mx[1]) / 2, (M.mn[2] + M.mx[2]) / 2];
    // stand the model up: which of its axes points up
    const st = o.stand || 'z', up = v => st === 'y' ? [v[0], -v[2], v[1]] : st === '-y' ? [v[0], v[2], -v[1]] : st === 'x' ? [v[2], v[1], -v[0]] : v;
    const fl = v => o.flip ? [v[0], -v[1], -v[2]] : v;
    const yaw = (o.yaw || 0) * Math.PI / 180, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const pitch = o.view === 'top' ? Math.PI / 2 : (o.pitch || 8) * Math.PI / 180, cp = Math.cos(pitch), sp = Math.sin(pitch);
    // world (z up) to view: screen x right, screen y down, depth toward the viewer
    const tf = v => { let p = fl(up([v[0] - c[0], v[1] - c[1], v[2] - c[2]])); const x = p[0] * cy - p[1] * sy, y = p[0] * sy + p[1] * cy, z = p[2];
      return [x, -(z * cp + y * sp), -y * cp + z * sp]; };
    const n = M.n, P = M.pos, V = new Float32Array(n * 9);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n * 3; i++) { const q = tf([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); V[i * 3] = q[0]; V[i * 3 + 1] = q[1]; V[i * 3 + 2] = q[2]; if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    const mg = o.view === 'top' ? .06 : .04, sc = Math.min(SW * (1 - 2 * mg) / Math.max(1e-6, x1 - x0), SH * (1 - 2 * mg) / Math.max(1e-6, y1 - y0));
    const ox = SW / 2 - (x0 + x1) / 2 * sc, oy = o.view === 'top' ? SH / 2 - (y0 + y1) / 2 * sc : SH * (1 - mg) - y1 * sc; // upright figures stand on the bottom edge
    const zb = new Float32Array(SW * SH).fill(-Infinity), col = new Uint8ClampedArray(SW * SH * 4);
    const f = FIN[o.finish] || null, base = f ? f.slice(0, 3) : hex(o.color), spec = f ? f[3] : .2;
    const L = [-.45, -.6, .66], Ln = Math.hypot(...L), lx = L[0] / Ln, ly = L[1] / Ln, lz = L[2] / Ln;
    for (let t = 0; t < n; t++) {
      const a = t * 9, ax = V[a] * sc + ox, ay = V[a + 1] * sc + oy, az = V[a + 2], bx = V[a + 3] * sc + ox, by = V[a + 4] * sc + oy, bz = V[a + 5], qx = V[a + 6] * sc + ox, qy = V[a + 7] * sc + oy, qz = V[a + 8];
      const area = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax); if (Math.abs(area) < 1e-9) continue;
      // face normal in view space, turned toward the viewer (STL windings aren't always tidy)
      const ux = V[a + 3] - V[a], uy = V[a + 4] - V[a + 1], uz = bz - az, vx = V[a + 6] - V[a], vy = V[a + 7] - V[a + 1], vz = qz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const dif = Math.max(0, nx * lx + ny * ly + nz * lz), hz = lz + 1, hl = Math.hypot(lx, ly, hz), sp2 = Math.pow(Math.max(0, (nx * lx + ny * ly + nz * hz) / hl), 24) * spec;
      const k = .32 + .78 * dif + .18 * nz * nz, r = Math.min(255, base[0] * k + 255 * sp2), g = Math.min(255, base[1] * k + 235 * sp2), b = Math.min(255, base[2] * k + 205 * sp2);
      const minX = Math.max(0, Math.floor(Math.min(ax, bx, qx))), maxX = Math.min(SW - 1, Math.ceil(Math.max(ax, bx, qx))), minY = Math.max(0, Math.floor(Math.min(ay, by, qy))), maxY = Math.min(SH - 1, Math.ceil(Math.max(ay, by, qy)));
      if (minX > maxX || minY > maxY) continue;
      const ia = 1 / area;
      for (let y = minY; y <= maxY; y++) { const py = y + .5;
        for (let x = minX; x <= maxX; x++) { const px = x + .5;
          const w0 = ((bx - px) * (qy - py) - (by - py) * (qx - px)) * ia, w1 = ((qx - px) * (ay - py) - (qy - py) * (ax - px)) * ia, w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * az + w1 * bz + w2 * qz, i = y * SW + x; if (z <= zb[i]) continue; zb[i] = z; const j = i * 4; col[j] = r; col[j + 1] = g; col[j + 2] = b; col[j + 3] = 255; } }
    }
    // dark edges where the depth jumps, like the shadow in a miniature's creases
    const span = Math.max(1e-6, (x1 - x0)) * .012;
    for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) { const i = y * SW + x; if (zb[i] === -Infinity) continue; const z = zb[i];
      let e = 0; for (const d of [-1, 1, -SW, SW]) { const z2 = zb[i + d]; if (z2 === -Infinity || z - z2 > span) e++; }
      if (e) { const j = i * 4, k = 1 - Math.min(.55, e * .16); col[j] *= k; col[j + 1] *= k; col[j + 2] *= k; } }
    const big = document.createElement('canvas'); big.width = SW; big.height = SH; big.getContext('2d').putImageData(new ImageData(col, SW, SH), 0, 0);
    const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, W, H);
    return out;
  }
  window.STLR = { parse, render, FIN };
})();
