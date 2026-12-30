/* ASCII DIMENSION - turns game state into 3D draw calls */
'use strict';
(() => {
  const G = AD.Game.prototype;
  const WHITE = [1, 1, 1], GOLD = [1, 0.78, 0.25], HOT = [1, 0.25, 0.65], DIM = [0.35, 0.25, 0.5], PURPLE = [0.65, 0.35, 1];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  function setLights(E, list, c) {
    list.sort((a, b) => ((a.x - c.tx) ** 2 + (a.z - c.tz) ** 2) - ((b.x - c.tx) ** 2 + (b.z - c.tz) ** 2));
    E.lightCol.fill(0); E.lights.fill(0);
    for (let i = 0; i < Math.min(8, list.length); i++) {
      E.lights.set([list[i].x, list[i].y, list[i].z], i * 3);
      E.lightCol.set(list[i].c, i * 3);
    }
  }
  function setBoxes(E, list) {
    for (let i = 0; i < 12; i++) {
      const b = list[i];
      if (b) {
        E.boxMin.set([b.x - b.w / 2, b.y - b.h / 2, b.z - b.d / 2], i * 3);
        E.boxMax.set([b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2], i * 3);
      } else { E.boxMin.set([999, -999, 999], i * 3); E.boxMax.set([999.1, -998.9, 999.1], i * 3); }
    }
  }

  G.render = function () {
    const E = this.engine, t = this.time, fx = this.fx;
    if (this.state === 'menu') this.drawMenuScene(); else this.drawLevel();
    const th = this.level ? this.level.theme : AD.themes[0];
    const c = this.cam;
    E.end({
      time: t, glitch: fx.glitch, fade: fx.fade, flash: fx.flash,
      rain: this.state === 'menu' ? 0.14 : th.rain, nebA: th.nebA, nebB: th.nebB,
      lookX: -c.yaw * 0.55, lookY: -c.pitch * 0.45 + (c.ty || 0) * 0.008
    });
  };

  G.fillParticles = function (color, cx, cy, cz, motes) {
    const E = this.engine, d = E.pData, t = this.time;
    let n = 0;
    const push = (x, y, z, r, g, b, s) => {
      if (n >= E.maxParticles) return;
      const o = n++ * 7;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = s;
    };
    for (const q of this.parts) {
      const k = 0.35 + 0.65 * q.life / q.max;
      push(q.x, q.y, q.z, q.c[0] * k, q.c[1] * k, q.c[2] * k, q.size * k * 1.4);
    }
    /* drifting atmosphere, wrapped around the viewer */
    const wrap = (v, c, s) => ((((v - c) % s) + s * 1.5) % s) - s / 2 + c;
    for (let i = 0; i < motes; i++) {
      const a = i * 12.9898, b = i * 78.233;
      const x = wrap(Math.sin(a) * 437 + Math.sin(t * 0.3 + i) * 0.8, cx, 36);
      const y = wrap(Math.sin(b) * 241 + t * (0.25 + (i % 5) * 0.1), cy, 22);
      const z = wrap(Math.cos(a + b) * 353, cz, 36);
      const c = i % 9 === 0 ? GOLD : i % 4 === 0 ? WHITE : color;
      const k = 0.35 + 0.25 * Math.sin(t * 2 + i);
      push(x, y, z, c[0] * k, c[1] * k, c[2] * k, 0.45);
    }
    return n;
  };

  /* the hero: a horned lantern spirit with a ringed body and two floating hands */
  G.drawHero = function (x, y, z, face, k, squash, run) {
    const E = this.engine, t = this.time;
    const body = this.skinColor(), trim = (AD.SKINS[AD.save.data.skin] || AD.SKINS[0]).b;
    const fx = -Math.sin(face), fz = -Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face);
    const w = k * (1 + squash * 0.5), h = k * (1 - squash);
    const part = (mesh, side, up, fwd, sx, sy, sz, col, emit, ry = face, tiltX = 0, tiltZ = 0) =>
      E.draw(mesh, x + (rx * side + fx * fwd) * w, y + up * h, z + (rz * side + fz * fwd) * w, sx * w, sy * h, sz * w, ry, tiltX, tiltZ, col, emit, 0);

    /* tail, spine and ribs */
    part('pyramid', 0, 0.16, 0, 0.3, 0.34, 0.3, trim, 0.6, -t * 5, Math.PI);
    part('cube', 0, 0.68, 0, 0.14, 0.74, 0.14, [0.3, 0.2, 0.45], 0);
    [0.54, 0.78, 0.92].forEach((size, i) => {
      part('torus', Math.sin(t * 3 + i) * 0.015, 0.36 + i * 0.27, 0, size, size * 0.72, size, body, 0.3);
    });
    part('octa', 0, 0.72, 0.4, 0.22, 0.3, 0.16, trim, 0.9);

    /* head, visor and horns */
    part('ico', 0, 1.36, 0, 0.72, 0.66, 0.72, body, 0.28);
    part('cube', 0, 1.36, 0.34, 0.44, 0.13, 0.1, trim, 1);
    for (const s of [-1, 1]) part('pyramid', s * 0.27, 1.72, -0.02, 0.16, 0.46, 0.16, trim, 0.55, face, 0, s * -0.45);

    /* hands swing while running */
    for (const s of [-1, 1]) {
      const swing = Math.sin(t * 11) * 0.3 * run * s;
      part('octa', s * 0.82, 0.74 + Math.sin(t * 3 + s) * 0.07, swing, 0.27, 0.4, 0.27, body, 0.5, face + t * 2 * s);
    }
  };

  G.drawMenuScene = function () {
    const E = this.engine, t = this.time, c = this.cam;
    const tiles = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const r = Math.hypot(i, j);
      if (r > 3.4) continue;
      tiles.push({ x: i * 2.1, y: -3.6 + Math.sin(t * 1.4 - r * 1.2) * 0.45, z: j * 2.1, w: 1.8, h: 0.7, d: 1.8, r });
    }
    const orbit = [];
    for (let i = 0; i < 6; i++) {
      const a = t * 0.5 + i * 1.047;
      orbit.push({ x: Math.cos(a) * 5, y: 0.6 + Math.sin(a * 2 + i) * 1.2, z: Math.sin(a) * 5, c: i % 2 ? GOLD : PURPLE });
    }
    setLights(E, [{ x: 0, y: 0.6, z: 0, c: [0.5, 0.3, 0.9] }, ...orbit.map(o => ({ x: o.x, y: o.y, z: o.z, c: mix(o.c, [0, 0, 0], 0.25) }))], c);
    setBoxes(E, [{ x: 0, y: 0.6, z: 0, w: 0.8, h: 1.6, d: 0.8 }, ...orbit.map(o => ({ x: o.x, y: o.y, z: o.z, w: 0.6, h: 0.6, d: 0.6 }))]);
    E.begin(c, t);
    for (const s of tiles) E.draw('cube', s.x, s.y, s.z, s.w, s.h, s.d, 0, 0, 0, s.r < 0.5 ? GOLD : PURPLE, 0, 1);
    this.drawHero(0, -1.3, 0, Math.PI + Math.sin(t * 0.6) * 0.9, 2.5, 0, 0.15);
    E.draw('ring', 0, -2.9, 0, 4.6, 4.6, 4.6, t * 0.4, 0, 0, GOLD, 0.6, 0);
    for (const o of orbit) E.draw('octa', o.x, o.y, o.z, 0.8, 1.2, 0.8, t * 2, 0, 0, o.c, 0.25, 0);
    for (let i = 0; i < 3; i++) {
      const a = t * 1.7 + i * 2.09;
      this.spark(Math.cos(a) * 2.8, 0.6 + Math.sin(a * 1.3) * 1.5, Math.sin(a) * 2.8, 0, 0.4, 0, i ? PURPLE : GOLD, 1.1, 0.5);
    }
    E.particles(this.fillParticles(PURPLE, 0, 0, 0, 180));
  };

  G.drawLevel = function () {
    const E = this.engine, L = this.level, p = this.p, c = this.cam, t = this.time, th = L.theme;
    const near = (o, r = 62) => (o.x - c.tx) ** 2 + (o.z - c.tz) ** 2 < r * r;
    const skin = this.skinColor(), skinB = (AD.SKINS[AD.save.data.skin] || AD.SKINS[0]).b;
    const open = this.goalDone();

    /* lights */
    const lights = [{ x: p.x, y: p.y + 1.6, z: p.z, c: mix(skin, [0, 0, 0], 0.55) }];
    for (const it of L.items) {
      if (!near(it, 30)) continue;
      if (it.type === 'portal') lights.push({ x: it.x, y: it.y, z: it.z + 1, c: open ? [1.1, 0.8, 0.35] : [0.4, 0.15, 0.6] });
      else if (it.got) continue;
      else if (it.type === 'shard') lights.push({ x: it.x, y: it.y, z: it.z, c: [0.55, 0.4, 0.12] });
      else if (it.type === 'core') lights.push({ x: it.x, y: it.y, z: it.z, c: [0.9, 0.7, 0.2] });
      else if (it.type === 'bouncer') lights.push({ x: it.x, y: it.y + 0.8, z: it.z, c: [0.7, 0.45, 0.1] });
    }
    setLights(E, lights, c);

    /* shadow casters: player first, then nearest solids */
    const casters = L.solids.filter(s => s.active && near(s, 24))
      .sort((a, b) => ((a.x - p.x) ** 2 + (a.y - p.y) ** 2 + (a.z - p.z) ** 2) - ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 + (b.z - p.z) ** 2))
      .slice(0, 11);
    setBoxes(E, [{ x: p.x, y: p.y + 0.65, z: p.z, w: 0.46, h: 0.6, d: 0.46 }, ...casters]);
    E.begin(c, t);

    /* platforms */
    for (const s of L.solids) {
      if (!near(s)) continue;
      if (s.type === 'bridge') {
        E.draw('cube', s.x, s.y, s.z, s.w, s.h, s.d, 0, 0, 0, s.active ? th.trim : DIM, s.active ? 0.05 : 0.7, s.active ? 1 : 2);
        continue;
      }
      if (!s.active) continue;
      let col = th.floor, x = s.x, z = s.z;
      if (s.type === 'move') col = mix(th.floor, th.trim, 0.65);
      if (s.type === 'crumble') {
        col = mix(th.floor, HOT, s.t >= 0 ? 0.8 : 0.35);
        if (s.t >= 0) { x += Math.sin(t * 70) * 0.07; z += Math.cos(t * 83) * 0.07; }
      }
      if (s.node !== undefined && s.node <= this.cp && s.node > 0) col = mix(th.floor, th.trim, 0.3);
      E.draw('cube', x, s.y, z, s.w, s.h, s.d, 0, 0, 0, col, 0, s.type === 'pillar' ? 0 : 1);
      if (s.node !== undefined) {
        E.draw('pyramid', s.x, s.y - 2.1, s.z, s.w * 0.55, 3.2, s.d * 0.55, t * 0.15, Math.PI, 0, th.deco, 0, 0);
        E.draw('octa', s.x, s.y - 4.6, s.z, 0.6, 0.9, 0.6, -t, 0, 0, th.trim, 0.5, 0);
      } else if (s.type === 'move') E.draw('ring', s.x, s.y - s.h / 2 - 0.35, s.z, 1.8, 1.8, 1.8, t * 2, 0, 0, th.trim, 0.7, 0);
    }

    /* scenery */
    for (const s of L.scenery) {
      if (!near(s, 70)) continue;
      const bob = Math.sin(t * 0.4 + s.a) * 0.6, a = s.a + t * s.v;
      if (th.scenery === 'towers') E.draw('cube', s.x, s.y - 6, s.z, s.s * 2, s.s * 11, s.s * 2, s.a, 0, 0, th.deco, 0, 1);
      else if (th.scenery === 'columns') {
        E.draw('cube', s.x, s.y - 4, s.z, s.s, s.s * 9, s.s, 0, 0, 0, th.deco, 0, 0);
        E.draw('octa', s.x, s.y + s.s * 2 + bob, s.z, s.s * 2, s.s * 2.4, s.s * 2, a, 0, 0, th.trim, 0.1, 0);
      } else if (th.scenery === 'crystals') E.draw('octa', s.x, s.y + bob * 2, s.z, s.s * 2.4, s.s * 6, s.s * 2.4, a, Math.sin(s.a) * 0.4, 0, th.deco, 0, 0);
      else E.draw('torus', s.x, s.y + bob, s.z, s.s * 5, s.s * 5, s.s * 5, a, a * 0.7, 0.4, th.deco, 0.05, 0);
    }

    /* items */
    for (const it of L.items) {
      if (!near(it)) continue;
      const b = Math.sin(t * 2.5 + it.phase) * 0.16;
      switch (it.type) {
        case 'shard':
          if (!it.got) E.draw('octa', it.x, it.y + b, it.z, 0.55, 0.85, 0.55, t * 2.2 + it.phase, 0, 0, GOLD, 0.4, 0);
          break;
        case 'core':
          if (!it.got) {
            E.draw('ico', it.x, it.y + b, it.z, 0.85, 0.85, 0.85, t * 1.5, t, 0, [1, 0.9, 0.45], 0.45, 0);
            E.draw('ring', it.x, it.y + b, it.z, 1.6, 1.6, 1.6, t, 1.2, t * 2, WHITE, 0.8, 0);
          }
          break;
        case 'life':
          if (!it.got) {
            E.draw('cube', it.x, it.y + b, it.z, 0.8, 0.27, 0.27, t * 2, 0, 0, WHITE, 0.55, 0);
            E.draw('cube', it.x, it.y + b, it.z, 0.27, 0.8, 0.27, t * 2, 0, 0, WHITE, 0.55, 0);
          }
          break;
        case 'bouncer': {
          const k = it.hitT ? Math.max(0, 1 - (t - it.hitT) * 3) : 0;
          E.draw('torus', it.x, it.y + 0.12 + k * 0.5, it.z, 2.2, 1.4, 2.2, t, 0, 0, GOLD, 0.45 + k * 0.5, 0);
          E.draw('pyramid', it.x, it.y + 0.35 + Math.abs(b), it.z, 0.6, 0.6, 0.6, -t * 2, 0, 0, GOLD, 0.6, 0);
          break;
        }
        case 'terminal':
          E.draw('cube', it.x, it.y - 0.65, it.z, 0.6, 0.9, 0.6, 0, 0, 0, th.floor, 0, 1);
          E.draw('octa', it.x, it.y + 0.3 + b, it.z, 0.7, 0.9, 0.7, t * (it.got ? 6 : 1.5), 0, 0, it.got ? WHITE : HOT, 0.6, 0);
          E.draw('ring', it.x, it.y + 0.3 + b, it.z, 1.4, 1.4, 1.4, t, 0.5, t * (it.got ? 4 : 1), it.got ? GOLD : HOT, 0.7, 0);
          break;
        case 'beacon': {
          const col = it.got ? GOLD : DIM;
          E.draw('pyramid', it.x + 2.2, it.y + 1.3, it.z - 2.2, 0.8, 2.6, 0.8, 0, 0, 0, it.got ? GOLD : PURPLE, it.got ? 0.6 : 0.1, 0);
          E.draw('ring', it.x, it.y + 0.15, it.z, 2.8, 2.8, 2.8, t, 0, 0, col, 0.8, 0);
          E.draw('octa', it.x, it.y + 2.6 + b, it.z, 0.6, 0.8, 0.6, t * 2, 0, 0, col, it.got ? 0.9 : 0.3, 0);
          if (it.got) E.draw('cube', it.x + 2.2, it.y + 10, it.z - 2.2, 0.16, 15, 0.16, t, 0, 0, GOLD, 0.9, 2);
          break;
        }
        case 'portal': {
          const col = open ? GOLD : [0.45, 0.25, 0.7], v = open ? 2.6 : 0.5;
          E.draw('torus', it.x, it.y, it.z, 3.6, 3.6, 3.6, 0, Math.PI / 2, t * v * 0.4, col, open ? 0.25 : 0, 0);
          E.draw('ring', it.x, it.y, it.z, 2.9, 2.9, 2.9, Math.sin(t) * 0.7, Math.PI / 2, -t * v, WHITE, open ? 0.7 : 0.15, 0);
          E.draw('ico', it.x, it.y, it.z, open ? 1.3 : 0.8, open ? 1.3 : 0.8, open ? 1.3 : 0.8, t * v, t * v * 0.6, 0, open ? WHITE : DIM, open ? 0.5 : 0.1, open ? 2 : 0);
          if (open && Math.random() < 0.5) {
            const a = Math.random() * 6.283;
            this.spark(it.x + Math.cos(a) * 2.4, it.y + Math.sin(a) * 2.4, it.z, -Math.cos(a) * 3, -Math.sin(a) * 3, 0, Math.random() < 0.5 ? GOLD : WHITE, 0.7, 0.45);
          }
          break;
        }
      }
    }

    /* sentinels */
    for (const e of L.sentinels) {
      if (!e.alive || !near(e)) continue;
      E.draw('ico', e.x, e.y, e.z, 1.0, 1.0, 1.0, t * 2, t * 1.3, 0, HOT, 0.15, 0);
      E.draw('ring', e.x, e.y, e.z, 1.7, 1.7, 1.7, t * 3, 0.35, t, WHITE, 0.6, 0);
      for (let i = 0; i < 4; i++) {
        const a = t * 2.5 + i * Math.PI / 2;
        E.draw('pyramid', e.x + Math.cos(a) * 0.65, e.y, e.z + Math.sin(a) * 0.65, 0.26, 0.45, 0.26, -a, 0, -Math.PI / 2, [1, 0.6, 0.8], 0.3, 0);
      }
    }

    /* hazards */
    for (const h of L.hazards) {
      if (!near(h)) continue;
      if (h.type === 'spinner') {
        for (let k = 0; k < h.arms; k++) {
          const a = h.angle + k * Math.PI / h.arms;
          E.draw('cube', h.x, h.y + 0.55, h.z, h.len * 2, 0.28, 0.28, -a, 0, 0, HOT, 0.75, 0);
          for (const s of [-1, 1]) {
            E.draw('octa', h.x + Math.cos(a) * h.len * s, h.y + 0.55, h.z + Math.sin(a) * h.len * s, 0.6, 0.6, 0.6, t * 5, 0, 0, WHITE, 0.8, 0);
          }
        }
        E.draw('octa', h.x, h.y + 2.1, h.z, 0.8, 1, 0.8, t * 3, 0, 0, HOT, 0.6, 0);
      } else if (h.type === 'spikes') {
        const rise = h.up ? 0.34 : h.warn ? 0.02 + Math.abs(Math.sin(t * 25)) * 0.08 : -0.05;
        const alongX = h.w > h.d;
        for (let i = 0; i < 6; i++) {
          const o = (i - 2.5) * 0.7;
          for (const r of [-0.32, 0.32]) {
            E.draw('pyramid', h.x + (alongX ? o : r), h.y + rise, h.z + (alongX ? r : o), 0.42, 0.7, 0.42, 0, 0, 0, h.up ? WHITE : h.warn ? GOLD : HOT, h.up || h.warn ? 0.45 : 0.1, 0);
          }
        }
      } else {
        const alongX = h.w > h.d, half = (alongX ? h.w : h.d) / 2;
        for (const s of [-1, 1]) {
          E.draw('cube', h.x + (alongX ? half * s : 0), h.y + 1.9, h.z + (alongX ? 0 : half * s), 0.3, 3.8, 0.3, 0, 0, 0, th.trim, 0.2, 0);
        }
        if (h.up || (h.warn && Math.sin(t * 40) > 0.3)) {
          for (let k = 0; k < 6; k++) E.draw('cube', h.x, h.y + 0.35 + k * 0.64, h.z, alongX ? half * 2 : 0.09, h.up ? 0.12 : 0.04, alongX ? 0.09 : half * 2, 0, 0, 0, k % 2 ? HOT : [1, 0.6, 0.85], 0.95, 0);
        }
      }
    }

    /* player */
    const blink = p.inv > 0 && this.state === 'play' && Math.sin(t * 40) > 0.4 && this.hits > 0;
    if (this.state !== 'dying' && !(this.state === 'over' && this.hp <= 0)) {
      /* landing marker under the player */
      let ground = -Infinity;
      for (const s of L.solids) if (s.active && Math.abs(p.x - s.x) < s.w / 2 && Math.abs(p.z - s.z) < s.d / 2 && s.y + s.h / 2 <= p.y + 0.05) ground = Math.max(ground, s.y + s.h / 2);
      if (ground > -Infinity && this.state === 'play' && !p.ground) E.draw('ring', p.x, ground + 0.06, p.z, 1.15, 1.15, 1.15, 0, 0, 0, WHITE, 1, 0);
      if (!blink) {
        const run = p.ground ? Math.min(1, Math.hypot(p.vx, p.vz) / 6) : 0.4;
        this.drawHero(p.x, p.y + (p.ground ? Math.sin(t * 5) * 0.04 : 0), p.z, p.face + p.spin, 1.25, p.squash, run);
      }
    }
    E.particles(this.fillParticles(th.mote, c.tx, c.ty, c.tz, E.detail === 'low' ? 60 : 130));
  };
})();
