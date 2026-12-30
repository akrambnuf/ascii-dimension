/* ASCII DIMENSION - level definitions and procedural generator */
'use strict';
AD.themes = [
  { name: 'NEON NEXUS', floor: [0.62, 0.36, 1.0], trim: [1.0, 0.78, 0.3], deco: [0.5, 0.25, 0.9], nebA: [0.35, 0.1, 0.65], nebB: [0.65, 0.35, 1.0], rain: 0.1, key: 45, scenery: 'towers', mote: [0.75, 0.5, 1.0] },
  { name: 'GOLDEN ARCHIVE', floor: [1.0, 0.72, 0.28], trim: [0.75, 0.5, 1.0], deco: [0.8, 0.55, 0.2], nebA: [0.45, 0.22, 0.05], nebB: [1.0, 0.75, 0.3], rain: 0.04, key: 48, scenery: 'columns', mote: [1.0, 0.8, 0.4] },
  { name: 'WHITE VOID', floor: [0.82, 0.8, 1.0], trim: [0.65, 0.4, 1.0], deco: [0.55, 0.55, 0.75], nebA: [0.2, 0.2, 0.45], nebB: [0.75, 0.7, 1.0], rain: 0.0, key: 43, scenery: 'crystals', mote: [0.95, 0.95, 1.0] },
  { name: 'SINGULARITY', floor: [0.85, 0.3, 0.95], trim: [1.0, 0.92, 0.75], deco: [0.65, 0.2, 0.75], nebA: [0.5, 0.05, 0.45], nebB: [0.45, 0.25, 1.0], rain: 0.16, key: 41, scenery: 'rings', mote: [1.0, 0.55, 0.95] }
];

AD.levels = [
  { name: 'BOOT SEQUENCE', theme: 0, segs: ['hop', 'hop', 'hop'], tip: 'Collect data shards, then enter the portal' },
  { name: 'DATA STREAM', theme: 0, segs: ['hop', 'mover', 'hop', 'bounce'], tip: 'Ride moving platforms. Gold pads launch you' },
  { name: 'PULSE GARDEN', theme: 1, segs: ['spikes', 'sidemove', 'hop', 'elevator'], tip: 'Spikes pulse. Watch the rhythm' },
  { name: 'SENTINEL YARD', theme: 1, segs: ['arena', 'hop', 'arena', 'mover'], goal: 'purge', tip: 'Stomp or dash into sentinels' },
  { name: 'LOCKED ARCHIVE', theme: 2, segs: ['switch', 'hop', 'crumble', 'switch'], tip: 'Terminals on side platforms build bridges' },
  { name: 'BEACON SPIRE', theme: 2, segs: ['bounce', 'elevator', 'spinner', 'hop', 'elevator'], goal: 'beacons', tip: 'Light every beacon to open the portal' },
  { name: 'FIREWALL', theme: 3, segs: ['lasers', 'spikes', 'crumble', 'lasers', 'spinner'], tip: 'Laser walls blink. Wait, then run' },
  { name: 'GHOST LATTICE', theme: 3, segs: ['crumble', 'sidemove', 'mover', 'crumble', 'arena', 'bounce'] },
  { name: 'ORBITAL FOUNDRY', theme: 0, segs: ['spinner', 'mover', 'elevator', 'spinner', 'sidemove', 'spikes'], goal: 'beacons' },
  { name: 'WARDEN GRID', theme: 1, segs: ['arena', 'lasers', 'arena', 'switch', 'spinner', 'arena'], goal: 'purge' },
  { name: 'FRACTAL STORM', theme: 2, segs: ['sidemove', 'crumble', 'bounce', 'lasers', 'mover', 'switch', 'spikes'] },
  { name: 'THE CORE', theme: 3, segs: ['spinner', 'crumble', 'arena', 'sidemove', 'lasers', 'elevator', 'switch', 'bounce'], goal: 'beacons', tip: 'The heart of the dimension' }
];

