/* OUTPOST expr: the Rig's engine. Reads what the tile tray can produce, runs it, and judges it.
   Pure JS, no DOM, no eval / new Function. Loads in the browser (window.MP) and in Node. Needs kit.js.

   ============================== API (MP.expr) ==============================
   INPUT. Wherever a "line" is expected you may pass
     - a token array, one tile per element:  ['fee', '+', 'rate', 'x', '=', 'total']   (numbers may be numbers or strings)
     - a string:                              'fee + rate*x = total'
     - an AST that parse() returned.
   Tokens: chip names / variable symbols (identifiers), numbers, + - * / ^ ( ), relations = <= >= < >.
   The display glyphs × · ÷ − ≤ ≥ are read as * * / - <= >=.
   Adjacent operands multiply: `rate x`, `3 x`, `2 ( x + 6 )`, `( a ) ( b )`, `fee rate`.
   Precedence: ^ (right-assoc) > unary minus > * / and implicit × (same level, left to right) > + −.
     So `a / 2 x` is (a ÷ 2)·x and `-x^2` is −(x²). Unary minus is allowed at the start, after ( , after a relation
     and after * / ^ ; `+ −` and `− −` are reported as two operators in a row.

   parse(line) → AST | {error, code, at}
       AST nodes: {t:'num',v} {t:'var',name} {t:'neg',a} {t:'bin',op:'+|-|*|/|^',a,b} {t:'rel',op:'=|<=|>=|<|>',a,b}
       error: a sentence a player can act on; code: 'empty'|'char'|'unclosed'|'unopened'|'empty_brackets'|
       'two_ops'|'nothing_after'|'nothing_before'|'two_rels'; at: index of the offending tile (array input) or
       character (string input).  Never throws.
   names(line)            → sorted array of the identifiers used ([] on a parse error)
   evaluate(ast, env)     → number (NaN if a name is missing from env); for a relation → true/false (with float tolerance)
   calc(line, env)        → parse + evaluate in one go; NaN on a parse error
   solveFor(lines, vars, env) → what the rig outputs when it runs. vars: ['x'] or ['a','c']; env: chip values.
       {sol:{x:15}, linear:true}                  unique solution of a linear system (any number of lines)
       {sol:{x:4}, roots:[-3,4], linear:false}    nonlinear: every root found in ±1e6 (1 unknown: bracketed search;
                                                  2 unknowns: Newton from many starts). sol = smallest positive root, else the first
       {none:true}                                no solution (linear: proven; nonlinear: none found)
       {all:true}                                 an identity: true for every value
       {many:true}                                infinitely many, but not everything (dependent pair, or too few lines)
       {boundary:7.5, dir:'le'|'ge', strict:bool, sol:{x:7.5}}   one inequality in one unknown: x ≤ 7.5 ('le') or x ≥ 7.5 ('ge');
                                                  strict = it was < or >. May also return {all} / {none}.
       {error:'…'}                                parse error, or a shape the rig cannot run (inequality with 2 unknowns)
   passSolve(brief, playerLines) → the pass rule of SPEC 4.3 for kind:'solve'
       playerLines: an array of lines, one per rail. A flat array of single tiles (['fee','+','rate','x','=','total'])
       is read as ONE line, so both passSolve(b, tokens) and passSolve(b, [tokensRail1, tokensRail2]) work.
       → {ok, caseIndex, solved, kind, reason, decoys, line?, at?, strict?}
         ok        true only if all 3 cases pass
         caseIndex first failing case (0..2); null when ok
         solved    what HIS rig outputs for that case, e.g. {x:13.4} or {a:20,c:10}: feed it to brief.check(brief.cases[caseIndex], solved).
                   null when there is no value to tell a story with (identity, no solution, unpinned, parse error, an =
                   where a ≤ belongs): show `reason` instead.
         kind      'ok' | 'wrong' | 'identity' | 'no_solution' | 'unpinned' | 'direction' | 'parse'
                   ('unpinned' also covers a nonlinear rig that fits the right value AND another positive one:
                   then `solved` is that other value)
         reason    one plain sentence, always present when !ok (the fallback when solved is null)
         decoys    decoy chips he used (same as usesDecoy)
       Equations: a case passes when every line holds at case.sol and the solution is pinned (±1 on any unknown breaks a
       line; lines independent). Any equivalent arrangement passes; it is judged numerically, never by form.
       Inequality briefs (the reference model has ≤ ≥ < >; one line, one unknown; case.sol is the whole-number answer,
       i.e. the largest / smallest whole number allowed): a case passes when direction and boundary both match the
       reference and his whole-number answer equals case.sol (so `<` for "at most" fails only in a case where the limit is
       hit exactly: kind 'direction', strict:true). `a <= b` and `b >= a` are the same thing. On a direction error
       `solved` is a whole number his rig allows and the brief does not.
   equiv(a, b, envs)      → true when a and b are amounts (no relation) with the same finite value at every env
   sameAmount(brief, a, b) → equiv over the brief's 3 cases, at case.sol and 3 other values of the unknowns
                            (the Rig's helper lines: an in-between amount judged by value, never by form)
   passModel(brief, playerExpr) → the pass rule for kind:'model'
       playerExpr: the right-hand side only; a leading `V ( t ) =` or `V =` (brief.target.fn / .var) is tolerated.
       → {ok, caseIndex, solved, kind, reason, decoys, sample?}
         solved = {[input letter]: its value, …, out: his value, want: reference value} at the first failing sample
         (null if his rig gives no number there). `sample` is that very sample (the same object the brief holds).
       Inputs: modelVars(brief) → ['t'], or ['P','L'] when target.vars lists several input letters.
       Samples: samplesOf(brief, i) → cases[i].samples if present, else target.samples. A sample is a number (one
       input) or an array aligned with target.vars ([30, 8] means P = 30, L = 8).
       sampleEnv(brief, i, sample) → the env to evaluate at that sample (chips of case i + the input letters).
   A rail may contain: chips that have a tile (every chip except those with tile:false), the unknown / input
   letters, and numbers. Naming a text-only chip is reported as kind 'parse' ("… is not a tile on this rig").
   usesDecoy(brief, playerLines) → ['tip', …]  decoy chips that appear in his lines
   pretty(line, opts?) → HTML string with proper glyphs (× ÷ − ≤ ≥, superscripts), tile order kept exactly as built.
       opts.brief (+ opts.caseIndex, default 0): chip names are shown as the chip labels (R$5, 15%, twice).
       opts.plain:true → plain text, no tags (for the WhatsApp report and the log).
   ascii(line)            → canonical plain string 'fee + rate*x = total' (round-trips through parse; for the log)
   chipLabel(def, value, caseIndex, where?) → how a chip is written in the text, or on its tile with where = 'tile'
   group(s)               → s with every number of 1,000 and up written with commas (display only)
   fmtValue(value, fmt)   → a value for the player: 'R$' → "R$67.50"; any other fmt is a suffix written as given
                            (' km' → "21 km", '%' → "35%"); no fmt → the bare number (for asks.opts[i].fmt)
   fillText(brief, caseIndex, wrap?) → brief.text with every {chip} replaced by its label, or by wrap(name, label, def)
   splitText(text)        → {body, question}: the last sentence is the question / instruction (the bold one)
   caseEnv(brief, caseIndex) → {chipName: value} for that case (chips only: no sol, no samples)
   same(a, b)             → float-tolerant equality used throughout
   =========================================================================== */
