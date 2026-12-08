/* OUTPOST Asteroids: the drill game. Rocks carry a wordless problem; a typed number fires the laser.

   Sortie    waves of 8 rocks + 1 boss (free play: 3 waves; opts.noBoss = no boss, the hub's "one more rock wave"). Today's run act 1 (opts.run): opts.n rocks (8), no boss: the run's
             boss is act 2. Up to 3 rocks live, at most 2 of them drifters; a soft-heavy wave (more drifters than timed) keeps 2 live,
             and at Cruise at most 2 timed rocks fall at once. Chill is calmer still: 2 rocks live, 1 timed, spaced ≥ CHILL_GAP.
             New rocks are spaced SPAWN_GAP × speed apart, the first after START_GAP, so the field fills one rock at a time.
   Speed     read per rock when it is dealt: timed fall = clamp(pace() × MP.speed.factor(mode), 8, 150) s (Chill = 3×, up to
             150 s); boss 90 s × factor;
             challenge ignores speed (20 s / 90 s). Zoom (MP.speed.bonus) pays ×1.25 on first-try clean kills of timed rocks.
             "fast" is measured against the Cruise fall, and a timed rock records ms ≤ its Cruise fall (Chill cannot ratchet pace).
   Rocks     timed (fluent skills) fall and cost a shield if they land;
             drifters (everything else, blue) drift down over DRIFT s × speed while their tip (the kill's points) shrinks to half.
             A drifter that lands costs no shield, no pot and no multiplier: it shows its answer (a twin later) and is
             recorded slow (no box move, not a "real answer"). The cost of ignoring one is the tip it lost and the points it never paid.
   Shots     checked against the reticle's rock first, then the others. Unreadable input costs nothing.
             A readable miss jams the gun 1.2 s and drops the multiplier; a second miss on the same rock (timed or
             drifter) burns the pot and cracks it: the answer alone, big, for OPEN_T (1.2 s), then it clears. The field never
             freezes. A new-numbers twin comes back ~3 rocks later. A drifter left alone for 20 s offers "Show" (same reveal,
             pot and multiplier kept).
   "?"       a round button on the targeted rock's bottom-left corner (in the field, far from ⚡). A tap pauses everything
             (clock, motion, spawns) and opens "How to solve it": the method worked on a twin of the same form (core's
             item().twin()), skill rule + the twin's why in 2–4 steps, then its answer. No twin: this rock's why, answer hidden.
             The rock asked about is then soft: record() gets soft:true (no box move, not a real answer), no Zoom, no "fast".
   Pot/Bank  kill = +10 × multiplier into the pot (gold ×3), multiplier +1 up to ×5; a timed rock killed in the first
             third of its fall adds +5 × multiplier ("fast"). Bank moves pot → score, back to ×1.
   Boss      alone, bounty 100; on a clock (90 s) only if its skill is fluent (pace() non-null), else it holds like a
             drifter. Hint pulls the next step as a mini-problem and halves the bounty; a boss beaten with any hint is
             recorded ok:false (it still pays the reduced bounty).
   Early on  a sortie with fewer than 4 timed rocks turns slots 4, 6 and 8 of its FIRST wave into timed repeats of skills he has
             already killed first-try in this sortie, so something real falls in the first minute and Bank means something.
   Run       opts.run = {act, of, pot}: a "Run pot" strip shows the carried pot plus what he has banked; result.pot = run.pot + score.
   Freeze    ❄️ in the top bar, FREEZES charges per wave (refilled each wave; none in challenge or at the boss; disabled with
             no target). A tap freezes the field (clock, motion, spawns, a sky tint + "Frozen: take your time") while the keypad
             stays live for the TARGETED rock only. It ends on a right answer, a miss (normal miss rules), or a second tap (the
             charge is spent anyway). A frozen kill records ok WITHOUT ms (pace never hears it; still a box move and a real
             answer: slow:true would cost both), pays the kill at the current multiplier but never steps it up, no Zoom, no fast.
             Each unused charge pays FRZ_BONUS into the banked score at wave end ("❄️ ×2 unused +20").
   Review    the end screen shows the score first, then "Review N missed": every rock missed or landed this sortie (one per
             skill, ≤ REVIEW_MAX), each dealt again with new numbers, untimed. Answer or Skip, then the answer + why; Next / End.
   Scheduler record() once per rock at the moment its outcome is decided, note() for every other wrong string.

   Layout in a lane: a rock never overlaps the one below it (the old game's stall rule). Drifters stack down from
   the holding line; a timed rock sharing a lane with a drifter starts below it, so nothing can hide behind a drifter.
   Nothing here touches localStorage, and nothing is exposed on window.

   Look      (look B, css/asteroids.css) rocks are flat candy crystals (an SVG body stretched to the rock, one hi and one sh facet,
             a 3 px ink outline that never scales) with the maths on a cream plate in ink. Timed rocks are pink or grape, gold
             (due) is sun with a ×3 chip, a drifter is a round sky pebble with a "+N" tip chip whose meter shrinks, the boss is a
             bigger spiky tomato crystal. mth() colours f(x): function names pink, variables grape, on pure-maths lines only.
             Glim sits in the field's bottom-left corner and is the gun: think while a rock is targeted, cool when none is,
             happy (hop) on a kill, oops on a miss or a landing, back after ~800 ms. A ×10 streak turns his crystal gold.
             A kill: shards, a starburst with the answer stamped on it, coins flying to the pot, streak chips at ×3 / ×5 / ×10,
             all inside --cel (0.9 s, 0.45 s on Zoom). Reduced motion: no shards, coins or bursts; the face and a still chip only. */