AD.generate = (index, seed) => {
  const endless = index < 0;
  const depth = endless ? -index : 0;
  const def = endless ? null : AD.levels[index];
  const rnd = AD.rng(endless ? seed + depth * 7919 : 1009 + index * 6131);
  const diff = endless ? Math.min(1, 0.2 + depth * 0.08) : index / (AD.levels.length - 1);
  let segs, goal = (def && def.goal) || 'shards';
  if (endless) {
    const pool = ['hop', 'mover', 'bounce', 'spikes', 'sidemove', 'elevator', 'arena', 'switch', 'crumble', 'spinner', 'lasers'];
    segs = [];
    const count = Math.min(9, 3 + Math.floor(depth / 2));
    while (segs.length < count) { const s = rnd.pick(pool); if (s !== segs[segs.length - 1]) segs.push(s); }
  } else segs = def.segs;

  const L = {
    index, endless, depth, goal, diff,
    name: endless ? 'DEEP DIVE ' + depth : def.name,
    theme: AD.themes[endless ? (depth - 1) % 4 : def.theme],
    tip: def && def.tip,
    solids: [], items: [], hazards: [], sentinels: [], nodes: [], scenery: []
  };

  const DIRS = [[0, -1], [1, 0], [-1, 0]];
  let cx = 0, cy = 0, cz = 0;       /* current node centre (top surface) */
  let prevH = 0, sideBias = 1;

  const solid = (x, top, z, w, d, o = {}) => {
    const h = o.h || 1;
    const s = Object.assign({ type: 'static', x, y: top - h / 2, z, w, h, d, ox: x, oy: top - h / 2, oz: z, dx: 0, dy: 0, dz: 0, active: true }, o);
    L.solids.push(s);
    return s;
  };
  const item = (type, x, y, z, o = {}) => { const it = Object.assign({ type, x, y, z, got: false, phase: rnd() * 6.28 }, o); L.items.push(it); return it; };
  const node = (x, y, z, size = 6) => {
    const s = solid(x, y, z, size, size, { node: L.nodes.length });
    L.nodes.push({ x, y, z, size, solid: s, h: 0 });
    return s;
  };

  node(0, 0, 0, 7);

  segs.forEach((seg, si) => {
    /* choose heading: forward, or one sideways leg between forward legs */
    let h = 0;
    if (si > 0 && prevH === 0 && rnd() < 0.5) { sideBias = -sideBias; h = sideBias > 0 ? 1 : 2; }
    const [fx, fz] = DIRS[h], px = -fz, pz = fx;            /* forward and right vectors */
    const startNode = L.nodes[L.nodes.length - 1];
    startNode.h = h;
    let e = startNode.size / 2;                              /* distance from node centre to leading edge */
    let y = cy;
    const at = (along, side = 0) => [cx + fx * along + px * side, cz + fz * along + pz * side];
    const box = (along, len, wid, top, side = 0, o) => {
      const [x, z] = at(along, side);
      return solid(x, top, z, fx ? len : wid, fx ? wid : len, o);
    };
    const plat = (gap, len, wid, dy = 0, side = 0, o) => {
      y += dy;
      const s = box(e + gap + len / 2, len, wid, y, side, o);
      e += gap + len;
      return s;
    };
    const shardOn = (s, up = 0.9) => item('shard', s.x, s.y + s.h / 2 + up, s.z, { ride: s.type === 'move' ? s : null, up: s.h / 2 + up });
    const perpMove = (s, amp, period, phase) => {
      s.ox -= px * amp / 2; s.oz -= pz * amp / 2;
      Object.assign(s, { ax: px * amp, ay: 0, az: pz * amp, period, phase });
    };

    /* optional golden core on a side platform */
    const cameFrom = prevH === 1 ? [-1, 0] : prevH === 2 ? [1, 0] : [0, 1];
    let side = rnd() < 0.5 ? 1 : -1;
    if (px * side === cameFrom[0] && pz * side === cameFrom[1]) side = -side;
    const branch = (type) => {
      const half = startNode.size / 2;
      const [x, z] = at(0, side * (half + 2.3 + 1.75));
      const s = solid(x, cy, z, 3.5, 3.5, { side: true });
      item(type, s.x, cy + 1.1, s.z);
      return s;
    };

    switch (seg) {
      case 'hop': {
        const n = 3 + (diff > 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const size = 3.3 - diff * 1.0 + rnd.range(0, 0.4);
          const s = plat(rnd.range(1.6, 2.2 + diff * 0.8), size, size, i ? rnd.pick([-0.8, 0, 0.6, 1.0]) : 0, rnd.range(-1.2, 1.2));
          if (i % 2 === 0 || rnd() < 0.5) shardOn(s);
        }
        break;
      }
      case 'mover': {
        const a = e;
        const s = box(a + 1.8, 3, 3.2 - diff * 0.6, y, 0, { type: 'move' });
        Object.assign(s, { ax: fx * 6.4, ay: 0, az: fz * 6.4, period: 7 - diff * 2.5, phase: 0 });
        for (let i = 0; i < 3; i++) { const [x, z] = at(a + 2.6 + i * 2.4); item('shard', x, y + 0.9, z); }
        e = a + 10 - 1.6;
        break;
      }
      case 'sidemove': {
        for (let i = 0; i < 2; i++) {
          const s = plat(i ? 2 : 1.6, 3.2, 3.4 - diff * 0.6, 0, 0, { type: 'move' });
          perpMove(s, 5.5, 6 - diff * 2, i * 0.5);
          shardOn(s);
        }
        e += 0;
        break;
      }
      case 'elevator': {
        const s = plat(0.3, 3.2, 3.2, 0, 0, { type: 'move' });
        Object.assign(s, { ax: 0, ay: 5, az: 0, period: 6.5 - diff * 1.5, phase: 0 });
        for (let i = 1; i <= 2; i++) item('shard', s.x, y + i * 2, s.z);
        y += 5;
        e += 0.3 - 1.6;
        break;
      }
      case 'bounce': {
        const s = plat(1.5, 3.2, 3.2);
        item('bouncer', s.x, y, s.z);
        for (let i = 0; i < 2; i++) item('shard', s.x + fx * i * 1.3, y + 3.4 + i * 1.8, s.z + fz * i * 1.3);
        y += 4.5;
        e += 0.4;
        break;
      }
      case 'crumble': {
        const n = 5 + Math.round(diff * 2);
        for (let i = 0; i < n; i++) {
          const s = plat(0.7, 2.3, 2.3, 0, Math.sin(i * 1.7) * 0.9, { type: 'crumble', h: 0.5, t: -1 });
          if (i % 2 === 1) shardOn(s);
        }
        e -= 1.0;
        break;
      }
      case 'spikes': {
        const len = 13, a = e + 0.8;
        const s = plat(0.8, len, 4.2);
        const n = 2 + (diff > 0.4 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const [x, z] = at(a + 3 + i * (7.5 / (n - 0.5)));
          L.hazards.push({ type: 'spikes', x, y, z, w: fx ? 1.3 : 4.2, d: fx ? 4.2 : 1.3, period: 3.1 - diff * 0.7, phase: i * 0.33, up: false });
        }
        for (const k of [1.2, 6, 11.4]) { const [x, z] = at(a + k); item('shard', x, y + 0.9, z); }
        e -= 0.8;
        void s;
        break;
      }
      case 'lasers': {
        const len = 15, a = e + 0.8;
        plat(0.8, len, 4.2);
        const n = 2 + (diff > 0.6 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const [x, z] = at(a + 4 + i * (n > 2 ? 3.8 : 6));
          L.hazards.push({ type: 'laser', x, y, z, w: fx ? 0.25 : 4.2, d: fx ? 4.2 : 0.25, period: 3.6 - diff * 0.8, phase: i * 0.27, up: false });
        }
        for (const k of [2, 7, 12.8]) { const [x, z] = at(a + k); item('shard', x, y + 0.9, z); }
        e -= 0.8;
        break;
      }
      case 'spinner': {
        const a = e + 1.4;
        plat(1.4, 10, 10);
        const [x, z] = at(a + 5);
        solid(x, y + 1.6, z, 1.1, 1.1, { h: 1.6, type: 'pillar' });
        L.hazards.push({ type: 'spinner', x, y, z, len: 4.7, speed: (0.9 + diff * 0.8) * (rnd() < 0.5 ? -1 : 1), arms: diff > 0.55 ? 2 : 1, angle: rnd() * 6.28 });
        for (let i = 0; i < 4; i++) item('shard', x + Math.cos(i * Math.PI / 2 + 0.78) * 3.4, y + 0.9, z + Math.sin(i * Math.PI / 2 + 0.78) * 3.4);
        e -= 0.4;
        break;
      }
      case 'arena': {
        const a = e + 1.4;
        plat(1.4, 11, 11);
        const [x, z] = at(a + 5.5);
        const n = 2 + Math.round(diff * 2);
        for (let i = 0; i < n; i++) {
          const r = 1.6 + (i % 3) * 1.1;
          L.sentinels.push({ cx: x, cz: z, x, y: y + 0.75, z, r, a: i * 6.28 / n, speed: (0.7 + diff * 0.7) * (i % 2 ? -1 : 1), chase: diff > 0.45 && i % 2 === 0, alive: true });
        }
        item('shard', x, y + 0.9, z);
        for (let i = 0; i < 4; i++) item('shard', x + (i < 2 ? -4 : 4), y + 0.9, z + (i % 2 ? -4 : 4));
        e -= 0.4;
        break;
      }
      case 'switch': {
        const pad = branch('terminal');
        const id = L.solids.length;
        const br = plat(0.1, 15, 2.6, 0, 0, { type: 'bridge', h: 0.35, active: false });
        L.items.find(it => it.type === 'terminal' && it.x === pad.x && it.z === pad.z).target = br;
        for (const k of [-4, 0, 4]) item('shard', br.x + fx * k, y + 0.9, br.z + fz * k);
        e -= 0.8;
        void id;
        break;
      }
    }

    /* landing node that closes the segment */
    const size = seg === 'arena' || seg === 'spinner' ? 9 : 6;   /* wide arenas need a long landing */
    const [nx, nz] = at(e + 1.6 + size / 2);
    const coreOk = seg !== 'switch' && rnd() < 0.55;
    if (coreOk) branch('core');
    cx = nx; cz = nz; cy = y;
    node(cx, cy, cz, size);
    if (goal === 'beacons' && si < segs.length - 1 && si % 2 === 0) item('beacon', cx, cy, cz);
    else if (si % 3 === 2) item('life', cx, cy + 1, cz);
    prevH = h;
  });

  const last = L.nodes[L.nodes.length - 1];
  item('portal', last.x, last.y + 2, last.z);
  if (goal === 'beacons' && !L.items.some(i => i.type === 'beacon')) item('beacon', last.x + 2, last.y, last.z);

  const count = t => L.items.filter(i => i.type === t).length;
  L.totalShards = count('shard');
  L.need = Math.ceil(L.totalShards * 0.5);
  L.totalCores = count('core');
  L.totalBeacons = count('beacon');
  L.needKills = goal === 'purge' ? Math.ceil(L.sentinels.length * 0.6) : 0;
  L.par = 18 + segs.length * 9;

  /* scenery floating around the route */
  for (let i = 0; i < L.nodes.length * 7; i++) {
    const n = L.nodes[i % L.nodes.length];
    const sgn = rnd() < 0.5 ? -1 : 1;
    const s = { x: n.x + sgn * rnd.range(22, 42), y: n.y + rnd.range(-20, 6), z: n.z + rnd.range(-22, 12), s: rnd.range(0.7, 1.8), a: rnd() * 6.28, v: rnd.range(-0.4, 0.4) };
    L.scenery.push(s);
  }
  return L;
};
