/* OUTPOST Rig: the setup game. He reads a client's brief, names the unknown, builds the equation (or model) from
   tiles, and Run checks his rig against three sets of numbers behind the scenes. He never computes; he sees one verdict,
   "✓ Right" or "✗ Not yet", and on a miss one plain hint built from what HIS rig outputs.
   Needs kit.js, answers.js, expr.js, figs.js, content-briefs.js, core.js.

   Flow per brief   read → (Guess: one number, typed; "Your guess 20 doesn't work: try building it.") →
                    let x = … → (helper lines) → build → Run → ✓ Right → "What does the client want?" TYPED on the keypad → bolts.
                    ✗ Not yet: the card under the equation says why in one sentence; he fixes the rail and Runs again.
                    At box ≥ 3 the typed ask is the hand-crank (model briefs keep the crank step: they have no `asks`).
                    When the ask IS the unknown (asks.opts[ok].expr is x, or y), the ask screen shows his rig with the
                    brief's numbers, unsolved: he solves it and types the value. Otherwise it shows what his rig solved
                    (x = …) and he works the asked quantity out from it.
   Helper lines     a brief with in-between amounts carries steps [{label, expr}]. "+ helper line" opens a row: the label,
                    then a small rail he builds with the same tray. ✓ checks it by value (MP.expr.sameAmount: 3x + 9,
                    9 + 3x and 3·x + 9 all pass). A right row becomes a chip; a tap drops it into the equation as one
                    bracketed unit. Optional: he can build the final equation straight away. If he names x as another
                    quantity, the rows hide (their amounts are written from the brief's x, so they could not be judged).
   One card         "Not ready to run", "✗ Not yet" and the Stuck? ladder all show in ONE card right under the equation
                    line, 16 px and up, scrolled into view. On a phone the Stuck? ladder opens as a sheet instead.
   Scoring          3 bolts = first Run passes and the first typed ask is right · 2 = one fix · 1 = more
                    (a fix = a failed Run or a wrong typed ask; two wrong asks and the rig says it). +1 for a right
                    guess when the first Run passed, +1 for a returning client (a due unit). A guess alone pays nothing.
   Speed            Rig has no clock and no animation to pace, so it shows no speed pill.
   Today run        opts.run = {act, of, pot, day}: the boss job; result.pot = run.pot + bolts × 10.
   Stuck?           "say what each number is" + the skill's tip are free (logged took_tip) · the first step makes the brief ok:false (took_hint) and
                    caps it at 2 bolts · the whole setup (took_setup) pays exactly 1 bolt.
   Scheduler        one record() per brief the moment its outcome is known (first Run failed, or first typed ask);
                    later failed Runs, later wrong typed asks, help taken and hand-crank tries are note()s. call = the guess
                    was right for the brief's numbers (true / false; absent when he did not guess).
   No timer, no fail state, no skip. Parse errors are explained inline and never count as a Run. */
