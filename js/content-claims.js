/* OUTPOST claims: the tables dealt in Bluff. One generator = one exhibit plus a pool of claim makers.

   How every generator is built (tools/checks-claims.js enforces all of it):
   - Each claim's truth is a separate draw, true with probability P_TRUE = 0.43 (so a table where every claim is true
     stays under 8%). A maker gets the truth it must produce and returns the SAME sentence
     either with the right value or with the value a named mistake (`err`) would give, so true and false claims
     have the same length, tone and precision.
   - False claims carry `fix` (one line) and, where it is natural, a follow-up: `locate` (tap the part) or
     `repair` (type the right value). True claims carry `why`.
   - `_v` is for the checks only. Item: {g: generator key, …raw parameters}. Claim: {q: quantity key, a: its
     arguments, claimed: the value the sentence asserts, fv?: the numeric false value a repair must differ from}.
     The checks recompute the quantity from the parameters / the exhibit and compare it with `claimed`.

   Shapes the game builder should know (extensions of SPEC 4.3, all optional fields):
   - work exhibits have `title` (the task). Their "every line is correct" claim, when false, has
     locate: {prompt, bad: <0-based index into exhibit.lines>} and no `parts`; the line elements carry data-part.
   - other locate objects: {prompt, parts: [{id, html}], good: id} with 3 or 4 parts.
   - repair: {prompt, ans: {t:'num', v, show?}} (show = how to print the answer when a fraction reads better).
   - graph exhibits hold real functions in curves[i].fn, so items are not JSON-serialisable.
   - geometry tables are `fig` exhibits drawn with MP.fig.triangle / MP.fig.parallel / MP.fig.similar (figs.js).
   - fix and why are at most 110 characters and name the mistake. Every quantity a maker claims can come out
     true or false; worked solutions are honest, "carried" (one slip, later lines follow it) or "healed" (one slip,
     later lines right again), so the every-line claim says nothing about the answer claim. */
