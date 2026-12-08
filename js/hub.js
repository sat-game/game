/* OUTPOST hub: his home screen, the Today run, the map, the share sheet, and the tutor panel behind #tutor.
   Registers as MP.game({id:'hub'}), so MP.go('hub') lands here. Everything it knows comes from MP.store / MP.sched /
   MP.report / MP.mission; it never touches localStorage.

   Views (MP.go('hub', {view}) or a tap):
     home      wordmark · rank card · week gems · Glim on his island with one line · Today with three vials · free-play tiles · Share · Map
               (all drawing comes from js/art.js; the styling is css/hub.css on the base.css tokens)
     act       the quick card between acts: "Act 2 of 3 · The boss job", the pot carried, one "Go" (and a quiet "Later")
     done      the end of the run: one combined summary (pot, Rep today, a line per act, the stamp), "one more" buttons, Share
     map       domains → skills, three segments per skill (compute / set up / judge), tap for the tip + one example
     tutor     report, link builders, save tools, skill table. Reached by #tutor or a long press on the wordmark.
   Links are read by core (MP.boot and its hashchange listener); the hub only looks at MP.mission.last when it mounts.

   Today = ONE run of three acts: asteroids (8 rocks) → rig (the boss job) → bluff (one table), in mode 'today', resuming at the
   first act MP.store.today() has not marked. Sizes come from MP.sched.plan() (fixed at the day's first call). Each act gets
   opts.run = {act, of:3, pot, day}; one pot (points) carries across the acts: the act's result.pot when it gives one, else
   pot + score (Asteroids) / pot + 10 × score (Rig bolts, Bluff chips). Between acts a quick act card; at the end one summary
   with "one more" buttons (a rock wave, a job, a table: free mode, their score is added to the pot the same way).
   An act whose game is not loaded is skipped (the day cannot be stamped without it). onDone() with no result = he quit:
   straight home, nothing marked. The weekly stamp = all three acts AND ≥ 8 real answers that day (MP.store.today().stamp).

   Two small values are kept through MP.store.setting: hubDay = '<day key>:<Rep when the day started>', which is how
   "Rep today" and a rank-up survive a reload between legs; hubRun = '<day key>:<ms>' = the day the current Today run began
   and when its last leg was launched; runPot = '<day key>:<points>' = the run pot after the last finished act, so a reload
   resumes with the right pot. A run that crosses midnight stays on the day it began (every leg is passed that day
   as opts.day) as long as its next leg is launched within 3 hours of the last one.

   Resume: core keeps a marker of the Today leg in progress (MP.store.leg()). If the tab was reloaded or killed mid-leg, the
   Today button relaunches that leg with opts.resume = {done:[skill ids already recorded]}.

   Text that can arrive through a link or an import code (raw answers, a pasted save) only ever reaches the page
   through textContent / a textarea value / MP.util.esc. */
