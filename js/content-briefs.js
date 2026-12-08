/* OUTPOST briefs: the word problems of the Rig. He reads a brief, picks what x stands for, builds the
   equation (or model) from tiles, and the machine tests it on three number sets. Needs kit.js, expr.js, skills.js.

   ============================ THE CONTRACT (game-rig.js reads this) ============================
   A brief item is what SPEC 4.3 describes, with these points made exact:

   TEXT AND CHIPS
   - `text` is plain text with {name} placeholders. Every number in the story is a placeholder, and every placeholder
     is a key of `chips`. Nothing else in the text is a number.
   - The value of chip `name` in case i is `cases[i][name]` (always a number). Case 0 is the one printed.
   - What a chip LOOKS like, in the text and on its tray tile, is  MP.expr.chipLabel(chips[name], cases[i][name], i):
       chips.fee  = {fmt:'R$'}          → "R$5", "R$2.50"                      (MP.fmt.money)
       chips.p    = {fmt:'%'}           → "15%".  ITS VALUE IS THE FRACTION 0.15, so the multiplier is built as ( 1 − p ).
       chips.n    = {}                  → "30", "2.5"                          (MP.fmt.num)
       chips.k    = {word:'twice'}      → "twice". A number word: the chip's value is 2, its face is the word.
       chips.k    = {word:'twice', words:['twice','three times','twice']}   → when the value changes between cases:
                                          `words[i]` is the face in case i, and `word` always equals words[0].
   - THREE KINDS OF CHIP, told apart by two flags:
       (no flag)            in the text AND a tray tile. The normal case.
       `tile:false`         in the text, but NO tray tile and not allowed on a rail (the engine answers kind 'parse').
                            Used for the percent of tier ≥ 2 percent briefs: the text says "15% off", he may not build with it.
       `mult:true`          a tray tile that is NOT in the text: a ready-made multiplier (0.85, 0.15, 1.15 …), face =
                            MP.fmt.num(value), a different value in each case. One of them is right; the others are the
                            classic wrong multipliers. They sit last in `chips`, already shuffled: show them in key order.
     So: text placeholders = chips without `mult`; tray tiles = chips without `tile:false`, then the unknowns, then `consts`.
   - `decoy:true` marks a story number the rig does not need (it looks like any other chip; MP.expr.usesDecoy reports it).
   - MP.expr.fillText(brief, i, wrap) does the substitution; pass wrap(name, label, def) to get chip spans.
   - The LAST sentence of `text` is the question (solve) or the instruction (model): MP.expr.splitText(text).
   - `consts` are plain-number tiles (1, 2, 60, 100 …) shown as written. No two tiles of a brief ever look alike.

   UNKNOWNS, CASES, MODEL
   - `vars[i] = {sym, lets:[…], ok, whole?}`: 3 options at tier 1, 4 from tier 2. Two-unknown briefs give both vars the
     SAME option list in the same order with different `ok`. `whole:true` = the answer is a whole number (tickets, ages).
   - `cases` has exactly 3 entries: chip values plus `sol:{sym: value}`. `model` is the reference line(s) as strings;
     one rail per entry of `model`.
   - Inequality briefs (model uses <= or >=): `sol` is the whole-number answer the client wants (greatest / least).
   - `asks = {opts:[{label, expr, fmt}×3], ok}`: expr is evaluated with the case's chips and sol
     (MP.expr.calc(expr, Object.assign(MP.expr.caseEnv(brief, i), brief.cases[i].sol))). That value for case 0 is also
     what "Call it" and the hand-crank should compare against.
     `fmt` says how to print that value: MP.expr.fmtValue(value, fmt). 'R$' → "R$67.50"; any other string is a SUFFIX
     written as given (' km' → "21 km", ' tickets', ' years', '%' → "35%": here % is only a suffix, the value is
     already a percent number); '' → the bare number (a pure number, a multiplier).
   - `check(case, solved)` → one or two short sentences in story terms. `solved` is exactly what MP.expr.passSolve /
     passModel returns (never call it with null: show the engine's `reason` instead). If his value is impossible in
     the story (a negative age, half a ticket, more pulp than drink) the sentence says so instead of doing the sums.
   - `why` is 2–4 short lines of worked setup, written with case-0 numbers.
   - HELPER LINES (optional, solve briefs with in-between amounts): `steps = [{label, expr, story}]`.
     label: a short story name, case-0 numbers ("Caio's aunt now", "Caio in 12 years"). expr: that amount from the
     chips and the unknowns, buildable from the tray (only tile chips, the unknowns and `consts`). story(case) → the
     same amount worked out another way from the story (the checks compare it with expr at case.sol).
     `via` = the reference model written with the steps: '[1] + [2] = sum' ([i] = steps[i] in brackets). The Rig
     judges a helper row by equivalence (MP.expr.equiv), never by form; a right row becomes a chip for the final rail.

   kind:'model'
   - No vars / asks / sol. `target = {fn:'V', var:'t', label, expr, samples}`; the rail starts with `fn(var) =`.
   - SEVERAL INPUT LETTERS (alg.rearrange): `target.vars = ['P','L']` lists them all (`target.var` is the first, kept for
     old code). Every one of them is a tray tile; the rail starts with `W(P, L) =`. Use MP.expr.modelVars(brief).
   - A sample is one test input: a number when there is one input letter, an array aligned with target.vars when
     there are several ([30, 8] means P = 30, L = 8). A case may carry its own list (cases[i].samples), else
     target.samples applies: MP.expr.samplesOf(brief, i). Evaluate at a sample with MP.expr.sampleEnv(brief, i, sample).
     In alg.rearrange the formula's own numbers are chips with the same value in all 3 cases (or there are no chips at
     all), and the three cases differ only in their sample points (2 per case). Its instruction reads "Build W, the
     width, from P and L." (no brackets in the text); the case card shows the sample's input values (P = 30, L = 8).
   - `check(case, solved)` gets solved = {[input letter]: value, …, out: his output, want: the right output}.

   WHAT IS HERE (52 generators; `key` in brackets; | separates variants one generator can deal)
     alg.translate        t1 [translate.less_than | translate.more_than]   t3 [translate.sum_times | translate.diff_times]
     alg.fee_rate         t1 [fee_rate.ride]   t2 [fee_rate.tip]   t3 [fee_rate.plans]
     alg.linear_model     t1 [linear_model.drain]   t2 [linear_model.grow]   t3 [linear_model.two_readings]      (all kind:'model')
     alg.linear_zero      t1 [linear_zero.empty]   t2 [linear_zero.level]   t3 [linear_zero.two_readings]
     alg.ages             t1 [ages.sum]   t2 [ages.in_n_sum]   t3 [ages.times_less | ages.times_more]   t4 [ages.ago]
     alg.consecutive      t1 [consecutive.three]   t2 [consecutive.four]
     alg.sys_words        t1 [sys_words.sum_diff]   t3 [sys_words.tickets]   t3 [sys_words.revenue]              (two rails)
     alg.ineq_words       t1 [ineq_words.simple]   t3 [ineq_words.budget_fee]   t3 [ineq_words.at_least]
     alg.rearrange        t1 [rearrange.product]   t2 [rearrange.linear | .perimeter | .accel | .density]
                          t3 [rearrange.trapezium | rearrange.mean]                                              (all 'model', several inputs)
     adv.quad_words       t1 [quad.rect | quad.numbers]   t2 [quad.frame]   t3 [quad.border | quad.times]        (one unknown, nonlinear)
     psd.pct_change_words t1 [pct_change.off]   t2 [pct_change.rise]*   t3 [pct_change.what_pct]
     psd.pct_reverse      t1 [pct_reverse.sale]   t2 [pct_reverse.rise]*
     psd.pct_successive   t1 [pct_successive.up_down]   t2 [pct_successive.twice_off]*   (both 'model')   t3 [pct_successive.undo]*
     psd.ratio_share      t1 [ratio_share.split]   t2 [ratio_share.diff]
     psd.rate_units       t1 [rate_units.per_secs]   t2 [rate_units.awkward]   t3 [rate_units.km]
     psd.mean_missing     t1 [mean_missing.next]   t2 [mean_missing.target]
     psd.mixture          t1 [mixture.pure]   t3 [mixture.add]
     adv.exp_model        t1 [exp_model.times]   t2 [exp_model.percent_up | exp_model.percent_down]*   t3 [exp_model.period]   (all 'model')
     geo.perimeter_words  t1 [perimeter.square | perimeter.triangle]   t2 [perimeter.longer]   t3 [perimeter.times | perimeter.path]
     * = the percent is text-only (`tile:false`) and the tray carries multiplier tiles (`mult:true`).
   Tiers follow SPEC 4.3 (1 friendly, no decoy · 2 one decoy + awkward numbers · 3 two unknowns / inequality / brackets ·
   4 long text), except that every skill also has a friendly tier-1 way in, even where its structure is "tier 3" by nature
   (sys_words.sum_diff has two unknowns; ineq_words.simple is an inequality), and alg.rearrange has no decoys.
   A decoy is always an amount from inside the story (a tip, a deposit, last month's figure, a goal), never a stray fact.

   EXTRA FIELDS (not in SPEC 4.3)
   - `key`: stable name of the generator variant ('fee_rate.tip'), for logs, the report and tools/checks-briefs.js.
   - chips: `tile:false`, `mult:true`, `words`.   asks.opts[i]: `fmt`.   vars[i]: `whole`.
   - target: `fn`, `vars`.   cases[i]: `samples`.
   ================================================================================================ */