(function (root) {
  'use strict';
  const MP = root.MP, U = MP.util, F = MP.fmt;
  const ri = U.ri, pick = U.pick, shuffle = U.shuffle, nz = U.nz, round = U.round, gcd = U.gcd;
  const num = F.num, lin = F.lin, poly = F.poly, fac = F.fac, sup = F.sup, frac = F.frac, pn = F.pn, signed = F.signed, terms = F.terms;
  const coin = () => MP.rand() < 0.5;
  /* R$1,040 and R$12,500.50: the SAT groups thousands with a comma */
  const money = x => F.money(x).replace(/\d+/, d => d.replace(/\B(?=(\d{3})+$)/g, ','));
  /* the truth of one claim: an independent draw, slightly below a half so that a table where every claim is true
     stays rare (3 claims: 0.43³ ≈ 8%, 4 claims: 3%); tools/checks-claims.js measures the all-true rate */
  const P_TRUE = 0.43, tr = () => MP.rand() < P_TRUE;
  const SOLS = n => ['no solution', 'exactly one solution', 'two solutions'][n];
  const B = s => '<b>' + s + '</b>';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const X2 = sup('x', 2);
  const same = (a, b) => (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]))
    : typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b);
  /* a rational as inline text: 3, −2/3 */
  const rat = v => { if (Number.isInteger(round(v, 9))) return num(round(v, 9)); for (let d = 2; d <= 60; d++) { const n = v * d; if (Math.abs(n - Math.round(n)) < 1e-9) return (v < 0 ? '−' : '') + Math.abs(Math.round(n)) + '/' + d; } return num(v); };
  /* 6000 → "6,000" */
  const big = v => String(round(v, 2)).replace(/\B(?=(\d{3})+(?!\d))/g, ',').replace('-', '−');
  const an = n => (/^(8|11|18)/.test(String(n)) ? 'an ' : 'a ') + n;
  const until = (make, ok, fallback) => { for (let i = 0; i < 300; i++) { const v = make(); if (ok(v)) return v; } return fallback; };

  /* One claim.
     t       the truth this claim must have
     o.q/o.a quantity key and arguments for the checks
     o.T     the true value;  o.F = [[wrongValue, err, fix?]…] (candidates equal to T or to anything in o.also are dropped)
     o.says  value → sentence
     o.why   one line shown when the claim is true;  o.fix one line shown when it is false (string or (T, wrong) → string)
     o.ask   repair prompt for a numeric T (o.frac: show the answer as a fraction);  o.repair (wrong, err) → {prompt, v, fv?, show?}
     o.locate (wrong, err) → locate object (wins over repair)
     o.ratio  T and the wrong values are [numerator, denominator]: a wrong fraction equal in value to T is dropped */
  function mk(t, o) {
    const wrongs = (o.F || []).filter(w => w && w[0] !== null && w[0] !== undefined && !same(w[0], o.T) && !(o.also || []).some(v => same(v, w[0])) &&
      !(o.ratio && Math.abs(w[0][0] / w[0][1] - o.T[0] / o.T[1]) < 1e-9));
    const c = { says: '', truth: !!t || !wrongs.length }, v = { q: o.q, a: o.a === undefined ? null : o.a };
    if (c.truth) {
      c.says = o.says(o.T); c.why = typeof o.why === 'function' ? o.why(o.T) : o.why; v.claimed = o.T;
      if (!t) v.forced = true;
    } else {
      const w = pick(wrongs);
      c.says = o.says(w[0]); c.err = w[1];
      c.fix = w[2] || (typeof o.fix === 'function' ? o.fix(o.T, w[0]) : o.fix) || o.says(o.T);
      v.claimed = w[0];
      const loc = o.locate ? o.locate(w[0], w[1]) : null;
      if (loc) c.locate = loc;
      else if (o.repair) { const r = o.repair(w[0], w[1]); if (r) { c.repair = { prompt: r.prompt, ans: { t: 'num', v: r.v } }; if (r.show) c.repair.ans.show = r.show; if (r.fv !== undefined) v.fv = r.fv; } }
      else if (o.ask && typeof o.T === 'number') { c.repair = { prompt: o.ask, ans: { t: 'num', v: o.T } }; if (!Number.isInteger(o.T) && o.frac) c.repair.ans.show = rat(o.T); if (typeof w[0] === 'number') v.fv = w[0]; }
    }
    c._v = v;
    return c;
  }
  const deal = (pool, n) => shuffle(pool).slice(0, Math.max(2, Math.min(pool.length, n || pick([3, 3, 3, 4, 4])))).map(f => f(tr()));
  const item = (g, P, exhibit, claims) => ({ exhibit, claims, _v: Object.assign({ g }, P) });
  const C = (id, list) => MP.addForms(id, 'claim', list);

  /* the claim every worked solution gets; `bad` is the 0-based index of the wrong line */
  const ALL_LINES = 'Every line of the working is correct.';
  const everyLine = (t, bad, err, fix, why) => (t
    ? { says: ALL_LINES, truth: true, why, _v: { q: 'lines', a: null, claimed: 'ok' } }
    : { says: ALL_LINES, truth: false, err, fix, locate: { prompt: 'Tap the line that goes wrong', bad }, _v: { q: 'lines', a: null, claimed: 'ok' } });
  /* Worked solutions come in three kinds: honest; "carried" (one slip, every later line follows from it, so the last
     line is wrong); "healed" (one line is wrong but the next lines are right again, so the last line is right).
     Half of the wrong workings are healed: knowing the real answer then says nothing about "every line is correct".
     A claim about the final answer: when the last line is wrong, half of the false versions repeat it, so "matches
     the last line" never settles the claim. `sound` = the working's last line is right. */
  const withWorking = (list, sound, w, err) => (!sound && coin() ? [[w, err]] : list);

  /* skill not marked C in skills.js: the "sin θ is not sin times θ" table needs a triangle, so it lives with the trig ratios */
  /* (no new skill ids are registered by this file) */

  /* ============================================================ ALGEBRA ============================================================ */

  /* ---- alg.fee_rate: what the constants in C = fee + rate·k mean ---- */
  const FEE = [
    { v: 'k', note: 'C = taxi fare in R$ · k = km ridden', unit: 'km', units: 'km', rate: 'price per km', of: n => an(n) + ' km ride', zero: 'A ride of 0 km' },
    { v: 'h', note: 'C = kayak hire cost in R$ · h = hours', unit: 'hour', units: 'hours', rate: 'price per hour', of: n => an(n) + '-hour hire', zero: 'A hire of 0 hours' },
    { v: 'd', note: 'C = car rental cost in R$ · d = days', unit: 'day', units: 'days', rate: 'price per day', of: n => an(n) + '-day rental', zero: 'A rental of 0 days' },
    { v: 'p', note: 'C = print cost in R$ · p = posters', unit: 'poster', units: 'posters', rate: 'price per poster', of: n => an(n) + '-poster order', zero: 'An order of 0 posters' }
  ];
  function gTaxi() {
    const c = pick(FEE), fee = pick([4, 5, 6, 8, 9, 10, 12, 14, 15, 3.5, 4.5, 7.5, 12.5]), rate = pick([1.5, 2, 2.5, 3, 4, 6].filter(r => r !== fee)), n = pick([2, 4, 10]);
    const ex = { type: 'expr', html: 'C = ' + num(fee) + ' + ' + num(rate) + c.v, note: c.note };
    const parts = [{ id: 'a', html: num(fee) }, { id: 'b', html: num(rate) }, { id: 'c', html: c.v }];
    const meaning = coin()
      ? t => mk(t, { q: 'rate', T: rate, F: [[fee, 'swap_fee_rate']], says: v => `The ${num(v)} is the ${c.rate}.`,
        why: `It multiplies ${c.v}: every extra ${c.unit} adds ${money(rate)}.`, fix: `${num(rate)} is the ${c.rate}; the ${num(fee)} is paid once, at ${c.v} = 0.`,
        locate: () => ({ prompt: 'Tap the ' + c.rate, parts, good: 'b' }) })
      : t => mk(t, { q: 'rate', T: rate, F: [[fee + rate, 'rate_as_total'], [fee, 'swap_fee_rate']], says: v => `Each extra ${c.unit} adds ${money(v)} to the cost.`,
        why: `${c.v} goes up by 1, so C goes up by ${num(rate)}.`, fix: `Each extra ${c.unit} adds ${money(rate)}: the number multiplying ${c.v}.`,
        locate: () => ({ prompt: 'Tap what one extra ' + c.unit + ' adds', parts, good: 'b' }) });
    const pool = [meaning,
      t => mk(t, { q: 'at', a: 0, T: fee, F: [[0, 'fee_ignored'], [rate, 'swap_fee_rate']], says: v => `${c.zero} costs ${money(v)}.`,
        why: `${c.v} = 0 leaves just the ${num(fee)}.`, fix: `At ${c.v} = 0 the cost is ${num(fee)} + 0 = ${money(fee)}: the fixed fee.`, ask: `Cost when ${c.v} = 0 (R$)?` }),
      t => mk(t, { q: 'at', a: n, T: fee + rate * n, F: [[(fee + rate) * n, 'fee_per_unit'], [rate * n, 'forgot_fee']], says: v => `${cap(c.of(n))} costs ${money(v)}.`,
        why: `${num(fee)} + ${num(rate)} × ${n} = ${num(fee + rate * n)}.`, fix: `${num(fee)} + ${num(rate)} × ${n} = ${money(fee + rate * n)}: the fee is paid once.`, ask: `Cost of ${c.of(n)} (R$)?` }),
      t => mk(t, { q: 'diff', a: [n, 2 * n], T: rate * n, F: [[fee + rate * n, 'proportional_with_fee']], says: v => `${cap(c.of(2 * n))} costs ${money(v)} more than ${c.of(n)}.`,
        why: `Only the ${n} extra ${c.units} cost more: ${n} × ${num(rate)}.`, fix: `The fee is not paid twice: the difference is ${n} × ${num(rate)} = ${money(rate * n)}.`, ask: `How much more (R$)?` })];
    return item('taxi', { fee, rate }, ex, deal(pool));
  }

  /* ---- alg.fee_rate tier 2: two plans ---- */
  const PLAN = [
    { v: 'h', unit: 'hour', units: 'hours', note: 'C = bike hire cost in R$ · h = hours' },
    { v: 'm', unit: 'month', units: 'months', note: 'C = gym cost in R$ · m = months' },
    { v: 'g', unit: 'GB', units: 'GB', note: 'C = phone plan cost in R$ · g = GB used' }
  ];
  function gPlans() {
    const c = pick(PLAN), dr = ri(2, 4), hs = ri(3, 8), lowRate = ri(2, 6), lowFee = pick([0, 5, 10]);
    const hi = { fee: lowFee + dr * hs, rate: lowRate }, lo = { fee: lowFee, rate: lowRate + dr };       // hi = high fee, low rate
    const aIsHi = coin(), A = aIsHi ? hi : lo, Bp = aIsHi ? lo : hi, nameHi = aIsHi ? 'A' : 'B', nameLo = aIsHi ? 'B' : 'A';
    const e = p => (p.fee ? num(p.fee) + ' + ' : '') + num(p.rate) + c.v, cost = (p, n) => p.fee + p.rate * n;
    const n = pick([hs - 2, hs + 2, hs + 3].filter(v => v >= 1)), n2 = pick([2, 4, 5, 10]);
    const ex = { type: 'expr', html: 'Plan A: C = ' + e(A) + '<br>Plan B: C = ' + e(Bp), note: c.note };
    const cheap = cost(A, n) < cost(Bp, n) ? 'A' : 'B';
    const pool = [
      t => mk(t, { q: 'equal', T: hs, F: [[dr * hs, 'subtract_not_divide'], [dr, 'answered_rate_gap']], says: v => `The two plans cost the same for ${v} ${c.units}.`,
        why: `Both cost ${money(cost(A, hs))} at ${c.v} = ${hs}.`, fix: `${e(A)} = ${e(Bp)} gives ${c.v} = ${hs}: both cost ${money(cost(A, hs))}.`, ask: `For how many ${c.units} do they cost the same?` }),
      t => mk(t, { q: 'cheaper', a: n, T: cheap, F: [[cheap === 'A' ? 'B' : 'A', 'compared_one_part']], says: v => `For ${n} ${n === 1 ? c.unit : c.units}, plan ${v} is cheaper.`,
        why: `A costs ${money(cost(A, n))}, B costs ${money(cost(Bp, n))}.`, fix: `Work both out: A costs ${money(cost(A, n))} and B costs ${money(cost(Bp, n))}.` }),
      t => mk(t, { q: 'cost', a: [nameHi, n2], T: cost(hi, n2), F: [[(hi.fee + hi.rate) * n2, 'fee_per_unit'], [hi.rate * n2, 'forgot_fee']], says: v => `Plan ${nameHi} costs ${money(v)} for ${n2} ${c.units}.`,
        why: `${num(hi.fee)} + ${num(hi.rate)} × ${n2} = ${num(cost(hi, n2))}.`, fix: `${num(hi.fee)} + ${num(hi.rate)} × ${n2} = ${money(cost(hi, n2))}: the fee is paid once.`, ask: `Cost of plan ${nameHi} for ${n2} ${c.units} (R$)?` }),
      t => mk(t, { q: 'gap', T: dr, F: [[lo.rate, 'rate_as_total'], [dr * hs, 'swap_fee_rate']], says: v => `Each extra ${c.unit} costs ${money(v)} more on plan ${nameLo} than ${nameHi}.`,
        why: `${num(lo.rate)} − ${num(hi.rate)} = ${dr} per ${c.unit}.`, fix: `Compare the rates: ${num(lo.rate)} − ${num(hi.rate)} = ${money(dr)} per ${c.unit}.`, ask: `Extra cost per ${c.unit} on plan ${nameLo} (R$)?` })];
    return item('plans', { A, Bp }, ex, deal(pool));
  }

  /* ---- alg.linear_model: V(t) = 500 − 20t ---- */
  const DRAIN = [
    { y: 'V', t: 't', note: 'V = litres in a tank · t = minutes', tu: 'minutes', start: v => `The tank starts with ${v} litres.`, rate: v => `The tank loses ${v} litres every minute.`, zero: v => `The tank is empty after ${v} minutes.`, at: (n, v) => `After ${n} minutes, ${v} litres are left.`, lost: 'drained' },
    { y: 'h', t: 't', note: 'h = candle height in mm · t = hours', tu: 'hours', start: v => `The candle starts ${v} mm tall.`, rate: v => `The candle burns down ${v} mm every hour.`, zero: v => `The candle is gone after ${v} hours.`, at: (n, v) => `After ${n} hours, the candle is ${v} mm tall.`, lost: 'burnt' },
    { y: 'N', t: 'd', note: 'N = snack bars left · d = days', tu: 'days', start: v => `The machine starts with ${v} snack bars.`, rate: v => `The machine sells ${v} snack bars every day.`, zero: v => `The machine is empty after ${v} days.`, at: (n, v) => `After ${n} days, ${v} snack bars are left.`, lost: 'sold' },
    { y: 'C', t: 'w', note: 'C = R$ of credit left · w = weeks', tu: 'weeks', start: v => `The card starts with R$${v} of credit.`, rate: v => `The card loses R$${v} every week.`, zero: v => `The credit runs out after ${v} weeks.`, at: (n, v) => `After ${n} weeks, R$${v} of credit is left.`, lost: 'spent' }
  ];
  function gTank() {
    const c = pick(DRAIN), r = pick([12, 15, 20, 25, 30]), T0 = pick([12, 15, 16, 20, 24, 25]), S = r * T0, n = pick([3, 4, 5, 6, 8]);
    const fx = c.y + '(' + c.t + ')';
    const ex = { type: 'expr', html: fx + ' = ' + S + ' − ' + r + c.t, note: c.note };
    const parts = [{ id: 'a', html: String(S) }, { id: 'b', html: String(r) }, { id: 'c', html: c.t }];
    const notation = coin();
    const pool = [
      t => mk(t, { q: 'start', T: S, F: [[r, 'swap_fee_rate'], [S - r, 'value_after_one_step']], says: c.start,
        why: `At ${c.t} = 0 nothing has been subtracted yet.`, fix: `${c.y}(0) = ${S}: the ${S} is what there is before any time passes.`, locate: () => ({ prompt: 'Tap the starting amount', parts, good: 'a' }) }),
      t => mk(t, { q: 'rate', T: r, F: [[S, 'swap_fee_rate'], [S - r, 'value_after_one_step']], says: c.rate,
        why: `The ${r} multiplies ${c.t}: it comes off once per step.`, fix: `The ${r} multiplies ${c.t}, so ${r} is lost per step; ${S} is the start.`, locate: () => ({ prompt: 'Tap what is lost per step', parts, good: 'b' }) }),
      t => mk(t, { q: 'zero', T: T0, F: [[S - r, 'subtract_not_divide'], [r, 'swap_fee_rate']], says: notation ? v => `${fx} = 0 when ${c.t} = ${v}.` : c.zero,
        why: `${S} − ${r}${c.t} = 0 gives ${c.t} = ${S} ÷ ${r} = ${T0}.`, fix: `Set ${S} − ${r}${c.t} = 0: ${c.t} = ${S} ÷ ${r} = ${T0}.`, ask: `After how many ${c.tu} is it 0?` }),
      t => mk(t, { q: 'at', a: n, T: S - r * n, F: [[r * n, 'asked_other_quantity'], [S - r, 'ignored_time']], says: notation ? v => c.at(n, v) : v => `${c.y}(${n}) = ${v}.`,
        why: `${S} − ${r} × ${n} = ${S - r * n}.`, fix: `${r * n} is what was ${c.lost}; what is left is ${S} − ${r * n} = ${S - r * n}.`, ask: `${c.y}(${n}) = ?` })];
    return item('tank', { S, r }, ex, deal(pool));
  }

  /* ---- alg.linear_model tier 2: build the model from a sentence ---- */
  const GROW = [
    { y: 'h', t: 'w', text: (S, r) => `A plant is ${B(S)} cm tall and grows ${B(r)} cm every week.`, model: 'gives its height after w weeks', at: (n, v) => `After ${n} weeks, the plant is ${v} cm tall.`, reach: (G, v) => `The plant reaches ${G} cm after ${v} weeks.`, between: (a, b, v) => `Between week ${a} and week ${b}, the plant grows ${v} cm.`, tu: 'weeks' },
    { y: 's', t: 'w', text: (S, r) => `Lia has ${B('R$' + S)} saved and adds ${B('R$' + r)} every week.`, model: 'gives her savings after w weeks', at: (n, v) => `After ${n} weeks, Lia has R$${v} saved.`, reach: (G, v) => `Her savings reach R$${G} after ${v} weeks.`, between: (a, b, v) => `Between week ${a} and week ${b}, her savings grow by R$${v}.`, tu: 'weeks' },
    { y: 'V', t: 'm', text: (S, r) => `A pool has ${B(S)} litres in it and a hose adds ${B(r)} litres every minute.`, model: 'gives the litres in it after m minutes', at: (n, v) => `After ${n} minutes, there are ${v} litres in the pool.`, reach: (G, v) => `There are ${G} litres in the pool after ${v} minutes.`, between: (a, b, v) => `Between minute ${a} and minute ${b}, the pool gains ${v} litres.`, tu: 'minutes' }
  ];
  function gGrow() {
    const c = pick(GROW), r = pick([3, 4, 5, 6, 8]), s0 = ri(2, 6), S = r * s0, n = ri(4, 9), k = ri(5, 12), G = S + r * k, a = ri(2, 4), b = a + ri(2, 5);
    const ex = { type: 'text', html: c.text(S, r) };
    const pool = [
      t => mk(t, { q: 'model', T: S + ' + ' + r + c.t, F: [[r + ' + ' + S + c.t, 'swap_fee_rate'], [(S + r) + c.t, 'fee_per_unit']], says: v => `${c.y} = ${v} ${c.model}.`,
        why: `Start at ${S}, then add ${r} for each of the ${c.t} steps.`, fix: `${c.y} = ${S} + ${r}${c.t}: ${S} is there at the start, ${r} is added each step.` }),
      t => mk(t, { q: 'at', a: n, T: S + r * n, F: [[r * n, 'forgot_start'], [(S + r) * n, 'fee_per_unit']], says: v => c.at(n, v),
        why: `${S} + ${r} × ${n} = ${S + r * n}.`, fix: `${S} + ${r} × ${n} = ${S + r * n}: the starting ${S} counts once.`, ask: `Value after ${n} ${c.tu}?` }),
      t => mk(t, { q: 'reach', a: G, T: k, F: [[k + s0, 'forgot_start'], [G - S, 'subtract_not_divide']], says: v => c.reach(G, v),
        why: `${S} + ${r}${c.t} = ${G} gives ${c.t} = ${G - S} ÷ ${r} = ${k}.`, fix: `It only has to gain ${G} − ${S} = ${G - S}: that takes ${G - S} ÷ ${r} = ${k} ${c.tu}.`, ask: `After how many ${c.tu}?` }),
      t => mk(t, { q: 'between', a: [a, b], T: r * (b - a), F: [[S + r * (b - a), 'rate_as_total'], [r * b, 'interval_from_zero']], says: v => c.between(a, b, v),
        why: `${b - a} steps of ${r} each.`, fix: `That is ${b} − ${a} = ${b - a} steps of ${r}: a gain of ${r * (b - a)}.`, ask: `Gain between ${a} and ${b}?` })];
    return item('grow', { S, r }, ex, deal(pool));
  }

  /* ---- alg.table_rate: rule from a table whose x does not start at 0 ---- */
  function gTableRule() {
    const m = pick([2, 3, 4, 5, 6]) * pick([1, 1, 1, -1]), b = nz(-8, 9), x0 = ri(1, 3), s = pick([1, 2, 2, 3]);
    const xs = [0, 1, 2, 3].map(i => x0 + i * s), ys = xs.map(x => m * x + b), y0 = ys[0], X = xs[3] + s * ri(1, 2);
    const ex = { type: 'table', head: ['x'].concat(xs), rows: [['y'].concat(ys)], rowHead: true };
    const stepNote = s === 1 ? `y changes by ${num(m)} for each step of 1 in x.` : `y changes by ${num(m * s)} when x goes up by ${s}: that is ${num(m)} per 1.`;
    const pool = [
      t => mk(t, { q: 'rule', T: lin(m, b), F: [s !== 1 ? [lin(m * s, b), 'step_not_per_unit'] : null, [lin(m, y0), 'first_row_as_intercept']], says: v => `The rule is y = ${v}.`,
        why: `Check a column: ${num(m)} × ${xs[1]}${signed(b)} = ${num(ys[1])}.`, fix: `y = ${lin(m, b)}. ${stepNote}`,
        repair: (w, e) => (e === 'step_not_per_unit' ? { prompt: 'How much does y change when x goes up by 1?', v: m, fv: m * s } : { prompt: 'What is y when x = 0?', v: b, fv: y0 }) }),
      t => mk(t, { q: 'per1', T: m, F: [s !== 1 ? [m * s, 'step_not_per_unit'] : [b, 'swap_fee_rate'], s === 1 ? [-m, 'slope_sign'] : null], says: v => `Each time x goes up by 1, y changes by ${num(v)}.`,
        why: stepNote, fix: stepNote, ask: 'Change in y when x goes up by 1?' }),
      t => mk(t, { q: 'at', a: X, T: m * X + b, F: [s !== 1 ? [ys[3] + m * s * (X - xs[3]), 'step_not_per_unit'] : null, [m * X, 'forgot_start']], says: v => `When x = ${X}, y = ${num(v)}.`,
        why: `From x = ${xs[3]}: ${X - xs[3]} more in x changes y by ${num(m * (X - xs[3]))}.`, fix: `From x = ${xs[3]} to ${X} is ${X - xs[3]} in x: y = ${num(ys[3])}${signed(m * (X - xs[3]))} = ${num(m * X + b)}.`, ask: `y when x = ${X}?` }),
      t => mk(t, { q: 'at', a: 0, T: b, F: [[y0, 'first_row_as_intercept'], [0, 'origin_assumed']], says: v => `When x = 0, y = ${num(v)}.`,
        why: `Step back from x = ${x0}: ${num(y0)}${signed(-m * x0)} = ${num(b)}.`, fix: `Go back ${x0} from the first column: ${num(y0)}${signed(-m * x0)} = ${num(b)}.`, ask: 'y when x = 0?' })];
    return item('table_rule', { m, b }, ex, deal(pool));
  }

  /* ---- alg.sys_words: count versus money (answer what is asked) ---- */
  const TIX = [
    { text: (A, Cc, N, R) => `Adult tickets cost ${B(money(A))} and child tickets cost ${B(money(Cc))}.<br>In all, ${B(N)} tickets were sold for ${B(money(R))}.`, v1: 'a', v2: 'c', n1: 'adult tickets', n2: 'child tickets' },
    { text: (A, Cc, N, R) => `A café sells coffees at ${B('R$' + A)} and juices at ${B(money(Cc))}.<br>In all, ${B(N)} drinks were sold for ${B(money(R))}.`, v1: 'c', v2: 'j', n1: 'coffees', n2: 'juices' },
    { text: (A, Cc, N, R) => `A stall sells shirts at ${B('R$' + A)} and caps at ${B(money(Cc))}.<br>In all, ${B(N)} items were sold for ${B(money(R))}.`, v1: 's', v2: 'c', n1: 'shirts', n2: 'caps' }
  ];
  function gTickets() {
    const c = pick(TIX), A = pick([10, 12, 15, 20]), Cc = pick([4, 5, 6, 8]), a0 = pick([10, 20, 30, 40]), c0 = a0 + pick([10, 20, 30]), N = a0 + c0, R = A * a0 + Cc * c0;
    const ex = { type: 'text', html: c.text(A, Cc, N, R), note: `${c.v1} = ${c.n1} sold, ${c.v2} = ${c.n2} sold.<br>Solving gives ${c.v1} = ${a0}, ${c.v2} = ${c0}.` };
    const side = pick(['count', 'money']), mean = pick(['count', 'money']);
    const lhs = side === 'count' ? `${c.v1} + ${c.v2}` : `${A}${c.v1} + ${Cc}${c.v2}`;
    const pool = [
      t => mk(t, { q: 'eq', a: side, T: side === 'count' ? N : R, F: [[side === 'count' ? R : N, 'count_vs_money']], says: v => `${lhs} = ${v} is a correct equation for this story.`,
        why: side === 'count' ? `Adding the two counts gives the ${N} items sold.` : `Price × count for each kind adds up to the R$${R}.`,
        fix: side === 'count' ? `${lhs} adds two counts, so it equals ${N}, the number sold.` : `${lhs} adds money, so it equals ${R}, the R$ taken.` }),
      t => mk(t, { q: 'revenue', T: A * a0, F: [[a0, 'answered_x'], [A * N, 'used_total_count']], says: v => `The ${c.n1} brought in ${money(v)}.`,
        why: `${a0} sold at R$${A} each.`, fix: `${a0} is how many were sold; the money is ${a0} × ${A} = ${money(A * a0)}.`, ask: `Money from the ${c.n1} (R$)?` }),
      t => mk(t, { q: 'more', T: c0 - a0, F: [[c0, 'answered_x'], Cc * c0 > A * a0 ? [Cc * c0 - A * a0, 'count_vs_money'] : null], says: v => `${v} more ${c.n2} than ${c.n1} were sold.`,
        why: `${c0} − ${a0} = ${c0 - a0}.`, fix: `Compare the counts: ${c0} − ${a0} = ${c0 - a0} more.`, ask: `How many more ${c.n2}?` }),
      t => mk(t, { q: 'term', a: mean, T: mean === 'count' ? c.v2 : Cc + c.v2, F: [[mean === 'count' ? Cc + c.v2 : c.v2, 'count_vs_money']], says: v => `${v} is the ${mean === 'count' ? 'number of ' + c.n2 + ' sold' : 'money from the ' + c.n2}.`,
        why: mean === 'count' ? `${c.v2} counts them; ${Cc}${c.v2} would be their money.` : `Each one brings in R$${Cc}, so ${c.v2} of them bring in ${Cc}${c.v2}.`,
        fix: `${c.v2} is how many ${c.n2}; ${Cc}${c.v2} is the money they bring in.` })];
    return item('tickets', { A, Cc, a0, c0 }, ex, deal(pool));
  }

  /* ---- alg.graph_read: f(2) versus f(x) = 2 on a line ---- */
  function gGraphLine() {
    const sl = pick([[1, 1], [2, 1], [-2, 1], [1, 2], [-1, 2]]), p = sl[0], q = sl[1], c = p === 1 && q === 1 ? nz(-3, 3) : ri(-3, 3);
    const f = x => p * x / q + c, ok = v => Number.isInteger(v) && Math.abs(v) <= 6;
    const inv = y => { const x = (y - c) * q / p; return ok(x) ? x : null; };
    const lat = []; for (let x = -6; x <= 6; x++) if (ok(f(x))) lat.push(x);
    const good = lat.filter(x => x !== 0 && inv(x) !== null && inv(x) !== f(x));
    const a = pick(good.length ? good : lat.filter(x => x !== 0));
    const ks = lat.map(f).filter(k => k !== 0 && k !== a && ok(f(k)) && f(k) !== inv(k));
    const k = pick(ks.length ? ks : lat.map(f).filter(v => v !== 0));
    const rootX = inv(0), a2 = pick(lat.filter(x => x !== a && x !== 0 && x !== k));
    const ex = { type: 'graph', x: [-6, 6], y: [-6, 6], curves: [{ fn: f, label: 'y = f(x)' }] };
    const pool = [
      t => mk(t, { q: 'f_at', a: a2, T: f(a2), F: [inv(a2) !== f(a2) ? [inv(a2), 'input_output_swapped'] : null, ok(f(-a2)) ? [f(-a2), 'sign_flip'] : null, [-f(a2), 'sign_flip']], says: v => `On this graph, f(${num(a2)}) = ${num(v)}.`,
        why: `Above x = ${num(a2)} the line is at height ${num(f(a2))}.`, fix: `f(${num(a2)}) is the height above x = ${num(a2)}: it is ${num(f(a2))}.`, ask: `f(${num(a2)}) = ?` }),
      t => mk(t, { q: 'f_at', a, T: f(a), F: [[inv(a), 'input_output_swapped'], ok(f(-a)) ? [f(-a), 'sign_flip'] : null], says: v => `The graph shows that f(${num(a)}) = ${num(v)}.`,
        why: `Go to x = ${num(a)} and read the height: ${num(f(a))}.`, fix: `f(${num(a)}): start at x = ${num(a)} on the x-axis, read the height. It is ${num(f(a))}.`, ask: `f(${num(a)}) = ?` }),
      t => mk(t, { q: 'f_solve', a: k, T: inv(k), F: [ok(f(k)) ? [f(k), 'input_output_swapped'] : null, [-inv(k), 'sign_flip']], says: v => `f(x) = ${num(k)} when x = ${num(v)}.`,
        why: `Go to height ${num(k)} and read across: the graph is there at x = ${num(inv(k))}.`, fix: `f(x) = ${num(k)}: find height ${num(k)} on the y-axis, read the x. It is ${num(inv(k))}.`, ask: `f(x) = ${num(k)} when x = ?` })];
    if (rootX !== null && rootX !== c && c !== 0) pool.push(coin()
      ? t => mk(t, { q: 'f_at', a: 0, T: c, F: [[rootX, 'intercepts_swapped']], says: v => `The graph crosses the y-axis at y = ${num(v)}.`,
        why: `On the y-axis x = 0, and f(0) = ${num(c)}.`, fix: `The y-axis is x = 0: f(0) = ${num(c)}. (${num(rootX)} is where it crosses the x-axis.)`, ask: 'f(0) = ?' })
      : t => mk(t, { q: 'f_solve', a: 0, T: rootX, F: [[c, 'intercepts_swapped']], says: v => `The graph crosses the x-axis at x = ${num(v)}.`,
        why: `On the x-axis the height is 0: f(${num(rootX)}) = 0.`, fix: `On the x-axis f(x) = 0: that is at x = ${num(rootX)}. (${num(c)} is the y-intercept.)`, ask: 'f(x) = 0 when x = ?' }));
    return item('graph_line', { p, q, c }, ex, deal(pool));
  }

  /* ---- alg.graph_read tier 2: a parabola (two inputs can share an output) ---- */
  function gGraphParab() {
    const ok = v => Number.isInteger(v) && Math.abs(v) <= 6;
    /* keep only parabolas where the "solve" claim has a believable wrong value (not when every candidate is itself a solution) */
    const P0 = until(() => { const s = pick([1, -1]); return { s, h: ri(-2, 2), k: s * -pick([1, 2, 3, 4, 5]), d: pick([1, 2]) }; },
      v => { const g = x => v.s * (x - v.h) * (x - v.h) + v.k, cc = v.k + v.s * v.d * v.d, so = [v.h - v.d, v.h + v.d]; return ok(cc) && ((ok(g(cc)) && !so.includes(g(cc))) || !so.includes(cc)) && [v.h - 2, v.h - 1, v.h + 1, v.h + 2].some(x => x !== 0 && ok(g(x)) && g(x) !== 0); },
      { s: 1, h: 1, k: -4, d: 1 });
    const s = P0.s, h = P0.h, k = P0.k, d = P0.d;
    const f = x => s * (x - h) * (x - h) + k;
    const solve = y => { const r = Math.sqrt(s * (y - k)); return Number.isInteger(r) ? (r === 0 ? [h] : [h - r, h + r]) : []; };
    const as = [h - 2, h - 1, h + 1, h + 2].filter(x => x !== 0 && ok(f(x)) && f(x) !== 0);
    const a = pick(as), swapA = solve(a).filter(ok);
    const cc = k + s * d * d, sols = [h - d, h + d], sol = pick(sols);
    const cnt = pick([0, 1, 2, 2]), cq = cnt === 1 ? k : cnt === 0 ? k - s * ri(1, Math.min(2, 6 - Math.abs(k)) || 1) : k + s * pick([1, 2, 3, 4].filter(v => Math.abs(k + s * v) <= 5));
    const word = s > 0 ? 'minimum' : 'maximum';
    const ex = { type: 'graph', x: [-6, 6], y: [-6, 6], curves: [{ fn: f, label: 'y = f(x)' }] };
    const pool = [
      t => mk(t, { q: 'f_at', a, T: f(a), F: [swapA.length ? [pick(swapA), 'input_output_swapped'] : null, ok(f(-a)) ? [f(-a), 'sign_flip'] : null, [-f(a), 'sign_flip']], says: v => `The graph shows that f(${num(a)}) = ${num(v)}.`,
        why: `Go to x = ${num(a)} and read the height: ${num(f(a))}.`, fix: `f(${num(a)}): start at x = ${num(a)}, read the height. It is ${num(f(a))}.`, ask: `f(${num(a)}) = ?` }),
      t => mk(t, { q: 'f_solve', a: cc, T: sol, also: sols, F: [ok(f(cc)) ? [f(cc), 'input_output_swapped'] : null, [-sol, 'sign_flip'], [cc, 'answered_y']], says: v => `One solution of f(x) = ${num(cc)} is x = ${num(v)}.`,
        why: `At height ${num(cc)} the graph is at x = ${num(sols[0])} and x = ${num(sols[1])}.`, fix: `f(x) = ${num(cc)}: go to height ${num(cc)}, read across. x = ${num(sols[0])} or x = ${num(sols[1])}.` }),
      t => mk(t, { q: 'f_count', a: cq, T: SOLS(cnt), F: cnt === 2 ? [[SOLS(1), 'one_crossing_only']] : cnt === 1 ? [[SOLS(2), 'assumed_two']] : [[SOLS(2), 'assumed_two'], [SOLS(1), 'one_crossing_only']], says: v => `The equation f(x) = ${num(cq)} has ${v}.`,
        why: `The line y = ${num(cq)} meets the graph ${cnt === 0 ? 'nowhere' : cnt === 1 ? 'only at the vertex' : 'twice'}.`, fix: `Draw y = ${num(cq)}: it meets the graph ${cnt === 0 ? 'nowhere' : cnt === 1 ? 'once, at the vertex' : 'twice, once on each side'}.`,
        repair: w => ({ prompt: `How many solutions does f(x) = ${num(cq)} have?`, v: cnt, fv: w === SOLS(1) ? 1 : 2 }) }),
      t => mk(t, { q: 'f_extreme', T: k, F: [h !== k ? [h, 'vertex_x_for_y'] : null, [f(0), 'intercept_for_vertex']], says: v => `The ${word} value of f(x) is ${num(v)}.`,
        why: `The vertex is at height ${num(k)}.`, fix: `The ${word} value is the height of the vertex, ${num(k)}; it happens at x = ${num(h)}.`, ask: `The ${word} value of f(x)?` })];
    return item('graph_parab', { s, h, k }, ex, deal(pool));
  }

  /* ---- alg.graph_read tier 3: two graphs, f(x) = g(x) ---- */
  function gGraphTwo() {
    const P = until(() => ({ m1: pick([1, 2, 0.5]), m2: pick([-1, -2, -0.5]), xi: nz(-3, 3), yi: ri(-3, 3), sw: coin() }), v => v.xi !== v.yi && v.yi !== 0, { m1: 1, m2: -2, xi: 1, yi: 2, sw: false });
    const up = x => P.m1 * (x - P.xi) + P.yi, dn = x => P.m2 * (x - P.xi) + P.yi, f = P.sw ? dn : up, g = P.sw ? up : dn;
    const ok = v => Number.isInteger(v) && Math.abs(v) <= 6;
    const as = [-2, 2, -1, 1, -4, 4].map(d => P.xi + d).filter(x => Math.abs(x) <= 6 && ok(f(x)) && ok(g(x)));
    const a = as[0], a2 = as.length > 1 ? as[1] : as[0];
    const ex = { type: 'graph', x: [-6, 6], y: [-6, 6], curves: [{ fn: f, label: 'y = f(x)' }, { fn: g, label: 'y = g(x)' }] };
    const pool = [
      t => mk(t, { q: 'meet_x', T: P.xi, F: [[P.yi, 'answered_y']], says: v => `f(x) = g(x) when x = ${num(v)}.`,
        why: `The graphs cross above x = ${num(P.xi)}.`, fix: `The question asks for x: the graphs cross at x = ${num(P.xi)}. (${num(P.yi)} is the height there.)`, ask: 'f(x) = g(x) when x = ?' }),
      t => mk(t, { q: 'compare', a, T: f(a) > g(a) ? 'greater' : 'less', F: [[f(a) > g(a) ? 'less' : 'greater', 'wrong_curve']], says: v => `f(${num(a)}) is ${v} than g(${num(a)}).`,
        why: `At x = ${num(a)}: f is at ${num(f(a))}, g is at ${num(g(a))}.`, fix: `At x = ${num(a)}, f is at height ${num(f(a))} and g at ${num(g(a))}.` }),
      t => mk(t, { q: 'g_at', a: a2, T: g(a2), F: [[f(a2), 'wrong_curve']], says: v => `The graph shows that g(${num(a2)}) = ${num(v)}.`,
        why: `On the graph of g, x = ${num(a2)} is at height ${num(g(a2))}.`, fix: `Use the graph of g: at x = ${num(a2)} its height is ${num(g(a2))}. (${num(f(a2))} is f.)`, ask: `g(${num(a2)}) = ?` }),
      t => mk(t, { q: 'meet', T: [P.xi, P.yi], F: [[[P.yi, P.xi], 'coords_swapped'], [[P.xi, f(0)], 'intercept_for_solution']], says: v => `The system y = f(x), y = g(x) has the solution (${num(v[0])}, ${num(v[1])}).`,
        why: `The solution of a system is where the graphs cross.`, fix: `The graphs cross at (${num(P.xi)}, ${num(P.yi)}): x first, then y.` })];
    return item('graph_two', P, ex, deal(pool));
  }

  /* ---- alg.fn_notation: f(x + 2) is "put x + 2 in" ---- */
  function gFnSub() {
    const a = ri(2, 5), b = nz(-9, 9), k = ri(2, 5), n = ri(2, 6);
    const ex = { type: 'expr', html: 'f(x) = ' + lin(a, b) };
    const pool = [
      t => mk(t, { q: 'fexpr', a: ['shift_in', k], T: lin(a, a * k + b), F: [[lin(a, b + k), 'fn_shift_outside']], says: v => `f(x + ${k}) = ${v}.`,
        why: `${a}(x + ${k})${signed(b)} = ${lin(a, a * k + b)}.`, fix: `Put x + ${k} in: ${a}(x + ${k})${signed(b)} = ${lin(a, a * k + b)}. That is not f(x) + ${k}.`,
        repair: () => ({ prompt: `f(x + ${k}) = ${a}x + ?`, v: a * k + b, fv: b + k }) }),
      t => mk(t, { q: 'fexpr', a: ['scale_in', k], T: lin(a * k, b), F: [[lin(a * k, b * k), 'fn_scale_outside']], says: v => `f(${k}x) = ${v}.`,
        why: `${a}(${k}x)${signed(b)} = ${lin(a * k, b)}.`, fix: `Put ${k}x in: ${a}(${k}x)${signed(b)} = ${lin(a * k, b)}. That is not ${k} · f(x).`,
        repair: () => ({ prompt: `f(${k}x) = ${a * k}x + ?`, v: b, fv: b * k }) }),
      t => mk(t, { q: 'fexpr', a: ['at', n], T: a * n + b, F: [[`${n}(${lin(a, b)})`, 'fn_as_product'], [a * n, 'forgot_constant'], [n * (a + b), 'fn_as_product']], says: v => `f(${n}) = ${typeof v === 'number' ? num(v) : v}.`,
        why: `Put ${n} in for x: ${a}(${n})${signed(b)} = ${num(a * n + b)}.`, fix: `f(${n}) is not "f times ${n}": put ${n} in for x. ${a}(${n})${signed(b)} = ${num(a * n + b)}.`,
        repair: w => ({ prompt: `f(${n}) = ?`, v: a * n + b, fv: typeof w === 'number' ? w : undefined }) }),
      t => mk(t, { q: 'fexpr', a: ['shift_out', k], T: lin(a, b + k), F: [[lin(a, a * k + b), 'fn_shift_inside']], says: v => `f(x) + ${k} = ${v}.`,
        why: `The + ${k} is outside the machine: ${lin(a, b)} + ${k}.`, fix: `Here the ${k} is added to the output: ${lin(a, b)} + ${k} = ${lin(a, b + k)}.`,
        repair: () => ({ prompt: `f(x) + ${k} = ${a}x + ?`, v: b + k, fv: a * k + b }) }),
      t => mk(t, { q: 'fexpr', a: ['neg_in', 0], T: lin(-a, b), F: [[lin(-a, -b), 'negated_output']], says: v => `f(−x) = ${v}.`,
        why: `${a}(−x)${signed(b)} = ${lin(-a, b)}.`, fix: `Only the input changes sign: ${a}(−x)${signed(b)} = ${lin(-a, b)}. That is not −f(x).`,
        repair: () => ({ prompt: `f(−x) = −${a}x + ?`, v: b, fv: -b }) })];
    return item('fn_sub', { a, b }, ex, deal(pool));
  }

  /* ---- pair tables: A versus B (machines do not split) ---- */
  const REL = (a, b) => (a === b ? 'A and B are equal' : a > b ? 'A is greater than B' : 'B is greater than A');
  /* o: {g, P, given, a, b, A, Bv, eqErr, relNote, aF, bF, aWhy, bWhy} */
  function pairItem(o) {
    const A = o.A, Bv = o.Bv, eq = A === Bv;
    const pool = [
      t => mk(t, { q: 'rel', T: REL(A, Bv), F: eq ? [[pick(['A is greater than B', 'B is greater than A']), 'assumed_never_equal']] : [['A and B are equal', o.eqErr], ['A and B are equal', o.eqErr], [REL(Bv, A), 'compared_backwards']],
        says: v => v + '.', why: o.relNote, fix: o.relNote }),
      t => mk(t, { q: 'A', T: A, F: o.aF, says: v => `The value of A is ${num(v)}.`, why: o.aWhy, fix: o.aWhy, ask: 'Value of A?' }),
      t => mk(t, { q: 'B', T: Bv, F: o.bF, says: v => `The value of B is ${num(v)}.`, why: o.bWhy, fix: o.bWhy, ask: 'Value of B?' })];
    return item(o.g, o.P, { type: 'pair', given: o.given, a: o.a, b: o.b }, deal(pool, 3));
  }
  /* a small family of machines */
  function fam(type, k, c) {
    if (type === 'kx') return { type, k, c: 0, html: k + 'x', fn: x => k * x };
    if (type === 'kxc') return { type, k, c, html: lin(k, c), fn: x => k * x + c };
    if (type === 'xk') return { type, k: 1, c: k, html: 'x + ' + k, fn: x => x + k };
    if (type === 'sq') return { type, k: 1, c: 0, html: X2, fn: x => x * x };
    if (type === 'sqc') return { type, k: 1, c, html: X2 + ' + ' + c, fn: x => x * x + c };
    return { type: 'cube', k: 1, c: 0, html: sup('x', 3), fn: x => x * x * x };
  }
  const MN = [[2, 3], [1, 4], [2, 5], [3, 4], [1, 3], [2, 4]];

  function gFnVsBracket() {
    const mn = pick(MN), m = mn[0], n = mn[1], k = pick([2, 3, 4, 5, 6].filter(v => v !== m + n));
    const f = fam(pick(['kx', 'kx', 'kx', 'kxc', 'kxc', 'xk', 'xk', 'sq', 'sq']), k, ri(1, 6)), fn = f.fn, A = k * (m + n), Bv = fn(m + n);
    return pairItem({ g: 'fn_vs_bracket', P: { type: f.type, k, c: f.c, m, n }, given: `k = ${k} &nbsp;and&nbsp; f(x) = ${f.html}`, a: `k(${m} + ${n})`, b: `f(${m} + ${n})`, A, Bv,
      eqErr: 'fn_as_product',
      relNote: A === Bv ? `Both are ${A}: this f is just "times ${k}", the honest exception.` : `A = ${k} × ${m + n} = ${A}, but f(${m + n}) = ${Bv}: f(…) means "put it in", not "multiply".`,
      aF: [[k * m + n, 'partial_distribute']], aWhy: `k is a number: ${k} × (${m} + ${n}) = ${k} × ${m + n} = ${A}.`,
      bF: f.type === 'kx' ? [[k * m + n, 'partial_distribute']] : f.type === 'kxc' ? [[fn(m) + fn(n), 'fn_splits_over_plus']] : f.type === 'xk' ? [[A, 'fn_as_product']] : [[m * m + n * n, 'fn_splits_over_plus'], [A, 'fn_as_product']],
      bWhy: `f is a machine: put ${m + n} in. f(${m + n}) = ${Bv}.` });
  }

  /* ---- alg.solve_both_sides (work): one sign slip somewhere ---- */
  function gSolveWork() {
    const honest = tr(), healed = !honest && coin();
    const p = until(() => { const k = pick([2, 3, 4, 5, -2, -3, -4]), c = ri(1, 5) + (k < 0 ? -k : 0), s = nz(-6, 9), u = nz(-3, 3); return { k, c, a: c + k, s, u, b: k * u, d: k * s + k * u }; },
      v => v.d !== 0 && Math.abs(v.d) <= 45 && v.s + 2 * v.u !== 0, { k: 3, c: 2, a: 5, s: 5, u: -1, b: -3, d: 12 });
    const a = p.a, b = p.b, c = p.c, d = p.d, k = p.k, s = p.s, w1 = s + 2 * p.u;
    const sgn = (plus, v) => (plus ? ' + ' : ' − ') + num(Math.abs(v)), xs = terms([[a, 'x'], [-c, 'x']]);
    const L0 = xs + ' = ' + num(d) + sgn(b < 0, b), L1 = terms([[k, 'x']]) + ' = ' + num(k * s), L2 = 'x = ' + num(s);
    const L0w = xs + ' = ' + num(d) + sgn(b > 0, b), L1w = terms([[k, 'x']]) + ' = ' + num(d + b);
    const fix0 = `Line 1: a term changes sign when it crosses the =, so the right side is ${num(d)}${sgn(b < 0, b)}.`, fix1 = `Line 2: ${num(d)}${sgn(b < 0, b)} is ${num(d - b)}, not ${num(d + b)}.`;
    let lines = [L0, L1, L2], bad = -1, w = s, fix = '';
    if (healed) { if (coin()) { lines = [L0w, L1, L2]; bad = 0; fix = fix0; } else { lines = [L0, L1w, L2]; bad = 1; fix = fix1; } }
    else if (!honest) {
      const vs = ['V1'];
      if (d < 0 && b > 0) vs.push('V4', 'V4');
      if (k < 0 || k * s < 0) vs.push('V3', 'V3');
      if ((k * s) % (a + c) === 0) vs.push('V2', 'V2');
      const v = pick(vs);
      if (v === 'V1') { lines = [L0w, L1w, 'x = ' + num(w1)]; bad = 0; w = w1; fix = fix0; }
      if (v === 'V2') { w = k * s / (a + c); lines = [terms([[a, 'x'], [c, 'x']]) + ' = ' + num(d) + sgn(b < 0, b), terms([[a + c, 'x']]) + ' = ' + num(k * s), 'x = ' + num(w)]; bad = 0; fix = `Line 1: ${terms([[c, 'x']])} changes sign when it crosses the =: the left side is ${xs}.`; }
      if (v === 'V4') { lines = [L0, L1w, 'x = ' + num(w1)]; bad = 1; w = w1; fix = fix1; }
      if (v === 'V3') { lines = [L0, L1, 'x = ' + num(-s)]; bad = 2; w = -s; fix = `Line 3: ${num(k * s)} ÷ ${pn(k)} = ${num(s)}. The minus sign got lost.`; }
    }
    const n = pick([2, 3, -1, -2]), both = a * s + b;
    const ex = { type: 'work', title: `Solve ${lin(a, b)} = ${lin(c, d)}`, lines };
    const claims = [everyLine(honest, bad, 'sign_flip', fix, `Each line has the same solution as the one before, x = ${num(s)}.`)].concat(shuffle([
      t => mk(t, { q: 'sol', T: s, F: withWorking([[w1, 'sign_flip'], [-s, 'sign_flip']], w === s, w, 'sign_flip'), says: v => `x = ${num(v)} is the solution of the original equation.`,
        why: `Put it in: both sides come to ${num(both)}.`, fix: `Check by putting it in: only x = ${num(s)} makes both sides equal (${num(both)}).`, ask: 'Type the solution' }),
      t => mk(t, { q: 'lhs', a: n, T: a * n + b, F: [[a * n - b, 'sign_flip'], [a + n + b, 'added_not_multiplied']], says: v => `When x = ${num(n)}, the left side equals ${num(v)}.`,
        why: `${a} × ${pn(n)}${signed(b)} = ${num(a * n + b)}.`, fix: `${terms([[a, 'x']])} means ${a} times x: ${a} × ${pn(n)}${signed(b)} = ${num(a * n + b)}.`, ask: `Left side when x = ${num(n)}?` })
    ]).map(f => f(tr())));
    return item('solve_work', { a, b, c, d }, ex, claims);
  }

  /* ---- alg.slope_2pt (work): upside down, mixed order, or a slip with a negative ---- */
  function gSlopeWork() {
    const honest = tr(), healed = !honest && coin(), variant = honest ? 'H' : healed ? pick(['HU', 'HS', 'HB']) : pick(['U', 'U', 'S', 'S', 'A']);
    const red = (n, d) => n !== 0 && (gcd(n, d) > 1 || Math.abs(d) === 1);
    const p = until(() => { const x1 = ri(-4, 4), y1 = ri(-6, 6), dx = ri(1, 6), dy = nz(-9, 9); return { x1, y1, x2: x1 + dx, y2: y1 + dy, dx, dy }; },
      v => Math.abs(v.dx) !== Math.abs(v.dy) && Math.abs(v.y2) <= 9 && red(v.dy, v.dx) && (variant !== 'U' || red(v.dx, v.dy)) && (variant !== 'A' || (v.y1 < 0 && v.y2 + v.y1 !== 0 && red(v.y2 + v.y1, v.dx))),
      { x1: 1, y1: -2, x2: 3, y2: 6, dx: 2, dy: 8 });
    const x1 = p.x1, y1 = p.y1, x2 = p.x2, y2 = p.y2, dx = p.dx, dy = p.dy, m = dy / dx;
    const sub = (u, v) => num(u) + ' − ' + pn(v), val = v => (v < 0 ? '−' : '') + (Number.isInteger(round(v, 9)) ? num(Math.abs(round(v, 9))) : (() => { const t = rat(Math.abs(v)).split('/'); return frac(t[0], t[1]); })());
    const mEq = h => 'm = ' + h, l0 = mEq(frac(sub(y2, y1), sub(x2, x1))), l1 = mEq(frac(num(dy), num(dx))), l2 = mEq(val(m));
    const up = mEq(frac(sub(x2, x1), sub(y2, y1))), mixed = mEq(frac(sub(y2, y1), sub(x1, x2)));
    const fixU = 'Line 1 is upside down: slope is the change in y over the change in x.', fixS = 'Line 1 mixes the order: top and bottom must start from the same point.';
    let lines = [l0, l1, l2], bad = -1, w = m, err = 'slope_upside_down', fix = '';
    if (variant === 'HU') { lines = [up, l1, l2]; bad = 0; fix = fixU; }
    if (variant === 'HS') { lines = [mixed, l1, l2]; bad = 0; err = 'slope_sign'; fix = fixS; }
    if (variant === 'HB') { lines = [l0, mEq(frac(num(dy), num(-dx))), l2]; bad = 1; err = 'slope_sign'; fix = `Line 2: ${sub(x2, x1)} is ${num(dx)}, not ${num(-dx)}.`; }
    if (variant === 'U') { w = dx / dy; lines = [up, mEq(frac(num(dx), num(dy))), mEq(val(w))]; bad = 0; fix = fixU; }
    if (variant === 'S') { w = -m; err = 'slope_sign'; lines = [mixed, mEq(frac(num(dy), num(-dx))), mEq(val(w))]; bad = 0; fix = fixS; }
    if (variant === 'A') { w = (y2 + y1) / dx; err = 'sign_flip'; lines = [l0, mEq(frac(num(y2 + y1), num(dx))), mEq(val(w))]; bad = 1; fix = `Line 2: ${sub(y2, y1)} = ${num(dy)}. Subtracting a negative adds.`; }
    const ex = { type: 'work', title: `Find the slope m of the line through ${F.pt(x1, y1)} and ${F.pt(x2, y2)}.`, lines };
    const claims = [everyLine(honest, bad, err, fix, `Change in y over change in x: ${num(dy)} over ${num(dx)}.`)].concat(shuffle([
      t => mk(t, { q: 'slope', T: m, F: withWorking([[dx / dy, 'slope_upside_down'], [-m, 'slope_sign']], w === m, w, err), says: v => `The slope of the line is ${rat(v)}.`,
        why: `y changes by ${num(dy)} while x changes by ${num(dx)}.`, fix: `Slope is rise over run: y changes by ${num(dy)} while x changes by ${num(dx)}, so ${rat(m)}.`, ask: 'Type the slope', frac: true }),
      t => mk(t, { q: 'next', a: x2 + dx, T: y2 + dy, F: [[y2 + dx, 'slope_upside_down'], [y2 - dy, 'slope_sign']], says: v => `The line also passes through (${num(x2 + dx)}, ${num(v)}).`,
        why: `Another ${num(dx)} across changes y by ${num(dy)} again.`, fix: `The same step again: ${num(dx)} across changes y by ${num(dy)}, giving ${F.pt(x2 + dx, y2 + dy)}.`, ask: `y when x = ${num(x2 + dx)}?` })
    ]).map(f => f(tr())));
    return item('slope_work', { x1, y1, x2, y2 }, ex, claims);
  }

  /* ---- alg.ineq_solve (work): the flip ---- */
  const FLIP = { '<': '>', '>': '<', '≤': '≥', '≥': '≤' };
  function gIneqWork() {
    const honest = tr(), healed = !honest && coin(), a = pick([2, 3, 4, 5]) * pick([1, -1]), s = nz(-6, 8), b = nz(-9, 9), c = a * s + b, rel = pick(['<', '>', '≤', '≥']), fl = FLIP[rel];
    const sgn = (plus, v) => (plus ? ' + ' : ' − ') + num(Math.abs(v)), ax = terms([[a, 'x']]);
    const end = a < 0 ? fl : rel;                                   // the correct final sign
    const l0 = `${ax} ${rel} ${num(c)}${sgn(b < 0, b)}`, l1 = `${ax} ${rel} ${num(a * s)}`, l2 = `x ${end} ${num(s)}`;
    const fixAdd = n => `Line ${n}: adding or subtracting never flips the sign. It stays ${rel}.`;
    let lines = [l0, l1, l2], bad = -1, err = 'no_flip_ineq', fix = '';
    if (healed) { err = 'flip_on_subtract'; if (coin()) { lines = [`${ax} ${fl} ${num(c)}${sgn(b < 0, b)}`, l1, l2]; bad = 0; fix = fixAdd(1); } else { lines = [l0, `${ax} ${fl} ${num(a * s)}`, l2]; bad = 1; fix = fixAdd(2); } }
    else if (!honest) {
      const v = pick(a < 0 ? ['N1', 'N1', 'N3'] : ['N2', 'N2', 'N3']);
      if (v === 'N1') { lines[2] = `x ${rel} ${num(s)}`; bad = 2; fix = `Line 3 divides by ${num(a)}, a negative number: the sign must flip to ${fl}.`; }
      if (v === 'N2') { lines[2] = `x ${fl} ${num(s)}`; bad = 2; err = 'flip_when_not_needed'; fix = `Line 3 divides by ${a}, a positive number: the sign stays ${rel}.`; }
      if (v === 'N3') { lines = [`${ax} ${fl} ${num(c)}${sgn(b < 0, b)}`, `${ax} ${fl} ${num(a * s)}`, `x ${a < 0 ? rel : fl} ${num(s)}`]; bad = 0; err = 'flip_on_subtract'; fix = fixAdd(1); }
    }
    const less = (rel === '<' || rel === '≤') !== (a < 0), dlt = ri(1, 3), inV = s + (less ? -dlt : dlt), outV = s + (less ? dlt : -dlt), strict = rel === '<' || rel === '>';
    const lhs = v => a * v + b;
    const ex = { type: 'work', title: `Solve ${lin(a, b)} ${rel} ${num(c)}`, lines };
    const claims = [everyLine(honest, bad, err, fix, a < 0 ? `Dividing by ${num(a)} flips the sign, and line 3 does.` : `Nothing here multiplies or divides by a negative, so no flip.`)].concat(shuffle([
      t => mk(t, { q: 'sat', T: inV, F: [[outV, a < 0 ? 'no_flip_ineq' : 'wrong_side']], says: v => `x = ${num(v)} satisfies the original inequality.`,
        why: `Left side: ${num(lhs(inV))}, and ${num(lhs(inV))} ${rel} ${num(c)} is true.`, fix: `Test it: the left side is ${num(lhs(outV))}, and ${num(lhs(outV))} ${rel} ${num(c)} is false.` }),
      t => mk(t, { q: 'edge', T: strict ? 'left out of' : 'part of', F: [[strict ? 'part of' : 'left out of', strict ? 'boundary_included' : 'boundary_excluded']], says: v => `x = ${num(s)} is ${v} the solution set.`,
        why: `At x = ${num(s)} both sides equal ${num(c)}, and ${rel} ${strict ? 'does not allow' : 'allows'} equality.`, fix: `At x = ${num(s)} both sides are equal, and ${rel} ${strict ? 'does not allow' : 'allows'} equality.` })
    ]).map(f => f(tr())));
    return item('ineq_work', { a, b, c, rel }, ex, claims);
  }

  /* ---- alg.sys_count (stage 2): how many solutions ---- */
  const COUNT = ['no solution', 'exactly one solution', 'infinitely many solutions'];
  function countClaim(n, note) {
    const T = COUNT[n === 0 ? 0 : n === 1 ? 1 : 2];
    return t => mk(t, { q: 'count', T, F: n === 1 ? [[COUNT[0], 'slopes_not_compared'], [COUNT[2], 'slopes_not_compared']] : [[COUNT[n === 0 ? 2 : 0], 'parallel_vs_same'], [COUNT[n === 0 ? 2 : 0], 'parallel_vs_same'], [COUNT[1], 'slopes_not_compared']],
      says: v => `The system has ${v}.`, why: note, fix: note });
  }
  function gSysCount() {
    const sc = pick(['par', 'same', 'cross', 'cross']), m1 = nz(-3, 3), b1 = ri(-5, 6), km = sc === 'same' ? pick([2, 3]) : pick([1, 2, 3]), xi = nz(-3, 4);
    const m2 = sc === 'cross' ? pick([-3, -2, -1, 1, 2, 3].filter(v => v !== m1)) : m1, b2 = sc === 'par' ? b1 + nz(-4, 4) : sc === 'same' ? b1 : b1 + (m1 - m2) * xi, yi = m1 * xi + b1;
    const second = (km === 1 ? 'y' : km + 'y') + ' = ' + lin(km * m2, km * b2);
    const ex = { type: 'expr', html: 'y = ' + lin(m1, b1) + '<br>' + second };
    const n = sc === 'par' ? 0 : sc === 'cross' ? 1 : 2, div = km === 1 ? '' : ` (divide the second by ${km})`;
    const note = sc === 'par' ? `Same slope ${num(m1)}, different intercepts${div}: parallel lines, no solution.` : sc === 'same' ? `Divide the second by ${km}: it is the same line, so every point on it works.` : `Slopes ${num(m1)} and ${num(m2)} differ${div}: the lines cross exactly once.`;
    const pool = [countClaim(n, note),
      t => mk(t, { q: 'slope2', T: m2, F: [km !== 1 ? [km * m2, 'slope_not_normalised'] : [b2, 'swap_fee_rate'], km === 1 ? [-m2, 'slope_sign'] : null], says: v => `The second line has slope ${num(v)}.`,
        why: km === 1 ? `It is the number multiplying x.` : `Divide by ${km} first: y = ${lin(m2, b2)}.`, fix: km === 1 ? `The slope is the number multiplying x: ${num(m2)}.` : `Get y alone first: dividing by ${km} gives y = ${lin(m2, b2)}, slope ${num(m2)}.`, ask: 'Slope of the second line?' }),
      t => mk(t, { q: 'slopes', T: m1 === m2 ? 'the same slope' : 'different slopes', F: [[m1 === m2 ? 'different slopes' : 'the same slope', 'slope_not_normalised']], says: v => `The two lines have ${v}.`,
        why: `Slopes: ${num(m1)} and ${num(m2)}${div}.`, fix: `The slopes are ${num(m1)} and ${num(m2)}${div}.` })];
    if (sc === 'cross') pool.push(t => mk(t, { q: 'point', T: [xi, yi], F: [[[xi + 1, yi + m1], 'checked_one_equation'], [[yi, xi], 'coords_swapped']], also: [], says: v => `(${num(v[0])}, ${num(v[1])}) is a solution of the system.`,
      why: `It fits both: ${num(m1)} × ${pn(xi)}${signed(b1)} = ${num(yi)} and ${num(m2)} × ${pn(xi)}${signed(b2)} = ${num(yi)}.`, fix: `A solution must fit both equations. (${num(xi)}, ${num(yi)}) does.` }));
    else pool.push(t => mk(t, { q: 'icpts', T: b1 === b2 ? 'the same y-intercept' : 'different y-intercepts', F: [[b1 === b2 ? 'different y-intercepts' : 'the same y-intercept', 'slope_not_normalised']], says: v => `The two lines have ${v}.`,
      why: `At x = 0: y = ${num(b1)} and y = ${num(b2)}${div}.`, fix: `At x = 0 the lines are at y = ${num(b1)} and y = ${num(b2)}${div}.` }));
    return item('sys_count', { m1, b1, m2, b2, km }, ex, deal(pool));
  }
  function gSysStd() {
    const sc = pick(['par', 'same', 'cross', 'cross']), A = ri(1, 5), Bc = pick([1, 2, 3, 4, 5].filter(v => v !== A)), k = pick([2, 3]), x0 = nz(-3, 4), y0 = nz(-3, 4), Cc = A * x0 + Bc * y0;
    const q = sc === 'cross' ? until(() => ({ A2: ri(1, 5), B2: nz(-4, 4) }), v => A * v.B2 - v.A2 * Bc !== 0, { A2: A, B2: -Bc }) : { A2: k * A, B2: k * Bc };
    const D = sc === 'cross' ? q.A2 * x0 + q.B2 * y0 : sc === 'same' ? k * Cc : k * Cc + nz(-4, 4) * k;
    const e1 = terms([[A, 'x'], [Bc, 'y']]) + ' = ' + num(Cc), e2 = terms([[q.A2, 'x'], [q.B2, 'y']]) + ' = ' + num(D);
    const ex = { type: 'expr', html: e1 + '<br>' + e2 };
    const n = sc === 'par' ? 0 : sc === 'cross' ? 1 : 2, m = -A / Bc;
    const note = sc === 'par' ? `${k} × the first gives ${terms([[k * A, 'x'], [k * Bc, 'y']])} = ${num(k * Cc)}, not ${num(D)}: parallel, no solution.` : sc === 'same' ? `${k} × the first equation is exactly the second: the same line.` : `The left sides are not multiples of each other: the lines cross once.`;
    const pool = [countClaim(n, note),
      t => mk(t, { q: 'slope1', T: m, F: [[A / Bc, 'slope_sign'], [-Bc / A, 'slope_upside_down'], [A, 'coefficient_as_slope']], says: v => `The first line has slope ${rat(v)}.`,
        why: `Solve for y: ${terms([[Bc, 'y']])} = ${terms([[-A, 'x']])}${signed(Cc)}, so the slope is ${rat(m)}.`, fix: `Solve for y: ${terms([[Bc, 'y']])} = ${terms([[-A, 'x']])}${signed(Cc)}. The slope is −A ÷ B = ${rat(m)}.`, ask: 'Slope of the first line?', frac: true })];
    if (sc === 'cross') pool.push(t => mk(t, { q: 'point', T: [x0, y0], F: [[[x0 + Bc, y0 - A], 'checked_one_equation'], [[y0, x0], 'coords_swapped']], says: v => `(${num(v[0])}, ${num(v[1])}) is a solution of the system.`,
      why: `It fits both equations: ${num(Cc)} and ${num(D)}.`, fix: `A solution must fit both equations. (${num(x0)}, ${num(y0)}) does.` }));
    else pool.push(t => mk(t, { q: 'mult', a: k, T: k * Cc, F: [[D, 'checked_left_side_only'], [Cc, 'right_side_not_multiplied']], says: v => `Multiplied by ${k}, the first equation has ${num(v)} on the right.`,
      why: `${k} × ${num(Cc)} = ${num(k * Cc)}; the second equation has ${num(D)}.`, fix: `Multiply every term: the right side becomes ${k} × ${num(Cc)} = ${num(k * Cc)}.`, ask: `Right side after × ${k}?` }));
    return item('sys_std', { A, Bc, Cc, A2: q.A2, B2: q.B2, D, k }, ex, deal(pool));
  }

  C('alg.fee_rate', [{ tier: 1, gen: gTaxi }, { tier: 2, gen: gPlans }]);
  C('alg.linear_model', [{ tier: 1, gen: gTank }, { tier: 2, gen: gGrow }]);
  C('alg.table_rate', [{ tier: 1, gen: gTableRule }]);
  C('alg.sys_words', [{ tier: 1, gen: gTickets }]);
  C('alg.graph_read', [{ tier: 1, gen: gGraphLine }, { tier: 2, gen: gGraphParab }, { tier: 3, gen: gGraphTwo }]);
  C('alg.fn_notation', [{ tier: 1, gen: gFnSub }, { tier: 2, gen: gFnVsBracket }]);
  C('alg.solve_both_sides', [{ tier: 1, gen: gSolveWork }]);
  C('alg.slope_2pt', [{ tier: 1, gen: gSlopeWork }]);
  C('alg.ineq_solve', [{ tier: 1, gen: gIneqWork }]);
  C('alg.sys_count', [{ tier: 1, gen: gSysCount }, { tier: 2, gen: gSysStd }]);

  /* ============================================================ DATA & PERCENT ============================================================ */

  /* ---- psd.fit_slope: what the numbers in a line of best fit mean ---- */
  const FIT = [
    { xl: 'Hours studied', yl: 'Test score', m: [4, 5, 6], b: [30, 35, 40, 45], rate: 'rise in score per extra hour', icpt: 'score for 0 hours of study',
      more: (k, v) => `${k} more hours of study raise the predicted score by ${v}.`, at: (x, v) => `For ${x} hours of study, the line predicts a score of ${v}.` },
    { xl: 'Weeks of training', yl: 'Push-ups', m: [2, 3, 4], b: [8, 10, 12, 15], rate: 'gain in push-ups per extra week', icpt: 'number of push-ups at week 0',
      more: (k, v) => `${k} more weeks of training raise the prediction by ${v} push-ups.`, at: (x, v) => `For week ${x}, the line predicts ${v} push-ups.` },
    { xl: 'Distance (km)', yl: 'Delivery time (min)', m: [2, 3, 4], b: [10, 12, 15, 18], rate: 'extra minutes per extra km', icpt: 'predicted time for 0 km',
      more: (k, v) => `${k} more km raise the predicted time by ${v} minutes.`, at: (x, v) => `For ${x} km, the line predicts ${v} minutes.` },
    { xl: 'Age of car (years)', yl: 'Value (R$ thousand)', m: [-4, -5, -6], b: [60, 70, 80], rate: 'yearly drop in value (R$ thousand)', icpt: 'value (R$ thousand) at age 0',
      more: (k, v) => `${k} more years lower the predicted value by R$${v} thousand.`, at: (x, v) => `At age ${x}, the line predicts a value of R$${v} thousand.` }
  ];
  function gFitSlope() {
    const c = pick(FIT), m = pick(c.m), b = pick(c.b), am = Math.abs(m), k = ri(2, 4), x = pick([4, 5, 6, 7, 9, 10]);
    const pts = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 7).map(j => [j, b + m * j + nz(-4, 4)]);
    const ys = pts.map(p => p[1]).concat([b, b + 10 * m]), lo = Math.floor(Math.min.apply(null, ys) / 10) * 10, hi = Math.ceil(Math.max.apply(null, ys) / 10) * 10;
    const ex = { type: 'scatter', pts, fit: { m, b }, xlabel: c.xl, ylabel: c.yl, x: [0, 10], y: [lo, hi], xstep: 1, ystep: hi - lo > 70 ? 10 : 5, note: 'Line of best fit: y = ' + b + (m < 0 ? ' − ' : ' + ') + am + 'x' };
    const which = pick(['rate', 'icpt']);
    const pool = [
      t => mk(t, { q: 'meaning', a: which, T: which === 'rate' ? am : b, F: [[which === 'rate' ? b : am, 'swap_fee_rate']], says: v => `The ${v} is the predicted ${which === 'rate' ? c.rate : c.icpt}.`,
        why: which === 'rate' ? `It multiplies x: one more on the x-axis changes the prediction by ${am}.` : `At x = 0 only the ${b} is left.`,
        fix: `${am} multiplies x, so it is the change per extra 1 of x; ${b} is the prediction at x = 0.` }),
      t => mk(t, { q: 'more', a: k, T: am * k, F: [[b + m * k, 'rate_as_total'], [am + k, 'added_not_multiplied']], says: v => c.more(k, v),
        why: `${k} × ${am} = ${am * k}.`, fix: `The slope is per extra 1 of x: ${k} × ${am} = ${am * k}. (${b + m * k} is the whole prediction at x = ${k}.)`, ask: `Change in the prediction for ${k} more?` }),
      t => mk(t, { q: 'at', a: 0, T: b, F: [[0, 'origin_assumed'], [am, 'swap_fee_rate']], says: v => c.at(0, v),
        why: `At x = 0 the line is at ${b}.`, fix: `Put x = 0 in: ${b} ${m < 0 ? '−' : '+'} ${am} × 0 = ${b}.`, ask: 'Prediction at x = 0?' }),
      t => mk(t, { q: 'at', a: x, T: b + m * x, F: [[am * x, 'forgot_start'], m < 0 ? [b + am * x, 'slope_sign'] : [b + m + x, 'added_not_multiplied']], says: v => c.at(x, v),
        why: `${b} ${m < 0 ? '−' : '+'} ${am} × ${x} = ${b + m * x}.`, fix: `${b} ${m < 0 ? '−' : '+'} ${am} × ${x} = ${b + m * x}.`, ask: `Prediction at x = ${x}?` })];
    return item('fit_slope', { m, b }, ex, deal(pool));
  }

  /* ---- psd.fit_predict: read the line, not the nearest dot ---- */
  const PRED = [
    { xl: 'Hours studied', yl: 'Test score', u: 5, xs: 1, up: true, pred: (x, v) => `For ${x} hours of study, the line of best fit predicts ${v}.`, act: (x, v) => `At ${x} hours, the actual score is ${v} the predicted score.`,
      inv: (Y, v) => `The line predicts a score of ${Y} at ${v} hour${v === 1 ? '' : 's'}.`, per: v => `For each extra hour, the predicted score rises by ${v}.` },
    { xl: 'Age of car (years)', yl: 'Value (R$ thousand)', u: 5, xs: 1, up: false, pred: (x, v) => `At age ${x}, the line of best fit predicts R$${v} thousand.`, act: (x, v) => `At age ${x}, the actual value is ${v} the predicted value.`,
      inv: (Y, v) => `The line predicts R$${Y} thousand at age ${v}.`, per: v => `For each extra year, the predicted value falls by R$${v} thousand.` },
    { xl: 'Ads shown per day', yl: 'Sales per day', u: 10, xs: 2, up: true, pred: (x, v) => `For ${x} ads, the line of best fit predicts ${v} sales.`, act: (x, v) => `At ${x} ads, the actual sales are ${v} the predicted sales.`,
      inv: (Y, v) => `The line predicts ${Y} sales at ${v} ads a day.`, per: v => `For each extra ad, the predicted sales rise by ${v}.` },
    { xl: 'Weeks of training', yl: 'Push-ups', u: 2, xs: 1, up: true, pred: (x, v) => `For week ${x}, the line of best fit predicts ${v} push-ups.`, act: (x, v) => `In week ${x}, the actual count is ${v} the predicted count.`,
      inv: (Y, v) => `The line predicts ${Y} push-ups in week ${v}.`, per: v => `For each extra week, the predicted count rises by ${v}.` }
  ];
  function gFitPredict() {
    const c = pick(PRED), u = c.u, xs = c.xs, sg = c.up ? 1 : -1, b = u * (c.up ? ri(2, 4) : ri(12, 14)), m = sg * u / xs;
    const line = j => b + sg * u * j;                                  // height of the line above the j-th grid step
    const js = shuffle([2, 3, 4, 5, 6, 7, 8]), j0 = js[0], j1 = js[1], j2 = js[2], rest = js.slice(3, 6).concat([1, 9]);
    const r0 = pick([-2, 2]), r1 = pick([-2, -1, 1, 2]), r2 = pick([-2, 2]);
    const pts = [[j0, r0], [j1, r1], [j2, r2]].concat(rest.map(j => [j, pick([-1, -0.5, 0.5, 1])])).map(p => [p[0] * xs, line(p[0]) + p[1] * u]);
    const dotY = j => pts.find(p => p[0] === j * xs)[1];
    const ex = { type: 'scatter', pts, fit: { m, b }, xlabel: c.xl, ylabel: c.yl, x: [0, 10 * xs], y: [0, 16 * u], xstep: xs, ystep: u };
    const Y = dotY(j2), jT = j2 + sg * r2;
    const pool = [
      t => mk(t, { q: 'pred', a: j0 * xs, T: line(j0), F: [[dotY(j0), 'read_point_not_line']], says: v => c.pred(j0 * xs, v),
        why: `Above ${j0 * xs} the line is at ${line(j0)}; the dot there is one actual result.`, fix: `A prediction is read off the line: ${line(j0)}. The dot at ${dotY(j0)} is one actual result.`, ask: `Prediction at ${j0 * xs}?` }),
      t => mk(t, { q: 'resid', a: j1 * xs, T: r1 > 0 ? 'above' : 'below', F: [[r1 > 0 ? 'below' : 'above', 'residual_sign']], says: v => c.act(j1 * xs, v),
        why: `The dot is at ${dotY(j1)}, the line at ${line(j1)}.`, fix: `The dot (actual) is at ${dotY(j1)}; the line (predicted) is at ${line(j1)}.` }),
      t => mk(t, { q: 'inv', a: Y, T: jT * xs, F: [[j2 * xs, 'read_point_not_line']], says: v => c.inv(Y, v),
        why: `The line is at height ${Y} above ${jT * xs}.`, fix: `Follow height ${Y} to the line, not to the dot: the line is there at ${jT * xs}.`, ask: `Where does the line reach ${Y}?` }),
      t => mk(t, { q: 'per', T: u / xs, F: [xs !== 1 ? [u, 'step_not_per_unit'] : [b, 'swap_fee_rate']], says: c.per,
        why: `The line ${c.up ? 'climbs' : 'drops'} ${u} for every ${xs} across.`, fix: `The line ${c.up ? 'climbs' : 'drops'} ${u} for every ${xs} across: ${u / xs} per 1.`, ask: 'Change in the prediction per extra 1?' })];
    return item('fit_predict', { m, b }, ex, deal(pool));
  }

  /* ---- two-way tables ---- */
  const TW = [
    { rows: ['Year 10', 'Year 11'], cols: ['Bus', 'Walk'], colTitle: 'Gets to school by', all: 'Of all students', things: 'students', sub: ['Year 10 students', 'Year 11 students'],
      rowOf: ['Of the Year 10 students', 'Of the Year 11 students'], colIs: ['take the bus', 'walk'], colOf: ['Of the students who take the bus', 'Of the students who walk'], rowIs: ['are in Year 10', 'are in Year 11'] },
    { rows: ['Morning', 'Evening'], cols: ['Tea', 'Coffee'], colTitle: 'Drink ordered', all: 'Of all orders', things: 'orders', sub: ['morning orders', 'evening orders'],
      rowOf: ['Of the morning orders', 'Of the evening orders'], colIs: ['were for tea', 'were for coffee'], colOf: ['Of the tea orders', 'Of the coffee orders'], rowIs: ['came in the morning', 'came in the evening'] },
    { rows: ['Dogs', 'Cats'], cols: ['Adopted', 'Waiting'], colTitle: 'Shelter animals', all: 'Of all animals', things: 'animals', sub: ['dogs', 'cats'],
      rowOf: ['Of the dogs', 'Of the cats'], colIs: ['were adopted', 'are still waiting'], colOf: ['Of the adopted animals', 'Of the animals still waiting'], rowIs: ['are dogs', 'are cats'] }
  ];
  function twData() {
    return until(() => { const cells = [[ri(6, 34), ri(6, 34)], [ri(6, 34), ri(6, 34)]]; const R = cells.map(r => r[0] + r[1]), Cs = [cells[0][0] + cells[1][0], cells[0][1] + cells[1][1]]; return { cells, R, Cs, G: R[0] + R[1] }; },
      v => new Set([].concat(v.cells[0], v.cells[1], v.R, v.Cs, [v.G])).size === 9, { cells: [[18, 22], [27, 14]], R: [40, 41], Cs: [45, 36], G: 81 });
  }
  function gTwowayCond() {
    const c = pick(TW), d = twData(), cells = d.cells, R = d.R, Cs = d.Cs, G = d.G;
    const ex = { type: 'twoway', rowLabels: c.rows, colLabels: c.cols, cells, colTitle: c.colTitle, totals: true };
    const ij = () => [ri(0, 1), ri(0, 1)];
    const parts = (i, j) => [{ id: 'a', html: `${R[i]} (${c.rows[i]})` }, { id: 'b', html: `${Cs[j]} (${c.cols[j]})` }, { id: 'c', html: `${G} (everyone)` }];
    const fr = v => v[0] + '/' + v[1];
    const A = ij(), Bq = ij(), Cq = ij(), Dq = ij();
    const pool = [
      t => { const i = A[0], j = A[1], x = cells[i][j]; return mk(t, { q: 'rowcond', ratio: true, a: A, T: [x, R[i]], F: [[[x, G], 'wrong_denominator'], [[x, Cs[j]], 'wrong_given']], says: v => `${c.rowOf[i]}, ${fr(v)} ${c.colIs[j]}.`,
        why: `"${c.rowOf[i]}" means only that row counts: ${R[i]} in all.`, fix: `"${c.rowOf[i]}" picks one row: the denominator is its total, ${R[i]}.`, locate: () => ({ prompt: 'Tap the right denominator', parts: parts(i, j), good: 'a' }) }); },
      t => { const i = Bq[0], j = Bq[1], x = cells[i][j]; return mk(t, { q: 'colcond', ratio: true, a: Bq, T: [x, Cs[j]], F: [[[x, G], 'wrong_denominator'], [[x, R[i]], 'wrong_given']], says: v => `${c.colOf[j]}, ${fr(v)} ${c.rowIs[i]}.`,
        why: `"${c.colOf[j]}" means only that column counts: ${Cs[j]} in all.`, fix: `"${c.colOf[j]}" picks one column: the denominator is its total, ${Cs[j]}.`, locate: () => ({ prompt: 'Tap the right denominator', parts: parts(i, j), good: 'b' }) }); },
      t => { const i = Cq[0], j = Cq[1], x = cells[i][j]; return mk(t, { q: 'joint', ratio: true, a: Cq, T: [x, G], F: [[[x, R[i]], 'conditioned_unasked'], [[x, Cs[j]], 'conditioned_unasked']], says: v => `${c.all}, ${fr(v)} are ${c.sub[i]} that ${c.colIs[j]}.`.replace('students that', 'students who'),
        why: `"${c.all}" means the denominator is the grand total, ${G}.`, fix: `"${c.all}" means everyone counts: the denominator is ${G}.`, locate: () => ({ prompt: 'Tap the right denominator', parts: parts(i, j), good: 'c' }) }); },
      t => { const i = Dq[0], j = Dq[1], x = cells[i][j]; return mk(t, { q: 'marginal', ratio: true, a: j, T: [Cs[j], G], F: [[[x, G], 'cell_for_total'], [[x, R[i]], 'conditioned_unasked']], says: v => `${c.all}, ${fr(v)} ${c.colIs[j]}.`,
        why: `The whole ${c.cols[j]} column, ${Cs[j]}, out of everyone, ${G}.`, fix: `Use the whole ${c.cols[j]} column: ${Cs[j]} out of ${G}.`, repair: w => ({ prompt: 'Type the correct fraction', v: Cs[j] / G, fv: w[0] / w[1], show: Cs[j] + '/' + G }) }); }];
    return item('twoway_cond', {}, ex, deal(pool));
  }
  function gTwowayFill() {
    const c = pick(TW), d = twData(), i = ri(0, 1), j = ri(0, 1), x = d.cells[i][j], r = d.cells[i][1 - j], q = d.cells[1 - i][j], R = d.R, Cs = d.Cs, G = d.G, hide = coin();
    const cells = d.cells.map((row, a) => row.map((v, b2) => (a === i && b2 === j ? null : v)));
    const ex = { type: 'twoway', rowLabels: c.rows, colLabels: c.cols, cells, colTitle: c.colTitle, totals: { rows: R, cols: Cs, grand: hide ? null : G } };
    const mix = [Cs[j] - r, R[i] - q].filter(v => v > 0 && v !== x);
    const pool = [
      t => mk(t, { q: 'missing', T: x, F: mix.map(v => [v, 'mixed_row_and_column']).concat([[R[i] + r, 'added_not_subtracted']]), says: v => `The missing number is ${v}.`,
        why: `The ${c.rows[i]} row must add to ${R[i]}: ${R[i]} − ${r} = ${x}.`, fix: `Stay in one row: ${R[i]} − ${r} = ${x}. (The column agrees: ${Cs[j]} − ${q}.)`, ask: 'Type the missing number' }),
      t => mk(t, { q: 'fillcond', ratio: true, a: [i, j], T: [x, R[i]], F: mix.map(v => [[v, R[i]], 'mixed_row_and_column']).concat([[[x, G], 'wrong_denominator']]), says: v => `${c.rowOf[i]}, ${v[0]}/${v[1]} ${c.colIs[j]}.`,
        why: `The missing number is ${R[i]} − ${r} = ${x}, out of the row total ${R[i]}.`, fix: `The missing number is ${R[i]} − ${r} = ${x}; "${c.rowOf[i]}" makes the denominator ${R[i]}.`, repair: w => ({ prompt: 'Type the correct fraction', v: x / R[i], fv: w[0] / w[1], show: x + '/' + R[i] }) }),
      t => mk(t, { q: 'moreless', a: [i, j], T: x > r ? 'More' : 'Fewer', F: [[x > r ? 'Fewer' : 'More', 'mixed_row_and_column']], says: v => `${v} ${c.sub[i]} ${c.colIs[j]} than ${c.colIs[1 - j]}.`,
        why: `The missing number is ${x}; the other one in that row is ${r}.`, fix: `The missing number is ${R[i]} − ${r} = ${x}; compare it with ${r}.` })];
    if (hide) pool.push(t => mk(t, { q: 'grand', T: G, F: [[R[0] + R[1] + Cs[0] + Cs[1], 'double_count'], [R[i] + Cs[j], 'mixed_row_and_column']], says: v => `The table counts ${v} ${c.things} in total.`,
      why: `The two row totals: ${R[0]} + ${R[1]} = ${G}.`, fix: `Add the row totals (or the column totals), not both: ${R[0]} + ${R[1]} = ${G}.`, ask: 'Type the grand total' }));
    return item('twoway_fill', {}, ex, deal(pool));
  }

  /* ---- psd.dot_median: each dot is one value ---- */
  const DOTS = [
    { label: 'Goals scored in each match', count: v => `The plot shows ${v} matches.`, more: (k, v) => `In ${v} of the matches, more than ${k} ${k === 1 ? 'goal was' : 'goals were'} scored.` },
    { label: 'Books read by each student', count: v => `The plot shows ${v} students.`, more: (k, v) => `${v} of the students read more than ${k} ${k === 1 ? 'book' : 'books'}.` },
    { label: 'Quiz score of each student', count: v => `The plot shows ${v} students.`, more: (k, v) => `${v} of the students scored more than ${k}.` },
    { label: 'Pets in each household', count: v => `The plot shows ${v} households.`, more: (k, v) => `${v} of the households have more than ${k} ${k === 1 ? 'pet' : 'pets'}.` }
  ];
  function dotStats(vals) {
    const s = vals.slice().sort((a, b) => a - b), cnt = {}; s.forEach(v => { cnt[v] = (cnt[v] || 0) + 1; });
    const cols = Object.keys(cnt).map(Number), tall = Math.max.apply(null, cols.map(v => cnt[v])), modes = cols.filter(v => cnt[v] === tall);
    return { s, n: s.length, med: U.median(s), cols, tall, modes, min: s[0], max: s[s.length - 1] };
  }
  function gDotMedian() {
    const c = pick(DOTS);
    const D = until(() => { const lo = ri(0, 3), vals = []; for (let v = lo; v <= lo + 7; v++) for (let k = pick([0, 0, 1, 1, 2, 2, 3, 4]); k > 0; k--) vals.push(v); const st = dotStats(vals.length ? vals : [0]); st.lo = lo; return st; },
      v => v.n >= 9 && v.n <= 13 && v.cols.length >= 5 && v.modes.length === 1 && v.med !== (v.min + v.max) / 2 && v.modes[0] !== v.med && v.cols.length !== v.n && v.max !== v.n && v.tall !== v.modes[0],
      Object.assign(dotStats([1, 2, 2, 3, 3, 3, 3, 4, 6, 8, 8]), { lo: 1 }));
    const k = pick(D.cols.filter(v => v > D.min && v < D.max)), gt = D.s.filter(v => v > k).length, ge = D.s.filter(v => v >= k).length;
    const ex = { type: 'dot', values: shuffle(D.s), label: c.label };
    const pool = [
      t => mk(t, { q: 'median', T: D.med, F: [[(D.min + D.max) / 2, 'middle_of_axis'], [D.modes[0], 'mode_for_median']], says: v => `The median is ${num(v)}.`,
        why: `${D.n} dots: the middle one${D.n % 2 ? ' is number ' + (D.n + 1) / 2 : 's are numbers ' + D.n / 2 + ' and ' + (D.n / 2 + 1)}, counting from the left.`, fix: `Count dots, not columns: of ${D.n} dots the middle sits at ${num(D.med)}.`, ask: 'Type the median' }),
      t => mk(t, { q: 'count', T: D.n, F: [[D.cols.length, 'counted_columns'], [D.max, 'value_as_count']], says: c.count,
        why: `Each dot is one of them: ${D.n} dots.`, fix: `Count every dot: ${D.n}. (${D.cols.length} is the number of columns.)`, ask: 'How many dots?' }),
      t => mk(t, { q: 'range', T: D.max - D.min, F: [[D.max, 'max_as_range'], [D.cols.length, 'counted_columns']], says: v => `The range of the data is ${v}.`,
        why: `Largest minus smallest: ${D.max} − ${D.min}.`, fix: `Range = largest − smallest = ${D.max} − ${D.min} = ${D.max - D.min}.`, ask: 'Type the range' }),
      t => mk(t, { q: 'more', a: k, T: gt, F: [[ge, 'more_than_includes'], [D.cols.filter(v => v > k).length, 'counted_columns']], says: v => c.more(k, v),
        why: `Count the dots to the right of ${k}: ${gt}.`, fix: `"More than ${k}" leaves out the dots at ${k}; count the dots to the right: ${gt}.`, ask: `How many are more than ${k}?` }),
      t => mk(t, { q: 'mode', T: D.modes[0], F: [[D.tall, 'height_as_value'], [D.max, 'max_as_mode']], says: v => `The most common value is ${v}.`,
        why: `The tallest stack is at ${D.modes[0]}.`, fix: `The tallest stack sits at ${D.modes[0]}; its height, ${D.tall}, is how often it happens.`, ask: 'Type the most common value' })];
    return item('dot_median', {}, ex, deal(pool));
  }

  /* ---- psd.outlier_effect: replace a value (check-in Q13b) / remove one ---- */
  const DATA_CTX = ['Quiz scores', 'Minutes late', 'Goals per match', 'Books read'];
  function gOutlierReplace() {
    const sc = pick(['top', 'top', 'cross']);
    const d = until(() => [ri(2, 12), ri(2, 12), ri(2, 12), ri(2, 12), ri(2, 12)].sort((a, b) => a - b), v => (v[0] + v[1] + v[2] + v[3] + v[4]) % 5 === 0 && v[4] > v[3] && v[3] > v[2] && v[0] < v[1], [3, 7, 7, 8, 10]);
    const d5 = d[3] > d[2] && d[0] < d[1] ? d : [2, 6, 7, 9, 11];
    const old = sc === 'top' ? d5[4] : d5[0], neu = sc === 'top' ? old + 5 * ri(4, 8) : old + 5 * Math.ceil((d5[3] - old + 1) / 5);
    const sum = d5.reduce((s, v) => s + v, 0), oldMean = sum / 5, newMean = (sum - old + neu) / 5, oldMed = d5[2], newMed = sc === 'top' ? d5[2] : d5[3];
    const ex = { type: 'text', html: `${pick(DATA_CTX)}: ${B(d5.join(', '))}.<br>Then the ${B(old)} is replaced by ${B(neu)}.` };
    const medNote = sc === 'top' ? `The middle value is still ${oldMed}: only the largest value changed.` : `In order the data is now ${d5.slice(1).concat([neu]).sort((a, b) => a - b).join(', ')}: the middle is ${newMed}.`;
    const medClaim = coin()
      ? t => mk(t, { q: 'median', T: newMed, F: sc === 'top' ? [[newMean, 'mean_for_median'], [oldMed + (newMean - oldMean), 'median_follows_mean']] : [[oldMed, 'median_never_moves'], [newMean, 'mean_for_median']], says: v => `After the change, the median is ${num(v)}.`, why: medNote, fix: medNote, ask: 'Median after the change?' })
      : t => mk(t, { q: 'medmove', T: sc === 'top' ? 'stays the same' : 'raises', F: [[sc === 'top' ? 'raises' : 'stays the same', sc === 'top' ? 'median_follows_outlier' : 'median_never_moves']], says: v => (v === 'raises' ? 'The change raises the median.' : 'The median stays the same.'), why: medNote, fix: medNote });
    const pool = [medClaim,
      t => mk(t, { q: 'mean', T: newMean, F: [[oldMean, 'mean_unmoved'], [oldMean + (neu - old), 'shift_not_shared']], says: v => `After the change, the mean is ${num(v)}.`,
        why: `The total goes from ${sum} to ${sum - old + neu}; divided by 5 that is ${num(newMean)}.`, fix: `New total ${sum - old + neu}, divided by 5: the mean is ${num(newMean)}.`, ask: 'Mean after the change?' }),
      t => mk(t, { q: 'meanshift', T: (neu - old) / 5, F: [[neu - old, 'shift_not_shared']], says: v => `The change raises the mean by ${num(v)}.`,
        why: `The total rises by ${neu - old}, shared among 5 values.`, fix: `The extra ${neu - old} is shared among 5 values: the mean rises by ${num((neu - old) / 5)}.`, ask: 'How much does the mean rise?' })];
    return item('outlier_replace', { data: d5, old, neu }, ex, deal(pool));
  }
  function gOutlierRemove() {
    const base = pick([30, 60]), lo = base === 30 ? 2 : 8, hi = base === 30 ? 11 : 16;
    const d = until(() => [ri(lo, hi), ri(lo, hi), ri(lo, hi), ri(lo, hi), ri(lo, hi)].sort((a, b) => a - b), v => v[0] + v[1] + v[2] + v[3] + v[4] === base && v[3] > v[2], base === 30 ? [3, 5, 6, 7, 9] : [9, 11, 12, 13, 15]);
    const out = pick(base === 30 ? [24, 30, 36, 42] : [36, 42, 48, 54]), all = d.concat([out]);
    const oldMean = (base + out) / 6, newMean = base / 5, oldMed = (d[2] + d[3]) / 2, newMed = d[2];
    const ex = { type: 'text', html: `${pick(DATA_CTX)}: ${B(all.join(', '))}.<br>The ${B(out)} was a typing error and is removed.` };
    const pool = [
      t => mk(t, { q: 'mean', T: newMean, F: [[base / 6, 'old_count'], [oldMean, 'mean_unmoved']], says: v => `Without the ${out}, the mean is ${num(v)}.`,
        why: `Five values are left and they add to ${base}.`, fix: `Five values are left: ${base} ÷ 5 = ${num(newMean)}. The count changed too.`, ask: `Mean without the ${out}?` }),
      t => mk(t, { q: 'median', T: newMed, F: [[oldMed, 'median_unmoved'], [newMean, 'mean_for_median']], says: v => `Without the ${out}, the median is ${num(v)}.`,
        why: `Of the five values left, the middle one is ${newMed}.`, fix: `Five values are left: ${d.join(', ')}. The middle one is ${newMed}.`, ask: `Median without the ${out}?` }),
      t => mk(t, { q: 'meandrop', T: oldMean - newMean, F: [[out / 6, 'removed_share_only']], says: v => `Removing the ${out} lowers the mean by ${num(v)}.`,
        why: `The mean goes from ${num(oldMean)} to ${num(newMean)}.`, fix: `Before: ${base + out} ÷ 6 = ${num(oldMean)}. After: ${base} ÷ 5 = ${num(newMean)}. A drop of ${num(oldMean - newMean)}.`, ask: 'How much does the mean drop?' }),
      t => mk(t, { q: 'meddrop', T: oldMed - newMed, F: [[oldMean - newMean, 'median_follows_mean']], says: v => `Removing the ${out} lowers the median by ${num(v)}.`,
        why: `The median goes from ${num(oldMed)} to ${num(newMed)}.`, fix: `Before, the median was halfway between ${d[2]} and ${d[3]}: ${num(oldMed)}. After, it is ${newMed}.`, ask: 'How much does the median drop?' })];
    return item('outlier_remove', { data: all, out }, ex, deal(pool));
  }

  /* ---- psd.pct_multiplier ---- */
  const GOODS = [['jacket', 'jackets'], ['cap', 'caps'], ['bag', 'bags'], ['belt', 'belts'], ['scarf', 'scarves'], ['watch', 'watches'], ['hoodie', 'hoodies'], ['backpack', 'backpacks']];
  function gPctMult() {
    const g = shuffle(GOODS).slice(0, 3), p1 = pick([10, 15, 20, 25, 30, 35, 40, 60]), p2 = pick([5, 8, 12, 15, 20, 25, 50]), m3 = pick([0.92, 0.85, 0.6, 0.75, 1.06, 1.4, 1.25, 1.08]);
    const P0 = pick([40, 60, 80, 120, 200]), pct3 = round(Math.abs(m3 - 1) * 100, 4), down = m3 < 1;
    const ex = { type: 'table', head: ['Item', 'Price change'], rows: [[cap(g[0][1]), p1 + '% off'], [cap(g[1][1]), 'up ' + p2 + '%'], [cap(g[2][1]), 'new = ' + num(m3) + ' × old']] };
    const m1 = round(1 - p1 / 100, 4), m2 = round(1 + p2 / 100, 4);
    const cost = coin()
      ? t => mk(t, { q: 'costOff', a: P0, T: round(P0 * m1, 2), F: [[P0 - p1, 'pct_as_number'], [round(P0 * p1 / 100, 2), 'pct_of_not_off']], says: v => `A R$${P0} ${g[0][0]} now costs ${money(v)}.`,
        why: `${P0} × ${num(m1)} = ${num(round(P0 * m1, 2))}.`, fix: `${p1}% of ${P0} is ${num(round(P0 * p1 / 100, 2))}; take it off: ${money(round(P0 * m1, 2))}.`, ask: 'New price (R$)?' })
      : t => mk(t, { q: 'costUp', a: P0, T: round(P0 * m2, 2), F: [[P0 + p2, 'pct_as_number'], [round(P0 * p2 / 100, 2), 'pct_of_not_off']], says: v => `A R$${P0} ${g[1][0]} now costs ${money(v)}.`,
        why: `${P0} × ${num(m2)} = ${num(round(P0 * m2, 2))}.`, fix: `${p2}% of ${P0} is ${num(round(P0 * p2 / 100, 2))}; add it on: ${money(round(P0 * m2, 2))}.`, ask: 'New price (R$)?' });
    const pool = [cost,
      t => mk(t, { q: 'multOff', T: m1, F: [[p1 / 100, 'pct_of_not_off'], [round(1 + p1 / 100, 4), 'sign_flip']], says: v => `New ${g[0][0]} price = ${num(v)} × old price.`,
        why: `${p1}% off leaves ${100 - p1}% of the price.`, fix: `${p1}% off leaves ${100 - p1}%: multiply by ${num(m1)}. (${num(p1 / 100)} × old is the discount itself.)`, ask: `Multiplier for ${p1}% off?` }),
      t => mk(t, { q: 'multUp', T: m2, F: [[p2 / 100, 'pct_of_not_off'], [round(1 - p2 / 100, 4), 'sign_flip'], p2 < 10 ? [round(1 + p2 / 10, 4), 'decimal_place'] : null], says: v => `New ${g[1][0]} price = ${num(v)} × old price.`,
        why: `Up ${p2}% makes it ${100 + p2}% of the old price.`, fix: `Up ${p2}% means ${100 + p2}% of the old price: multiply by ${num(m2)}.`, ask: `Multiplier for ${an(p2)}% rise?` }),
      t => mk(t, { q: 'pctOf', T: pct3, F: [[round(m3 * 100, 4), 'multiplier_as_pct'], [pct3 < 10 ? pct3 * 10 : pct3 / 10, 'decimal_place']], says: v => `${cap(g[2][0])} prices went ${down ? 'down' : 'up'} by ${num(v)}%.`,
        why: `× ${num(m3)} is ${num(round(m3 * 100, 4))}% of the old price: ${num(pct3)}% ${down ? 'less' : 'more'}.`, fix: `× ${num(m3)} keeps ${num(round(m3 * 100, 4))}% of the price: a change of ${num(pct3)}%.`, ask: 'Percent change?' })];
    return item('pct_mult', {}, ex, deal(pool));
  }

  /* ---- psd.pct_successive: +20% then −20% ---- */
  const PRICED = [['The price of a bike', 'price'], ['A share price', 'price'], ['The rent on a flat', 'rent'], ['A gym membership fee', 'fee']];
  function gPctSuccessive() {
    const th = pick(PRICED);
    const pr = pick([[20, -20], [10, -10], [30, -30], [40, -40], [50, -50], [-20, 20], [-10, 10], [-50, 50],        // looks like "back to the start", really lower
      [25, -20], [-20, 25], [100, -50], [-50, 100],                                                                  // an exact undo
      [50, -20], [-20, 50], [40, -10], [60, -25], [-10, 30], [50, -20], [-20, 50],                                   // ends higher
      [30, -25], [60, -40], [50, -40], [-40, 50], [-25, 30],                                                         // adding says higher, really lower
      [10, 20], [20, 50], [20, 20], [-10, -10], [-20, -50], [-20, -20]]);                                            // same direction twice
    const m1 = 1 + pr[0] / 100, m2 = 1 + pr[1] / 100, M = round(m1 * m2, 4), ov = round((M - 1) * 100, 4), naive = pr[0] + pr[1], S0 = pick([100, 200]);
    const verb = v => (v > 0 ? 'rises ' : 'falls ') + Math.abs(v) + '%', pc = v => (v === 0 ? '0%' : (v > 0 ? '+' : '−') + num(Math.abs(v)) + '%');
    const ex = { type: 'text', html: `${th[0]} ${B(verb(pr[0]))}, then ${B(verb(pr[1]))}.` };
    const relOf = v => (near0(v - 1) ? 'equal to' : v < 1 ? 'lower than' : 'higher than'), T = relOf(M), N = relOf(1 + naive / 100);
    const mul = `${num(m1)} × ${num(m2)} = ${num(M)}`, why = `${mul}: the second change acts on the new ${th[1]}.`, fix = `Percent changes multiply, they do not add: ${mul}, so overall ${pc(ov)}.`;
    const pool = [
      t => mk(t, { q: 'final', a: S0, T: round(S0 * M, 2), F: [[round(S0 * (1 + naive / 100), 2), 'add_percents']], says: v => `Starting at R$${S0}, it ends at ${money(v)}.`,
        why: `${S0} × ${num(m1)} × ${num(m2)} = ${num(round(S0 * M, 2))}.`, fix: `Multiply, do not add the percents: ${S0} × ${num(m1)} × ${num(m2)} = ${money(round(S0 * M, 2))}.`, ask: `Final ${th[1]} (R$)?` }),
      t => mk(t, { q: 'overall', T: ov, F: [[naive, 'add_percents']], says: v => `Overall, the ${th[1]} changes by ${pc(v)}.`, why, fix, ask: 'Overall percent change?' }),
      t => mk(t, { q: 'mult', T: M, F: [[round(1 + naive / 100, 4), 'add_percents'], [round(m1 + m2, 4), 'added_multipliers']], says: v => `The overall multiplier is ${num(v)}.`, why, fix, ask: 'Overall multiplier?' })];
    if (pr[0] * pr[1] < 0) {
      const last = pr[1] < 0 ? 'lower than' : 'higher than';                                   // "the last change decides"
      pool.push(t => mk(t, { q: 'rel', T, F: [N !== T ? [N, 'add_percents'] : ['equal to', 'changes_cancel'], N !== T ? [N, 'add_percents'] : null, [last, 'last_change_wins'], T === 'equal to' ? ['lower than', 'assumed_never_back'] : null],
        says: v => `The final ${th[1]} is ${v} the starting ${th[1]}.`, why, fix }));
    }
    return item('pct_successive', { pr }, ex, deal(pool));
  }
  const near0 = v => Math.abs(v) < 1e-9;

  /* ---- psd.pct_reverse (work): dividing by the multiplier versus "adding the percent back" ---- */
  function gPctReverseWork() {
    const honest = tr(), healed = !honest && coin(), variant = honest ? 'H' : healed ? pick(['HD', 'HM']) : pick(['AB', 'AB', 'DIR']);
    const clean = v => near0(v - round(v, 2));
    const ORIG = { 10: [100, 200, 300, 400, 500], 30: [100, 200, 300], 20: [25, 50, 75, 125, 150, 175, 225, 250], 40: [25, 50, 75, 125, 150], 50: [44, 64, 72, 96, 120, 136], 25: [48, 64, 80, 96, 112, 160] };
    const p0 = until(() => { const up = coin(), p = pick([10, 20, 25, 30, 40, 50]), orig = pick(ORIG[p]), M = round(up ? 1 + p / 100 : 1 - p / 100, 2); return { up, p, orig, M, Fv: round(orig * M, 2), W: round(2 - M, 2) }; },
      v => clean(v.Fv * v.W) && (variant !== 'DIR' || Number.isInteger(round(v.Fv / v.W, 6))), { up: true, p: 20, orig: 150, M: 1.2, Fv: 180, W: 0.8 });
    const up = p0.up, p = p0.p, orig = p0.orig, M = p0.M, Fv = p0.Fv, W = p0.W, ab = round(Fv * W, 2), th = pick(['ticket', 'jacket', 'phone', 'bike']), word = up ? 'rise' : 'discount';
    const l0 = `${num(M)}x = ${num(Fv)}`, l1 = `x = ${num(Fv)} ÷ ${num(M)}`, l2 = `x = ${num(orig)}`;
    const fixAB = `Line 2: undo "× ${num(M)}" by dividing by ${num(M)}; the ${p}% was a share of the original, not of ${num(Fv)}.`, fixD = `Line 1: a ${p}% ${word} multiplies the original by ${num(M)}, not by ${num(W)}.`;
    let lines = [l0, l1, l2], bad = -1, w = orig, err = 'pct_add_back', fix = '';
    if (variant === 'HD') { lines = [`${num(W)}x = ${num(Fv)}`, l1, l2]; bad = 0; err = 'sign_flip'; fix = fixD; }
    if (variant === 'HM') { lines = [l0, `x = ${num(Fv)} × ${num(W)}`, l2]; bad = 1; fix = fixAB; }
    if (variant === 'AB') { lines = [l0, `x = ${num(Fv)} × ${num(W)}`, `x = ${num(ab)}`]; bad = 1; w = ab; fix = fixAB; }
    if (variant === 'DIR') { w = round(Fv / W, 2); err = 'sign_flip'; lines = [`${num(W)}x = ${num(Fv)}`, `x = ${num(Fv)} ÷ ${num(W)}`, `x = ${num(w)}`]; bad = 0; fix = fixD; }
    const ex = { type: 'work', title: `After a ${p}% ${word}, a ${th} costs ${money(Fv)}. Find the original price x.`, lines };
    const claims = [everyLine(honest, bad, err, fix, `Original × ${num(M)} = ${num(Fv)}, so divide by ${num(M)}.`)].concat(shuffle([
      t => mk(t, { q: 'orig', T: orig, F: withWorking([[ab, 'pct_add_back']], w === orig, w, err), says: v => `The original price was ${money(v)}.`,
        why: `Check: ${num(orig)} × ${num(M)} = ${num(Fv)}.`, fix: `Divide by the multiplier, do not add the percent back: ${num(Fv)} ÷ ${num(M)} = ${num(orig)}.`, ask: 'Original price (R$)?' }),
      t => mk(t, { q: 'change', T: round(Math.abs(Fv - orig), 2), F: [[round(Fv * p / 100, 2), 'pct_of_wrong_base']], says: v => `The ${word} was ${money(v)}.`,
        why: `${p}% of the original ${num(orig)} is ${num(round(orig * p / 100, 2))}.`, fix: `The ${p}% is a share of the original, ${num(orig)}, not of ${num(Fv)}: ${money(round(orig * p / 100, 2))}.`, ask: `Size of the ${word} (R$)?` })
    ]).map(f => f(tr())));
    return item('pct_reverse_work', { up, p, Fv }, ex, claims);
  }

  /* ---- psd.rate_units (work): one leg is in the wrong unit ---- */
  const UNIT = [
    { r: [40, 60, 80, 120], big: 'minutes', small: 'seconds', smalls: [30, 90, 150, 45], legs: ['first run', 'second run'], story: (r, a, b) => `A machine fills ${r} bottles per minute. It runs for ${a}, then for ${b} more. How many bottles does it fill?`, total: v => `In total the machine fills ${v} bottles.` },
    { r: [20, 40, 60, 80], big: 'hours', small: 'minutes', smalls: [30, 45, 15, 90], legs: ['first leg', 'second leg'], story: (r, a, b) => `A van travels at ${r} km per hour. It drives for ${a}, then for ${b} more. How far does it go?`, total: v => `In total the van travels ${v} km.` },
    { r: [20, 40, 60], big: 'hours', small: 'minutes', smalls: [30, 45, 15, 90], legs: ['Monday', 'Tuesday'], story: (r, a, b) => `A tutor charges R$${r} per hour. She teaches for ${a} on Monday and ${b} on Tuesday. How much does she earn?`, total: v => `In total the tutor earns ${money(v)}.` },
    { r: [20, 40, 60], big: 'minutes', small: 'seconds', smalls: [30, 90, 150, 45], legs: ['first fill', 'second fill'], story: (r, a, b) => `A hose delivers ${r} litres per minute. It runs for ${a}, then for ${b} more. How many litres is that?`, total: v => `In total the hose delivers ${v} litres.` }
  ];
  function gUnitsWork() {
    const honest = tr(), healed = !honest && coin(), c = pick(UNIT), r = pick(c.r), tB = ri(2, 5), tS = pick(c.smalls), smallFirst = coin(), fB = tS / 60;
    const variant = honest ? 'H' : pick(['NC', 'NC', 'DT']), used = variant === 'NC' ? tS : variant === 'DT' ? tS / 100 : fB;
    const durB = tB + ' ' + c.big, durS = tS + ' ' + c.small;
    const legB = r * tB, legS = round(r * used, 4), right = round(r * tB + r * fB, 4), sumS = healed ? round(r * fB, 4) : legS, total = round(legB + sumS, 4);
    const lineB = lab => `${lab}: ${r} × ${tB} = ${num(legB)}`, lineS = lab => `${lab}: ${r} × ${num(used)} = ${num(legS)}`;
    const lines = (smallFirst ? [lineS(c.legs[0]), lineB(c.legs[1])] : [lineB(c.legs[0]), lineS(c.legs[1])]).concat([`total: ${num(smallFirst ? sumS : legB)} + ${num(smallFirst ? legB : sumS)} = ${num(total)}`]);
    const bad = honest ? -1 : (smallFirst ? 0 : 1), err = variant === 'DT' ? 'decimal_time' : 'units_not_converted';
    const fix = `Line ${bad + 1}: the rate is per ${c.big.slice(0, -1)}, and ${durS} is ${num(fB)} ${c.big}, not ${num(used)}.`;
    const ex = { type: 'work', title: smallFirst ? c.story(r, durS, durB) : c.story(r, durB, durS), lines };
    const claims = [everyLine(honest, bad, err, fix, `${durS} was turned into ${num(fB)} ${c.big} before multiplying.`)].concat(shuffle([
      t => mk(t, { q: 'total', T: right, F: withWorking([[r * tB + r * tS, 'units_not_converted'], [round(r * tB + r * tS / 100, 4), 'decimal_time']], total === right, total, err), says: c.total,
        why: `${num(legB)} + ${r} × ${num(fB)} = ${num(right)}.`, fix: `Convert first: ${durS} = ${num(fB)} ${c.big}, so ${num(legB)} + ${r} × ${num(fB)} = ${num(right)}.`, ask: 'Type the correct total' }),
      t => mk(t, { q: 'conv', a: tS, T: fB, F: [[tS / 100, 'decimal_time'], [Math.floor(tS / 60) + (tS % 60) / 100, 'decimal_time']], says: v => `${cap(durS)} is the same as ${num(v)} ${c.big}.`,
        why: `${tS} ÷ 60 = ${num(fB)}.`, fix: `60 ${c.small} make 1 ${c.big.slice(0, -1)}, not 100: ${tS} ÷ 60 = ${num(fB)}.`, ask: `${cap(durS)} = how many ${c.big}?` })
    ]).map(f => f(tr())));
    return item('units_work', { r, tB, tS, smallFirst }, ex, claims);
  }

  /* ---- psd.ballpark: round hard, compute easy, compare ----
     Every row is a calculation whose rounded version is within 5% of the exact value. Claims need the estimate:
     "is about E" (true E within 5%), "is between L and H" (the bracket sits around the estimate; the false ones come
     from a misplaced decimal point, dividing by a decimal as if it shrank, …), and "row X is greater than row Y". */
  const niceUp = v => [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(s => s >= v) || 10000;
  const CALC = {
    pct: () => until(() => { const p = pick([[19, 20], [21, 20], [29, 30], [31, 30], [48, 50], [52, 50], [9, 10], [11, 10], [24, 25], [26, 25], [74, 75], [49, 50], [51, 50]]), N = pick([[412, 400], [298, 300], [795, 800], [603, 600], [1190, 1200], [81, 80], [158, 160], [2040, 2000], [396, 400], [1210, 1200]]);
      const est = p[1] * N[1] / 100, alt = Math.round(N[1] / p[1]);
      return { txt: `${p[0]}% of ${big(N[0])}`, act: p[0] * N[0] / 100, est, easy: `${p[1]}% of ${big(N[1])}`, rp: `${p[1]}% of ${big(N[1])} = ?`, why: `${p[1]}% of ${big(N[1])} is ${big(est)}`,
        wrongs: [[est * 10, 'decimal_place'], est >= 10 ? [est / 10, 'decimal_place'] : null, Math.abs(alt - est) / est > 0.5 ? [alt, 'pct_as_divide'] : null].filter(Boolean) }; }, v => Number.isInteger(v.est) && Math.abs(v.est - v.act) / v.act < 0.05 && Math.abs(v.est - v.act) / v.act > 0.004, null),
    prod: () => until(() => { const a = pick([[198, 200], [203, 200], [49, 50], [51, 50], [99, 100], [302, 300], [19, 20], [41, 40], [61, 60], [79, 80]]), b = pick([[31, 30], [29, 30], [21, 20], [39, 40], [61, 60], [59, 60], [11, 10], [9, 10]]), est = a[1] * b[1];
      return { txt: `${a[0]} × ${b[0]}`, act: a[0] * b[0], est, rp: `${a[1]} × ${b[1]} = ?`, why: `about ${a[1]} × ${b[1]} = ${big(est)}`, wrongs: [[est * 10, 'decimal_place'], [est / 10, 'decimal_place']] }; },
      v => Math.abs(v.est - v.act) / v.act < 0.05 && Math.abs(v.est - v.act) / v.act > 0.004, null),
    div: () => until(() => { const N = pick([[412, 400], [298, 300], [81, 80], [148, 150], [61, 60], [795, 800], [1210, 1200], [205, 200]]), d = pick([[0.49, 0.5], [0.51, 0.5], [0.26, 0.25], [0.24, 0.25], [0.19, 0.2], [0.21, 0.2]]), est = round(N[1] / d[1], 4);
      return { txt: `${big(N[0])} ÷ ${d[0]}`, act: N[0] / d[0], est, rp: `${N[1]} ÷ ${d[1]} = ?`, why: `÷ ${d[1]} is × ${1 / d[1]}: ${big(N[1])} × ${1 / d[1]} = ${big(est)}`, wrongs: [[round(N[1] * d[1], 4), 'divide_by_fraction_shrinks'], [round(N[1] * d[1], 4), 'divide_by_fraction_shrinks'], [est * 10, 'decimal_place']] }; },
      v => Number.isInteger(v.est) && Math.abs(v.est - v.act) / v.act < 0.05 && Math.abs(v.est - v.act) / v.act > 0.004, null),
    sqrt: () => until(() => { const k = ri(6, 15), d = nz(-4, 4), n = k * k + d;
      return { txt: `√${n}`, act: Math.sqrt(n), est: k, rp: `Whole number nearest to √${n}?`, why: `${k}² = ${k * k}, close to ${n}`, wrongs: n % 2 ? [] : [[n / 2, 'root_as_half'], [n / 2, 'root_as_half']] }; },
      v => v.wrongs.length && Math.abs(v.est - v.act) / v.act < 0.05, null)
  };
  function ballClaim(r, kind) {
    if (kind === 'about') return t => mk(t, { q: 'about', a: r.txt, T: r.est, F: r.wrongs, says: x => `${r.txt} is about ${big(x)}.`,
      why: `Round: ${r.why}.`, fix: (T, w) => `Round: ${r.why}, not ${big(w)}.`, repair: () => ({ prompt: r.rp, v: r.est }) });
    const br = v => { const w = niceUp(v * 0.1); return [round(v - w, 4), round(v + w, 4)]; };
    return t => mk(t, { q: 'between', a: r.txt, T: br(r.est), F: r.wrongs.map(w => [br(w[0]), w[1]]), says: x => `${r.txt} is between ${big(x[0])} and ${big(x[1])}.`,
      why: `Round: ${r.why}.`, fix: (T, w) => `Round: ${r.why}, so it is between ${big(T[0])} and ${big(T[1])}.`, repair: () => ({ prompt: r.rp, v: r.est }) });
  }
  const ballpark = (g, kinds) => () => {
    const n = pick([2, 3, 3, 4]), rows = until(() => shuffle(kinds.concat(kinds)).slice(0, n).map(k => CALC[k]()), rs => rs.every(Boolean) && new Set(rs.map(r => r.txt)).size === rs.length && rs.every((r, i) => rs.every((q, j) => i === j || Math.abs(r.est - q.est) / Math.max(r.est, q.est) > 0.25)), null);
    const L = i => 'ABCD'[i];
    const makers = rows.map(r => ballClaim(r, pick(['about', 'between'])));
    /* compare two rows whose order a named mistake on one of them would flip */
    const pairs = [];
    rows.forEach((r, i) => rows.forEach((q, j) => { if (i < j) r.wrongs.forEach(w => { if ((w[0] > q.est) !== (r.est > q.est)) pairs.push([i, j, w]); }); }));
    if (pairs.length) {
      const pr = pick(pairs), r = rows[pr[0]], q = rows[pr[1]], T = r.est > q.est ? 'greater than' : 'less than', Fv = T === 'greater than' ? 'less than' : 'greater than';
      makers.push(t => mk(t, { q: 'compare', a: [r.txt, q.txt], T, F: [[Fv, pr[2][1]]], says: v => `Row ${L(pr[0])} is ${v} row ${L(pr[1])}.`,
        why: `About ${big(r.est)} against about ${big(q.est)}.`, fix: `Row ${L(pr[0])} is about ${big(r.est)} and row ${L(pr[1])} about ${big(q.est)}.`,
        locate: () => ({ prompt: 'Tap the larger one', parts: rows.map((x, i) => ({ id: L(i), html: L(i) + ': ' + x.txt })).concat(rows.length < 3 ? [{ id: 'E', html: 'About the same' }] : []), good: L(r.est > q.est ? pr[0] : pr[1]) }) }));
    }
    const claims = shuffle(makers).slice(0, 4);
    return item(g, {}, { type: 'table', caption: 'Estimate each row. No calculator.', rows: rows.map((r, i) => [L(i), r.txt]), rowHead: true }, claims.map(f => f(tr())));
  };

  /* ---- psd.pct_greater (stage 2): "200% greater than" is × 3 ---- */
  const GREATER = [
    { text: (P0, q) => `Town P has ${B(P0)} people.<br>Town Q's population is ${B(q + '% greater than')} town P's.<br>Town R's population is ${B(q + '% of')} town P's.`, has: (X, v) => `Town ${X} has ${big(v)} people.`, times: v => `Town Q's population is ${v} times town P's.`, more: v => `Town R's population is ${v}% greater than town P's.` },
    { text: (P0, q) => `Song P has ${B(P0)} plays.<br>Song Q has ${B(q + '% more')} plays than song P.<br>Song R has ${B(q + '% as many')} plays as song P.`, has: (X, v) => `Song ${X} has ${big(v)} plays.`, times: v => `Song Q has ${v} times as many plays as song P.`, more: v => `Song R has ${v}% more plays than song P.` }
  ];
  function gPctGreater() {
    const c = pick(GREATER), P0 = pick([40, 60, 80, 120, 200, 400]), q = pick([150, 200, 300, 250, 120]), Qv = round(P0 * (1 + q / 100), 4), Rv = round(P0 * q / 100, 4);
    const ex = { type: 'text', html: c.text(P0, q) };
    const pool = [
      t => mk(t, { q: 'Q', T: Qv, F: [[Rv, 'pct_greater_as_of']], says: v => c.has('Q', v), why: `${P0} plus ${q}% of ${P0}: ${P0} + ${Rv} = ${Qv}.`, fix: `"${q}% greater" adds ${q}% on top: ${P0} + ${Rv} = ${Qv}.`, ask: 'Value for Q?' }),
      t => mk(t, { q: 'R', T: Rv, F: [[Qv, 'pct_of_as_greater']], says: v => c.has('R', v), why: `${q}% of ${P0} is ${num(q / 100)} × ${P0} = ${Rv}.`, fix: `"${q}% of" is just ${num(q / 100)} × ${P0} = ${Rv}; nothing is added on top.`, ask: 'Value for R?' }),
      t => mk(t, { q: 'times', T: 1 + q / 100, F: [[q / 100, 'pct_greater_as_of']], says: c.times, why: `100% + ${q}% = ${100 + q}% of P: × ${num(1 + q / 100)}.`, fix: `${q}% greater means 100% + ${q}% = ${100 + q}% of P: × ${num(1 + q / 100)}.`, ask: 'Q is how many times P?' }),
      t => mk(t, { q: 'moreR', T: q - 100, F: [[q, 'pct_of_as_greater']], says: c.more, why: `${q}% of P is ${q - 100}% above 100%.`, fix: `${q}% of P is only ${q} − 100 = ${q - 100}% more than P.`, ask: 'R is what percent greater than P?' })];
    return item('pct_greater', {}, ex, deal(pool));
  }

  /* ---- psd.sd_compare (stage 2): spread, not size, and not range ----
     Two shapes: "shift" (one class bunched, one spread, centred at different scores) and "ends" (the same lowest and
     highest score in both classes, one bunched in the middle, one piled at the ends: same range, different SD).
     Which class has the greater mean is drawn independently of which has the greater SD. */
  function gSdCompare() {
    const shape = pick(['shift', 'ends']);
    let tight, wide;
    if (shape === 'shift') {
      const tightOff = pick([[-1, -1, 0, 0, 0, 0, 1, 1], [-1, 0, 0, 0, 0, 0, 0, 1], [-2, -1, 0, 0, 0, 0, 1, 2]]), wideOff = pick([[-4, -3, -2, -1, 1, 2, 3, 4], [-4, -4, -2, 0, 0, 2, 4, 4], [-3, -3, -3, -1, 1, 3, 3, 3]]);
      const cw = ri(4, 8), ct = pick([cw - 2, cw - 1, cw + 1, cw + 2].filter(v => v >= 2 && v <= 10));
      tight = tightOff.map(o => ct + o); wide = wideOff.map(o => cw + o);
    } else {
      const P = until(() => { const lo = ri(1, 4), hi = lo + pick([6, 7, 8]), b = ri(lo + 2, hi - 2), nLo = pick([3, 4, 5]); return { lo, hi, b, nLo }; },
        v => 8 * (v.lo + v.hi + 6 * v.b) !== 8 * (v.nLo * v.lo + (8 - v.nLo) * v.hi), { lo: 2, hi: 9, b: 4, nLo: 4 });
      tight = [P.lo, P.b - 1, P.b, P.b, P.b, P.b, P.b + 1, P.hi].map(v => Math.min(P.hi, Math.max(P.lo, v)));
      wide = [0, 1, 2, 3, 4, 5, 6, 7].map(i => (i < P.nLo ? P.lo : P.hi));
    }
    const avg = v => v.reduce((x, y) => x + y, 0) / v.length;
    const aWide = coin(), A = aWide ? wide : tight, Bs = aWide ? tight : wide, W = aWide ? 'A' : 'B', Tt = aWide ? 'B' : 'A', other = n => (n === 'A' ? 'B' : 'A');
    const rng = v => Math.max.apply(null, v) - Math.min.apply(null, v), tallOf = v => dotStats(v).tall, same = shape === 'ends';
    const X = pick(['A', 'B']), xv = X === 'A' ? A : Bs, hiMean = avg(A) > avg(Bs) ? 'A' : 'B', fm = v => num(round(v, 2));
    const ex = { type: 'dot', values: shuffle(A), values2: shuffle(Bs), label: 'Class A', label2: 'Class B', note: 'quiz scores of 8 students in each class' };
    const cls = (prompt, good) => () => ({ prompt, parts: [{ id: 'A', html: 'Class A' }, { id: 'B', html: 'Class B' }, { id: 'E', html: 'Equal' }], good });
    const sdSays = v => (v === 'equal' ? 'The two classes have equal standard deviations.' : `Class ${v} has the greater standard deviation.`);
    const rgSays = v => (v === 'equal' ? 'The two classes have equal ranges.' : `Class ${v} has the greater range.`);
    const pool = [
      t => mk(t, { q: 'sd', T: W, F: same ? [['equal', 'range_as_sd'], ['equal', 'range_as_sd'], [Tt, 'sd_as_height']] : [[Tt, hiMean === Tt ? 'sd_as_size' : 'sd_as_height']], says: sdSays,
        why: same ? `Same range, but class ${W}'s scores sit at the ends, far from their mean.` : `Class ${W}'s scores sit further from their mean.`,
        fix: same ? `Same range is not the same spread: class ${W}'s scores pile up at the ends, far from the mean.` : `SD measures spread, not size: class ${W}'s scores sit further from their mean.`,
        locate: cls('Tap the class with the greater standard deviation', W) }),
      t => mk(t, { q: 'mean', T: hiMean, F: [[other(hiMean), other(hiMean) === W ? 'spread_as_size' : 'height_as_value']], says: v => `Class ${v} has the greater mean.`,
        why: `The means are ${fm(avg(A))} for A and ${fm(avg(Bs))} for B.`, fix: `A wider spread is not a bigger mean: A averages ${fm(avg(A))}, B averages ${fm(avg(Bs))}.`, locate: cls('Tap the class with the greater mean', hiMean) }),
      t => mk(t, { q: 'rangecmp', T: same ? 'equal' : W, F: same ? [[W, 'spread_as_range']] : [[Tt, 'height_as_value'], ['equal', 'centre_as_range']], says: rgSays,
        why: same ? `Both run from ${Math.min.apply(null, A)} to ${Math.max.apply(null, A)}.` : `Class ${W} stretches across ${rng(wide)}, class ${Tt} only ${rng(tight)}.`,
        fix: same ? `Both run from ${Math.min.apply(null, A)} to ${Math.max.apply(null, A)}: range ${rng(A)} each.` : `Range is width, not height: ${W} spans ${rng(wide)}, ${Tt} spans ${rng(tight)}.`,
        locate: cls('Tap the class with the greater range', same ? 'E' : W) }),
      t => mk(t, { q: 'rangeOf', a: X, T: rng(xv), F: [[Math.max.apply(null, xv), 'max_as_range'], [tallOf(xv), 'height_as_value']], says: v => `The range of class ${X}'s scores is ${v}.`,
        why: `Largest minus smallest: ${Math.max.apply(null, xv)} − ${Math.min.apply(null, xv)}.`, fix: `Largest minus smallest: ${Math.max.apply(null, xv)} − ${Math.min.apply(null, xv)} = ${rng(xv)}.`, ask: `Range of class ${X}?` }),
      t => mk(t, { q: 'tight', T: Tt, F: [[W, 'spread_reversed']], says: v => `Class ${v}'s scores are packed more tightly around their mean.`,
        why: `Most of its dots sit near the centre.`, fix: `Class ${Tt}'s dots crowd around the centre; class ${W}'s sit far out.`, locate: cls('Tap the more tightly packed class', Tt) })];
    return item('sd_compare', {}, ex, deal(pool));
  }

  C('psd.fit_slope', [{ tier: 1, gen: gFitSlope }]);
  C('psd.fit_predict', [{ tier: 1, gen: gFitPredict }]);
  C('psd.twoway_cond', [{ tier: 1, gen: gTwowayCond }]);
  C('psd.twoway_fill', [{ tier: 1, gen: gTwowayFill }]);
  C('psd.dot_median', [{ tier: 1, gen: gDotMedian }]);
  C('psd.outlier_effect', [{ tier: 1, gen: gOutlierReplace }, { tier: 2, gen: gOutlierRemove }]);
  C('psd.pct_multiplier', [{ tier: 1, gen: gPctMult }]);
  C('psd.pct_successive', [{ tier: 1, gen: gPctSuccessive }]);
  C('psd.pct_reverse', [{ tier: 1, gen: gPctReverseWork }]);
  C('psd.rate_units', [{ tier: 1, gen: gUnitsWork }]);
  C('psd.ballpark', [{ tier: 1, gen: ballpark('ballpark', ['pct', 'sqrt', 'prod']) }, { tier: 2, gen: ballpark('ballpark2', ['prod', 'div', 'pct', 'sqrt']) }]);
  C('psd.pct_greater', [{ tier: 1, gen: gPctGreater }]);
  C('psd.sd_compare', [{ tier: 1, gen: gSdCompare }]);

  /* ============================================================ ADVANCED MATH ============================================================ */

  /* ---- adv.fn_not_linear: machines do not split (pairs) ---- */
  function gSplitPlus() {
    const mn = pick(MN), m = mn[0], n = mn[1], type = pick(['kx', 'kx', 'kx', 'sq', 'sq', 'sq', 'kxc', 'kxc', 'sqc']);
    const f = fam(type, ri(2, 6), pick([1, 2, 3, 4, 5, 6].filter(v => v !== 2 * m * n))), fn = f.fn, A = fn(m) + fn(n), Bv = fn(m + n), eq = A === Bv;
    return pairItem({ g: 'split_plus', P: {}, given: `f(x) = ${f.html}`, a: `f(${m}) + f(${n})`, b: `f(${m + n})`, A, Bv, eqErr: 'fn_splits_over_plus',
      relNote: eq ? `Both are ${A}: f(x) = ${f.html} is plain multiplication, the one kind of machine that splits.` : `A = ${fn(m)} + ${fn(n)} = ${A}, B = f(${m + n}) = ${Bv}. Machines do not split over +.`,
      aF: eq ? [[f.k * m + n, 'partial_distribute']] : [[Bv, 'fn_splits_over_plus']], aWhy: `Run the machine twice: f(${m}) + f(${n}) = ${fn(m)} + ${fn(n)} = ${A}.`,
      bF: eq ? [[f.k * m + n, 'partial_distribute']] : [[A, 'fn_splits_over_plus']], bWhy: `Run the machine once, on ${m + n}: f(${m + n}) = ${Bv}.` });
  }
  function gSplitScale() {
    const c2 = pick([2, 3]), m = ri(2, 5), f = fam(pick(['kx', 'kx', 'kx', 'sq', 'sq', 'sq', 'xk', 'xk', 'sqc']), ri(2, 6), ri(1, 6)), fn = f.fn, A = c2 * fn(m), Bv = fn(c2 * m), eq = A === Bv;
    return pairItem({ g: 'split_scale', P: {}, given: `f(x) = ${f.html}`, a: `${c2} · f(${m})`, b: `f(${c2 * m})`, A, Bv, eqErr: 'fn_scale_outside',
      relNote: eq ? `Both are ${A}: f(x) = ${f.html} is plain multiplication, so doubling the input doubles the output.` : `A = ${c2} × ${fn(m)} = ${A}, B = f(${c2 * m}) = ${Bv}. A number outside does not move inside.`,
      aF: eq ? [[f.k * m + c2, 'added_not_multiplied']] : [[Bv, 'fn_scale_outside']], aWhy: `f(${m}) = ${fn(m)} first, then × ${c2}: ${A}.`,
      bF: eq ? [[f.k * m + c2, 'added_not_multiplied']] : [[A, 'fn_scale_outside']], bWhy: `Put ${c2 * m} into the machine: f(${c2 * m}) = ${Bv}.` });
  }
  function gSplitNeg() {
    const type = pick(['sq', 'sq', 'sq', 'cube', 'cube', 'kx', 'kx', 'sqc', 'xk']), m = type === 'cube' ? ri(2, 3) : ri(2, 6), f = fam(type, ri(2, 6), ri(1, 6)), fn = f.fn, A = fn(-m), Bv = -fn(m), eq = A === Bv;
    const wr = { sq: [[[-m * m, 'neg_square']], [[m * m, 'neg_square']]], cube: [[[m * m * m, 'sign_flip']], [[m * m * m, 'sign_flip']]], kx: [[[f.k * m, 'sign_flip']], [[f.k * m, 'sign_flip']]],
      sqc: [[[-m * m + f.c, 'neg_square']], [[-m * m + f.c, 'partial_negation'], [m * m + f.c, 'neg_square']]], xk: [[[-(m + f.c), 'negated_output']], [[-m + f.c, 'partial_negation']]] }[type];
    return pairItem({ g: 'split_neg', P: {}, given: `f(x) = ${f.html}`, a: `f(−${m})`, b: `−f(${m})`, A, Bv, eqErr: type === 'xk' ? 'negated_output' : 'neg_square',
      relNote: eq ? `Both are ${num(A)}: for this f a negative input simply flips the sign of the output.` : `A = f(−${m}) = ${num(A)}, B = −f(${m}) = ${num(Bv)}. The minus sign is in a different place.`,
      aF: wr[0], aWhy: `Put −${m} in: f(−${m}) = ${num(A)}.${type === 'sq' || type === 'sqc' ? ' (−' + m + ')² = ' + m * m + ', positive.' : ''}`,
      bF: wr[1], bWhy: `f(${m}) = ${num(fn(m))} first, then change its sign: ${num(Bv)}.` });
  }
  /* a table of values (an unnamed machine g, or sin / cos): g(2 + 3) is one look-up, not two */
  function gFnTable() {
    const trig = MP.rand() < 0.3 ? pick(['sin', 'cos']) : null;
    let keys, vals, name, pairs, dbls, diffs;
    if (trig) {
      keys = [0, 30, 45, 60, 90]; vals = trig === 'sin' ? [0, 0.5, 0.71, 0.87, 1] : [1, 0.87, 0.71, 0.5, 0]; name = trig;
      pairs = [[30, 30], [30, 60], [45, 45]]; dbls = [30, 45]; diffs = trig === 'sin' ? [[90, 30], [90, 60], [60, 30], [90, 45]] : [];
    } else {
      name = 'g'; keys = [1, 2, 3, 4, 5, 6];
      vals = until(() => shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]).slice(0, 6), v => { const g = x => v[x - 1]; return g(1) + g(2) !== g(3) && g(2) + g(3) !== g(5) && g(1) + g(4) !== g(5) && g(2) + g(4) !== g(6) && g(1) + g(5) !== g(6) && g(3) + g(3) !== g(6) && 2 * g(2) !== g(4) && 2 * g(3) !== g(6) && g(6) - g(2) !== g(4) && g(5) - g(1) !== g(4) && g(5) - g(2) !== g(3) && g(6) - g(1) !== g(5) && (g(6) > g(2) || g(5) > g(1) || g(5) > g(2) || g(6) > g(1)); }, [4, 9, 2, 12, 7, 15]);
      pairs = [[1, 2], [2, 3], [1, 4], [2, 4], [1, 5], [3, 3]]; dbls = [2, 3]; diffs = [[6, 2], [5, 1], [5, 2], [6, 1]];
    }
    const g = x => vals[keys.indexOf(x)], u = trig ? '°' : '', one = x => (trig ? `${name} ${x}°` : `g(${x})`), r2 = v => round(v, 2);
    const ps = shuffle(pairs), p1 = ps[0], p2 = ps[1], ds = shuffle(dbls), d1 = ds[0], d2 = ds[1], dfs = diffs.filter(v => g(v[0]) > g(v[1])), df = dfs.length ? pick(dfs) : null;
    const ex = { type: 'table', head: [trig ? 'θ' : 'x'].concat(keys.map(k => k + u)), rows: [[trig ? name + ' θ' : 'g(x)'].concat(vals)], rowHead: true, caption: trig ? `${name} θ, rounded to 2 decimal places` : 'some values of a function g' };
    const note1 = `${name === 'g' ? 'g' : name} is a machine: add the inputs first, then look up once.`;
    const pool = [
      t => mk(t, { q: 'tbl', a: ['sum', p1[0], p1[1]], T: r2(g(p1[0]) + g(p1[1])), F: [[g(p1[0] + p1[1]), 'fn_splits_over_plus'], [g(p1[0] + p1[1]), 'fn_splits_over_plus'], trig ? null : [g(p1[0]) + p1[1], 'partial_lookup']], says: v => `${one(p1[0])} + ${one(p1[1])} = ${num(v)}.`,
        why: `Two look-ups, then add: ${num(g(p1[0]))} + ${num(g(p1[1]))}.`, fix: `Look up each one and add: ${num(g(p1[0]))} + ${num(g(p1[1]))} = ${num(r2(g(p1[0]) + g(p1[1])))}. That is not ${one(p1[0] + p1[1])}.`, ask: 'Type the value' }),
      t => mk(t, { q: 'tbl', a: ['inside', p2[0], p2[1]], T: g(p2[0] + p2[1]), F: [[r2(g(p2[0]) + g(p2[1])), 'fn_splits_over_plus'], [r2(g(p2[0]) + g(p2[1])), 'fn_splits_over_plus'], [g(p2[1]), 'looked_up_one_input']], says: v => `${name}(${p2[0]}${u} + ${p2[1]}${u}) = ${num(v)}.`,
        why: `${p2[0]} + ${p2[1]} = ${p2[0] + p2[1]}, then one look-up.`, fix: `${note1} ${one(p2[0] + p2[1])} = ${num(g(p2[0] + p2[1]))}.`, ask: 'Type the value' }),
      t => mk(t, { q: 'tbl', a: ['twice', d1], T: r2(2 * g(d1)), F: [[g(2 * d1), 'fn_scale_outside'], [g(2 * d1), 'fn_scale_outside'], trig ? null : [g(d1) + 2, 'added_not_multiplied']], says: v => `2 · ${one(d1)} = ${num(v)}.`,
        why: `Look up ${one(d1)} = ${num(g(d1))}, then double it.`, fix: `Double the output: 2 × ${num(g(d1))} = ${num(r2(2 * g(d1)))}. That is not ${one(2 * d1)}.`, ask: 'Type the value' }),
      t => mk(t, { q: 'tbl', a: ['dblin', d2], T: g(2 * d2), F: [[r2(2 * g(d2)), 'fn_scale_outside'], [r2(2 * g(d2)), 'fn_scale_outside'], [g(d2), 'looked_up_one_input']], says: v => `${name}(2 · ${d2}${u}) = ${num(v)}.`,
        why: `2 × ${d2} = ${2 * d2}, then one look-up.`, fix: `Double the input first: ${one(2 * d2)} = ${num(g(2 * d2))}. That is not 2 · ${one(d2)}.`, ask: 'Type the value' }),
      !df ? null : t => mk(t, { q: 'tbl', a: ['diffin', df[0], df[1]], T: g(df[0] - df[1]), F: [[r2(g(df[0]) - g(df[1])), 'fn_splits_over_plus'], [r2(g(df[0]) - g(df[1])), 'fn_splits_over_plus'], [g(df[0]), 'looked_up_one_input']], says: v => `${name}(${df[0]}${u} − ${df[1]}${u}) = ${num(v)}.`,
        why: `${df[0]} − ${df[1]} = ${df[0] - df[1]}, then one look-up.`, fix: `Subtract the inputs first: ${one(df[0] - df[1])} = ${num(g(df[0] - df[1]))}.`, ask: 'Type the value' })].filter(Boolean);
    return item('fn_table', {}, ex, deal(pool));
  }

  /* ---- geo.trig_ratio: read the sides from θ; sin θ is a ratio, never "sin times θ" (not marked C in skills.js) ---- */
  function gTrigTri() {
    const tri = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [6, 8, 10], [9, 12, 15], [12, 16, 20], [7, 24, 25], [10, 24, 26]]), sw = coin(), p = sw ? tri[1] : tri[0], q = sw ? tri[0] : tri[1], h = tri[2], theta = pick(['B', 'T']), flip = coin();
    const o = theta === 'B' ? q : p, a = theta === 'B' ? p : q;                   // opposite and adjacent, seen from θ
    const ex = { type: 'fig', svg: MP.fig.triangle({ p, q, labels: { h: String(p), v: String(q), c: String(h) }, theta, flip }), note: 'not drawn to scale' };
    const R = { sin: [o, h], cos: [a, h], tan: [o, a] }, fns = shuffle(['sin', 'cos', 'tan']);
    const WRONG = { sin: [[[a, h], 'sin_cos_swapped'], [[h, o], 'ratio_upside_down'], [[o, a], 'trig_wrong_pair']], cos: [[[o, h], 'sin_cos_swapped'], [[h, a], 'ratio_upside_down'], [[a, o], 'trig_wrong_pair']], tan: [[[a, o], 'ratio_upside_down'], [[o, h], 'trig_wrong_pair'], [[a, h], 'trig_wrong_pair']] };
    const parts = [{ id: 'a', html: String(o) }, { id: 'b', html: String(a) }, { id: 'c', html: String(h) }];
    const soh = { sin: 'SOH: opposite ÷ hypotenuse', cos: 'CAH: adjacent ÷ hypotenuse', tan: 'TOA: opposite ÷ adjacent' };
    const ratio = fnm => t => mk(t, { q: 'ratio', a: fnm, T: R[fnm], F: WRONG[fnm], says: v => `${fnm} θ = ${v[0]}/${v[1]}.`,
      why: `${soh[fnm]} = ${R[fnm][0]}/${R[fnm][1]}.`, fix: `${soh[fnm]}. From θ: opposite ${o}, adjacent ${a}, so ${R[fnm][0]}/${R[fnm][1]}.`,
      locate: (w, e) => (e === 'sin_cos_swapped' ? { prompt: fnm === 'sin' ? 'Tap the side opposite θ' : 'Tap the side adjacent to θ', parts, good: fnm === 'sin' ? 'a' : 'b' } : null),
      repair: w => ({ prompt: `${fnm} θ = ? (type a fraction)`, v: R[fnm][0] / R[fnm][1], fv: w[0] / w[1], show: R[fnm][0] + '/' + R[fnm][1] }) });
    const f2 = fns[2], r2 = R[f2].join('/'), inv = f2 + '<sup>−1</sup>', nm = pick(['opposite', 'adjacent']);
    const pool = [ratio(fns[0]), ratio(fns[1]),
      /* sin θ is a ratio, not "sin times θ": you cannot divide by sin */
      t => mk(t, { q: 'angle', a: f2, T: `${inv}(${r2})`, F: [[`${r2} ÷ ${f2}`, 'fn_as_product'], [`${r2} ÷ ${f2}`, 'fn_as_product'], [`${f2}(${r2})`, 'inverse_confused']], says: v => `Since ${f2} θ = ${r2}, θ = ${v}.`,
        why: `${f2} turns an angle into a ratio; ${inv} turns the ratio back into the angle.`, fix: `${f2} θ is not "${f2} times θ", so you cannot divide by ${f2}: θ = ${inv}(${r2}).` }),
      t => mk(t, { q: 'side', a: nm, T: nm === 'opposite' ? o : a, F: [[nm === 'opposite' ? a : o, 'opp_adj_swapped'], [h, 'hyp_as_leg']], says: v => `From θ, the ${nm} side has length ${v}.`,
        why: nm === 'opposite' ? `It is the side across from θ, not touching it.` : `It touches θ and is not the hypotenuse.`, fix: `Opposite is across from θ (${o}); adjacent touches θ (${a}); ${h} is the hypotenuse.`,
        locate: () => ({ prompt: `Tap the side ${nm === 'opposite' ? 'opposite' : 'adjacent to'} θ`, parts, good: nm === 'opposite' ? 'a' : 'b' }) })];
    return item('trig_tri', { p, q, h, theta }, ex, deal(pool));
  }

  /* ---- adv.diff_squares ---- */
  function gDiffSquares() {
    const a = ri(2, 12), plusFirst = coin(), shown = plusFirst ? `(x + ${a})(x − ${a})` : `(x − ${a})(x + ${a})`, other = plusFirst ? `(x − ${a})(x + ${a})` : `(x + ${a})(x − ${a})`;
    const n = pick([10, 20, a + 1, a + 2]), z = pick([a, -a]);
    const ex = { type: 'expr', html: shown };
    const pool = [
      t => mk(t, { q: 'expr', T: `${X2} − ${a * a}`, F: [[`${X2} + ${a * a}`, 'sign_flip'], [`${X2} − ${a}`, 'forgot_to_square'], [`${X2} − ${2 * a}`, 'doubled_not_squared'], [poly(1, -2 * a, a * a), 'square_of_difference']], says: v => `It expands to ${v}.`,
        why: `The middle terms +${a}x and −${a}x cancel; ${a} × (−${a}) = −${a * a}.`, fix: `${a}x and −${a}x cancel, and ${a} × (−${a}) = −${a * a}: x² − ${a * a}.`,
        repair: (w, e) => (e === 'forgot_to_square' ? { prompt: 'x² − ?', v: a * a, fv: a } : e === 'doubled_not_squared' ? { prompt: 'x² − ?', v: a * a, fv: 2 * a } : { prompt: 'Constant term of the expansion?', v: -a * a }) }),
      t => mk(t, { q: 'value', a: n, T: n * n - a * a, F: [[n * n + a * a, 'sign_flip'], [(n - a) * (n - a), 'square_of_difference']], says: v => `When x = ${n}, its value is ${num(v)}.`,
        why: `${n + a} × ${pn(n - a)} = ${num(n * n - a * a)}, the same as ${n}² − ${a}².`, fix: `${n + a} × ${pn(n - a)} = ${num(n * n - a * a)} (or ${n}² − ${a}² = ${n * n} − ${a * a}).`, ask: `Value at x = ${n}?` }),
      t => mk(t, { q: 'zero', T: z, also: [a, -a], F: [[a * a, 'root_is_square'], [2 * a, 'doubled_not_squared'], [0, 'zero_for_root']], says: v => `It equals 0 when x = ${num(v)}.`,
        why: `x = ${num(z)} makes the bracket ${fac(z)} zero.`, fix: `A bracket must be 0: x = ${a} or x = −${a}.` }),
      t => mk(t, { q: 'expr', T: other, F: [[`(x − ${a})(x − ${a})`, 'square_of_difference'], [`(x + ${a})(x + ${a})`, 'square_of_difference']], says: v => `It is equivalent to ${v}.`,
        why: `Same two brackets, other order: multiplication does not care.`, fix: `The brackets must differ in sign: ${other} is the same product, a repeated bracket is not.` })];
    return item('diff_squares', {}, ex, deal(pool));
  }
  function gDiffSquaresRev() {
    const bq = pick([1, 1, 1, 2, 3]), a = pick([2, 3, 4, 5, 6, 7, 8, 9].filter(v => gcd(v, bq) === 1 && v !== bq)), N = a * a, bx = (bq === 1 ? '' : bq) + 'x', b2x = (bq === 1 ? '' : bq * bq) + 'x';
    const ex = { type: 'expr', html: (bq === 1 ? '' : bq * bq) + X2 + ' − ' + N };
    const T = coin() ? `(${bx} + ${a})(${bx} − ${a})` : `(${bx} − ${a})(${bx} + ${a})`, n = bq === 1 ? pick([20, 30, 40, 50, 100]) : pick([1, 2, 5]), z = pick([a / bq, -a / bq]);
    const pool = [
      t => mk(t, { q: 'expr', T, F: [[`(${bx} − ${a})(${bx} − ${a})`, 'square_of_difference'], [`(${b2x} + ${N})(${b2x} − ${N})`, 'forgot_to_root'], [`(${bx} + ${a})(${bx} + ${a})`, 'square_of_difference']], says: v => `It factors as ${v}.`,
        why: `It is (${bx})² − ${a}²: a difference of two squares.`, fix: `${ex.html} is (${bx})² − ${a}², so it factors as ${T}.` }),
      t => mk(t, { q: 'zero', T: z, also: [a / bq, -a / bq], F: [[N / (bq * bq), 'forgot_to_root'], bq !== 1 ? [a, 'ignored_coefficient'] : [0, 'zero_for_root']], says: v => `It equals 0 when x = ${rat(v)}.`,
        why: `Then ${bx} is ${z > 0 ? '' : '−'}${a}, and its square is ${N}.`, fix: `It is 0 when (${bx})² = ${N}: ${bx} = ${a} or −${a}, so x = ${rat(a / bq)} or ${rat(-a / bq)}.` }),
      bq === 1
        ? t => mk(t, { q: 'value', a: n, T: n * n - N, F: [[n * n + N, 'sign_flip'], [n * n - a, 'forgot_to_square'], [n * n - 2 * a, 'doubled_not_squared']], says: v => `With x = ${n}, it shows that ${n + a} × ${n - a} = ${big(v)}.`,
          why: `${n + a} × ${n - a} = ${n}² − ${a}² = ${big(n * n)} − ${N}.`, fix: `${n + a} × ${n - a} = ${n}² − ${a}² = ${big(n * n)} − ${N} = ${big(n * n - N)}.`, ask: `${n + a} × ${n - a} = ?` })
        : t => mk(t, { q: 'value', a: n, T: bq * bq * n * n - N, F: [[bq * n * n - N, 'ignored_coefficient'], [bq * bq * n * n + N, 'sign_flip']], says: v => `When x = ${n}, its value is ${num(v)}.`,
          why: `${bq * bq} × ${n * n} − ${N} = ${num(bq * bq * n * n - N)}.`, fix: `${bq * bq} × ${n}² − ${N} = ${bq * bq * n * n} − ${N} = ${num(bq * bq * n * n - N)}.`, ask: `Value at x = ${n}?` })];
    return item('diff_squares_rev', {}, ex, deal(pool));
  }

  /* ---- adv.expand_middle ---- */
  function gExpand() {
    const pq = until(() => [nz(-9, 9), nz(-9, 9)], v => Math.abs(v[0]) !== Math.abs(v[1]) && v[0] + v[1] !== v[0] * v[1], [-3, 5]), p = pq[0], q = pq[1], Bc = p + q, Cc = p * q, n = pick([1, 2, 10]);
    const ex = { type: 'expr', html: fac(-p) + fac(-q) };
    const cand = [[poly(1, -Bc, Cc), 'sign_flip', -Bc, Cc, 'b'], [poly(1, Bc, -Cc), 'sign_flip', Bc, -Cc, 'c'], [poly(1, Cc, Bc), 'sum_product_swapped', Cc, Bc, null], [poly(1, 0, Cc), 'forgot_middle', 0, Cc, null]];
    const sg = (v, s) => (v < 0 ? '− ' : '+ ') + (Math.abs(v) === 1 && s ? '' : num(Math.abs(v))) + s;
    const coefClaim = coin()
      ? t => mk(t, { q: 'coef', a: 1, T: Bc, F: [[-Bc, 'sign_flip'], [Cc, 'sum_product_swapped']], says: v => `In the expansion, the coefficient of x is ${num(v)}.`,
        why: `Add the two numbers: ${num(p)} + ${pn(q)} = ${num(Bc)}.`, fix: `The x-terms are ${terms([[p, 'x']])} and ${terms([[q, 'x']])}: together ${terms([[Bc, 'x']])}.`, ask: 'Coefficient of x?' })
      : t => mk(t, { q: 'coef', a: 0, T: Cc, F: [[-Cc, 'sign_flip'], [Bc, 'sum_product_swapped']], says: v => `In the expansion, the constant term is ${num(v)}.`,
        why: `Multiply the two numbers: ${num(p)} × ${pn(q)} = ${num(Cc)}.`, fix: `The constant is the product ${num(p)} × ${pn(q)} = ${num(Cc)}.`, ask: 'Constant term?' });
    const pool = [coefClaim,
      t => mk(t, { q: 'expr', T: poly(1, Bc, Cc), F: cand.map(x => [x[0], x[1]]), says: v => `It expands to ${v}.`,
        why: `Middle: ${num(p)} + ${pn(q)} = ${num(Bc)}. Last: ${num(p)} × ${pn(q)} = ${num(Cc)}.`, fix: `Middle: ${num(p)} + ${pn(q)} = ${num(Bc)}. Last: ${num(p)} × ${pn(q)} = ${num(Cc)}. So ${poly(1, Bc, Cc)}.`,
        locate: w => { const k = cand.find(x => x[0] === w); return k && k[4] ? { prompt: 'Tap the wrong term', parts: [{ id: 'a', html: X2 }, { id: 'b', html: sg(k[2], 'x') }, { id: 'c', html: sg(k[3], '') }], good: k[4] } : null; },
        repair: () => ({ prompt: 'Coefficient of x in the expansion?', v: Bc }) }),
      t => mk(t, { q: 'value', a: n, T: (n + p) * (n + q), F: [[n * n + Cc, 'forgot_middle'], [n * n - Bc * n + Cc, 'sign_flip']], says: v => `When x = ${n}, its value is ${num(v)}.`,
        why: `${num(n + p)} × ${pn(n + q)} = ${num((n + p) * (n + q))}.`, fix: `Brackets first: ${num(n + p)} × ${pn(n + q)} = ${num((n + p) * (n + q))}.`, ask: `Value at x = ${n}?` })];
    return item('expand', {}, ex, deal(pool));
  }
  function gExpandSquare() {
    const a = ri(2, 9), s = pick([1, -1]), n = pick([10, 1, 2]), sq = (n + s * a) * (n + s * a);
    const ex = { type: 'expr', html: fac(-s * a) + '<sup>2</sup>' };
    const pool = [
      t => mk(t, { q: 'expr', T: poly(1, 2 * s * a, a * a), F: [[poly(1, 0, a * a), 'square_each_term'], s < 0 ? [poly(1, 0, -a * a), 'square_each_term'] : null, [poly(1, s * a, a * a), 'forgot_double'], s < 0 ? [poly(1, 2 * s * a, -a * a), 'neg_square'] : null], says: v => `It expands to ${v}.`,
        why: `${fac(-s * a)}${fac(-s * a)}: the middle term appears twice, ${num(s * a)}x and ${num(s * a)}x.`, fix: `Write it as ${fac(-s * a)}${fac(-s * a)}: ${poly(1, 2 * s * a, a * a)}. The middle term appears twice.`,
        repair: (w, e) => (e === 'neg_square' ? { prompt: 'Constant term of the expansion?', v: a * a, fv: -a * a } : { prompt: 'Coefficient of x in the expansion?', v: 2 * s * a, fv: e === 'forgot_double' ? s * a : 0 }) }),
      t => mk(t, { q: 'coef', a: 1, T: 2 * s * a, F: [[0, 'square_each_term'], [s * a, 'forgot_double'], [-2 * s * a, 'sign_flip']], says: v => `In the expansion, the coefficient of x is ${num(v)}.`,
        why: `${num(s * a)}x appears twice: ${num(2 * s * a)}x.`, fix: `${fac(-s * a)}${fac(-s * a)} gives ${num(s * a)}x twice: ${num(2 * s * a)}x.`, ask: 'Coefficient of x?' }),
      t => mk(t, { q: 'value', a: 0, T: a * a, F: [s < 0 ? [-a * a, 'neg_square'] : null, [2 * a, 'doubled_not_squared'], [a, 'forgot_to_square']], says: v => `When x = 0, its value is ${num(v)}.`,
        why: `(${num(s * a)})² = ${a * a}.`, fix: `(${num(s * a)})² = ${num(s * a)} × ${pn(s * a)} = ${a * a}.`, ask: 'Value at x = 0?' }),
      t => mk(t, { q: 'value', a: n, T: sq, F: [[n * n + s * a * a, 'square_each_term'], s < 0 ? null : [n * n + a, 'forgot_to_square']], says: v => `When x = ${n}, its value is ${num(v)}.`,
        why: `${pn(n + s * a)}² = ${sq}.`, fix: `Bracket first: ${n} ${s < 0 ? '−' : '+'} ${a} = ${num(n + s * a)}, squared is ${sq}.`, ask: `Value at x = ${n}?` })];
    return item('expand_square', {}, ex, deal(pool));
  }

  /* ---- adv.exp_product: add the powers or multiply them? ---- */
  function gExpLaws() {
    const ab = until(() => [ri(2, 6), ri(2, 6)], v => v[0] !== v[1], [4, 3]), a = ab[0], b = ab[1], c3 = ri(2, 7), X = pick(['P', 'Q']);
    const ex = { type: 'expr', html: `P = ${sup('x', a)} · ${sup('x', b)}<br>Q = (${sup('x', a)})<sup>${b}</sup><br>R = ${sup('x', c3)} · x` };
    const pool = [
      t => mk(t, { q: 'power', a: 'P', T: a + b, F: [[a * b, 'multiplied_powers']], says: v => `P simplifies to ${sup('x', v)}.`,
        why: `${a} x's times ${b} x's: ${a + b} x's in all.`, fix: `Multiplying powers of x adds them: ${a} x's times ${b} x's is ${a + b} x's.`, ask: 'P = x to which power?' }),
      t => mk(t, { q: 'power', a: 'Q', T: a * b, F: [[a + b, 'added_powers']], says: v => `Q simplifies to ${sup('x', v)}.`,
        why: `${b} groups of ${a} x's: ${a * b} x's.`, fix: `A power of a power multiplies: ${b} groups of ${a} x's is ${a * b} x's.`, ask: 'Q = x to which power?' }),
      t => mk(t, { q: 'power', a: 'R', T: c3 + 1, F: [[c3, 'forgot_power_one']], says: v => `R simplifies to ${sup('x', v)}.`,
        why: `The lone x is x to the power 1: ${c3} + 1.`, fix: `The lone x counts as one more: ${c3} + 1 = ${c3 + 1}.`, ask: 'R = x to which power?' }),
      t => mk(t, { q: 'zeros', a: X, T: X === 'P' ? a + b : a * b, F: [[X === 'P' ? a * b : a + b, X === 'P' ? 'multiplied_powers' : 'added_powers']], says: v => `When x = 10, ${X} is a 1 followed by ${v} zeros.`,
        why: X === 'P' ? `10 to the ${a} times 10 to the ${b}: ${a} + ${b} zeros.` : `10 to the ${a}, used ${b} times as a factor: ${a} × ${b} zeros.`, fix: X === 'P' ? `Multiplying adds the zeros: ${a} + ${b} = ${a + b}.` : `${b} factors with ${a} zeros each: ${a} × ${b} = ${a * b} zeros.`, ask: 'How many zeros?' })];
    return item('exp_laws', {}, ex, deal(pool));
  }

  /* ---- adv.zero_product: the sign flips between root and factor ---- */
  function gRootFactor() {
    const rr = until(() => [nz(-9, 9), nz(-9, 9)], v => Math.abs(v[0]) !== Math.abs(v[1]), [3, -5]), r1 = rr[0], r2 = rr[1], T = pick(rr);
    const ex = { type: 'expr', html: fac(r1) + fac(r2) + ' = 0' };
    const pool = [
      t => mk(t, { q: 'sol', T, also: rr, F: [[-r1, 'sign_flip'], [-r2, 'sign_flip']], says: v => `x = ${num(v)} is a solution of the equation.`,
        why: `It makes ${fac(T)} zero, so the whole product is zero.`, fix: (Tv, w) => `${fac(-w)} is zero when x = ${num(-w)}: the sign is the opposite of the one in the bracket.`,
        repair: w => ({ prompt: `Which x makes ${fac(-w)} zero?`, v: -w, fv: w }) }),
      t => mk(t, { q: 'sum', T: r1 + r2, F: [[-(r1 + r2), 'sign_flip'], [r1 * r2, 'sum_product_swapped']], says: v => `The solutions add up to ${num(v)}.`,
        why: `The solutions are ${num(r1)} and ${num(r2)}.`, fix: `The solutions are ${num(r1)} and ${num(r2)} (opposite signs to the brackets): sum ${num(r1 + r2)}.`, ask: 'Sum of the solutions?' }),
      t => mk(t, { q: 'factor', a: [r1, fac(r2)], T: r1 - r2, F: [[0, 'both_factors_zero'], [r1 + r2, 'sign_flip']], says: v => `When x = ${num(r1)}, the factor ${fac(r2)} equals ${num(v)}.`,
        why: `Only ${fac(r1)} is zero there; the other factor is ${num(r1)}${signed(-r2)}.`, fix: `At x = ${num(r1)} only ${fac(r1)} is zero. ${fac(r2)} is ${num(r1)}${signed(-r2)} = ${num(r1 - r2)}.`, ask: `${fac(r2)} at x = ${num(r1)}?` }),
      t => mk(t, { q: 'at0', T: r1 * r2, F: [[-r1 * r2, 'sign_flip'], [0, 'zero_for_root'], [-(r1 + r2), 'sum_product_swapped']], says: v => `When x = 0, the left side equals ${num(v)}.`,
        why: `(${num(-r1)}) × (${num(-r2)}) = ${num(r1 * r2)}.`, fix: `At x = 0 the brackets are ${num(-r1)} and ${num(-r2)}: their product is ${num(r1 * r2)}.`, ask: 'Left side at x = 0?' })];
    return item('root_factor', {}, ex, deal(pool));
  }
  function gRootsToEq() {
    const rr = until(() => [nz(-9, 9), nz(-9, 9)], v => Math.abs(v[0]) !== Math.abs(v[1]), [3, -5]), r1 = rr[0], r2 = rr[1], L = pick([1, 1, 1, 2, 3, -1]), lead = L === 1 ? '' : L === -1 ? '−' : String(L), S = r1 + r2, Pd = r1 * r2;
    const ex = { type: 'text', html: `A quadratic equation has the solutions ${B('x = ' + num(r1))} and ${B('x = ' + num(r2))}.` };
    const pool = [
      t => mk(t, { q: 'eqn', T: lead + fac(r1) + fac(r2), F: [[lead + fac(-r1) + fac(-r2), 'sign_flip'], [lead + fac(r1) + fac(-r2), 'sign_flip']], says: v => `The equation could be ${v} = 0.`,
        why: `Each bracket is zero at one of the solutions${L === 1 ? '' : '; the number in front changes nothing'}.`, fix: `x = ${num(r1)} needs the bracket ${fac(r1)}, and x = ${num(r2)} needs ${fac(r2)}.` }),
      t => mk(t, { q: 'eqn', T: poly(1, -S, Pd), F: [[poly(1, S, Pd), 'sign_flip'], [poly(1, -S, -Pd), 'sign_flip'], [poly(1, Pd, -S), 'sum_product_swapped']], says: v => `The equation could be ${v} = 0.`,
        why: `Expand ${fac(r1)}${fac(r2)}: middle −(sum), last = product.`, fix: `Expand ${fac(r1)}${fac(r2)}: ${poly(1, -S, Pd)}. Check: x = ${num(r1)} gives 0.` }),
      t => mk(t, { q: 'eqn', T: fac(r1), F: [[fac(-r1), 'sign_flip']], says: v => `${v} is a factor of the quadratic.`,
        why: `It is zero exactly when x = ${num(r1)}.`, fix: `The factor must be zero at x = ${num(r1)}: that is ${fac(r1)}.`,
        locate: () => ({ prompt: 'Tap a factor of the quadratic', parts: [{ id: 'a', html: fac(-r1) }, { id: 'b', html: fac(r1) }, { id: 'c', html: fac(-r2) }], good: 'b' }) })];
    return item('roots_to_eq', {}, ex, deal(pool));
  }
  function gZeroX() {
    const ab = until(() => [nz(-9, 9), nz(-9, 9)], v => Math.abs(v[0]) !== Math.abs(v[1]), [4, -2]), a = ab[0], b = ab[1], form = pick(['x3', 'x3', 'sq', 'x2', 'x2', 'xsq']);
    const F0 = { x3: { html: 'x' + fac(a) + fac(b), roots: [0, a, b] }, sq: { html: fac(a) + '<sup>2</sup>', roots: [a] }, x2: { html: 'x' + fac(a), roots: [0, a] }, xsq: { html: 'x' + fac(a) + '<sup>2</sup>', roots: [0, a] } }[form];
    const roots = F0.roots, n = roots.length, sum = roots.reduce((s, v) => s + v, 0), T = pick(roots);
    const ex = { type: 'expr', html: F0.html + ' = 0' };
    const lone = form !== 'sq';
    const pool = [
      t => mk(t, { q: 'count', T: n, F: form === 'sq' ? [[2, 'double_root_counted_twice']] : form === 'xsq' ? [[3, 'double_root_counted_twice'], [1, 'forgot_zero_root']] : [[n - 1, 'forgot_zero_root']], says: v => `The equation has exactly ${v} different solution${v === 1 ? '' : 's'}.`,
        why: `One per different factor: ${roots.map(num).join(', ')}.`, fix: `One solution per different factor${lone ? ' (the lone x gives x = 0)' : ''}: ${roots.map(num).join(', ')}.`, ask: 'How many different solutions?' }),
      t => mk(t, { q: 'sol', T, also: roots, F: [[-a, 'sign_flip'], form === 'x3' ? [-b, 'sign_flip'] : null, lone ? null : [0, 'zero_for_root']], says: v => `x = ${num(v)} is a solution of the equation.`,
        why: T === 0 ? `The lone x is a factor too: x = 0 makes the product zero.` : `It makes ${fac(T)} zero.`, fix: (Tv, w) => (w === 0 ? `At x = 0 the left side is ${num(a * a)}, not 0.` : `${fac(-w)} is zero at x = ${num(-w)}: opposite sign to the bracket.`) }),
      t => mk(t, { q: 'sum', T: sum, F: [[-sum, 'sign_flip'], form === 'sq' ? [2 * a, 'double_root_counted_twice'] : null], says: v => `The different solutions add up to ${num(v)}.`,
        why: `${roots.map((v, i) => (i ? pn(v) : num(v))).join(' + ')} = ${num(sum)}.`, fix: `The solutions are ${roots.map(num).join(', ')}: they add up to ${num(sum)}.`, ask: 'Sum of the different solutions?' })];
    return item('zero_x', {}, ex, deal(pool));
  }

  /* ---- adv.zero_only: (x − 2)(x + 3) = 6 says nothing about each bracket ---- */
  function gZeroOnly() {
    const P = until(() => { const a = nz(-6, 6), b = nz(-6, 6), zero = MP.rand() < 0.25, s1 = ri(-7, 8); return { a, b, s1, s2: a + b - s1, k: zero ? 0 : (s1 - a) * (s1 - b) }; },
      v => v.a !== v.b && v.a !== -v.b && (v.k === 0 || (v.s1 !== v.a && v.s1 !== v.b && Math.abs(v.k) <= 24 && v.s1 !== v.s2)), { a: 2, b: -3, s1: 3, s2: -4, k: 6 });
    const a = P.a, b = P.b, k = P.k, sols = k === 0 ? [a, b] : [P.s1, P.s2], T = pick(sols), lhs = x => (x - a) * (x - b), n = k === 0 ? 0 : pick([a, b]);
    const ex = { type: 'expr', html: fac(a) + fac(b) + ' = ' + num(k) };
    const at = x => `${pn(x - a)} × ${pn(x - b)} = ${num(lhs(x))}`;
    const pool = [
      t => mk(t, { q: 'sol', T, also: sols, F: k === 0 ? [[-a, 'sign_flip'], [-b, 'sign_flip']] : [[a, 'zero_trick_nonzero'], [b, 'zero_trick_nonzero'], [a + k, 'zero_trick_nonzero'], [b + k, 'zero_trick_nonzero']], says: v => `x = ${num(v)} is a solution of the equation.`,
        why: `Put it in: ${at(T)}.`, fix: (Tv, w) => (k === 0 ? `Put it in: ${at(w)}, not 0.` : `${at(w)}, not ${num(k)}. Many pairs multiply to ${num(k)}: neither bracket is pinned.`),
        repair: w => ({ prompt: `Left side at x = ${num(w)}?`, v: lhs(w), fv: k }) }),
      t => mk(t, { q: 'lhs', a: n, T: lhs(n), F: k === 0 ? [[-a * b, 'sign_flip'], [-(a + b), 'sum_product_swapped']] : [[k, 'zero_trick_nonzero']], says: v => `When x = ${num(n)}, the left side equals ${num(v)}.`,
        why: `${at(n)}.`, fix: k === 0 ? `${at(n)}.` : `${at(n)}: a bracket of 0 makes the product 0, not ${num(k)}.`, ask: `Left side at x = ${num(n)}?` }),
      t => mk(t, { q: 'std', T: poly(1, -(a + b), a * b - k), F: k === 0 ? [[poly(1, a + b, a * b), 'sign_flip'], [poly(1, -(a + b), -a * b), 'sign_flip']] : [[poly(1, -(a + b), a * b), 'forgot_to_move_constant'], [poly(1, -(a + b), a * b + k), 'sign_flip']], says: v => `With 0 on the right, the equation is ${v} = 0.`,
        why: `Expand: ${poly(1, -(a + b), a * b)}${k === 0 ? '' : ', then subtract ' + num(k) + ' from both sides'}.`, fix: `Expand to ${poly(1, -(a + b), a * b)}${k === 0 ? '' : ', then take ' + pn(k) + ' from both sides'}: ${poly(1, -(a + b), a * b - k)} = 0.` })];
    return item('zero_only', {}, ex, deal(pool));
  }

  /* ---- adv.vertex_form (stage 2) ---- */
  function gVertexForm() {
    const P = until(() => ({ A: pick([1, 2, 3, -1, -2]), h: nz(-6, 6), k: nz(-9, 9) }), v => Math.abs(v.h) !== Math.abs(v.k), { A: 2, h: 3, k: 5 }), A = P.A, h = P.h, k = P.k;
    const ex = { type: 'expr', html: 'y = ' + (A === 1 ? '' : A === -1 ? '−' : num(A)) + fac(h) + '<sup>2</sup>' + signed(k) };
    const word = A > 0 ? 'minimum' : 'maximum', y0 = A * h * h + k;
    const pool = [
      t => mk(t, { q: 'vertex', T: [h, k], F: [[[-h, k], 'sign_flip'], [[k, h], 'coords_swapped']], says: v => `The vertex of the parabola is (${num(v[0])}, ${num(v[1])}).`,
        why: `The bracket ${fac(h)} is zero at x = ${num(h)}, and then y = ${num(k)}.`, fix: `The square is smallest when ${fac(h)} = 0, at x = ${num(h)}; there y = ${num(k)}.` }),
      t => mk(t, { q: 'extreme', T: k, F: [[h, 'vertex_x_for_y'], [y0, 'intercept_for_vertex']], says: v => `The ${word} value of y is ${num(v)}.`,
        why: `The squared part is at least 0, so y ${A > 0 ? 'cannot go below' : 'cannot go above'} ${num(k)}.`, fix: `The ${word} is the y of the vertex, ${num(k)}; x = ${num(h)} is where it happens.`, ask: `The ${word} value of y?` }),
      t => mk(t, { q: 'axis', T: h, F: [[-h, 'sign_flip'], [k, 'coords_swapped']], says: v => `The graph is symmetric about the line x = ${num(v)}.`,
        why: `The mirror line goes through the vertex, where ${fac(h)} = 0.`, fix: `The mirror line is where ${fac(h)} = 0: x = ${num(h)}.`, ask: 'Line of symmetry: x = ?' }),
      t => mk(t, { q: 'at', a: h + 1, T: A + k, F: [[A * (h + 1) * (h + 1) + k, 'ignored_shift'], A !== 1 ? [1 + k, 'ignored_coefficient'] : [k, 'ignored_time']], says: v => `When x = ${num(h + 1)}, y = ${num(v)}.`,
        why: `The bracket is 1: ${num(A)} × 1²${signed(k)} = ${num(A + k)}.`, fix: `At x = ${num(h + 1)} the bracket is 1: y = ${num(A)} × 1${signed(k)} = ${num(A + k)}.`, ask: `y when x = ${num(h + 1)}?` }),
      t => mk(t, { q: 'opens', T: A > 0 ? 'upward' : 'downward', F: [[A > 0 ? 'downward' : 'upward', 'opens_wrong_way']], says: v => `The parabola opens ${v}.`,
        why: `The number in front of the bracket is ${A > 0 ? 'positive' : 'negative'}.`, fix: `The sign in front of the bracket decides: here it is ${A > 0 ? 'positive, so it opens upward' : 'negative, so it opens downward'}.` })];
    return item('vertex_form', {}, ex, deal(pool));
  }
  function gVertexGraph() {
    const P = until(() => { const s = pick([1, -1]); return { s, h: nz(-3, 3), k: s > 0 ? ri(-5, 2) : ri(-2, 5) }; }, v => Math.abs(v.h) !== Math.abs(v.k) && v.k !== 0, { s: 1, h: 2, k: -3 }), s = P.s, h = P.h, k = P.k;
    const f = x => s * (x - h) * (x - h) + k, e = (hh, kk) => (s < 0 ? '−' : '') + fac(hh) + '<sup>2</sup>' + signed(kk);
    const ex = { type: 'graph', x: [-6, 6], y: [-6, 6], curves: [{ fn: f, label: 'y = f(x)' }] };
    const pool = [
      t => mk(t, { q: 'eqn', T: e(h, k), F: [[e(-h, k), 'sign_flip'], [e(k, h), 'coords_swapped'], [e(h, -k), 'sign_flip']], says: v => `The graph has the equation y = ${v}.`,
        why: `Vertex (${num(h)}, ${num(k)}): the bracket is zero at x = ${num(h)}.`, fix: `The vertex is (${num(h)}, ${num(k)}): the bracket must be zero at x = ${num(h)}, so y = ${e(h, k)}.` }),
      t => mk(t, { q: 'vertex', T: [h, k], F: [[[k, h], 'coords_swapped'], [[-h, k], 'sign_flip']], says: v => `The vertex of the graph is (${num(v[0])}, ${num(v[1])}).`,
        why: `The turning point is above x = ${num(h)}, at height ${num(k)}.`, fix: `Read x first, then y: the turning point is (${num(h)}, ${num(k)}).` }),
      t => mk(t, { q: 'h', T: h, F: [[-h, 'sign_flip'], [k, 'coords_swapped']], says: v => `In the form <span class="nw">y = a(x − h)² + k</span>, h = ${num(v)}.`,
        why: `h is the x-coordinate of the vertex.`, fix: `h is the x of the vertex: ${num(h)}. (So the bracket reads ${fac(h)}.)`, ask: 'h = ?' }),
      t => mk(t, { q: 'asign', T: s > 0 ? 'positive' : 'negative', F: [[s > 0 ? 'negative' : 'positive', 'opens_wrong_way']], says: v => `In the form <span class="nw">y = a(x − h)² + k</span>, a is ${v}.`,
        why: `The graph opens ${s > 0 ? 'upward' : 'downward'}.`, fix: `It opens ${s > 0 ? 'upward, so a is positive' : 'downward, so a is negative'}.` })];
    return item('vertex_graph', {}, ex, deal(pool));
  }

  /* ---- adv.abs_eq (stage 2) ---- */
  const ABS_N = ['no solution', 'exactly one solution', 'exactly two solutions'];
  function gAbsEq() {
    const a = nz(-9, 9), sc = pick(['two', 'two', 'two', 'two', 'two', 'one', 'none', 'none']), k = sc === 'two' ? pick([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(v => v !== Math.abs(a))) : sc === 'one' ? 0 : -ri(1, 9);
    const sols = sc === 'two' ? [a - k, a + k] : sc === 'one' ? [a] : [], n = a - ri(1, 6);
    const ex = { type: 'expr', html: '|' + lin(1, -a) + '| = ' + num(k) };
    const cntNote = sc === 'two' ? `Two numbers are ${k} away from ${num(a)}: ${num(a - k)} and ${num(a + k)}.` : sc === 'one' ? `Only x = ${num(a)} is 0 away from ${num(a)}.` : `An absolute value is never negative, so it cannot equal ${num(k)}.`;
    const pool = [
      t => mk(t, { q: 'count', T: ABS_N[sols.length], F: sc === 'two' ? [[ABS_N[1], 'abs_one_solution']] : sc === 'one' ? [[ABS_N[2], 'abs_always_two']] : [[ABS_N[2], 'abs_always_two'], [ABS_N[1], 'abs_one_solution']], says: v => `The equation has ${v}.`, why: cntNote, fix: cntNote,
        repair: w => ({ prompt: 'How many solutions? (type 0 for none)', v: sols.length, fv: ABS_N.indexOf(w) }) }),
      t => mk(t, { q: 'lhs', a: n, T: a - n, F: [[n - a, 'abs_keeps_sign'], [Math.abs(n + a), 'sign_flip']], says: v => `When x = ${num(n)}, the left side equals ${num(v)}.`,
        why: `|${num(n - a)}| = ${num(a - n)}.`, fix: `${num(n)}${signed(-a)} = ${num(n - a)}, and |${num(n - a)}| = ${num(a - n)}: never negative.`, ask: `Left side at x = ${num(n)}?` })];
    if (sc !== 'none') pool.push(t => mk(t, { q: 'sol', T: pick(sols), also: sols, F: sc === 'two' ? [[-(a + k), 'abs_negate_answer'], [-(a - k), 'abs_negate_answer']] : [[-a, 'sign_flip']], says: v => `x = ${num(v)} is a solution of the equation.`,
      why: sc === 'two' ? `It is ${k} away from ${num(a)}.` : `It makes the inside zero.`, fix: (Tv, w) => `Put it in: |${num(w)}${signed(-a)}| = ${num(Math.abs(w - a))}, not ${num(k)}.` }));
    if (sc === 'two') pool.push(
      t => mk(t, { q: 'centre', T: a, F: [[-a, 'sign_flip'], [0, 'distance_from_zero']], says: v => `Both solutions are ${k} unit${k === 1 ? '' : 's'} from ${num(v)} on the number line.`,
        why: `|x${signed(-a)}| is the distance between x and ${num(a)}.`, fix: `|x${signed(-a)}| measures the distance from ${num(a)}: the solutions are ${num(a - k)} and ${num(a + k)}.`, ask: 'The solutions are centred on?' }),
      t => mk(t, { q: 'sum', T: 2 * a, F: [[0, 'symmetric_about_zero'], [-2 * a, 'sign_flip']], says: v => `The two solutions add up to ${num(v)}.`,
        why: `${num(a - k)} + ${pn(a + k)} = ${num(2 * a)}.`, fix: `The solutions are ${num(a - k)} and ${num(a + k)}: they add up to ${num(2 * a)}.`, ask: 'Sum of the solutions?' }));
    return item('abs_eq', {}, ex, deal(pool));
  }

  /* ---- adv.growth_rate (stage 2) ---- */
  /* each context only with rates it could really have: savings grow slowly, yeast fast, a bike only loses value */
  const GROWTH = [
    { y: 'S', note: 'S = savings in R$ · t = years', thing: 'balance', unit: 'year', g: [1.04, 1.05, 1.06, 1.08, 1.1] },
    { y: 'V', note: 'V = bike value in R$ · t = years', thing: 'value', unit: 'year', g: [0.9, 0.85, 0.8, 0.75] },
    { y: 'M', note: 'M = yeast mass in grams · t = hours', thing: 'mass', unit: 'hour', g: [1.2, 1.25, 1.5, 2] },
    { y: 'A', note: 'A = moss area in cm² · t = months', thing: 'area', unit: 'month', g: [1.1, 1.2, 1.25] },
    { y: 'D', note: 'D = mg of medicine left · t = hours', thing: 'amount', unit: 'hour', g: [0.5, 0.8, 0.75, 0.9] },
    { y: 'N', note: 'N = website visitors per day · t = weeks', thing: 'number', unit: 'week', g: [1.1, 1.2, 1.15, 1.3] }
  ];
  function gGrowth() {
    const c = pick(GROWTH), g = pick(c.g), S = pick([200, 400, 500, 800, 1000]), pct = round(Math.abs(g - 1) * 100, 4), up = g > 1;
    const ex = { type: 'expr', html: `${c.y} = ${S}(${g})<sup>t</sup>`, note: c.note };
    const v1 = round(S * g, 4), v2 = round(S * g * g, 4);
    const pool = [
      t => mk(t, { q: 'rate', T: pct, F: [[round(g * 100, 4), 'multiplier_as_pct'], up ? [pct < 10 ? pct * 10 : pct / 10, 'decimal_place'] : null], says: v => `The ${c.thing} ${up ? 'grows' : 'shrinks'} by ${num(v)}% each ${c.unit}.`,
        why: `× ${g} each ${c.unit} is ${num(round(g * 100, 4))}% of the previous value.`, fix: `× ${g} keeps ${num(round(g * 100, 4))}% each ${c.unit}: a ${up ? 'gain' : 'loss'} of ${num(pct)}%.`, ask: `Percent ${up ? 'growth' : 'loss'} per ${c.unit}?` }),
      t => mk(t, { q: 'at', a: 0, T: S, F: [[v1, 'value_after_one_step'], [0, 'origin_assumed']], says: v => `At t = 0, the ${c.thing} is ${num(v)}.`,
        why: `Anything to the power 0 is 1, leaving ${S}.`, fix: `(${g})⁰ = 1, so at t = 0 it is just the ${S} in front.`, ask: 'Value at t = 0?' }),
      t => mk(t, { q: 'at', a: 1, T: v1, F: [[up ? S + pct : S - pct, 'pct_as_number'], [S, 'ignored_time']], says: v => `After 1 ${c.unit}, the ${c.thing} is ${num(v)}.`,
        why: `${S} × ${g} = ${num(v1)}.`, fix: `${S} × ${g} = ${num(v1)}: the ${num(pct)}% is taken of ${S}.`, ask: `Value after 1 ${c.unit}?` }),
      t => mk(t, { q: 'twostep', a: 2 * pct, T: up ? 'more than' : 'less than', F: [['exactly', 'linear_for_percent'], [up ? 'less than' : 'more than', 'compounding_backwards']], says: v => `Over 2 ${c.unit}s, the ${c.thing} ${up ? 'grows' : 'shrinks'} by ${v} ${num(2 * pct)}%.`,
        why: up ? `The second ${num(pct)}% is taken of a bigger amount.` : `The second ${num(pct)}% is taken of a smaller amount.`,
        fix: `Not ${num(2 * pct)}%: the second ${num(pct)}% is taken of the new, ${up ? 'bigger' : 'smaller'} amount (× ${g} twice).` }),
      t => mk(t, { q: 'mult', T: g, F: [[round(Math.abs(g - 1), 4), 'pct_of_not_off'], [S, 'swap_fee_rate']], says: v => `Each ${c.unit}, the ${c.thing} is multiplied by ${num(v)}.`,
        why: `t goes up by 1, so one more factor of ${g}.`, fix: `The number in the bracket is the multiplier per ${c.unit}: ${g}.`, ask: `Multiplier per ${c.unit}?` })].filter(Boolean);
    return item('growth', {}, ex, deal(pool));
  }

  /* ---- adv.lin_vs_exp (stage 2) ---- */
  const TWO = [
    { cap: 'Balance (R$) of two savings accounts after t years', name: 'account', unit: 'year' }, { cap: 'Followers of two channels after t months', name: 'channel', unit: 'month' }, { cap: 'Height (mm) of two crystals after t days', name: 'crystal', unit: 'day' }
  ];
  function gLinVsExp() {
    const c = pick(TWO), sr = pick([[625, 1.2], [160, 1.5], [5, 2], [80, 1.5], [10, 3], [256, 1.25], [50, 2], [16, 1.5], [20, 3], [3, 2]]), S = sr[0], r = sr[1], d = round(S * (r - 1), 4);
    const lin4 = [0, 1, 2, 3].map(t => S + d * t), exp4 = [0, 1, 2, 3].map(t => round(S * Math.pow(r, t), 4)), linA = coin(), Ln = linA ? 'A' : 'B', En = linA ? 'B' : 'A', N = cap(c.name), pct = round((r - 1) * 100, 4);
    const ex = { type: 'table', head: ['t', N + ' A', N + ' B'], rows: [0, 1, 2, 3].map(t => [t, linA ? lin4[t] : exp4[t], linA ? exp4[t] : lin4[t]]), caption: c.cap };
    const ph = pick(['add', 'mult']), fm = pick(['lin', 'exp']), formula = fm === 'lin' ? `y = ${S} + ${num(d)}t` : `y = ${S}(${r})<sup>t</sup>`;
    const e4 = round(S * Math.pow(r, 4), 4), note = `${N} ${Ln} adds ${num(d)} each ${c.unit}; ${c.name} ${En} is multiplied by ${r} each ${c.unit}.`;
    const pool = [
      t => mk(t, { q: 'pattern', a: ph, T: ph === 'add' ? Ln : En, F: [[ph === 'add' ? En : Ln, ph === 'add' ? 'linear_for_percent' : 'percent_for_linear']], says: v => (ph === 'add' ? `${N} ${v} grows by the same amount every ${c.unit}.` : `${N} ${v} is multiplied by the same number every ${c.unit}.`), why: note, fix: note }),
      t => mk(t, { q: 'model', a: formula, T: fm === 'lin' ? Ln : En, F: [[fm === 'lin' ? En : Ln, fm === 'lin' ? 'linear_for_percent' : 'percent_for_linear']], says: v => `${N} ${v} is modelled by ${formula}.`,
        why: `Check t = 2: the formula gives ${num(fm === 'lin' ? lin4[2] : exp4[2])}.`, fix: `Check t = 2: the formula gives ${num(fm === 'lin' ? lin4[2] : exp4[2])}, which is ${c.name} ${fm === 'lin' ? Ln : En}.` }),
      t => mk(t, { q: 'next', a: En, T: e4, F: [[round(exp4[3] + (exp4[3] - exp4[2]), 4), 'linear_for_percent']], says: v => `At t = 4, ${c.name} ${En} reaches ${num(v)}.`,
        why: `${num(exp4[3])} × ${r} = ${num(e4)}.`, fix: `It multiplies by ${r} each ${c.unit}: ${num(exp4[3])} × ${r} = ${num(e4)}.`, ask: `${N} ${En} at t = 4?` }),
      t => mk(t, { q: 'next', a: Ln, T: S + 4 * d, F: [[round(lin4[3] * r, 4), 'percent_for_linear']], says: v => `At t = 4, ${c.name} ${Ln} reaches ${num(v)}.`,
        why: `${num(lin4[3])} + ${num(d)} = ${num(S + 4 * d)}.`, fix: `It adds ${num(d)} each ${c.unit}: ${num(lin4[3])} + ${num(d)} = ${num(S + 4 * d)}.`, ask: `${N} ${Ln} at t = 4?` }),
      t => mk(t, { q: 'pct', a: En, T: pct, F: [[round(r * 100, 4), 'multiplier_as_pct'], [d, 'amount_as_percent']], says: v => `${N} ${En} grows by ${num(v)}% every ${c.unit}.`,
        why: `Each value is ${r} times the one before: +${num(pct)}%.`, fix: `Each value is ${r} × the one before: a growth of ${num(pct)}% per ${c.unit}.`, ask: `Percent growth per ${c.unit}?` }),
      t => mk(t, { q: 'gain', a: En, T: round(exp4[3] - exp4[2], 4), F: [[d, 'linear_for_percent']], says: v => `From t = 2 to t = 3, ${c.name} ${En} gains ${num(v)}.`,
        why: `${num(exp4[3])} − ${num(exp4[2])} = ${num(round(exp4[3] - exp4[2], 4))}.`, fix: `Read the table: ${num(exp4[3])} − ${num(exp4[2])} = ${num(round(exp4[3] - exp4[2], 4))}. Its gains keep growing.`, ask: 'Gain from t = 2 to t = 3?' })];
    return item('lin_vs_exp', {}, ex, deal(pool));
  }

  C('adv.fn_not_linear', [{ tier: 1, gen: gSplitPlus }, { tier: 1, gen: gSplitScale }, { tier: 2, gen: gSplitNeg }, { tier: 2, gen: gFnTable }]);
  C('geo.trig_ratio', [{ tier: 1, gen: gTrigTri }]);
  C('adv.diff_squares', [{ tier: 1, gen: gDiffSquares }, { tier: 2, gen: gDiffSquaresRev }]);
  C('adv.expand_middle', [{ tier: 1, gen: gExpand }, { tier: 2, gen: gExpandSquare }]);
  C('adv.exp_product', [{ tier: 1, gen: gExpLaws }]);
  C('adv.zero_product', [{ tier: 1, gen: gRootFactor }, { tier: 2, gen: gRootsToEq }, { tier: 3, gen: gZeroX }]);
  C('adv.zero_only', [{ tier: 1, gen: gZeroOnly }]);
  C('adv.vertex_form', [{ tier: 1, gen: gVertexForm }, { tier: 2, gen: gVertexGraph }]);
  C('adv.abs_eq', [{ tier: 1, gen: gAbsEq }]);
  C('adv.growth_rate', [{ tier: 1, gen: gGrowth }]);
  C('adv.lin_vs_exp', [{ tier: 1, gen: gLinVsExp }]);

  /* ============================================================ NEW TABLES (stage 1) ============================================================ */

  /* a rational slope as [numerator, denominator] and the right side of y = mx + c with a stacked fraction */
  const ratND = m => { for (let d = 1; d <= 12; d++) { const n = m * d; if (Math.abs(n - Math.round(n)) < 1e-9) return [Math.round(n), d]; } return [m, 1]; };
  const lineRhs = (m, c) => { const nd = ratND(m), n = nd[0], d = nd[1]; return d === 1 ? lin(n, c) : (n < 0 ? '−' : '') + frac(Math.abs(n), d) + 'x' + signed(c); };

  /* ---- alg.graph_to_eq: slope and intercept read off a drawn line ---- */
  function gGraphToEq() {
    const P = until(() => { const sl = pick([[1, 1], [2, 1], [3, 1], [-1, 1], [-2, 1], [-3, 1], [1, 2], [-1, 2], [3, 2], [-3, 2], [2, 3], [-2, 3]]); return { p: sl[0], q: sl[1], c: nz(-4, 4) }; },
      v => { const m = v.p / v.q, xi = -v.c / m; return Math.abs(xi - v.c) > 1e-9 && Math.abs(m - v.c) > 1e-9 && Math.abs(1 / m - m) > 1e-9; }, { p: 2, q: 1, c: -3 });
    const p = P.p, q = P.q, c = P.c, m = p / q, xi = -c / m, f = x => m * x + c, on = (x, y) => Math.abs(f(x) - y) < 1e-9;
    const lat = []; for (let x = -6; x <= 6; x++) if (x !== 0 && Number.isInteger(round(f(x), 9)) && Math.abs(f(x)) <= 6) lat.push(x);
    const x0 = pick(lat), y0 = f(x0);
    const ex = { type: 'graph', x: [-6, 6], y: [-6, 6], curves: [{ fn: f, label: 'y = f(x)' }] };
    const ptF = [[[y0, x0], 'coords_swapped'], [[x0, round(c + x0 / m, 6)], 'slope_upside_down'], [[x0, round(c - m * x0, 6)], 'slope_sign']].filter(w => !on(w[0][0], w[0][1]) && Number.isInteger(w[0][1]) && Math.abs(w[0][1]) <= 9);
    const run = `${q === 1 ? 'every 1' : q} across, ${Math.abs(p)} ${p > 0 ? 'up' : 'down'}`;
    const pool = [
      t => mk(t, { q: 'slope', T: m, F: [Math.abs(p) !== q ? [1 / m, 'slope_upside_down'] : null, [-m, 'slope_sign']], says: v => `The slope of the line is ${rat(v)}.`,
        why: `From any point on it: ${run}.`, fix: `Rise over run: ${run}, so the slope is ${rat(m)}.`, ask: 'Type the slope', frac: true }),
      t => mk(t, { q: 'icpt', T: c, F: [[xi, 'intercepts_swapped'], [-c, 'sign_flip']], says: v => `The line crosses the y-axis at (0, ${rat(v)}).`,
        why: `At x = 0 the line is at height ${num(c)}.`, fix: `The y-axis is x = 0: the line is at height ${num(c)} there. (${rat(xi)} is where it meets the x-axis.)`, ask: 'Type the y-intercept', frac: true }),
      t => mk(t, { q: 'eqn', T: 'y = ' + lineRhs(m, c), F: [Math.abs(p) !== q ? ['y = ' + lineRhs(1 / m, c), 'slope_upside_down'] : null, ['y = ' + lineRhs(-m, c), 'slope_sign'], Number.isInteger(m) && Math.abs(c) <= 3 ? ['y = ' + lineRhs(c, m), 'swap_fee_rate'] : null],
        says: v => `An equation of the line is ${v}.`, why: `Slope ${rat(m)} (${run}), y-intercept ${num(c)}.`, fix: `Slope ${rat(m)} (${run}) and y-intercept ${num(c)}: y = ${lineRhs(m, c)}.`,
        repair: (w, e) => (e === 'swap_fee_rate' ? { prompt: 'Type the y-intercept', v: c, fv: m } : { prompt: 'Type the slope', v: m, fv: e === 'slope_sign' ? -m : 1 / m, show: rat(m) }) }),
      t => mk(t, { q: 'point', T: [x0, y0], F: ptF, says: v => `The point (${num(v[0])}, ${num(v[1])}) is on the line.`,
        why: `Above x = ${num(x0)} the line is at height ${num(y0)}.`, fix: (T, w) => `Above x = ${num(w[0])} the line is at height ${rat(f(w[0]))}, not ${num(w[1])}.`,
        repair: w => ({ prompt: `Height of the line at x = ${num(w[0])}?`, v: f(w[0]), fv: w[1], show: rat(f(w[0])) }) })];
    return item('graph_to_eq', { p, q, c }, ex, deal(pool));
  }

  /* ---- alg.ineq_2var: is a point in the region? ---- */
  function gIneq2Var() {
    const m = nz(-3, 3), b = ri(-5, 5), rel = pick(['<', '>', '≤', '≥']), back = MP.rand() < 0.35, R = lin(m, b);
    const strict = rel === '<' || rel === '>', below = rel === '<' || rel === '≤', sideErr = back ? 'read_sign_backwards' : 'wrong_side';
    const holds = (x, y) => { const d = y - (m * x + b); return rel === '<' ? d < 0 : rel === '>' ? d > 0 : rel === '≤' ? d <= 0 : d >= 0; };
    const ex = { type: 'expr', html: back ? `${R} ${FLIP[rel]} y` : `y ${rel} ${R}` };
    const x0 = ri(-3, 3), d = ri(1, 4), yb = m * x0 + b, yin = yb + (below ? -d : d), yout = yb + (below ? d : -d);
    const onEdge = !strict && coin(), T = onEdge ? [x0, yb] : [x0, yin];
    const F0 = [[[x0, yout], sideErr], [[x0, yout], sideErr], strict ? [[x0, yb], 'boundary_included'] : null, holds(T[1], T[0]) ? null : [[T[1], T[0]], 'coords_swapped']];
    const zero = holds(0, 0) ? 'inside' : 'outside', side = below ? 'below' : 'above';
    const sideNote = `${back ? 'Read it as y ' + rel + ' ' + R + ': ' : ''}y ${below ? 'smaller' : 'bigger'} than the line means ${side} it.`;
    const pool = [
      t => mk(t, { q: 'sat', T, F: F0, says: v => `(${num(v[0])}, ${num(v[1])}) is a solution of the inequality.`,
        why: `At x = ${num(T[0])} the line is at ${num(yb)}, and ${num(T[1])} ${rel} ${num(yb)}${back ? ' (y is on the right)' : ''}.`,
        fix: (Tv, w) => `At x = ${num(w[0])}, ${R} = ${num(m * w[0] + b)}; y = ${num(w[1])} does not make "y ${rel} ${num(m * w[0] + b)}" true.`,
        repair: w => ({ prompt: `Value of ${R} at x = ${num(w[0])}?`, v: m * w[0] + b }) }),
      t => mk(t, { q: 'origin', T: zero, F: [[zero === 'inside' ? 'outside' : 'inside', b === 0 ? (strict ? 'boundary_included' : 'boundary_excluded') : sideErr]], says: v => `The point (0, 0) lies ${v} the solution region.`,
        why: `Put in x = 0, y = 0: is 0 ${rel} ${num(b)}? ${zero === 'inside' ? 'Yes' : 'No'}.`, fix: `Put in x = 0, y = 0: "0 ${rel} ${num(b)}" is ${zero === 'inside' ? 'true' : 'false'}.`,
        repair: () => ({ prompt: `Value of ${R} at x = 0?`, v: b }) }),
      t => mk(t, { q: 'side', T: side, F: [[below ? 'above' : 'below', sideErr]], says: v => `The solutions lie ${v} the line y = ${R}.`,
        why: sideNote, fix: sideNote, locate: () => ({ prompt: 'Where are the solutions?', parts: [{ id: 'a', html: 'above the line' }, { id: 'b', html: 'below the line' }, { id: 'c', html: 'only on the line' }], good: below ? 'b' : 'a' }) }),
      t => mk(t, { q: 'edge', T: strict ? 'dashed' : 'solid', F: [[strict ? 'solid' : 'dashed', strict ? 'boundary_included' : 'boundary_excluded']], says: v => `Graphed, the boundary y = ${R} is a ${v} line.`,
        why: strict ? `${rel} does not allow equality: draw the line dashed.` : `${rel} allows equality: draw the line solid.`, fix: `On the line both sides are equal, and ${rel} ${strict ? 'does not allow' : 'allows'} equality.`,
        locate: () => ({ prompt: 'How is the boundary drawn?', parts: [{ id: 'a', html: 'solid' }, { id: 'b', html: 'dashed' }, { id: 'c', html: 'not drawn' }], good: strict ? 'b' : 'a' }) })];
    return item('ineq_2var', { m, b, rel }, ex, deal(pool));
  }

  /* ---- alg.rearrange (work): make a letter the subject; one bad step ----
     Each formula: the correct lines, and bad lines {i, line, err, fix, carry?}: carry = what the later lines become when
     the slip is carried through. A healed working keeps the later lines right. */
  const REARR = [
    { f: 'v = u + at', t: 't', T: 't = ' + frac('v − u', 'a'), lines: ['v − u = at', 't = ' + frac('v − u', 'a')], vals: () => { const a = ri(2, 6), t = ri(2, 9), u = ri(1, 12); return { v: u + a * t, u, a }; },
      bad: [{ i: 0, line: 'v + u = at', err: 'sign_flip', carry: 't = ' + frac('v + u', 'a'), fix: 'Line 1: to move u across, subtract it from both sides: v − u = at.' },
        { i: 1, line: 't = v − ' + frac('u', 'a'), err: 'divided_one_term', fix: 'Line 2: divide all of v − u by a, not only the u.' },
        { i: 1, line: 't = a(v − u)', err: 'multiplied_not_divided', fix: 'Line 2: at means a × t, so undo it by dividing by a.' }] },
    { f: 'P = 2l + 2w', t: 'w', T: 'w = ' + frac('P − 2l', 2), lines: ['P − 2l = 2w', 'w = ' + frac('P − 2l', 2)], vals: () => { const l = ri(3, 12), w = ri(2, 9); return { P: 2 * l + 2 * w, l }; },
      bad: [{ i: 0, line: 'P + 2l = 2w', err: 'sign_flip', carry: 'w = ' + frac('P + 2l', 2), fix: 'Line 1: to move 2l across, subtract it: P − 2l = 2w.' },
        { i: 1, line: 'w = P − ' + frac('2l', 2), err: 'divided_one_term', fix: 'Line 2: divide all of P − 2l by 2, not only the 2l.' },
        { i: 1, line: 'w = 2(P − 2l)', err: 'multiplied_not_divided', fix: 'Line 2: 2w means 2 × w, so undo it by dividing by 2.' }] },
    { f: 'y = mx + c', t: 'x', T: 'x = ' + frac('y − c', 'm'), lines: ['y − c = mx', 'x = ' + frac('y − c', 'm')], vals: () => { const m = ri(2, 6), x = ri(2, 9), c = ri(1, 12); return { y: m * x + c, m, c }; },
      bad: [{ i: 0, line: 'y + c = mx', err: 'sign_flip', carry: 'x = ' + frac('y + c', 'm'), fix: 'Line 1: to move c across, subtract it: y − c = mx.' },
        { i: 1, line: 'x = y − ' + frac('c', 'm'), err: 'divided_one_term', fix: 'Line 2: divide all of y − c by m, not only the c.' },
        { i: 1, line: 'x = m(y − c)', err: 'multiplied_not_divided', fix: 'Line 2: mx means m × x, so undo it by dividing by m.' }] },
    { f: 'A = ' + frac('bh', 2), t: 'h', T: 'h = ' + frac('2A', 'b'), lines: ['2A = bh', 'h = ' + frac('2A', 'b')], vals: () => { const b = ri(2, 8), h = 2 * ri(1, 6); return { A: b * h / 2, b }; },
      bad: [{ i: 0, line: frac('A', 2) + ' = bh', err: 'halved_not_doubled', carry: 'h = ' + frac('A', '2b'), fix: 'Line 1: undo "÷ 2" by multiplying both sides by 2: 2A = bh.' },
        { i: 1, line: 'h = 2Ab', err: 'multiplied_not_divided', fix: 'Line 2: bh means b × h, so undo it by dividing by b.' },
        { i: 1, line: 'h = ' + frac('b', '2A'), err: 'fraction_upside_down', fix: 'Line 2: dividing 2A = bh by b gives h = 2A ÷ b, not b ÷ 2A.' }] },
    { f: 'V = lwh', t: 'h', T: 'h = ' + frac('V', 'lw'), lines: [frac('V', 'l') + ' = wh', 'h = ' + frac('V', 'lw')], vals: () => { const l = ri(2, 5), w = ri(2, 5), h = ri(2, 6); return { V: l * w * h, l, w }; },
      bad: [{ i: 0, line: 'V − l = wh', err: 'subtracted_not_divided', carry: 'h = ' + frac('V − l', 'w'), fix: 'Line 1: l multiplies, so undo it by dividing: V ÷ l = wh.' },
        { i: 1, line: 'h = ' + frac('Vw', 'l'), err: 'multiplied_not_divided', fix: 'Line 2: wh means w × h, so divide by w as well: h = V ÷ (lw).' }] },
    { f: 'S = 180(n − 2)', t: 'n', T: 'n = ' + frac('S', 180) + ' + 2', lines: [frac('S', 180) + ' = n − 2', 'n = ' + frac('S', 180) + ' + 2'], vals: () => ({ S: 180 * (ri(3, 12) - 2) }),
      bad: [{ i: 0, line: 'S − 180 = n − 2', err: 'subtracted_not_divided', carry: 'n = S − 178', fix: 'Line 1: 180 multiplies the bracket, so divide by 180: S ÷ 180 = n − 2.' },
        { i: 1, line: 'n = ' + frac('S', 180) + ' − 2', err: 'sign_flip', fix: 'Line 2: to move the − 2 across, add 2: n = S ÷ 180 + 2.' }] }
  ];
  function gRearrange() {
    const honest = tr(), healed = !honest && coin(), Fm = pick(REARR);
    const opts = Fm.bad.filter(b => (healed ? b.i < Fm.lines.length - 1 : true)), bd = honest ? null : pick(opts.length ? opts : Fm.bad);
    let lines = Fm.lines.slice(), bad = -1;
    if (bd) { lines[bd.i] = bd.line; bad = bd.i; if (!healed && bd.carry && bd.i < lines.length - 1) lines[lines.length - 1] = bd.carry; }
    const last = lines[lines.length - 1], sound = last === Fm.T;
    const vals = Fm.vals(), names = Object.keys(vals), list = names.map(k => `${k} = ${big(vals[k])}`), given = list.slice(0, -1).join(', ') + (list.length > 1 ? ' and ' : '') + list[list.length - 1], givenC = list.join(', ');
    /* the target's value, from the correct last line and from each wrong one, by substituting the values */
    const sub = (html, env) => { const s = html.replace(/<span class="frac"><span>(.*?)<\/span><span>(.*?)<\/span><\/span>/g, '(($1)/($2))').replace(/−/g, '-').replace(/^.*?= /, '').replace(/(\d)([a-zA-Z(])/g, '$1*$2').replace(/([a-zA-Z)])(?=[a-zA-Z(])/g, '$1*');
      const js = s.replace(/[a-zA-Z]/g, ch => '(' + env[ch] + ')'); return evalArith(js); };
    const Tv = sub(Fm.T, vals), wrongVals = Fm.bad.map(b => [sub(b.carry || b.line, vals), b.err]).filter(w => isFinite(w[0]));
    const ex = { type: 'work', title: `Make ${Fm.t} the subject of ${Fm.f}.`, lines };
    const claims = [everyLine(honest, bad, bd ? bd.err : '', bd ? bd.fix : '', `Each line undoes one operation on both sides, last operation first.`)].concat(shuffle([
      t => mk(t, { q: 'ans', T: Fm.T, F: withWorking(Fm.bad.map(b => [b.carry || b.line, b.err]).filter(w => w[0].indexOf(Fm.t + ' =') === 0), sound, last, bd ? bd.err : ''), says: v => `The correct result is ${v}.`,
        why: `Check with numbers: ${given} gives ${Fm.t} = ${rat(Tv)} in the original too.`, fix: `Undo the operations in reverse order: ${Fm.T}.`,
        repair: () => ({ prompt: `With ${given}, ${Fm.t} = ?`, v: Tv, show: rat(Tv) }) }),
      t => mk(t, { q: 'value', a: vals, T: Tv, F: wrongVals, says: v => `${Fm.t} = ${rat(v)} when ${givenC}.`,
        why: `Put the numbers into ${Fm.f}: it balances with ${Fm.t} = ${rat(Tv)}.`, fix: `Put the numbers into the original ${Fm.f}: only ${Fm.t} = ${rat(Tv)} balances it.`, ask: `Type the value of ${Fm.t}`, frac: true })
    ]).map(f => f(tr())));
    return item('rearrange', { f: Fm.f, t: Fm.t }, ex, claims);
  }
  /* + − × ÷ and brackets on plain numbers (for the substitution above); no eval */
  function evalArith(src) {
    const toks = src.match(/\d+(?:\.\d+)?|[-+*/()]/g) || []; let i = 0;
    const ex = () => { let v = te(); while (toks[i] === '+' || toks[i] === '-') { const o = toks[i++], w = te(); v = o === '+' ? v + w : v - w; } return v; };
    const te = () => { let v = un(); while (toks[i] === '*' || toks[i] === '/') { const o = toks[i++], w = un(); v = o === '*' ? v * w : v / w; } return v; };
    const un = () => { if (toks[i] === '-') { i++; return -un(); } if (toks[i] === '(') { i++; const v = ex(); i++; return v; } return Number(toks[i++]); };
    return ex();
  }

  /* ---- adv.equiv_poly: expand each product, then collect ---- */
  function gEquivPoly() {
    const kind = pick(['sub', 'sub', 'prod']);
    let html, A, Bc, Cc, wrongs;
    do if (kind === 'sub') {
      const k = pick([2, 3, 4]), p = nz(-6, 6), q = nz(-9, 9), r = pick([1, 2, 3, k]), s2 = nz(-6, 6), u = nz(-9, 9);
      html = `${k}(${poly(1, p, q)}) − (${poly(r, s2, u)})`; A = k - r; Bc = k * p - s2; Cc = k * q - u;
      wrongs = [[poly(A, k * p + s2, k * q + u), 'minus_first_term_only'], [poly(A, p - s2, q - u), 'distribute_first_only']];
    } else {
      const a = nz(-7, 7), b = nz(-7, 7), c = nz(-7, 7), k = pick([1, 1, 2]);
      html = `${fac(-a)}${fac(-b)} − ${k === 1 ? '' : k}x${fac(-c)}`; A = 1 - k; Bc = a + b - k * c; Cc = a * b;
      wrongs = [[poly(A, a + b + k * c, a * b), 'minus_first_term_only'], [poly(-k, -k * c, a * b), 'forgot_middle'], [poly(1 + k, a + b + k * c, a * b), 'sign_flip']];
    } while (A === 0 && Bc === 0);                                   // never a bare number
    const T = poly(A, Bc, Cc), deg = A === 0 ? 'linear' : 'quadratic';
    const ex = { type: 'expr', html, note: 'Simplify' };
    const MSG = { minus_first_term_only: 'The minus multiplies every term of the bracket after it', distribute_first_only: 'The number in front multiplies every term in its bracket',
      forgot_middle: 'The two brackets give a middle x term', sign_flip: 'A sign went wrong' };
    const why1 = (list, end) => (Tv, w) => { const e = (list.find(x => same(x[0], w)) || [])[1]; return `${MSG[e] || 'Expand, then collect'}: ${end}.`; };
    const Fx = wrongs.map(w => [coefOf(w[0], 1), w[1]]).concat(Bc ? [[-Bc, 'sign_flip']] : []), F0 = wrongs.map(w => [coefOf(w[0], 0), w[1]]).concat([[-Cc, 'sign_flip']]);
    const pool = [
      t => mk(t, { q: 'expr', T, F: wrongs, says: v => `It simplifies to ${v}.`,
        why: `Expand each part, then collect: ${T}.`, fix: why1(wrongs, T),
        repair: () => ({ prompt: 'Coefficient of x after simplifying?', v: Bc }) }),
      t => mk(t, { q: 'coef', a: 1, T: Bc, F: Fx,
        says: v => `After simplifying, the coefficient of x is ${num(v)}.`, why: `Collect the x terms: ${Bc ? terms([[Bc, 'x']]) : 'they cancel'}.`, fix: why1(Fx, `the x terms collect to ${Bc ? terms([[Bc, 'x']]) : '0'}`), ask: 'Coefficient of x?' }),
      t => mk(t, { q: 'coef', a: 0, T: Cc, F: F0, says: v => `After simplifying, the constant term is ${num(v)}.`,
        why: `Collect the numbers: ${num(Cc)}.`, fix: why1(F0, `the constant is ${num(Cc)}`), ask: 'Constant term?' }),
      t => mk(t, { q: 'degree', T: deg, F: [[deg === 'linear' ? 'quadratic' : 'linear', deg === 'linear' ? 'missed_cancel' : 'false_cancel']], says: v => `It simplifies to a ${v} expression.`,
        why: A === 0 ? `The x² terms cancel, leaving ${T}.` : `The x² terms leave ${terms([[A, 'x²']])}.`, fix: A === 0 ? `The x² terms cancel: ${T} has no x².` : `The x² terms do not cancel: ${terms([[A, 'x²']])} is left.`,
        locate: () => ({ prompt: 'What does it simplify to?', parts: [{ id: 'l', html: 'linear' }, { id: 'q', html: 'quadratic' }, { id: 'c', html: 'a number' }], good: deg === 'linear' ? 'l' : 'q' }) })];
    return item('equiv_poly', { kind }, ex, deal(pool));
  }
  /* coefficient of x^k read back from a poly() string built in this file */
  function coefOf(html, k) {
    const s = String(html).replace(/−/g, '-').replace(/\s+/g, ''), re = /([+-]?\d*)(x²|x)?/g; let m, out = 0;
    while ((m = re.exec(s)) && m[0] !== '') { const pw = m[2] === 'x²' ? 2 : m[2] === 'x' ? 1 : 0, c = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]); if (pw === k) out += c; }
    return out;
  }

  /* ---- adv.rational_expr: same denominator first, then add the tops ---- */
  function gRationalExpr() {
    const kind = pick(['xc', 'xc', 'num']);
    if (kind === 'xc') {
      const a = ri(1, 6), b = pick([1, 2, 3, 4, 5, 6].filter(v => v !== a)), c = ri(2, 5), minus = coin(), sg = minus ? -1 : 1, n = pick([1, 2, 3]);
      const html = frac(a, 'x') + (minus ? ' − ' : ' + ') + frac(b, 'x + ' + c), E = x => a / x + sg * b / (x + c), D = `x(x + ${c})`;
      const T = frac(lin(a + sg * b, a * c), D), top = num(a + sg * b), naive = x => (a + sg * b) / (2 * x + c);
      const pool = [
        t => mk(t, { q: 'sum', T, F: [[frac(top, '2x + ' + c), 'add_tops_and_bottoms'], [frac(top, D), 'tops_not_scaled']], says: v => `It can be written as ${v}.`,
          why: `Over ${D}: ${a}(x + ${c}) ${minus ? '−' : '+'} ${terms([[b, 'x']])} = ${lin(a + sg * b, a * c)}.`, fix: (Tv, w) => `Tops and bottoms do not add: rewrite both over ${D}, scaling each top. Top: ${lin(a + sg * b, a * c)}.`,
          repair: () => ({ prompt: `Its value at x = ${n}?`, v: E(n), show: rat(E(n)) }) }),
        t => mk(t, { q: 'value', a: n, T: E(n), F: [[naive(n), 'add_tops_and_bottoms']], says: v => `When x = ${n}, it equals ${rat(v)}.`,
          why: `${frac(a, n)} ${minus ? '−' : '+'} ${frac(b, n + c)} = ${rat(E(n))}.`, fix: `Put x = ${n} into each fraction: ${a}/${n} ${minus ? '−' : '+'} ${b}/${n + c} = ${rat(E(n))}.`, ask: `Value at x = ${n}?`, frac: true }),
        t => mk(t, { q: 'over', T: D, F: [['2x + ' + c, 'added_denominators'], ['x + ' + c, 'one_denominator_only']], says: v => `Over a common denominator, the denominator is ${v}.`,
          why: `Each fraction is scaled up to ${D}.`, fix: `The denominators multiply, they do not add: x and x + ${c} give ${D}.`,
          locate: () => ({ prompt: 'Tap the common denominator', parts: shuffle([{ id: 'a', html: D }, { id: 'b', html: '2x + ' + c }, { id: 'c', html: 'x + ' + c }]), good: 'a' }) }),
        t => mk(t, { q: 'undef', T: -c, F: [[c, 'sign_flip']], says: v => `A denominator equals 0 when x = ${num(v)}.`,
          why: `There the bottom x + ${c} is 0.`, fix: `x + ${c} = 0 when x = −${c}: that bottom is 0 there (and x = 0 for the other).`, ask: 'Negative x where a denominator is 0?' })];
      return item('rational_expr', { kind }, { type: 'expr', html }, deal(pool));
    }
    const ab = pick([[2, 3], [3, 4], [2, 5], [4, 6], [3, 5], [6, 9], [4, 10], [2, 7], [3, 6]]), a = ab[0], b = ab[1], L = a * b / gcd(a, b), k = L / a + L / b, n = pick([2, 3, 4, 6, 12]);
    const html = frac('x', a) + ' + ' + frac('x', b), T = frac(k === 1 ? 'x' : k + 'x', L);
    const pool = [
      t => mk(t, { q: 'sum', T, F: [[frac('2x', a + b), 'add_tops_and_bottoms'], [frac('x', a + b), 'added_denominators']], says: v => `It can be written as ${v}.`,
        why: `Over ${L}: ${frac(terms([[L / a, 'x']]), L)} + ${frac(terms([[L / b, 'x']]), L)}.`, fix: `Tops and bottoms do not add: over ${L} it is ${terms([[L / a, 'x'], [L / b, 'x']])}, so ${terms([[k, 'x']])} on top.`,
        repair: () => ({ prompt: `Its value at x = ${n}?`, v: n / a + n / b, show: rat(n / a + n / b) }) }),
      t => mk(t, { q: 'value', a: n, T: n / a + n / b, F: [[2 * n / (a + b), 'add_tops_and_bottoms']], says: v => `When x = ${n}, it equals ${rat(v)}.`,
        why: `${n}/${a} + ${n}/${b} = ${rat(n / a + n / b)}.`, fix: `Put x = ${n} into each fraction: ${n}/${a} + ${n}/${b} = ${rat(n / a + n / b)}.`, ask: `Value at x = ${n}?`, frac: true }),
      t => mk(t, { q: 'overn', T: L, F: [(a + b) % a || (a + b) % b ? [a + b, 'added_denominators'] : null, L !== a * b ? null : null].filter(Boolean), says: v => `To add them, write both over ${v}.`,
        why: `${L} is the smallest number both ${a} and ${b} go into.`, fix: `Use a number both bottoms divide: ${L}, not ${a} + ${b}.`, ask: 'Lowest common denominator?' })];
    return item('rational_expr', { kind }, { type: 'expr', html }, deal(pool));
  }

  /* ---- adv.quad_words: which equation models the story ---- */
  function gQuadWords() {
    const kind = pick(['plus', 'plus', 'consec', 'times']);
    let w, d = 1, k = 1, A, html, T, F0, other, P, extra;
    if (kind === 'plus') {
      d = ri(2, 7); w = ri(3, 12); A = w * (w + d); other = -(w + d);
      html = `A rectangle is ${B(d + ' cm')} longer than it is wide.<br>Its area is ${B(A + ' cm²')}.<br>Let x be its width in cm.`;
      T = `x(x + ${d}) = ${A}`; F0 = [[`2x + ${d} = ${A}`, 'added_not_multiplied'], [`x² + ${d} = ${A}`, 'added_after_squaring'], [`4x + ${2 * d} = ${A}`, 'perimeter_for_area']];
      P = 2 * (2 * w + d); extra = t => mk(t, { q: 'perim', T: P, F: [[2 * w + d, 'half_perimeter'], [A, 'area_for_perimeter']], says: v => `The rectangle's perimeter is ${v} cm.`,
        why: `Width ${w}, length ${w + d}: 2 × (${w} + ${w + d}) = ${P}.`, fix: `All four sides: 2 × (${w} + ${w + d}) = ${P} cm.`, ask: 'Perimeter (cm)?' });
    } else if (kind === 'consec') {
      w = ri(4, 15); A = w * (w + 1); other = -(w + 1);
      html = `Two consecutive positive integers multiply to ${B(A)}.<br>Let x be the smaller one.`;
      T = `x(x + 1) = ${A}`; F0 = [[`x + (x + 1) = ${A}`, 'added_not_multiplied'], [`x² + 1 = ${A}`, 'added_after_squaring'], [`x · 2x = ${A}`, 'consecutive_as_double']];
      extra = t => mk(t, { q: 'sum', T: 2 * w + 1, F: [[A, 'product_for_sum'], [2 * w, 'forgot_the_one']], says: v => `The two integers add up to ${v}.`,
        why: `They are ${w} and ${w + 1}.`, fix: `${w} × ${w + 1} = ${A}, so they are ${w} and ${w + 1}: sum ${2 * w + 1}.`, ask: 'Sum of the two integers?' });
    } else {
      k = ri(2, 4); w = ri(2, 9); A = k * w * w; other = -w;
      html = `A rectangle's length is ${B(k + ' times')} its width.<br>Its area is ${B(A + ' cm²')}.<br>Let x be its width in cm.`;
      T = `${k}x² = ${A}`; F0 = [[`x + ${k}x = ${A}`, 'added_not_multiplied'], [`(${k}x)² = ${A}`, 'squared_whole_length'], [`${k}x = ${A}`, 'forgot_width']];
      P = 2 * (w + k * w); extra = t => mk(t, { q: 'perim', T: P, F: [[w + k * w, 'half_perimeter'], [A, 'area_for_perimeter']], says: v => `The rectangle's perimeter is ${v} cm.`,
        why: `Width ${w}, length ${k * w}: 2 × (${w} + ${k * w}) = ${P}.`, fix: `All four sides: 2 × (${w} + ${k * w}) = ${P} cm.`, ask: 'Perimeter (cm)?' });
    }
    const what = kind === 'consec' ? 'smaller integer' : 'width';
    const pool = [
      t => mk(t, { q: 'model', T, F: F0, says: v => `The equation ${v} models the story.`,
        why: kind === 'times' ? `Width x, length ${k}x: area x · ${k}x = ${k}x².` : `The two numbers are x and x + ${d}: multiply them for the ${kind === 'consec' ? 'product' : 'area'}.`,
        fix: kind === 'times' ? `Area is width × length: x · ${k}x = ${A}, so ${T}.` : `Write both from x (x and x + ${d}), then multiply: ${T}.`,
        repair: () => ({ prompt: `Type the ${what}`, v: w }) }),
      t => mk(t, { q: 'width', T: w, F: kind === 'times' ? [[k * w, 'answered_other_side'], [A / k, 'forgot_to_root']] : [[w + d, 'answered_other_side'], [Math.round(Math.sqrt(A)), 'square_root_guess']], says: v => `The ${what} is ${v}.`,
        why: kind === 'times' ? `${k} × ${w}² = ${A}.` : `${w} × ${w + d} = ${A}.`, fix: kind === 'times' ? `Solve ${T}: x² = ${w * w}, so the width is ${w}.` : `Solve ${T}: ${w} × ${w + d} = ${A}, so x = ${w}.`, ask: `Type the ${what}` }),
      t => mk(t, { q: 'negroot', T: other, F: [[w, 'rejected_good_root'], kind === 'times' ? null : [-w, 'sign_flip']], says: v => `x = ${num(v)} is the root to reject.`,
        why: `It makes the equation true, but a ${what} cannot be negative.`, fix: (Tv, w2) => (w2 > 0 ? `x = ${w} can be the ${what}; the root to throw away is ${num(other)}.` : `Put x = ${num(w2)} in: it does not make ${T} true.`),
        repair: () => ({ prompt: `Type the root that can be the ${what}`, v: w }) }),
      extra];
    return item('quad_words', { kind }, { type: 'text', html }, deal(pool));
  }

  /* ---- psd.prob_table: P(row | column) uses the column total ---- */
  const PT = [
    { rows: ['Year 10', 'Year 11'], cols: ['Bus', 'Walk'], colTitle: 'Gets to school by', rowEv: ['Year 10', 'Year 11'], colEv: ['bus', 'walks'], pick: 'student', colIf: ['If the student takes the bus', 'If the student walks'], rowIf: ['If the student is in Year 10', 'If the student is in Year 11'] },
    { rows: ['Morning', 'Evening'], cols: ['Tea', 'Coffee'], colTitle: 'Drink ordered', rowEv: ['morning', 'evening'], colEv: ['tea', 'coffee'], pick: 'order', colIf: ['If the order is for tea', 'If the order is for coffee'], rowIf: ['If the order came in the morning', 'If the order came in the evening'] },
    { rows: ['Dogs', 'Cats'], cols: ['Adopted', 'Waiting'], colTitle: 'Shelter animals', rowEv: ['dog', 'cat'], colEv: ['adopted', 'waiting'], pick: 'animal', colIf: ['If the animal was adopted', 'If the animal is waiting'], rowIf: ['If the animal is a dog', 'If the animal is a cat'] }
  ];
  function gProbTable() {
    const c = pick(PT), d = twData(), cells = d.cells, R = d.R, Cs = d.Cs, G = d.G;
    const ex = { type: 'twoway', rowLabels: c.rows, colLabels: c.cols, cells, colTitle: c.colTitle, totals: true, note: `One ${c.pick} is chosen at random.` };
    const ij = () => [ri(0, 1), ri(0, 1)], Q = [ij(), ij(), ij(), ij()], fr = v => v[0] + '/' + v[1];
    const rep = v => w => ({ prompt: 'Type the correct probability', v: v[0] / v[1], fv: w[0] / w[1], show: v[0] + '/' + v[1] });
    const pool = [
      t => { const i = Q[0][0], j = Q[0][1], x = cells[i][j], T = [x, Cs[j]]; return mk(t, { q: 'colcond', ratio: true, a: Q[0], T, F: [[[x, R[i]], 'wrong_given'], [[x, G], 'wrong_denominator']], says: v => `${c.colIf[j]}, P(${c.rowEv[i]}) = ${fr(v)}.`,
        why: `The "if" keeps only the ${c.cols[j]} column: ${Cs[j]} in all.`, fix: `The "if" picks the group chosen from: the ${c.cols[j]} column, ${Cs[j]}.`, repair: rep(T) }); },
      t => { const i = Q[1][0], j = Q[1][1], x = cells[i][j], T = [x, R[i]]; return mk(t, { q: 'rowcond', ratio: true, a: Q[1], T, F: [[[x, Cs[j]], 'wrong_given'], [[x, G], 'wrong_denominator']], says: v => `${c.rowIf[i]}, P(${c.colEv[j]}) = ${fr(v)}.`,
        why: `The "if" keeps only the ${c.rows[i]} row: ${R[i]} in all.`, fix: `The "if" picks the ${c.rows[i]} row, so its total, ${R[i]}, is the denominator.`, repair: rep(T) }); },
      t => { const i = Q[2][0], j = Q[2][1], x = cells[i][j], T = [x, G]; return mk(t, { q: 'joint', ratio: true, a: Q[2], T, F: [[[x, R[i]], 'conditioned_unasked'], [[x, Cs[j]], 'conditioned_unasked']], says: v => `P(${c.rowEv[i]} and ${c.colEv[j]}) = ${fr(v)}.`,
        why: `There is no "if", so everyone counts: ${G}.`, fix: `There is no "if": the choice is from everyone, so the denominator is ${G}.`, repair: rep(T) }); },
      t => { const i = Q[3][0], j = Q[3][1], x = cells[i][j], T = [Cs[j], G]; return mk(t, { q: 'marginal', ratio: true, a: j, T, F: [[[x, G], 'cell_for_total'], [[Cs[j], R[i]], 'wrong_denominator']], says: v => `P(${c.colEv[j]}) = ${fr(v)}.`,
        why: `The whole ${c.cols[j]} column, ${Cs[j]}, out of everyone, ${G}.`, fix: `Use the whole ${c.cols[j]} column over everyone: ${Cs[j]}/${G}.`, repair: rep(T) }); }];
    return item('prob_table', {}, ex, deal(pool));
  }

  /* ---- geo.parallel_angles: equal or adding to 180°, and solve for x ---- */
  function gParallel() {
    const ang = (th, p) => ([2, 3, 6, 7].indexOf(p) >= 0 ? th : 180 - th);
    const P = until(() => {
      const th = pick([40, 45, 50, 55, 60, 65, 70, 75, 105, 110, 115, 120, 125, 130, 135, 140]), pos = shuffle([1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 4), k = ri(2, 5), V = ang(th, pos[1]), x = ri(5, 40), cc = V - k * x;
      return { th, g: pos[0], e: pos[1], a: pos[2], b: pos[3], k, x, c: cc, xw: (180 - V - cc) / k };
    }, v => v.c !== 0 && Math.abs(v.c) <= 40 && Number.isInteger(v.xw) && v.xw > 0 && v.xw !== v.x, null);
    const th = P.th, Vg = ang(th, P.g), Ve = ang(th, P.e), Va = ang(th, P.a), Vb = ang(th, P.b), sameG = (p) => ang(th, p) === Vg;
    const exprL = `(${P.k}x ${P.c > 0 ? '+' : '−'} ${Math.abs(P.c)})°`, labels = {}; labels[P.g] = Vg + '°'; labels[P.e] = exprL; labels[P.a] = 'a'; labels[P.b] = 'b';
    const ex = { type: 'fig', svg: MP.fig.parallel({ angle: th, labels }), note: 'The two horizontal lines are parallel.' };
    const errFor = p => (sameG(p) ? 'supplementary_for_equal' : 'equal_for_supplementary');
    const why = p => (sameG(p) ? `It matches the ${Vg}° angle (vertically opposite, corresponding or alternate).` : `It sits on a straight line with an angle equal to ${Vg}°: 180 − ${Vg}.`);
    const relT = Va === Vb ? 'are equal' : 'add up to 180°';
    const pool = [
      t => mk(t, { q: 'val', a: 'a', T: Va, F: [[180 - Va, errFor(P.a)]], says: v => `Angle a = ${v}°.`, why: why(P.a), fix: why(P.a) + ` So a = ${Va}°.`, ask: 'Size of angle a (degrees)?' }),
      t => mk(t, { q: 'rel', T: relT, F: [[Va === Vb ? 'add up to 180°' : 'are equal', Va === Vb ? 'supplementary_for_equal' : 'equal_for_supplementary']], says: v => `Angles a and b ${v}.`,
        why: Va === Vb ? `Both are ${Va}°.` : `One is ${Va}°, the other ${Vb}°.`, fix: `a = ${Va}° and b = ${Vb}°${Va === Vb ? ': equal' : ': together 180°'}.`, repair: () => ({ prompt: 'Size of angle b (degrees)?', v: Vb }) }),
      coin() ? t => mk(t, { q: 'x', T: P.x, F: [[P.xw, errFor(P.e)]], says: v => `In the figure, x = ${v}.`,
        why: `The marked angle is ${Ve}°: ${P.k}x ${P.c > 0 ? '+' : '−'} ${Math.abs(P.c)} = ${Ve}.`, fix: `${sameG(P.e) ? 'It equals' : 'It adds to 180° with'} the ${Vg}° angle: ${P.k}x ${P.c > 0 ? '+' : '−'} ${Math.abs(P.c)} = ${Ve}, x = ${P.x}.`, ask: 'Type x' }) :
      t => mk(t, { q: 'exprval', T: Ve, F: [[180 - Ve, errFor(P.e)]], says: v => `The angle marked ${exprL} is ${v}°.`, why: why(P.e), fix: why(P.e) + ` It is ${Ve}°.`, ask: 'Size of the marked angle (degrees)?' })];
    return item('parallel_angles', { pg: P.g, pe: P.e, pa: P.a, pb: P.b }, ex, deal(pool));
  }

  C('alg.graph_to_eq', [{ tier: 1, gen: gGraphToEq }]);
  C('alg.ineq_2var', [{ tier: 1, gen: gIneq2Var }]);
  C('alg.rearrange', [{ tier: 1, gen: gRearrange }]);
  C('adv.equiv_poly', [{ tier: 1, gen: gEquivPoly }]);
  C('adv.rational_expr', [{ tier: 1, gen: gRationalExpr }]);
  C('adv.quad_words', [{ tier: 1, gen: gQuadWords }]);
  C('psd.prob_table', [{ tier: 1, gen: gProbTable }]);
  C('geo.parallel_angles', [{ tier: 1, gen: gParallel }]);

  /* ============================================================ STAGE 2 + GEOMETRY TABLES ============================================================ */

  /* ---- adv.lin_quad_sys: a line and a parabola (graph + both rules in the note) ---- */
  const LQ_COUNT = ['no solution', 'exactly one solution', 'two solutions'];
  function gLinQuad() {
    const want = pick([2, 2, 2, 2, 1, 0]);
    const P = until(() => {
      const s = pick([1, -1]), h = ri(-2, 2), k = s > 0 ? ri(-6, -1) : ri(1, 6), m = ri(-3, 3), c = ri(-6, 6);
      const A = s, Bq = -2 * s * h - m, Cq = s * h * h + k - c, D = Bq * Bq - 4 * A * Cq;
      return { s, h, k, m, c, A, Bq, Cq, D };
    }, v => {
      const f = x => v.s * (x - v.h) * (x - v.h) + v.k, g = x => v.m * x + v.c;
      if (Math.abs(v.c) > 6 || (v.m === 0 && v.c === v.k)) return false;
      if (want === 0) return v.D < 0 && v.D >= -40;
      if (want === 1) { if (v.D !== 0) return false; const x = -v.Bq / (2 * v.A); return Number.isInteger(x) && Math.abs(x) <= 5 && Math.abs(f(x)) <= 7; }
      if (v.D <= 0) return false;
      const r = Math.sqrt(v.D); if (!Number.isInteger(r)) return false;
      const xs = [(-v.Bq - r) / (2 * v.A), (-v.Bq + r) / (2 * v.A)];
      return xs.every(x => Number.isInteger(x) && Math.abs(x) <= 5 && Math.abs(f(x)) <= 7 && Math.abs(g(x)) <= 7) && Math.abs(xs[0]) !== Math.abs(xs[1]);
    }, { s: 1, h: 0, k: -4, m: 1, c: 2, A: 1, Bq: -1, Cq: -6, D: 25 });
    const s = P.s, h = P.h, k = P.k, m = P.m, c = P.c;
    const f = x => s * (x - h) * (x - h) + k, g = x => m * x + c;
    const xs = P.D < 0 ? [] : P.D === 0 ? [-P.Bq / (2 * P.A)] : [(-P.Bq - Math.sqrt(P.D)) / 2 / P.A, (-P.Bq + Math.sqrt(P.D)) / 2 / P.A].sort((a, b) => a - b);
    const pts = xs.map(x => [x, f(x)]), n = xs.length;
    const fHtml = poly(s, -2 * s * h, s * h * h + k), gHtml = lin(m, c) === '0' ? '0' : lin(m, c);
    const ex = { type: 'graph', x: [-6, 6], y: [-8, 8], curves: [{ fn: f, label: 'y = f(x)' }, { fn: g, label: 'y = g(x)' }], note: `f(x) = ${fHtml} · g(x) = ${gHtml}` };
    const eqT = poly(1, s * P.Bq, s * P.Cq), eqF1 = poly(1, s * P.Bq, s * (P.Cq + 2 * c)), eqF2 = poly(1, s * (P.Bq + 2 * m), s * P.Cq);
    /* a point of the parabola that is not on the line */
    const offX = pick([-3, -2, -1, 0, 1, 2, 3].filter(x => !xs.includes(x) && Math.abs(f(x)) <= 7 && f(x) !== g(x)));
    const pool = [
      t => mk(t, { q: 'count', T: LQ_COUNT[n], F: n === 2 ? [[LQ_COUNT[1], 'one_crossing_only']] : n === 1 ? [[LQ_COUNT[2], 'assumed_two'], [LQ_COUNT[0], 'tangent_missed']] : [[LQ_COUNT[2], 'assumed_two'], [LQ_COUNT[1], 'assumed_two']],
        says: v => `The system y = f(x), y = g(x) has ${v}.`, why: `The graphs meet ${n === 0 ? 'nowhere' : n === 1 ? 'once: the line just touches' : 'twice'}.`,
        fix: `Count the meeting points: the line ${n === 0 ? 'misses the parabola' : n === 1 ? 'touches it once' : 'crosses it twice'}.`,
        repair: w => ({ prompt: 'How many solutions does the system have?', v: n, fv: LQ_COUNT.indexOf(w) }) }),
      t => mk(t, { q: 'eq', T: eqT, F: [[eqF1, 'sign_moved'], [eqF2, 'sign_moved']], says: v => `Setting f(x) = g(x) and tidying gives ${v} = 0.`,
        why: `${fHtml} − (${gHtml}) = 0 tidies to ${eqT} = 0.`, fix: `Subtract every term of g(x): a term changes sign when it crosses the =.`,
        repair: w => (w === eqF2 ? { prompt: 'Coefficient of x after tidying?', v: s * P.Bq, fv: s * (P.Bq + 2 * m) } : { prompt: 'Constant term after tidying?', v: s * P.Cq, fv: s * (P.Cq + 2 * c) }) }),
      t => mk(t, { q: 'on', a: [offX, f(offX)], T: 'the parabola only', F: [['both graphs', 'checked_one_equation']], says: v => `The point (${num(offX)}, ${num(f(offX))}) lies on ${v}.`,
        why: `g(${num(offX)}) = ${num(g(offX))}, not ${num(f(offX))}: the point misses the line.`, fix: `A solution must fit both rules: g(${num(offX)}) = ${num(g(offX))}, not ${num(f(offX))}.` })];
    if (n === 2) {
      const pi = ri(0, 1), p = pts[pi];
      pool.push(
        t => mk(t, { q: 'meet', T: p, also: pts, F: [p[0] !== p[1] ? [[p[1], p[0]], 'coords_swapped'] : null, [[-p[0], p[1]], 'sign_flip']], says: v => `The graphs meet at (${num(v[0])}, ${num(v[1])}).`,
          why: `f(${num(p[0])}) and g(${num(p[0])}) are both ${num(p[1])}.`, fix: `They meet at ${F.pt(pts[0][0], pts[0][1])} and ${F.pt(pts[1][0], pts[1][1])}: x first, then y.` }),
        t => mk(t, { q: 'meetx', T: xs[1], F: [[xs[0], 'smaller_root'], [-xs[1], 'sign_flip']], also: [], says: v => `The larger x where f(x) = g(x) is x = ${num(v)}.`,
          why: `The graphs cross at x = ${num(xs[0])} and x = ${num(xs[1])}.`, fix: `The crossings are at x = ${num(xs[0])} and x = ${num(xs[1])}; the larger is ${num(xs[1])}.`, ask: 'The larger x where they meet?' }));
    } else if (n === 1) {
      const p = pts[0];
      pool.push(t => mk(t, { q: 'meet', T: p, also: pts, F: [p[0] !== p[1] ? [[p[1], p[0]], 'coords_swapped'] : null, p[0] !== 0 ? [[-p[0], p[1]], 'sign_flip'] : [[p[0], -p[1]], 'sign_flip']], says: v => `The graphs meet at (${num(v[0])}, ${num(v[1])}).`,
        why: `f(${num(p[0])}) and g(${num(p[0])}) are both ${num(p[1])}.`, fix: `The line touches the parabola at ${F.pt(p[0], p[1])}: x first, then y.` }));
    } else pool.push(t => mk(t, { q: 'disc', T: 'negative', F: [['positive', 'disc_sign']], says: v => `In ${eqT} = 0, the discriminant is ${v}.`,
      why: `No meeting point means no real root: the discriminant is negative.`, fix: `The graphs never meet, so ${eqT} = 0 has no real root: the discriminant is negative.` }));
    return item('lin_quad', { s, h, k, m, c }, ex, deal(pool));
  }

  /* ---- adv.quad_formula ---- */
  function gQuadFormula() {
    const kind = pick(['irr', 'irr', 'irr', 'irr', 'neg', 'zero']);
    const P = until(() => {
      if (kind === 'zero') { const a = pick([1, 1, 4, 9]), r = nz(-4, 4), sa = Math.sqrt(a); return { a, b: -2 * sa * r, c: r * r }; }
      return { a: pick([1, 2, 3]), b: nz(-7, 7), c: nz(-9, 9) };
    }, v => { const D = v.b * v.b - 4 * v.a * v.c; if (kind === 'zero') return D === 0; if (kind === 'neg') return D < 0 && D > -60; return D > 0 && !Number.isInteger(Math.sqrt(D)) && D < 120 && Math.abs(v.b) !== 2 * v.a; }, { a: 2, b: -3, c: -4 });
    const a = P.a, b = P.b, c = P.c, D = b * b - 4 * a * c, moved = coin();
    /* moved: a x² = −b x − c (the student must move the terms back) */
    const html = moved ? `${terms([[a, X2]])} = ${terms([[-b, 'x'], [-c, '']])}` : `${poly(a, b, c)} = 0`;
    const ex = { type: 'expr', html, note: 'Quadratic formula:<br><span class="nw">x = (−b ± √(b² − 4ac)) ÷ 2a</span>' };
    const nWord = D > 0 ? 'two real solutions' : D === 0 ? 'exactly one real solution' : 'no real solution';
    const which = pick(['b', 'c']), T1 = which === 'b' ? b : c;
    const pool = [
      t => mk(t, { q: 'coef', a: [which, a], T: T1, F: [[-T1, moved ? 'sign_moved' : 'sign_flip']], says: v => `In the form <span class="nw">ax² + bx + c = 0</span>, ${which} = ${num(v)}.`,
        why: moved ? `Move every term to the left: ${poly(a, b, c)} = 0.` : `Read the number with ${which === 'b' ? 'x' : 'no x'}, sign included.`,
        fix: moved ? `Moving a term across the = changes its sign: ${poly(a, b, c)} = 0, so ${which} = ${num(T1)}.` : `The sign belongs to the number: ${which} = ${num(T1)}.`, ask: `${which} = ?` }),
      t => mk(t, { q: 'disc', T: D, F: [a * c !== 0 ? [b * b + 4 * a * c, 'disc_sign'] : null, b < 0 ? [-b * b - 4 * a * c, 'neg_square'] : [b * b - 4 * c, 'forgot_a']], says: v => `The discriminant b² − 4ac equals ${big(v)}.`,
        why: `${pn(b)}² − 4 × ${a} × ${pn(c)} = ${b * b} ${-4 * a * c < 0 ? '−' : '+'} ${Math.abs(4 * a * c)} = ${num(D)}.`, fix: `${pn(b)}² = ${b * b}, and −4 × ${a} × ${pn(c)} = ${num(-4 * a * c)}: ${num(D)}.`, ask: 'Discriminant?' }),
      t => mk(t, { q: 'nroots', T: nWord, F: D > 0 ? [['no real solution', 'disc_sign']] : D === 0 ? [['two real solutions', 'assumed_two']] : [['two real solutions', 'disc_sign_ignored']], says: v => `The equation has ${v}.`,
        why: `The discriminant is ${num(D)}: ${D > 0 ? 'positive, two roots' : D === 0 ? 'zero, one root' : 'negative, no real root'}.`,
        fix: `The discriminant is ${num(D)}, ${D > 0 ? 'positive: two real roots' : D === 0 ? 'zero: one root' : 'negative: no real root'}.`,
        repair: w => ({ prompt: 'How many real solutions?', v: D > 0 ? 2 : D === 0 ? 1 : 0, fv: w === 'two real solutions' ? 2 : w === 'no real solution' ? 0 : 1 }) })];
    if (D > 0) {
      const show = w => frac(`${num(w[0])} ± √${w[1]}`, num(w[2]));
      const parts = w => [{ id: 'a', html: `${num(w[0])} (before ±)` }, { id: 'b', html: `√${w[1]}` }, { id: 'c', html: `${num(w[2])} (bottom)` }];
      pool.push(t => mk(t, { q: 'formula', T: [-b, D, 2 * a], F: [[[b, D, 2 * a], 'neg_b_missed'], [[-b, D, a], 'forgot_2a'], a * c !== 0 ? [[-b, b * b + 4 * a * c, 2 * a], 'disc_sign'] : null], says: v => `The solutions are x = ${show(v)}.`,
        why: `−b = ${num(-b)}, b² − 4ac = ${D}, 2a = ${2 * a}.`, fix: (Tv, w) => (w[0] !== -b ? `The top starts with −b = ${num(-b)}, not b.` : w[2] !== 2 * a ? `The bottom is 2a = ${2 * a}, not a.` : `Under the root: b² − 4ac = ${D}.`),
        locate: w => ({ prompt: 'Tap the part that is wrong', parts: parts(w), good: w[0] !== -b ? 'a' : w[2] !== 2 * a ? 'c' : 'b' }) }));
    } else pool.push(t => mk(t, { q: 'coef', a: [which === 'b' ? 'c' : 'b', a], T: which === 'b' ? c : b, F: [[-(which === 'b' ? c : b), moved ? 'sign_moved' : 'sign_flip']], says: v => `In the form <span class="nw">ax² + bx + c = 0</span>, ${which === 'b' ? 'c' : 'b'} = ${num(v)}.`,
      why: `In standard form it is ${poly(a, b, c)} = 0.`, fix: `In standard form it is ${poly(a, b, c)} = 0: watch the sign.`, ask: `${which === 'b' ? 'c' : 'b'} = ?` }));
    return item('quad_formula', { a, b, c }, ex, deal(pool));
  }

  /* ---- adv.radical_eq (work): squaring can invent a solution ---- */
  function gRadicalWork() {
    const honest = tr(), healed = !honest && coin();
    const P = until(() => { const b = ri(-2, 4), r = b + ri(2, 7), e = 2 * b + 1 - r; return { b, r, e, a: b * b - r * e }; },
      v => Math.abs(v.a) <= 40 && v.a !== 0 && v.e !== 0 && v.r !== -v.e && (!healed || v.b !== 0), { b: 1, r: 5, e: -2, a: 11 });
    const a = P.a, b = P.b, r = P.r, e = P.e, S = 2 * b + 1, Pq = b * b - a;
    const inside = lin(1, a), right = lin(1, -b), sq = (b === 0 ? 'x' : fac(b)) + '<sup>2</sup>';
    const L = [`${inside} = ${sq}`, `${inside} = ${poly(1, -2 * b, b * b)}`, `0 = ${poly(1, -S, Pq)}`, `0 = ${fac(r)}${fac(e)}`, `x = ${num(r)} or x = ${num(e)}`, `answer: x = ${num(r)}`];
    let lines = L.slice(), bad = -1, err = 'kept_extraneous', fix = '', last = `only the solution x = ${num(r)}`;
    const variant = honest ? 'H' : healed ? pick(['X1', 'X2', 'X3']) : pick(['K', 'K', 'W']);
    if (variant === 'X1') { lines[1] = `${inside} = ${poly(1, 0, b * b)}`; bad = 1; err = 'square_each_term'; fix = `Line 2: ${sq} = ${poly(1, -2 * b, b * b)}; the middle term was lost.`; }
    if (variant === 'X2') { lines[2] = `0 = ${poly(1, S, Pq)}`; bad = 2; err = 'sign_moved'; fix = `Line 3: with everything on one side the x terms make ${terms([[-S, 'x']])}, not ${terms([[S, 'x']])}.`; }
    if (variant === 'X3') { lines[3] = `0 = ${fac(-r)}${fac(-e)}`; bad = 3; err = 'sign_flip'; fix = `Line 4: ${fac(-r)}${fac(-e)} expands with the wrong sign on x; the roots are ${num(r)} and ${num(e)}.`; }
    if (variant === 'K') { lines[5] = `answer: x = ${num(r)} or x = ${num(e)}`; bad = 5; last = `the two solutions x = ${num(r)} and x = ${num(e)}`; fix = `Line 6: x = ${num(e)} makes the right side ${num(e - b)}, but a square root is never negative.`; }
    if (variant === 'W') { lines[5] = `answer: x = ${num(e)}`; bad = 5; err = 'dropped_wrong_root'; last = `only the solution x = ${num(e)}`; fix = `Line 6: x = ${num(e)} fails the check (right side ${num(e - b)}); x = ${num(r)} passes.`; }
    const sound = variant === 'H' || variant[0] === 'X';
    const ex = { type: 'work', title: `Solve √(${inside}) = ${right}`, lines };
    const claims = [everyLine(honest, bad, err, fix, `Each step is right, and the check throws out x = ${num(e)}.`)].concat(shuffle([
      t => mk(t, { q: 'sols', T: `only the solution x = ${num(r)}`, F: withWorking([[`the two solutions x = ${num(r)} and x = ${num(e)}`, 'kept_extraneous'], [`only the solution x = ${num(e)}`, 'dropped_wrong_root']], sound, last, err),
        says: v => `The original equation has ${v}.`, why: `x = ${num(r)} checks: √${r + a} = ${num(r - b)}. x = ${num(e)} gives a negative right side.`,
        fix: `Put each back in: x = ${num(r)} works, x = ${num(e)} makes the right side ${num(e - b)}, below 0.`, repair: () => ({ prompt: 'Type the solution', v: r, fv: e }) }),
      t => mk(t, { q: 'extr', T: e, F: [[r, 'checked_wrong_root']], says: v => `x = ${num(v)} is an extraneous solution.`,
        why: `Squared, both sides are ${(e - b) * (e - b)}; unsquared, √${e + a} is not ${num(e - b)}.`, fix: `x = ${num(r)} passes the check; it is x = ${num(e)} that squaring invented.`,
        repair: () => ({ prompt: 'Which x fails the check?', v: e, fv: r }) }),
      t => mk(t, { q: 'lhs', a: e, T: b - e, F: [[e - b, 'root_negative']], says: v => `When x = ${num(e)}, the left side √(${inside}) equals ${num(v)}.`,
        why: `√${e + a} = ${b - e}: a square root is never negative.`, fix: `√${e + a} = ${b - e}. The square root sign means the positive root.`, ask: `√(${inside}) at x = ${num(e)}?` }),
      t => mk(t, { q: 'rhs', a: e, T: e - b, F: [[b - e, 'sign_flip']], says: v => `When x = ${num(e)}, the right side ${right} equals ${num(v)}.`,
        why: `${num(e)}${signed(-b)} = ${num(e - b)}.`, fix: `${num(e)}${signed(-b)} = ${num(e - b)}: negative, so it cannot equal a square root.`, ask: `${right} at x = ${num(e)}?` })
    ]).slice(0, pick([2, 2, 3])).map(f => f(tr())));
    return item('radical_work', { a, b }, ex, claims);
  }

  /* ---- adv.exp_period: P = 800 · 2^(t/3) ---- */
  const EXPP = [
    { base: 2, word: 'doubles', y: 'N', note: 'N = bacteria in a dish · t = hours', unit: 'hour', S: [100, 200, 300, 500, 800] },
    { base: 3, word: 'triples', y: 'F', note: 'F = followers of a new account · t = months', unit: 'month', S: [100, 200, 400, 500] },
    { base: 0.5, word: 'halves', y: 'M', note: 'M = mg of medicine in the blood · t = hours', unit: 'hour', S: [640, 800, 960, 1600] }
  ];
  function gExpPeriod() {
    const c = pick(EXPP), Bv = c.base, k = pick([2, 3, 4, 5, 6, 8, 10].filter(v => v !== Bv && v !== 1 / Bv)), S = pick(c.S), bs = Bv === 0.5 ? '1/2' : String(Bv), u = n => n + ' ' + c.unit + (n === 1 ? '' : 's');
    const ex = { type: 'expr', html: `${c.y} = ${S} · ${Bv === 0.5 ? '(1/2)' : Bv}<sup>t/${k}</sup>`, note: c.note };
    const val = t => round(S * Math.pow(Bv, t / k), 4), j = pick([2, 3]), fac2 = Math.pow(Bv, j), n = pick([k, 2 * k]);
    const linear = t => round(S + (t / k) * S * (Bv - 1), 4);
    const pool = [
      t => mk(t, { q: 'per', T: k, F: [[1, 'period_ignored'], [Bv === 0.5 ? null : k * Bv, 'factor_times_period']], says: v => `${c.y} ${c.word} every ${u(v)}.`,
        why: `t has to grow by ${k} before the power goes up by 1.`, fix: `The ${k} under t is how long one ${Bv === 0.5 ? 'halving' : 'multiplication by ' + bs} takes: ${u(k)}.`, ask: `How many ${c.unit}s for one ${Bv === 0.5 ? 'halving' : 'multiplication'}?` }),
      t => mk(t, { q: 'mult', a: k, T: Bv, F: [[k, 'period_as_base'], Bv !== 0.5 ? [Bv + k, 'added_not_multiplied'] : null], says: v => `Every ${u(k)}, ${c.y} is multiplied by ${v === 0.5 ? '1/2' : num(v)}.`,
        why: `t up by ${k} raises the power by 1: one more factor of ${bs}.`, fix: `The base ${bs} is the multiplier; ${k} is how long it takes, not what it multiplies by.`,
        repair: w => ({ prompt: `Every ${u(k)}, ${c.y} is multiplied by?`, v: Bv, fv: w, show: Bv === 0.5 ? '1/2' : undefined }) }),
      t => mk(t, { q: 'at', a: n, T: val(n), F: [n === 2 * k ? [linear(n), 'linear_for_exponential'] : [round(S * Bv * n, 4), 'multiplied_by_t'], [round(S * Math.pow(Bv, n), 4), 'period_ignored'], n === 2 * k ? [val(k), 'one_step_only'] : null].filter(w => w && Number.isInteger(w[0]) && w[0] >= 1 && w[0] <= 1e6),
        says: v => `At t = ${n}, ${c.y} = ${big(v)}.`, why: `t = ${n} makes the power ${n / k}: ${S} × ${bs}${n / k === 1 ? '' : ' × ' + bs} = ${big(val(n))}.`,
        fix: `At t = ${n} the power is ${n}/${k} = ${n / k}: ${S} × ${bs}${n / k === 1 ? '' : ' × ' + bs} = ${big(val(n))}.`, ask: `${c.y} at t = ${n}?` }),
      t => mk(t, { q: 'until', a: round(S * fac2, 4), T: j * k, F: [[j, 'period_ignored'], [round(Bv === 0.5 ? k * 1 / fac2 : k * fac2, 4), 'factor_times_period']], says: v => `${c.y} first reaches ${big(round(S * fac2, 4))} at t = ${v}.`,
        why: `${big(round(S * fac2, 4))} is ${j} ${c.word === 'halves' ? 'halvings' : 'steps of × ' + bs} away: ${j} × ${k} = ${j * k}.`, fix: `That takes ${j} steps of ${u(k)} each: t = ${j} × ${k} = ${j * k}.`, ask: `When does ${c.y} reach ${big(round(S * fac2, 4))}?` }),
      t => mk(t, { q: 'at', a: 0, T: S, F: [[val(k), 'value_after_one_step'], [0, 'origin_assumed']], says: v => `At t = 0, ${c.y} = ${big(v)}.`,
        why: `The power is 0 at t = 0, and anything to the power 0 is 1.`, fix: `At t = 0 the power is 0, so ${c.y} is the ${S} in front.`, ask: `${c.y} at t = 0?` })];
    return item('exp_period', { S, B: Bv, k }, ex, deal(pool));
  }

  /* ---- adv.fn_transform: g is f shifted ---- */
  function fnShift(h, v) {   // "f(x − 3) + 2"
    const inner = h === 0 ? 'f(x)' : `f(x ${h > 0 ? '−' : '+'} ${Math.abs(h)})`;
    return inner + signed(v);
  }
  function shiftWords(h, v) {
    const p = [];
    if (h) p.push(`${Math.abs(h)} ${h > 0 ? 'right' : 'left'}`);
    if (v) p.push(`${Math.abs(v)} ${v > 0 ? 'up' : 'down'}`);
    return p.join(' and ');
  }
  function gFnTransform() {
    const P = until(() => {
      const shape = pick(['sq', 'abs']), s = pick([1, -1]), p = ri(-2, 2), q = s > 0 ? ri(-4, 0) : ri(0, 4), mode = pick(['h', 'h', 'v', 'hv', 'hv']);
      const h = mode === 'v' ? 0 : pick([-3, -2, -1, 1, 2, 3]), v = mode === 'h' ? 0 : pick([-3, -2, -1, 1, 2, 3]);
      return { shape, s, p, q, h, v };
    }, o => Math.abs(o.p + o.h) <= 4 && Math.abs(o.q + o.v) <= 4 && Math.abs(o.h) !== Math.abs(o.v) && (o.h !== 0 || o.s * o.v > 0), { shape: 'sq', s: 1, p: -1, q: -2, h: 3, v: 0 });
    const s = P.s, p = P.p, q = P.q, h = P.h, v = P.v;
    const f = P.shape === 'sq' ? x => s * (x - p) * (x - p) + q : x => s * Math.abs(x - p) + q, g = x => f(x - h) + v;
    const ex = { type: 'graph', x: [-6, 6], y: [-6, 6], curves: [{ fn: f, label: 'y = f(x)' }, { fn: g, label: 'y = g(x)', dash: true }], points: [{ x: p, y: q, label: 'P', pos: (s > 0 ? 's' : 'n') + (h > 0 ? 'w' : 'e') }] };
    const forms = [[fnShift(-h, v), 'shift_direction'], v ? [fnShift(h, -v), 'sign_flip'] : null, h && !v ? [fnShift(0, -h), 'shift_axes_swapped'] : null].filter(w => w && w[0] !== fnShift(h, v));
    const as = [-2, -1, 0, 1, 2].map(d => p + h + d).filter(x => Math.abs(x) <= 5 && Math.abs(g(x)) <= 6 && h !== 0 && g(x) !== f(x + h) + v);
    const pool = [
      t => mk(t, { q: 'formula', T: fnShift(h, v), F: forms, says: w => `The dashed graph is g(x) = ${w}.`,
        why: `g is f moved ${shiftWords(h, v)}.`, fix: h ? `Moving right ${Math.abs(h)} is f(x − ${Math.abs(h)}): the inside works backwards. Here it moved ${shiftWords(h, v)}.` : `Moving ${v > 0 ? 'up' : 'down'} ${Math.abs(v)} adds ${num(v)} outside: f(x)${signed(v)}.`,
        repair: (w, e) => (h ? { prompt: 'How far right does the graph move? (left is negative)', v: h, fv: e === 'shift_direction' ? -h : undefined } : { prompt: 'How far up does the graph move? (down is negative)', v, fv: -v }) }),
      t => mk(t, { q: 'moved', T: [p + h, q + v], F: [h ? [[p - h, q + v], 'shift_direction'] : null, v ? [[p + h, q - v], 'sign_flip'] : null, h && v ? [[p + v, q + h], 'shift_axes_swapped'] : null], says: w => `On g, the point P lands at (${num(w[0])}, ${num(w[1])}).`,
        why: `P moves ${shiftWords(h, v)}, like the whole graph.`, fix: `P moves with the graph: ${shiftWords(h, v)}, to ${F.pt(p + h, q + v)}.`,
        repair: w => (w[0] !== p + h ? { prompt: 'x-coordinate where P lands?', v: p + h, fv: w[0] } : { prompt: 'y-coordinate where P lands?', v: q + v, fv: w[1] }) }),
      t => mk(t, { q: 'words', T: shiftWords(h, v), F: [h ? [shiftWords(-h, v), 'shift_direction'] : null, v ? [shiftWords(h, -v), 'sign_flip'] : null], says: w => `g's graph is f's graph moved ${w}.`,
        why: `Compare the turning points: ${F.pt(p, q)} on f, ${F.pt(p + h, q + v)} on g.`, fix: `Follow the turning point: ${F.pt(p, q)} goes to ${F.pt(p + h, q + v)}, so ${shiftWords(h, v)}.` })];
    if (as.length) { const a = pick(as); pool.push(t => mk(t, { q: 'g_at', a, T: g(a), F: [[f(a + h) + v, 'shift_direction'], [f(a) + v, 'shift_ignored']], says: w => `The graph shows that g(${num(a)}) = ${num(w)}.`,
      why: `Above x = ${num(a)} the dashed graph is at ${num(g(a))}.`, fix: `Read the dashed graph at x = ${num(a)}: ${num(g(a))}. That is f(${num(a - h)})${signed(v)}.`, ask: `g(${num(a)}) = ?` })); }
    return item('fn_transform', { s, p, q, h, v, shape: P.shape }, ex, deal(pool));
  }

  /* ---- psd.sample_claims: what a random sample can and cannot say ---- */
  const SAMPLE = [
    { short: 'Escola Sol Year 10 students', wide: 'all Year 10 students in Brazil', said: 'said they eat breakfast every day', who: 'students', cause: ['eating breakfast', 'higher test scores'], extra: 'Breakfast eaters had higher test scores.' },
    { short: 'adults in Curitiba', wide: 'all adults in Brazil', said: 'said they would use a new bike lane', who: 'adults', cause: ['cycling', 'better sleep'], extra: 'Cyclists said they sleep better.' },
    { short: 'Atlas gym members', wide: 'all adults who exercise', said: 'said they train 3+ times a week', who: 'members', cause: ['training often', 'a lower heart rate'], extra: 'Frequent trainers had lower resting heart rates.' },
    { short: 'Lumen bookshop customers', wide: 'all readers in the city', said: 'said they read e-books', who: 'customers', cause: ['reading e-books', 'reading more'], extra: 'Those who read e-books read more books a year.' }
  ];
  function gSampleClaims() {
    const c = pick(SAMPLE), n = pick([400, 500, 600, 800, 1000]), p = ri(35, 65), m = pick([3, 4, 5]), lo = p - m, hi = p + m;
    const ex = { type: 'text', html: `${B(big(n))} ${c.short} were picked at random.<br>${B(p + '%')} ${c.said}.<br>Margin of error: ${B(m + ' percentage points')}.<br>${c.extra}` };
    const xIn = p + pick([-1, 1]) * ri(1, m - 1), xOut = p + pick([-1, 1]) * (m + ri(1, 3));
    const n2 = pick([n / 2, n * 2, n * 4].filter(v => Number.isInteger(v))), smaller = n2 > n;
    const pool = [
      t => mk(t, { q: 'interval', T: [lo, hi], F: [[[p - m / 2, p + m / 2], 'margin_halved'], [[p, hi], 'margin_one_side']], says: w => `The plausible values run from ${num(w[0])}% to ${num(w[1])}%.`,
        why: `${p}% minus and plus ${m} points.`, fix: `The margin goes both ways: ${p} − ${m} = ${lo}% up to ${p} + ${m} = ${hi}%.`, repair: w => ({ prompt: 'Lower end of the plausible range (%)?', v: lo, fv: w[0] }) }),
      t => mk(t, { q: 'plaus', T: xIn, F: [[xOut, 'margin_ignored']], says: w => `${w}% is a plausible value for all ${c.short}.`,
        why: `The plausible range is ${lo}% to ${hi}%, and ${xIn}% is inside it.`, fix: (T, w) => `The plausible range is ${lo}% to ${hi}%: ${w}% is outside it.` }),
      t => mk(t, { q: 'scope', T: 'all ' + c.short, F: [[c.wide, 'beyond_population']], says: w => `The result applies to ${w}.`,
        why: `The sample was drawn at random from ${c.short}, so it speaks for them.`, fix: `Only ${c.short} were sampled; the result cannot speak for ${c.wide}.` }),
      t => mk(t, { q: 'cause', T: 'is linked with', F: [['causes', 'survey_causation']], says: w => `The survey shows ${c.cause[0]} ${w} ${c.cause[1]}.`,
        why: `A survey shows a link; it cannot show which causes which.`, fix: `A survey only shows a link; to show cause you need an experiment with random assignment.` }),
      t => mk(t, { q: 'bigger', a: n2, T: smaller ? 'smaller' : 'larger', F: [[smaller ? 'larger' : 'smaller', 'sample_size_effect']], says: w => `With ${big(n2)} people instead, the margin of error would likely be ${w}.`,
        why: `${smaller ? 'More' : 'Fewer'} people means ${smaller ? 'less' : 'more'} chance error: a ${smaller ? 'smaller' : 'larger'} margin.`, fix: `A bigger random sample gives a smaller margin; a smaller sample gives a larger one.` }),
      t => mk(t, { q: 'count', T: n * p / 100, F: [[p, 'pct_as_count'], [n * (p + m) / 100, 'margin_added']], says: w => `In the sample, ${num(w)} ${c.who} said yes.`,
        why: `${p}% of ${n} = ${num(n * p / 100)}.`, fix: `${p}% of the ${n} asked: ${num(n * p / 100)}. The margin is about all ${c.short}, not the sample.`, ask: `How many in the sample said yes?` })];
    return item('sample', { n, p, m }, ex, deal(pool));
  }

  /* ---- geo.similar_side: two similar triangles ---- */
  const TRI_INT = [[4, 6, 5], [3, 4, 5], [5, 6, 4], [4, 7, 5], [5, 8, 6], [6, 8, 5], [3, 5, 4], [5, 7, 6], [4, 5, 3], [6, 7, 4]];
  function gSimilar() {
    const tri = pick(TRI_INT), MN = pick([[3, 2], [5, 3], [2, 1], [4, 3], [5, 2], [5, 4]].filter(v => v[1] / v[0] >= 0.4 && v[1] / v[0] <= 0.8)), M = MN[0], N = MN[1];
    const big = tri.map(s => s * M), sm = tri.map(s => s * N), K = ['l', 'b', 'r'];
    const ang = (o, s1, s2) => Math.acos((s1 * s1 + s2 * s2 - o * o) / (2 * s1 * s2)) * 180 / Math.PI;
    const A = ang(tri[2], tri[0], tri[1]), Bq = ang(tri[0], tri[2], tri[1]);
    const qi = ri(0, 2), ki = pick([0, 1, 2].filter(i => i !== qi)), onBig = MP.rand() < 0.3;
    const lb = [{}, {}];
    K.forEach((key, i) => { lb[0][key] = String(big[i]); lb[1][key] = i === ki ? String(sm[i]) : ''; });
    if (onBig) { lb[0][K[qi]] = '?'; lb[1][K[qi]] = String(sm[qi]); } else lb[1][K[qi]] = '?';
    const ex = { type: 'fig', svg: MP.fig.similar({ angles: [round(A, 2), round(Bq, 2)], k: N / M, labels: lb }), note: 'the triangles are similar' };
    const miss = onBig ? big[qi] : sm[qi], addW = onBig ? sm[qi] + (big[ki] - sm[ki]) : big[qi] - (big[ki] - sm[ki]);
    const fr = v => rat(v), sumS = sm[0] + sm[1] + sm[2], sumB = big[0] + big[1] + big[2];
    const pool = [
      t => mk(t, { q: 'k', T: N / M, F: [[M / N, 'scale_upside_down'], [big[ki] - sm[ki], 'difference_not_ratio']], says: v => `The large triangle's sides times ${fr(v)} give the small triangle's sides.`,
        why: `${sm[ki]} ÷ ${big[ki]} = ${fr(N / M)}.`, fix: `Small ÷ large: ${sm[ki]} ÷ ${big[ki]} = ${fr(N / M)}.`, repair: w => ({ prompt: 'Small side ÷ matching large side? (fraction)', v: N / M, fv: w, show: N + '/' + M }) }),
      t => mk(t, { q: 'missing', T: miss, F: [addW > 0 ? [addW, 'difference_not_ratio'] : null, [onBig ? sm[qi] * N / M : sm[qi] * M / N, 'scale_upside_down'], [onBig ? sm[3 - qi - ki] * M / N : big[3 - qi - ki] * N / M, 'matched_wrong_sides']].filter(w => w && Number.isInteger(round(w[0], 6)) && w[0] > 0), says: v => `The side marked ? has length ${num(v)}.`,
        why: `Matching sides are in the ratio ${big[ki]} : ${sm[ki]}.`, fix: `Small = large × ${fr(N / M)}, matching side to matching side: ${onBig ? sm[qi] + ' ÷ ' + fr(N / M) : big[qi] + ' × ' + fr(N / M)} = ${miss}.`, ask: 'Length of the side marked ?' }),
      t => mk(t, { q: 'perim', T: sumS, F: [[sumB - 3 * (big[ki] - sm[ki]), 'difference_not_ratio'], [sumB - (big[ki] - sm[ki]), 'difference_not_ratio']].filter(w => w[0] > 0), says: v => `The small triangle has perimeter ${num(v)}.`,
        why: `Its sides are ${sm.join(', ')}: they add to ${sumS}.`, fix: `Scale the perimeter by ${fr(N / M)}: ${sumB} × ${fr(N / M)} = ${sumS}.`, ask: 'Perimeter of the small triangle?' }),
      t => mk(t, { q: 'area', T: N * N / (M * M), F: [[N / M, 'area_as_length']], says: v => `The small triangle's area is ${fr(v)} of the large one's.`,
        why: `Lengths × ${fr(N / M)}, so areas × (${fr(N / M)})² = ${fr(N * N / (M * M))}.`, fix: `Area scales by the square of the length factor: (${fr(N / M)})² = ${fr(N * N / (M * M))}.`,
        repair: w => ({ prompt: 'Small area ÷ large area? (fraction)', v: N * N / (M * M), fv: w, show: N * N + '/' + M * M }) })];
    return item('similar', { big, sm, qi, ki, onBig }, ex, deal(pool));
  }

  /* ---- geo.pyth_hyp: a right triangle with the hypotenuse missing ---- */
  function gPythTri() {
    const triple = MP.rand() < 0.6;
    const P = until(() => {
      if (triple) { const t0 = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]), s = t0[0] === 3 ? pick([1, 2, 3, 4]) : t0[0] === 5 ? pick([1, 2]) : 1, sw = coin(); return { p: (sw ? t0[1] : t0[0]) * s, q: (sw ? t0[0] : t0[1]) * s }; }
      return { p: ri(2, 11), q: ri(2, 11) };
    }, v => v.p !== v.q && (triple || !Number.isInteger(Math.sqrt(v.p * v.p + v.q * v.q))) && v.p / v.q <= 3 && v.q / v.p <= 3, { p: 6, q: 8 });
    const p = P.p, q = P.q, S2 = p * p + q * q, h = Math.sqrt(S2), fl = Math.floor(h);
    const ex = { type: 'fig', svg: MP.fig.triangle({ p, q, labels: { h: String(p), v: String(q), c: '?' }, theta: null, flip: coin() }), note: 'not drawn to scale' };
    const pool = [
      t => mk(t, { q: 'sumsq', T: S2, F: [[2 * p + 2 * q, 'doubled_not_squared'], [(p + q) * (p + q), 'square_of_sum']], says: v => `${p}² + ${q}² = ${num(v)}.`,
        why: `${p * p} + ${q * q} = ${S2}.`, fix: `Square each leg first, then add: ${p * p} + ${q * q} = ${S2}.`, ask: `${p}² + ${q}² = ?` }),
      t => mk(t, { q: 'area', T: p * q / 2, F: [[p * q, 'forgot_half'], triple ? [p * h / 2, 'hyp_as_height'] : null], says: v => `The area of the triangle is ${num(v)}.`,
        why: `The legs are base and height: ${p} × ${q} ÷ 2.`, fix: `Half of base × height: ${p} × ${q} ÷ 2 = ${num(p * q / 2)}.`, ask: 'Area of the triangle?' })];
    if (triple) pool.push(
      t => mk(t, { q: 'hyp', T: h, F: [[p + q, 'added_legs'], [S2, 'forgot_root']], says: v => `The side marked ? has length ${num(v)}.`,
        why: `${p}² + ${q}² = ${S2} = ${h}².`, fix: `${p}² + ${q}² = ${S2}, and √${S2} = ${h}. The legs do not simply add.`, ask: 'Length of the side marked ?' }),
      t => mk(t, { q: 'perim', T: p + q + h, F: [[2 * (p + q), 'added_legs'], [p + q + S2, 'forgot_root']], says: v => `The perimeter of the triangle is ${num(v)}.`,
        why: `${p} + ${q} + ${h}, with ${h} from Pythagoras.`, fix: `The hypotenuse is √${S2} = ${h}: ${p} + ${q} + ${h} = ${p + q + h}.`, ask: 'Perimeter of the triangle?' }));
    else pool.push(
      t => mk(t, { q: 'root', T: S2, F: [[(p + q) * (p + q), 'square_of_sum'], [Math.abs(p * p - q * q), 'subtracted_squares']], says: v => `The side marked ? has length √${v}.`,
        why: `${p}² + ${q}² = ${S2}.`, fix: `For the hypotenuse, add the squares: ${p * p} + ${q * q} = ${S2}, so √${S2}.`, ask: 'The side marked ? is the square root of?' }),
      t => mk(t, { q: 'between', T: fl, F: [[fl + 1, 'root_misjudged'], [fl - 1, 'root_misjudged']], says: v => `The side marked ? is between ${v} and ${v + 1}.`,
        why: `${fl}² = ${fl * fl} and ${fl + 1}² = ${(fl + 1) * (fl + 1)}; ${S2} is between.`, fix: `It is √${S2}; ${fl}² = ${fl * fl} and ${fl + 1}² = ${(fl + 1) * (fl + 1)}, so it is between ${fl} and ${fl + 1}.`, ask: 'Whole number just below the side marked ?' }));
    return item('pyth_tri', { p, q }, ex, deal(pool));
  }

  C('adv.lin_quad_sys', [{ tier: 1, gen: gLinQuad }]);
  C('adv.quad_formula', [{ tier: 1, gen: gQuadFormula }]);
  C('adv.radical_eq', [{ tier: 1, gen: gRadicalWork }]);
  C('adv.exp_period', [{ tier: 1, gen: gExpPeriod }]);
  C('adv.fn_transform', [{ tier: 1, gen: gFnTransform }]);
  C('psd.sample_claims', [{ tier: 1, gen: gSampleClaims }]);
  C('geo.similar_side', [{ tier: 1, gen: gSimilar }]);
  C('geo.pyth_hyp', [{ tier: 1, gen: gPythTri }]);

})(typeof window !== 'undefined' ? window : globalThis);
