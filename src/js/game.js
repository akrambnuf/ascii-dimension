/* ASCII DIMENSION - simulation, collision, rules and scene drawing */
'use strict';
AD.SKINS = [
  { name: 'AMETHYST', stars: 0, a: [1.0, 0.9, 1.0], b: [1.0, 0.76, 0.25] },
  { name: 'AURUM', stars: 6, a: [1.0, 0.76, 0.25], b: [1.0, 1.0, 1.0] },
  { name: 'ORCHID', stars: 14, a: [1.0, 0.45, 0.95], b: [1.0, 1.0, 1.0] },
  { name: 'PRISM', stars: 26, a: null, b: [1.0, 1.0, 1.0] }
];

AD.Game = class {
  constructor(engine) {
    this.engine = engine;
    this.input = { mx: 0, my: 0, lookX: 0, lookY: 0, jump: false, dash: false };
    this.cam = { x: 0, y: 6, z: 12, tx: 0, ty: 1, tz: 0, yaw: 0, pitch: 0.42 };
    this.parts = [];
    this.state = 'menu';
    this.time = 0;
    this.fx = { glitch: 0, flash: [0, 0, 0], shake: 0, fade: 0 };
  }

  /* ---------- level lifecycle ---------- */
  start(index, run) {
    const L = this.level = AD.generate(index, run ? run.seed : 0);
    this.run = run || null;
    const n = L.nodes[0];
    this.p = { x: n.x, y: n.y + 0.01, z: n.z + 1.5, vx: 0, vy: 0, vz: 0, face: 0, ground: n.solid, coyote: 0, jumpBuf: 0, air: 1, dashT: 0, dashCd: 0, inv: 1, squash: 0, spin: 0 };
    this.cp = 0;
    this.score = run ? run.score : 0;
    this.startScore = this.score;
    this.hp = run ? Math.min(5, run.hp + 1) : 5;
    Object.assign(this, { shards: 0, cores: 0, kills: 0, beacons: 0, hits: 0, combo: 0, comboT: 0, elapsed: 0, portalOpen: false, lockMsg: 0, lastLook: 99, endT: 0 });
    this.parts.length = 0;
    this.cam.yaw = 0; this.cam.pitch = 0.42;
    this.cam.tx = this.p.x; this.cam.ty = this.p.y + 1.3; this.cam.tz = this.p.z;
    this.state = 'play';
    this.fx.fade = 0; this.fx.glitch = 0.8;
    AD.audio.mode('game', L.theme.key);
  }

  toMenu() {
    this.state = 'menu';
    this.level = null;
    this.parts.length = 0;
    this.fx.fade = 0; this.fx.glitch = 0.5;
    AD.audio.mode('menu', 45);
  }

  progress() {
    const L = this.level, last = L.nodes.length - 1;
    let f = this.cp / last;
    if (this.cp < last) {
      const a = L.nodes[this.cp], b = L.nodes[this.cp + 1];
      const vx = b.x - a.x, vz = b.z - a.z;
      f += AD.clamp(((this.p.x - a.x) * vx + (this.p.z - a.z) * vz) / (vx * vx + vz * vz), 0, 0.95) / last;
    }
    return f;
  }

  goalDone() {
    const L = this.level;
    return this.shards >= L.need && this.kills >= L.needKills && (L.goal !== 'beacons' || this.beacons >= L.totalBeacons);
  }

  missing() {
    const L = this.level, m = [];
    if (this.shards < L.need) m.push(`${L.need - this.shards} more shards`);
    if (this.kills < L.needKills) m.push(`${L.needKills - this.kills} more sentinels`);
    if (L.goal === 'beacons' && this.beacons < L.totalBeacons) m.push(`${L.totalBeacons - this.beacons} more beacons`);
    return m.join(' + ');
  }

  /* ---------- effects ---------- */
  burst(x, y, z, color, n, speed = 4, grav = 6, life = 0.8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = speed * (0.35 + Math.random() * 0.65), r = Math.sqrt(1 - b * b);
      this.spark(x, y, z, Math.cos(a) * r * s, b * s + speed * 0.25, Math.sin(a) * r * s, color, life * (0.5 + Math.random() * 0.7), 0.3 + Math.random() * 0.3, grav);
    }
  }
  spark(x, y, z, vx, vy, vz, color, life, size, grav = 0) {
    if (this.parts.length >= this.engine.maxParticles) this.parts.shift();
    this.parts.push({ x, y, z, vx, vy, vz, c: color, life, max: life, size, grav });
  }
  flash(r, g, b) { this.fx.flash[0] = r; this.fx.flash[1] = g; this.fx.flash[2] = b; }
  buzz(ms) { if (AD.save.data.settings.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* unsupported */ } } }
  addScore(n, label) { this.score += n; AD.ui.popup(label || '+' + n); }

  hurt(fell) {
    const p = this.p;
    if (!fell && p.inv > 0) return;
    this.hp--; this.hits++; this.combo = 0;
    this.fx.glitch = 1; this.fx.shake = 0.5; this.flash(0.35, 0.02, 0.22);
    AD.audio.play('hit'); this.buzz(80);
    this.burst(p.x, p.y + 0.6, p.z, [1, 0.3, 0.7], 30, 6);
    p.inv = 1.6;
    if (this.hp <= 0) { this.state = 'dying'; this.endT = 1.1; return; }
    if (fell) this.respawn();
    else { p.vy = 7; p.vx *= -0.6; p.vz *= -0.6; p.ground = null; }
  }

  respawn() {
    const p = this.p, n = this.level.nodes[this.cp];
    Object.assign(p, { x: n.x, y: n.y + 1.5, z: n.z, vx: 0, vy: 0, vz: 0, ground: null, dashT: 0, air: 1 });
    if (this.cp === 0) p.z += 1.5;
    this.cam.tx = p.x; this.cam.ty = p.y + 1.3; this.cam.tz = p.z;
    this.cam.yaw = this.pathYaw();
    this.burst(p.x, p.y, p.z, this.level.theme.trim, 24, 3, 0);
  }

  pathYaw() {
    const n = this.level.nodes[this.cp];
    return n.h === 1 ? -Math.PI / 2 : n.h === 2 ? Math.PI / 2 : 0;
  }

  /* ---------- fixed step simulation ---------- */
  step(dt) {
    this.time += dt;
    if (this.state === 'play') this.simulate(dt);
    else if (this.state === 'dying' || this.state === 'winning') {
      this.endT -= dt;
      if (this.state === 'winning') {
        const p = this.p;
        p.spin += dt * 14; p.squash = -0.3;
        p.y += dt * 1.5;
      }
      if (this.endT <= 0) {
        if (this.state === 'dying') { this.state = 'over'; AD.audio.play('lose'); AD.ui.gameOver(); }
        else { this.state = 'over'; this.finish(); }
      }
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life -= dt;
      if (q.life <= 0) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      q.vy -= q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    }
  }

  updateWorld(dt) {
    const L = this.level, t = this.elapsed;
    const ease = x => x * x * (3 - 2 * x);
    for (const s of L.solids) {
      if (s.type === 'move') {
        const u = (t / s.period + s.phase) % 1;
        const k = u < 0.15 ? 0 : u < 0.5 ? ease((u - 0.15) / 0.35) : u < 0.65 ? 1 : 1 - ease((u - 0.65) / 0.35);
        const x = s.ox + s.ax * k, y = s.oy + s.ay * k, z = s.oz + s.az * k;
        s.dx = x - s.x; s.dy = y - s.y; s.dz = z - s.z; s.x = x; s.y = y; s.z = z;
      } else if (s.type === 'crumble' && s.t >= 0) {
        s.t += dt;
        if (s.t > 0.65 && s.active) { s.active = false; this.burst(s.x, s.y, s.z, L.theme.floor, 14, 2, 9); AD.audio.play('crumble'); }
        if (s.t > 3.5) { s.t = -1; s.active = true; }
      }
    }
    for (const it of L.items) if (it.ride) { it.x = it.ride.x; it.y = it.ride.y + it.up; it.z = it.ride.z; }
    for (const h of L.hazards) {
      if (h.type === 'spinner') h.angle += h.speed * dt;
      else {
        const u = (t / h.period + h.phase) % 1;
        h.up = u > 0.55; h.warn = u > 0.38 && !h.up;
      }
    }
    const p = this.p;
    for (const e of L.sentinels) {
      if (!e.alive) continue;
      e.a += e.speed * dt;
      let gx = e.cx + Math.cos(e.a) * e.r, gz = e.cz + Math.sin(e.a) * e.r, k = 6;
      if (e.chase && Math.abs(p.x - e.cx) < 5.5 && Math.abs(p.z - e.cz) < 5.5 && Math.abs(p.y + 0.75 - e.y) < 2.5) { gx = p.x; gz = p.z; k = 0.55; }
      e.x = AD.damp(e.x, gx, k, dt); e.z = AD.damp(e.z, gz, k, dt);
    }
  }

  simulate(dt) {
    const L = this.level, p = this.p, I = this.input;
    this.elapsed += dt;
    this.updateWorld(dt);
    p.inv = Math.max(0, p.inv - dt); p.dashCd -= dt; this.comboT -= dt; this.lockMsg -= dt;
    if (this.comboT <= 0) this.combo = 0;
    p.squash = AD.damp(p.squash, 0, 10, dt);

    /* ride the platform underfoot */
    if (p.ground) { p.x += p.ground.dx; p.y += p.ground.dy; p.z += p.ground.dz; if (!p.ground.active) p.ground = null; }

    /* camera-relative movement */
    const sy = Math.sin(this.cam.yaw), cy = Math.cos(this.cam.yaw);
    let wx = I.mx * cy - I.my * sy, wz = -I.mx * sy - I.my * cy;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    if (wl > 0.12) p.face = AD.dampAngle(p.face, Math.atan2(-wx, -wz), 14, dt);

    p.coyote = p.ground ? 0.13 : p.coyote - dt;
    if (p.ground) p.air = 1;
    if (I.jump) { p.jumpBuf = 0.14; I.jump = false; }
    p.jumpBuf -= dt;
    if (p.jumpBuf > 0) {
      if (p.coyote > 0) { p.vy = 9.2; p.coyote = 0; p.jumpBuf = 0; p.ground = null; p.squash = -0.35; AD.audio.play('jump'); this.burst(p.x, p.y, p.z, [0.7, 0.55, 1], 8, 2); }
      else if (p.air > 0) { p.vy = 8.6; p.air--; p.jumpBuf = 0; p.squash = -0.35; p.spin = 6.283; AD.audio.play('djump'); this.burst(p.x, p.y, p.z, [1, 0.85, 0.4], 14, 3); }
    }
    if (I.dash) {
      I.dash = false;
      if (p.dashCd <= 0) {
        p.dashT = 0.18; p.dashCd = 0.85; p.ground = null;
        const dx = wl > 0.12 ? wx : -Math.sin(p.face), dz = wl > 0.12 ? wz : -Math.cos(p.face), l = Math.hypot(dx, dz) || 1;
        p.vx = dx / l * 16; p.vz = dz / l * 16; p.face = Math.atan2(-p.vx, -p.vz);
        AD.audio.play('dash'); this.fx.shake = Math.max(this.fx.shake, 0.12);
      }
    }
    if (p.dashT > 0) {
      p.dashT -= dt; p.vy = 0;
      this.spark(p.x, p.y + 0.6, p.z, 0, 0, 0, this.skinColor(), 0.35, 0.8);
      if (p.dashT <= 0) { p.vx *= 0.4; p.vz *= 0.4; }
    } else {
      const k = p.ground ? 16 : 7;
      p.vx = AD.damp(p.vx, wx * 6.2, k, dt); p.vz = AD.damp(p.vz, wz * 6.2, k, dt);
      p.vy = Math.max(-24, p.vy - 23 * dt);
    }
    p.spin = Math.max(0, p.spin - dt * 16);

    this.collide(dt);
    this.interact(dt);
    if (this.state !== 'play') return;

    const floor = L.nodes[this.cp].y, next = L.nodes[Math.min(this.cp + 1, L.nodes.length - 1)].y;
    if (p.y < Math.min(floor, next) - 11) this.hurt(true);
    if (p.ground && Math.random() < dt * 14 && wl > 0.3) this.spark(p.x, p.y + 0.1, p.z, 0, 0.6, 0, this.skinColor(), 0.4, 0.3);
  }

  collide(dt) {
    const p = this.p, R = 0.34, H = 1.15, solids = this.level.solids;
    const hit = s => s.active && p.x + R > s.x - s.w / 2 && p.x - R < s.x + s.w / 2 && p.z + R > s.z - s.d / 2 && p.z - R < s.z + s.d / 2 && p.y + H > s.y - s.h / 2 && p.y < s.y + s.h / 2 - 0.001;
    for (const axis of ['x', 'z']) {
      const v = axis === 'x' ? 'vx' : 'vz', size = axis === 'x' ? 'w' : 'd';
      p[axis] += p[v] * dt;
      for (const s of solids) {
        if (!hit(s)) continue;
        const top = s.y + s.h / 2;
        if (top - p.y < 0.42) { p.y = top; continue; }            /* step up small ledges */
        const dir = p[axis] < s[axis] ? -1 : 1;
        p[axis] = s[axis] + dir * (s[size] / 2 + R + 0.001);
        p[v] = 0;
      }
    }
    const oldY = p.y, wasGround = p.ground;
    p.y += p.vy * dt;
    let ground = null;
    for (const s of solids) {
      if (!s.active) continue;
      if (p.x + R <= s.x - s.w / 2 || p.x - R >= s.x + s.w / 2 || p.z + R <= s.z - s.d / 2 || p.z - R >= s.z + s.d / 2) continue;
      const top = s.y + s.h / 2, bottom = s.y - s.h / 2;
      if (p.vy <= 0 && p.y <= top + 0.02 && oldY >= top - Math.abs(s.dy) - 0.08) { p.y = top; ground = s; }
      else if (p.vy > 0 && p.y + H > bottom && oldY + H <= bottom + 0.1) { p.y = bottom - H; p.vy = 0; }
    }
    if (ground) {
      if (!wasGround && p.vy < -6) { p.squash = Math.min(0.45, -p.vy * 0.025); AD.audio.play('land'); this.burst(p.x, p.y + 0.05, p.z, this.level.theme.floor, 10, 2.2, 3, 0.4); }
      p.vy = 0;
      if (ground.type === 'crumble' && ground.t < 0) ground.t = 0;
      if (ground.node !== undefined && ground.node > this.cp) {
        this.cp = ground.node;
        AD.ui.toast('CHECKPOINT ' + this.cp + '/' + (this.level.nodes.length - 1));
        this.burst(p.x, p.y + 0.2, p.z, this.level.theme.trim, 20, 3, 2);
      }
    }
    p.ground = ground;
  }

  interact(dt) {
    const L = this.level, p = this.p, py = p.y + 0.6;
    for (const it of L.items) {
      if (it.got) continue;
      const d = Math.hypot(p.x - it.x, py - it.y, p.z - it.z);
      switch (it.type) {
        case 'shard':
          if (d < 1.05) {
            it.got = true; this.shards++; this.combo++; this.comboT = 2.6;
            const mult = Math.min(5, 1 + Math.floor((this.combo - 1) / 3));
            this.addScore(100 * mult, mult > 1 ? `+${100 * mult} x${mult}` : '+100');
            AD.audio.play('shard', this.combo);
            this.burst(it.x, it.y, it.z, [1, 0.8, 0.3], 16, 4);
          }
          break;
        case 'core':
          if (d < 1.2) { it.got = true; this.cores++; this.addScore(500, 'GOLD CORE +500'); AD.audio.play('core'); this.flash(0.2, 0.14, 0.02); this.burst(it.x, it.y, it.z, [1, 0.95, 0.6], 40, 6); }
          break;
        case 'life':
          if (d < 1.1 && this.hp < 5) { it.got = true; this.hp++; AD.ui.popup('INTEGRITY +1'); AD.audio.play('core'); this.burst(it.x, it.y, it.z, [1, 1, 1], 24, 4); }
          break;
        case 'bouncer':
          if (Math.abs(p.x - it.x) < 1.1 && Math.abs(p.z - it.z) < 1.1 && p.y - it.y < 0.25 && p.y - it.y > -0.1 && p.vy <= 0) {
            p.vy = 16.5; p.ground = null; p.air = 1; p.squash = -0.5; it.hitT = this.time;
            AD.audio.play('bounce'); this.buzz(25); this.burst(it.x, it.y + 0.3, it.z, [1, 0.8, 0.3], 24, 5);
          }
          break;
        case 'terminal':
          if (Math.hypot(p.x - it.x, p.z - it.z) < 1.3 && Math.abs(p.y + 1.1 - it.y) < 1.5) {
            it.got = true; it.target.active = true; this.addScore(200, 'BRIDGE ONLINE +200');
            AD.audio.play('terminal'); this.fx.glitch = 0.5; this.flash(0.12, 0.05, 0.25);
            const b = it.target;
            for (let i = 0; i < 60; i++) this.spark(b.x + (Math.random() - 0.5) * b.w, b.y, b.z + (Math.random() - 0.5) * b.d, 0, 2 + Math.random() * 3, 0, L.theme.trim, 1.2, 0.5, 3);
          }
          break;
        case 'beacon':
          if (Math.hypot(p.x - it.x, p.z - it.z) < 1.5 && Math.abs(p.y - it.y) < 2) {
            it.got = true; this.beacons++; this.addScore(200, `BEACON ${this.beacons}/${L.totalBeacons}`);
            AD.audio.play('terminal'); this.flash(0.2, 0.14, 0.05); this.burst(it.x, it.y + 2, it.z, [1, 0.85, 0.4], 50, 7);
          }
          break;
        case 'portal':
          if (Math.hypot(p.x - it.x, p.z - it.z) < 1.5 && Math.abs(py - it.y) < 2.4) {
            if (this.goalDone()) {
              this.state = 'winning'; this.endT = 1.3; this.fx.glitch = 1; this.flash(0.4, 0.3, 0.5);
              AD.audio.play('win'); this.buzz(120);
              this.burst(it.x, it.y, it.z, [1, 0.85, 0.4], 120, 9, 1, 1.4);
              return;
            }
            if (this.lockMsg <= 0) { this.lockMsg = 3; AD.ui.toast('PORTAL LOCKED: need ' + this.missing()); AD.audio.play('back'); }
          }
          break;
      }
    }
    if (!this.portalOpen && this.goalDone()) { this.portalOpen = true; AD.ui.toast('>> PORTAL OPEN <<'); AD.audio.play('open'); }

    for (const e of L.sentinels) {
      if (!e.alive) continue;
      const dx = p.x - e.x, dz = p.z - e.z, dy = p.y - e.y;
      if (dx * dx + dz * dz < 0.85 && dy < 0.6 && dy > -1.45) {
        const stomp = p.vy < -1 && dy > -0.15;
        if (stomp || p.dashT > 0) {
          e.alive = false; this.kills++; this.addScore(250, 'PURGED +250');
          AD.audio.play('kill'); this.buzz(30); this.fx.shake = 0.25;
          this.burst(e.x, e.y, e.z, [1, 0.35, 0.8], 40, 6);
          if (stomp) { p.vy = 9; p.air = 1; }
        } else this.hurt(false);
      }
    }

    for (const h of L.hazards) {
      if (h.type === 'spinner') {
        if (p.y > h.y + 0.75 || p.y + 1.1 < h.y + 0.35) continue;
        for (let k = 0; k < h.arms; k++) {
          const a = h.angle + k * Math.PI / h.arms, ux = Math.cos(a), uz = Math.sin(a);
          const rx = p.x - h.x, rz = p.z - h.z;
          if (Math.abs(rx * ux + rz * uz) < h.len && Math.abs(rx * uz - rz * ux) < 0.42) this.hurt(false);
        }
      } else if (h.up) {
        const tall = h.type === 'laser' ? 3.7 : 0.7;
        if (Math.abs(p.x - h.x) < h.w / 2 + 0.25 && Math.abs(p.z - h.z) < h.d / 2 + 0.25 && p.y < h.y + tall && p.y + 1.1 > h.y) this.hurt(false);
      }
    }
  }

  finish() {
    const L = this.level;
    const time = this.elapsed;
    const stars = [true, this.shards >= L.totalShards, time <= L.par];
    const count = stars.filter(Boolean).length;
    const bonus = 1000 + Math.max(0, Math.round((L.par - time) * 20)) + this.hp * 200;
    this.score += bonus;
    const data = AD.save.data;
    let best = false;
    if (L.endless) {
      data.endlessDepth = Math.max(data.endlessDepth, L.depth);
      if (this.score > data.endlessBest) { data.endlessBest = this.score; best = true; }
    } else {
      const prev = data.levels[L.index] || { stars: 0, best: 0, time: 0 };
      best = this.score > prev.best;
      data.levels[L.index] = { stars: Math.max(prev.stars, count), best: Math.max(prev.best, this.score), time: prev.time ? Math.min(prev.time, time) : time };
      data.unlocked = Math.max(data.unlocked, Math.min(AD.levels.length, L.index + 2));
    }
    AD.save.write();
    AD.ui.complete({ stars, count, bonus, time, best });
  }

  /* ---------- camera ---------- */
  updateCamera(dt) {
    const c = this.cam, I = this.input, set = AD.save.data.settings;
    if (this.state === 'menu') {
      const t = this.time * 0.18;
      const portrait = this.engine.aspect < 1;
      c.x = Math.sin(t) * (portrait ? 13 : 11); c.z = Math.cos(t) * (portrait ? 13 : 11); c.y = 4 + Math.sin(t * 1.7);
      c.tx = 0; c.ty = portrait ? 0.4 : 1.2; c.tz = 0; c.yaw = t; c.pitch = 0.3;
      return;
    }
    const p = this.p;
    if (I.lookX || I.lookY) {
      c.yaw -= I.lookX * 0.0062 * set.sens;
      c.pitch = AD.clamp(c.pitch + I.lookY * 0.0042 * set.sens * (set.invertY ? -1 : 1), 0.08, 1.15);
      I.lookX = I.lookY = 0; this.lastLook = 0;
    }
    this.lastLook += dt;
    if (set.autoCam && this.lastLook > 2.2 && this.state === 'play') {
      c.yaw = AD.dampAngle(c.yaw, this.pathYaw(), 1.3, dt);
      c.pitch = AD.damp(c.pitch, 0.44, 0.8, dt);
    }
    c.tx = AD.damp(c.tx, p.x, 12, dt); c.tz = AD.damp(c.tz, p.z, 12, dt);
    c.ty = AD.damp(c.ty, p.y + 1.3, p.ground ? 6 : 4.5, dt);
    const dist = this.engine.aspect < 1 ? 8.2 : 7.4;
    this.fx.shake = Math.max(0, this.fx.shake - dt * 1.6);
    const sh = this.fx.shake;
    c.x = c.tx + Math.sin(c.yaw) * Math.cos(c.pitch) * dist + (Math.random() - 0.5) * sh;
    c.y = c.ty + Math.sin(c.pitch) * dist + (Math.random() - 0.5) * sh;
    c.z = c.tz + Math.cos(c.yaw) * Math.cos(c.pitch) * dist;
  }

  skinColor() {
    const s = AD.SKINS[AD.save.data.skin] || AD.SKINS[0];
    if (s.a) return s.a;
    const t = this.time * 1.5;
    return [0.65 + 0.35 * Math.sin(t), 0.65 + 0.35 * Math.sin(t + 2.1), 0.65 + 0.35 * Math.sin(t + 4.2)];
  }
};