(function (root) {
  'use strict';
  const MP = root.MP;
  if (!MP || !MP.game || typeof document === 'undefined') return;
  const U = MP.util, F = MP.fmt, X = MP.expr, esc = U.esc, doc = document;
  const el = (t, c, h) => MP.ui.el(t, c, h), sfx = n => MP.ui.sfx(n);
  const now = () => (root.performance && root.performance.now ? root.performance.now() : Date.now());
  const media = q => { try { return root.matchMedia(q).matches; } catch (e) { return false; } };
  const calm = () => media('(prefers-reduced-motion: reduce)');
  const wide = () => media('(min-width: 900px) and (min-height: 521px)');
  const land = () => media('(orientation: landscape) and (max-height: 520px)');   // a phone on its side: two columns
  const cap = s => { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); };

  const GL = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^', '(': '(', ')': ')', '=': '=', '<=': '≤', '>=': '≥', '<': '<', '>': '>' };
  const SAY = { '+': 'plus', '-': 'minus', '*': 'times', '/': 'divided by', '^': 'to the power', '(': 'open bracket', ')': 'close bracket', '=': 'equals', '<=': 'at most', '>=': 'at least', '<': 'less than', '>': 'greater than' };
  const BOLT = '<svg class="bolt" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 21.1 6.75v10.5L12 22.5 2.9 17.25V6.75z"/><path class="bolt-sh" d="M2.9 13.5 12 18.75 21.1 13.5v3.75L12 22.5 2.9 17.25z"/><path class="bolt-ol" d="M12 1.5 21.1 6.75v10.5L12 22.5 2.9 17.25V6.75z"/><circle cx="12" cy="12" r="4.3"/></svg>';
  const RAIL_MAX = 30;
  /* art (js/art.js): Glim, vials, icons. Empty strings if art.js is missing, so the game still runs. */
  const ART = () => (MP.art && MP.art.glim ? MP.art : null);
  const icon = (n, size) => { const a = ART(); return a ? a.icon(n, size) : ''; };
  /* a test slot's vial: all three drawn, CSS shows the one that matches the slot's state (empty · pass · fail) */
  /* Glim: one per panel. face: think (a brief is open) · happy (a pass) · oops (a miss, then back to think) */
  const X_ICON = () => icon('x') || '✕';
  const glimHTML =(face, cls) => { const a = ART(); return a ? '<span class="rig-glim' + (cls ? ' ' + cls : '') + '" data-face="' + face + '">' + a.glim(face) + '</span>' : ''; };

  let G = null;                                   // the live shift (null when not mounted)
  const potNow = () => (G && G.run ? G.run.pot + G.bolts * 10 : 0);

  /* ---------- numbers ---------- */
  /* a machine output for a card: 2 decimals, "≈" when that hides something */
  const rough = v => typeof v === 'number' && isFinite(v) && Math.abs(U.round(v, 2) - v) > 1e-9 * Math.max(1, Math.abs(v));
  const fmtN = v => (typeof v !== 'number' || !isFinite(v) ? '—' : (rough(v) ? '≈ ' : '') + X.group(F.num(U.round(v, 2))));
  const fmt2 = v => (typeof v !== 'number' || !isFinite(v) ? '—' : X.group(F.num(U.round(v, 2))));
  const close = (a, b) => a === b || Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

  /* ---------- active time: wall clock while the tab is visible (no timer is ever shown) ---------- */
  const active = () => G.acc + (G.since == null ? 0 : now() - G.since);
  function onVis() { if (!G) return; if (doc.hidden) { if (G.since != null) { G.acc += now() - G.since; G.since = null; } } else if (G.since == null) G.since = now(); }
  const later = (fn, ms) => { const t = setTimeout(() => { if (G) fn(); }, ms); G.timers.push(t); return t; };
  /* Glim's face on every Glim on screen (and in an open sheet). happy hops; oops wiggles, then goes back to think */
  function face(f, root_) {
    const a = ART(); if (!a || !G) return;
    const host = root_ || G.scr;
    clearTimeout(G.faceT);
    host.querySelectorAll('.rig-glim').forEach(s => {
      if (s.dataset.face !== f) { s.innerHTML = a.glim(f); s.dataset.face = f; }
      s.classList.remove('hop', 'wiggle');
      if (f === 'happy' || f === 'oops') { void s.offsetWidth; s.classList.add(f === 'happy' ? 'hop' : 'wiggle'); }
    });
    if (f === 'oops') G.faceT = later(() => face('think', host), 800);
  }

  /* =====================================================================================
     ONE BRIEF: state
     ===================================================================================== */
  function makeBrief(u) {
    let got = null;
    try { got = MP.sched.item(u.id, 'brief'); } catch (e) { got = null; }      // no tier: core mixes the basics back in
    const it = got && got.item;
    if (!it || !it.cases || it.cases.length < 3 || !it.chips || typeof it.text !== 'string') return null;
    const model = it.kind === 'model', c0 = it.cases[0];
    if (model ? !(it.target && it.target.expr && X.modelVars(it).every(v => typeof v === 'string' && v)) : !(it.vars && it.vars.length && it.model && it.model.length && it.asks)) return null;
    /* chips: story numbers in text order, then the multiplier tiles (mult:true, not in the text) in key order */
    const order = [];
    it.text.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, k) => { if (it.chips[k] && !it.chips[k].mult && order.indexOf(k) < 0) order.push(k); return m; });
    Object.keys(it.chips).forEach(k => { if (order.indexOf(k) < 0) order.push(k); });
    /* what a test card lists: the story numbers that change from one test to the next (a formula's fixed 2 is not news) */
    const story = order.filter(k => !it.chips[k].mult && !(X.same(it.cases[1][k], c0[k]) && X.same(it.cases[2][k], c0[k])));
    const syms = model ? X.modelVars(it) : it.vars.map(v => v.sym);
    const refs = model ? [it.target.expr] : it.model.slice();
    const refAll = refs.join(' '), ineq = /[<>]/.test(refAll);
    const tiles = [];
    const add = (kind, tok, html, more) => { const t = Object.assign({ i: tiles.length, kind, tok, html }, more || {}); tiles.push(t); return t; };
    order.filter(k => it.chips[k].tile !== false).forEach(k => { const label = X.chipLabel(it.chips[k], c0[k], 0, 'tile'); add('chip', k, esc(label), { name: k, aria: label }); });
    syms.forEach(s => add('var', s, '<i>' + esc(s) + '</i>', { aria: s }));
    (it.consts || []).forEach(v => add('const', v, X.group(F.num(v)), { aria: String(v) }));
    ['+', '-', '*', '/', '(', ')'].concat(refAll.indexOf('^') >= 0 ? ['^'] : []).forEach(o => add('op', o, GL[o], { aria: SAY[o] }));
    if (!model) ['='].concat(ineq || /ineq/.test(u.id) || got.tier >= 3 ? ['<=', '>=', '<', '>'] : []).forEach(r => add('rel', r, GL[r], { aria: SAY[r] }));
    tiles.filter(t => t.kind === 'chip' || t.kind === 'const').slice(0, 9).forEach((t, i) => { t.hot = String(i + 1); });
    const fnHtml = model ? '<span class="fn">' + esc(it.target.fn || 'f') + '</span>(' +syms.map(s => '<i>' + esc(s) + '</i>').join(', ') + ')' : '';
    const pre = model ? (it.target.fn || 'f') + '(' + syms.join(', ') + ') = ' : '';
    const plainLine = line => MP.ui.plain(X.pretty(line, { brief: it }));
    const box = (() => { try { return MP.sched.box(u.id, 'brief') || 0; } catch (e) { return 0; } })();
    const B = {
      u, id: u.id, item: it, tier: got.tier, gold: !!u.gold, model, order, story, syms, refs, ineq, tiles, fnHtml, pre,
      split: X.splitText(it.text), lined: (got.tier || 1) <= 2,
      rails: refs.map(() => []), active: 0, lets: model ? [] : it.vars.map(() => -1),
      phase: 'build', ci: 0, collapsed: false, mini: false, over: false, ctx: null, msg: null, bad: null, hint: 0, hintOpen: false,
      runs: 0, fails: 0, askMiss: 0, askTried: {}, askFirst: null, askDone: false, firstPassed: null, firstRaw: '', firstMs: 0, firstErr: null,
      usedSetup: false, recorded: false, ok: false, call: null, res: null, whyOpen: false, coach: false, explain: false, decoyNote: '', other: null,
      steps: !model && Array.isArray(it.steps) ? it.steps.filter(st => st && typeof st.label === 'string' && typeof st.expr === 'string') : [],
      rows: [], focus: null,                                     // helper rows {k, toks, done, sub, miss}; focus = the row the tray feeds (null: the equation)
      refText: pre + refs.map(plainLine).join(' ; '),
      crank: { due: box >= 3, tries: 0, done: false, right: false, buf: '', want: null, at: null },
      t0: active()
    };
    if (model) {
      const ss = X.samplesOf(it, 0), at = ss[Math.min(2, ss.length - 1)];
      B.crank.at = at;
      B.crank.want = X.calc(it.target.expr, X.sampleEnv(it, 0, at));
    } else {
      B.askWant = askVal(B, 0, it.asks.ok);
      B.askWants = [0, 1, 2].map(i => askVal(B, i, it.asks.ok));
      B.ask = { buf: '', tries: 0, done: false, right: false, fb: '' };
      B.crank.want = B.askWant;
    }
    if (!isFinite(B.crank.want)) B.crank.due = false;
    /* the ask IS an unknown (x, or y in a two-unknown brief): he solves his own rig with the brief's numbers */
    B.askX = !model && syms.indexOf(String(it.asks.opts[it.asks.ok].expr || '').replace(/\s+/g, '')) >= 0;
    return B;
  }
  const askVal = (B, i, k) => X.calc(B.item.asks.opts[k].expr, Object.assign(X.caseEnv(B.item, i), B.item.cases[i].sol));
  /* a value of an `asks` option, in its own format (asks.opts[k].fmt: 'R$', a suffix such as ' km' or '%', or '') */
  const askShow = (B, k, v) => { const f = B.item.asks.opts[k].fmt; if (typeof f !== 'string' || !isFinite(v)) return fmtN(v); try { return X.fmtValue(v, f); } catch (e) { return fmtN(v); } };
  /* the inputs of a model sample, for a sentence: "75, 5" */
  const argText = (B, s) => (Array.isArray(s) ? s : [s]).map(v => X.group(F.num(v))).join(', ');
  const wantShow = B => (B.model ? fmtN(B.crank.want) : askShow(B, B.item.asks.ok, B.askWant));
  const logNote = (B, o) => { try { MP.sched.note(B.id, 'brief', Object.assign({ ok: false, ms: elapsed(B), game: 'rig', q: briefQ(B) }, o)); } catch (e) {} };
  const keep = (key, v) => { try { if (!(G && G.opts && G.opts.dry)) MP.store.setting(key, v); } catch (e) {} };
  const decoyLine = (B, names, ci) => { const f = names.map(k => chipFace(B, k, ci || 0)); return f.length ? 'You wired in ' + f.join(' and ') + '. Does this machine need ' + (f.length > 1 ? 'them' : 'it') + '?' : ''; };
  const chipFace = (B, name, ci) => X.chipLabel(B.item.chips[name], B.item.cases[ci][name], ci, 'tile');
  const tileFace = (B, t, ci) => (t.kind === 'chip' ? esc(chipFace(B, t.name, ci)) : t.kind === 'step' ? stepFace(B, t.sub, ci) : t.html);
  const stepFace = (B, sub, ci, bare) => { const p = X.pretty(sub, { brief: B.item, caseIndex: ci || 0 }); return bare ? p : '(' + p + ')'; };
  /* a rail as the engine reads it: a helper chip (kind 'step') opens into its own tokens, in brackets */
  const flat = toks => toks.reduce((a, t) => (t.kind === 'step' ? a.concat(['('], t.sub, [')']) : a.concat([t.tok])), []);
  const lines = B => B.rails.map(flat);
  /* the flat index → the tile on the rail it came from (for pointing at the tile a parse error names) */
  const flatAt = (r, at) => { let n = 0; for (let j = 0; j < r.length; j++) { n += r[j].kind === 'step' ? r[j].sub.length + 2 : 1; if (at < n) return j; } return r.length - 1; };
  const rawText = B => B.pre + lines(B).map(l => (l.length ? MP.ui.plain(X.pretty(l, { brief: B.item })) : '(empty)')).join(' ; ');
  const elapsed = B => Math.max(0, Math.round(active() - B.t0));

  /* =====================================================================================
     SCREEN
     ===================================================================================== */
  const q = sel => (G && G.scr ? G.scr.querySelector(sel) : null);

  function buildScreen() {
    const s = G.scr;
    s.className = 'screen rig';
    s.innerHTML = '<header class="rig-bar"></header>' +
      '<div class="rig-main"><section class="rig-side"><article class="rig-brief"></article></section>' +
      '<section class="rig-work"><div class="rig-lets"></div><div class="rig-steps"></div><div class="rig-machine"><div class="rig-rails"></div>' + glimHTML('think', 'bob') + '</div><div class="rig-msg" aria-live="polite"></div><div class="rig-hint"></div></section></div>' +
      '<section class="rig-dock"></section>';
    const card = q('.rig-brief'); if (card) card.addEventListener('scroll', moreTab, { passive: true });
    renderAll();
  }
  function renderAll() {
    const B = G.B;
    G.scr.dataset.phase = B.phase;
    renderBar(); renderBrief(); renderLets(); renderSteps(); renderRails(); renderMsg(); renderHint(); renderDock(); layout();
  }

  function renderBar() {
    const bar = q('.rig-bar'); if (!bar) return;
    bar.innerHTML = '<button type="button" class="btn cream round rig-x" data-act="quit" aria-label="Leave the shift">' + X_ICON() + '</button>' +
      '<div class="rig-prog">' + progHTML() + '</div>' +
      '<button type="button" class="btn sky sm rig-stuck" data-act="stuck" aria-label="Stuck?"><span><span class="rs-w">Stuck</span>?</span></button>' +
      '<div class="rig-bolts" aria-label="' + G.bolts + ' bolts">' + BOLT + '<b>' + G.bolts + '</b></div>';
  }

  /* where he is: pips + "1 of 3", or in a Today run the boss job and the pot it carries. In the top bar on a wide screen;
     on a phone it rides on the work order's head line. */
  function progHTML() {
    const pips = G.units.length > 1 ? '<span class="rig-pips">' + G.units.map((u, i) => '<i class="pip' + (G.done[i] ? ' done' : i === G.idx ? ' cur' : '') + '"></i>').join('') + '</span>' : '';
    return G.run
      ? '<span class="rig-boss"><span class="rb-k">Boss job</span>' + pips + '</span><span class="rig-pot" aria-label="pot ' + potNow() + '">Pot <b>' + X.group(String(potNow())) + '</b></span>'
      : pips + '<span class="rig-count"><span class="rc-w">Brief </span>' + (G.idx + 1) + ' of ' + G.units.length + '</span>';
  }

  /* ---------- the brief card ---------- */
  function fillPart(B, part) {
    if (!part) return '';
    const wrap = (name, label) => '<span class="rchip" data-chip="' + esc(name) + '">' + esc(label) + '</span>';
    /* a full stop or comma never wraps away from the number in front of it */
    return X.fillText({ text: B.model ? letters(B, esc(part)) : esc(part), chips: B.item.chips, cases: B.item.cases }, B.ci, wrap).replace(/(<span class="rchip"[^>]*>[^<]*<\/span>)([.,;:!?)]+)/g, '<span class="rnb">$1$2</span>');
  }
  /* model briefs: the input and output letters look like their tiles (italic), and a formula never breaks across lines.
     "a" is a letter only where it is not the article ("from A, a and b", not "the area of a trapezium"). */
  function letters(B, t) {
    const set = X.modelVars(B.item).concat(B.item.target.fn || []);
    const ital = s => s.replace(/(^|[^{\w])([A-Za-z])(?![\w}(])/g, (m, pre, L, at, all) => {
      if (set.indexOf(L) < 0) return m;
      if (L === 'a' && /^\s+(?!and\b)[a-z]{2,}/.test(all.slice(at + m.length))) return m;
      return pre + '<i>' + L + '</i>';
    });
    const f = t.replace(/\b[A-Za-z] = [^.,]+/g, m => '\u0001' + m + '\u0002');
    return ital(f).replace(/\u0001/g, '<span class="rb-f">').replace(/\u0002/g, '</span>');
  }
  /* tiers 1–2: one sentence per line, so each line is one fact and the extra number sits on a line of its own.
     Tiers 3–4: the paragraph the SAT prints; pulling the facts out of it is the skill. */
  const sentences = text => String(text).match(/[^.?!]+[.?!]+(?=\s|$)\s*|[^.?!]+$/g) || [String(text)];
  function bodyHTML(B) {
    if (!B.lined) return fillPart(B, B.split.body);
    return sentences(B.split.body).map(p => '<span class="rb-line">' + fillPart(B, p.trim()) + '</span>').join(' ');
  }
  function ctxSentence(B, name) {
    const parts = B.item.text.match(/[^.?!]+[.?!]*\s*/g) || [], hit = parts.filter(p => p.indexOf('{' + name + '}') >= 0)[0];
    return hit ? fillPart(B, hit.trim()) : '';
  }
  /* the Guess button sits beside Run (before the first Run only): a fun probe, never a shortcut */
  function guessHTML(B) {
    if (B.model || B.runs > 0) return '';
    if (!B.call) return '<button type="button" class="btn sky rig-guess" data-act="call"><span>Guess</span><small>first?</small></button>';
    return '<button type="button" class="btn cream rig-guess done' + (B.call.right ? ' hit' : '') + '" data-act="probe" aria-label="your guess ' + esc(B.call.raw) + (B.call.right ? ' fits' : ' does not work') + ': read it again"><span class="m">' + showBuf(B.call.raw) + '</span><small>' + (B.call.right ? '✓ fits' : '✗ no') + '</small></button>';
  }
  function renderBrief() {
    const B = G.B, card = q('.rig-brief'); if (!card) return;
    const it = B.item;
    let h = '<button type="button" class="rb-head" data-act="fold" aria-expanded="' + (B.collapsed ? 'false' : 'true') + '">' +
      (G.run ? '<span class="rb-tag">Boss job</span>' : '') + '<span class="rb-client">' + esc(it.client || 'Client') + '</span>' +
      (B.gold ? '<span class="pill gold rb-gold"><span>Returning client · </span>+1' + BOLT + '</span>' : '') +
      (G.run || G.units.length > 1 ? '<span class="rb-prog">' + progHTML() + '</span>' : '') +
      '<span class="rb-chev" aria-hidden="true"></span></button>';
    const text = '<div class="rb-text"' + (B.collapsed ? ' data-act="fold"' : '') + '>' + (B.split.body ? '<span class="rb-body' + (B.lined ? ' lined' : '') + '">' + bodyHTML(B) + '</span> ' : '') + '<b class="rb-q">' + fillPart(B, B.split.question) + '</b></div>';
    if (B.collapsed && B.mini) {                                 // a strip: the question, or the sentence a tapped number came from
      const ctx = B.ctx ? ctxSentence(B, B.ctx) : '';
      h += '<div class="rb-strip" data-act="fold">' + (ctx ? '<span class="rb-ctx">' + ctx + '</span>' : '<b class="rb-q">' + fillPart(B, B.split.question) + '</b>') + '</div>';
    } else if (B.collapsed) h += text;                           // tucked, but the story still fits
    else {
      h += text;
      if (it.exhibit && MP.fig && MP.fig.render) { let fig = ''; try { fig = MP.fig.render(it.exhibit); } catch (e) { fig = ''; } if (fig) h += '<div class="rb-fig">' + fig + '</div>'; }
      h += '<span class="rb-more" aria-hidden="true">more<i></i></span>';
    }
    card.className = 'rig-brief' + (B.collapsed ? ' collapsed' : '') + (B.collapsed && B.mini ? ' mini' : '') + (B.gold ? ' gold' : '');
    if (B.collapsed) card.dataset.act = 'fold'; else delete card.dataset.act;      // tucked: the whole card is the one big target
    card.innerHTML = h;
  }
  function flashChip(name) {
    const B = G.B;
    if (B.collapsed && B.mini) {
      B.ctx = name; renderBrief(); layout();
      clearTimeout(G.ctxTimer);
      G.ctxTimer = later(() => { if (G.B === B && B.ctx === name) { B.ctx = null; renderBrief(); layout(); } }, 2600);
    }
    const card = q('.rig-brief'); if (!card) return;
    card.querySelectorAll('.rchip').forEach(c => {
      if (c.dataset.chip !== name) return;
      c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
      if (!(B.collapsed && B.mini) && c.scrollIntoView && card.scrollHeight > card.clientHeight + 2) { try { c.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    });
  }
  /* phone: the brief opens above the work rows and never floats over them. When the story is longer than the room it
     scrolls inside its own card (a "more" tab says so); the let row, the rail(s), the tray and Run always stay in sight.
     It tucks to a strip only when he folds it, when a Stuck? hint needs the room, or (after Run) when it would be clipped. */
  const READ_MIN = 96;                                             // below this the open card cannot show a sentence: tuck instead
  function layout() {
    if (!G || !G.B) return;
    const B = G.B, side = q('.rig-side'), card = q('.rig-brief'), dock = q('.rig-dock'), coach = q('.rig-coach');
    if (!side || !card || !dock) return;
    card.classList.remove('over'); B.over = false;
    if (wide()) { side.style.minHeight = ''; card.style.maxHeight = ''; fitCoach(coach); moreTab(); return; }
    if (B.collapsed) {                                           // tucked: keep the story if it fits above the work rows, else a strip
      card.style.maxHeight = ''; fitCoach(coach);
      if (!B.mini) { side.style.minHeight = ''; if (card.offsetHeight > side.clientHeight + 1) { B.mini = true; renderBrief(); } }
      if (B.mini) side.style.minHeight = card.offsetHeight + 'px';
      moreTab(); return;
    }
    side.style.minHeight = '';
    fitCoach(coach);
    const room = side.clientHeight;
    card.style.maxHeight = Math.max(48, room) + 'px';
    /* after Run the ask panel owns most of the room: the story stays open (and scrolls) while a few lines still show; below
       that it tucks to its question strip */
    if (B.phase !== 'build' && room < READ_MIN && card.scrollHeight > card.clientHeight + 2) { B.collapsed = true; B.mini = false; B.ctx = null; renderBrief(); return layout(); }
    moreTab();
  }
  /* a long story on a short screen: a small "more" tab at the card's foot until he has scrolled to the end */
  function moreTab() {
    const card = q('.rig-brief'); if (!card) return;
    const B = G.B, can = !!B && !B.collapsed && card.scrollHeight > card.clientHeight + 2;
    card.classList.toggle('more', can && card.scrollTop + card.clientHeight < card.scrollHeight - 6);
  }
  /* is the open brief too squeezed to read? (a Stuck? hint or a long message took the room) */
  const squeezed = () => { const side = q('.rig-side'); return !wide() && !!side && side.clientHeight < READ_MIN; };
  /* the coach is a first-time extra: it shrinks to one line of verbs, then steps aside, before it takes the story's room
     or pushes the rails out of sight */
  function fitCoach(coach) {
    if (!coach) return;
    const B = G.B, work = q('.rig-work'), side = q('.rig-side'), card = q('.rig-brief');
    const over = () => !wide() && ((work && work.scrollHeight > work.clientHeight + 1) ||
      (!land() && B && !B.collapsed && side && card && card.scrollHeight > side.clientHeight + 1));
    coach.hidden = false; coach.classList.toggle('tight', land() || media('(max-height: 760px)'));
    if (over()) coach.classList.add('tight');
    if (over()) coach.hidden = true;
  }
  /* kept for older call sites: the open brief no longer floats, so nothing needs tucking when a brief opens */
  function autoTuck() {}
  /* a tap on the part of the open brief that floats over the work rows tucks it (the brief no longer floats: never) */
  function coveredTap() { return false; }
  /* short screens: the work rows scroll; keep the thing he is working on in sight */
  function reveal(sel) {
    const work = q('.rig-work'), t = q(sel);
    if (!work || !t || work.scrollHeight <= work.clientHeight + 2) return;
    try { t.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    /* never leave a row cut in half at the top (the let row under the tucked brief): back up to the start of that row */
    const top = work.getBoundingClientRect().top;
    for (const c of Array.prototype.slice.call(work.children).concat(Array.prototype.slice.call(work.querySelectorAll('.rl-row, .rr')))) {
      const r = c.getBoundingClientRect();
      if (r.height && r.top < top - 1 && r.bottom > top + 1) { work.scrollTop -= Math.ceil(top - r.top); break; }
    }
  }
  function fold(to) {
    const B = G.B; if (wide()) return;
    B.collapsed = to === undefined ? !B.collapsed : !!to;
    B.mini = false; B.ctx = null; renderBrief(); layout();
  }
  /* open the brief when there is room for it above the work rows; tuck it otherwise */
  function fitBrief() {
    const B = G.B; if (wide()) return;
    B.collapsed = false; B.mini = false; B.ctx = null; renderBrief(); layout();
    if (B.over) { B.collapsed = true; renderBrief(); layout(); }
  }

  /* ---------- let x = … ---------- */
  function renderLets() {
    const B = G.B, box = q('.rig-lets'); if (!box) return;
    if (B.model) { box.innerHTML = B.explain && B.phase === 'build' ? '<div class="rig-explain">Build the rule. Run will check it at several values of ' + B.syms.map(s => '<i>' + esc(s) + '</i>').join(B.syms.length > 2 ? ', ' : ' and ').replace(/, (?=[^,]*$)/, ' and ') + '.</div>' : ''; return; }
    const live = B.phase === 'build';
    box.innerHTML = B.item.vars.map((v, k) => {
      const pick = B.lets[k];
      return '<div class="rl-row"><span class="rl-let">let <i>' + esc(v.sym) + '</i> =</span>' +
        '<button type="button" class="rl-pick' + (pick < 0 ? ' empty' : '') + '" data-act="let" data-k="' + k + '"' + (live ? '' : ' disabled') + '>' +
        '<span><b class="rl-in">let <i>' + esc(v.sym) + '</i> = </b>' + (pick < 0 ? '<span class="rl-long">choose what it stands for</span><span class="rl-short">choose what it is</span>' : esc(v.lets[pick])) + '</span><i class="rl-car" aria-hidden="true"></i></button></div>';
    }).join('');
  }
  function openLet(k) {
    const B = G.B; if (B.phase !== 'build' || B.model) return;
    coachOff();
    if (B.over) fold(true);
    const v = B.item.vars[k], other = B.item.vars.map((w, j) => (j === k ? -1 : B.lets[j]));
    const opts = v.lets.map((label, o) => {
      const taken = other.indexOf(o), mark = taken >= 0 ? '<small>now set as ' + esc(B.item.vars[taken].sym) + '</small>' : '';
      return '<button type="button" class="sheet-opt' + (B.lets[k] === o ? ' cur' : '') + '" data-act="letpick" data-k="' + k + '" data-o="' + o + '"><kbd>' + (o + 1) + '</kbd><span>' + esc(label) + mark + '</span></button>';
    }).join('');
    openSheet('<div class="sheet-h">let <i>' + esc(v.sym) + '</i> = <span>what does it stand for?</span></div><div class="sheet-opts">' + opts + '</div>', { kind: 'let', k, n: v.lets.length });
  }
  function pickLet(k, o) {
    const B = G.B, vars = B.item.vars;
    if (!vars[k] || o < 0 || o >= vars[k].lets.length) return;
    vars.forEach((w, j) => { if (j !== k && B.lets[j] === o) B.lets[j] = -1; });
    B.lets[k] = o; sfx('tick');
    closeSheet(); clearMsg('warn'); renderLets(); renderSteps(); renderRails(); layout();
    const next = B.lets.findIndex(x => x < 0);
    if (next >= 0 && next !== k) openLet(next);
  }

  /* ---------- sheets (let options, Call it) ---------- */
  function openSheet(html, info) {
    closeSheet();
    const ov = el('div', 'rig-sheet'); ov.dataset.act = 'sheetclose';
    ov.innerHTML = '<div class="sheet-card" data-act="noop">' + html + '</div>';
    G.scr.appendChild(ov);
    G.sheet = Object.assign({ el: ov }, info || {});
    return ov;
  }
  function closeSheet() {
    if (!G || !G.sheet) return;
    if (G.sheet.kind === 'hint' && G.B) G.B.hintOpen = false;
    if (G.sheet.pad) { G.sheet.pad.destroy(); if (G.pad === G.sheet.pad) G.pad = null; }
    if (G.sheet.el.parentNode) G.sheet.el.parentNode.removeChild(G.sheet.el);
    G.sheet = null;
  }

  /* ---------- Call it: a head-guess, typed before the first Run ---------- */
  const showBuf = s => esc(String(s).replace(/-/g, '−'));
  function typeKey(buf, k) {
    if (k === 'back') return buf.slice(0, -1);
    if (k === 'enter') return buf;
    return buf.length < 10 ? buf + k : buf;
  }
  /* a typed value in the ask's own format: "R$ 12", "12 km", "35%" (the unit is shown, never typed) */
  const unitWrap = (B, inner) => {
    const f = B.item.asks.opts[B.item.asks.ok].fmt || '';
    return f === 'R$' ? '<span class="ru ru-pre">R$</span>' + inner : f ? inner + '<span class="ru' + (f.trim() === '%' ? '' : ' ru-post') + '">' + esc(f.trim()) + '</span>' : inner;
  };
  function openCall() {
    const B = G.B; if (B.phase !== 'build' || B.runs > 0 || B.model || B.call) return;
    coachOff();
    let buf = '';
    const ov = openSheet('<div class="sheet-h has-glim">' + glimHTML('think') + '<div><b>Guess first</b> <span>no rig, just your head</span></div></div>' +
      '<div class="call-q">' + fillPart(B, B.split.question) + '</div>' +
      '<div class="readout call-out"></div><div class="call-note"></div>' +
      '<div class="call-pad"></div><button type="button" class="btn ghost sm" data-act="sheetclose">Never mind</button>', { kind: 'call' });
    const out = ov.querySelector('.call-out'), note = ov.querySelector('.call-note');
    const show = () => { out.innerHTML = buf ? unitWrap(B, showBuf(buf)) : '<span class="muted">your guess</span>'; };
    show();
    const pad = MP.ui.keypad(ov.querySelector('.call-pad'), { onKey: k => {
      if (k !== 'enter') { buf = typeKey(buf, k); out.classList.remove('miss'); show(); sfx('tick'); return; }
      if (!buf) return closeSheet();
      if (!MP.ans.isNumber(buf)) { out.classList.remove('miss'); void out.offsetWidth; out.classList.add('miss'); note.textContent = 'That is not a number the rig can read.'; return; }
      const probe = B.askWants.map(v => ({ want: v, hit: !!MP.ans.check({ t: 'num', v }, buf).ok }));
      B.call = { raw: buf, right: probe[0].hit, probe };
      showProbe(B);
      renderDock(); layout();
    } });
    G.sheet.pad = pad; G.pad = pad;
  }
  /* the guess, said plainly: it fits the brief's numbers or it does not, and either way he builds the rig. No case table:
     the three test sets stay behind the scenes (a right guess still fails them, which is why the rig pays and a guess does not). */
  function showProbe(B) {
    const c = B.call; if (!c) return;
    const said = showBuf(c.raw);
    const msg = c.right
      ? '<p class="pm-main">Your guess <b>' + unitWrap(B, said) + '</b> fits these numbers.</p><p class="pm-k">Now build the rig: it works for any numbers. +1 bolt if it runs first time.</p>'
      : '<p class="pm-main">Your guess <b>' + unitWrap(B, said) + '</b> doesn\'t work: try building it.</p>';
    const html = '<div class="sheet-h has-glim">' + glimHTML(c.right ? 'happy' : 'oops') + '<div><b>' + (c.right ? '✓ Fits' : '✗ Not it') + '</b></div></div>' +
      '<div class="probe-msg" aria-live="polite">' + msg + '</div><button type="button" class="btn go probe-go" data-act="sheetclose">Build the rig</button>';
    let card = G.sheet && G.sheet.kind === 'call' ? G.sheet.el.querySelector('.sheet-card') : null;
    if (G.sheet && G.sheet.pad) { G.sheet.pad.destroy(); if (G.pad === G.sheet.pad) G.pad = null; G.sheet.pad = null; }
    if (card) { card.innerHTML = html; G.sheet.kind = 'probe'; } else { openSheet(html, { kind: 'probe' }); card = G.sheet.el.querySelector('.sheet-card'); }
    sfx(c.right ? 'ok' : 'no');
  }

  /* ---------- rails ---------- */
  function renderRails() {
    const B = G.B, box = q('.rig-rails'); if (!box) return;
    const live = B.phase === 'build', two = B.rails.length > 1;
    box.innerHTML = B.rails.map((r, k) => {
      const on = live && k === B.active && B.focus == null;
      const pre = B.model ? '<span class="rr-pre">' + B.fnHtml + ' =</span>' : two ? '<span class="rr-no">' + (k + 1) + '</span>' : '';
      const ts = r.map((t, j) => '<button type="button" class="rt sm ' + t.kind + (B.bad && B.bad.r === k && B.bad.j === j ? ' bad' : '') + '" data-act="rm" data-r="' + k + '" data-j="' + j + '" aria-label="remove ' + esc(t.aria || '') + '"' + (live ? '' : ' disabled') + '>' + tileFace(B, t, B.ci) + '</button>').join('');
      const ghost = r.length ? '' : '<span class="rr-ghost">' + (B.model ? 'build the right-hand side' : two ? (k ? 'a second, different fact' : 'one fact from the brief') : 'build the equation here') + '</span>';
      return '<div class="rr' + (on ? ' on' : '') + (r.length ? '' : ' empty') + '" data-act="rail" data-r="' + k + '">' + pre + '<div class="rr-tiles">' + ts + (on ? '<i class="rr-caret"></i>' : '') + ghost + '</div></div>';
    }).join('');
  }
  /* ---------- helper lines: an in-between amount per row, judged by value; a right row becomes a chip ---------- */
  /* the rows are written from the brief's own x: shown while every let is unset or right, hidden once one names another quantity */
  const stepsLive = B => B.steps.length > 0 && B.phase === 'build' && !B.model && B.lets.every((v, j) => v < 0 || v === B.item.vars[j].ok);
  const target = B => (B.focus != null && B.rows[B.focus] && stepsLive(B) ? B.rows[B.focus].toks : B.rails[B.active]);
  function renderSteps() {
    const B = G.B, box = q('.rig-steps'); if (!box) return;
    if (!stepsLive(B)) { box.innerHTML = ''; if (B.focus != null) B.focus = null; return; }
    const left = B.steps.map((st, k) => k).filter(k => !B.rows.some(r => r.k === k));
    /* rows being built first; the right ones gather in one strip of chips (label over the amount), then "+ helper line" */
    const rows = B.rows.map((r, n) => {
      if (r.done) return '';
      const st = B.steps[r.k], on = B.focus === n;
      const ts = r.toks.map((t, j) => '<button type="button" class="rt sm ' + t.kind + '" data-act="strm" data-n="' + n + '" data-j="' + j + '" aria-label="remove ' + esc(t.aria || '') + '">' + tileFace(B, t, 0) + '</button>').join('');
      return '<div class="st-row' + (on ? ' on' : '') + (r.miss ? ' miss' : '') + '" data-act="strow" data-n="' + n + '"><span class="st-lab">' + esc(st.label) + ' =</span>' +
        '<div class="st-rail rr' + (on ? ' on' : '') + '"><div class="rr-tiles">' + ts + (on ? '<i class="rr-caret"></i>' : '') + (r.toks.length ? '' : '<span class="rr-ghost">build it from the tiles</span>') + '</div></div>' +
        '<button type="button" class="st-ok" data-act="stcheck" data-n="' + n + '" aria-label="check this line">✓</button>' +
        '<button type="button" class="st-x" data-act="stdel" data-n="' + n + '" aria-label="remove the line ' + esc(st.label) + '">✕</button>' +
        (r.miss ? '<div class="st-miss" aria-live="polite">' + esc(r.miss) + '</div>' : '') + '</div>';
    }).join('');
    const chips = B.rows.map((r, n) => (r.done ? '<button type="button" class="st-chip" data-act="stchip" data-n="' + n + '" aria-label="put ' + esc(B.steps[r.k].label) + ' into the ' + (B.focus != null ? 'line' : 'equation') + '"><small>' + esc(B.steps[r.k].label) + '</small><span class="m">' + stepFace(B, r.sub, 0, true) + '</span></button>' : '')).join('');
    const strip = chips ? '<div class="st-chips">' + chips + '<span class="st-tip">tap a chip to use it</span></div>' : '';
    const add = left.length ? '<button type="button" class="st-add" data-act="stadd"><b>+</b> helper line<small>' + (B.rows.length ? '' : 'optional') + '</small></button>' : '';
    box.innerHTML = rows + strip + add;
  }
  function addStep(k) {
    const B = G.B; if (!stepsLive(B)) return;
    closeSheet();
    if (k === undefined) {
      const left = B.steps.map((st, j) => j).filter(j => !B.rows.some(r => r.k === j));
      if (!left.length) return;
      if (left.length > 1) {
        coachOff();
        const opts = left.map((j, o) => '<button type="button" class="sheet-opt" data-act="steppick" data-k="' + j + '"><kbd>' + (o + 1) + '</kbd><span>' + esc(B.steps[j].label) + '</span></button>').join('');
        openSheet('<div class="sheet-h">Helper line <span>which amount first?</span></div><div class="sheet-opts">' + opts + '</div>', { kind: 'step', left });
        return;
      }
      k = left[0];
    }
    if (!B.steps[k] || B.rows.some(r => r.k === k)) return;
    B.rows.push({ k, toks: [], done: false, sub: null, miss: '' });
    B.focus = B.rows.length - 1; sfx('tick'); clearMsg('warn');
    renderSteps(); renderRails(); layout(); reveal('.st-row.on');
  }
  function checkStep(n) {
    const B = G.B, r = B.rows[n]; if (!r || r.done || B.phase !== 'build') return;
    const st = B.steps[r.k], toks = flat(r.toks);
    let miss = '';
    if (!toks.length) miss = 'Build it first: tap the tiles.';
    else if (r.toks.some(t => t.kind === 'rel')) miss = 'A helper line is an amount: no = in it.';
    else {
      const ast = X.parse(toks);
      if (ast.error) miss = 'Not finished: ' + ast.error + '.';
      else if (!X.sameAmount(B.item, toks, st.expr)) miss = 'Not yet. Read that part of the brief again.';
    }
    if (miss) { r.miss = miss; sfx('no'); face('oops'); renderSteps(); layout(); reveal('.st-row.miss'); return; }
    r.done = true; r.sub = toks; r.miss = ''; if (B.focus === n) B.focus = null;
    sfx('ok'); face('happy'); renderSteps(); renderRails(); layout(); reveal('.st-chips');
  }
  /* a right row's chip: one bracketed unit on the equation rail */
  function useStep(n) {
    const B = G.B, r = B.rows[n]; if (!r || !r.done || B.phase !== 'build') return;
    /* into the row he is building (aunt in 12 years = [aunt now] + 12), else into the equation */
    const into = B.focus != null && B.focus !== n && B.rows[B.focus] && !B.rows[B.focus].done ? B.rows[B.focus] : null;
    const rail = into ? into.toks : B.rails[B.active];
    if (rail.length >= RAIL_MAX) { setMsg('warn', 'That rail is full. Pull a tile off first.'); return; }
    rail.push({ kind: 'step', tok: '#' + r.k, sub: r.sub.slice(), aria: B.steps[r.k].label });
    if (into) into.miss = ''; else B.focus = null;
    coachOff(); sfx('tick'); clearMsg('warn'); renderSteps(); renderRails(); layout(); reveal(into ? '.st-row.on' : '.rr.on');
  }
  function delStep(n) {
    const B = G.B; if (!B.rows[n]) return;
    B.rows.splice(n, 1);
    if (B.focus === n) B.focus = null; else if (B.focus != null && B.focus > n) B.focus--;
    sfx('tick'); renderSteps(); renderRails(); layout();
  }
  function focusStep(n) { const B = G.B, r = B.rows[n]; if (!r || r.done || B.focus === n) return; B.focus = n; renderSteps(); renderRails(); }
  function rmStepTile(n, j) {
    const B = G.B, r = B.rows[n]; if (!r || r.done || !r.toks[j]) return;
    r.toks.splice(j, 1); r.miss = ''; B.focus = n; sfx('tick'); renderSteps(); renderRails(); layout();
  }

  /* ---------- the card under the equation: "Not ready", "✗ Not yet" (and, on a laptop, Stuck?) ---------- */
  function setMsg(kind, html) { G.B.msg = html ? { kind, html } : null; renderMsg(); layout(); showCard('.rig-msg'); }
  function msgSheet(m) {
    const bad = m.kind === 'bad';
    openSheet('<div class="sheet-h has-glim">' + glimHTML(bad ? 'oops' : 'think') + '<div><b>' + (bad ? '✗ Not yet' : 'Not ready to run') + '</b></div></div>' +
      '<div class="rig-msg on in-sheet ' + m.kind + '">' + (bad ? m.html.replace(/<b class="v-k">[^<]*<\/b>/, '') : m.html.replace(/^<b>Not ready to run\.<\/b> /, '')) + '</div>' +
      '<button type="button" class="btn go rh-back" data-act="sheetclose">Back to the rig</button>', { kind: 'msg' });
    face(bad ? 'oops' : 'think', G.sheet.el);
  }
  /* bring a card into view where he is looking: the work column scrolls on a phone, the whole screen on a laptop */
  function showCard(sel) {
    if (!wide()) {
      reveal(sel);
      /* a phone with no room left for the whole card (helper chips, a two-line rail): the same words in a sheet */
      const t = q(sel), w = q('.rig-work');
      if (sel === '.rig-msg' && t && w && G.B && G.B.msg && !G.sheet) {
        const a = w.getBoundingClientRect(), r = t.getBoundingClientRect();
        if (r.top < a.top - 1 || r.bottom > a.bottom + 1) msgSheet(G.B.msg);
      }
      return;
    }
    const t = q(sel); if (!t) return;
    try { t.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); } catch (e) { try { t.scrollIntoView(false); } catch (e2) {} }
  }
  /* only = 'warn': clear a "Not ready" note but keep a "✗ Not yet" verdict (he reads it while he fixes the rail) */
  function clearMsg(only) { const B = G.B, drop = !!B.msg && (!only || B.msg.kind === only); if (drop || B.bad) { if (drop) B.msg = null; B.bad = null; renderMsg(); } }
  function renderMsg() {
    const B = G.B, box = q('.rig-msg'); if (!box) return;
    box.className = 'rig-msg' + (B.msg ? ' on ' + B.msg.kind : '');
    box.innerHTML = B.msg ? B.msg.html : '';
  }

  /* ---------- Stuck? say what each number is + tip → first line of the setup → the whole setup (pays 1 bolt) ----------
     Laptop: the card right under the equation, full height, scrolled into view. Phone: a sheet over the rig (the work
     column has no room for a ladder this long), closed with "Back to the rig". */
  function hintHTML(B) {
    const sk = MP.skills[B.id] || {}, why = B.item.why || [];
    if (B.hint >= 3) return '<div class="rh-k">The setup</div>' + why.map(w => '<div class="rh-line">' + esc(w) + '</div>').join('') + '<div class="rh-note">This brief now pays 1 bolt. Build it and Run.</div>';
    let h = '<div class="rh-k">First, say what each number is</div>' +
      '<div class="rh-nums">' + B.order.filter(k => !B.item.chips[k].mult).map(k => '<button type="button" class="rh-num' + (B.hintCtx === k ? ' on' : '') + '" data-act="hintchip" data-chip="' + esc(k) + '">' + esc(X.chipLabel(B.item.chips[k], B.item.cases[B.ci][k], B.ci)) + '</button>').join('') + '</div>' +
      (B.hintCtx ? '<div class="rh-ctx">' + ctxSentence(B, B.hintCtx) + '</div>' : '<div class="rh-note">Say it out loud: “' + esc(numbersSay(B)) + '” Tap a number to see its sentence.</div>');
    h += '<div class="rh-k">Tip</div><div class="rh-line">' + esc(sk.tip || 'Name the unknown, then write one true sentence about it.') + '</div>';
    if (stepsLive(B)) h += '<div class="rh-line">Try <b>+ helper line</b>: build one in-between amount first.</div>';
    if (B.hint >= 2 && why[0]) h += '<div class="rh-k">First step</div><div class="rh-line">' + esc(why[0]) + '</div>';
    h += '<button type="button" class="rh-more" data-act="hintmore">' + (B.hint === 1 ? 'Still stuck: the first step <small>this brief then pays 2 bolts at most</small>' : 'Show the whole setup <small>this brief then pays 1 bolt</small>') + '</button>';
    return h;
  }
  function renderHint() {
    const B = G.B, box = q('.rig-hint'); if (!box) return;
    const on = !!(B.hintOpen && B.phase === 'build' && B.hint), inline = on && wide();
    box.className = 'rig-hint' + (inline ? ' on' : '');
    box.innerHTML = inline ? '<button type="button" class="rh-x" data-act="hintclose" aria-label="close the hint">✕</button><div class="rh-top">Stuck?</div>' + hintHTML(B) : '';
    const sheet = G.sheet && G.sheet.kind === 'hint' ? G.sheet : null;
    if (!on || inline) { if (sheet) closeSheet(); return; }
    const html = '<div class="sheet-h has-glim">' + glimHTML('think') + '<div><b>Stuck?</b> <span>no rush: one rung at a time</span></div></div>' +
      '<div class="rig-hint in-sheet">' + hintHTML(B) + '</div><button type="button" class="btn go rh-back" data-act="hintclose">Back to the rig</button>';
    if (sheet) sheet.el.querySelector('.sheet-card').innerHTML = html; else openSheet(html, { kind: 'hint' });
  }
  /* the model sentence for rung 1, with the first story number: "R$25 is the …" */
  const numbersSay = B => { const k = B.order.find(n => !B.item.chips[n].mult); return k ? X.chipLabel(B.item.chips[k], B.item.cases[B.ci][k], B.ci) + ' is the …' : 'This number is the …'; };
  function stuck(more) {
    const B = G.B; if (B.phase !== 'build') return;
    if (B.over) fold(true);
    if (!B.hint) { B.hint = 1; logNote(B, { ok: true, raw: '', err: 'took_tip' }); }                 // the tip is free, and the tutor sees it
    else if (more && B.hint < 3) {
      B.hint++; if (B.hint === 3) B.usedSetup = true;
      if (B.recorded) logNote(B, { raw: B.hint === 3 ? 'opened the whole setup' : 'opened the first step', err: helpErr(B) });
      else record(B, false);                                       // help settles the outcome now: quitting and coming back cannot shed it
    }
    B.hintOpen = true; sfx('tick'); renderHint(); layout();
    if (wide()) showCard(more ? '.rig-hint .rh-more, .rig-hint .rh-note:last-child' : '.rig-hint');
    else if (more && G.sheet) { const c = G.sheet.el.querySelector('.sheet-card'); if (c) c.scrollTop = c.scrollHeight; }
  }
  function hintChip(name) {
    const B = G.B; B.hintCtx = B.hintCtx === name ? null : name;
    renderHint(); if (wide()) { layout(); flashChip(name); }
  }

  /* ---------- the tray ---------- */
  function trayHTML(B) {
    const btn = t => '<button type="button" class="rt ' + t.kind + '" data-act="tile" data-i="' + t.i + '" data-tok="' + esc(t.tok) + '" aria-label="' + esc(t.aria || '') + '">' + t.html + (t.hot ? '<kbd>' + t.hot + '</kbd>' : '') + '</button>';
    const of = k => B.tiles.filter(t => t.kind === k);
    const ops = of('op'), rels = of('rel'), back = '<button type="button" class="rt back" data-act="back" aria-label="delete the last tile">' + (icon('key-back') || '⌫') + '</button>';
    const main = ops.filter(t => t.tok !== '^'), pow = ops.filter(t => t.tok === '^');
    /* an equation brief: the letters sit on the bottom row in front of "=" (x = …), so the story numbers keep a row to
       themselves and do not wrap onto a second one on a narrow phone. Inequalities and models keep the letters up top. */
    const low = rels.length > 0 && rels.every(t => t.tok === '=');
    let rows = '<div class="tr parts">' + of('chip').concat(low ? [] : of('var'), of('const')).map(btn).join('') + '</div>';
    if (rels.length) rows += '<div class="tr ops">' + ops.map(btn).join('') + '</div><div class="tr rels">' + (low ? of('var').map(btn).join('') : '') + rels.map(btn).join('') + back + '</div>';
    else if (pow.length) rows += '<div class="tr ops">' + main.map(btn).join('') + '</div><div class="tr rels">' + pow.map(btn).join('') + back + '</div>';
    else rows += '<div class="tr ops">' + main.map(btn).join('') + back + '</div>';
    return '<div class="rig-tray">' + rows + '</div>';
  }
  function tapTile(i) {
    const B = G.B; if (B.phase !== 'build') return;
    const t = B.tiles[i]; if (!t) return;
    const r = target(B), row = B.focus != null && r !== B.rails[B.active] ? B.rows[B.focus] : null;
    if (r.length >= RAIL_MAX) { setMsg('warn', 'That rail is full. Pull a tile off first.'); return; }
    coachOff();
    if (B.over) fold(true);
    r.push(t); sfx('tick'); clearMsg('warn');
    if (row) { row.miss = ''; renderSteps(); } else renderRails();
    layout();
    if (t.kind === 'chip') flashChip(t.name);
    reveal(row ? '.st-row.on' : '.rr.on');
  }
  function back() {
    const B = G.B; if (B.phase !== 'build') return;
    if (B.focus != null && stepsLive(B) && B.rows[B.focus]) {
      const row = B.rows[B.focus]; if (!row.toks.length) return;
      row.toks.pop(); row.miss = ''; sfx('tick'); renderSteps(); layout(); return;
    }
    let k = B.active;
    if (!B.rails[k].length) { for (let j = B.rails.length - 1; j >= 0; j--) if (B.rails[j].length) { k = j; break; } }
    if (!B.rails[k].length) return;
    B.active = k; B.rails[k].pop(); sfx('tick'); clearMsg('warn'); renderRails(); layout();
  }
  function removeTile(r, j) {
    const B = G.B; if (B.phase !== 'build' || !B.rails[r] || !B.rails[r][j]) return;
    B.rails[r].splice(j, 1); B.active = r; B.focus = null; sfx('tick'); clearMsg('warn'); renderSteps(); renderRails(); layout();
  }
  function setRail(r) {
    const B = G.B; if (B.phase !== 'build' || !B.rails[r] || (B.active === r && B.focus == null)) return;
    B.active = r; B.focus = null; renderSteps(); renderRails();
  }

  /* =====================================================================================
     DOCK: tray + Run, or what follows a right rig (the typed ask, the hand-crank, the bolts)
     ===================================================================================== */
  function renderDock() {
    const B = G.B, dock = q('.rig-dock'); if (!dock) return;
    if (G.pad && !(G.sheet && G.sheet.pad === G.pad)) { G.pad.destroy(); G.pad = null; }
    dock.className = 'rig-dock is-' + B.phase;
    /* the coach card sits right above the tray (portrait), under the rails (on its side), beside the work (laptop) */
    const main = q('.rig-main'), old = q('.rig-coach');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (main && B.phase === 'build' && B.coach) main.insertAdjacentHTML('beforeend', coachHTML(B));
    if (B.phase === 'build') {
      const guess = guessHTML(B);
      dock.innerHTML = trayHTML(B) + '<div class="rig-go' + (guess ? ' two' : '') + '">' + guess + '<button type="button" class="btn go rig-run" data-act="run"><span>Run<i class="run-ico" aria-hidden="true">' + icon('play') + '</i></span><small>checks your rig</small></button></div>';
    } else if (B.phase === 'asks') { dock.innerHTML = asksHTML(B); mountAsk(B); }
    else if (B.phase === 'crank') { dock.innerHTML = crankHTML(B); mountCrank(B); }
    else if (B.phase === 'payoff') dock.innerHTML = payoffHTML(B);
  }

  /* ---------- Run: the rig is checked against the brief's three sets of numbers behind the scenes; he sees one verdict ---------- */
  function run() {
    const B = G.B; if (!B || B.phase !== 'build') return;
    const it = B.item;
    coachOff();
    if (B.over) fold(true);
    if (!B.model) {
      const k = B.lets.findIndex(v => v < 0);
      if (k >= 0) {
        setMsg('warn', 'First tell the rig what <i>' + esc(it.vars[k].sym) + '</i> stands for.');
        const b = G.scr.querySelector('.rl-pick[data-k="' + k + '"]'); if (b) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); }
        sfx('jam'); return;
      }
    }
    const ls = lines(B);
    let res;
    try { res = B.model ? X.passModel(it, ls[0]) : X.passSolve(it, ls); } catch (e) { res = { ok: false, kind: 'parse', reason: 'The rig jammed on that line.' }; }
    B.focus = null;
    if (!res || (!res.ok && res.kind === 'parse')) {            // not a Run: say what is unfinished, in plain words
      const line = res && typeof res.line === 'number' ? res.line : 0, at = res ? res.at : undefined;
      let why = String((res && res.reason) || 'The rig cannot read this line.').replace(/^Line (\d+): /, '');
      if (B.rails.length > 1 && res && typeof res.line === 'number') why = 'Rail ' + (line + 1) + ': ' + why; else why = cap(why);
      B.bad = typeof at === 'number' && B.rails[line] && B.rails[line].length ? { r: line, j: flatAt(B.rails[line], at) } : null;
      if (B.rails[line]) B.active = line;
      B.msg = { kind: 'warn', html: '<b>Not ready to run.</b> ' + esc(why) };
      sfx('jam'); renderSteps(); renderRails(); renderMsg(); layout(); showCard('.rig-msg');
      return;
    }
    /* a real Run */
    B.runs++;
    const raw = rawText(B), first = B.runs === 1, ms = elapsed(B);
    const wired = res.decoys && res.decoys.length ? res.decoys : [];
    const err = wired.length ? 'used_decoy' : res.ok ? null : 'rig_' + res.kind;
    if (!res.ok) B.fails++;
    B.other = res.ok ? null : otherUnknown(B, ls);
    B.decoyNote = res.ok ? decoyLine(B, wired, 0) : '';
    if (first) {
      B.firstPassed = !!res.ok; B.firstRaw = raw; B.firstMs = ms; B.firstErr = err;
      if (!res.ok) record(B, false);
      else if (B.model) record(B, true);
    } else if (!res.ok || wired.length) logNote(B, { ok: !!res.ok, raw, err, ms });
    if (B.other) logNote(B, { raw: raw + '  [right if ' + B.other.as + ']', err: 'other_unknown', ms });
    B.res = res; B.bad = null; B.hintOpen = false; B.ci = 0;
    if (G.sheet) closeSheet();
    if (res.ok) {
      B.msg = null; sfx('ok'); face('happy');
      enter(B, B.model ? (B.crank.due ? 'crank' : 'payoff') : 'asks');
      return;
    }
    B.msg = { kind: 'bad', html: '<b class="v-k">✗ Not yet</b><span class="v-t">' + esc(notYet(B)) + '</span>' };
    sfx('no'); face('oops');
    renderSteps(); renderRails(); renderMsg(); renderHint(); layout();
    if (!wide() && !B.collapsed && squeezed()) fold(true);           // the card took the story's room: tuck it to the question strip
    showCard('.rig-msg');
  }
  /* the brief as he read it (case-0 numbers filled in, plain text): the report's "Open the session with" quotes this */
  const briefQ = B => { try { return MP.ui.plain(X.fillText(B.item, 0)); } catch (e) { return ''; } };
  /* help beyond the tip: the brief cannot count as done alone */
  const helpErr = B => (B.usedSetup ? 'took_setup' : B.hint >= 2 ? 'took_hint' : null);
  function record(B, ok, more) {
    if (B.recorded) return;
    const help = helpErr(B), good = !!ok && !help;
    B.recorded = true; B.ok = good;
    const own = (more && more.err) || (ok ? null : B.firstErr);            // what went wrong in the rig itself, if anything
    const r = { ok: good, ms: B.firstMs || elapsed(B), raw: (more && more.raw) || B.firstRaw, game: 'rig', ref: B.refText, q: briefQ(B) };
    const err = good ? B.firstErr : (own || help);
    if (err) r.err = err;
    if (B.call) r.call = !!B.call.right;
    try { B.sched = MP.sched.record(B.id, 'brief', r); } catch (e) {}
    if (own && help) logNote(B, { raw: help === 'took_setup' ? 'opened the whole setup' : 'opened the first step', err: help });
  }
  /* his rig fails, but would it pass if the unknown meant another quantity of the story? (the ones the brief can compute:
     its `asks` options; for two unknowns, the pair swapped) */
  function otherUnknown(B, ls) {
    const it = B.item;
    if (B.model || B.ineq) return null;
    const alt = f => Object.assign({}, it, { cases: it.cases.map((c, i) => Object.assign({}, c, { sol: f(c, i) })) });
    const passes = b => { try { return !!X.passSolve(b, ls).ok; } catch (e) { return false; } };
    if (B.syms.length === 1) {
      const s = B.syms[0];
      for (const o of it.asks.opts) {
        if (String(o.expr).trim() === s) continue;
        const vals = it.cases.map((c, i) => X.calc(o.expr, Object.assign(X.caseEnv(it, i), c.sol)));
        if (vals.every(v => isFinite(v)) && passes(alt((c, i) => ({ [s]: vals[i] })))) return { as: s + ' = ' + o.label, line: 'As built, your rig finds ' + o.label + '. Here ' + s + ' is “' + it.vars[0].lets[it.vars[0].ok] + '”.' };
      }
      return null;
    }
    if (B.syms.length === 2) {
      const a = B.syms[0], b = B.syms[1];
      if (passes(alt(c => ({ [a]: c.sol[b], [b]: c.sol[a] })))) return { as: a + ' and ' + b + ' swapped', line: 'As built, ' + a + ' and ' + b + ' come out swapped: ' + a + ' is “' + it.vars[0].lets[it.vars[0].ok] + '”.' };
    }
    return null;
  }

  /* ---------- "✗ Not yet": ONE plain hint, from the diagnosis ----------
     The checks run on three sets of numbers, but he only ever sees the brief's own: a story sentence is used only when
     it is about those (test 1); otherwise the engine's plain reason, or a line about what changes. */
  function notYet(B) {
    const res = B.res || {}, it = B.item;
    if (B.other) return B.other.line;
    if (!B.model) {
      const k = B.lets.findIndex((v, j) => v >= 0 && v !== it.vars[j].ok);
      if (k >= 0) { const v = it.vars[k]; return 'Check what ' + v.sym + ' stands for: here it is “' + v.lets[v.ok] + '”, not “' + v.lets[B.lets[k]] + '”.'; }
    }
    if (res.decoys && res.decoys.length) { const f = res.decoys.map(k => chipFace(B, k, 0)); return 'You wired in ' + f.join(' and ') + '. Does this rig need ' + (f.length > 1 ? 'them' : 'it') + '?'; }
    if ((res.kind === 'direction' || res.kind === 'unpinned' || res.kind === 'identity' || res.kind === 'no_solution') && res.reason && !res.solved) return res.reason;
    if (res.kind === 'direction' && res.reason) return res.reason;
    if (res.solved && res.caseIndex === 0) { let m = ''; try { m = it.check(it.cases[0], res.solved); } catch (e) { m = ''; } if (typeof m === 'string' && m) return m; }
    if (res.caseIndex > 0) return 'It fits these numbers, but not when the numbers change. Build each part from what it means.';
    if (res.kind === 'identity') return 'This rig is true for every ' + B.syms.join(' and ') + ': it does not pin anything down.';
    if (res.kind === 'no_solution') return 'No ' + B.syms.join(' and ') + ' can balance this rig.';
    return res.reason || 'This rig does not fit the brief yet.';
  }
  function enter(B, phase) {
    B.phase = phase;
    if (phase === 'payoff') { settle(B); sfx('bank'); }
    renderAll();
    if (phase !== 'build') fitBrief();
  }

  /* what his rig solved, as the ask screen shows it */
  function solveOut(B, res, ls, i, state, env) {
    const it = B.item, sealed = state === 'ok' && i === 0 && (B.crank.due || B.askX);
    const val = v => (sealed ? '<span class="seal">?</span>' : fmt2(v)), eq = v => (!sealed && rough(v) ? '≈' : '=');
    let how = null;
    try { how = X.solveFor(ls, B.syms, env); } catch (e) { how = null; }
    const sol = state === 'ok' ? it.cases[i].sol : (res.solved || (res.kind === 'direction' && how && how.sol) || null);
    if (how && how.boundary !== undefined && (state === 'ok' || res.solved)) {
      const v = B.syms[0], whole = state === 'ok' ? it.cases[i].sol[v] : res.solved[v];
      return '<div class="bo"><i>' + esc(v) + '</i> ' + (how.dir === 'le' ? (how.strict ? '&lt;' : '≤') : (how.strict ? '&gt;' : '≥')) + ' ' + val(how.boundary) + '</div><div class="bo-sub">' + (how.dir === 'le' ? 'most' : 'least') + ': ' + val(whole) + '</div>';
    }
    if (sol) return B.syms.map(v => '<div class="bo"><i>' + esc(v) + '</i> ' + eq(sol[v]) + ' ' + val(sol[v]) + '</div>').join('');
    const who = B.syms.map(v => '<i>' + esc(v) + '</i>').join(', ');
    return '<div class="bo none">' + (res.kind === 'identity' ? 'any ' + who : res.kind === 'no_solution' ? 'no ' + who : res.kind === 'unpinned' ? who + ' not pinned' : 'no output') + '</div>';
  }
  /* ---------- "What does the client want?": he types the number ---------- */
  /* the verdict on a right rig: one line, Glim happy */
  const passStrip = () => '<div class="rig-verdict ok">' + glimHTML('happy') + '<b>✓ Right</b><span>your rig works for every set of numbers</span></div>';
  /* what his rig solved, with the brief's own numbers. At box ≥ 3 it is sealed: he hand-cranks it himself. */
  function solHTML(B) {
    let out = '';
    try { out = solveOut(B, B.res || { ok: true }, lines(B), 0, 'ok', X.caseEnv(B.item, 0)); } catch (e) { out = ''; }
    return '<div class="asks-sol m"><span class="as-k">Your rig, with the brief\'s numbers</span>' + out + '</div>';
  }
  /* his rig with the brief's own numbers, unsolved: he solves it himself (hand-crank, or an ask that is the unknown) */
  const rigHTML = B => '<div class="ck-rig sealed"><span class="ck-seal">' + icon('lock') + 'Your rig</span>' + lines(B).map(l => '<div class="ck-eq m">' + X.pretty(l, { brief: B.item }) + '</div>').join('') +
    (B.askX && !B.crank.due ? '<div class="ck-say">Solve your rig with the brief\'s numbers.</div>' : '') + '</div>';
  function asksHTML(B) {
    const a = B.ask;
    const head = B.crank.due
      ? '<div class="asks-h"><b>Hand-crank it.</b> You know this client: solve your rig with the brief\'s numbers, then answer.</div>'
      : '<div class="asks-h"><b>What does the client want?</b></div>';
    return '<div class="rig-asks">' + passStrip() + (B.decoyNote ? '<div class="asks-note">' + esc(B.decoyNote) + '</div>' : '') +
      (B.crank.due || B.askX ? rigHTML(B) : solHTML(B)) + head +
      '<div class="readout ask-out' + (a.done ? (a.right ? ' hit' : ' miss') : '') + '"></div><div class="asks-fb" aria-live="polite">' + a.fb + '</div></div><div class="ask-pad"></div>';
  }
  /* which story value a typed number is: another `asks` option, or the unknown itself (test 1's numbers) */
  function readTyped(B, buf) {
    const it = B.item, hit = v => isFinite(v) && !!MP.ans.check({ t: 'num', v }, buf).ok;
    const opt = it.asks.opts.findIndex((o, k) => k !== it.asks.ok && hit(askVal(B, 0, k)));
    const sym = B.syms.filter(s => hit(it.cases[0].sol[s]))[0];
    return { opt, sym };
  }
  function mountAsk(B) {
    const a = B.ask, out = q('.ask-out'), fb = q('.asks-fb'), host = q('.ask-pad'); if (!out || !host) return;
    const it = B.item, ok = it.asks.ok, label = it.asks.opts[ok].label;
    const show = () => { out.innerHTML = unitWrap(B, a.buf ? showBuf(a.buf) : '<span class="muted">type the number</span>'); };
    const say = h => { a.fb = h; if (fb) { fb.innerHTML = h; layout(); try { fb.scrollIntoView({ block: 'nearest' }); } catch (e) {} } };
    const shake = () => { out.classList.remove('miss'); void out.offsetWidth; out.classList.add('miss'); };
    show();
    if (a.done) return;
    G.pad = MP.ui.keypad(host, { onKey: k => {
      if (a.done || B.phase !== 'asks') return;
      if (k !== 'enter') { a.buf = typeKey(a.buf, k); out.classList.remove('miss'); show(); sfx('tick'); return; }
      if (!a.buf) return;
      const got = MP.ans.check({ t: 'num', v: B.askWant }, a.buf);
      if (!got.ok && got.bad) { shake(); say('<div class="ak-note">The client cannot read that as a number.</div>'); return; }
      a.tries++;
      const right = !!got.ok, seen = right ? { opt: -1 } : readTyped(B, a.buf);
      const what = seen.opt >= 0 ? it.asks.opts[seen.opt].label : seen.sym ? seen.sym : '';
      const err = right ? null : seen.sym ? 'answered_x' : 'wrong_ask';
      const rawAns = a.buf.replace(/-/g, '−') + (what ? ' (' + what + ')' : '');
      if (B.askFirst === null) {
        B.askFirst = right;
        if (!B.recorded) record(B, B.firstPassed && right, right ? null : { err, raw: B.firstRaw + ' → answered "' + rawAns + '"' });
        else if (!right) logNote(B, { raw: 'answered "' + rawAns + '"', err });
      } else if (!right) logNote(B, { raw: 'answered "' + rawAns + '"', err });
      if (B.crank.due) logNote(B, { ok: right, raw: 'crank ' + a.buf, err: right ? undefined : 'crank_miss' });
      if (right) {
        a.done = true; a.right = true; B.askDone = true; B.crank.done = true; B.crank.right = true; B.crank.tries = a.tries;
        out.classList.add('hit'); sfx('ok'); face('happy');
        say('<div class="ak-yes">The client gets ' + esc(label) + ': <b>' + esc(askShow(B, ok, B.askWant)) + '</b></div>');
        G.afterAsk = later(() => askOn(B), 1100);
        return;
      }
      B.askMiss++; sfx('no'); shake(); face('oops');
      if (a.tries >= 2) {                                       // two misses: the rig says it, and the brief moves on
        a.done = true; B.askDone = true; B.crank.done = true; B.crank.right = false; B.crank.tries = a.tries;
        if (G.pad) { G.pad.destroy(); G.pad = null; }
        say('<div class="bf"><div class="bf-main">The client wanted ' + esc(label) + ': <b>' + esc(askShow(B, ok, B.askWant)) + '</b>.</div><div class="bf-extra">' + (B.askX ? 'Your rig is right: that is what it solves to with the brief\'s numbers.' : 'Read the last line of the brief first, every time.') + '</div></div>' +
          '<button type="button" class="btn go ak-on" data-act="askon">On to the bolts</button>');
        return;
      }
      const why = seen.opt >= 0 ? esc(askShow(B, seen.opt, askVal(B, 0, seen.opt))) + ' is ' + esc(what) + '. Your rig gives that too, but read the last line of the brief again.'
        : seen.sym ? (B.crank.due ? 'That is ' : 'That is your ') + '<i>' + esc(seen.sym) + '</i>. Is ' + (B.syms.length > 1 ? 'that' : '<i>' + esc(seen.sym) + '</i>') + ' what the client asked for? Read the last line again.'
          : B.crank.due ? 'Not what the rig gets. Turn the handle once more: one more try.'
          : B.askX ? 'Not what your rig solves to. Work it through once more: one more try.' : 'Not what the client asked. Read the last line of the brief again: one more try.';
      a.buf = ''; show();
      say('<div class="bf"><div class="bf-main">' + why + '</div></div>');
    } });
  }
  function askOn(B) {
    if (!G || G.B !== B || B.phase !== 'asks' || !B.askDone) return;
    clearTimeout(G.afterAsk);
    enter(B, 'payoff');
  }

  /* ---------- hand-crank (box ≥ 3): solve the printed numbers himself ---------- */
  function crankHTML(B) {
    const it = B.item;
    const ask = B.model ? 'With the brief\'s own numbers: <b>' + esc(it.target.fn || 'f') + '(' + esc(argText(B, B.crank.at)) + ') = ?</b>' : '<b>' + fillPart(B, B.split.question) + '</b>';
    const eqs = lines(B).map(l => '<div class="ck-eq">' + (B.model ? B.fnHtml + ' = ' : '') + X.pretty(l, { brief: it }) + '</div>').join('');
    return '<div class="rig-crank">' + passStrip() + '<div class="asks-h"><b>Hand-crank it.</b> You know this client: this time you turn the handle.</div>' +
      '<div class="ck-rig">' + eqs + '</div><div class="asks-q">' + ask + '</div>' +
      '<div class="readout ck-out"></div><div class="ck-note" aria-live="polite"></div><div class="ck-pad"></div></div>';
  }
  function mountCrank(B) {
    const out = q('.ck-out'), note = q('.ck-note'), host = q('.ck-pad'); if (!out || !host) return;
    const c = B.crank;
    const show = () => { out.innerHTML = c.buf ? showBuf(c.buf) : '<span class="muted">type the answer</span>'; };
    show();
    G.pad = MP.ui.keypad(host, { onKey: k => {
      if (c.done) return;
      if (k !== 'enter') { c.buf = typeKey(c.buf, k); out.classList.remove('miss'); show(); sfx('tick'); return; }
      if (!c.buf) return;
      const got = MP.ans.check({ t: 'num', v: c.want }, c.buf);
      if (!got.ok && got.bad) { out.classList.remove('miss'); void out.offsetWidth; out.classList.add('miss'); note.textContent = 'The rig cannot read that as a number.'; return; }
      c.tries++;
      logNote(B, { ok: !!got.ok, raw: 'crank ' + c.buf, err: got.ok ? undefined : 'crank_miss' });
      if (got.ok) { c.done = true; c.right = true; out.classList.add('hit'); note.textContent = 'Matches the rig.'; sfx('ok'); face('happy'); G.afterCrank = later(() => crankOn(B), 800); return; }
      sfx('no'); out.classList.remove('miss'); void out.offsetWidth; out.classList.add('miss'); face('oops');
      if (c.tries >= 2) { c.done = true; c.right = false; note.textContent = 'The rig gets ' + wantShow(B) + '.'; G.afterCrank = later(() => crankOn(B), 1700); return; }
      c.buf = ''; show(); note.textContent = 'Not what the rig gets. One more turn.';
    } });
  }
  function crankOn(B) {
    if (!G || G.B !== B || B.phase !== 'crank' || !B.crank.done) return;
    clearTimeout(G.afterCrank);
    enter(B, 'payoff');
  }

  /* ---------- bolts ---------- */
  function settle(B) {
    if (B.pay) return;
    const fixes = B.fails + B.askMiss;
    let base = fixes === 0 ? 3 : fixes === 1 ? 2 : 1, call = 0, gold = 0;
    if (B.usedSetup) base = 1;
    else {
      call = B.call && B.call.right && B.firstPassed && B.askFirst !== false ? 1 : 0;      // a guess pays only beside a clean rig
      gold = B.gold ? 1 : 0;                                                                 // a returning client pays +1
      if (B.hint >= 2) { base = Math.min(base, 2); gold = Math.min(gold, 2 - base); call = Math.min(call, 2 - base - gold); }   // a hint: 2 bolts at most
    }
    B.pay = { base, call, gold, total: base + call + gold, fixes };
    if (!B.recorded) record(B, false);                           // cannot happen; keeps the one-record rule safe
    G.bolts += B.pay.total;
    G.done[G.idx] = { id: B.id, client: B.item.client || 'Client', bolts: B.pay.total, fixes, ok: B.ok, setup: B.usedSetup, hint: !B.usedSetup && B.hint >= 2 };
  }
  function payoffHTML(B) {
    const it = B.item, p = B.pay, last = G.idx + 1 >= G.units.length;
    const helped = B.usedSetup || B.hint >= 2;
    const head = B.usedSetup ? 'Built from the plans.' : B.hint >= 2 ? 'Built with a hint.' : p.fixes === 0 ? 'Clean rig. First Run.' : p.fixes === 1 ? 'One fix, and it runs.' : 'It runs.';
    let slots = '';
    for (let i = 0; i < 3; i++) slots += '<span class="pb' + (i < p.base ? ' got' : '') + '" style="--i:' + i + '">' + BOLT + '</span>';
    let extra = '';
    if (p.gold) extra += '<span class="pb got bonus" style="--i:3">' + BOLT + '<small>returning client</small></span>';
    if (p.call) extra += '<span class="pb got bonus" style="--i:' + (p.gold ? 4 : 3) + '">' + BOLT + '<small>guessed it</small></span>';
    const notes = [];
    if (!B.model) notes.push('<span class="pn-k">The client gets</span> ' + esc(it.asks.opts[it.asks.ok].label) + ' = <b>' + esc(wantShow(B)) + '</b>');
    if (G.run) notes.push('<span class="pn-k">The pot</span> <b>+' + p.total * 10 + '</b> (' + p.total + (p.total === 1 ? ' bolt' : ' bolts') + ' × 10)');
    if (helped) notes.push(B.usedSetup ? 'You opened the whole setup: this brief pays 1 bolt.' : 'You took the first step as a hint: 2 bolts at most.');
    if (B.call) {
      const said = esc(String(B.call.raw).replace(/-/g, '−'));
      notes.push(!B.call.right ? 'You guessed ' + said + '. The rig says ' + esc(wantShow(B)) + '.'
        : p.call ? 'You guessed ' + said + ' and the rig agrees: <b>+1</b>'
          : !B.firstPassed ? 'You guessed ' + said + '. Right number, but the rig needed a fix: no bonus.'
            : B.askFirst === false ? 'You guessed ' + said + '. Right number, but the first answer you typed was not: no bonus.'
            : 'You guessed ' + said + ': right number. No bonus on a brief built with help.');
    }
    if (B.decoyNote) notes.push(esc(B.decoyNote));
    if (B.crank.due && B.crank.done) notes.push(B.crank.right ? 'Hand-cranked: matches the rig.' : 'Hand-crank: the rig gets ' + esc(wantShow(B)) + '.');
    if (!B.model) {
      const k = B.lets.findIndex((v, j) => v >= 0 && v !== it.vars[j].ok);
      if (k >= 0) notes.push('Your rig works with ' + esc(it.vars[k].sym) + ' = ' + esc(it.vars[k].lets[it.vars[k].ok]) + ' (you named it “' + esc(it.vars[k].lets[B.lets[k]]) + '”).');
    }
    const why = '<div class="pw' + (B.whyOpen ? ' on' : '') + '">' + (it.why || []).map(w => '<div class="rh-line">' + esc(w) + '</div>').join('') + '</div>';
    return '<div class="rig-pay"><div class="pay-h">' + glimHTML(helped || p.fixes > 1 ? 'cool' : 'happy', 'hop') + '<span>' + head + '</span></div><div class="pay-bolts"><span class="pay-main">' + slots + '</span>' + extra + '<b class="pay-n">+' + p.total + '</b></div>' +
      '<div class="pay-notes">' + notes.map(n => '<div>' + n + '</div>').join('') + '</div>' +
      '<button type="button" class="pay-why" data-act="why" aria-expanded="' + (B.whyOpen ? 'true' : 'false') + '">' + (B.whyOpen ? 'Hide the setup' : 'See the worked setup') + '</button>' + why + '</div>' +
      '<button type="button" class="btn go pay-next" data-act="next">' + (last ? (G.run ? 'Finish the job' : 'Finish the shift') : 'Next brief') + '</button>';
  }

  /* =====================================================================================
     SHIFT: start, next brief, end
     ===================================================================================== */
  function nextBrief() {
    if (!G) return;
    closeSheet();
    for (;;) {
      G.idx++;
      if (G.idx >= G.units.length) return endShift();
      const B = makeBrief(G.units[G.idx]);
      if (B) { G.B = B; break; }
      G.done[G.idx] = null;                                    // a generator that gave nothing: move on, never a fallback item
    }
    const B = G.B;
    try {
      B.coach = !MP.store.setting('rigCoached');                               // first brief ever: one card, gone as soon as he starts
      if (B.model && !MP.store.setting('rigModelSeen')) { B.explain = true; keep('rigModelSeen', true); }
    } catch (e) {}
    buildScreen(); autoTuck();
    if (G.idx > 0) sfx('tick');
  }
  function endShift() {
    const done = G.done.filter(Boolean);
    G.B = null; G.ended = true;
    if (G.pad) { G.pad.destroy(); G.pad = null; }
    if (!done.length) return emptyScreen();
    const result = {
      score: G.bolts, n: done.length, ok: done.filter(d => d.ok).length, secs: Math.round(active() / 1000),
      lines: done.map(d => esc(d.client) + ': ' + (d.setup ? 'built from the plans' : d.hint ? 'built with a hint' : d.fixes ? d.fixes + (d.fixes === 1 ? ' fix' : ' fixes') : '✓ first Run') + ' · ' + d.bolts + (d.bolts === 1 ? ' bolt' : ' bolts')),
      misses: done.filter(d => !d.ok).map(d => ({ id: d.id, form: 'brief' }))
    };
    if (G.run) result.pot = G.run.pot + G.bolts * 10;
    G.result = result;
    let s = null;
    try { s = typeof G.opts.bank === 'function' ? G.opts.bank(result) : null; } catch (e) { s = null; }
    const rows = done.map(d => { const clean1 = !(d.fixes || d.setup || d.hint);
      return '<li><span class="er-i">' + icon(clean1 ? 'star' : 'vial') + '</span><span class="er-c">' + esc(d.client) + '<small class="er-s ' + (clean1 ? 'ok' : 'fx') + '">' + (d.setup ? 'from the plans' : d.hint ? 'with a hint' : d.fixes ? d.fixes + (d.fixes === 1 ? ' fix' : ' fixes') : 'first Run') + '</small></span><span class="er-b">' + BOLT + d.bolts + '</span></li>'; }).join('');
    const clean = done.filter(d => !d.fixes && !d.setup && !d.hint).length;
    const s2 = G.scr;
    s2.className = 'screen rig rig-endscr'; s2.dataset.phase = 'end';
    const word = G.bolts === 1 ? 'bolt' : 'bolts';
    const sub = (clean === done.length ? 'Every rig ran first time.' : clean ? clean + ' of ' + done.length + ' rigs ran first time.' : 'Every rig runs now. That is the job.') + (s && s.gained ? ' <b>+' + s.gained + ' Rep</b>' : '');
    /* the hub's summary look: an outlined title on the sky, Glim on a cream card with the big number, the lines, a grape dock */
    const big = G.run
      ? '<p class="end-big end-potline">' + icon('coin') + '<small>Pot</small><b>' + X.group(String(result.pot)) + '</b><em>+' + G.bolts * 10 + '</em></p>' +
        '<p class="end-gain">' + X.group(String(G.run.pot)) + ' + <b>' + G.bolts + '</b> ' + word + ' × 10</p>'
      : '<p class="end-big">' + BOLT + '<b>' + G.bolts + '</b><small>' + word + '</small></p>';
    s2.innerHTML = '<div class="end-mid"><h2 class="ol end-k">' + (G.run ? 'Boss job done' : 'Shift done') + '</h2>' +
      '<div class="card end-sum"><span class="end-glim hop">' + glimHTML('happy') + '</span>' + big + '<p class="end-sub">' + sub + '</p></div>' +
      (s && s.rankUp && s.rank ? '<div class="card end-rank"><span class="pill gold">Rank up</span> <b>' + esc(s.rank.title || '') + '</b></div>' : '') +
      '<ul class="card end-rows">' + rows + '</ul></div>' +
      '<div class="end-cta">' + (G.run ? '<button type="button" class="btn go" data-act="done">Carry ' + X.group(String(result.pot)) + ' on</button>'
        : '<button type="button" class="btn go" data-act="done">Done</button><button type="button" class="end-quiet" data-act="again">Again</button>') + '</div>';
    sfx('win');
  }
  function emptyScreen() {
    G.ended = true; G.result = null;
    if (G.run) G.result = { score: 0, n: 0, ok: 0, secs: 0, lines: [], misses: [], pot: G.run.pot };   // nothing to build: the pot carries on untouched
    const s = G.scr;
    s.className = 'screen rig rig-endscr'; s.dataset.phase = 'end';
    s.innerHTML = '<div class="end-mid"><h2 class="ol end-k">No clients today</h2><div class="card end-sum"><span class="end-glim">' + glimHTML('cool') + '</span><p class="end-sub">There is no brief unlocked yet. Come back after a sortie.</p></div></div>' +
      '<div class="end-cta"><button type="button" class="btn go" data-act="done">Back</button></div>';
  }
  function leave(withResult) {
    if (!G) return;
    const o = G.opts, r = withResult ? G.result : undefined;
    if (typeof o.onDone === 'function') o.onDone(r || undefined); else MP.go('hub');
  }
  function quit(btn) {
    if (!G) return;
    if (btn && !btn.classList.contains('arm')) {
      btn.classList.add('arm'); btn.textContent = 'Leave?';
      later(() => { if (btn.isConnected) { btn.classList.remove('arm'); btn.innerHTML = X_ICON(); } }, 2600);
      return;
    }
    leave(false);
  }

  /* =====================================================================================
     COACH: first brief ever, one card above the tray; it goes away the moment he starts to build
     ===================================================================================== */
  function coachHTML(B) {
    if (!B.coach) return '';
    const first = B.model ? '<b>' + B.fnHtml + ' =</b> is on the rail already' : '<b>Name ' + esc(B.syms.join(' and ')) + '</b>';
    return '<div class="rig-coach"><button type="button" class="rc-x" data-act="coachx" aria-label="close">✕</button><div class="rc-k">Your first rig</div>' +
      '<ol><li>' + first + '</li><li><b>Build it</b> from the tiles</li><li><b>Run</b> checks it</li></ol></div>';
  }
  function coachOff() {
    const B = G && G.B; if (!B || !B.coach) return;
    B.coach = false; keep('rigCoached', true);
    const c = q('.rig-coach'); if (c && c.parentNode) c.parentNode.removeChild(c);
    layout();
  }

  /* =====================================================================================
     INPUT
     ===================================================================================== */
  function onClick(e) {
    if (!G) return;
    const a = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (coveredTap(e, a)) return;
    if (!a || !G.scr.contains(a)) return;
    const d = a.dataset, B = G.B;
    switch (d.act) {
      case 'noop': return;
      case 'coachx': return coachOff();
      case 'sheetclose': return closeSheet();
      case 'letpick': return pickLet(Number(d.k), Number(d.o));
      case 'quit': return quit(a);
      case 'done': return leave(true);
      case 'again': {
        /* a caller's onDone (the run summary's "one more") still hears about every shift: the scores are added up */
        const o = G.opts, r1 = G.result, nx = o.mode === 'free' && o.n ? { mode: 'free', n: o.n } : { mode: 'free' };
        if (typeof o.onDone === 'function' && o.mode === 'free') nx.onDone = r2 => o.onDone(r2 ? Object.assign({}, r2, { score: ((r1 && r1.score) || 0) + (r2.score || 0) }) : r1);
        return MP.go('rig', nx);
      }
    }
    if (!B) return;
    switch (d.act) {
      case 'tile': return tapTile(Number(d.i));
      case 'back': return back();
      case 'rm': return removeTile(Number(d.r), Number(d.j));
      case 'rail': return setRail(Number(d.r));
      case 'run': return run();
      case 'let': return openLet(Number(d.k));
      case 'call': return openCall();
      case 'fold': return fold();
      case 'stuck': return stuck(false);
      case 'hintmore': return stuck(true);
      case 'hintchip': return hintChip(d.chip);
      case 'hintclose': B.hintOpen = false; renderHint(); layout(); return;
      case 'stadd': return addStep();
      case 'steppick': return addStep(Number(d.k));
      case 'stcheck': return checkStep(Number(d.n));
      case 'stchip': return useStep(Number(d.n));
      case 'stdel': return delStep(Number(d.n));
      case 'strow': return focusStep(Number(d.n));
      case 'strm': return rmStepTile(Number(d.n), Number(d.j));
      case 'askon': return askOn(B);
      case 'probe': return showProbe(B);
      case 'why': {
        B.whyOpen = !B.whyOpen;
        const pw = q('.pw'); if (pw) pw.classList.toggle('on', B.whyOpen);
        a.textContent = B.whyOpen ? 'Hide the setup' : 'See the worked setup'; a.setAttribute('aria-expanded', B.whyOpen ? 'true' : 'false');
        layout(); return;
      }
      case 'next': if (B.phase === 'payoff') nextBrief(); return;
    }
  }
  function onKey(e) {
    if (!G || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const k = e.key, stop = () => { e.preventDefault(); };
    if (G.sheet) {
      if (k === 'Escape' || (G.sheet.kind === 'probe' && (k === 'Enter' || k === ' '))) { stop(); closeSheet(); }
      else if (G.sheet.kind === 'let' && /^[1-9]$/.test(k) && Number(k) <= G.sheet.n) { stop(); pickLet(G.sheet.k, Number(k) - 1); }
      else if (G.sheet.kind === 'step' && /^[1-9]$/.test(k) && Number(k) <= G.sheet.left.length) { stop(); addStep(G.sheet.left[Number(k) - 1]); }
      return;
    }
    if (G.pad) return;                                          // the keypad owns the keys
    if (G.ended) { if (k === 'Enter') { stop(); leave(true); } return; }
    const B = G.B; if (!B) return;
    if (B.phase === 'build') {
      const find = (kind, tok) => B.tiles.filter(t => t.kind === kind && t.tok === tok)[0];
      let t = null;
      if (/^[1-9]$/.test(k)) t = B.tiles.filter(x => x.hot === k)[0];
      else if (k === 'Enter') { stop(); return B.focus != null && B.rows[B.focus] ? checkStep(B.focus) : run(); }
      else if (k === 'Backspace' || k === 'Delete') { stop(); return back(); }
      else if (k === 'Tab' || k === 'ArrowDown' || k === 'ArrowUp') { if (B.rails.length > 1) { stop(); setRail((B.active + (k === 'ArrowUp' ? B.rails.length - 1 : 1)) % B.rails.length); } return; }
      else if (k === '=') {
        const r = B.rails[B.active], last = r[r.length - 1], merged = last && last.kind === 'rel' && (last.tok === '<' || last.tok === '>') ? find('rel', last.tok + '=') : null;
        if (merged) { stop(); r[r.length - 1] = merged; sfx('tick'); clearMsg(); return renderRails(); }
        t = find('rel', '=');
      }
      else if (k === '<' || k === '>') t = find('rel', k);
      else if (k === '≤' || k === '≥') t = find('rel', k === '≤' ? '<=' : '>=');
      else if ('+-*/^()'.indexOf(k) >= 0 && k.length === 1) t = find('op', k);
      else if (k === '−' || k === '×' || k === '÷') t = find('op', k === '−' ? '-' : k === '×' ? '*' : '/');
      else if (/^[a-zA-Z]$/.test(k)) t = find('var', k) || B.tiles.filter(x => x.kind === 'var' && String(x.tok).toLowerCase() === k.toLowerCase())[0];
      if (t) { stop(); tapTile(t.i); }
      return;
    }
    if (B.phase === 'asks') {
      if (B.askDone && (k === 'Enter' || k === ' ')) { stop(); askOn(B); }
      return;
    }
    if (B.phase === 'payoff' && k === 'Enter') { stop(); nextBrief(); }
  }
  function onResize() { if (!G) return; if (G.B) { if (G.B.collapsed && G.B.mini && !G.B.ctx) { G.B.mini = false; renderBrief(); } layout(); autoTuck(); } }

  /* =====================================================================================
     MOUNT
     ===================================================================================== */
  function mount(rootEl, opts) {
    unmount();
    opts = opts || {};
    let planned = 0;
    if (opts.mode === 'today' && !Number(opts.n)) { try { planned = MP.sched.plan ? MP.sched.plan().briefs : 0; } catch (e) { planned = 0; } }
    const n = U.clamp(Math.round(Number(opts.n)) || planned || (opts.mode === 'today' ? 3 : 4), 1, 12);
    const scr = el('div', 'screen rig');
    rootEl.appendChild(scr);
    if (MP.fig && MP.fig.css && !doc.getElementById('fig-css')) { const st = doc.createElement('style'); st.id = 'fig-css'; st.textContent = MP.fig.css; doc.head.appendChild(st); }
    /* today: the run's boss job. The pot carried in grows by 10 per bolt. */
    const run = opts.mode === 'today' && opts.run && typeof opts.run === 'object' ? { act: opts.run.act, of: opts.run.of, pot: Math.max(0, Math.round(Number(opts.run.pot) || 0)) } : null;
    G = { scr, opts, n, run, units: [], idx: -1, B: null, done: [], bolts: 0, acc: 0, since: doc.hidden ? null : now(), timers: [], pad: null, sheet: null, ended: false, result: null };
    scr.addEventListener('click', onClick);
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('visibilitychange', onVis);
    root.addEventListener('resize', onResize);
    let units = [];
    const done = (opts && opts.mode === 'today' && opts.resume && Array.isArray(opts.resume.done) ? opts.resume.done.filter(x => typeof x === 'string') : []);   // opts.resume: briefs already recorded before a reload
    try { units = MP.sched.next('brief', Math.max(1, n - done.length), { exclude: done }) || []; } catch (e) { units = []; }
    G.units = units.filter(u => u && typeof u.id === 'string');
    if (!G.units.length) return emptyScreen();
    const mine = G;
    MP.ui.intro(G.units, () => { if (G === mine && G.idx < 0) nextBrief(); });
  }
  function unmount() {
    if (!G) return;
    const g = G; G = null;
    g.timers.forEach(clearTimeout);
    if (g.pad) g.pad.destroy();
    if (g.sheet && g.sheet.pad) g.sheet.pad.destroy();
    doc.removeEventListener('keydown', onKey);
    doc.removeEventListener('visibilitychange', onVis);
    root.removeEventListener('resize', onResize);
    if (g.scr) g.scr.removeEventListener('click', onClick);
  }

  MP.game({ id: 'rig', name: 'Rig', blurb: 'Build the machine once. Never compute.', mount, unmount });
})(typeof window !== 'undefined' ? window : globalThis);
