/* OUTPOST reflex forms: the rocks in Asteroids. Wordless, head-doable, answered with a typed number.
   One block per skill, in the order of skills.js. Every skill planned as "R" there has a tier-1 form; most have
   tier 2 (harder numbers, negatives, fractions, or a target expression instead of plain x) and some tier 3.
   Boss forms (boss:true) carry `steps`: hint mini-problems pulled on request.

   Item: { p, ans, why, fig?, fmt?, traps?, steps?, _v }
   `_v` is for tools/checks-reflex.js only (the game ignores it): `_v.k` names the verifier that recomputes the
   answer independently, usually by re-reading the prompt and solving it from scratch.

   All randomness goes through MP.util / MP.rand, so a seeded sortie is reproducible.

   Error codes used in `traps` beyond the shared vocabulary in the spec (4.6). The few worth knowing by name:
     stopped_early = a correct intermediate value (3x instead of x) · partial_distribute = multiplied only one term
     of a bracket or side · copied_coefficient = typed a number straight off the prompt · answered_complement.
   The full list (111 codes; `node tools/checks-reflex.js --codes` prints the ones in use):
     added_exponents · added_legs · added_not_multiplied · added_tops · additive_ratio · angle_rule_swapped ·
     angle_sum_360 · angle_sum_90 · answered_angle · answered_complement · answered_mean · answered_original ·
     answered_other_root · answered_other_unknown · answered_part · answered_radius · answered_slope · answered_vertex · answered_y ·
     arc_area_swapped · assumed_proportional · base_exponent_swapped · boundary_excluded · boundary_included ·
     bracket_dropped · cancelled_everything · cofunction_same_angle · combined_unlike · composition_order ·
     constant_as_root · copied_coefficient · diameter_as_radius · diff_not_rate · difference_not_percent ·
     divided_by_percent · divided_exponents · double_counted · double_not_square · dropped_constant · dropped_term ·
     dropped_x · extraneous_root · fn_scale_inside · forgot_4ac · forgot_double · forgot_halve · forgot_root ·
     forgot_square · given_swapped · ignored_frequency · ignored_leading_coef · ignored_period · ineq_wrong_side ·
     last_term_only · less_than_reversed · mean_for_sum · mean_not_median · mean_of_means · mean_of_rates · median_one_middle ·
     median_unsorted · multiplied_exponents · multiplier_as_percent · not_rebased · off_by_one · one_minus_ratio ·
     order_ignored · order_of_ops · parallel_as_perp · partial_distribute · pct_as_decimal · pct_greater_as_of ·
     pct_no_one · pct_of_as_greater · pct_of_vs_off · percent_as_number · perp_as_parallel · perp_flip_only ·
     perp_sign_only · place_value · power_as_product · power_tower · pyramid_third · radius_not_rooted ·
     ratio_not_change · ratio_upside_down · read_coefficient · read_constant · read_first_row · rise_only ·
     scale_not_squared · scale_wrong_power · scaled_wrong_term · shift_direction · skipped_completing ·
     square_no_middle · stopped_early · subtracted_sides · sum_product_swapped · sums_equally_likely ·
     surface_not_volume · unary_minus_power · unchanged · undo_order · units_not_squared · whole_circle ·
     wrong_coordinate · wrong_intercept · wrong_ratio · zero_factorial · zero_power_keeps_base */
(function (root) {
  'use strict';
  const MP = root.MP, U = MP.util, F = MP.fmt;
  const { ri, pick, shuffle, nz, gcd, round } = U;
  const { num, pn, signed, terms, poly, lin, fac, frac, sup, pt } = F;
  const same = MP.ans.same;

  /* ---------- small helpers ---------- */
  /* "2^5" typed in a why / note line becomes a real superscript */
  const caret = t => String(t).replace(/([A-Za-z0-9.]+|\))\^(\(([^()]+)\)|[−\w./]+)/g, (m, base, e, inner) => base + '<sup>' + (inner || e) + '</sup>');
  const tidy = (it, f) => {
    it.why = caret(it.why);
    Object.assign(it, ask(it.p, { tier: f.tier, boss: !!f.boss, ans: it.ans }));
    for (const st of it.steps || []) { if (st.note) st.note = caret(st.note); Object.assign(st, ask(st.p, { tier: Math.max(2, f.tier), step: true, ans: st.ans })); }
    for (const k of ['fmt', 'traps', 'fig']) if (it[k] === undefined) delete it[k];
    return it;
  };
  const R = (id, list) => MP.addForms(id, 'reflex', list.map(f => Object.assign({}, f, { gen: () => tidy(f.gen(), f) })));
  const L = (...a) => a.join('<br>');                                   // prompt lines
  /* the same, with the ask folded onto the last fact ("f(a) = 17; a = ?"): a rock has room for two short lines */
  const L2 = (...a) => a.slice(0, -2).concat(a[a.length - 2] + '; ' + a[a.length - 1]).join('<br>');
  const N = v => ({ t: 'num', v: v === 0 ? 0 : v });
  const SET = (...v) => ({ t: 'set', v: v.map(x => (x === 0 ? 0 : x)) });
  const coin = p => MP.rand() < (p === undefined ? 0.5 : p);
  /* rejection sampling without a fallback: an off-topic item is worse than a thrown error the self-test catches */
  const till = (make, ok) => { for (let i = 0; i < 2000; i++) { const v = make(); if (ok(v)) return v; } throw new Error('till: no sample'); };
  const I = v => { const r = round(v, 9); return Number.isInteger(r) ? r : NaN; };   // keep a trap only if it is whole
  /* named wrong answers: drops any that equal the answer (or each other) or are not finite */
  const T = (ans, ...pairs) => {
    const vals = ans.t === 'num' ? [ans.v] : ans.v, out = [];
    for (const [v, err] of pairs) {
      if (typeof v !== 'number' || !isFinite(v)) continue;
      if (vals.some(a => same(a, v)) || out.some(o => same(o.v, v))) continue;
      out.push({ v: v === 0 ? 0 : round(v, 9), err });
    }
    return out.length ? out : undefined;
  };
  const abs = Math.abs, max0 = v => Math.max(0, v);
  const lt = '&lt;', gt = '&gt;';
  /* a reduced fraction as HTML (stacked), sign in front; whole numbers stay whole */
  const fr = (n, d) => { const g = gcd(n, d) || 1; n /= g; d /= g; if (d < 0) { n = -n; d = -d; } return d === 1 ? num(n) : (n < 0 ? '−' : '') + frac(num(abs(n)), num(d)); };
  /* coefficient n/d in front of a variable: "3x", "−x", "⅔x" */
  const cf = (n, d, v) => { const g = gcd(n, d) || 1; n /= g; d /= g; if (d < 0) { n = -n; d = -d; } return d === 1 ? terms([[n, v]]) : fr(n, d) + v; };
  /* the format hint: only when the answer really is a fraction */
  const fq = ans => ((ans.t === 'num' ? [ans.v] : ans.v).some(v => !Number.isInteger(round(v, 9))) ? 'fraction' : undefined);
  const rt = (n, d) => F.ratio(n, d);                                   // "3/5" as plain text, for why lines
  const un = b => (b > 0 ? '− ' + num(b) : '+ ' + num(-b));             // the move that undoes "+ b"
  /* a two-row table as aligned inline text: label cell + value cells, rows split by <br> */
  const cell = (s, w) => '<span class="tc" style="display:inline-block;min-width:' + w + 'em;text-align:center">' + s + '</span>';
  const trow = (label, vals) => cell(label, 2.3) + ' ' + vals.map(v => cell(typeof v === 'number' ? num(v) : v, 1.6)).join(' ');
  const table = (xl, xs, yl, ys) => trow(xl, xs) + '<br>' + trow(yl, ys);
  const tri = o => MP.fig.triangle(o);
  const FV = [['f', 'x'], ['g', 'x'], ['h', 'x'], ['f', 't'], ['g', 'n'], ['h', 't'], ['f', 'x'], ['f', 'x']];
  const def = (f, v, body) => f + '(' + v + ') = ' + body;
  const call = (f, x) => f + '(' + (typeof x === 'number' ? num(x) : x) + ')';

  /* ================= THE ASK: the one place a rock puts its question into words =================
     A form writes its prompt as checkable text (`q`): given lines, then the ask in notation, a single fact folded onto it
     with "; " ("C = 6k + 38<br>C = 92; k = ?", built by L / L2) or a property with ": " ("no solution: k = ?").
     tidy() hands q to ask(), which returns what he sees (`p`):
       the given lines, maths, big; a "?" inside a given becomes a box (.slot), the box IS the question
       one small ask line in words, from six shapes and nothing else:
         Find k.  ·  What is f(−2)?  ·  Slope?  ·  If C = 92, find k.  ·  No solution. Find k.  ·  (a box, no ask line)
       plus, for f(?) = N, "Which x gives N?" at tier 1 and "f(x) = N. Find x." from tier 2 (the notation fades back in)
     Every ask ships twice: .ask.short for a timed rock, .ask.sat (the SAT sentence) that CSS shows on bosses, drifters and the
     practice card. `fill` is the canonical statement with ? where the answer goes ("h(?) = 16", "k = ?"): a crack shows it
     filled in, so the question is in words and the answer comes back in notation. Numbers in an ask are bold. */
  const SLOT = '<span class="slot">?</span>';
  const txt = h => String(h).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
  const isNum = h => /^−?(\d+(\.\d+)?(√\d+)?|<span class="frac">.*<\/span>)$/.test(h.trim());
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const low = s => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  const bold = h => h.replace(/(^|>)([^<]*)/g, (m, a, t) => a + t.replace(/−?\d+(\.\d+)?/g, '<b>$&</b>'));
  /* named quantities: the text before " = ?" → [short, SAT sentence]. Regexes may use $1 */
  const NOUNS = [
    [/^slope$/, 'Slope?', 'What is the slope of the line?'],
    [/^parallel slope$/, 'Parallel slope?', 'What is the slope of a line parallel to it?'],
    [/^⊥ slope$/, 'Perpendicular slope?', 'What is the slope of a line perpendicular to it?'],
    [/^y-intercept$/, 'y-intercept?', 'What is the y-coordinate of the y-intercept?'],
    [/^x-intercept$/, 'x-intercept?', 'What is the x-coordinate of the x-intercept?'],
    [/^x-intercepts$/, 'Both x-intercepts?', 'What are the x-coordinates of the x-intercepts?'],
    [/^x-int \+ y-int$/, 'x-intercept + y-intercept?', 'What is the sum of the x-intercept and the y-intercept?'],
    [/^median$/, 'Median?', 'What is the median?'],
    [/^mean$/, 'Mean?', 'What is the mean?'],
    [/^new mean$/, 'New mean?', 'What is the new mean?'],
    [/^total$/, 'Total?', 'What is the sum of the numbers?'],
    [/^new total$/, 'New total?', 'What is the new sum?'],
    [/^mean of a and b$/, 'Mean of a and b?', 'What is the mean of a and b?'],
    [/^mean of all (\d+)$/, 'Mean of all $1?', 'What is the mean of all $1 numbers?'],
    [/^number added$/, 'Number added?', 'What is the number that was added?'],
    [/^sum of solutions$/, 'Sum of the solutions?', 'What is the sum of the solutions?'],
    [/^sum of x-values$/, 'Sum of the x-values?', 'What is the sum of the x-coordinates of the solutions?'],
    [/^(positive|negative|smaller|larger) solution$/, cs => cap(cs[1]) + ' solution?', cs => 'What is the ' + cs[1] + ' solution?'],
    [/^(smaller|larger) ([xy])$/, cs => cap(cs[1]) + ' ' + cs[2] + '-value?', cs => 'What is the ' + cs[1] + ' value of ' + cs[2] + '?'],
    [/^larger − smaller$/, 'Larger − smaller?', 'What is the larger solution minus the smaller one?'],
    [/^other root$/, 'Other solution?', 'What is the other solution?'],
    [/^vertex x$/, 'Vertex x-coordinate?', 'What is the x-coordinate of the vertex?'],
    [/^lowest y$/, 'Minimum value of y?', 'What is the minimum value of y?'],
    [/^highest y$/, 'Maximum value of y?', 'What is the maximum value of y?'],
    [/^greatest f\(x\)$/, 'Maximum value of f(x)?', 'What is the maximum value of f(x)?'],
    [/^least f\(x\)$/, 'Minimum value of f(x)?', 'What is the minimum value of f(x)?'],
    [/^f is greatest at x$/, 'x where f(x) is greatest?', 'For what value of x does f(x) reach its maximum?'],
    [/^f is least at x$/, 'x where f(x) is least?', 'For what value of x does f(x) reach its minimum?'],
    [/^(greatest|least) integer ([a-z])$/, cs => cap(cs[1]) + ' integer ' + cs[2] + '?', cs => 'What is the ' + cs[1] + ' integer value of ' + cs[2] + '?'],
    [/^one integer x$/, 'One integer that works?', 'What is one integer solution to the inequality?'],
    [/^(greatest|least) ([xy]) on it$/, cs => cap(cs[1]) + ' ' + cs[2] + ' on the circle?', cs => 'What is the ' + cs[1] + ' ' + cs[2] + '-coordinate of a point on the circle?'],
    [/^radius$/, 'Radius?', 'What is the radius of the circle?'],
    [/^diameter$/, 'Diameter?', 'What is the diameter of the circle?'],
    [/^(hyp|hypotenuse)$/, 'Hypotenuse?', 'How long is the hypotenuse?'],
    [/^(missing side|other leg|opposite side|adjacent side|diagonal|short leg|long leg|leg)$/, cs => cap(cs[1]) + '?', cs => 'How long is the ' + cs[1] + '?'],
    [/^height$/, 'Height?', 'What is the height?'],
    [/^distance$/, 'Distance?', 'What is the distance between the points?'],
    [/^height up the wall$/, 'How high up the wall?', 'How far up the wall does the ladder reach?'],
    [/^side$/, 'Side?', 'How long is each side?'],
    [/^started at$/, 'Original value?', 'What was the original value?'],
    [/^before that step$/, 'Value before that step?', 'What was the value before that step?'],
    [/^centre to chord$/, 'Centre to chord?', 'How far is the chord from the centre?'],
    [/^original$/, 'Original value?', 'What was the original value?'],
    [/^original price$/, 'Original price?', 'What was the original price?'],
    [/^price before tax$/, 'Price before tax?', 'What was the price before tax?'],
    [/^amount added$/, 'Amount added?', 'How much was added?'],
    [/^amount taken off$/, 'Amount taken off?', 'How much was taken off?'],
    [/^final value$/, 'Final value?', 'What is the final value?'],
    [/^one multiplier$/, 'One multiplier for both?', 'What single multiplier does the same as both?'],
    [/^(% increase|% decrease)$/, cs => 'What ' + cs[1] + '?', cs => 'What is the percent ' + cs[1].slice(2) + '?'],
    [/^(\d+)(st|nd|rd|th) term$/, '$1$2 term?', 'What is the $1$2 term?'],
    [/^common difference$/, 'Common difference?', 'What is the common difference?'],
    [/^sum of (\d+) terms$/, 'Sum of the $1 terms?', 'What is the sum of the $1 terms?'],
    [/^rate$/, 'Rate?', 'What is the rate per unit of k?'],
    [/^fee$/, 'Fee?', 'What is the fixed fee?'],
    [/^slope of f$/, 'Slope of f?', 'What is the slope of f?'],
    [/^matching x on g$/, 'Matching x on g?', 'What is the x-coordinate of the matching point on g?'],
    [/^matching y on g$/, 'Matching y on g?', 'What is the y-coordinate of the matching point on g?'],
    [/^each angle$/, 'Each angle?', 'What is the measure of each angle, in degrees?'],
    [/^(smaller|larger) angle$/, cs => cap(cs[1]) + ' angle?', cs => 'What is the measure of the ' + cs[1] + ' angle, in degrees?'],
    [/^ways to pick (\d+) of (\d+)$/, 'Ways to pick $1 of $2?', 'How many ways can $1 be chosen from $2?'],
    [/^handshakes$/, 'How many handshakes?', 'How many handshakes are there in all?'],
    [/^(groups|pairs|teams|orders|ways)$/, 'How many $1?', 'How many different $1 are possible?'],
  ];
  /* a lone letter that the givens never define is a named quantity */
  const LETTERS = { V: ['Volume?', 'What is the volume?'], A: ['Area?', 'What is the area?'], d: ['Common difference?', 'What is the common difference?'], r: ['Radius?', 'What is the radius?'] };
  /* a condition that is a property, not a number: [short lead, SAT sentence lead] */
  const PROPS = {
    'no solution': v => ['No solution.', `For what value of ${v} does the system have no solution?`],
    '∞ solutions': (v, g) => ['∞ solutions.', `For what value of ${v} does ${g.length > 1 ? 'the system' : 'the equation'} have infinitely many solutions?`],
    'one solution': v => ['One solution.', `For what value of ${v} does the equation have exactly one solution?`],
    'y = mx + b': v => ['In y = mx + b,', `The line is written y = mx + b. What is the value of ${v}?`],
    'θ acute': () => ['θ acute.', 'Angle θ is acute.'],
    'linear': () => ['Linear.', 'The function is linear.'],
  };
  /* picking from one group of a two-way table (psd.prob_table): [short "If …", SAT sentence] */
  const GROUPS = {
    'walkers': ['If a walker', 'A student who walks'], 'by bus': ['If a bus rider', 'A student who takes the bus'],
    'passed': ['If passed', 'A student who passed'], 'failed': ['If failed', 'A student who failed'],
    'chose tea': ['If chose tea', 'A student who chose tea'], 'chose milk': ['If chose milk', 'A student who chose milk'],
  };
  const groupOf = g => GROUPS[g] || (/^in (\S+)$/.test(g) ? ['If in ' + g.slice(3), 'A student in ' + g.slice(3)] : /^class (\S+)$/.test(g) ? ['If in ' + g, 'A student in ' + g] : null);
  function splitLast(line, sep) {   // the last "; " that is not the tail of an entity (&lt; …)
    for (let i = line.lastIndexOf(sep); i > 0; i = line.lastIndexOf(sep, i - 1)) if (!/&[a-z]+$/.test(line.slice(0, i))) return [line.slice(0, i), line.slice(i + sep.length)];
    return [null, line];
  }
  function ask(q, o) {
    const lines = String(q).split(/<br\s*\/?>/), givens = [];
    let [fact, rest] = splitLast(lines.pop(), '; ');
    givens.push(...lines);
    let qual = null;
    const qm = /^(.*?\S): (.+)$/.exec(rest);                              // "no solution: k = ?" (a colon after a word, never " : " of a ratio)
    if (qm && !/ : /.test(qm[1])) { qual = qm[1]; rest = qm[2]; }
    if (qual && /^= /.test(qual)) { givens.push(qual); qual = null; }   // "= kx⁴: k = ?" is a continued equation
    if (qual) qual = qual.replace(/^at (?=[a-z] = )/, '');                 // "at x = −2: y = ?" is the condition x = −2
    const vOf = f => { for (const g of givens) { const m = new RegExp('(?:^|>)' + f + '\\(([a-z])\\)').exec(g); if (m) return m[1]; } return 'x'; };
    /* a lone "x = 4" over the ask is the condition of the ask */
    if (!fact && !qual && givens.length && /^[a-z] = −?[\d.]+$/.test(givens[givens.length - 1]) && /^.+ = \?$/.test(rest)) fact = givens.pop();
    const cond = h => {
      if (/^is −?[\d.]+$/.test(h)) return { lhs: 'this', s: 'If this is ' + h.slice(3), sat: 'If this expression is equal to ' + h.slice(3) };   // "4 less than 5 times n | is 11"
      const m = /^(.+?) (=|is) (.+)$/.exec(h); if (!m || !isNum(m[3])) return null;
      /* a value of f at a number, under another one ("f(5) = −2 | f(10) = −4"), is data, not a condition */
      if (/^[a-zA-Z]\(−?[\d.]+\)$/.test(txt(m[1])) && givens.some(g => /^[a-zA-Z]\(−?[\d.]+\) = /.test(txt(g)))) return null;
      const lhs = m[1]; if (m[2] === 'is') return { lhs, s: `If the ${lhs} is ${m[3]}`, sat: `If the ${lhs} is ${m[3]}` };
      if (!/^([a-zA-Z]|[a-zA-Z]\(.*\))$/.test(txt(lhs))) return null;
      return { lhs, rhs: m[3], s: `If ${lhs} = ${m[3]}`, sat: `If ${lhs} = ${m[3]}` }; };
    let short = null, sat = null, fill = null, c = null;
    const n = o.ans && o.ans.t !== 'num' ? o.ans.v.length : 1;
    let m;
    if ((m = /^([a-zA-Z])\(\?\) = (.+)$/.exec(rest)) && !qual) {          // backward function: f(?) = N
      if (fact) { givens.push(fact); fact = null; }
      const v = vOf(m[1]);
      short = o.tier <= 1 && !o.step ? `Which ${v} gives ${m[2]}?` : `${m[1]}(${v}) = ${m[2]}. Find ${v}.`;
      sat = `For what value of ${v} is ${m[1]}(${v}) = ${m[2]}?`;
      fill = rest;
    } else if ((m = /^how many (.+)\?$/.exec(rest))) {                     // already a question: "how many groups?"
      if (fact) { givens.push(fact); fact = null; }
      short = `How many ${m[1]}?`; sat = `How many different ${m[1]} are possible?`; fill = '? ' + m[1];
    } else if ((m = /^which term is (.+)\?$/.exec(rest))) {
      short = `Which term is ${m[1]}?`; sat = `Which term of the sequence is equal to ${m[1]}?`; fill = 'term ? = ' + m[1];
    } else if ((m = /^(.+) = \?$/.exec(rest)) && !/\?/.test(m[1])) {
      const lhs = m[1], t = txt(lhs), letter = /^[a-zA-Z]$/.test(t);
      fill = rest;
      const noun = NOUNS.find(([re]) => re.test(t));
      const defined = letter && givens.concat(fact || [], qual || []).some(g => new RegExp('(^|[^A-Za-z])' + t + '([^A-Za-z(]|$)').test(txt(g)));
      if (noun) { const cs = noun[0].exec(t), f = x => (typeof x === 'function' ? x(cs) : t.replace(noun[0], x)); short = f(noun[1]); sat = f(noun[2]); }
      else if (letter && !defined && LETTERS[t]) [short, sat] = LETTERS[t];
      else if (letter) {
        if (n === 2) { short = `Both values of ${t}?`; sat = `What are the two values of ${t}?`; }
        else if (n > 2) { const w = ['three', 'four', 'five'][n - 3] || 'the'; short = `All ${w} values of ${t}?`; sat = `What are all ${w} values of ${t}?`; }
        else { short = `Find ${t}.`; sat = `What is the value of ${t}?`; }
      } else if (!givens.length && !fact && !qual) short = null;          // one line of arithmetic: the box is the question
      else { short = `What is ${lhs}?`; sat = /^P\(/.test(t) ? `What is ${lhs}?` : `What is the value of ${lhs}?`; }
      if (short && fact) {
        if (t === 'value' && (c = cond(fact))) { short = `Value when ${c.lhs} = ${c.rhs}?`; sat = `What is the value of the expression when ${c.lhs} = ${c.rhs}?`; }
        else if ((c = cond(fact))) {
          const back = c.rhs && new RegExp('^([a-zA-Z])\\(' + t + '\\)$').exec(txt(c.lhs));   // f(a) = 16; a = ?
          if (back) fill = back[1] + '(?) = ' + c.rhs;
          if (back && o.tier <= 1 && !o.step) { const v = vOf(back[1]); short = `Which ${v} gives ${c.rhs}?`; sat = `For what value of ${v} is ${back[1]}(${v}) = ${c.rhs}?`; }
          else { short = c.s + ', ' + low(short); sat = c.sat + ', ' + low(sat); }
        } else givens.push(fact);
        fact = null;
      }
      if (short && qual) {
        const g = groupOf(qual), P = PROPS[qual];
        if ((c = cond(qual))) { short = c.s + ', ' + low(short); sat = c.sat + ', ' + low(sat); }
        else if (g && /^P\(/.test(t)) { short = `${g[0]}, ${lhs}?`; sat = `${g[1]} is picked at random. What is ${lhs}?`; }
        else if (qual === 'centre') { short = `Centre ${t}-coordinate?`; sat = `What is the ${t}-coordinate of the centre?`; fill = `centre ${t} = ?`; }
        else if (P) { const [a, b] = P(t, givens); short = a + ' ' + (/,$/.test(a) ? low(short) : short); sat = /\?$/.test(b) ? b : b + ' ' + sat; }
        else throw new Error('ask: no phrasing for the condition "' + qual + '"');
        qual = null;
      }
      if (!short) { givens.push(rest); fill = rest; }
    } else {                                                               // the ask is a box inside a line of notation
      if (fact) { givens.push(fact); fact = null; }
      if (qual) throw new Error('ask: a box after a condition: ' + rest);
      givens.push(rest);
      /* the boxed line, joined to the line it continues ("x² + 4x + 3 | = (x + ?)(x + ?)") or that continues it ("?% greater than 16 | = 64") */
      fill = givens.filter((g, i) => /\?/.test(g) || (/^= /.test(g) && /\?/.test(givens[i - 1] || '')) || (/^= /.test(givens[i + 1] || '') && /\?/.test(givens[i + 1]))).join(' ');
    }
    if (fact || qual) throw new Error('ask: unplaced fact in ' + q);
    if (/\?/.test(givens.join('')) && short) throw new Error('ask: a box and an ask line in one prompt: ' + q);
    let p = givens.map(g => g.replace(/\?/g, SLOT)).join('<br>');
    if (short) p += (p ? '<br>' : '') + (o.step ? '<span class="ask">' + bold(short) + '</span>' : '<span class="ask short">' + bold(short) + '</span><span class="ask sat">' + bold(sat) + '</span>');
    return { p, q, fill: fill || rest };
  }

  /* ================= ALGEBRA ================= */

  R('alg.solve_2step', [
    { tier: 1, gen() {
      const a = ri(2, 9), x = nz(-6, 12), b = nz(-15, 15), c = a * x + b, ans = N(x);
      return { p: L(lin(a, b) + ' = ' + num(c), 'x = ?'), ans,
        why: `Undo the ${num(abs(b))} first: ${a}x = ${num(c - b)}. Then ÷ ${a}.`,
        traps: T(ans, [c - b, 'stopped_early'], [I((c + b) / a), 'sign_flip']), _v: { k: 'eqs' } };
    } },
    { tier: 2, gen() {
      const v = pick(['x', 'x', 'n', 't', 'k']), kind = pick(['neg', 'frac', 'rev']);
      if (kind === 'neg') {
        const a = ri(2, 9), x = nz(-8, 10), b = ri(1, 20), c = b - a * x, ans = N(x);
        return { p: L(terms([[b, ''], [-a, v]]) + ' = ' + num(c), v + ' = ?'), ans,
          why: `Take ${b} from both sides: −${a}${v} = ${num(c - b)}. Dividing by −${a} flips the sign.`,
          traps: T(ans, [-x, 'sign_flip'], [c - b, 'stopped_early']), _v: { k: 'eqs' } };
      }
      if (kind === 'frac') {
        const a = ri(2, 8), t = nz(-6, 9), b = nz(-9, 9), c = t + b, ans = N(a * t);
        return { p: L(frac(v, a) + signed(b) + ' = ' + num(c), v + ' = ?'), ans,
          why: `Undo the ${num(abs(b))} first: ${v} ÷ ${a} = ${num(t)}. Then × ${a}.`,
          traps: T(ans, [t, 'stopped_early'], [a * c - b, 'undo_order']), _v: { k: 'eqs' } };
      }
      const a = ri(2, 9), x = nz(-6, 12), b = nz(-15, 15), c = a * x + b, ans = N(x);
      return { p: L(num(c) + ' = ' + terms([[b, ''], [a, v]]), v + ' = ?'), ans,
        why: `Same equation read right to left: ${a}${v} = ${num(c)} ${un(b)} = ${num(c - b)}.`,
        traps: T(ans, [c - b, 'stopped_early'], [I((c + b) / a), 'sign_flip']), _v: { k: 'eqs' } };
    } },
    { tier: 3, gen() {
      const a = pick([2, 3, 4, 5, 6, 8]), n = till(() => nz(-9, 11), n => gcd(n, a) === 1), b = nz(-9, 9), c = n + b, ans = N(n / a);
      return { p: L(lin(a, b) + ' = ' + num(c), 'x = ?'), ans, fmt: 'fraction',
        why: `${a}x = ${num(n)}, so x = ${rt(n, a)}. A fraction is a fine answer: do not round it.`,
        traps: T(ans, [n, 'stopped_early'], [a / n, 'ratio_upside_down']), _v: { k: 'eqs' } };
    } },
  ]);

  R('alg.solve_both_sides', [
    { tier: 1, gen() {
      const c = ri(1, 6), a = c + ri(1, 5), x = nz(-6, 10), b = nz(-12, 12), d = (a - c) * x + b, ans = N(x);
      return { p: L(lin(a, b) + ' = ' + lin(c, d), 'x = ?'), ans,
        why: `Take ${terms([[c, 'x']])} from both sides first: ${lin(a - c, b)} = ${num(d)}.`,
        traps: T(ans, [I((d - b) / (a + c)), 'sign_flip'], [I((d + b) / (a - c)), 'sign_flip'], [d - b, 'stopped_early']), _v: { k: 'eqs' } };
    } },
    { tier: 2, gen() {
      const v = pick(['x', 'x', 'n', 't', 'k']), a = ri(2, 6), x = nz(-8, 12), b = nz(-12, 12), ans = N(x);
      if (coin()) {
        const c = ri(1, 5), d = (a + c) * x + b;
        return { p: L(lin(a, b, v) + ' = ' + terms([[d, ''], [-c, v]]), v + ' = ?'), ans,
          why: `Add ${terms([[c, v]])} to both sides: ${lin(a + c, b, v)} = ${num(d)}.`,
          traps: T(ans, [I((d - b) / (a - c)), 'sign_flip'], [-x, 'sign_flip']), _v: { k: 'eqs' } };
      }
      const C = a + ri(1, 4), d = b - (C - a) * x;
      return { p: L(lin(a, b, v) + ' = ' + lin(C, d, v), v + ' = ?'), ans,
        why: `Fewer ${v}'s on the left, so move those: ${num(b)} = ${lin(C - a, d, v)}.`,
        traps: T(ans, [-x, 'sign_flip'], [I((d - b) / (a + C)), 'sign_flip']), _v: { k: 'eqs' } };
    } },
    { tier: 3, gen() {
      if (coin()) {
        const c = ri(1, 5), k = pick([2, 3, 4, 5, 6]), a = c + k, n = till(() => nz(-9, 9), n => gcd(n, k) === 1), b = nz(-9, 9), d = n + b, ans = N(n / k);
        return { p: L(lin(a, b) + ' = ' + lin(c, d), 'x = ?'), ans, fmt: 'fraction',
          why: `${k}x = ${num(n)}, so x = ${rt(n, k)}. Not every equation lands on a whole number.`,
          traps: T(ans, [k / n, 'ratio_upside_down'], [n, 'stopped_early']), _v: { k: 'eqs' } };
      }
      const h = pick([1, 3, 5]), c = ri(1, 5) / 2, a = c + h / 2, x = 2 * nz(-4, 6), b = nz(-9, 9), d = round((a - c) * x + b, 4), ans = N(x);
      return { p: L(lin(a, b) + ' = ' + lin(c, d), 'x = ?'), ans,
        why: `Decimals collect the same way: ${num(a - c)}x = ${num(d - b)}, so x = ${num(d - b)} ÷ ${num(a - c)}.`,
        traps: T(ans, [-x, 'sign_flip'], [I((d - b) / (a + c)), 'sign_flip']), _v: { k: 'eqs' } };
    } },
  ]);

  R('alg.solve_brackets', [
    { tier: 1, gen() {
      const a = ri(2, 9), b = nz(-9, 9), x = till(() => nz(-6, 12), x => x + b !== 0), c = a * (x + b), ans = N(x);
      return { p: L(`${a}(${lin(1, b)}) = ${num(c)}`, 'x = ?'), ans,
        why: `Quickest: ÷ ${a} first, so ${lin(1, b)} = ${num(c / a)}. No need to expand.`,
        traps: T(ans, [I((c - b) / a), 'partial_distribute'], [c / a, 'stopped_early']), _v: { k: 'eqs' } };
    } },
    { tier: 2, gen() {
      if (coin()) {
        const a = ri(3, 7), c = ri(1, a - 1), b = nz(-6, 6), x = nz(-9, 14), d = a * (x + b) - c * x, ans = N(x);
        return { p: L(`${a}(${lin(1, b)}) = ${lin(c, d)}`, 'x = ?'), ans,
          why: `Expand first (both terms): ${lin(a, a * b)} = ${lin(c, d)}. Then collect the x's.`,
          traps: T(ans, [I((d - b) / (a - c)), 'partial_distribute']), _v: { k: 'eqs' } };
      }
      const a = ri(2, 6), b = nz(-6, 6), c = nz(-9, 9), x = till(() => nz(-9, 14), x => x + b !== 0), d = a * (x + b) + c, ans = N(x);
      return { p: L(`${a}(${lin(1, b)})${signed(c)} = ${num(d)}`, 'x = ?'), ans,
        why: `Peel from the outside in: undo the ${num(abs(c))}, then ÷ ${a}, then undo the ${num(abs(b))}.`,
        traps: T(ans, [I((d - c - b) / a), 'partial_distribute'], [(d - c) / a, 'stopped_early']), _v: { k: 'eqs' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['minus', 'two', 'neg']);
      if (kind === 'minus') {
        const k = ri(1, 4), A = ri(5, 20), b = nz(-6, 6), x = nz(-9, 14), c = A - k * (x + b), ans = N(x);
        return { p: L(`${A} − ${k > 1 ? k : ''}(${lin(1, b)}) = ${num(c)}`, 'x = ?'), ans,
          why: `The minus hits both terms in the bracket: ${terms([[A, ''], [-k, 'x'], [-k * b, '']])} = ${num(c)}.`,
          traps: T(ans, [x + 2 * b, 'sign_flip'], [-x, 'sign_flip']), _v: { k: 'eqs' } };
      }
      if (kind === 'two') {
        const s = till(() => { const a = ri(2, 6), c = ri(2, 6), x = nz(-9, 14), b = nz(-6, 6); return { a, c, x, b, d: a * (x + b) / c - x }; },
          s => s.a !== s.c && Number.isInteger(s.d) && s.d !== 0 && abs(s.d) <= 12 && s.d !== s.b);
        const ans = N(s.x);
        return { p: L(`${s.a}(${lin(1, s.b)}) = ${s.c}(${lin(1, s.d)})`, 'x = ?'), ans,
          why: `Expand both sides: ${lin(s.a, s.a * s.b)} = ${lin(s.c, s.c * s.d)}. Then collect.`,
          traps: T(ans, [I((s.d - s.b) / (s.a - s.c)), 'partial_distribute'], [-s.x, 'sign_flip']), _v: { k: 'eqs' } };
      }
      const a = ri(2, 6), b = nz(-6, 6), x = till(() => nz(-9, 14), x => x + b !== 0), c = -a * (x + b), ans = N(x);
      return { p: L(`−${a}(${lin(1, b)}) = ${num(c)}`, 'x = ?'), ans,
        why: `÷ −${a} first: ${lin(1, b)} = ${num(c / -a)}. Watch the sign of that division.`,
        traps: T(ans, [c / a - b, 'sign_flip'], [c / -a, 'stopped_early']), _v: { k: 'eqs' } };
    } },
  ]);

  R('alg.target_expr', [
    { tier: 1, gen() {   // the whole left side scaled
      const a = ri(2, 5), k = ri(2, 4), b = nz(-6, 9), x = till(() => nz(-4, 9), x => a * x + b !== 0), c = a * x + b, ans = N(k * c);
      return { p: L(lin(a, b) + ' = ' + num(c), lin(k * a, k * b) + ' = ?'), ans,
        why: `${lin(k * a, k * b)} is ${k} × (${lin(a, b)}), so ${k} × ${pn(c)}. No need to find x.`,
        traps: T(ans, [x, 'answered_x'], [k * (c - b) + b, 'partial_distribute'], [c, 'stopped_early']), _v: { k: 'eqs' } };
    } },
    { tier: 1, gen() {   // the left side shifted
      const a = ri(2, 9), x = nz(-5, 9), b = nz(-9, 9), s = nz(-7, 7), c = a * x + b, ans = N(c + s);
      return { p: L(lin(a, b) + ' = ' + num(c), lin(a, b + s) + ' = ?'), ans,
        why: `${lin(a, b + s)} is ${num(abs(s))} ${s > 0 ? 'more' : 'less'} than ${lin(a, b)}: ${num(c)} ${s > 0 ? '+' : '−'} ${num(abs(s))}. No need to find x.`,
        traps: T(ans, [x, 'answered_x'], [c - s, 'sign_flip']), _v: { k: 'eqs' } };
    } },
    { tier: 2, gen() {
      if (coin()) {      // x is not a whole number: solving first is the slow road
        const a = pick([2, 3, 4, 5, 6, 7]), k = ri(2, 5), b = nz(-6, 9), c = till(() => nz(-12, 20), c => (c - b) % a !== 0), ans = N(k * c);
        return { p: L(lin(a, b) + ' = ' + num(c), lin(k * a, k * b) + ' = ?'), ans,
          why: `Do not solve for x (it is not even whole). The left side was multiplied by ${k}: ${k} × ${pn(c)}.`,
          traps: T(ans, [k * (c - b) + b, 'partial_distribute'], [c, 'stopped_early']), _v: { k: 'eqs' } };
      }
      const a = ri(2, 5), k = ri(2, 5), b = nz(-6, 8), x = till(() => nz(-5, 8), x => a * x + b !== 0), c = a * x + b, ans = N(c);
      return { p: L(lin(k * a, k * b) + ' = ' + num(k * c), lin(a, b) + ' = ?'), ans,
        why: `Every term on the left is ${k} × the target, so just ${num(k * c)} ÷ ${k}.`,
        traps: T(ans, [x, 'answered_x'], [k * c, 'stopped_early']), _v: { k: 'eqs' } };
    } },
    { tier: 3, gen() {
      if (coin(0.6)) {   // scale the x term, different constant
        const a = ri(2, 4), k = ri(2, 4), x = nz(-4, 8), b = nz(-6, 8), c = a * x + b, b2 = till(() => nz(-9, 9), v => v !== k * b), ans = N(k * (c - b) + b2);
        return { p: L(lin(a, b) + ' = ' + num(c), lin(k * a, b2) + ' = ?'), ans,
          why: `${a}x = ${num(c - b)}, so ${k * a}x = ${num(k * (c - b))}. Then ${b2 > 0 ? '+' : '−'} ${num(abs(b2))}. Still no need for x itself.`,
          traps: T(ans, [x, 'answered_x'], [k * c, 'partial_distribute'], [k * c + b2, 'partial_distribute']), _v: { k: 'eqs' } };
      }
      const a = ri(2, 5), b = till(() => nz(-5, 5), b => abs(b) !== 1), k = ri(2, 4), c = nz(-9, 12), up = coin();
      const e1 = terms([[a, 'x'], [b, 'y']]), e2 = terms([[k * a, 'x'], [k * b, 'y']]), ans = N(up ? k * c : c);
      return { p: L((up ? e1 : e2) + ' = ' + num(up ? c : k * c), (up ? e2 : e1) + ' = ?'), ans,
        why: up ? `That is ${k} × the first line, term by term: ${k} × ${pn(c)}. x and y stay unknown.` : `Every term was divided by ${k}: ${num(k * c)} ÷ ${k}. x and y stay unknown.`,
        traps: T(ans, [up ? c : k * c, 'stopped_early']), _v: { k: 'lin2' } };
    } },
    { tier: 2, boss: true, gen() {
      const a = ri(3, 6), c = ri(1, a - 2), b = nz(-6, 6), x = till(() => nz(-3, 12), x => x !== 1 && a * (x + b) - c * x !== 0), d = a * (x + b) - c * x;
      const tg = pick([[1, -ri(1, 6)], [1, ri(1, 6)], [2, nz(-5, 5)], [ri(3, 5), 0]]), want = tg[0] * x + tg[1], ans = N(want), target = lin(tg[0], tg[1]);
      return { p: L(`${a}(${lin(1, b)}) = ${lin(c, d)}`, target + ' = ?'), ans,
        why: `Expand: ${lin(a, a * b)} = ${lin(c, d)}, so x = ${num(x)}. The question wants ${target}: ${num(want)}.`,
        traps: T(ans, [x, 'answered_x'], [tg[0] * I((d - b) / (a - c)) + tg[1], 'partial_distribute']),
        steps: [
          { p: `${a}(${lin(1, b)}) = ${a}x ${b > 0 ? '+' : '−'} ?`, ans: N(abs(a * b)), note: `expanded: ${lin(a, a * b)}`, _v: { k: 'blank' } },
          { p: L(lin(a, a * b) + ' = ' + lin(c, d), 'x = ?'), ans: N(x), note: `x = ${num(x)}, but read what is asked`, _v: { k: 'eqs' } },
          { p: L('x = ' + num(x), target + ' = ?'), ans, note: '', _v: { k: 'eqs' } }],
        _v: { k: 'eqs' } };
    } },
  ]);

  /* phrases for alg.translate (each fits one 22-character line): text, value at x, the classic misreading, its code */
  const PHRASE = [
    { t: (k, v) => `${k} less than twice ${v}`, f: (x, k) => 2 * x - k, w: (x, k) => k - 2 * x, e: 'less_than_reversed' },
    { t: (k, v) => `${k} less than 3 times ${v}`, f: (x, k) => 3 * x - k, w: (x, k) => k - 3 * x, e: 'less_than_reversed' },
    { t: (k, v) => `${k} more than half of ${v}`, f: (x, k) => x / 2 + k, w: (x, k) => (x + k) / 2, e: 'bracket_dropped', even: 1 },
    { t: (k, v) => `${v} plus ${k}, then doubled`, f: (x, k) => 2 * (x + k), w: (x, k) => x + 2 * k, e: 'bracket_dropped' },
    { t: (k, v) => `${v} less than ${k}`, f: (x, k) => k - x, w: (x, k) => x - k, e: 'less_than_reversed' },
    { t: (k, v) => `${k} subtracted from ${v}`, f: (x, k) => x - k, w: (x, k) => k - x, e: 'less_than_reversed' },
    { t: (k, v) => `${v} plus ${k}, then halved`, f: (x, k) => (x + k) / 2, w: (x, k) => x + k / 2, e: 'bracket_dropped', evenSum: 1 },
    { t: (k, v) => `${k} less than ${v} squared`, f: (x, k) => x * x - k, w: (x, k) => k - x * x, e: 'less_than_reversed' },
  ];
  /* phrase = total → solve: text, the algebra, forward value (to build the total), the slip */
  const PHRASE_EQ = [
    { t: (k, m, v) => `${k} less than ${m} times ${v}`, x: (k, m, v) => `${m}${v} − ${k}`, f: (x, k, m) => m * x - k, w: (T_, k, m) => (T_ - k) / m, e: 'sign_flip' },
    { t: (k, m, v) => `${k} more than ${m} times ${v}`, x: (k, m, v) => `${m}${v} + ${k}`, f: (x, k, m) => m * x + k, w: (T_, k, m) => (T_ + k) / m, e: 'sign_flip' },
    { t: (k, m, v) => `${v} plus ${k}, then times ${m}`, x: (k, m, v) => `${m}(${v} + ${k})`, f: (x, k, m) => m * (x + k), w: (T_, k, m) => (T_ - k) / m, e: 'bracket_dropped' },
    { t: (k, m, v) => `half of ${v}, plus ${k}`, x: (k, m, v) => `${v} ÷ 2 + ${k}`, f: (x, k) => x / 2 + k, w: (T_, k) => 2 * T_ - k, e: 'undo_order', even: 1 },
    { t: (k, m, v) => `${v} less than ${k}`, x: (k, m, v) => `${k} − ${v}`, f: (x, k) => k - x, w: (T_, k) => T_ + k, e: 'less_than_reversed', big: 1 },
    { t: (k, m, v) => `${k} less than half of ${v}`, x: (k, m, v) => `${v} ÷ 2 − ${k}`, f: (x, k) => x / 2 - k, w: (T_, k) => 2 * T_ + k, e: 'undo_order', even: 1 },
  ];
  R('alg.translate', [
    { tier: 1, gen() {
      const ph = pick(PHRASE), v = pick(['x', 'x', 'n']), k = ri(2, 9);
      const x = till(() => ri(3, 12), x => (!ph.even || x % 2 === 0) && (!ph.evenSum || (x + k) % 2 === 0) && x !== k && ph.f(x, k) !== ph.w(x, k));
      const ans = N(ph.f(x, k));
      return { p: L(ph.t(k, v), `${v} = ${x}; value = ?`), ans,
        why: ph.e === 'less_than_reversed' ? `"Less than" and "subtracted from" put the first number last: ${num(ph.f(x, k))}, not ${num(ph.w(x, k))}.` : `"Then" means finish the first part before the next: ${num(ph.f(x, k))}, not ${num(ph.w(x, k))}.`,
        traps: T(ans, [ph.w(x, k), ph.e]), _v: { k: 'phrase' } };
    } },
    { tier: 2, gen() {
      const ph = pick(PHRASE_EQ), v = pick(['n', 'n', 'x']), m = ri(2, 5), k = ph.big ? ri(12, 30) : ri(2, 9);
      const x = till(() => ri(2, 16), x => !ph.even || x % 2 === 0), tot = ph.f(x, k, m), ans = N(x);
      return { p: L(ph.t(k, m, v), `is ${num(tot)}; ${v} = ?`), ans,
        why: `Write it as algebra first: ${ph.x(k, m, v)} = ${num(tot)}. Then solve.`,
        traps: T(ans, [I(ph.w(tot, k, m)), ph.e]), _v: { k: 'phrase_eq' } };
    } },
  ]);

  R('alg.fee_rate', [
    { tier: 1, gen() {
      const [C, k] = pick([['C', 'k'], ['T', 'h'], ['P', 'n'], ['C', 'd']]), fee = ri(4, 40), rate = till(() => ri(2, 9), r => r !== fee), n = ri(3, 15), tot = fee + rate * n;
      const rule = C + ' = ' + (coin() ? terms([[fee, ''], [rate, k]]) : terms([[rate, k], [fee, '']]));
      if (coin(0.4)) {
        const ans = N(tot);
        return { p: L2(rule, `${k} = ${n}`, C + ' = ?'), ans, why: `Rate × amount first, then the fixed part: ${rate} × ${n} + ${fee}.`,
          traps: T(ans, [(fee + rate) * n, 'order_of_ops'], [rate * n, 'dropped_constant']), _v: { k: 'eqs' } };
      }
      const ans = N(n);
      return { p: L2(rule, `${C} = ${tot}`, k + ' = ?'), ans, why: `Take the fixed ${fee} off first: ${rate}${k} = ${tot - fee}. Then ÷ ${rate}.`,
        traps: T(ans, [I(tot / rate), 'rate_as_total'], [I((tot - rate) / fee), 'swap_fee_rate'], [tot - fee, 'stopped_early']), _v: { k: 'eqs' } };
    } },
    { tier: 2, gen() {
      const [C, k] = pick([['C', 'k'], ['T', 'h'], ['P', 'n'], ['C', 'm']]), rate = pick([0.5, 1.5, 2.5, 3.5, 4.5, 0.25, 0.75, 1.25]), fee = pick([3.5, 4.5, 5, 8, 12, 20, 7.5, 2.5]);
      const n = (rate * 4) % 2 ? 4 * ri(2, 9) : 2 * ri(2, 14), tot = round(fee + rate * n, 2);
      const rule = C + ' = ' + terms([[fee, ''], [rate, k]]);
      if (coin(0.3)) {
        const ans = N(tot);
        return { p: L2(rule, `${k} = ${n}`, C + ' = ?'), ans, why: `${num(rate)} × ${n} = ${num(rate * n)}, then add the fixed ${num(fee)}.`,
          traps: T(ans, [round((fee + rate) * n, 2), 'order_of_ops'], [rate * n, 'dropped_constant']), _v: { k: 'eqs' } };
      }
      const ans = N(n);
      return { p: L2(rule, `${C} = ${num(tot)}`, k + ' = ?'), ans,
        why: `Fixed part off first: ${num(rate)}${k} = ${num(round(tot - fee, 2))}. × ${(rate * 2) % 1 ? 4 : 2} on both sides clears the decimal: ${terms([[rate * ((rate * 2) % 1 ? 4 : 2), k]])} = ${num(round((tot - fee) * ((rate * 2) % 1 ? 4 : 2), 2))}.`,
        traps: T(ans, [I(tot / rate), 'rate_as_total'], [round(tot - fee, 2), 'stopped_early'], [I((tot - fee) * rate), 'undo_order']), _v: { k: 'eqs' } };
    } },
    { tier: 3, gen() {
      const rate = ri(2, 9), fee = till(() => ri(3, 30), f => f !== rate), k1 = ri(2, 5), k2 = k1 + ri(2, 5), wantFee = coin(0.65), ans = N(wantFee ? fee : rate);
      return { p: L('C = fee + rate·k', table('k', [k1, k2], 'C', [fee + rate * k1, fee + rate * k2]), (wantFee ? 'fee' : 'rate') + ' = ?'), ans,
        why: `${k2 - k1} more k cost ${rate * (k2 - k1)} more, so the rate is ${rate}. Then fee = ${fee + rate * k1} − ${rate} × ${k1}.`,
        traps: T(ans, [wantFee ? rate : fee, 'swap_fee_rate'], [rate * (k2 - k1), 'diff_not_rate'], [I((fee + rate * k1) / k1), 'assumed_proportional']), _v: { k: 'fee2' } };
    } },
  ]);

  R('alg.fn_eval', [
    { tier: 1, gen() {   // a rule
      const [f, v] = pick(FV), a = pick([-4, -3, -2, 2, 3, 4, 5, 6]), b = nz(-9, 9), x = till(() => ri(-4, 9), x => x !== 0 && x !== 1), ans = N(a * x + b);
      return { p: L(def(f, v, lin(a, b, v)), call(f, x) + ' = ?'), ans,
        why: `${call(f, x)} means: put ${num(x)} in place of ${v}. ${num(a)} × ${pn(x)} ${b > 0 ? '+' : '−'} ${num(abs(b))} = ${num(a * x + b)}.`,
        traps: T(ans, [a * x, 'dropped_constant'], [x < 0 ? -a * x + b : NaN, 'sign_flip']), _v: { k: 'fn' } };
    } },
    { tier: 1, gen() {   // a table: add or subtract two outputs
      const [f, v] = pick(FV), xs = [1, 2, 3, 4], ys = U.distinct(4, () => ri(-9, 20)), y = x => ys[x - 1], plus = coin();
      const [a, b] = plus ? pick([[1, 2], [2, 1], [1, 3], [3, 1]]) : pick([[3, 1], [4, 1], [4, 2], [3, 2], [4, 3], [2, 1]]);
      const ans = N(plus ? y(a) + y(b) : y(a) - y(b));
      return { p: L(table(v, xs, call(f, v), ys), `${call(f, a)} ${plus ? '+' : '−'} ${call(f, b)} = ?`), ans,
        why: `${call(f, a)} is the number under ${a}: ${num(y(a))}. ${call(f, b)} = ${num(y(b))}. Then ${plus ? 'add' : 'subtract'}.`,
        traps: T(ans, [y(plus ? a + b : a - b), 'fn_splits_over_plus'], [plus ? a + b : a - b, 'input_output_swapped']), _v: { k: 'fn', tag: 'table' } };
    } },
    { tier: 2, gen() {   // a rule, then something built from its outputs
      const [f, v] = pick(FV), a = pick([-3, -2, 2, 3, 4, 5]), b = nz(-8, 8), g = x => a * x + b, kind = pick(['sum', 'scale', 'inside', 'neg', 'diff']);
      const rule = def(f, v, lin(a, b, v));
      if (kind === 'sum' || kind === 'inside' || kind === 'diff') {
        const p = ri(2, 6), q = till(() => ri(1, 5), q => q !== p && (kind !== 'diff' || q < p));
        if (kind === 'sum') { const ans = N(g(p) + g(q));
          return { p: L(rule, `${call(f, p)} + ${call(f, q)} = ?`), ans, why: `Run the machine twice: ${num(g(p))} and ${num(g(q))}, then add. It is not ${call(f, p + q)}: the ${num(b)} counts twice.`,
            traps: T(ans, [g(p + q), 'fn_splits_over_plus']), _v: { k: 'fn' } }; }
        if (kind === 'inside') { const ans = N(g(p + q));
          return { p: L(rule, `${f}(${p} + ${q}) = ?`), ans, why: `Finish the inside first: ${f}(${p + q}) = ${num(g(p + q))}. Not ${call(f, p)} + ${call(f, q)}.`,
            traps: T(ans, [g(p) + g(q), 'fn_splits_over_plus']), _v: { k: 'fn' } }; }
        const ans = N(g(p) - g(q));
        return { p: L(rule, `${call(f, p)} − ${call(f, q)} = ?`), ans, why: `${num(g(p))} − ${pn(g(q))}. The constants cancel, so it is also ${num(a)} × ${p - q}: but it is not ${call(f, p - q)}.`,
          traps: T(ans, [g(p - q), 'fn_splits_over_plus']), _v: { k: 'fn' } };
      }
      if (kind === 'scale') {
        const k = ri(2, 4), p = ri(2, 5), ans = N(k * g(p));
        return { p: L(rule, `${k}·${call(f, p)} = ?`), ans, why: `Machine first: ${call(f, p)} = ${num(g(p))}. Then × ${k}. The ${k} stays outside: it is not ${call(f, k * p)}.`,
          traps: T(ans, [g(k * p), 'fn_scale_inside']), _v: { k: 'fn' } };
      }
      const x = -ri(2, 9), a2 = -ri(2, 5), ans = N(a2 * x + b);
      return { p: L(def(f, v, lin(a2, b, v)), call(f, x) + ' = ?'), ans, why: `Negative × negative: ${num(a2)} × ${pn(x)} = ${num(a2 * x)}. Then ${b > 0 ? '+' : '−'} ${num(abs(b))}.`,
        traps: T(ans, [-a2 * x + b, 'sign_flip'], [a2 * x, 'dropped_constant']), _v: { k: 'fn' } };
    } },
    { tier: 2, gen() {   // a table, looked up twice
      const [f, v] = pick(FV), xs = [1, 2, 3, 4], x0 = pick(xs), y0 = pick(xs.filter(x => x !== x0));
      const out = till(() => ri(-9, 30), o => o !== y0 && !xs.includes(o)), ys = [];
      const others = till(() => U.distinct(2, () => ri(-9, 30)), o => o.length === 2 && !o.includes(out) && !o.includes(y0));
      for (const x of xs) ys.push(x === x0 ? y0 : x === y0 ? out : others.pop());
      const ans = N(out);
      return { p: L(table(v, xs, call(f, v), ys), `${f}(${call(f, x0)}) = ?`), ans,
        why: `Inside first: ${call(f, x0)} = ${y0}. That ${y0} is the next input: ${call(f, y0)} = ${num(out)}.`,
        traps: T(ans, [y0, 'stopped_early'], [y0 * y0, 'fn_as_product'], [x0 * y0, 'fn_as_product']), _v: { k: 'fn', tag: 'table' } };
    } },
    { tier: 3, gen() {   // two machines
      const a1 = ri(2, 5), b1 = nz(-6, 6), a2 = pick([-3, -2, -1, 1, 2, 3]), b2 = nz(-6, 6), f = x => a1 * x + b1, g = x => a2 * x + b2;
      const p = nz(-3, 6), q = till(() => nz(-3, 6), q => q !== p), kind = pick(['diff', 'sum', 'prod']);
      const d1 = def('f', 'x', lin(a1, b1)), d2 = def('g', 'x', lin(a2, b2));
      if (kind === 'diff') { const ans = N(f(p) - g(p));
        return { p: L(d1, d2, `${call('f', p)} − ${call('g', p)} = ?`), ans, why: `Each machine on its own: f gives ${num(f(p))}, g gives ${num(g(p))}. Then subtract (mind the signs).`,
          traps: T(ans, [f(p) + g(p), 'sign_flip'], [g(p) - f(p), 'sign_flip']), _v: { k: 'fn' } }; }
      if (kind === 'sum') { const ans = N(f(p) + g(q));
        return { p: L(d1, d2, `${call('f', p)} + ${call('g', q)} = ?`), ans, why: `${num(p)} goes into f (${num(f(p))}), ${num(q)} goes into g (${num(g(q))}). Each input has its own machine.`,
          traps: T(ans, [f(q) + g(p), 'input_output_swapped'], [f(p + q), 'fn_splits_over_plus']), _v: { k: 'fn' } }; }
      const ans = N(f(p) * g(q));
      return { p: L(d1, d2, `${call('f', p)}·${call('g', q)} = ?`), ans, why: `Outputs first: ${num(f(p))} and ${num(g(q))}. Only then multiply.`,
        traps: T(ans, [f(p) + g(q), 'sign_flip']), _v: { k: 'fn' } };
    } },
    { tier: 3, boss: true, gen() {   // composition both ways round, or backwards through two machines
      const [a1, b1, a2, b2] = till(() => [pick([2, 3, 4, -2]), nz(-5, 6), pick([1, 2, 3, -1]), nz(-6, 6)], ([a1, b1, a2, b2]) => b2 * (a1 - 1) !== b1 * (a2 - 1));
      const f = x => a1 * x + b1, g = x => a2 * x + b2, d1 = def('f', 'x', lin(a1, b1)), d2 = def('g', 'x', lin(a2, b2));
      if (coin()) {
        const k = nz(-3, 5), fg = f(g(k)), gf = g(f(k)), ans = N(fg - gf);
        return { p: L(d1, d2, `f(g(${num(k)})) − g(f(${num(k)})) = ?`), ans,
          why: `Inside first each time: f(${num(g(k))}) = ${num(fg)} and g(${num(f(k))}) = ${num(gf)}. Order matters.`,
          traps: T(ans, [0, 'composition_order'], [gf - fg, 'sign_flip'], [fg, 'stopped_early'], [fg + gf, 'sign_flip']),
          steps: [
            { p: L(d1, d2, `f(g(${num(k)})) = ?`), ans: N(fg), note: `g first: ${num(g(k))}, then f: ${num(fg)}`, _v: { k: 'fn' } },
            { p: L(d1, d2, `g(f(${num(k)})) = ?`), ans: N(gf), note: `f first: ${num(f(k))}, then g: ${num(gf)}`, _v: { k: 'fn' } },
            { p: L(`${num(fg)} − ${pn(gf)} = ?`), ans, note: '', _v: { k: 'arith' } }],
          _v: { k: 'fn' } };
      }
      const a = nz(-4, 7), u = g(a), y = f(u), ans = N(a);
      return { p: L(d1, d2, `f(g(a)) = ${num(y)}; a = ?`), ans,
        why: `Outside in: f(?) = ${num(y)} needs ${num(u)}, so g(a) = ${num(u)} and a = ${num(a)}.`,
        traps: T(ans, [u, 'stopped_early'], [f(g(y)), 'input_output_swapped'], [I((I((y - b2) / a2) - b1) / a1), 'composition_order']),
        steps: [
          { p: L(d1, `f(?) = ${num(y)}`), ans: N(u), note: `f(${num(u)}) = ${num(y)}, so g(a) must be ${num(u)}`, _v: { k: 'fnback' } },
          { p: L(d2, `g(a) = ${num(u)}; a = ?`), ans, note: '', _v: { k: 'fnback' } }],
        _v: { k: 'fnback' } };
    } },
  ]);

  R('alg.fn_backward', [
    { tier: 1, gen() {   // a rule, output known
      const [f, v] = pick(FV), a = ri(2, 7), b = nz(-9, 12), x = nz(-9, 15), y = a * x + b, ans = N(x), blank = coin();
      return { p: blank ? L(def(f, v, lin(a, b, v)), `${f}(?) = ${num(y)}`) : L2(def(f, v, lin(a, b, v)), `${f}(a) = ${num(y)}`, 'a = ?'), ans,
        why: `${num(y)} is the output, not the input. Solve ${lin(a, b, v)} = ${num(y)}: undo the ${num(abs(b))}, then ÷ ${a}.`,
        traps: T(ans, [a * y + b, 'input_output_swapped'], [I((y + b) / a), 'sign_flip'], [y - b, 'stopped_early']), _v: { k: 'fnback' } };
    } },
    { tier: 1, gen() {   // a table read right to left
      const [f, v] = pick(FV), xs = U.distinct(4, () => ri(-6, 20)).sort((a, b) => a - b), i = ri(0, 3), j = till(() => ri(0, 3), j => j !== i);
      const target = xs[j], ys = [];
      const fill = till(() => U.distinct(3, () => ri(-9, 20)), o => o.length === 3 && !o.includes(target));
      for (let k = 0; k < 4; k++) ys.push(k === i ? target : fill.pop());
      const ans = N(xs[i]);
      return { p: L(table(v, xs, call(f, v), ys), `${f}(?) = ${num(target)}`), ans,
        why: `${f}(?) = ${num(target)} asks which input gives ${num(target)}: find ${num(target)} in the bottom row, read the top.`,
        traps: T(ans, [ys[j], 'input_output_swapped']), _v: { k: 'fnback', tag: 'table' } };
    } },
    { tier: 2, gen() {
      const [f, v] = pick(FV), kind = pick(['neg', 'fracsum', 'fracx', 'ask']);
      if (kind === 'neg') {
        const a = ri(2, 6), b = ri(5, 30), x = nz(-5, 9), y = b - a * x, ans = N(x);
        return { p: L(def(f, v, terms([[b, ''], [-a, v]])), `${f}(?) = ${num(y)}`), ans, why: `Solve ${terms([[b, ''], [-a, v]])} = ${num(y)}: −${a}${v} = ${num(y - b)}, and ÷ −${a} flips the sign.`,
          traps: T(ans, [-x, 'sign_flip'], [b - a * y, 'input_output_swapped']), _v: { k: 'fnback' } };
      }
      if (kind === 'fracsum') {
        const d = ri(2, 5), b = nz(-7, 7), y = nz(-4, 9), x = d * y - b, ans = N(x);
        return { p: L(def(f, v, frac(lin(1, b, v), d)), `${f}(?) = ${num(y)}`), ans, why: `Undo in reverse order: × ${d} first (${num(d * y)}), then undo the ${num(abs(b))}.`,
          traps: T(ans, [d * (y - b), 'undo_order'], [I((y + b) / d), 'input_output_swapped']), _v: { k: 'fnback' } };
      }
      if (kind === 'fracx') {
        const d = ri(2, 5), b = nz(-7, 7), t = nz(-4, 8), y = t + b, ans = N(d * t);
        return { p: L(def(f, v, frac(v, d) + signed(b)), `${f}(?) = ${num(y)}`), ans, why: `Undo the ${num(abs(b))} first (${num(t)}), then × ${d}.`,
          traps: T(ans, [d * y - b, 'undo_order'], [t, 'stopped_early']), _v: { k: 'fnback' } };
      }
      const a = ri(2, 6), b = nz(-9, 9), x = nz(-4, 8), y = a * x + b, m = pick([2, 3, 10]), ans = N(m * x);
      return { p: L2(def(f, v, lin(a, b, v)), `${f}(a) = ${num(y)}`, `${m}a = ?`), ans, why: `First the input: ${lin(a, b, 'a')} = ${num(y)} gives a = ${num(x)}. The question wants ${m}a.`,
        traps: T(ans, [x, 'answered_x'], [m * y, 'input_output_swapped']), _v: { k: 'fnback' } };
    } },
    { tier: 3, gen() {   // a square inside: two inputs give the same output
      const [f, v] = pick(FV);
      if (coin()) {
        const x = ri(2, 9), c = nz(-10, 10), y = x * x + c, ans = SET(x, -x);
        return { p: L(def(f, v, poly(1, 0, c, v)), `${f}(?) = ${num(y)}`), ans, why: `${v}² = ${x * x} has two answers, ${x} and −${x}: both inputs give ${num(y)}.`,
          traps: T(ans, [y * y + c, 'input_output_swapped'], [(y - c) / 2, 'double_not_square']), _v: { k: 'fnback' } };
      }
      const h = nz(-5, 5), r = ri(2, 7), ans = SET(h + r, h - r);
      return { p: L(def(f, v, `(${lin(1, -h, v)})²`), `${f}(?) = ${r * r}`), ans, why: `The bracket must be ${r} or −${r}: ${v} = ${num(h)} + ${r} or ${num(h)} − ${r}.`,
        traps: T(ans, [-h + r, 'sign_flip'], [-h - r, 'sign_flip']), _v: { k: 'fnback' } };
    } },
    { tier: 2, boss: true, gen() {   // linear f from two of its values
      const m = nz(-4, 5), x1 = ri(1, 4), d = ri(2, 4), x2 = x1 + d, x3 = pick([x2 + d, x2 + 2 * d, x2 + d, 0]), b = nz(-6, 9), f = x => m * x + b, ans = N(f(x3));
      return { p: L('f is linear', `f(${x1}) = ${num(f(x1))}, f(${x2}) = ${num(f(x2))}`, `f(${x3}) = ?`), ans,
        why: `From ${x1} to ${x2} the output moves ${num(m * d)}: that is ${num(m)} per 1 of x. Step from ${x2} to ${x3}: ${num(f(x2))} ${m * (x3 - x2) >= 0 ? '+' : '−'} ${num(abs(m * (x3 - x2)))}.`,
        traps: T(ans, [I(f(x1) * x3 / x1), 'assumed_proportional'], [I(f(x2) * x3 / x2), 'assumed_proportional'], [x3 === x1 + x2 ? f(x1) + f(x2) : NaN, 'fn_splits_over_plus'], [m, 'stopped_early']),
        steps: [
          { p: L(`f(${x1}) = ${num(f(x1))}, f(${x2}) = ${num(f(x2))}`, 'slope of f = ?'), ans: N(m), note: `slope ${num(m)}: every +1 of x moves f by ${num(m)}`, _v: { k: 'rate2' } },
          { p: L(`f(${x2}) = ${num(f(x2))}, slope ${num(m)}`, `f(${x3}) = ?`), ans, note: `${x3 - x2 >= 0 ? x3 - x2 + ' steps on' : x2 - x3 + ' steps back'} from ${x2}`, _v: { k: 'slope_step' } }],
        _v: { k: 'fn2pt' } };
    } },
    { tier: 3, boss: true, gen() {   // the output is itself an expression in a
      const [f, v] = pick(FV), a = ri(3, 7), c = ri(1, a - 1), x = nz(-9, 14), b = nz(-9, 9), d = (a - c) * x + b, ans = N(x);
      return { p: L(def(f, v, lin(a, b, v)), `${f}(a) = ${lin(c, d, 'a')}`, 'a = ?'), ans,
        why: `${f}(a) means the rule with a in it: ${lin(a, b, 'a')}. So ${lin(a, b, 'a')} = ${lin(c, d, 'a')}, an ordinary equation.`,
        traps: T(ans, [I((d - b) / (a + c)), 'sign_flip'], [I(d / (a - c)), 'dropped_constant']),
        steps: [
          { p: L(def(f, v, lin(a, b, v)), `${f}(a) = ${a}a ${b > 0 ? '+' : '−'} ?`), ans: N(abs(b)), note: `${f}(a) = ${lin(a, b, 'a')}`, _v: { k: 'blank' } },
          { p: L(lin(a, b, 'a') + ' = ' + lin(c, d, 'a'), 'a = ?'), ans, note: '', _v: { k: 'eqs' } }],
        _v: { k: 'fnback' } };
    } },
  ]);

  R('alg.slope_2pt', [
    { tier: 1, gen() {
      const m = coin(0.06) ? 0 : nz(-6, 6), x1 = ri(-5, 6), dx = nz(-4, 4), y1 = ri(-8, 9), x2 = x1 + dx, y2 = y1 + m * dx, ans = N(m);
      return { p: L(pt(x1, y1) + ' and ' + pt(x2, y2), 'slope = ?'), ans,
        why: `Rise ÷ run, same order top and bottom: (${num(y2)} − ${pn(y1)}) ÷ (${num(x2)} − ${pn(x1)}) = ${num(y2 - y1)} ÷ ${pn(dx)}.`,
        traps: T(ans, [-m, 'slope_sign'], [1 / m, 'slope_upside_down'], [y2 - y1, 'rise_only'], [y1 - y2, 'rise_only']), _v: { k: 'slope' } };
    } },
    { tier: 2, gen() {
      const dx0 = ri(2, 6), dy0 = till(() => nz(-7, 7), d => gcd(d, dx0) === 1), s = pick([1, 1, 2, -1]), dx = dx0 * s, dy = dy0 * s;
      const [x1, y1] = till(() => [ri(-5, 5), ri(-6, 6)], ([x1, y1]) => (pt(x1, y1) + ' and ' + pt(x1 + dx, y1 + dy)).length <= 22), x2 = x1 + dx, y2 = y1 + dy, ans = N(dy0 / dx0);
      if (x1 >= 0 && x2 >= 0 && coin(0.5)) return { p: L2(`f(${num(x1)}) = ${num(y1)}`, `f(${num(x2)}) = ${num(y2)}`, 'slope = ?'), ans, fmt: 'fraction',
        why: `f(${num(x1)}) = ${num(y1)} is the point (${num(x1)}, ${num(y1)}). Change in output ÷ change in input: ${num(dy)} ÷ ${pn(dx)}.`,
        traps: T(ans, [dx0 / dy0, 'slope_upside_down'], [-dy0 / dx0, 'slope_sign']), _v: { k: 'slope' } };
      return { p: L(pt(x1, y1) + ' and ' + pt(x2, y2), 'slope = ?'), ans, fmt: 'fraction',
        why: `Rise ${num(dy)} over run ${num(dx)}: y on top. As a fraction: ${rt(dy0, dx0)}.`,
        traps: T(ans, [dx0 / dy0, 'slope_upside_down'], [-dy0 / dx0, 'slope_sign']), _v: { k: 'slope' } };
    } },
    { tier: 3, gen() {   // a missing coordinate
      const mn = nz(-5, 5), md = pick([1, 1, 1, 2, 3]), g = gcd(mn, md), n = mn / g, d = md / g, x1 = ri(-4, 5), dx = d * nz(-3, 3), y1 = ri(-6, 8), x2 = x1 + dx, y2 = y1 + n * dx / d;
      const hideY = coin(0.7), ans = N(hideY ? y2 : x2);
      return { p: L(pt(x1, y1) + ' and ' + (hideY ? `(${num(x2)}, k)` : `(k, ${num(y2)})`), 'slope = ' + fr(n, d), 'k = ?'), ans,
        why: hideY ? `Run is ${num(dx)}, so rise = slope × run = ${num(n * dx / d)}. Add that to ${num(y1)}.` : `Rise is ${num(y2 - y1)}, so run = rise ÷ slope = ${num(dx)}. Add that to ${num(x1)}.`,
        traps: T(ans, hideY ? [y1 - n * dx / d, 'slope_sign'] : [x1 - dx, 'slope_sign'], hideY ? [I(y1 + dx * d / n), 'slope_upside_down'] : [I(x1 + (y2 - y1) * n / d), 'slope_upside_down']), _v: { k: 'slope_k' } };
    } },
  ]);

  const thru = (x, y) => 'through ' + pt(x, y);   // the ask has its own line now, so the short forms ("point", "at") are not needed
  R('alg.find_intercept', [
    { tier: 1, gen() {
      const m = ri(2, 6), x = ri(1, 6), b = nz(-9, 12), y = m * x + b, ans = N(b);
      return { p: L2(`y = ${m}x + b`, thru(x, y), 'b = ?'), ans,
        why: `Put the point in: ${num(y)} = ${m} × ${x} + b, so b = ${num(y)} − ${m * x}.`,
        traps: T(ans, [y + m * x, 'sign_flip'], [x === 1 ? NaN : y - m, 'dropped_x'], [x - m * y, 'input_output_swapped']), _v: { k: 'intercept' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['neg', 'frac', 'fn']);
      if (kind === 'frac') {
        const d = ri(2, 5), n = till(() => nz(-5, 5), n => gcd(n, d) === 1), x = d * nz(-3, 4), b = nz(-8, 9), y = n * x / d + b, ans = N(b);
        return { p: L2(`y = ${cf(n, d, 'x')} + b`, thru(x, y), 'b = ?'), ans,
          why: `${rt(n, d)} of ${num(x)} is ${num(n * x / d)}. So ${num(y)} = ${num(n * x / d)} + b.`,
          traps: T(ans, [y + n * x / d, 'sign_flip']), _v: { k: 'intercept' } };
      }
      const m = till(() => nz(-6, 6), m => abs(m) > 1 || kind === 'neg'), x = till(() => nz(-6, 6), x => kind === 'fn' || x < 0 || m < 0), b = nz(-9, 12), y = m * x + b, ans = N(b);
      if (kind === 'fn') return { p: L2(`f(x) = ${terms([[m, 'x']])} + b`, `f(${num(x)}) = ${num(y)}`, 'f(0) = ?'), ans,
        why: `f(0) is just b. From f(${num(x)}): ${num(y)} = ${num(m)} × ${pn(x)} + b, so b = ${num(y)} − ${pn(m * x)}.`,
        traps: T(ans, [y + m * x, 'sign_flip'], [0, 'fn_as_product'], [y, 'stopped_early']), _v: { k: 'intercept' } };
      return { p: L2(`y = ${terms([[m, 'x']])} + b`, thru(x, y), 'b = ?'), ans,
        why: `${num(y)} = ${num(m)} × ${pn(x)} + b = ${num(m * x)} + b, so b = ${num(y)} − ${pn(m * x)}. Signs are the whole game here.`,
        traps: T(ans, [y + m * x, 'sign_flip'], [x - m * y, 'input_output_swapped']), _v: { k: 'intercept' } };
    } },
    { tier: 3, gen() {   // the slope is the unknown
      const d = pick([1, 1, 2, 3]), n = till(() => nz(-6, 6), n => gcd(n, d) === 1), x = d * nz(-4, 4), b = nz(-9, 9), y = n * x / d + b, ans = N(n / d);
      return { p: L2(`y = mx ${b > 0 ? '+' : '−'} ${num(abs(b))}`, thru(x, y), 'm = ?'), ans, fmt: d === 1 ? undefined : 'fraction',
        why: `Put the point in: ${num(y)} = m × ${pn(x)} ${b > 0 ? '+' : '−'} ${num(abs(b))}, so ${terms([[x, 'm']])} = ${num(y - b)}.`,
        traps: T(ans, [(y + b) / x, 'sign_flip'], [x / (y - b), 'slope_upside_down'], [y / x, 'dropped_constant']), _v: { k: 'intercept' } };
    } },
    { tier: 2, boss: true, gen() {
      const m = nz(-4, 5), dx = nz(-4, 4), x1 = till(() => ri(-4, 5), x => x !== 0 && x + dx !== 0), b = nz(-8, 9), x2 = x1 + dx, y1 = m * x1 + b, y2 = m * x2 + b, ans = N(b);
      return { p: L('line through', pt(x1, y1) + ' and ' + pt(x2, y2), coin(0.7) ? 'y = mx + b: b = ?' : 'y-intercept = ?'), ans,
        why: `Slope first: ${num(y2 - y1)} ÷ ${pn(dx)} = ${num(m)}. Then one point: ${num(y1)} = ${num(m)} × ${pn(x1)} + b gives b = ${num(b)}.`,
        traps: T(ans, [m, 'answered_slope'], [y1 + m * x1, 'sign_flip'], [y1, 'read_point_not_line']),
        steps: [
          { p: L(pt(x1, y1) + ' and ' + pt(x2, y2), 'slope = ?'), ans: N(m), note: `m = ${num(m)}`, _v: { k: 'slope' } },
          { p: L2(`y = ${terms([[m, 'x']])} + b`, thru(x1, y1), 'b = ?'), ans, note: '', _v: { k: 'intercept' } }],
        _v: { k: 'intercept2' } };
    } },
  ]);

  R('alg.slope_std', [
    { tier: 1, gen() {
      const m = nz(-7, 7), B = abs(m) >= 5 ? pick([1, -1, 2]) : pick([1, 2, 3, -1, -2, 4, 5]), A = -m * B, C = nz(-12, 20), ans = N(m);
      return { p: L(terms([[A, 'x'], [B, 'y']]) + ' = ' + num(C), 'slope = ?'), ans,
        why: `Get y alone: ${terms([[B, 'y']])} = ${terms([[-A, 'x'], [C, '']])}${B === 1 ? '' : ', then ÷ ' + pn(B)}. The slope is the number on x.`,
        traps: T(ans, [-m, 'slope_sign'], [A, 'read_coefficient'], [-B / A, 'slope_upside_down'], [-A, 'read_coefficient']), _v: { k: 'lineslope' } };
    } },
    { tier: 2, gen() {
      const B = pick([2, 3, 4, 5, 6, 7, -2, -3, -4, -5]), A = till(() => nz(-9, 9), a => a % B !== 0), C = nz(-12, 20), ans = N(-A / B);
      return { p: L(terms([[A, 'x'], [B, 'y']]) + ' = ' + num(C), 'slope = ?'), ans, fmt: 'fraction',
        why: `${terms([[B, 'y']])} = ${terms([[-A, 'x'], [C, '']])}, then ÷ ${pn(B)}: slope ${rt(-A, B)}. The x-coefficient changes sign when it crosses over.`,
        traps: T(ans, [A / B, 'slope_sign'], [-B / A, 'slope_upside_down'], [B / A, 'slope_upside_down']), _v: { k: 'lineslope' } };
    } },
    { tier: 3, gen() {   // other arrangements
      const kind = pick(['yleft', 'xleft', 'xis']), q = pick([2, 3, 4, 5]), p = till(() => nz(-9, 9), a => abs(a) !== q), C = nz(-9, 12);
      if (kind === 'yleft') { const ans = N(p / q);
        return { p: L(terms([[q, 'y']]) + ' = ' + terms([[p, 'x'], [C, '']]), 'slope = ?'), ans, fmt: fq(ans), why: `y is not alone yet: ÷ ${q} everywhere. Slope = ${rt(p, q)}.`,
          traps: T(ans, [p, 'read_coefficient'], [q / p, 'slope_upside_down']), _v: { k: 'lineslope' } }; }
      if (kind === 'xleft') { const ans = N(p / q);
        return { p: L(terms([[p, 'x']]) + ' = ' + terms([[q, 'y'], [C, '']]), 'slope = ?'), ans, fmt: fq(ans), why: `Solve for y: ${q}y = ${terms([[p, 'x'], [-C, '']])}, so slope = ${rt(p, q)}.`,
          traps: T(ans, [-p / q, 'slope_sign'], [q / p, 'slope_upside_down'], [p, 'read_coefficient']), _v: { k: 'lineslope' } }; }
      const a = pick([2, 3, 4, 5, -2, -3, -4]), ans = N(1 / a);
      return { p: L('x = ' + terms([[a, 'y'], [C, '']]), 'slope = ?'), ans, fmt: 'fraction', why: `This is solved for x. Turn it round: y = (x ${un(C)}) ÷ ${pn(a)}, so the slope is ${rt(1, a)}, not ${num(a)}.`,
        traps: T(ans, [a, 'read_coefficient'], [-1 / a, 'slope_sign']), _v: { k: 'lineslope' } };
    } },
  ]);

  R('alg.intercept_std', [
    { tier: 1, gen() {
      const s = till(() => { const A = ri(1, 6), B = ri(1, 6), k = ri(1, 9); return { A, B, C: A * B / gcd(A, B) * k }; }, s => s.A !== s.B && s.C <= 96 && s.C / s.A <= 32 && s.C / s.B <= 32);
      const wantX = coin(), xi = s.C / s.A, yi = s.C / s.B, ans = N(wantX ? xi : yi);
      return { p: L(terms([[s.A, 'x'], [s.B, 'y']]) + ' = ' + s.C, (wantX ? 'x' : 'y') + '-intercept = ?'), ans,
        why: wantX ? `On the x-axis y is 0, so the y term vanishes: ${terms([[s.A, 'x']])} = ${s.C}.` : `On the y-axis x is 0, so the x term vanishes: ${terms([[s.B, 'y']])} = ${s.C}.`,
        traps: T(ans, [wantX ? yi : xi, 'wrong_intercept'], [s.C, 'stopped_early'], [wantX ? s.A : s.B, 'read_coefficient']), _v: { k: 'lineicpt' } };
    } },
    { tier: 2, gen() {
      if (coin(0.35)) {   // y = mx + b → x-intercept
        const m = till(() => nz(-6, 6), m => abs(m) > 1), xi = nz(-7, 8), b = -m * xi, ans = N(xi);
        return { p: L('y = ' + lin(m, b), 'x-intercept = ?'), ans, why: `x-intercept: set y = 0. ${lin(m, b)} = 0 gives x = ${num(xi)}. (${num(b)} is the y-intercept.)`,
          traps: T(ans, [b, 'wrong_intercept'], [-xi, 'sign_flip']), _v: { k: 'lineicpt' } };
      }
      const s = till(() => { const A = nz(-7, 7), B = nz(-7, 7), C = nz(-30, 30), wantX = coin(); return { A, B, C, wantX, v: wantX ? C / A : C / B }; },
        s => (s.A < 0 || s.B < 0 || s.C < 0) && abs(s.A) !== abs(s.B) && Number.isInteger(s.v * 2) && abs(s.v) > 1 && s.C / s.A !== s.C / s.B);
      const ans = N(s.v);
      return { p: L(terms([[s.A, 'x'], [s.B, 'y']]) + ' = ' + num(s.C), (s.wantX ? 'x' : 'y') + '-intercept = ?'), ans,
        why: `Set the other letter to 0: ${terms([[s.wantX ? s.A : s.B, s.wantX ? 'x' : 'y']])} = ${num(s.C)}. Keep the sign when you divide.`,
        traps: T(ans, [-s.v, 'sign_flip'], [s.wantX ? s.C / s.B : s.C / s.A, 'wrong_intercept']), _v: { k: 'lineicpt' } };
    } },
    { tier: 3, gen() {   // both intercepts, then what is asked
      if (coin()) {
        const s = till(() => { const A = nz(-6, 6), B = nz(-6, 6), C = nz(-36, 36); return { A, B, C, a: C / A, b: C / B }; }, s => abs(s.A) !== abs(s.B) && Number.isInteger(s.a) && Number.isInteger(s.b) && s.a + s.b !== 0);
        const ans = N(s.a + s.b);
        return { p: L(terms([[s.A, 'x'], [s.B, 'y']]) + ' = ' + num(s.C), 'x-int + y-int = ?'), ans,
          why: `(a, 0): y = 0 gives a = ${num(s.a)}. (0, b): x = 0 gives b = ${num(s.b)}. Then add.`,
          traps: T(ans, [s.a, 'answered_part'], [s.b, 'answered_part'], [s.A + s.B, 'read_coefficient']), _v: { k: 'lineicpt' } };
      }
      const m = till(() => nz(-6, 6), m => abs(m) > 1), a = nz(-6, 7), b = -m * a, ans = N(a + b);
      return { p: L(def('f', 'x', lin(m, b)), 'f(a) = 0: a + f(0) = ?'), ans,
        why: `f(0) = b is the output at 0: ${num(b)}. f(a) = 0 asks which input gives 0: ${num(a)}. Opposite questions.`,
        traps: T(ans, [a, 'answered_part'], [b, 'answered_part'], [2 * b, 'input_output_swapped']), _v: { k: 'lineicpt' } };
    } },
  ]);

  /* a random non-trivial slope n/d (not 0, 1, −1) */
  const slopeND = () => { const d = pick([1, 1, 2, 3, 4, 5]), n = till(() => nz(-6, 6), n => gcd(n, d) === 1 && abs(n) !== d); return [n, d]; };
  R('alg.slope_perp', [
    { tier: 1, gen() {
      const [n, d] = slopeND(), b = nz(-9, 9), perp = coin(0.75), ans = N(perp ? -d / n : n / d);
      return { p: L(`y = ${cf(n, d, 'x')} ${b > 0 ? '+' : '−'} ${num(abs(b))}`, (perp ? '⊥' : 'parallel') + ' slope = ?'), ans, fmt: fq(ans),
        why: perp ? `Perpendicular: flip the slope AND change its sign. ${rt(n, d)} → ${rt(-d, n)}. (Check: they multiply to −1.)` : `Parallel lines have the same slope: ${rt(n, d)}. The ${num(b)} only slides the line.`,
        traps: perp ? T(ans, [-n / d, 'perp_sign_only'], [d / n, 'perp_flip_only'], [n / d, 'perp_as_parallel']) : T(ans, [-d / n, 'parallel_as_perp'], [-n / d, 'slope_sign'], [b, 'read_coefficient']), _v: { k: 'perp' } };
    } },
    { tier: 2, gen() {   // the first slope has to be found
      const perp = coin(0.7);
      if (coin()) {
        const B = pick([2, 3, 4, 5, -2, -3, 1, -1]), A = till(() => nz(-7, 7), a => abs(a) !== abs(B)), C = nz(-9, 12), ans = N(perp ? B / A : -A / B);
        return { p: L(terms([[A, 'x'], [B, 'y']]) + ' = ' + num(C), (perp ? '⊥' : 'parallel') + ' slope = ?'), ans, fmt: fq(ans),
          why: `This line's slope is −A ÷ B = ${rt(-A, B)}. ${perp ? 'Flip it and change the sign: ' + rt(B, A) + '.' : 'Parallel keeps it.'}`,
          traps: perp ? T(ans, [-A / B, 'perp_as_parallel'], [-B / A, 'perp_flip_only'], [A / B, 'perp_sign_only']) : T(ans, [A / B, 'slope_sign'], [B / A, 'parallel_as_perp']), _v: { k: 'perp' } };
      }
      const [n, d] = slopeND(), x1 = ri(-4, 4), y1 = ri(-5, 5), s = pick([1, 1, -1]), x2 = x1 + d * s, y2 = y1 + n * s, ans = N(perp ? -d / n : n / d);
      return { p: L(pt(x1, y1) + ' and ' + pt(x2, y2), (perp ? '⊥' : 'parallel') + ' slope = ?'), ans, fmt: fq(ans),
        why: `Slope of the line: ${num(y2 - y1)} ÷ ${pn(x2 - x1)} = ${rt(n, d)}. ${perp ? 'Perpendicular: flip and change sign, ' + rt(-d, n) + '.' : 'Parallel: the same.'}`,
        traps: perp ? T(ans, [n / d, 'perp_as_parallel'], [d / n, 'perp_flip_only'], [-n / d, 'perp_sign_only']) : T(ans, [-d / n, 'parallel_as_perp'], [d / n, 'slope_upside_down']), _v: { k: 'perp' } };
    } },
    { tier: 3, gen() {   // find the coefficient that makes it so
      const m = till(() => nz(-5, 5), m => abs(m) > 1), b = nz(-6, 9), C = nz(-9, 12), perp = coin();
      if (perp) {        // ax + ky = C ⊥ y = mx + b  →  −a/k = −1/m  →  k = a·m
        const a = pick([1, 2, 3, -1, -2]), ans = N(a * m);
        return { p: L(terms([[a, 'x']]) + ' + ky = ' + num(C), '⊥ y = ' + lin(m, b), 'k = ?'), ans,
          why: `The ⊥ slope must be ${rt(-1, m)}. The first line has slope ${num(-a)} ÷ k, so k = ${num(a * m)}.`,
          traps: T(ans, [-a * m, 'perp_sign_only'], [I(-a / m), 'perp_as_parallel']), _v: { k: 'perp_k' } };
      }
      const B = pick([1, 2, 3, -1, -2, 4]), ans = N(-m * B);   // kx + By = C ∥ y = mx + b → −k/B = m
      return { p: L('kx ' + (B > 0 ? '+ ' : '− ') + terms([[abs(B), 'y']]) + ' = ' + num(C), 'parallel to y = ' + lin(m, b), 'k = ?'), ans,
        why: `Parallel means the slope is ${num(m)} too. Here slope = −k ÷ ${pn(B)}, so k = ${num(-m * B)}.`,
        traps: T(ans, [m * B, 'slope_sign'], [m, 'read_coefficient']), _v: { k: 'perp_k' } };
    } },
  ]);

  R('alg.table_rate', [
    { tier: 1, gen() {
      const start = pick([0, 1, 1, 2]), m = till(() => nz(-6, 9), m => abs(m) > 1), b = till(() => ri(-9, 15), b => b !== m && b !== 0), xs = [0, 1, 2, 3].map(i => start + i), ys = xs.map(x => m * x + b);
      const wantM = start === 0 || coin(0.4), ans = N(wantM ? m : b);
      return { p: L(table('x', xs, 'y', ys), 'y = mx + b: ' + (wantM ? 'm' : 'b') + ' = ?'), ans,
        why: wantM ? `m is what y changes by for each +1 of x: ${num(ys[1])} − ${pn(ys[0])} = ${num(m)}.` : `b is y when x = 0. The table starts at x = ${start}: step back ${start} × ${pn(m)} from ${num(ys[0])}.`,
        traps: wantM ? T(ans, [-m, 'slope_sign'], [ys[0], 'read_first_row']) : T(ans, [ys[0], 'read_first_row'], [m, 'swap_fee_rate'], [ys[0] + start * m, 'sign_flip']), _v: { k: 'tablelin' } };
    } },
    { tier: 2, gen() {
      const s = ri(2, 5), start = till(() => ri(-4, 6), x => [0, 1, 2, 3].every(i => x + i * s !== 0)), m = till(() => nz(-6, 8), m => abs(m) > 1), b = till(() => ri(-12, 20), b => b !== 0);
      const xs = [0, 1, 2, 3].map(i => start + i * s), ys = xs.map(x => m * x + b), kind = pick(['m', 'm', 'b', 'at']);
      if (kind === 'at') { const X = xs[3] + s * ri(2, 6), ans = N(m * X + b);
        return { p: L2(table('x', xs, 'y', ys), `x = ${X}`, 'y = ?'), ans, why: `Each +${s} of x moves y by ${num(m * s)}: ${num(m)} per 1. From x = ${xs[3]} that is ${X - xs[3]} more: ${num(ys[3])} ${m > 0 ? '+' : '−'} ${abs(m) * (X - xs[3])}.`,
          traps: T(ans, [ys[3] + m * s * (X - xs[3]), 'diff_not_rate'], [m * X, 'dropped_constant']), _v: { k: 'tablelin' } }; }
      const ans = N(kind === 'm' ? m : b);
      return { p: L(table('x', xs, 'y', ys), 'y = mx + b: ' + kind + ' = ?'), ans,
        why: kind === 'm' ? `x jumps by ${s}, y by ${num(m * s)}: the slope is ${num(m * s)} ÷ ${s}, not ${num(m * s)}.` : `Slope ${num(m * s)} ÷ ${s} = ${num(m)}. Then b = y − mx at any column: ${num(ys[0])} − ${pn(m)} × ${pn(xs[0])}.`,
        traps: kind === 'm' ? T(ans, [m * s, 'diff_not_rate'], [-m, 'slope_sign']) : T(ans, [ys[0], 'read_first_row'], [ys[0] - m * s * xs[0], 'diff_not_rate'], [ys[0] + m * xs[0], 'sign_flip']), _v: { k: 'tablelin' } };
    } },
    { tier: 3, gen() {   // function notation, half-step slopes, far inputs
      const [f, v] = pick(FV), s = pick([2, 4, 6]), m = pick([0.5, 1.5, 2.5, -0.5, -1.5, 3, -2, 4]), start = s * ri(1, 3), b = ri(-8, 14);
      const xs = [0, 1, 2, 3].map(i => start + i * s), g = x => m * x + b, ys = xs.map(g), X = pick([0, 0, xs[3] + s * ri(2, 5), 1, 100]), ans = N(g(X));
      return { p: L(table(v, xs, call(f, v), ys), 'linear: ' + call(f, X) + ' = ?'), ans,
        why: `Per 1 of ${v}: ${num(m * s)} ÷ ${s} = ${num(m)}. So ${call(f, v)} = ${lin(m, b, v)}; put ${X} in.`,
        traps: T(ans, [ys[0], 'read_first_row'], [ys[0] - m * s * xs[0], 'diff_not_rate'], [m * X, 'dropped_constant']), _v: { k: 'tablelin' } };
    } },
  ]);

  R('alg.sys_elim', [
    { tier: 1, gen() {
      const x = ri(-3, 15), y = till(() => ri(-5, 12), y => y !== x && y !== 0), S = x + y, D = x - y, wantX = coin(), ans = N(wantX ? x : y);
      return { p: L2('x + y = ' + num(S), 'x − y = ' + num(D), (wantX ? 'x' : 'y') + ' = ?'), ans,
        why: wantX ? `Add the two lines: y cancels and 2x = ${num(S + D)}.` : `Subtract the second line from the first: x cancels and 2y = ${num(S - D)}.`,
        traps: T(ans, [wantX ? y : x, 'answered_other_unknown'], [wantX ? S + D : S - D, 'stopped_early'], [wantX ? (S - D) / 2 : (S + D) / 2, 'answered_other_unknown']), _v: { k: 'eqs' } };
    } },
    { tier: 2, gen() {
      const x = nz(-7, 13), y = till(() => nz(-7, 13), y => y !== x), wantX = coin(), kind = pick(['addy', 'subx', 'suby']);
      let e1, e2, how;
      if (kind === 'addy') { const a = ri(2, 5), c = ri(1, 4); e1 = [a, 1]; e2 = [c, -1]; how = `Add the lines: y cancels, ${a + c}x = ${num((a + c) * x)}.`; }
      else if (kind === 'subx') { const a = ri(1, 4), b = ri(2, 6), d = till(() => nz(-5, 5), d => d !== b); e1 = [a, b]; e2 = [a, d]; how = `Same x term in both: subtract the lines, ${terms([[b - d, 'y']])} = ${num((b - d) * y)}.`; }
      else { const b = ri(2, 5), a = ri(2, 6), c = till(() => ri(1, 5), c => c !== a); e1 = [a, b]; e2 = [c, b]; how = `Same y term in both: subtract the lines, ${terms([[a - c, 'x']])} = ${num((a - c) * x)}.`; }
      const row = e => terms([[e[0], 'x'], [e[1], 'y']]) + ' = ' + num(e[0] * x + e[1] * y), ans = N(wantX ? x : y);
      return { p: L2(row(e1), row(e2), (wantX ? 'x' : 'y') + ' = ?'), ans,
        why: how + (((kind !== 'subx') === wantX) ? '' : ` Then put it back for ${wantX ? 'x' : 'y'}.`),
        traps: T(ans, [wantX ? y : x, 'answered_other_unknown']), _v: { k: 'eqs' } };
    } },
    { tier: 3, gen() {   // one line must be multiplied first
      const x = nz(-7, 12), y = till(() => nz(-7, 12), y => y !== x), k = pick([2, 3, -2, 2]), b1 = pick([1, -1, 2, 3]), a1 = ri(1, 4), a2 = till(() => ri(1, 6), a => a !== -k * a1 && a !== a1), b2 = -k * b1;
      const row = (a, b) => terms([[a, 'x'], [b, 'y']]) + ' = ' + num(a * x + b * y), ask = pick(['x', 'y', 'x + y']), val = ask === 'x' ? x : ask === 'y' ? y : x + y, ans = N(val);
      const flip = coin(), r1 = row(a1, b1), r2 = row(a2, b2);
      return { p: L(flip ? r2 : r1, flip ? r1 : r2, ask + ' = ?'), ans,
        why: `Multiply ${terms([[a1, 'x'], [b1, 'y']])} = ${num(a1 * x + b1 * y)} by ${num(abs(k))} so the y terms match, then ${k > 0 ? 'add' : 'subtract'}: x = ${num(x)}, y = ${num(y)}.`,
        traps: T(ans, ask === 'x' ? [y, 'answered_other_unknown'] : [x, ask === 'x + y' ? 'answered_part' : 'answered_other_unknown'], ask === 'x + y' ? [y, 'answered_part'] : [NaN, '']), _v: { k: 'eqs' } };
    } },
    { tier: 2, boss: true, gen() {   // substitution
      const a = till(() => nz(-3, 4), a => abs(a) > 0), b = nz(-6, 6), x = nz(-4, 7), y = a * x + b, c = ri(2, 5), d = till(() => nz(-4, 4), d => c + d * a !== 0), e = c * x + d * y;
      const ask = pick(['x + y', 'x', 'y', 'x + y']), val = ask === 'x' ? x : ask === 'y' ? y : x + y, ans = N(val);
      const sub = `${terms([[c, 'x']])} ${d > 0 ? '+' : '−'} ${abs(d) === 1 ? '' : abs(d)}(${lin(a, b)}) = ${num(e)}`;
      return { p: L('y = ' + lin(a, b), terms([[c, 'x'], [d, 'y']]) + ' = ' + num(e), ask + ' = ?'), ans,
        why: `Put ${lin(a, b)} in for y: ${sub}. So x = ${num(x)}, y = ${num(y)}.`,
        traps: T(ans, ask === 'x' ? [y, 'answered_other_unknown'] : [x, ask === 'x + y' ? 'answered_part' : 'answered_other_unknown'], ask === 'x + y' ? [y, 'answered_part'] : [NaN, '']),
        steps: [
          { p: L(sub, 'x = ?'), ans: N(x), note: `x = ${num(x)}`, _v: { k: 'eqs' } },
          { p: L('y = ' + lin(a, b), 'x = ' + num(x), 'y = ?'), ans: N(y), note: `y = ${num(y)}; now answer what is asked`, _v: { k: 'eqs' } }],
        _v: { k: 'eqs' } };
    } },
  ]);

  const SYM = [[2, 1], [3, 1], [3, 2], [4, 1], [5, 1], [4, 3], [5, 2], [5, 3], [7, 3]];
  R('alg.sys_sum_trick', [
    { tier: 1, gen() {
      const [a, b] = pick(SYM), x = ri(-2, 9), y = till(() => ri(-2, 9), y => y !== x), p = a * x + b * y, q = b * x + a * y, sum = coin(0.7), ans = N(sum ? x + y : x - y);
      const r1 = terms([[a, 'x'], [b, 'y']]) + ' = ' + num(p), r2 = terms([[b, 'x'], [a, 'y']]) + ' = ' + num(q);
      return { p: L(r1, r2, (sum ? 'x + y' : 'x − y') + ' = ?'), ans,
        why: sum ? `Add the lines: ${a + b}x + ${a + b}y = ${num(p + q)}. ÷ ${a + b}. Never needed x or y.` : `Subtract the lines: ${terms([[a - b, 'x'], [b - a, 'y']])} = ${num(p - q)}${a - b > 1 ? ', then ÷ ' + (a - b) : ''}. Never needed x or y.`,
        traps: T(ans, [x, 'answered_x'], [y, 'answered_x'], [sum ? p + q : p - q, 'stopped_early'], [sum ? x - y : x + y, 'sign_flip']), _v: { k: 'eqs' } };
    } },
    { tier: 2, gen() {   // x and y are not whole: only the trick is quick
      const s = till(() => { const [a, b] = pick(SYM), S = nz(-6, 14), p = ri(-20, 40), q = (a + b) * S - p, x = (a * p - b * q) / (a * a - b * b); return { a, b, S, p, q, x, y: S - x }; },
        s => !Number.isInteger(s.x) && s.p !== s.q && abs(s.q) <= 60 && s.p !== 0 && s.q !== 0 && abs(s.x) < 15 && abs(s.y) < 15);
      const sum = coin(0.65) || !Number.isInteger((s.p - s.q) / (s.a - s.b)), ans = N(sum ? s.S : (s.p - s.q) / (s.a - s.b));
      return { p: L(terms([[s.a, 'x'], [s.b, 'y']]) + ' = ' + num(s.p), terms([[s.b, 'x'], [s.a, 'y']]) + ' = ' + num(s.q), (sum ? 'x + y' : 'x − y') + ' = ?'), ans,
        why: sum ? `Add the lines: ${s.a + s.b}(x + y) = ${num(s.p + s.q)}. x and y are not even whole numbers here.` : `Subtract the lines: ${s.a - s.b === 1 ? '' : s.a - s.b}(x − y) = ${num(s.p - s.q)}. x and y are not even whole numbers here.`,
        traps: T(ans, [sum ? s.p + s.q : s.p - s.q, 'stopped_early'], [I(sum ? (s.p - s.q) / (s.a - s.b) : s.S), 'sign_flip']), _v: { k: 'eqs' } };
    } },
    { tier: 3, gen() {   // the target is one line plus or minus the other
      const s = till(() => { const a1 = ri(2, 7), b1 = nz(-6, 7), a2 = ri(1, 6), b2 = nz(-6, 7), add = coin(), ta = add ? a1 + a2 : a1 - a2, tb = add ? b1 + b2 : b1 - b2, g = gcd(ta, tb) || 1; return { a1, b1, a2, b2, add, ta, tb, g }; },
        s => s.ta > 0 && s.tb !== 0 && s.a1 * s.b2 !== s.a2 * s.b1 && (s.g > 1 || coin(0.5)) && s.g <= 5 && !(s.ta / s.g === 1 && abs(s.tb / s.g) === 1));
      const x = nz(-3, 6), y = nz(-3, 6), p = s.a1 * x + s.b1 * y, q = s.a2 * x + s.b2 * y, tot = s.add ? p + q : p - q, ans = N(tot / s.g);
      return { p: L(terms([[s.a1, 'x'], [s.b1, 'y']]) + ' = ' + num(p), terms([[s.a2, 'x'], [s.b2, 'y']]) + ' = ' + num(q), terms([[s.ta / s.g, 'x'], [s.tb / s.g, 'y']]) + ' = ?'), ans,
        why: `Look at the target before solving: ${s.add ? 'adding' : 'subtracting'} the lines gives ${terms([[s.ta, 'x'], [s.tb, 'y']])} = ${num(tot)}${s.g > 1 ? ', then ÷ ' + s.g : ''}.`,
        traps: T(ans, [x, 'answered_x'], [y, 'answered_x'], [s.g > 1 ? tot : NaN, 'stopped_early'], [I((s.add ? p - q : p + q) / s.g), 'sign_flip']), _v: { k: 'eqs' } };
    } },
  ]);

  const OPS = { '<': lt, '>': gt, '≤': '≤', '≥': '≥' }, FLIP = { '<': '>', '>': '<', '≤': '≥', '≥': '≤' };
  /* x (op) B → which integer is asked for, the answer, and the named slips */
  const edge = (op, B, flipped) => {
    const up = op === '>' || op === '≥', strict = op === '<' || op === '>';
    const v = strict ? (up ? B + 1 : B - 1) : B;
    return { word: up ? 'least' : 'greatest', v, strict, up,
      traps: a => (strict ? T(a, [B, 'boundary_included'], [up ? B - 1 : B + 1, flipped ? 'no_flip_ineq' : 'ineq_wrong_side']) : T(a, [up ? B + 1 : B - 1, 'boundary_excluded'])),
      says: `x ${OPS[op]} ${num(B)}, and ${num(B)} itself ${strict ? 'is out' : 'counts'}` };
  };
  R('alg.ineq_solve', [
    { tier: 1, gen() {
      const a = ri(2, 7), B = nz(-8, 10), b = nz(-12, 12), op = pick(['<', '>', '≤', '≥']), e = edge(op, B), ans = N(e.v);
      return { p: L(`${lin(a, b)} ${OPS[op]} ${num(a * B + b)}`, e.word + ' integer x = ?'), ans,
        why: `Solve it like an equation: ${e.says}.`, traps: e.traps(ans), _v: { k: 'ineq' } };
    } },
    { tier: 2, gen() {   // negative coefficient: the sign flips
      const a = ri(2, 6), B = nz(-8, 9), b = nz(-12, 15), op = pick(['<', '>', '<', '>', '≤', '≥']), e = edge(FLIP[op], B, true), ans = N(e.v);
      const left = coin() ? terms([[b, ''], [-a, 'x']]) : terms([[-a, 'x'], [b, '']]);
      return { p: L(`${left} ${OPS[op]} ${num(b - a * B)}`, e.word + ' integer x = ?'), ans,
        why: `−${a}x ${OPS[op]} ${num(-a * B)}. Dividing by a negative flips the sign: ${e.says}.`, traps: e.traps(ans), _v: { k: 'ineq' } };
    } },
    { tier: 2, gen() {   // name any one solution: the direction is not given away
      const a = ri(2, 5), up = coin(), B = up ? ri(2, 7) : -ri(2, 7), strict = coin(0.7), b = nz(-9, 12);
      const trueOp = up ? (strict ? '>' : '≥') : (strict ? '<' : '≤'), op = FLIP[trueOp];      // shown with −a, so the shown sign is the flipped one
      const ok = x => (up ? (strict ? x > B : x >= B) : (strict ? x < B : x <= B)), all = []; for (let x = -99; x <= 99; x++) all.push(x);   // every integer he could mean is right
      const ans = { t: 'any', v: all.filter(ok), show: `any integer ${up ? (strict ? 'above' : 'from') : (strict ? 'below' : 'up to')} ${num(B)}` }, bad = all.filter(x => !ok(x) && x !== B && abs(x) <= 9);
      return { p: L(`${terms([[b, ''], [-a, 'x']])} ${OPS[op]} ${num(b - a * B)}`, 'one integer x = ?'), ans,
        why: `−${a}x ${OPS[op]} ${num(-a * B)}, and ÷ −${a} flips it: x ${OPS[trueOp]} ${num(B)}. Test your number in the original to be sure.`,
        traps: T(ans, ...(strict ? [[B, 'boundary_included']] : []), ...bad.map(x => [x, 'no_flip_ineq'])), _v: { k: 'ineq_any' } };
    } },
    { tier: 3, gen() {   // x on both sides or a bracket, ending in a negative coefficient
      const B = nz(-7, 8), op = pick(['<', '>', '≤', '≥']), e = edge(FLIP[op], B, true), ans = N(e.v);
      if (coin()) {
        const a = ri(1, 4), c = a + ri(1, 4), b = nz(-9, 12), d = b - (c - a) * B;   // ax + b op cx + d  ⇔  (a − c)x op d − b
        return { p: L(`${lin(a, b)} ${OPS[op]} ${lin(c, d)}`, e.word + ' integer x = ?'), ans,
          why: `${terms([[a - c, 'x']])} ${OPS[op]} ${num(d - b)}; ÷ ${num(a - c)} flips it: ${e.says}.`, traps: e.traps(ans), _v: { k: 'ineq' } };
      }
      const k = ri(2, 4), A = ri(3, 15), b = nz(-5, 5), c = A - k * (B + b);
      return { p: L(`${A} − ${k}(${lin(1, b)}) ${OPS[op]} ${num(c)}`, e.word + ' integer x = ?'), ans,
        why: `−${k}x ${OPS[op]} ${num(c - A + k * b)}; ÷ −${k} flips it: ${e.says}.`, traps: e.traps(ans), _v: { k: 'ineq' } };
    } },
  ]);

  R('alg.sys_count', [
    { tier: 1, gen() {   // make the lines parallel
      const A = ri(1, 5), B = till(() => nz(-5, 5), b => abs(b) !== A), k = pick([2, 3, 4, 5, -1, -2, -3]), C = nz(-9, 12), C2 = till(() => nz(-20, 30), c => c !== k * C), hideY = coin(), ans = N(hideY ? k * B : k * A);
      const second = hideY ? terms([[k * A, 'x']]) + ' + ky' : 'kx ' + (k * B > 0 ? '+ ' : '− ') + terms([[abs(k * B), 'y']]);
      return { p: L(terms([[A, 'x'], [B, 'y']]) + ' = ' + num(C), second + ' = ' + num(C2), 'no solution: k = ?'), ans,
        why: `No solution = parallel: x and y parts both × ${pn(k)}, so k = ${num(hideY ? k * B : k * A)}.`,
        traps: T(ans, [hideY ? B : A, 'copied_coefficient'], [hideY ? -k * B : -k * A, 'sign_flip'], [k, 'stopped_early']), _v: { k: 'syscount' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['slope', 'ratio', 'inf']);
      if (kind === 'slope') {   // y = kx + d against Ax + By = C
        const B = pick([1, 2, 3, 4, 5, -1, -2, -3]), A = till(() => nz(-8, 8), a => abs(a) !== abs(B)), C = nz(-9, 12), d = till(() => nz(-9, 9), d => d * B !== C), ans = N(-A / B);
        return { p: L('y = kx ' + (d > 0 ? '+ ' : '− ') + num(abs(d)), terms([[A, 'x'], [B, 'y']]) + ' = ' + num(C), 'no solution: k = ?'), ans, fmt: 'fraction',
          why: `No solution = same slope. The second line has slope −A ÷ B = ${rt(-A, B)}, so k must match it.`,
          traps: T(ans, [A / B, 'slope_sign'], [-B / A, 'slope_upside_down'], [A, 'read_coefficient']), _v: { k: 'syscount' } };
      }
      if (kind === 'ratio') {   // a multiplier that is not whole
        const [u, w] = pick([[2, 3], [3, 2], [3, 4], [4, 3], [2, 5], [3, 5], [5, 2], [4, 6]]), A = u * ri(1, 3), B = u * nz(-3, 3), A2 = A / u * w, B2 = B / u * w, C = nz(-9, 9), C2 = till(() => nz(-12, 12), c => c * u !== C * w), ans = N(B2);
        return { p: L(terms([[A, 'x'], [B, 'y']]) + ' = ' + num(C), terms([[A2, 'x']]) + ' + ky = ' + num(C2), 'no solution: k = ?'), ans,
          why: `${A} → ${A2} is × ${rt(w, u)}. Parallel lines need the y part scaled the same way: ${num(B)} × ${rt(w, u)}.`,
          traps: T(ans, [B, 'copied_coefficient'], [B + (A2 - A), 'additive_ratio'], [-B2, 'sign_flip']), _v: { k: 'syscount' } };
      }
      const A = ri(1, 5), B = till(() => nz(-5, 5), b => abs(b) !== A), m = pick([2, 3, 4, -2, -3]), C = nz(-9, 12), ans = N(m * C);
      return { p: L(terms([[A, 'x'], [B, 'y']]) + ' = ' + num(C), terms([[m * A, 'x'], [m * B, 'y']]) + ' = k', '∞ solutions: k = ?'), ans,
        why: `Infinitely many = the same line written twice. Line 2 is ${pn(m)} × line 1, right side included.`,
        traps: T(ans, [C, 'copied_coefficient'], [-m * C, 'sign_flip']), _v: { k: 'syscount' } };
    } },
  ]);

  R('alg.identity_k', [
    { tier: 1, gen() {
      const a = ri(2, 9), b = nz(-9, 9), ans = N(a * b);
      return { p: L(`${a}(${lin(1, b)}) = ${a}x + k`, '∞ solutions: k = ?'), ans,
        why: `Both sides must be the same expression. Expand the left: ${lin(a, a * b)}. So k = ${num(a * b)}.`,
        traps: T(ans, [b, 'partial_distribute'], [-a * b, 'sign_flip'], [a + b, 'sum_product_swapped']), _v: { k: 'identity' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['xcoef', 'sum', 'inner']);
      if (kind === 'xcoef') { const a = ri(2, 6), b = ri(2, 6), c = nz(-7, 7), ans = N(a * b);
        return { p: L(`${a}(${lin(b, c)}) = kx ${a * c > 0 ? '+' : '−'} ${num(abs(a * c))}`, '∞ solutions: k = ?'), ans,
          why: `Expand the left: ${lin(a * b, a * c)}. The x terms must match too, so k = ${a * b}.`,
          traps: T(ans, [b, 'partial_distribute'], [a, 'partial_distribute'], [a + b, 'sum_product_swapped']), _v: { k: 'identity' } }; }
      if (kind === 'sum') { const a = ri(2, 9), b = ri(2, 3), c = nz(-3, 3), ans = N(a + b);
        return { p: L(`${a}x + ${b}(${lin(1, c)}) = kx ${b * c > 0 ? '+' : '−'} ${num(abs(b * c))}`, '∞ solutions: k = ?'), ans,
          why: `Left side: ${a}x + ${b}x ${b * c > 0 ? '+' : '−'} ${num(abs(b * c))}. Collect the x's: k = ${a + b}.`,
          traps: T(ans, [a * b, 'sum_product_swapped'], [a, 'partial_distribute'], [b, 'partial_distribute']), _v: { k: 'identity' } }; }
      const a = ri(2, 6), b = ri(1, 5), k = nz(-8, 9), ans = N(k);
      return { p: L(`${a}(${terms([[b, 'x']])} + k) = ${lin(a * b, a * k)}`, '∞ solutions: k = ?'), ans,
        why: `Expand: ${a * b}x + ${a}k. The constants must match: ${a}k = ${num(a * k)}.`,
        traps: T(ans, [a * k, 'partial_distribute'], [a * k - a, 'undo_order']), _v: { k: 'identity' } };
    } },
    { tier: 3, gen() {
      const a = ri(2, 6), b = nz(-6, 6), c = nz(-9, 9), q = a * b + c, ans = N(a + q);
      return { p: L(`${a}(${lin(1, b)})${signed(c)} = px + q`, 'p + q = ?'), ans,
        why: `Tidy the left: ${lin(a, q)}. So p = ${a} and q = ${num(q)}. Then answer what is asked.`,
        traps: T(ans, [a + b + c, 'partial_distribute'], [q, 'answered_part'], [a, 'answered_part']), _v: { k: 'identity_pq' } };
    } },
  ]);


  R('alg.graph_to_eq', [
    { tier: 1, gen() {   // the y-intercept and one more point, as read off a graph
      const b = ri(-8, 9), m = nz(-5, 5), x1 = ri(1, 4), y1 = m * x1 + b, P0 = pt(0, b), P1 = pt(x1, y1), pts = coin() ? P0 + ' and ' + P1 : P1 + ' and ' + P0;
      if (coin(0.55)) { const ans = N(m);
        return { p: L(pts, 'y = mx + b: m = ?'), ans, why: `It crosses x = 0 at ${num(b)}. Slope: rise ${num(y1 - b)} over run ${x1}.`,
          traps: T(ans, [b, 'wrong_intercept'], [I(x1 / (y1 - b)), 'slope_upside_down'], [y1 - b, 'rise_only'], [-m, 'slope_sign']), _v: { k: 'line2pt' } }; }
      const X = till(() => ri(-3, 8), X => X !== 0 && X !== x1), ans = N(m * X + b);
      return { p: L(pts, `at x = ${num(X)}: y = ?`), ans, why: `Start at ${num(b)}, slope ${num(m)}: y = ${lin(m, b)}. Put ${num(X)} in.`,
        traps: T(ans, [m * X, 'dropped_constant'], [b * X + m, 'swap_fee_rate'], [I(y1 * X / x1), 'assumed_proportional']), _v: { k: 'line2pt' } };
    } },
    { tier: 2, gen() {   // no point on the y-axis: a table, or two points
      const m = nz(-6, 6), b = ri(-12, 15);
      if (coin(0.6)) {
        const s = ri(1, 3), x0 = ri(1, 4), xs = [0, 1, 2].map(i => x0 + i * s), ys = xs.map(x => m * x + b);
        if (coin(0.6)) { const ans = N(b);
          return { p: L(table('x', xs, 'y', ys), 'y = mx + b: b = ?'), ans, why: `Slope ${num(m * s)} ÷ ${s} = ${num(m)}. Step back to x = 0: ${num(ys[0])} − ${pn(m)} × ${x0}.`,
            traps: T(ans, [ys[0], 'read_first_row'], [ys[0] - m * s * x0, 'diff_not_rate'], [ys[0] + m * x0, 'sign_flip']), _v: { k: 'tablelin' } }; }
        const X = xs[2] + s * ri(2, 6), ans = N(m * X + b);
        return { p: L2(table('x', xs, 'y', ys), `x = ${X}`, 'y = ?'), ans, why: `${num(m)} per 1 of x. From x = ${xs[2]} that is ${X - xs[2]} more: ${num(ys[2])} + ${pn(m * (X - xs[2]))}.`,
          traps: T(ans, [ys[2] + m * s * (X - xs[2]), 'diff_not_rate'], [m * X, 'dropped_constant']), _v: { k: 'tablelin' } };
      }
      const x1 = ri(1, 4), dx = ri(1, 3), x2 = x1 + dx, y1 = m * x1 + b, ans = N(b);
      return { p: L(pt(x1, y1) + ' and ' + pt(x2, m * x2 + b), 'y = mx + b: b = ?'), ans, why: `Slope ${num(m * dx)} ÷ ${dx} = ${num(m)}. Then b = ${num(y1)} − ${pn(m)} × ${x1}.`,
        traps: T(ans, [m, 'answered_slope'], [y1, 'read_point_not_line'], [y1 + m * x1, 'sign_flip']), _v: { k: 'line2pt' } };
    } },
  ]);

  /* y (op) bound at a given x: the integer edge, with the boundary in or out */
  const yEdge = (op, t) => (op === '<' ? Math.ceil(t - 1e-9) - 1 : op === '≤' ? Math.floor(t + 1e-9) : op === '>' ? Math.floor(t + 1e-9) + 1 : Math.ceil(t - 1e-9));
  R('alg.ineq_2var', [
    { tier: 1, gen() {
      const m = nz(-5, 5), b = nz(-9, 9), x = nz(-4, 5), op = pick(['<', '≤', '>', '≥']), B = m * x + b, up = op === '>' || op === '≥', strict = op === '<' || op === '>', ans = N(yEdge(op, B));
      return { p: L(`y ${OPS[op]} ${lin(m, b)}, x = ${num(x)}`, `${up ? 'least' : 'greatest'} integer y = ?`), ans,
        why: `At x = ${num(x)} the edge is y = ${num(B)}, and ${num(B)} itself ${strict ? 'is out' : 'counts'}.`,
        traps: T(ans, strict ? [B, 'boundary_included'] : [up ? B + 1 : B - 1, 'boundary_excluded'], [strict ? (up ? B - 1 : B + 1) : NaN, 'ineq_wrong_side'], [yEdge(op, -m * x + b), 'sign_flip']), _v: { k: 'ineq2' } };
    } },
    { tier: 2, gen() {   // y not alone: divide, and flip for a negative
      const { a, c, x, C, op } = till(() => ({ a: nz(-6, 6), c: pick([1, -1, 2, -2, 3, -3]), x: nz(-5, 6), C: nz(-15, 20), op: pick(['<', '≤', '>', '≥']) }), s => abs(s.c) > 1 || s.c === -1 || coin(0.3));
      const R_ = C - a * x, t = R_ / c, yop = c > 0 ? op : FLIP[op], up = yop === '>' || yop === '≥', v = yEdge(yop, t), ans = N(v);
      return { p: L(`${terms([[a, 'x'], [c, 'y']])} ${OPS[op]} ${num(C)}, x = ${num(x)}`, `${up ? 'least' : 'greatest'} integer y = ?`), ans,
        why: `${terms([[c, 'y']])} ${OPS[op]} ${num(R_)}${c < 0 ? ', and ÷ ' + num(c) + ' flips it' : c > 1 ? ', ÷ ' + c : ''}: y ${OPS[yop]} ${rt(R_, c)}.`,
        traps: T(ans, [up ? v - 1 : v + 1, c < 0 ? 'no_flip_ineq' : 'ineq_wrong_side'], [Number.isInteger(t) && (yop === '<' || yop === '>') ? t : NaN, 'boundary_included'], [I((C + a * x) / c), 'sign_flip']), _v: { k: 'ineq2' } };
    } },
  ]);

  /* ================= ADVANCED MATH ================= */

  const pm = c => (c > 0 ? '+' : '−') + ' ' + num(abs(c));               // "+ 3" / "− 3" inside a why line
  R('adv.fn_eval_sq', [
    { tier: 1, gen() {
      const [f, v] = pick(FV), c = nz(-9, 9), x = coin(0.8) ? -ri(2, 9) : ri(2, 9), ans = N(x * x + c);
      return { p: L(def(f, v, poly(1, 0, c, v)), call(f, x) + ' = ?'), ans,
        why: x < 0 ? `The whole input is squared: (${num(x)})² = ${x * x}, positive. Then ${pm(c)}.` : `${x}² = ${x * x}, then ${pm(c)}. Squaring is not doubling.`,
        traps: T(ans, [x < 0 ? -x * x + c : NaN, 'neg_square'], [2 * x + c, 'double_not_square'], [2 * abs(x) + c, 'double_not_square'], [x * x, 'dropped_constant']), _v: { k: 'fn' } };
    } },
    { tier: 2, gen() {
      const [f, v] = pick(FV), kind = pick(['a', 'rev', 'bx', 'sumsq', 'scale', 'shift']);
      if (kind === 'a') {
        const a = pick([2, 3, -1, -2]), c = nz(-9, 9), x = till(() => nz(-5, 5), x => abs(x) > 1), ans = N(a * x * x + c);
        return { p: L(def(f, v, poly(a, 0, c, v)), call(f, x) + ' = ?'), ans,
          why: `Square first: ${pn(x)}² = ${x * x}. Only then × ${pn(a)}, which gives ${num(a * x * x)}. Then ${pm(c)}.`,
          traps: T(ans, [a < 0 ? -a * x * x + c : NaN, 'unary_minus_power'], [abs(a) > 1 ? a * a * x * x + c : NaN, 'order_of_ops'], [a > 0 && x < 0 ? -a * x * x + c : NaN, 'neg_square']), _v: { k: 'fn' } };
      }
      if (kind === 'rev') {
        const c = ri(5, 30), x = -ri(2, 7), ans = N(c - x * x);
        return { p: L(def(f, v, terms([[c, ''], [-1, v + '²']])), call(f, x) + ' = ?'), ans,
          why: `(${num(x)})² = ${x * x}, positive. So ${c} − ${x * x}: the minus belongs to the formula.`,
          traps: T(ans, [c + x * x, 'neg_square'], [c + 2 * x, 'double_not_square']), _v: { k: 'fn' } };
      }
      if (kind === 'bx') {
        const b = nz(-6, 6), x = -ri(2, 7), ans = N(x * x + b * x);
        return { p: L(def(f, v, poly(1, b, 0, v)), call(f, x) + ' = ?'), ans,
          why: `Two jobs for ${num(x)}: (${num(x)})² = ${x * x} and ${num(b)} × (${num(x)}) = ${num(b * x)}. Then combine.`,
          traps: T(ans, [-x * x + b * x, 'neg_square'], [x * x - b * x, 'sign_flip']), _v: { k: 'fn' } };
      }
      if (kind === 'sumsq') {
        const c = coin() ? 0 : nz(-5, 5), p = ri(1, 6), q = till(() => ri(1, 6), q => q !== p), g = x => x * x + c, ans = N(g(p) + g(q));
        return { p: L(def(f, v, poly(1, 0, c, v)), `${call(f, p)} + ${call(f, q)} = ?`), ans,
          why: `Each input on its own: ${num(g(p))} + ${pn(g(q))}. Not ${call(f, p + q)}: machines do not split.`,
          traps: T(ans, [g(p + q), 'fn_splits_over_plus'], [2 * (p + q) + 2 * c, 'double_not_square']), _v: { k: 'fn' } };
      }
      if (kind === 'scale') {
        const c = coin() ? 0 : nz(-5, 5), k = ri(2, 3), p = ri(2, 6), g = x => x * x + c, ans = N(k * g(p));
        return { p: L(def(f, v, poly(1, 0, c, v)), `${k}·${call(f, p)} = ?`), ans,
          why: `Machine first: ${call(f, p)} = ${num(g(p))}. Then × ${k}. Not ${call(f, k * p)} = ${num(g(k * p))}.`,
          traps: T(ans, [g(k * p), 'fn_scale_inside']), _v: { k: 'fn' } };
      }
      const h = nz(-5, 5), x = till(() => nz(-6, 6), x => x !== h && x !== 0), ans = N((x - h) * (x - h));
      return { p: L(def(f, v, `(${lin(1, -h, v)})²`), call(f, x) + ' = ?'), ans,
        why: `Bracket first: ${num(x)} ${pm(-h)} = ${num(x - h)}. Then square it: ${(x - h) * (x - h)}.`,
        traps: T(ans, [x * x + h * h, 'square_no_middle'], [x * x - h, 'bracket_dropped'], [-(x - h) * (x - h), 'neg_square'], [2 * (x - h), 'double_not_square']), _v: { k: 'fn' } };
    } },
    { tier: 3, gen() {
      const [f, v] = pick(FV), a = pick([1, 1, -1, 2]), b = nz(-6, 6), c = nz(-9, 9), x = -ri(1, 5), ans = N(a * x * x + b * x + c);
      return { p: L(def(f, v, poly(a, b, c, v)), call(f, x) + ' = ?'), ans,
        why: `Term by term with brackets: ${a === 1 ? '' : num(a) + ' × '}(${num(x)})² = ${num(a * x * x)}, ${num(b)} × (${num(x)}) = ${num(b * x)}, then ${pm(c)}.`,
        traps: T(ans, [-a * x * x + b * x + c, a < 0 ? 'unary_minus_power' : 'neg_square'], [a * x * x - b * x + c, 'sign_flip'], [-a * x * x - b * x + c, 'neg_square']), _v: { k: 'fn' } };
    } },
    { tier: 3, boss: true, gen() {   // composition with a square
      const c = nz(-6, 6), a = pick([2, 3, -1, -2, 1]), b = a === 1 ? nz(-6, 6) : ri(-5, 5), k = nz(-4, 5), fg = coin(0.65);
      const f = x => x * x + c, g = x => a * x + b, u = fg ? g(k) : f(k), ans = N(fg ? f(u) : g(u));
      const d1 = def('f', 'x', poly(1, 0, c)), d2 = def('g', 'x', lin(a, b)), on = fg ? 'f' : 'g', inn = fg ? 'g' : 'f';
      return { p: L(d1, d2, `${on}(${inn}(${num(k)})) = ?`), ans,
        why: `Inside first: ${call(inn, k)} = ${num(u)}. That is the input for ${on}: ${call(on, u)} = ${num(ans.v)}.`,
        traps: T(ans, [fg ? g(f(k)) : f(g(k)), 'composition_order'], [u, 'stopped_early'], [fg && u < 0 ? -u * u + c : NaN, 'neg_square'], [f(k) * g(k), 'fn_as_product']),
        steps: [
          { p: L(fg ? d2 : d1, call(inn, k) + ' = ?'), ans: N(u), note: `${call(inn, k)} = ${num(u)}: now feed it to ${on}`, _v: { k: 'fn' } },
          { p: L(fg ? d1 : d2, call(on, u) + ' = ?'), ans, note: '', _v: { k: 'fn' } }],
        _v: { k: 'fn' } };
    } },
  ]);

  const two = (lo, hi, ok) => till(() => [nz(lo, hi), nz(lo, hi)], ([a, b]) => a !== b && (!ok || ok(a, b)));
  R('adv.zero_product', [
    { tier: 1, gen() {
      const [r1, r2] = two(-12, 12), ans = SET(r1, r2);
      return { p: L(fac(r1) + fac(r2) + ' = 0', 'x = ?'), ans,
        why: `A product is 0 only if a factor is 0: ${lin(1, -r1)} = 0 or ${lin(1, -r2)} = 0.`,
        traps: T(ans, [-r1, 'sign_flip'], [-r2, 'sign_flip'], [r1 * r2, 'sum_product_swapped']), _v: { k: 'roots' } };
    } },
    { tier: 2, gen() {
      const a = ri(2, 5), b = till(() => nz(-9, 9), b => gcd(a, b) === 1), second = coin(0.3) ? (c => [c, -c * nz(-4, 4)])(ri(2, 4)) : [1, nz(-9, 9)];
      const r2 = -second[1] / second[0], f1 = `(${lin(a, -b)})`, f2 = `(${lin(second[0], second[1])})`, ans = SET(b / a, r2);
      return { p: L((coin() ? f1 + f2 : f2 + f1) + ' = 0', 'x = ?'), ans, fmt: 'fraction',
        why: `Each bracket = 0 on its own: ${a}x = ${num(b)} gives x = ${rt(b, a)} (divide by the ${a}). The other gives ${num(r2)}.`,
        traps: T(ans, [b, 'stopped_early'], [-b / a, 'sign_flip'], [-r2, 'sign_flip'], [second[0] > 1 ? -second[1] : NaN, 'stopped_early']), _v: { k: 'roots' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['const', 'three', 'sq']);
      if (kind === 'const') {
        const k = till(() => ri(2, 9), k => true), [r1, r2] = two(-9, 9, (a, b) => a !== k && b !== k), ans = SET(r1, r2);
        return { p: L(k + fac(r1) + fac(r2) + ' = 0', 'x = ?'), ans, why: `The ${k} in front is never 0, so no answer from it. Brackets: ${num(r1)} and ${num(r2)}.`,
          traps: T(ans, [k, 'constant_as_root'], [-k, 'constant_as_root'], [-r1, 'sign_flip'], [-r2, 'sign_flip']), _v: { k: 'roots' } };
      }
      if (kind === 'three') {
        const r = till(() => U.distinct(3, () => nz(-9, 9)), r => r.length === 3), ans = SET(...r);
        return { p: L2(r.map(x => fac(x)).join(''), '= 0', 'x = ?'), ans, why: `Three factors, three chances to be zero: ${r.map(num).join(', ')}.`,
          traps: T(ans, ...r.map(x => [-x, 'sign_flip'])), _v: { k: 'roots' } };
      }
      const [r1, r2] = two(-9, 9), ans = SET(r1, r2);
      return { p: L(fac(r1) + '²' + fac(r2) + ' = 0', 'x = ?'), ans, why: `The squared bracket is one factor twice: it gives just ${num(r1)}. The other gives ${num(r2)}.`,
        traps: T(ans, [-r1, 'sign_flip'], [-r2, 'sign_flip'], [r1 * r1, 'neg_square']), _v: { k: 'roots' } };
    } },
    { tier: 2, boss: true, gen() {
      const s = till(() => { const r1 = nz(-9, 9), r2 = nz(-9, 9), ask = pick(['positive', 'negative', 'larger', 'smaller']); return { r1, r2, ask }; },
        s => s.r1 !== s.r2 && s.r1 + s.r2 !== 0 && ((s.ask !== 'positive' && s.ask !== 'negative') || s.r1 * s.r2 < 0));
      const hi = Math.max(s.r1, s.r2), lo = Math.min(s.r1, s.r2), want = s.ask === 'positive' || s.ask === 'larger' ? hi : lo, b = -(s.r1 + s.r2), c = s.r1 * s.r2, ans = N(want);
      return { p: L(poly(1, b, c) + ' = 0', s.ask + ' solution = ?'), ans,
        why: `${fac(s.r1)}${fac(s.r2)} = 0: x = ${num(s.r1)} or ${num(s.r2)}. The ${s.ask} one is ${num(want)}.`,
        traps: T(ans, [want === hi ? lo : hi, 'answered_other_root'], [-want, 'sign_flip'], [want === hi ? -lo : -hi, 'sign_flip']),
        steps: [
          { p: L(poly(1, b, c), '= (x + ?)(x + ?)'), ans: SET(-s.r1, -s.r2), note: `= ${fac(s.r1)}${fac(s.r2)}`, _v: { k: 'factor' } },
          { p: L(fac(s.r1) + fac(s.r2) + ' = 0', 'x = ?'), ans: SET(s.r1, s.r2), note: `x = ${num(s.r1)} or ${num(s.r2)}: the question wants the ${s.ask} one`, _v: { k: 'roots' } }],
        _v: { k: 'roots' } };
    } },
  ]);

  R('adv.zero_product_x', [
    { tier: 1, gen() {
      const a = nz(-12, 12), ans = SET(0, a), flip = coin(0.25);
      return { p: L((flip ? fac(a) + 'x' : 'x' + fac(a)) + ' = 0', 'x = ?'), ans,
        why: `Two factors: x and ${fac(a)}. The lonely x gives x = 0; the bracket gives ${num(a)}.`,
        traps: T(ans, [-a, 'sign_flip']), _v: { k: 'roots' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['std', 'eq', 'coef']), r = nz(-12, 12);
      if (kind === 'std') { const ans = SET(0, r);
        return { p: L(poly(1, -r, 0) + ' = 0', 'x = ?'), ans, why: `No number term, so x is a common factor: x${fac(r)} = 0. Answers 0 and ${num(r)}.`,
          traps: T(ans, [-r, 'sign_flip']), _v: { k: 'roots' } }; }
      if (kind === 'eq') { const ans = SET(0, r);
        return { p: L('x² = ' + terms([[r, 'x']]), 'x = ?'), ans, why: `Do not divide by x: that throws x = 0 away. Move it across: x² ${r > 0 ? '−' : '+'} ${terms([[abs(r), 'x']])} = 0, then factor out x.`,
          traps: T(ans, [-r, 'sign_flip'], [r * r, 'neg_square']), _v: { k: 'roots' } }; }
      const k = ri(2, 6), ans = SET(0, r);
      return { p: L(coin() ? `${k}x² = ${terms([[k * r, 'x']])}` : poly(k, -k * r, 0) + ' = 0', 'x = ?'), ans, why: `Everything on one side, then pull out ${k}x: ${k}x${fac(r)} = 0. Answers 0 and ${num(r)}.`,
        traps: T(ans, [-r, 'sign_flip'], [k * r, 'stopped_early'], [k, 'constant_as_root']), _v: { k: 'roots' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['three', 'cube', 'xsq', 'two']);
      if (kind === 'three') { const [r1, r2] = two(-9, 9), ans = SET(0, r1, r2);
        return { p: L('x' + fac(r1) + fac(r2) + ' = 0', 'x = ?'), ans, why: `Three factors: x, ${fac(r1)} and ${fac(r2)}. So 0, ${num(r1)} and ${num(r2)}.`,
          traps: T(ans, [-r1, 'sign_flip'], [-r2, 'sign_flip']), _v: { k: 'roots' } }; }
      if (kind === 'cube') { const k = ri(2, 12), ans = SET(0, k, -k);
        return { p: L(`x³ = ${k * k}x`, 'x = ?'), ans, why: `Move it across and factor: x(x² − ${k * k}) = 0. So x = 0, or x² = ${k * k}, which gives ${k} and −${k}.`,
          traps: T(ans, [k * k, 'stopped_early']), _v: { k: 'roots' } }; }
      if (kind === 'xsq') { const r = nz(-12, 12), ans = SET(0, r);
        return { p: L('x²' + fac(r) + ' = 0', 'x = ?'), ans, why: `x² = 0 only at x = 0, and the bracket gives ${num(r)}. Two different answers.`,
          traps: T(ans, [-r, 'sign_flip']), _v: { k: 'roots' } }; }
      const k = ri(2, 6), a = ri(2, 4), b = till(() => nz(-9, 9), b => gcd(a, b) === 1 && b !== k), ans = SET(0, b / a);
      return { p: L(`${k}x(${lin(a, -b)}) = 0`, 'x = ?'), ans, fmt: 'fraction', why: `${k}x = 0 gives x = 0 (not ${k}). ${lin(a, -b)} = 0 gives x = ${rt(b, a)}.`,
        traps: T(ans, [k, 'constant_as_root'], [b, 'stopped_early'], [-b / a, 'sign_flip']), _v: { k: 'roots' } };
    } },
  ]);

  R('adv.roots_sum', [
    { tier: 1, gen() {
      const [r1, r2] = two(-12, 12, (a, b) => a + b !== 0), sum = true, ans = N(r1 + r2);
      return { p: L(fac(r1) + fac(r2) + ' = 0', (sum ? 'sum' : 'product') + ' of solutions = ?'), ans,
        why: `Solutions first (signs flip): ${num(r1)} and ${num(r2)}. Then ${sum ? 'add' : 'multiply'} them, as asked.`,
        traps: sum ? T(ans, [-(r1 + r2), 'sign_flip'], [r1, 'answered_x'], [r2, 'answered_x'], [r1 * r2, 'sum_product_swapped']) : T(ans, [r1 + r2, 'sum_product_swapped'], [-r1 * r2, 'sign_flip'], [r1, 'answered_x'], [r2, 'answered_x']), _v: { k: 'roots' } };
    } },
    { tier: 2, gen() {
      const [r1, r2] = two(-9, 9, (a, b) => a + b !== 0), b = -(r1 + r2), c = r1 * r2, sum = coin(0.65), ans = N(sum ? r1 + r2 : abs(r1 - r2));
      return { p: L(poly(1, b, c) + ' = 0', sum ? 'sum of solutions = ?' : 'larger − smaller = ?'), ans,
        why: sum ? `It factors as ${fac(r1)}${fac(r2)}: solutions ${num(r1)} and ${num(r2)}. Shortcut: the sum is −b, here ${num(-b)}.` : `It factors as ${fac(r1)}${fac(r2)}: solutions ${num(r1)} and ${num(r2)}. Then ${num(Math.max(r1, r2))} − ${pn(Math.min(r1, r2))}.`,
        traps: sum ? T(ans, [b, 'sign_flip'], [c, 'sum_product_swapped'], [r1, 'answered_x'], [r2, 'answered_x']) : T(ans, [r1 + r2, 'sum_product_swapped'], [r1, 'answered_x'], [r2, 'answered_x'], [abs(abs(r1) - abs(r2)), 'sign_flip']), _v: { k: 'roots' } };
    } },
    { tier: 3, gen() {
      if (coin()) {
        const k = pick([2, 3, 4, 5, -1, -2]), [r1, r2] = two(-6, 6, (a, b) => a + b !== 0), ans = N(r1 + r2);
        return { p: L(poly(k, -k * (r1 + r2), k * r1 * r2) + ' = 0', 'sum of solutions = ?'), ans,
          why: `÷ ${pn(k)} first: ${poly(1, -(r1 + r2), r1 * r2)} = 0. Solutions ${num(r1)} and ${num(r2)}. (Shortcut: −b ÷ a.)`,
          traps: T(ans, [k * (r1 + r2), 'ignored_leading_coef'], [-(r1 + r2), 'sign_flip'], [-k * (r1 + r2), 'ignored_leading_coef'], [r1 * r2, 'sum_product_swapped']), _v: { k: 'roots' } };
      }
      const a = pick([2, 4, 5]), b = till(() => nz(-9, 9), b => gcd(a, b) === 1), r2 = nz(-9, 9), ans = N(b / a + r2);
      return { p: L(`(${lin(a, -b)})${fac(r2)} = 0`, 'sum of solutions = ?'), ans, fmt: 'fraction',
        why: `${lin(a, -b)} = 0 gives ${rt(b, a)}, not ${num(b)}. The other bracket gives ${num(r2)}. Add: ${rt(b + a * r2, a)}.`,
        traps: T(ans, [b + r2, 'stopped_early'], [-(b / a + r2), 'sign_flip'], [b / a, 'answered_x'], [r2, 'answered_x']), _v: { k: 'roots' } };
    } },
  ]);

  R('adv.factor_complete', [
    { tier: 1, gen() {
      const p = ri(1, 9), q = till(() => ri(1, 9), q => q !== p), ans = SET(p, q);
      return { p: L(poly(1, p + q, p * q), '= (x + ?)(x + ?)'), ans,
        why: `Multiply to ${p * q}, add to ${p + q}: ${p} and ${q}. Run through the factor pairs of ${p * q}.`,
        traps: T(ans, [p * q, 'read_constant'], [p + q, 'read_coefficient']), _v: { k: 'factor' } };
    } },
    { tier: 2, gen() {
      const [p, q] = two(-9, 9, (a, b) => a + b !== 0 && (a < 0 || b < 0)), ans = SET(p, q);
      return { p: L(poly(1, p + q, p * q), '= (x + ?)(x + ?)'), ans,
        why: p * q < 0 ? `Product ${num(p * q)} is negative, so the signs differ. They add to ${num(p + q)}: ${num(p)} and ${num(q)}.` : `Product positive, sum ${num(p + q)} negative: both numbers are negative. ${num(p)} and ${num(q)}.`,
        traps: T(ans, [-p, 'sign_flip'], [-q, 'sign_flip']), _v: { k: 'factor' } };
    } },
    { tier: 3, gen() {   // an unknown coefficient
      const [p, q] = two(-9, 9, (a, b) => a + b !== 0 && abs(a) > 1), ans = N(p + q);
      return { p: L(`x² + kx ${pm(p * q)}`, `= ${fac(-p)}(x + b)`, 'k = ?'), ans,
        why: `The number terms must multiply to ${num(p * q)}: ${num(p)} × b, so b = ${num(q)}. Then k is their sum: ${num(p + q)}.`,
        traps: T(ans, [q, 'stopped_early'], [-(p + q), 'sign_flip'], [p * q, 'sum_product_swapped'], [p - q, 'sign_flip']), _v: { k: 'factor_k' } };
    } },
  ]);

  R('adv.expand_middle', [
    { tier: 1, gen() {
      const [p, q] = two(-9, 9, (a, b) => a + b !== 0), askB = coin(0.6), ans = N(askB ? p + q : p * q);
      return { p: L2(fac(-p) + fac(-q), '= x² + bx + c', (askB ? 'b' : 'c') + ' = ?'), ans,
        why: askB ? `The middle term collects the two cross products: ${terms([[p, 'x']])} and ${terms([[q, 'x']])}. Add: ${num(p + q)}.` : `The last term is the two numbers multiplied: ${num(p)} × ${pn(q)} = ${num(p * q)}. Watch the sign.`,
        traps: askB ? T(ans, [p * q, 'sum_product_swapped'], [-(p + q), 'sign_flip'], [abs(p) + abs(q), 'sign_flip']) : T(ans, [p + q, 'sum_product_swapped'], [-p * q, 'sign_flip']), _v: { k: 'expand' } };
    } },
    { tier: 2, gen() {
      if (coin(0.4)) {   // a perfect square
        const p = nz(-9, 9), askB = coin(), ans = N(askB ? 2 * p : p * p);
        return { p: L2(`(${lin(1, p)})²`, '= x² + bx + c', (askB ? 'b' : 'c') + ' = ?'), ans,
          why: `Write the bracket twice: (${lin(1, p)})(${lin(1, p)}). Middle: ${terms([[p, 'x']])} twice, so ${num(2 * p)}x. Last: ${p * p}.`,
          traps: askB ? T(ans, [0, 'square_no_middle'], [p, 'forgot_double'], [p * p, 'sum_product_swapped']) : T(ans, [2 * p, 'double_not_square'], [-p * p, 'neg_square'], [p, 'forgot_square']), _v: { k: 'expand' } };
      }
      const a = ri(2, 4), [p, q] = two(-7, 7, (p, q) => a * q + p !== 0), ans = N(a * q + p);
      return { p: L2(`(${lin(a, p)})${fac(-q)}`, '= ax² + bx + c', 'b = ?'), ans,
        why: `Cross products: ${a}x × ${pn(q)} = ${num(a * q)}x and ${num(p)} × x = ${terms([[p, 'x']])}. Together ${terms([[a * q + p, 'x']])}.`,
        traps: T(ans, [p + q, 'ignored_leading_coef'], [p * q, 'sum_product_swapped'], [a * q - p, 'sign_flip']), _v: { k: 'expand' } };
    } },
    { tier: 3, gen() {
      const a1 = ri(2, 4), a2 = ri(2, 4), [p, q] = two(-6, 6, (p, q) => a1 * q + a2 * p !== 0), b = a1 * q + a2 * p, all = coin(0.4), ans = N(all ? (a1 + p) * (a2 + q) : b);
      return { p: L(`(${lin(a1, p)})(${lin(a2, q)})`, '= ax² + bx + c', (all ? 'a + b + c' : 'b') + ' = ?'), ans,
        why: all ? `a + b + c is the value at x = 1: put 1 in the brackets, ${num(a1 + p)} × ${pn(a2 + q)}.` : `Outer + inner: ${a1}x × ${pn(q)} and ${num(p)} × ${a2}x, so ${num(a1 * q)}x ${pm(a2 * p)}x = ${terms([[b, 'x']])}.`,
        traps: all ? T(ans, [b, 'answered_part'], [a1 * a2 + p * q, 'square_no_middle']) : T(ans, [p + q, 'ignored_leading_coef'], [p * q, 'sum_product_swapped'], [a1 * q - a2 * p, 'sign_flip']), _v: { k: 'expand' } };
    } },
  ]);

  R('adv.diff_squares', [
    { tier: 1, gen() {
      const a = ri(2, 15);
      if (coin()) { const ans = N(-a * a);
        return { p: L2(coin() ? `(x + ${a})(x − ${a})` : `(x − ${a})(x + ${a})`, '= x² + c', 'c = ?'), ans,
          why: `The middle terms cancel (${a}x − ${a}x), leaving x² − ${a * a}. So c = −${a * a}: squared, and negative.`,
          traps: T(ans, [a * a, 'sign_flip'], [-2 * a, 'double_not_square'], [2 * a, 'double_not_square'], [-a, 'forgot_square']), _v: { k: 'expand' } }; }
      const ans = N(a);
      return { p: L(`x² − ${a * a}`, '= (x + ?)(x − ?)'), ans,
        why: `A square minus a square: x² − ${a}². It splits into (x + ${a})(x − ${a}).`,
        traps: T(ans, [a * a, 'forgot_root'], [a * a / 2, 'double_not_square']), _v: { k: 'dsq_back' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['coef', 'back', 'num']);
      if (kind === 'num') { const c = pick([20, 30, 40, 50, 60, 100]), d = ri(1, 3), ans = N(c * c - d * d);
        return { p: L(`${c + d} × ${c - d} = ?`), ans, why: `(${c} + ${d})(${c} − ${d}) = ${c}² − ${d}² = ${c * c} − ${d * d}. Difference of squares, in reverse.`,
          traps: T(ans, [c * c, 'dropped_constant'], [c * c + d * d, 'sign_flip']), _v: { k: 'arith' } }; }
      const m = ri(2, 6), n = till(() => ri(1, 9), n => gcd(m, n) === 1);
      if (kind === 'coef') { const askA = coin(), ans = N(askA ? m * m : -n * n);
        return { p: L2(`(${m}x + ${n})(${m}x − ${n})`, '= ax² + c', (askA ? 'a' : 'c') + ' = ?'), ans,
          why: `(${m}x)² − ${n}²: the ${m} is squared too. ${m * m}x² − ${n * n}.`,
          traps: askA ? T(ans, [m, 'forgot_square'], [2 * m, 'double_not_square']) : T(ans, [n * n, 'sign_flip'], [-n, 'forgot_square'], [-2 * n, 'double_not_square']), _v: { k: 'expand' } }; }
      const askA = coin(), ans = N(askA ? m : n);
      return { p: L(`${m * m}x² − ${n * n}`, askA ? `= (?x + ${n})(?x − ${n})` : `= (${m}x + ?)(${m}x − ?)`), ans,
        why: `Both parts are squares: (${m}x)² and ${n}². So (${m}x + ${n})(${m}x − ${n}).`,
        traps: askA ? T(ans, [m * m, 'forgot_root'], [n, 'answered_part']) : T(ans, [n * n, 'forgot_root'], [m, 'answered_part']), _v: { k: 'dsq_back' } };
    } },
    { tier: 3, gen() {
      if (coin()) { const d = pick([1, 1, 2, 3, 5, 10]), b = ri(9, 60), a = b + d, ans = N(a * a - b * b);
        return { p: L(`${a}² − ${b}² = ?`), ans, why: `Do not square them. (${a} − ${b})(${a} + ${b}) = ${d} × ${a + b}.`,
          traps: T(ans, [d * d, 'square_no_middle'], [a + b, 'stopped_early'], [2 * d, 'double_not_square']), _v: { k: 'arith' } }; }
      const d = ri(2, 6), s = till(() => ri(5, 24), s => (s + d) % 2 === 0 && s > d), wantSum = coin(0.7), ans = N(wantSum ? s : d);
      return { p: L(`x² − y² = ${d * s}`, (wantSum ? 'x − y' : 'x + y') + ' = ' + (wantSum ? d : s), (wantSum ? 'x + y' : 'x − y') + ' = ?'), ans,
        why: `x² − y² is (x + y)(x − y). So ${d * s} = (x + y) × (x − y), and the missing bracket is ${d * s} ÷ ${wantSum ? d : s}.`,
        traps: T(ans, [d * s - (wantSum ? d : s), 'additive_ratio'], [(s + d) / 2, 'answered_x'], [(s - d) / 2, 'answered_x']), _v: { k: 'dsq_xy' } };
    } },
  ]);

  R('adv.vertex_from_roots', [
    { tier: 1, gen() {
      const [r1, r2] = till(() => [ri(-14, 16), ri(-14, 16)], ([a, b]) => a !== b && (a + b) % 2 === 0 && a + b !== 0), m = (r1 + r2) / 2, ans = N(m);
      return { p: L('y = ' + fac(r1) + fac(r2), 'vertex x = ?'), ans,
        why: `A parabola is symmetric: the vertex is halfway between ${num(r1)} and ${num(r2)}.`,
        traps: T(ans, [-m, 'sign_flip'], [r1 + r2, 'forgot_halve'], [r1 * r2, 'sum_product_swapped']), _v: { k: 'vertex' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['half', 'lead', 'miny', 'miny']);
      if (kind === 'half') {
        const [r1, r2] = till(() => [ri(-9, 12), ri(-9, 12)], ([a, b]) => a !== b && (a + b) % 2 !== 0), ans = N((r1 + r2) / 2);
        return { p: L('y = ' + fac(r1) + fac(r2), 'vertex x = ?'), ans, why: `Halfway between ${num(r1)} and ${num(r2)}: ${num(r1 + r2)} ÷ 2 = ${num((r1 + r2) / 2)}. It does not have to be whole.`,
          traps: T(ans, [-(r1 + r2) / 2, 'sign_flip'], [r1 + r2, 'forgot_halve']), _v: { k: 'vertex' } };
      }
      const [r1, r2] = till(() => [ri(-9, 12), ri(-9, 12)], ([a, b]) => a !== b && (a + b) % 2 === 0 && a + b !== 0 && a * b !== 0), m = (r1 + r2) / 2;
      if (kind === 'lead') {
        const k = pick([-1, -2, 2, 3, -3]), ans = N(m);
        return { p: L(`y = ${k === -1 ? '−' : num(k)}${fac(r1)}${fac(r2)}`, 'vertex x = ?'), ans, why: `The ${num(k)} stretches or flips it; the roots stay ${num(r1)} and ${num(r2)}. Halfway: ${num(m)}.`,
          traps: T(ans, [-m, 'sign_flip'], [k * m, 'constant_as_root'], [r1 + r2, 'forgot_halve']), _v: { k: 'vertex' } };
      }
      const ymin = (m - r1) * (m - r2), ans = N(ymin);
      return { p: L('y = ' + fac(r1) + fac(r2), 'lowest y = ?'), ans, why: `Lowest point: the vertex, x = ${num(m)} (halfway). ${pn(m - r1)} × ${pn(m - r2)} = ${num(ymin)}.`,
        traps: T(ans, [m, 'answered_x'], [r1 * r2, 'read_constant'], [-ymin, 'sign_flip']), _v: { k: 'vertex' } };
    } },
    { tier: 3, gen() {
      const a = ri(-12, 14), d = ri(1, 9), k = ri(-8, 9);
      if (coin()) { const ans = N(a);
        return { p: L('parabola through', pt(a - d, k) + ' and ' + pt(a + d, k), 'vertex x = ?'), ans, why: `Same height: mirror-image points. The axis is halfway between ${num(a - d)} and ${num(a + d)}.`,
          traps: T(ans, [2 * a, 'forgot_halve'], [k, 'input_output_swapped']), _v: { k: 'vertex_sym' } }; }
      const ans = N(a + d);
      return { p: L(`vertex x = ${num(a)}`, `one root: ${num(a - d)}`, 'other root = ?'), ans, why: `Roots mirror about the vertex: ${num(a - d)} is ${d} left of ${num(a)}, so the other is ${d} right.`,
        traps: T(ans, [-(a - d), 'sign_flip'], [a - 2 * d, 'sign_flip'], [d, 'stopped_early']), _v: { k: 'vertex_sym' } };
    } },
  ]);

  R('adv.vertex_x', [
    { tier: 1, gen() {
      const m = nz(-7, 7), c = ri(-9, 12), b = -2 * m, ans = N(m);
      return { p: L('y = ' + poly(1, b, c), 'vertex x = ?'), ans,
        why: `${poly(1, b, 0)} = x(${lin(1, b)}) is 0 at 0 and ${num(-b)}. The vertex is halfway: ${num(m)}.`,
        traps: T(ans, [-m, 'sign_flip'], [-b, 'forgot_halve'], [b, 'read_coefficient'], [c, 'read_constant']), _v: { k: 'vertex' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['a', 'a', 'odd', 'fn']);
      if (kind === 'a') { const a = pick([2, 3, -1, -2, 4]), m = nz(-6, 6), c = ri(-9, 9), b = -2 * a * m, ans = N(m);
        return { p: L('y = ' + poly(a, b, c), 'vertex x = ?'), ans, why: `${poly(a, b, 0)} = ${a === -1 ? '−' : num(a)}x(${lin(1, -2 * m)}): 0 at 0 and ${num(2 * m)}. Vertex halfway: ${num(m)}.`,
          traps: T(ans, [-b / 2, 'ignored_leading_coef'], [-m, 'sign_flip'], [-b / a, 'forgot_halve']), _v: { k: 'vertex' } }; }
      if (kind === 'odd') { const b = pick([-9, -7, -5, -3, -1, 1, 3, 5, 7, 9]), c = ri(-9, 9), ans = N(-b / 2);
        return { p: L('y = ' + poly(1, b, c), 'vertex x = ?'), ans, why: `${poly(1, b, 0)} = x(${lin(1, b)}): 0 at 0 and ${num(-b)}. Halfway is ${num(-b / 2)}: a half is fine.`,
          traps: T(ans, [b / 2, 'sign_flip'], [-b, 'forgot_halve']), _v: { k: 'vertex' } }; }
      const m = nz(-8, 8), c = ri(-9, 9), a = pick([1, 1, -1]), ans = N(m);
      return { p: L(def('f', 'x', poly(a, -2 * a * m, c)), `f is ${a > 0 ? 'least' : 'greatest'} at x = ?`), ans, why: `${poly(a, -2 * a * m, 0)} is zero at x = 0 and ${num(2 * m)}. The turning point is halfway: ${num(m)}.`,
        traps: T(ans, [-m, 'sign_flip'], [a * m * m - 2 * a * m * m + c, 'input_output_swapped'], [2 * m, 'forgot_halve']), _v: { k: 'vertex' } };
    } },
    { tier: 3, gen() {
      if (coin()) {   // symmetry: f(p) = f(k)
        const m = nz(-6, 7), c = ri(-9, 9), d = ri(1, 6), p = m - d * pick([1, -1]), ans = N(2 * m - p);
        return { p: L(def('f', 'x', poly(1, -2 * m, c)), `f(${num(p)}) = f(k), k ≠ ${num(p)}`, 'k = ?'), ans, why: `Equal outputs mirror each other about the vertex, x = ${num(m)}. ${num(p)} is ${d} away, so k is too.`,
          traps: T(ans, [m, 'stopped_early'], [-p, 'sign_flip'], [p * p - 2 * m * p + c, 'input_output_swapped']), _v: { k: 'vertex_sym' } };
      }
      const a = pick([2, 3, -2, 4, -4]), n = pick([1, 3, 5, -1, -3, -5, 7, -7]), c = ri(-9, 9), b = -a * n, ans = N(n / 2);   // vertex at n/2
      return { p: L('y = ' + poly(a, b, c), 'vertex x = ?'), ans, why: `${poly(a, b, 0)} is zero at x = 0 and x = ${num(n)}. The vertex is halfway: ${num(n / 2)}.`,
        traps: T(ans, [-n / 2, 'sign_flip'], [-b / 2, 'ignored_leading_coef'], [n, 'forgot_halve']), _v: { k: 'vertex' } };
    } },
    { tier: 2, boss: true, gen() {
      const a = coin(0.75) ? 1 : -1, m = nz(-6, 6), k = till(() => ri(-12, 12), k => k !== m), b = -2 * a * m, c = a * m * m + k, ans = N(k), word = a > 0 ? 'lowest' : 'highest';
      return { p: L('y = ' + poly(a, b, c), word + ' y = ?'), ans,
        why: `${poly(a, b, 0)} is zero at 0 and ${num(2 * m)}, so the vertex is at x = ${num(m)}. Put ${num(m)} in: y = ${num(k)}.`,
        traps: T(ans, [m, 'answered_x'], [c, 'read_constant'], [a * m * m + b * -m + c, 'sign_flip'], [-a * m * m + b * m + c, 'neg_square']),
        steps: [
          { p: L('y = ' + poly(a, b, c), 'vertex x = ?'), ans: N(m), note: `halfway between 0 and ${num(2 * m)}: x = ${num(m)}`, _v: { k: 'vertex' } },
          { p: L('x = ' + num(m), poly(a, b, c) + ' = ?'), ans, note: 'that value is the answer', _v: { k: 'eqs' } }],
        _v: { k: 'vertex' } };
    } },
  ]);

  R('adv.sq_roots', [
    { tier: 1, gen() {
      const k = ri(2, 15), ans = SET(k, -k);
      return { p: L('x² = ' + k * k, 'x = ?'), ans, why: `Two answers: ${k} × ${k} and (−${k}) × (−${k}) both make ${k * k}.`,
        traps: T(ans, [k * k / 2, 'double_not_square'], [k * k, 'stopped_early']), _v: { k: 'roots' } };
    } },
    { tier: 2, gen() {
      const k = ri(2, 15), kind = pick(['plus', 'times', 'both']);
      const a = kind === 'plus' ? 1 : ri(2, 5), c = kind === 'times' ? 0 : nz(-20, 20), ans = SET(k, -k);
      return { p: L(poly(a, 0, c) + ' = ' + num(a * k * k + c), 'x = ?'), ans, why: `Get x² alone first: x² = ${k * k}. Then two answers, ${k} and −${k}.`,
        traps: T(ans, [k * k, 'stopped_early'], [k * k / 2, 'double_not_square']), _v: { k: 'roots' } };
    } },
    { tier: 3, gen() {
      const h = nz(-9, 9), k = ri(2, 9), a = coin(0.3) ? ri(2, 4) : 1, ans = SET(h + k, h - k);
      return { p: L(`${a > 1 ? a : ''}(${lin(1, -h)})² = ${a * k * k}`, 'x = ?'), ans, why: `${a > 1 ? '÷ ' + a + ' first. ' : ''}The bracket is ${k} or −${k}: x = ${num(h)} + ${k} or x = ${num(h)} − ${k}. No need to expand.`,
        traps: T(ans, [-h + k, 'sign_flip'], [-h - k, 'sign_flip'], [k, 'stopped_early'], [-k, 'stopped_early']), _v: { k: 'roots' } };
    } },
  ]);

  const BASES = ['2', '3', '5', '10', 'x', 'a', '7', 'x'];
  const pw = (b, e) => (e === 1 ? b : sup(b, typeof e === 'number' ? num(e) : e));
  R('adv.exp_product', [
    { tier: 1, gen() {
      const b = pick(BASES), [m, n] = till(() => [ri(2, 12), ri(2, 12)], ([m, n]) => m + n !== m * n), ans = N(m + n);
      return { p: L(`${pw(b, m)} · ${pw(b, n)} = ${pw(b, '?')}`), ans, why: `${m} copies of ${b} times ${n} more copies: ${m + n} in all. Multiplying adds the powers.`,
        traps: T(ans, [m * n, 'multiplied_exponents']), _v: { k: 'exp' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['neg', 'one', 'three', 'mixed']);
      if (kind === 'neg') { const b = pick(['x', 'a', '2', '10']), m = ri(3, 12), n = -ri(2, 9), ans = N(m + n), sw = coin();
        return { p: L(`${pw(b, sw ? n : m)} · ${pw(b, sw ? m : n)} = ${pw(b, '?')}`), ans, why: `Still add the powers, signs included: ${m} + (${num(n)}) = ${num(m + n)}.`,
          traps: T(ans, [m - n, 'sign_flip'], [m * n, 'multiplied_exponents']), _v: { k: 'exp' } }; }
      if (kind === 'one') { const b = pick(['x', 'a', 'n']), m = ri(2, 15), ans = N(m + 1);
        return { p: L(coin() ? `${pw(b, m)} · ${b} = ${pw(b, '?')}` : `${b} · ${pw(b, m)} = ${pw(b, '?')}`), ans, why: `A plain ${b} is ${b}¹. So ${m} + 1.`,
          traps: T(ans, [m, 'multiplied_exponents'], [m - 1, 'sign_flip']), _v: { k: 'exp' } }; }
      if (kind === 'three') { const b = pick(BASES), e = [ri(2, 9), ri(2, 9), ri(1, 6)], ans = N(e[0] + e[1] + e[2]);
        return { p: L(`${pw(b, e[0])} · ${pw(b, e[1])} · ${pw(b, e[2])} = ${pw(b, '?')}`), ans, why: `Same base all the way: add all three powers${e[2] === 1 ? ' (the plain ' + b + ' counts as 1)' : ''}.`,
          traps: T(ans, [e[0] * e[1] * e[2], 'multiplied_exponents'], [e[2] === 1 ? e[0] + e[1] : NaN, 'multiplied_exponents']), _v: { k: 'exp' } }; }
      const [b, k, val] = pick([[2, 2, 4], [2, 3, 8], [2, 4, 16], [3, 2, 9], [3, 3, 27], [5, 2, 25], [10, 2, 100], [10, 3, 1000], [2, 5, 32]]), m = ri(2, 12), ans = N(m + k);
      return { p: L(coin() ? `${pw(b, m)} · ${val} = ${pw(b, '?')}` : `${val} · ${pw(b, m)} = ${pw(b, '?')}`), ans, why: `Rewrite ${val} as ${b}${k === 2 ? '²' : k === 3 ? '³' : '^' + k} first. Then add the powers: ${m} + ${k}.`,
        traps: T(ans, [m * k, 'multiplied_exponents'], [m + val, 'not_rebased'], [m, 'stopped_early']), _v: { k: 'exp' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['solve', 'coef', 'bases']);
      if (kind === 'solve') { const b = pick(BASES), n = ri(3, 24), m = ri(2, 12), ans = N(n);
        return { p: L(coin() ? `${pw(b, 'n')} · ${pw(b, m)} = ${pw(b, n + m)}` : `${pw(b, m)} · ${pw(b, 'n')} = ${pw(b, n + m)}`, 'n = ?'), ans, why: `The powers add: n + ${m} = ${n + m}.`,
          traps: T(ans, [I((n + m) / m), 'multiplied_exponents'], [n + 2 * m, 'sign_flip']), _v: { k: 'exp_n' } }; }
      if (kind === 'coef') { const c1 = ri(2, 6), c2 = ri(2, 6), m = ri(2, 9), n = ri(2, 9), askC = coin(0.3), ans = N(askC ? c1 * c2 : m + n);
        return { p: L(`${c1}${pw('x', m)} · ${c2}${pw('x', n)}`, askC ? `= k${pw('x', m + n)}: k = ?` : `= ${c1 * c2}${pw('x', '?')}`), ans, why: `Numbers multiply (${c1} × ${c2} = ${c1 * c2}); powers add (${m} + ${n} = ${m + n}). Two different rules in one line.`,
          traps: askC ? T(ans, [c1 + c2, 'added_exponents']) : T(ans, [m * n, 'multiplied_exponents']), _v: { k: askC ? 'exp_k' : 'exp' } }; }
      const [b, e1, e2] = pick([[2, 2, 3], [2, 3, 4], [2, 2, 5], [3, 2, 3], [2, 4, 5], [2, 3, 6], [3, 1, 4], [5, 2, 3], [10, 2, 3], [2, 1, 6], [3, 3, 4], [2, 5, 6], [10, 3, 6], [2, 3, 3], [3, 2, 2]]), ans = N(e1 + e2);
      return { p: L(`${Math.pow(b, e1)} · ${Math.pow(b, e2)} = ${pw(b, '?')}`), ans, why: `Both are powers of ${b}: ${b}^${e1} and ${b}^${e2}. Add the powers.`,
        traps: T(ans, [e1 * e2, 'multiplied_exponents']), _v: { k: 'exp' } };
    } },
  ]);

  R('adv.exp_quotient', [
    { tier: 1, gen() {
      const b = pick(BASES), [m, n] = till(() => [ri(2, 14), ri(2, 12)], ([m, n]) => m !== n && m - n !== 1), ans = N(m - n);
      return { p: L(`${frac(pw(b, m), pw(b, n))} = ${pw(b, '?')}`), ans, why: m > n ? `${n} of the ${m} copies on top cancel with the bottom, leaving ${m - n}: top power minus bottom power.` : `All ${m} on top cancel and ${n - m} stay underneath: top minus bottom is ${m} − ${n}, a negative power.`,
        traps: T(ans, [n - m, 'sign_flip'], [I(m / n), 'divided_exponents'], [m + n, 'added_exponents']), _v: { k: 'exp' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['neg', 'one', 'mixed', 'recip']);
      if (kind === 'neg') { const b = pick(['x', 'a', '2', '10']), m = nz(-9, 9), n = -ri(2, 9), ans = N(m - n);
        return { p: L(`${frac(pw(b, m), pw(b, n))} = ${pw(b, '?')}`), ans, why: `Top minus bottom, signs included: ${num(m)} − (${num(n)}) = ${num(m - n)}. Subtracting a negative adds.`,
          traps: T(ans, [m + n, 'sign_flip'], [n - m, 'sign_flip']), _v: { k: 'exp' } }; }
      if (kind === 'one') { const b = pick(['x', 'a', 'n']), m = ri(3, 15), top = coin(0.7), ans = N(top ? m - 1 : 1 - m);
        return { p: L(`${top ? frac(pw(b, m), b) : frac(b, pw(b, m))} = ${pw(b, '?')}`), ans, why: `A plain ${b} is ${b}¹: ${top ? m + ' − 1' : '1 − ' + m}.`,
          traps: T(ans, [m, 'divided_exponents'], [top ? 1 - m : m - 1, 'sign_flip']), _v: { k: 'exp' } }; }
      if (kind === 'mixed') { const [b, k, val] = pick([[2, 2, 4], [2, 3, 8], [2, 4, 16], [3, 2, 9], [3, 3, 27], [5, 2, 25], [10, 2, 100], [10, 3, 1000], [2, 5, 32]]), m = till(() => ri(2, 12), m => m !== k), ans = N(m - k);
        return { p: L(`${frac(pw(b, m), val)} = ${pw(b, '?')}`), ans, why: `Rewrite ${val} as a power of ${b} (${b}^${k}) first. Then ${m} − ${k}.`,
          traps: T(ans, [m, 'stopped_early'], [k - m, 'sign_flip'], [I(m / k), 'divided_exponents']), _v: { k: 'exp' } }; }
      const b = pick(BASES), m = ri(2, 12), ans = N(-m);
      return { p: L(`${frac(1, pw(b, m))} = ${pw(b, '?')}`), ans, why: `1 over a power is the negative power: 1/${b}^${m} = ${b}^(−${m}). (The 1 on top is ${b}⁰.)`,
        traps: T(ans, [m, 'sign_flip'], [1 / m, 'ratio_upside_down']), _v: { k: 'exp' } };
    } },
    { tier: 3, gen() {
      const b = pick(BASES);
      if (coin()) { const m = ri(3, 14), n = ri(3, 14), c = till(() => ri(2, 12), c => c !== m + n), ans = N(m + n - c);
        return { p: L(`${frac(pw(b, m) + ' · ' + pw(b, n), pw(b, c))} = ${pw(b, '?')}`), ans, why: `Top first: powers add to ${m + n}. Then subtract the bottom: ${m + n} − ${c}.`,
          traps: T(ans, [m * n - c, 'multiplied_exponents'], [c - m - n, 'sign_flip'], [m + n + c, 'added_exponents']), _v: { k: 'exp' } }; }
      const n = ri(8, 24), m = ri(2, 15), top = coin(), ans = N(top ? n : m);
      return { p: L(top ? `${frac(pw(b, 'n'), pw(b, m))} = ${pw(b, n - m)}` : `${frac(pw(b, n), pw(b, 'n'))} = ${pw(b, n - m)}`, 'n = ?'), ans, why: top ? `Top minus bottom: n − ${m} = ${num(n - m)}, so n = ${n}.` : `Top minus bottom: ${n} − n = ${num(n - m)}, so n = ${m}.`,
        traps: T(ans, [top ? n - 2 * m : 2 * n - m, 'sign_flip'], [top ? (n - m) * m : I(n / (n - m)), 'divided_exponents']), _v: { k: 'exp_n' } };
    } },
  ]);

  R('adv.exp_power', [
    { tier: 1, gen() {
      const b = pick(BASES), [m, n] = till(() => [ri(2, 9), ri(2, 6)], ([m, n]) => m + n !== m * n), ans = N(m * n);
      return { p: L(`(${pw(b, m)})${'<sup>' + n + '</sup>'} = ${pw(b, '?')}`), ans, why: `${n} groups of ${b}^${m}, each holding ${m} copies: ${n} × ${m} copies. A power of a power multiplies.`,
        traps: T(ans, [m + n, 'added_exponents'], [Math.pow(m, n) < 200 ? Math.pow(m, n) : NaN, 'power_tower']), _v: { k: 'exp' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['neg', 'then', 'rebase', 'rebase']);
      if (kind === 'neg') { const b = pick(['x', 'a', '2', '10']), m = -ri(2, 6), n = ri(2, 5), sw = coin(), ans = N(m * n);
        return { p: L(`(${pw(b, sw ? n : m)})<sup>${num(sw ? m : n)}</sup> = ${pw(b, '?')}`), ans, why: `Multiply the powers, sign included: ${num(sw ? n : m)} × ${pn(sw ? m : n)} = ${num(m * n)}.`,
          traps: T(ans, [m + n, 'added_exponents'], [-m * n, 'sign_flip']), _v: { k: 'exp' } }; }
      if (kind === 'then') { const b = pick(BASES), m = ri(2, 6), n = ri(2, 4), c = ri(2, 9), ans = N(m * n + c);
        return { p: L(`(${pw(b, m)})<sup>${n}</sup> · ${pw(b, c)} = ${pw(b, '?')}`), ans, why: `Bracket first: ${m} × ${n} = ${m * n}. Then multiplying adds: ${m * n} + ${c}. Two rules, in that order.`,
          traps: T(ans, [m + n + c, 'added_exponents'], [m * n * c, 'multiplied_exponents'], [(m + c) * n, 'order_of_ops']), _v: { k: 'exp' } }; }
      const [big, b, k] = pick([[4, 2, 2], [8, 2, 3], [16, 2, 4], [9, 3, 2], [27, 3, 3], [25, 5, 2], [100, 10, 2], [1000, 10, 3], [32, 2, 5], [125, 5, 3], [49, 7, 2]]), n = ri(2, 9), ans = N(k * n);
      return { p: L(`${pw(big, n)} = ${pw(b, '?')}`), ans, why: `${big} is ${b}^${k}, so this is (${b}^${k})^${n}: multiply, ${k} × ${n}.`,
        traps: T(ans, [k + n, 'added_exponents'], [n, 'not_rebased']), _v: { k: 'exp' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['solve', 'rebase_n', 'mix', 'coef']);
      if (kind === 'solve') { const b = pick(BASES), n = ri(3, 15), m = ri(2, 6), out = coin(), ans = N(n);
        return { p: L(out ? `(${pw(b, m)})<sup>n</sup> = ${pw(b, m * n)}` : `(${pw(b, 'n')})<sup>${m}</sup> = ${pw(b, m * n)}`, 'n = ?'), ans, why: `Power of a power multiplies: ${m} × n = ${m * n}.`,
          traps: T(ans, [m * n - m, 'added_exponents']), _v: { k: 'exp_n' } }; }
      if (kind === 'rebase_n') { const [big, b, k] = pick([[4, 2, 2], [8, 2, 3], [16, 2, 4], [9, 3, 2], [27, 3, 3], [25, 5, 2], [100, 10, 2]]), n = ri(3, 14), ans = N(n);
        return { p: L(`${pw(big, 'n')} = ${pw(b, k * n)}`, 'n = ?'), ans, why: `Same base first: ${big}^n = (${b}^${k})^n = ${b}^(${k}n). So ${k}n = ${k * n}.`,
          traps: T(ans, [k * n, 'stopped_early'], [k * n - k, 'added_exponents']), _v: { k: 'exp_n' } }; }
      if (kind === 'mix') { const b = pick(BASES), m = ri(2, 6), n = ri(2, 4), c = till(() => ri(2, 9), c => c !== m * n), ans = N(m * n - c);
        return { p: L(`${frac(`(${pw(b, m)})<sup>${n}</sup>`, pw(b, c))} = ${pw(b, '?')}`), ans, why: `Top: ${m} × ${n} = ${m * n}. Then divide: ${m * n} − ${c}.`,
          traps: T(ans, [m + n - c, 'added_exponents'], [I(m * n / c), 'divided_exponents'], [c - m * n, 'sign_flip']), _v: { k: 'exp' } }; }
      const c = ri(2, 5), m = ri(2, 7), n = ri(2, 3), askK = coin(), ans = N(askK ? Math.pow(c, n) : m * n);
      return { p: L(`(${c}${pw('x', m)})<sup>${n}</sup>`, askK ? `= k${pw('x', m * n)}: k = ?` : `= ${Math.pow(c, n)}${pw('x', '?')}`), ans, why: `The power hits both parts: ${c}^${n} = ${Math.pow(c, n)} and (x^${m})^${n} = x^${m * n}.`,
        traps: askK ? T(ans, [c * n, 'power_as_product'], [c, 'partial_distribute']) : T(ans, [m + n, 'added_exponents'], [Math.pow(m, n), 'power_tower']), _v: { k: askK ? 'exp_k' : 'exp' } };
    } },
  ]);

  const POWS = [[2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [3, 2], [3, 3], [3, 4], [4, 2], [4, 3], [5, 2], [5, 3], [10, 2], [10, 3], [10, 4], [6, 2], [7, 2], [9, 2]];
  R('adv.exp_eval', [
    { tier: 1, gen() {
      const [b, e] = pick(POWS), k = coin(0.4) ? 1 : pick([2, 3, 5, 10, 4]), v = Math.pow(b, e), ans = N(k * v);
      return { p: L(`${k > 1 ? k + ' · ' : ''}${sup(b, e)} = ?`), ans, why: `${b}^${e} = ${Array(e).fill(b).join(' × ')} = ${v}${k > 1 ? `, then × ${k}` : ''}. Not ${b} × ${e}.`,
        traps: T(ans, [k * b * e, 'power_as_product'], [k > 1 && Math.pow(k * b, e) < 1e6 ? Math.pow(k * b, e) : NaN, 'order_of_ops'], [k * Math.pow(e, b), 'base_exponent_swapped']), _v: { k: 'arith' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['negexp', 'zero', 'signs', 'fn', 'fn']);
      if (kind === 'negexp') { const [b, e] = pick([[2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [3, 1], [3, 2], [3, 3], [4, 1], [4, 2], [5, 1], [5, 2], [10, 1], [10, 2], [10, 3], [6, 1], [7, 1], [8, 1], [9, 1], [6, 2]]), v = Math.pow(b, e), ans = N(1 / v);
        return { p: L(`${sup(b, -e)} = ?`), ans, fmt: 'fraction', why: `A negative power means "1 over": 1/${b}^${e} = 1/${v}. It does not make the number negative.`,
          traps: T(ans, [-v, 'sign_flip'], [-b * e, 'power_as_product'], [v, 'sign_flip']), _v: { k: 'arith' } }; }
      if (kind === 'zero') { const b = ri(2, 12), k = ri(2, 30), ans = N(k);
        return { p: L(`${k} · ${sup(b, 0)} = ?`), ans, why: `Anything (not 0) to the power 0 is 1. So ${k} × 1.`,
          traps: T(ans, [0, 'power_as_product'], [k * b, 'zero_power_keeps_base']), _v: { k: 'arith' } }; }
      if (kind === 'signs') { const b = ri(2, 6), e = b <= 3 ? ri(2, 5) : ri(2, 3), inside = coin(), v = Math.pow(b, e), ans = N(inside ? Math.pow(-b, e) : -v);
        return { p: L(inside ? `(−${b})<sup>${e}</sup> = ?` : `−${sup(b, e)} = ?`), ans, why: inside ? `The bracket puts the minus inside the power: ${e} minus signs multiplied, ${e % 2 ? 'odd, so negative' : 'even, so positive'}.` : `No bracket: the power grabs only the ${b}. Then the minus: −${v}.`,
          traps: T(ans, [inside ? -v : (e % 2 ? NaN : v), inside ? 'neg_square' : 'unary_minus_power'], [inside ? -b * e : -b * e, 'power_as_product']), _v: { k: 'arith' } }; }
      const [f, v] = pick([['f', 't'], ['g', 't'], ['P', 't'], ['f', 'x'], ['N', 'n']]), [b, emax] = pick([[2, 6], [3, 4], [10, 3], [5, 3], [4, 3]]), k = pick([2, 3, 5, 6, 7, 10, 20, 50]), t = ri(coin(0.15) ? 0 : 2, emax), ans = N(k * Math.pow(b, t));
      return { p: L(def(f, v, `${k} · ${sup(b, v)}`), call(f, t) + ' = ?'), ans, why: t === 0 ? `${b}⁰ = 1, so ${call(f, 0)} is just the ${k} in front: the starting value.` : `Put ${t} in the power: ${b}^${t} = ${Math.pow(b, t)}. Then × ${k}.`,
        traps: T(ans, [k * b * t, 'power_as_product'], [t > 0 && Math.pow(k * b, t) < 1e6 ? Math.pow(k * b, t) : NaN, 'order_of_ops'], [t === 0 ? 0 : NaN, 'power_as_product']), _v: { k: 'fn' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['half', 'dec', 'back']);
      if (kind === 'half') { const t = ri(1, 5), k = Math.pow(2, t) * pick([1, 3, 5, 10, 25, 7]), ans = N(k / Math.pow(2, t)), [f, v] = pick([['f', 't'], ['A', 't'], ['m', 't']]);
        return { p: L(def(f, v, `${k} · (${frac(1, 2)})<sup>${v}</sup>`), call(f, t) + ' = ?'), ans, why: `Each step halves it: ${k} halved ${t} time${t > 1 ? 's' : ''} is ${num(k / Math.pow(2, t))}.`,
          traps: T(ans, [k / 2 / t, 'power_as_product'], [k / (2 * t), 'power_as_product'], [k / 2, 'stopped_early']), _v: { k: 'fn' } }; }
      if (kind === 'dec') { const [m, e, v] = pick([[1.5, 2, 2.25], [1.1, 2, 1.21], [1.2, 2, 1.44], [0.9, 2, 0.81], [0.5, 3, 0.125], [1.5, 3, 3.375], [0.8, 2, 0.64], [1.1, 3, 1.331], [0.5, 2, 0.25], [2.5, 2, 6.25], [0.2, 2, 0.04], [1.3, 2, 1.69]]), k = pick([100, 200, 400, 1000, 800, 2000]), ans = N(round(k * v, 4));
        return { p: L(`${k} · (${num(m)})<sup>${e}</sup> = ?`), ans, why: `Power first: ${num(m)}^${e} = ${num(v)}. Then × ${k}. It is not ${k} × ${num(m)} × ${e}.`,
          traps: T(ans, [round(k * m * e, 4), 'power_as_product'], [round(k * m, 4), 'stopped_early']), _v: { k: 'arith' } }; }
      const [b, emax] = pick([[2, 7], [3, 4], [10, 4], [5, 3]]), k = pick([3, 5, 7, 20, 6]), t = ri(2, emax), [f, v] = pick([['f', 't'], ['P', 't'], ['g', 'n']]), y = k * Math.pow(b, t), ans = N(t);
      return { p: L(def(f, v, `${k} · ${sup(b, v)}`), `${f}(?) = ${y}`), ans, why: `÷ ${k} first: ${b}^${v} = ${y / k}. Then count the powers of ${b}: ${y / k} = ${b}^${t}.`,
        traps: T(ans, [I(y / k / b), 'power_as_product'], [y / k, 'stopped_early']), _v: { k: 'fnback' } };
    } },
  ]);

  R('adv.vertex_form', [
    { tier: 1, gen() {
      const h = nz(-9, 9), k = till(() => nz(-12, 12), k => k !== h && k !== -h), askX = coin(0.8), ans = N(askX ? h : k);   // the y question is read straight off the prompt: keep it rare
      return { p: L(`y = (${lin(1, -h)})² ${pm(k)}`, askX ? 'vertex x = ?' : 'lowest y = ?'), ans,
        why: askX ? `The square is 0 when ${lin(1, -h)} = 0: x = ${num(h)}, the opposite sign to the one shown.` : `A square is never below 0, so the least y is 0 ${pm(k)} = ${num(k)}.`,
        traps: askX ? T(ans, [-h, 'sign_flip'], [k, 'wrong_coordinate']) : T(ans, [-k, 'sign_flip'], [h, 'wrong_coordinate'], [-h, 'wrong_coordinate']), _v: { k: 'vertex' } };
    } },
    { tier: 2, gen() {
      const a = pick([2, 3, -1, -2, -3, 4]), h = nz(-9, 9), k = till(() => nz(-12, 12), k => k !== h && k !== -h && k !== a), kind = pick(['x', 'x', 'x', 'x', 'y', 'fn']);   // y / fn are read off: a third
      const body = `${a === -1 ? '−' : num(a)}(${lin(1, -h)})² ${pm(k)}`;
      if (kind === 'x') { const ans = N(h);
        return { p: L('y = ' + body, 'vertex x = ?'), ans, why: `Only the bracket sets x: ${lin(1, -h)} = 0 at x = ${num(h)}. The ${num(a)} changes the shape only.`,
          traps: T(ans, [-h, 'sign_flip'], [k, 'wrong_coordinate'], [a * h, 'constant_as_root'], [a, 'read_coefficient']), _v: { k: 'vertex' } }; }
      if (kind === 'y') { const ans = N(k);
        return { p: L('y = ' + body, (a > 0 ? 'lowest' : 'highest') + ' y = ?'), ans, why: `At the vertex the square is 0, so y = ${num(k)}. ${a < 0 ? 'It opens down: that is the top.' : 'It opens up: that is the bottom.'}`,
          traps: T(ans, [-k, 'sign_flip'], [h, 'wrong_coordinate'], [a, 'read_coefficient']), _v: { k: 'vertex' } }; }
      const ans = N(k);
      return { p: L(def('f', 'x', body), `${a > 0 ? 'least' : 'greatest'} f(x) = ?`), ans, why: `The ${a > 0 ? 'least' : 'greatest'} value is the y of the vertex: ${num(k)}, reached at x = ${num(h)}.`,
        traps: T(ans, [h, 'answered_x'], [-k, 'sign_flip'], [a * h * h + k, 'read_constant']), _v: { k: 'vertex' } };
    } },
    { tier: 3, gen() {
      if (coin()) { const h = nz(-7, 7), k = nz(-12, 12), ans = N(h * h + k);
        return { p: L(`y = (${lin(1, -h)})² ${pm(k)}`, 'y-intercept = ?'), ans, why: `y-intercept: x = 0, so (${num(-h)})² ${pm(k)}. The ${num(k)} alone is the vertex height.`,
          traps: T(ans, [k, 'read_constant'], [-h * h + k, 'neg_square'], [h + k, 'forgot_square'], [-2 * h + k, 'double_not_square']), _v: { k: 'vertex' } }; }
      const h = nz(-9, 9), r = ri(2, 8), ans = SET(h + r, h - r);
      return { p: L(`y = (${lin(1, -h)})² − ${r * r}`, 'x-intercepts = ?'), ans, why: `Set y = 0: (${lin(1, -h)})² = ${r * r}, so the bracket is ${r} or −${r}. x = ${num(h + r)} and ${num(h - r)}.`,
        traps: T(ans, [-h + r, 'sign_flip'], [-h - r, 'sign_flip'], [h, 'answered_vertex'], [h * h - r * r, 'wrong_intercept']), _v: { k: 'vertex' } };
    } },
  ]);

  R('adv.complete_sq', [
    { tier: 1, gen() {
      const a = nz(-12, 12), askC = coin(0.8), ans = N(askC ? a * a : a);
      return { p: L2(`x² ${a > 0 ? '+' : '−'} ${2 * abs(a)}x + c`, '= (x + a)²', (askC ? 'c' : 'a') + ' = ?'), ans,
        why: `(x + a)² = x² + 2ax + a². So 2a = ${num(2 * a)}: halve it (a = ${num(a)}), then square it (c = ${a * a}).`,
        traps: askC ? T(ans, [a, 'forgot_square'], [abs(a), 'forgot_square'], [4 * a * a, 'forgot_halve'], [2 * abs(a), 'read_coefficient'], [-a * a, 'neg_square']) : T(ans, [2 * a, 'forgot_halve'], [-a, 'sign_flip'], [a * a, 'answered_part']), _v: { k: 'identity2' } };
    } },
    { tier: 2, gen() {
      const h = nz(-9, 9), c = ri(-12, 20), k = c - h * h, ans = N(k);
      return { p: L2(poly(1, -2 * h, c), `= (${lin(1, -h)})² + k`, 'k = ?'), ans,
        why: `(${lin(1, -h)})² on its own is x² ${pm(-2 * h)}x + ${h * h}. You need ${num(c)} at the end, so k = ${num(c)} − ${h * h}.`,
        traps: T(ans, [c + h * h, 'sign_flip'], [c, 'read_constant'], [-h * h, 'dropped_constant'], [c - h, 'forgot_square']), _v: { k: 'identity2' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['odd', 'solve', 'lead']);
      if (kind === 'odd') { const b = pick([1, 3, 5, 7, 9, -1, -3, -5, -7, -9, 11, -11]), ans = N(b * b / 4);
        return { p: L2(`x² ${b > 0 ? '+' : '−'} ${terms([[abs(b), 'x']])} + c`, '= (x + a)²', 'c = ?'), ans, fmt: 'fraction', why: `Half of ${num(b)} is ${rt(b, 2)}; squared, ${rt(b * b, 4)}. Odd numbers give quarters.`,
          traps: T(ans, [b / 2, 'forgot_square'], [abs(b) / 2, 'forgot_square'], [b * b, 'forgot_halve']), _v: { k: 'identity2' } }; }
      if (kind === 'solve') { const h = nz(-9, 9), r = ri(1, 9), n = r * r - h * h, ans = N(r * r);
        return { p: L(`x² ${pm(2 * h)}x = ${num(n)}`, `(${lin(1, h)})² = ?`), ans, why: `Add ${h * h} to both sides to complete the square: the left becomes (${lin(1, h)})², the right ${num(n)} + ${h * h}.`,
          traps: T(ans, [n, 'copied_coefficient'], [n - h * h, 'sign_flip'], [n + abs(h), 'forgot_square'], [n + 2 * abs(h), 'forgot_halve']), _v: { k: 'csq_solve' } }; }
      const a = pick([2, 3, -1, -2]), h = nz(-6, 6), c = ri(-9, 12), ans = N(c - a * h * h);
      return { p: L2(poly(a, -2 * a * h, c), `= ${a === -1 ? '−' : num(a)}(${lin(1, -h)})² + k`, 'k = ?'), ans, why: `${a === -1 ? '−' : num(a)}(${lin(1, -h)})² ends in ${num(a)} × ${h * h} = ${num(a * h * h)}. You need ${num(c)}, so k = ${num(c)} − ${pn(a * h * h)}.`,
        traps: T(ans, [c - h * h, 'ignored_leading_coef'], [c + a * h * h, 'sign_flip'], [c, 'read_constant']), _v: { k: 'identity2' } };
    } },
  ]);

  R('adv.disc_count', [
    { tier: 1, gen() {   // exactly one solution = a perfect square
      const m = nz(-12, 12), r = abs(m);
      if (coin()) { const ans = N(m * m);
        return { p: L(`x² ${pm(2 * m)}x + c = 0`, 'one solution: c = ?'), ans, why: `One solution means a perfect square: (${lin(1, m)})² = x² ${pm(2 * m)}x + ${m * m}.`,
          traps: T(ans, [r, 'forgot_square'], [4 * m * m, 'forgot_halve'], [2 * r, 'read_coefficient'], [-m * m, 'neg_square']), _v: { k: 'disc_k' } }; }
      const ans = N(2 * r);
      return { p: L(`x² + bx + ${r * r} = 0`, `b ${gt} 0`, 'one solution: b = ?'), ans, why: `One solution means a perfect square: (x + ${r})² = x² + ${2 * r}x + ${r * r}.`,
        traps: T(ans, [r, 'forgot_double'], [r * r, 'copied_coefficient'], [r * r / 2, 'double_not_square']), _v: { k: 'disc_k' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['lead', 'bneg', 'k']);
      if (kind === 'lead') { const a = pick([2, 3, 4, 5]), m = nz(-6, 6), ans = N(a * m * m);
        return { p: L(`${poly(a, 2 * a * m, 0)} + c = 0`, 'one solution: c = ?'), ans, why: `It must be ${a}(${lin(1, m)})² = ${poly(a, 2 * a * m, a * m * m)}. The ${a} multiplies the ${m * m} too.`,
          traps: T(ans, [m * m, 'ignored_leading_coef'], [a * a * m * m, 'ignored_leading_coef'], [abs(a * m), 'forgot_square']), _v: { k: 'disc_k' } }; }
      if (kind === 'bneg') { const r = ri(1, 12), ans = N(-2 * r);
        return { p: L(`x² + bx + ${r * r} = 0`, `b ${lt} 0`, 'one solution: b = ?'), ans, why: `A perfect square with a minus inside: (x − ${r})² = x² − ${2 * r}x + ${r * r}.`,
          traps: T(ans, [2 * r, 'sign_flip'], [-r, 'forgot_double'], [-r * r, 'copied_coefficient']), _v: { k: 'disc_k' } }; }
      const p = ri(2, 6), q = till(() => nz(-6, 6), q => gcd(p, q) === 1), ans = N(p * p);
      return { p: L(`kx² ${pm(2 * p * q)}x + ${q * q} = 0`, 'one solution: k = ?'), ans, why: `It must be (${lin(p, q)})²: the middle term ${num(2 * p * q)}x is 2 × ${p}x × ${pn(q)}, so k = ${p}².`,
        traps: T(ans, [p, 'forgot_square'], [abs(p * q), 'forgot_halve'], [2 * p, 'double_not_square']), _v: { k: 'disc_k' } };
    } },
    { tier: 3, gen() {   // either side of the perfect square
      const m = nz(-9, 9), kind = pick(['two', 'none', 'bnone']);
      if (kind === 'bnone') { const r = ri(2, 11), ans = N(2 * r - 1);
        return { p: L(`x² + bx + ${r * r} = 0`, 'no real solutions', 'greatest integer b = ?'), ans, why: `b = ±${2 * r} gives a perfect square. No solutions needs −${2 * r} ${lt} b ${lt} ${2 * r}.`,
          traps: T(ans, [2 * r, 'boundary_included'], [2 * r + 1, 'ineq_wrong_side'], [r - 1, 'forgot_double']), _v: { k: 'disc_k' } }; }
      const two_ = kind === 'two', ans = N(two_ ? m * m - 1 : m * m + 1);
      return { p: L(`x² ${pm(2 * m)}x + c = 0`, two_ ? 'two real solutions' : 'no real solutions', (two_ ? 'greatest' : 'least') + ' integer c = ?'), ans,
        why: `c = ${m * m} makes (${lin(1, m)})²: one solution. ${two_ ? 'Lower c: two' : 'Higher c: none'}.`,
        traps: T(ans, [m * m, 'boundary_included'], [two_ ? m * m + 1 : m * m - 1, 'ineq_wrong_side'], [4 * m * m, 'forgot_halve']), _v: { k: 'disc_k' } };
    } },
  ]);

  R('adv.abs_eq', [
    { tier: 1, gen() {
      const a = nz(-9, 9), k = ri(1, 12), ans = SET(a + k, a - k);
      return { p: L(`|${lin(1, -a)}| = ${k}`, 'x = ?'), ans, why: `x is ${k} away from ${num(a)} on the number line: ${num(a)} + ${k} and ${num(a)} − ${k}.`,
        traps: T(ans, [-a + k, 'sign_flip'], [-a - k, 'sign_flip'], [k, 'dropped_constant'], [-k, 'dropped_constant']), _v: { k: 'roots' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['coef', 'shift', 'scale']);
      if (kind === 'coef') { const m = ri(2, 4), s = till(() => { const b = nz(-9, 9), k = ri(1, 15); return { b, k, x1: (k - b) / m, x2: (-k - b) / m }; }, s => Number.isInteger(s.x1) && Number.isInteger(s.x2)), ans = SET(s.x1, s.x2);
        return { p: L(`|${lin(m, s.b)}| = ${s.k}`, 'x = ?'), ans, why: `Two ordinary equations: ${lin(m, s.b)} = ${s.k} and ${lin(m, s.b)} = −${s.k}.`,
          traps: T(ans, [-s.x1, 'sign_flip'], [-s.x2, 'sign_flip'], [s.k - s.b, 'stopped_early']), _v: { k: 'roots' } }; }
      const a = nz(-9, 9), k = ri(1, 9), ans = SET(a + k, a - k);
      if (kind === 'shift') { const c = nz(-9, 9);
        return { p: L(`|${lin(1, -a)}| ${pm(c)} = ${num(k + c)}`, 'x = ?'), ans, why: `Get the bars alone first: |${lin(1, -a)}| = ${k}. Then ${num(a)} ± ${k}.`,
          traps: T(ans, [a + k + c, 'dropped_constant'], [a - k - c, 'dropped_constant'], [-a + k, 'sign_flip'], [-a - k, 'sign_flip']), _v: { k: 'roots' } }; }
      const m = ri(2, 5);
      return { p: L(`${m}|${lin(1, -a)}| = ${m * k}`, 'x = ?'), ans, why: `÷ ${m} first: |${lin(1, -a)}| = ${k}. Then ${num(a)} ± ${k}.`,
        traps: T(ans, [a + m * k, 'stopped_early'], [a - m * k, 'stopped_early'], [-a + k, 'sign_flip'], [-a - k, 'sign_flip']), _v: { k: 'roots' } };
    } },
    { tier: 3, gen() {
      const a = nz(-12, 12), k = ri(1, 12), kind = pick(['sum', 'larger', 'smaller', 'rev']);
      const bars = kind === 'rev' ? `|${terms([[a, ''], [-1, 'x']])}|` : `|${lin(1, -a)}|`;
      if (kind === 'rev') { const ans = SET(a + k, a - k);
        return { p: L(`${bars} = ${k}`, 'x = ?'), ans, why: `|${num(a)} − x| is the same distance as |x − ${pn(a)}|: x is ${k} away from ${num(a)}.`,
          traps: T(ans, [-a + k, 'sign_flip'], [-a - k, 'sign_flip']), _v: { k: 'roots' } }; }
      const ans = N(kind === 'sum' ? 2 * a : kind === 'larger' ? a + k : a - k);
      return { p: L(`${bars} = ${k}`, (kind === 'sum' ? 'sum of solutions' : kind + ' solution') + ' = ?'), ans,
        why: kind === 'sum' ? `The solutions sit ${k} either side of ${num(a)}, so they add to 2 × ${pn(a)}. The ${k} cancels.` : `Solutions: ${num(a)} + ${k} and ${num(a)} − ${k}. The ${kind} one is ${num(ans.v)}.`,
        traps: kind === 'sum' ? T(ans, [-2 * a, 'sign_flip'], [a + k, 'answered_x'], [a - k, 'answered_x']) : T(ans, [kind === 'larger' ? a - k : a + k, 'answered_other_root'], [kind === 'larger' ? -a + k : -a - k, 'sign_flip'], [k, 'dropped_constant']), _v: { k: 'roots' } };
    } },
  ]);

  const RAT = [[4, 3, 2, 8], [9, 3, 2, 27], [16, 3, 2, 64], [25, 3, 2, 125], [8, 2, 3, 4], [27, 2, 3, 9], [64, 2, 3, 16], [8, 4, 3, 16], [16, 3, 4, 8], [81, 3, 4, 27], [16, 5, 4, 32], [32, 2, 5, 4], [32, 3, 5, 8],
    [4, 5, 2, 32], [100, 3, 2, 1000], [125, 2, 3, 25], [1000, 2, 3, 100], [27, 4, 3, 81], [32, 4, 5, 16], [64, 5, 6, 32], [9, 5, 2, 243], [36, 3, 2, 216], [49, 3, 2, 343], [8, 5, 3, 32]];
  R('adv.exp_rational', [
    { tier: 1, gen() {
      const [n, q, r] = pick([...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20].map(k => [k * k, 2, k]), [8, 3, 2], [27, 3, 3], [64, 3, 4], [125, 3, 5], [1000, 3, 10], [16, 4, 2], [81, 4, 3], [32, 5, 2]]), ans = N(r);
      return { p: L(`${sup(n, '1/' + q)} = ?`), ans, why: `Power 1/${q} = ${q === 2 ? 'square' : q === 3 ? 'cube' : q + 'th'} root: ${Array(q).fill(r).join(' × ')} = ${n}.`,
        traps: T(ans, [n / q, 'power_as_product']), _v: { k: 'arith' } };
    } },
    { tier: 2, gen() {
      const [n, p, q, v] = pick(RAT), r = Math.round(Math.pow(n, 1 / q)), ans = N(v);
      return { p: L(`${sup(n, p + '/' + q)} = ?`), ans, why: `Bottom = root, top = power: the ${q === 2 ? 'square' : q === 3 ? 'cube' : q + 'th'} root of ${n} is ${r}; ${r}^${p} = ${v}.`,
        traps: T(ans, [n * p / q, 'power_as_product'], [r, 'stopped_early'], [Math.pow(n, p) < 1e6 ? Math.pow(n, p) : NaN, 'stopped_early']), _v: { k: 'arith' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['neg', 'root', 'rule']);
      if (kind === 'neg') { const [n, p, q, v] = pick([[4, 1, 2, 2], [9, 1, 2, 3], [16, 1, 2, 4], [25, 1, 2, 5], [8, 1, 3, 2], [27, 1, 3, 3], [8, 2, 3, 4], [4, 3, 2, 8], [27, 2, 3, 9], [100, 1, 2, 10], [16, 3, 4, 8], [64, 1, 3, 4], [49, 1, 2, 7], [36, 1, 2, 6], [9, 3, 2, 27], [32, 1, 5, 2], [81, 1, 2, 9]]), ans = N(1 / v);
        return { p: L(`${sup(n, '−' + p + '/' + q)} = ?`), ans, fmt: 'fraction', why: `The minus means "1 over"; the rest as usual: ${n}^(${p}/${q}) = ${v}, so 1/${v}.`,
          traps: T(ans, [-v, 'sign_flip'], [v, 'sign_flip'], [-n * p / q, 'power_as_product']), _v: { k: 'arith' } }; }
      const b = pick(['x', 'a']);
      if (kind === 'root') { const [p, q] = pick([[1, 2], [3, 2], [5, 2], [1, 3], [2, 3], [4, 3], [5, 3], [7, 2], [7, 3], [9, 2]]), ans = N(p / q);
        return { p: L(`${q === 2 ? '√' : '∛'}${p === 1 ? b : '(' + pw(b, p) + ')'} = ${pw(b, '?')}`), ans, fmt: 'fraction', why: `A root is a fraction power: root number (${q}) on the bottom, inside power (${p}) on top.`,
          traps: T(ans, [q / p, 'ratio_upside_down'], [p * q, 'multiplied_exponents']), _v: { k: 'exp' } }; }
      if (coin(0.6)) {
        const [p1, q1, p2, q2] = pick([[1, 2, 1, 2], [1, 2, 3, 2], [1, 2, 1, 3], [1, 3, 2, 3], [1, 2, 1, 4], [3, 2, 5, 2], [1, 3, 1, 6], [2, 3, 1, 2], [3, 4, 1, 4], [1, 2, 5, 2], [1, 4, 1, 4], [2, 3, 4, 3], [5, 2, 1, 2], [1, 3, 5, 3]]);
        const sn = p1 * q2 + p2 * q1, sd = q1 * q2, ans = N(sn / sd);
        return { p: L(`${sup(b, p1 + '/' + q1)} · ${sup(b, p2 + '/' + q2)} = ${pw(b, '?')}`), ans, fmt: fq(ans), why: `Same rule as whole powers: multiplying adds them. ${p1}/${q1} + ${p2}/${q2} = ${rt(sn, sd)}.`,
          traps: T(ans, [p1 * p2 / sd, 'multiplied_exponents'], [(p1 + p2) / (q1 + q2), 'wrong_denominator']), _v: { k: 'exp' } };
      }
      const [p, q] = pick([[1, 2], [1, 3], [2, 3], [3, 2], [1, 4], [3, 4], [5, 2]]), n = pick([2, 3, 4, 6, 8, 5]), ans = N(p * n / q);
      return { p: L(`(${sup(b, p + '/' + q)})<sup>${n}</sup> = ${pw(b, '?')}`), ans, fmt: fq(ans), why: `Power of a power multiplies, fractions too: ${p}/${q} × ${n} = ${rt(p * n, q)}.`,
        traps: T(ans, [p / q + n, 'added_exponents']), _v: { k: 'exp' } };
    } },
  ]);

  const GROW = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 75], SHRINK = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 75];
  const mulOf = p => round(1 + p / 100, 4);
  R('adv.growth_rate', [
    { tier: 1, gen() {
      const up = coin(), r = up ? pick(GROW) : pick(SHRINK), m = mulOf(up ? r : -r), a = pick([50, 80, 120, 200, 300, 500, 1000, 2500]), [y, t] = pick([['y', 't'], ['P', 't'], ['V', 'n'], ['A', 't']]), ans = N(r);
      return { p: L(`${y} = ${a}(${num(m)})<sup>${t}</sup>`, (up ? 'grows' : 'shrinks') + ' ?% per step'), ans,
        why: up ? `Each step multiplies by ${num(m)} = 1 + ${num(r / 100)}: the extra ${num(r / 100)} is the growth, ${r}%.` : `Each step keeps ${num(m)} of it, so it loses 1 − ${num(m)} = ${num(round(1 - m, 4))}: ${r}%. Not ${num(m * 100)}%.`,
        traps: T(ans, [round(m * 100, 2), 'multiplier_as_percent'], [r / 100, 'pct_as_decimal'], [up && r < 10 ? r * 10 : NaN, 'place_value'], [up ? NaN : 100 + r, 'sign_flip'], [a, 'read_constant']), _v: { k: 'growth' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['build', 'build', 'big', 'tiny']);
      if (kind === 'build') { const up = coin(), r = up ? pick(GROW) : pick(SHRINK), a = pick([40, 60, 150, 300, 800, 1200]), ans = N(mulOf(up ? r : -r));
        return { p: L2(`${up ? '+' : '−'}${r}% each year`, `y = ${a}·b<sup>t</sup>`, 'b = ?'), ans, why: up ? `Keep the 100% and add ${r}%: 1 + ${num(r / 100)} = ${num(ans.v)}.` : `Lose ${r}%, keep ${100 - r}%: 1 − ${num(r / 100)} = ${num(ans.v)}.`,
          traps: T(ans, [r / 100, 'pct_no_one'], [up ? NaN : mulOf(r), 'sign_flip'], [up && r < 10 ? 1 + r / 10 : NaN, 'place_value'], [r, 'multiplier_as_percent']), _v: { k: 'growth' } }; }
      if (kind === 'big') { const m = pick([2, 3, 4, 5, 1.5, 2.5, 1.8, 2.2, 3.5, 2.4, 1.6, 1.75]), a = pick([10, 25, 40, 200]), ans = N(round((m - 1) * 100, 2));
        return { p: L(`y = ${a}(${num(m)})<sup>t</sup>`, 'grows ?% per step'), ans, why: `× ${num(m)} is the old amount plus ${num(round(m - 1, 2))} of it: +${num(ans.v)}%. (× 2 is +100%, not +200%.)`,
          traps: T(ans, [m * 100, 'multiplier_as_percent'], [m, 'pct_as_decimal'], [round((m - 1) * 10, 2), 'place_value']), _v: { k: 'growth' } }; }
      const up = coin(), r = pick([0.5, 1.5, 2.5, 0.2, 0.8, 4.5, 0.4, 7.5, 12.5, 0.1, 3.5, 0.25]), m = mulOf(up ? r : -r), a = pick([500, 2000, 10000, 750]), ans = N(r);
      return { p: L(`y = ${a}(${num(m)})<sup>t</sup>`, (up ? 'grows' : 'shrinks') + ' ?% per step'), ans, why: `${up ? num(m) + ' − 1' : '1 − ' + num(m)} = ${num(round(abs(m - 1), 4))}. As a percent, move the point two places: ${num(r)}%.`,
        traps: T(ans, [r * 10, 'place_value'], [r / 10, 'place_value'], [round(m * 100, 2), 'multiplier_as_percent'], [round(abs(m - 1), 4), 'pct_as_decimal']), _v: { k: 'growth' } };
    } },
    { tier: 3, gen() {
      const [m, e, v] = pick([[1.5, 2, 2.25], [1.1, 2, 1.21], [1.2, 2, 1.44], [0.9, 2, 0.81], [0.5, 3, 0.125], [0.5, 2, 0.25], [2, 3, 8], [1.1, 3, 1.331], [0.8, 2, 0.64], [3, 2, 9], [2, 4, 16], [0.5, 4, 0.0625], [1.3, 2, 1.69], [1.5, 3, 3.375], [0.7, 2, 0.49], [1.4, 2, 1.96]]);
      const a = till(() => pick([100, 200, 400, 800, 1000, 1600, 2000]), a => Number.isInteger(round(a * v, 6))), ans = N(round(a * v, 4)), [y, t] = pick([['y', 't'], ['P', 't'], ['V', 'n']]);
      return { p: L(`${y} = ${a}(${num(m)})<sup>${t}</sup>`, `${t} = ${e}: ${y} = ?`), ans, why: `${e} steps = × ${num(m)} ${e} times: ${num(m)}^${e} = ${num(v)}, then × ${a}. Not ${a} × ${num(m)} × ${e}.`,
        traps: T(ans, [round(a * m * e, 4), 'linear_for_percent'], [round(a * (1 + (m - 1) * e), 4), 'linear_for_percent'], [round(a * m, 4), 'stopped_early']), _v: { k: 'growth' } };
    } },
  ]);


  R('adv.equiv_poly', [
    { tier: 1, gen() {   // one product plus a loose x term
      const [p, q] = two(-7, 7, (p, q) => p + q !== 0), k = nz(-6, 6), askB = coin(0.65), b = p + q + k, c = p * q, ans = N(askB ? b : c);
      return { p: L2(`${fac(-p)}${fac(-q)} ${k > 0 ? '+' : '−'} ${terms([[abs(k), 'x']])}`, '= x² + bx + c', (askB ? 'b' : 'c') + ' = ?'), ans,
        why: askB ? `The product gives ${terms([[p + q, 'x']])}; add the ${terms([[k, 'x']])}: b = ${num(b)}.` : `The ${terms([[k, 'x']])} has no number part: c = ${num(p)} × ${pn(q)} = ${num(c)}.`,
        traps: askB ? T(ans, [p + q, 'dropped_term'], [c + k, 'sum_product_swapped'], [p + q - k, 'sign_flip']) : T(ans, [c + k, 'combined_unlike'], [p + q, 'sum_product_swapped'], [-c, 'sign_flip']), _v: { k: 'ident' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['two', 'minus_sq', 'squares']);
      if (kind === 'two') {   // mx(x + p) + n(x + q)
        const m = ri(2, 5), n = nz(-6, 6), p = nz(-6, 6), q = nz(-6, 6), askB = coin(0.7), ans = N(askB ? m * p + n : n * q);
        return { p: L2(`${m}x(${lin(1, p)}) ${n > 0 ? '+' : '−'} ${abs(n) === 1 ? '' : abs(n)}(${lin(1, q)})`, '= ax² + bx + c', (askB ? 'b' : 'c') + ' = ?'), ans,
          why: askB ? `x terms: ${m}x × ${pn(p)} = ${num(m * p)}x and ${terms([[n, 'x']])}. Together ${num(m * p + n)}.` : `Only ${num(n)} × ${pn(q)} has no x: c = ${num(n * q)}.`,
          traps: askB ? T(ans, [p + n, 'partial_distribute'], [m * p, 'dropped_term'], [m + p + n, 'sum_product_swapped']) : T(ans, [q, 'partial_distribute'], [n + q, 'sum_product_swapped'], [m * p * n * q, 'combined_unlike']), _v: { k: 'ident' } };
      }
      if (kind === 'minus_sq') {   // (ax + p)(x + q) − x²
        const a = ri(2, 4), p = nz(-7, 7), q = nz(-6, 6), askA = coin(0.35), ans = N(askA ? a - 1 : a * q + p);
        return { p: L2(`(${lin(a, p)})${fac(-q)} − x²`, '= ax² + bx + c', (askA ? 'a' : 'b') + ' = ?'), ans,
          why: askA ? `The product starts ${a}x²; take away x²: ${terms([[a - 1, 'x²']])}.` : `Cross terms: ${a}x × ${pn(q)} and ${num(p)} × x, so b = ${num(a * q)} + ${pn(p)}.`,
          traps: askA ? T(ans, [a, 'dropped_term'], [a + 1, 'sign_flip']) : T(ans, [p + q, 'ignored_leading_coef'], [p * q, 'sum_product_swapped'], [a * q - p, 'sign_flip']), _v: { k: 'ident' } };
      }
      const [p, q] = two(-7, 7, (p, q) => abs(p) !== abs(q)), askB = coin(0.6), ans = N(askB ? 2 * (p - q) : p * p - q * q);
      return { p: L2(`(${lin(1, p)})² − (${lin(1, q)})²`, '= bx + c', (askB ? 'b' : 'c') + ' = ?'), ans,
        why: askB ? `The x² terms cancel. Middles: ${num(2 * p)}x − (${num(2 * q)}x) = ${num(2 * (p - q))}x.` : `The x² terms cancel. Numbers: ${p * p} − ${q * q} = ${num(p * p - q * q)}.`,
        traps: askB ? T(ans, [p - q, 'forgot_double'], [2 * (p + q), 'sign_flip'], [0, 'square_no_middle']) : T(ans, [p * p + q * q, 'sign_flip'], [(p - q) * (p - q), 'square_no_middle']), _v: { k: 'ident' } };
    } },
    { tier: 3, gen() {   // the SAT shape: a product minus a product, one coefficient missing
      const a = pick([2, 2, 3]), p = nz(-7, 7), q = nz(-6, 6), r = nz(-6, 6), b = a * q + p - r, ans = N(b);
      return { p: L2(`(${lin(a, p)})${fac(-q)}`, `− x(${lin(1, r)})`, `= ${terms([[a - 1, 'x²']])} + bx ${pm(p * q)}`, 'b = ?'), ans,
        why: `x terms: ${a}x × ${pn(q)}, ${num(p)} × x, and −x × ${pn(r)}: ${num(a * q)} ${pm(p)} ${pm(-r)} = ${num(b)}.`,
        traps: T(ans, [a * q + p + r, 'partial_distribute'], [p + q - r, 'ignored_leading_coef'], [a * q + p, 'dropped_term']), _v: { k: 'ident' } };
    } },
  ]);

  R('adv.rational_expr', [
    { tier: 1, gen() {   // a/x ± b/(cx) = k/(cx)
      const { a, b, c } = till(() => ({ a: ri(1, 7), b: nz(-7, 7), c: ri(2, 5) }), s => s.a * s.c + s.b !== 0 && s.a * s.c + s.b !== s.a + s.b), ans = N(a * c + b);
      return { p: L(`${frac(a, 'x')} ${b > 0 ? '+' : '−'} ${frac(abs(b), c + 'x')} = ${frac('k', c + 'x')}`, 'k = ?'), ans,
        why: `Match the bottoms first: ${a}/x = ${a * c}/(${c}x). Then the tops: ${a * c} ${pm(b)}.`,
        traps: T(ans, [a + b, 'added_tops'], [a + b * c, 'scaled_wrong_term'], [a * c, 'dropped_term']), _v: { k: 'ident' } };
    } },
    { tier: 2, gen() {   // a/(x + p) ± b/x over x(x + p)
      const { a, b, p } = till(() => ({ a: ri(1, 7), b: nz(-7, 7), p: nz(-6, 6) }), s => s.a + s.b !== 0), askK = coin(0.6), den = `x(${lin(1, p)})`;
      const top = askK ? `kx ${pm(b * p)}` : `${terms([[a + b, 'x']])} + c`, ans = N(askK ? a + b : b * p);
      return { p: L2(`${frac(a, lin(1, p))} ${b > 0 ? '+' : '−'} ${frac(abs(b), 'x')}`, `= ${frac(top, den)}`, (askK ? 'k' : 'c') + ' = ?'), ans,
        why: `Over ${den}: the tops become ${terms([[a, 'x']])} and ${b === 1 ? '' : b === -1 ? '−' : num(b)}(${lin(1, p)}). ${askK ? 'x terms: ' + a + ' ' + pm(b) : 'Number part: ' + num(b) + ' × ' + pn(p)}.`,
        traps: askK ? T(ans, [a * b, 'sum_product_swapped'], [a, 'dropped_term'], [a - b, 'sign_flip']) : T(ans, [a * p, 'scaled_wrong_term'], [b, 'stopped_early'], [-b * p, 'sign_flip']), _v: { k: 'ident' } };
    } },
  ]);

  R('adv.lin_quad_sys', [
    { tier: 1, gen() {   // y = x² + c against a line
      const [r1, r2] = two(-6, 7), c0 = ri(-6, 6), s = r1 + r2, k0 = c0 - r1 * r2, ans = SET(r1, r2);
      return { p: L2(`y = ${poly(1, 0, c0)}`, `y = ${lin(s, k0)}`, 'x = ?'), ans,
        why: `Set them equal and gather: ${poly(1, -s, r1 * r2)} = 0, which is ${fac(r1)}${fac(r2)} = 0.`,
        traps: T(ans, [-r1, 'sign_flip'], [-r2, 'sign_flip'], [s * r1 + k0, 'answered_y'], [s * r2 + k0, 'answered_y']), _v: { k: 'linquad' } };
    } },
    { tier: 2, gen() {
      const [r1, r2] = two(-5, 6), m = nz(-4, 4), k = ri(-9, 9), b = m - r1 - r2, c = k + r1 * r2, Lx = x => m * x + k;
      const ask = pick(['sum of x-values', 'larger x', 'smaller x', 'larger y']), hi = Math.max(r1, r2), lo = Math.min(r1, r2);
      const v = ask === 'sum of x-values' ? r1 + r2 : ask === 'larger x' ? hi : ask === 'smaller x' ? lo : Math.max(Lx(r1), Lx(r2)), ans = N(v);
      return { p: L(`y = ${poly(1, b, c)}`, `y = ${lin(m, k)}`, ask + ' = ?'), ans,
        why: `Equal y's: ${poly(1, b - m, c - k)} = 0, so x = ${num(r1)} or ${num(r2)}.${ask === 'larger y' ? ' Then y from the line.' : ''}`,
        traps: T(ans, [ask === 'larger y' ? (Lx(r1) > Lx(r2) ? r1 : r2) : NaN, 'answered_x'], [ask === 'larger x' ? lo : ask === 'smaller x' ? hi : NaN, 'answered_other_root'], [ask === 'sum of x-values' ? -b : NaN, 'dropped_term'], [-v, 'sign_flip']), _v: { k: 'linquad' } };
    } },
    { tier: 2, boss: true, gen() {
      const { r1, r2, m, k, b, c } = till(() => { const [r1, r2] = two(-5, 6), m = nz(-4, 4), k = ri(-9, 9); return { r1, r2, m, k, b: m - r1 - r2, c: k + r1 * r2 }; },
        s => s.b - s.m !== 0 && (`${poly(1, s.b, s.c)} − (${lin(s.m, s.k)})`).length <= 24);
      const sum = coin(0.4), ans = sum ? N(r1 + r2) : SET(r1, r2);
      return { p: L(`y = ${poly(1, b, c)}`, `y = ${lin(m, k)}`, sum ? 'sum of x-values = ?' : 'x = ?'), ans,
        why: `Where they meet the y's are equal: ${poly(1, b, c)} = ${lin(m, k)}, so ${poly(1, b - m, c - k)} = 0.`,
        traps: T(ans, ...(sum ? [[-(r1 + r2), 'sign_flip'], [-b, 'dropped_term'], [r1 * r2, 'sum_product_swapped']] : [[-r1, 'sign_flip'], [-r2, 'sign_flip'], [m * r1 + k, 'answered_y']])),
        steps: [
          { p: L(`${poly(1, b, c)} − (${lin(m, k)})`, '= x² + px + q', 'p = ?'), ans: N(b - m), note: `= ${poly(1, b - m, c - k)}`, _v: { k: 'ident' } },
          { p: L(`${poly(1, b - m, c - k)} = 0`, 'x = ?'), ans: SET(r1, r2), note: `x = ${num(r1)} or ${num(r2)}`, _v: { k: 'roots' } }],
        _v: { k: 'linquad' } };
    } },
  ]);

  const SQ = new Set([1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 289, 324, 361, 400]);
  R('adv.quad_formula', [
    { tier: 1, gen() {   // even middle term: x = h ± √(h² − c)
      const h = nz(-6, 6), D_ = till(() => ri(2, 40), d => !SQ.has(d)), c = h * h - D_, ans = N(D_);
      return { p: L(`${poly(1, -2 * h, c)} = 0`, `x = ${num(h)} ± √?`), ans,
        why: `Complete the square: (${lin(1, -h)})² = ${h * h} ${pm(-c)} = ${D_}. So x = ${num(h)} ± √${D_}.`,
        traps: T(ans, [4 * D_, 'forgot_halve'], [h * h + c, 'sign_flip'], [-c, 'dropped_term']), _v: { k: 'qf' } };
    } },
    { tier: 2, gen() {   // odd middle term: x = (−b ± √(b² − 4c)) ÷ 2
      const { b, c } = till(() => ({ b: pick([-9, -7, -5, -3, -1, 1, 3, 5, 7, 9]), c: nz(-12, 12) }), s => s.b * s.b - 4 * s.c > 0 && !SQ.has(s.b * s.b - 4 * s.c)), D_ = b * b - 4 * c, ans = N(D_);
      return { p: L(`${poly(1, b, c)} = 0`, `x = ${frac(`${num(-b)} ± √?`, 2)}`), ans,
        why: `Under the root goes b² − 4ac = ${b * b} ${pm(-4 * c)} = ${D_}.`,
        traps: T(ans, [b * b + 4 * c, 'sign_flip'], [b * b - c, 'forgot_4ac'], [abs(b) - 4 * c, 'forgot_square']), _v: { k: 'qf' } };
    } },
  ]);

  R('adv.radical_eq', [
    { tier: 1, gen() {   // one step: square both sides
      const kind = pick(['in', 'in', 'coef', 'out']);
      if (kind === 'out') { const a = nz(-6, 9), c = till(() => ri(2, 12), c => c > a), ans = N((c - a) * (c - a));
        return { p: L(`√x ${pm(a)} = ${c}`, 'x = ?'), ans, why: `Get the root alone first: √x = ${c - a}. Then square: ${(c - a) * (c - a)}.`,
          traps: T(ans, [c - a, 'forgot_square'], [c * c - a, 'undo_order'], [(c + a) * (c + a), 'sign_flip']), _v: { k: 'radical' } }; }
      if (kind === 'coef') { const { m, b, c } = till(() => ({ m: ri(2, 5), b: nz(-9, 9), c: ri(2, 9) }), s => (s.c * s.c - s.b) % s.m === 0 && s.c * s.c !== s.b), ans = N((c * c - b) / m);
        return { p: L(`√(${lin(m, b)}) = ${c}`, 'x = ?'), ans, why: `Square both sides: ${lin(m, b)} = ${c * c}. Then solve.`,
          traps: T(ans, [I((c - b) / m), 'forgot_square'], [I((c * c + b) / m), 'sign_flip'], [c * c - b, 'stopped_early']), _v: { k: 'radical' } }; }
      const a = nz(-9, 12), c = till(() => ri(2, 12), c => c * c !== a), ans = N(c * c - a);
      return { p: L(`√(${lin(1, a)}) = ${c}`, 'x = ?'), ans, why: `Square both sides: ${lin(1, a)} = ${c * c}, so x = ${c * c} ${pm(-a)}.`,
        traps: T(ans, [c - a, 'forgot_square'], [c * c + a, 'sign_flip'], [c * c, 'dropped_constant']), _v: { k: 'radical' } };
    } },
    { tier: 2, gen() {   // squaring invents a second answer: only one survives the check
      const { b, s } = till(() => ({ b: ri(-2, 14), s: ri(2, 7) }), q => q.s * q.s - q.b - q.s !== 0), t = b + s, a = s * s - t, other = b + 1 - s, ans = N(t);
      return { p: L(`√(${lin(1, a)}) = ${lin(1, -b)}`, 'x = ?'), ans,
        why: `Squaring gives ${num(t)} and ${num(other)}. Check: ${num(other)} makes the right side negative.`,
        traps: T(ans, [other, 'extraneous_root'], [t + other, 'sum_product_swapped']), _v: { k: 'radical' } };
    } },
  ]);

  R('adv.exp_period', [
    { tier: 1, gen() {   // a · 2^(t/k)
      const a = pick([100, 200, 300, 500, 800, 50, 1000, 250, 400, 600, 25, 150]), k = ri(2, 8), [P, v] = pick([['P', 't'], ['N', 't'], ['A', 't']]), e = sup(2, v + '/' + k), kind = pick(['val', 'val', 'times', 'dbl']);
      if (kind === 'val') { const m = ri(1, 4), ans = N(a * Math.pow(2, m));
        return { p: L(`${P} = ${a} · ${e}`, `t = ${m * k}: ${P} = ?`), ans, why: `${m * k} ÷ ${k} = ${m} doublings: ${a} × 2^${m} = ${a * Math.pow(2, m)}.`,
          traps: T(ans, [a * 2 * m, 'power_as_product'], [a * 2 * m * k, 'power_as_product'], [a * Math.pow(2, m * k) < 1e5 ? a * Math.pow(2, m * k) : NaN, 'ignored_period']), _v: { k: 'period' } }; }
      if (kind === 'times') { const [f, m] = pick([[4, 2], [8, 3], [16, 4]]), ans = N(m * k);
        return { p: L(`${P} = ${a} · ${e}`, `× ${f} after ? years`), ans, why: `It doubles every ${k} years. × ${f} is ${m} doublings: ${m} × ${k}.`,
          traps: T(ans, [f * k, 'power_as_product'], [k, 'stopped_early'], [I(k / m), 'divided_exponents']), _v: { k: 'period' } }; }
      const ans = N(k);
      return { p: L(`${P} = ${a} · ${e}`, 'doubles every ? years'), ans, why: `The power goes up by 1 each time t goes up by ${k}: one doubling per ${k} years.`,
        traps: T(ans, [I(1 / k), 'ratio_upside_down'], [2 * k, 'forgot_halve'], [a, 'read_constant']), _v: { k: 'period' } };
    } },
    { tier: 2, gen() {   // other bases
      const a = pick([100, 200, 400, 500, 800, 1000, 50, 60]), kind = pick(['dbl', 'dbl', 'half', 'triple', 'val']);
      if (kind === 'dbl' || kind === 'val') { const [B, L_] = pick([[4, 2], [8, 3], [16, 4]]), j = ri(1, 5), k = L_ * j;
        if (kind === 'val') { const ans = N(a * 2);
          return { p: L(`P = ${a} · ${sup(B, 't/' + k)}`, `t = ${j}: P = ?`), ans, why: `${j}/${k} = 1/${L_}, and ${B}^(1/${L_}) = 2. So ${a} × 2.`,
            traps: T(ans, [a * B, 'ignored_period'], [I(a * B / L_), 'power_as_product']), _v: { k: 'period' } }; }
        const ans = N(j);
        return { p: L(`P = ${a} · ${sup(B, 't/' + k)}`, 'doubles every ? years'), ans, why: `${B} = 2^${L_}, so this is 2^(${L_}t/${k}) = 2^(t/${j}): doubles every ${j}.`,
          traps: T(ans, [k, 'not_rebased'], [k * L_, 'ratio_upside_down']), _v: { k: 'period' } }; }
      if (kind === 'half') { const [B, L_] = pick([[frac(1, 2), 1], [frac(1, 4), 2], ['0.25', 2], ['0.5', 1]]), j = ri(2, 6), k = L_ * j, ans = N(j);
        return { p: L(`P = ${a} · (${B})<sup>t/${k}</sup>`, 'halves every ? years'), ans, why: L_ === 1 ? `The power goes up by 1 every ${k} years: one halving each time.` : `1/4 is two halvings, and they take ${k} years: one every ${j}.`,
          traps: T(ans, [L_ > 1 ? k : NaN, 'not_rebased'], [2 * k, 'forgot_halve']), _v: { k: 'period' } }; }
      const [B, L_] = pick([[9, 2], [27, 3]]), j = ri(1, 5), k = L_ * j, ans = N(j);
      return { p: L(`P = ${a} · ${sup(B, 't/' + k)}`, 'triples every ? years'), ans, why: `${B} = 3^${L_}, so this is 3^(t/${j}): × 3 every ${j} years.`,
        traps: T(ans, [k, 'not_rebased'], [k * L_, 'ratio_upside_down']), _v: { k: 'period' } };
    } },
  ]);

  R('adv.fn_transform', [
    { tier: 1, gen() {
      if (coin(0.3)) {   // read the shift off y = (x − h)² + k
        const h = nz(-7, 7), k = nz(-9, 9), horiz = coin(), dir = horiz ? (h > 0 ? 'right' : 'left') : (k > 0 ? 'up' : 'down'), ans = N(horiz ? abs(h) : abs(k));
        return { p: L(`y = (${lin(1, -h)})² ${pm(k)}`, `y = x² moved ${dir} ?`), ans,
          why: horiz ? `x ${pm(-h)} inside: the graph moves ${dir} ${abs(h)}. Inside works against the sign.` : `The ${pm(k)} outside: every y goes ${dir} ${abs(k)}.`,
          traps: T(ans, [horiz ? abs(k) : abs(h), 'wrong_coordinate'], [horiz ? -abs(h) : -abs(k), 'shift_direction']), _v: { k: 'shift' } };
      }
      const a = ri(-9, 12), b = ri(-9, 12), p = nz(-8, 8), horiz = coin(0.6);
      if (horiz) { const ans = N(a - p);
        return { p: L(`g(x) = f(${lin(1, p)})`, `${pt(a, b)} is on f`, 'matching x on g = ?'), ans, why: `f(${lin(1, p)}) reaches the old input ${num(a)} when x = ${num(a)} ${pm(-p)}.`,
          traps: T(ans, [a + p, 'shift_direction'], [a, 'unchanged']), _v: { k: 'shift' } }; }
      const ans = N(b + p);
      return { p: L(`g(x) = f(x) ${pm(p)}`, `${pt(a, b)} is on f`, 'matching y on g = ?'), ans, why: `The ${pm(p)} outside the brackets changes every output: ${num(b)} ${pm(p)}.`,
        traps: T(ans, [b - p, 'shift_direction'], [b, 'unchanged'], [a + p, 'wrong_coordinate']), _v: { k: 'shift' } };
    } },
    { tier: 2, gen() {
      const a = ri(-8, 8), b = ri(-9, 9), p = nz(-6, 6), q = nz(-6, 6);
      if (coin(0.5)) { const askX = coin(), ans = N(askX ? a - p : b + q);
        return { p: L(`g(x) = f(${lin(1, p)}) ${pm(q)}`, `${pt(a, b)} is on f`, `matching ${askX ? 'x' : 'y'} on g = ?`), ans,
          why: askX ? `Inside moves x against the sign: ${num(a)} ${pm(-p)}.` : `Outside moves y with the sign: ${num(b)} ${pm(q)}.`,
          traps: T(ans, askX ? [a + p, 'shift_direction'] : [b - q, 'shift_direction'], askX ? [a + q, 'wrong_coordinate'] : [b - p, 'wrong_coordinate']), _v: { k: 'shift' } }; }
      const ans = N(a - p);
      return { p: L2(`g(x) = f(${lin(1, p)}) ${pm(q)}`, `f(${num(a)}) = ${num(b)}`, `g(?) = ${num(b + q)}`), ans,
        why: `g(x) = ${num(b + q)} needs f(${lin(1, p)}) = ${num(b)}, so ${lin(1, p)} = ${num(a)}.`,
        traps: T(ans, [a + p, 'shift_direction'], [a, 'unchanged'], [b, 'input_output_swapped']), _v: { k: 'shift' } };
    } },
  ]);

  /* ================= PROBLEM-SOLVING & DATA ================= */

  const sgnp = p => (p > 0 ? '+' : '−') + num(abs(p)) + '%';             // "+20%" / "−20%"
  const upTo = (p, v) => (p > 0 ? 'Up ' : 'Down ') + num(abs(p)) + '% to ' + num(v);   // "Up 20% to 528"
  const clean2 = v => round(v, 2) === round(v, 6);                        // at most two decimals
  /* how to build p% in your head from 10% and 1% */
  const pctHow = (p, x) => {
    const t = num(x / 10), o = num(x / 100);
    if (p === 10) return `10% is ÷ 10: ${t}.`;
    if (p === 50) return `50% is half: ${num(x / 2)}.`;
    if (p === 25) return `25% is a quarter: ÷ 4.`;
    if (p === 75) return `25% is a quarter (${num(x / 4)}); 75% is three of them.`;
    if (p === 5) return `10% is ${t}; 5% is half of that.`;
    if (p === 15) return `10% is ${t}, 5% is ${num(x / 20)}: add them.`;
    if (p % 10 === 0 && p < 100) return `10% is ${t}; × ${p / 10}.`;
    if (p > 100) return `100% is all of it (${num(x)}); add ${p - 100}% more: ${num(x * (p - 100) / 100)}.`;
    if (p < 10) return `1% is ${o}; × ${num(p)}.`;
    return `10% is ${t} and 1% is ${o}: ${Math.floor(p / 10)} tens and ${p % 10} ones.`;
  };
  R('psd.pct_of', [
    { tier: 1, gen() {
      const p = pick([10, 20, 25, 50, 5, 30, 40, 75, 15, 60]), x = 20 * ri(1, 20), ans = N(p * x / 100);
      return { p: L(`${p}% of ${x} = ?`), ans, why: pctHow(p, x),
        traps: T(ans, [p * x / 10, 'place_value'], [p * x / 1000, 'place_value'], [I(x / p), 'divided_by_percent'], [x - p * x / 100, 'answered_complement']), _v: { k: 'pct' } };
    } },
    { tier: 2, gen() {
      const s = till(() => ({ p: pick([35, 45, 12, 8, 2, 150, 120, 65, 85, 95, 110, 4, 1, 0.5, 2.5, 7, 3, 125]), x: pick([40, 60, 80, 120, 200, 250, 300, 400, 500, 600, 800, 1200, 50, 150]) }), s => Number.isInteger(s.p * s.x / 50));
      const ans = N(round(s.p * s.x / 100, 2));
      return { p: L(`${num(s.p)}% of ${s.x} = ?`), ans, why: s.p === 0.5 || s.p === 2.5 ? `1% is ${num(s.x / 100)}; ${num(s.p)}% is ${s.p === 0.5 ? 'half of that' : 'two and a half of those'}.` : s.p === 125 || s.p === 150 || s.p === 120 || s.p === 110 ? pctHow(s.p, s.x) : pctHow(s.p, s.x),
        traps: T(ans, [round(s.p * s.x / 10, 2), 'place_value'], [round(s.p * s.x / 1000, 3), 'place_value'], [s.p > 100 ? round((s.p - 100) * s.x / 100, 2) : NaN, 'pct_no_one']), _v: { k: 'pct' } };
    } },
    { tier: 3, gen() {   // the swap: p% of x = x% of p
      const x = pick([25, 50, 20, 75, 25, 50]), p = till(() => 2 * ri(3, 49), p => p % 10 !== 0 && Number.isInteger(round(p * x / 10, 6)) && p !== x), ans = N(round(p * x / 100, 2));
      return { p: L(`${p}% of ${x} = ?`), ans, why: `Swap them: ${p}% of ${x} is the same as ${x}% of ${p}, which is ${x === 50 ? 'half' : x === 25 ? 'a quarter' : x === 75 ? 'three quarters' : 'a fifth'} of ${p}.`,
        traps: T(ans, [p * x / 10, 'place_value'], [p * x / 1000, 'place_value']), _v: { k: 'pct' } };
    } },
  ]);

  R('psd.pct_multiplier', [
    { tier: 1, gen() {
      const p = pick([5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 8, 12, 35, 45, 3, 90]), up = coin(), ans = N(mulOf(up ? p : -p));
      return { p: L(`${sgnp(up ? p : -p)} → × ?`), ans, why: up ? `Keep the 100% and add ${p}%: that is ${100 + p}% = ${num(ans.v)}.` : `Lose ${p}%, keep ${100 - p}%: × ${num(ans.v)}.`,
        traps: T(ans, [p / 100, 'pct_no_one'], [mulOf(up ? -p : p), 'sign_flip'], [p < 10 ? round(1 + (up ? 1 : -1) * p / 10, 2) : NaN, 'place_value'], [p, 'multiplier_as_percent']), _v: { k: 'pctmult' } };
    } },
    { tier: 2, gen() {
      if (coin()) {
        const p = pick([8, 2.5, 0.5, 120, 100, 250, 4, 12.5, 1, 7, 150, 200, 6, 17.5, 0.1, 99]), up = p >= 100 || coin(), ans = N(mulOf(up ? p : -p));
        return { p: L(`${sgnp(up ? p : -p)} → × ?`), ans, why: up ? `1 + ${num(p / 100)} = ${num(ans.v)}. Write the percent as a decimal first (${num(p)}% = ${num(p / 100)}), then add it to 1.` : `1 − ${num(p / 100)} = ${num(ans.v)}. Write the percent as a decimal first (${num(p)}% = ${num(p / 100)}).`,
          traps: T(ans, [p / 100, 'pct_no_one'], [p < 10 ? round(1 + (up ? 1 : -1) * p / 10, 3) : NaN, 'place_value'], [mulOf(up ? -p : p), 'sign_flip'], [p >= 100 ? p / 100 : NaN, 'pct_no_one']), _v: { k: 'pctmult' } };
      }
      const p = pick([35, 18, 6, 82, 45, 4, 12, 27, 64, 9, 15, 2.5, 70, 55, 1.5]), up = coin(), m = mulOf(up ? p : -p), ans = N(p);
      return { p: L(`× ${num(m)}`, `% ${up ? 'increase' : 'decrease'} = ?`), ans, why: up ? `${num(m)} is 1 + ${num(p / 100)}: up ${num(p)}%.` : `${num(m)} is 1 − ${num(p / 100)}: down ${num(p)}%. ${num(round(m * 100, 2))}% is what is left.`,
        traps: T(ans, [round(m * 100, 2), 'multiplier_as_percent'], [up ? NaN : round(100 + p, 2), 'sign_flip']), _v: { k: 'pctmult' } };
    } },
    { tier: 3, gen() {
      if (coin()) {
        const m = pick([2, 3, 4, 1.5, 2.5, 0.25, 0.4, 0.05, 10, 0.1, 1.75, 0.6, 5, 0.01, 3.5, 1.01]), ans = N(round(abs(m - 1) * 100, 2));
        return { p: L(`× ${num(m)}`, `% ${m > 1 ? 'increase' : 'decrease'} = ?`), ans, why: m > 1 ? `× ${num(m)} is the original plus ${num(round(m - 1, 2))} more of it. Take the 1 off first: ${num(ans.v)}%.` : `× ${num(m)} keeps ${num(m * 100)}%, so it lost ${num(ans.v)}%.`,
          traps: T(ans, [round(m * 100, 2), 'multiplier_as_percent'], [m, 'pct_as_decimal'], [m > 1 ? NaN : round((1 / m - 1) * 100, 2), 'pct_add_back']), _v: { k: 'pctmult' } };
      }
      /* "10% of x = ▢x": the x says what the percent is of */
      const p = 5 * ri(1, 19), word = pick(['of', 'off', 'more']), ans = N(word === 'of' ? p / 100 : word === 'off' ? mulOf(-p) : mulOf(p));
      return { p: L(`${p}% ${word === 'more' ? 'more than' : word} x = ?x`), ans, why: word === 'of' ? `"${p}% of" is just the part: × ${num(p / 100)}.` : word === 'off' ? `"${p}% off" removes that part: you keep ${100 - p}%, × ${num(ans.v)}.` : `"${p}% more" keeps the whole and adds: × ${num(ans.v)}.`,
        traps: T(ans, [p / 100, 'pct_no_one'], [mulOf(-p), 'pct_of_vs_off'], [mulOf(p), 'pct_of_vs_off']), _v: { k: 'pctmult' } };
    } },
  ]);

  const PCTS = [10, 20, 25, 50, 30, 40, 100, 60, -10, -20, -25, -50, -30, -40, -60];
  R('psd.pct_successive', [
    { tier: 1, gen() {
      const [p, q] = till(() => [pick(PCTS), pick(PCTS)], ([p, q]) => Number.isInteger(round((1 + p / 100) * (1 + q / 100) * 100, 6))), net = round((1 + p / 100) * (1 + q / 100) * 100 - 100, 4), ans = N(net);
      return { p: L(`${sgnp(p)} then ${sgnp(q)}`, 'net change = ?%'), ans,
        why: `Multipliers multiply: ${num(mulOf(p))} × ${num(mulOf(q))} = ${num(round(1 + net / 100, 4))}. Percents never just add.`,
        traps: T(ans, [p + q, 'add_percents'], [-net, 'sign_flip'], [round(100 + net, 4), 'multiplier_as_percent']), _v: { k: 'pctsucc' } };
    } },
    { tier: 2, gen() {
      if (coin(0.3)) {
        const a = pick([1.2, 0.8, 1.5, 0.5, 1.1, 0.9, 1.25, 2, 0.75, 1.4, 0.6]), b = pick([1.2, 0.8, 1.5, 0.5, 1.1, 0.9, 2, 0.4, 3, 0.7]), ans = N(round(a * b, 4));
        return { p: L(`× ${num(a)}, then × ${num(b)}`, 'one multiplier = ?'), ans, why: `Two multipliers in a row are one multiplier: ${num(a)} × ${num(b)} = ${num(ans.v)}.`,
          traps: T(ans, [round(a + b - 1, 4), 'add_percents'], [round(a + b, 4), 'add_percents']), _v: { k: 'pctsucc' } };
      }
      const s = till(() => { const start = pick([50, 80, 100, 120, 200, 250, 400, 500, 1000, 40, 60, 300]), p = pick([10, 20, 25, 50, -10, -20, -25, -50]), q = pick([10, 20, 25, 50, -10, -20, -25, -50]); return { start, p, q, mid: start * (1 + p / 100), end: start * (1 + p / 100) * (1 + q / 100) }; }, s => clean2(s.end) && Number.isInteger(round(s.end * 2, 6)));
      const ans = N(round(s.end, 2));
      return { p: L(`${s.start} → ${sgnp(s.p)} → ${sgnp(s.q)}`, 'final value = ?'), ans, why: `${s.start} → ${num(round(s.mid, 2))} → ${num(ans.v)}. The second percent is of ${num(round(s.mid, 2))}, not ${s.start}.`,
        traps: T(ans, [round(s.start * (1 + (s.p + s.q) / 100), 2), 'add_percents'], [round(s.mid, 2), 'stopped_early'], [round(s.mid + s.start * s.q / 100, 2), 'pct_of_wrong_base']), _v: { k: 'pctsucc' } };
    } },
    { tier: 3, gen() {   // what undoes it?
      const [p, q] = pick([[25, -20], [-20, 25], [100, -50], [-50, 100], [60, -37.5], [-37.5, 60], [300, -75], [-75, 300], [-60, 150], [150, -60], [400, -80], [-80, 400], [900, -90], [-90, 900]]), ans = N(q);
      return { p: L(`${sgnp(p)}, then ?%`, 'ends where it began'), ans, why: `${sgnp(p)} is × ${num(mulOf(p))}; undoing it is × ${num(mulOf(q))}: ${sgnp(q)}. Not the same percent back.`,
        traps: T(ans, [-p, 'pct_add_back'], [-q, 'sign_flip']), _v: { k: 'pctsucc' } };
    } },
  ]);

  R('psd.pct_what', [
    { tier: 1, gen() {
      const s = till(() => { const whole = pick([20, 40, 50, 60, 80, 120, 200, 250, 300, 400, 500, 25, 150]), p = 5 * ri(1, 19); return { whole, p, part: p * whole / 100 }; }, s => Number.isInteger(s.part)), ans = N(s.p);
      return { p: L(coin() ? `${s.part} out of ${s.whole} = ?%` : `${s.part} is ?% of ${s.whole}`), ans, why: `Part ÷ whole: ${s.part}/${s.whole} = ${rt(s.part, s.whole)} = ${s.p}%. The whole is the number after "of".`,
        traps: T(ans, [100 - s.p, 'answered_complement'], [s.p / 100, 'pct_as_decimal'], [round(s.whole / s.part * 100, 2), 'ratio_upside_down'], [s.part, 'stopped_early']), _v: { k: 'pctwhat' } };
    } },
    { tier: 2, gen() {   // percent change: the direction is named, as on the SAT, and the answer is positive
      const s = till(() => { const old = pick([20, 40, 50, 60, 80, 120, 200, 250, 400, 160, 150, 25, 500]), p = pick([5, 10, 20, 25, 30, 40, 50, 60, 75, 100, 150, 12.5, -5, -10, -20, -25, -30, -40, -50, -60, -75, -12.5]); return { old, p, nw: old * (1 + p / 100) }; }, s => Number.isInteger(s.nw));
      const d = abs(s.nw - s.old), ans = N(abs(s.p));
      return { p: L(`${s.old} → ${s.nw}`, `% ${s.p > 0 ? 'increase' : 'decrease'} = ?`), ans, why: `Change ÷ where it STARTED: ${d} ÷ ${s.old} = ${num(abs(s.p))}%. Not ÷ ${s.nw}.`,
        traps: T(ans, [round(d / s.nw * 100, 2), 'pct_of_wrong_base'], [d, 'difference_not_percent'], [round(s.nw / s.old * 100, 2), 'ratio_not_change']), _v: { k: 'pctwhat' } };
    } },
    { tier: 3, gen() {   // above 100%
      const m = pick([1.5, 2, 2.5, 3, 4, 5, 1.2, 1.25, 1.75, 2.2, 1.1, 3.5, 6, 10, 1.6, 7]), base = till(() => pick([20, 40, 60, 80, 120, 200, 50, 8, 12, 30]), b => Number.isInteger(round(b * m, 6))), big = round(base * m, 6);
      if (coin()) { const ans = N(round(m * 100, 2));
        return { p: L(`${big} is ?% of ${base}`), ans, why: `Part ÷ whole still: ${big} ÷ ${base} = ${num(m)}. More than the whole is more than 100%.`,
          traps: T(ans, [round((m - 1) * 100, 2), 'ratio_not_change'], [round(100 / m, 2), 'ratio_upside_down'], [m, 'pct_as_decimal']), _v: { k: 'pctwhat' } }; }
      const ans = N(round((m - 1) * 100, 2));
      return { p: L(`${base} → ${big}`, '% increase = ?'), ans, why: `Change ${big - base} ÷ start ${base} = ${num(round(m - 1, 2))}. × ${num(m)} is ${num(m * 100)}% OF but ${num(ans.v)}% MORE.`,
        traps: T(ans, [round(m * 100, 2), 'ratio_not_change'], [round((big - base) / big * 100, 2), 'pct_of_wrong_base'], [big - base, 'difference_not_percent']), _v: { k: 'pctwhat' } };
    } },
  ]);

  const REV1 = [-20, -25, -50, -10, 25, 50, 20, 10, -40, 100, -75, 60], REV2 = [15, -35, 5, -5, 35, -15, 45, -45, 30, -30, 40, -70, 12.5, -12.5, 150, -90, 60, -60];
  R('psd.pct_reverse', [
    { tier: 1, gen() {
      const s = till(() => { const p = pick(REV1), orig = 20 * ri(1, 30); return { p, orig, after: orig * (1 + p / 100) }; }, s => Number.isInteger(s.after)), ans = N(s.orig);
      return { p: L(upTo(s.p, s.after), 'original = ?'), ans,
        why: `${s.after} is ${num(mulOf(s.p))} × the original, so ÷ ${num(mulOf(s.p))}. Taking ${abs(s.p)}% of ${s.after} uses the wrong base.`,
        traps: T(ans, [round(s.after * (1 - s.p / 100), 2), 'pct_add_back'], [round(s.after * (1 + s.p / 100), 2), 'sign_flip'], [s.after - s.p, 'percent_as_number']), _v: { k: 'pctrev' } };
    } },
    { tier: 2, gen() {
      const s = till(() => { const p = pick(REV2), orig = pick([20, 40, 60, 80, 100, 120, 160, 200, 240, 300, 400, 500, 600, 140, 180, 220, 260, 320, 360, 280]); return { p, orig, after: orig * (1 + p / 100) }; }, s => Number.isInteger(round(s.after, 6))), after = round(s.after, 6), ans = N(s.orig);
      return { p: L(upTo(s.p, after), 'original = ?'), ans,
        why: `Original × ${num(mulOf(s.p))} = ${after}, so original = ${after} ÷ ${num(mulOf(s.p))}. Check: ${num(abs(s.p))}% of ${s.orig} is ${num(round(abs(s.p) * s.orig / 100, 2))}.`,
        traps: T(ans, [round(after * (1 - s.p / 100), 2), 'pct_add_back'], [round(after * (1 + s.p / 100), 2), 'sign_flip']), _v: { k: 'pctrev' } };
    } },
    { tier: 3, gen() {   // the amount, not the original
      const s = till(() => { const p = pick(REV1.concat([-30, 30, 40, -60])), orig = 20 * ri(1, 30); return { p, orig, after: orig * (1 + p / 100) }; }, s => Number.isInteger(s.after) && s.p !== 100), delta = abs(s.orig - s.after), ans = N(delta);
      return { p: L(upTo(s.p, s.after), (s.p < 0 ? 'amount taken off' : 'amount added') + ' = ?'), ans,
        why: `Find the original first: ${s.after} ÷ ${num(mulOf(s.p))} = ${s.orig}. The change is ${abs(s.p)}% of THAT: ${delta}.`,
        traps: T(ans, [round(abs(s.p) * s.after / 100, 2), 'pct_of_wrong_base'], [s.orig, 'answered_original']), _v: { k: 'pctrev' } };
    } },
    { tier: 2, boss: true, gen() {
      const kind = pick(['off', 'off', 'tax', 'two']);
      if (kind === 'two') {
        const s = till(() => { const [p1, p2] = pick([[-15, 20], [-40, 15], [-25, 12], [-35, 20], [-40, 5], [-15, 40], [-30, 10], [-45, 20], [-20, 15], [12, -25], [15, -40]]), orig = pick([100, 200, 300, 400, 500, 50, 600, 80, 1000, 150, 250]); return { p1, p2, orig, mid: orig * (1 + p1 / 100), end: orig * (1 + p1 / 100) * (1 + p2 / 100) }; }, s => Number.isInteger(round(s.mid, 6)) && Number.isInteger(round(s.end, 6)));
        const mid = round(s.mid, 6), end = round(s.end, 6), ans = N(s.orig);
        return { p: L(`${sgnp(s.p1)}, then ${sgnp(s.p2)}`, `ends at ${end}`, 'started at = ?'), ans,
          why: `Undo the last change first: ${end} ÷ ${num(mulOf(s.p2))} = ${mid}. Then ${mid} ÷ ${num(mulOf(s.p1))} = ${s.orig}.`,
          traps: T(ans, [round(end * (1 - s.p2 / 100) * (1 - s.p1 / 100), 2), 'pct_add_back'], [round(end / (1 + (s.p1 + s.p2) / 100), 2), 'add_percents'], [mid, 'stopped_early']),
          steps: [
            { p: L(upTo(s.p2, end), 'before that step = ?'), ans: N(mid), note: `${end} ÷ ${num(mulOf(s.p2))} = ${mid}`, _v: { k: 'pctrev' } },
            { p: L(upTo(s.p1, mid), 'original = ?'), ans, note: '', _v: { k: 'pctrev' } }],
          _v: { k: 'pctrev2' } };
      }
      const off = kind === 'off', p = off ? pick([15, 35, 40, 45, 12.5, 30, 65, 55, 16, 28]) : pick([12, 8, 15, 6, 18, 4, 16, 24]);
      const orig = till(() => pick([40, 60, 80, 120, 160, 200, 240, 300, 400, 500, 600, 800, 50, 150, 250, 350, 450, 25, 75]), o => Number.isInteger(round(o * (1 + (off ? -p : p) / 100), 6))), m = mulOf(off ? -p : p), after = round(orig * m, 6), ans = N(orig);
      return { p: L(off ? `${after} after ${num(p)}% off` : `${after} with ${num(p)}% tax`, off ? 'original price = ?' : 'price before tax = ?'), ans,
        why: off ? `${num(p)}% off leaves ${num(100 - p)}%: original × ${num(m)} = ${after}, so ${after} ÷ ${num(m)}.` : `With tax you pay ${num(100 + p)}%: original × ${num(m)} = ${after}, so ${after} ÷ ${num(m)}.`,
        traps: T(ans, [round(after * (off ? 1 + p / 100 : 1 - p / 100), 2), 'pct_add_back'], [round(after * m, 2), 'sign_flip'], [round(after * p / 100, 2), 'pct_of_wrong_base']),
        steps: [
          { p: L(off ? `${num(p)}% off → × ?` : `${num(p)}% tax added → × ?`), ans: N(m), note: `the price was multiplied by ${num(m)}`, _v: { k: 'pctmult' } },
          { p: L(`? × ${num(m)} = ${after}`), ans, note: `divide: ${after} ÷ ${num(m)}`, _v: { k: 'blank' } }],
        _v: { k: 'pctrev' } };
    } },
  ]);

  R('psd.ratio_scale', [
    { tier: 1, gen() {
      const a = ri(2, 9), b = till(() => ri(2, 9), b => gcd(a, b) === 1), k = ri(2, 12), pos = pick([0, 1, 2, 3]);
      const cells = [a, b, k * a, k * b], ans = N(cells[pos]), shown = cells.map((c, i) => (i === pos ? '?' : String(c)));
      const partner = [2, 3, 0, 1][pos], add = cells[pos ^ 1] + (cells[partner] - cells[partner ^ 1]);
      return { p: L(`${shown[0]} : ${shown[1]} = ${shown[2]} : ${shown[3]}`), ans,
        why: `Both sides × the same number (${k}): ${a} ↔ ${k * a}, ${b} ↔ ${k * b}. Ratios scale, not add.`,
        traps: T(ans, [add, 'additive_ratio'], [k, 'stopped_early']), _v: { k: 'ratio' } };
    } },
    { tier: 2, gen() {   // the multiplier is not whole
      const s = till(() => { const a0 = ri(1, 5), b0 = ri(2, 7), g = ri(2, 4), h = ri(3, 9); return { a0, b0, g, h }; }, s => gcd(s.a0, s.b0) === 1 && s.a0 !== s.b0 && s.h % s.g !== 0 && s.h !== s.g);
      const cells = [s.g * s.a0, s.g * s.b0, s.h * s.a0, s.h * s.b0], pos = pick([2, 3, 3]), ans = N(cells[pos]), shown = cells.map((c, i) => (i === pos ? '?' : String(c)));
      const add = cells[pos ^ 1] + (cells[pos - 2] - cells[(pos - 2) ^ 1]);
      if (coin(0.35)) return { p: L(`${frac(cells[0], cells[1])} = ${frac(pos === 2 ? 'x' : cells[2], pos === 3 ? 'x' : cells[3])}`, 'x = ?'), ans,
        why: `Simplify first: ${cells[0]}/${cells[1]} = ${s.a0}/${s.b0}. Then scale up × ${s.h}.`, traps: T(ans, [add, 'additive_ratio']), _v: { k: 'eq1' } };
      return { p: L(`${shown[0]} : ${shown[1]} = ${shown[2]} : ${shown[3]}`), ans,
        why: `Simplify first: ${cells[0]} : ${cells[1]} is ${s.a0} : ${s.b0}. Then × ${s.h} gives ${s.h * s.a0} : ${s.h * s.b0}.`, traps: T(ans, [add, 'additive_ratio']), _v: { k: 'ratio' } };
    } },
    { tier: 3, gen() {
      if (coin()) {
        const b = ri(2, 7), a = till(() => ri(1, 9), a => gcd(a, b) === 1), k = ri(2, 6), c = nz(-6, 6), x = k * a - c, ans = N(x);
        return { p: L(`${frac(lin(1, c), k * b)} = ${frac(a, b)}`, 'x = ?'), ans, why: `${b} → ${k * b} is × ${k}, so the top must be ${a} × ${k} = ${k * a}. Then ${lin(1, c)} = ${k * a}.`,
          traps: T(ans, [k * a, 'stopped_early'], [k * a + c, 'sign_flip']), _v: { k: 'eqs' } };
      }
      const b = pick([2, 4, 8, 5]), a = till(() => ri(1, 9), a => gcd(a, b) === 1), n = till(() => ri(3, 30), n => n % b !== 0 && Number.isInteger(round(a * n / b * 20, 6)) && clean2(a * n / b)), ans = N(round(a * n / b, 4));
      return { p: L(`${frac('x', n)} = ${frac(a, b)}`, 'x = ?'), ans, why: `× ${n} on both sides: x = ${a} × ${n} ÷ ${b} = ${num(ans.v)}. It does not have to be whole.`,
        traps: T(ans, [round(b * n / a, 4), 'ratio_upside_down'], [a + (n - b), 'additive_ratio']), _v: { k: 'eqs' } };
    } },
  ]);

  R('psd.rate_time', [
    { tier: 1, gen() {
      const s = till(() => { const v = pick([30, 40, 45, 50, 60, 80, 90, 120, 12, 15, 24, 70, 36]), t = pick([0.5, 1.5, 2, 2.5, 3, 4, 5, 1.25, 0.25, 6, 3.5]); return { v, t, d: v * t }; }, s => Number.isInteger(s.d)), kind = pick(['d', 'd', 'v', 't']);
      if (kind === 'd') { const ans = N(s.d);
        return { p: L(`${s.v} km/h for ${num(s.t)} h`, 'distance = ? km'), ans, why: `"${s.v} km per hour" for ${num(s.t)} hours: ${s.v} × ${num(s.t)}.`, traps: T(ans, [round(s.v / s.t, 2), 'ratio_upside_down']), _v: { k: 'rate' } }; }
      if (kind === 'v') { const ans = N(s.v);
        return { p: L(`${s.d} km in ${num(s.t)} h`, 'speed = ? km/h'), ans, why: `km/h reads "km per hour": km ÷ h = ${s.d} ÷ ${num(s.t)}.`, traps: T(ans, [round(s.d * s.t, 2), 'sum_product_swapped']), _v: { k: 'rate' } }; }
      const ans = N(s.t);
      return { p: L(`${s.d} km at ${s.v} km/h`, 'time = ? h'), ans, why: `How many lots of ${s.v} km fit into ${s.d} km? ${s.d} ÷ ${s.v} = ${num(s.t)} hours.`, traps: T(ans, [round(s.v / s.d, 4), 'ratio_upside_down'], [s.d * s.v, 'sum_product_swapped']), _v: { k: 'rate' } };
    } },
    { tier: 2, gen() {   // minutes in, hours in the speed
      const s = till(() => { const v = pick([30, 40, 45, 48, 60, 72, 80, 90, 120, 24, 36, 12, 18, 150]), min = pick([10, 12, 15, 20, 30, 40, 45, 6, 24, 36, 48, 50, 5, 25, 75, 90]); return { v, min, d: v * min / 60 }; }, s => Number.isInteger(s.d)), kind = pick(['d', 'v', 't']);
      if (kind === 'd') { const ans = N(s.d);
        return { p: L(`${s.v} km/h for ${s.min} min`, 'distance = ? km'), ans, why: `Hours and minutes do not mix. ${s.min} min = ${rt(s.min, 60)} h, and ${s.v} × ${rt(s.min, 60)} = ${s.d}.`, traps: T(ans, [s.v * s.min, 'units_not_converted'], [round(s.v / s.min, 3), 'units_not_converted']), _v: { k: 'rate' } }; }
      if (kind === 'v') { const ans = N(s.v);
        return { p: L(`${s.d} km in ${s.min} min`, 'speed = ? km/h'), ans, why: `Per HOUR: ${s.min} min is ${rt(s.min, 60)} h, so ${s.d} ÷ ${rt(s.min, 60)} = ${s.v}.`, traps: T(ans, [round(s.d / s.min, 4), 'units_not_converted'], [s.d * s.min, 'units_not_converted']), _v: { k: 'rate' } }; }
      const ans = N(s.min);
      return { p: L(`${s.d} km at ${s.v} km/h`, 'time = ? min'), ans, why: `${s.d} ÷ ${s.v} = ${rt(s.d, s.v)} h. The question wants minutes: × 60.`, traps: T(ans, [round(s.d / s.v, 4), 'units_not_converted'], [round(s.v / s.d, 4), 'ratio_upside_down']), _v: { k: 'rate' } };
    } },
    { tier: 3, gen() {
      if (coin()) {
        const ms = pick([5, 10, 15, 20, 25, 30, 35, 40, 50, 2.5, 7.5, 12.5]), kmh = round(ms * 3.6, 4), toMs = coin(), ans = N(toMs ? ms : kmh);
        return { p: L(toMs ? `${num(kmh)} km/h = ? m/s` : `${num(ms)} m/s = ? km/h`), ans, why: toMs ? `× 1000 for metres, ÷ 3600 for seconds: overall ÷ 3.6. ${num(kmh)} ÷ 3.6 = ${num(ms)}.` : `× 3600 seconds in an hour, ÷ 1000 metres in a km: overall × 3.6.`,
          traps: T(ans, [toMs ? round(kmh * 3.6, 2) : round(ms / 3.6, 3), 'ratio_upside_down'], [toMs ? round(kmh * 1000 / 60, 2) : ms * 60 / 1000, 'units_not_converted'], [toMs ? kmh * 1000 : ms / 1000, 'units_not_converted']), _v: { k: 'rate' } };
      }
      const [v1, v2] = pick([[30, 60], [40, 60], [20, 30], [60, 120], [45, 90], [30, 45], [10, 15], [20, 60], [40, 120], [60, 90], [30, 90], [12, 24], [24, 48], [50, 75], [15, 30], [36, 72], [80, 120], [60, 40], [90, 45]]), g = gcd(v1, v2), d = v1 * v2 / g * pick([1, 1, 2]), avg = 2 * d / (d / v1 + d / v2), ans = N(avg);
      return { p: L(`${d} km at ${v1} km/h, then`, `${d} km at ${v2} km/h`, 'average speed = ? km/h'), ans,
        why: `Total distance ÷ total time: ${2 * d} ÷ ${num(d / v1 + d / v2)} h. The slow leg lasts longer.`,
        traps: T(ans, [(v1 + v2) / 2, 'mean_of_rates'], [d / v1 + d / v2, 'stopped_early']), _v: { k: 'rate_avg' } };
    } },
  ]);

  R('psd.mean_total', [
    { tier: 1, gen() {
      const n = ri(3, 12), m = till(() => ri(4, 25), m => m !== n), tot = n * m;
      if (coin(0.6)) { const ans = N(tot);
        return { p: L(`${n} numbers, mean ${m}`, 'total = ?'), ans, why: `The mean is the total shared out equally, so total = mean × count: ${m} × ${n}.`, traps: T(ans, [m + n, 'sum_product_swapped'], [round(m / n, 3), 'ratio_upside_down']), _v: { k: 'mean' } }; }
      const ans = N(m);
      return { p: L(`${n} numbers, total ${tot}`, 'mean = ?'), ans, why: `Share the total equally: ${tot} ÷ ${n}.`, traps: T(ans, [tot * n, 'sum_product_swapped'], [tot - n, 'sum_product_swapped']), _v: { k: 'mean' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['list', 'shift', 'add']);
      if (kind === 'list') {
        const n = pick([4, 5]), m = ri(5, 20), xs = till(() => { const v = []; for (let i = 0; i < n - 1; i++) v.push(ri(max0(m - 9), m + 9)); v.push(n * m - v.reduce((a, b) => a + b, 0)); return v; }, v => v[n - 1] >= 0 && v[n - 1] <= 40 && new Set(v).size >= n - 1 && !v.every(x => x === m)), ans = N(m);
        const show = shuffle(xs), sorted = xs.slice().sort((a, b) => a - b);
        return { p: L(show.join(', '), 'mean = ?'), ans, why: `Add them (${xs.reduce((a, b) => a + b, 0)}), then ÷ ${n}. Pair up numbers that make round totals.`,
          traps: T(ans, [n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2, 'mean_not_median'], [n * m, 'stopped_early']), _v: { k: 'mean' } };
      }
      const n = ri(3, 9), m = ri(6, 25);
      if (kind === 'shift') { const k = nz(-5, 9), ans = N(m + k);
        return { p: L(`${n} numbers, mean ${m}`, `each ${k > 0 ? 'goes up' : 'drops'} by ${abs(k)}`, 'new mean = ?'), ans, why: `Every number moves ${num(k)}, so the mean moves exactly ${num(k)}.`,
          traps: T(ans, [m + n * k, 'stopped_early'], [m, 'unchanged']), _v: { k: 'mean' } }; }
      const x = till(() => ri(1, 60), x => x !== m), ans = N(n * m + x);
      return { p: L(`${n} numbers, mean ${m}`, `the number ${x} is added`, 'new total = ?'), ans, why: `Old total = ${n} × ${m} = ${n * m}. The newcomer adds ${x}.`,
        traps: T(ans, [(n + 1) * m, 'unchanged'], [m + x, 'stopped_early'], [n * m, 'stopped_early']), _v: { k: 'mean' } };
    } },
    { tier: 3, gen() {
      if (coin()) {   // take one out
        const s = till(() => { const n = ri(4, 10), m = ri(6, 25), x = ri(1, 60); return { n, m, x, nm: (n * m - x) / (n - 1) }; }, s => s.x !== s.m && s.nm > 0 && Number.isInteger(s.nm * 2)), ans = N(s.nm);
        return { p: L(`${s.n} numbers, mean ${s.m}`, `the number ${s.x} is removed`, 'new mean = ?'), ans, why: `Total ${s.n * s.m}, minus ${s.x}: ${s.n * s.m - s.x}. Now ÷ ${s.n - 1}: one number has gone.`,
          traps: T(ans, [round((s.n * s.m - s.x) / s.n, 3), 'wrong_denominator'], [s.m - s.x, 'stopped_early'], [s.n * s.m - s.x, 'stopped_early']), _v: { k: 'mean' } };
      }
      const s = till(() => { const n1 = pick([10, 20, 30, 5, 15, 40, 4, 6, 8, 12]), n2 = pick([10, 20, 30, 5, 15, 40, 4, 6, 8, 12]), m1 = ri(4, 20), m2 = ri(4, 20); return { n1, n2, m1, m2, all: (n1 * m1 + n2 * m2) / (n1 + n2) }; }, s => s.n1 !== s.n2 && s.m1 !== s.m2 && Number.isInteger(s.all * 2)), ans = N(s.all);
      return { p: L(`${s.n1} numbers, mean ${s.m1}`, `${s.n2} numbers, mean ${s.m2}`, `mean of all ${s.n1 + s.n2} = ?`), ans,
        why: `Totals, not means: ${s.n1 * s.m1} + ${s.n2 * s.m2} = ${s.n1 * s.m1 + s.n2 * s.m2}, then ÷ ${s.n1 + s.n2}.`,
        traps: T(ans, [(s.m1 + s.m2) / 2, 'mean_of_means'], [s.n1 * s.m1 + s.n2 * s.m2, 'stopped_early']), _v: { k: 'mean' } };
    } },
  ]);

  R('psd.mean_missing', [
    { tier: 1, gen() {
      const { m, a, b, x } = till(() => { const m = ri(6, 25), a = ri(m - 5, m + 6), b = ri(max0(m - 9), m + 9); return { m, a, b, x: 3 * m - a - b }; }, s => s.b !== s.a && s.x > 0 && s.x !== s.m && s.b > 0), ans = N(x);
      return { p: L(`${a}, ${b}, x`, `mean is ${m}; x = ?`), ans, why: `The total must be 3 × ${m} = ${3 * m}. You have ${a} + ${b} = ${a + b}, so x brings the rest.`,
        traps: T(ans, [m, 'answered_mean'], [3 * m, 'stopped_early'], [2 * m - a - b, 'wrong_denominator'], [round((a + b) / 2, 2), 'mean_of_means']), _v: { k: 'meanmiss' } };
    } },
    { tier: 2, gen() {
      const n = pick([4, 5]), half = n === 4 && coin(0.5), m = ri(4, 20) + (half ? 0.5 : 0);
      const known = till(() => { const v = []; for (let i = 0; i < n - 1; i++) v.push(ri(-6, 30)); return v; }, v => { const x = n * m - v.reduce((a, b) => a + b, 0); return Number.isInteger(x) && x !== m && abs(x) <= 60 && (half ? true : v.some(k => k < 0) || x < 0 || coin(0.5)); });
      const sum = known.reduce((a, b) => a + b, 0), x = n * m - sum, ans = N(x);
      return { p: L(`${known.map(num).join(', ')}, x`, `mean is ${num(m)}; x = ?`), ans, why: `Total needed: ${n} × ${num(m)} = ${num(n * m)}. The known ones add to ${num(sum)}; x is the difference.`,
        traps: T(ans, [m, 'answered_mean'], [(n - 1) * m - sum, 'wrong_denominator'], [n * m, 'stopped_early'], [n * m + sum, 'sign_flip']), _v: { k: 'meanmiss' } };
    } },
    { tier: 3, gen() {   // a target expression
      const m = ri(5, 20), c = till(() => ri(2, 40), c => c !== m), S = 3 * m - c;
      if (coin()) { const ans = N(S);
        return { p: L(`mean of a, b, ${c} is ${m}`, 'a + b = ?'), ans, why: `Total = 3 × ${m} = ${3 * m}. Take away the ${c}: a + b = ${num(S)}. No need for a or b.`,
          traps: T(ans, [3 * m, 'stopped_early'], [S / 2, 'mean_for_sum'], [2 * m - c, 'wrong_denominator']), _v: { k: 'meanmiss' } }; }
      const ans = N(S / 2);
      return { p: L(`mean of a, b, ${c} is ${m}`, 'mean of a and b = ?'), ans, why: `a + b = 3 × ${m} − ${c} = ${num(S)}. Their mean is half of that.`,
        traps: T(ans, [S, 'stopped_early'], [m, 'unchanged'], [(3 * m - c) / 3, 'wrong_denominator']), _v: { k: 'meanmiss' } };
    } },
    { tier: 2, boss: true, gen() {
      const n = ri(3, 9), m1 = ri(6, 30), d = nz(-4, 5), m2 = m1 + d, x = (n + 1) * m2 - n * m1, ans = N(x);
      return { p: L(`${n} numbers, mean ${m1}`, `${n + 1} numbers, mean ${m2}`, 'number added = ?'), ans,
        why: `Totals: ${n} × ${m1} = ${n * m1} before, ${n + 1} × ${m2} = ${(n + 1) * m2} after. The newcomer brought the difference.`,
        traps: T(ans, [m2, 'answered_mean'], [m1 + d, 'answered_mean'], [m2 + d, 'stopped_early'], [n * d, 'stopped_early'], [(n + 1) * m2, 'stopped_early']),
        steps: [
          { p: L(`${n} numbers, mean ${m1}`, 'total = ?'), ans: N(n * m1), note: `total before: ${n * m1}`, _v: { k: 'mean' } },
          { p: L(`${n + 1} numbers, mean ${m2}`, 'total = ?'), ans: N((n + 1) * m2), note: `total after: ${(n + 1) * m2}`, _v: { k: 'mean' } },
          { p: L(`${(n + 1) * m2} − ${n * m1} = ?`), ans, note: '', _v: { k: 'arith' } }],
        _v: { k: 'meanmiss' } };
    } },
  ]);

  const medianOf = v => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  R('psd.median', [
    { tier: 1, gen() {
      const v = till(() => shuffle(U.distinct(5, () => ri(1, 40))), v => v.length === 5 && v[2] !== medianOf(v)), med = medianOf(v), mean = v.reduce((a, b) => a + b, 0) / 5, ans = N(med);
      return { p: L(v.join(', '), 'median = ?'), ans, why: `Sort first: ${v.slice().sort((a, b) => a - b).join(', ')}. The middle one is ${med}.`,
        traps: T(ans, [v[2], 'median_unsorted'], [I(mean), 'mean_not_median']), _v: { k: 'median' } };
    } },
    { tier: 2, gen() {   // an even count
      const v = till(() => shuffle(U.distinct(6, () => ri(1, 40))), v => v.length === 6), s = v.slice().sort((a, b) => a - b), med = (s[2] + s[3]) / 2, ans = N(med);
      return { p: L(v.join(', '), 'median = ?'), ans, why: `Sorted: ${s.join(', ')}. Six values, so no single middle: halfway between ${s[2]} and ${s[3]}.`,
        traps: T(ans, [s[2], 'median_one_middle'], [s[3], 'median_one_middle'], [(v[2] + v[3]) / 2, 'median_unsorted']), _v: { k: 'median' } };
    } },
    { tier: 3, gen() {   // a frequency table
      const s = till(() => { const vals = U.distinct(4, () => ri(1, 30)).sort((a, b) => a - b), cnt = [ri(1, 5), ri(1, 5), ri(1, 5), ri(1, 5)], all = []; vals.forEach((x, i) => { for (let k = 0; k < cnt[i]; k++) all.push(x); }); return { vals, cnt, all }; },
        s => s.vals.length === 4 && medianOf(s.all) !== medianOf(s.vals) && Number.isInteger(medianOf(s.all) * 2)), med = medianOf(s.all), n = s.all.length, ans = N(med);
      return { p: L(table('value', s.vals, 'count', s.cnt), 'median = ?'), ans,
        why: `${n} values: the median is ${n % 2 ? 'the ' + ord((n + 1) / 2) : 'between the ' + ord(n / 2) + ' and ' + ord(n / 2 + 1)}. Count along the counts.`,
        traps: T(ans, [medianOf(s.vals), 'ignored_frequency'], [medianOf(s.cnt), 'mean_of_frequencies'], [I(s.all.reduce((a, b) => a + b, 0) / n), 'mean_not_median']), _v: { k: 'median' } };
    } },
  ]);

  R('psd.pct_greater', [
    { tier: 1, gen() {
      const s = till(() => ({ p: pick([100, 200, 300, 50, 150, 250, 400, 25, 75, 500]), x: pick([8, 10, 12, 20, 24, 30, 40, 50, 60, 80, 16, 4]) }), s => Number.isInteger(s.p * s.x / 100)), of = s.p * s.x / 100, more = s.x + of, greater = coin(0.7), ans = N(greater ? more : of);
      return { p: L(`${s.p}% ${greater ? 'greater than' : 'of'} ${s.x}`, '= ?'), ans,
        why: greater ? `"Greater than" keeps the ${s.x} and adds ${s.p}% of it (${of}): ${more}. That is × ${num(1 + s.p / 100)}, not × ${num(s.p / 100)}.` : `"Of" is just the part: ${num(s.p / 100)} × ${s.x} = ${of}. ("${s.p}% greater than" would be ${more}.)`,
        traps: T(ans, [greater ? of : more, greater ? 'pct_greater_as_of' : 'pct_of_as_greater']), _v: { k: 'pctgreater' } };
    } },
    { tier: 2, gen() {
      const s = till(() => ({ p: pick([100, 200, 300, 50, 150, 250, 400, 25, 75, 500, 20, 900]), x: pick([8, 10, 12, 20, 24, 30, 40, 50, 60, 80, 16, 4, 5, 15]) }), s => Number.isInteger(s.p * s.x / 100)), big = s.x * (1 + s.p / 100);
      if (coin()) { const ans = N(s.p);
        return { p: L(`?% greater than ${s.x}`, `= ${big}`), ans, why: `The extra is ${big} − ${s.x} = ${big - s.x}, and ${big - s.x} ÷ ${s.x} = ${num(s.p / 100)}: ${s.p}%. (${big} is ${s.p + 100}% OF ${s.x}.)`,
          traps: T(ans, [s.p + 100, 'ratio_not_change'], [round((big - s.x) / big * 100, 2), 'pct_of_wrong_base']), _v: { k: 'pctgreater' } }; }
      const ans = N(s.x);
      return { p: L(`${s.p}% greater than ?`, `= ${big}`), ans, why: `"${s.p}% greater" is × ${num(1 + s.p / 100)}. So ? × ${num(1 + s.p / 100)} = ${big}: divide.`,
        traps: T(ans, [round(big / (s.p / 100), 2), 'pct_greater_as_of'], [round(big * (1 - s.p / 100), 2), 'pct_add_back']), _v: { k: 'pctgreater' } };
    } },
  ]);

  const short5 = v => String(round(v, 4)).length <= 5;                     // an answer he can type in 5 key presses
  R('psd.unit_area', [
    { tier: 1, gen() {   // metric, big unit → small unit
      const kind = pick(['m2', 'm2', 'cm2', 'L']);
      if (kind === 'm2') { const k = pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 0.5, 1.5, 2.5, 0.1, 0.2]), ans = N(round(k * 10000, 4));
        return { p: L('1 m = 100 cm', `${num(k)} m² = ? cm²`), ans, why: `1 m² is 100 cm by 100 cm: 10 000 cm². Areas use the 100 twice.`,
          traps: T(ans, [round(k * 100, 4), 'units_not_squared'], [round(k * 200, 4), 'double_not_square'], [round(k * 1000, 4), 'place_value']), _v: { k: 'units' } }; }
      if (kind === 'cm2') { const k = pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 20, 0.5, 2.5, 40]), ans = N(round(k * 100, 4));
        return { p: L('1 cm = 10 mm', `${num(k)} cm² = ? mm²`), ans, why: `1 cm² is 10 mm by 10 mm: 100 mm². Areas use the 10 twice.`,
          traps: T(ans, [round(k * 10, 4), 'units_not_squared'], [round(k * 20, 4), 'double_not_square']), _v: { k: 'units' } }; }
      const k = pick([1, 2, 3, 5, 0.5, 1.5, 2.5, 0.25, 4, 7, 12, 0.2]), ans = N(round(k * 1000, 4));
      return { p: L('1 L = 1000 cm³', `${num(k)} L = ? cm³`), ans, why: `A litre is a cube 10 cm each way: 10 × 10 × 10 = 1000 cm³.`,
        traps: T(ans, [round(k * 100, 4), 'place_value'], [round(k * 10, 4), 'units_not_squared']), _v: { k: 'units' } };
    } },
    { tier: 2, gen() {   // metric the other way, volumes, speeds
      const kind = pick(['back_m2', 'back_L', 'm3L', 'speed', 'speed', 'pow']);
      if (kind === 'back_m2') { const k = pick([1, 2, 3, 4, 5, 6, 8, 0.5, 2.5, 12, 15, 1.5, 7, 9]), ans = N(k);
        return { p: L('1 m = 100 cm', `${num(round(k * 10000, 4))} cm² = ? m²`), ans, why: `1 m² holds 100 × 100 = 10 000 cm², so divide by 10 000.`,
          traps: T(ans, [k * 100, 'units_not_squared']), _v: { k: 'units' } }; }
      if (kind === 'back_L') { const k = pick([0.5, 1.5, 2.5, 3, 4.5, 6, 7.5, 12, 0.25, 20, 0.75, 9]), ans = N(k);
        return { p: L('1 L = 1000 cm³', `${num(round(k * 1000, 4))} cm³ = ? L`), ans, why: `Each litre is 1000 cm³: divide by 1000.`,
          traps: T(ans, [k * 10, 'place_value'], [k * 100, 'place_value']), _v: { k: 'units' } }; }
      if (kind === 'm3L') { const k = pick([1, 2, 3, 0.5, 1.5, 5, 0.2, 0.75, 12, 4, 0.1, 2.5]), ans = N(round(k * 1000, 4));
        return { p: L('1 m³ = 1000 L', `${num(k)} m³ = ? L`), ans, why: `A cubic metre is 10 × 10 × 10 litre-cubes: 1000 L.`,
          traps: T(ans, [round(k * 100, 4), 'place_value'], [round(k * 10, 4), 'units_not_squared']), _v: { k: 'units' } }; }
      if (kind === 'speed') { const ms = pick([5, 10, 15, 20, 25, 30, 2.5, 35, 40, 50, 7.5, 12.5]), kmh = round(ms * 3.6, 4), toMs = coin(), ans = N(toMs ? ms : kmh);
        return { p: L('3.6 km/h = 1 m/s', toMs ? `${num(kmh)} km/h = ? m/s` : `${num(ms)} m/s = ? km/h`), ans, why: toMs ? `km/h to m/s: ÷ 3.6 (1000 m in 3600 s). ${num(kmh)} ÷ 3.6 = ${num(ms)}.` : `m/s to km/h: × 3.6 (3600 s in an hour, 1000 m in a km).`,
          traps: T(ans, [toMs ? round(kmh * 3.6, 2) : round(ms / 3.6, 3), 'ratio_upside_down'], [toMs ? round(kmh / 60, 3) : ms * 60, 'units_not_converted']), _v: { k: 'units_speed' } }; }
      const [big, small, f, dim, e] = pick([['m', 'cm', 100, '³', 6], ['m', 'mm', 1000, '²', 6], ['km', 'm', 1000, '²', 6], ['m', 'mm', 1000, '³', 9], ['km', 'm', 1000, '³', 9], ['cm', 'mm', 10, '³', 3], ['m', 'cm', 100, '²', 4], ['cm', 'mm', 10, '²', 2]]), ans = N(e);
      return { p: L(`1 ${big} = ${f} ${small}`, `1 ${big}${dim} = ${sup(10, '?')} ${small}${dim}`), ans, why: `${f} is 10^${String(f).length - 1}, used ${dim === '²' ? 'twice for an area' : 'three times for a volume'}: 10^${e}.`,
        traps: T(ans, [String(f).length - 1, 'units_not_squared'], [dim === '³' ? 2 * (String(f).length - 1) : 3 * (String(f).length - 1), 'scale_wrong_power']), _v: { k: 'units_pow' } };
    } },
    { tier: 3, gen() {   // feet, inches and yards (the fact is always given), and shapes with mixed units
      const kind = pick(['imp', 'imp', 'square', 'rect', 'tank']);
      if (kind === 'imp') {
        const [big, small, f] = pick([['yd', 'ft', 3], ['ft', 'in', 12]]), dim = pick(['²', '²', '³']), per = Math.pow(f, dim === '²' ? 2 : 3), back = coin(0.3);
        const k = till(() => pick([1, 2, 3, 4, 5, 6, 10, 0.5]), k => short5(k * per)), ans = N(back ? k : round(k * per, 4));
        return { p: L(`1 ${big} = ${f} ${small}`, back ? `${num(round(k * per, 4))} ${small}${dim} = ? ${big}${dim}` : `${num(k)} ${big}${dim} = ? ${small}${dim}`), ans,
          why: `1 ${big}${dim} is ${Array(dim === '²' ? 2 : 3).fill(f).join(' × ')} = ${per} ${small}${dim}: the ${f} is used ${dim === '²' ? 'twice' : 'three times'}.`,
          traps: T(ans, [back ? round(k * per / f, 4) : round(k * f, 4), 'units_not_squared'], [back ? NaN : round(k * f * (dim === '²' ? 2 : 3), 4), 'double_not_square']), _v: { k: 'units' } };
      }
      if (kind === 'square') { const sd = pick([0.5, 1, 1.5, 2, 2.5, 3, 0.2, 0.3, 1.2, 0.4, 0.6, 1.1]), ans = N(round(sd * sd * 10000, 2));
        return { p: L(`square, side ${num(sd)} m`, '1 m = 100 cm', 'area = ? cm²'), ans, why: `Convert the side first: ${num(sd * 100)} cm. Then square it.`,
          traps: T(ans, [round(sd * sd * 100, 2), 'units_not_squared'], [round(sd * sd, 2), 'units_not_converted']), _v: { k: 'units_shape' } }; }
      if (kind === 'rect') { const a = ri(2, 9), b = pick([20, 25, 40, 50, 60, 75, 80, 150, 250, 120]), ans = N(round(a * b / 100, 2));
        return { p: L(`rectangle ${a} m by ${b} cm`, '1 m = 100 cm', 'area = ? m²'), ans, why: `Same unit before multiplying: ${b} cm = ${num(b / 100)} m. Then ${a} × ${num(b / 100)}.`,
          traps: T(ans, [a * b, 'units_not_converted'], [a * b / 10, 'place_value']), _v: { k: 'units_shape' } }; }
      const [a, b, c] = [pick([20, 30, 40, 50, 60, 80, 100]), pick([20, 30, 40, 50, 25]), pick([10, 20, 30, 40, 50, 15])], ans = N(a * b * c / 1000);
      return { p: L(`tank ${a} × ${b} × ${c} cm`, '1 L = 1000 cm³', 'holds ? L'), ans, why: `Volume in cm³ first: ${a * b * c}. Then ÷ 1000 for litres.`,
        traps: T(ans, [a * b * c, 'units_not_converted'], [a * b * c / 100, 'place_value']), _v: { k: 'units_shape' } };
    } },
  ]);


  /* two-way tables in one line per row: rows, columns, the "given a column" phrase for each column, the "given a row" phrase */
  const PTAB = [
    { rows: ['Y10', 'Y11'], cols: ['walk', 'bus'], colG: ['walkers', 'by bus'], rowG: r => 'in ' + r },
    { rows: ['A', 'B'], cols: ['pass', 'fail'], colG: ['passed', 'failed'], rowG: r => 'class ' + r },
    { rows: ['Y9', 'Y10'], cols: ['tea', 'milk'], colG: ['chose tea', 'chose milk'], rowG: r => 'in ' + r },
  ];
  const PR = (n, d) => ({ t: 'num', v: n / d, show: F.ratio(n, d) });   // a probability, shown as a fraction
  const ptRows = (tb, c) => tb.rows.map((r, i) => `${r}: ${tb.cols[0]} ${c[i][0]}, ${tb.cols[1]} ${c[i][1]}`);
  R('psd.prob_table', [
    { tier: 1, gen() {   // "given" picks a column or a row: that total is the denominator
      const tb = pick(PTAB), c = [[ri(2, 20), ri(2, 20)], [ri(2, 20), ri(2, 20)]], i = ri(0, 1), j = ri(0, 1), byCol = coin(0.6), tot = c[0][0] + c[0][1] + c[1][0] + c[1][1];
      const den = byCol ? c[0][j] + c[1][j] : c[i][0] + c[i][1], other = byCol ? c[i][0] + c[i][1] : c[0][j] + c[1][j], ans = PR(c[i][j], den);
      return { p: L(...ptRows(tb, c), byCol ? `${tb.colG[j]}: P(${tb.rows[i]}) = ?` : `${tb.rowG(tb.rows[i])}: P(${tb.cols[j]}) = ?`), ans, fmt: fq(ans),
        why: `Pick only from the ${byCol ? tb.cols[j] + ' column' : tb.rows[i] + ' row'}: ${den} in all, ${c[i][j]} fit. So ${c[i][j]}/${den}.`,
        traps: T(ans, [c[i][j] / tot, 'wrong_denominator'], [c[i][j] / other, 'given_swapped'], [c[i][j] / (tot - c[i][j]), 'wrong_denominator']), _v: { k: 'ptable' } };
    } },
    { tier: 2, gen() {   // bigger counts; "and", a plain total, or "given" again
      const tb = pick(PTAB), c = [[ri(8, 60), ri(8, 60)], [ri(8, 60), ri(8, 60)]], i = ri(0, 1), j = ri(0, 1), tot = c[0][0] + c[0][1] + c[1][0] + c[1][1], kind = pick(['and', 'col', 'given', 'given']);
      if (kind === 'and') { const ans = PR(c[i][j], tot);
        return { p: L(...ptRows(tb, c), `P(${tb.rows[i]} and ${tb.cols[j]}) = ?`), ans, fmt: fq(ans), why: `Picked from everyone: ${tot} in all, ${c[i][j]} are both. So ${c[i][j]}/${tot}.`,
          traps: T(ans, [c[i][j] / (c[0][j] + c[1][j]), 'given_swapped'], [c[i][j] / (c[i][0] + c[i][1]), 'given_swapped']), _v: { k: 'ptable' } }; }
      if (kind === 'col') { const n = c[0][j] + c[1][j], ans = PR(n, tot);
        return { p: L(...ptRows(tb, c), `P(${tb.cols[j]}) = ?`), ans, fmt: fq(ans), why: `Add the ${tb.cols[j]} column: ${n} out of all ${tot}.`,
          traps: T(ans, [c[0][j] / tot, 'read_first_row'], [n / (tot - n), 'wrong_denominator']), _v: { k: 'ptable' } }; }
      const byCol = coin(), den = byCol ? c[0][j] + c[1][j] : c[i][0] + c[i][1], other = byCol ? c[i][0] + c[i][1] : c[0][j] + c[1][j], ans = PR(c[i][j], den);
      return { p: L(...ptRows(tb, c), byCol ? `${tb.colG[j]}: P(${tb.rows[i]}) = ?` : `${tb.rowG(tb.rows[i])}: P(${tb.cols[j]}) = ?`), ans, fmt: fq(ans),
        why: `The group you pick from is the bottom: ${den}. So ${c[i][j]}/${den}.`,
        traps: T(ans, [c[i][j] / tot, 'wrong_denominator'], [c[i][j] / other, 'given_swapped']), _v: { k: 'ptable' } };
    } },
  ]);

  /* ================= GEOMETRY & TRIG ================= */

  /* tier 1: only the families he can do in his head (3–4–5 and its multiples, 5–12–13, 8–15–17, 7–24–25) */
  const TRI_HEAD = [[3, 4, 5], [6, 8, 10], [9, 12, 15], [12, 16, 20], [15, 20, 25], [18, 24, 30], [21, 28, 35], [24, 32, 40], [30, 40, 50], [5, 12, 13], [10, 24, 26], [8, 15, 17], [7, 24, 25]];
  /* tier 2 and up: eight primitive triples and more multiples */
  const TRI_EASY = TRI_HEAD.concat([[20, 21, 29], [16, 30, 34], [9, 40, 41], [12, 35, 37]]);
  const TRI_ALL = TRI_EASY.concat([[11, 60, 61], [15, 36, 39], [14, 48, 50], [24, 45, 51], [27, 36, 45]]);
  const famOf = ([a, b, c]) => { const g = gcd(gcd(a, b), c); return g > 1 ? ` (${a / g}–${b / g}–${c / g} × ${g}.)` : ''; };
  /* a right triangle to draw: p horizontal (always the longer leg, so the cropped sketch is wide, not tall), q vertical;
     theta 'B' sits on the horizontal leg, so its opposite side is the vertical one */
  const triSetup = pool => {
    const t = pick(pool), p = t[1], q = t[0], c = t[2], th = pick(['B', 'T']), flip = coin();
    /* keep very thin triangles drawable: the sketch is not to scale, the labels are the truth */
    const dq = p / q > 2.2 ? p / 2.2 : q;
    return { t, p, q, c, th, flip, dp: p, dq, o: th === 'B' ? q : p, ad: th === 'B' ? p : q };
  };
  const figOf = (s, labels, theta) => tri({ p: s.dp, q: s.dq, labels, theta: theta || null, flip: s.flip, fit: true });

  R('geo.pyth_hyp', [
    { tier: 1, gen() {
      const s = triSetup(TRI_HEAD), ans = N(s.c), labels = { h: String(s.p), v: String(s.q), c: '?' };
      return { p: L('missing side = ?'), fig: figOf(s, labels), ans,
        why: `Facing the right angle = hypotenuse: √(${s.p}² + ${s.q}²) = √${s.p * s.p + s.q * s.q} = ${s.c}.${famOf(s.t)}`,
        traps: T(ans, [s.p + s.q, 'added_legs'], [s.p * s.p + s.q * s.q, 'forgot_root'], [I(Math.sqrt(abs(s.p * s.p - s.q * s.q))), 'subtracted_sides']), _v: { k: 'tri', tri: labels } };
    } },
    { tier: 2, gen() {
      const kind = pick(['legs', 'dist', 'rect']), t = pick(kind === 'dist' ? TRI_ALL.filter(t => t[1] <= 24) : TRI_ALL), sw = coin(), a = sw ? t[1] : t[0], b = sw ? t[0] : t[1], c = t[2], ans = N(c);
      const traps = T(ans, [a + b, 'added_legs'], [a * a + b * b, 'forgot_root']);
      if (kind === 'legs') return { p: L(`legs ${a} and ${b}`, 'hypotenuse = ?'), ans, why: `√(${a}² + ${b}²) = √${a * a + b * b} = ${c}.${famOf(t)}`, traps, _v: { k: 'pyth' } };
      if (kind === 'rect') return { p: L(`rectangle ${a} by ${b}`, 'diagonal = ?'), ans, why: `The diagonal is the hypotenuse of a right triangle with legs ${a} and ${b}: √${a * a + b * b}.`, traps, _v: { k: 'pyth' } };
      const x1 = ri(-5, 6), y1 = ri(-5, 6), x2 = x1 + a * pick([1, -1]), y2 = y1 + b * pick([1, -1]);
      return { p: L(pt(x1, y1) + ' to ' + pt(x2, y2), 'distance = ?'), ans, why: `Across ${a}, up or down ${b}: the legs of a right triangle. √(${a}² + ${b}²) = ${c}.`, traps, _v: { k: 'pyth' } };
    } },
    { tier: 3, gen() {
      if (coin(0.6)) {   // scaled triples
        const t = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [6, 8, 10], [9, 12, 15], [20, 21, 29]]), k = pick([0.5, 0.1, 1.5, 10, 0.2, 100]), sw = coin(), a = round((sw ? t[1] : t[0]) * k, 4), b = round((sw ? t[0] : t[1]) * k, 4), c = round(t[2] * k, 4), ans = N(c);
        return { p: L(`legs ${num(a)} and ${num(b)}`, 'hypotenuse = ?'), ans, why: `Spot the family: ${t[0]}–${t[1]}–${t[2]} scaled × ${num(k)}. So ${t[2]} × ${num(k)}.`,
          traps: T(ans, [round(a + b, 4), 'added_legs'], [round(a * a + b * b, 4), 'forgot_root']), _v: { k: 'pyth' } };
      }
      const a = ri(1, 7), b = till(() => ri(2, 9), b => !Number.isInteger(Math.sqrt(a * a + b * b))), ans = N(a * a + b * b);
      return { p: L(`legs ${a} and ${b}`, 'hypotenuse = √?'), ans, why: `${a}² + ${b}² = ${a * a + b * b}. Not a perfect square, so the exact answer stays √${a * a + b * b}.`,
        traps: T(ans, [a + b, 'added_legs'], [(a + b) * (a + b), 'square_no_middle'], [2 * a + 2 * b, 'double_not_square']), _v: { k: 'pyth' } };
    } },
  ]);

  R('geo.pyth_leg', [
    { tier: 1, gen() {
      const s = triSetup(TRI_HEAD), hideH = coin(), miss = hideH ? s.p : s.q, known = hideH ? s.q : s.p, ans = N(miss), labels = { h: hideH ? '?' : String(s.p), v: hideH ? String(s.q) : '?', c: String(s.c) };
      return { p: L('missing side = ?'), fig: figOf(s, labels), ans,
        why: `${s.c} is the hypotenuse, so subtract: √(${s.c}² − ${known}²) = √${miss * miss} = ${miss}.${famOf(s.t)}`,
        traps: T(ans, [s.c - known, 'subtracted_sides'], [s.c * s.c - known * known, 'forgot_root'], [s.c + known, 'added_legs'], [I(Math.sqrt(s.c * s.c + known * known)), 'added_legs']), _v: { k: 'tri', tri: labels } };
    } },
    { tier: 2, gen() {
      const t = pick(TRI_ALL), sw = coin(), known = sw ? t[1] : t[0], miss = sw ? t[0] : t[1], c = t[2], kind = pick(['tri', 'rect', 'ladder']), ans = N(miss);
      const traps = T(ans, [c - known, 'subtracted_sides'], [c * c - known * known, 'forgot_root'], [I(Math.sqrt(c * c + known * known)), 'added_legs']);
      const why = `${c} is the longest side, so subtract: ${c}² − ${known}² = ${miss * miss}, and √${miss * miss} = ${miss}.`;
      if (kind === 'tri') return { p: L(`hypotenuse ${c}, leg ${known}`, 'other leg = ?'), ans, why, traps, _v: { k: 'pyth' } };
      if (kind === 'rect') return { p: L(`diagonal ${c}, width ${known}`, 'height = ?'), ans, why, traps, _v: { k: 'pyth' } };
      return { p: L(`${c} m ladder`, `foot ${known} m out`, 'height up the wall = ?'), ans, why, traps, _v: { k: 'pyth' } };
    } },
    { tier: 3, gen() {   // the right triangle is hidden inside another shape
      const t = pick(TRI_ALL.filter(t => t[2] <= 41)), sw = coin(), half = sw ? t[1] : t[0], h = sw ? t[0] : t[1], c = t[2], ans = N(h);
      if (coin()) return { p: L('isosceles △', `sides ${c}, ${c}, base ${2 * half}`, 'height = ?'), ans,
        why: `The height halves the base: hypotenuse ${c}, leg ${half}. √(${c}² − ${half}²) = ${h}.`,
        traps: T(ans, [I(Math.sqrt(abs(c * c - 4 * half * half))), 'forgot_halve'], [c - half, 'subtracted_sides'], [c * c - half * half, 'forgot_root']), _v: { k: 'pyth_iso' } };
      return { p: L(`circle, radius ${c}`, `chord of length ${2 * half}`, 'centre to chord = ?'), ans,
        why: `Radius ${c}, half the chord ${half}, and the distance make a right triangle: √(${c}² − ${half}²).`,
        traps: T(ans, [I(Math.sqrt(abs(c * c - 4 * half * half))), 'forgot_halve'], [c - half, 'subtracted_sides']), _v: { k: 'pyth_iso' } };
    } },
  ]);

  const TRIG = { sin: ['o', 'c', 'SOH: opposite ÷ hypotenuse'], cos: ['ad', 'c', 'CAH: adjacent ÷ hypotenuse'], tan: ['o', 'ad', 'TOA: opposite ÷ adjacent'] };
  const sideWords = s => ({ o: `the side θ does not touch is ${s.o}`, ad: `the leg touching θ is ${s.ad}`, c: `the hypotenuse is ${s.c}` });
  R('geo.trig_ratio', [
    { tier: 1, gen() {   // all three sides shown: he has to choose
      const s = triSetup(TRI_EASY), f = pick(['sin', 'cos', 'tan']), [n, d, how] = TRIG[f], ans = N(s[n] / s[d]), labels = { h: String(s.p), v: String(s.q), c: String(s.c) };
      return { p: L(f + ' θ = ?'), fig: figOf(s, labels, s.th), fmt: 'fraction', ans,
        why: `${how}: from θ, that is ${s[n]}/${s[d]}.`,
        traps: T(ans, ...['sin', 'cos', 'tan'].filter(g => g !== f).map(g => [s[TRIG[g][0]] / s[TRIG[g][1]], 'wrong_ratio']), [s[d] / s[n], 'ratio_upside_down']), _v: { k: 'trig', tri: labels, th: s.th } };
    } },
    { tier: 2, gen() {   // one needed side is missing: Pythagoras first
      const s = triSetup(TRI_EASY), f = pick(['sin', 'cos', 'tan']), [n, d, how] = TRIG[f], ans = N(s[n] / s[d]);
      const hide = f === 'tan' ? (coin() ? 'o' : 'ad') : 'c', key = { o: s.th === 'B' ? 'v' : 'h', ad: s.th === 'B' ? 'h' : 'v', c: 'c' }[hide];
      const labels = { h: String(s.p), v: String(s.q), c: String(s.c) }; labels[key] = '';
      const missing = hide === 'c' ? `√(${s.p}² + ${s.q}²) = ${s.c}` : `√(${s.c}² − ${hide === 'o' ? s.ad : s.o}²) = ${s[hide]}`;
      return { p: L(f + ' θ = ?'), fig: figOf(s, labels, s.th), fmt: 'fraction', ans,
        why: `Unlabelled side first: ${missing}. Then ${how.split(': ')[1]}: ${s[n]}/${s[d]}.`,
        traps: T(ans, f === 'tan' ? [(hide === 'o' ? s.ad : s.o) / s.c, 'wrong_ratio'] : [s.o / s.ad, 'wrong_ratio'], f === 'tan' ? [s.c / (hide === 'o' ? s.ad : s.o), 'ratio_upside_down'] : [s.ad / s.o, 'wrong_ratio'], [s[d] / s[n], 'ratio_upside_down']), _v: { k: 'trig', tri: labels, th: s.th } };
    } },
    { tier: 3, gen() {   // no picture: one ratio gives the others
      const t = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41]]), sw = coin(), o = sw ? t[1] : t[0], ad = sw ? t[0] : t[1], c = t[2], v = { sin: [o, c], cos: [ad, c], tan: [o, ad] };
      if (coin(0.65)) {
        const f = pick(['sin', 'cos', 'tan']), g = pick(['sin', 'cos', 'tan'].filter(x => x !== f)), ans = N(v[g][0] / v[g][1]);
        return { p: L(`${f} θ = ${frac(v[f][0], v[f][1])}`, `θ acute: ${g} θ = ?`), fmt: 'fraction', ans,
          why: `${f} = ${v[f][0]}/${v[f][1]} gives two sides; Pythagoras the third (${o}, ${ad}, ${c}). Read ${g}.`,
          traps: T(ans, [v[f][0] / v[f][1], 'copied_coefficient'], [v[g][1] / v[g][0], 'ratio_upside_down'], [1 - v[f][0] / v[f][1], 'one_minus_ratio']), _v: { k: 'trig_conv' } };
      }
      const f = pick(['sin', 'cos']), k = pick([2, 3, 4, 5, 10]), part = f === 'sin' ? 'opposite' : 'adjacent', ans = N(v[f][0] * k);
      return { p: L(`${f} θ = ${frac(v[f][0], v[f][1])}`, `hypotenuse ${c * k}`, part + ' side = ?'), ans,
        why: `${f} θ is ${part} ÷ hypotenuse. So ${part} = ${rt(v[f][0], v[f][1])} × ${c * k} = ${v[f][0] * k}.`,
        traps: T(ans, [v[f === 'sin' ? 'cos' : 'sin'][0] * k, 'wrong_ratio'], [v[f][0], 'stopped_early']), _v: { k: 'trig_conv' } };
    } },
  ]);

  R('geo.angle_sum', [
    { tier: 1, gen() {
      const a = ri(20, 100), b = till(() => ri(20, 120), b => a + b <= 165 && b !== a), x = 180 - a - b, ans = N(x);
      return { p: L(`△ ${a}°, ${b}°, x°`, 'x = ?'), ans, why: `The three angles make 180°: ${a} + ${b} = ${a + b}, and 180 − ${a + b} = ${x}.`,
        traps: T(ans, [360 - a - b, 'angle_sum_360'], [a + b, 'stopped_early'], [90 - a > 0 ? 90 - a : NaN, 'angle_sum_90']), _v: { k: 'angles' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['apex', 'base', 'right', 'alg']);
      if (kind === 'apex') { const apex = 2 * ri(5, 80), ans = N((180 - apex) / 2);
        return { p: L(`isosceles, apex ${apex}°`, 'each base angle = ?°'), ans, why: `The two base angles are equal and share what is left: (180 − ${apex}) ÷ 2.`,
          traps: T(ans, [180 - apex, 'forgot_halve'], [apex, 'copied_coefficient'], [(360 - apex) / 2, 'angle_sum_360']), _v: { k: 'angles' } }; }
      if (kind === 'base') { const base = till(() => ri(20, 85), b => b !== 60), ans = N(180 - 2 * base);
        return { p: L(`base angles ${base}°, ${base}°`, 'apex = ?°'), ans, why: `The two base angles use up ${2 * base}°. The apex gets the rest of the 180°.`,
          traps: T(ans, [180 - base, 'forgot_double'], [90 - base, 'angle_sum_90'], [360 - 2 * base, 'angle_sum_360']), _v: { k: 'angles' } }; }
      if (kind === 'right') { const a = till(() => ri(10, 80), a => a !== 45), ans = N(90 - a);
        return { p: L(`right △, one angle ${a}°`, 'other acute = ?°'), ans, why: `The right angle takes 90°, so the other two share 90°: 90 − ${a}.`,
          traps: T(ans, [180 - a, 'stopped_early'], [a, 'copied_coefficient']), _v: { k: 'angles' } }; }
      const s = till(() => { const m1 = ri(2, 4), m2 = ri(1, 3), c = 10 * nz(-4, 6); return { m1, m2, c, x: (180 - c) / (1 + m1 + m2) }; }, s => Number.isInteger(s.x) && s.x > 5 && s.m2 * s.x + s.c > 5), ans = N(s.x);
      return { p: L(`△ x°, ${s.m1}x°, (${lin(s.m2, s.c)})°`, 'x = ?'), ans, why: `They add to 180: ${terms([[1 + s.m1 + s.m2, 'x'], [s.c, '']])} = 180.`,
        traps: T(ans, [I((360 - s.c) / (1 + s.m1 + s.m2)), 'angle_sum_360'], [I((180 + s.c) / (1 + s.m1 + s.m2)), 'sign_flip']), _v: { k: 'angles' } };
    } },
    { tier: 3, gen() {
      if (coin()) { const a = ri(25, 80), x = till(() => ri(25, 95), x => x !== a && a + x < 170), ext = a + x, ans = N(x);
        return { p: L(`△ ${a}°, x°, and a third`, `third's exterior: ${ext}°`, 'x = ?'), ans, why: `An exterior angle equals the two far interior angles added: ${ext} = ${a} + x.`,
          traps: T(ans, [180 - ext, 'stopped_early'], [180 - a - ext > 0 ? 180 - a - ext : NaN, 'angle_sum_360'], [ext, 'copied_coefficient']), _v: { k: 'angles' } }; }
      const v = till(() => [ri(50, 140), ri(50, 140), ri(50, 140)], v => v[0] + v[1] + v[2] <= 330 && v[0] + v[1] + v[2] >= 200 && new Set(v).size === 3), x = 360 - v[0] - v[1] - v[2], ans = N(x);
      return { p: L('quadrilateral', `${v[0]}°, ${v[1]}°, ${v[2]}°, x°`, 'x = ?'), ans, why: `Four corners make 360° (two triangles' worth): 360 − ${v[0] + v[1] + v[2]}.`,
        traps: T(ans, [180 - (v[0] + v[1] + v[2]) % 180, 'angle_sum_360'], [v[0] + v[1] + v[2], 'stopped_early']), _v: { k: 'angles' } };
    } },
  ]);

  R('geo.cyl_volume', [
    { tier: 1, gen() {   // small numbers: the idea is base area × height
      if (coin(0.6)) { const r = ri(2, 5), h = till(() => ri(2, 10), h => h !== r), ans = N(r * r * h);
        return { p: L(`cylinder r = ${r}, h = ${h}`, 'V = ?π'), ans, why: `Base area × height: the circle is ${r}² = ${r * r} (times π), stacked ${h} high.`,
          traps: T(ans, [2 * r * h, 'surface_not_volume'], [r * h, 'forgot_square'], [r * r * h * h, 'order_of_ops']), _v: { k: 'vol' } }; }
      const a = ri(2, 6), b = ri(2, 6), c = ri(2, 10), ans = N(a * b * c);
      return { p: L(`box ${a} × ${b} × ${c}`, 'V = ?'), ans, why: `Base area × height: (${a} × ${b}) × ${c} = ${a * b} × ${c}.`,
        traps: T(ans, [2 * (a * b + b * c + a * c), 'surface_not_volume'], [a + b + c, 'sum_product_swapped'], [a * b, 'stopped_early']), _v: { k: 'vol' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['prism', 'triprism', 'diam', 'backh']);
      if (kind === 'prism') { const A = ri(6, 40), h = ri(3, 15), ans = N(A * h);
        return { p: L(`prism, base area ${A}`, `height ${h}; V = ?`), ans, why: `Any prism, whatever the base shape: base area × height.`, traps: T(ans, [A + h, 'sum_product_swapped'], [I(A * h / 3), 'pyramid_third'], [I(A * h / 2), 'forgot_halve']), _v: { k: 'vol' } }; }
      if (kind === 'triprism') { const b = 2 * ri(2, 6), h = ri(2, 9), len = ri(3, 12), ans = N(b * h / 2 * len);
        return { p: L(`△ base ${b}, height ${h}`, `prism length ${len}; V = ?`), ans, why: `Base area first: ½ × ${b} × ${h} = ${b * h / 2}. Then × the length ${len}.`,
          traps: T(ans, [b * h * len, 'forgot_halve'], [b * h / 2, 'stopped_early']), _v: { k: 'vol' } }; }
      if (kind === 'diam') { const r = ri(2, 8), h = ri(2, r >= 5 ? 9 : 10), ans = N(r * r * h);
        return { p: L(`cylinder d = ${2 * r}, h = ${h}`, 'V = ?π'), ans, why: `d is the diameter; the formula wants the radius, ${r}. Then ${r}² × ${h}.`,
          traps: T(ans, [4 * r * r * h, 'diameter_as_radius'], [2 * r * h, 'forgot_square'], [r * h, 'forgot_square']), _v: { k: 'vol' } }; }
      const r = ri(2, 7), h = till(() => ri(2, 15), h => h !== r * r), ans = N(h);
      return { p: L(`cylinder V = ${r * r * h}π`, `r = ${r}; h = ?`), ans, why: `V = πr²h, so h = ${r * r * h} ÷ ${r}² = ${r * r * h} ÷ ${r * r}.`,
        traps: T(ans, [r * h, 'forgot_square'], [I(r * r * h / (2 * r)), 'double_not_square']), _v: { k: 'vol' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['backr', 'part', 'tank']);
      if (kind === 'backr') { const r = ri(2, 12), h = ri(2, 9), ans = N(r);
        return { p: L(`cylinder V = ${r * r * h}π`, `h = ${h}; r = ?`), ans, why: `r² = ${r * r * h} ÷ ${h} = ${r * r}. Then the square root: ${r}.`,
          traps: T(ans, [r * r, 'forgot_root'], [r * r / 2, 'double_not_square']), _v: { k: 'vol' } }; }
      if (kind === 'part') { const r = ri(2, 6), [word, n, d] = pick([['half', 1, 2], ['one third', 1, 3], ['three quarters', 3, 4], ['one quarter', 1, 4], ['two thirds', 2, 3]]), h = d * ri(1, 5), ans = N(r * r * h * n / d);
        return { p: L(`cylinder r = ${r}, h = ${h}`, word + ' full', 'water = ?π'), ans, why: `Full: ${r}² × ${h} = ${r * r * h} (times π). Then take ${word} of that.`,
          traps: T(ans, [r * r * h, 'stopped_early'], [2 * r * h * n / d, 'forgot_square']), _v: { k: 'vol' } }; }
      const [a, b, c] = [pick([20, 30, 40, 50, 60, 80, 100, 25]), pick([20, 30, 40, 50, 10]), pick([10, 20, 30, 40, 50, 15, 5])], ans = N(a * b * c / 1000);
      return { p: L(`tank ${a} × ${b} × ${c} cm`, '1 L = 1000 cm³', 'holds ? L'), ans, why: `Volume in cm³: ${a * b * c}. Then ÷ 1000 for litres.`,
        traps: T(ans, [a * b * c, 'units_not_converted'], [a * b * c / 100, 'place_value']), _v: { k: 'units_shape' } };
    } },
  ]);

  R('geo.similar_side', [
    { tier: 1, gen() {   // matching sides as arrows: small → big
      const a = ri(2, 9), b = till(() => ri(3, 12), b => b !== a), k = ri(2, 6), down = coin(0.3), ans = N(down ? b : k * b);
      return { p: L(`similar △: ${a} → ${k * a}`, down ? `? → ${k * b}` : `${b} → ?`), ans,
        why: down ? `Matching sides scale together: ${a} → ${k * a} is × ${k}, so ? = ${k * b} ÷ ${k}.` : `Matching sides scale together: ${a} → ${k * a} is × ${k}, so ${b} × ${k}.`,
        traps: T(ans, [down ? k * b - (k * a - a) : b + (k * a - a), 'additive_ratio'], [k, 'stopped_early']), _v: { k: 'similar' } };
    } },
    { tier: 2, gen() {
      if (coin(0.35)) { const h = pick([1.5, 2, 1.8, 1.2, 3, 2.5, 4]), s = till(() => { const sh = pick([1, 2, 3, 4, 0.5, 1.5, 2.5, 0.8]), k = ri(2, 9); return { sh, k }; }, s => s.sh !== h && s.sh * s.k <= 30 && Number.isInteger(round(h * s.k * 2, 6))), ans = N(round(h * s.k, 4));
        return { p: L(`pole ${num(h)} m, shadow ${num(s.sh)}`, `tree ? m, shadow ${num(round(s.sh * s.k, 4))}`), ans, why: `Same sun, similar triangles: the tree's shadow is ${s.k} times longer, so ${s.k} × ${num(h)}.`,
          traps: T(ans, [round(h + (s.sh * s.k - s.sh), 4), 'additive_ratio'], [round(s.sh * s.k * s.sh / h, 4), 'ratio_upside_down']), _v: { k: 'similar_shadow' } }; }
      const [n, d] = pick([[3, 2], [5, 2], [2, 3], [4, 3], [5, 4], [3, 4], [5, 3], [7, 2], [3, 5]]), a = d * ri(1, 5), b = till(() => d * ri(1, 6), b => b !== a), ans = N(b * n / d);
      return { p: L(`similar △: ${a} → ${a * n / d}`, `${b} → ?`), ans,
        why: `Scale = ${a * n / d} ÷ ${a} = ${rt(n, d)}. So ${b} × ${rt(n, d)} = ${b * n / d}. Ratios scale, they do not add.`,
        traps: T(ans, [b + (a * n / d - a), 'additive_ratio'], [b * d / n, 'ratio_upside_down']), _v: { k: 'similar' } };
    } },
    { tier: 3, gen() {
      const [n, d] = pick([[2, 1], [3, 1], [3, 2], [5, 2], [4, 3], [5, 4], [1, 2], [2, 3], [4, 1], [5, 3]]), a = d * ri(2, 6), P = d * ri(4, 15), area = coin(0.4);
      if (area) { const A = d * d * ri(1, 6), ans = N(A * n * n / (d * d));
        return { p: L(`similar △: ${a} → ${a * n / d}`, `area ${A} → ?`), ans, why: `Lengths scale by ${rt(n, d)}, so areas scale by its square: ${A} × ${rt(n * n, d * d)}.`,
          traps: T(ans, [A * n / d, 'scale_not_squared'], [A + (a * n / d - a), 'additive_ratio']), _v: { k: 'similar' } }; }
      const ans = N(P * n / d);
      return { p: L(`similar △: ${a} → ${a * n / d}`, `perimeter ${P} → ?`), ans, why: `A perimeter is a length, so it scales like the sides: ${P} × ${rt(n, d)}.`,
        traps: T(ans, [P * n * n / (d * d), 'scale_not_squared'], [P + (a * n / d - a), 'additive_ratio'], [P + 3 * (a * n / d - a), 'additive_ratio']), _v: { k: 'similar' } };
    } },
  ]);

  const T369 = '30°–60°–90° △', T459 = '45°–45°–90° △', TEQ = 'equilateral △';
  R('geo.special_tri', [
    { tier: 1, gen() {   // 30–60–90: short leg x, long leg x√3, hypotenuse 2x
      const kind = pick(['s2h', 'h2s', 'h2l', 'l2h']), s = ri(2, 15);
      if (kind === 's2h') { const ans = N(2 * s);
        return { p: L(T369, `short leg ${s}; hypotenuse = ?`), ans, why: `Sides are x, x√3, 2x. The short leg is x; the hypotenuse is double it.`, traps: T(ans, [3 * s, 'wrong_ratio'], [s, 'copied_coefficient']), _v: { k: 'special' } }; }
      if (kind === 'h2s') { const ans = N(s);
        return { p: L(T369, `hypotenuse ${2 * s}; short leg = ?`), ans, why: `Sides are x, x√3, 2x. The hypotenuse is 2x, so the short leg is half of it.`, traps: T(ans, [4 * s, 'ratio_upside_down'], [2 * s, 'copied_coefficient']), _v: { k: 'special' } }; }
      if (kind === 'h2l') { const ans = N(s);
        return { p: L(T369, `hypotenuse ${2 * s}; long leg = ?√3`), ans, why: `Halve the hypotenuse for the short leg (${s}); the long leg is that × √3.`, traps: T(ans, [2 * s, 'forgot_halve'], [4 * s, 'ratio_upside_down']), _v: { k: 'special' } }; }
      const ans = N(2 * s);
      return { p: L(T369, `long leg ${s}√3; hypotenuse = ?`), ans, why: `Long leg x√3 = ${s}√3 means x = ${s}. The hypotenuse is 2x.`, traps: T(ans, [s, 'stopped_early'], [3 * s, 'wrong_ratio']), _v: { k: 'special' } };
    } },
    { tier: 2, gen() {   // 45–45–90 and the equilateral triangle
      const kind = pick(['h2leg', 'leg2h', 'sqd', 'sqs', 'eqh', 'eqs']), s = ri(2, 15);
      if (kind === 'h2leg') { const ans = N(s);
        return { p: L(T459, `hypotenuse ${2 * s}; leg = ?√2`), ans, why: `Legs x, x, hypotenuse x√2. So x = ${2 * s}/√2 = ${2 * s}√2/2 = ${s}√2.`, traps: T(ans, [2 * s, 'copied_coefficient'], [4 * s, 'ratio_upside_down']), _v: { k: 'special' } }; }
      if (kind === 'leg2h') { const ans = N(2 * s);
        return { p: L(T459, `leg ${s}√2; hypotenuse = ?`), ans, why: `Hypotenuse = leg × √2 = ${s}√2 × √2 = ${s} × 2.`, traps: T(ans, [s, 'stopped_early'], [s * s * 2, 'order_of_ops']), _v: { k: 'special' } }; }
      if (kind === 'sqd') { const ans = N(s);
        return { p: L(`square, diagonal ${2 * s}`, 'side = ?√2'), ans, why: `The diagonal cuts it into 45°–45°–90° triangles: side = ${2 * s}/√2 = ${s}√2.`, traps: T(ans, [2 * s, 'copied_coefficient'], [s * s, 'order_of_ops']), _v: { k: 'special' } }; }
      if (kind === 'sqs') { const ans = N(2 * s);
        return { p: L(`square, side ${s}√2`, 'diagonal = ?'), ans, why: `Diagonal = side × √2 = ${s}√2 × √2 = ${2 * s}.`, traps: T(ans, [s, 'stopped_early'], [4 * s, 'double_not_square']), _v: { k: 'special' } }; }
      if (kind === 'eqh') { const ans = N(s);
        return { p: L(TEQ, `side ${2 * s}; height = ?√3`), ans, why: `The height makes two 30°–60°–90° triangles: short leg ${s}, so height ${s}√3.`, traps: T(ans, [2 * s, 'forgot_halve']), _v: { k: 'special' } }; }
      const ans = N(2 * s);
      return { p: L(TEQ, `height ${s}√3; side = ?`), ans, why: `Height x√3 = ${s}√3 gives x = ${s}: that is half the side.`, traps: T(ans, [s, 'stopped_early'], [3 * s, 'wrong_ratio']), _v: { k: 'special' } };
    } },
    { tier: 3, gen() {
      const kind = pick(['eqarea', 'area369', 'l2s', 'exact', 'exact']), s = ri(1, 9);
      if (kind === 'eqarea') { const ans = N(s * s);
        return { p: L(TEQ, `side ${2 * s}; area = ?√3`), ans, why: `Height ${s}√3 (half the side × √3). Area = ½ × ${2 * s} × ${s}√3 = ${s * s}√3.`, traps: T(ans, [2 * s * s, 'forgot_halve'], [4 * s * s, 'forgot_halve'], [s, 'stopped_early']), _v: { k: 'special' } }; }
      if (kind === 'area369') { const x = 2 * s, ans = N(x * x / 2);
        return { p: L(T369, `hypotenuse ${2 * x}; area = ?√3`), ans, why: `Legs are ${x} and ${x}√3. Area = ½ × ${x} × ${x}√3 = ${x * x / 2}√3.`, traps: T(ans, [x * x, 'forgot_halve'], [2 * x * x, 'wrong_ratio']), _v: { k: 'special' } }; }
      if (kind === 'l2s') { const k = ri(2, 15), ans = N(k);
        return { p: L(T369, `long leg ${3 * k}`, 'short leg = ?√3'), ans, why: `Short = long ÷ √3 = ${3 * k}/√3. Times √3 top and bottom: ${3 * k}√3/3 = ${k}√3.`, traps: T(ans, [3 * k, 'copied_coefficient'], [9 * k, 'ratio_upside_down']), _v: { k: 'special' } }; }
      const [f, deg, root] = pick([['sin', 30, ''], ['cos', 60, ''], ['sin', 60, '√3'], ['cos', 30, '√3'], ['sin', 45, '√2'], ['cos', 45, '√2']]), k = 2 * ri(2, 24), ans = N(k / 2);
      return { p: L(`${k} · ${f} ${deg}° = ?${root}`), ans, why: `${f} ${deg}° = ½${root}: read it off the ${deg === 45 ? '1, 1, √2' : '1, √3, 2'} triangle. Then × ${k}.`,
        traps: T(ans, [k, 'wrong_ratio'], [2 * k, 'ratio_upside_down']), _v: { k: 'special' } };
    } },
  ]);

  R('geo.cofunction', [
    { tier: 1, gen() {
      const x = till(() => ri(1, 89), x => x !== 45), sinFirst = coin(), ans = N(90 - x);
      return { p: L(sinFirst ? `sin ${x}° = cos ?°` : `cos ${x}° = sin ?°`), ans, why: `The acute angles of a right triangle add to 90°; sine of one = cosine of the other.`,
        traps: T(ans, [x, 'cofunction_same_angle'], [180 - x, 'angle_sum_360']), _v: { k: 'cofn' } };
    } },
    { tier: 2, gen() {
      const s = till(() => { const a = ri(1, 4), c = pick([0, 0, 1, 1, 2, 3]), b = 5 * ri(-4, 8), d = c === 0 ? 5 * ri(2, 14) : 5 * ri(-4, 8); return { a, b, c, d, x: (90 - b - d) / (a + c) }; },
        s => Number.isInteger(s.x) && s.x > 0 && s.a * s.x + s.b > 0 && s.a * s.x + s.b < 90 && s.c * s.x + s.d > 0 && s.c * s.x + s.d < 90 && (s.b !== 0 || s.c !== 0)), ans = N(s.x);
      const ang = (m, k) => (m === 0 ? ` ${k}°` : k === 0 ? (m === 1 ? ' x°' : `(${m}x)°`) : `(${lin(m, k)})°`);
      return { p: L2(`sin${ang(s.a, s.b)}`, `= cos${ang(s.c, s.d)}`, 'x = ?'), ans, why: `sin of one = cos of the other: the angles add to 90°. ${terms([[s.a + s.c, 'x'], [s.b + s.d, '']])} = 90.`,
        traps: T(ans, [I((s.d - s.b) / (s.a - s.c)), 'cofunction_same_angle'], [I((180 - s.b - s.d) / (s.a + s.c)), 'angle_sum_360']), _v: { k: 'cofn_x' } };
    } },
    { tier: 3, gen() {
      const t = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41], [12, 35, 37], [11, 60, 61]]), sw = coin(), a = sw ? t[1] : t[0], b = sw ? t[0] : t[1], c = t[2];
      const A = { sin: a / c, cos: b / c }, B = { sin: b / c, cos: a / c, tan: b / a }, given = pick(['sin', 'cos']), ask = pick(['cos B', 'sin B', 'cos B', 'sin B', 'tan B']), ans = N(B[ask.slice(0, 3)]);
      return { p: L('right angle at C', `${given} A = ${frac(given === 'sin' ? a : b, c)}`, ask + ' = ?'), fmt: 'fraction', ans,
        why: `Opposite A = adjacent to B, so sin A = cos B, cos A = sin B. Sides ${a}, ${b}, ${c}.`,
        traps: T(ans, [A[given], 'cofunction_same_angle'], [given === 'sin' ? b / c : a / c, 'wrong_ratio'], [a / b, 'ratio_upside_down']), _v: { k: 'cofn_tri' } };
    } },
  ]);

  const DEGS = [30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330, 360, 36, 72, 20, 40, 10, 15, 18, 108, 144];
  const piFrac = (n, d) => { const g = gcd(n, d); n /= g; d /= g; return d === 1 ? (n === 1 ? 'π' : n + 'π') : frac(n === 1 ? 'π' : n + 'π', d); };
  R('geo.radians', [
    { tier: 1, gen() {
      const deg = pick(DEGS), ans = N(deg), g = gcd(deg, 180), n = deg / g, d = 180 / g;
      return { p: L(`${piFrac(deg, 180)} rad = ?°`), ans, why: `π radians is 180°. Swap the π for 180: ${n === 1 ? '' : n + ' × '}180${d === 1 ? '' : ' ÷ ' + d}.`,
        traps: T(ans, [round(180 * d / n, 2), 'ratio_upside_down'], [round(360 * n / d, 2), 'double_not_square'], [round(90 * n / d, 2), 'forgot_double']), _v: { k: 'rad' } };
    } },
    { tier: 2, gen() {
      const deg = pick(DEGS.concat([540, 720, 12, 80, 100, 160, 200])), ans = N(deg / 180);
      return { p: L(`${deg}° = ?π rad`), ans, fmt: fq(ans), why: `Divide by 180 (since 180° = π): ${deg}/180 = ${rt(deg, 180)}. Simplify by the biggest common factor.`,
        traps: T(ans, [deg / 360, 'forgot_double'], [180 / deg, 'ratio_upside_down'], [deg / 90, 'double_not_square']), _v: { k: 'rad' } };
    } },
    { tier: 3, gen() {   // arc = r·θ, sector = ½·r²·θ, with θ in radians
      const [n, d] = pick([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 6], [5, 6], [1, 1], [3, 2], [4, 3], [1, 5], [2, 5]]), sector = coin(0.4);
      const r = till(() => ri(3, 36), r => (sector ? r <= 12 && Number.isInteger(r * r * n / (2 * d)) : Number.isInteger(r * n / d))), ans = N(sector ? r * r * n / (2 * d) : r * n / d);
      return { p: L(`r = ${r}, angle ${piFrac(n, d)} rad`, (sector ? 'sector area' : 'arc length') + ' = ?π'), ans,
        why: sector ? `With radians, sector area = ½ r² θ: ½ × ${r * r} × ${rt(n, d)}π.` : `With radians, arc = radius × angle: ${r} × ${rt(n, d)}π. That is what radians are for.`,
        traps: T(ans, [sector ? r * n / d : r * r * n / (2 * d), 'arc_area_swapped'], [sector ? r * r * n / d : 2 * r * n / d, 'forgot_halve'], [sector ? r * r : 2 * r, 'whole_circle']), _v: { k: 'rad_arc' } };
    } },
  ]);

  R('geo.circle_eq', [
    { tier: 1, gen() {
      const a = nz(-9, 9), b = till(() => nz(-9, 9), b => abs(b) !== abs(a)), r = till(() => ri(2, 12), r => r !== abs(a) && r !== abs(b)), ask = pick(['r', 'r', 'x', 'x', 'y']), ans = N(ask === 'r' ? r : ask === 'x' ? a : b);
      return { p: L2(`(${lin(1, -a)})² + (${lin(1, -b, 'y')})²`, `= ${r * r}`, ask === 'r' ? 'radius = ?' : `centre: ${ask} = ?`), ans,
        why: ask === 'r' ? `The right side is r², not r: √${r * r} = ${r}.` : `The centre makes each bracket 0: ${lin(1, ask === 'x' ? -a : -b, ask)} = 0 gives ${ask} = ${num(ask === 'x' ? a : b)}. Opposite sign to the one you see.`,
        traps: ask === 'r' ? T(ans, [r * r, 'radius_not_rooted'], [r * r / 2, 'double_not_square']) : T(ans, [ask === 'x' ? -a : -b, 'sign_flip'], [ask === 'x' ? b : a, 'wrong_coordinate']), _v: { k: 'circle' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['zero', 'diam', 'origin', 'origin']);
      if (kind === 'zero' || kind === 'diam') {
        const onX = coin(), k = nz(-9, 9), r = ri(2, 12), eq = (onX ? `x² + (${lin(1, -k, 'y')})²` : `(${lin(1, -k)})² + y²`);
        if (kind === 'diam') { const ans = N(2 * r); return { p: L2(eq, `= ${r * r}`, 'diameter = ?'), ans, why: `r² = ${r * r}, so r = ${r}. The diameter is twice that.`, traps: T(ans, [r, 'answered_radius'], [r * r, 'radius_not_rooted'], [2 * r * r, 'radius_not_rooted']), _v: { k: 'circle' } }; }
        const askZero = coin(0.6), letter = askZero ? (onX ? 'x' : 'y') : (onX ? 'y' : 'x'), ans = N(askZero ? 0 : k);
        return { p: L2(eq, `= ${r * r}`, `centre: ${letter} = ?`), ans, why: askZero ? `A bare ${letter}² has nothing subtracted inside: that centre coordinate is 0.` : `${lin(1, -k, letter)} = 0 gives ${letter} = ${num(k)}: the opposite sign.`,
          traps: T(ans, [askZero ? k : -k, askZero ? 'wrong_coordinate' : 'sign_flip'], [askZero ? -k : 0, 'wrong_coordinate'], [r, 'answered_radius']), _v: { k: 'circle' } };
      }
      const [t, px, py] = till(() => { const t = pick(TRI_ALL.filter(t => t[1] <= 40)), sw = coin(); return [t, pick([1, -1]) * (sw ? t[1] : t[0]), pick([1, -1]) * (sw ? t[0] : t[1])]; }, ([t, x, y]) => pt(x, y).length <= 9), ans = N(t[2]);
      return { p: L2('centre (0, 0)', 'through ' + pt(px, py), 'r = ?'), ans, why: `The radius is the distance from the centre to that point: √(${abs(px)}² + ${abs(py)}²).`,
        traps: T(ans, [abs(px) + abs(py), 'added_legs'], [px * px + py * py, 'radius_not_rooted']), _v: { k: 'circle_pt' } };
    } },
    { tier: 3, gen() {
      if (coin(0.25)) { const a = nz(-9, 9), b = nz(-9, 9), r = ri(2, 12), ans = N(r * r);
        return { p: L(`centre ${pt(a, b)}, r = ${r}`, `(${lin(1, -a)})² + (${lin(1, -b, 'y')})² = ?`), ans, why: `The right side is the radius SQUARED: ${r}² = ${r * r}.`, traps: T(ans, [r, 'forgot_square'], [2 * r, 'double_not_square']), _v: { k: 'circle_build' } }; }
      if (coin(0.5)) {
        const t = pick(TRI_ALL.filter(t => t[2] <= 30)), a = ri(-6, 6), b = ri(-6, 6), sw = coin(), px = a + pick([1, -1]) * (sw ? t[1] : t[0]), py = b + pick([1, -1]) * (sw ? t[0] : t[1]), ans = N(t[2]);
        return { p: L2(`centre ${pt(a, b)}`, 'through ' + pt(px, py), 'r = ?'), ans, why: `Centre to point: across ${abs(px - a)}, up or down ${abs(py - b)}. √(${abs(px - a)}² + ${abs(py - b)}²) = ${t[2]}.`,
          traps: T(ans, [abs(px - a) + abs(py - b), 'added_legs'], [(px - a) * (px - a) + (py - b) * (py - b), 'radius_not_rooted'], [I(Math.sqrt(px * px + py * py)), 'wrong_coordinate']), _v: { k: 'circle_pt' } };
      }
      const a = nz(-9, 9), b = till(() => nz(-9, 9), b => abs(b) !== abs(a)), r = till(() => ri(2, 12), r => r !== abs(a) && r !== abs(b)), eq = `(${lin(1, -a)})² + (${lin(1, -b, 'y')})²`;
      if (coin(0.35)) { const ans = N(2 * r);
        return { p: L(eq, `= ${r * r}`, 'circumference = ?π'), ans, why: `r = √${r * r} = ${r}. Circumference 2πr = ${2 * r}π.`,
          traps: T(ans, [2 * r * r, 'radius_not_rooted'], [r * r, 'arc_area_swapped'], [r, 'forgot_double']), _v: { k: 'circle' } }; }
      const [word, axis, sign] = pick([['greatest', 'x', 1], ['least', 'x', -1], ['greatest', 'y', 1], ['least', 'y', -1]]), c = axis === 'x' ? a : b, ans = N(c + sign * r);
      return { p: L(eq, `= ${r * r}`, `${word} ${axis} on it = ?`), ans,
        why: `Centre ${pt(a, b)}, radius ${r}. The ${word} ${axis} is one radius ${sign > 0 ? 'beyond' : 'before'} the centre: ${num(c)} ${sign > 0 ? '+' : '−'} ${r}.`,
        traps: T(ans, [-c + sign * r, 'sign_flip'], [c + sign * r * r, 'radius_not_rooted'], [c - sign * r, 'sign_flip'], [(axis === 'x' ? b : a) + sign * r, 'wrong_coordinate'], [c, 'stopped_early']), _v: { k: 'circle' } };
    } },
  ]);

  R('geo.scale_area', [
    { tier: 1, gen() {
      const k = ri(2, 6), A = till(() => ri(2, 15), a => a !== k), ans = N(k * k * A);
      return { p: L(`every length × ${k}`, `area ${A} → ?`), ans, why: `Area has two directions, and both get × ${k}: the area gets × ${k}² = × ${k * k}.`,
        traps: T(ans, [k * A, 'scale_not_squared'], [k * k * k * A, 'scale_wrong_power'], [2 * k * A, 'double_not_square']), _v: { k: 'scale' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['vol', 'vol', 'back', 'frac', 'a2v']);
      if (kind === 'vol') { const k = ri(2, 5), V = ri(2, 12), ans = N(k * k * k * V);
        return { p: L(`every length × ${k}`, `volume ${V} → ?`), ans, why: `Volume has three directions, each × ${k}: × ${k}³ = × ${k * k * k}.`,
          traps: T(ans, [k * V, 'scale_not_squared'], [k * k * V, 'scale_wrong_power'], [3 * k * V, 'power_as_product']), _v: { k: 'scale' } }; }
      if (kind === 'back') { const k = ri(2, 12), cube = k <= 5 && coin(0.4), ans = N(k);
        return { p: L(`${cube ? 'volume' : 'area'} × ${cube ? k * k * k : k * k}`, 'every length × ?'), ans, why: cube ? `Undo the cube: which number, used three times, makes ${k * k * k}? ${k}.` : `Undo the square: √${k * k} = ${k}.`,
          traps: T(ans, [cube ? k * k * k / 3 : k * k / 2, 'double_not_square'], [cube ? k * k : NaN, 'scale_wrong_power']), _v: { k: 'scale' } }; }
      if (kind === 'frac') { const d = pick([2, 3, 4, 5, 10]), A = d * d * ri(1, 12), ans = N(A / (d * d));
        return { p: L(`every length × ${frac(1, d)}`, `area ${A} → ?`), ans, why: `Shrinking works the same way: area × (1/${d})² = ÷ ${d * d}.`,
          traps: T(ans, [A / d, 'scale_not_squared'], [A * d * d, 'ratio_upside_down']), _v: { k: 'scale' } }; }
      const k = ri(2, 6), ans = N(k * k * k);
      return { p: L(`area × ${k * k}`, 'volume × ?'), ans, why: `Area × ${k * k} means lengths × ${k}. So volume × ${k}³ = ${k * k * k}.`,
        traps: T(ans, [k * k, 'copied_coefficient'], [k, 'stopped_early'], [k * k * k * k, 'double_not_square']), _v: { k: 'scale' } };
    } },
    { tier: 3, gen() {   // as percent changes
      const p = pick([10, 20, 50, 100, 200, 30, 40, -10, -20, -50, 25, 300, -30, 60, -40, -60, -90, 400]), vol = [10, 100, -50, 20, 50, 200].includes(p) && coin(0.3), m = 1 + p / 100, ans = N(round((Math.pow(m, vol ? 3 : 2) - 1) * 100, 3));
      return { p: L(`every length ${sgnp(p)}`, (vol ? 'volume' : 'area') + ' changes by ?%'), ans,
        why: `Lengths × ${num(m)}, so ${vol ? 'volume × ' + num(m) + '³' : 'area × ' + num(m) + '²'} = × ${num(round(Math.pow(m, vol ? 3 : 2), 4))}. Read the percent off that.`,
        traps: T(ans, [(vol ? 3 : 2) * p, 'add_percents'], [p, 'scale_not_squared'], [round(Math.pow(m, vol ? 3 : 2) * 100, 3), 'multiplier_as_percent']), _v: { k: 'scale_pct' } };
    } },
  ]);

  const ANGS = [30, 45, 60, 90, 120, 180, 270, 36, 72, 40, 240, 150, 20, 135];
  R('geo.arc_len', [
    { tier: 1, gen() {
      const sector = coin(0.45), s = till(() => { const r = ri(2, 24), th = pick(ANGS); return { r, th, v: sector ? r * r * th / 360 : r * th / 180 }; }, s => Number.isInteger(s.v)), g = gcd(s.th, 360), ans = N(s.v);
      return { p: L(`r = ${s.r}, angle ${s.th}°`, (sector ? 'sector area' : 'arc length') + ' = ?π'), ans,
        why: `${s.th}° is ${rt(s.th, 360)} of the circle. ${sector ? `Whole area π × ${s.r}² = ${s.r * s.r}π` : `Whole circumference 2π × ${s.r} = ${2 * s.r}π`}; take ${rt(s.th, 360)} of it.`,
        traps: T(ans, [sector ? s.r * s.th / 180 : s.r * s.r * s.th / 360, 'arc_area_swapped'], [sector ? s.r * s.r : 2 * s.r, 'whole_circle'], [sector ? NaN : s.r * s.th / 360, 'forgot_double']), _v: { k: 'arc' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['angle', 'r', 'fracarc']);
      if (kind === 'fracarc') { const s = till(() => { const r = ri(2, 15), th = pick(ANGS); return { r, th, v: r * th / 180 }; }, s => !Number.isInteger(s.v)), ans = N(s.v);
        return { p: L(`r = ${s.r}, angle ${s.th}°`, 'arc length = ?π'), ans, fmt: 'fraction', why: `${rt(s.th, 360)} of the circumference ${2 * s.r}π: ${rt(s.r * s.th, 180)}π. A fraction is fine.`,
          traps: T(ans, [s.r * s.r * s.th / 360, 'arc_area_swapped'], [s.r * s.th / 360, 'forgot_double']), _v: { k: 'arc' } }; }
      const s = till(() => { const r = ri(2, 24), th = pick(ANGS); return { r, th, v: r * th / 180 }; }, s => Number.isInteger(s.v));
      if (kind === 'angle') { const ans = N(s.th);
        return { p: L(`r = ${s.r}, arc ${s.v === 1 ? '' : s.v}π`, 'angle = ?°'), ans, why: `The arc is ${s.v}/${2 * s.r} = ${rt(s.v, 2 * s.r)} of the circumference ${2 * s.r}π, so ${rt(s.v, 2 * s.r)} of 360°.`,
          traps: T(ans, [s.th / 2, 'forgot_double'], [round(s.v / s.r * 360, 2), 'forgot_double'], [round(s.v / (s.r * s.r) * 360, 2), 'arc_area_swapped']), _v: { k: 'arc' } }; }
      const ans = N(s.r);
      return { p: L(`angle ${s.th}°, arc ${s.v === 1 ? '' : s.v}π`, 'r = ?'), ans, why: `${s.th}° is ${rt(s.th, 360)} of the circle: circumference ${s.v}π ÷ ${rt(s.th, 360)} = ${2 * s.r}π. Halve it.`,
        traps: T(ans, [2 * s.r, 'forgot_halve'], [s.v, 'copied_coefficient']), _v: { k: 'arc' } };
    } },
    { tier: 3, gen() {
      const s = till(() => { const r = ri(2, 20), th = pick(ANGS); return { r, th, arc: r * th / 180, area: r * r * th / 360 }; }, s => Number.isInteger(s.arc) && Number.isInteger(s.area)), toArea = coin(), ans = N(toArea ? s.area : s.arc);
      return { p: L(`r = ${s.r}`, toArea ? `arc ${s.arc === 1 ? '' : s.arc}π` : `sector area ${s.area === 1 ? '' : s.area}π`, (toArea ? 'sector area' : 'arc length') + ' = ?π'), ans,
        why: toArea ? `The arc is ${s.arc}/${2 * s.r} = ${rt(s.arc, 2 * s.r)} of the circumference, so the sector is ${rt(s.arc, 2 * s.r)} of the area ${s.r * s.r}π.` : `The sector is ${s.area}/${s.r * s.r} = ${rt(s.area, s.r * s.r)} of the circle, so the arc is ${rt(s.area, s.r * s.r)} of ${2 * s.r}π.`,
        traps: T(ans, [toArea ? s.arc * s.r : s.area / s.r, 'forgot_halve'], [toArea ? s.r * s.r : 2 * s.r, 'whole_circle']), _v: { k: 'arc' } };
    } },
  ]);


  const PAR = [['corresponding angles', 1], ['alternate angles', 1], ['vertically opposite', 1], ['co-interior angles', 0], ['angles on a line', 0]];
  const parWhy = (eq, rel) => (eq ? `${rel === 'vertically opposite' ? 'Vertically opposite angles' : rel[0].toUpperCase() + rel.slice(1)} are equal` : `${rel[0].toUpperCase() + rel.slice(1)} add to 180°`);
  R('geo.parallel_angles', [
    { tier: 1, gen() {   // one angle in x, one a number
      const [rel, eq] = pick(PAR), { m, x, A } = till(() => { const m = ri(2, 5), x = ri(5, 40); return { m, x, A: eq ? m * x : 180 - m * x }; }, s => s.A > 10 && s.A < 170 && s.A !== 90 && s.m * s.x !== 90);
      const e = `${m}x°`, n = `${A}°`, ans = N(x);
      return { p: L2(rel, coin() ? `${e}, ${n}` : `${n}, ${e}`, 'x = ?'), ans,
        why: `${parWhy(eq, rel)}: ${eq ? `${m}x = ${A}` : `${m}x + ${A} = 180`}.`,
        traps: T(ans, [I(eq ? (180 - A) / m : A / m), 'angle_rule_swapped'], [eq ? A : 180 - A, 'stopped_early']), _v: { k: 'par' } };
    } },
    { tier: 2, gen() {   // (mx + c)° against nx°
      const [rel, eq] = pick(PAR), s = till(() => { const m = ri(1, 5), n = ri(1, 5), x = ri(5, 40); return { m, n, x, c: eq ? (n - m) * x : 180 - (m + n) * x }; },
        s => s.m !== s.n && s.c !== 0 && abs(s.c) <= 60 && s.m * s.x + s.c > 5 && s.m * s.x + s.c < 175 && s.n * s.x !== 90 && s.n * s.x < 175), ans = N(s.x);
      const e1 = `(${lin(s.m, s.c)})°`, e2 = `${terms([[s.n, 'x']])}°`;
      return { p: L2(rel, coin() ? `${e1}, ${e2}` : `${e2}, ${e1}`, 'x = ?'), ans,
        why: `${parWhy(eq, rel)}: ${eq ? `${lin(s.m, s.c)} = ${terms([[s.n, 'x']])}` : `${lin(s.m + s.n, s.c)} = 180`}.`,
        traps: T(ans, [I(eq ? (180 - s.c) / (s.m + s.n) : -s.c / (s.m - s.n)), 'angle_rule_swapped'], [s.m * s.x + s.c, 'answered_angle']), _v: { k: 'par' } };
    } },
    { tier: 3, gen() {   // both in x; the question wants an angle
      const [rel, eq] = pick(PAR), s = till(() => { const m = ri(1, 5), n = ri(1, 5), x = ri(5, 35), d = nz(-30, 30); return { m, n, x, d, c: eq ? n * x + d - m * x : 180 - (m + n) * x - d }; },
        s => s.m !== s.n && s.c !== 0 && abs(s.c) <= 60 && [s.m * s.x + s.c, s.n * s.x + s.d].every(a => a > 5 && a < 175 && a !== 90));
      const A = s.m * s.x + s.c, B = s.n * s.x + s.d, ask = eq ? 'each angle' : pick(['larger angle', 'smaller angle']), v = eq ? A : ask === 'larger angle' ? Math.max(A, B) : Math.min(A, B), ans = N(v);
      return { p: L(rel, `(${lin(s.m, s.c)})°, (${lin(s.n, s.d)})°`, ask + ' = ?°'), ans,
        why: `${parWhy(eq, rel)}, so x = ${s.x}: the ${eq ? 'angle' : ask} is ${num(v)}°.`,
        traps: T(ans, [s.x, 'answered_x'], [eq ? 180 - A : ask === 'larger angle' ? Math.min(A, B) : Math.max(A, B), 'answered_complement']), _v: { k: 'par' } };
    } },
  ]);

  R('geo.circle_general', [
    { tier: 1, gen() {   // the centre: halve the x and y coefficients and flip their signs
      const h = nz(-9, 9), k = nz(-9, 9), r = ri(1, 12), F = r * r - h * h - k * k, askX = coin(), ans = N(askX ? h : k), c = askX ? h : k;
      return { p: L2(terms([[1, 'x²'], [1, 'y²'], [-2 * h, 'x'], [-2 * k, 'y']]), `= ${num(F)}`, `centre: ${askX ? 'x' : 'y'} = ?`), ans,
        why: `${terms([[1, askX ? 'x²' : 'y²'], [-2 * c, askX ? 'x' : 'y']])} is the start of (${lin(1, -c, askX ? 'x' : 'y')})²: halve, flip the sign.`,
        traps: T(ans, [-c, 'sign_flip'], [-2 * c, 'forgot_halve'], [askX ? k : h, 'wrong_coordinate']), _v: { k: 'circle' } };
    } },
    { tier: 2, boss: true, gen() {   // the radius: complete both squares
      const h = nz(-8, 8), k = nz(-8, 8), r = ri(3, 17), F = r * r - h * h - k * k, ans = N(r);
      return { p: L(terms([[1, 'x²'], [1, 'y²'], [-2 * h, 'x'], [-2 * k, 'y']]), `= ${num(F)}`, 'radius = ?'), ans,
        why: `Complete both squares: (${lin(1, -h)})² + (${lin(1, -k, 'y')})² = ${num(F)} + ${h * h} + ${k * k} = ${r * r}.`,
        traps: T(ans, [r * r, 'radius_not_rooted'], [F > 0 && Number.isInteger(Math.sqrt(F)) ? Math.sqrt(F) : NaN, 'skipped_completing'], [I(Math.sqrt(abs(F - h * h - k * k))), 'sign_flip']),
        steps: [
          { p: `${terms([[1, 'x²'], [-2 * h, 'x']])} + ? = (${lin(1, -h)})²`, ans: N(h * h), note: `add ${h * h} on both sides for the x part`, _v: { k: 'blank' } },
          { p: `${terms([[1, 'y²'], [-2 * k, 'y']])} + ? = (${lin(1, -k, 'y')})²`, ans: N(k * k), note: `add ${k * k} on both sides for the y part`, _v: { k: 'blank' } },
          { p: `${num(F)} + ${h * h} + ${k * k} = ?`, ans: N(r * r), note: `that is r²: the radius is its square root`, _v: { k: 'arith' } }],
        _v: { k: 'circle' } };
    } },
  ]);

  /* ================= BRAZIL EXTRAS ================= */

  const fct = U.fact, ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th', 'th'][n % 10]);
  R('br.factorial', [
    { tier: 1, gen() {
      const kind = pick(['plain', 'r1', 'r1', 'r2', 'r2']);
      if (kind === 'plain') { const n = ri(3, 6), ans = N(fct(n));
        return { p: L(`${n}! = ?`), ans, why: `${Array.from({ length: n }, (_, i) => n - i).join(' × ')} = ${fct(n)}. Multiply all the way down to 1.`,
          traps: T(ans, [n * (n + 1) / 2, 'added_not_multiplied'], [n * n, 'power_as_product'], [n * (n - 1), 'stopped_early']), _v: { k: 'arith' } }; }
      if (kind === 'r1') { const n = ri(4, 40), ans = N(n);
        return { p: L(`${frac(n + '!', n - 1 + '!')} = ?`), ans, why: `${n}! is ${n} × ${n - 1}!. The ${n - 1}! cancels and only the ${n} is left. Never work the factorials out.`,
          traps: T(ans, [1, 'cancelled_everything'], [n * (n - 1), 'stopped_early']), _v: { k: 'arith' } }; }
      const n = ri(4, 13), ans = N(n * (n - 1));
      return { p: L(`${frac(n + '!', n - 2 + '!')} = ?`), ans, why: `${n}! = ${n} × ${n - 1} × ${n - 2}!. The ${n - 2}! cancels: ${n} × ${n - 1}.`,
        traps: T(ans, [n, 'stopped_early'], [n + n - 1, 'added_not_multiplied'], [2, 'cancelled_everything']), _v: { k: 'arith' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['r3', 'comb', 'arith', 'arith']);
      if (kind === 'r3') { const n = ri(4, 10), ans = N(n * (n - 1) * (n - 2));
        return { p: L(`${frac(n + '!', n - 3 + '!')} = ?`), ans, why: `Everything from ${n - 3} down cancels: ${n} × ${n - 1} × ${n - 2}.`,
          traps: T(ans, [n * (n - 1), 'stopped_early'], [3 * n - 3, 'added_not_multiplied'], [6, 'cancelled_everything']), _v: { k: 'arith' } }; }
      if (kind === 'comb') { const n = ri(5, 10), k = pick([2, 2, 3]), ans = N(U.C(n, k));
        return { p: L(`${frac(n + '!', `${n - k}! · ${k}!`)} = ?`), ans, why: `Cancel the ${n - k}! first: ${Array.from({ length: k }, (_, i) => n - i).join(' × ')} on top, ${k}! = ${fct(k)} underneath.`,
          traps: T(ans, [fct(n) / fct(n - k), 'order_counted'], [Math.round(fct(n) / fct(n - k) / k), 'power_as_product']), _v: { k: 'arith' } }; }
      const a = ri(3, 6), b = till(() => ri(0, 4), b => b < a), op = pick(['+', '−', '·']), v = op === '+' ? fct(a) + fct(b) : op === '−' ? fct(a) - fct(b) : fct(a) * fct(b), ans = N(v);
      return { p: L(`${a}! ${op} ${b}! = ?`), ans, why: `Each factorial first: ${a}! = ${fct(a)} and ${b}! = ${fct(b)}${b === 0 ? ' (0! is 1, by definition)' : ''}. Then ${op === '+' ? 'add' : op === '−' ? 'subtract' : 'multiply'}.`,
        traps: T(ans, [(c => (c <= 8 ? fct(c) : NaN))(op === '·' ? a * b : op === '+' ? a + b : a - b), 'fn_splits_over_plus'], [b === 0 ? (op === '·' ? 0 : fct(a)) : NaN, 'zero_factorial']), _v: { k: 'arith' } };
    } },
  ]);

  R('br.comb_choose', [
    { tier: 1, gen() {
      const n = ri(4, 16), ans = N(n * (n - 1) / 2), style = pick(['C', 'C', 'pairs', 'hands']);
      return { p: style === 'C' ? L(`${n} people, pick 2`, 'how many ways?') : style === 'pairs' ? L(`choose 2 from ${n}`, 'how many pairs?') : L(`${n} people, each pair`, 'shakes hands once', 'handshakes = ?'), ans,
        why: `${n} × ${n - 1} = ${n * (n - 1)} ordered picks; A–B and B–A are one pair, so ÷ 2.`,
        traps: T(ans, [n * (n - 1), 'order_counted'], [2 * n, 'power_as_product'], [n * n, 'power_as_product'], [n * (n + 1) / 2, 'off_by_one']), _v: { k: 'comb' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['sym', 'three', 'order', 'order']);
      if (kind === 'sym') { const n = ri(5, 14), ans = N(n * (n - 1) / 2);
        return { p: L(`${n} people, pick ${n - 2}`, 'how many ways?'), ans, why: `Choosing ${n - 2} to take is the same as choosing 2 to leave: C(${n}, 2) = ${n} × ${n - 1} ÷ 2.`,
          traps: T(ans, [n * (n - 1), 'order_counted'], [n * (n - 2), 'power_as_product']), _v: { k: 'comb' } }; }
      if (kind === 'three') { const n = ri(5, 9), ans = N(U.C(n, 3));
        return { p: L(`teams of 3 from ${n}`, 'how many teams?'), ans, why: `With order: ${n} × ${n - 1} × ${n - 2} = ${n * (n - 1) * (n - 2)}. Each team was counted 3! = 6 times, so ÷ 6.`,
          traps: T(ans, [n * (n - 1) * (n - 2), 'order_counted'], [n * (n - 1) * (n - 2) / 3, 'wrong_denominator'], [n * (n - 1) / 2, 'stopped_early']), _v: { k: 'comb' } }; }
      const n = ri(4, 14), three = n <= 8 && coin(0.3), ans = N(three ? n * (n - 1) * (n - 2) : n * (n - 1));
      return { p: three ? L('gold, silver, bronze', `among ${n} runners`, 'how many ways?') : L('captain and deputy', `from ${n} players`, 'how many ways?'), ans,
        why: `The jobs are different, so order matters: ${three ? `${n} × ${n - 1} × ${n - 2}` : `${n} × ${n - 1}`}, and no dividing.`,
        traps: T(ans, [three ? U.C(n, 3) : U.C(n, 2), 'order_ignored'], [three ? n * n * n : n * n, 'power_as_product'], [three ? 3 * n : 2 * n, 'power_as_product']), _v: { k: 'comb' } };
    } },
    { tier: 2, boss: true, gen() {
      const four = coin(0.25), n = four ? ri(6, 9) : ri(5, 14), k = four ? 4 : 3, top = four ? n * (n - 1) * (n - 2) * (n - 3) : n * (n - 1) * (n - 2), ans = N(top / fct(k)), words = coin(0.4);
      const chain = Array.from({ length: k }, (_, i) => n - i).join(' · ');
      return { p: words ? L(`groups of ${k}`, `from ${n} people`, 'how many groups?') : L(`${n} people, pick ${k}`, 'how many ways?'), ans,
        why: `With order: ${chain.replace(/·/g, '×')} = ${top}. Each group was counted ${k}! = ${fct(k)} times.`,
        traps: T(ans, [top, 'order_counted'], [top / k, 'wrong_denominator'], [four ? U.C(n, 3) : U.C(n, 2), 'stopped_early']),
        steps: [
          { p: L(`${chain} = ?`), ans: N(top), note: `${top} if order mattered`, _v: { k: 'arith' } },
          { p: L(`${top} ÷ ${k}! = ?`), ans, note: `${k}! = ${fct(k)} orders of the same group`, _v: { k: 'arith' } }],
        _v: { k: 'comb' } };
    } },
  ]);

  const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
  R('br.dice_sum', [
    { tier: 1, gen() {   // six possible answers by nature (whitelisted in the checks)
      const n = ri(2, 12), k = WAYS[n], ans = N(k / 36);
      return { p: L('two dice', `P(sum = ${n}) = ?`), fmt: 'fraction', ans,
        why: `36 equal pairs. Sum ${n}: ${Array.from({ length: 6 }, (_, i) => i + 1).filter(a => n - a >= 1 && n - a <= 6).map(a => `${a}+${n - a}`).join(', ')}. So ${k}/36.`,
        traps: T(ans, [1 / 11, 'sums_equally_likely'], [k / 12, 'wrong_denominator'], [Math.ceil(k / 2) / 36, 'order_ignored'], [n / 36, 'copied_coefficient']), _v: { k: 'dice', tag: 'exact' } };
    } },
    { tier: 2, gen() {
      const ev = pick([
        ...[3, 4, 5, 6, 7, 8, 9, 10, 11].map(k => ['sum ≥ ' + k, (a, b) => a + b >= k]), ...[3, 4, 5, 6, 7, 8, 9, 10, 11].map(k => ['sum ≤ ' + k, (a, b) => a + b <= k]),
        ['a double', (a, b) => a === b], ['both even', (a, b) => a % 2 === 0 && b % 2 === 0], ['at least one 6', (a, b) => a === 6 || b === 6], ['product = 12', (a, b) => a * b === 12],
        ['sum is even', (a, b) => (a + b) % 2 === 0], ['both ' + gt + ' 4', (a, b) => a > 4 && b > 4], ['no 6 at all', (a, b) => a !== 6 && b !== 6], ['product = 6', (a, b) => a * b === 6], ['sum is 7 or 11', (a, b) => a + b === 7 || a + b === 11]]);
      let k = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (ev[1](a, b)) k++;
      const ans = N(k / 36);
      return { p: L('two dice', `P(${ev[0]}) = ?`), fmt: fq(ans), ans, why: `Count pairs out of 36${k > 18 ? ' (or 36 − the ' + (36 - k) + ' that fail)' : ''}: ${k}. So ${k}/36${gcd(k, 36) > 1 ? ' = ' + rt(k, 36) : ''}.`,
        traps: T(ans, [(36 - k) / 36, 'answered_complement'], [k <= 11 ? k / 12 : NaN, 'wrong_denominator'], [ev[0] === 'at least one 6' ? 12 / 36 : NaN, 'double_counted']), _v: { k: 'dice' } };
    } },
  ]);

  R('br.pa_nth', [
    { tier: 1, gen() {
      const a1 = ri(-5, 12), d = ri(2, 9), n = pick([10, 11, 15, 20, 21, 25, 30, 31, 41, 50, 51, 100, 101]), ans = N(a1 + (n - 1) * d);
      return { p: L([0, 1, 2, 3].map(i => num(a1 + i * d)).join(', ') + ', …', `${ord(n)} term = ?`), ans,
        why: `From the 1st term to the ${ord(n)} is ${n - 1} steps of ${d}, not ${n}: ${num(a1)} + ${n - 1} × ${d}.`,
        traps: T(ans, [a1 + n * d, 'off_by_one'], [n * d, 'dropped_constant'], [(n - 1) * d, 'dropped_constant'], [I((a1 + 3 * d) * n / 4), 'assumed_proportional']), _v: { k: 'pa' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['neg', 'which', 'd']);
      if (kind === 'neg') { const a1 = ri(5, 60), d = -ri(2, 9), n = ri(8, 31), ans = N(a1 + (n - 1) * d);
        return { p: L(`a<sub>1</sub> = ${a1}, d = ${num(d)}`, `a<sub>${n}</sub> = ?`), ans, why: `a<sub>n</sub> = a<sub>1</sub> + (n − 1)d = ${a1} + ${n - 1} × (${num(d)}).`,
          traps: T(ans, [a1 + n * d, 'off_by_one'], [a1 - (n - 1) * d, 'sign_flip'], [n * d, 'dropped_constant']), _v: { k: 'pa' } }; }
      if (kind === 'which') { const a1 = ri(1, 12), d = ri(2, 9), n = ri(8, 40), ans = N(n);
        return { p: L([0, 1, 2].map(i => num(a1 + i * d)).join(', ') + ', …', `which term is ${a1 + (n - 1) * d}?`), ans, why: `Steps from ${a1}: (${a1 + (n - 1) * d} − ${a1}) ÷ ${d} = ${n - 1}. The term number is one more than the number of steps.`,
          traps: T(ans, [n - 1, 'off_by_one'], [I((a1 + (n - 1) * d) / d), 'dropped_constant']), _v: { k: 'pa' } }; }
      const d = nz(-6, 9), i = ri(2, 6), j = i + ri(2, 6), a1 = ri(-9, 20), ans = N(d);
      return { p: L(`a<sub>${i}</sub> = ${num(a1 + (i - 1) * d)}, a<sub>${j}</sub> = ${num(a1 + (j - 1) * d)}`, 'd = ?'), ans, why: `From term ${i} to term ${j} is ${j - i} steps, and the value moved ${num((j - i) * d)}: ${num((j - i) * d)} ÷ ${j - i}.`,
        traps: T(ans, [(j - i) * d, 'diff_not_rate'], [-d, 'sign_flip'], [I((j - i) * d / j), 'off_by_one']), _v: { k: 'pa' } };
    } },
    { tier: 3, gen() {
      if (coin()) { const d = nz(-5, 8), i = ri(3, 6), j = i + ri(2, 5), n = j + ri(5, 30), a1 = ri(-9, 20), a = k => a1 + (k - 1) * d, ans = N(a(n));
        return { p: L(`a<sub>${i}</sub> = ${num(a(i))}, a<sub>${j}</sub> = ${num(a(j))}`, `a<sub>${n}</sub> = ?`), ans, why: `d = ${num(a(j) - a(i))} ÷ ${j - i} = ${num(d)}. From term ${j} to term ${n} is ${n - j} more steps: ${num(a(j))} + ${n - j} × ${pn(d)}.`,
          traps: T(ans, [a(j) + n * d, 'off_by_one'], [a(j) + (n - j) * (a(j) - a(i)), 'diff_not_rate'], [d, 'stopped_early']), _v: { k: 'pa' } }; }
      const a1 = ri(1, 9), d = ri(1, 6), n = pick([10, 20, 30, 40, 50, 100, 12, 15, 25]), last = a1 + (n - 1) * d, ans = N(n * (a1 + last) / 2);
      return { p: L(`${a1} + ${a1 + d} + ${a1 + 2 * d} + … + ${last}`, `sum of ${n} terms = ?`), ans, why: `Pair first with last: ${a1} + ${last} = ${a1 + last}, and so does every pair: ${n} × ${a1 + last} ÷ 2.`,
        traps: T(ans, [n * (a1 + last), 'forgot_halve'], [n * last, 'last_term_only'], [(n - 1) * (a1 + last) / 2, 'off_by_one']), _v: { k: 'pa_sum' } };
    } },
  ]);

  const LOGS = [[2, 10], [3, 5], [4, 4], [5, 4], [10, 6], [6, 3], [7, 3]];
  const lg = (b, arg) => `log<sub>${b}</sub> ${arg}`;
  R('br.log_def', [
    { tier: 1, gen() {
      const [b, emax] = pick(LOGS), e = ri(coin(0.1) ? 1 : 2, emax), v = Math.pow(b, e);
      if (coin(0.6)) { const ans = N(e);
        return { p: L(lg(b, v) + ' = ?'), ans, why: `It asks: ${b} to what power makes ${v}? ${b}^${e} = ${v}. A log IS a power.`,
          traps: T(ans, [v / b, 'power_as_product'], [v, 'copied_coefficient'], [Number.isInteger(Math.sqrt(v)) ? Math.sqrt(v) : NaN, 'forgot_root']), _v: { k: 'log' } }; }
      const ans = N(v);
      return { p: L(lg(b, 'x') + ' = ' + e, 'x = ?'), ans, why: `Read it as a power: ${b} to the ${e} is x. ${b}^${e} = ${v}.`,
        traps: T(ans, [b * e, 'power_as_product'], [Math.pow(e, b) < 1e6 ? Math.pow(e, b) : NaN, 'base_exponent_swapped']), _v: { k: 'log' } };
    } },
    { tier: 2, gen() {
      const kind = pick(['neg', 'frac', 'zero', 'base']);
      if (kind === 'neg') { const [b, emax] = pick([[2, 5], [3, 3], [5, 2], [10, 3], [4, 2]]), e = ri(1, emax), v = Math.pow(b, e), dec = b === 10 && coin(), ans = N(-e);
        return { p: L(lg(b, dec ? num(1 / v) : frac(1, v)) + ' = ?'), ans, why: `1/${v} is ${b}^(−${e}): "one over" is a negative power. So the log is −${e}.`,
          traps: T(ans, [e, 'sign_flip'], [1 / e, 'ratio_upside_down'], [-v, 'copied_coefficient']), _v: { k: 'log' } }; }
      if (kind === 'frac') { const [b, v, n, d] = pick([[4, 2, 1, 2], [9, 3, 1, 2], [8, 2, 1, 3], [27, 3, 1, 3], [4, 8, 3, 2], [9, 27, 3, 2], [8, 4, 2, 3], [27, 9, 2, 3], [16, 8, 3, 4], [25, 5, 1, 2], [16, 2, 1, 4], [16, 4, 1, 2], [100, 10, 1, 2], [8, 16, 4, 3], [32, 2, 1, 5], [32, 4, 2, 5], [4, 32, 5, 2], [25, 125, 3, 2]]), ans = N(n / d);
        return { p: L(lg(b, v) + ' = ?'), ans, fmt: 'fraction', why: `Same small base for both: ${b}^(${n}/${d}) = ${v}, so the log is ${rt(n, d)}.`,
          traps: T(ans, [d / n, 'ratio_upside_down'], [v / b, 'power_as_product'], [b / v, 'power_as_product']), _v: { k: 'log' } }; }
      if (kind === 'zero') { const b = ri(2, 12), k = ri(2, 30), one1 = coin(), ans = N(one1 ? k + 1 : k);
        return { p: L(`${k} + ${lg(b, one1 ? b : 1)} = ?`), ans, why: one1 ? `${b}¹ = ${b}, so the log is 1.` : `${b}⁰ = 1, so the log of 1 is 0, in any base.`,
          traps: T(ans, [one1 ? k : k + 1, 'zero_power_keeps_base'], [one1 ? k + b : k + b, 'copied_coefficient']), _v: { k: 'log' } }; }
      const [b, emax] = pick([[2, 6], [3, 4], [4, 3], [5, 3], [10, 4], [6, 2], [7, 2], [8, 2], [9, 2], [11, 2], [12, 2]]), e = ri(2, emax), v = Math.pow(b, e), ans = N(b);
      return { p: L(`log<sub>b</sub> ${v} = ${e}`, 'b = ?'), ans, why: `As a power: b^${e} = ${v}. Which number, used ${e} times in a product, makes ${v}? ${b}.`,
        traps: T(ans, [v / e, 'power_as_product'], [e, 'copied_coefficient']), _v: { k: 'log' } };
    } },
    { tier: 3, gen() {
      const [b, emax] = pick([[2, 6], [3, 4], [5, 3], [10, 4]]), p = ri(1, emax), q = till(() => ri(1, emax), q => q !== p), kind = pick(['sum', 'diff', 'pow', 'xy']);
      const P = Math.pow(b, p), Q = Math.pow(b, q);
      if (kind === 'sum') { const ans = N(p + q);
        return { p: L(`${lg(b, P)} + ${lg(b, Q)}`, '= ?'), ans, why: `Each log is a power: ${p} and ${q}. Add them (same as the log of ${P} × ${Q}).`,
          traps: T(ans, [p * q, 'multiplied_exponents'], [Math.log(P + Q) / Math.log(b), 'fn_splits_over_plus']), _v: { k: 'log' } }; }
      if (kind === 'diff') { const ans = N(p - q);
        return { p: L(`${lg(b, P)} − ${lg(b, Q)}`, '= ?'), ans, why: `${p} − ${q}. Subtracting logs = dividing the numbers.`,
          traps: T(ans, [q - p, 'sign_flip'], [I(p / q), 'divided_exponents']), _v: { k: 'log' } }; }
      if (kind === 'pow') { const k = ri(2, 9), ans = N(k * p);
        return { p: L(`${lg(b, `(${sup(P, k)})`)} = ?`), ans, why: `${P} is ${b}^${p}, so ${P}^${k} is ${b}^${p * k}: the power comes out in front, ${k} × ${p}.`,
          traps: T(ans, [p + k, 'added_exponents'], [p, 'stopped_early'], [Math.pow(p, k) < 1e6 ? Math.pow(p, k) : NaN, 'power_tower']), _v: { k: 'log' } }; }
      const ans = N(p + q);
      return { p: L(`${lg(b, 'x')} = ${p}, ${lg(b, 'y')} = ${q}`, lg(b, '(xy)') + ' = ?'), ans, why: `x = ${b}^${p} and y = ${b}^${q}, so xy = ${b}^${p + q}: multiplying the numbers adds the logs.`,
        traps: T(ans, [p * q, 'multiplied_exponents']), _v: { k: 'log_xy' } };
    } },
  ]);

})(typeof window !== 'undefined' ? window : globalThis);
