/* Headless playtest: a bot walks the main route of every level using the real physics.
   Hazard damage is disabled so this checks reachability, goals and level completion.
   Also checks generated platforms never overlap.  Run: node tests/bot.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console, Math, Object, Float32Array, navigator: {}, localStorage: { getItem: () => null, setItem() {} } };
ctx.window = ctx; vm.createContext(ctx);
const code = ['core', 'level', 'game'].map(f => fs.readFileSync(path.join(__dirname, '../src/js', f + '.js'), 'utf8')).join('\n');
vm.runInContext(code + '\n;window.AD = AD;', ctx);
const AD = ctx.AD;
AD.audio = { play() {}, mode() {} };
let result = null;
AD.ui = { popup() {}, toast() {}, gameOver() { result = 'dead'; }, complete() { result = 'won'; } };

const DT = 1 / 120;
function overlaps(L) {
  const out = [], s = L.solids.filter(q => q.type !== 'pillar' && q.type !== 'move');
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
    const a = s[i], b = s[j];
    if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.05 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 0.05 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 1.2) out.push([a.type, b.type]);
  }
  return out;
}

function play(index, seed, depth) {
  const game = new AD.Game({ aspect: 0.5, maxParticles: 100 });
  game.start(index < 0 ? -depth : index, index < 0 ? { seed, depth, score: 0, hp: 5 } : null);
  const L = game.level, p = game.p;
  result = null;
  const route = L.solids.filter(s => !s.side && s.type !== 'pillar');
  let i = 0, t = 0, air = 0, stuck = 0, lastI = 0, detour = 0, side = 0;
  const top = s => s.y + s.h / 2;
  const clampTo = (s, x, z, m) => [AD.clamp(x, s.x - s.w / 2 + m, s.x + s.w / 2 - m), AD.clamp(z, s.z - s.d / 2 + m, s.z + s.d / 2 - m)];
  const gap = (a, b) => Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2), Math.max(0, Math.abs(a.z - b.z) - (a.d + b.d) / 2));
  const goTo = (x, z, speed = 1) => {
    let dx = x - p.x, dz = z - p.z; const l = Math.hypot(dx, dz);
    if (l < 0.15) { game.input.mx = game.input.my = 0; return l; }
    dx /= l; dz /= l; const k = Math.min(speed, l);
    game.cam.yaw = 0; game.input.mx = dx * k; game.input.my = -dz * k;
    return l;
  };
  while (t < 420 && !result) {
    t += DT; p.inv = 9;
    if (p.ground) { const g = route.indexOf(p.ground); if (g > i) i = g; else if (g >= 0 && g < i && !p.ground.side) i = g; }
    const cur = route[i], nxt = route[i + 1];
    game.input.mx = game.input.my = 0;
    if (p.vy > 12 && nxt && route[i + 2] && Math.abs(p.x - nxt.x) < 1.2 && Math.abs(p.z - nxt.z) < 1.2) { i++; continue; }  /* launched by a bounce pad */
    const shard = p.ground && cur && cur.w >= 6 && cur.d >= 6 && L.items.find(it => it.type === 'shard' && !it.got && Math.abs(it.x - cur.x) < cur.w / 2 && Math.abs(it.z - cur.z) < cur.d / 2 && Math.abs(it.y - top(cur) - 0.9) < 0.5);
    const term = L.items.find(it => it.type === 'terminal' && it.target === nxt && !it.got);
    if (p.ground) air = 0; else air += DT;
    if (term) {                                   /* fetch the bridge switch first */
      const pad = L.solids.find(s => s.side && s.x === term.x && s.z === term.z);
      if (p.ground === pad) goTo(term.x, term.z);
      else if (p.ground) {
        const [ex, ez] = clampTo(cur, pad.x, pad.z, 0.3);
        if (goTo(ex, ez) < 0.5) { goTo(pad.x, pad.z); game.input.jump = true; }
      } else { goTo(pad.x, pad.z); if (p.vy < -1 && p.air > 0 && Math.abs(p.x - pad.x) + Math.abs(p.z - pad.z) > 1.6) game.input.jump = true; }
    } else if (p.ground && p.ground.side) {       /* back from the switch */
      const [ex, ez] = clampTo(p.ground, cur.x, cur.z, 0.3);
      if (goTo(ex, ez) < 0.5) { goTo(cur.x, cur.z); game.input.jump = true; }
    } else if (shard) {
      goTo(shard.x, shard.z);
    } else if (!nxt) {                            /* last node: beacon then portal */
      const b = L.items.find(it => it.type === 'beacon' && !it.got);
      const portal = L.items.find(it => it.type === 'portal');
      goTo((b || portal).x, (b || portal).z);
    } else if (p.ground) {
      const b = L.items.find(it => it.type === 'beacon' && !it.got && Math.abs(it.x - cur.x) < 3.1 && Math.abs(it.z - cur.z) < 3.1);
      const foe = L.goal === 'purge' && game.kills < L.needKills && L.sentinels.find(e => e.alive && Math.abs(e.x - cur.x) < cur.w / 2 && Math.abs(e.z - cur.z) < cur.d / 2 && Math.abs(e.y - top(cur)) < 2);
      const isLift = nxt.ay > 0 && nxt.type === 'move';
      const reach = gap(cur, nxt) < 3.4 && (isLift ? top(nxt) - p.y < 0.5 : top(nxt) - p.y < 1.4);
      const onLift = cur.type === 'move' && cur.ay > 0;
      if (b) goTo(b.x, b.z);
      else if (foe) { if (goTo(foe.x, foe.z) < 2.2 && game.p.dashCd <= 0) game.input.dash = true; }
      else if (cur.node === undefined && cur.type === 'move' && !reach) goTo(cur.x, cur.z);
      else if (onLift && top(nxt) - p.y > 0.6) goTo(cur.x, cur.z);
      else {
        const [ex, ez] = clampTo(cur, nxt.x, nxt.z, 0.25);
        const bounceUp = top(nxt) - p.y > 2;
        if (bounceUp) goTo(cur.x, cur.z);
        else {
          const d = goTo(ex, ez);
          if (d < 0.45) {
            if (reach) { goTo(nxt.x, nxt.z); if (gap(cur, nxt) > 0.15 || top(nxt) > p.y + 0.4) game.input.jump = true; }
            else game.input.mx = game.input.my = 0;
          }
        }
      }
    } else {
      goTo(nxt.x, nxt.z);
      const over = Math.abs(p.x - nxt.x) < nxt.w / 2 && Math.abs(p.z - nxt.z) < nxt.d / 2;
      if (p.vy < -1 && p.air > 0 && (!over || p.y < top(nxt))) game.input.jump = true;
      if (p.vy < -2 && p.air === 0 && !over && p.dashCd <= 0 && p.y < top(nxt) + 1.5) game.input.dash = true;
    }
    /* walk around pillars or other blockers */
    if (i === lastI && p.ground && Math.hypot(p.vx, p.vz) < 0.5 && Math.hypot(game.input.mx, game.input.my) > 0.8) stuck += DT; else stuck = 0;
    lastI = i;
    if (stuck > 0.25) { detour = 0.5; side = -side || 1; stuck = 0; }
    if (detour > 0) { detour -= DT; const mx = game.input.mx; game.input.mx = -game.input.my * side; game.input.my = mx * side; }
    game.step(DT);
  }
  return { result, t: t.toFixed(0), i, n: route.length, falls: game.hits, L, game, at: route[i] };
}

let fails = 0;
const cases = AD.levels.map((l, i) => [i]).concat(Array.from({ length: 60 }, (_, k) => [-1, 1000 + k * 37, 1 + (k % 14)]));
for (const [i, seed, depth] of cases) {
  const r = play(i, seed, depth), ov = overlaps(r.L);
  const name = i < 0 ? `endless d${depth} s${seed}` : `level ${i + 1}`;
  const ok = r.result === 'won' && !ov.length;
  if (!ok) fails++;
  if (i >= 0 || !ok) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${r.result} ${r.t}s par ${r.L.par} solid ${r.i}/${r.n} (${r.at.type}) falls ${r.falls} shards ${r.game.shards}/${r.L.need} kills ${r.game.kills}/${r.L.needKills}${ov.length ? ' OVERLAP ' + JSON.stringify(ov.slice(0, 2)) : ''}`);
}
console.log(`${cases.length - fails}/${cases.length} passed`);
process.exit(fails ? 1 : 0);
