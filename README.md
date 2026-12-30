# ASCII DIMENSION

A 3D platform adventure rendered entirely in ASCII characters. Plain WebGL and
JavaScript: no libraries, no downloads, works offline.

## Play
- **Quickest:** open `dist/ascii-dimension.html` in Chrome.
- **Installable PWA:** upload the contents of `src/` to any HTTPS host
  (GitHub Pages, Netlify), open it in Chrome on Android, then menu > *Install app*.
- **Local server:** `python3 -m http.server -d src 8000`

## Android APK
- **GitHub (no PC tools needed):** push this folder to a GitHub repository. The
  *Build APK* workflow runs; download `ascii-dimension-apk` from the run page.
- **Android Studio:** run `python3 build.py`, open `android/`, then
  *Build > Build APK(s)*.

The APK produced is a debug build for installing on your own devices. A Play
Store release needs your own signing key.

## Controls
Touch: left side joystick, right side swipe to look, JUMP (double jump), DASH.
Keyboard: WASD / arrows, Space, Shift, Q and E, P or Esc.

## Layout
    src/js/core.js    math, random, save data
    src/js/engine.js  WebGL scene pass and ASCII post-process shader
    src/js/level.js   level definitions and procedural generator
    src/js/game.js    physics, collision, rules, camera
    src/js/draw.js    3D models and scene drawing
    src/js/audio.js   synthesized music and effects
    src/js/ui.js      menus, HUD, controls, main loop
    build.py          single-file build and Android asset copy
    tests/            bot.js (every level completable), play.js (browser checks)

After editing files in `src/`, run `python3 build.py`, and bump `VERSION` in
`src/sw.js` so installed copies update.