(function (root) {
  'use strict';
  const MP = root.MP, U = MP.util, F = MP.fmt;
  const ri = U.ri, pick = U.pick, shuffle = U.shuffle, round = U.round;

  /* ---------- small helpers ---------- */
  const r2 = x => round(x, 2);
  const big = x => { const e = Math.floor(Math.log10(Math.abs(x))); return 'about ' + F.num(round(x / Math.pow(10, e), 1)) + ' × 10^' + e; };
  const grp = s => MP.expr.group(s);                                    // 6165 → 6,165 (display only)
  const nn = x => grp(Math.abs(x) >= 1e9 ? big(x) : x !== 0 && Math.abs(x) < 0.005 ? F.num(Number(x.toPrecision(2))) : F.num(round(x, 2)) === '−0' ? '0' : F.num(round(x, 2)));   // a number for a sentence: ≤ 2 decimals (tiny ones: 2 significant figures), real minus, commas from 1,000
  const rs = x => { const r = r2(x); return (r < 0 ? '−' : '') + (Math.abs(r) >= 1e9 ? 'R$' + big(Math.abs(r)) : grp(F.money(Math.abs(r)))); };   // money for a sentence
  const an = s => (/^(8|11|18)(\D|$)|^8\d/.test(s) ? 'An ' : 'A ');   // "An 8 km ride", "An 11.5 km ride", "A 7 km ride"
  const per = step => (/^[aeiou]|^hour/.test(step) ? 'an ' : 'a ') + step;   // "a minute", "an hour"
  const pc = f => F.num(round(f * 100, 2)) + '%';
  const pl = (k, one, many) => (Math.abs(k) === 1 ? one : (many || one + 's'));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const capL = s => (/^mAh /.test(s) ? s : cap(s));                     // a label: "mAh drained by then" keeps its unit as written
  const eq = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  const dp = (x, d) => eq(x, round(x, d));                              // has at most d decimals
  const f = (v, c0) => (typeof v === 'function' ? v(c0) : v);
  const TIMES = { 2: 'twice', 3: 'three times', 4: 'four times', 5: 'five times' };
  const GROWS = { 2: 'doubles', 3: 'triples' }, GREW = { 2: 'doubled', 3: 'tripled' }, STEP = { 2: 'doubling', 3: 'tripling' };
  const ORD = { 5: '5th', 6: '6th', 7: '7th' };
  const PEOPLE = [
    { n: 'Ana', s: 'she', h: 'her' }, { n: 'Bia', s: 'she', h: 'her' }, { n: 'Duda', s: 'she', h: 'her' }, { n: 'Malu', s: 'she', h: 'her' }, { n: 'Nina', s: 'she', h: 'her' },
    { n: 'Leo', s: 'he', h: 'his' }, { n: 'Caio', s: 'he', h: 'his' }, { n: 'Rafa', s: 'he', h: 'his' }, { n: 'Theo', s: 'he', h: 'his' }, { n: 'Davi', s: 'he', h: 'his' }];
  const two = () => { const a = pick(PEOPLE); let b = pick(PEOPLE); while (b.n === a.n) b = pick(PEOPLE); return [a, b]; };

  /* three different cases from mk(i); mk may return null to say "try again" */
  function three(mk, needSol) {
    const out = [];
    for (let guard = 0; out.length < 3 && guard < 400; guard++) {
      const c = mk(out.length);
      if (!c) continue;
      const numbers = o => JSON.stringify(Object.keys(o).filter(k => k !== 'sol').map(k => o[k]));
      if (out.some(o => numbers(o) === numbers(c) || (needSol && JSON.stringify(o.sol) === JSON.stringify(c.sol)))) continue;
      out.push(c);
    }
    return out.length === 3 ? out : null;
  }
  /* multiplier tiles go last, in a shuffled order, so their place in the tray says nothing */
  function tidy(chips) {
    const keys = Object.keys(chips), out = {};
    keys.filter(k => !chips[k].mult).forEach(k => { out[k] = chips[k]; });
    shuffle(keys.filter(k => chips[k].mult)).forEach(k => { out[k] = chips[k]; });
    return out;
  }
  /* No two tiles may be told apart only by meaning: two chip tiles never show the same face, and a chip tile may show
     the same face as a plain-number tile only when it has that value too ("twice" is a 2 tile next to the 2 of a
     perimeter). Tile faces are MP.expr.chipLabel(…, 'tile'): a number word shows its number.
     The three `asks` options must differ in value in every case. */
  function tilesOK(b, i) {
    const X = MP.expr, c = b.cases[i], seen = {};
    const word = d => d.word != null || !!d.words;
    const chips = Object.keys(b.chips).filter(k => b.chips[k].tile !== false).map(k => ({ face: X.chipLabel(b.chips[k], c[k], i, 'tile'), v: c[k], chip: true, word: word(b.chips[k]) }));
    for (const t of chips.concat((b.consts || []).map(v => ({ face: X.group(F.num(v)), v, chip: false })))) {
      const o = seen[t.face];
      if (o && (o.chip === t.chip || !(o.word || t.word) || !eq(o.v, t.v))) return false;
      if (!o || t.chip) seen[t.face] = t;
    }
    return true;
  }
  /* a plain-number tile that a number-word chip already gives in every case ("Four" houses and the 4 of x + 4) goes */
  function dropConsts(consts, chips, cases) {
    return (consts || []).filter(v => !Object.keys(chips).some(k => (chips[k].word != null || chips[k].words) && cases.every(c => eq(c[k], v))));
  }
  function sound(b) {
    const X = MP.expr;
    if (b.asks) {                     // the asked value changes from case to case: a guessed number can pass one test at most
      const want = [0, 1, 2].map(i => X.calc(b.asks.opts[b.asks.ok].expr, Object.assign(X.caseEnv(b, i), b.cases[i].sol)));
      if (eq(want[0], want[1]) || eq(want[0], want[2]) || eq(want[1], want[2])) return false;
    }
    for (let i = 0; i < 3; i++) {
      const c = b.cases[i], all = Object.keys(b.chips).map(k => X.chipLabel(b.chips[k], c[k], i));
      if (all.some(l => /NaN|undefined|Infinity/.test(l)) || !tilesOK(b, i)) return false;
      if (b.asks) {
        const env = Object.assign(X.caseEnv(b, i), c.sol), vals = b.asks.opts.map(o => X.calc(o.expr, env));
        if (vals.some(v => !isFinite(v))) return false;
        for (let p = 0; p < vals.length; p++) for (let q = p + 1; q < vals.length; q++) if (eq(vals[p], vals[q])) return false;
      }
    }
    return true;
  }
  /* solve({… vars:[{sym, lets, ok?, whole?, neg?, frac?, max?}] …}):
       neg(x, case)  → the sentence when his value is negative          (must say "cannot")
       frac(x, case) → the sentence when a count comes out non-whole    (must say "whole")
       max(x, case)  → a sentence, or null, for any other impossible value
     asks: [[label, expr, fmt], …] with the right one first, or {ok, opts}. */
  function solve(o) {
    let item = null;
    for (let attempt = 0; attempt < 80; attempt++) {
      const cases = three(o.mk, true);
      if (!cases) continue;
      const c0 = cases[0], spec = f(o.vars, c0);
      let order = null;
      const vars = spec.map(v => {
        if (!order || order.length !== v.lets.length) order = shuffle(v.lets.map((_, i) => i));
        const out = { sym: v.sym, lets: order.map(i => v.lets[i]), ok: order.indexOf(v.ok || 0) };
        if (v.whole) out.whole = true;
        return out;
      });
      const a = f(o.asks, c0), ask = Array.isArray(a) ? { ok: 0, opts: a } : a, idx = shuffle(ask.opts.map((_, i) => i));
      const impossible = (c, v) => {
        for (const s of spec) { const x = v[s.sym]; if (s.neg && typeof x === 'number' && x < 0) return s.neg(x, c, v); }
        for (const s of spec) { const x = v[s.sym]; if (s.frac && typeof x === 'number' && isFinite(x) && !eq(x, Math.round(x))) return s.frac(x, c, v); }
        for (const s of spec) { const x = v[s.sym], m = s.max && typeof x === 'number' ? s.max(x, c, v) : null; if (m) return m; }
        return null;
      };
      const chips = tidy(typeof o.chips === 'function' ? o.chips(cases) : o.chips);
      item = { key: o.key, kind: 'solve', client: f(o.client, c0), text: f(o.text, c0), chips,
        consts: dropConsts(o.consts, chips, cases), vars, cases, model: o.model,
        asks: { opts: idx.map(i => ({ label: ask.opts[i][0], expr: ask.opts[i][1], fmt: ask.opts[i][2] || '' })), ok: idx.indexOf(ask.ok || 0) },
        check: (c, v) => impossible(c, v) || o.check(c, v), why: f(o.why, c0) };
      if (o.steps) { item.steps = f(o.steps, c0).map(s => ({ label: s[0], expr: s[1], story: s[2] })); item.via = [].concat(f(o.via, c0)); }
      if (sound(item)) return item;
    }
    return item;
  }
  /* model({… neg?(case, solved) …}): neg = the sentence when his output is below zero and that cannot be */
  function model(o) {
    let item = null;
    for (let attempt = 0; attempt < 80; attempt++) {
      const cases = three(o.mk, false);
      if (!cases) continue;
      const c0 = cases[0];
      const chips = tidy(typeof o.chips === 'function' ? o.chips(cases) : o.chips);
      item = { key: o.key, kind: 'model', client: f(o.client, c0), text: f(o.text, c0), chips,
        consts: dropConsts(o.consts, chips, cases), cases, target: f(o.target, c0),
        check: (c, v) => (o.neg && typeof v.out === 'number' && v.out < 0 ? o.neg(c, v) : o.check(c, v)), why: f(o.why, c0) };
      if (sound(item)) return item;
    }
    return item;
  }
  const reg = {};
  const B = (skill, tier, gen) => { (reg[skill] = reg[skill] || []).push({ tier, gen }); };
  const RS = { fmt: 'R$' }, PCT = { fmt: '%' };
  const SEEN = { fmt: '%', tile: false };                               // a percent he reads but cannot build with
  const MULT = { mult: true };                                          // a ready-made multiplier tile
  const DECOY = { decoy: true }, DECOY_RS = { fmt: 'R$', decoy: true };
  const W = words => ({ word: words[0], words });                       // a number-word chip, one face per case

  /* =====================================================================================
     alg.fee_rate — fixed fee + rate
     ===================================================================================== */
  const RIDES = [
    { client: 'Taxi co-op', b1: 'A taxi charges {fee} to get in. It also charges {rate} per km. A ride cost {total}.', b2: 'A taxi charges {fee} to get in plus {rate} per km. A ride cost {total}.', decoy: 'The rider also tipped {tip}.', q: 'How many km was the ride?',
      x: 'km of the ride', ask: 'how far the taxi went', all: 'what the ride cost', fixed: 'the fee to get in', extra: 'the tip', alone: 'cost of the km alone', unit: 'km', tipChip: DECOY_RS,
      say: (x, cost, total) => `${an(x)}${x} km ride would cost ${cost}. The ride cost ${total}.`,
      f1: [4, 5, 6, 8], r1: [2, 2.5, 3, 3.5], x1: [6, 24], f2: [3.9, 4.5, 5.5, 6.8, 7.2], r2: [1.85, 2.35, 2.75, 3.15, 3.45], x2: [7, 38], tip: [3, 9] },
    { client: 'Scooter hire', b1: 'An e-scooter costs {fee} to unlock. Then it costs {rate} per minute. A ride cost {total}.', b2: 'An e-scooter costs {fee} to unlock plus {rate} per minute. A ride cost {total}.', decoy: 'The rider has {tip} of app credit.', q: 'How many minutes did the ride last?',
      x: 'minutes the ride lasted', ask: 'how long the ride lasted', all: 'what the ride cost', fixed: 'the unlock fee', extra: 'the app credit', alone: 'cost of the minutes alone', unit: 'minutes', tipChip: DECOY_RS,
      say: (x, cost, total) => `${an(x)}${x}-minute ride would cost ${cost}. The app charged ${total}.`,
      f1: [2, 3, 4, 5], r1: [0.5, 0.8, 1.5], x1: [8, 40], f2: [1.9, 2.5, 3.5], r2: [0.35, 0.45, 0.65, 0.85], x2: [9, 47], tip: [30, 60] },
    { client: 'Delivery app', b1: 'A delivery app charges {fee} per order. It also charges {rate} per km. The last delivery cost {total}.', b2: 'A delivery app charges {fee} per order plus {rate} per km. The last delivery cost {total}.', decoy: 'The customer also tipped {tip} in cash.', q: 'How many km was the delivery?',
      x: 'km of the delivery', ask: 'how far the courier rode', all: 'what the delivery cost', fixed: 'the fee per order', extra: 'the tip', alone: 'cost of the km alone', unit: 'km', tipChip: DECOY_RS,
      say: (x, cost, total) => `${an(x)}${x} km delivery would cost ${cost}. The last one cost ${total}.`,
      f1: [3, 4, 6, 7], r1: [1.5, 2, 2.5], x1: [3, 14], f2: [3.9, 4.9, 6.5], r2: [1.35, 1.75, 2.25], x2: [4, 19], tip: [2, 8] },
    { client: 'Server host', b1: 'A game server costs {fee} to set up. After that, it costs {rate} per month. So far it has cost {total}.', b2: 'A game server costs {fee} to set up plus {rate} per month. So far it has cost {total}.', decoy: 'The cost is shared by {tip} players.', q: 'How many months has it been running?',
      x: 'months it has been running', ask: 'how long the server has run', all: 'what it has cost so far', fixed: 'the set-up fee', extra: 'the number of players', alone: 'cost of the months alone', unit: 'months', tipChip: DECOY,
      say: (x, cost, total) => `After ${x} ${pl(Number(x) || 2, 'month')} the server would have cost ${cost}. So far it has cost ${total}.`,
      f1: [15, 20, 25, 30], r1: [8, 9, 12, 15], x1: [3, 18], f2: [17.5, 22.9, 34.5], r2: [7.9, 11.5, 13.9], x2: [5, 23], tip: [3, 9] }];
  const rideCheck = c => (k, v) => c.say(nn(v.x), rs(k.fee + k.rate * v.x), rs(k.total));
  const rideNeg = c => x => `Your rig makes it ${nn(x)} ${c.unit}. That cannot be negative: the fee and the ${c.unit} both push the bill UP.`;
  const rideAsks = c => [[c.ask, 'x', ' ' + c.unit], [c.alone, 'rate*x', 'R$'], [c.all, 'total', 'R$']];

  B('alg.fee_rate', 1, () => {
    const c = pick(RIDES);
    return solve({ key: 'fee_rate.ride', client: c.client, text: c.b1 + ' ' + c.q,
      chips: { fee: RS, rate: RS, total: RS },
      vars: [{ sym: 'x', lets: [c.x, c.all, c.fixed], whole: true, neg: rideNeg(c) }],
      mk: () => { const fee = pick(c.f1), rate = pick(c.r1), x = ri(c.x1[0], c.x1[1]); return { fee, rate, total: r2(fee + rate * x), sol: { x } }; },
      model: ['fee + rate*x = total'],
      steps: [[cap(c.alone), 'rate*x', k => k.total - k.fee]], via: 'fee + [0] = total',
      asks: rideAsks(c),
      check: rideCheck(c),
      why: k => [`let x = ${c.x}`, 'fixed fee + rate × x = total', `${nn(k.fee)} + ${nn(k.rate)}x = ${nn(k.total)}`] });
  });
  B('alg.fee_rate', 2, () => {
    const c = pick(RIDES);
    return solve({ key: 'fee_rate.tip', client: c.client, text: c.b2 + ' ' + c.decoy + ' ' + c.q,
      chips: { fee: RS, rate: RS, total: RS, tip: c.tipChip },
      vars: [{ sym: 'x', lets: [c.x, c.all, c.fixed, c.extra], whole: true, neg: rideNeg(c) }],
      mk: () => { const fee = pick(c.f2), rate = pick(c.r2), x = ri(c.x2[0], c.x2[1]); return { fee, rate, total: r2(fee + rate * x), tip: ri(c.tip[0], c.tip[1]), sol: { x } }; },
      model: ['fee + rate*x = total'],
      steps: [[cap(c.alone), 'rate*x', k => k.total - k.fee]], via: 'fee + [0] = total',
      asks: rideAsks(c),
      check: rideCheck(c),
      why: k => [`let x = ${c.x}`, `${c.extra} does not change the bill, so leave it out`, 'fixed fee + rate × x = total', `${nn(k.fee)} + ${nn(k.rate)}x = ${nn(k.total)}`] });
  });
  const PLANS = [
    { client: 'Phone shop', text: 'Plan A costs {fa} a month plus {ra} per GB. Plan B costs {fb} a month plus {rb} per GB. For how many GB do both plans cost the same?', A: 'plan A', Bn: 'plan B', unit: 'GB', x: 'GB used in a month', ask: 'the data use where the bills match', cost: 'the monthly bill at that point', per: 'the price per GB', fees: [19, 24, 29, 35, 39] },
    { client: 'Gym desk', text: 'Gym A charges {fa} a month plus {ra} per class. Gym B charges {fb} a month plus {rb} per class. For how many classes a month do both gyms cost the same?', A: 'gym A', Bn: 'gym B', unit: 'classes', x: 'classes taken in a month', ask: 'the class count where the bills match', cost: 'the monthly bill at that point', per: 'the price per class', fees: [45, 50, 59, 65, 70] },
    { client: 'Print shop', text: 'Shop A charges {fa} to set up, plus {ra} a shirt. Shop B charges {fb} to set up, plus {rb} a shirt. For how many shirts do both shops cost the same?', A: 'shop A', Bn: 'shop B', unit: 'shirts', x: 'shirts ordered', ask: 'the order size where the bills match', cost: 'the bill at that point', per: 'the price per shirt', fees: [30, 40, 45, 60, 75] }];
  B('alg.fee_rate', 3, () => {
    const c = pick(PLANS);
    return solve({ key: 'fee_rate.plans', client: c.client, text: c.text,
      chips: { fa: RS, ra: RS, fb: RS, rb: RS },
      vars: [{ sym: 'x', lets: [c.x, c.cost, c.per, 'the gap between the two bills'], whole: true,
        neg: x => `Your rig says the bills match at ${nn(x)} ${c.unit}. That cannot be negative: check which rate goes with which fee.` }],
      mk: () => { const d = pick([0.5, 1, 1.5, 2, 2.5, 3, 4]), x = ri(4, 30), fa = pick(c.fees), rb = pick([1.5, 2, 2.5, 3, 3.5, 4.5, 6]); return { fa, ra: rb + d, fb: r2(fa + d * x), rb, sol: { x } }; },
      model: ['fa + ra*x = fb + rb*x'],
      steps: [[`Cost of ${c.A}`, 'fa + ra*x', k => k.fb + k.rb * k.sol.x], [`Cost of ${c.Bn}`, 'fb + rb*x', k => k.fa + k.ra * k.sol.x]], via: '[0] = [1]',
      asks: [[c.ask, 'x', ' ' + c.unit], [c.cost, 'fa + ra*x', 'R$'], ['the gap between the two fixed fees', 'fb - fa', 'R$']],
      check: (k, v) => { const a = k.fa + k.ra * v.x, b = k.fb + k.rb * v.x; return `At ${nn(v.x)} ${c.unit}, ${c.A} costs ${rs(a)} and ${c.Bn} costs ${rs(b)}. ${eq(a, b) ? 'That is the same.' : 'That is not the same.'}`; },
      why: k => [`let x = ${c.x}`, 'cost of A = cost of B', `${nn(k.fa)} + ${nn(k.ra)}x = ${nn(k.fb)} + ${nn(k.rb)}x`] });
  });

  /* =====================================================================================
     alg.linear_model — build V(t)   and   alg.linear_zero — when does it run out?
     ===================================================================================== */
  const DRAINS = [
    { client: 'Water works', fn: 'V', v: 't', step: 'minute', u: x => nn(x) + ' L', chip: {}, au: ' L', label: 'litres left after t minutes', what: 'litres',
      model: 'A water tank holds {cap} litres. It drains at {rate} litres per minute. Build V(t), the litres left after t minutes.',
      empty: 'A water tank holds {cap} litres. It drains at {rate} litres per minute. After how many minutes is the tank empty?',
      level: 'A water tank holds {cap} litres. It drains at {rate} litres per minute. An alarm sounds when {level} litres are left. Refilling takes {extra} minutes. After how many minutes does the alarm sound?',
      x: 'minutes until the tank is empty', xl: 'minutes until the alarm sounds', ax: 'when the tank runs dry', axl: 'when the alarm goes off', left: 'litres left in the tank', per: 'litres drained per minute', gone: 'litres drained by then', decoyLet: 'minutes needed to refill', at: 'the alarm is set for',
      caps: () => 50 * ri(6, 18), rates: [12, 15, 20, 25, 30], r2: [14, 17, 23, 35, 45], xs: [9, 40], lv: () => 5 * ri(9, 39), ex: () => ri(12, 55), exChip: DECOY },
    { client: 'Power bank', fn: 'B', v: 't', step: 'minute', u: x => nn(x) + ' mAh', chip: {}, au: ' mAh', label: 'mAh left after t minutes', what: 'mAh',
      model: 'A power bank holds {cap} mAh. While charging a phone, it loses {rate} mAh each minute. Build B(t), the mAh left after t minutes.',
      empty: 'A power bank holds {cap} mAh. While charging a phone, it loses {rate} mAh each minute. After how many minutes is the power bank empty?',
      level: 'A power bank holds {cap} mAh. It loses {rate} mAh each minute. Its warning light comes on at {level} mAh. A full recharge takes {extra} minutes. After how many minutes does the light come on?',
      x: 'minutes until the power bank is empty', xl: 'minutes until the light comes on', ax: 'when the power bank runs flat', axl: 'when the warning light shows', left: 'mAh left in the power bank', per: 'mAh drained per minute', gone: 'mAh drained by then', decoyLet: 'minutes needed to recharge', at: 'the light comes on at',
      caps: () => 1000 * pick([5, 6, 8, 10, 12, 20]), rates: [40, 50, 80, 100, 125], r2: [45, 65, 85, 110, 135], xs: [35, 160], lv: () => 50 * ri(4, 19), ex: () => 5 * ri(18, 48), exChip: DECOY },
    { client: 'Data plan', fn: 'D', v: 't', step: 'day', u: x => nn(x) + ' GB', chip: {}, au: ' GB', label: 'GB left after t days', what: 'GB',
      model: 'Nina\'s data plan starts the month with {cap} GB. She uses {rate} GB every day. Build D(t), the GB left after t days.',
      empty: 'Nina\'s data plan starts the month with {cap} GB. She uses {rate} GB every day. After how many days is her data gone?',
      level: 'Nina\'s plan has {cap} GB for the month. She uses {rate} GB a day. Her speed is cut when {level} GB are left. Extra data costs {extra} per GB. After how many days is her speed cut?',
      x: 'days until the data is gone', xl: 'days until the speed is cut', ax: 'when the data runs out', axl: 'when her speed drops', left: 'GB left in the plan', per: 'GB used per day', gone: 'GB used by then', decoyLet: 'the price of extra data', at: 'the speed is cut at',
      caps: () => 5 * ri(6, 16), rates: [1.5, 2, 2.5, 3], r2: [1.2, 1.4, 1.6, 2.4, 3.5], xs: [9, 27], lv: () => pick([1.5, 2.5, 3.5, 4.5, 5.5]), ex: () => pick([4.9, 6.5, 7.9, 9.9, 12.9]), exChip: DECOY_RS },
    { client: 'Transit card', fn: 'C', v: 'n', step: 'ride', u: x => rs(x), chip: RS, au: 'R$', label: 'balance after n rides', what: 'reais',
      model: 'A transit card is loaded with {cap}. Each ride takes {rate} off it. Build C(n), the balance after n rides.',
      empty: 'A transit card is loaded with {cap}. Each ride takes {rate} off it. After how many rides is the card empty?',
      level: 'A transit card is loaded with {cap}. Each ride takes {rate} off it. The app warns you when {level} is left. The card itself cost {extra}. After how many rides does the warning appear?',
      x: 'rides until the card is empty', xl: 'rides until the warning appears', ax: 'when the card hits zero', axl: 'when the app sends its warning', left: 'money left on the card', per: 'cost of one ride', gone: 'money spent by then', decoyLet: 'the price of the card', at: 'the warning comes at',
      caps: () => 10 * ri(6, 15), rates: [4, 4.5, 5, 5.5, 6], r2: [4.4, 4.65, 5.2, 5.75], xs: [11, 38], lv: () => pick([7.5, 9.5, 12.5, 14.5]), ex: () => pick([8, 10, 15, 20]), exChip: DECOY_RS }];
  const lessThanNothing = (c, v, t, step, u, want) => `After ${nn(t)} ${pl(t, step)} your rig says ${u(v.out)}. There cannot be less than nothing left: it should be ${u(want)}.`;
  const backwards = c => x => `Your rig says ${nn(x)} ${c.step}s. That cannot be negative: what is left must go DOWN as x goes up.`;
  const partRide = c => (c.step === 'ride' ? x => `Your rig says ${nn(x)} rides. Nobody takes part of a ride: rides only come whole, so check which amount the rides are taken from.` : undefined);

  B('alg.linear_model', 1, () => {
    const c = pick(DRAINS);
    return model({ key: 'linear_model.drain', client: c.client, text: c.model, chips: { cap: c.chip, rate: c.chip },
      mk: () => { const rate = pick(c.rates), cap = c.caps(); return cap >= 12 * rate ? { cap, rate } : null; },
      target: { fn: c.fn, var: c.v, label: c.label, expr: `cap - rate*${c.v}`, samples: [0, 1, 4, 10] },
      neg: (k, v) => lessThanNothing(c, v, v[c.v], c.step, c.u, k.cap - k.rate * v[c.v]),
      check: (k, v) => { const t = v[c.v]; return t === 0 ? `At the start (${c.v} = 0) nothing is gone yet: ${c.u(k.cap)}. Your rig says ${c.u(v.out)}.` : `After ${nn(t)} ${pl(t, c.step)} your rig says ${c.u(v.out)}; losing ${c.u(k.rate)} ${per(c.step)} from ${c.u(k.cap)} leaves ${c.u(k.cap - k.rate * t)}.`; },
      why: k => ['start value − rate × time', `${c.fn}(${c.v}) = ${nn(k.cap)} − ${nn(k.rate)}${c.v}`] });
  });
  const GROWTH = [
    { client: 'Channel stats', fn: 'S', step: 'week', u: x => nn(x) + ' subscribers', a: {}, b: {}, e: {}, label: 'subscribers after t weeks',
      text: 'A channel has {start} subscribers. It gains {rate} subscribers every week. Its goal is {extra} subscribers. Build S(t), the subscribers after t weeks.',
      mk: () => { const start = 10 * ri(124, 987); return { start, rate: 5 * ri(7, 37), extra: 1000 * Math.ceil(start / 1000 + ri(1, 9)) }; } },
    { client: 'Savings jar', fn: 'M', step: 'week', u: x => rs(x), a: RS, b: RS, e: RS, label: 'reais saved after t weeks',
      text: 'Duda has {start} saved. She adds {rate} every week. The console she wants costs {extra}. Build M(t), the reais she has saved after t weeks.',
      mk: () => ({ start: ri(55, 395) / 2, rate: ri(25, 95) / 2, extra: 100 * ri(18, 42) - 1 }) },
    { client: 'Garden log', fn: 'H', step: 'day', u: x => nn(x) + ' cm', a: {}, b: {}, e: {}, label: 'height in cm after t days',
      text: 'A sunflower is {start} cm tall. It grows {rate} cm every day. It should reach {extra} cm by summer. Build H(t), its height in cm after t days.',
      mk: () => ({ start: ri(17, 95) / 2, rate: pick([1.2, 1.4, 1.6, 1.8, 2.4, 2.6]), extra: 10 * ri(15, 28) }) }];
  B('alg.linear_model', 2, () => {
    const c = pick(GROWTH);
    return model({ key: 'linear_model.grow', client: c.client, text: c.text, chips: { start: c.a, rate: c.b, extra: Object.assign({ decoy: true }, c.e) },
      mk: c.mk,
      target: { fn: c.fn, var: 't', label: c.label, expr: 'start + rate*t', samples: [0, 1, 3, 8] },
      neg: (k, v) => `After ${nn(v.t)} ${pl(v.t, c.step)} your rig says ${c.u(v.out)}. It cannot drop below nothing while it is growing: it should be ${c.u(k.start + k.rate * v.t)}.`,
      check: (k, v) => (v.t === 0 ? `At t = 0 nothing has been added yet: ${c.u(k.start)}. Your rig says ${c.u(v.out)}.` : `After ${nn(v.t)} ${pl(v.t, c.step)} your rig says ${c.u(v.out)}; ${nn(k.start)} + ${nn(v.t)} × ${nn(k.rate)} makes ${c.u(k.start + k.rate * v.t)}.`),
      why: k => ['start value + rate × time', `${c.fn}(t) = ${nn(k.start)} + ${nn(k.rate)}t`, 'the goal says where it is heading, not how it grows'] });
  });
  const READINGS = [
    { client: 'Water works', fn: 'V', step: 'minute', u: x => nn(x) + ' L', au: ' L', label: 'litres left after t minutes', thing: 'the tank',
      model: 'A tank holds {cap} litres. It drains at a constant rate. After {t1} minutes, {left} litres are left. Build V(t), the litres left after t minutes.',
      zero: 'A tank holds {cap} litres. It drains at a constant rate. After {t1} minutes, {left} litres are left. How many minutes after the start is the tank empty?',
      per: 'litres lost per minute', leftLet: 'litres left at the end', rates: [12, 15, 18, 20, 24, 25], t1: [5, 12], caps: [240, 900], end: 'it is empty' },
    { client: 'Battery lab', fn: 'B', step: 'minute', u: x => nn(x) + ' mAh', au: ' mAh', label: 'mAh left after t minutes', thing: 'the battery',
      model: 'On a video call, a phone battery starts at {cap} mAh. It drains at a constant rate. After {t1} minutes, {left} mAh are left. Build B(t), the mAh left after t minutes.',
      zero: 'On a video call, a phone battery starts at {cap} mAh. It drains at a constant rate. After {t1} minutes, {left} mAh are left. How many minutes after the start does it run out?',
      per: 'mAh lost per minute', leftLet: 'mAh left at the end', rates: [32, 36, 45, 48, 54, 60], t1: [10, 30], caps: [2000, 5000], end: 'it is empty' },
    { client: 'Candle maker', fn: 'H', step: 'hour', u: x => nn(x) + ' mm', au: ' mm', label: 'height in mm after t hours', thing: 'the candle',
      model: 'A candle is {cap} mm tall. It burns down at a constant rate. After {t1} hours, it is {left} mm tall. Build H(t), its height in mm after t hours.',
      zero: 'A candle is {cap} mm tall. It burns down at a constant rate. After {t1} hours, it is {left} mm tall. How many hours after it was lit is the candle gone?',
      per: 'mm burnt per hour', leftLet: 'mm left at the end', rates: [6, 8, 9, 12, 14, 15], t1: [3, 9], caps: [90, 240], end: 'it is gone' }];
  /* a steady drain read twice: full at the start, `left` after t1; empty after x (a whole number, more than 2·t1) */
  const reading = c => { const r = pick(c.rates), x = ri(Math.ceil(c.caps[0] / r), Math.floor(c.caps[1] / r)), hi = Math.min(c.t1[1], Math.floor((x - 1) / 2.2)); if (hi < c.t1[0]) return null; const t1 = ri(c.t1[0], hi); return { cap: r * x, t1, left: r * x - r * t1, x }; };
  B('alg.linear_model', 3, () => {
    const c = pick(READINGS);
    return model({ key: 'linear_model.two_readings', client: c.client, text: c.model, chips: { cap: {}, t1: {}, left: {} },
      mk: () => { const g = reading(c); return g && { cap: g.cap, t1: g.t1, left: g.left, samples: [0, g.t1, 1, 2 * g.t1] }; },
      target: { fn: c.fn, var: 't', label: c.label, expr: 'cap - (cap - left)/t1*t', samples: [0, 1, 2, 5] },
      neg: (k, v) => lessThanNothing(c, v, v.t, c.step, c.u, k.cap - (k.cap - k.left) / k.t1 * v.t),
      check: (k, v) => { const r = (k.cap - k.left) / k.t1; return v.t === 0 ? `At t = 0 nothing is gone yet: ${c.u(k.cap)}. Your rig says ${c.u(v.out)}.` : eq(v.t, k.t1) ? `After ${nn(v.t)} ${pl(v.t, c.step)} your rig says ${c.u(v.out)}; the brief says ${c.u(k.left)} are left then.` : `After ${nn(v.t)} ${pl(v.t, c.step)} your rig says ${c.u(v.out)}; at ${c.u(r)} ${per(c.step)} it should be ${c.u(k.cap - r * v.t)}.`; },
      why: k => [`lost in ${nn(k.t1)} ${pl(k.t1, c.step)}: ${nn(k.cap)} − ${nn(k.left)}`, `rate = (${nn(k.cap)} − ${nn(k.left)}) ÷ ${nn(k.t1)} = ${nn((k.cap - k.left) / k.t1)}`, `${c.fn}(t) = ${nn(k.cap)} − ${nn((k.cap - k.left) / k.t1)}t`] });
  });

  B('alg.linear_zero', 1, () => {
    const c = pick(DRAINS), tu = ' ' + c.step + 's';
    return solve({ key: 'linear_zero.empty', client: c.client, text: c.empty, chips: { cap: c.chip, rate: c.chip }, consts: [0],
      vars: [{ sym: 'x', lets: [c.x, c.left, c.per], whole: true, neg: backwards(c), frac: partRide(c) }],
      mk: () => { const rate = pick(c.rates), cap = c.caps(), x = cap / rate; return Number.isInteger(x) && x >= 6 && x <= 250 ? { cap, rate, sol: { x } } : null; },
      model: ['cap - rate*x = 0'],
      steps: [[capL(c.gone), 'rate*x', k => k.cap], [capL(c.left), 'cap - rate*x', () => 0]], via: '[1] = 0',
      asks: [[c.ax, 'x', tu], [`${c.step}s until it is half empty`, 'x/2', tu], [`${c.what} left after the first ${c.step}`, 'cap - rate', c.au]],
      check: (k, v) => (k.rate * v.x > k.cap + 1e-9
        ? `After ${nn(v.x)} ${pl(v.x, c.step)} at ${c.u(k.rate)} ${per(c.step)}, ${c.u(k.rate * v.x)} would have gone, but there was only ${c.u(k.cap)} to begin with. It cannot lose more than it holds.`
        : `After ${nn(v.x)} ${pl(v.x, c.step)} at ${c.u(k.rate)} ${per(c.step)}, ${c.u(k.rate * v.x)} ${c.chip.fmt ? 'has' : 'have'} gone; it started with ${c.u(k.cap)}.`),
      why: k => [`let x = ${c.x}`, 'what is left = start − rate × x', `${nn(k.cap)} − ${nn(k.rate)}x = 0`] });
  });
  B('alg.linear_zero', 2, () => {
    const c = pick(DRAINS), tu = ' ' + c.step + 's';
    return solve({ key: 'linear_zero.level', client: c.client, text: c.level, chips: { cap: c.chip, rate: c.chip, level: c.chip, extra: c.exChip }, consts: [0],
      vars: [{ sym: 'x', lets: [c.xl, c.left, c.per, c.decoyLet], whole: true, neg: backwards(c), frac: partRide(c) }],
      mk: () => { const rate = pick(c.r2), level = c.lv(), x = ri(c.xs[0], c.xs[1]), cap = r2(level + rate * x); return { cap, rate, level, extra: c.ex(), sol: { x } }; },
      model: ['cap - rate*x = level'],
      steps: [[capL(c.gone), 'rate*x', k => k.cap - k.level], [capL(c.left), 'cap - rate*x', k => k.level]], via: '[1] = level',
      asks: [[c.axl, 'x', tu], [c.ax, 'cap/rate', tu], [c.gone, 'rate*x', c.au]],
      check: (k, v) => `After ${nn(v.x)} ${pl(v.x, c.step)}, ${c.u(k.cap - k.rate * v.x)} ${c.chip.fmt ? 'is' : 'are'} left. ${cap(c.at)} ${c.u(k.level)}.`,
      why: k => [`let x = ${c.xl}`, 'start − rate × x = the level asked for (not 0)', `${nn(k.cap)} − ${nn(k.rate)}x = ${nn(k.level)}`] });
  });
  B('alg.linear_zero', 3, () => {
    const c = pick(READINGS), tu = ' ' + c.step + 's';
    return solve({ key: 'linear_zero.two_readings', client: c.client, text: c.zero, chips: { cap: {}, t1: {}, left: {} }, consts: [0],
      vars: [{ sym: 'x', lets: [`${c.step}s from the start until ${c.end}`, c.per, c.leftLet, `${c.step}s still to go after the reading`], whole: true, neg: backwards(c) }],
      mk: () => { const g = reading(c); return g && { cap: g.cap, t1: g.t1, left: g.left, sol: { x: g.x } }; },
      model: ['cap - (cap - left)/t1*x = 0'],
      steps: [[`Lost per ${c.step}`, '(cap - left)/t1', k => k.cap / k.sol.x]], via: 'cap - [0]*x = 0',
      asks: [[`how long ${c.thing} lasts in all`, 'x', tu], [`${c.step}s still to go after the reading`, 'x - t1', tu], [c.per, '(cap - left)/t1', c.au]],
      check: (k, v) => { const r = (k.cap - k.left) / k.t1; return `${cap(c.thing)} loses ${c.u(r)} ${per(c.step)}. So after ${nn(v.x)} ${pl(v.x, c.step)}, ${c.u(k.cap - r * v.x)} ${pl(k.cap - r * v.x, 'is', 'are')} left. The brief wants 0.`; },
      why: k => [`rate = (${nn(k.cap)} − ${nn(k.left)}) ÷ ${nn(k.t1)} = ${nn((k.cap - k.left) / k.t1)}`, `let x = ${c.step}s from the start until ${c.end}`, `${nn(k.cap)} − ${nn((k.cap - k.left) / k.t1)}x = 0`] });
  });

  /* =====================================================================================
     alg.ages
     Every case is plausible: a child is 3–17, the adult next to it at least 22 and at least 18 older;
     grown-up pairs and "building and tree" pairs widen the answers so that guessing does not pay.
     ===================================================================================== */
  const SIBS = [['Ana', 'her brother', 'Leo'], ['Caio', 'his sister', 'Bia'], ['Duda', 'her cousin', 'Rafa'], ['Theo', 'his brother', 'Davi'], ['Malu', 'her sister', 'Nina']];
  /* An elder E and a younger b. E is named by the relation once ("Bia's dad"), then "her dad"; no honorifics.
     E: the elder at the start of a sentence · a: the elder inside a sentence · eP: the elder's age ("her dad's")
     b: the younger · bP: the younger's age ("Bia's") · also: the decoy, a sentence of its own */
  const kid = (E, a, eP, b, also) => ({ E, a, eP, b, bP: b + "'s", also, sum: `${b}'s age and ${eP} age`, alsoLet: 'the age of the other child', client: 'Family desk', ex: x => { const e = x + pick([-4, -3, -2, 2, 3, 4]); return e >= 3 && e <= 17 ? e : x + (x > 10 ? -5 : 5); }, lo: 3, hi: 17, minA: 22, maxA: 62, gap: 18, maxGap: 45, who: 'Nobody' });
  const grown = (E, a, eP, b, also) => ({ E, a, eP, b, bP: b + "'s", also, sum: `${b}'s age and ${eP} age`, alsoLet: 'the age of the partner', client: 'Family desk', ex: x => x + pick([-5, -3, -2, 1, 2, 4, 6]), lo: 24, hi: 45, minA: 45, maxA: 90, gap: 18, maxGap: 45, who: 'Nobody' });
  const thing = (E, b, also, alsoLet) => ({ E, a: E.charAt(0).toLowerCase() + E.slice(1), eP: E.charAt(0).toLowerCase() + E.slice(1) + "'s", b, bP: b + "'s", also, sum: 'their ages', alsoLet, client: 'Town archive', ex: () => ri(2, 25), lo: 6, hi: 70, minA: 10, maxA: 300, gap: 1, maxGap: 300, who: 'Nothing' });
  const KIN = [
    kid("Theo's mum", 'his mum', "his mum's", 'Theo', "Theo's sister is {extra}."), kid("Caio's aunt", 'his aunt', "his aunt's", 'Caio', "Caio's brother is {extra}."),
    kid("Bia's dad", 'her dad', "her dad's", 'Bia', "Bia's brother is {extra}."), kid("Nina's coach", 'her coach', "her coach's", 'Nina', "Nina's sister is {extra}."),
    grown("Marta's dad", 'her dad', "her dad's", 'Marta', "Marta's husband is {extra}."), grown("Beto's mum", 'his mum', "his mum's", 'Beto', "Beto's wife is {extra}."),
    thing('The club', 'the stadium', 'The stadium was repainted {extra} years ago.', 'years since the repainting'), thing('The school', 'the oak tree', 'The oak tree was pruned {extra} years ago.', 'years since the pruning'),
    thing('The lighthouse', 'the pier', 'The pier was rebuilt {extra} years ago.', 'years since the rebuilding'), thing('The cathedral', 'the clock', 'The clock was repaired {extra} years ago.', 'years since the repair')];
  const agesOK = (g, x, A) => Number.isInteger(A) && x >= g.lo && x <= g.hi && A >= g.minA && A <= g.maxA && A - x >= g.gap && A - x <= g.maxGap;
  const ageNeg = (g, name) => x => `Your rig makes ${name} ${nn(x)} years old. ${g ? g.who : 'Nobody'} can be younger than 0: an age cannot be negative, so check which side each age sits on.`;

  B('alg.ages', 1, () => {
    const [A, rel, Bn] = pick(SIBS);
    return solve({ key: 'ages.sum', client: 'Family desk', text: `${A} is {d} years older than ${rel} ${Bn}. Their ages add up to {sum}. How old is ${Bn}?`,
      chips: { d: {}, sum: {} }, consts: [2],
      vars: [{ sym: 'x', lets: [`${Bn}'s age`, `${A}'s age`, 'the sum of their ages'], whole: true, neg: ageNeg(null, Bn) }],
      mk: () => { const x = ri(5, 15), d = ri(3, 6); return { d, sum: 2 * x + d, sol: { x } }; },
      model: ['x + (x + d) = sum'],
      steps: [[`${A}'s age`, 'x + d', k => k.sum - k.sol.x]], via: 'x + [0] = sum',
      asks: [[`how old ${Bn} is`, 'x', ' years'], [`how old ${A} is`, 'x + d', ' years'], ['the age gap', 'd', ' years']],
      check: (k, v) => `If ${Bn} is ${nn(v.x)}, ${A} is ${nn(v.x + k.d)}. Together they are ${nn(2 * v.x + k.d)}, and the brief says ${nn(k.sum)}.`,
      why: k => [`let x = ${Bn}'s age, so ${A} is x + ${nn(k.d)}`, `x + (x + ${nn(k.d)}) = ${nn(k.sum)}`] });
  });
  B('alg.ages', 2, () => {
    const g = pick(KIN);
    return solve({ key: 'ages.in_n_sum', client: g.client, text: `${g.also} ${g.E} is {d} years older than {k} ${g.bP} age. In {n} years, ${g.sum} will add up to {sum}. How old is ${g.b} now?`,
      chips: cs => ({ d: {}, k: W(cs.map(c => TIMES[c.k])), extra: DECOY, n: {}, sum: {} }),
      vars: k => [{ sym: 'x', lets: [`${g.bP} age now`, `${g.eP} age now`, `${g.bP} age in ${nn(k.n)} years`, g.alsoLet], whole: true, neg: ageNeg(g, g.b) }],
      mk: () => { const x = ri(g.lo, g.hi), k = ri(2, 3), d = ri(2, 9), n = ri(3, 12), A = k * x + d; const extra = g.ex(x); return agesOK(g, x, A) && extra !== x && extra !== d && extra !== n && ![d, n].includes(k) ? { d, k, extra, n, sum: A + x + 2 * n, sol: { x } } : null; },
      model: ['(k*x + d + n) + (x + n) = sum'],
      steps: k => [[`${g.E} now`, 'k*x + d', c => c.sum - 2 * c.n - c.sol.x], [`${cap(g.b)} in ${nn(k.n)} years`, 'x + n', c => c.sol.x + c.n], [`${g.E} in ${nn(k.n)} years`, 'k*x + d + n', c => c.sum - c.sol.x - c.n]],
      via: '[1] + [2] = sum',
      asks: k => [[`how old ${g.b} is today`, 'x', ' years'], [`how old ${g.a} is today`, 'k*x + d', ' years'], [`how old ${g.b} will be in ${nn(k.n)} years`, 'x + n', ' years']],
      check: (k, v) => `In ${nn(k.n)} years ${g.b} would be ${nn(v.x + k.n)} and ${g.a} ${nn(k.k * v.x + k.d + k.n)}. That is ${nn((k.k + 1) * v.x + k.d + 2 * k.n)} together, and the brief says ${nn(k.sum)}.`,
      why: k => [`let x = ${g.bP} age now, so ${g.a} is ${nn(k.k)}x + ${nn(k.d)}`, `in ${nn(k.n)} years BOTH are ${nn(k.n)} older`, `(${nn(k.k)}x + ${nn(k.d)} + ${nn(k.n)}) + (x + ${nn(k.n)}) = ${nn(k.sum)}`] });
  });
  B('alg.ages', 3, () => {
    const less = ri(0, 1) === 1, sg = less ? '−' : '+';
    const g = pick(less ? KIN : KIN.filter(q => q.alsoLet !== 'the age of the partner'));   // "older than k times" + "m times as old" leaves no room for a grown child
    return solve({ key: less ? 'ages.times_less' : 'ages.times_more', client: g.client,
      text: `${g.E} is {d} years ${less ? 'younger' : 'older'} than {k} ${g.bP} age. In {n} years, ${g.a} will be {m} as old as ${g.b}. How old is ${g.b} now?`,
      chips: cs => ({ d: {}, k: W(cs.map(c => TIMES[c.k])), n: {}, m: W(cs.map(c => TIMES[c.m])) }),
      vars: k => [{ sym: 'x', lets: [`${g.bP} age now`, `${g.eP} age now`, `${g.bP} age in ${nn(k.n)} years`, 'the gap between their ages'], whole: true, neg: ageNeg(g, g.b) }],
      mk: () => {
        const x = ri(g.lo, g.hi), n = ri(2, 12), m = less ? ri(2, 3) : ri(3, 4), A = m * (x + n) - n, k = less ? m + ri(1, 2) : m - 1, d = less ? k * x - A : A - k * x;
        return agesOK(g, x, A) && d >= 2 && d <= (less ? 40 : 90) && d !== n && ![d, n].includes(k) && ![d, n].includes(m) ? { d, k, n, m, sol: { x } } : null;
      },
      model: [less ? 'k*x - d + n = m*(x + n)' : 'k*x + d + n = m*(x + n)'],
      steps: k => [[`${g.E} now`, less ? 'k*x - d' : 'k*x + d', c => c.m * (c.sol.x + c.n) - c.n], [`${cap(g.b)} in ${nn(k.n)} years`, 'x + n', c => c.sol.x + c.n], [`${g.E} in ${nn(k.n)} years`, less ? 'k*x - d + n' : 'k*x + d + n', c => c.m * (c.sol.x + c.n)]],
      via: '[2] = m*[1]',
      asks: k => [[`how old ${g.b} is today`, 'x', ' years'], [`how old ${g.a} is today`, less ? 'k*x - d' : 'k*x + d', ' years'], [`how old ${g.b} will be in ${nn(k.n)} years`, 'x + n', ' years']],
      check: (k, v) => { const b2 = v.x + k.n, a2 = k.k * v.x + (less ? -k.d : k.d) + k.n; return `In ${nn(k.n)} years ${g.b} would be ${nn(b2)} and ${g.a} ${nn(a2)}. ${cap(TIMES[k.m])} ${nn(b2)} is ${nn(k.m * b2)}${eq(a2, k.m * b2) ? '' : ', not ' + nn(a2)}.`; },
      why: k => [`let x = ${g.bP} age now, so ${g.a} is ${nn(k.k)}x ${sg} ${nn(k.d)}`, `in ${nn(k.n)} years: x + ${nn(k.n)} and ${nn(k.k)}x ${sg} ${nn(k.d)} + ${nn(k.n)}`, `${nn(k.k)}x ${sg} ${nn(k.d)} + ${nn(k.n)} = ${nn(k.m)}(x + ${nn(k.n)}): the bracket matters`] });
  });
  B('alg.ages', 4, () => {
    const g = pick(KIN);
    return solve({ key: 'ages.ago', client: g.client, text: `${g.E} is {d} years older than ${g.b}. In {n} years, ${g.a} will be {m} as old as ${g.b} was {p} years ago. How old is ${g.b} now?`,
      chips: cs => ({ d: {}, n: {}, m: W(cs.map(c => TIMES[c.m])), p: {} }),
      vars: k => [{ sym: 'x', lets: [`${g.bP} age now`, `${g.eP} age now`, `${g.bP} age ${nn(k.p)} years ago`, 'the gap between their ages'], whole: true, neg: ageNeg(g, g.b) }],
      mk: () => { const x = ri(Math.max(g.lo, 9), g.hi), m = ri(2, 3), p = ri(2, 8), n = ri(2, 9), d = m * (x - p) - x - n; return d >= 2 && ![d, n, p].includes(m) && x - p >= 3 && agesOK(g, x, x + d) ? { d, n, m, p, sol: { x } } : null; },
      model: ['x + d + n = m*(x - p)'],
      steps: k => [[`${g.E} now`, 'x + d', c => c.m * (c.sol.x - c.p) - c.n], [`${g.E} in ${nn(k.n)} years`, 'x + d + n', c => c.m * (c.sol.x - c.p)], [`${cap(g.b)} ${nn(k.p)} years ago`, 'x - p', c => (c.sol.x + c.d + c.n) / c.m]],
      via: '[1] = m*[2]',
      asks: k => [[`how old ${g.b} is today`, 'x', ' years'], [`how old ${g.a} is today`, 'x + d', ' years'], [`how old ${g.b} was ${nn(k.p)} years ago`, 'x - p', ' years']],
      check: (k, v) => { const a2 = v.x + k.d + k.n, b0 = v.x - k.p; return `In ${nn(k.n)} years ${g.a} would be ${nn(a2)}; ${nn(k.p)} years ago ${g.b} was ${nn(b0)}. ${cap(TIMES[k.m])} ${nn(b0)} is ${nn(k.m * b0)}${eq(a2, k.m * b0) ? '' : ', not ' + nn(a2)}.`; },
      why: k => [`let x = ${g.bP} age now, so ${g.a} is x + ${nn(k.d)}`, `${g.a} in ${nn(k.n)} years: x + ${nn(k.d)} + ${nn(k.n)}`, `${g.b} ${nn(k.p)} years ago: x − ${nn(k.p)}`, `x + ${nn(k.d)} + ${nn(k.n)} = ${nn(k.m)}(x − ${nn(k.p)})`] });
  });

  /* =====================================================================================
     alg.consecutive
     ===================================================================================== */
  const WHICH = ['lowest', 'middle', 'highest'];
  const whichQ = (w, noun) => `What is the ${w} ${noun}?`;
  const ROWS = [
    { client: 'Kit room', text: w => `{cnt} friends wear consecutive shirt numbers. Their shirt numbers add up to {sum}. ${whichQ(w, 'shirt number')}`, word: 'Three', nouns: 'Shirt numbers' },
    { client: 'Locker hall', text: w => `{cnt} lockers in a row have consecutive numbers. Their numbers add up to {sum}. ${whichQ(w, 'locker number')}`, word: 'Three', nouns: 'Locker numbers' },
    { client: 'Cinema desk', text: w => `{cnt} friends have consecutive seat numbers. Their seat numbers add up to {sum}. ${whichQ(w, 'seat number')}`, word: 'Three', nouns: 'Seat numbers' },
    { client: 'Print room', text: w => `{cnt} pages in a row have consecutive page numbers. The page numbers add up to {sum}. ${whichQ(w, 'page number')}`, word: 'Three', nouns: 'Page numbers' }];
  const rowNeg = c => x => `Your rig starts at ${nn(x)}. ${c.nouns} cannot be negative: every one of the numbers must be counted in the sum.`;
  const rowFrac = c => x => `Your rig starts at ${nn(x)}. ${c.nouns} are whole numbers: check how far apart the numbers are.`;
  B('alg.consecutive', 1, () => {
    const c = pick(ROWS), w = ri(0, 2);
    return solve({ key: 'consecutive.three', client: c.client, text: c.text(WHICH[w]), chips: { cnt: { word: c.word }, sum: {} }, consts: [1, 2],
      vars: [{ sym: 'x', lets: ['the lowest of the three numbers', 'the sum of the three numbers', 'how many numbers there are'], whole: true, neg: rowNeg(c), frac: rowFrac(c) }],
      mk: () => { const x = ri(8, 60); return { cnt: 3, sum: 3 * x + 3, sol: { x } }; },
      model: ['x + (x + 1) + (x + 2) = sum'],
      steps: [['The middle number', 'x + 1', k => k.sum / 3], ['The highest number', 'x + 2', k => k.sum / 3 + 1]], via: 'x + [0] + [1] = sum',
      asks: { ok: w, opts: [['the first number in the row', 'x', ''], ['the one in the middle', 'x + 1', ''], ['the last number in the row', 'x + 2', '']] },
      check: (k, v) => `Starting at ${nn(v.x)}, the three numbers are ${nn(v.x)}, ${nn(v.x + 1)} and ${nn(v.x + 2)}. They add up to ${nn(3 * v.x + 3)}, and the brief says ${nn(k.sum)}.`,
      why: k => ['let x = the lowest number; the others are x + 1 and x + 2', `x + (x + 1) + (x + 2) = ${nn(k.sum)}`, 'then answer for the one that was asked'] });
  });
  const FOURS = [
    { client: 'Post office', kind: 'odd', text: w => `{cnt} houses in a row have consecutive odd numbers. Their numbers add up to {sum}. Across the road, the even numbers add up to {extra}. What is the ${w} of the odd numbers?`, nouns: 'House numbers', decoyLet: 'the sum across the road', max: 75 },
    { client: 'Locker hall', kind: 'even', text: w => `{cnt} lockers in a row have consecutive even numbers. Their numbers add up to {sum}. On the row below, the odd numbers add up to {extra}. What is the ${w} of the even numbers?`, nouns: 'Locker numbers', decoyLet: 'the sum of the row below', max: 75 },
    { client: 'Kit room', kind: 'odd', text: w => `{cnt} defenders wear consecutive odd shirt numbers. Their numbers add up to {sum}. The strikers' even numbers add up to {extra}. What is the ${w} of the odd numbers?`, nouns: 'Shirt numbers', decoyLet: 'the sum of the strikers\' numbers', max: 20 }];
  B('alg.consecutive', 2, () => {
    const c = pick(FOURS), w = pick([0, 2]), odd = c.kind === 'odd';
    return solve({ key: 'consecutive.four', client: c.client, text: c.text(WHICH[w]), chips: { cnt: { word: 'Four' }, sum: {}, extra: DECOY }, consts: [1, 2, 3, 4, 6],
      vars: [{ sym: 'x', lets: ['the lowest of the four numbers', 'the sum of the four numbers', c.decoyLet, 'the gap between two neighbours'], whole: true, neg: rowNeg(c), frac: rowFrac(c) }],
      mk: () => { const x = 2 * ri(odd ? 2 : 3, c.max) + (odd ? 1 : 0), sum = 4 * x + 12; return { cnt: 4, sum, extra: sum + pick([-8, -4, 4, 8, 12, 16]), sol: { x } }; },
      model: ['x + (x + 2) + (x + 4) + (x + 6) = sum'],
      steps: [['The second number', 'x + 2', k => k.sum / 4 - 1], ['The third number', 'x + cnt', k => k.sum / 4 + 1], ['The fourth number', 'x + 6', k => k.sum / 4 + 3]], via: 'x + [0] + [1] + [2] = sum',
      asks: { ok: w === 0 ? 0 : 1, opts: [['the first number in the row', 'x', ''], ['the last number in the row', 'x + 6', ''], ['the mean of the four numbers', 'x + 3', '']] },
      check: (k, v) => ((Math.abs(v.x) % 2 === 1) !== odd
        ? `Your rig starts at ${nn(v.x)}, and ${nn(v.x)} is not ${odd ? 'an odd' : 'an even'} number. ${cap(c.kind)} numbers in a row are 2 apart.`
        : `Starting at ${nn(v.x)}, the numbers would be ${nn(v.x)}, ${nn(v.x + 2)}, ${nn(v.x + 4)} and ${nn(v.x + 6)}. They add up to ${nn(4 * v.x + 12)}, and the brief says ${nn(k.sum)}.`),
      why: k => [`${c.kind} numbers in a row are 2 apart: x, x + 2, x + 4, x + 6`, `x + (x + 2) + (x + 4) + (x + 6) = ${nn(k.sum)}`, 'the other sum is about other numbers, so leave it out', 'then answer for the one that was asked'] });
  });

  /* =====================================================================================
     alg.sys_words — two unknowns
     ===================================================================================== */
  const PAIRS = [
    { client: 'Match report', text: w => `A team scored {total} goals this season. It scored {diff} more goals at home than away. How many goals did it score ${w ? 'away' : 'at home'}?`, big: 'goals scored at home', small: 'goals scored away', all: 'goals in the whole season', unit: ' goals', things: 'Goals', bigN: 'home goals', smallN: 'away goals', askBig: 'the home tally', askSmall: 'the away tally',
      sum: (x, y, t) => `${x} at home plus ${y} away is ${t} goals`, gap: (x, y, g) => `${x} at home and ${y} away is a gap of ${g}`, tot: t => `the season total is ${t}`, more: d => `the brief says ${d} more at home` },
    { client: 'Playlist', text: w => `A playlist has {total} songs. Each song is rock or pop. There are {diff} more rock songs than pop songs. How many ${w ? 'pop' : 'rock'} songs are on it?`, big: 'number of rock songs', small: 'number of pop songs', all: 'songs on the whole playlist', unit: ' songs', things: 'Songs', bigN: 'rock songs', smallN: 'pop songs', askBig: 'how much rock is on it', askSmall: 'how much pop is on it',
      sum: (x, y, t) => `${x} rock plus ${y} pop is ${t} songs`, gap: (x, y, g) => `${x} rock and ${y} pop is a gap of ${g}`, tot: t => `the playlist has ${t}`, more: d => `the brief says ${d} more rock` },
    { client: 'Squad list', text: w => `A football camp has {total} players. Each player is a defender or a striker. There are {diff} more defenders than strikers. How many ${w ? 'strikers' : 'defenders'} are at the camp?`, big: 'number of defenders', small: 'number of strikers', all: 'players at the camp', unit: ' players', things: 'Players', bigN: 'defenders', smallN: 'strikers', askBig: 'the size of the defence', askSmall: 'the size of the attack',
      sum: (x, y, t) => `${x} defenders plus ${y} strikers is ${t} players`, gap: (x, y, g) => `${x} defenders and ${y} strikers is a gap of ${g}`, tot: t => `the camp has ${t}`, more: d => `the brief says ${d} more defenders` }];
  B('alg.sys_words', 1, () => {
    const c = pick(PAIRS), w = ri(0, 1), L = [c.big, c.small, c.all];
    const neg = what => x => `Your rig counts ${nn(x)} ${what}. A count cannot be negative: check which group has the extra ones.`;
    const frac = what => x => `Your rig counts ${nn(x)} ${what}. ${c.things} only come whole: check what the smaller number in the brief is doing.`;
    return solve({ key: 'sys_words.sum_diff', client: c.client, text: c.text(w), chips: { total: {}, diff: {} },
      vars: [{ sym: 'x', lets: L, ok: 0, whole: true, neg: neg(c.bigN), frac: frac(c.bigN) }, { sym: 'y', lets: L, ok: 1, whole: true, neg: neg(c.smallN), frac: frac(c.smallN) }],
      mk: () => { const y = ri(8, 30), diff = ri(3, 11); return { total: 2 * y + diff, diff, sol: { x: y + diff, y } }; },
      model: ['x + y = total', 'x = y + diff'],
      asks: { ok: w, opts: [[c.askBig, 'x', c.unit], [c.askSmall, 'y', c.unit], ['the gap between the two', 'diff', c.unit]] },
      check: (k, v) => (!eq(v.x + v.y, k.total) ? `${cap(c.sum(nn(v.x), nn(v.y), nn(v.x + v.y)))}, but ${c.tot(nn(k.total))}.` : `${cap(c.gap(nn(v.x), nn(v.y), nn(v.x - v.y)))}, but ${c.more(nn(k.diff))}.`),
      why: k => [`let x = ${c.big}, y = ${c.small}`, `together: x + y = ${nn(k.total)}`, `the gap: x = y + ${nn(k.diff)}`] });
  });
  const TICKETS = [
    { client: 'Ticket office', body: 'A club sold {n} tickets for a match. Adult tickets cost {pa} and child tickets cost {pc}. Ticket sales came to {total}.', A: 'adult tickets', C: 'child tickets', a1: 'an adult ticket', things: 'tickets', one: 'ticket', till: 'sales came to', askA: 'how many adults bought tickets', askM: 'what the adults paid in all',
      mk: () => ({ pa: pick([20, 24, 25, 30, 35, 40]), pc: pick([8, 10, 12, 15, 18]) }) },
    { client: 'Cinema desk', body: 'A cinema sold {n} tickets for a film. Full-price tickets cost {pa} and student tickets cost {pc}. Sales came to {total}.', A: 'full-price tickets', C: 'student tickets', a1: 'a full-price ticket', things: 'tickets', one: 'ticket', till: 'sales came to', askA: 'how many people paid full price', askM: 'what the full-price buyers paid in all',
      mk: () => { const pa = pick([24, 28, 32, 36, 38]); return { pa, pc: pa / 2 }; } },
    { client: 'Snack bar', body: 'At a game, a snack bar sold {n} items. Each item was a burger or a juice. Burgers cost {pa} and juices cost {pc}. The snack bar took in {total}.', A: 'burgers', C: 'juices', a1: 'a burger', things: 'items', one: 'item', till: 'the snack bar took in', askA: 'how many burgers went out', askM: 'what the burgers brought in',
      mk: () => ({ pa: pick([14, 15, 16, 18, 22]), pc: pick([5, 6, 7, 8, 9]) }) },
    { client: 'Card kiosk', body: 'A kiosk sold {n} game gift cards. Large cards cost {pa} and small cards cost {pc}. Sales came to {total}.', A: 'large cards', C: 'small cards', a1: 'a large card', things: 'cards', one: 'card', till: 'sales came to', askA: 'how many large ones went out', askM: 'what the large ones brought in',
      mk: () => ({ pa: pick([50, 60, 80, 100]), pc: pick([15, 20, 25, 30]) }) }];
  const tickets = (key, revenue) => () => {
    const c = pick(TICKETS), L = [`number of ${c.A}`, `number of ${c.C}`, `price of ${c.a1}`, `money from ${c.A}`];
    const neg = what => x => `Your rig sells ${nn(x)} ${what}. ${cap(c.things)} cannot be negative: one of your lines is counting money where it should count ${c.things}.`;
    const frac = what => x => `Your rig sells ${nn(x)} ${what}. ${cap(c.things)} only come whole: check which price goes with which ${c.one}.`;
    return solve({ key, client: c.client, text: c.body + (revenue ? ` How much money came from ${c.A}?` : ` How many ${c.A} were sold?`),
      chips: { n: {}, pa: RS, pc: RS, total: RS },
      vars: [{ sym: 'a', lets: L, ok: 0, whole: true, neg: neg(c.A), frac: frac(c.A) }, { sym: 'c', lets: L, ok: 1, whole: true, neg: neg(c.C), frac: frac(c.C) }],
      mk: () => { const p = c.mk(), n = ri(30, 120), a = ri(9, n - 9); return a === n - a ? null : { n, pa: p.pa, pc: p.pc, total: p.pa * a + p.pc * (n - a), sol: { a, c: n - a } }; },
      model: ['a + c = n', 'pa*a + pc*c = total'],
      steps: [[`Money from ${c.A}`, 'pa*a', k => k.total - k.pc * (k.n - k.sol.a)], [`Money from ${c.C}`, 'pc*c', k => k.total - k.pa * (k.n - k.sol.c)]], via: ['a + c = n', '[0] + [1] = total'],
      asks: { ok: revenue ? 1 : 0, opts: [[c.askA, 'a', ' ' + c.things], [c.askM, 'pa*a', 'R$'], [`number of ${c.C}`, 'c', ' ' + c.things]] },
      check: (k, v) => (!eq(v.a + v.c, k.n) ? `${nn(v.a)} ${c.A} plus ${nn(v.c)} ${c.C} is ${nn(v.a + v.c)} ${c.things}. The brief says ${nn(k.n)}.` : `${nn(v.a)} ${c.A} and ${nn(v.c)} ${c.C} would bring in ${rs(k.pa * v.a + k.pc * v.c)}. But ${c.till} ${rs(k.total)}.`),
      why: k => [`let a = number of ${c.A}, c = number of ${c.C}`, `count them: a + c = ${nn(k.n)}`, `count the money: ${nn(k.pa)}a + ${nn(k.pc)}c = ${nn(k.total)}`].concat(revenue ? [`the client wants the money: ${nn(k.pa)} × a`] : []) });
  };
  B('alg.sys_words', 3, tickets('sys_words.tickets', false));
  B('alg.sys_words', 3, tickets('sys_words.revenue', true));

  /* =====================================================================================
     alg.ineq_words — at most / at least
     ===================================================================================== */
  /* one of the three cases always lands exactly on the limit, so < in place of ≤ gets caught */
  const SPEND = [
    { client: 'Gem store', text: p => `${p.n} can spend at most {budget} on gem packs. Each pack costs {price}. What is the greatest number of packs ${p.s} can buy?`, x: 'number of packs bought', ask: 'how many packs fit the budget', cost: 'cost of those packs', one: 'the price of one pack', thing: ['pack', 'packs'], prices: [6, 8, 12, 15, 18, 24], chip: RS, au: 'R$', u: rs, budgets: () => 10 * ri(5, 20) },
    { client: 'Team dinner', text: () => 'A team can spend at most {budget} on pizzas. Each pizza costs {price}. What is the greatest number of pizzas the team can order?', x: 'number of pizzas ordered', ask: 'how many pizzas fit the budget', cost: 'cost of those pizzas', one: 'the price of one pizza', thing: ['pizza', 'pizzas'], prices: [32, 36, 42, 45, 48, 54], chip: RS, au: 'R$', u: rs, budgets: () => 50 * ri(4, 12) },
    { client: 'Data plan', text: () => 'A plan allows at most {budget} GB a month. Each film download uses {price} GB. What is the greatest number of films that fit in a month?', x: 'number of films downloaded', ask: 'how many films fit in a month', cost: 'GB used by those films', one: 'GB used by one film', thing: ['film', 'films'], prices: [1.5, 2.5, 3.5, 4, 4.5, 6], chip: {}, au: ' GB', u: x => nn(x) + ' GB', budgets: () => 5 * ri(4, 12) }];
  const countNeg = things => x => `Your rig allows ${nn(x)} ${things}. A count cannot be negative: check what the limit is being compared with.`;
  B('alg.ineq_words', 1, () => {
    const c = pick(SPEND), p = pick(PEOPLE), exact = ri(0, 2);
    return solve({ key: 'ineq_words.simple', client: c.client, text: c.text(p), chips: { budget: c.chip, price: c.chip },
      vars: [{ sym: 'x', lets: [c.x, c.chip.fmt ? 'the most that can be spent' : 'the GB allowed in a month', c.one], whole: true, neg: countNeg(c.thing[1]) }],
      mk: i => { const price = pick(c.prices); let budget = c.budgets(); if (i === exact) budget = price * ri(3, 14); const x = Math.floor(budget / price + 1e-9); if ((i === exact) !== eq(budget, price * x) || x < 2) return null; return { budget, price, sol: { x } }; },
      model: ['price*x <= budget'],
      asks: [[c.ask, 'x', ' ' + c.thing[1]], [c.chip.fmt ? 'money left over' : 'GB left over', 'budget - price*x', c.au], [c.cost, 'price*x', c.au]],
      check: (k, v) => { const cost = k.price * v.x; return cost > k.budget + 1e-9 ? `${nn(v.x)} ${pl(v.x, c.thing[0], c.thing[1])} would take ${c.u(cost)}: more than the ${c.u(k.budget)} allowed.` : k.price * (Math.floor(v.x + 1e-9) + 1) <= k.budget + 1e-9 ? `${nn(v.x)} ${pl(v.x, c.thing[0], c.thing[1])} take ${c.u(cost)}; with ${c.u(k.budget)} allowed there is room for ${nn(Math.floor(k.budget / k.price + 1e-9))}.` : `${nn(v.x)} ${pl(v.x, c.thing[0], c.thing[1])} take ${c.u(cost)}, inside the ${c.u(k.budget)} allowed; one more would not fit.`; },
      why: k => [`let x = ${c.x}`, '"at most" means ≤', `${nn(k.price)}x ≤ ${nn(k.budget)}`, 'the greatest whole x that fits'] });
  });
  const TRIPS = [
    { client: 'Class trip', text: () => 'A class trip can cost at most {budget}. The bus costs {fee}. Each student\'s museum ticket costs {price}. What is the greatest number of students who can go?', x: 'number of students who go', ask: 'the biggest group that can go', cost: 'cost of the trip for them', fixed: 'the cost of the bus', one: 'the price of one ticket', thing: ['student', 'students'], fees: () => 50 * ri(6, 13), prices: [18, 22, 24, 26, 28, 35], xs: [14, 38] },
    { client: 'Party plan', text: p => `${p.n} can spend at most {budget} on a party. The venue costs {fee}. Food costs {price} per guest. What is the greatest number of guests ${p.s} can invite?`, x: 'number of guests invited', ask: 'the biggest guest list that fits', cost: 'cost of the party for them', fixed: 'the cost of the venue', one: 'the cost of food for one guest', thing: ['guest', 'guests'], fees: () => 10 * ri(18, 45), prices: [16, 19, 23, 27, 32], xs: [9, 34] },
    { client: 'Kit order', text: () => 'A team can spend at most {budget} on shirts. The printer charges {fee} to set up plus {price} per shirt. What is the greatest number of shirts the team can order?', x: 'number of shirts ordered', ask: 'the biggest order that fits', cost: 'cost of that order', fixed: 'the set-up charge', one: 'the price of one shirt', thing: ['shirt', 'shirts'], fees: () => 5 * ri(9, 24), prices: [27, 29, 34, 38, 43], xs: [11, 30] }];
  B('alg.ineq_words', 3, () => {
    const c = pick(TRIPS), p = pick(PEOPLE), exact = ri(0, 2);
    return solve({ key: 'ineq_words.budget_fee', client: c.client, text: c.text(p), chips: { budget: RS, fee: RS, price: RS },
      vars: [{ sym: 'x', lets: [c.x, 'the most that can be spent', c.fixed, c.one], whole: true, neg: countNeg(c.thing[1]) }],
      mk: i => { const fee = c.fees(), price = pick(c.prices), x = ri(c.xs[0], c.xs[1]), budget = fee + price * x + (i === exact ? 0 : ri(1, price - 1)); return { budget, fee, price, sol: { x } }; },
      model: ['fee + price*x <= budget'],
      steps: [[cap(c.cost), 'fee + price*x', k => k.fee + k.price * k.sol.x]], via: '[0] <= budget',
      asks: [[c.ask, 'x', ' ' + c.thing[1]], ['money left in the budget', 'budget - fee - price*x', 'R$'], [c.cost, 'fee + price*x', 'R$']],
      check: (k, v) => { const cost = k.fee + k.price * v.x, best = Math.floor((k.budget - k.fee) / k.price + 1e-9); return cost > k.budget + 1e-9 ? `${nn(v.x)} ${pl(v.x, c.thing[0], c.thing[1])} would cost ${rs(cost)}: over the ${rs(k.budget)} limit.` : v.x < best - 1e-9 ? `${nn(v.x)} ${pl(v.x, c.thing[0], c.thing[1])} cost ${rs(cost)}; the ${rs(k.budget)} limit has room for ${best}.` : `${nn(v.x)} ${pl(v.x, c.thing[0], c.thing[1])} cost ${rs(cost)}, inside the ${rs(k.budget)} limit; one more would not fit.`; },
      why: k => [`let x = ${c.x}`, 'fixed cost + price × x, and "at most" means ≤', `${nn(k.fee)} + ${nn(k.price)}x ≤ ${nn(k.budget)}`, 'the greatest whole x that fits'] });
  });
  const GOALS = [
    { client: 'Savings jar', text: p => `${p.n} has {start} saved. ${cap(p.s)} adds {rate} every week. ${cap(p.s)} needs at least {goal} for a console. What is the least number of weeks ${p.s} must keep saving?`, x: 'weeks of saving', ask: 'how soon the console is paid for', after: 'money saved after those weeks', short: 'money still missing today', per: 'money added per week', step: 'week', chip: RS, au: 'R$', u: rs, target: 'the console',
      nice: g => 10 * Math.round(g / 10), mk: () => ({ start: 10 * ri(8, 45), rate: 5 * ri(7, 19), k: ri(6, 30) }) },
    { client: 'Stream team', text: () => 'A streamer has {start} followers. The streamer gains {rate} followers a day. Partner status needs at least {goal} followers. What is the least number of days until the streamer qualifies?', x: 'days until the streamer qualifies', ask: 'how soon partner status comes', after: 'followers after those days', short: 'followers still missing today', per: 'followers gained per day', step: 'day', chip: {}, au: ' followers', u: x => nn(x) + ' followers', target: 'partner status',
      nice: g => 10 * Math.round(g / 10), mk: () => ({ start: 10 * ri(120, 480), rate: ri(24, 68), k: ri(9, 45) }) },
    { client: 'Update server', text: () => 'A game update has {start} GB downloaded so far. It downloads {rate} GB more each minute. The game can start once at least {goal} GB are in. What is the least number of whole minutes until it can start?', x: 'minutes of waiting', ask: 'how soon the game can start', after: 'GB downloaded after those minutes', short: 'GB still missing now', per: 'GB downloaded per minute', step: 'minute', chip: {}, au: ' GB', u: x => nn(x) + ' GB', target: 'the game',
      nice: g => round(g, 1), mk: () => ({ start: ri(4, 30) / 2, rate: pick([0.4, 0.6, 0.8, 1.2, 1.5]), k: ri(8, 40) }) }];
  B('alg.ineq_words', 3, () => {
    const c = pick(GOALS), p = pick(PEOPLE), exact = ri(0, 2);
    return solve({ key: 'ineq_words.at_least', client: c.client, text: c.text(p), chips: { start: c.chip, rate: c.chip, goal: c.chip },
      vars: [{ sym: 'x', lets: [c.x, c.after, c.short, c.per], whole: true, neg: countNeg(c.step + 's') }],
      mk: i => { const m = c.mk(), top = r2(m.start + m.rate * m.k), goal = i === exact ? top : c.nice(top - m.rate * ri(2, 8) / 10); return i === exact || (goal < top - 1e-9 && goal > top - m.rate + 1e-9) ? { start: m.start, rate: m.rate, goal, sol: { x: m.k } } : null; },
      model: ['start + rate*x >= goal'],
      steps: [[cap(c.after), 'start + rate*x', k => k.start + k.rate * k.sol.x]], via: '[0] >= goal',
      asks: [[c.ask, 'x', ' ' + c.step + 's'], [c.after, 'start + rate*x', c.au], [c.short, 'goal - start', c.au]],
      check: (k, v) => { const have = k.start + k.rate * v.x, need = Math.ceil((k.goal - k.start) / k.rate - 1e-9); return have < k.goal - 1e-9 ? `After ${nn(v.x)} ${pl(v.x, c.step)} that makes ${c.u(have)}: still short of the ${c.u(k.goal)} for ${c.target}.` : v.x > need + 1e-9 ? `After ${nn(v.x)} ${pl(v.x, c.step)} that makes ${c.u(have)}, but ${c.u(k.goal)} was already reached after ${need}.` : `After ${nn(v.x)} ${pl(v.x, c.step)} that makes ${c.u(have)}: enough for the ${c.u(k.goal)}, and not a ${c.step} sooner.`; },
      why: k => [`let x = ${c.x}`, 'start + rate × x, and "at least" means ≥', `${nn(k.start)} + ${nn(k.rate)}x ≥ ${nn(k.goal)}`, 'the least whole x that works'] });
  });

  /* =====================================================================================
     psd.pct_change_words · psd.pct_reverse · psd.pct_successive
     Tier 1: the % is a chip worth its fraction (15% = 0.15) and he builds ( 1 − p ) himself.
     Tier 2 and up: the % is only read (tile:false); the tray offers ready multipliers (mult:true): the right one
     and the classic wrong ones (for "15% off": 0.85, 0.15, 1.15). Choosing the multiplier is the whole point.
     ===================================================================================== */
  const ITEMS = [['A jacket', 'a jacket'], ['A pair of headphones', 'a pair of headphones'], ['A backpack', 'a backpack'], ['A pair of football boots', 'a pair of football boots'], ['A gaming mouse', 'a gaming mouse'], ['A skateboard', 'a skateboard']];
  const priceNeg = what => x => `Your rig makes ${what} ${rs(x)}. A price cannot be negative: a percent change multiplies the price, it is not taken off as a plain number.`;
  B('psd.pct_change_words', 1, () => {
    const it = pick(ITEMS);
    return solve({ key: 'pct_change.off', client: 'Sale rack', text: `${it[0]} costs {price}. It is on sale for {p} off. What is the sale price?`,
      chips: { price: RS, p: PCT }, consts: [1],
      vars: [{ sym: 'x', lets: ['the sale price', 'the discount in reais', 'the original price'], neg: priceNeg('the sale price') }],
      mk: () => { const price = 20 * ri(4, 24), p = pick([0.1, 0.15, 0.2, 0.25, 0.3, 0.4]); return { price, p, sol: { x: r2(price * (1 - p)) } }; },
      model: ['x = price*(1 - p)'],
      asks: [['what it costs in the sale', 'x', 'R$'], ['the discount in reais', 'price*p', 'R$'], ['the original price', 'price', 'R$']],
      check: (k, v) => (v.x > k.price ? `A sale price of ${rs(v.x)} is ${rs(v.x - k.price)} MORE than the ${rs(k.price)} it cost before; the tag says ${pc(k.p)} off.`
        : `A sale price of ${rs(v.x)} means ${rs(k.price - v.x)} off, which is ${pc((k.price - v.x) / k.price)} of ${rs(k.price)}; the tag says ${pc(k.p)} off.`),
      why: k => [`${pc(k.p)} off leaves ${pc(1 - k.p)} of the price`, `multiplier: 1 − ${nn(k.p)} = ${nn(1 - k.p)}`, `x = ${nn(k.price)} × (1 − ${nn(k.p)})`] });
  });
  const RISES = [
    { client: 'Streaming plan', text: 'A streaming plan used to cost {extra} a month. Last year it cost {old} a month. This year\'s price is {p} greater than last year\'s. What is this year\'s monthly price?', olds: () => ri(39, 119) / 2, before: 'the price it used to cost' },
    { client: 'Bus company', text: 'A bus fare used to be {extra}. Last year it was {old}. This year\'s fare is {p} greater than last year\'s. What is this year\'s fare?', olds: () => pick([4.5, 5, 5.5, 6.5, 7.5]), before: 'the fare it used to be' },
    { client: 'Gym desk', text: 'When it opened, a gym charged {extra} a month. Last year it charged {old} a month. This year\'s price is {p} greater than last year\'s. What is this year\'s monthly price?', olds: () => ri(139, 259) / 2, before: 'the price when it opened' }];
  B('psd.pct_change_words', 2, () => {
    const c = pick(RISES);
    return solve({ key: 'pct_change.rise', client: c.client, text: c.text,
      chips: { old: RS, extra: DECOY_RS, p: SEEN, grow: MULT, frac: MULT, keep: MULT },
      vars: [{ sym: 'x', lets: ['this year\'s price', 'the rise in reais', 'last year\'s price', c.before], neg: priceNeg('this year\'s price') }],
      mk: () => { const old = c.olds(), p = 2 * ri(2, 14) / 100; return { old, extra: r2(old * pick([0.8, 0.9, 0.7])), p, grow: r2(1 + p), frac: p, keep: r2(1 - p), sol: { x: r2(old * (1 + p)) } }; },
      model: ['x = old*grow'],
      asks: [['what it costs now', 'x', 'R$'], ['the rise in reais', 'x - old', 'R$'], ['what it cost last year', 'old', 'R$']],
      check: (k, v) => (v.x < k.old ? `A price of ${rs(v.x)} would be LOWER than last year's ${rs(k.old)}. The brief says ${pc(k.p)} greater.`
        : `A price of ${rs(v.x)} is a change of ${rs(v.x - k.old)}, which is ${pc((v.x - k.old) / k.old)} of ${rs(k.old)}. The brief says ${pc(k.p)} greater.`),
      why: k => [`${pc(k.p)} greater: this year's price is ${pc(1 + k.p)} of last year's`, `as a multiplier that is ${nn(1 + k.p)}`, `x = ${nn(k.old)} × ${nn(1 + k.p)}`, `(× ${nn(k.p)} would give only the rise)`] });
  });
  const GREW_BY = [
    { client: 'Club office', text: 'A club had {old} members last year. It has {now} members this year. This year\'s number is what percent greater than last year\'s?', things: 'members', extraLet: 'the number of new members', has: 'the club has' },
    { client: 'Channel stats', text: 'A channel had {old} subscribers in March. It had {now} subscribers in April. April\'s number is what percent greater than March\'s?', things: 'subscribers', extraLet: 'the number of new subscribers', has: 'the channel has' },
    { client: 'Ticket office', text: 'A match drew {old} fans last season. It drew {now} fans this season. This season\'s crowd is what percent greater than last season\'s?', things: 'fans', extraLet: 'the number of extra fans', has: 'the match drew' }];
  B('psd.pct_change_words', 3, () => {
    const c = pick(GREW_BY);
    return solve({ key: 'pct_change.what_pct', client: c.client, text: c.text,
      chips: { old: {}, now: {} }, consts: [1, 100],
      vars: [{ sym: 'x', lets: ['the percent increase', c.extraLet, 'the multiplier from old to new', `the new number of ${c.things}`],
        neg: x => `Your rig says the number changed by ${nn(x)}%. The change cannot be negative here: the number went UP, so compare the rise with the old number.` }],
      mk: () => { const old = 40 * ri(3, 24), x = pick([4, 6, 8, 12, 12.5, 14, 16, 17.5, 18, 22, 24, 26, 28, 32, 36, 37.5, 44, 48, 56, 62.5, 64, 72, 84, 112, 136]), now = old * (100 + x) / 100; return dp(now, 0) && old !== 100 && old !== x ? { old, now: Math.round(now), sol: { x } } : null; },
      model: ['old*(1 + x/100) = now'],
      asks: [['how much bigger, as a percent', 'x', '%'], [c.extraLet, 'now - old', ' ' + c.things], ['the multiplier from old to new', 'now/old', '']],
      check: (k, v) => `Growing ${nn(v.x)}% from ${nn(k.old)} gives ${nn(k.old * (1 + v.x / 100))} ${c.things}. But ${c.has} ${nn(k.now)}.`,
      why: k => ['let x = the percent increase', 'old × (1 + x ÷ 100) = new: a percent of the OLD number', `${nn(k.old)} × (1 + x ÷ 100) = ${nn(k.now)}`] });
  });

  B('psd.pct_reverse', 1, () => {
    const it = pick(ITEMS);
    return solve({ key: 'pct_reverse.sale', client: 'Sale rack', text: `After a {p} discount, ${it[1]} costs {sale}. What was the original price?`,
      chips: { p: PCT, sale: RS }, consts: [1],
      vars: [{ sym: 'x', lets: ['the original price', 'the sale price', 'the discount in reais'], neg: priceNeg('the original price') }],
      mk: () => { const x = 20 * ri(4, 30), p = pick([0.1, 0.15, 0.2, 0.25, 0.3, 0.4]); return { p, sale: r2(x * (1 - p)), sol: { x } }; },
      model: ['x*(1 - p) = sale'],
      asks: [['what it cost before the sale', 'x', 'R$'], ['the discount in reais', 'x - sale', 'R$'], ['the sale price', 'sale', 'R$']],
      check: (k, v) => `${pc(k.p)} off ${rs(v.x)} takes away ${rs(k.p * v.x)} and leaves ${rs(v.x * (1 - k.p))}. The tag says ${rs(k.sale)}.`,
      why: k => ['let x = the original price', `the ${pc(k.p)} is taken from x, not from the sale price`, `x × (1 − ${nn(k.p)}) = ${nn(k.sale)}`] });
  });
  const HIKES = [
    { client: 'Gym desk', text: 'A gym raised its monthly price by {p}. The plan now costs {now} a month. The joining fee is still {extra}. What was the monthly price before the rise?', xs: () => ri(120, 280) / 2, ex: () => 10 * ri(8, 25), decoyLet: 'the joining fee' },
    { client: 'Ticket office', text: 'A concert raised its ticket price by {p}. A ticket now costs {now}. Parking costs another {extra}. What did a ticket cost before the rise?', xs: () => ri(150, 480) / 2, ex: () => 5 * ri(4, 12), decoyLet: 'the price of parking' },
    { client: 'Phone shop', text: 'A phone company raised its data plan price by {p}. The plan now costs {now} a month. The SIM card costs {extra}. What did the plan cost before the rise?', xs: () => ri(70, 180) / 2, ex: () => pick([10, 15, 20, 25]), decoyLet: 'the price of the SIM card' }];
  B('psd.pct_reverse', 2, () => {
    const c = pick(HIKES);
    return solve({ key: 'pct_reverse.rise', client: c.client, text: c.text,
      chips: { p: SEEN, now: RS, extra: DECOY_RS, grow: MULT, frac: MULT, keep: MULT },
      vars: [{ sym: 'x', lets: ['the price before the rise', 'the price now', 'the rise in reais', c.decoyLet], neg: priceNeg('the old price') }],
      mk: () => { const x = c.xs(), p = 2 * ri(2, 14) / 100; return { p, now: r2(x * (1 + p)), extra: c.ex(), grow: r2(1 + p), frac: p, keep: r2(1 - p), sol: { x } }; },
      model: ['x*grow = now'],
      asks: [['what it used to cost', 'x', 'R$'], ['the rise in reais', 'now - x', 'R$'], ['the price now', 'now', 'R$']],
      check: (k, v) => `${an(pc(k.p))}${pc(k.p)} rise on ${rs(v.x)} adds ${rs(k.p * v.x)} and gives ${rs(v.x * (1 + k.p))}. The price now is ${rs(k.now)}.`,
      why: k => ['let x = the price before the rise', `the rise is ${pc(k.p)} of x, so x × ${nn(1 + k.p)} is the price now`, `x × ${nn(1 + k.p)} = ${nn(k.now)}`, `(${nn(k.now)} × ${nn(1 - k.p)} takes ${pc(k.p)} off the WRONG price)`] });
  });

  const UPDOWN = [
    { client: 'Price desk', text: 'A shop raises all its prices by {up}. Later, it takes {down} off the raised prices. Build F(P), the final price for a starting price of P reais.' },
    { client: 'Game store', text: 'A game\'s price goes up {up} at launch. Later, a sale takes {down} off that price. Build F(P), the sale price for a starting price of P reais.' }];
  const belowZero = (k, v) => `Your rig prices it at ${rs(v.out)}. A price cannot be negative: each percent change multiplies what is there.`;
  B('psd.pct_successive', 1, () => {
    const c = pick(UPDOWN);
    return model({ key: 'pct_successive.up_down', client: c.client, text: c.text, chips: { up: PCT, down: PCT }, consts: [1],
      mk: () => ({ up: pick([0.1, 0.2, 0.25, 0.3, 0.5]), down: pick([0.1, 0.2, 0.25, 0.3, 0.4]) }),
      target: { fn: 'F', var: 'P', label: 'final price of an item that first cost P reais', expr: 'P*(1 + up)*(1 - down)', samples: [100, 200, 50, 80] },
      neg: belowZero,
      check: (k, v) => `Start at ${rs(v.P)}: +${pc(k.up)} makes ${rs(v.P * (1 + k.up))}, then ${pc(k.down)} off the ${rs(v.P * (1 + k.up))} leaves ${rs(v.P * (1 + k.up) * (1 - k.down))}. Your rig says ${rs(v.out)}.`,
      why: k => [`up ${pc(k.up)}: × (1 + ${nn(k.up)})`, `then ${pc(k.down)} off the new price: × (1 − ${nn(k.down)})`, `F(P) = P × ${nn(1 + k.up)} × ${nn(1 - k.down)}`, 'percents in a row multiply; they never add'] });
  });
  B('psd.pct_successive', 2, () => model({ key: 'pct_successive.twice_off', client: 'Console store',
    text: 'A store takes {a} off a console. Members get another {b} off that lower price. Non-members pay {extra} for delivery. Build F(P), the member price of a console listed at P reais.',
    chips: { a: SEEN, b: SEEN, extra: DECOY_RS, ka: MULT, kb: MULT, sum: MULT, fa: MULT, fb: MULT },
    mk: () => { const a = pick([0.12, 0.15, 0.18, 0.3, 0.35, 0.45]), b = pick([0.04, 0.05, 0.08, 0.12, 0.15]); return { a, b, extra: pick([25, 40, 60, 75]), ka: r2(1 - a), kb: r2(1 - b), sum: r2(1 - a - b), fa: a, fb: b }; },
    target: { fn: 'F', var: 'P', label: 'member price of a console listed at P reais', expr: 'P*ka*kb', samples: [1000, 2000, 500, 100] },
    neg: belowZero,
    check: (k, v) => `Start at ${rs(v.P)}: ${pc(k.a)} off leaves ${rs(v.P * (1 - k.a))}, then ${pc(k.b)} off the ${rs(v.P * (1 - k.a))} leaves ${rs(v.P * (1 - k.a) * (1 - k.b))}. Your rig says ${rs(v.out)}.`,
    why: k => [`${pc(k.a)} off: × ${nn(1 - k.a)}`, `another ${pc(k.b)} off the lower price: × ${nn(1 - k.b)}`, `F(P) = P × ${nn(1 - k.a)} × ${nn(1 - k.b)}`, `not × ${nn(1 - k.a - k.b)}: the second cut is on a smaller price`] }));
  const UNDO = [['Phone shop', 'A phone\'s price rose {up}. Then it fell {down} in a sale. It now costs {now}. What was the price before both changes?', 'the phone costs'],
    ['Bike shop', 'A bike\'s price went up {up}. Then it came down {down} in a sale. It now costs {now}. What was the price before both changes?', 'the bike costs'],
    ['Console store', 'A console\'s price rose {up} at launch. Then it dropped {down}. It now costs {now}. What was the price before both changes?', 'the console costs']];
  B('psd.pct_successive', 3, () => {
    const c = pick(UNDO);
    return solve({ key: 'pct_successive.undo', client: c[0], text: c[1], chips: { up: SEEN, down: SEEN, now: RS, gu: MULT, kd: MULT, net: MULT, fu: MULT, fd: MULT },
      vars: [{ sym: 'x', lets: ['the price before both changes', 'the price now', 'the price between the two changes', 'the overall change in reais'], neg: priceNeg('the first price') }],
      mk: () => { const x = 100 * ri(8, 36), up = 5 * ri(1, 8) / 100, down = 5 * ri(1, 8) / 100; return { up, down, now: r2(x * (1 + up) * (1 - down)), gu: r2(1 + up), kd: r2(1 - down), net: r2(1 + up - down), fu: up, fd: down, sol: { x } }; },
      model: ['x*gu*kd = now'],
      asks: [['what it cost at the start', 'x', 'R$'], ['the price between the two changes', 'x*gu', 'R$'], ['the overall change in reais', 'now - x', 'R$']],
      check: (k, v) => `Start at ${rs(v.x)}: +${pc(k.up)} makes ${rs(v.x * (1 + k.up))}, then ${pc(k.down)} off the ${rs(v.x * (1 + k.up))} leaves ${rs(v.x * (1 + k.up) * (1 - k.down))}. But ${c[2]} ${rs(k.now)}.`,
      why: k => ['let x = the price before both changes', `up ${pc(k.up)} is × ${nn(1 + k.up)}; then ${pc(k.down)} off is × ${nn(1 - k.down)}`, `x × ${nn(1 + k.up)} × ${nn(1 - k.down)} = ${nn(k.now)}`, 'run the story forwards from x; the machine undoes it'] });
  });

  /* =====================================================================================
     psd.ratio_share
     ===================================================================================== */
  const RATIOS = [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [3, 7], [2, 7], [5, 7], [4, 7], [5, 8], [3, 8]];
  const partNeg = x => `Your rig makes one part worth ${rs(x)}. A share cannot be negative: check which side of the ratio is the bigger one.`;
  B('psd.ratio_share', 1, () => {
    const [P, Q] = two(), w = ri(0, 1);
    const ctx = pick([['Prize desk', `${P.n} and ${Q.n} win a {total} prize. They split it in the ratio {a} : {b}.`, 'the whole prize', 'the prize is'],
      ['Garage sale', `${P.n} and ${Q.n} sell old games for {total}. They share it in the ratio {a} : {b}.`, 'all the money from the sale', 'the sale made'],
      ['Stream team', `${P.n} and ${Q.n} earn {total} from streaming. They split it in the ratio {a} : {b}.`, 'all the income', 'the income was']]);
    return solve({ key: 'ratio_share.split', client: ctx[0], text: `${ctx[1]} How much does ${w ? Q.n : P.n} get?`, chips: { total: RS, a: {}, b: {} },
      vars: [{ sym: 'x', lets: ['the value of one part', `${P.n}'s share`, ctx[2]], neg: partNeg }],
      mk: () => { let [a, b] = pick(RATIOS); if (ri(0, 1)) [a, b] = [b, a]; const x = 5 * ri(1, 12); return { total: (a + b) * x, a, b, sol: { x } }; },
      model: ['a*x + b*x = total'],
      steps: [[`${P.n}'s share`, 'a*x', k => k.total * k.a / (k.a + k.b)], [`${Q.n}'s share`, 'b*x', k => k.total * k.b / (k.a + k.b)]], via: '[0] + [1] = total',
      asks: { ok: w, opts: [[`what ${P.n} gets`, 'a*x', 'R$'], [`what ${Q.n} gets`, 'b*x', 'R$'], ['the value of one part', 'x', 'R$']] },
      check: (k, v) => `With one part worth ${rs(v.x)}, ${P.n} gets ${rs(k.a * v.x)} and ${Q.n} gets ${rs(k.b * v.x)}. That is ${rs((k.a + k.b) * v.x)} in all, but ${ctx[3]} ${rs(k.total)}.`,
      why: k => ['let x = the value of one part', `${P.n} gets ${nn(k.a)}x, ${Q.n} gets ${nn(k.b)}x`, `${nn(k.a)}x + ${nn(k.b)}x = ${nn(k.total)}`, 'x is one part; the client wants a share'] });
  });
  B('psd.ratio_share', 2, () => {
    const [P, Q] = two();
    return solve({ key: 'ratio_share.diff', client: 'Stream team', text: `${P.n} and ${Q.n} split their streaming income in the ratio {a} : {b}. Last month, ${Q.n} got {extra} more than ${P.n}. This month, ${Q.n} got {diff} more than ${P.n}. How much did they earn in total this month?`,
      chips: { a: {}, b: {}, diff: RS, extra: DECOY_RS },
      vars: [{ sym: 'x', lets: ['the value of one part this month', 'the total income this month', `${P.n}'s share this month`, 'the gap last month'], neg: partNeg }],
      mk: () => { const [a, b] = pick(RATIOS), x = pick([7.5, 12.5, 13, 17.5, 19, 22.5, 27, 32.5, 46]), diff = r2((b - a) * x); return { a, b, diff, extra: r2(diff + pick([-1, 1]) * (b - a) * pick([2.5, 4, 5.5, 7])), sol: { x } }; },
      model: ['b*x - a*x = diff'],
      steps: [[`${P.n}'s share`, 'a*x', k => k.diff * k.a / (k.b - k.a)], [`${Q.n}'s share`, 'b*x', k => k.diff * k.b / (k.b - k.a)]], via: '[1] - [0] = diff',
      asks: [['what the two earned together this month', '(a + b)*x', 'R$'], ['the value of one part', 'x', 'R$'], [`what ${P.n} got`, 'a*x', 'R$']],
      check: (k, v) => `With one part worth ${rs(v.x)}, ${P.n} gets ${rs(k.a * v.x)} and ${Q.n} gets ${rs(k.b * v.x)}. That is a gap of ${rs((k.b - k.a) * v.x)}, and the brief says ${rs(k.diff)} this month.`,
      why: k => ['let x = the value of one part', `${P.n} gets ${nn(k.a)}x, ${Q.n} gets ${nn(k.b)}x`, `this month's gap: ${nn(k.b)}x − ${nn(k.a)}x = ${nn(k.diff)}`, `the client wants the total: ${nn(k.a)}x + ${nn(k.b)}x`] });
  });

  /* =====================================================================================
     psd.rate_units — one unit change at tiers 1 and 2, two chained at tier 3
     ===================================================================================== */
  const PER_SECS = [
    { client: 'Print room', text: 'A printer prints {n} pages every {secs} seconds. How many pages does it print in {mins} minutes?', things: 'pages', verb: 'printed', ns: [2, 9] },
    { client: 'Water works', text: 'A tap fills {n} litres every {secs} seconds. How many litres does it fill in {mins} minutes?', things: 'litres', verb: 'filled', ns: [2, 9] },
    { client: 'Bottling line', text: 'A machine caps {n} bottles every {secs} seconds. How many bottles does it cap in {mins} minutes?', things: 'bottles', verb: 'capped', ns: [4, 18] },
    { client: 'Sports lab', text: 'A resting heart beats {n} times every {secs} seconds. How many times does it beat in {mins} minutes?', things: 'beats', verb: 'counted', ns: [11, 23] }];
  const amountNeg = (things, small, big2) => x => `Your rig says ${nn(x)} ${things}. That cannot be negative: more ${big2} must mean more ${things}, once both times are in ${small}.`;
  B('psd.rate_units', 1, () => {
    const c = pick(PER_SECS);
    return solve({ key: 'rate_units.per_secs', client: c.client, text: c.text, chips: { n: {}, secs: {}, mins: {} }, consts: [60],
      vars: k => [{ sym: 'x', lets: [`${c.things} ${c.verb} in the ${nn(k.mins)} minutes`, `${c.things} ${c.verb} per second`, 'the time in seconds'], whole: true, neg: amountNeg(c.things, 'seconds', 'minutes') }],
      mk: () => { const secs = pick([12, 15, 20, 30, 40, 45]), mins = ri(2, 12), n = c.things === 'beats' ? Math.round(secs * ri(58, 78) / 60) : ri(c.ns[0], c.ns[1]); return (mins * 60) % secs ? null : { n, secs, mins, sol: { x: n * mins * 60 / secs } }; },
      model: ['x/(mins*60) = n/secs'],
      asks: k => [[`the total after ${nn(k.mins)} minutes`, 'x', ' ' + c.things], [`${c.things} per minute`, 'n/secs*60', ' ' + c.things], [`seconds in ${nn(k.mins)} minutes`, 'mins*60', ' seconds']],
      check: (k, v) => `${nn(v.x)} ${c.things} in ${nn(k.mins * 60)} seconds works out to ${nn(v.x * k.secs / (k.mins * 60))} every ${nn(k.secs)} seconds. The brief says ${nn(k.n)}.`,
      why: k => [`${nn(k.mins)} minutes = ${nn(k.mins)} × 60 seconds: same unit first`, `${c.things} ÷ seconds stays the same: x ÷ (${nn(k.mins)} × 60) = ${nn(k.n)} ÷ ${nn(k.secs)}`, `or x = ${nn(k.n)} ÷ ${nn(k.secs)} × ${nn(k.mins)} × 60`] });
  });
  const AWKWARD = [
    { client: 'Print room', text: 'A printer prints {n} pages every {secs} seconds. Its paper tray holds {extra} pages. How many pages does it print in {mins} minutes?', things: 'pages', small: 'seconds', big: 'minutes', decoyLet: 'pages in the paper tray', ex: () => 50 * ri(3, 11) },
    { client: 'Water works', text: 'A tap fills {n} litres every {secs} seconds. The bath under it holds {extra} litres. How many litres does it fill in {mins} minutes?', things: 'litres', small: 'seconds', big: 'minutes', decoyLet: 'litres the bath holds', ex: () => 10 * ri(14, 32) },
    { client: 'Bottling line', text: 'A machine caps {n} bottles every {secs} seconds. A crate holds {extra} bottles. How many bottles does it cap in {mins} minutes?', things: 'bottles', small: 'seconds', big: 'minutes', decoyLet: 'bottles in a crate', ex: () => pick([18, 28, 32, 54, 64]) },
    { client: 'Pump house', text: 'A pump moves {n} litres every {secs} minutes. Its tank holds {extra} litres. How many litres does it move in {mins} hours?', things: 'litres', small: 'minutes', big: 'hours', decoyLet: 'litres the tank holds', ex: () => 100 * ri(12, 45) }];
  B('psd.rate_units', 2, () => {
    const c = pick(AWKWARD);
    return solve({ key: 'rate_units.awkward', client: c.client, text: c.text, chips: { n: {}, secs: {}, extra: DECOY, mins: {} }, consts: [60],
      vars: k => [{ sym: 'x', lets: [`${c.things} in the ${nn(k.mins)} ${c.big}`, `${c.things} per ${c.small.slice(0, -1)}`, `the time in ${c.small}`, c.decoyLet], whole: true, neg: amountNeg(c.things, c.small, c.big) }],
      mk: () => { const secs = pick([16, 24, 36, 48, 50, 75, 80, 90]), mins = ri(7, 45), n = ri(7, 23); return (mins * 60) % secs ? null : { n, secs, extra: c.ex(), mins, sol: { x: n * mins * 60 / secs } }; },
      model: ['x/(mins*60) = n/secs'],
      asks: k => [[`the total after ${nn(k.mins)} ${c.big}`, 'x', ' ' + c.things], [`${c.things} per ${c.big.slice(0, -1)}`, 'n/secs*60', ' ' + c.things], [`${c.small} in ${nn(k.mins)} ${c.big}`, 'mins*60', ' ' + c.small]],
      check: (k, v) => `${nn(v.x)} ${c.things} in ${nn(k.mins * 60)} ${c.small} works out to ${nn(v.x * k.secs / (k.mins * 60))} every ${nn(k.secs)} ${c.small}. The brief says ${nn(k.n)}.`,
      why: k => [`${nn(k.mins)} ${c.big} = ${nn(k.mins)} × 60 ${c.small}: same unit first`, `x ÷ (${nn(k.mins)} × 60) = ${nn(k.n)} ÷ ${nn(k.secs)}`, `or x = ${nn(k.n)} ÷ ${nn(k.secs)} × ${nn(k.mins)} × 60`, `what it holds is not what it does, so leave ${nn(k.extra)} out`] });
  });
  const KM = [
    { client: 'Drone club', text: 'A drone flies {d} metres every {secs} seconds. How many kilometres does it cover in {mins} minutes?', it: 'the drone', fast: true },
    { client: 'Bike club', text: 'A cyclist covers {d} metres every {secs} seconds. How many kilometres does she cover in {mins} minutes?', it: 'the cyclist', fast: true },
    { client: 'Track team', text: 'A runner covers {d} metres every {secs} seconds. How many kilometres does he cover in {mins} minutes?', it: 'the runner', fast: false }];
  B('psd.rate_units', 3, () => {
    const c = pick(KM);
    return solve({ key: 'rate_units.km', client: c.client, text: c.text, chips: { d: {}, secs: {}, mins: {} }, consts: [60, 1000],
      vars: k => [{ sym: 'x', lets: [`kilometres covered in the ${nn(k.mins)} minutes`, 'metres covered per second', 'the time in seconds', `metres covered in the ${nn(k.mins)} minutes`],
        neg: x => `Your rig says ${nn(x)} km. A distance cannot be negative: more minutes must mean more kilometres.` }],
      mk: () => { const secs = pick([4, 5, 6, 8, 12, 15, 16, 25]), speed = c.fast ? ri(40, 125) / 10 : ri(25, 50) / 10, d = r2(speed * secs), mins = ri(5, 45), x = d * mins * 60 / (secs * 1000); return Number.isInteger(d) && dp(x, 2) && !dp(x, 0) ? { d, secs, mins, sol: { x: r2(x) } } : null; },
      model: ['x*1000/(mins*60) = d/secs'],
      asks: k => [[`the distance in ${nn(k.mins)} minutes, in km`, 'x', ' km'], [`metres covered in ${nn(k.mins)} minutes`, 'x*1000', ' m'], ['metres covered per minute', 'd/secs*60', ' m']],
      check: (k, v) => `${nn(v.x)} km in ${nn(k.mins)} minutes is ${nn(v.x * 1000)} m in ${nn(k.mins * 60)} s, or ${nn(v.x * 1000 * k.secs / (k.mins * 60))} m every ${nn(k.secs)} s. The brief says ${nn(k.d)} m.`,
      why: k => [`${nn(k.mins)} min = ${nn(k.mins)} × 60 s, and x km = 1000x m`, `metres ÷ seconds stays the same: 1000x ÷ (${nn(k.mins)} × 60) = ${nn(k.d)} ÷ ${nn(k.secs)}`, `or x = ${nn(k.d)} ÷ ${nn(k.secs)} × ${nn(k.mins)} × 60 ÷ 1000`] });
  });

  /* =====================================================================================
     psd.mean_missing
     ===================================================================================== */
  const MEANS = [
    { client: 'Quiz league', text: p => `${p.n}'s mean score on {n} quizzes is {m}. After ${p.h} {n1} quiz, ${p.h} mean is {m2}. What did ${p.s} score on the {n1} quiz?`, x: 'the score on the new quiz', ask: 'the mark on that last quiz', all: 'the total of all the scores', one: 'quiz', many: 'quizzes', unit: '', au: ' points', thing: 'A score', mk: () => ({ m: ri(58, 86), dm: pick([-3, -2, -1, 1, 2, 3, 4]) }) },
    { client: 'Stats desk', text: p => `Over {n} games, ${p.n} averages {m} points a game. After ${p.h} {n1} game, ${p.h} average is {m2}. How many points did ${p.s} score in the {n1} game?`, x: 'points scored in the new game', ask: 'the points from that last game', all: 'total points in all the games', one: 'game', many: 'games', unit: '', au: ' points', thing: 'A score', mk: () => ({ m: ri(11, 24), dm: pick([-2, -1, 1, 2, 3]) }) },
    { client: 'Playlist', text: () => 'A playlist has {n} songs with a mean length of {m} minutes. A {n1} song is added. Now the mean length is {m2} minutes. How many minutes long is the new song?', x: 'the length of the new song', ask: 'how long the added song lasts', all: 'total minutes of all the songs', one: 'song', many: 'songs', unit: ' min', au: ' minutes', thing: 'A song', mk: () => ({ m: pick([2.5, 3, 3.5, 4, 4.5]), dm: pick([-0.5, 0.5, 1]) }) }];
  B('psd.mean_missing', 1, () => {
    const c = pick(MEANS), p = pick(PEOPLE);
    return solve({ key: 'mean_missing.next', client: c.client, text: c.text(p), chips: cs => ({ n: {}, m: {}, n1: W(cs.map(k => ORD[k.n1])), m2: {} }), consts: [1],
      vars: [{ sym: 'x', lets: [c.x, 'the new mean', c.all],
        neg: x => `Your rig needs ${nn(x)}${c.unit} for the new ${c.one}. ${c.thing} cannot be below zero: work with totals (mean × how many), not with the means alone.` }],
      mk: () => { const g = c.mk(), n = ri(4, 6), m2 = g.m + g.dm, x = (n + 1) * m2 - n * g.m; return x >= 1 && (c.unit ? x <= 12 : x <= 100) && ![g.m, m2].includes(n + 1) ? { n, m: g.m, n1: n + 1, m2, sol: { x } } : null; },
      model: ['(n*m + x)/n1 = m2'],
      steps: [['The total before', 'n*m', k => k.n1 * k.m2 - k.sol.x], ['The total after', 'n*m + x', k => k.n1 * k.m2]], via: '[1]/n1 = m2',
      asks: k => [[c.ask, 'x', c.au], [`${c.all} (${nn(k.n1)} ${c.many})`, 'n1*m2', c.au], ['the change in the mean', 'm2 - m', c.au]],
      check: (k, v) => `With ${nn(v.x)}${c.unit} for the ${ORD[k.n1]} ${c.one}, the total is ${nn(k.n * k.m + v.x)}. Over ${nn(k.n1)} ${c.many} that is a mean of ${nn((k.n * k.m + v.x) / k.n1)}, and the brief says ${nn(k.m2)}.`,
      why: k => [`mean × count = total: ${nn(k.n)} × ${nn(k.m)} before`, `after: (${nn(k.n)} × ${nn(k.m)} + x) shared over ${nn(k.n1)}`, `(${nn(k.n)} × ${nn(k.m)} + x) ÷ ${nn(k.n1)} = ${nn(k.m2)}`] });
  });
  const TARGETS = [
    { client: 'Stats desk', text: p => `${p.n} has averaged {m} points a match over {n} matches. ${cap(p.h)} best match was {extra} points. ${cap(p.s)} wants ${p.h} average to be {m2} after the next match. How many points does ${p.s} need in that match?`, x: 'points needed in the next match', ask: 'the score the next match needs', all: 'total points after that match', sofar: 'total points so far', decoyLet: 'points in the best match', unit: 'points', one: 'match', many: 'matches', mk: () => ({ m: ri(110, 260) / 10, x: ri(8, 45) }) },
    { client: 'Screen time', text: p => `Over {n} days, ${p.n}'s screen time has averaged {m} hours a day. ${cap(p.h)} longest day was {extra} hours. After the next day, ${p.h} average will be {m2} hours. How many hours of screen time will ${p.s} have on that day?`, x: 'hours on the next day', ask: 'the screen time that next day', all: 'total hours after that day', sofar: 'total hours so far', decoyLet: 'hours on the longest day', unit: 'hours', one: 'day', many: 'days', mk: () => ({ m: ri(35, 68) / 10, x: ri(2, 24) / 2 }) },
    { client: 'Channel stats', text: () => 'A streamer\'s last {n} videos average {m} thousand views. The best video got {extra} thousand. The streamer wants an average of {m2} thousand after the next video. How many thousand views does the next video need?', x: 'thousand views for the next video', ask: 'the views the next video needs', all: 'total thousand views after that video', sofar: 'total thousand views so far', decoyLet: 'thousand views of the best video', unit: 'thousand views', one: 'video', many: 'videos', mk: () => ({ m: ri(120, 480) / 10, x: ri(20, 95) }) }];
  B('psd.mean_missing', 2, () => {
    const c = pick(TARGETS), p = pick(PEOPLE), hours = c.unit === 'hours';
    return solve({ key: 'mean_missing.target', client: c.client, text: c.text(p), chips: { m: {}, n: {}, extra: DECOY, m2: {} }, consts: [1],
      vars: [{ sym: 'x', lets: [c.x, 'the new average', c.sofar, c.decoyLet],
        neg: x => `Your rig asks for ${nn(x)} ${c.unit} in the next ${c.one}. That cannot be negative: work with totals (average × how many), not with the averages alone.`,
        max: x => (hours && x > 24 ? `Your rig asks for ${nn(x)} hours of screen time in a single day. A day cannot hold more than 24: check how many days the new total is shared over.` : null) }],
      mk: () => { const g = c.mk(), n = pick([4, 5, 7, 8, 9, 11]), m2 = (n * g.m + g.x) / (n + 1); return dp(m2, 1) && Math.abs(m2 - g.m) >= 0.3 ? { m: g.m, n, extra: r2(Math.max(g.m, g.x) + ri(3, 18) / (hours ? 2 : 1)), m2: round(m2, 1), sol: { x: g.x } } : null; },
      model: ['(n*m + x)/(n + 1) = m2'],
      steps: [['The total so far', 'n*m', k => (k.n + 1) * k.m2 - k.sol.x], ['The total after', 'n*m + x', k => (k.n + 1) * k.m2]], via: '[1]/(n + 1) = m2',
      asks: [[c.ask, 'x', ' ' + c.unit], [c.all, '(n + 1)*m2', ' ' + c.unit], ['how far that is from the current average', 'x - m', ' ' + c.unit]],
      check: (k, v) => `With ${nn(v.x)}, the total is ${nn(k.n * k.m + v.x)} ${c.unit} over ${nn(k.n + 1)} ${c.many}. That is an average of ${nn((k.n * k.m + v.x) / (k.n + 1))}, and the brief asks for ${nn(k.m2)}.`,
      why: k => [`total so far = ${nn(k.n)} × ${nn(k.m)}`, `after one more ${c.one} there are ${nn(k.n)} + 1 of them`, `(${nn(k.n)} × ${nn(k.m)} + x) ÷ (${nn(k.n)} + 1) = ${nn(k.m2)}`] });
  });

  /* =====================================================================================
     psd.mixture   (stage 2)
     ===================================================================================== */
  const MIXES = [
    { client: 'Juice bar', pure: 'mango pulp', stuff: 'juice',
      t1: 'A jug has {a} litres of juice that is {pa} mango pulp. Leo adds {b} litres of juice that is {pb} pulp. How many litres of pulp are in the jug now?',
      t3: 'A cooler holds {b} litres of juice that is {pb} mango pulp. Juice that is {pa} pulp is added. The mix ends up {pm} pulp. How many litres of juice were added?' },
    { client: 'Fuel station', pure: 'ethanol', stuff: 'fuel',
      t1: 'A tank holds {a} litres of fuel that is {pa} ethanol. A driver adds {b} litres of fuel that is {pb} ethanol. How many litres of pure ethanol are in the tank now?',
      t3: 'A tank holds {b} litres of fuel that is {pb} ethanol. Fuel that is {pa} ethanol is added. The blend ends up {pm} ethanol. How many litres of fuel were added?' },
    { client: 'Paint shop', pure: 'blue pigment', stuff: 'paint',
      t1: 'A tub has {a} litres of paint that is {pa} blue pigment. A painter adds {b} litres of paint that is {pb} pigment. How many litres of pigment are in the tub now?',
      t3: 'A tub holds {b} litres of paint that is {pb} blue pigment. Paint that is {pa} blue pigment is added. The new shade is {pm} blue pigment. How many litres of paint were added?' },
    { client: 'Energy stall', pure: 'syrup', stuff: 'energy drink',
      t1: 'A jug has {a} litres of energy drink that is {pa} syrup. A stall worker adds {b} litres that is {pb} syrup. How many litres of syrup are in the jug now?',
      t3: 'A jug holds {b} litres of energy drink that is {pb} syrup. Drink that is {pa} syrup is added. The mix ends up {pm} syrup. How many litres of drink were added?' }];
  B('psd.mixture', 1, () => {
    const c = pick(MIXES);
    return solve({ key: 'mixture.pure', client: c.client, text: c.t1, chips: { a: {}, pa: PCT, b: {}, pb: PCT },
      vars: [{ sym: 'x', lets: [`litres of ${c.pure} in the mix`, `litres of ${c.stuff} in the mix`, `the percent of ${c.pure} in the mix`],
        neg: x => `Your rig finds ${nn(x)} L of ${c.pure}. An amount cannot be negative: each part adds its own ${c.pure}.`,
        max: (x, k) => (x > k.a + k.b + 1e-9 ? `Your rig finds ${nn(x)} L of ${c.pure} in only ${nn(k.a + k.b)} L of ${c.stuff}. There cannot be more ${c.pure} than ${c.stuff}: take each percent of its OWN litres.` : null) }],
      mk: () => { const a = ri(2, 12), b = ri(2, 12), pa = 5 * ri(2, 18) / 100, pb = 5 * ri(2, 18) / 100; return { a, pa, b, pb, sol: { x: r2(pa * a + pb * b) } }; },
      model: ['x = pa*a + pb*b'],
      steps: [[`${cap(c.pure)} from the first part`, 'pa*a', k => k.sol.x - k.pb * k.b], [`${cap(c.pure)} added`, 'pb*b', k => k.sol.x - k.pa * k.a]], via: 'x = [0] + [1]',
      asks: [[`how much ${c.pure} there is now`, 'x', ' L'], [`litres of ${c.stuff} altogether`, 'a + b', ' L'], [`litres that are not ${c.pure}`, 'a + b - x', ' L']],
      check: (k, v) => `${pc(k.pa)} of ${nn(k.a)} L is ${nn(k.pa * k.a)} L, and ${pc(k.pb)} of ${nn(k.b)} L is ${nn(k.pb * k.b)} L. That makes ${nn(k.pa * k.a + k.pb * k.b)} L of ${c.pure}. Your rig says ${nn(v.x)} L.`,
      why: k => [`${c.pure} = amount × concentration, for each part`, `x = ${nn(k.pa)} × ${nn(k.a)} + ${nn(k.pb)} × ${nn(k.b)}`, 'percents of different amounts cannot just be added'] });
  });
  B('psd.mixture', 3, () => {
    const c = pick(MIXES);
    return solve({ key: 'mixture.add', client: c.client, text: c.t3, chips: { b: {}, pb: PCT, pa: PCT, pm: PCT },
      vars: k => [{ sym: 'x', lets: [`litres of the ${pc(k.pa)} ${c.stuff} added`, 'litres of mix at the end', `litres of ${c.pure} at the end`, `the percent of ${c.pure} in the mix`],
        neg: x => `Your rig says to add ${nn(x)} L. Nobody can pour in less than nothing, so it cannot be negative: the mix at the end is bigger than what was there.` }],
      mk: () => { const lo = 5 * ri(1, 9), hi = lo + 5 * ri(3, 10), pmv = lo + 5 * ri(1, (hi - lo) / 5 - 1), up = ri(0, 1), pa = (up ? hi : lo) / 100, pb = (up ? lo : hi) / 100, pm = pmv / 100, x = ri(2, 30), b = x * (pa - pm) / (pm - pb); return hi <= 95 && dp(b, 1) && round(b, 1) > 1 && b <= 40 && !eq(b, x) ? { b: round(b, 1), pb, pa, pm, sol: { x } } : null; },
      model: ['pa*x + pb*b = pm*(x + b)'],
      steps: [[`Litres of mix at the end`, 'x + b', k => (k.pa * k.sol.x + k.pb * k.b) / k.pm], [`${cap(c.pure)} at the end`, 'pa*x + pb*b', k => k.pm * (k.sol.x + k.b)]], via: '[1] = pm*[0]',
      asks: [['how much was poured in', 'x', ' L'], ['litres of mix at the end', 'x + b', ' L'], [`litres of ${c.pure} at the end`, 'pm*(x + b)', ' L']],
      check: (k, v) => { const vol = v.x + k.b, pure = k.pa * v.x + k.pb * k.b; return `Adding ${nn(v.x)} L makes ${nn(vol)} L holding ${nn(pure)} L of ${c.pure}. That is ${pc(pure / vol)} ${c.pure}, and the target is ${pc(k.pm)}.`; },
      why: k => [`track the ${c.pure}: amount × concentration`, `added: ${nn(k.pa)}x; already there: ${nn(k.pb)} × ${nn(k.b)}`, `the mix is (x + ${nn(k.b)}) litres at ${pc(k.pm)}`, `${nn(k.pa)}x + ${nn(k.pb)} × ${nn(k.b)} = ${nn(k.pm)}(x + ${nn(k.b)})`] });
  });

  /* =====================================================================================
     adv.exp_model   (stage 2)
     ===================================================================================== */
  const MULTI = [
    { client: 'Clip stats', text: 'A clip has {start} views. The number of views {k} every day. Build N(t), the views after t days.', label: 'views after t days', step: 'day', starts: () => 50 * ri(2, 18), ks: [2, 3] },
    { client: 'School gossip', text: 'A rumour is known by {start} students. That number {k} every hour. Build N(t), the students who know after t hours.', label: 'students who know after t hours', step: 'hour', starts: () => ri(3, 9), ks: [2, 3] },
    { client: 'Bio lab', text: 'A dish holds {start} bacteria. The number {k} every hour. Build N(t), the bacteria after t hours.', label: 'bacteria after t hours', step: 'hour', starts: () => 100 * ri(2, 15), ks: [2, 3] }];
  const shrunk = (k, v) => `Your rig says ${nn(v.out)}. It cannot drop below zero: growth by a factor only ever multiplies what is there.`;
  B('adv.exp_model', 1, () => {
    const c = pick(MULTI);
    return model({ key: 'exp_model.times', client: c.client, text: c.text, chips: cs => ({ start: {}, k: W(cs.map(q => GROWS[q.k])) }),
      mk: () => { const start = c.starts(), k = pick(c.ks); return start === k ? null : { start, k }; },
      target: { fn: 'N', var: 't', label: c.label, expr: 'start*k^t', samples: [0, 1, 2, 3] },
      neg: shrunk,
      check: (k, v) => (v.t === 0 ? `At t = 0 nothing has happened yet: ${nn(k.start)}. Your rig says ${nn(v.out)}.` : `After ${nn(v.t)} ${pl(v.t, c.step)}, ${nn(k.start)} has ${GREW[k.k]} ${nn(v.t)} ${pl(v.t, 'time')}: ${nn(k.start * Math.pow(k.k, v.t))}. Your rig says ${nn(v.out)}.`),
      why: k => [`each ${c.step} multiplies by ${nn(k.k)}`, `after t ${c.step}s: × ${nn(k.k)}, t times over`, `N(t) = ${nn(k.start)} × ${nn(k.k)}^t`] });
  });
  B('adv.exp_model', 2, () => {
    const up = ri(0, 1) === 1;
    const c = up
      ? pick([{ client: 'Channel stats', text: 'A channel has {start} followers. It grows by {p} every month. In the first month, that is {extra} more followers. Build N(t), the followers after t months.', fn: 'N', label: 'followers after t months', step: 'month', u: nn, starts: () => 100 * ri(12, 96) },
        { client: 'Town hall', text: 'A town has {start} people. Its population grows by {p} every year. In the first year, that is {extra} more people. Build N(t), the population after t years.', fn: 'N', label: 'population after t years', step: 'year', u: nn, starts: () => 1000 * ri(12, 95) }])
      : pick([{ client: 'Phone shop', text: 'A new phone costs {start}. Each year it loses {p} of its value. In the first year, that is {extra}. Build V(t), the phone\'s value in reais after t years.', fn: 'V', label: 'value in reais after t years', step: 'year', u: rs, starts: () => 100 * ri(14, 58) },
        { client: 'Bike shop', text: 'A new bike costs {start}. Each year it loses {p} of its value. In the first year, that is {extra}. Build V(t), the bike\'s value in reais after t years.', fn: 'V', label: 'value in reais after t years', step: 'year', u: rs, starts: () => 100 * ri(9, 45) }]);
    const f1 = k => (up ? 1 + k.p : 1 - k.p);
    return model({ key: up ? 'exp_model.percent_up' : 'exp_model.percent_down', client: c.client, text: c.text,
      chips: { start: up ? {} : RS, p: SEEN, extra: up ? DECOY : DECOY_RS, grow: MULT, frac: MULT, keep: MULT },
      mk: () => { const start = c.starts(), p = pick(up ? [0.04, 0.05, 0.08, 0.12, 0.15, 0.2] : [0.1, 0.15, 0.2, 0.25, 0.3]); return { start, p, extra: r2(start * p), grow: r2(1 + p), frac: p, keep: r2(1 - p) }; },
      target: { fn: c.fn, var: 't', label: c.label, expr: up ? 'start*grow^t' : 'start*keep^t', samples: [0, 1, 2, 3] },
      neg: up ? shrunk : (k, v) => `Your rig values it at ${rs(v.out)}. A value cannot be negative: losing a percent each ${c.step} multiplies what is left.`,
      check: (k, v) => (v.t === 0 ? `At t = 0 nothing has changed yet: ${c.u(k.start)}. Your rig says ${c.u(v.out)}.` : `After ${nn(v.t)} ${pl(v.t, c.step)}: ${c.u(k.start)}${(' × ' + nn(f1(k))).repeat(Math.max(0, Math.round(v.t)))} = ${c.u(k.start * Math.pow(f1(k), v.t))}. Your rig says ${c.u(v.out)}.`),
      why: k => [`${up ? 'growing' : 'losing'} ${pc(k.p)} each ${c.step} is × ${nn(f1(k))} each ${c.step}`, `after t ${c.step}s: × ${nn(f1(k))}, t times over`, `${c.fn}(t) = ${nn(k.start)} × ${nn(f1(k))}^t`, `the first ${c.step}'s ${nn(k.extra)} does not repeat: the base keeps changing`] });
  });
  const PERIODS = [
    { client: 'Bio lab', text: 'A colony has {start} bacteria. The number {k} every {period} hours. Build N(t), the number of bacteria after t hours.', label: 'bacteria after t hours', step: 'hour', starts: () => 100 * ri(2, 16), periods: [2, 3, 4, 5, 6] },
    { client: 'Fan page', text: 'A fan page has {start} followers. That number {k} every {period} weeks. Build N(t), the followers after t weeks.', label: 'followers after t weeks', step: 'week', starts: () => 50 * ri(3, 30), periods: [2, 3, 4, 6, 8] },
    { client: 'Meme desk', text: 'A meme has {start} shares. That number {k} every {period} minutes. Build N(t), the shares after t minutes.', label: 'shares after t minutes', step: 'minute', starts: () => 10 * ri(4, 40), periods: [5, 10, 15, 20, 30] }];
  B('adv.exp_model', 3, () => {
    const c = pick(PERIODS);
    return model({ key: 'exp_model.period', client: c.client, text: c.text, chips: cs => ({ start: {}, k: W(cs.map(q => GROWS[q.k])), period: {} }),
      mk: () => { const period = pick(c.periods), k = pick([2, 2, 3]); if (period === k) return null; return { start: c.starts(), k, period, samples: [0, period, 2 * period, 3 * period] }; },
      target: { fn: 'N', var: 't', label: c.label, expr: 'start*k^(t/period)', samples: [0, 6, 12, 18] },
      neg: shrunk,
      check: (k, v) => { const steps = v.t / k.period; return v.t === 0 ? `At t = 0 nothing has happened yet: ${nn(k.start)}. Your rig says ${nn(v.out)}.` : `${nn(v.t)} ${pl(v.t, c.step)} is ${nn(steps)} ${pl(steps, STEP[k.k])} (one every ${nn(k.period)}), so ${nn(k.start)} becomes ${nn(k.start * Math.pow(k.k, steps))}. Your rig says ${nn(v.out)}.`; },
      why: k => [`number of ${STEP[k.k]}s in t ${c.step}s: t ÷ ${nn(k.period)}`, `each one multiplies by ${nn(k.k)}`, `N(t) = ${nn(k.start)} × ${nn(k.k)}^(t ÷ ${nn(k.period)})`] });
  });

  /* =====================================================================================
     geo.perimeter_words — tier 1 is a five-tile build; one bracket at tier 2, two at tier 3
     ===================================================================================== */
  const lengthNeg = (what, u) => x => `Your rig makes ${what} ${nn(x)} ${u}. A length cannot be negative: every side adds to the perimeter.`;
  const EDGES = [
    { key: 'perimeter.square', sides: 4, client: 'Frame shop', text: 'A square photo frame uses {per} cm of wood around its edge. How long is each side?', u: 'cm', xr: [12, 60], shape: 'square' },
    { key: 'perimeter.square', sides: 4, client: 'Garden plan', text: 'A square vegetable patch has {per} m of fence around it. How long is each side?', u: 'm', xr: [3, 24], shape: 'square' },
    { key: 'perimeter.square', sides: 4, client: 'Sports hall', text: 'A square boxing ring has {per} m of rope around it. How long is each side?', u: 'm', xr: [4, 9], shape: 'square' },
    { key: 'perimeter.triangle', sides: 3, client: 'Sign shop', text: 'A road sign is an equilateral triangle. Its edge is {per} cm long all the way round. How long is each side?', u: 'cm', xr: [30, 95], shape: 'triangle' },
    { key: 'perimeter.triangle', sides: 3, client: 'Kit room', text: 'A club pennant is an equilateral triangle. It has {per} cm of gold braid around its edge. How long is each side?', u: 'cm', xr: [14, 48], shape: 'triangle' }];
  B('geo.perimeter_words', 1, () => {
    const c = pick(EDGES), sq = c.sides === 4;
    return solve({ key: c.key, client: c.client, text: c.text, chips: { per: {} }, consts: [2, 3, 4],
      vars: [{ sym: 'x', lets: [`the length of a side in ${c.u}`, `the distance all the way round in ${c.u}`, 'the number of sides'], neg: lengthNeg('each side', c.u) }],
      mk: () => { const x = sq && c.u === 'm' ? ri(2 * c.xr[0], 2 * c.xr[1]) / 2 : ri(c.xr[0], c.xr[1]); return { per: c.sides * x, sol: { x } }; },
      model: [`${c.sides}*x = per`],
      asks: sq ? [['how long one edge is', 'x', ' ' + c.u], ['half of the way round', 'per/2', ' ' + c.u], ['the area inside', 'x*x', ' ' + c.u + '²']]
        : [['how long one edge is', 'x', ' ' + c.u], ['half of the way round', 'per/2', ' ' + c.u], ['the length of a pair of sides', '2*x', ' ' + c.u]],
      check: (k, v) => `A ${c.shape} with sides of ${nn(v.x)} ${c.u} is ${nn(c.sides * v.x)} ${c.u} all the way round; the brief says ${nn(k.per)} ${c.u}.`,
      why: k => [`let x = the length of a side; a ${c.shape} has ${c.sides} equal sides`, 'perimeter = all the sides added up', `${c.sides}x = ${nn(k.per)}`] });
  });
  const RECTS = [['Sports hall', 'futsal court', 'm', 'metre', [24, 56], [8, 32]], ['Print room', 'poster', 'cm', 'centimetre', [40, 120], [10, 60]], ['Garden plan', 'garden', 'm', 'metre', [8, 36], [6, 24]], ['Pool crew', 'swimming pool', 'm', 'metre', [12, 30], [10, 50]]];
  B('geo.perimeter_words', 2, () => {
    const [client, thing0, u, uw, xr, dr] = pick(RECTS);
    return solve({ key: 'perimeter.longer', client, text: `A rectangular ${thing0} is {d} ${u} longer than it is wide. Its perimeter is {per} ${u}. Edging costs {extra} per ${uw}. How wide is it?`,
      chips: { d: {}, per: {}, extra: DECOY_RS }, consts: [2],
      vars: [{ sym: 'x', lets: [`the width in ${u}`, `the length in ${u}`, `the perimeter in ${u}`, 'the cost of the edging'], neg: lengthNeg('the width', u) }],
      mk: () => { const x = ri(xr[0], xr[1]) / 2, d = ri(dr[0], dr[1]) / 2; return eq(d, 2) ? null : { d, per: r2(4 * x + 2 * d), extra: pick([3.5, 4.8, 6.5, 7.9, 12.5]), sol: { x } }; },
      model: ['2*x + 2*(x + d) = per'],
      steps: [['The length', 'x + d', k => k.per / 2 - k.sol.x]], via: '2*x + 2*[0] = per',
      asks: [['how wide it is', 'x', ' ' + u], ['how long it is', 'x + d', ' ' + u], ['the cost of edging it', 'per*extra', 'R$']],
      check: (k, v) => `A width of ${nn(v.x)} ${u} gives a length of ${nn(v.x + k.d)} ${u} and a perimeter of ${nn(4 * v.x + 2 * k.d)} ${u}; the brief says ${nn(k.per)} ${u}.`,
      why: k => [`let x = the width, so the length is x + ${nn(k.d)}`, 'perimeter = 2 widths + 2 lengths', `2x + 2(x + ${nn(k.d)}) = ${nn(k.per)}`, 'the cost per metre tells you nothing about the size'] });
  });
  const RECTS3 = [['Print room', 'poster', 'cm', [20, 60], 3], ['Garden plan', 'garden', 'm', [4, 18], 3], ['Pool crew', 'swimming pool', 'm', [6, 15], 2], ['Flag maker', 'flag', 'cm', [30, 90], 2], ['Ground crew', 'football pitch', 'm', [45, 70], 2]];
  const PATHS = [
    { client: 'Garden plan', text: 'A rectangular garden is {d} m longer than it is wide. A path {b} m wide goes all around it. The fence around the outside of the path is {per} m long. How wide is the garden?', u: 'm', in: 'garden', strip: 'path', edge: 'the fence', bs: [0.5, 1, 1.5, 2], xr: [4, 24], dr: [2, 15] },
    { client: 'Pool crew', text: 'A rectangular pool is {d} m longer than it is wide. A deck {b} m wide goes all around it. The rail around the outside of the deck is {per} m long. How wide is the pool?', u: 'm', in: 'pool', strip: 'deck', edge: 'the rail', bs: [1, 1.5, 2, 2.5, 3], xr: [5, 15], dr: [4, 20] },
    { client: 'Frame shop', text: 'A rectangular photo is {d} cm longer than it is wide. A mount {b} cm wide goes all around it. The outer edge of the mount measures {per} cm. How wide is the photo?', u: 'cm', in: 'photo', strip: 'mount', edge: 'the outer edge', bs: [2, 3, 4, 5], xr: [9, 30], dr: [3, 12] }];
  B('geo.perimeter_words', 3, () => {
    if (ri(0, 1) === 0) {
      const c = pick(PATHS), u = c.u;
      return solve({ key: 'perimeter.path', client: c.client, text: c.text, chips: { d: {}, b: {}, per: {} }, consts: [2],
        vars: [{ sym: 'x', lets: [`the width of the ${c.in} in ${u}`, `the width of ${c.in} and ${c.strip} together in ${u}`, `the length of the ${c.in} in ${u}`, `the length of ${c.edge} in ${u}`], neg: lengthNeg(`the ${c.in}`, u) }],
        mk: () => { const x = ri(c.xr[0], c.xr[1]), d = ri(c.dr[0], c.dr[1]), b = pick(c.bs); return d === x || eq(d, b) || eq(d, 2) || eq(b, 2) ? null : { d, b, per: r2(4 * x + 2 * d + 8 * b), sol: { x } }; },
        model: ['2*(x + 2*b) + 2*(x + d + 2*b) = per'],
        steps: [[`The outer width`, 'x + 2*b', k => k.per / 2 - (k.sol.x + k.d + 2 * k.b)], [`The outer length`, 'x + d + 2*b', k => k.per / 2 - (k.sol.x + 2 * k.b)]], via: '2*[0] + 2*[1] = per',
        asks: [[`how wide the ${c.in} is`, 'x', ' ' + u], [`the width of ${c.in} and ${c.strip} together`, 'x + 2*b', ' ' + u], [`how long the ${c.in} is`, 'x + d', ' ' + u]],
        check: (k, v) => `A ${c.in} ${nn(v.x)} ${u} wide is ${nn(v.x + k.d)} ${u} long; with the ${c.strip} it is ${nn(v.x + 2 * k.b)} by ${nn(v.x + k.d + 2 * k.b)} ${u}, so ${c.edge} would be ${nn(4 * v.x + 2 * k.d + 8 * k.b)} ${u}. The brief says ${nn(k.per)} ${u}.`,
        why: k => [`let x = the width; the length is x + ${nn(k.d)}`, `the ${c.strip} adds ${nn(k.b)} at BOTH ends of each side`, `outer sides: x + 2 × ${nn(k.b)} and x + ${nn(k.d)} + 2 × ${nn(k.b)}`, `2(x + ${nn(2 * k.b)}) + 2(x + ${nn(k.d)} + ${nn(2 * k.b)}) = ${nn(k.per)}`] });
    }
    const [client, thing0, u, xr, kmax] = pick(RECTS3);
    return solve({ key: 'perimeter.times', client, text: `The length of a rectangular ${thing0} is {d} ${u} less than {k} its width. Its perimeter is {per} ${u}. What is its length?`,
      chips: cs => ({ d: {}, k: W(cs.map(c => TIMES[c.k])), per: {} }), consts: [2],
      vars: [{ sym: 'x', lets: [`the width in ${u}`, `the length in ${u}`, `the perimeter in ${u}`, 'the area'], neg: lengthNeg('the width', u) }],
      mk: () => { const x = ri(xr[0], xr[1]), k = ri(2, kmax), d = thing0 === 'football pitch' ? ri(21, 39) : pick([1, 3, 4, 5, 6, 7, 8, 9]); return k * x - d > x && d !== k ? { d, k, per: 2 * (x + k * x - d), sol: { x } } : null; },
      model: ['2*x + 2*(k*x - d) = per'],
      steps: [['The length', 'k*x - d', k => k.per / 2 - k.sol.x]], via: '2*x + 2*[0] = per',
      asks: [['how long it is', 'k*x - d', ' ' + u], ['how wide it is', 'x', ' ' + u], ['the area', 'x*(k*x - d)', ' ' + u + '²']],
      check: (k, v) => `A width of ${nn(v.x)} ${u} gives a length of ${nn(k.k * v.x - k.d)} ${u} and a perimeter of ${nn(2 * (v.x + k.k * v.x - k.d))} ${u}; the brief says ${nn(k.per)} ${u}.`,
      why: k => [`let x = the width; the length is ${nn(k.k)}x − ${nn(k.d)}`, 'perimeter = 2 widths + 2 lengths', `2x + 2(${nn(k.k)}x − ${nn(k.d)}) = ${nn(k.per)}`, 'the client wants the length, not x'] });
  });

  /* =====================================================================================
     adv.quad_words — one unknown, both sides written from x, then multiplied
     Every reference has exactly one positive root; the machine ignores the negative one.
     ===================================================================================== */
  const AREAS = [['Garden plan', 'garden', 'm', 'metres', [3, 14]], ['Print room', 'poster', 'cm', 'centimetres', [12, 40]], ['Rug stall', 'rug', 'm', 'metres', [2, 6]], ['Phone shop', 'tablet screen', 'cm', 'centimetres', [9, 22]]];
  B('adv.quad_words', 1, () => {
    if (ri(0, 2) === 0) {
      return solve({ key: 'quad.numbers', client: 'Puzzle desk', text: 'A pair of positive numbers differ by {d}. Their product is {prod}. What is the smaller number?',
        chips: { d: {}, prod: {} }, consts: [2],
        vars: [{ sym: 'x', lets: ['the smaller number', 'the larger number', 'the product'], whole: true, neg: x => `Your rig makes the smaller number ${nn(x)}. That cannot be: the brief says both numbers are positive.` }],
        mk: () => { const x = ri(3, 19), d = pick([1, 3, 4, 5, 6, 7, 8, 9, 11]); return { d, prod: x * (x + d), sol: { x } }; },
        model: ['x*(x + d) = prod'],
        steps: [['The larger number', 'x + d', k => k.prod / k.sol.x]], via: 'x*[0] = prod',
        asks: [['the lower one of the pair', 'x', ''], ['the higher one of the pair', 'x + d', ''], ['the sum of the pair', 'x + x + d', '']],
        check: (k, v) => `If the smaller number is ${nn(v.x)}, the larger is ${nn(v.x + k.d)}. Their product is ${nn(v.x * (v.x + k.d))}, and the brief says ${nn(k.prod)}.`,
        why: k => [`let x = the smaller number; the larger is x + ${nn(k.d)}`, 'product = one times the other', `x(x + ${nn(k.d)}) = ${nn(k.prod)}`, 'the machine keeps the positive x'] });
    }
    const [client, thing0, u, uw, xr] = pick(AREAS);
    return solve({ key: 'quad.rect', client, text: `A rectangular ${thing0} is {d} ${u} longer than it is wide. Its area is {area} square ${uw}. How wide is it?`,
      chips: { d: {}, area: {} }, consts: [2],
      vars: [{ sym: 'x', lets: [`the width in ${u}`, `the length in ${u}`, 'the area'], whole: true, neg: lengthNeg('the width', u) }],
      mk: () => { const x = ri(xr[0], xr[1]), d = pick([1, 3, 4, 5, 6, 7, 8, 9]); return { d, area: x * (x + d), sol: { x } }; },
      model: ['x*(x + d) = area'],
      steps: [['The length', 'x + d', k => k.area / k.sol.x]], via: 'x*[0] = area',
      asks: [['how wide it is', 'x', ' ' + u], ['how long it is', 'x + d', ' ' + u], ['the perimeter', '2*(x + x + d)', ' ' + u]],
      check: (k, v) => `A width of ${nn(v.x)} ${u} gives a length of ${nn(v.x + k.d)} ${u} and an area of ${nn(v.x * (v.x + k.d))} square ${uw}. The brief says ${nn(k.area)}.`,
      why: k => [`let x = the width, so the length is x + ${nn(k.d)}`, 'area = width × length (adding them is the way round)', `x(x + ${nn(k.d)}) = ${nn(k.area)}`, 'the machine keeps the positive x'] });
  });
  const FRAMES = [
    { client: 'Garden plan', text: 'A square garden has a path {b} m wide all around it. The garden and path together cover {total} square metres. Paving costs {extra} per square metre. How long is each side of the garden?', u: 'm', in: 'the garden', out: 'garden plus path', strip: 'the path', decoyLet: 'the cost of the paving' },
    { client: 'Frame shop', text: 'A square photo has a frame {b} cm wide all around it. The photo and frame together cover {total} square centimetres. The glass costs {extra}. How long is each side of the photo?', u: 'cm', in: 'the photo', out: 'photo plus frame', strip: 'the frame', decoyLet: 'the cost of the glass' },
    { client: 'Pool crew', text: 'A square pool has a deck {b} m wide all around it. The pool and deck together cover {total} square metres. Decking costs {extra} per square metre. How long is each side of the pool?', u: 'm', in: 'the pool', out: 'pool plus deck', strip: 'the deck', decoyLet: 'the cost of the decking' }];
  B('adv.quad_words', 2, () => {
    const c = pick(FRAMES);
    return solve({ key: 'quad.frame', client: c.client, text: c.text, chips: { b: {}, total: {}, extra: DECOY_RS }, consts: [2],
      vars: [{ sym: 'x', lets: [`the side of ${c.in}`, `the side of ${c.out}`, `the area of ${c.in}`, c.decoyLet], neg: lengthNeg(`the side of ${c.in}`, c.u) }],
      mk: () => { const b = pick([0.5, 0.75, 1.5, 2.5, 3.5]), s = ri(9, 34), x = s - 2 * b; return x >= 3 ? { b, total: s * s, extra: pick([38, 45, 65, 85, 120]), sol: { x } } : null; },
      model: ['(x + 2*b)^2 = total'],
      steps: [[`The side of ${c.out}`, 'x + 2*b', k => Math.sqrt(k.total)]], via: '[0]^2 = total',
      asks: [[`how long one edge of ${c.in} is`, 'x', ' ' + c.u], [`the side of ${c.out}`, 'x + 2*b', ' ' + c.u], [`the area of ${c.in} alone`, 'x*x', ' ' + c.u + '²']],
      check: (k, v) => `A side of ${nn(v.x)} ${c.u}, plus ${nn(k.b)} ${c.u} at BOTH ends, makes ${nn(v.x + 2 * k.b)} ${c.u}. And ${nn(v.x + 2 * k.b)} squared is ${nn(Math.pow(v.x + 2 * k.b, 2))}, but the brief says ${nn(k.total)}.`,
      why: k => [`let x = the side of ${c.in}`, `${c.strip} adds ${nn(k.b)} at both ends: x + 2 × ${nn(k.b)}`, `(x + 2 × ${nn(k.b)})² = ${nn(k.total)}`, 'the price changes the bill, not the size'] });
  });
  const BORDERS = [
    { client: 'Garden plan', text: 'A lawn is {l} m long and {w} m wide. A path of the same width goes all around it. The lawn and path together cover {total} square metres. How wide is the path?', u: 'm', strip: 'path', in: 'the lawn' },
    { client: 'Pool crew', text: 'A pool is {l} m long and {w} m wide. A deck of the same width goes all around it. The pool and deck together cover {total} square metres. How wide is the deck?', u: 'm', strip: 'deck', in: 'the pool' },
    { client: 'Frame shop', text: 'A painting is {l} cm long and {w} cm wide. A frame of the same width goes all around it. The painting and frame together cover {total} square centimetres. How wide is the frame?', u: 'cm', strip: 'frame', in: 'the painting', scale: 4 }];
  B('adv.quad_words', 3, () => {
    if (ri(0, 2) === 0) {
      const [client, thing0, u, uw, xr] = pick(AREAS);
      return solve({ key: 'quad.times', client, text: `The length of a rectangular ${thing0} is {d} ${u} less than {k} its width. Its area is {area} square ${uw}. How wide is it?`,
        chips: cs => ({ d: {}, k: W(cs.map(c => TIMES[c.k])), area: {} }), consts: [2],
        vars: [{ sym: 'x', lets: [`the width in ${u}`, `the length in ${u}`, 'the area', `the perimeter in ${u}`], whole: true, neg: lengthNeg('the width', u) }],
        mk: () => { const x = ri(xr[0], xr[1]), k = ri(2, 3), d = pick([1, 3, 4, 5, 6, 7]); return k * x - d > x && d !== k ? { d, k, area: x * (k * x - d), sol: { x } } : null; },
        model: ['x*(k*x - d) = area'],
        steps: [['The length', 'k*x - d', k => k.area / k.sol.x]], via: 'x*[0] = area',
        asks: [['how wide it is', 'x', ' ' + u], ['how long it is', 'k*x - d', ' ' + u], ['the perimeter', '2*(x + k*x - d)', ' ' + u]],
        check: (k, v) => `A width of ${nn(v.x)} ${u} gives a length of ${nn(k.k * v.x - k.d)} ${u} and an area of ${nn(v.x * (k.k * v.x - k.d))} square ${uw}. The brief says ${nn(k.area)}.`,
        why: k => [`let x = the width; the length is ${nn(k.k)}x − ${nn(k.d)}`, 'area = width × the WHOLE length', `x(${nn(k.k)}x − ${nn(k.d)}) = ${nn(k.area)}`, 'the machine keeps the positive x'] });
    }
    const c = pick(BORDERS), sc = c.scale || 1;
    return solve({ key: 'quad.border', client: c.client, text: c.text, chips: { l: {}, w: {}, total: {} }, consts: [2],
      vars: [{ sym: 'x', lets: [`the width of the ${c.strip}`, `the length of ${c.in} plus ${c.strip}`, `the area of the ${c.strip} alone`, `the area of ${c.in}`], neg: lengthNeg(`the ${c.strip}`, c.u) }],
      mk: () => { const x = sc * pick([0.5, 1, 1.5, 2, 2.5, 3]), w = sc * ri(5, 16), l = w + sc * ri(2, 14); return { l, w, total: r2((l + 2 * x) * (w + 2 * x)), sol: { x } }; },
      model: ['(l + 2*x)*(w + 2*x) = total'],
      steps: [[`The outer length`, 'l + 2*x', k => k.total / (k.w + 2 * k.sol.x)], [`The outer width`, 'w + 2*x', k => k.total / (k.l + 2 * k.sol.x)]], via: '[0]*[1] = total',
      asks: [[`how wide the ${c.strip} is`, 'x', ' ' + c.u], [`the length of ${c.in} plus ${c.strip}`, 'l + 2*x', ' ' + c.u], [`the area of the ${c.strip} alone`, 'total - l*w', ' ' + c.u + '²']],
      check: (k, v) => `A ${c.strip} ${nn(v.x)} ${c.u} wide makes the whole thing ${nn(k.l + 2 * v.x)} by ${nn(k.w + 2 * v.x)} ${c.u}. That is an area of ${nn((k.l + 2 * v.x) * (k.w + 2 * v.x))}, and the brief says ${nn(k.total)}.`,
      why: k => [`let x = the width of the ${c.strip}: it sits at BOTH ends`, `new length ${nn(k.l)} + 2x, new width ${nn(k.w)} + 2x`, `(${nn(k.l)} + 2x)(${nn(k.w)} + 2x) = ${nn(k.total)}`, 'the machine keeps the positive x'] });
  });

  /* =====================================================================================
     alg.rearrange — kind 'model' with several input letters: build one letter from the others.
     The cases share the formula; they differ in the sample points the rig is tested at.
     o.put(inputs, out) → {s, v, w}: his value put back into the original formula reads s = v; it should be w.
     ===================================================================================== */
  const listed = parts => (parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]);
  function rearr(o) {
    const fixed = o.fix ? o.fix() : {};          // the formula's own numbers: drawn once, the same in all 3 cases
    return model({ key: o.key, client: o.client, text: o.text, chips: o.chips || {},
      mk: () => { const c = Object.assign({}, fixed), a = o.pt(c), b = o.pt(c); if (JSON.stringify(a) === JSON.stringify(b)) return null; c.samples = [a, b]; return c; },
      target: c0 => ({ fn: o.fn, var: o.vars[0], vars: o.vars, label: o.label, expr: o.expr, samples: c0.samples }),
      check: (c, v) => {
        const given = listed(o.vars.map(L => `${L} = ${nn(v[L])}`)), back = o.put(v, v.out, c);
        if (!isFinite(back.v)) return `With ${given} your rig gives ${o.fn} = ${nn(v.out)}, and the formula cannot be worked out with that.`;
        return `With ${given} your rig gives ${o.fn} = ${nn(v.out)}. Put it back: ${back.s} = ${nn(back.v)}${eq(back.v, back.w) ? ', as it should' : ', not ' + nn(back.w)}.`;
      },
      why: o.why });
  }
  const PRODUCTS = [
    { client: 'Road trip', text: 'Distance, speed and time are tied by d = s × t. Build t, the time taken, from d and s.', fn: 't', vars: ['d', 's'], label: 'time taken', pt: () => { const s = 5 * ri(8, 22), t = ri(2, 9); return [s * t, s]; } },
    { client: 'Road trip', text: 'Distance, speed and time are tied by d = s × t. Build s, the speed, from d and t.', fn: 's', vars: ['d', 't'], label: 'speed', pt: () => { const s = 5 * ri(8, 22), t = ri(2, 9); return [s * t, t]; } },
    { client: 'Circuit lab', text: 'Voltage, current and resistance are tied by V = I × R. Build R, the resistance, from V and I.', fn: 'R', vars: ['V', 'I'], label: 'resistance', pt: () => { const i = ri(2, 12), r = ri(3, 25); return [i * r, i]; } },
    { client: 'Phone shop', text: 'A data bill in reais is C = p × n. It is for n GB at p reais per GB. Build n, the GB used, from C and p.', fn: 'n', vars: ['C', 'p'], label: 'GB used', pt: () => { const p = pick([4, 5, 6, 8, 12]), n = ri(3, 30); return [p * n, p]; } },
    { client: 'Floor plan', text: 'The area of a rectangle is A = l × w. Build w, the width, from A and l.', fn: 'w', vars: ['A', 'l'], label: 'width', pt: () => { const l = ri(5, 20), w = ri(2, 12); return [l * w, l]; } }];
  B('alg.rearrange', 1, () => {
    const c = pick(PRODUCTS), X1 = c.vars[0], a = c.vars[1];
    return rearr({ key: 'rearrange.product', client: c.client, text: c.text, fn: c.fn, vars: c.vars, label: c.label, expr: `${X1}/${a}`, pt: c.pt,
      put: (v, out) => ({ s: `${nn(v[a])} × ${nn(out)}`, v: v[a] * out, w: v[X1] }),
      why: [`${c.fn} is multiplied by ${a} to give ${X1}`, 'undo a multiplication by dividing', `${c.fn} = ${X1} ÷ ${a}`] });
  });
  const LINEARS = [
    { client: 'Taxi co-op', text: 'A taxi fare in reais for k km is C = {b} + {m}k. Build k, the km driven, from C.', fn: 'k', inp: 'C', label: 'km driven', fix: () => ({ b: pick([4, 5, 6, 8]), m: pick([2.5, 3, 3.5, 4.5]) }), x: () => ri(4, 30) },
    { client: 'Scooter hire', text: 'An e-scooter ride of t minutes costs C = {b} + {m}t reais. Build t, the minutes ridden, from C.', fn: 't', inp: 'C', label: 'minutes ridden', fix: () => ({ b: pick([2, 3, 4, 5]), m: pick([0.5, 0.8, 1.5]) }), x: () => ri(5, 40) },
    { client: 'Weather desk', text: 'Fahrenheit and Celsius are tied by F = {m}C + {b}. Build C, the Celsius reading, from F.', fn: 'C', inp: 'F', label: 'degrees Celsius', fix: () => ({ m: 1.8, b: 32 }), x: () => 5 * ri(0, 8) }];
  const ACCEL = { client: 'Test track', text: 'A car speeds up steadily from speed u to speed v in t seconds. Its acceleration a fits v = u + a × t. Build a, the acceleration, from v, u and t.' };
  const DENS = [
    { client: 'Science lab', text: 'Density is mass over volume, so D = m ÷ V. Build V, the volume, from m and D.', fn: 'V', vars: ['m', 'D'], label: 'volume', pt: () => { const D = pick([0.8, 1.5, 2.5, 4, 8]), V = 5 * ri(2, 16); return [r2(D * V), D]; } },
    { client: 'Road trip', text: 'Speed is distance over time, so s = d ÷ t. Build t, the time taken, from d and s.', fn: 't', vars: ['d', 's'], label: 'time taken', pt: () => { const s = 5 * ri(8, 22), t = pick([1.5, 2, 2.5, 3, 4, 4.5, 6]); return [s * t, s]; } }];
  B('alg.rearrange', 2, () => {
    const which = ri(0, 3);
    if (which === 0) {
      const c = pick(LINEARS), L = c.inp;
      return rearr({ key: 'rearrange.linear', client: c.client, text: c.text, fn: c.fn, vars: [L], label: c.label, expr: `(${L} - b)/m`, chips: { b: {}, m: {} }, fix: c.fix,
        pt: k => [r2(k.b + k.m * c.x())],
        put: (v, out, k) => ({ s: `${nn(k.b)} + ${nn(k.m)} × ${nn(out)}`, v: k.b + k.m * out, w: v[L] }),
        why: k => [`${L} was made by × ${nn(k.m)}, then + ${nn(k.b)}`, 'undo the last step first: subtract, then divide', `${c.fn} = (${L} − ${nn(k.b)}) ÷ ${nn(k.m)}`] });
    }
    if (which === 1) {
      const wide = ri(0, 1) === 1, fn = wide ? 'W' : 'L', other = wide ? 'L' : 'W', brackets = ri(0, 1) === 1;
      return rearr({ key: 'rearrange.perimeter', client: 'Floor plan', text: `The perimeter of a rectangle is ${brackets ? 'P = {two}(L + W)' : 'P = {two}L + {two}W'}. Build ${fn}, the ${wide ? 'width' : 'length'}, from P and ${other}.`,
        fn, vars: ['P', other], label: wide ? 'width' : 'length', expr: `(P - two*${other})/two`, chips: { two: {} }, fix: () => ({ two: 2 }),
        pt: () => { const a = ri(3, 20), b = ri(5, 30); return [2 * a + 2 * b, b]; },
        put: (v, out) => ({ s: `2 × ${nn(v[other])} + 2 × ${nn(out)}`, v: 2 * v[other] + 2 * out, w: v.P }),
        why: [`take off the two ${other}s, then halve what is left`, `${fn} = (P − 2${other}) ÷ 2`, `the same as P ÷ 2 − ${other}`] });
    }
    if (which === 2) {
      return rearr({ key: 'rearrange.accel', client: ACCEL.client, text: ACCEL.text, fn: 'a', vars: ['v', 'u', 't'], label: 'acceleration', expr: '(v - u)/t',
        pt: () => { const u = ri(0, 20), a = pick([1.5, 2, 2.5, 3, 4]), t = ri(4, 12); return [u + a * t, u, t]; },
        put: (v, out) => ({ s: `${nn(v.u)} + ${out < 0 ? '(' + nn(out) + ')' : nn(out)} × ${nn(v.t)}`, v: v.u + out * v.t, w: v.v }),
        why: ['v was made by × t, then + u', 'undo the last step first: subtract u, then divide by t', 'a = (v − u) ÷ t'] });
    }
    const c = pick(DENS), top = c.vars[0], res = c.vars[1];
    return rearr({ key: 'rearrange.density', client: c.client, text: c.text, fn: c.fn, vars: c.vars, label: c.label, expr: `${top}/${res}`, pt: c.pt,
      put: (v, out) => ({ s: `${nn(v[top])} ÷ ${nn(out)}`, v: v[top] / out, w: v[res] }),
      why: [`multiply both sides by ${c.fn}: ${res} × ${c.fn} = ${top}`, `then divide by ${res}`, `${c.fn} = ${top} ÷ ${res}`] });
  });
  B('alg.rearrange', 3, () => {
    if (ri(0, 1) === 0) {
      return rearr({ key: 'rearrange.trapezium', client: 'Floor plan', text: 'The area of a trapezium is A = (a + b) × h ÷ {two}. Build h, the height, from A, a and b.',
        fn: 'h', vars: ['A', 'a', 'b'], label: 'height', expr: 'two*A/(a + b)', chips: { two: {} }, fix: () => ({ two: 2 }),
        pt: () => { const a = ri(4, 12), b = a + ri(1, 9), h = ri(3, 12); return [(a + b) * h / 2, a, b]; },
        put: (v, out) => ({ s: `(${nn(v.a)} + ${nn(v.b)}) × ${nn(out)} ÷ 2`, v: (v.a + v.b) * out / 2, w: v.A }),
        why: ['undo the ÷ 2 first: 2A = (a + b) × h', 'then divide by the whole bracket', 'h = 2A ÷ (a + b)'] });
    }
    return rearr({ key: 'rearrange.mean', client: 'Stats desk', text: 'The mean M of {three} scores a, b and c is M = (a + b + c) ÷ {three}. Build c, the last score, from M, a and b.',
      fn: 'c', vars: ['M', 'a', 'b'], label: 'the last score', expr: 'three*M - a - b', chips: { three: {} }, fix: () => ({ three: 3 }),
      pt: () => { const a = ri(4, 20), b = ri(4, 20), c = ri(4, 20); return (a + b + c) % 3 ? [(a + b + c + 3 - (a + b + c) % 3) / 3, a, b] : [(a + b + c) / 3, a, b]; },
      put: (v, out) => ({ s: `(${nn(v.a)} + ${nn(v.b)} ${out < 0 ? '−' : '+'} ${nn(Math.abs(out))}) ÷ 3`, v: (v.a + v.b + out) / 3, w: v.M }),
      why: ['undo the ÷ 3 first: 3M = a + b + c (the total)', 'then take away the scores you know', 'c = 3M − a − b'] });
  });

  /* =====================================================================================
     alg.translate — words to algebra (micro-briefs, each with a thin frame)
     ===================================================================================== */
  /* no lore opener: the clue is the brief. A code brief says once that the code is a number. */
  const HOSTS = [
    { client: 'Quiz show', intro: '', a: 'a number', the: 'the number', ask: 'the number itself' },
    { client: 'Locker hall', intro: 'The locker code is a number. ', a: 'the code', the: 'the code', ask: 'the number that opens the locker' },
    { client: 'Code desk', intro: 'The safe code is a number. ', a: 'the code', the: 'the code', ask: 'the number that opens the safe' },
    { client: 'Puzzle desk', intro: '', a: 'a number', the: 'the number', ask: 'the number itself' }];
  B('alg.translate', 1, () => {
    const less = ri(0, 2) > 0, v = ri(0, 1), w = ri(0, 1), h = pick(HOSTS), N = h.the;
    const clue = less ? [`{a} less than {k} ${h.a} is {b}.`, `When {a} is subtracted from {k} ${h.a}, you get {b}.`][v]
      : [`{a} more than {k} ${h.a} is {b}.`, `When {a} is added to {k} ${h.a}, you get {b}.`][v];
    return solve({ key: less ? 'translate.less_than' : 'translate.more_than', client: h.client, text: `${h.intro}${clue} ${w ? `What is {k} ${N}?` : `What is ${N}?`}`,
      chips: cs => ({ a: {}, k: W(cs.map(c => TIMES[c.k])), b: {} }),
      vars: k => [{ sym: 'x', lets: [N, `${TIMES[k.k]} ${N}`, 'the result'], whole: true }],
      mk: () => { const x = ri(3, 24), k = ri(2, 5), a = ri(2, 15), b = less ? k * x - a : k * x + a; return b > 0 && x !== a && ![a, b].includes(k) ? { a, k, b, sol: { x } } : null; },
      model: [less ? 'k*x - a = b' : 'k*x + a = b'],
      asks: k => ({ ok: w, opts: [[h.ask, 'x', ''], [`${TIMES[k.k]} ${N}`, 'k*x', ''], [`${nn(k.a)} ${less ? 'less' : 'more'} than ${N}`, less ? 'x - a' : 'x + a', '']] }),
      check: (k, v2) => `${cap(TIMES[k.k])} ${nn(v2.x)} is ${nn(k.k * v2.x)}, and ${nn(k.a)} ${less ? 'less' : 'more'} than that is ${nn(less ? k.k * v2.x - k.a : k.k * v2.x + k.a)}. The brief says ${nn(k.b)}.`,
      why: k => [`let x = ${N}`, `"${TIMES[k.k]} ${h.a}" is ${nn(k.k)}x`, less ? `"${nn(k.a)} less than" comes last: ${nn(k.k)}x − ${nn(k.a)}` : `"${nn(k.a)} more than" adds on: ${nn(k.k)}x + ${nn(k.a)}`, `${nn(k.k)}x ${less ? '−' : '+'} ${nn(k.a)} = ${nn(k.b)}`] });
  });
  B('alg.translate', 3, () => {
    const sum = ri(0, 1) === 1, h = pick(HOSTS), N = h.the;
    return solve({ key: sum ? 'translate.sum_times' : 'translate.diff_times', client: h.client,
      text: `${h.intro}${sum ? `{k} the sum of ${N} and {a} is {b} more than ${N}.` : `{k} the difference of ${N} and {a} is {b}.`} What is ${N}?`,
      chips: cs => ({ k: W(cs.map(c => cap(TIMES[c.k]))), a: {}, b: {} }),
      vars: k => [{ sym: 'x', lets: [N, sum ? `the sum of ${N} and ${nn(k.a)}` : `the difference of ${N} and ${nn(k.a)}`, `${TIMES[k.k]} ${N}`, 'the result'], whole: true }],
      mk: () => { const k = ri(2, 5), x = ri(4, 30), a = sum ? ri(2, 12) : ri(2, x - 2), b = sum ? k * (x + a) - x : k * (x - a); return a < 2 || a === b || [a, b].includes(k) ? null : { k, a, b, sol: { x } }; },
      model: [sum ? 'k*(x + a) = x + b' : 'k*(x - a) = b'],
      asks: k => [[h.ask, 'x', ''], [sum ? `the sum of ${N} and ${nn(k.a)}` : `the difference of ${N} and ${nn(k.a)}`, sum ? 'x + a' : 'x - a', ''], [`${TIMES[k.k]} ${N}`, 'k*x', '']],
      check: (k, v) => (sum
        ? `The sum of ${nn(v.x)} and ${nn(k.a)} is ${nn(v.x + k.a)}, and ${TIMES[k.k]} that is ${nn(k.k * (v.x + k.a))}. ${eq(k.k * (v.x + k.a), v.x + k.b) ? 'And' : 'But'} ${nn(k.b)} more than ${nn(v.x)} is ${nn(v.x + k.b)}.`
        : `The difference of ${nn(v.x)} and ${nn(k.a)} is ${nn(v.x - k.a)}, and ${TIMES[k.k]} that is ${nn(k.k * (v.x - k.a))}. The brief says ${nn(k.b)}.`),
      why: k => (sum
        ? [`let x = ${N}`, `"the sum of ${N} and ${nn(k.a)}" is one thing: (x + ${nn(k.a)})`, `"${nn(k.b)} more than ${N}" is x + ${nn(k.b)}`, `${nn(k.k)}(x + ${nn(k.a)}) = x + ${nn(k.b)}`]
        : [`let x = ${N}`, `"the difference of ${N} and ${nn(k.a)}" is one thing: (x − ${nn(k.a)})`, `${TIMES[k.k]} that: ${nn(k.k)}(x − ${nn(k.a)}) = ${nn(k.b)}`]) });
  });

  for (const id of Object.keys(reg)) MP.addForms(id, 'brief', reg[id]);
})(typeof window !== 'undefined' ? window : globalThis);