(function (root) {
  'use strict';
  const MP = root.MP = root.MP || {};

  /* ------------------------------------------------------------------ lexer */
  const RELS = { '=': '=', '==': '=', '<=': '<=', '>=': '>=', '≤': '<=', '⩽': '<=', '≥': '>=', '⩾': '>=', '<': '<', '>': '>' };
  const OPS = { '+': '+', '-': '-', '*': '*', '/': '/', '^': '^', '×': '*', '·': '*', '⋅': '*', '∙': '*', '÷': '/', '−': '-', '–': '-', '—': '-', '∶': '/' };
  const GLYPH = { '*': '×', '/': '÷', '-': '−', '+': '+', '^': '^', '<=': '≤', '>=': '≥', '=': '=', '<': '<', '>': '>', '(': '(', ')': ')' };
  const glyph = t => (t.k === 'num' ? String(t.v) : GLYPH[t.v] || String(t.v));

  /* → array of {k:'num'|'id'|'op'|'('|')'|'rel', v, at} or {error} */
  function lex(input) {
    const out = [];
    const scan = (s, atOf) => {
      s = String(s);
      let i = 0;
      while (i < s.length) {
        const ch = s[i];
        if (/\s/.test(ch)) { i++; continue; }
        const rest = s.slice(i);
        let m;
        if ((m = /^(\d+\.?\d*|\.\d+)/.exec(rest))) { out.push({ k: 'num', v: Number(m[1]), at: atOf(i) }); i += m[1].length; continue; }
        if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest))) { out.push({ k: 'id', v: m[0], at: atOf(i) }); i += m[0].length; continue; }
        if ((m = /^(<=|>=|==)/.exec(rest))) { out.push({ k: 'rel', v: RELS[m[1]], at: atOf(i) }); i += 2; continue; }
        if (RELS[ch]) { out.push({ k: 'rel', v: RELS[ch], at: atOf(i) }); i++; continue; }
        if (OPS[ch]) { out.push({ k: 'op', v: OPS[ch], at: atOf(i) }); i++; continue; }
        if (ch === '(' || ch === ')') { out.push({ k: ch, v: ch, at: atOf(i) }); i++; continue; }
        return { error: 'the rig cannot read "' + ch + '"', code: 'char', at: atOf(i) };
      }
      return null;
    };
    if (Array.isArray(input)) {
      for (let idx = 0; idx < input.length; idx++) {
        const el = input[idx];
        if (typeof el === 'number') {
          if (!isFinite(el)) return { error: 'one of the tiles is not a number', code: 'char', at: idx };
          out.push({ k: 'num', v: el, at: idx });
          continue;
        }
        const e = scan(el == null ? '' : el, () => idx);
        if (e) return e;
      }
    } else {
      const e = scan(input == null ? '' : input, i => i);
      if (e) return e;
    }
    return out;
  }

  /* ----------------------------------------------------------------- parser */
  function parse(input) {
    if (input && typeof input === 'object' && !Array.isArray(input)) return input.t || input.error ? input : { error: 'the rail is empty', code: 'empty', at: 0 };
    const T = lex(input);
    if (T.error) return T;
    if (!T.length) return { error: 'the rail is empty', code: 'empty', at: 0 };
    let p = 0;
    const peek = () => T[p];
    const fail = (code, msg, tok) => { throw { parseError: { error: msg, code, at: tok ? tok.at : (T[T.length - 1].at) } }; };
    const isOp = (t, list) => !!t && t.k === 'op' && list.indexOf(t.v) >= 0;
    const startsOperand = t => !!t && (t.k === 'num' || t.k === 'id' || t.k === '(');

    /* `after` = the operator / bracket / relation just before, for the error messages */
    function atom(after) {
      const t = peek();
      if (!t) {
        if (after && after.k === '(') fail('unclosed', 'a bracket is not closed', after);
        fail('nothing_after', after ? 'nothing after the ' + glyph(after) : 'the rail is empty', after);
      }
      if (t.k === 'num') { p++; return { t: 'num', v: t.v }; }
      if (t.k === 'id') { p++; return { t: 'var', name: t.v }; }
      if (t.k === '(') {
        p++;
        if (peek() && peek().k === ')') fail('empty_brackets', 'empty brackets ( ): put something inside or remove them', t);
        const e = expr(t);
        if (!peek() || peek().k !== ')') fail('unclosed', 'a bracket is not closed', t);
        p++;
        return e;
      }
      if (t.k === ')') {
        if (!after) fail('unopened', 'a ) has no ( to match', t);
        if (after.k === '(') fail('empty_brackets', 'empty brackets ( ): put something inside or remove them', t);
        fail('nothing_after', 'nothing after the ' + glyph(after), after);
      }
      if (t.k === 'op') {
        if (after && after.k === 'op') fail('two_ops', 'two operators in a row: ' + glyph(after) + ' ' + glyph(t), t);
        if (after && after.k === '(') fail('nothing_before', 'nothing between the ( and the ' + glyph(t), t);
        if (after && after.k === 'rel') fail('nothing_before', 'the ' + glyph(t) + ' right after the ' + glyph(after) + ' has nothing in front of it', t);
        fail('nothing_before', 'the line starts with ' + glyph(t) + ': something has to come before it', t);
      }
      /* a relation where a value should be */
      if (after && after.k === 'rel') fail('two_rels', 'only one = (or ≤ ≥) per line', t);
      if (after) fail('nothing_after', 'nothing after the ' + glyph(after), after);
      fail('nothing_before', 'nothing before the ' + glyph(t), t);
    }
    function power(after) {
      const a = atom(after);
      if (isOp(peek(), '^')) { const o = T[p++]; return { t: 'bin', op: '^', a, b: unary(o) }; }
      return a;
    }
    function unary(after) {
      const t = peek();
      if (isOp(t, '-')) {
        if (isOp(after, '+-')) fail('two_ops', 'two operators in a row: ' + glyph(after) + ' ' + glyph(t), t);
        p++;
        return { t: 'neg', a: unary(t) };
      }
      return power(after);
    }
    function term(after) {
      let a = unary(after);
      for (;;) {
        const t = peek();
        if (isOp(t, '*/')) { p++; a = { t: 'bin', op: t.v, a, b: unary(t) }; }
        else if (startsOperand(t)) a = { t: 'bin', op: '*', a, b: power(null), implicit: true };
        else break;
      }
      return a;
    }
    function expr(after) {
      let a = term(after);
      while (isOp(peek(), '+-')) { const o = T[p++]; a = { t: 'bin', op: o.v, a, b: term(o) }; }
      return a;
    }
    try {
      const a = expr(null);
      let t = peek();
      if (!t) return a;
      if (t.k === ')') fail('unopened', 'a ) has no ( to match', t);
      if (t.k !== 'rel') fail('char', 'the rig cannot read this line', t);
      p++;
      const b = expr(t);
      const u = peek();
      if (u) {
        if (u.k === 'rel') fail('two_rels', 'only one = (or ≤ ≥) per line', u);
        if (u.k === ')') fail('unopened', 'a ) has no ( to match', u);
        fail('char', 'the rig cannot read this line', u);
      }
      return { t: 'rel', op: t.v, a, b };
    } catch (e) {
      if (e && e.parseError) return e.parseError;
      return { error: 'the rig cannot read this line', code: 'char', at: 0 };
    }
  }

  function names(line) {
    const ast = parse(line), seen = {};
    if (!ast || ast.error) return [];
    (function walk(n) { if (!n) return; if (n.t === 'var') seen[n.name] = 1; walk(n.a); walk(n.b); })(ast);
    return Object.keys(seen).sort();
  }

  /* ------------------------------------------------------------- evaluation */
  const TOL = 1e-9;
  const same = (a, b) => a === b || Math.abs(a - b) <= TOL * Math.max(1, Math.abs(a), Math.abs(b));
  const near = (a, b) => a === b || Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  /* kill float dust: 15.000000000000002 → 15, −0 → 0 */
  const clean = x => { if (!isFinite(x)) return x; const v = Number(x.toPrecision(12)); return v === 0 ? 0 : v; };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  /* each AST node is compiled once into two closures: v(env) = its value, m(env) = the size of the terms being
     added up inside it (not of the result), which is the yardstick for "is this residual really zero?" */
  const COMPILED = new WeakMap(), SIDES = new WeakMap();
  const NOPE = { v: () => NaN, m: () => NaN };
  function compile(n) {
    if (!n || typeof n !== 'object') return NOPE;
    let c = COMPILED.get(n);
    if (c) return c;
    c = NOPE;
    if (n.t === 'num') { const k = n.v, a = Math.abs(k); c = { v: () => k, m: () => a }; }
    else if (n.t === 'var') { const name = n.name, v = e => { const x = e[name]; return typeof x === 'number' ? x : NaN; }; c = { v, m: e => Math.abs(v(e)) }; }
    else if (n.t === 'neg') { const a = compile(n.a); c = { v: e => -a.v(e), m: a.m }; }
    else if (n.t === 'bin') {
      const a = compile(n.a), b = compile(n.b);
      if (n.op === '+') c = { v: e => a.v(e) + b.v(e), m: e => a.m(e) + b.m(e) };
      else if (n.op === '-') c = { v: e => a.v(e) - b.v(e), m: e => a.m(e) + b.m(e) };
      else if (n.op === '*') c = { v: e => a.v(e) * b.v(e), m: e => a.m(e) * b.m(e) };
      else if (n.op === '/') c = { v: e => a.v(e) / b.v(e), m: e => a.m(e) / Math.abs(b.v(e)) };
      else if (n.op === '^') { const v = e => Math.pow(a.v(e), b.v(e)); c = { v, m: e => Math.abs(v(e)) }; }
    }
    COMPILED.set(n, c);
    return c;
  }
  const val = (n, env) => compile(n).v(env);
  const mag = (n, env) => compile(n).m(env);
  /* residual (left − right) of a relation and the scale to judge it by */
  function resid(eq, env) {
    let c = SIDES.get(eq);
    if (!c) { c = { a: compile(eq.a), b: compile(eq.b) }; SIDES.set(eq, c); }
    return { r: c.a.v(env) - c.b.v(env), s: c.a.m(env) + c.b.m(env) };
  }
  function holds(eq, env, tol) {
    const g = resid(eq, env);
    if (!isFinite(g.r) || !isFinite(g.s)) return false;
    const e = (tol || TOL) * g.s;
    switch (eq.op) {
      case '=': return Math.abs(g.r) <= e;
      case '<=': return g.r <= e;
      case '>=': return g.r >= -e;
      case '<': return g.r < -e;
      case '>': return g.r > e;
    }
    return false;
  }
  function evaluate(ast, env) {
    if (!ast || ast.error || !ast.t) return NaN;
    if (ast.t === 'rel') return holds(ast, env || {});
    return val(ast, env || {});
  }
  function calc(line, env) { const ast = parse(line); return ast.error || ast.t === 'rel' ? NaN : val(ast, env || {}); }

  /* ----------------------------------------------------------------- solver */
  const withVars = (env, vars, pt) => { const e = Object.assign({}, env); for (let i = 0; i < vars.length; i++) e[vars[i]] = pt[i]; return e; };
  const BASE = [1.37, 2.71, 0.83, 3.19];
  const PROBES = [[-2.3, 5.1, 7.7, -1.9], [11.9, -3.7, 0.41, 6.3], [47.3, 23.9, -8.6, 14.2], [0.29, 0.57, 2.3, -0.7], [-131.7, 211.3, 97.1, 55.5]];

  /* is the residual of eq a straight line in vars? → {c:[…], c0, s} with residual = Σ c·x + c0, or null */
  function linearise(eq, vars, env) {
    const m = vars.length;
    const g = pt => resid(eq, withVars(env, vars, pt));
    const base = BASE.slice(0, m), g0 = g(base);
    if (!isFinite(g0.r) || !isFinite(g0.s)) return null;
    const c = [];
    let s = g0.s;
    for (let i = 0; i < m; i++) {
      const pt = base.slice(); pt[i] += 1;
      const gi = g(pt);
      if (!isFinite(gi.r) || !isFinite(gi.s)) return null;
      c.push(gi.r - g0.r); s = Math.max(s, gi.s);
    }
    let c0 = g0.r;
    for (let i = 0; i < m; i++) c0 -= c[i] * base[i];
    for (const q of PROBES) {
      const pt = q.slice(0, m), gq = g(pt);
      if (!isFinite(gq.r) || !isFinite(gq.s)) return null;
      let pred = c0;
      for (let i = 0; i < m; i++) pred += c[i] * pt[i];
      if (Math.abs(gq.r - pred) > 1e-7 * Math.max(gq.s, s, 1e-300)) return null;
    }
    for (let i = 0; i < m; i++) if (Math.abs(c[i]) <= 1e-10 * s) c[i] = 0;
    if (Math.abs(c0) <= 1e-10 * s) c0 = 0;
    return { c, c0, s };
  }

  /* Gauss–Jordan on rows Σ c·x = k. → {sol:[…]} | {none} | {all} | {many} */
  function gauss(rows, m) {
    const A = rows.map(r => {
      const mx = Math.max.apply(null, r.c.map(Math.abs));
      return mx > 0 ? { c: r.c.map(v => v / mx), k: r.k / mx, s: r.s / mx } : { c: r.c.slice(), k: r.k, s: r.s };
    });
    let rank = 0;
    const piv = [];
    for (let col = 0; col < m && rank < A.length; col++) {
      let best = rank;
      for (let i = rank + 1; i < A.length; i++) if (Math.abs(A[i].c[col]) > Math.abs(A[best].c[col])) best = i;
      if (Math.abs(A[best].c[col]) < 1e-9) continue;
      const tmp = A[rank]; A[rank] = A[best]; A[best] = tmp;
      const P = A[rank];
      for (let i = 0; i < A.length; i++) {
        if (i === rank) continue;
        const f = A[i].c[col] / P.c[col];
        if (!f) continue;
        for (let j = 0; j < m; j++) { A[i].c[j] -= f * P.c[j]; if (Math.abs(A[i].c[j]) < 1e-9) A[i].c[j] = 0; }
        A[i].c[col] = 0; A[i].k -= f * P.k; A[i].s += Math.abs(f) * P.s;
      }
      piv.push(col); rank++;
    }
    for (let i = rank; i < A.length; i++) if (Math.abs(A[i].k) > 1e-8 * Math.max(A[i].s, 1e-300)) return { none: true };
    if (rank < m) return rank === 0 ? { all: true } : { many: true };
    const sol = new Array(m);
    for (let r = 0; r < rank; r++) sol[piv[r]] = A[r].k / A[r].c[piv[r]];
    return { sol };
  }

  /* sample points for the 1-unknown root search: every 1/4 up to ±200, then log-spaced (1.7% steps) out to ±1e6 */
  const GRID = (function () {
    const pos = [];
    for (let k = 1; k <= 800; k++) pos.push(k * 0.25);
    for (let k = 1; k <= 500; k++) pos.push(200 * Math.pow(10, k * 3.7 / 500));
    return pos.map(v => -v).reverse().concat([0], pos);
  })();

  /* all roots of one nonlinear equation in one unknown → {roots:[…]} | {all:true} */
  function roots1(eq, v, env) {
    const e = Object.assign({}, env);
    const g = x => { e[v] = x; return resid(eq, e); };
    const zero = q => isFinite(q.r) && isFinite(q.s) && Math.abs(q.r) <= 1e-9 * q.s;
    const found = [];
    const add = x => {
      let c = clean(x);
      if (!zero(g(c))) c = x;
      for (const digits of [0, 1, 2, 3, 4, 6]) {     // prefer the tidy neighbour when it is an exact root
        const k = Math.pow(10, digits), t = Math.round(c * k) / k;
        if (Math.abs(t - c) <= 1e-8 * Math.max(1, Math.abs(c)) && zero(g(t))) { c = t === 0 ? 0 : t; break; }
      }
      if (!found.some(f => near(f, c))) found.push(c);
    };
    let px = null, pr = null, finite = 0, zeros = 0;
    for (const x of GRID) {
      const q = g(x);
      if (!isFinite(q.r) || !isFinite(q.s)) continue;
      finite++;
      if (zero(q)) { zeros++; add(x); px = x; pr = 0; continue; }
      if (pr !== null && pr !== 0 && (pr < 0) !== (q.r < 0)) {
        let lo = px, hi = x, flo = pr, ok = true;
        for (let it = 0; it < 200 && hi - lo > 1e-14 * Math.max(1, Math.abs(lo), Math.abs(hi)); it++) {
          const mid = (lo + hi) / 2, qm = g(mid);
          if (!isFinite(qm.r)) { ok = false; break; }
          if (qm.r === 0) { lo = hi = mid; break; }
          if ((qm.r < 0) === (flo < 0)) { lo = mid; flo = qm.r; } else hi = mid;
        }
        const mid = (lo + hi) / 2, qm = g(mid);
        if (ok && isFinite(qm.r) && isFinite(qm.s) && Math.abs(qm.r) <= 1e-7 * qm.s) add(mid);   // rejects jumps through a pole
      }
      px = x; pr = q.r;
    }
    if (finite >= 20 && zeros === finite) return { all: true };
    found.sort((a, b) => a - b);
    return { roots: found };
  }

  /* numeric Jacobian (rows = lines) at a point */
  function jacobian(eqs, vars, env, pt) {
    return eqs.map(eq => vars.map((_, i) => {
      const h = 1e-5 * Math.max(1, Math.abs(pt[i])), a = pt.slice(), b = pt.slice();
      a[i] += h; b[i] -= h;
      return (resid(eq, withVars(env, vars, a)).r - resid(eq, withVars(env, vars, b)).r) / (2 * h);
    }));
  }
  function rankOf(M, m) {
    const A = M.map(r => { const mx = Math.max.apply(null, r.map(Math.abs)); return mx > 0 && isFinite(mx) ? r.map(v => v / mx) : r.map(() => 0); });
    let rank = 0;
    for (let col = 0; col < m && rank < A.length; col++) {
      let best = rank;
      for (let i = rank + 1; i < A.length; i++) if (Math.abs(A[i][col]) > Math.abs(A[best][col])) best = i;
      if (Math.abs(A[best][col]) < 1e-6) continue;
      const tmp = A[rank]; A[rank] = A[best]; A[best] = tmp;
      for (let i = rank + 1; i < A.length; i++) { const f = A[i][col] / A[rank][col]; for (let j = 0; j < m; j++) A[i][j] -= f * A[rank][j]; }
      rank++;
    }
    return rank;
  }

  /* Newton from many starts for a square nonlinear system → array of solutions (each an array) */
  function newtonAll(eqs, vars, env) {
    const m = vars.length, sols = [], e = Object.assign({}, env);
    const put = pt => { for (let i = 0; i < m; i++) e[vars[i]] = pt[i]; return e; };
    const F = pt => { put(pt); return eqs.map(eq => resid(eq, e)); };
    const zero = f => f.every(q => isFinite(q.r) && isFinite(q.s) && Math.abs(q.r) <= 1e-9 * q.s);
    const seeds = [1, 10, 100, 0.5, 1000, -5];
    const starts = [];
    for (const a of seeds) for (const b of seeds) starts.push(vars.map((_, i) => (i % 2 ? b : a)));
    for (const st of starts) {
      let x = st.slice(), ok = false, last = Infinity, worse = 0;
      for (let it = 0; it < 40; it++) {
        const f = F(x);
        if (f.some(q => !isFinite(q.r))) break;
        if (zero(f)) { ok = true; break; }
        const size = f.reduce((t, q) => t + Math.abs(q.r) / Math.max(q.s, 1e-300), 0);
        if (size >= last) { if (++worse > 6) break; } else worse = 0;      // going nowhere: try the next start
        last = Math.min(last, size);
        const J = eqs.map(() => new Array(m));
        for (let i = 0; i < m; i++) {
          const h = 1e-5 * Math.max(1, Math.abs(x[i])), keep = x[i];
          x[i] = keep + h; const fp = F(x);
          x[i] = keep - h; const fm = F(x);
          x[i] = keep;
          for (let r = 0; r < eqs.length; r++) J[r][i] = (fp[r].r - fm[r].r) / (2 * h);
        }
        const step = gauss(J.map((row, i) => ({ c: row, k: -f[i].r, s: Math.max(f[i].s, 1e-300) })), m);
        if (!step.sol || step.sol.some(d => !isFinite(d))) break;
        x = x.map((v, i) => v + step.sol[i]);
        if (x.some(v => !isFinite(v) || Math.abs(v) > 1e9)) break;
      }
      if (!ok) continue;
      const tidy = x.map(clean), snap = tidy.map(v => { const t = Math.round(v * 1e6) / 1e6; return t === 0 ? 0 : t; });
      const best = zero(F(snap)) ? snap : tidy;
      if (!sols.some(q => q.every((v, i) => near(v, best[i])))) sols.push(best);
    }
    return sols;
  }

  const toObj = (vars, arr) => { const o = {}; vars.forEach((v, i) => { o[v] = clean(arr[i]); }); return o; };
  const pickRoot = list => { const pos = list.filter(r => r > 0); return pos.length ? Math.min.apply(null, pos) : list[0]; };

  function parseAll(lines) {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const ast = parse(lines[i]);
      if (ast.error) return { error: ast.error, code: ast.code, at: ast.at, line: i };
      if (ast.t !== 'rel') return { error: 'this line needs an = (or ≤ ≥) to say something', code: 'no_rel', at: 0, line: i };
      out.push(ast);
    }
    return out;
  }

  function solveIneq(eq, v, env) {
    const truthAt = x => holds(eq, withVars(env, [v], [x]));
    const lin = linearise(eq, [v], env);
    const strict = eq.op === '<' || eq.op === '>', less = eq.op === '<=' || eq.op === '<';
    if (lin) {
      const a = lin.c[0];
      if (a === 0) return truthAt(BASE[0]) ? { all: true } : { none: true };
      const b = clean(-lin.c0 / a);
      return { boundary: b, dir: (less === (a > 0)) ? 'le' : 'ge', strict, sol: toObj([v], [b]) };
    }
    const rs = roots1({ t: 'rel', op: '=', a: eq.a, b: eq.b }, v, env);
    if (rs.all) return strict ? { none: true } : { all: true };
    if (!rs.roots.length) return truthAt(BASE[0]) && truthAt(47.3) ? { all: true } : { none: true };
    const b = pickRoot(rs.roots), d = 1e-4 * Math.max(1, Math.abs(b));
    const lo = truthAt(b - d), hi = truthAt(b + d);
    if (lo && hi) return { all: true };
    if (!lo && !hi) return { none: true };
    return { boundary: b, dir: lo ? 'le' : 'ge', strict, sol: toObj([v], [b]), roots: rs.roots };
  }

  function solveFor(lines, vars, env) {
    lines = toLines(lines);
    vars = typeof vars === 'string' ? [vars] : (vars || []);
    env = env || {};
    const eqs = parseAll(lines);
    if (eqs.error) return eqs;
    if (!eqs.length) return { error: 'the rail is empty' };
    if (!vars.length) return { error: 'no unknown to solve for' };
    const m = vars.length;
    if (eqs.some(q => q.op !== '=')) {
      if (eqs.length !== 1 || m !== 1) return { error: 'the rig can run one inequality in one unknown' };
      return solveIneq(eqs[0], vars[0], env);
    }
    const lins = eqs.map(q => linearise(q, vars, env));
    if (lins.every(Boolean)) {
      const g = gauss(lins.map(l => ({ c: l.c, k: -l.c0, s: l.s })), m);
      if (g.sol) return { sol: toObj(vars, g.sol), linear: true };
      g.linear = true;
      return g;
    }
    if (m === 1) {
      const v = vars[0];
      let all = true, list = null;
      for (const q of eqs) {
        const rs = roots1(q, v, env);
        if (rs.all) continue;
        all = false;
        list = list === null ? rs.roots : list.filter(r => rs.roots.some(t => near(r, t)));
      }
      if (all) return { all: true, linear: false };
      if (!list.length) return { none: true, linear: false };
      return { sol: toObj([v], [pickRoot(list)]), roots: list, linear: false };
    }
    if (eqs.length < m) return { many: true, linear: false };
    const sols = newtonAll(eqs.slice(0, m), vars, env).filter(s => eqs.every(q => holds(q, withVars(env, vars, s), 1e-7)));
    if (!sols.length) return { none: true, linear: false };
    if (rankOf(jacobian(eqs, vars, env, sols[0]), m) < m) return { many: true, linear: false };
    const posi = sols.filter(s => s.every(x => x > 0));
    return { sol: toObj(vars, (posi.length ? posi : sols)[0]), roots: sols.map(s => toObj(vars, s)), linear: false };
  }

  /* ----------------------------------------------------------- brief helpers */
  const N = x => MP.fmt.num(MP.util.round(x, 4));
  function caseEnv(brief, i) {
    const c = (brief.cases || [])[i] || {}, env = {};
    for (const k of Object.keys(brief.chips || {})) if (typeof c[k] === 'number') env[k] = c[k];
    return env;
  }
  /* numbers of 1,000 and up are written with commas, as the SAT prints them: "R$6,165", "10,000 mAh". Display only:
     nothing that is parsed back ever goes through this (tiles carry tokens, not text; answers.js reads "1,234" anyway). */
  const group = s => String(s).replace(/\d+(\.\d+)?/g, (m, dec) => { const int = dec ? m.slice(0, -dec.length) : m; return int.length >= 4 ? int.replace(/\B(?=(\d{3})+$)/g, ',') + (dec || '') : m; });
  /* where = 'text' (default: the story) or 'tile' (the tray, a rail, a sum): a number word ("three times", "5th",
     "doubles") is a word in the story and its plain number on a tile, so the rail reads as maths: 5x − 8 = 7 */
  function chipLabel(def, value, caseIndex, where) {
    def = def || {};
    const word = (Array.isArray(def.words) && def.words[caseIndex || 0] != null) || def.word != null;
    if (word && where === 'tile' && typeof value === 'number') return group(MP.fmt.num(value));
    if (Array.isArray(def.words) && def.words[caseIndex || 0] != null) return String(def.words[caseIndex || 0]);
    if (def.word != null) return String(def.word);
    if (def.fmt === 'R$') return group(MP.fmt.money(value));
    if (def.fmt === '%') return MP.fmt.num(MP.util.round(value * 100, 4)) + '%';
    return group(MP.fmt.num(value));
  }
  function fillText(brief, caseIndex, wrap) {
    const i = caseIndex || 0, c = brief.cases[i];
    return String(brief.text).replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (all, name) => {
      const def = brief.chips[name];
      if (!def) return all;
      const label = chipLabel(def, c[name], i);
      return wrap ? wrap(name, label, def) : label;
    });
  }
  function splitText(text) {
    const s = String(text).trim(), cut = Math.max(s.lastIndexOf('. ', s.length - 2), s.lastIndexOf('? ', s.length - 2), s.lastIndexOf('! ', s.length - 2));
    return cut < 0 ? { body: '', question: s } : { body: s.slice(0, cut + 1), question: s.slice(cut + 2) };
  }

  /* a single token line (['fee','+',…]) as opposed to an array of lines: it has a bare relation tile in it */
  function isTokenLine(arr) {
    return arr.length > 0 && arr.every(el => {
      if (typeof el === 'number') return true;
      if (typeof el !== 'string') return false;
      const t = lex(el);
      return !t.error && t.length <= 1;
    });
  }
  function toLines(playerLines) {
    if (playerLines == null) return [];
    if (typeof playerLines === 'string') return [playerLines];
    if (!Array.isArray(playerLines)) return [playerLines];
    return isTokenLine(playerLines) ? [playerLines] : playerLines;
  }

  /* the names a rail may contain: every chip that has a tile (not the text-only ones), plus the given symbols */
  function tileNames(brief, syms) {
    const known = {};
    for (const k of Object.keys(brief.chips || {})) if (brief.chips[k].tile !== false) known[k] = 1;
    syms.forEach(v => { known[v] = 1; });
    return known;
  }
  function notATile(brief, name) {
    const def = (brief.chips || {})[name];
    if (def && def.tile === false) return 'The ' + chipLabel(def, brief.cases[0][name], 0) + ' in the text is not a tile on this rig: use the tiles in the tray.';
    return '"' + name + '" is not a tile on this rig.';
  }
  /* kind:'model' helpers. Input letters, the sample points of a case, and the env for one sample point */
  function modelVars(brief) { const tg = brief.target || {}; return Array.isArray(tg.vars) && tg.vars.length ? tg.vars.slice() : [tg.var]; }
  function samplesOf(brief, i) { const c = (brief.cases || [])[i] || {}; return c.samples || (brief.target || {}).samples || [0, 1, 2, 5]; }
  function sampleEnv(brief, i, sample) {
    const env = caseEnv(brief, i), vars = modelVars(brief), pt = Array.isArray(sample) ? sample : [sample];
    vars.forEach((v, k) => { env[v] = pt[k]; });
    return env;
  }
  /* a value for display: 'R$' → money; any other fmt is a suffix written as given (' km', '%', ' tickets'); none → bare */
  function fmtValue(value, fmt) {
    if (typeof value !== 'number' || !isFinite(value)) return '—';
    if (fmt === 'R$') return (value < 0 ? '−' : '') + group(MP.fmt.money(Math.abs(value)));
    return group(MP.fmt.num(MP.util.round(value, fmt ? 2 : 4))) + (fmt || '');
  }

  function usesDecoy(brief, playerLines) {
    const used = {};
    for (const line of toLines(playerLines)) for (const n of names(line)) used[n] = 1;
    return Object.keys(brief.chips || {}).filter(k => brief.chips[k].decoy && used[k]);
  }

  /* SPEC rule: ±1 on any unknown breaks a line, and the lines are independent at sol */
  function pinned(eqs, vars, env, sol) {
    const at = vars.map(v => sol[v]);
    for (let i = 0; i < vars.length; i++) for (const d of [1, -1]) {
      const pt = at.slice(); pt[i] += d;
      const e = withVars(env, vars, pt);
      if (eqs.every(q => holds(q, e, 1e-7))) return false;
    }
    return vars.length < 2 || rankOf(jacobian(eqs, vars, env, at), vars.length) >= vars.length;
  }

  const listVars = vars => vars.length === 1 ? vars[0] : vars.slice(0, -1).join(', ') + ' and ' + vars[vars.length - 1];
  const showSol = (vars, s) => vars.map(v => v + ' = ' + N(s[v])).join(', ');

  function judgeEquations(eqs, vars, env, sol) {
    const res = solveFor(eqs, vars, env), who = listVars(vars);
    const missing = vars.filter(v => !eqs.some(q => names(q).indexOf(v) >= 0));
    if (res.error) return { ok: false, kind: 'parse', solved: null, reason: res.error };
    if (res.all) return { ok: false, kind: 'identity', solved: null, reason: missing.length === vars.length ? 'There is no ' + who + ' in your rig, so it has nothing to find.' : 'Your equation is true for every value of ' + who + ', so it cannot pick one out.' };
    if (res.many) return { ok: false, kind: 'unpinned', solved: null, reason: missing.length ? 'Your rig never mentions ' + listVars(missing) + ', so it cannot pin it down.' : eqs.length < vars.length ? 'One line cannot pin down ' + vars.length + ' unknowns: the rig needs ' + vars.length + ' lines.' : 'Your lines say the same thing twice, so many pairs of ' + who + ' fit. The rig needs a second, different fact.' };
    if (res.linear) {
      if (res.none) return { ok: false, kind: 'no_solution', solved: null, reason: missing.length === vars.length ? 'There is no ' + who + ' in your rig, and the numbers alone do not balance.' : 'No value of ' + who + ' makes your ' + (eqs.length > 1 ? 'lines' : 'equation') + ' true with these numbers.' };
      if (vars.every(v => near(res.sol[v], sol[v]))) return { ok: true };
      return { ok: false, kind: 'wrong', solved: res.sol, reason: 'With these numbers your rig gives ' + showSol(vars, res.sol) + ', which does not fit the brief.' };
    }
    /* nonlinear arrangement: apply the SPEC rule directly at the reference solution */
    const envS = withVars(env, vars, vars.map(v => sol[v]));
    const hit = eqs.every(q => holds(q, envS, 1e-7)) || (res.roots || []).some(r => vars.every(v => near(typeof r === 'number' ? r : r[v], sol[v])));
    if (hit) {
      if (!pinned(eqs, vars, env, sol)) return { ok: false, kind: 'unpinned', solved: null, reason: 'Your rig does not pin ' + who + ' down: nearby values fit it just as well.' };
      /* stricter than ±1: a rig that also fits some other positive value has not picked one out
         (extra roots that are zero or negative are outside every story here and are ignored) */
      const asObj = r => (typeof r === 'number' ? toObj(vars, [r]) : r);
      const other = (res.roots || []).map(asObj).filter(r => !vars.every(v => near(r[v], sol[v])) && vars.every(v => r[v] > 0))[0];
      if (!other) return { ok: true };
      return { ok: false, kind: 'unpinned', solved: other, reason: 'Your rig fits more than one answer (' + showSol(vars, other) + ' works too), so it cannot pick one out.' };
    }
    if (res.none) return { ok: false, kind: 'no_solution', solved: null, reason: 'The rig found no value of ' + who + ' that makes your ' + (eqs.length > 1 ? 'lines' : 'equation') + ' true.' };
    return { ok: false, kind: 'wrong', solved: res.sol, reason: 'With these numbers your rig gives ' + showSol(vars, res.sol) + ', which does not fit the brief.' };
  }

  /* whole-number answer of x ≤ b / x ≥ b */
  function wholeAnswer(q) {
    const b = q.boundary, isInt = near(b, Math.round(b)), r = Math.round(b);
    if (q.dir === 'le') return isInt ? (q.strict ? r - 1 : r) : Math.floor(b);
    return isInt ? (q.strict ? r + 1 : r) : Math.ceil(b);
  }

  function judgeInequality(refEq, eq, v, env, sol) {
    const ref = solveIneq(refEq, v, env);
    if (ref.boundary === undefined) return { ok: false, kind: 'parse', solved: null, reason: 'This brief cannot be run as an inequality.' };
    const want = sol && typeof sol[v] === 'number' ? sol[v] : wholeAnswer(ref);
    const limitWord = ref.dir === 'le' ? 'largest' : 'smallest';
    if (eq.op === '=') return { ok: false, kind: 'direction', solved: null, reason: 'An = pins one exact value. This brief sets a limit: the rig needs ≤ or ≥.' };
    const his = solveIneq(eq, v, env);
    if (his.error) return { ok: false, kind: 'parse', solved: null, reason: his.error };
    if (his.all) return { ok: false, kind: 'identity', solved: null, reason: names(eq).indexOf(v) < 0 ? 'There is no ' + v + ' in your rig, so it has nothing to find.' : 'Your rig allows every value of ' + v + ': it sets no limit at all.' };
    if (his.none) return { ok: false, kind: 'no_solution', solved: null, reason: names(eq).indexOf(v) < 0 ? 'There is no ' + v + ' in your rig, and the numbers alone do not fit.' : 'No value of ' + v + ' is allowed by your rig with these numbers.' };
    const mine = wholeAnswer(his);
    if (his.dir !== ref.dir) {
      /* a whole number his rig lets through that the brief does not */
      const witness = ref.dir === 'le' ? Math.max(want + 1, mine) : Math.min(want - 1, mine);
      return { ok: false, kind: 'direction', solved: toObj([v], [witness]), reason: 'Your rig allows every ' + v + ' ' + (his.dir === 'ge' ? 'from ' + N(his.boundary) + ' up' : 'up to ' + N(his.boundary)) + ': the sign points the wrong way, so there is no ' + limitWord + ' value.' };
    }
    if (!near(his.boundary, ref.boundary)) {
      return { ok: false, kind: 'wrong', solved: mine === want ? null : toObj([v], [mine]), reason: 'Your rig puts the limit at ' + v + ' ' + (his.dir === 'le' ? '≤' : '≥') + ' ' + N(his.boundary) + ', which does not fit the brief.' };
    }
    if (mine !== want) {
      return { ok: false, kind: 'direction', strict: true, solved: toObj([v], [mine]), reason: his.strict ? 'Your rig stops just short of ' + N(ref.boundary) + ', but the brief allows the limit itself: use ≤ or ≥, not < or >.' : 'Your rig allows the limit ' + N(ref.boundary) + ' itself, but the brief does not: use < or >, not ≤ or ≥.' };
    }
    return { ok: true };
  }

  function passSolve(brief, playerLines) {
    const lines = toLines(playerLines), decoys = usesDecoy(brief, lines);
    const fail = (o, i) => Object.assign({ ok: false, caseIndex: i, solved: null, kind: 'wrong', reason: '', decoys }, o);
    const vars = (brief.vars || []).map(v => v.sym);
    if (!lines.length) return fail({ kind: 'parse', reason: 'The rail is empty.', line: 0, at: 0 }, 0);
    const eqs = parseAll(lines);
    if (eqs.error) return fail({ kind: 'parse', reason: (lines.length > 1 ? 'Line ' + (eqs.line + 1) + ': ' : '') + eqs.error + '.', line: eqs.line, at: eqs.at }, 0);
    const known = tileNames(brief, vars);
    for (let i = 0; i < eqs.length; i++) {
      const bad = names(eqs[i]).filter(n => !has(known, n));
      if (bad.length) return fail({ kind: 'parse', reason: notATile(brief, bad[0]), line: i, at: 0 }, 0);
    }
    const ref = parseAll(brief.model || []);
    if (ref.error || !ref.length) return fail({ kind: 'parse', reason: 'This brief has no reference model.' }, 0);
    const ineq = ref.some(q => q.op !== '=');
    for (let i = 0; i < brief.cases.length; i++) {
      const env = caseEnv(brief, i), sol = brief.cases[i].sol || {};
      let j;
      if (ineq) {
        if (eqs.length !== 1 || vars.length !== 1) return fail({ kind: 'parse', reason: 'This rig takes one line with one unknown.' }, i);
        j = judgeInequality(ref[0], eqs[0], vars[0], env, sol);
      } else if (eqs.some(q => q.op !== '=')) {
        j = { ok: false, kind: 'direction', solved: null, reason: 'A ≤ or ≥ sets a limit. This brief pins down one exact value: the rig needs an =.' };
      } else j = judgeEquations(eqs, vars, env, sol);
      if (!j.ok) return fail(j, i);
    }
    return { ok: true, caseIndex: null, solved: null, kind: 'ok', reason: '', decoys };
  }

  function passModel(brief, playerExpr) {
    const tg = brief.target || {}, vars = modelVars(brief), who = listVars(vars);
    let line = playerExpr;
    if (Array.isArray(line) && line.length === 1 && (Array.isArray(line[0]) || (typeof line[0] === 'string' && /[\s=*+\-\/^()]/.test(line[0].trim()) && line[0].trim().length > 1))) line = line[0];
    const decoys = usesDecoy(brief, [line]);
    const fail = (o, i) => Object.assign({ ok: false, caseIndex: i, solved: null, kind: 'wrong', reason: '', decoys }, o);
    const T = lex(line);
    if (T.error) return fail({ kind: 'parse', reason: T.error + '.', at: T.at }, 0);
    /* tolerate a leading  V ( t ) =  or  V =  */
    let toks = T;
    const ri = T.findIndex(t => t.k === 'rel');
    if (ri >= 0) {
      const head = T.slice(0, ri).map(t => t.k === 'id' ? t.v : t.k).join(' ');
      const fn = tg.fn || '';
      if (T[ri].v === '=' && fn && ((vars.length === 1 && head === fn + ' ( ' + vars[0] + ' )') || head === fn)) toks = T.slice(ri + 1);
      else return fail({ kind: 'parse', reason: 'Build only the right-hand side: the rig already starts with ' + (fn ? fn + '(' + vars.join(', ') + ') =' : 'the =') + '.', at: T[ri].at }, 0);
    }
    const ast = parse(toks.map(t => t.v));
    if (ast.error) return fail({ kind: 'parse', reason: ast.error + '.', at: ast.at === undefined ? 0 : (toks[ast.at] || toks[toks.length - 1] || { at: 0 }).at }, 0);
    if (ast.t === 'rel') return fail({ kind: 'parse', reason: 'only one = per line: the rig already has it.', at: T[ri].at }, 0);
    const ref = parse(tg.expr);
    if (ref.error || ref.t === 'rel') return fail({ kind: 'parse', reason: 'This brief has no reference model.' }, 0);
    const known = tileNames(brief, vars), used = names(ast);
    const bad = used.filter(n => !has(known, n));
    if (bad.length) return fail({ kind: 'parse', reason: notATile(brief, bad[0]) }, 0);
    const noVar = !vars.some(v => used.indexOf(v) >= 0);
    for (let i = 0; i < brief.cases.length; i++) {
      for (const s of samplesOf(brief, i)) {
        const env = sampleEnv(brief, i, s), at = vars.map(v => v + ' = ' + N(env[v])).join(', ');
        const want = val(ref, env), out = val(ast, env), sc = mag(ref, env) + mag(ast, env);
        if (isFinite(out) && Math.abs(out - want) <= 1e-9 * Math.max(sc, 1e-300)) continue;
        const solved = isFinite(out) ? { out: clean(out), want: clean(want) } : null;
        if (solved) vars.forEach(v => { solved[v] = env[v]; });
        return fail({ kind: 'wrong', solved, sample: s,
          reason: !isFinite(out) ? 'At ' + at + ' your rig gives no usable number (it divides by zero, or the number explodes).'
            : noVar ? 'There is no ' + who + ' in your rig, so it gives ' + N(out) + ' whatever ' + who + ' is.'
              : 'At ' + at + ' your rig gives ' + N(out) + '; it should give ' + N(want) + '.' }, i);
      }
    }
    return { ok: true, caseIndex: null, solved: null, kind: 'ok', reason: '', decoys };
  }

  /* ---------------------------------------------------- helper lines (the Rig's in-between amounts) */
  /* two amounts (no relation in either) that agree at every env given: judged by value, never by form */
  function equiv(a, b, envs) {
    const A = parse(a), Bq = parse(b);
    if (A.error || Bq.error || A.t === 'rel' || Bq.t === 'rel' || !envs || !envs.length) return false;
    return envs.every(env => { const x = val(A, env), y = val(Bq, env); return isFinite(x) && isFinite(y) && near(x, y); });
  }
  /* a helper line against a brief's step: the same amount in all 3 cases, at the answer and at 3 other values of the
     unknowns. So 3x + 9, 9 + 3x and 3·x + 9 all pass; 3(x + 9) does not. */
  function sameAmount(brief, a, b) {
    const syms = (brief.vars || []).map(v => v.sym), envs = [];
    (brief.cases || []).forEach((c, i) => {
      const env = caseEnv(brief, i);
      envs.push(Object.assign({}, env, c.sol || {}));
      PROBES.slice(0, 3).forEach(pt => envs.push(withVars(env, syms, pt)));
    });
    return equiv(a, b, envs);
  }

  /* ----------------------------------------------------------------- display */
  const esc = s => MP.util.esc(s);
  function ascii(line) {
    const T = lex(line);
    if (T.error) return Array.isArray(line) ? line.join(' ') : String(line);
    let s = '';
    T.forEach((t, i) => {
      const prev = T[i - 1], unary = t.k === 'op' && t.v === '-' && (!prev || prev.k === 'op' || prev.k === '(' || prev.k === 'rel');
      if (t.k === 'rel') s += ' ' + t.v + ' ';
      else if (t.k === 'op') s += unary ? '-' : (t.v === '+' || t.v === '-') ? ' ' + t.v + ' ' : t.v;
      else if (t.k === ')') s += ')';
      else { if (prev && (prev.k === 'num' || prev.k === 'id' || prev.k === ')')) s += ' '; s += t.k === '(' ? '(' : String(t.v); }
    });
    return s.trim();
  }

  function pretty(line, opts) {
    opts = opts || {};
    const T = lex(line);
    if (T.error) return esc(Array.isArray(line) ? line.join(' ') : String(line));
    const plain = !!opts.plain, brief = opts.brief, ci = opts.caseIndex || 0;
    const chips = (brief && brief.chips) || {}, cs = brief && brief.cases && brief.cases[ci];
    const out = s => (plain ? s : esc(s));
    const atomText = t => {
      if (t.k === 'num') return group(MP.fmt.num(t.v));
      if (cs && has(chips, t.v) && typeof cs[t.v] === 'number') return out(chipLabel(chips[t.v], cs[t.v], ci, 'tile'));
      const isVar = brief ? !has(chips, t.v) : t.v.length === 1;
      return plain || !isVar ? out(t.v) : '<i>' + esc(t.v) + '</i>';
    };
    const looksNumber = s => /^[\d.,]+$/.test(s);
    function render(i, j) {
      let s = '', prevEnd = null;      // prevEnd: null | 'num' | 'word' | ')'
      for (let k = i; k < j; k++) {
        const t = T[k];
        if (t.k === 'num' || t.k === 'id') {
          const txt = atomText(t), simpleVar = t.k === 'id' && !(cs && has(chips, t.v));
          if (prevEnd) s += (simpleVar && (prevEnd === 'num' || prevEnd === ')')) ? '' : ' · ';
          s += txt;
          prevEnd = t.k === 'num' || looksNumber(txt) ? 'num' : simpleVar ? 'var' : 'word';
        } else if (t.k === '(') {
          if (prevEnd) s += prevEnd === 'word' ? ' · ' : '';
          s += '('; prevEnd = null;
        } else if (t.k === ')') { s += ')'; prevEnd = ')'; }
        else if (t.k === 'rel') { s += ' ' + out(GLYPH[t.v]) + ' '; prevEnd = null; }
        else if (t.v === '^' && !plain) {
          /* the exponent: one atom, a signed atom, or a whole bracket */
          let a = k + 1, b = a;
          if (T[b] && T[b].k === 'op' && T[b].v === '-') b++;
          if (T[b] && T[b].k === '(') { let depth = 0; for (; b < j; b++) { if (T[b].k === '(') depth++; else if (T[b].k === ')' && --depth === 0) break; } b++; }
          else if (T[b] && (T[b].k === 'num' || T[b].k === 'id')) b++;
          if (b > a && b <= j) {
            const whole = T[a].k === '(' && T[b - 1].k === ')';
            s += '<sup>' + (whole ? render(a + 1, b - 1) : render(a, b)) + '</sup>';
            k = b - 1; prevEnd = ')';
          } else { s += ' ^ '; prevEnd = null; }
        } else {
          const unary = t.v === '-' && !prevEnd;
          s += unary ? '−' : (t.v === '^' ? '^' : ' ' + GLYPH[t.v] + ' ');
          prevEnd = null;
        }
      }
      return s;
    }
    return render(0, T.length).replace(/\s+/g, ' ').trim();
  }

  MP.expr = { parse, names, evaluate, calc, solveFor, passSolve, passModel, usesDecoy, pretty, ascii, chipLabel, group, fillText, splitText, caseEnv, modelVars, samplesOf, sampleEnv, fmtValue, same, equiv, sameAmount };
})(typeof window !== 'undefined' ? window : globalThis);