(function () {
  'use strict';
  const MP = window.MP;
  if (!MP || !MP.game || !MP.ui || !MP.store) return;
  const U = MP.util, esc = U.esc, doc = document;
  const FORMS = ['reflex', 'brief', 'claim'];
  const ACT_NAME = { reflex: 'compute', brief: 'set up', claim: 'judge' };
  const LEGS = [
    { id: 'asteroids', k: 'a', icon: 'rock', name: 'Asteroids', short: 'Rocks', did: 'Rocks cleared', blurb: 'clear the rocks', unit: '', act: 'The rocks', more: 'Rock wave', moreN: 8, per: 1 },
    { id: 'rig', k: 'r', icon: 'bolt', name: 'Rig', short: 'Rig', did: 'Rigs built', blurb: 'build the machine', unit: ' bolts', act: 'The boss job', more: 'Job', moreN: 1, per: 10 },
    { id: 'bluff', k: 'b', icon: 'card', name: 'Bluff', short: 'Bluff', did: 'Bluffs called', blurb: 'call the bluff', unit: ' chips', act: 'The table', more: 'Table', moreN: 1, per: 10 }];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- art: everything drawn comes from js/art.js (MP.art); a copy without it still works, just without pictures ---------- */
  const ART = MP.art || { icon: () => '', glim: () => '', badge: () => '', sticker: () => '', island: () => '', cloud: () => '', sun: () => '', moon: () => '' };
  const ICON = {
    rock: ART.icon('rock'), bolt: ART.icon('rig'), card: ART.icon('bluff'), play: ART.icon('play'), check: ART.icon('check'),
    share: ART.icon('share'), map: ART.icon('map'), sound: ART.icon('sound'), mute: ART.icon('mute'), back: ART.icon('chev'),
    coin: ART.icon('coin'), sparkle: ART.icon('sparkle-c'), gem: ART.icon('gem'), gemHalf: ART.icon('gem-half'), gemEmpty: ART.icon('gem-empty'),
    stamp: ART.sticker(ART.icon('gem').replace('<svg ', '<svg x="18" y="17" width="28" height="30" ')),
    stampEmpty: '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="27" fill="#e8d7b8" stroke="#c9ae84" stroke-width="3"/><path d="M32 17 44 26 32 47 20 26Z" fill="none" stroke="#c9ae84" stroke-width="3" stroke-linejoin="round"/></svg>',
    vial: ART.icon('vial'), vialEmpty: ART.icon('vial-empty')
  };
  /* the tile colour of each leg: Asteroids sky, Rig sun, Bluff pink */
  const TONE = { rock: 'sky', bolt: 'sun', card: 'pink' };
  const SHORT_BLURB = { asteroids: 'quick shots', rig: 'build it', bluff: 'call it' };

  /* ---------- small helpers ---------- */
  const nf = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const pad2 = n => (n < 10 ? '0' : '') + n;
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const dayNum = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const shortDate = t => { const d = new Date(t); return MONTHS[d.getMonth()] + ' ' + d.getDate(); };
  const lastPlayed = () => { const st = MP.store.get(); return Math.max(st.log.length ? st.log[st.log.length - 1].t : 0, st.runs.length ? st.runs[st.runs.length - 1].t : 0); };
  const gdef = id => MP.game.get(id);
  const gname = l => { const g = gdef(l.id); return (g && g.name) || l.name; };
  const gblurb = l => { const g = gdef(l.id); return (g && g.blurb) || l.blurb; };
  const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const joinAnd = list => (list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]);

  /* ---------- module state ---------- */
  let wrap = null, view = '', offs = [], armedAt = 0, sheet = null, mapStats = {};
  let handledLast = null;                 // the MP.mission.last result that has already been announced
  let unsync = null;
  let run = { day: '', legs: {} };        // legs finished since this page loaded: gameId → {result, summary}
  /* the tutor panel's working state (it has to survive the trip into a seeded sortie and back) */
  const T = { state: null, lite: false, score: null, seed: null, days: 14, sort: 'reg', psort: 'reg', q: '', doms: {}, ids: {}, fresh: {},
    stage: 'keep', br: 'keep', until: '', base: '', chSeed: '', chBeat: '', exp: 'full', imp: null, resetArm: 0, open: {} };

  const on = (target, ev, fn, o) => { target.addEventListener(ev, fn, o); offs.push(() => target.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const id = setTimeout(fn, ms); offs.push(() => clearTimeout(id)); return id; };
  const $ = sel => (wrap ? wrap.querySelector(sel) : null);
  const $$ = sel => (wrap ? Array.prototype.slice.call(wrap.querySelectorAll(sel)) : []);

  function clear() {
    offs.splice(0).forEach(f => { try { f(); } catch (e) {} });
    closeSheet();
    if (wrap) wrap.innerHTML = '';
  }
  function show(v, data) {
    if (!wrap) return;
    clear();
    view = VIEWS[v] ? v : 'home';
    wrap.className = 'hub hub-' + view;
    armedAt = performance.now() + 280;    // the tap that left a game must not land on a button here
    on(wrap, 'click', e => {
      const b = e.target && e.target.closest ? e.target.closest('[data-a]') : null;
      if (!b || !wrap.contains(b) || performance.now() < armedAt) return;
      const fn = ACT[b.getAttribute('data-a')];
      if (fn) fn(b, e);
    });
    VIEWS[view](data || {});
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* the day the Today run belongs to: today, or the day an unfinished run began if it crossed midnight less than 3 h ago */
  const RUN_GAP = 3 * 36e5;
  function runDay() {
    const t = MP.clock.now(), key = dayKey(t), v = MP.store.setting('hubRun');
    const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2}):(\d{10,15})$/.exec(v) : null;
    if (!m || m[1] === key || m[1] > key || t - +m[2] > RUN_GAP || t - +m[2] < 0) return key;
    return MP.store.today(m[1]).done ? key : m[1];
  }
  const dayNow = () => MP.store.today(runDay());
  /* the Rep he had when today started (for "Rep today" and rank-ups), kept in a setting */
  function dayStartRep() {
    const key = runDay(), rep = MP.store.get().rep, v = MP.store.setting('hubDay');
    const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2}):(\d{1,10})$/.exec(v) : null;
    if (m && m[1] === key && +m[2] <= rep) return +m[2];
    MP.store.setting('hubDay', key + ':' + rep);
    return rep;
  }
  function noteRun(leg, result, summary, pot) {
    const key = summary && summary.today ? summary.today.key : runDay();
    if (run.day !== key) run = { day: key, legs: {}, more: 0 };
    run.legs[leg.id] = { result, summary, pot };
  }
  /* the run pot (points), kept by day in the setting runPot = '<day>:<points>' so a reload resumes with it */
  function potGet(day) {
    const v = MP.store.setting('runPot'), m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2}):(\d{1,9})$/.exec(v) : null;
    return m && m[1] === day ? +m[2] : 0;
  }
  const potSet = (day, pot) => MP.store.setting('runPot', day + ':' + Math.max(0, Math.min(999999999, Math.round(pot) || 0)));
  /* the pot after an act: the game's own result.pot when it gives one (only acts that were handed opts.run), else score converted */
  function potAfter(leg, pot0, result, trustPot) {
    const r = result || {}, sc = Number(r.score);
    if (trustPot && typeof r.pot === 'number' && isFinite(r.pot)) return Math.max(0, Math.round(r.pot));
    return Math.max(0, Math.round(pot0 + (isFinite(sc) ? sc * leg.per : 0)));
  }
  const actOf = leg => LEGS.indexOf(leg) + 1;

  /* =====================================================================================
     PARTS
     ===================================================================================== */
  function insignia(idx, cls) {
    return '<span class="hub-ins' + (idx >= 6 ? ' legend' : '') + (cls ? ' ' + cls : '') + '">' + ART.badge(idx) + '</span>';
  }

  /* one line about the last day he played, from the runs kept in the save */
  function lastRunText() {
    const st = MP.store.get(), runs = st.runs;
    if (!runs.length) return '';
    const key = dayKey(runs[runs.length - 1].t), day = runs.filter(r => dayKey(r.t) === key && r.mode !== 'challenge'), pick = id => day.filter(r => r.g === id).pop();
    const a = pick('asteroids'), r = pick('rig'), b = pick('bluff');
    const when = key === MP.store.today().key ? 'Last run' : 'Last time';
    if (a && a.n) return when + ': ' + a.ok + ' of ' + a.n + ' clean';
    if (r && r.score > 0) return when + ': ' + nf(r.score) + ' bolt' + (r.score === 1 ? '' : 's');
    if (b && b.score > 0) return when + ': +' + nf(b.score) + ' chips';
    return '';
  }
  function rankHTML() {
    const rk = MP.store.rank(), last = lastRunText();
    return '<section class="hub-rank card' + (last ? ' has-last' : '') + '" aria-label="Rank: ' + esc(rk.title) + ', ' + nf(rk.rep) + ' Rep">' + insignia(rk.idx) +
      '<div class="hub-rk-main"><b class="hub-rk-title">' + esc(rk.title) + '</b>' +
      '<div class="hub-meter"><i style="width:' + Math.round(U.clamp(rk.pct, 0, 1) * 100) + '%"></i></div>' +
      '<small>' + (rk.next ? nf(rk.at - rk.rep) + ' more Rep to <b>' + esc(rk.next) + '</b>' : 'Top rank') + '</small></div>' +
      '<div class="hub-rk-rep">' + ICON.coin + '<b>' + nf(rk.rep) + '</b><small>Rep</small></div>' + (last ? '<p class="hub-rk-last">' + esc(last) + '</p>' : '') + '</section>';
  }

  /* k = the leg whose pip should start dark and light up with a pop (the one just finished) */
  function pipsHTML(td, popK, big) {
    return '<ol class="hub-pips' + (big ? ' big' : '') + '" aria-label="' + td.n + ' of 3 acts done today">' + LEGS.map(l =>
      '<li class="hub-pip' + (td[l.k] && l.k !== popK ? ' lit' : '') + '" data-k="' + l.k + '"><span class="hub-pip-i"><span class="v-on">' + ICON.vial + '</span><span class="v-off">' + ICON.vialEmpty + '</span></span><em class="ol-s">' + esc(l.short) + '</em></li>').join('') + '</ol>';
  }
  function popPip(k, delay) {
    later(() => { const p = $('.hub-pip[data-k="' + k + '"]'); if (p) { p.classList.add('lit', 'pop'); MP.ui.sfx('bank'); } }, delay);
  }

  /* Glim's face on the home screen: happy when the day is stamped or he is back after a break, thinking mid-run, cool otherwise */
  function homeFace(td) {
    if (td.done) return td.stamp ? 'happy' : 'cool';
    const mk = MP.store.leg();
    if (td.n || (mk && mk.day === td.key && mk.done.length)) return 'think';
    return /^Welcome back/.test(stateText(td)) ? 'happy' : 'cool';
  }
  /* the state line in Glim's voice: the same facts as stateText(), said as short sentences */
  function sayText(td) {
    const t = stateText(td);
    if (t === 'Run ready · gold rocks waiting') return 'Gold rocks are due. Easy Rep.';
    if (t === 'Run ready') return 'Run’s ready when you are.';
    return t.split(' · ').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('. ') + '.';
  }
  function sunHTML(td, mt) {
    return '<div class="hub-scene' + (td.done ? ' set' : '') + '">' +
      '<span class="hub-sky-ball" aria-hidden="true">' + ART.sun() + ART.moon() + '</span>' +
      '<span class="hub-cloud c1" aria-hidden="true">' + ART.cloud() + '</span><span class="hub-cloud c2" aria-hidden="true">' + ART.cloud() + '</span>' +
      '<span class="hub-island" aria-hidden="true">' + ART.island() + '</span>' +
      '<span class="hub-glim bob" aria-hidden="true">' + ART.glim(homeFace(td)) + '</span>' +
      '<div class="hub-say card"><p class="hub-state">' + esc(sayText(td)) + '</p>' + (mt ? '<p class="hub-mission">' + esc(mt) + '</p>' : '') + '</div></div>' +
      '<button class="hub-today btn go' + (td.done ? ' cream set' : '') + '" type="button" data-a="today" aria-label="Today: ' + esc(stateText(td)) + '">' +
      (td.done ? '<span class="hub-td-i">' + ICON.check + '</span><b>Done</b>' : '<b>Today</b><span class="hub-td-i">' + ICON.play + '</span>') +
      '</button>';
  }

  /* what the Today button says. A ready run names what is waiting, never how much. */
  function stateText(td) {
    if (td.done) { const nb = bountyText(); return 'Done for today' + (nb ? ' · ' + nb : ''); }
    const mk = MP.store.leg();
    if (td.n || (mk && mk.day === td.key && mk.done.length)) { const pot = potGet(td.key); return (td.n ? 'Act ' + (td.n + 1) + ' of 3 · ' : '') + (pot ? 'pot ' + nf(pot) + ' · ' : '') + 'pick it back up'; }
    const last = lastPlayed(), away = MP.store.get().away;
    if ((last && dayNum(MP.clock.now()) - dayNum(last) >= 10) || (away && away.day === td.key)) return 'Welcome back · easy ones first';
    if (last && MP.store.week().played === 0) return 'New week · 3 stamps to make it';
    const nb = MP.sched.nextBounty();
    if (nb && nb.inDays === 0) return 'Run ready · gold rocks waiting';
    return 'Run ready';
  }
  function bountyText() {
    const nb = MP.sched.nextBounty(true);
    if (!nb) return '';
    if (nb.inDays <= 1) return 'next bounty tomorrow';
    if (nb.inDays <= 6) return 'next bounty ' + nb.dow;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nb.key);
    return 'next bounty ' + (m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) : nb.dow);
  }

  /* focus patterns → words he can read: "alg.*" → Algebra, an id → the skill's name */
  function focusNames(pats) {
    const out = [], all = MP.skillList();
    (pats || []).forEach(p => {
      const dom = /^([a-z]+)\.\*$/.exec(p);
      if (dom && MP.DOM_NAMES[dom[1]]) { out.push(MP.DOM_NAMES[dom[1]]); return; }
      const hit = all.filter(s => MP.matchId(p, s.id));
      if (hit.length === 1) out.push(hit[0].name); else if (hit.length > 1) out.push(hit[0].name + ' +' + (hit.length - 1));
    });
    return out;
  }
  function missionText() {
    const names = focusNames(MP.mission.focus());
    if (!names.length) return '';
    return 'This week: ' + joinAnd(names.slice(0, 2)) + (names.length > 2 ? ' +' + (names.length - 2) : '');
  }

  function challengeHTML(isNew) {
    const ch = MP.mission.challenge();
    if (!ch) return '';
    if (ch.score == null) {
      return '<button class="hub-chal' + (isNew ? ' new' : '') + '" type="button" data-a="challenge"><span class="hub-ch-k">Challenge from your tutor</span>' +
        '<b>' + (ch.beat ? 'Beat ' + nf(ch.beat) : 'Sortie #' + ch.seed) + '</b><span class="hub-ch-s">' + (ch.beat ? 'same rocks, your turn' : 'same rocks for both of you') + '</span>' +
        '<span class="hub-ch-go">' + ICON.play + '</span></button>';
    }
    const won = ch.beat && ch.score >= ch.beat, tie = won && ch.score === ch.beat;      // matching the tutor counts, as in the game's HUD
    return '<div class="hub-chal played' + (won ? ' won' : '') + '"><span class="hub-ch-k">' + (tie ? 'Challenge · matched' : won ? 'Challenge beaten' : 'Challenge') + '</span>' +
      '<b>' + nf(ch.score) + (ch.beat ? ' <small>vs ' + nf(ch.beat) + '</small>' : '') + '</b>' +
      '<div class="hub-ch-row"><button class="btn sm" type="button" data-a="sendback">Send it back</button>' +
      '<button class="btn sm ghost" type="button" data-a="challenge">Again</button>' +
      '<button class="hub-x" type="button" data-a="dropchal" aria-label="Put the challenge away">×</button></div></div>';
  }

  function tilesHTML() {
    return '<section class="hub-tiles" aria-label="Free play">' + LEGS.map(l => {
      const have = !!gdef(l.id), fb = MP.store.best(l.id, 'free'), b = fb == null ? MP.store.best(l.id) : fb;
      return '<button class="hub-tile btn ' + TONE[l.icon] + ' t-' + l.icon + (have ? '' : ' off') + '" type="button" data-a="play" data-id="' + l.id + '" aria-label="' + esc(gname(l)) + ': ' + esc(have ? gblurb(l) : 'not loaded') + '">' +
        '<span class="hub-ti">' + ICON[l.icon] + '</span><b class="ol-s">' + esc(gname(l)) + '</b>' +
        '<small>' + esc(have ? SHORT_BLURB[l.id] || gblurb(l) : 'not loaded') + '</small>' +
        (b == null ? '' : '<i>best ' + nf(b) + l.unit + '</i>') + '</button>';
    }).join('') + '</section>';
  }

  function weekHTML(land) {
    const wk = MP.store.week(), extra = wk.stamps - wk.goal;   // a stamp = all three acts AND wk.need real answers that day
    const note = wk.stamps >= wk.goal ? '<b>Week made</b>' + (extra > 0 ? '<small>+' + extra + ' bonus</small>' : '<small>3 of 3</small>')
      : '<b>' + wk.stamps + ' <span>of 3</span></b><small>this week</small>';
    return '<section class="hub-week card' + (wk.stamps >= wk.goal ? ' made' : '') + '" aria-label="This week: ' + wk.stamps + ' of 3 days stamped (a stamp is all three acts and ' + wk.need + ' answers)">' +
      '<ol class="hub-days">' + wk.days.map(d =>
        '<li class="hub-day' + (d.stamp ? ' stamp' : d.n ? ' part' : '') + (d.done && !d.stamp ? ' short' : '') + (d.today ? ' today' : '') + (d.future ? ' future' : '') + (land && d.today && d.stamp ? ' land' : '') + '" style="--n:' + d.n + '">' +
        '<span>' + (d.stamp ? ICON.gem : d.n ? ICON.gemHalf : ICON.gemEmpty) + '</span><em>' + d.dow.charAt(0) + '</em></li>').join('') + '</ol>' +
      '<div class="hub-wk-note">' + note + '</div></section>';
  }

  /* =====================================================================================
     HOME
     ===================================================================================== */
  function homeView(o) {
    const td = dayNow(), sound = MP.store.setting('sound') !== false, mt = missionText();
    wrap.innerHTML =
      '<header class="hub-top"><div class="hub-mark" data-mark><b class="ol">Outpost</b>' + ICON.sparkle + '</div>' +
      '<div class="hub-top-r"><span data-speed></span><button class="hub-icon btn cream round" type="button" data-a="sound" aria-pressed="' + sound + '" aria-label="Sound">' + (sound ? ICON.sound : ICON.mute) + '</button></div></header>' +
      '<section class="hub-hero">' + sunHTML(td, mt) + pipsHTML(td) + '</section>' +
      '<div class="hub-side">' + rankHTML() + challengeHTML(o.newChallenge) + tilesHTML() + weekHTML(false) +
      '<nav class="hub-foot"><button class="btn cream sm" type="button" data-a="share">' + ICON.share + '<span>Share</span></button>' +
      '<button class="btn cream sm" type="button" data-a="map">' + ICON.map + '<span>Map</span></button></nav>' +
      saveWarnHTML() + '</div>';

    mountSpeed($('[data-speed]'));
    /* long press on the wordmark → tutor panel */
    const mark = $('[data-mark]'); let press = 0;
    const cancel = () => { clearTimeout(press); press = 0; };
    on(mark, 'pointerdown', () => { cancel(); press = setTimeout(() => { press = 0; openTutor(); }, 700); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => on(mark, ev, cancel));
    on(mark, 'contextmenu', e => e.preventDefault());
    offs.push(cancel);

    /* a tab left open overnight: redraw when it comes back on a new day */
    const drawn = td.key;
    on(doc, 'visibilitychange', () => { if (!doc.hidden && view === 'home' && !sheet && runDay() !== drawn) show('home'); });
    stillAfterIdle();

    wrap.classList.toggle('has-chal', !!MP.mission.challenge());
    wrap.classList.toggle('has-last', !!$('.hub-rk-last'));
    wrap.classList.toggle('has-mission', !!$('.hub-mission'));
    wrap.classList.toggle('has-warn', !!$('.hub-warn'));
    const btn = $('.hub-today');
    try { btn.focus({ preventScroll: true }); } catch (e) {}
  }

  /* storage trouble, said plainly: no storage at all, or a disk that has stopped taking writes */
  function saveWarnHTML() {
    const s = MP.store.status();
    if (!s.persistent) return '<p class="hub-warn">This browser is not keeping progress (private tab?).</p>';
    if (!s.saved) return '<p class="hub-warn bad">Storage is full: progress since ' + esc(clockText(s.since)) + ' is not saved.</p>';
    return '';
  }
  function clockText(t) {
    const d = new Date(t), hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return dayKey(t) === dayKey(MP.clock.now()) ? hm : shortDate(t) + ', ' + hm;
  }
  /* Glim bobs only while he is looking: paused when the page is hidden and after 20 s without a touch */
  function stillAfterIdle() {
    let idle = 0;
    const set = still => { if (wrap) wrap.classList.toggle('hub-still', still); };
    const poke = () => { clearTimeout(idle); set(doc.hidden); if (!doc.hidden) idle = setTimeout(() => set(true), 20000); };
    ['pointerdown', 'keydown', 'scroll', 'visibilitychange'].forEach(ev => on(ev === 'scroll' ? window : doc, ev, poke, { capture: true, passive: true }));
    offs.push(() => clearTimeout(idle));
    poke();
  }

  function announce(last) {
    if (last.kind === 'mission') {
      const mt = missionText(), m = last.mission || {};
      MP.ui.toast(mt ? 'New from your tutor · ' + mt.replace(/^This week: /, '') : (m.fresh && m.fresh.length) || m.stage > 1 ? 'New from your tutor: fresh skills unlocked' : 'Mission updated', 3600);
    } else if (last.kind === 'challenge') {
      const c = last.challenge || {};
      MP.ui.toast(c.beat ? 'Challenge in: beat ' + nf(c.beat) : 'Challenge in from your tutor', 3200);
    } else if (last.errors && last.errors.length && !last.dev && !last.tutor) {
      MP.ui.toast('That link did not read: nothing changed', 2800);
    }
  }

  /* ---------- Today: one run, three acts ---------- */
  function mountSpeed(host) {
    if (!host || !MP.ui.speedPill) return;
    const p = MP.ui.speedPill(host, { mode: 'today' });
    offs.push(() => p.destroy());
  }
  function startToday() {
    const td = dayNow();
    if (td.done) return show('done', {});
    const open = LEGS.filter(l => !td[l.k]), can = open.filter(l => gdef(l.id))[0];
    if (!can) { MP.ui.toast(gname(open[0]) + ' is not loaded in this copy'); return; }
    if (can !== open[0]) MP.ui.toast(gname(open[0]) + ' is not loaded: on to ' + gname(can));
    if (can === LEGS[0]) return launchLeg(can);
    show('act', { next: can.id });                     // picking a run back up: the act card says where it stands and what is in the pot
  }
  function launchLeg(leg) {
    const day = runDay();
    MP.store.setting('hubRun', day + ':' + Math.round(MP.clock.now()));
    let plan = null;
    try { plan = MP.sched.plan(day); } catch (e) {}       // the same answer all day, so a resumed run keeps its sizes
    const pot = potGet(day), n = plan ? { asteroids: plan.rocks, rig: plan.briefs, bluff: plan.tables }[leg.id] : 0;
    const opts = { mode: 'today', day, run: { act: actOf(leg), of: 3, pot, day }, onDone: (result, summary) => legDone(leg, result, summary, pot) };
    if (n >= 1) opts.n = n;
    /* the tab was reloaded or killed in the middle of this act: the game is told what is already recorded */
    const mk = MP.store.leg();
    if (mk && mk.g === leg.id && mk.day === day && mk.done.length) opts.resume = { done: mk.done };
    MP.go(leg.id, opts);
  }
  function legDone(leg, result, summary, pot0) {
    if (!result) return MP.go('hub');                                   // he quit: nothing marked
    const td = summary && summary.today ? MP.store.today(summary.today.key) : dayNow();
    const pot = potAfter(leg, pot0, result, true);
    potSet(td.key, pot);
    noteRun(leg, result, summary, { from: pot0, to: pot });
    if (td.done) return MP.go('hub', { view: 'done', fresh: true, leg: leg.id });
    const next = LEGS.filter(l => !td[l.k] && gdef(l.id))[0];
    if (!td[leg.k] || !next) return MP.go('hub');
    MP.go('hub', { view: 'act', leg: leg.id, next: next.id });
  }
  /* "one more": free mode, back to the summary; what it scores goes into the pot */
  function oneMore(leg) {
    if (!gdef(leg.id)) { MP.ui.toast(gname(leg) + ' is not loaded in this copy'); return; }
    const day = runDay();
    MP.go(leg.id, { mode: 'free', n: leg.moreN, noBoss: leg.id === 'asteroids', onDone: result => {   // a rock wave is 8 rocks, no boss
      if (result) {
        const pot0 = potGet(day), pot = potAfter(leg, pot0, result, false);
        potSet(day, pot);
        if (run.day !== day) run = { day, legs: {}, more: 0 };
        run.more = (run.more || 0) + 1; run.moreGain = (run.moreGain || 0) + (pot - pot0);
      }
      MP.go('hub', { view: 'done', back: leg.id });
    } });
  }

  function actView(o) {
    const leg = LEGS.filter(l => l.id === o.leg)[0] || null, next = LEGS.filter(l => l.id === o.next)[0], td = dayNow();
    if (!next || td[next.k] || td.done) return show('home');
    const got = leg ? run.legs[leg.id] : null, gain = got && got.pot ? got.pot.to - got.pot.from : 0, pot = potGet(td.key);
    let plan = null; try { plan = MP.sched.plan(td.key); } catch (e) {}
    const sub = next.id === 'rig' ? (plan && plan.briefs > 1 ? plan.briefs + ' jobs · no clock' : 'one client · no clock') : next.id === 'bluff' ? 'one table · stakes from the pot' : (plan ? plan.rocks : 8) + ' rocks';
    wrap.innerHTML =
      '<div class="hub-act-top"><span data-speed></span></div>' +
      '<div class="hub-mid">' + pipsHTML(td, leg ? leg.k : null, true) +
      '<div class="hub-actcard card t-' + next.icon + '"><span class="hub-act-glim">' + ART.glim('think') + '</span>' +
      '<span class="hub-ti hub-act-pic ' + TONE[next.icon] + '">' + ICON[next.icon] + '</span>' +
      '<p class="hub-kicker tagc">Act ' + actOf(next) + ' of 3</p><h2>' + esc(next.act) + '</h2><p class="hub-act-sub">' + esc(sub) + '</p></div>' +
      '<div class="hub-pot">' + ICON.coin + '<small>Pot</small><b>' + nf(pot) + '</b>' + (gain > 0 ? '<em>+' + nf(gain) + '</em>' : '') + '</div></div>' +
      '<div class="hub-cta"><button class="btn go" type="button" data-a="go">Go</button>' +
      '<button class="hub-quiet" type="button" data-a="home">Later</button></div>';
    mountSpeed($('[data-speed]'));
    ACT.go = () => { const t2 = dayNow(); if (t2[next.k] || !gdef(next.id)) return startToday(); launchLeg(next); };
    if (leg) popPip(leg.k, 320);
    try { $('.btn.go').focus({ preventScroll: true }); } catch (e) {}
  }

  /* one line per leg, plus a second line from the first leg that offers one: 3–4 lines, kept in leg order */
  function dayLines() {
    const key = runDay(), out = []; let spare = true;
    LEGS.forEach(l => {
      const got = run.day === key ? run.legs[l.id] : null, lines = got && got.result && Array.isArray(got.result.lines) ? got.result.lines.filter(x => typeof x === 'string' && x) : [];
      if (lines.length) {
        out.push({ l, html: lines[0] });
        if (spare && lines[1]) { out.push({ l, html: lines[1] }); spare = false; }
        return;
      }
      const r = MP.store.runs(l.id, 1, 'today')[0];
      if (r && dayKey(r.t) === key) out.push({ l, html: esc(gname(l)) + ' · ' + nf(r.score) + esc(l.unit) + (r.n ? ' · ' + r.ok + ' of ' + r.n + ' first try' : '') });
    });
    return out;
  }

  /* something he would want to send today: a new rank, a beaten (or matched) challenge, a personal best. '' = nothing special. */
  function bragLine() {
    const key = MP.store.today().key, rk = MP.store.rank(), ch = MP.mission.challenge(), st = MP.store.get();
    if (MP.store.rank(dayStartRep()).idx < rk.idx) return { line: 'New rank: ' + rk.title + ' · ' + nf(rk.rep) + ' Rep', short: 'New rank: ' + rk.title };
    if (ch && ch.beat && ch.score != null && ch.score >= ch.beat && st.runs.some(r => r.mode === 'challenge' && dayKey(r.t) === key))
      return { line: (ch.score === ch.beat ? 'Matched your ' : 'Beat your ') + nf(ch.beat) + (ch.score === ch.beat ? '' : ' with ' + nf(ch.score)) + ' · challenge #' + ch.seed, short: ch.score === ch.beat ? 'Matched the challenge' : 'Beat the challenge', reply: true };
    for (const l of LEGS) for (const mode of ['today', 'free']) {
      const rs = MP.store.runs(l.id, 400, mode);
      if (rs.length > 1 && dayKey(rs[0].t) === key && rs[0].score > 0 && rs.slice(1).every(r => r.score < rs[0].score)) {
        const what = (l.id === 'bluff' ? '+' : '') + nf(rs[0].score) + l.unit;
        return { line: 'New best in ' + gname(l) + ': ' + what, short: 'New best in ' + gname(l) };
      }
    }
    return null;
  }

  /* the day's stamp, said plainly: all three acts AND 8 real answers */
  function stampHTML(td) {
    if (td.stamp) return '<div class="hub-stampline ok card">' + ICON.stamp + '<p><b>Stamped.</b> ' + td.q + ' answers today.</p></div>';
    const left = Math.max(0, td.need - td.q);
    return '<div class="hub-stampline card">' + ICON.stampEmpty + '<p><b>No stamp yet.</b> It needs ' + td.need + ' real answers: ' + left + ' to go. One more round counts.</p></div>';
  }
  function doneView(o) {
    const td = dayNow();
    if (!td.done) return show('home');
    const pot = potGet(td.key), moreGain = run.day === td.key ? run.moreGain || 0 : 0;
    const rep0 = dayStartRep(), rk = MP.store.rank(), gained = Math.max(0, rk.rep - rep0), up = MP.store.rank(rep0).idx < rk.idx, nb = bountyText(), brag = bragLine();
    /* the finish line belongs to him: Home is the gold button unless there is something worth sending */
    const cta = brag
      ? '<button class="btn go" type="button" data-a="sharebrag">Share<small>' + esc(brag.short) + '</small></button><button class="hub-quiet" type="button" data-a="home">Home</button>'
      : '<button class="btn go" type="button" data-a="home">Home</button><button class="hub-quiet" type="button" data-a="share">Share</button>';
    wrap.innerHTML =
      '<div class="hub-mid">' + pipsHTML(td, o.fresh ? LEGS[2].k : null, true) +
      '<h2 class="ol">Run complete</h2>' +
      '<div class="hub-sum card"><span class="hub-sum-glim' + (o.fresh && td.stamp ? ' hop' : '') + '">' + ART.glim(td.stamp ? 'happy' : 'think') + '</span>' +
      '<p class="hub-pot big">' + ICON.coin + '<small>Pot</small><b data-count="' + pot + '">' + nf(pot) + '</b>' + (moreGain > 0 ? '<em>+' + nf(moreGain) + ' extra</em>' : '') + '</p>' +
      '<p class="hub-gain"><b>+' + nf(gained) + '</b> Rep today</p></div>' +
      (up ? '<div class="hub-up card">' + insignia(rk.idx) + '<div><small>New rank</small><b>' + esc(rk.title) + '</b></div></div>' : '') +
      '<ul class="hub-lines card">' + dayLines().map(x => '<li class="t-' + x.l.icon + '"><span class="hub-ti">' + ICON[x.l.icon] + '</span><span>' + x.html + '</span></li>').join('') + '</ul>' +
      stampHTML(td) +
      '<section class="hub-more" aria-label="One more"><p class="hub-kicker ol-s">One more?</p><div class="hub-more-row">' + LEGS.map(l =>
        '<button class="hub-more-b btn sm ' + TONE[l.icon] + ' t-' + l.icon + (gdef(l.id) ? '' : ' off') + '" type="button" data-a="more" data-id="' + l.id + '"><span class="hub-ti">' + ICON[l.icon] + '</span><b>' + esc(l.more) + '</b></button>').join('') + '</div></section>' +
      weekHTML(!!o.fresh) + '</div>' +
      '<div class="hub-cta">' + (nb ? '<p class="hub-nb">' + esc(nb.charAt(0).toUpperCase() + nb.slice(1)) + '</p>' : '') + cta + '</div>';
    ACT.sharebrag = () => shareSheet({ line: brag.line, reply: !!brag.reply });
    ACT.more = b => { const l = LEGS.filter(x => x.id === b.getAttribute('data-id'))[0]; if (l) oneMore(l); };
    if (o.fresh) {
      popPip(LEGS[2].k, 320);
      later(() => MP.ui.sfx('win'), 700);
      const b = $('[data-count]');
      if (b && pot > 0 && !reduced()) {
        const t0 = performance.now(), tick = () => { const p = Math.min(1, (performance.now() - t0) / 900), e = 1 - Math.pow(1 - p, 3); b.textContent = nf(pot * e); if (p >= 1) clearInterval(iv); };
        const iv = setInterval(tick, 40); offs.push(() => clearInterval(iv)); tick();
      }
    }
    try { $('.hub-cta .btn.go').focus({ preventScroll: true }); } catch (e) {}
  }

  /* =====================================================================================
     MAP
     ===================================================================================== */
  function mapView() {
    const st = MP.sched.stats(), br = !!MP.mission.get().br;
    const hasContent = s => FORMS.some(f => s.forms[f].has);
    const shown = s => s.seen || (s.unlocked && hasContent(s));
    let h = '<header class="hub-bar"><button class="hub-back btn cream sm" type="button" data-a="home" aria-label="Back to home">' + ICON.back + '<span>Home</span></button><h2 class="ol">Map</h2></header>' +
      '<p class="hub-legend"><span class="lg r"><i></i>compute</span><span class="lg b"><i></i>set up</span><span class="lg c"><i></i>judge</span></p>';
    st.doms.forEach(d => {
      const all = st.skills.filter(s => s.dom === d.dom), list = all.filter(shown), wait = all.length - list.length;
      if (d.dom === 'br' && !br && !list.some(s => s.seen)) return;
      if (!all.length) return;
      const started = list.filter(s => s.seen).length;
      h += '<section class="hub-dom card d-' + d.dom + '"><h3>' + esc(d.name) + (started ? '<small>' + started + ' of ' + list.length + ' opened</small>' : '') + '</h3><ul>' +
        list.map(s => '<li class="hub-sk' + (s.seen ? ' seen' : ' fresh') + (s.bounty ? ' bounty' : '') + '"><button class="hub-sk-b" type="button" data-a="skill" data-id="' + esc(s.id) + '" aria-expanded="false">' +
          '<span class="hub-sk-n">' + esc(s.name) + (s.bounty ? ' <em class="pill gold">×3 bounty</em>' : '') + '</span>' +
          '<span class="hub-segs">' + FORMS.map(f => {
            const u = s.forms[f];
            return u.has || u.seen ? '<i class="hub-seg ' + f.charAt(0) + (u.seen ? ' on' : '') + '" style="--f:' + (u.box / 6).toFixed(3) + '" title="' + ACT_NAME[f] + ': ' + (u.seen ? 'level ' + u.box + ' of 6' : 'not tried yet') + '"></i>' : '<i class="hub-seg none"></i>';
          }).join('') + '</span></button><div class="hub-sk-d" hidden></div></li>').join('') + '</ul>' +
        (wait ? '<p class="hub-later">+ ' + wait + ' more later</p>' : '') + '</section>';
    });
    wrap.innerHTML = h;
    mapStats = {}; st.skills.forEach(s => { mapStats[s.id] = s; });
  }
  function skillDetail(s) {
    let h = '<p class="hub-tip">' + esc(s.tip) + '</p>';
    if (s.forms.reflex.has) {
      try {
        const got = MP.sched.item(s.id, 'reflex', { tier: 1 }), it = got && got.item;
        if (it) h += '<div class="hub-ex"><div class="ex-q m">' + (ART.mathify ? ART.mathify(it.p) : it.p) + '</div>' + (it.fig || '') + '<div class="ex-a">' + esc(MP.ans.show(it.ans)) + '</div>' + (it.why ? '<div class="ex-w">' + it.why + '</div>' : '') + '</div>';
      } catch (e) {}
    }
    const lv = FORMS.filter(f => s.forms[f].seen).map(f => ACT_NAME[f] + ' ' + s.forms[f].box + '/6');
    h += '<p class="hub-lv">' + (s.bounty ? '<b>×3 bounty waiting.</b> ' : '') + (lv.length ? esc(lv.join(' · ')) : 'Not tried yet: it will turn up in a run.') + '</p>';
    return h;
  }

  /* =====================================================================================
     SHARE
     ===================================================================================== */
  function copyText(text, box) {
    const ok = () => MP.ui.toast('Copied');
    const fallback = () => {
      let done = false; const ta = box || doc.createElement('textarea');
      if (!box) { ta.className = 'hub-offscreen'; ta.setAttribute('readonly', ''); doc.body.appendChild(ta); }
      ta.value = text; ta.classList.remove('hide');
      try { ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); } catch (e) {}
      try { done = doc.execCommand('copy'); } catch (e) {}
      if (!box) doc.body.removeChild(ta);
      if (done) ok(); else MP.ui.toast(box ? 'Selected: now copy it' : 'Could not copy');
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(ok, fallback); return; } } catch (e) {}
    fallback();
  }

  const sheetKey = e => { if (e.key === 'Escape' && sheet) closeSheet(); };
  function closeSheet() { doc.removeEventListener('keydown', sheetKey); if (sheet && sheet.parentNode) sheet.parentNode.removeChild(sheet); sheet = null; }
  function shareSheet(o) {
    closeSheet();
    const ch = MP.mission.challenge();
    let text = MP.report.share(o && o.line ? { line: o.line } : undefined);
    const lines = text.split('\n'), brag = lines[0] || '', sub = lines[1] || '', report = lines.slice(3).join('\n');
    if (ch && ch.score != null && ((o && o.reply) || /^Challenge #/.test(brag))) {
      const link = MP.mission.link({ reply: true, seed: ch.seed, score: ch.score, save: true });   // save:true = this device's report code
      if (link) text += '\n\nChallenge reply: ' + link;
    }
    sheet = MP.ui.el('div', 'overlay hub-sheet');
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Share');
    sheet.innerHTML = '<div class="panel"><p class="hub-kicker">Share</p>' +
      '<p class="hub-brag">' + esc(brag) + '</p><p class="hub-brag2">' + esc(sub) + '</p>' +
      '<div class="stack"><a class="btn go" data-wa target="_blank" rel="noopener">Open WhatsApp</a>' +
      '<button class="btn ghost" type="button" data-a="sharecopy">Copy</button></div>' +
      '<textarea class="hub-copybox hide" readonly rows="5" aria-label="Text to copy"></textarea>' +
      '<details class="hub-sees"><summary>What your tutor sees</summary><pre></pre></details>' +
      '<button class="hub-quiet" type="button" data-a="closesheet">Close</button></div>';
    sheet.querySelector('[data-wa]').href = MP.report.waLink(text);
    sheet.querySelector('pre').textContent = report + (text.indexOf('\n\nChallenge reply: ') > 0 ? '\n\n+ a reply link with your challenge score and skill levels' : '');
    sheet.shareText = text;
    wrap.appendChild(sheet);
    const me = sheet;
    me.addEventListener('click', e => { if (e.target === me) closeSheet(); });
    doc.addEventListener('keydown', sheetKey);
    try { sheet.querySelector('[data-wa]').focus({ preventScroll: true }); } catch (e) {}
  }

  /* =====================================================================================
     TUTOR PANEL
     ===================================================================================== */
  function openTutor() {
    try { history.replaceState(null, '', location.pathname + location.search + '#tutor'); } catch (e) {}
    show('tutor');
  }
  function closeTutor() {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    show('home');
  }
  const patterns = () => MP.DOMS.filter(d => T.doms[d]).map(d => d + '.*').concat(MP.skillList().filter(s => T.ids[s.id] && !T.doms[s.dom]).map(s => s.id)).slice(0, 12);
  const freshPicks = () => MP.skillList().filter(s => T.fresh[s.id]).map(s => s.id).slice(0, 24);
  function missionObj() {
    const o = { focus: patterns(), fresh: freshPicks(), until: T.until || null };
    if (T.stage !== 'keep') o.stage = +T.stage;
    if (T.br !== 'keep') o.br = T.br === 'on';
    return o;
  }
  const missionEmpty = o => !o.focus.length && !o.fresh.length && o.stage == null && o.br == null && !o.until;

  /* a pasted reply link or save code → a decoded state; never installs or stores anything */
  function readPasted(txt) {
    txt = String(txt == null ? '' : txt).trim();
    if (!txt) return { ok: false, error: 'Paste a reply link or a save code first.' };
    if (txt.length > 400000) return { ok: false, error: 'That is too long to be a save code.' };
    const num = k => { const m = new RegExp('[#&?]' + k + '=(\\d{1,10})(?![\\d])').exec(txt); return m ? +m[1] : null; };
    const tries = [], m1 = /O1\.[A-Za-z0-9_-]+\.[a-z0-9]{1,8}/.exec(txt), flat = txt.replace(/\s+/g, ''), m2 = /O1\.[A-Za-z0-9_-]+\.[a-z0-9]{1,8}/.exec(flat);
    if (m1) tries.push(m1[0]); if (m2 && (!m1 || m2[0] !== m1[0])) tries.push(m2[0]);
    if (!tries.length) return { ok: false, error: 'No Outpost save code in that text (a code starts with "O1.").' };
    let res = null, code = '';
    for (const c of tries) { res = MP.store.decode(c); if (res.ok) { code = c; break; } }
    if (!res.ok) return res;
    return { ok: true, state: res.state, lite: !!res.lite, code, score: num('score'), seed: num('seed') };
  }

  function stateSummary(st, lite) {
    const rk = MP.store.rank(st.rep), ids = Object.keys(st.sk || {}), seen = ids.length;
    let last = Math.max(st.log.length ? st.log[st.log.length - 1].t : 0, st.runs.length ? st.runs[st.runs.length - 1].t : 0);
    if (lite) ids.forEach(id => FORMS.forEach(f => { const u = st.sk[id][f]; if (u && u.last > last) last = u.last; }));
    return rk.title + ', ' + nf(st.rep) + ' Rep · ' + seen + ' skills seen · ' + (lite ? 'levels only, no answer log' : st.log.length + ' answers in the log') + ' · started ' + shortDate(st.created) + (last ? ' · last played ' + shortDate(last) : '');
  }

  function skillRows(st) {
    return MP.skillList().map((s, i) => {
      const sk = (st.sk && st.sk[s.id]) || {}, r = { s, i, n: 0, ok: 0, last: 0, min: null, u: {} };
      FORMS.forEach(f => { const u = sk[f]; if (!u) return; r.u[f] = u; r.n += u.n; r.ok += u.ok; r.last = Math.max(r.last, u.last); r.min = r.min === null ? u.box : Math.min(r.min, u.box); });
      return r;
    });
  }

  const sec = (id, title, body) => '<section class="tp-sec" id="tp-' + id + '"><h3>' + title + '</h3>' + body + '</section>';
  function tutorView(o) {
    if (!T.base) T.base = String(location.href).split('#')[0];
    const live = MP.store.get(), games = LEGS.map(l => gname(l) + (gdef(l.id) ? '' : ' (not loaded)')).join(', ');
    const opt = (v, cur, label) => '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + label + '</option>';
    const radio = (name, v, cur, label) => '<label class="tp-chk"><input type="radio" name="tp-' + name + '" data-f="' + name + '" value="' + v + '"' + (cur === v ? ' checked' : '') + '> ' + label + '</label>';
    wrap.innerHTML =
      '<header class="tp-head"><div><h2>Outpost · tutor panel</h2><p class="tp-meta">v' + esc(MP.VERSION || '') + ' · games: ' + esc(games) + ' · ' +
      (!MP.store.persistent() ? '<b class="tp-bad">this browser is NOT saving progress</b>' : !MP.store.status().saved ? '<b class="tp-bad">storage is full: nothing since ' + esc(clockText(MP.store.status().since)) + ' is saved</b>' : 'progress is saved in this browser') + '</p></div>' +
      '<button class="btn sm ghost" type="button" data-a="tutor-close">Back to the home screen</button></header>' +
      '<nav class="tp-nav">' + [['report', 'Report'], ['read', 'Read a reply'], ['focus', 'Focus'], ['mission', 'Mission link'], ['challenge', 'Challenge link'], ['save', 'Save'], ['skills', 'Skill table']]
        .map(x => '<button type="button" data-a="jump" data-to="' + x[0] + '">' + x[1] + '</button>').join('') + '</nav>' +

      sec('report', 'Report', '<p class="tp-src"></p><div class="tp-row"><label>Window <select data-f="days">' + [7, 14, 30, 90].map(d => opt(d, T.days, 'last ' + d + ' days')).join('') + '</select></label>' +
        '<button class="btn sm" type="button" data-a="copy" data-from="#tp-report-box">Copy report</button></div>' +
        '<textarea id="tp-report-box" class="tp-box prose" readonly rows="2" spellcheck="false" aria-label="Report"></textarea>') +

      sec('read', 'Read a student’s reply link or save code', '<p class="tp-help">Paste what he sent (the whole WhatsApp message is fine): a reply link, its report code, or a full export code. It is decoded and shown here; this device’s own save is not touched. Opening a reply link does the same thing by itself.</p>' +
        '<textarea id="tp-paste" class="tp-box" rows="3" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="…#reply=1&seed=418&score=1910&save=O1.…   or   O1.…"></textarea>' +
        '<div class="tp-row"><button class="btn sm" type="button" data-a="read">Read it</button><button class="btn sm ghost" type="button" data-a="unread">Back to this device</button></div><p class="tp-msg" id="tp-read-msg"></p>') +

      sec('focus', 'Focus <small>(used by both links below)</small>', '<div class="tp-row tp-doms">' + MP.DOMS.map(d => '<label class="tp-chk"><input type="checkbox" data-dom="' + d + '"' + (T.doms[d] ? ' checked' : '') + '> ' + esc(MP.DOM_NAMES[d]) + ' <code>' + d + '.*</code></label>').join('') + '</div>' +
        '<input type="search" class="tp-in" data-f="q" placeholder="Search the ' + MP.skillList().length + ' skills: slope, percent, f(x)…" value="' + esc(T.q) + '" autocomplete="off" spellcheck="false" aria-label="Search skills">' +
        '<div class="tp-row"><label>Order <select data-f="psort">' + opt('reg', T.psort, 'curriculum order') + opt('prio', T.psort, 'priority first') + '</select></label><span class="tp-help">applies to this list and to “Fresh skills to unlock”</span></div>' +
        '<div class="tp-list" id="tp-picks"></div><p class="tp-msg" id="tp-focus-msg"></p>') +

      sec('mission', 'Mission link', '<div class="tp-grid"><div><b>Stage</b>' + radio('stage', 'keep', T.stage, 'leave as it is') + radio('stage', '1', T.stage, '1 · Year-10 core') + radio('stage', '2', T.stage, '2 · Year 11') + '</div>' +
        '<div><b>Brazil extras</b>' + radio('br', 'keep', T.br, 'leave as it is') + radio('br', 'on', T.br, 'on') + radio('br', 'off', T.br, 'off') + '</div>' +
        '<div><b>Until</b><input type="date" class="tp-in" data-f="until" value="' + esc(T.until) + '" aria-label="Mission end date"><div class="tp-row"><button class="btn sm ghost" type="button" data-a="until7">+7 days</button><button class="btn sm ghost" type="button" data-a="until0">no end</button></div></div></div>' +
        '<details class="tp-det"' + (T.open.fresh ? ' open' : '') + ' data-det="fresh"><summary>Fresh skills to unlock <span id="tp-fresh-n"></span></summary><p class="tp-help">Stage 2 opens the Year-11 skills he has met at school. Skills marked <i>fresh</i> (not taught yet) open only when ticked here; each gets an intro card before its first scored item. Unlocks only ever add up.</p><div class="tp-list tall" id="tp-fresh"></div></details>' +
        '<label class="tp-lbl">Link base <input type="url" class="tp-in" data-f="base" value="' + esc(T.base) + '" spellcheck="false" autocomplete="off"></label>' +
        (location.protocol === 'file:' ? '<p class="tp-help">This copy is open from a file. Put the hosted address (your GitHub Pages URL) in “Link base” before sending links.</p>' : '') +
        '<textarea id="tp-mlink" class="tp-box" readonly rows="3" spellcheck="false" aria-label="Mission link"></textarea><p class="tp-msg" id="tp-mission-msg"></p>' +
        '<div class="tp-row"><button class="btn sm" type="button" data-a="copy" data-from="#tp-mlink" id="tp-mcopy">Copy link</button><button class="btn sm ghost" type="button" data-a="apply">Apply on this device</button></div>' +
        '<p class="tp-help">A mission link replaces his focus and end date, changes stage / Brazil only when set, and adds to his unlocked skills. Now on this device: <span id="tp-mnow"></span></p>' +
        '<p class="tp-help"><b>Stage 2 unlocks new content; do it when the report says the drill is running dry.</b> “prio” (1–3) marks the skills the scheduler brings in first: his diagnosed gaps.</p>') +

      sec('challenge', 'Challenge link', '<p class="tp-help">Play a seeded sortie (same rocks for both of you, fixed 20 s fall), then send him the link with your score to beat. Focus comes from the picks above. Your sortie is a dry run: nothing from it is saved on this device, so it is safe to play on his.</p>' +
        '<div class="tp-row"><button class="btn sm" type="button" data-a="sortie"' + (gdef('asteroids') ? '' : ' disabled') + '>Play a seeded sortie</button>' +
        '<label>Seed <input class="tp-in num" data-f="chSeed" inputmode="numeric" value="' + esc(T.chSeed) + '" autocomplete="off"></label>' +
        '<label>Score to beat <input class="tp-in num" data-f="chBeat" inputmode="numeric" value="' + esc(T.chBeat) + '" autocomplete="off"></label></div>' +
        '<textarea id="tp-clink" class="tp-box" readonly rows="2" spellcheck="false" aria-label="Challenge link"></textarea>' +
        '<div class="tp-row"><button class="btn sm" type="button" data-a="copy" data-from="#tp-clink" id="tp-ccopy">Copy link</button></div><p class="tp-msg" id="tp-ch-msg"></p>') +

      sec('save', 'Save on this device', '<p class="tp-help">' + esc(stateSummary(live)) + '. Progress lives in this browser only; the code below is the backup and the way to move it.</p>' +
        '<div class="tp-row"><label>Export <select data-f="exp">' + opt('full', T.exp, 'full save (the backup; can be imported)') + opt('lite', T.exp, 'report code (levels only; read-only)') + '</select></label>' +
        '<button class="btn sm" type="button" data-a="copy" data-from="#tp-export">Copy code</button><span class="tp-msg" id="tp-exp-n"></span></div>' +
        '<textarea id="tp-export" class="tp-box" readonly rows="3" spellcheck="false" aria-label="Export code"></textarea>' +
        '<label class="tp-lbl">Import a full save code (replaces this device’s save)<textarea id="tp-import" class="tp-box" rows="3" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="O1.…"></textarea></label>' +
        '<div class="tp-row" id="tp-imp-row"></div><p class="tp-msg" id="tp-imp-msg"></p>' +
        '<div class="tp-row" id="tp-reset-row"></div>') +

      sec('skills', 'Skill table', '<p class="tp-src"></p><div class="tp-row"><label>Sort <select data-f="sort">' + opt('reg', T.sort, 'curriculum order') + opt('prio', T.sort, 'priority first') + opt('weak', T.sort, 'weakest first') + opt('last', T.sort, 'last seen') + opt('n', T.sort, 'most attempts') + '</select></label>' +
        '<span class="tp-help">Pr = priority 1–3 (introduced first) · R / B / C = box 0–6 in Asteroids / Rig / Bluff · “·” = has content, not tried · tap a row for detail</span></div>' +
        '<div class="tp-scroll"><table class="tp-table"><thead><tr><th>Skill</th><th>St</th><th title="priority: higher is introduced first">Pr</th><th title="reflex: Asteroids">R</th><th title="brief: Rig">B</th><th title="claim: Bluff">C</th><th>Seen</th><th>Right</th><th>Last</th></tr></thead><tbody id="tp-tbody"></tbody></table></div>');

    on(wrap, 'input', tutorInput);
    on(wrap, 'change', tutorInput);
    on(wrap, 'toggle', e => { const d = e.target; if (d && d.getAttribute && d.getAttribute('data-det')) T.open[d.getAttribute('data-det')] = d.open; }, true);
    drawSource(); drawPicks(); drawFresh(); drawMission(); drawChallenge(); drawSave(); drawTable();
    if (o.msg) { const m = $('#tp-read-msg'); if (m) m.textContent = o.msg; }
    if (o.jump) later(() => { const s = $('#tp-' + o.jump); if (s) s.scrollIntoView(); }, 30);
  }

  const curState = () => T.state || MP.store.get();
  function drawSource() {
    const st = curState(), foreign = !!T.state;
    let src = foreign ? 'Showing ' + (T.lite ? 'his report code' : 'a pasted save') + ' (read-only): ' + stateSummary(st, T.lite) + '.' : 'Showing this device.';
    if (foreign && T.score != null) src = 'Challenge' + (T.seed ? ' #' + T.seed : '') + ': he scored ' + nf(T.score) + '. ' + src;
    if (foreign && T.lite) src += ' A report code holds his skill levels, lapses, last first tries, last wrong answers and this week’s legs, so the report below is the level summary and the table’s “Seen” counts only his last 8 first tries. The answer-by-answer report is the text of his message (Share → Copy), or comes from a full save code.';
    $$('.tp-src').forEach(p => { p.textContent = src; p.classList.toggle('foreign', foreign); });
    const box = $('#tp-report-box');
    if (box) { box.value = MP.report.text({ state: st, days: T.days }); box.style.height = 'auto'; box.style.height = (box.scrollHeight + 4) + 'px'; }
  }
  /* the builders' order: curriculum, or highest prio first (the scheduler's own order for new skills) */
  function byPrio(list) {
    if (T.psort !== 'prio') return list;
    const at = {}; MP.skillList().forEach((s, i) => { at[s.id] = i; });
    return list.slice().sort((a, b) => (b.prio || 0) - (a.prio || 0) || at[a.id] - at[b.id]);
  }
  function drawFresh() {
    const box = $('#tp-fresh'); if (!box) return;
    box.innerHTML = byPrio(MP.skillList().filter(s => s.fresh || s.stage >= 2)).map(s => '<label class="tp-pick"><input type="checkbox" data-fresh="' + s.id + '"' + (T.fresh[s.id] ? ' checked' : '') + '> <span>' + esc(s.name) + ' <code>' + s.id + '</code></span><small>' + (s.prio ? 'prio ' + s.prio + ' · ' : '') + 'S' + s.stage + (s.fresh ? ' · fresh' : '') + (MP.sched.unlocked(s.id) ? ' · open here' : '') + '</small></label>').join('');
  }
  function drawPicks() {
    const box = $('#tp-picks'); if (!box) return;
    const q = T.q.trim().toLowerCase(), pats = patterns();
    const list = byPrio(MP.skillList().filter(s => !q || (s.name + ' ' + s.id + ' ' + s.tip).toLowerCase().indexOf(q) >= 0));
    box.innerHTML = list.map(s => '<label class="tp-pick' + (T.doms[s.dom] ? ' covered' : '') + '"><input type="checkbox" data-pick="' + s.id + '"' + (T.ids[s.id] || T.doms[s.dom] ? ' checked' : '') + (T.doms[s.dom] ? ' disabled' : '') + '> <span>' + esc(s.name) + ' <code>' + s.id + '</code></span><small>' + (s.prio ? 'prio ' + s.prio + ' · ' : '') + 'S' + s.stage + (s.fresh ? ' · fresh' : '') + '</small></label>').join('') || '<p class="tp-help">No skill matches that.</p>';
    const over = MP.DOMS.filter(d => T.doms[d]).length + MP.skillList().filter(s => T.ids[s.id] && !T.doms[s.dom]).length;
    const m = $('#tp-focus-msg');
    if (m) m.textContent = (pats.length ? 'Focus: ' + pats.join(', ') + ' → he reads “' + (joinAnd(focusNames(pats).slice(0, 2)) + (pats.length > 2 ? ' +' + (pats.length - 2) : '')) + '”' : 'No focus picked: runs draw from everything he has unlocked.') + (over > 12 ? ' Only the first 12 fit in a link.' : '');
  }
  function drawMission() {
    const o = missionObj(), empty = missionEmpty(o), box = $('#tp-mlink'), link = empty ? '' : MP.mission.link(o, T.base);
    if (box) box.value = link || '';
    const c = $('#tp-mcopy'); if (c) c.disabled = !link;
    const n = $('#tp-fresh-n'); if (n) n.textContent = freshPicks().length ? '(' + freshPicks().length + ' ticked)' : '';
    const msg = $('#tp-mission-msg');
    if (msg) msg.textContent = empty ? 'Pick a focus, a stage, an end date or a skill to unlock and the link appears here.' : (!o.focus.length ? 'No focus in this link: opening it clears his current focus. ' : '') + (o.until && o.until < MP.store.today().key ? 'That end date is already past.' : '');
    const m = MP.mission.get(), now = $('#tp-mnow');
    if (now) now.textContent = 'focus ' + (m.focus.length ? m.focus.join(', ') : 'none') + ' · stage ' + m.stage + ' · Brazil ' + (m.br ? 'on' : 'off') + ' · ' + (m.until ? 'until ' + m.until : 'no end date') + ' · ' + (m.fresh.length ? m.fresh.length + ' unlocked by link' : 'nothing unlocked by link') + '.';
  }
  function drawChallenge() {
    const seed = /^\d{1,10}$/.test(T.chSeed) ? +T.chSeed : 0, beat = /^\d{1,7}$/.test(T.chBeat) ? +T.chBeat : 0, box = $('#tp-clink');
    const link = seed >= 1 && seed <= 4294967295 ? MP.mission.link({ seed, beat, focus: patterns() }, T.base) : '';
    if (box) box.value = link || '';
    const c = $('#tp-ccopy'); if (c) c.disabled = !link;
    const m = $('#tp-ch-msg');
    /* core says what a seeded sortie will really draw from (stage-1 compute skills only) */
    const pats = patterns(), cf = MP.sched.challengeFocus(pats), n = cf.skills + ' compute skill' + (cf.skills === 1 ? '' : 's');
    const fnote = !pats.length ? 'No focus: it draws from all ' + n + ' of stage 1.'
      : cf.fellBack ? 'None of the picks matches a stage-1 compute skill, so the focus is dropped and it draws from all ' + n + '.'
      : 'Focus: ' + cf.focusUsed.join(', ') + ' (' + n + ').' + (cf.focusIgnored.length ? ' Ignored, no stage-1 compute skill there: ' + cf.focusIgnored.join(', ') + '.' : '');
    if (m) m.textContent = link ? (beat ? 'He will see “Beat ' + nf(beat) + '”.' : 'No score to beat yet: play the sortie, or type your score.') + ' ' + fnote
      : gdef('asteroids') ? 'Play a sortie, or type a seed and your score.' : 'Asteroids is not loaded in this copy: type a seed and a score to build a link anyway.';
  }
  function drawSave() {
    const box = $('#tp-export');
    if (box) { box.value = MP.store.export(T.exp === 'lite' ? { lite: true } : undefined); const n = $('#tp-exp-n'); if (n) n.textContent = nf(box.value.length) + ' characters' + (T.exp === 'lite' ? ' · what a reply link carries: it can be read in “Read a reply”, it cannot be imported' : ''); }
    const row = $('#tp-imp-row'), msg = $('#tp-imp-msg');
    if (row) row.innerHTML = '<button class="btn sm" type="button" data-a="impcheck">Check the code</button>' +
      (T.imp && T.imp.lite ? '<button class="btn sm" type="button" data-a="impread">Read it instead</button><button class="btn sm ghost" type="button" data-a="impcancel">Cancel</button>'
        : T.imp ? '<button class="btn sm danger" type="button" data-a="impdo">Replace this device’s save with it</button><button class="btn sm ghost" type="button" data-a="impcancel">Cancel</button>' : '');
    if (msg && T.imp) {
      msg.classList.toggle('tp-bad', !!T.imp.lite);
      msg.textContent = T.imp.lite ? 'That is a report code (the kind a reply link carries): ' + stateSummary(T.imp.state, true) + '. It can be read, but it cannot be imported: a save needs the full export code (Save → Export → full save, on his device).'
        : 'That code holds: ' + stateSummary(T.imp.state) + '. This device now holds: ' + stateSummary(MP.store.get()) + '.';
    }
    const rr = $('#tp-reset-row');
    if (rr) rr.innerHTML = T.resetArm === 0 ? '<button class="btn sm ghost" type="button" data-a="reset">Reset this device…</button>'
      : '<span class="tp-bad">' + (T.resetArm === 1 ? 'Wipe all progress on this device?' : 'Last check: this cannot be undone. Copy the export code first if in doubt.') + '</span>' +
        '<button class="btn sm danger" type="button" data-a="reset">' + (T.resetArm === 1 ? 'Yes, wipe it' : 'Wipe everything now') + '</button><button class="btn sm ghost" type="button" data-a="resetcancel">Cancel</button>';
  }
  function drawTable() {
    const body = $('#tp-tbody'); if (!body) return;
    const rows = skillRows(curState()), unseenLast = (a, b) => (a.min === null) - (b.min === null);
    if (T.sort === 'prio') rows.sort((a, b) => (b.s.prio || 0) - (a.s.prio || 0) || a.i - b.i);
    else if (T.sort === 'weak') rows.sort((a, b) => unseenLast(a, b) || a.min - b.min || a.ok / a.n - b.ok / b.n || a.last - b.last || a.i - b.i);
    else if (T.sort === 'last') rows.sort((a, b) => unseenLast(a, b) || b.last - a.last || a.i - b.i);
    else if (T.sort === 'n') rows.sort((a, b) => b.n - a.n || a.i - b.i);
    const cell = (r, f) => { const u = r.u[f]; return '<td class="bx' + (u ? ' b' + u.box : '') + '">' + (u ? u.box : r.s.forms[f].length ? '·' : '') + '</td>'; };
    body.innerHTML = rows.map(r => '<tr data-a="row" data-id="' + r.s.id + '" class="' + (r.n ? '' : 'unseen') + '"><td><b>' + esc(r.s.name) + '</b> <code>' + r.s.id + '</code></td><td>' + r.s.stage + (r.s.fresh ? 'f' : '') + '</td><td>' + (r.s.prio || '') + '</td>' +
      cell(r, 'reflex') + cell(r, 'brief') + cell(r, 'claim') + '<td>' + (r.n || '') + '</td><td>' + (r.n ? Math.round(100 * r.ok / r.n) + '%' : '') + '</td><td>' + (r.last ? shortDate(r.last) : '') + '</td></tr>').join('');
  }
  function rowDetail(id) {
    const s = MP.skills[id], sk = (curState().sk || {})[id] || {}, t = MP.clock.now();
    const parts = FORMS.filter(f => sk[f]).map(f => {
      const u = sk[f], med = u.ms && u.ms.length ? U.median(u.ms) : 0;
      return ACT_NAME[f] + ' (' + f + '): box ' + u.box + ' · ' + u.ok + ' of ' + u.n + ' right · lapses ' + u.lapses + (med ? ' · median ' + (med / 1000).toFixed(1) + ' s' : '') +
        (u.box >= 1 && u.due ? ' · ' + (u.due <= t ? 'due now' : 'due ' + shortDate(u.due)) : '') + (u.errs && u.errs.length && f !== 'claim' ? (f === 'reflex' ? ' · typed: ' + u.errs.map(x => String(x).replace(/-/g, '−')).join(' , ') : ' · wrote: ' + u.errs.join(' , ')) : '');
    });
    return (s ? s.kind + (s.prio ? ' · prio ' + s.prio : '') + ' · exams ' + s.exams + ' · tip: ' + s.tip + '\n' : '') + (parts.length ? parts.join('\n') : 'Not tried yet.');
  }

  function tutorInput(e) {
    const t = e.target; if (!t || !t.getAttribute) return;
    const f = t.getAttribute('data-f');
    if (t.hasAttribute('data-dom')) { T.doms[t.getAttribute('data-dom')] = t.checked; drawPicks(); drawMission(); drawChallenge(); return; }
    if (t.hasAttribute('data-pick')) { T.ids[t.getAttribute('data-pick')] = t.checked; const keep = t.getAttribute('data-pick'); drawPicks(); drawMission(); drawChallenge(); const again = $('[data-pick="' + keep + '"]'); if (again) { try { again.focus({ preventScroll: true }); } catch (x) {} } return; }
    if (t.hasAttribute('data-fresh')) { T.fresh[t.getAttribute('data-fresh')] = t.checked; drawMission(); return; }
    if (!f) return;
    if (f === 'days') { T.days = +t.value || 14; drawSource(); }
    else if (f === 'q') { T.q = String(t.value).slice(0, 60); drawPicks(); }
    else if (f === 'stage' || f === 'br') { if (t.checked) T[f] = t.value; drawMission(); }
    else if (f === 'until') { T.until = /^\d{4}-\d{2}-\d{2}$/.test(t.value) ? t.value : ''; drawMission(); }
    else if (f === 'base') { T.base = String(t.value).trim().slice(0, 300).split('#')[0]; drawMission(); drawChallenge(); }
    else if (f === 'chSeed' || f === 'chBeat') { T[f] = String(t.value).replace(/\D/g, '').slice(0, 10); drawChallenge(); }
    else if (f === 'exp') { T.exp = t.value === 'lite' ? 'lite' : 'full'; drawSave(); }
    else if (f === 'sort') { T.sort = t.value; drawTable(); }
    else if (f === 'psort') { T.psort = t.value === 'prio' ? 'prio' : 'reg'; drawPicks(); drawFresh(); }
  }

  /* =====================================================================================
     ACTIONS
     ===================================================================================== */
  const ACT = {
    today: startToday,
    home: () => show('home'),
    map: () => show('map'),
    share: () => shareSheet(),
    sendback: () => shareSheet({ reply: true }),
    closesheet: closeSheet,
    sharecopy: () => { if (sheet) copyText(sheet.shareText, sheet.querySelector('.hub-copybox')); },
    sound: b => { const v = MP.store.setting('sound') === false; MP.store.setting('sound', v); b.setAttribute('aria-pressed', String(v)); b.innerHTML = v ? ICON.sound : ICON.mute; if (v) MP.ui.sfx('tick'); },
    play: b => { const id = b.getAttribute('data-id'), l = LEGS.filter(x => x.id === id)[0]; if (!l) return; if (!gdef(id)) { MP.ui.toast(l.name + ' is not loaded in this copy'); return; } MP.go(id, { mode: 'free' }); },
    challenge: () => {
      const ch = MP.mission.challenge(); if (!ch) return show('home');
      if (!gdef('asteroids')) { MP.ui.toast('Asteroids is not loaded in this copy'); return; }
      MP.go('asteroids', { mode: 'challenge', dry: ch.score != null, challenge: { seed: ch.seed, beat: ch.beat, focus: ch.focus } });   // a replay knows its rocks: it scores nothing (no Rep, no boxes)
    },
    dropchal: () => { MP.mission.clearChallenge(); show('home'); },
    skill: b => {
      const li = b.parentNode, d = li.querySelector('.hub-sk-d'), open = b.getAttribute('aria-expanded') === 'true', s = mapStats[b.getAttribute('data-id')];
      if (!s) return;
      if (!open && !d.innerHTML) d.innerHTML = skillDetail(s);
      d.hidden = open; b.setAttribute('aria-expanded', String(!open)); li.classList.toggle('open', !open);
    },

    'tutor-close': closeTutor,
    jump: b => { const s = $('#tp-' + b.getAttribute('data-to')); if (s) s.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); },
    copy: b => { const src = $(b.getAttribute('data-from')); if (src && src.value) copyText(src.value, src); },
    read: () => {
      const r = readPasted(($('#tp-paste') || {}).value), msg = $('#tp-read-msg');
      if (!r.ok) { if (msg) { msg.textContent = r.error; msg.classList.add('tp-bad'); } return; }
      T.state = r.state; T.lite = r.lite; T.score = r.score; T.seed = r.seed;
      if (msg) { msg.classList.remove('tp-bad'); msg.textContent = 'Read. The report and the skill table now show ' + (r.lite ? 'his report code.' : 'his save.'); }
      drawSource(); drawTable();
    },
    unread: () => { T.state = null; T.lite = false; T.score = null; T.seed = null; const msg = $('#tp-read-msg'); if (msg) { msg.classList.remove('tp-bad'); msg.textContent = ''; } drawSource(); drawTable(); },
    until7: () => { T.until = dayKey(MP.clock.now() + 7 * 864e5); const i = $('[data-f="until"]'); if (i) i.value = T.until; drawMission(); },
    until0: () => { T.until = ''; const i = $('[data-f="until"]'); if (i) i.value = ''; drawMission(); },
    apply: () => {
      const o = missionObj();
      if (missionEmpty(o)) { MP.ui.toast('Nothing picked yet'); return; }
      MP.mission.set(o);                                   // same meaning as the link: stage / Brazil stay as they are unless set
      MP.ui.toast('Mission applied on this device'); drawMission();
    },
    sortie: () => {
      if (!gdef('asteroids')) return;
      const seed = 1 + Math.floor(Math.random() * 999999), focus = patterns();
      MP.go('asteroids', { mode: 'challenge', dry: true, challenge: { seed, beat: 0, focus }, onDone: result => {   // dry: nothing reaches this device's save
        if (result) { T.chSeed = String(seed); T.chBeat = String(Math.max(0, Math.round(+result.score || 0))); }
        MP.go('hub', { view: 'tutor', jump: 'challenge' });
      } });
    },
    impcheck: () => {
      const r = readPasted(($('#tp-import') || {}).value), msg = $('#tp-imp-msg');
      T.imp = r.ok ? { state: r.state, code: r.code, lite: r.lite, score: r.score, seed: r.seed } : null;
      if (msg) { msg.classList.toggle('tp-bad', !r.ok); msg.textContent = r.ok ? '' : r.error; }
      drawSave();
    },
    impdo: () => {
      if (!T.imp || T.imp.lite) return;
      const msg = $('#tp-imp-msg'), r = MP.store.import(T.imp.code);
      T.imp = null;
      if (!r.ok) { if (msg) { msg.classList.add('tp-bad'); msg.textContent = r.error; } drawSave(); return; }
      MP.ui.toast('Save replaced'); run = { day: '', legs: {} };
      show('tutor', { jump: 'save' });
    },
    impcancel: () => { T.imp = null; const msg = $('#tp-imp-msg'); if (msg) { msg.textContent = ''; msg.classList.remove('tp-bad'); } drawSave(); },
    impread: () => {
      if (!T.imp) return;
      T.state = T.imp.state; T.lite = !!T.imp.lite; T.score = T.imp.score; T.seed = T.imp.seed; T.imp = null;
      const msg = $('#tp-imp-msg'); if (msg) { msg.textContent = ''; msg.classList.remove('tp-bad'); }
      drawSave(); drawSource(); drawTable();
      const top = $('#tp-report'); if (top) top.scrollIntoView();
    },
    reset: () => {
      if (T.resetArm < 2) { T.resetArm++; drawSave(); return; }
      T.resetArm = 0; MP.store.reset(); run = { day: '', legs: {} };
      MP.ui.toast('This device was reset'); show('tutor', { jump: 'save' });
    },
    resetcancel: () => { T.resetArm = 0; drawSave(); },
    row: tr => {
      const nx = tr.nextElementSibling;
      if (nx && nx.classList.contains('tp-detail')) { nx.parentNode.removeChild(nx); return; }
      const d = doc.createElement('tr'), td = doc.createElement('td');
      d.className = 'tp-detail'; td.colSpan = 9; td.textContent = rowDetail(tr.getAttribute('data-id'));
      d.appendChild(td); tr.parentNode.insertBefore(d, tr.nextSibling);
    }
  };

  const VIEWS = { home: homeView, act: actView, between: o => actView(o), done: doneView, map: mapView, tutor: tutorView };

  /* =====================================================================================
     REGISTER
     ===================================================================================== */
  MP.game({ id: 'hub', name: 'Outpost', blurb: 'home',
    mount(rootEl, opts) {
      opts = opts || {};
      wrap = MP.ui.el('div', 'hub');
      rootEl.appendChild(wrap);
      dayStartRep();
      let v = typeof opts.view === 'string' ? opts.view : 'home', say = null;
      const data = Object.assign({}, opts), last = MP.mission.last;
      if (last && last !== handledLast) {                     // a link was just opened: act on it once
        handledLast = last;
        if (last.kind === 'reply') {
          const r = last.reply || {};
          T.state = r.state || null; T.score = r.score == null ? null : r.score; T.seed = r.seed == null ? null : r.seed;
          T.lite = !!(r.state && !r.state.log.length && !r.state.runs.length);     // a reply link carries a report code
          v = 'tutor'; data.jump = 'report';
          if (!r.state) data.msg = 'That reply link carried no readable save' + (r.score != null ? ' (it says he scored ' + nf(r.score) + ').' : '.');
        } else if (last.tutor) v = 'tutor';
        else { say = last; if (last.kind === 'challenge') data.newChallenge = true; }
      } else if (!opts.view && /^#tutor\b/.test(String(location.hash))) v = 'tutor';
      show(v, data);
      if (say) announce(say);
      /* another tab wrote the save (core already pulled it in): redraw home so the pips and Rep are current */
      const sync = () => { if (wrap && view === 'home' && !sheet) show('home'); };
      window.addEventListener('outpost-sync', sync);
      unsync = () => window.removeEventListener('outpost-sync', sync);
    },
    unmount() { clear(); if (unsync) unsync(); unsync = null; wrap = null; view = ''; } });

})();
