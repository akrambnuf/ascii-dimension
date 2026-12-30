/* ASCII DIMENSION - menus, HUD, touch/keyboard controls and main loop */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const settings = () => AD.save.data.settings;
  let game, engine, screen = 'menu', settingsFrom = 'menu', current = 0, endlessRun = null;
  let toastTimer = 0, hudCache = {};

  const FONT = {
    A: ['.###.', '#...#', '#####', '#...#', '#...#'], S: ['.####', '#....', '.###.', '....#', '####.'],
    C: ['.####', '#....', '#....', '#....', '.####'], I: ['#####', '..#..', '..#..', '..#..', '#####'],
    D: ['####.', '#...#', '#...#', '#...#', '####.'], M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
    E: ['#####', '#....', '####.', '#....', '#####'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
    P: ['####.', '#...#', '####.', '#....', '#....'], R: ['####.', '#...#', '####.', '#..#.', '#...#'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..'],
    O: ['.###.', '#...#', '#...#', '#...#', '.###.']
  };
  const banner = (word, chars) => [0, 1, 2, 3, 4].map(r => [...word].map((l, i) =>
    FONT[l][r].replace(/#/g, chars[(r + i) % chars.length]).replace(/\./g, ' ')).join(' ')).join('\n');

  function show(name) {
    screen = name;
    for (const el of document.querySelectorAll('.screen')) el.classList.toggle('on', el.id === name);
    const playing = name === 'hud';
    $('hud').classList.toggle('on', playing);
    $('touch').classList.toggle('on', playing);
    if (name === 'menu') refreshMenu();
    if (name === 'levels') buildLevels();
    if (name === 'settings') refreshSettings();
  }

  function refreshMenu() {
    const d = AD.save.data;
    const next = Math.min(d.unlocked, AD.levels.length);
    $('playLabel').textContent = d.levels[0] ? `PLAY  [level ${next}]` : 'PLAY';
    $('menuStats').textContent = `STARS ${AD.save.totalStars()}/${AD.levels.length * 3}   SCORE ${AD.save.totalScore()}`;
    $('soundQuick').textContent = settings().sound ? 'SOUND: ON' : 'SOUND: OFF';
  }

  function buildLevels() {
    const d = AD.save.data, box = $('levelGrid');
    box.textContent = '';
    AD.levels.forEach((def, i) => {
      const locked = i >= d.unlocked, rec = d.levels[i];
      const b = document.createElement('button');
      b.className = 'level' + (locked ? ' locked' : '');
      b.disabled = locked;
      const stars = rec ? '*'.repeat(rec.stars) + '-'.repeat(3 - rec.stars) : '---';
      b.innerHTML = `<b>${String(i + 1).padStart(2, '0')}</b><span>${locked ? 'LOCKED' : def.name}</span><i>[${stars}]</i>`;
      b.onclick = () => startLevel(i);
      box.appendChild(b);
    });
    const open = d.unlocked >= 4;
    $('endless').disabled = !open;
    $('endless').innerHTML = open ? `DEEP DIVE (endless)<small>best ${d.endlessBest} / depth ${d.endlessDepth}</small>` : 'DEEP DIVE<small>reach level 4 to unlock</small>';
  }

  function refreshSettings() {
    const s = settings();
    $('sSound').textContent = s.sound ? 'ON' : 'OFF';
    $('sMusic').value = s.music; $('sSfx').value = s.sfx; $('sSens').value = s.sens;
    $('sDetail').textContent = s.detail.toUpperCase();
    $('sAuto').textContent = s.autoCam ? 'ON' : 'OFF';
    $('sInvert').textContent = s.invertY ? 'ON' : 'OFF';
    $('sHaptic').textContent = s.haptics ? 'ON' : 'OFF';
    $('sFps').textContent = s.fps ? 'ON' : 'OFF';
    const skin = AD.SKINS[AD.save.data.skin];
    $('sSkin').textContent = skin.name;
    const next = AD.SKINS.find(k => k.stars > AD.save.totalStars());
    $('skinHint').textContent = next ? `next core unlocks at ${next.stars} stars` : 'all cores unlocked';
    $('sReset').textContent = 'ERASE PROGRESS';
    $('sReset').dataset.armed = '';
    $('fps').style.display = s.fps ? 'block' : 'none';
  }

  function startLevel(i) {
    current = i; endlessRun = null;
    begin(i, null);
  }
  function startEndless(run) {
    endlessRun = run || { seed: (Math.random() * 1e9) | 0, depth: 1, score: 0, hp: 5 };
    current = -endlessRun.depth;
    begin(current, endlessRun);
  }
  function begin(i, run) {
    releaseAll();
    game.start(i, run);
    hudCache = {};
    show('hud');
    const L = game.level;
    $('cardTitle').textContent = L.endless ? L.name : `LEVEL ${i + 1}: ${L.name}`;
    $('cardGoal').textContent = `${L.theme.name} // ${L.need}+ shards` +
      (L.needKills ? ` + purge ${L.needKills}` : '') + (L.goal === 'beacons' ? ` + ${L.totalBeacons} beacons` : '') + ' >> portal';
    $('cardTip').textContent = L.tip || '';
    const card = $('card');
    card.classList.remove('run'); void card.offsetWidth; card.classList.add('run');
    if (i === 0) setTimeout(() => { if (game.level === L && screen === 'hud') toast('Left: move | Right: swipe to look, JUMP x2, DASH'); }, 3300);
  }

  function retry() {
    if (current < 0) startEndless({ seed: endlessRun.seed, depth: endlessRun.depth, score: game.startScore, hp: 4 });
    else startLevel(current);
  }
  function pause() {
    if (screen !== 'hud' || (game.state !== 'play')) return;
    game.state = 'paused'; releaseAll(); show('pause');
    $('pauseInfo').textContent = `${game.level.name}\nscore ${game.score}  |  shards ${game.shards}/${game.level.totalShards}  |  ${fmt(game.elapsed)}`;
  }
  function resume() { game.state = 'play'; show('hud'); }
  function menu() { game.toMenu(); releaseAll(); show('menu'); }
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg; el.classList.add('show');
    toastTimer = 2.4;
  }
  function popup(text) {
    const el = document.createElement('div');
    el.className = 'popup'; el.textContent = text;
    el.style.left = 50 + (Math.random() - 0.5) * 24 + '%';
    $('popups').appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  function complete(r) {
    releaseAll();
    const L = game.level;
    $('doneTitle').textContent = L.endless ? `DEPTH ${L.depth} CLEARED` : 'LEVEL COMPLETE';
    $('doneStars').textContent = r.stars.map(s => s ? '[*]' : '[ ]').join(' ');
    $('doneInfo').textContent =
      `${r.stars[0] ? '+' : '-'} reach the portal\n${r.stars[1] ? '+' : '-'} all shards ${game.shards}/${L.totalShards}\n${r.stars[2] ? '+' : '-'} time ${fmt(r.time)} (par ${fmt(L.par)})\n\n` +
      `gold cores ${game.cores}/${L.totalCores}\nclear bonus ${r.bonus}\nSCORE ${game.score}${r.best ? '  * NEW BEST *' : ''}`;
    const hasNext = L.endless || L.index + 1 < AD.levels.length;
    $('next').textContent = L.endless ? 'DIVE DEEPER >>' : hasNext ? 'NEXT LEVEL >>' : 'ENTER DEEP DIVE >>';
    show('done');
  }
  function next() {
    if (current < 0) startEndless({ seed: endlessRun.seed, depth: endlessRun.depth + 1, score: game.score, hp: game.hp });
    else if (current + 1 < AD.levels.length) startLevel(current + 1);
    else startEndless();
  }
  function gameOver() {
    releaseAll();
    $('overInfo').textContent = `${game.level.name}\nshards ${game.shards}/${game.level.totalShards}\nscore ${game.score}`;
    if (game.level.endless) {
      const d = AD.save.data;
      d.endlessBest = Math.max(d.endlessBest, game.score); AD.save.write();
    }
    show('over');
  }

  function updateHud() {
    const L = game.level;
    if (!L) return;
    const set = (id, v) => { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } };
    set('score', 'SCORE ' + String(game.score).padStart(6, '0'));
    set('hp', 'HP [' + '#'.repeat(Math.max(0, game.hp)) + '.'.repeat(5 - Math.max(0, game.hp)) + ']');
    const n = 16, f = Math.round(game.progress() * n);
    set('progress', '[' + '='.repeat(f) + '>' + '-'.repeat(n - f) + ']');
    let goal = `SHARDS ${game.shards}/${L.need}`;
    if (L.needKills) goal += `  PURGE ${game.kills}/${L.needKills}`;
    if (L.goal === 'beacons') goal += `  BEACON ${game.beacons}/${L.totalBeacons}`;
    if (game.goalDone()) goal = '>> REACH THE PORTAL <<';
    set('goal', goal);
    set('timer', fmt(game.elapsed));
    $('dash').classList.toggle('cool', game.p.dashCd > 0);
  }

  /* ---------- input ---------- */
  const keys = {};
  let stickId = null, lookId = null, stickX = 0, stickY = 0, lookX = 0, lookY = 0;
  function releaseAll() {
    stickId = lookId = null;
    for (const k in keys) delete keys[k];
    Object.assign(game.input, { mx: 0, my: 0, lookX: 0, lookY: 0, jump: false, dash: false });
    $('stick').classList.remove('on');
  }
  function bindControls() {
    const zone = $('touch'), stick = $('stick'), knob = $('knob'), R = 52;
    zone.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      if (e.clientX < window.innerWidth * 0.45 && stickId === null && e.pointerType !== 'mouse') {
        stickId = e.pointerId; stickX = e.clientX; stickY = e.clientY;
        stick.style.left = stickX + 'px'; stick.style.top = stickY + 'px';
        knob.style.transform = 'translate(-50%,-50%)';
        stick.classList.add('on');
      } else if (lookId === null) { lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; }
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId === stickId) {
        let dx = e.clientX - stickX, dy = e.clientY - stickY;
        const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        game.input.mx = dx / R; game.input.my = -dy / R;
      } else if (e.pointerId === lookId) {
        game.input.lookX += e.clientX - lookX; game.input.lookY += e.clientY - lookY;
        lookX = e.clientX; lookY = e.clientY;
      }
    });
    const up = e => {
      if (e.pointerId === stickId) { stickId = null; game.input.mx = game.input.my = 0; stick.classList.remove('on'); }
      if (e.pointerId === lookId) lookId = null;
    };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
    for (const [id, key] of [['jump', 'jump'], ['dash', 'dash']]) {
      $(id).addEventListener('pointerdown', e => { e.preventDefault(); AD.audio.init(); game.input[key] = true; $(id).classList.add('down'); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $(id).addEventListener(ev, () => $(id).classList.remove('down'));
    }

    const moveKeys = () => {
      const k = (a, b) => keys[a] || keys[b] ? 1 : 0;
      game.input.mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
      game.input.my = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    };
    window.addEventListener('keydown', e => {
      AD.audio.init();
      if (e.code === 'Escape' || e.code === 'KeyP') { back(); return; }
      if (screen !== 'hud') return;
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      keys[e.code] = true; moveKeys();
      if (e.code === 'Space') game.input.jump = true;
      if (e.code.startsWith('Shift') || e.code === 'KeyK') game.input.dash = true;
      if (e.code === 'KeyQ') game.input.lookX -= 70;
      if (e.code === 'KeyE') game.input.lookX += 70;
    });
    window.addEventListener('keyup', e => { if (keys[e.code]) { delete keys[e.code]; moveKeys(); } });
    window.addEventListener('blur', releaseAll);
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  }

  /* Android back button / Escape. Returns false when the app may close. */
  function back() {
    if (screen === 'menu') return false;
    AD.audio.play('back');
    if (screen === 'hud') pause();
    else if (screen === 'pause') resume();
    else if (screen === 'settings') show(settingsFrom);
    else if (screen === 'levels') show('menu');
    else menu();
    return true;
  }

  function bindButtons() {
    const on = (id, fn, sound = 'click') => $(id).addEventListener('click', () => { AD.audio.init(); AD.audio.play(sound); fn(); });
    const flip = key => () => { settings()[key] = !settings()[key]; AD.save.write(); AD.audio.apply(); refreshSettings(); };
    on('play', () => startLevel(Math.min(AD.save.data.unlocked, AD.levels.length) - 1));
    on('toLevels', () => show('levels'));
    on('toSettings', () => { settingsFrom = 'menu'; show('settings'); });
    on('pSettings', () => { settingsFrom = 'pause'; show('settings'); });
    on('toHelp', () => show('help'));
    on('helpBack', () => show('menu'), 'back');
    on('levelsBack', () => show('menu'), 'back');
    on('settingsBack', () => show(settingsFrom), 'back');
    on('endless', () => startEndless());
    on('soundQuick', () => { flip('sound')(); refreshMenu(); });
    on('pauseBtn', pause);
    on('resume', resume);
    on('restart', retry);
    on('quit', menu, 'back');
    on('next', next);
    on('doneRetry', retry);
    on('doneMenu', menu, 'back');
    on('retry', retry);
    on('overMenu', menu, 'back');
    on('sSound', flip('sound'));
    on('sAuto', flip('autoCam'));
    on('sInvert', flip('invertY'));
    on('sHaptic', flip('haptics'));
    on('sFps', flip('fps'));
    on('sDetail', () => {
      const s = settings(), list = ['low', 'medium', 'high'];
      s.detail = list[(list.indexOf(s.detail) + 1) % 3];
      AD.save.write(); engine.setDetail(s.detail); refreshSettings();
    });
    on('sSkin', () => {
      const d = AD.save.data, stars = AD.save.totalStars();
      do d.skin = (d.skin + 1) % AD.SKINS.length; while (AD.SKINS[d.skin].stars > stars);
      AD.save.write(); refreshSettings();
    });
    on('sReset', () => {
      const b = $('sReset');
      if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'TAP AGAIN TO ERASE'; return; }
      AD.save.reset(); refreshSettings();
    });
    for (const [id, key] of [['sMusic', 'music'], ['sSfx', 'sfx'], ['sSens', 'sens']]) {
      $(id).addEventListener('input', e => { settings()[key] = +e.target.value; AD.audio.init(); AD.audio.apply(); AD.save.write(); });
    }
    $('sSfx').addEventListener('change', () => AD.audio.play('shard'));
  }

  function boot() {
    try {
      engine = new AD.Engine($('view'));
    } catch (err) {
      $('fatal').style.display = 'flex';
      $('fatal').textContent = 'This device could not start WebGL.\n' + err.message;
      return;
    }
    engine.setDetail(settings().detail);
    game = new AD.Game(engine);
    AD.ui = { toast, popup, complete, gameOver, back };
    AD.app = { game, engine, startLevel, startEndless };
    window.gameBack = back;
    $('title1').textContent = banner('ASCII', '#@#%');
    $('title2').textContent = banner('SPIRIT', '@#&#');
    bindButtons(); bindControls();
    window.addEventListener('resize', () => engine.resize(false));
    window.addEventListener('pointerdown', () => AD.audio.init());
    show('menu');
    $('fps').style.display = settings().fps ? 'block' : 'none';

    const STEP = 1 / 120;
    let last = performance.now(), acc = 0, frames = 0, fpsT = 0, slow = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (engine.lost) return;
      if (game.state !== 'paused') {
        acc += dt;
        while (acc >= STEP) { game.step(STEP); acc -= STEP; }
      }
      const fx = game.fx;
      fx.glitch = Math.max(0, fx.glitch - dt * 2.4);
      fx.fade = Math.min(1, fx.fade + dt * 2.5);
      for (let i = 0; i < 3; i++) fx.flash[i] *= Math.exp(-dt * 7);
      if (game.state !== 'paused') game.updateCamera(dt);
      engine.resize(false);
      game.render();
      if (screen === 'hud') updateHud();
      if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').classList.remove('show');
      frames++; fpsT += dt;
      if (fpsT >= 1) {
        const fps = frames / fpsT;
        $('fps').textContent = `${Math.round(fps)} fps ${engine.cols}x${engine.rows}`;
        /* drop detail if the device cannot keep up */
        slow = fps < 34 && screen === 'hud' ? slow + 1 : 0;
        if (slow >= 4 && engine.detail !== 'low') {
          const d = engine.detail === 'high' ? 'medium' : 'low';
          engine.setDetail(d); settings().detail = d; AD.save.write(); slow = 0;
          toast('Detail lowered for smoother play');
        }
        frames = 0; fpsT = 0;
      }
    }
    requestAnimationFrame(frame);

    if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel=manifest]')) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* offline cache is optional */ });
    }
  }
  boot();
})();