(function () {
  'use strict';
  const MP = window.MP;
  if (!MP || !MP.game || !MP.ui || !MP.sched || !MP.ans) return;
  const U = MP.util, A = MP.ans, el = MP.ui.el, sfx = MP.ui.sfx, clamp = U.clamp, esc = U.esc, doc = document;

  const LIVE = 3, SOFT_LIVE = 2, DRIFT_LIVE = 2, CALM_TIMED = 2, WAVE = 8, SHIELDS = 3, MAX_MULT = 5, KILL = 10, GOLD = 3;
  const JAM = 1.2, OPEN_T = 1.2, FAST = 5, FAST_PART = 1 / 3, MIN_TIMED = 4, BOSS_FALL = 90, BOSS_BOUNTY = 100, CH_FALL = 20, HIT_COST = 50, SHOW_AFTER = 20;
  const DRIFT = 45, TIP_FLOOR = 0.5, REPEATS = 3, FALL_MIN = 8, FALL_MAX = 150, SPAWN_GAP = 1.6, KILL_GAP = 0.4, START_GAP = 1.0, WAVE_GAP = 1.0;
  const CHILL_LIVE = 2, CHILL_TIMED = 1, CHILL_GAP = 6, REVIEW_MAX = 6, FREEZES = 3, FRZ_BONUS = 10;
  const DOWN = window.PointerEvent ? 'pointerdown' : 'ontouchstart' in window ? 'touchstart' : 'mousedown';
  /* ---------- art (look B) ---------- */
  const ART = MP.art || {};
  const icon = (n, s) => (ART.icon ? ART.icon(n, s) : '');
  const glimSvg = (face, gold) => (ART.glim ? ART.glim(face, 0, { gold: !!gold }) : '');
  /* crystal bodies, viewBox 0 0 100 100 stretched to the rock: [outline, hi facet, sh facet]. The facets share the outline's
     top / bottom edges, so they never poke out. Fill colours come from the rock's --c / --hi / --sh (css). */
  const CRYS = {
    v0: ['M1 30 20 3 80 0 99 22 100 74 76 100 22 98 0 76Z', 'M1 30 20 3 80 0 99 22 74 20 28 22Z', 'M0 76 22 98 76 100 100 74 72 84 26 84Z'],
    v1: ['M0 40 14 6 60 0 96 10 100 62 86 96 38 100 4 86Z', 'M0 40 14 6 60 0 96 10 62 16 18 22Z', 'M4 86 38 100 86 96 100 62 82 84 36 86Z'],
    v2: ['M6 14 50 0 94 12 100 50 94 88 50 100 8 90 0 50Z', 'M0 50 6 14 50 0 94 12 72 20 24 22Z', 'M0 50 8 90 50 100 94 88 100 50 86 82 50 86 14 80Z'],
    pebble: ['M12 10C30 0 70 0 88 10 100 20 100 80 88 90 70 100 30 100 12 90 0 80 0 20 12 10Z', 'M3 28C6 14 22 4 50 4 78 4 94 14 97 28 76 20 24 20 3 28Z', 'M3 72C24 82 76 82 97 72 94 86 78 96 50 96 22 96 6 86 3 72Z'],
    boss: ['M0 34 10 4 24 20 36 0 50 16 64 0 76 20 90 4 100 34 98 80 78 100 22 100 2 80Z', 'M0 34 10 4 24 20 36 0 50 16 64 0 76 20 90 4 100 34 74 30 50 34 26 30Z', 'M2 80 22 100 78 100 98 80 72 88 28 88Z']
  };

  const crystal = s => { const c = CRYS[s] || CRYS.v0; return '<svg class="ast-crys" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="d" d="' + c[0] + '" transform="translate(0 4.5)"/><path class="c" d="' + c[0] + '"/><path class="h" d="' + c[1] + '"/><path class="s" d="' + c[2] + '"/><path class="o" d="' + c[0] + '" vector-effect="non-scaling-stroke"/></svg>'; };
  /* target brackets: four ink-backed corners, pinned to the rock's corners whatever its size */
  const RET = (() => {
    const c = (x, y, d) => '<svg x="' + x + '" y="' + y + '" overflow="visible"><path class="k" d="' + d + '"/><path class="l" d="' + d + '"/></svg>';
    return '<svg class="ast-ret" aria-hidden="true" focusable="false">' + c('0', '0', 'M2 22V12Q2 2 12 2H22') + c('100%', '0', 'M-22 2H-12Q-2 2-2 12V22') +
      c('0', '100%', 'M2 -22V-12Q2-2 12-2H22') + c('100%', '100%', 'M-22-2H-12Q-2-2-2-12V-22') + '</svg>';
  })();
  /* the colour each rock breaks into */
  const SHARD = { pink: '#ff4fa3', grape: '#8a4dff', sun: '#ffc21a', sky: '#33c3ff', tomato: '#ff4d5e' };
  const hueOf = k => (k.boss ? 'tomato' : k.gold ? 'sun' : k.drift ? 'sky' : k.seq % 2 ? 'grape' : 'pink');

  /* maths colouring for look B: f(x) reads as a name. A line of pure maths (every letter run is one letter, a two-letter
     product like "kx", or sin cos tan log) gets function names pink and every variable grape. A line with words in it
     ("50 km/h for 4 h", "f is linear") only gets its function calls marked, so units and prose stay ink.
     Tags pass through untouched; nothing inside .ask, .slot, .said-a, .fn, var or .n is touched. */
  const MTH_SKIP = /class="[^"]*\b(ask|slot|said-a|fn|v|n)\b/, MTH_WORD = { sin: 1, cos: 1, tan: 1, log: 1 };
  const MTH_2 = /^(of|is|on|by|to|km|cm|mm|kg|in|at|or|an|if|as|be|so|up|no|it|do|go|us|am|pm|ft)$/i;
  function mth(html) {
    const parts = String(html == null ? '' : html).split(/(<[^>]*>)/), skipAt = [];
    let skip = 0, plain = '';
    const walk = fn => { skip = 0; const st = []; return parts.map(p => {
      if (!p) return p;
      if (p.charAt(0) === '<') {
        if (/^<\//.test(p)) { if (st.pop()) skip--; }
        else if (!/\/>$/.test(p) && !/^<(br|img|hr|wbr)\b/i.test(p)) { const s = skip > 0 || MTH_SKIP.test(p) || /^<(var|svg)\b/i.test(p); st.push(s); if (s) skip++; }
        return p;
      }
      return skip ? p : fn(p);
    }); };
    walk(t => { plain += ' ' + t.replace(/&[#a-z0-9]+;/gi, ' '); return t; });
    const runs = plain.match(/[A-Za-zθ]+/g) || [];
    if (!runs.length) return html;
    const pure = runs.every(w => w.length === 1 || MTH_WORD[w] || (w.length === 2 && /^[a-z]{2}$/.test(w) && !MTH_2.test(w)));
    return walk(t => t.replace(/&[#a-z0-9]+;|[A-Za-zθ]+/gi, (w, at, s) => {
      if (w.charAt(0) === '&' || MTH_WORD[w]) return w;
      const call = w.length === 1 && /^[fghpqMN]$/.test(w) && s.charAt(at + 1) === '(';
      if (call) return '<span class="fn">' + w + '</span>';
      if (!pure || w.length > 2) return w;
      return w.split('').map(c => '<var>' + c + '</var>').join('');
    })).join('');
  }

  const nf = n => (n < 0 ? '−' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const wall = () => (window.performance && performance.now ? performance.now() : Date.now());
  const typed = s => esc(s).replace(/-/g, '−');
  const lines = p => String(p == null ? '' : p).split(/<br\s*\/?>/i).map(l => '<div class="ln">' + mth(l) + '</div>').join('');
  /* the answer as he should have typed it: a stacked fraction when the rock asked for one or the decimal never ends */
  const oneAns = (v, asFrac) => {
    const whole = Math.abs(v - Math.round(v)) < 1e-9, f = whole ? null : A.asFraction(Math.abs(v));
    if (f && (asFrac || !A.same(v, Math.round(v * 1e4) / 1e4))) { const q = f.split('/'); return (v < 0 ? '−' : '') + MP.fmt.frac(q[0], q[1]); }
    return A.showNum(v);
  };
  const showAns = (spec, fmt) => {
    if (spec.show) return String(spec.show);
    const fr = /frac/i.test(fmt || '');
    return spec.t === 'num' ? oneAns(spec.v, fr) : spec.v.map(v => oneAns(v, fr)).join(spec.t === 'set' ? ' and ' : ' or ');
  };
  /* the answer as a statement in notation: the item's `fill` ("h(?) = 16", "k = ?", "x² + 4x + 3 = (x + ?)(x + ?)") with the
     answer in each box, so a question asked in words comes back as maths. Items without a fill show the bare answer. */
  const said = (x, fmt) => {
    const spec = x.ans, fill = x.fill;
    if (!fill || spec.t === 'any' || !/\?/.test(fill)) return '<b class="said-a">' + showAns(spec, fmt) + '</b>';
    const fr = /frac/i.test(fmt || ''), vals = spec.t === 'num' ? [spec.v] : spec.v, slots = fill.split('?').length - 1;
    let i = 0;
    const out = fill.replace(/\?/g, () => '<b class="said-a">' + (spec.show && slots === 1 ? String(spec.show) : slots === vals.length ? oneAns(vals[i++], fr) : showAns(spec, fmt)) + '</b>')
      .replace(/([+−]) <b class="said-a">−/g, (m, s) => (s === '+' ? '−' : '+') + ' <b class="said-a">');   // "(x + ?)" with −7 reads "(x − 7)"
    return '<span class="said">' + out + '</span>';
  };
  const logQ = x => x.q || x.p;                                        // the log keeps the checkable text: "C = 6k + 38 ; C = 92; k = ?"
  const secs = ms => { const s = ms / 1000; return (s < 10 ? Math.round(s * 10) / 10 : Math.round(s)) + ' s'; };
  const retrigger = (node, cls) => { if (!node) return; node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };

  /* speed: MP.speed lives in core.js; anything missing or odd reads as Cruise. Challenge ignores it. */
  function spdFactor(g) { if (g.mode === 'challenge') return 1; try { const f = MP.speed && MP.speed.factor ? Number(MP.speed.factor(g.mode)) : 1; return f > 0 && isFinite(f) ? f : 1; } catch (e) { return 1; } }
  function spdBonus(g) { if (g.mode === 'challenge') return 1; try { const b = MP.speed && MP.speed.bonus ? Number(MP.speed.bonus(g.mode)) : 1; return b >= 1 && isFinite(b) ? b : 1; } catch (e) { return 1; } }
  function spdName() { try { return MP.speed && MP.speed.get ? MP.speed.get() : 'cruise'; } catch (e) { return 'cruise'; } }
  const chill = g => g.mode !== 'challenge' && spdName() === 'chill';
  const moves = r => r.timed || r.drift;                               // everything but a holding boss is on its way down

  let G = null;   // the mounted sortie; null when nothing is mounted

  /* ---------- plumbing ---------- */
  function on(g, target, ev, fn, o) { target.addEventListener(ev, fn, o); g.off.push(() => target.removeEventListener(ev, fn, o)); }
  function later(g, fn, ms) { const id = setTimeout(() => { g.timers.delete(id); if (!g.dead) fn(); }, ms); g.timers.add(id); return id; }
  function figCss() {
    if (!MP.fig || !MP.fig.css || doc.getElementById('mp-fig-css')) return;
    const s = doc.createElement('style'); s.id = 'mp-fig-css'; s.textContent = MP.fig.css; doc.head.appendChild(s);
  }
  /* play clock in ms: wall-clock time, minus pauses and the "?" popup (the field is hidden then) */
  function actNow(g) { return g.act + (g.running ? wall() - g.actFrom : 0); }
  function clockRun(g, run) { if (run === g.running) return; if (run) g.actFrom = wall(); else g.act += wall() - g.actFrom; g.running = run; }
  /* latency = play-clock time the rock has been on screen. With three rocks live that includes waiting its turn, which is what
     MP.sched.pace() needs: the fall time it hands back (2.5 × the median) is measured against the same three-at-once queue. */
  function lat(g, k) { return Math.max(0, Math.round(actNow(g) - k.born)); }

  /* ---------- mount ---------- */
  function mount(root, opts) {
    if (G) unmount();
    opts = opts || {};
    const mode = opts.mode === 'today' || opts.mode === 'challenge' ? opts.mode : 'free';
    const g = G = {
      root, opts, mode, dead: false, off: [], timers: new Set(), phase: 'load', reduced: false,
      waves: [], wi: 0, queue: [], stage: 'wave', bossUnit: null, bossDone: null, beat: 0, introUnits: [],
      rocks: [], seq: 0, manual: null, target: null, lastLane: -1, pips: [], wait: 0, defer: 0,
      score: 0, pot: 0, mult: 1, shields: SHIELDS, impacts: 0, shownScore: 0, shownPot: 0,
      buf: '', jam: 0, paused: false, bannerT: 0, helpKey: '', frzN: 0, frozenK: null, frzBonus: 0, frzUnused: 0,
      act: 0, actFrom: 0, running: false, time: 0, sized: 0,
      stats: [], missed: {}, tip: false, bankTip: false, tipT: 0, dry: !!opts.dry, replay: false,
      fast: 0, zoom: 0, firsts: [], repeated: {}, cap: LIVE, gap: 0,
      run: mode === 'today' && opts.run && typeof opts.run === 'object' ? { act: Number(opts.run.act) || 1, of: Number(opts.run.of) || 3, pot: Math.max(0, Math.round(Number(opts.run.pot) || 0)) } : null,
      L: { ok: false }, stars: [], beams: [], sparks: [], flyers: [], floats: [], shipX: 0
    };
    try { g.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    try { g.tip = !MP.store.setting('astHint'); g.bankTip = !MP.store.setting('astBank'); } catch (e) {}
    figCss();
    plan(g);
    build(g);
    if (!g.waves.length) return empty(g);
    MP.ui.intro(g.introUnits, () => { if (G === g && !g.dead) start(g); });
  }

  function plan(g) {
    const o = g.opts; let units = [], boss = null;
    try {
      if (g.mode === 'challenge') {
        const ch = MP.sched.challenge(o.challenge, 2 * WAVE) || {};
        units = (ch.rocks || []).filter(r => r && r.item).map(r => ({ id: r.id, tier: r.tier, gold: false, made: r }));
        if (ch.boss && ch.boss.item) boss = { id: ch.boss.id, tier: ch.boss.tier, boss: true, made: ch.boss };
        g.beat = (o.challenge && o.challenge.beat) || 0;
        const had = MP.mission.challenge();                                 // a seed he has already scored: this run is a replay (no second share)
        g.replay = !!(had && o.challenge && had.seed === o.challenge.seed && had.score != null);
      } else {
        const n = Number(o.n), total = n >= 1 ? clamp(Math.round(n), 1, 6 * WAVE) : g.mode === 'today' ? 2 * WAVE : 3 * WAVE;   // opts.n = rocks (the hub sends 8 or 16)
        const done = (o && o.mode === 'today' && o.resume && Array.isArray(o.resume.done) ? o.resume.done.filter(x => typeof x === 'string') : []);   // opts.resume: units already recorded before a reload deal no second time
        units = (MP.sched.next('reflex', Math.max(1, total - done.length), { exclude: done }) || []).map(u => ({ id: u.id, tier: u.tier, gold: !!u.gold }));
        /* a run's act 1 is 8 rocks with no boss: the run's boss is act 2 (Rig), and a 90 s boss would double a 2-minute act */
        const b = units.length && !g.run && !o.noBoss ? (MP.sched.next('reflex', 1, { boss: true, exclude: units.map(u => u.id) }) || [])[0] : null;
        if (b) boss = { id: b.id, tier: b.tier, boss: true };
        g.introUnits = units.map(u => u.id).concat(boss ? [boss.id] : []);
      }
    } catch (e) { units = []; }
    for (let i = 0; i < units.length; i += WAVE) g.waves.push(units.slice(i, i + WAVE));
    g.bossUnit = boss;
    /* nearly nothing would fall (the first weeks): a few plain slots of the FIRST wave, from its 4th rock on, may become timed
       repeats (see repeatFor()), so something real falls in the first minute */
    if (g.mode !== 'challenge' && g.waves.length && units.filter(u => paceOf(u.id) != null).length < MIN_TIMED) {
      const first = g.waves[0]; let k = 0;
      for (const i of [3, 5, 7, 6, 4]) if (k < REPEATS && first[i] && !first[i].gold && paceOf(first[i].id) == null) { first[i].swap = true; k++; }
    }
  }
  function paceOf(id) { try { const p = MP.sched.pace(id, 'reflex'); return typeof p === 'number' && p > 0 ? p : null; } catch (e) { return null; } }
  /* a timed repeat (new numbers) of a skill he killed first-try earlier in this sortie and that the scheduler now calls fluent */
  function repeatFor(g, u) {
    if (paceOf(u.id) != null) return null;
    if (u.swap) u.swap = false;
    const id = g.firsts.find(x => !g.repeated[x] && x !== u.id && !g.rocks.some(r => r.id === x) && paceOf(x) != null);
    if (!id) { u.swap = true; return null; }                               // nothing to repeat yet: the slot may try again later
    g.repeated[id] = true;
    return { id, repeat: true, gold: false };
  }

  function build(g) {
    const r = g.el = el('div', 'ast');
    r.dataset.mode = g.mode;
    /* the celebration budget: 0.9 s, half on Zoom (css reads --cel) */
    g.cel = g.mode !== 'challenge' && spdName() === 'zoom' ? 0.45 : 0.9;
    r.style.setProperty('--cel', g.cel + 's');
    r.innerHTML =
      '<div class="ast-hud">' +
        '<div class="ast-shields" role="img" aria-label="Shields"></div>' +
        '<div class="ast-wave"><b class="ol-s"></b><span class="ast-pips"></span></div>' +
        '<div class="ast-score" aria-label="Score">' + icon('coin') + '<b>0</b></div>' +
        '<button class="btn cream round ast-pausebtn" type="button" tabindex="-1" aria-label="Pause">' + icon('pause') + '</button>' +
        /* a second row on a phone (inline on wide screens): the run's pot, and the speed pill right under pause */
        '<div class="ast-sub">' + (g.run ? '<div class="ast-runpot">' + icon('coin') + '<span class="lbl">Run pot</span><b>' + nf(g.run.pot) + '</b><span class="act">Act ' + g.run.act + '<span class="of"> of ' + g.run.of + '</span></span></div>' : '<i></i>') +
          (g.mode !== 'challenge' ? '<button class="ast-frz" type="button" tabindex="-1" aria-label="Freeze the field"><span class="ic" aria-hidden="true">❄️</span><b class="n">' + FREEZES + '</b></button>' : '') +
          '<div class="ast-speed"></div></div>' +
      '</div>' +
      '<div class="ast-field">' +
        '<canvas class="ast-fx"></canvas>' +
        (g.beat ? '<div class="ast-beat"><div class="trk"><i></i><i></i></div><span>Tutor ' + nf(g.beat) + '</span></div>' : '') +
        '<div class="ast-banner ol"></div>' +
        '<div class="ast-rocks"></div>' +
        '<div class="ast-ship"><div class="ast-glim">' + glimSvg('cool') + '</div></div><div class="ast-say hide"></div>' +
        '<button class="ast-ask hide" type="button" tabindex="-1" aria-label="How do I solve this?">?</button>' +
        '<div class="ast-cel"></div><div class="ast-icelbl" aria-live="polite">Frozen: take your time</div>' +
      '</div>' +
      '<div class="ast-deck">' +
        '<div class="ast-tip hide"></div>' +
        '<div class="ast-console">' +
          '<button class="ast-bank" type="button" tabindex="-1" aria-label="Bank the pot"><span class="ast-mult">×1</span><span class="ast-bankcol"><b class="ast-pot">0</b><small>Bank</small></span></button>' +
          '<div class="readout ast-readout"></div>' +
          '<button class="btn sky sm ast-help hide" type="button" tabindex="-1"></button>' +
        '</div>' +
        '<div class="ast-pad"></div>' +
      '</div>' +
      '<div class="ast-fly" aria-hidden="true"></div>' +
      '<div class="ast-pause hide" role="dialog" aria-label="Paused"><div class="panel"><div class="ast-pglim">' + glimSvg('cool') + '</div><h2>Paused</h2><p class="muted">The rocks are hidden until you are back.</p>' +
        '<div class="stack"><button class="btn go" type="button" data-a="resume">Resume</button><button class="btn cream" type="button" data-a="quit">Quit</button></div></div></div>' +
      '<div class="ast-how hide" role="dialog" aria-label="How to solve it"></div>';
    g.root.appendChild(r);
    const q = s => r.querySelector(s);
    g.shieldsEl = q('.ast-shields'); g.waveEl = q('.ast-wave b'); g.pipsEl = q('.ast-pips'); g.scoreEl = q('.ast-score b');
    g.field = q('.ast-field'); g.canvas = q('.ast-fx'); g.rocksEl = q('.ast-rocks'); g.shipEl = q('.ast-ship'); g.glimEl = q('.ast-glim');
    g.sayEl = q('.ast-say'); g.celEl = q('.ast-cel'); g.flyEl = q('.ast-fly');
    g.bannerEl = q('.ast-banner'); g.beatEl = q('.ast-beat'); g.tipEl = q('.ast-tip');
    g.bankEl = q('.ast-bank'); g.multEl = q('.ast-mult'); g.potEl = q('.ast-pot'); g.readEl = q('.ast-readout');
    g.helpEl = q('.ast-help'); g.padEl = q('.ast-pad'); g.pauseEl = q('.ast-pause'); g.runEl = q('.ast-runpot b');
    g.askEl = q('.ast-ask'); g.howEl = q('.ast-how'); g.frzEl = q('.ast-frz');
    g.face = 'cool'; g.faceT = 0; g.streak = 0; g.gold = false;
    /* the speed pill sits in the top bar by pause: far from the rocks' questions and from ⏎. A change applies from the next rock. */
    const slot = q('.ast-speed');
    try { if (MP.ui.speedPill) g.pill = MP.ui.speedPill(slot, { mode: g.mode }); } catch (e) { g.pill = null; }
    if (!g.pill || !g.pill.el) { slot.parentNode.removeChild(slot); if (!g.run && !g.frzEl) { const sub = q('.ast-sub'); sub.parentNode.removeChild(sub); } }
    try { g.ctx = g.canvas.getContext('2d'); } catch (e) { g.ctx = null; }

    on(g, q('.ast-pausebtn'), 'click', () => pause(g));
    on(g, g.pauseEl, 'click', e => { const b = e.target.closest ? e.target.closest('[data-a]') : null; if (!b) return; if (b.dataset.a === 'resume') resume(g); else quit(g); });
    on(g, g.bankEl, DOWN, e => { e.preventDefault(); bank(g); });
    on(g, g.helpEl, DOWN, e => { e.preventDefault(); help(g); });
    on(g, g.askEl, DOWN, e => { e.preventDefault(); e.stopPropagation(); ask(g); });
    if (g.frzEl) on(g, g.frzEl, DOWN, e => { e.preventDefault(); e.stopPropagation(); freezeTap(g); });
    on(g, g.howEl, 'click', e => { const b = e.target.closest ? e.target.closest('[data-a]') : null; if (b && b.dataset.a === 'got') resume(g); });
    on(g, g.rocksEl, DOWN, e => {
      if (g.phase !== 'play' || g.paused || g.frozenK) return;
      const node = e.target.closest ? e.target.closest('.ast-rock') : null, k = node && g.rocks.find(x => x.el === node);
      if (k) { g.manual = k; aim(g); sfx('tick'); }
    });
    on(g, doc, 'keydown', e => keys(g, e));
    on(g, doc, 'visibilitychange', () => { if (doc.hidden) pause(g); });
    const resize = () => { if (!g.dead) measure(g); };
    on(g, window, 'resize', resize); on(g, window, 'orientationchange', resize);
    if (window.ResizeObserver) { g.ro = new ResizeObserver(resize); g.ro.observe(g.field); }
    hud(g); readout(g);
  }

  function empty(g) {
    g.phase = 'empty';
    g.pauseEl.innerHTML = '<div class="panel"><h2>No rocks yet</h2><p class="muted">Nothing is unlocked for the drill right now.</p><div class="stack"><button class="btn go" type="button" data-a="quit">Back</button></div></div>';
    g.pauseEl.classList.remove('hide');
  }

  function start(g) {
    g.phase = 'play';
    if (g.tip) { tip(g, 'Type the answer, then ' + icon('zap') + ' fires', 40, true); if (!g.dry) { try { MP.store.setting('astHint', true); } catch (e) {} } }
    g.pad = MP.ui.keypad(g.padEl, { onKey: k => onKey(g, k) });
    measure(g);
    g.wi = 0; g.queue = g.waves[0]; g.stage = 'wave'; g.pips = []; g.frzN = g.mode === 'challenge' ? 0 : FREEZES;
    banner(g, 'Wave 1', '', 0.9); g.wait = START_GAP; capFor(g);
    clockRun(g, true);
    aim(g); wavePips(g);
    g.loop = MP.ui.loop(dt => tick(g, dt));
    if (doc.hidden) pause(g);
  }

  function unmount() {
    const g = G; if (!g) return;
    G = null; g.dead = true;
    if (g.loop) g.loop.stop();
    if (g.pad) g.pad.destroy();
    if (g.pill && g.pill.destroy) { try { g.pill.destroy(); } catch (e) {} }
    if (g.endPad) g.endPad.destroy();
    if (g.ro) { try { g.ro.disconnect(); } catch (e) {} }
    if (g.raf) cancelAnimationFrame(g.raf);
    g.off.forEach(f => { try { f(); } catch (e) {} }); g.off = [];
    g.timers.forEach(id => clearTimeout(id)); g.timers.clear();
    if (g.el && g.el.parentNode) g.el.parentNode.removeChild(g.el);
    g.rocks = []; g.sparks = []; g.beams = []; g.flyers = []; g.floats = [];
  }

  /* ---------- layout ---------- */
  function measure(g) {
    const W = g.field.clientWidth, H = g.field.clientHeight;
    if (W < 60 || H < 60) { g.L.ok = false; return; }                       // hidden or mid-rotation: wait for a real size
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(W * dpr), chh = Math.round(H * dpr);
    if (g.ctx && (g.canvas.width !== cw || g.canvas.height !== chh)) { g.canvas.width = cw; g.canvas.height = chh; }
    if (g.ctx) g.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pad = 6, gap = W < 360 ? 6 : 8;
    const lanes = clamp(Math.floor((W - 2 * pad + gap) / (146 + gap)), 1, 3);
    const span = Math.min(W - 2 * pad, lanes * 330), laneW = span / lanes, left = (W - span) / 2;
    const big = W >= 900 && H >= 480;
    const rockW = Math.floor(Math.min(big ? 290 : 250, laneW - gap)), low = H < 380, shipH = low ? 40 : big ? 60 : 52;
    const was = g.L;
    g.L = { ok: true, W, H, pad, gap, lanes, laneW, left, rockW, wideW: Math.max(rockW, Math.floor(laneW - gap)), shipH, floor: H - shipH - 8, top: g.beat ? 30 : 16,
      fs: big ? 21 : W >= 700 ? 18 : rockW >= 170 ? 16 : 15, bossW: Math.min(big ? 460 : 380, W - 24) };
    g.field.classList.toggle('low', low);
    g.shipX = (low ? 30 : big ? 46 : 38) + 6;                                // Glim holds the bottom-left corner; the laser leaves from his horn
    const L = g.L;
    if (was.ok && L.lanes > was.lanes) {                                     // more lanes than before (rotated, window widened): give doubled-up rocks their own
      for (let lane = 0; lane < L.lanes; lane++) {
        if (g.rocks.some(k => k.lane === lane)) continue;
        const from = g.rocks.filter(k => !k.boss && !k.cracked && g.rocks.filter(o => o.lane === k.lane).length > 1).sort((x, y) => y.ord - x.ord)[0];
        if (from) from.lane = lane;
      }
    }
    g.rocks.slice().sort((a, b) => a.y - b.y).forEach((k, i) => {            // keep every live rock, re-fit it to the new field
      k.ord = i;
      if (k.cracked) { k.h = k.el.offsetHeight || k.h; k.x = clamp(k.x, 6, Math.max(6, L.W - k.w - 6)); k.y = clamp(k.y, 4, Math.max(4, L.H - k.h - 6)); return; }
      if (k.boss) { k.w = L.bossW; k.el.style.setProperty('--w', k.w + 'px'); fit(g, k); k.x = (L.W - k.w) / 2; }
      else { k.lane = Math.min(k.lane, L.lanes - 1); fit(g, k); k.x = laneX(L, k.lane, k.w); }
    });
    if (g.phase === 'play') { physics(g, 0); aim(g); askSync(g); }
  }
  const laneX = (L, lane, w) => Math.round(L.left + L.laneW * (lane + 0.5) - w / 2);

  /* Make the prompt readable at full size. A dense prompt (3+ lines, or a line over 22 characters) takes the whole lane; a line
     that still does not fit widens the rock to the lane, then wraps (the rock grows taller). Only then does the type drop one
     step. Something that cannot wrap (a table row) may shrink further, down to 12 px. */
  function fit(g, k) {
    const p = k.pEl, L = g.L, base = L.fs + (k.boss ? 2 : 0), fits = () => p.scrollWidth <= p.clientWidth + 1;
    const width = w => { k.w = w; k.el.style.setProperty('--w', w + 'px'); };
    k.el.style.setProperty('--fs', base + 'px');
    p.classList.remove('wrap'); p.style.fontSize = base + 'px';
    if (!k.boss) width(k.dense ? L.wideW : L.rockW);
    if (!fits() && !k.boss && k.w < L.wideW) width(L.wideW);
    if (!fits() && !k.table) p.classList.add('wrap');
    let fs = base;
    if (!fits()) p.style.fontSize = --fs + 'px';
    while (!fits() && k.table && fs > 14) p.style.fontSize = --fs + 'px';           // never under 14 px
    k.h = k.el.offsetHeight || k.h || 90;
  }

  /* ---------- spawning ---------- */
  /* a soft-heavy wave (more drifters than timed rocks) keeps 2 live, so the parked-pill noise stays low */
  function capFor(g) {
    if (g.stage !== 'wave' || g.mode === 'challenge') { g.cap = LIVE; return; }
    const soft = g.queue.filter(u => isDrifter(u) && !u.swap).length;
    g.cap = soft > g.queue.length - soft ? SOFT_LIVE : LIVE;
  }
  const isDrifter = u => !u.boss && !u.repeat && paceOf(u.id) == null;
  /* one rock per call, SPAWN_GAP × speed apart while others are live. The next rock in the queue that may come in: at most
     DRIFT_LIVE drifters, and (Chill/Cruise) at most CALM_TIMED timed rocks falling at once. */
  function refill(g) {
    const cap = g.stage === 'boss' ? 1 : chill(g) ? Math.min(g.cap, CHILL_LIVE) : g.cap;
    if (g.rocks.length >= cap || !g.queue.length || (g.gap > 0 && g.rocks.length)) return;
    const live = g.rocks.filter(r => !r.cracked), drifting = live.filter(r => r.drift).length, falling = live.filter(r => r.timed && !r.boss).length;
    const calm = chill(g) ? CHILL_TIMED : g.mode !== 'challenge' && spdFactor(g) >= 1 ? CALM_TIMED : LIVE;
    let i = -1;
    for (let j = 0; j < g.queue.length; j++) {
      const u = g.queue[j];
      if (u.swap && !u.boss) { const r = repeatFor(g, u); if (r) { g.queue[j] = r; } }
      const soft = isDrifter(g.queue[j]);
      if (soft ? drifting < DRIFT_LIVE : g.queue[j].boss || falling < calm) { i = j; break; }
    }
    if (i < 0) return;                                                      // what is left waits for a live rock to go
    const u = g.queue[i];
    if (u.swap) u.swap = false;                                             // dealt as it is: no first-try kill to repeat yet
    /* no lane can show it yet (rocks still crowd the top): hold it back a moment instead of spawning it off-screen */
    if (spawn(g, u, g.defer >= 3 || !g.rocks.length) === 'wait') { g.defer += 0.25; g.wait = Math.max(g.wait, 0.25); return; }
    g.queue.splice(i, 1); g.defer = 0;
    g.gap = chill(g) ? Math.max(CHILL_GAP, SPAWN_GAP * spdFactor(g)) : SPAWN_GAP * spdFactor(g);
  }

  function spawn(g, u, force) {
    let made = u.made || null;
    try { if (!made) made = u.made = MP.sched.item(u.id, 'reflex', u.boss ? { boss: true } : g.mode === 'challenge' && u.tier ? { tier: u.tier } : undefined); } catch (e) { made = null; }
    const it = made && made.item;
    if (!it || !it.ans || it.p == null) return false;
    /* the fall is fixed when the rock is dealt: Cruise seconds × the speed factor read now */
    const f = spdFactor(g);
    let cruise = null, dur = null, drift = false;
    if (g.mode === 'challenge') cruise = dur = u.boss ? BOSS_FALL : CH_FALL;
    else if (u.boss) { if (paceOf(u.id) != null) { cruise = BOSS_FALL; dur = BOSS_FALL * f; } }   // a multi-step item on a skill that is not fluent yet is never on a clock
    else { cruise = paceOf(u.id); if (cruise != null) dur = clamp(cruise * f, FALL_MIN, FALL_MAX); }
    const timed = typeof dur === 'number' && dur > 0;
    if (!timed && !u.boss) { drift = true; cruise = DRIFT; dur = clamp(DRIFT * f, FALL_MIN, FALL_MAX); }
    const ptxt = String(it.p).split(/<br\s*\/?>/i), giv = ptxt.filter(l => !/class="ask/.test(l)).map(l => MP.ui.plain(l));
    const satLen = MP.ui.plain((/<span class="ask sat">(.*)$/.exec(ptxt[ptxt.length - 1]) || ['', ''])[1]).length;
    const k = {
      seq: ++g.seq, u, id: u.id, item: it, made, soft: false, spec: it.ans, tier: made.tier, boss: !!u.boss, twin: !!u.twin, repeat: !!u.repeat,
      /* only the given lines count: the ask under them is small and may wrap. A drifter shows the long SAT sentence: give it the lane */
      dense: giv.length >= 3 || giv.some(l => l.length > 22) || (!timed && !u.boss && satLen > 34), table: /class="tc"/.test(it.p),
      gold: !!u.gold && !u.twin && !u.boss && g.mode !== 'challenge', timed, drift, dur: timed || drift ? dur : 0, cruise: cruise || 0,
      bonus: timed ? spdBonus(g) : 1, tipV: -1,
      p: 0, f0: 0, x: 0, y: 0, w: 0, h: 90, lane: -1, ord: 0, nat: 0, held: 0, fresh: true,
      found: [], misses: 0, last: '', recorded: false, cracked: false, born: actNow(g),
      bounty: BOSS_BOUNTY, steps: u.boss && Array.isArray(it.steps) ? it.steps.filter(s => s && s.ans && s.p != null) : [], hint: null, hints: 0
    };
    const n = k.spec.t === 'set' ? k.spec.v.length : 0;
    let tags = '';
    if (k.boss) tags += '<span class="t-boss">Boss</span><span class="t-bounty">' + icon('coin') + '<b>' + k.bounty + '</b></span>';
    if (k.twin) tags += '<span class="t-twin">Again</span>';
    if (n > 1) tags += '<span class="t-multi">' + n + ' answers</span>';
    if (drift) tags += '<span class="t-tip"><b></b><i class="m"><i></i></i></span>';
    k.hue = hueOf(k);
    const shape = k.boss ? 'boss' : drift ? 'pebble' : 'v' + (k.seq % 3);
    const e = k.el = el('div', 'ast-rock ' + (k.boss ? 'boss' + (timed ? '' : ' hold') : timed ? 'timed' : 'drifter') + (k.gold ? ' gold' : '') + (k.dense ? ' dense' : '') + ' v' + (k.seq % 3) + ' h-' + k.hue);
    e.dataset.rock = k.seq;
    /* gold's ×3 sits on the corner, or joins the chip row when the rock already has chips there */
    if (k.gold && tags) tags = '<span class="t-gold3">×3</span>' + tags;
    e.innerHTML = '<div class="ast-body">' + crystal(shape) + RET + '<div class="ast-tags">' + tags + '</div>' + (k.gold && !/t-gold3/.test(tags) ? '<span class="t-gold">×3</span>' : '') +
      '<div class="ast-plate">' + (it.fig ? '<div class="ast-fig">' + it.fig + '</div>' : '') +
      '<div class="ast-p">' + lines(it.p) + '</div>' + (it.fmt ? '<div class="ast-fmt">' + it.fmt + '</div>' : '') +
      '<div class="ast-got"></div><div class="ast-notes"></div></div><div class="ast-hintslot"></div><div class="ast-open"></div></div>';
    k.pEl = e.querySelector('.ast-p'); k.tagsEl = e.querySelector('.ast-tags'); k.gotEl = e.querySelector('.ast-got'); k.tipEl = e.querySelector('.t-tip b'); k.tipM = e.querySelector('.t-tip .m i');
    const L = g.L;
    k.w = k.boss ? L.bossW : L.rockW;
    e.style.setProperty('--w', k.w + 'px');
    e.style.transform = 'translate3d(-999px,0,0)';
    g.rocksEl.appendChild(e);
    fit(g, k);
    if (!place(g, k, force)) { g.rocksEl.removeChild(e); g.seq--; return 'wait'; }
    g.rocks.push(k);
    physics(g, 0);
    if (timed && !k.boss && g.bankTip && g.mode !== 'challenge') {         // the first rock that ever falls: now Bank has a point
      g.bankTip = false; tip(g, 'A rock that lands burns the pot · Bank keeps it safe', 14);
      if (!g.dry) { try { MP.store.setting('astBank', true); } catch (e) {} }
    }
    return true;
  }

  /* choose a lane and a place in it: on top (falls the whole way) or under what is there. Drifters move too now, so every rock
     follows one rule; a timed rock only goes on top of a (slower) drifter when there is real room, since it would ride its pace. */
  function place(g, k, force) {
    const L = g.L;
    if (k.boss) { k.lane = -1; k.x = (L.W - k.w) / 2; k.f0 = 0; k.ord = 0; return true; }
    const room0 = Math.max(1, L.floor - k.h - L.top);
    let best = null;
    for (let lane = 0; lane < L.lanes; lane++) {
      const inLane = g.rocks.filter(r => r.lane === lane).sort((a, b) => a.ord - b.ord);
      let c;
      if (!inLane.length) c = { pos: 'top', y0: L.top, score: 1000 };
      else {
        const top = inLane[0], low = inLane[inLane.length - 1], under = low.y + low.h + L.gap, roomB = L.floor - k.h - under;
        const above = top.y - L.gap - k.h, behindSlow = k.timed && !top.timed;
        if (above >= L.top + (behindSlow ? L.H * 0.25 : 0)) c = { pos: 'top', y0: L.top, score: behindSlow ? 450 : 800 };
        else if (roomB >= Math.max(24, room0 * 0.2)) c = { pos: 'bottom', y0: under, score: 400 + Math.min(300, roomB) };
        else c = { pos: 'top', y0: L.top, score: -100 + Math.min(0, above - L.top) };
        c.score -= inLane.length * 30;
      }
      if (lane === g.lastLane) c.score -= 5;
      c.lane = lane; c.inLane = inLane;
      if (!best || c.score > best.score) best = c;
    }
    if (best.score < 0 && !force) return false;
    k.lane = best.lane; g.lastLane = best.lane;
    k.x = laneX(L, k.lane, k.w);
    const ords = best.inLane.map(r => r.ord);
    k.ord = !ords.length ? 0 : best.pos === 'top' ? Math.min.apply(null, ords) - 1 : Math.max.apply(null, ords) + 1;
    k.f0 = moves(k) ? clamp(((best.y0 || L.top) - L.top) / room0, 0, 0.95) : 0;
    return true;
  }

  /* ---------- per-frame ---------- */
  function tick(g, dt) {
    if (g.dead) return;
    if (!g.L.ok) { measure(g); if (!g.L.ok) return; }
    g.time += dt;
    if (g.time - g.sized > 0.5) { g.sized = g.time; if (g.field.clientWidth !== g.L.W || g.field.clientHeight !== g.L.H) measure(g); }   // a resize event that never came (toolbars, rotation)
    if (g.phase === 'play' && !g.paused) {
      if (g.bannerT > 0) { g.bannerT -= dt; if (g.bannerT <= 0) g.bannerEl.classList.remove('on'); }
      if (g.frozenK) stepFrozen(g, dt); else stepPlay(g, dt);
      faceTick(g, dt);
    }
    if (g.phase !== 'play') return;
    tween(g, dt);
    draw(g, dt);
  }

  function stepPlay(g, dt) {
    if (g.jam > 0) {
      g.jam -= dt;
      if (g.jam <= 0) { g.jam = 0; lock(g); readout(g); sfx('tick'); }
      else if (g.jamBar) g.jamBar.style.transform = 'scaleX(' + (g.jam / JAM).toFixed(3) + ')';
    }
    if (g.tipT > 0) { g.tipT -= dt; if (g.tipT <= 0) tipOff(g); }
    if (g.wait > 0) g.wait -= dt;
    if (g.gap > 0) g.gap -= dt;
    for (const r of g.rocks.slice()) if (r.cracked && (r.openT -= dt) <= 0) { const c = center(r); boom(g, c.x, c.y, SHARD[r.hue] || SHARD.grape, 10); remove(g, r); }
    if (g.wait <= 0) {
      const before = g.rocks.length;
      refill(g);
      if (g.rocks.length !== before) wavePips(g);
      if (!g.rocks.length && !g.queue.length) { advance(g); if (g.phase !== 'play') return; }
    }
    physics(g, dt);
    if (g.phase !== 'play') return;
    aim(g);
    helpSync(g); askSync(g); frzSync(g);
  }

  /* ---------- Glim: his face follows the play ---------- */
  function setFace(g, f) {
    const key = f + (g.gold ? '+' : '');
    if (key === g.faceKey || !g.glimEl) return;
    g.faceKey = key; g.face = f; g.glimEl.innerHTML = glimSvg(f, g.gold);
  }
  /* a reaction holds for ms, then he goes back to his resting face */
  function react(g, f, ms) { setFace(g, f); g.faceT = (ms || 800) / 1000; if (f === 'happy' && !g.reduced) retrigger(g.glimEl, 'hop'); }
  function faceTick(g, dt) {
    if (g.faceT > 0) { g.faceT -= dt; if (g.faceT > 0) return; }
    setFace(g, g.target ? 'think' : 'cool');
  }
  function say(g, text, ms) {
    if (!g.sayEl) return;
    g.sayEl.textContent = text; g.sayEl.classList.remove('hide'); retrigger(g.sayEl, 'pop-in');
    clearTimeout(g.sayTo); g.sayTo = later(g, () => g.sayEl.classList.add('hide'), ms || 1600);
  }

  function advance(g) {
    waveEnd(g);
    if (g.stage === 'wave' && g.wi + 1 < g.waves.length) {
      g.wi++; g.queue = g.waves[g.wi]; g.pips = []; capFor(g); g.frzN = g.mode === 'challenge' ? 0 : FREEZES; frzSync(g);
      banner(g, 'Wave ' + (g.wi + 1), '', 0.9); g.wait = WAVE_GAP; sfx('tick');
    } else if (g.stage === 'wave' && g.bossUnit) {
      g.stage = 'boss'; g.queue = [g.bossUnit]; g.bossUnit = null; g.pips = []; capFor(g);
      banner(g, 'Boss', 'boss', 1.1); g.wait = 0.8; sfx('jam');
    } else return finish(g);
    wavePips(g);
  }

  function physics(g, dt) {
    const L = g.L, by = {};
    if (!L.ok) return;
    for (const r of g.rocks) if (!r.cracked) (by[r.lane] || (by[r.lane] = [])).push(r);
    const ease = g.reduced ? 1 : 1 - Math.exp(-dt * 9);
    for (const key in by) {
      const list = by[key].sort((a, b) => a.ord - b.ord);
      let stack = 0; for (const r of list) if (!moves(r)) stack += r.h + L.gap;
      let dy = Math.max(L.top, Math.min(L.H * 0.16, L.floor - stack - 2));     // the holding line (only a boss off the clock holds now)
      for (const r of list) if (!moves(r)) { r.nat = dy; dy += r.h + L.gap; }
      let ceil = Infinity;
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i], maxY = ceil - r.h;
        if (moves(r)) {
          const room = Math.max(0, L.floor - r.h - L.top), yAt = p => L.top + (r.f0 + (1 - r.f0) * p) * room;
          const p2 = Math.min(1, r.p + dt / r.dur), y2 = yAt(p2);
          if (y2 <= maxY + 0.5) { r.p = p2; r.y = y2; } else r.y = Math.min(yAt(r.p), maxY);   // stalled behind the rock below: its clock (and a drifter's tip) waits too
          if (r.drift) r.held += dt;
          r.fresh = false;
        } else {
          const t = Math.min(r.nat, maxY);
          if (r.fresh) { r.y = t - (g.reduced ? 0 : 34); r.fresh = false; }
          r.y += (t - r.y) * ease; if (Math.abs(t - r.y) < 0.3) r.y = t;
          if (Math.abs(t - r.y) < 4) r.held += dt;
        }
        ceil = r.y - L.gap;
      }
    }
    let landed = null;
    for (const r of g.rocks) {
      if (r.cracked) { r.el.style.transform = 'translate3d(' + Math.round(r.x) + 'px,' + Math.round(r.y) + 'px,0)'; continue; }
      const bob = r.timed || g.reduced ? 0 : Math.sin(g.time * 1.4 + r.seq * 2.1) * 2.5;
      r.el.style.transform = 'translate3d(' + Math.round(r.x) + 'px,' + (r.y + bob).toFixed(1) + 'px,0)';
      if (r.timed) {
        const left = (1 - r.p) * r.dur, hot = left < Math.min(4, r.dur * 0.25);
        if (hot !== !!r.hot) { r.hot = hot; r.el.classList.toggle('hot', hot); }
      }
      if (r.drift && r.tipEl) {
        const v = gainOf(g, r);
        if (v !== r.tipV) { r.tipV = v; r.tipEl.textContent = '+' + v; }
        const m = (1 - (1 - TIP_FLOOR) * clamp(r.p, 0, 1)).toFixed(2);   // the tip's meter: full → half over the drift
        if (r.tipM && m !== r.tipMv) { r.tipMv = m; r.tipM.style.transform = 'scaleX(' + m + ')'; }
      }
      if (moves(r) && r.p >= 1 && !landed) landed = r;
    }
    if (landed && dt > 0) crack(g, landed, landed.timed ? 'land' : 'drift');
  }

  /* the reticle: his pick if it is still alive, else the timed rock closest to landing, else the oldest drifter */
  function aim(g) {
    let t = g.frozenK && g.rocks.indexOf(g.frozenK) >= 0 && !g.frozenK.cracked ? g.frozenK : g.manual && g.rocks.indexOf(g.manual) >= 0 && !g.manual.cracked ? g.manual : null;
    if (!t) {
      g.manual = null;
      for (const r of g.rocks) {
        if (r.cracked) continue;
        if (!t) { t = r; continue; }
        if (r.timed !== t.timed) { if (r.timed) t = r; continue; }
        if (r.timed ? (1 - r.p) * r.dur < (1 - t.p) * t.dur : r.seq < t.seq) t = r;
      }
    }
    if (t === g.target) return;
    if (g.target) g.target.el.classList.remove('target');
    g.target = t;
    if (t) t.el.classList.add('target');
  }
  function cycle(g, dir) {
    if (g.frozenK) return;
    const list = g.rocks.filter(r => !r.cracked).sort((a, b) => a.x - b.x || a.y - b.y);
    if (list.length < 2) return;
    const i = list.indexOf(g.target);
    g.manual = list[(i + dir + list.length) % list.length]; aim(g); sfx('tick');
  }

  /* ---------- input ---------- */
  function keys(g, e) {
    if (g.dead || g.phase !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); if (g.paused) resume(g); else pause(g); return; }
    if (g.paused) return;
    if (k === ' ' || k === 'Spacebar') { e.preventDefault(); if (!e.repeat) bank(g); }
    else if (k === 'ArrowRight' || k === 'ArrowDown' || (k === 'Tab' && !e.shiftKey)) { e.preventDefault(); cycle(g, 1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'Tab') { e.preventDefault(); cycle(g, -1); }
    else if (k === 'h' || k === 'H') { e.preventDefault(); help(g); }
    else if (k === '?') { e.preventDefault(); ask(g); }
    else if (k === 'f' || k === 'F') { e.preventDefault(); freezeTap(g); }
  }

  /* one typing rule for both the sortie and the rematch: − flips the sign of the number being typed, one / and one . per number */
  function edit(b, k) {
    if (k === 'back') return b.slice(0, -1);
    const cut = b.lastIndexOf('/') + 1, head = b.slice(0, cut), part = b.slice(cut);
    if (k === '-') return head + (part[0] === '-' ? part.slice(1) : '-' + part);
    if (k === '/') return !/\d/.test(b) || cut || !/\d$/.test(b) ? null : b + '/';
    if (k === '.') return part.indexOf('.') >= 0 ? null : b + '.';
    if (!/^\d$/.test(k) || b.replace(/\D/g, '').length >= 8) return null;
    return b + k;
  }
  function onKey(g, k) {
    if (g.phase !== 'play' || g.paused || g.jam > 0) return;
    if (k === 'enter') return fire(g);
    const b = edit(g.buf, k);
    if (b == null || b.length > 11) return;
    g.buf = b; readout(g); sfx('tick');
  }
  function readout(g, cls) {
    const r = g.readEl; if (!r) return;
    r.classList.remove('miss', 'hit', 'nudge', 'jam'); g.jamBar = null;
    if (g.jam > 0) { r.classList.add('jam'); r.innerHTML = 'Jammed<span class="jambar"></span>'; g.jamBar = r.lastChild; return; }
    r.innerHTML = typed(g.buf) + '<span class="caret"></span>';
    if (cls) retrigger(r, cls);
  }
  function lock(g) { if (g.pad) g.pad.lock(g.jam > 0 || !!g.paused || g.phase !== 'play'); }

  function fire(g) {
    const raw = g.buf;
    if (!raw) return;
    const live = g.rocks.filter(r => !r.cracked);
    if (!live.length) return;
    if (!A.isNumber(raw)) { readout(g, 'nudge'); return; }                  // unreadable: a nudge, never a charge
    aim(g);
    const t = g.target || live[0];
    const order = g.frozenK && g.frozenK === t ? [t] : [t].concat(live.filter(r => r !== t).sort((a, b) => (b.timed ? 1 : 0) - (a.timed ? 1 : 0) || (a.timed ? (1 - a.p) * a.dur - (1 - b.p) * b.dur : a.seq - b.seq)));
    let dup = false;
    for (const k of order) {
      const r = A.check(k.spec, raw);
      if (!r.ok) continue;
      if (k.spec.t === 'set' && !r.all) {
        if (k.found[r.idx]) { dup = true; continue; }                       // already found on this rock: maybe it is another rock's answer
        g.buf = ''; chip(g, k, r.idx, raw); return;
      }
      g.buf = ''; kill(g, k, raw); return;
    }
    const boss = live.find(r => r.boss && r.hint);
    if (boss) {                                                             // the boss answer was tried first: only now does it count for the hint
      const h = boss.hint, r = A.check(h.step.ans, raw);
      if (r.ok) {
        if (h.step.ans.t === 'set' && !r.all && h.step.ans.v.length > 1) {
          if (!h.found[r.idx]) { h.found[r.idx] = true; }
          if (h.step.ans.v.every((v, i) => h.found[i])) { g.buf = ''; hintDone(g, boss, true); return; }
          g.buf = ''; h.gotEl.textContent = 'Got ' + h.step.ans.v.filter((v, i) => h.found[i]).map(A.showNum).join(', ') + ' · ' + h.step.ans.v.filter((v, i) => !h.found[i]).length + ' more';
          fx(g, boss, 'chip'); readout(g, 'hit'); sfx('ok'); grew(g, boss); return;
        }
        g.buf = ''; hintDone(g, boss, true); return;
      }
      g.buf = ''; hintMiss(g, boss, raw); return;
    }
    if (dup) { g.buf = ''; readout(g, 'nudge'); MP.ui.toast('Already found that one'); return; }
    /* a miss lands on the reticle's rock, unless the number is a named trap of exactly one other rock: then he was plainly answering that one */
    let hitK = t;
    if (!g.frozenK && !A.trap(t.item, raw)) { const fell = live.filter(r => r !== t && A.trap(r.item, raw)); if (fell.length === 1) hitK = fell[0]; }
    g.buf = ''; miss(g, hitK, raw);
  }

  /* ---------- outcomes ---------- */
  /* a rock he opened "?" on is soft: logged, never moves the box, not a real answer for the stamp */
  function rec(g, k, r) { try { MP.sched.record(k.id, 'reflex', Object.assign({ game: 'asteroids', q: logQ(k.item) }, r, k.soft ? { soft: true } : null)); } catch (e) {} }
  function note(g, k, r, q) { try { MP.sched.note(k.id, 'reflex', Object.assign({ game: 'asteroids', q: q || logQ(k.item) }, r)); } catch (e) {} }
  function missed(g, k) { const m = g.missed[k.id] || (g.missed[k.id] = { id: k.id, n: 0, boss: k.boss, tier: k.tier, seq: 0 }); m.n++; m.seq = k.seq; if (k.made && k.made.twin) m.made = k.made; m.item = k.item; }
  function pip(g, cls) { g.pips.push(cls); wavePips(g); }
  function center(k) { return { x: k.x + k.w / 2, y: k.y + k.h / 2 }; }

  /* what a kill pays now: 10 × multiplier (gold ×3); a drifter's tip shrinks with its fall, down to TIP_FLOOR */
  function gainOf(g, k) { return Math.max(1, Math.round(KILL * g.mult * (k.gold ? GOLD : 1) * (k.drift ? 1 - (1 - TIP_FLOOR) * clamp(k.p, 0, 1) : 1))); }
  /* the ms the scheduler hears: a timed rock never records more than its Cruise fall, a drifter not more than DRIFT (no ratchet) */
  function recMs(k, ms) { return k.cruise > 0 && moves(k) ? Math.min(ms, Math.round(k.cruise * 1000)) : ms; }

  function chip(g, k, idx, raw) {
    k.found[idx] = true;
    const left = k.spec.v.filter((v, i) => !k.found[i]).length;
    if (!left) return kill(g, k, raw);
    k.gotEl.textContent = 'Got ' + k.spec.v.filter((v, i) => k.found[i]).map(A.showNum).join(', ') + ' · ' + left + ' more';
    grew(g, k); fx(g, k, 'chip'); readout(g, 'hit'); sfx('ok');
  }

  function kill(g, k, raw) {
    const iced = g.frozenK === k; if (iced) unfreeze(g);
    const helped = k.boss && k.hints > 0, clean = !k.recorded && k.misses < 2 && !helped && !k.trapped, soft = !!k.soft || iced;   // soft here = no bonuses; only k.soft reaches record()   // a fixed typo is clean; a named mistake (a trap) fixed on the second shot is not, and the log keeps the trap string
    const ms = lat(g, k), fast = !soft && k.timed && !k.boss && k.p * k.dur < k.cruise * FAST_PART, bonus = fast ? FAST * g.mult : 0;   // "fast" = the first third of the Cruise fall, at any speed
    const zoom = !soft && k.timed && clean && !k.misses && k.bonus > 1;   // Zoom pays only a first-try clean kill of a rock dealt at Zoom, never one he asked "?" on
    if (!k.recorded) { k.recorded = true; rec(g, k, { ok: clean, ms: iced ? 0 : recMs(k, ms), raw: k.trapped ? k.trapped : raw }); }   // frozen: no ms, so pace never hears it   // a boss carried by any hint is a miss for the scheduler (it still pays the reduced bounty)
    g.stats.push({ id: k.id, ok: clean && !k.soft, ms, boss: k.boss, iced });
    if (clean && !k.soft && !k.misses && !k.boss && !k.twin && !k.repeat && g.firsts.indexOf(k.id) < 0) g.firsts.push(k.id);
    let gain;
    if (k.boss) {
      gain = k.bounty; g.bossDone = 'won';
      if (g.shields < SHIELDS) { g.shields++; g.shieldPop = g.shields - 1; }
      banner(g, 'Boss down', 'good', 1.2); g.wait = 1.1; sfx('win');
    } else { gain = gainOf(g, k); sfx('ok'); }
    if (zoom) { gain = Math.round(gain * k.bonus); g.zoom++; }
    g.pot += gain + bonus;
    if (g.mult < MAX_MULT && !iced) { g.mult++; retrigger(g.multEl, 'pop'); }
    if (fast) g.fast++;
    if (!iced) g.streak++;
    fx(g, k, k.boss ? 'bosskill' : 'kill');
    celebrate(g, k, raw, gain, zoom, fast ? bonus : 0);
    react(g, 'happy', 700);
    if (g.tip) { g.tip = false; tipOff(g); }
    readout(g, 'hit');
    pip(g, k.soft ? 'soft' : clean ? 'ok' : 'no');
    remove(g, k, true);
    g.gap = Math.max(g.gap, KILL_GAP * spdFactor(g));                     // a breath before the next rock comes in
    hud(g); aim(g);
  }

  function miss(g, k, raw) {
    const ms = lat(g, k), err = A.trap(k.item, raw) || undefined;
    if (g.frozenK === k) unfreeze(g);                                    // a miss ends the freeze; the normal rules follow
    k.misses++; k.last = raw; if (err) k.trapped = raw;
    dropMult(g); g.streak = 0;
    if (k.misses >= 2) return crack(g, k, 'miss', raw, err);              // timed or drifter: the second miss opens it
    note(g, k, { ok: false, ms, raw, err });
    k.el.classList.add('hurt'); if (!g.reduced) retrigger(k.el.querySelector('.ast-plate'), 'jolt');   // sideways only: maths never tilts
    if (!k.tagsEl.querySelector('.t-miss')) k.tagsEl.insertAdjacentHTML('beforeend', '<span class="t-miss">' + icon('x') + '</span>');
    react(g, 'oops', 800);
    fx(g, k, 'miss'); jam(g); hud(g);
  }
  function jam(g) { g.jam = JAM; g.buf = ''; lock(g); readout(g); retrigger(g.readEl, 'miss'); sfx('jam'); }
  function dropMult(g) { if (g.mult > 1) retrigger(g.multEl, 'drop'); g.mult = 1; }
  function burn(g) {
    if (g.pot > 0) { const c = g.bankEl.getBoundingClientRect(), f = g.field.getBoundingClientRect(); float(g, clamp(c.left - f.left + c.width / 2, 40, g.L.W - 40), g.L.H - 110, '−' + nf(g.pot) + ' pot', 'bad'); retrigger(g.bankEl, 'burn'); }
    g.pot = 0; g.shownPot = 0;
  }

  /* the rock cracks in place: the answer alone, big, for OPEN_T, then it clears (stepPlay). Nothing freezes; a twin with new
     numbers comes back about three rocks later. */
  function crack(g, k, why, raw, err) {
    if (g.frozenK === k) unfreeze(g);
    const ms = lat(g, k), L = g.L;
    /* a landed rock (timed or drifter) is slow: no box move, not a real answer. Show: his earlier wrong strings are already noted */
    if (!k.recorded) { k.recorded = true; rec(g, k, why === 'land' || why === 'drift' ? { ok: false, slow: true, ms: recMs(k, ms) } : { ok: false, ms, raw: raw || undefined, err }); }
    g.stats.push({ id: k.id, ok: false, ms, boss: k.boss, land: why === 'land' || why === 'drift' });
    missed(g, k);
    if (why === 'land' || why === 'miss') { burn(g); dropMult(g); }      // a drifter landing or Shown costs no pot and no multiplier
    if (why === 'land') {
      g.impacts++;
      if (g.shields > 0) g.shields--; else if (g.score > 0) { const c = Math.min(HIT_COST, g.score); g.score -= c; float(g, L.W - 50, 26, '−' + c, 'bad'); retrigger(g.scoreEl, 'hit'); }
      if (!g.reduced) retrigger(g.field, 'shake');
      g.shieldPop = g.shields; boom(g, g.shipX, L.H - 30, SHARD.tomato, 18); sfx('boom');
    } else sfx(why === 'show' || why === 'drift' ? 'tick' : 'no');
    g.streak = 0;
    react(g, why === 'show' ? 'think' : 'oops', 800);
    if (k.boss) g.bossDone = 'lost';
    else if (!k.twin) twin(g, k);
    pip(g, 'no');
    g.buf = ''; if (g.manual === k) g.manual = null;
    k.cracked = true; k.hint = null; k.openT = OPEN_T;
    k.el.classList.remove('target', 'hot', 'hurt', 'flash'); k.el.classList.add('cracked', why);
    if (g.target === k) g.target = null;
    k.tagsEl.innerHTML = '';
    k.el.querySelector('.ast-open').innerHTML = '<div class="ast-ans m">' + mth(said(k.item, k.item.fmt)) + '</div>';
    k.h = k.el.offsetHeight || k.h;
    k.x = clamp(k.x, 6, Math.max(6, L.W - k.w - 6)); k.y = clamp(k.y, 4, Math.max(4, L.H - k.h - 6));
    k.el.style.transform = 'translate3d(' + Math.round(k.x) + 'px,' + Math.round(k.y) + 'px,0)';
    if (k.boss) g.wait = Math.max(g.wait, 0.25);
    lock(g); readout(g); hud(g); aim(g); helpSync(g); askSync(g);
  }
  function twin(g, k) {
    const t = { id: k.id, tier: k.tier, twin: true, gold: false }, q = g.queue, nxt = g.waves[g.wi + 1];
    if (q.length >= 2 || !nxt || g.stage !== 'wave') q.splice(Math.min(2, q.length), 0, t);
    else nxt.splice(2 - q.length, 0, t);                                    // the wave is nearly over: it comes back early in the next one
  }
  function remove(g, k, shattered) {
    const i = g.rocks.indexOf(k); if (i >= 0) g.rocks.splice(i, 1);
    if (g.manual === k) g.manual = null;
    if (g.target === k) g.target = null;
    k.el.classList.remove('target'); k.el.classList.add('gone'); if (shattered && !g.reduced) k.el.classList.add('shat');   // the shards take its place
    later(g, () => { if (k.el.parentNode) k.el.parentNode.removeChild(k.el); }, 170);
    wavePips(g);
  }
  function grew(g, k) { k.h = k.el.offsetHeight || k.h; }

  /* ---------- bank ---------- */
  function bank(g) {
    if (g.phase !== 'play' || g.paused) return;
    if (g.pot <= 0) { retrigger(g.readEl, 'nudge'); return; }
    const amt = g.pot;
    g.score += amt; g.pot = 0; g.mult = 1;
    sfx('bank'); retrigger(g.bankEl, 'banked'); retrigger(g.scoreEl, 'pop');
    const L = g.L, f = g.field.getBoundingClientRect(), s = g.scoreEl.getBoundingClientRect();
    const x1 = clamp(s.left - f.left + s.width / 2, 10, L.W - 10);
    coins(g, g.potEl, g.scoreEl, 7, 0.42);
    float(g, x1 - 16, 18, '+' + nf(amt), amt >= 100 ? 'big' : '');
    tipOff(g);
    hud(g);
  }

  /* ---------- help: boss hints, and "Show" for a drifter he cannot do ---------- */
  function helpState(g) {
    if (g.phase !== 'play') return null;
    const b = g.rocks.find(r => r.boss && !r.cracked);
    const t = b || g.target;
    if (b && b.hint) return null;
    if (b && b.steps.length) return { kind: 'hint', k: b, label: 'Hint<small>bounty ÷ 2</small>' };
    if (t && !t.timed && !t.cracked && t.held >= SHOW_AFTER) return { kind: 'show', k: t, label: 'Show<small>no points</small>' };   // left alone for 20 s: he is stuck
    return null;
  }
  function helpSync(g) {
    const s = helpState(g), key = s ? s.kind + s.k.seq : '';
    if (key === g.helpKey) return;
    g.helpKey = key; g.helpEl.classList.toggle('hide', !s);
    if (s) g.helpEl.innerHTML = s.label;
  }
  function help(g) {
    if (g.phase !== 'play' || g.paused) return;
    const s = helpState(g); if (!s) return;
    if (s.kind === 'show') return crack(g, s.k, 'show');
    const k = s.k, step = k.steps.shift();
    k.hints++; k.bounty = Math.max(1, Math.floor(k.bounty / 2));
    const n = step.ans.t === 'set' ? step.ans.v.length : 0;
    const h = el('div', 'ast-hint', '<span class="tag">Hint' + (n > 1 ? ' · ' + n + ' answers' : '') + '</span><div class="ast-hp">' + lines(step.p) + '</div><div class="ast-got"></div>');
    k.el.querySelector('.ast-hintslot').appendChild(h);
    k.hint = { step, el: h, gotEl: h.querySelector('.ast-got'), found: [], misses: 0, born: actNow(g) };
    const bt = k.tagsEl.querySelector('.t-bounty'); if (bt) { bt.textContent = k.bounty; retrigger(bt, 'pop'); }
    grew(g, k); sfx('tick'); helpSync(g);
  }
  function hintDone(g, k, solved) {
    const h = k.hint; if (!h) return;
    /* what stays on the boss: the step's note; if the hint gave itself up (or has no note), its last line with the answer filled in */
    /* built from the step's `fill`, not from p: p's ? sits in an invisible box, and its ask line ("What is g(−2)?") has a ? of its own */
    const notes = k.el.querySelector('.ast-notes'), filled = said(h.step, h.step.fmt);
    const line = solved && h.step.note ? h.step.note : filled + (h.step.note ? ' · ' + h.step.note : '');
    notes.insertAdjacentHTML('beforeend', '<div>' + mth(line) + '</div>');
    if (h.el.parentNode) h.el.parentNode.removeChild(h.el);
    k.hint = null; grew(g, k);
    if (solved) { const c = center(k); beam(g, c.x, k.y + k.h - 20, 'blue'); boom(g, c.x, k.y + k.h - 20, SHARD.sky, 12); react(g, 'happy', 600); readout(g, 'hit'); sfx('ok'); }
    else readout(g);
    helpSync(g);
  }
  /* a wrong number while a hint is open is a miss on the hint: jam, then the hint gives itself up (so hints cannot be swept either) */
  function hintMiss(g, k, raw) {
    const h = k.hint; h.misses++;
    note(g, k, { ok: false, ms: Math.round(actNow(g) - h.born), raw }, logQ(h.step));
    dropMult(g); g.streak = 0; h.el.classList.add('hurt'); react(g, 'oops', 800);
    if (h.misses >= 2) hintDone(g, k, false);
    fx(g, k, 'miss'); jam(g); hud(g);
  }

  /* ---------- ❄️ freeze: the field stops, the keypad stays live for the targeted rock ---------- */
  function frzSync(g) {
    const b = g.frzEl; if (!b) return;
    const on = !!g.frozenK, can = on || (g.phase === 'play' && !g.paused && g.stage === 'wave' && g.frzN > 0 && !!g.target && !g.target.cracked);
    const key = (on ? 'on' : '') + '|' + can + '|' + g.frzN;
    if (key === g.frzKey) return; g.frzKey = key;
    b.disabled = !can; b.classList.toggle('on', on); b.querySelector('.n').textContent = g.frzN;
    b.setAttribute('aria-label', on ? 'Unfreeze' : 'Freeze the field, ' + g.frzN + ' left');
  }
  function freezeTap(g) {
    if (g.phase !== 'play' || g.paused) return;
    if (g.frozenK) { unfreeze(g); sfx('tick'); return; }                    // a second tap unfreezes; the charge stays spent
    aim(g); const k = g.target;
    if (!k || k.cracked || g.frzN <= 0 || g.stage !== 'wave' || g.mode === 'challenge') return;
    g.frzN--; g.frozenK = k; g.manual = k;
    clockRun(g, false); g.field.classList.add('iced'); k.el.classList.add('iced');
    sfx('tick'); frzSync(g); askSync(g);
  }
  function unfreeze(g) {
    const k = g.frozenK; if (!k) return;
    g.frozenK = null; g.field.classList.remove('iced'); if (k.el) k.el.classList.remove('iced');
    if (!g.paused && g.phase === 'play') clockRun(g, true);
    frzSync(g);
  }
  /* frozen: nothing moves or spawns; the jam, the tip line and an answer card already showing still run their course */
  function stepFrozen(g, dt) {
    if (g.jam > 0) { g.jam -= dt; if (g.jam <= 0) { g.jam = 0; lock(g); readout(g); } else if (g.jamBar) g.jamBar.style.transform = 'scaleX(' + (g.jam / JAM).toFixed(3) + ')'; }
    if (g.tipT > 0) { g.tipT -= dt; if (g.tipT <= 0) tipOff(g); }
    for (const r of g.rocks.slice()) if (r.cracked && (r.openT -= dt) <= 0) { const c = center(r); boom(g, c.x, c.y, SHARD[r.hue] || SHARD.grape, 10); remove(g, r); }
    if (g.frozenK && g.rocks.indexOf(g.frozenK) < 0) unfreeze(g);
    helpSync(g); askSync(g); frzSync(g);
  }
  /* the end of a wave: every freeze left pays FRZ_BONUS straight into the banked score */
  function waveEnd(g) {
    if (g.stage !== 'wave' || g.mode === 'challenge' || g.frzN <= 0) return;
    const n = g.frzN, b = n * FRZ_BONUS;
    g.frzN = 0; g.score += b; g.frzBonus += b; g.frzUnused += n;
    if (g.L.ok) float(g, g.L.W / 2, 60, '❄️ ×' + n + ' unused +' + nf(b), 'big');
    retrigger(g.scoreEl, 'pop'); hud(g); frzSync(g);
  }

  /* ---------- "?": how to solve this kind of rock, on a twin with new numbers ---------- */
  /* the round "?" rides the targeted rock's bottom-left corner, half off it: on the rock, never on its maths, far from ⚡ */
  function askSync(g) {
    const b = g.askEl; if (!b) return;
    const k = g.phase === 'play' && !g.paused && g.L.ok ? g.target : null;
    if (!k) { if (g.askOn) { g.askOn = false; b.classList.add('hide'); } return; }
    if (!g.askOn) { g.askOn = true; b.classList.remove('hide'); }
    const L = g.L, s = b.offsetWidth || 48, x = clamp(k.x - 10, 2, Math.max(2, L.W - s - 2)), y = clamp(k.y + k.h - s / 2, 2, Math.max(2, L.H - s - 2));
    const t = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    if (t !== g.askT) { g.askT = t; b.style.transform = t; }
  }
  const cap1 = t => (/^[a-z]{2}/.test(String(t)) ? String(t).charAt(0).toUpperCase() + String(t).slice(1) : String(t));   // "a² + b²" stays maths
  /* a why line, cut into its sentences ("Undo the 5 first: 3x = 12. Then ÷ 3." → two steps); decimals never split */
  const sentences = h => String(h || '').replace(/([.!?])\s+(?=[A-Z"])/g, '$1\u0001').split('\u0001').map(x => x.trim()).filter(Boolean);
  /* the same why with the answer's numbers boxed out: the fallback must not hand over the answer */
  function hideAns(h, spec) {
    const vals = spec.t === 'num' ? [spec.v] : Array.isArray(spec.v) ? spec.v : [];
    let out = String(h);
    vals.forEach(v => {
      if (typeof v !== 'number') return;
      const forms = [A.showNum(v), A.showNum(v).replace(/-/g, '−'), String(v)];
      const f = Math.abs(v - Math.round(v)) > 1e-9 ? A.asFraction(Math.abs(v)) : null; if (f) forms.push(f, (v < 0 ? '−' : '') + f);
      forms.filter(Boolean).sort((a, b) => b.length - a.length).forEach(t => {
        const re = new RegExp('(^|[^\\d.,/])' + t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '(?![\\d/]|[.,]\\d)', 'g');
        out = out.replace(re, '$1<b class="hid">?</b>');
      });
    });
    return out;
  }
  function howTo(g, k) {
    const sk = MP.skills[k.id] || {}, name = sk.name || '';
    let tw = null;
    for (let i = 0; i < 8 && k.made && typeof k.made.twin === 'function'; i++) {
      let t = null; try { t = k.made.twin(); } catch (e) { t = null; }
      if (t && t.ans && t.p != null && String(t.p) + (t.fig || '') !== String(k.item.p) + (k.item.fig || '')) { tw = t; break; }
    }
    const steps = [];
    if (sk.tip) { const r = cap1(sk.tip); steps.push(r + (/[.!?]$/.test(r) ? '' : '.')); }
    const src = tw || k.item;
    let why = sentences(src.why);
    if (!tw) why = why.map(x => hideAns(x, k.item.ans));
    const room = Math.max(1, 4 - steps.length - (tw ? 1 : 0));
    if (why.length > room) why = why.slice(0, room - 1).concat(why.slice(room - 1).join(' '));
    why.forEach(x => steps.push(mth(x)));
    if (tw) steps.push('So <span class="ans m">' + mth(said(tw, tw.fmt)) + '</span>');
    else steps.push('Now finish it on your rock.');
    const it = tw || k.item;
    return '<div class="panel ast-howp"><div class="ast-howh"><h2>How to solve it</h2>' + (name ? '<small>' + esc(name) + '</small>' : '') + '</div>' +
      '<div class="ast-howq"><span class="lbl">' + (tw ? 'Same kind, new numbers' : 'Your rock') + '</span>' +
        (it.fig ? '<div class="ast-fig">' + it.fig + '</div>' : '') + '<div class="ast-p">' + lines(it.p) + '</div>' + (it.fmt ? '<div class="ast-fmt">' + it.fmt + '</div>' : '') + '</div>' +
      '<ol class="ast-steps">' + steps.map(x => '<li>' + x + '</li>').join('') + '</ol>' +
      '<p class="ast-hownote">This rock counts as practice now.</p>' +
      '<button class="btn go" type="button" data-a="got">Got it</button></div>';
  }
  function ask(g) {
    if (g.phase !== 'play' || g.paused) return;
    aim(g); const k = g.target; if (!k || k.cracked) return;
    if (!k.soft) { k.soft = true; k.el.classList.add('asked'); }
    g.howEl.innerHTML = howTo(g, k);
    sfx('tick');
    pause(g, true);
  }

  /* ---------- pause / quit ---------- */
  /* pause(g) = the pause panel; pause(g, true) = the "?" popup. Either one stops the clock, the motion and the spawns. */
  function pause(g, how) {
    if (g.phase !== 'play' || g.paused) return;
    g.paused = how ? 'how' : true; clockRun(g, false);
    if (g.loop) g.loop.pause();
    const panel = how ? g.howEl : g.pauseEl;
    g.el.classList.add('paused'); panel.classList.remove('hide'); lock(g); askSync(g);
    const b = panel.querySelector(how ? '[data-a="got"]' : '[data-a="resume"]'); if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} }
    if (how) { const sc = panel.querySelector('.ast-howp'); if (sc) sc.scrollTop = 0; }
  }
  function resume(g) {
    if (!g.paused || g.phase !== 'play') return;
    g.paused = false;
    g.el.classList.remove('paused'); g.pauseEl.classList.add('hide'); g.howEl.classList.add('hide');
    try { if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur(); } catch (e) {}
    measure(g);
    if (g.loop) g.loop.resume();
    clockRun(g, !g.frozenK); lock(g); askSync(g); frzSync(g);
  }
  function quit(g) { const done = g.opts.onDone; if (typeof done === 'function') done(); else MP.go('hub'); }

  /* ---------- HUD ---------- */
  function hud(g) {
    let s = ''; for (let i = 0; i < SHIELDS; i++) s += '<i class="' + (i < g.shields ? '' : 'off') + (g.shieldPop === i ? ' pop' : '') + '">' + icon(i < g.shields ? 'heart' : 'heart-x') + '</i>';
    g.shieldPop = -1;
    if (g.shieldsHtml !== s) { g.shieldsEl.innerHTML = g.shieldsHtml = s; g.shieldsEl.setAttribute('aria-label', 'Shields ' + g.shields + ' of ' + SHIELDS); }
    g.bankEl.classList.toggle('has', g.pot > 0);
    if (g.runEl) { const t = nf(g.run.pot + g.score); if (g.runEl.textContent !== t) { g.runEl.textContent = t; if (g.score) retrigger(g.runEl, 'pop'); } }
    g.multEl.textContent = '×' + g.mult; g.multEl.className = 'ast-mult m' + g.mult + (g.multEl.classList.contains('pop') ? ' pop' : '') + (g.multEl.classList.contains('drop') ? ' drop' : '');
    if (g.beatEl) {
      const a = clamp(g.score / g.beat, 0, 1), b = clamp((g.score + g.pot) / g.beat, 0, 1) - a, bars = g.beatEl.querySelectorAll('.trk i');
      bars[0].style.width = (a * 100).toFixed(1) + '%'; bars[1].style.width = (b * 100).toFixed(1) + '%';
      const won = g.score >= g.beat;
      if (won && !g.beatWon) { g.beatWon = true; g.beatEl.classList.add('won'); g.beatEl.querySelector('span').textContent = 'Tutor ' + nf(g.beat) + ', passed'; if (g.phase === 'play') MP.ui.toast(g.score > g.beat ? 'Tutor beaten' : 'Tutor matched'); }
    }
  }
  function tween(g, dt) {
    const step = (shown, to) => { if (shown === to) return to; const d = to - shown, s = Math.max(1, Math.abs(d) * Math.min(1, dt * 12)); return Math.abs(d) <= s ? to : shown + Math.sign(d) * s; };
    const sc = step(g.shownScore, g.score), pt = step(g.shownPot, g.pot);
    if (sc !== g.shownScore || g.scoreEl.textContent === '') { g.shownScore = sc; g.scoreEl.textContent = nf(sc); }
    if (pt !== g.shownPot) { g.shownPot = pt; }
    const ptxt = nf(g.shownPot); if (g.potTxt !== ptxt) { g.potTxt = ptxt; g.potEl.textContent = ptxt; }
    for (let i = g.floats.length - 1; i >= 0; i--) { const f = g.floats[i]; f.life -= dt; if (f.life <= 0) { if (f.el.parentNode) f.el.parentNode.removeChild(f.el); g.floats.splice(i, 1); } }
  }
  function wavePips(g) {
    const boss = g.stage === 'boss', label = boss ? 'Boss' : (g.wi + 1) + '/' + g.waves.length;
    let s = '';
    if (!boss) { for (const c of g.pips) s += '<i class="' + c + '"></i>'; for (let i = 0; i < g.rocks.length; i++) s += '<i class="live"></i>'; for (let i = 0; i < g.queue.length; i++) s += '<i></i>'; }
    const key = label + s; if (key === g.pipKey) return; g.pipKey = key;
    g.waveEl.textContent = label; g.waveEl.className = 'ol-s' + (boss ? ' boss' : ''); g.pipsEl.innerHTML = s;
  }
  function tip(g, text, t, html) { if (!g.tipEl) return; if (html) g.tipEl.innerHTML = text; else g.tipEl.textContent = text; g.tipEl.classList.remove('hide'); g.tipT = t || 12; }
  function tipOff(g) { g.tipT = 0; if (g.tipEl) g.tipEl.classList.add('hide'); }
  function banner(g, text, cls, t) { g.bannerEl.textContent = text; g.bannerEl.className = 'ast-banner on' + (cls ? ' ' + cls : ''); g.bannerT = t || 0.9; }
  function float(g, x, y, text, cls) {
    const f = el('div', 'ast-float' + (cls ? ' ' + cls : ''), text);
    f.style.transform = 'translate(' + Math.round(clamp(x, 34, Math.max(34, g.L.W - 34))) + 'px,' + Math.round(Math.max(46, y)) + 'px) translateX(-50%)';
    g.field.appendChild(f); g.floats.push({ el: f, life: 0.8 });
  }

  /* ---------- effects ---------- */
  function beam(g, x, y, col) { g.beams.push({ x0: g.shipX + 2, y0: g.L.H - g.L.shipH - 6, x1: x, y1: y, life: 0.16, max: 0.16, col: col || 'sun' }); }
  function boom(g, x, y, col, n) {
    n = g.reduced ? 0 : n || 12;                                                   // reduced motion: no sparks at all
    for (let i = 0; i < n && g.sparks.length < 120; i++) { const a = Math.random() * 6.283, v = 70 + Math.random() * 170; g.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.35 + Math.random() * 0.3, col, s: 3 + Math.random() * 2.5 }); }
  }
  function fx(g, k, kind) {
    const c = center(k);
    if (kind === 'miss') { beam(g, c.x, c.y, 'red'); return; }
    beam(g, c.x, c.y);
    if (kind === 'chip') { boom(g, c.x, c.y, SHARD.sun, 8); react(g, 'happy', 500); return; }
    boom(g, c.x, c.y, SHARD.sun, kind === 'bosskill' ? 26 : 10);
    if (kind === 'bosskill' && !g.reduced) retrigger(g.field, 'shake');
  }

  /* ---------- the kill: shards, a starburst with the answer stamped on it, coins to the pot, streak chips ----------
     Everything is transform / opacity on a few short-lived nodes (no filters), gone inside --cel (0.9 s; 0.45 s on Zoom). */
  function celebrate(g, k, raw, gain, zoom, fast) {
    const L = g.L, c = center(k), cel = g.mode !== 'challenge' && spdName() === 'zoom' ? 0.45 : 0.9, s = g.streak;
    if (cel !== g.cel) { g.cel = cel; g.el.style.setProperty('--cel', cel + 's'); }
    const callout = s === 3 || s === 5 || (s >= 10 && s % 5 === 0);
    if (s >= 10 && !g.gold) { g.gold = true; g.faceKey = ''; }                      // ×10: his crystal stays gold for the rest of the sortie
    const chips = '<div class="ast-chips"><span class="ast-chip coin">' + icon('coin') + '+' + nf(gain) + (zoom ? ' zoom' : '') + '</span>' +
      (fast ? '<span class="ast-chip fast">Fast +' + fast + '</span>' : '') +
      (callout ? '<span class="ast-chip streak' + (s >= 10 ? ' gold' : '') + '">' + icon('flame') + '<b class="ol-s">Streak ×' + s + '</b></span>' : '') + '</div>';
    const box = el('div', 'ast-pop' + (k.boss ? ' boss' : '') + (g.reduced ? ' still' : '') + (s >= 5 && callout ? ' ring2' : ''));
    /* where it lands: on the kill, unless that would sit on another rock's question (where that rock will be by the end
       of the show). Then the nearest clear spot; with none, the show is cut to a quick flash (0.3 s). */
    const nChips = 1 + (fast ? 1 : 0) + (callout ? 1.4 : 0), half = Math.max(k.boss ? 86 : (s >= 5 && callout ? 100 : 66), 48 * nChips);
    const others = g.rocks.filter(o => o !== k && !o.cracked && o.el && !o.el.classList.contains('gone')).map(o => {
      const fall = moves(o) && o.dur ? Math.max(0, L.floor - o.h - L.top) * (1 - (o.f0 || 0)) * cel / o.dur : 0;
      return { l: o.x - 4, t: o.y - 16, r: o.x + o.w + 4, b: o.y + o.h + fall + 4 };
    });
    const clear = (px, py) => others.every(o => px + half < o.l || px - half > o.r || py + 92 < o.t || py - (k.boss ? 86 : 66) > o.b);
    const x0 = clamp(c.x, 130, Math.max(130, L.W - 130)), y0 = clamp(c.y, 70, Math.max(70, L.H - 120));
    let x = x0, y = y0, quick = !clear(x, y);
    if (quick) {
      let best = null;
      for (let dy = -240; dy <= 240; dy += 20) for (let dx = -200; dx <= 200; dx += 25) {
        const px = clamp(c.x + dx, half - 20, Math.max(half - 20, L.W - half + 20)), py = clamp(c.y + dy, 66, Math.max(66, L.floor - 92));
        const d = dx * dx + dy * dy;
        if ((!best || d < best.d) && clear(px, py)) best = { x: px, y: py, d };
      }
      if (best) { x = best.x; y = best.y; quick = false; }
    }
    if (quick) box.style.setProperty('--cel', '0.3s');
    box.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    if (g.reduced) box.innerHTML = chips;                                         // reduced motion: the gain, still, and Glim's face
    else {
      let sh = '';
      const n = k.boss ? 7 : 5, col = SHARD[k.hue] || SHARD.pink;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + Math.random() * 0.6, d = 50 + Math.random() * 40;
        sh += '<i class="ast-shard" style="--dx:' + Math.round(Math.cos(a) * d) + 'px;--dy:' + Math.round(Math.sin(a) * d * 0.7 - 24) + 'px;--r:' + Math.round((Math.random() - 0.5) * 400) + 'deg;color:' + col + '">' + icon('shard') + '</i>';
      }
      box.innerHTML = sh + '<div class="ast-burst">' + icon('burst') + '</div>' + (s >= 5 && callout ? '<div class="ast-burst b2">' + icon('burst') + '</div>' : '') +
        '<div class="ast-stamp m">' + typed(raw) + '</div>' + chips;
      if (s >= 5 && callout) {                                                    // ×5 and up: a shooting star crosses the sky
        const st = el('div', 'ast-shoot', icon('star')); g.celEl.appendChild(st);
        later(g, () => { if (st.parentNode) st.parentNode.removeChild(st); }, cel * 1000 + 60);
      }
    }
    g.celEl.appendChild(box);
    /* the coins leave the "+N" chip once it has landed and fly down to the pot */
    const life = quick ? 0.3 : cel;
    if (!g.reduced) coins(g, box.querySelector('.ast-chip.coin svg') || box, g.potEl, k.boss ? 6 : 4, life * 0.42, life * 0.34);
    later(g, () => { if (box.parentNode) box.parentNode.removeChild(box); }, (g.reduced ? 700 : life * 1000) + 60);
    later(g, () => retrigger(g.potEl, 'pop'), g.reduced ? 0 : cel * 620);
    if (callout && s === 5) say(g, 'Five clean. Showing off now.', 1500);
    else if (callout && s === 10) say(g, 'Ten. The horn goes gold.', 1500);
  }
  /* coins fly from one element to another, across the whole screen (DOM, so they can leave the field for the dock) */
  function coins(g, from, to, n, dur, delay) {
    if (g.reduced || !from || !to || !g.flyEl) return;
    const R = g.el.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const x0 = a.left - R.left + a.width / 2, y0 = a.top - R.top + a.height / 2, x1 = b.left - R.left + b.width / 2, y1 = b.top - R.top + b.height / 2;
    for (let i = 0; i < n; i++) {
      const cn = el('div', 'ast-coin');
      cn.style.cssText = 'left:' + Math.round(x0 + (Math.random() - 0.5) * 30) + 'px;top:' + Math.round(y0 + (Math.random() - 0.5) * 16) + 'px;--dx:' + Math.round(x1 - x0) + 'px;--dy:' + Math.round(y1 - y0) + 'px;--t:' + dur.toFixed(2) + 's;--d:' + ((delay || 0) + i * 0.04).toFixed(2) + 's';
      cn.innerHTML = '<i><i>' + icon('coin') + '</i></i>';
      g.flyEl.appendChild(cn);
      later(g, () => { if (cn.parentNode) cn.parentNode.removeChild(cn); }, ((delay || 0) + i * 0.04 + dur) * 1000 + 60);
    }
  }

  /* the canvas only carries the laser and a few flat sparks: the sky behind the field is the page's (body[data-sky]) */
  function draw(g, dt) {
    const c = g.ctx, L = g.L; if (!c || !L.ok) return;
    if (!g.beams.length && !g.sparks.length) { if (g.inked) { c.clearRect(0, 0, L.W, L.H); g.inked = false; } return; }
    c.clearRect(0, 0, L.W, L.H); g.inked = true;
    c.lineCap = 'round';
    for (let i = g.beams.length - 1; i >= 0; i--) {
      const b = g.beams[i]; b.life -= dt; if (b.life <= 0) { g.beams.splice(i, 1); continue; }
      c.globalAlpha = Math.min(1, b.life / b.max * 1.6);
      c.strokeStyle = '#1d1038'; c.lineWidth = 9; c.beginPath(); c.moveTo(b.x0, b.y0); c.lineTo(b.x1, b.y1); c.stroke();
      c.strokeStyle = b.col === 'red' ? SHARD.tomato : b.col === 'blue' ? SHARD.sky : '#4ff0ff'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(b.x0, b.y0); c.lineTo(b.x1, b.y1); c.stroke();
    }
    for (let i = g.sparks.length - 1; i >= 0; i--) {
      const s = g.sparks[i]; s.life -= dt; if (s.life <= 0) { g.sparks.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt;
      c.globalAlpha = Math.min(1, s.life * 2.5); c.fillStyle = '#1d1038'; c.fillRect(s.x - 1.5, s.y - 1.5, s.s + 3, s.s + 3); c.fillStyle = s.col; c.fillRect(s.x, s.y, s.s, s.s);
    }
    c.globalAlpha = 1;
  }

  /* ---------- end of the sortie ---------- */
  function finish(g) {
    if (g.phase !== 'play') return;
    waveEnd(g); if (g.frozenK) unfreeze(g);
    if (g.pot > 0) { g.score += g.pot; g.pot = 0; }                          // what is left in the pot banks itself
    clockRun(g, false); g.phase = 'end';
    if (g.loop) { g.loop.stop(); g.loop = null; }
    if (g.pad) { g.pad.destroy(); g.pad = null; }
    const ok = g.stats.filter(s => s.ok).length, n = g.stats.length;
    const hull = g.impacts === 0 ? 'Clean' : g.shields > 0 && g.impacts < SHIELDS ? 'Scratched' : 'Limping';
    const missedList = Object.keys(g.missed).map(id => g.missed[id]).sort((a, b) => b.n - a.n || b.seq - a.seq);
    const result = {
      score: g.score, n, ok, secs: Math.round(g.act / 1000),
      lines: ['Asteroids <b>' + nf(g.score) + '</b>', ok + ' of ' + n + ' rocks clean', 'Hull ' + hull],
      misses: missedList.map(m => ({ id: m.id, form: 'reflex' })), speed: g.mode === 'challenge' ? 'fixed' : spdName()
    };
    if (g.run) { result.pot = g.run.pot + g.score; result.lines.push('Run pot ' + nf(result.pot)); }   // what the run carries into the next act
    let s = null;
    try { if (typeof g.opts.bank === 'function') s = g.opts.bank(result); } catch (e) { s = null; }
    endScreen(g, result, s || {}, hull, missedList);
  }

  function endScreen(g, result, s, hull, missedList) {
    const o = g.opts, prev = (Array.isArray(s.prev) ? s.prev : []).slice(0, 3).reverse();
    g.el.classList.add('ended');
    /* his two slowest skills this sortie (a rock that landed counts with the time it had) */
    const slow = {};
    g.stats.forEach(x => { if ((x.ok || x.land) && !x.boss) slow[x.id] = Math.max(slow[x.id] || 0, x.ms); });
    const slowest = Object.keys(slow).sort((a, b) => slow[b] - slow[a]).slice(0, 2).filter(id => slow[id] >= 1500);
    const name = id => esc((MP.skills[id] && MP.skills[id].name) || id);

    /* the hub's summary look: an outlined title on the sky, then cream cards; Glim on the score card, the actions in a grape dock */
    const title = g.run ? 'Act ' + g.run.act + ' done' : g.bossDone === 'won' ? 'Boss down' : 'Sortie over';
    const glad = g.bossDone === 'won' || result.ok * 2 >= result.n;
    let h = '<h2 class="ast-endh ol">' + title + '</h2><div class="panel ast-sum"><div class="ast-sumglim' + (glad && !g.reduced ? ' hop' : '') + '">' + glimSvg(glad ? 'happy' : 'cool', g.gold) + '</div>' +
      '<div class="ast-scoreline">' + icon('coin') + '<small>Score</small><b class="ast-final">0</b></div>' +
      (s.gained ? '<div class="ast-gain"><b>+' + nf(s.gained) + '</b> Rep</div>' : '') + '</div><div class="panel ast-sum2">';
    if (prev.length) {
      const vals = prev.map(r => r.score).concat([result.score]), max = Math.max(1, Math.max.apply(null, vals)), avg = prev.reduce((a, r) => a + r.score, 0) / prev.length, d = Math.round(result.score - avg);
      h += '<div class="ast-bars">' + vals.map((v, i) => '<div class="bar' + (i === vals.length - 1 ? ' now' : '') + '"><span>' + nf(v) + '</span><i style="height:' + Math.round(4 + 28 * Math.max(0, v) / max) + 'px"></i></div>').join('') + '</div>' +
        '<div class="ast-barcap">' + (d === 0 ? 'Level with' : nf(Math.abs(d)) + (d > 0 ? ' over' : ' under')) + ' your last ' + (prev.length === 1 ? 'sortie' : prev.length === 2 ? 'two' : 'three') + '</div>';
    } else h += '<div class="ast-barcap">First one on the board</div>';
    h += '<div class="ast-facts"><span class="pill hull-' + hull.toLowerCase() + '">Hull: ' + hull + '</span><span class="pill">' + result.ok + ' of ' + result.n + ' clean</span>' +
      (g.fast ? '<span class="pill blue">' + g.fast + ' fast</span>' : '') + (g.frzBonus ? '<span class="pill blue">❄️ ×' + g.frzUnused + ' unused +' + nf(g.frzBonus) + '</span>' : '') + (g.zoom ? '<span class="pill bad">' + g.zoom + ' zoom ×1.25</span>' : '') +
      (g.run ? '<span class="pill gold">Run pot ' + nf(result.pot) + '</span>' : '') + (s.isBest ? '<span class="pill gold">Best yet</span>' : '') + '</div>';
    if (slowest.length) h += '<div class="ast-slow">Slowest: ' + slowest.map(id => '<b>' + name(id) + '</b> ' + secs(slow[id])).join(' · ') + '</div>';
    h += '</div>';
    if (s.rankUp && s.rank && s.rank.title) h += '<div class="panel ast-rank"><small>Rank up</small><b>' + esc(s.rank.title) + '</b></div>';
    if (g.mode === 'challenge') {
      /* matching the tutor's score counts as beating the challenge (the hub's rule); a seed can be shared once, with its first score */
      const d = result.score - g.beat, canShare = !g.dry && !g.replay;
      h += '<div class="panel ast-versus' + (g.beat && d >= 0 ? ' won' : '') + '"><span>' + (g.beat ? (d > 0 ? 'Beaten: ' + nf(d) + ' past the tutor\'s ' + nf(g.beat) : d === 0 ? 'Matched the tutor\'s ' + nf(g.beat) : nf(-d) + ' short of the tutor\'s ' + nf(g.beat)) : canShare ? 'Send your score back' : 'Seeded sortie') + '</span>' +
        (canShare ? '<button class="btn sky sm" type="button" data-a="share">' + icon('share') + 'Share</button>' : '') +
        (g.replay ? '<div class="ast-barcap">A replay, for practice: it adds no Rep, and the first score on this seed is the one that was sent.</div>' : '') + '</div>';
    }
    h += '<div class="panel ast-re hide"></div>';
    const end = g.endEl = el('div', 'ast-end', '<div class="ast-endscroll"><div class="ast-endin">' + h + '</div></div><div class="ast-enddock hide"><div class="ast-endbtns hide"></div></div>');
    g.el.appendChild(end);
    const q = sel => end.querySelector(sel), finalEl = q('.ast-final'), btns = q('.ast-endbtns');

    /* count the score up */
    const t0 = wall(), to = result.score, dur = g.reduced || !to ? 0 : 650;
    const count = () => { if (g.dead) return; const u = dur ? Math.min(1, (wall() - t0) / dur) : 1; finalEl.textContent = nf(to * (1 - Math.pow(1 - u, 3))); if (u < 1) g.raf = requestAnimationFrame(count); };
    count(); sfx(g.bossDone === 'won' ? 'win' : 'bank');

    const primary = g.mode === 'today' ? 'done' : 'again';
    /* in a run, "Again" would leave the chain: the run's end offers "one more" instead */
    /* one lime thing: the primary action is the big button; the other one is quiet white text on the dock */
    const big = (a, t) => '<button class="btn go" type="button" data-a="' + a + '">' + t + '</button>', quiet = (a, t) => '<button class="ast-quiet" type="button" data-a="' + a + '">' + t + '</button>';
    btns.innerHTML = g.run ? big('done', g.run.act < g.run.of ? 'On to act ' + (g.run.act + 1) : 'Done')
      : primary === 'again' ? big('again', 'Again') + quiet('done', 'Done') : big('done', 'Done') + quiet('again', 'Again');
    on(g, end, 'click', e => {
      const b = e.target.closest ? e.target.closest('[data-a]') : null; if (!b) return;
      const a = b.dataset.a;
      if (a === 'share') share(g, result, q('.ast-versus') || q('.ast-sum'));
      else if (a === 'again') {                                              // never the same seed again: its answers would be known
        /* a caller's onDone (the run summary's "one more") still hears about every sortie: the scores are added up */
        const nx = { mode: 'free' };
        if (g.mode === 'free' && typeof o.onDone === 'function') { if (o.n) nx.n = o.n; nx.onDone = r2 => o.onDone(r2 ? Object.assign({}, r2, { score: (result.score || 0) + (r2.score || 0) }) : result); }
        MP.go('asteroids', nx);
      }
      else if (a === 'done') { if (typeof o.onDone === 'function') o.onDone(result); else MP.go('hub'); }
    });
    const showBtns = () => { btns.parentNode.classList.remove('hide'); btns.classList.remove('hide'); const b = btns.querySelector('[data-a="' + primary + '"]'); try { b.focus({ preventScroll: true }); } catch (e) {} b.scrollIntoView({ block: 'nearest' }); };
    if (!missedList.length) return showBtns();
    later(g, () => review(g, missedList, q('.ast-re'), q('.ast-enddock'), showBtns), g.reduced ? 300 : 900);   // the score lands first
  }

  /* "Review N missed": every rock missed or landed this sortie (one per skill, at most REVIEW_MAX), dealt again with new numbers
     from the same form, untimed. He answers (or skips), then sees the answer and its why. Skip / Next / End review are always there. */
  function review(g, missedList, card, dock, done) {
    const list = [];
    for (const m of missedList) {
      if (list.length >= REVIEW_MAX) break;
      let it = null;
      try { if (m.made && typeof m.made.twin === 'function') it = m.made.twin(); } catch (e) { it = null; }
      if (!it) { try { const made = MP.sched.item(m.id, 'reflex', m.boss ? { boss: true } : g.mode === 'challenge' && m.tier ? { tier: m.tier } : undefined); it = made && made.item; } catch (e) { it = null; } }
      if (!it) it = m.item || null;
      if (it && it.ans && it.p != null) list.push({ id: m.id, item: it });
    }
    if (!list.length) return done();
    const N = list.length, marks = [], name = id => esc((MP.skills[id] && MP.skills[id].name) || '');
    let i = 0, buf = '', found = [], shown = 0, waiting = true, pad = null, read = null;
    card.classList.remove('hide'); dock.classList.remove('hide');
    const bar = el('div', 'ast-rebar'); dock.insertBefore(bar, dock.firstChild);
    const dots = () => '<div class="dots">' + list.map((x, j) => '<i class="' + (marks[j] || (j === i ? 'cur' : '')) + '"></i>').join('') + '</div>';
    const show = cls => { if (!read) return; read.classList.remove('miss', 'hit', 'nudge'); read.innerHTML = typed(buf) + '<span class="caret"></span>'; if (cls) retrigger(read, cls); };
    const focus = sel => { const b = card.querySelector(sel) || bar.querySelector(sel); if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} } };
    /* first: what he is about to review, and the choice */
    card.innerHTML = '<h3>Review ' + N + ' missed</h3><p class="lead">One more go at each. New numbers, no clock.</p>' +
      '<ul class="names">' + list.map(x => '<li>' + name(x.id) + '</li>').join('') + '</ul>';
    bar.innerHTML = '<button class="btn go" type="button" data-r="go">Review ' + N + ' missed</button><button class="ast-quiet" type="button" data-r="end">Skip</button>';
    focus('[data-r="go"]');
    const ask = () => {
      const it = list[i].item, n = it.ans.t === 'set' ? it.ans.v.length : 0;
      buf = ''; found = []; shown = wall(); waiting = false;
      card.innerHTML = '<h3>Review · ' + (i + 1) + ' of ' + N + '</h3><div class="name">' + name(list[i].id) + (n > 1 ? ' · ' + n + ' answers, one at a time' : '') + '</div>' +
        '<div class="q">' + (it.fig ? '<div class="ast-fig">' + it.fig + '</div>' : '') + '<div class="ast-p">' + lines(it.p) + '</div>' + (it.fmt ? '<div class="ast-fmt">' + it.fmt + '</div>' : '') + '</div>' +
        '<div class="res"></div><div class="row"><button class="btn cream sm" type="button" data-r="skip">Skip · show me</button><button class="ast-relink" type="button" data-r="end">End review</button></div>' + dots();
      pad.lock(false); show();
      card.scrollIntoView({ block: 'end', behavior: g.reduced ? 'auto' : 'smooth' });
    };
    /* ok = true / false after a try, null = skipped (nothing recorded) */
    const settle = (ok, raw) => {
      const it = list[i].item, res = card.querySelector('.res');
      if (ok !== null) { try { MP.sched.record(list[i].id, 'reflex', { game: 'asteroids', ok, soft: true, ms: Math.round(wall() - shown), raw, q: logQ(it), err: ok ? undefined : A.trap(it, raw) || undefined }); } catch (e) {} }
      marks[i] = ok ? 'ok' : 'no'; waiting = true; pad.lock(true);
      card.querySelector('.dots').outerHTML = dots();
      res.className = 'res ' + (ok ? 'ok' : 'no');
      res.innerHTML = '<div class="verdict">' + (ok ? icon('check') + 'Got it' : ok === false ? 'Not quite · you typed ' + typed(raw) : 'Here it is') + '</div>' +
        '<span class="ans m">' + mth(said(it, it.fmt)) + '</span>' + (it.why ? '<span class="why">' + mth(it.why) + '</span>' : '');
      const row = card.querySelector('.row');
      row.innerHTML = '<button class="btn go sm" type="button" data-r="next">' + (i + 1 < N ? 'Next' : 'Done') + '</button>' + (i + 1 < N ? '<button class="ast-relink" type="button" data-r="end">End review</button>' : '');
      if (ok) { show('hit'); sfx('ok'); } else if (ok === false) { show('miss'); sfx('no'); } else show();
      focus('[data-r="next"]');
      card.scrollIntoView({ block: 'end', behavior: g.reduced ? 'auto' : 'smooth' });
    };
    const finishReview = () => {
      if (pad) { pad.destroy(); pad = null; g.endPad = null; }
      if (bar.parentNode) bar.parentNode.removeChild(bar);
      const right = marks.filter(m => m === 'ok').length, tried = marks.filter(Boolean).length;
      card.innerHTML = '<h3>Review done</h3><div class="res ' + (tried && right === tried ? 'ok' : '') + '">' + (tried ? right + ' of ' + N + ' back' : 'Skipped') + '</div>' + dots();
      waiting = true; done();
    };
    const next = () => { if (!waiting) return; i++; if (i < N) ask(); else finishReview(); };
    const start = () => {
      bar.innerHTML = ''; read = el('div', 'readout ast-readout'); bar.appendChild(read);
      pad = g.endPad = MP.ui.keypad(bar, { onKey: k => {
        if (waiting || g.dead) return;
        if (k !== 'enter') { const b = edit(buf, k); if (b == null || b.length > 11) return; buf = b; show(); sfx('tick'); return; }
        if (!buf) return;
        const it = list[i].item, raw = buf, r = A.check(it.ans, raw);
        if (!r.ok && r.bad) { show('nudge'); return; }
        if (r.ok && it.ans.t === 'set' && !r.all) {
          if (found[r.idx]) { buf = ''; show('nudge'); return; }
          found[r.idx] = true;
          if (!it.ans.v.every((v, j) => found[j])) { buf = ''; const res = card.querySelector('.res'); res.className = 'res ok'; res.textContent = 'Got ' + it.ans.v.filter((v, j) => found[j]).map(A.showNum).join(', ') + ' · ' + it.ans.v.filter((v, j) => !found[j]).length + ' more'; show('hit'); sfx('ok'); return; }
        }
        buf = ''; settle(!!r.ok, raw);
      } });
      ask();
    };
    const onTap = e => {
      const b = e.target.closest ? e.target.closest('[data-r]') : null; if (!b || g.dead) return;
      const a = b.dataset.r;
      if (a === 'go') start();
      else if (a === 'skip' && !waiting) settle(null, '');
      else if (a === 'next') next();
      else if (a === 'end') finishReview();
    };
    on(g, card, 'click', onTap); on(g, bar, 'click', onTap);
  }

  /* challenge: the reply link carries his score and a light save code back to the tutor */
  function share(g, result, box) {
    let link = '';
    try { link = MP.mission.link({ reply: true, seed: g.opts.challenge.seed, score: Math.max(0, result.score), save: true }); } catch (e) { link = ''; }   // save:true = this device's light report code
    if (!link) { MP.ui.toast('Could not build the link'); return; }
    const fallback = () => {
      let ok = false;
      try {
        const ta = doc.createElement('textarea'); ta.value = link; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
        doc.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, link.length); ok = doc.execCommand('copy'); doc.body.removeChild(ta);
      } catch (e) { ok = false; }
      return ok;
    };
    const told = ok => {
      if (g.dead) return;
      if (ok) { MP.ui.toast('Link copied: paste it to your tutor'); return; }
      if (!box.querySelector('.ast-linkbox')) { const ta = el('textarea', 'ast-linkbox'); ta.readOnly = true; ta.value = link; ta.setAttribute('aria-label', 'Reply link'); box.appendChild(ta); ta.addEventListener('focus', () => ta.select()); }
      MP.ui.toast('Copy the link below and send it');
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext !== false) { navigator.clipboard.writeText(link).then(() => told(true), () => told(fallback())); return; }
    } catch (e) {}
    told(fallback());
  }

  MP.game({ id: 'asteroids', name: 'Asteroids', blurb: 'Clear the rocks. Bank the pot.', mount, unmount });
})();
