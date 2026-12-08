/* OUTPOST Bluff: the judgment game. The house shows one exhibit and deals 2–4 claims about it, one card at a time.
   He stakes 1–3 chips and calls True or Bluff; a Bluff call is paid only once he proves it: tap the broken part or
   type the right value. No timer anywhere. Needs kit, answers, figs, content-claims, core before it.

   Session   free play: 5 tables (opts.n overrides). The bankroll is his and carries over (setting 'bluffBank', kept after
             every call, capped at 9999): a session opens with max(10, saved).
             today (Act 3 of the run): 1 table (opts.n). He stakes the RUN'S POT: 1 chip = 10 points, the bankroll opens
             at max(3, floor(opts.run.pot / 10)) chips and result.pot = run.pot + (bankroll − opened − spotted) × 10,
             floored at 0: the 3-chip floor (pot under 30) and the house's spots are table money and come back out, so
             result.pot never exceeds what came in plus what he won; the odd points under a chip ride along untouched.
             'bluffBank' is not read or written.
             Either way it never blocks play: a stake whose loss he cannot cover is disabled, stake 1 is always open,
             and at 0 the house spots him a chip (spotted chips are not winnings). A dry run (opts.dry) keeps nothing.
   Call      True on a true claim: +stake · wrong call, either way, costs more the bolder the stake: 1 loses 1, 2 loses 3,
             3 loses 5 · Bluff on a false claim pays NOTHING by itself: it opens the proof · gold table: wins pay double.
   Proof     a right Bluff call on a false claim with `locate` (tap a part / a line of the working) or `repair` (type
             the value): proved = +2 × stake, not proved = 0 and he sees the fix. One attempt; unreadable input is free.
             A false claim with neither (about 1 in 6) has nothing to point at, so the call itself pays +stake (the
             True rate, half a proof): he cannot know beforehand which bluffs these are, so it buys a guesser nothing.
             So guessing loses at every stake: True pays 1:1 against a 43% truth rate, Bluff pays only through skill.
   Pace      right calls show one line and move on by themselves (tap is faster); MP.speed.factor, capped at 1.5, scales that
             reveal and the table beat. Wrong ones stay until he taps, and cannot be tapped away for the first 1.5 s (a thin line
             on the button runs down while it holds); that hold never scales.
   Rematch   a missed table's skill is dealt again, new numbers, as the next-but-one table. The first rematch adds a
             table (at most one extra per session); later ones take the place of a plain table further on.
   Log       per call   MP.sched.note(id, 'claim', {ok, stake, raw:'T'|'B', q: claim.says, err when he fell for a bluff})
             follow-up  MP.sched.note(id, 'claim', {ok, raw: what he tapped / typed, q: the prompt})        (no stake)
             per table  MP.sched.record(id, 'claim', {ok: every call and every follow-up right, ms, raw:'T,B,T', q, soft})
             soft:true when every claim on the table was true: "always True" would clear it, so the table pays (or costs)
             chips but never moves the box either way; the per-call notes still log any confident error.
             The report counts a confident error as one 'claim' log line with stake 3 and ok 0: that is the call's note.
             The table's record carries no stake and no err, otherwise each one would be counted twice.
   Result    score = chips won in THIS session: bankroll now − bankroll at the start − spotted chips, floored at 0
             (Rep = 5 a chip, applied by bank). In today mode also pot (points, see Session). */
