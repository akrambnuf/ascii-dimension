/* ASCII DIMENSION - math, random and save data */
'use strict';
const AD = window.AD = {};

AD.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
AD.lerp = (a, b, t) => a + (b - a) * t;
AD.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
AD.dampAngle = (a, b, k, dt) => {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * (1 - Math.exp(-k * dt));
};

/* seeded random (mulberry32) */
AD.rng = seed => {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => Math.floor(a + f() * (b - a + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
};

/* 4x4 matrices, column major */
AD.m4 = {
  perspective(o, fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    o.fill(0);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
    return o;
  },
  lookAt(o, ex, ey, ez, cx, cy, cz) {
    let zx = ex - cx, zy = ey - cy, zz = ez - cz;
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l;
    const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
    o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
    o[4] = 0; o[5] = yy; o[6] = zy; o[7] = 0;
    o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
    o[12] = -(xx * ex + xz * ez); o[13] = -(yx * ex + yy * ey + yz * ez);
    o[14] = -(zx * ex + zy * ey + zz * ez); o[15] = 1;
    return o;
  },
  mul(o, a, b) {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  /* translate * rotY * rotX * rotZ * scale */
  compose(o, px, py, pz, rx, ry, rz, sx, sy, sz) {
    const cx = Math.cos(rx), ax = Math.sin(rx), cy = Math.cos(ry), ay = Math.sin(ry), cz = Math.cos(rz), az = Math.sin(rz);
    o[0] = (cy * cz + ay * ax * az) * sx; o[1] = (cx * az) * sx; o[2] = (-ay * cz + cy * ax * az) * sx; o[3] = 0;
    o[4] = (-cy * az + ay * ax * cz) * sy; o[5] = (cx * cz) * sy; o[6] = (ay * az + cy * ax * cz) * sy; o[7] = 0;
    o[8] = (ay * cx) * sz; o[9] = (-ax) * sz; o[10] = (cy * cx) * sz; o[11] = 0;
    o[12] = px; o[13] = py; o[14] = pz; o[15] = 1;
    return o;
  }
};

/* persistent save data (works offline; silently falls back to memory) */
AD.save = (() => {
  const KEY = 'ascii-dimension-v1';
  const fresh = () => ({
    levels: {}, unlocked: 1, endlessBest: 0, endlessDepth: 0, skin: 0,
    settings: { sound: true, music: 0.6, sfx: 0.8, detail: 'medium', sens: 1, autoCam: true, invertY: false, haptics: true, fps: false }
  });
  let data = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') data = Object.assign(data, raw, { settings: Object.assign(data.settings, raw.settings) });
  } catch (e) { /* storage unavailable */ }
  return {
    get data() { return data; },
    write() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } },
    reset() { const s = data.settings; data = fresh(); data.settings = s; this.write(); },
    totalStars() { return Object.values(data.levels).reduce((n, l) => n + (l.stars || 0), 0); },
    totalScore() { return Object.values(data.levels).reduce((n, l) => n + (l.best || 0), 0) + data.endlessBest; }
  };
})();
