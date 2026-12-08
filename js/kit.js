/* OUTPOST kit: number helpers, math formatting, and the skill/form registry.
   Everything else in the suite depends on this file and on nothing before it.
   Works in the browser (window.MP) and in Node (global.MP) so tools/selftest.js can load it. */
(function (root) {
  'use strict';
  const MP = root.MP = root.MP || {};

  /* ---------- randomness: everything goes through MP.rand so a link can seed a sortie ---------- */
  let rng = Math.random;
  MP.rand = () => rng();
  /* mulberry32: same seed → same sequence on every device */
  MP.seed = n => { let a = (Number(n) >>> 0) || 1; rng = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  MP.unseed = () => { rng = Math.random; };

  /* ---------- util ---------- */
  const ri = (a, b) => a + Math.floor(MP.rand() * (b - a + 1));
  const pick = arr => arr[Math.floor(MP.rand() * arr.length)];
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(MP.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const nz = (a, b) => { let v = 0; while (v === 0) v = ri(a, b); return v; };
  const gcd = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { [a, b] = [b, a % b]; } return a; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  /* round to dp decimals, killing float dust and negative zero */
  const round = (x, dp) => { const k = Math.pow(10, dp === undefined ? 4 : dp); const v = Math.round((x + Number.EPSILON * Math.sign(x)) * k) / k; return v === 0 ? 0 : v; };
  const fact = n => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
  const C = (n, r) => Math.round(fact(n) / (fact(r) * fact(n - r)));
  /* pick `n` distinct values produced by make(), giving up after many tries */
  const distinct = (n, make, key) => { const out = [], seen = new Set(); let guard = 0; while (out.length < n && guard++ < 400) { const v = make(); const k = key ? key(v) : String(v); if (!seen.has(k)) { seen.add(k); out.push(v); } } return out; };
  const median = arr => { if (!arr.length) return NaN; const s = arr.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  MP.util = { ri, pick, shuffle, nz, gcd, clamp, round, fact, C, distinct, median, esc };

  /* ---------- fmt: every function returns an HTML string ---------- */
  /* a number as text: at most 4 decimals, no trailing zeros, a real minus sign, never "−0" */
  const num = x => { if (typeof x !== 'number') return String(x).replace(/-/g, '−'); const v = round(x, 4); return String(v).replace('-', '−'); };
  const neg = x => num(x);
  const pn = x => (x < 0 ? '(' + num(x) + ')' : num(x));
  /* " + 3" / " − 3" / "" for a trailing constant */
  const signed = c => (c > 0 ? ' + ' + num(c) : c < 0 ? ' − ' + num(-c) : '');
  /* one polynomial-style expression from [coefficient, symbol] terms, e.g. terms([[1,'x²'],[-5,'x'],[6,'']]) → "x² − 5x + 6" */
  const terms = list => {
    let s = '';
    for (const [k, v] of list) {
      if (!k) continue;
      const m = Math.abs(k), body = (v && m === 1 ? '' : num(m)) + v;
      s += (k < 0 ? (s ? ' − ' : '−') : (s ? ' + ' : '')) + body;
    }
    return s || '0';
  };
  const poly = (a, b, c, v) => { v = v || 'x'; return terms([[a, v + '²'], [b, v], [c, '']]); };
  const lin = (m, b, v) => terms([[m, v || 'x'], [b, '']]);
  /* factor for root r: (x − r); r = 0 gives plain x */
  const fac = (r, v) => { v = v || 'x'; return r === 0 ? v : r > 0 ? '(' + v + ' − ' + num(r) + ')' : '(' + v + ' + ' + num(-r) + ')'; };
  const frac = (n, d) => '<span class="frac"><span>' + n + '</span><span>' + d + '</span></span>';
  const sup = (b, e) => b + '<sup>' + (typeof e === 'number' ? num(e) : e) + '</sup>';
  /* money with two decimals only when needed: R$5, R$2.50 */
  const money = (x, cur) => { const v = round(x, 2); return (cur === undefined ? 'R$' : cur) + (Number.isInteger(v) ? String(v) : v.toFixed(2)); };
  /* reduced fraction as plain text "3/5" (or an integer) */
  const ratio = (n, d) => { const g = gcd(n, d) || 1; let a = n / g, b = d / g; if (b < 0) { a = -a; b = -b; } return b === 1 ? num(a) : num(a) + '/' + b; };
  const pt = (x, y) => '(' + num(x) + ', ' + num(y) + ')';
  MP.fmt = { num, neg, pn, signed, terms, poly, lin, fac, frac, sup, money, ratio, pt };

  /* ---------- registry ---------- */
  const FORMS = ['reflex', 'brief', 'claim'];
  const DOMS = ['alg', 'adv', 'psd', 'geo', 'br'];
  const KINDS = ['fact', 'proc', 'setup', 'meaning'];
  MP.FORMS = FORMS; MP.DOMS = DOMS;
  MP.DOM_NAMES = { alg: 'Algebra', adv: 'Advanced math', psd: 'Data & percent', geo: 'Geometry & trig', br: 'Brazil extras' };
  /* share of the Digital SAT math section per domain; used to weight what gets introduced */
  MP.BLUEPRINT = { alg: 0.35, adv: 0.35, psd: 0.15, geo: 0.15, br: 0 };
  MP.skills = {};
  const order = [];

  MP.skill = function (meta) {
    if (!meta || !/^[a-z]+\.[a-z0-9_]+$/.test(meta.id || '')) throw new Error('skill id must look like "alg.slope_2pt": ' + (meta && meta.id));
    if (MP.skills[meta.id]) throw new Error('duplicate skill id ' + meta.id);
    if (!DOMS.includes(meta.dom)) throw new Error(meta.id + ': dom must be one of ' + DOMS.join(', '));
    if (!KINDS.includes(meta.kind)) throw new Error(meta.id + ': kind must be one of ' + KINDS.join(', '));
    const s = Object.assign({ stage: 1, fresh: false, needs: [], tip: '', exams: 'S', notation: false, prio: 0 }, meta);
    s.forms = { reflex: [], brief: [], claim: [] };
    MP.skills[s.id] = s; order.push(s.id);
    return s;
  };

  MP.addForms = function (id, form, list) {
    const s = MP.skills[id];
    if (!s) throw new Error('addForms: unknown skill ' + id);
    if (!FORMS.includes(form)) throw new Error('addForms: unknown form ' + form);
    for (const f of list) {
      if (typeof f.gen !== 'function') throw new Error(id + '/' + form + ': each form needs gen()');
      s.forms[form].push({ tier: f.tier || 1, boss: !!f.boss, gen: f.gen });
    }
  };

  MP.skillList = () => order.map(id => MP.skills[id]);
  /* glob match for mission links: "alg.*" or an exact id */
  MP.matchId = (pattern, id) => pattern === id || (pattern.endsWith('*') && id.startsWith(pattern.slice(0, -1)));
})(typeof window !== 'undefined' ? window : globalThis);
