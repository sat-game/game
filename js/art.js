/* OUTPOST art: Glim (the familiar), the Trickster, icons and scenery as inline SVG strings, plus the sky clock.
   Loads after core.js (it reads MP.clock), before the games. Every function returns a string of markup: drop it into innerHTML.
   Flat fills, one highlight band, 4–5 unit ink outlines, no gradients, no filters, no ids (so any number of copies can share a page).

   ---- API ----
   MP.art.glim(face, size?, {gold, cls, label}?) → '<svg class="glim glim-<face>">'   face: 'cool' | 'think' | 'happy' | 'oops'
         ('thinking' is an alias of 'think'). size = width in px (height is 13/12 of it); leave it out and size it in CSS.
         gold: true turns his crystal gold (a ×10 streak). label: an aria-label (otherwise aria-hidden).
         When: cool = idle / between items / Chill on · think = a question is up, a brief is open, before a run ·
               happy = right, streak, act banked, stamped · oops = wrong, a rock landed (then back to think after ~800 ms).
   MP.art.trickster(size?) → the masked pink imp who "says" Bluff's claims
   MP.art.icon(name, size?) → small icons. currentColor ones: snail play comet lock share map sound mute back chev check-line pause x.
         Drawn ones: coin gem gem-empty vial vial-empty vial-bad heart heart-x sparkle sparkle-c zap star flame shard burst
         rock rig bluff (the three free-play tile pictures) mask key-back.
   MP.art.badge(rankIdx, size?) → the rank shield (grape hex + crystal; chevrons per rank, a star from Pilot, gold at Legend)
   MP.art.sticker(innerSvgBody, {fill}?, size?) → a scalloped sticker (collectibles only: the day's stamp, later the bestiary)
   MP.art.island() / cloud() / sun() / moon() → hub scenery
   MP.art.mathify(html) → the same HTML with single-letter variables in <var> and function names in <span class="fn">
         (f(x) → pink f, grape x). Opt-in for maths you render on cream; text inside .ask lines and inside tags is left alone.
   MP.art.sky(hour?) → 'dawn' | 'day' | 'dusk' | 'night', and sets <body data-sky> + the theme-color. Called at load, on
         visibilitychange and every minute; tests call it after MP.clock.set(). dawn 5–9 · day 9–17 · dusk 17–20 · night 20–5. */