(function () {
  'use strict';
  /* what a wrong call costs at each stake: confidence has a price, so high stakes need real knowledge */
  const LOSE = { 1: 1, 2: 3, 3: 5 };
  const MP = window.MP;
  if (!MP || typeof MP.game !== 'function') return;
  const U = MP.util, esc = U.esc;
  const START = 10, BANK_CAP = 9999, AUTO_MS = 1500, HOLD_MS = 1500;
  const wall = () => (window.performance && performance.now ? performance.now() : Date.now());
  const sfx = n => { try { MP.ui.sfx(n); } catch (e) {} };
  const plain = h => { try { return MP.ui.plain(h); } catch (e) { return String(h == null ? '' : h).replace(/<[^>]*>/g, ''); } };
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const minus = n => (n < 0 ? '−' + (-n) : '+' + n);
  /* art (js/art.js): drawn when present, plain fallbacks otherwise */
  const ART = () => (MP.art && typeof MP.art.icon === 'function' ? MP.art : null);
  const icon = (n, size) => { const A = ART(); return A ? A.icon(n, size) : ''; };
  const glimSvg = (face, o) => { const A = ART(); return A && A.glim ? A.glim(face, null, o) : ''; };
  const trickSvg = () => { const A = ART(); return A && A.trickster ? A.trickster() : ''; };
  const mf = h => { const A = ART(); try { return A && A.mathify && !/<svg/i.test(h) ? A.mathify(h) : h; } catch (e) { return h; } };
  /* a stake chip: a hex gem (flat fill, one highlight band, a shade band, ink outline and a hard ink drop) */
  const HEX = '30,3 56,18 56,46 30,61 4,46 4,18';
  const hexSvg = '<svg class="bl-hex" viewBox="0 0 60 68" aria-hidden="true" focusable="false"><polygon class="d" points="' + HEX + '" transform="translate(0 4)"/>' +
    '<polygon class="f" points="' + HEX + '"/><polygon class="s" points="4,38 30,53 56,38 56,46 30,61 4,46"/><polygon class="h" points="10,20 30,8.5 50,20 50,25 30,14 10,25"/>' +
    '<polygon class="o" points="' + HEX + '"/></svg>';
  const SPOT = ['Busted. The house spots you a chip.', 'Empty again. The house slides one over.', 'The house spots you another. It is keeping count.'];

  let live = null;   // the mounted session

  function session(root, opts) {
    const mode = opts.mode === 'today' ? 'today' : 'free';
    const want = U.clamp(Math.round(Number(opts.n)) || (mode === 'today' ? 1 : 5), 1, 12);
    /* today = Act 3 of the run: the chips are the run's pot (1 chip = 10 points) */
    const potMode = mode === 'today';
    const run = potMode && opts.run && typeof opts.run === 'object' ? opts.run : null;
    const potIn = run ? Math.max(0, Math.floor(Number(run.pot) || 0)) : 0;
    /* speed scales the reveal pace only (auto-advance, table beat); read when each claim / table is dealt */
    const pace = () => { try { const f = MP.speed && typeof MP.speed.factor === 'function' ? Number(MP.speed.factor(mode)) : 1; return f > 0 && f < 5 ? Math.min(f, 1.5) : 1; } catch (e) { return 1; } };   // capped at 1.5: core's Chill (3) is for rocks; Bluff's pace stays as he liked it
    const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const timers = new Set();
    let dead = false;
    const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); return id; };
    const cancel = id => { if (id != null) { clearTimeout(id); timers.delete(id); } };
    /* the play clock: wall time minus every span the tab was hidden, so run secs and claim ms never count a locked phone */
    let hidAt = document.hidden ? wall() : 0, hidMs = 0;
    const now = () => (hidAt || wall()) - hidMs;
    const onVis = () => {
      if (document.hidden) { if (!hidAt) hidAt = wall(); }
      else if (hidAt) { hidMs += wall() - hidAt; hidAt = 0; }
    };
    document.addEventListener('visibilitychange', onVis);

    const savedStake = Number(MP.store.setting('bluffStake')), savedBank = Number(MP.store.setting('bluffBank'));
    const opened = potMode ? Math.max(3, Math.floor(potIn / 10))                   // what he sits down with
      : U.clamp(Math.floor(savedBank) || 0, START, BANK_CAP);
    const keepBank = () => { if (!opts.dry && !potMode) { try { MP.store.setting('bluffBank', Math.min(BANK_CAP, st.bank)); } catch (e) {} } };
    /* the true run pot: what came in plus what he won or lost. The 3-chip floor and the house's spots are table money,
       not winnings, so they come back out here (never below 0). With potIn ≥ 30 this is bank × 10 + potIn % 10. */
    const potNow = () => Math.max(0, potIn + (st.bank - opened - st.spots) * 10);
    const st = {
      tables: [], ti: 0, ci: 0, phase: 'idle', pace: 1,
      bank: opened, spots: 0, pref: savedStake >= 1 && savedStake <= 3 ? Math.round(savedStake) : 2, stake: 2,
      extended: false, t0: 0, began: now(), lock: 0, auto: null, beatDone: null, misses: [], coach: false, quitArm: null
    };
    let speed = null, potEl = null;
    let scr, rollN, floatEl, whereEl, pipsEl, goldPill, quitBtn, felt, stage, ex, card, coachEl, beatEl, dock, pad = null, buf = '', ro = null;
    let glimEl = null, trickEl = null, rollEl = null, faceT = null;

    const T = () => st.tables[st.ti];
    const claim = () => T().item.claims[st.ci];
    const locked = () => now() < st.lock;

    /* ------------------------------------------------ start ------------------------------------------------ */
    function start() {
      let units = [];
      const done = (opts && opts.mode === 'today' && opts.resume && Array.isArray(opts.resume.done) ? opts.resume.done.filter(x => typeof x === 'string') : []);   // opts.resume: tables already recorded before a reload
      try { units = MP.sched.next('claim', Math.max(1, want - done.length), { exclude: done }) || []; } catch (e) { units = []; }
      st.tables = units.filter(u => u && typeof u.id === 'string').map(u => ({ id: u.id, tier: u.tier, gold: !!u.gold, redeal: false, results: [], ms: 0, done: false, ok: false }));
      if (!st.tables.length) return empty();
      if (!document.getElementById('bl-figcss') && MP.fig && MP.fig.css) { const s = el('style'); s.id = 'bl-figcss'; s.textContent = MP.fig.css; document.head.appendChild(s); }
      build();
      const go = () => { if (!dead) openTable(); };
      try { MP.ui.intro(units, go); } catch (e) { go(); }
    }

    function empty() {
      scr = el('div', 'screen bl bl-empty');
      scr.innerHTML = '<div class="panel"><h2>No tables tonight</h2><p class="muted">The house has nothing to deal yet. Clear some rocks first.</p><button class="btn" type="button" data-a="leave">Back</button></div>';
      scr.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-a="leave"]')) opts.onDone(); });
      root.appendChild(scr);
    }

    function build() {
      scr = el('div', 'screen bl' + (potMode ? ' potmode' : ''));
      scr.innerHTML =
        '<header class="bl-bar">' +
          '<div class="bl-roll' + (potMode ? ' pot' : '') + '" role="status" aria-label="' + (potMode ? 'Run pot in chips' : 'Bankroll') + '"><span class="bl-gem" aria-hidden="true">' + icon('gem') + '</span><b class="bl-rolln">' + opened + '</b>' +
            '<span class="bl-float" aria-hidden="true"></span></div>' +
          '<div class="bl-where"><span class="bl-tn ol"></span></div>' +
          '<span class="bl-speed"></span>' +
          '<button class="bl-quit" type="button" data-a="quit" aria-label="Quit">' + (icon('x') || '✕') + '</button>' +
        '</header>' +
        (potMode ? '<div class="bl-potbar" role="status"><span class="bl-potc" aria-hidden="true">' + icon('coin') + '</span><span class="bl-potk">Run pot</span><b class="bl-potpts"></b><span class="bl-potr">10 pts a chip</span></div>' : '') +
        '<main class="bl-main">' +
          '<section class="bl-felt">' +
            '<div class="bl-stage"><span class="bl-goldpill hide">Gold table · ×2</span><div class="bl-ex"></div></div>' +
            '<div class="bl-seat">' +
              '<p class="bl-coach hide"></p>' +
              '<div class="bl-band"><span class="bl-glim">' + glimSvg('cool') + '</span><span class="bl-fan" aria-hidden="true"></span><span class="bl-trick">' + trickSvg() + '<svg class="bl-aim" viewBox="0 0 80 76" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M4 18V4H18M62 4H76V18M76 58V72H62M18 72H4V58"/><path d="M4 18V4H18M62 4H76V18M76 58V72H62M18 72H4V58"/></svg></span></div>' +
              '<div class="bl-card" aria-live="polite"></div>' +
            '</div>' +
            '<div class="bl-beat hide" aria-live="polite"></div>' +
          '</section>' +
          '<footer class="bl-dock"></footer>' +
        '</main>';
      root.appendChild(scr);
      const q = s => scr.querySelector(s);
      rollN = q('.bl-rolln'); rollEl = q('.bl-roll'); floatEl = q('.bl-float'); whereEl = q('.bl-tn'); pipsEl = q('.bl-fan');
      glimEl = q('.bl-glim'); trickEl = q('.bl-trick');
      goldPill = q('.bl-goldpill'); quitBtn = q('.bl-quit'); felt = q('.bl-felt'); stage = q('.bl-stage'); ex = q('.bl-ex');
      card = q('.bl-card'); coachEl = q('.bl-coach'); beatEl = q('.bl-beat'); dock = q('.bl-dock'); potEl = q('.bl-potpts');
      const slot = q('.bl-speed');                         // the shared speed pill (core); absent in older cores: the slot just goes away
      try { if (MP.ui && typeof MP.ui.speedPill === 'function') speed = MP.ui.speedPill(slot, { mode }) || null; if (speed && speed.el && !slot.contains(speed.el)) slot.appendChild(speed.el); } catch (e) { speed = null; }
      if (!speed || !slot.firstChild) slot.remove();
      scr.addEventListener('click', onClick);
      document.addEventListener('keydown', onKey);
      ex.addEventListener('scroll', flagMore, { passive: true });
      if (window.ResizeObserver) { ro = new ResizeObserver(() => fit()); ro.observe(stage); }
      window.addEventListener('resize', fit);
      /* measure again once the webfonts are in and once the exhibit's entry animation is over: a fit that ran on the
         fallback font, or mid-animation, must not stick */
      try { if (document.fonts) { document.fonts.ready.then(() => fit()); document.fonts.addEventListener('loadingdone', fit); } } catch (e) {}
      ex.addEventListener('animationend', onExAnim);
      paintRoll(0);
    }

    /* ------------------------------------------------ top bar ------------------------------------------------ */
    function paintRoll(delta) {
      rollN.textContent = st.bank;
      if (potEl) potEl.textContent = potNow() + ' pts';
      if (delta) {
        fly(delta);
        floatEl.textContent = minus(delta);
        floatEl.className = 'bl-float'; void floatEl.offsetWidth;
        floatEl.className = 'bl-float on ' + (delta > 0 ? 'up' : 'down');
        rollN.classList.remove('bump'); void rollN.offsetWidth; rollN.classList.add('bump');
      }
    }
    function paintWhere() {
      const t = T(); if (!t) return;
      whereEl.innerHTML = '<span class="bl-tw">Table </span>' + (st.ti + 1) + '/' + st.tables.length;
      whereEl.parentNode.classList.toggle('one', st.tables.length === 1);
      goldPill.classList.toggle('hide', !t.gold);
      felt.classList.toggle('gold', !!t.gold);
      /* the claim counter: a little fan of cards, the live one raised in pink, the called ones coloured by how they went */
      let h = '';
      const n = t.item ? t.item.claims.length : 0;
      for (let i = 0; i < n; i++) {
        const r = t.results[i];
        h += '<i class="' + (r ? (r.right && (!r.follow || r.follow.ok !== false) ? 'ok' : r.right ? 'half' : 'bad') : i === st.ci ? 'now' : '') + '" style="--k:' + i + '">' + (i + 1) + '</i>';
      }
      pipsEl.innerHTML = h;
    }

    /* ------------------------------------------------ a table ------------------------------------------------ */
    function openTable() {
      const t = T();
      if (!t) return finish();
      let got = null;
      try { got = MP.sched.item(t.id, 'claim', t.tier ? { tier: t.tier } : undefined); } catch (e) { got = null; }
      const it = got && got.item;
      if (!it || !it.exhibit || !Array.isArray(it.claims) || !it.claims.length || it.claims.some(c => !c || typeof c.says !== 'string')) {
        st.tables.splice(st.ti, 1);                        // nothing to deal for this skill: quietly move on
        return openTable();
      }
      t.item = it; st.ci = 0;
      st.phase = 'beat';
      ex.innerHTML = ''; card.innerHTML = ''; card.className = 'bl-card away'; dock.innerHTML = ''; dock.className = 'bl-dock idle';
      paintWhere();
      const first = st.ti === 0, stakeIt = potMode && first;
      st.pace = pace();
      beatEl.innerHTML = '<div class="bl-beatcard' + (t.gold ? ' gold' : '') + (stakeIt ? ' pot' : '') + '"><span class="bl-beat-t">' + trickSvg() + '</span>' +
        '<span class="bl-beat-k">' + (t.redeal ? 'Rematch' : t.gold ? 'Gold table' : stakeIt ? 'You’re staking the run’s pot' : first ? 'The house deals' : 'New table') + '</span>' +
        '<b>' + (stakeIt ? '<span class="bl-beat-gem">' + icon('gem') + '</span>' + st.bank + ' chips' : 'Table ' + (st.ti + 1)) + '</b>' +
        (stakeIt ? '<span class="bl-beat-pot">' + icon('coin') + 'Run pot · ' + potNow() + ' pts</span>' : '') +
        '<span class="bl-beat-s">' + (stakeIt ? (potIn >= 30 ? 'Your ' + potIn + ' pts, 10 a chip. Grow it or lose it.' : 'The house tops you up to 3 chips, 10 pts each. Grow the pot.') + (t.gold ? ' Gold: wins pay double.' : '')
          : t.redeal ? 'Same idea, new numbers.' : t.gold ? 'A review that was due: every win pays double.' : it.claims.length + ' claims. Each one is true or a bluff.') + '</span></div>';
      beatEl.classList.remove('hide');
      face('cool');
      felt.classList.add('beat');
      const done = () => { if (st.beatDone !== done) return; st.beatDone = null; cancel(st.auto); st.auto = null; beatEl.classList.add('hide'); felt.classList.remove('beat'); layTable(); };
      st.beatDone = done; st.lock = now() + 200;
      st.auto = later(done, Math.round((calm ? 700 : stakeIt ? 2200 : first && !t.gold ? 800 : 1150) * st.pace));
    }

    function layTable() {
      const t = T(), html = MP.fig && MP.fig.render ? MP.fig.render(t.item.exhibit) : '';
      ex.innerHTML = html ? mf(html) : '<div class="fig"><div class="fig-note">(the exhibit did not load)</div></div>';
      ex.dataset.type = String(t.item.exhibit.type || '');
      ex.className = 'bl-ex' + (calm ? '' : ' in');
      ex.scrollTop = 0;
      fit();
      dealClaim();
    }

    /* scale svg exhibits to the room the felt has; flag html exhibits that scroll */
    function fit() {
      if (dead || !ex || !stage) return;
      ex.querySelectorAll('.fig-big, .fig-val').forEach(shrink);
      const svg = ex.querySelector('.fig > svg');
      if (svg) {
        svg.style.maxHeight = 'none';
        const other = ex.scrollHeight + 4 - svg.getBoundingClientRect().height, cs = getComputedStyle(stage);
        const room = stage.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
        /* never squeeze a drawing under 85% of its drawn size: its labels would go to a few px (a graph on an SE under a
           verdict bubble went to 96 px tall, ticks at 4 px). Short of room, the exhibit card scrolls ("More below"). */
        const vb = svg.viewBox && svg.viewBox.baseVal, full = svg.getBoundingClientRect();
        const floor = vb && vb.width && full.width ? Math.min(full.height, Math.round(vb.height * Math.min(0.85, full.width / vb.width))) : 96;
        svg.style.maxHeight = Math.max(floor, Math.floor(room - other)) + 'px';
        legible(svg);
      }
      stage.classList.toggle('tight', ex.offsetTop < 36);                 // no room for the table print above the card
      flagMore();
    }
    /* one-line maths that is wider than its card: a little smaller first; when that would cost more than a quarter of its
       size (or go under 16 px), it wraps instead, only between runs cut at an = sign (or ≤ ≥ < > ≈ ≠, or after a comma),
       at the largest size that lets the widest run fit, never under 16 px. Runs from scratch every time (resize, fonts). */
    const MIN_PX = 16;
    function shrink(node) {
      if (node.__orig != null) { node.innerHTML = node.__orig; node.__orig = null; }
      node.style.fontSize = ''; node.style.whiteSpace = ''; node.classList.remove('wrap');
      const w = node.clientWidth, need = node.scrollWidth;
      if (!w || need <= w + 1) return;
      const fs = parseFloat(getComputedStyle(node).fontSize) || 20, to = Math.floor(fs * w / need * 10) / 10;
      if (to >= Math.max(MIN_PX, fs * 0.75)) { node.style.fontSize = to + 'px'; return; }
      node.__orig = node.innerHTML;
      const segs = cut(node);
      node.classList.add('wrap');
      const widest = Math.max.apply(null, segs.map(g => g.getBoundingClientRect().width)) || need;
      const size = Math.max(MIN_PX, Math.min(fs, Math.floor(fs * (w - 2) / widest * 10) / 10));
      node.style.fontSize = size + 'px';
      segs.forEach(g => { if (g.getBoundingClientRect().width > w + 1) g.classList.add('long'); });   // one run still too wide: it wraps at its spaces
    }
    /* wrap the node's top-level content into nowrap runs; a break may only fall between two runs */
    const CUT = /(\s(?=[=≤≥<>≈≠]\s)|[,;]\s)/;
    function cut(node) {
      const kids = Array.from(node.childNodes), segs = [];
      let cur = null;
      const open = () => { cur = document.createElement('span'); cur.className = 'bl-seg'; segs.push(cur); };
      node.textContent = '';
      open();
      kids.forEach(k => {
        if (k.nodeType !== 3) { cur.appendChild(k); return; }
        const bits = k.textContent.split(CUT);
        bits.forEach((b, i) => {
          if (i % 2 === 0) { if (b) cur.appendChild(document.createTextNode(b)); return; }
          if (b.charAt(0) === ',' || b.charAt(0) === ';') cur.appendChild(document.createTextNode(b.charAt(0)));
          open();
        });
      });
      segs.forEach((g, i) => { if (i) node.appendChild(document.createTextNode(' ')); node.appendChild(g); });
      return segs.filter(g => g.firstChild);
    }
    /* svg labels scale with the drawing: once it is sized, no label renders under 14 px (ticks, axis names, legend, points) */
    const SVG_MIN = 14;
    function legible(svg) {
      const vb = svg.viewBox && svg.viewBox.baseVal, r = svg.getBoundingClientRect();
      if (!vb || !vb.width || !r.width) return;
      const k = Math.min(r.width / vb.width, r.height / vb.height);       // preserveAspectRatio meet: the smaller scale wins
      if (!(k > 0)) return;
      svg.querySelectorAll('text').forEach(t => {
        if (t.__fs == null) { t.style.fontSize = ''; t.__fs = parseFloat(getComputedStyle(t).fontSize) || 12.5; }
        t.style.fontSize = t.__fs * k < SVG_MIN ? (SVG_MIN / k).toFixed(2) + 'px' : '';
      });
    }
    function onExAnim(e) { if (e.target === ex) fit(); }
    function flagMore() { if (ex && stage) stage.classList.toggle('more', ex.scrollHeight - ex.clientHeight - ex.scrollTop > 6); }

    /* ------------------------------------------------ a claim ------------------------------------------------ */
    function dealClaim() {
      const t = T(), c = claim(), n = t.item.claims.length;
      st.phase = 'call'; st.t0 = now(); st.lock = now() + 220; st.pace = pace();
      st.stake = [3, 2, 1].find(k => k <= st.pref && (k === 1 || LOSE[k] <= st.bank)) || 1;
      card.className = 'bl-card front' + (calm ? '' : ' deal');
      card.dataset.ci = String(st.ci);
      card.innerHTML = '<span class="bl-house">The Trickster says<span class="sr"> (claim ' + (st.ci + 1) + ' of ' + n + ')</span></span><p class="bl-says m">' + mf(c.says) + '</p>';
      trick('say'); face('think');
      if (!MP.store.setting('bluffCoached') && !st.coach) {
        st.coach = true;
        coachEl.innerHTML = '<span class="bl-coach-g" aria-hidden="true">' + glimSvg('cool') + '</span><span>Each claim is its own call; some tables are all bluffs. A Bluff pays once you show the mistake.</span>';
        coachEl.classList.remove('hide');
      }
      dock.className = 'bl-dock call';
      dock.innerHTML =
        '<div class="bl-stakes" role="radiogroup" aria-label="Stake"><span class="bl-lab">Stake</span>' +
          [1, 2, 3].map(k => '<button class="bl-chip c' + k + '" type="button" role="radio" data-stake="' + k + '" aria-label="Stake ' + k + '">' + hexSvg + '<b>' + k + '</b></button>').join('') +
          '<span class="bl-odds"></span></div>' +
        '<div class="bl-calls">' +
          '<button class="btn sky bl-true" type="button" data-call="T"><span class="bl-cw">' + icon('check') + 'True</span><small class="bl-pays"></small><small class="bl-key">T</small></button>' +
          '<button class="btn pink bl-bluff" type="button" data-call="B"><span class="bl-cw">' + icon('mask') + 'Bluff</span><small class="bl-pays"></small><small class="bl-key">B</small></button></div>';
      paintStake(); paintWhere();
    }

    function paintStake() {
      const t = T();
      dock.querySelectorAll('.bl-chip').forEach(b => {
        const k = Number(b.dataset.stake), off = k > 1 && LOSE[k] > st.bank;
        b.disabled = off; b.classList.toggle('on', k === st.stake); b.setAttribute('aria-checked', k === st.stake ? 'true' : 'false');
      });
      const o = dock.querySelector('.bl-odds');
      const g = t && t.gold ? 2 : 1;
      if (o) o.innerHTML = '<span>Wrong</span> <b>−' + LOSE[st.stake] + '</b>';
      const pays = dock.querySelectorAll('.bl-pays');
      if (pays.length === 2) { pays[0].textContent = '+' + st.stake * g; pays[1].textContent = '+' + 2 * st.stake * g + ' if you prove it'; }
    }
    function setStake(k) {
      if (st.phase !== 'call' || k < 1 || k > 3) return;
      if (k > 1 && LOSE[k] > st.bank) { sfx('jam'); return; }
      st.stake = k; st.pref = k;
      if (!opts.dry) { try { MP.store.setting('bluffStake', k); } catch (e) {} }
      sfx('tick'); paintStake();
    }

    function followKind(c) {
      if (c.truth) return null;
      const L = c.locate, R = c.repair, e = T().item.exhibit;
      if (L && Array.isArray(L.parts) && L.parts.length >= 2 && L.parts.some(p => p && p.id === L.good)) return 'parts';
      if (L && e.type === 'work' && Number.isInteger(L.bad) && L.bad >= 0 && ex.querySelector('.fig-line[data-part="' + L.bad + '"]')) return 'line';
      if (R && R.ans && R.prompt) return 'repair';
      return null;
    }

    function call(sayTrue) {
      if (st.phase !== 'call' || locked()) return;
      const t = T(), c = claim(), ms = Math.round(now() - st.t0), stake = st.stake, right = sayTrue === !!c.truth;
      const r = { c, call: sayTrue ? 'T' : 'B', right, stake, delta: 0, spot: 0, follow: null, gold: t.gold };
      t.results[st.ci] = r; t.ms += ms;
      try { MP.sched.note(t.id, 'claim', { ok: right, stake, raw: r.call, q: claimQ(t, c), ms, game: 'bluff', err: !right && !c.truth ? c.err : undefined }); } catch (e) {}
      if (!opts.dry && !MP.store.setting('bluffCoached')) { try { MP.store.setting('bluffCoached', true); } catch (e) {} }
      coachEl.classList.add('hide');
      /* a right Bluff opens the proof and pays nothing yet; one with nothing to point at pays the True rate */
      const kind = right ? followKind(c) : null;
      if (kind) r.follow = { kind, ok: null, raw: '' };
      if (right) { r.delta = kind ? 0 : stake * (t.gold ? 2 : 1); r.bare = !c.truth && !kind; st.bank = Math.min(BANK_CAP, st.bank + r.delta); }
      else {
        r.delta = -LOSE[stake]; st.bank -= LOSE[stake];
        if (st.bank < 1) { r.spot = 1 - st.bank; st.spots += r.spot; st.bank = 1; }
      }
      keepBank();
      st.phase = 'flip';
      sfx('tick');
      dock.className = 'bl-dock idle'; dock.querySelectorAll('button').forEach(b => { b.disabled = true; });
      flip(() => {
        sfx(right ? 'ok' : 'no');
        paintBack(r); paintRoll(r.delta); paintWhere();
        if (!right && !c.truth && c.locate && Number.isInteger(c.locate.bad)) markLine(c.locate.bad, null);
        if (!right) { face('oops'); trick('win'); } else if (!kind) { face('happy'); trick(c.truth ? 'nod' : 'lose'); }
        if (kind) startFollow(r); else rest(r);
      });
    }

    /* half turn, swap the face, half turn back: the same motion whatever the claim was */
    function flip(swap) {
      if (calm) { swap(); return; }
      card.classList.remove('deal'); card.classList.add('flip-a');
      later(() => { card.classList.remove('flip-a'); swap(); card.classList.add('flip-b'); later(() => card.classList.remove('flip-b'), 240); }, 150);
    }

    function paintBack(r) {
      const c = r.c, f = r.follow, pending = f && f.ok === null;
      const stamp = c.truth ? 'True' : 'Bluff';
      const sub = !r.right ? 'You said ' + (r.call === 'T' ? 'True' : 'Bluff') : c.truth ? 'Good call' : !f ? 'Called it' : pending ? 'Now prove it' : f.ok ? 'Proved it' : 'Not proved';
      let line = !r.right ? (c.truth ? c.why : c.fix) : c.truth ? c.why : pending ? '' : c.fix;
      let extra = '';
      if (f && f.ok === false) extra = '<p class="bl-extra bad">Not proved' + (f.shown ? ': ' + f.shown : '') + '</p>';
      else if (r.bare) extra = '<p class="bl-extra ok">Nothing to point at here, so the call pays.</p>';
      card.className = 'bl-card back ' + (r.right ? (f && f.ok === false ? 'half' : 'ok') : 'bad') + (pending ? ' pending' : '');
      card.innerHTML =
        '<div class="bl-vrow"><span class="bl-stamp">' + stamp + '</span><span class="bl-sub">' + sub + '</span><b class="bl-delta">' + (pending ? '?' : minus(r.delta)) + '</b></div>' +
        '<p class="bl-said m' + (c.truth ? '' : ' struck') + '">' + mf(c.says) + '</p>' +
        (line ? '<p class="bl-line">' + mf(line) + '</p>' : '') + extra;
    }

    /* ------------------------------------------------ juice: Glim, the Trickster, flying chips ------------------------------------------------ */
    const replay = (node, cls) => { if (!node || calm) return; node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };
    /* Glim's face: think while a claim is up, happy (hop) on a win, oops (wiggle) on a loss and back to think after 800 ms */
    function face(f) {
      if (!glimEl) return;
      cancel(faceT); faceT = null;
      glimEl.innerHTML = glimSvg(f);
      glimEl.className = 'bl-glim f-' + f;
      if (f === 'happy') replay(glimEl, 'hop'); else if (f === 'oops') replay(glimEl, 'wiggle');
      if (f === 'oops') faceT = later(() => { faceT = null; face('think'); }, 800);
    }
    /* the Trickster's moods: say (pops up with a claim) · hunt (cornered: prove it) · caught · win (he got you) · lose · nod */
    function trick(m) {
      if (!trickEl) return;
      trickEl.className = 'bl-trick m-' + m;
      replay(trickEl, 'tk');
    }
    /* proof landed: a starburst behind the Trickster and a "Caught!" stamp */
    function boom() {
      const seat = scr && scr.querySelector('.bl-seat'); if (!seat) return;
      const old = seat.querySelector('.bl-boom'); if (old) old.remove();
      const b = el('span', 'bl-boom', '<span class="bl-boom-b">' + icon('burst') + '</span><b>Caught!</b>');
      b.setAttribute('aria-hidden', 'true');
      seat.appendChild(b);
      later(() => b.remove(), calm ? 900 : 1300);
    }
    /* chips fly between the bankroll and the Trickster: to him on a loss, from him on a win */
    const flyers = new Set();
    function fly(delta) {
      if (calm || !trickEl || !rollEl || typeof document.body.animate !== 'function') return;
      const gem = rollEl.querySelector('.bl-gem') || rollEl, a = trickEl.getBoundingClientRect(), b = gem.getBoundingClientRect();
      if (!a.width || !b.width) return;
      const from = delta > 0 ? a : b, to = delta > 0 ? b : a, n = Math.min(6, Math.abs(delta));
      const fx = from.left + from.width / 2, fy = from.top + from.height / 2, dx = to.left + to.width / 2 - fx, dy = to.top + to.height / 2 - fy;
      for (let i = 0; i < n; i++) {
        const g = el('span', 'bl-flyer', icon('gem'));
        g.setAttribute('aria-hidden', 'true');
        g.style.left = (fx - 11) + 'px'; g.style.top = (fy - 12) + 'px';
        document.body.appendChild(g); flyers.add(g);
        const jx = (i % 2 ? 1 : -1) * (14 + i * 7), jy = -26 - (i % 3) * 10;
        const an = g.animate([
          { transform: 'translate(0,0) scale(.4)', opacity: 0 },
          { transform: 'translate(' + jx + 'px,' + jy + 'px) scale(1.15)', opacity: 1, offset: .3 },
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.75)', opacity: 1 }
        ], { duration: 560, delay: i * 70, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' });
        const done = () => { flyers.delete(g); g.remove(); };
        an.onfinish = done; an.oncancel = done;
      }
    }

    /* ------------------------------------------------ follow-up: locate / repair ------------------------------------------------ */
    function startFollow(r) {
      const c = r.c, k = r.follow.kind;
      st.phase = k; st.t0 = now(); st.lock = now() + 350;
      const win = 2 * r.stake * (r.gold ? 2 : 1);
      const prompt = p => '<p class="bl-prompt"><span class="bl-x2">Prove it +' + win + '</span> ' + mf(p) + '</p>';
      scr.classList.add('hunt'); trick('hunt');
      if (k === 'parts') {
        dock.className = 'bl-dock parts n' + c.locate.parts.length;
        dock.innerHTML = prompt(c.locate.prompt) + '<div class="bl-parts">' +
          c.locate.parts.map((p, i) => '<button class="bl-part m" type="button" data-part="' + i + '">' + mf(p.html) + '</button>').join('') + '</div>';
      } else if (k === 'line') {
        dock.className = 'bl-dock line';
        dock.innerHTML = prompt(c.locate.prompt) + '<p class="bl-hint">The lines above are buttons now</p>';
        ex.classList.add('pick');
        ex.querySelectorAll('.fig-line[data-part]').forEach(l => { l.setAttribute('role', 'button'); l.tabIndex = 0; });
      } else {
        buf = '';
        dock.className = 'bl-dock repair';
        dock.innerHTML = '<div class="bl-ask">' + prompt(c.repair.prompt) + '<div class="readout bl-read" aria-live="polite"></div></div>';
        showBuf();
        pad = MP.ui.keypad(dock, { onKey: padKey });
      }
      later(fit, 0);
    }

    function pickPart(i) {
      const r = T().results[st.ci], f = r && r.follow;
      if (!f || locked()) return;
      const c = r.c;
      if (st.phase === 'parts') {
        const p = c.locate.parts[i]; if (!p) return;
        const good = c.locate.parts.find(x => x.id === c.locate.good);
        dock.querySelectorAll('.bl-part').forEach((b, j) => { b.disabled = true; const q = c.locate.parts[j]; if (q === good) b.classList.add('good'); else if (j === i) b.classList.add('miss'); });
        settle(r, p === good, plain(p.html), p === good ? '' : 'it was ' + good.html, true);
      } else if (st.phase === 'line') {
        const n = ex.querySelectorAll('.fig-line[data-part]').length;
        if (!(i >= 0 && i < n)) return;
        markLine(c.locate.bad, i);
        settle(r, i === c.locate.bad, 'line ' + (i + 1), i === c.locate.bad ? '' : 'it was line ' + (c.locate.bad + 1), false);
      }
    }

    function markLine(bad, picked) {
      ex.classList.remove('pick');
      ex.querySelectorAll('.fig-line[data-part]').forEach(l => {
        l.removeAttribute('role'); l.removeAttribute('tabindex');
        const k = Number(l.dataset.part);
        if (k === bad) { l.classList.add('bl-badline'); l.classList.toggle('found', picked === bad); }
        else if (k === picked) l.classList.add('bl-missline');
      });
      const b = ex.querySelector('.bl-badline');
      if (b && ex.scrollHeight > ex.clientHeight + 4) { try { ex.scrollTop = Math.max(0, b.offsetTop - ex.clientHeight / 2); } catch (e) {} }
    }

    function showBuf(cls, msg) {
      const out = dock.querySelector('.bl-read'); if (!out) return;
      out.className = 'readout bl-read' + (cls ? ' ' + cls : '');
      out.innerHTML = msg ? '<span class="bl-nudge">' + msg + '</span>' : buf ? esc(buf.replace(/-/g, '−')) : '<span class="muted">type it</span>';
    }
    function padKey(k) {
      if (st.phase !== 'repair') return;
      if (k === 'back') { buf = buf.slice(0, -1); showBuf(); return; }
      if (k !== 'enter') { if (buf.length < 9) { buf += k; sfx('tick'); } showBuf(); return; }
      if (locked()) return;
      const r = T().results[st.ci], c = r.c;
      let res; try { res = MP.ans.check(c.repair.ans, buf); } catch (e) { res = { ok: false, bad: true }; }
      if (!res.ok && res.bad) {                              // unreadable: a nudge, never a charge, the attempt is still his
        const was = buf; buf = '';
        showBuf('huh', was ? 'Not a number. Try again, no charge.' : 'Type the value first.');
        later(() => { if (st.phase === 'repair' && !buf) showBuf(); }, 1400);
        return;
      }
      const typed = buf.replace(/-/g, '−'), shown = MP.ans.show(c.repair.ans);
      if (pad) { pad.destroy(); pad = null; }
      settle(r, !!res.ok, buf, res.ok ? '' : 'you typed ' + esc(typed) + ', it is ' + esc(shown), false);
    }

    function settle(r, ok, raw, shown, keepDock) {
      const t = T(), f = r.follow, ms = Math.round(now() - st.t0), c = r.c;
      f.ok = ok; f.raw = raw; f.shown = shown; t.ms += ms;
      try { MP.sched.note(t.id, 'claim', { ok, raw, q: (c.locate || c.repair).prompt + ' [' + plain(c.says) + ']', ms, game: 'bluff' }); } catch (e) {}
      scr.classList.remove('hunt');
      if (ok) { boom(); face('happy'); trick('caught'); }
      else { face('oops'); trick('win'); }
      if (ok) { const more = 2 * r.stake * (r.gold ? 2 : 1); r.delta += more; st.bank = Math.min(BANK_CAP, st.bank + more); keepBank(); sfx('bank'); paintRoll(more); } else sfx('no');
      paintBack(r); paintWhere();
      card.classList.add('pulse');
      rest(r, keepDock);
    }

    /* ------------------------------------------------ after a claim ------------------------------------------------ */
    function rest(r, keepDock) {
      const f = r.follow, sticky = !r.right || (f && f.ok === false);
      st.phase = 'rest'; st.lock = now() + (sticky ? HOLD_MS : 280);
      let say;
      if (!r.right) say = r.spot ? SPOT[Math.min(st.spots, SPOT.length) - 1] : 'The house takes ' + (-r.delta) + '.';
      else if (f && f.ok) say = 'Proved: ' + minus(r.delta) + (r.gold ? ' on a gold table.' : '.');
      else if (f) say = 'Right call, not proved: +0.';
      else say = (r.gold ? 'Gold pays double: ' : '') + minus(r.delta) + '.';
      const last = st.ci + 1 >= T().item.claims.length, lastTable = last && st.ti + 1 >= st.tables.length && !willRedeal();
      const label = sticky ? 'Got it' : last ? (lastTable ? 'Cash out' : 'Next table') : 'Next claim';
      const next = '<p class="bl-status ' + (r.right ? (f && f.ok === false ? 'half' : 'ok') : 'bad') + '">' + mf(say) + '</p>' +
        '<button class="btn bl-next' + (sticky ? ' stay hold' : '') + '" type="button" data-a="next"' + (sticky ? ' aria-disabled="true" style="--ms:' + HOLD_MS + 'ms"' : '') + '><span>' + label + '</span></button>';
      const keep = keepDock ? dock.querySelector('.bl-parts') : null;
      dock.className = 'bl-dock rest' + (keep ? ' kept' : '');
      dock.innerHTML = '';
      if (keep) dock.appendChild(keep);
      dock.insertAdjacentHTML('beforeend', next);
      if (sticky) {
        card.classList.add('hold');
        later(() => { const b = dock.querySelector('.bl-next.hold'); if (b) { b.classList.remove('hold'); b.removeAttribute('aria-disabled'); } card.classList.remove('hold'); }, HOLD_MS);
      } else {
        const ms = Math.round((calm ? AUTO_MS : AUTO_MS + Math.min(900, Math.max(0, plain(r.c.truth ? r.c.why : r.c.fix).length - 45) * 14)) * st.pace);
        const b = dock.querySelector('.bl-next'); b.style.setProperty('--ms', ms + 'ms'); b.classList.add('auto');
        st.auto = later(advance, ms);
      }
      later(fit, 0);
    }

    function advance() {
      if (st.phase !== 'rest') return;
      cancel(st.auto); st.auto = null;
      if (st.ci + 1 < T().item.claims.length) { st.ci++; dealClaim(); later(fit, 0); return; }
      closeTable();
    }

    /* ------------------------------------------------ end of a table ------------------------------------------------ */
    /* the log's q for one call: the exhibit's gist (when it fits on a line) → the claim, so "V(8) = 200." reads with its function */
    function claimQ(t, c) { const g = gist(t.item.exhibit); return (g ? g + ' → ' : '') + plain(c.says); }
    /* the log's q for a missed table: the exhibit's gist → the claim he got wrong */
    function missQ(t) {
      const miss = missOf(t); if (!miss) return undefined;
      return claimQ(t, miss.c) + (miss.right ? ' (called the bluff, missed: ' + plain((miss.c.locate || miss.c.repair).prompt) + ')' : '');
    }
    function missOf(t) { return t.results.find(r => !r.right) || t.results.find(r => r.follow && r.follow.ok === false) || null; }
    function gist(e) {
      let g = '';
      if (e.type === 'expr' || e.type === 'text') g = plain(e.html);
      else if (e.type === 'work') g = plain(e.title || '');
      else if (e.type === 'pair') g = plain(e.given) + ' ; A = ' + plain(e.a) + ' ; B = ' + plain(e.b);
      return g && g.length <= 80 ? g : '';
    }
    function willRedeal() {
      const t = T();
      if (!t || t.redeal) return false;
      const res = t.results, n = t.item.claims.length;
      if (res.length < n) return false;
      const ok = res.every(r => r.right && (!r.follow || r.follow.ok === true));
      return !ok && redealPlan(t) !== null;
    }
    /* A rematch of table t goes in as the next-but-one table. The first one this session makes the session one table
       longer; after that a rematch pushes out the last plain table still to come (never a gold one, never a rematch).
       Returns the index of the table to drop, -1 for "just add it", or null when there is no room. */
    function redealPlan(t) {
      const left = st.tables.length - 1 - st.ti;
      if (t.redeal || left < 1) return null;                                   // last table: the skill comes back another day
      if (st.tables.slice(st.ti + 1).some(x => x.id === t.id)) return null;     // the skill is already coming back
      if (!st.extended) return -1;
      for (let k = st.tables.length - 1; k >= st.ti + 2; k--) { const x = st.tables[k]; if (!x.gold && !x.redeal) return k; }
      return null;
    }

    function closeTable() {
      const t = T();
      t.ok = t.results.every(r => r.right && (!r.follow || r.follow.ok === true));
      t.done = true;
      t.soft = t.item.claims.every(c => c.truth);               // nothing to catch: "always True" clears it, so it is paid, never graded
      const q = t.ok ? undefined : missQ(t);
      try { MP.sched.record(t.id, 'claim', { ok: t.ok, ms: t.ms, raw: t.results.map(r => r.call).join(','), q, game: 'bluff', soft: t.soft || undefined }); } catch (e) {}
      if (!t.ok) {
        st.misses.push({ id: t.id, form: 'claim' });
        const drop = redealPlan(t);
        if (drop !== null) {
          if (drop >= 0) st.tables.splice(drop, 1); else st.extended = true;
          st.tables.splice(st.ti + 2, 0, { id: t.id, tier: t.tier, gold: false, redeal: true, results: [], ms: 0, done: false, ok: false });
        }
      }
      st.ti++;
      if (st.ti < st.tables.length) openTable(); else finish();
    }

    /* ------------------------------------------------ end of the session ------------------------------------------------ */
    function finish() {
      st.phase = 'end';
      cancel(st.auto); st.auto = null;
      const played = st.tables.filter(t => t.done), clean = played.filter(t => t.ok).length;
      const score = Math.max(0, st.bank - opened - st.spots);
      keepBank();
      const calls = []; played.forEach(t => t.results.forEach(r => calls.push(r)));
      const bold = calls.filter(r => r.right).sort((a, b) => b.stake - a.stake || (a.c.truth ? 1 : 0) - (b.c.truth ? 1 : 0) || b.delta - a.delta)[0] || null;
      const worst = calls.filter(r => !r.right).sort((a, b) => b.stake - a.stake || (a.c.truth ? 1 : 0) - (b.c.truth ? 1 : 0))[0] || null;
      const result = {
        score, n: played.length, ok: clean, secs: Math.round((now() - st.began) / 1000), misses: st.misses.slice(),
        lines: [potMode
          ? 'Pot <b>' + potIn + '</b> → <b>' + potNow() + '</b> pts · ' + calls.filter(r => r.right).length + ' of ' + calls.length + ' calls right'   // one table: "0 of 1 table clean" read as a fail
          : 'Bankroll <b>' + st.bank + '</b> · ' + (st.bank - opened ? minus(st.bank - opened) : '±0') + ' tonight · ' + clean + ' of ' + played.length + ' tables clean']
      };
      if (potMode) result.pot = potNow();
      if (worst) result.lines.push((worst.c.truth ? 'Doubted' : 'Fell for') + ' at stake ' + worst.stake + ': “' + worst.c.says + '”');
      else if (bold) result.lines.push('Boldest call: ' + (bold.call === 'T' ? 'True' : 'Bluff') + ' for ' + bold.stake + ' on “' + bold.c.says + '”');
      let sum = null;
      try { sum = opts.bank(result); } catch (e) { sum = null; }
      sum = sum || {};
      sfx(score > 0 ? 'win' : 'bank');
      endScreen(result, sum, played, bold, worst);
    }

    function endScreen(result, sum, played, bold, worst) {
      const name = id => esc((MP.skills[id] && MP.skills[id].name) || id);
      const rows = played.map(t => {
        const net = t.results.reduce((s, r) => s + r.delta, 0), m = missOf(t);
        let sub = '';
        if (!t.ok && m) sub = m.right ? 'Called the bluff, could not prove it.' : (m.c.truth ? 'Doubted' : 'Fell for') + ': <q class="m">' + mf(m.c.says) + '</q>';
        /* not clean, but the chips still came out ahead: a neutral mark and the count ("2 of 3 right"), never a red ✕ beside a gain */
        const good = t.results.filter(r => r.right && (!r.follow || r.follow.ok === true)).length;
        if (!t.ok && t.results.length) sub = good + ' of ' + t.results.length + ' right' + (sub ? ' · ' + sub : '');
        const kind = t.ok ? 'ok' : m && m.right ? 'half' : net > 0 ? 'won' : 'bad';
        const mark = kind === 'ok' ? icon('check-line') || '✓' : kind === 'half' ? '½' : kind === 'won' ? '~' : icon('x') || '✗';
        return '<li class="' + kind + '"><span class="bl-mark" aria-label="' + (kind === 'ok' ? 'clean' : good + ' of ' + t.results.length + ' right') + '">' + mark + '</span>' +
          '<span class="bl-tname">' + name(t.id) + (t.redeal ? ' <em>rematch</em>' : t.gold ? ' <em class="g">gold</em>' : '') + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
          '<b class="bl-net">' + minus(net) + '</b></li>';
      }).join('');
      const callWord = r => (r.call === 'T' ? 'True' : 'Bluff');
      let notes = '';
      if (bold) notes += '<div class="bl-note card ok"><span class="bl-note-k">Boldest call</span><p>' + callWord(bold) + ' for ' + bold.stake + ' on <q class="m">' + mf(bold.c.says) + '</q> <b>' + minus(bold.delta) + '</b></p></div>';
      if (worst) notes += '<div class="bl-note card bad"><span class="bl-note-k">Most expensive</span><p>' + callWord(worst) + ' for ' + worst.stake + ' on <q class="m">' + mf(worst.c.says) + '</q> <b>' + minus(worst.delta) + '</b><br><i>' + mf(worst.c.truth ? worst.c.why : worst.c.fix) + '</i></p></div>';
      const rk = sum.rank || {}, net = st.bank - opened;
      const head = result.score > 0 ? 'Cashed out' : net >= 0 ? 'Broke even' : 'The house wins tonight';
      let repLine = (potMode ? 'Run pot <b>' + potIn + ' → ' + potNow() + '</b> pts' : '<b>' + (net ? minus(net) : '±0') + '</b> tonight') + (sum.gained ? ' · +' + sum.gained + ' Rep' : '') + (st.spots ? ' · the house spotted you ' + st.spots : '');
      if (sum.isBest) repLine += ' · <span class="bl-best">new best</span>';
      else if (typeof sum.best === 'number' && sum.best > result.score) repLine += ' · best ' + sum.best;
      const happy = result.score > 0;
      scr.className = 'screen bl bl-end';
      scr.innerHTML =
        '<div class="bl-endmid">' +
          '<h2 class="ol bl-endk">' + head + '</h2>' +
          '<div class="bl-endsum card"><span class="bl-endglim' + (happy && !calm ? ' hop' : '') + '">' + glimSvg(happy ? 'happy' : net >= 0 ? 'cool' : 'think') + '</span>' +
            '<p class="bl-endroll"><span class="bl-gem" aria-hidden="true">' + icon('gem') + '</span><b>' + st.bank + '</b><span class="bl-endu">' + (potMode ? 'chips · ' + potNow() + ' pts' : 'bankroll') + '</span></p>' +
            '<p class="bl-endrep">' + repLine + '</p></div>' +
          (sum.rankUp && rk.title ? '<div class="bl-rank card"><small>New rank</small><b>' + esc(rk.title) + '</b></div>' : '') +
          '<ul class="bl-tables card">' + rows + '</ul>' + notes +
        '</div>' +
        '<div class="bl-cta">' + (potMode ? '<button class="btn go" type="button" data-a="done">' + (run ? 'Take the pot' : 'Done') + '</button>'   // "one more table" lives on the run summary
          : '<button class="btn go" type="button" data-a="done">Done</button><button class="bl-quiet" type="button" data-a="again">Again</button>') + '</div>';
      st.result = result;
      st.lock = now() + 500;
    }

    /* quitting a table that already holds a wrong call or follow-up: its outcome is known, so it is recorded (leaving cannot shed it) */
    function settleQuit() {
      const t = st.tables && T();
      if (!t || t.done || !t.results.some(r => r && (!r.right || (r.follow && r.follow.ok === false)))) return;
      t.done = true;
      try { MP.sched.record(t.id, 'claim', { ok: false, ms: t.ms, raw: t.results.map(r => r.call).join(','), q: missQ(t), game: 'bluff' }); } catch (e) {}
    }

    /* ------------------------------------------------ input ------------------------------------------------ */
    function quitTap() {
      if (st.phase === 'end') return;
      if (st.quitArm) {
        cancel(st.quitArm); st.quitArm = null; settleQuit();
        /* staking the run's pot: leaving cashes out what is on the table now, so quitting cannot shed a loss */
        if (potMode && st.bank !== opened) {
          timers.forEach(id => clearTimeout(id)); timers.clear();
          if (pad) { try { pad.destroy(); } catch (e) {} pad = null; }
          finish(); return;
        }
        opts.onDone(); return;
      }
      quitBtn.classList.add('arm'); quitBtn.textContent = 'Quit?';
      st.quitArm = later(() => { st.quitArm = null; quitBtn.classList.remove('arm'); quitBtn.innerHTML = icon('x') || '✕'; }, 2600);
    }

    function onClick(e) {
      const tg = e.target; if (!tg || !tg.closest) return;
      const b = tg.closest('button');
      if (b && b.blur) b.blur();
      const a = tg.closest('[data-a]');
      if (a) {
        const act = a.dataset.a;
        if (act === 'quit') return quitTap();
        if (act === 'next') { if (!locked()) advance(); return; }
        if (act === 'done') { if (!locked()) opts.onDone(st.result); return; }
        if (act === 'again') {
          if (locked()) return;
          const res = st.result, leave = opts.onDone;
          /* the finished run is already banked; leaving later still reports it, with the next session's chips added */
          MP.go('bluff', { mode: 'free', dry: !!opts.dry, n: opts.mode === 'free' ? opts.n : undefined, onDone: r2 => leave(r2 ? Object.assign({}, r2, { score: ((res && res.score) || 0) + (r2.score || 0) }) : res) });
          return;
        }
      }
      if (st.phase === 'beat') { if (!locked() && st.beatDone) st.beatDone(); return; }
      const s = tg.closest('[data-stake]'); if (s) return setStake(Number(s.dataset.stake));
      const c = tg.closest('[data-call]'); if (c) return call(c.dataset.call === 'T');
      if (st.phase === 'parts') { const p = tg.closest('.bl-part'); if (p) pickPart(Number(p.dataset.part)); return; }
      if (st.phase === 'line') { const l = tg.closest('.fig-line[data-part]'); if (l && ex.contains(l)) pickPart(Number(l.dataset.part)); return; }
      if (st.phase === 'rest' && tg.closest('.bl-card') && !locked()) advance();
    }

    function onKey(e) {
      if (dead || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (document.querySelector('.overlay')) return;                       // an intro card owns the keys
      const k = e.key, low = k.length === 1 ? k.toLowerCase() : k;
      if (k === 'Escape') { e.preventDefault(); quitTap(); return; }
      const go = k === 'Enter' || k === ' ';
      if (st.phase === 'call') {
        if (k >= '1' && k <= '3') { e.preventDefault(); setStake(Number(k)); }
        else if (low === 't' || k === 'ArrowLeft') { e.preventDefault(); call(true); }
        else if (low === 'b' || k === 'ArrowRight') { e.preventDefault(); call(false); }
      } else if (st.phase === 'parts' || st.phase === 'line') {
        if (k >= '1' && k <= '9') { e.preventDefault(); pickPart(Number(k) - 1); }
        else if (go && st.phase === 'line' && document.activeElement && document.activeElement.matches && document.activeElement.matches('.fig-line[data-part]')) { e.preventDefault(); pickPart(Number(document.activeElement.dataset.part)); }
      } else if (st.phase === 'rest') {
        if (go) { e.preventDefault(); if (!locked()) advance(); }
      } else if (st.phase === 'beat') {
        if (go) { e.preventDefault(); if (!locked() && st.beatDone) st.beatDone(); }
      } else if (st.phase === 'end') {
        if (k === 'Enter' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); if (!locked()) opts.onDone(st.result); }
      }
    }

    function destroy() {
      dead = true;
      document.removeEventListener('visibilitychange', onVis);
      timers.forEach(id => clearTimeout(id)); timers.clear();
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', fit);
      try { if (document.fonts) document.fonts.removeEventListener('loadingdone', fit); } catch (e) {}
      if (ex) ex.removeEventListener('animationend', onExAnim);
      if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
      if (pad) { try { pad.destroy(); } catch (e) {} pad = null; }
      if (speed && typeof speed.destroy === 'function') { try { speed.destroy(); } catch (e) {} } speed = null;
      flyers.forEach(g => g.remove()); flyers.clear();
      if (scr && scr.parentNode) scr.parentNode.removeChild(scr);
    }

    return { start, destroy };
  }

  MP.game({
    id: 'bluff', name: 'Bluff', blurb: 'Stake chips, call the house',
    mount(root, opts) { if (live) live.destroy(); live = session(root, opts || {}); live.start(); },
    unmount() { if (live) { live.destroy(); live = null; } }
  });
})();
