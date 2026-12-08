/* OUTPOST answers: one parser and one checker for every typed answer in the suite.
   Rules (the SAT grid-in rules, a little friendlier on formatting):
   - Integers must be exact ("5", "5.0", "10/2" all pass for 5).
   - A fraction passes if it equals the answer; it does not have to be simplified. Mixed numbers are rejected.
   - A decimal for a terminating answer (0.85, 2.5) must be exact.
   - A decimal for a non-terminating answer (2/3) must be the answer rounded or truncated, with at least
     3 decimal places or at least 5 characters: 0.667, 0.666, .6667, 13.33 pass; 0.67, 0.7, 1.33 fail.
   - Accepted dressing: a real minus sign or dash, a trailing % or π, a leading R$ or $, a leading "x =" or "=",
     brackets around the whole thing "(−3)", a leading +, "1÷2", a mixed number "1 1/2", a decimal comma ("2,5").
     "1,234" is tried both as 1234 and as 1.234.
   - Anything else ("3q", "3 5", "0x10", "1e1", "1/0", empty) is UNREADABLE, which is different from wrong:
     check() flags it with bad:true and games never charge for it. */
(function (root) {
  'use strict';
  const MP = root.MP = root.MP || {};
  const EPS = 1e-9;
  const same = (a, b) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));
  const isInt = v => same(v, Math.round(v));

  function clean(raw) {
    let s = String(raw == null ? '' : raw).normalize('NFKC').trim()
      .replace(/[\u2212\u2012-\u2015]/g, '-')   // minus sign and the dashes
      .replace(/[÷:]/g, '/')
      .replace(/^[a-zA-Zθ]?\s*=\s*/, '')        // "x = 3", "=3"
      .replace(/^(r\$|\$)\s*/i, '')
      .replace(/\s*(%|π|pi)$/i, '')
      .replace(/\s+/g, ' ').trim();
    const par = s.match(/^\((.*)\)$/); if (par) s = par[1].trim();   // "(-3)"
    s = s.replace(/\s*\/\s*/g, '/').replace(/^([+-])\s+/, '$1').replace(/^\+/, '');
    return s;                                    // any space left inside is meaningful ("1 1/2") or junk ("3 5")
  }

  /* one plain number string → {value, decimals, chars} or null */
  function plain(s) {
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const value = Number(s); if (!isFinite(value)) return null;
    const dot = s.indexOf('.');
    return { value, decimals: dot < 0 ? 0 : s.length - dot - 1, chars: s.replace('-', '').length };
  }

  /* parse a typed answer into candidate readings; [] if it is not a number */
  function parse(raw) {
    const s = clean(raw);
    if (!s) return [];
    const out = [];
    const mixed = s.match(/^(-?)(\d+) (\d+)\/(\d+)$/);          // "1 1/2"
    if (mixed) {
      const d = Number(mixed[4]);
      if (d !== 0) out.push({ kind: 'frac', value: (mixed[1] ? -1 : 1) * (Number(mixed[2]) + Number(mixed[3]) / d) });
      return out;
    }
    if (s.includes(' ')) return out;                              // "3 5": not a number, never charged as a wrong answer
    const fr = s.match(/^(-?(?:\d+\.?\d*|\.\d+))\/(-?(?:\d+\.?\d*|\.\d+))$/);
    if (fr) {
      const n = Number(fr[1]), d = Number(fr[2]);
      if (isFinite(n) && isFinite(d) && d !== 0) out.push({ kind: 'frac', value: n / d });
      return out;
    }
    if (s.includes(',') && !s.includes('.')) {
      if (/^-?\d{1,3}(,\d{3})+$/.test(s)) { const p = plain(s.replace(/,/g, '')); if (p) out.push(Object.assign({ kind: 'dec' }, p)); }
      if ((s.match(/,/g) || []).length === 1) { const p = plain(s.replace(',', '.')); if (p) out.push(Object.assign({ kind: 'dec' }, p)); }
      return out;
    }
    if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) { const p = plain(s.replace(/,/g, '')); if (p) out.push(Object.assign({ kind: 'dec' }, p)); return out; }
    const p = plain(s);
    if (p) out.push(Object.assign({ kind: 'dec' }, p));
    return out;
  }

  /* does v have a terminating decimal expansion of at most 4 places? */
  const terminates = v => same(v, Math.round(v * 1e4) / 1e4);

  function oneReading(v, r) {
    if (r.kind === 'frac') return same(r.value, v);
    if (isInt(v) || terminates(v)) return same(r.value, v);
    const d = r.decimals;
    if (d < 1 || !(d >= 3 || r.chars >= 5)) return false;
    const k = Math.pow(10, d), rounded = Math.round(v * k) / k, trunc = Math.trunc(v * k) / k;
    return same(r.value, rounded) || same(r.value, trunc);
  }

  /* does the typed string equal the number v? */
  function matchNum(v, raw) { return parse(raw).some(r => oneReading(v, r)); }

  /* split "3, -2" / "3 and -2" / "3;-2" into pieces (for whole-set answers typed in one go) */
  function splitList(raw) {
    return String(raw == null ? '' : raw).replace(/[−–—]/g, '-')
      .split(/\s*(?:;|\band\b|\bor\b|,\s+|\s+)\s*/i).map(s => s.trim()).filter(Boolean);
  }

  /* check(spec, raw) →
       num: {ok}
       any: {ok, idx}                      idx = which accepted value matched
       set: {ok, idx, all}                 a single value: ok if it matches a member (idx); a full list: all = true if every member is matched exactly once
     Grading is three-valued: when ok is false, `bad: true` means the input was not a readable number at all
     (a typo like "3q", "3 5", empty). Games must not charge for unreadable input; only for readable wrong answers. */
  function check(spec, raw) {
    if (!spec || raw == null || !String(raw).trim()) return { ok: false, bad: true, empty: true };
    if (spec.t === 'num') { const ok = matchNum(spec.v, raw); return ok ? { ok } : { ok, bad: !isNumber(raw) }; }
    if (spec.t === 'any') { const idx = spec.v.findIndex(v => matchNum(v, raw)); return idx >= 0 ? { ok: true, idx } : { ok: false, bad: !isNumber(raw) }; }
    if (spec.t === 'set') {
      const single = spec.v.findIndex(v => matchNum(v, raw));
      if (single >= 0) return { ok: true, idx: single, all: spec.v.length === 1 };
      let parts = splitList(raw);
      if (parts.length !== spec.v.length) parts = String(raw).replace(/[−–—]/g, '-').split(/[,;\s]+/).filter(Boolean);   // "7,-2" with no space
      if (parts.length === spec.v.length && parts.length > 1) {
        const left = spec.v.slice();
        if (parts.every(isNumber)) {
          for (const p of parts) { const i = left.findIndex(v => matchNum(v, p)); if (i < 0) return { ok: false, bad: false }; left.splice(i, 1); }
          return { ok: true, all: true };
        }
      }
      return { ok: false, bad: !isNumber(raw) };
    }
    throw new Error('unknown answer type ' + spec.t);
  }

  /* is the typed string a number at all? (lets a game ignore stray input instead of charging for it) */
  function isNumber(raw) { return parse(raw).length > 0; }

  /* which named trap, if any, did this wrong answer walk into? */
  function trap(item, raw) {
    if (!item || !item.traps) return null;
    const t = item.traps.find(t => matchNum(t.v, raw));
    return t ? t.err : null;
  }

  /* small fraction equal to v, for display: 0.6 → "3/5"; null if none with denominator ≤ 60 */
  function asFraction(v) {
    for (let d = 2; d <= 60; d++) { const n = v * d; if (same(n, Math.round(n))) return Math.round(n) + '/' + d; }
    return null;
  }
  function showNum(v) {
    const minus = s => String(s).replace('-', '−');
    if (isInt(v)) return minus(Math.round(v));
    if (terminates(v)) return minus(Math.round(v * 1e4) / 1e4);
    return minus(asFraction(v) || (Math.round(v * 1e4) / 1e4));
  }
  /* the answer as the player should see it; spec.show overrides */
  function show(spec) {
    if (spec.show) return spec.show;
    if (spec.t === 'num') return showNum(spec.v);
    if (spec.t === 'set') return spec.v.map(showNum).join(' and ');
    if (spec.t === 'any') return spec.v.map(showNum).join(' or ');
    return '';
  }

  MP.ans = { parse, check, matchNum, isNumber, trap, show, showNum, asFraction, splitList, same };
})(typeof window !== 'undefined' ? window : globalThis);