(function (root) {
  'use strict';
  const MP = root.MP = root.MP || {};
  const INK = '#1d1038';
  const svg = (vb, body, size, cls, label, ratio) => '<svg class="' + (cls || '') + '" viewBox="' + vb + '"' +
    (size ? ' width="' + size + '" height="' + Math.round(size * (ratio || 1)) + '"' : '') +
    (label ? ' role="img" aria-label="' + String(label).replace(/[&<>"]/g, '') + '"' : ' aria-hidden="true"') + ' focusable="false">' + body + '</svg>';

  /* ---------------- Glim: a grape slime with a crystal horn, a fang and a half-lidded default face. viewBox 0 0 120 130 ---------------- */
  function glimBody(gold) {
    const c1 = gold ? '#ffc21a' : '#4ff0ff', c2 = gold ? '#ef8b00' : '#2fd0ef', c3 = gold ? '#fff3c0' : '#d8fdff';
    return '<path d="M53 34 58 6 68 32Z" fill="' + c1 + '" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M58 13 61 30" stroke="' + c3 + '" stroke-width="3.5" stroke-linecap="round"/>' +
      '<path d="M66 33 80 15 80 37Z" fill="' + c2 + '" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M44 35 38 22 52 33Z" fill="' + c2 + '" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M60 30C90 30 108 56 108 86 108 108 90 120 60 120 30 120 12 108 12 86 12 56 30 30 60 30Z" fill="#8a4dff"/>' +
      '<path d="M14 94C22 114 98 114 106 94 104 112 88 120 60 120 32 120 16 112 14 94Z" fill="#6227d8"/>' +
      '<path d="M30 56C36 44 46 39 56 38" fill="none" stroke="#c4a3ff" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M60 30C90 30 108 56 108 86 108 108 90 120 60 120 30 120 12 108 12 86 12 56 30 30 60 30Z" fill="none" stroke="' + INK + '" stroke-width="5"/>' +
      '<ellipse cx="30" cy="93" rx="6" ry="3.6" fill="#ff7fc0" opacity=".55"/><ellipse cx="90" cy="93" rx="6" ry="3.6" fill="#ff7fc0" opacity=".55"/>';
  }
  const FACES = {
    /* smirk, one lid down, fang */
    cool: '<ellipse cx="44" cy="74" rx="11" ry="13" fill="#fff" stroke="' + INK + '" stroke-width="4"/><ellipse cx="76" cy="74" rx="11" ry="13" fill="#fff" stroke="' + INK + '" stroke-width="4"/>' +
      '<circle cx="47" cy="78" r="6.5" fill="' + INK + '"/><circle cx="79" cy="78" r="6.5" fill="' + INK + '"/><circle cx="49" cy="76" r="2" fill="#fff"/><circle cx="81" cy="76" r="2" fill="#fff"/>' +
      '<path d="M31 70C36 62 52 62 57 70V66C52 58 36 58 31 66Z" fill="#8a4dff"/>' +
      '<path d="M31 71C38 66 50 66 57 71" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/><path d="M63 71C70 66 82 66 89 71" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M50 97C58 101 68 100 75 93" fill="none" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/><path d="M66 99 68 105 71 98Z" fill="#fff" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>',
    /* eyes up, one brow raised, nub to chin, thought dots */
    think: '<ellipse cx="44" cy="76" rx="11" ry="13" fill="#fff" stroke="' + INK + '" stroke-width="4"/><ellipse cx="76" cy="76" rx="11" ry="13" fill="#fff" stroke="' + INK + '" stroke-width="4"/>' +
      '<circle cx="48" cy="70" r="6" fill="' + INK + '"/><circle cx="80" cy="70" r="6" fill="' + INK + '"/>' +
      '<path d="M33 60 54 58" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/><path d="M66 54C72 49 82 49 88 55" fill="none" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path d="M54 99C60 97 66 97 72 95" fill="none" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>' +
      '<ellipse cx="22" cy="104" rx="11" ry="9" fill="#8a4dff" stroke="' + INK + '" stroke-width="4"/>' +
      '<circle cx="98" cy="40" r="4" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/><circle cx="108" cy="26" r="6" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/>',
    /* ^^ eyes, open grin, sparkles */
    happy: '<path d="M35 77C38 66 50 66 53 77" fill="none" stroke="' + INK + '" stroke-width="5.5" stroke-linecap="round"/><path d="M67 77C70 66 82 66 85 77" fill="none" stroke="' + INK + '" stroke-width="5.5" stroke-linecap="round"/>' +
      '<path d="M44 89C50 110 72 110 78 89Z" fill="#3a0f6b" stroke="' + INK + '" stroke-width="4.5" stroke-linejoin="round"/><path d="M52 101C57 96 66 96 71 101 66 106 57 106 52 101Z" fill="#ff7fc0"/><path d="M66 89 68 95 71 89Z" fill="#fff"/>' +
      '<path d="M8 40l3-8 3 8 8 3-8 3-3 8-3-8-8-3z" fill="#ffe486" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M102 46l2.5-6 2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5z" fill="#4ff0ff" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>',
    /* wide eyes, worried brows (inner ends up), wavy mouth, sweat drop: a "yikes", never sad */
    oops: '<circle cx="44" cy="75" r="13" fill="#fff" stroke="' + INK + '" stroke-width="4"/><circle cx="76" cy="75" r="13" fill="#fff" stroke="' + INK + '" stroke-width="4"/>' +
      '<circle cx="40" cy="79" r="4" fill="' + INK + '"/><circle cx="72" cy="79" r="4" fill="' + INK + '"/>' +
      '<path d="M32 63 52 56" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/><path d="M88 63 68 56" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path d="M46 100q4-5 8 0t8 0 8 0 8 0" fill="none" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M100 44C96 52 94 56 98 60 102 63 107 58 104 52Z" fill="#9de6ff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>'
  };
  FACES.thinking = FACES.think;
  function glim(face, size, o) {
    o = o || {};
    const f = FACES[face] ? face : 'cool', name = f === 'thinking' ? 'think' : f;
    return svg('0 0 120 130', glimBody(!!o.gold) + FACES[f], size, 'glim glim-' + name + (o.cls ? ' ' + o.cls : ''), o.label, 130 / 120);
  }

  function trickster(size, cls) {
    return svg('0 0 100 100',
      '<path d="M18 40 14 8 40 28Z" fill="#ff4fa3" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/><path d="M82 40 86 8 60 28Z" fill="#ff4fa3" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M20 18 24 34M80 18 76 34" stroke="#ffd1e6" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="50" cy="56" r="36" fill="#ff4fa3" stroke="' + INK + '" stroke-width="4.5"/><path d="M17 66C24 88 76 88 83 66 80 84 66 92 50 92 34 92 20 84 17 66Z" fill="#d42a7d"/>' +
      '<path d="M14 50C22 40 40 42 50 50 60 42 78 40 86 50 84 62 66 64 56 58L50 62 44 58C34 64 16 62 14 50Z" fill="' + INK + '"/>' +
      '<ellipse cx="34" cy="52" rx="6" ry="4.5" fill="#ffe486"/><ellipse cx="66" cy="52" rx="6" ry="4.5" fill="#ffe486"/>' +
      '<path d="M36 74C44 80 58 80 66 72" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/><path d="M58 76 60 82 63 75Z" fill="#fff" stroke="' + INK + '" stroke-width="1.8"/>',
      size, 'trickster' + (cls ? ' ' + cls : ''));
  }

  /* ---------------- icons ---------------- */
  const SPARK = 'M15 1 18 12 29 15 18 18 15 29 12 18 1 15 12 12Z';
  const VIAL = 'M15 10V18C7 21 4 27 4 33 4 42 11 48 20 48 29 48 36 42 36 33 36 27 33 21 25 18V10Z';
  const vial = (fill, extra) => '<rect x="13" y="2" width="14" height="8" rx="3" fill="#c9884a" stroke="' + INK + '" stroke-width="2.5"/><path d="' + VIAL + '" fill="' + fill + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' + (extra || '');
  const GEM = 'M14 2 26 11 14 28 2 11Z';
  const I = {
    /* currentColor */
    snail: ['0 0 32 32', '<path d="M3 25C3 22 6 21 9 21H22C25 21 27 19 27 16V10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M26 11 24 5M28 11 31 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M8 21C6 13 12 7 18 10 23 13 21 21 16 20 12 19 13 14 16 14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M2 26H26" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'],
    play: ['0 0 32 32', '<path d="M10 6 26 16 10 26Z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>'],
    comet: ['0 0 32 32', '<path d="M20 4 22.5 10 29 11 24 15.5 25.5 22 20 18.5 14.5 22 16 15.5 11 11 17.5 10Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M11 18 3 26M13 23 7 29M8 15 2 20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'],
    lock: ['0 0 20 20', '<rect fill="currentColor" x="4" y="9" width="12" height="9" rx="2"/><path fill="none" stroke="currentColor" stroke-width="2.4" d="M6.8 9V6.6a3.2 3.2 0 0 1 6.4 0V9"/>'],
    share: ['0 0 24 24', '<path d="M12 3V15M7 8 12 3 17 8M5 13V20H19V13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'],
    map: ['0 0 24 24', '<path d="M3 6 9 3 15 6 21 3V18L15 21 9 18 3 21ZM9 3V18M15 6V21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>'],
    sound: ['0 0 24 24', '<path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15.5 9C17 10.5 17 13.5 15.5 15M18.5 6.5C21.5 9.5 21.5 14.5 18.5 17.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'],
    mute: ['0 0 24 24', '<path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15.5 9.5 20.5 14.5M20.5 9.5 15.5 14.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'],
    chev: ['0 0 24 24', '<path d="M14.5 5 8 12 14.5 19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'],
    back: ['0 0 32 32', '<path d="M11 7H27V25H11L3 16Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M15 12 22 20M22 12 15 20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'],
    'check-line': ['0 0 24 24', '<path d="M4.5 12.8 9.6 18 19.5 6.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>'],
    pause: ['0 0 24 24', '<rect x="5" y="4" width="5" height="16" rx="2" fill="currentColor"/><rect x="14" y="4" width="5" height="16" rx="2" fill="currentColor"/>'],
    x: ['0 0 24 24', '<path d="M6 6 18 18M18 6 6 18" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>'],
    /* drawn */
    'key-back': ['0 0 32 32', '<path d="M11 7H27V25H11L3 16Z" fill="#fff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M15 12 22 20M22 12 15 20" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>'],
    zap: ['0 0 32 32', '<path d="M18 2 6 18H15L12 30 26 12H17Z" fill="#fff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>'],
    coin: ['0 0 40 40', '<circle cx="20" cy="21" r="16" fill="#ef8b00" stroke="' + INK + '" stroke-width="3"/><circle cx="20" cy="18" r="15" fill="#ffc21a" stroke="' + INK + '" stroke-width="3"/><path d="M20 9l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6-4.5-4.1 6-.7z" fill="#ffe486" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>'],
    gem: ['0 0 28 30', '<path d="' + GEM + '" fill="#33c3ff" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/><path d="M8 11 14 2 2 11Z" fill="#9de6ff"/><path d="M2 11H26M8 11 14 2 20 11 14 28" fill="none" stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"/><path d="' + GEM + '" fill="none" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>'],
    'gem-empty': ['0 0 28 30', '<path d="' + GEM + '" fill="#e8d7b8" stroke="#c9ae84" stroke-width="2.5" stroke-linejoin="round"/>'],
    'gem-half': ['0 0 28 30', '<path d="' + GEM + '" fill="#e8d7b8" stroke="#c9ae84" stroke-width="2.5" stroke-linejoin="round"/><path d="M2 11 26 11 14 28Z" fill="#9de6ff"/><path d="' + GEM + '" fill="none" stroke="#5fc0ea" stroke-width="2.5" stroke-linejoin="round"/>'],
    vial: ['0 0 40 50', vial('#6fdc32', '<path d="M6 30C14 27 26 33 34 30" fill="none" stroke="#b6f57a" stroke-width="4" stroke-linecap="round"/><circle cx="14" cy="38" r="2.5" fill="#b6f57a"/>')],
    'vial-empty': ['0 0 40 50', vial('#fff6e3')],
    'vial-bad': ['0 0 40 50', vial('#ff4d5e', '<path d="M6 30C14 27 26 33 34 30" fill="none" stroke="#ff9ca4" stroke-width="4" stroke-linecap="round"/>')],
    heart: ['0 0 32 30', '<path d="M16 27C6 20 2 15 2 10 2 5 6 2 10 2 13 2 15 4 16 6 17 4 19 2 22 2 26 2 30 5 30 10 30 15 26 20 16 27Z" fill="#ff4d5e" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M7 9C7 7 9 6 11 6" stroke="#ffc2c7" stroke-width="3" stroke-linecap="round" fill="none"/>'],
    'heart-x': ['0 0 32 30', '<path d="M16 27C6 20 2 15 2 10 2 5 6 2 10 2 13 2 15 4 16 6 17 4 19 2 22 2 26 2 30 5 30 10 30 15 26 20 16 27Z" fill="#4a3a78" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>'],
    sparkle: ['0 0 30 30', '<path d="' + SPARK + '" fill="#ffe486" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>'],
    'sparkle-c': ['0 0 30 30', '<path d="' + SPARK + '" fill="#4ff0ff" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>'],
    star: ['0 0 32 32', '<path d="M16 2.5 20.2 11 29.5 12.3 22.8 18.8 24.4 28 16 23.6 7.6 28 9.2 18.8 2.5 12.3 11.8 11Z" fill="#ffc21a" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/><path d="M11 13.5 14 13" stroke="#ffe486" stroke-width="2.6" stroke-linecap="round"/>'],
    flame: ['0 0 28 32', '<path d="M14 2C16 9 24 12 24 21 24 27 19 30 14 30 9 30 4 27 4 21 4 15 9 13 10 7 12 10 13 12 14 2Z" fill="#ff4d5e" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/><path d="M14 15C15 19 19 20 19 24 19 27 17 28 14 28 11 28 9 27 9 24 9 21 12 20 14 15Z" fill="#ffc21a"/>'],
    shard: ['0 0 22 26', '<path d="M2 8 14 2 20 18 8 24Z" fill="currentColor" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>'],
    burst: ['-180 -180 360 360', '<path d="M0-170 24-60 120-120 60-24 170 0 60 24 120 120 24 60 0 170-24 60-120 120-60 24-170 0-60-24-120-120-24-60Z" fill="#ffc21a" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/><path d="M0-130 18-46 92-92 46-18 130 0 46 18 92 92 18 46 0 130-18 46-92 92-46 18-130 0-46-18-92-92-18-46Z" fill="#ffe486"/>'],
    mask: ['0 0 36 24', '<path d="M2 6C8 1 14 3 18 7 22 3 28 1 34 6 34 16 26 20 20 15L18 17 16 15C10 20 2 16 2 6Z" fill="#fff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><ellipse cx="10" cy="9" rx="3.5" ry="2.5" fill="' + INK + '"/><ellipse cx="26" cy="9" rx="3.5" ry="2.5" fill="' + INK + '"/>'],
    check: ['0 0 32 32', '<path d="M5 17 13 25 27 8" fill="none" stroke="' + INK + '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 17 13 25 27 8" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'],
    /* the three free-play tiles */
    rock: ['0 0 56 50', '<path d="M14 10 36 4 50 20 44 42 20 46 6 30Z" fill="#ff9fcd"/><path d="M14 10 36 4 30 20Z" fill="#ffd1e6"/><path d="M20 46 44 42 50 20 30 26Z" fill="#d42a7d"/><path d="M14 10 36 4 50 20 44 42 20 46 6 30Z" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M48 4l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>'],
    rig: ['0 0 56 50', '<path d="M10 22H46C46 36 40 46 28 46 16 46 10 36 10 22Z" fill="#8a4dff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><rect x="6" y="17" width="44" height="8" rx="4" fill="#6227d8" stroke="' + INK + '" stroke-width="3"/><circle cx="22" cy="10" r="5" fill="#6fdc32" stroke="' + INK + '" stroke-width="2.5"/><circle cx="34" cy="6" r="3.5" fill="#6fdc32" stroke="' + INK + '" stroke-width="2.5"/><path d="M18 31C20 29 24 29 26 31" stroke="#b993ff" stroke-width="3" fill="none" stroke-linecap="round"/>'],
    bluff: ['0 0 56 50', '<rect x="8" y="8" width="24" height="34" rx="4" fill="#fff6e3" stroke="' + INK + '" stroke-width="3" transform="rotate(-12 20 25)"/><rect x="24" y="6" width="24" height="34" rx="4" fill="#fff6e3" stroke="' + INK + '" stroke-width="3" transform="rotate(10 36 23)"/><g transform="translate(25 15) rotate(10) scale(.6)"><path d="M2 6C8 1 14 3 18 7 22 3 28 1 34 6 34 16 26 20 20 15L18 17 16 15C10 20 2 16 2 6Z" fill="#ff4fa3" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/><ellipse cx="10" cy="9" rx="3.5" ry="2.5" fill="' + INK + '"/><ellipse cx="26" cy="9" rx="3.5" ry="2.5" fill="' + INK + '"/></g>']
  };
  function icon(name, size, cls) {
    const d = I[name]; if (!d) return '';
    const vb = d[0].split(' ').map(Number);
    return svg(d[0], d[1], size, 'ic ic-' + name + (cls ? ' ' + cls : ''), null, vb[3] / vb[2]);
  }

  /* ---------------- rank shield: Rookie 0 … Legend 6 ---------------- */
  function badge(idx, size) {
    idx = Math.max(0, Math.min(6, idx | 0));
    const legend = idx >= 6, star = idx >= 3, n = legend ? 3 : (idx % 3) + 1;
    const fill = legend ? '#ffc21a' : '#8a4dff', hi = legend ? '#ffe486' : '#b993ff', sh = legend ? '#ef8b00' : '#6227d8';
    let b = '<path d="M26 2 48 14V40L26 56 4 40V14Z" fill="' + fill + '" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M6.5 38.5 26 52.5 45.5 38.5V41L26 55 6.5 41Z" fill="' + sh + '"/>' +
      '<path d="M9 17 26 7 43 17" fill="none" stroke="' + hi + '" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M26 2 48 14V40L26 56 4 40V14Z" fill="none" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>';
    if (star) b += '<path d="M26 12.5 28.4 17.3 33.6 18 29.8 21.6 30.7 26.8 26 24.3 21.3 26.8 22.2 21.6 18.4 18 23.6 17.3Z" fill="#4ff0ff" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>';
    else b += '<path d="M26 12 31 22 26 30 21 22Z" fill="#4ff0ff" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>';
    const gap = 7.5, y0 = star ? 32 : 36 - (n - 1) * gap / 2 + 2;
    for (let i = 0; i < n; i++) b += '<path d="M17 ' + (y0 + i * gap + 5) + 'l9-6 9 6" fill="none" stroke="' + (legend ? INK : '#fff') + '" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>';
    return svg('0 0 52 58', b, size, 'badge' + (legend ? ' legend' : ''), null, 58 / 52);
  }

  /* ---------------- sticker (collectibles only): a scalloped disc with a white rim and an ink outline ---------------- */
  function sticker(inner, o, size) {
    o = o || {};
    const pts = [];
    for (let i = 0; i < 28; i++) { const a = i * Math.PI / 14, r = i % 2 ? 27 : 30; pts.push((32 + r * Math.cos(a)).toFixed(1) + ',' + (32 + r * Math.sin(a)).toFixed(1)); }
    const scallop = '<polygon points="' + pts.join(' ') + '" stroke-linejoin="round"';
    return svg('0 0 64 64', scallop + ' fill="#fff" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="32" cy="32" r="22" fill="' + (o.fill || '#33c3ff') + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<path d="M17 25C20 17 27 13 34 13" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="4" stroke-linecap="round"/>' + (inner || ''), size, 'sticker');
  }

  /* ---------------- scenery ---------------- */
  const island = () => svg('0 0 300 120',
    '<path d="M20 30C60 18 240 18 280 30 276 50 240 60 214 70L190 112 170 80 150 118 128 78 104 104 86 70C56 60 24 50 20 30Z" fill="#6227d8" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
    '<path d="M20 30C60 18 240 18 280 30 276 42 250 46 230 46H70C50 46 24 42 20 30Z" fill="#6fdc32" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
    '<path d="M40 30C90 23 210 23 260 30" fill="none" stroke="#b6f57a" stroke-width="5" stroke-linecap="round"/>' +
    '<path d="M232 46 240 16 250 46ZM250 46 256 28 262 46Z" fill="#4ff0ff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M52 46 58 26 66 46Z" fill="#ff9fcd" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>', 0, 'island');
  const cloud = () => svg('0 0 150 60', '<path d="M10 50C0 50 0 34 14 32 14 18 32 12 42 22 48 6 76 6 82 22 92 14 110 18 110 32 126 30 132 50 118 50Z" fill="var(--cloud, #fff0f6)" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/><path d="M14 48H116" stroke="var(--cloud-sh, #f3b6d6)" stroke-width="5" stroke-linecap="round"/>', 0, 'cloud');
  const sun = () => svg('0 0 170 170', '<circle cx="85" cy="85" r="72" fill="#ffd66b" stroke="' + INK + '" stroke-width="4"/><path d="M40 56C52 36 78 28 100 34" fill="none" stroke="#fff3c0" stroke-width="8" stroke-linecap="round"/>', 0, 'sunball');
  const moon = () => svg('0 0 120 120', '<path d="M78 10C52 14 34 36 34 62 34 90 56 110 84 110 92 110 100 108 106 104 96 108 60 104 50 72 42 46 58 20 78 10Z" fill="#fff3c0" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/><circle cx="58" cy="82" r="5" fill="#f0d9b0"/><circle cx="52" cy="58" r="3.5" fill="#f0d9b0"/>', 0, 'moonball');

  /* ---------------- maths colouring (opt-in): f(x) → <span class="fn">f</span>(<var>x</var>) ----------------
     Works on text between tags only; leaves everything inside an element whose class includes "ask" alone (that is prose).
     A lone letter counts as a variable; a lone f g h p q (or M N) right before "(" counts as a function name. */
  const VARS = /[a-zA-Zθ]/, FN = /^[fghpqMN]$/;
  function mathify(html) {
    const parts = String(html == null ? '' : html).split(/(<[^>]*>)/);
    let skip = 0; const stack = [];
    return parts.map(p => {
      if (!p) return p;
      if (p.charAt(0) === '<') {
        if (/^<\//.test(p)) { const top = stack.pop(); if (top) skip--; }
        else if (!/\/>$/.test(p) && !/^<(br|img|hr|input|wbr)\b/i.test(p)) { const ask = /class="[^"]*\bask\b/.test(p) || skip > 0 || /^<(var|code)\b/i.test(p) || /class="[^"]*\b(fn|v|n)\b/.test(p); stack.push(ask); if (ask) skip++; }
        return p;
      }
      if (skip) return p;
      let out = '';
      for (let i = 0; i < p.length; i++) {
        const c = p.charAt(i), prev = p.charAt(i - 1), next = p.charAt(i + 1);
        if (c === '&') { const m = /^&[#a-z0-9]+;/i.exec(p.slice(i)); if (m) { out += m[0]; i += m[0].length - 1; continue; } }
        const lone = VARS.test(c) && !VARS.test(prev || ' ') && !VARS.test(next || ' ') && prev !== '&';
        if (lone && next === '(' && FN.test(c)) out += '<span class="fn">' + c + '</span>';
        else if (lone && /[a-zθ]/.test(c) && c !== 'a' && c !== 'e' && c !== 'i' && c !== 'o') out += '<var>' + c + '</var>';
        else out += c;
      }
      return out;
    }).join('');
  }

  /* ---------------- sky by the clock ---------------- */
  const THEME = { dawn: '#6a5ad8', day: '#2fb4ff', dusk: '#2d1a72', night: '#170d3a' };
  function skyFor(h) { return h >= 5 && h < 9 ? 'dawn' : h >= 9 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'; }
  function sky(hour) {
    let h = hour;
    if (typeof h !== 'number') { const t = MP.clock && MP.clock.now ? MP.clock.now() : Date.now(); h = new Date(t).getHours(); }
    const s = skyFor(h);
    try {
      const d = root.document;
      if (d && d.body) {
        if (d.body.getAttribute('data-sky') !== s) d.body.setAttribute('data-sky', s);
        const m = d.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', THEME[s]);
      }
    } catch (e) {}
    return s;
  }

  MP.art = { glim, trickster, icon, badge, sticker, island, cloud, sun, moon, mathify, sky, faces: () => ['cool', 'think', 'happy', 'oops'], icons: () => Object.keys(I) };

  if (root.document) {
    const d = root.document;
    if (d.body) sky(); else d.addEventListener('DOMContentLoaded', () => sky());
    d.addEventListener('visibilitychange', () => { if (!d.hidden) sky(); });
    setInterval(() => { if (!d.hidden) sky(); }, 60000);
  }
})(typeof window !== 'undefined' ? window : globalThis);
