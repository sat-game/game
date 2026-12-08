/* OUTPOST figs: exhibit renderers. Pure string builders: no DOM access, loads in Node and in the browser.
   Needs kit.js (MP.fmt, MP.util) before it.

   ================================ API ================================
   MP.fig.render(exhibit) → HTML string ('' for an unknown type). Every result is one root element
   <div class="fig fig-<type>">…</div>. Fields marked ? are optional. "html" fields may hold markup
   (<sup>, MP.fmt.frac …); SVG labels (graph / scatter / dot / triangle) are plain text.

     {type:'expr',   html, note?}                       one big centred expression (use <br> for several lines)
     {type:'text',   html, note?}                       a short story / statement
     {type:'work',   lines:[html…], title?, note?}      numbered worked solution. Each line is
                                                        <div class="fig-line" data-part="<index>">; index is 0-based and is
                                                        what a claim's locate.bad refers to. title = the task, not tappable.
     {type:'table',  head:[…], rows:[[…]…], caption?, rowHead?, note?}
                                                        cells are html strings or numbers; rowHead:true makes column 0 a header.
                                                        Body cells carry data-cell="<row>-<col>".
     {type:'twoway', rowLabels, colLabels, cells:[[…]…], rowTitle?, colTitle?, totals?, note?}
                                                        totals: true (computed from the cells) or {rows:[…], cols:[…], grand}.
                                                        A null cell or null total is drawn as a highlighted "?".
     {type:'graph',  x:[a,b], y:[a,b], curves?:[{fn, label?, from?, to?, dash?}], points?:[{x, y, label?, open?, pos?}],
                     xlabel?, ylabel?, xstep?, ystep?, equal?, note?}
                                                        fn is a JS function x → y (non-finite values break the curve).
                                                        Axes through 0 when 0 is inside the window, otherwise on the left /
                                                        bottom edge. xlabel / ylabel of ≤ 2 characters sit at the axis ends
                                                        (default "x", "y"); longer ones become axis titles.
                                                        pos: 'ne' | 'nw' | 'se' | 'sw' (label corner; default chosen automatically).
     {type:'scatter', pts:[[x,y]…], fit?:{m,b}, xlabel?, ylabel?, x?:[a,b], y?:[a,b], xstep?, ystep?, note?}
                                                        window and grid step are chosen from the data unless given.
     {type:'dot',    values:[…], values2?:[…], label?, label2?, axis?, min?, max?, step?, note?}
                                                        dot plot; the second set is stacked under the first on the same scale.
     {type:'pair',   given, a, b, note?}                the "given" on top, cards A and B side by side (data-part="a" / "b").
     {type:'fig',    svg, note?}                        raw svg (for example MP.fig.triangle) plus a note.

   MP.fig.triangle({p, q, labels:{h, v, c}, theta, flip, fit}) → SVG string of a right triangle.
     p = horizontal leg, q = vertical leg (lengths, used for the proportions only); labels: h = horizontal leg,
     v = vertical leg, c = hypotenuse; '' hides a label, '?' highlights that side. theta: 'B' marks the angle between
     the horizontal leg and the hypotenuse, 'T' the angle between the vertical leg and the hypotenuse, null = none.
     flip:true mirrors it (right angle on the left). viewBox 200 × 126, text 15 units high; set its size from CSS.
     fit:true crops the viewBox to the drawing (use it where space is tight, e.g. on a rock: the triangle then
     fills its box, but the aspect ratio varies from triangle to triangle).

   MP.fig.parallel({angle, labels:{1..8: text}, fit}) → SVG string: two parallel lines cut by a transversal.
     angle = the angle in degrees (not 90) at positions 2, 3, 6 and 7; the other four are 180 − angle.
     Positions: at the upper crossing 1 = above-left, 2 = above-right, 3 = below-left, 4 = below-right;
     at the lower crossing 5, 6, 7, 8 in the same order. Only the positions given in labels are drawn; '?' is highlighted.
     Each label hugs its crossing inside its own quadrant (long labels such as "(2x + 10)°" fit). viewBox 280 × 150.

   MP.fig.similar({angles:[A, B], k, labels:[{l, b, r}, {l, b, r}]}) → SVG string: two similar triangles side by side,
     the large one on the left and its copy scaled by k (0.4–0.8) on the right. A and B are the base angles in degrees;
     l, b, r label the left side, the base and the right side of each triangle ('' hides, '?' highlights).

   MP.fig.css   → default stylesheet for everything above; inject once: <style>${MP.fig.css}</style>.
   MP.fig.types → the list of exhibit types render() understands.

   ============================== COLOURS ==============================
   Every SVG stroke and text uses currentColor, so a figure takes the text colour of whatever it sits on
   (ink on a card, white on a rock). Accents come from classes; override the variables or the classes in a css file:
     --fig-ink   #f6f3ff  text and strokes of html exhibits (svg parts use currentColor)
     --fig-mute  #b9b2d6  notes, captions, line numbers
     --fig-line  #3a3160  table and card borders
     --fig-bg    #1d163a  halo behind svg labels so a curve never cuts through a number (set it to the surface colour)
     --fig-hl    #ffc531  .fig-hl     highlighted triangle side and its "?", "?" cells
     --fig-theta #ff8fa0  .fig-theta  angle arc and θ
     --fig-c0    #ffc531  .fig-c0     first curve / fit line / first dot set
     --fig-c1    #9fb0ff  .fig-c1     second curve / second dot set
     --fig-c2    #3ddc97  .fig-c2     third curve
   Other svg classes: .fig-grid .fig-axis .fig-tick (tick labels) .fig-axt (axis titles) .fig-pt (labelled point)
   .fig-dot (scatter / dot-plot dot) .fig-lab (labels with a halo) .fig-leg (legend text). */
(function (root) {
  'use strict';
  const MP = root.MP = root.MP || {};
  const num = x => MP.fmt.num(x);
  const r1 = v => { const k = Math.round(v * 10) / 10; return k === 0 ? 0 : k; };       // svg coordinates: one decimal, never −0
  const plain = s => String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const Q = '<span class="fig-q">?</span>';
  const cell = v => (v === null || v === undefined ? Q : typeof v === 'number' ? num(v) : String(v));
  const note = e => (e.note ? '<div class="fig-note">' + e.note + '</div>' : '');
  const wrap = (type, inner, e) => '<div class="fig fig-' + type + '">' + inner + note(e) + '</div>';
  const svgOpen = (W, H, cls, label) => '<svg class="' + cls + '" viewBox="0 0 ' + W + ' ' + r1(H) + '" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + label + '" font-size="12.5">';

  /* ---------- html exhibits ---------- */
  const expr = e => wrap('expr', '<div class="fig-big">' + e.html + '</div>', e);
  const text = e => wrap('text', '<div class="fig-p">' + e.html + '</div>', e);
  const work = e => wrap('work',
    (e.title ? '<div class="fig-title">' + e.title + '</div>' : '') +
    '<div class="fig-lines">' + e.lines.map((l, i) =>
      '<div class="fig-line" data-part="' + i + '"><span class="fig-n">' + (i + 1) + '</span><span class="fig-l">' + l + '</span></div>').join('') + '</div>', e);

  function table(e) {
    const head = e.head ? '<thead><tr>' + e.head.map(h => '<th>' + cell(h) + '</th>').join('') + '</tr></thead>' : '';
    const body = e.rows.map((r, i) => '<tr>' + r.map((c, j) =>
      (e.rowHead && j === 0 ? '<th>' + cell(c) + '</th>' : '<td data-cell="' + i + '-' + j + '">' + cell(c) + '</td>')).join('') + '</tr>').join('');
    return wrap('table', (e.caption ? '<div class="fig-cap">' + e.caption + '</div>' : '') + '<table>' + head + '<tbody>' + body + '</tbody></table>', e);
  }

  function twoway(e) {
    const nr = e.rowLabels.length, nc = e.colLabels.length;
    let tot = null;
    if (e.totals === true) {
      const sum = a => a.reduce((s, v) => s + v, 0);
      tot = { rows: e.cells.map(sum), cols: e.colLabels.map((_, j) => sum(e.cells.map(r => r[j]))) };
      tot.grand = sum(tot.rows);
    } else if (e.totals) tot = e.totals;
    let h = '<table>';
    if (e.colTitle) h += '<thead><tr><th class="fig-corner"></th><th class="fig-span" colspan="' + nc + '">' + e.colTitle + '</th>' + (tot ? '<th class="fig-corner"></th>' : '') + '</tr></thead>';
    h += '<tbody><tr><th class="fig-rt">' + (e.rowTitle || '') + '</th>' + e.colLabels.map(c => '<th>' + c + '</th>').join('') + (tot ? '<th class="fig-tot">Total</th>' : '') + '</tr>';
    for (let i = 0; i < nr; i++) {
      h += '<tr><th>' + e.rowLabels[i] + '</th>' + e.cells[i].map((c, j) => '<td data-cell="' + i + '-' + j + '">' + cell(c) + '</td>').join('') +
        (tot ? '<td class="fig-tot" data-cell="' + i + '-t">' + cell(tot.rows[i]) + '</td>' : '') + '</tr>';
    }
    if (tot) h += '<tr class="fig-tot"><th>Total</th>' + tot.cols.map((c, j) => '<td data-cell="t-' + j + '">' + cell(c) + '</td>').join('') + '<td data-cell="t-t">' + cell(tot.grand) + '</td></tr>';
    return wrap('twoway', h + '</tbody></table>', e);
  }

  const pair = e => wrap('pair',
    '<div class="fig-given">' + e.given + '</div><div class="fig-ab">' +
    '<div class="fig-card" data-part="a"><span class="fig-tag">A</span><div class="fig-val">' + e.a + '</div></div>' +
    '<div class="fig-card" data-part="b"><span class="fig-tag">B</span><div class="fig-val">' + e.b + '</div></div></div>', e);

  const raw = e => wrap('raw', e.svg, e);

  /* ---------- plotting frame shared by graph and scatter ---------- */
  function niceStep(range) {
    if (range <= 14) return 1;
    for (const s of [2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) if (range / s <= 10) return s;
    return Math.pow(10, Math.ceil(Math.log10(range)) - 1);
  }
  const ticks = (a, b, s) => { const out = []; for (let k = Math.ceil(a / s - 1e-9); k * s <= b + 1e-9; k++) out.push(MP.util.round(k * s, 6)); return out; };

  function frame(o) {
    const xa = o.x[0], xb = o.x[1], ya = o.y[0], yb = o.y[1], W = 340;
    const vIn = xa < 0 && xb > 0, hIn = ya < 0 && yb > 0;            // vertical (y) axis inside the window? horizontal (x) axis inside?
    const xl = o.xlabel == null ? 'x' : plain(o.xlabel), yl = o.ylabel == null ? 'y' : plain(o.ylabel);
    const longX = xl.length > 2, longY = yl.length > 2;
    const legend = (o.legend || []).filter(l => l.label);
    let mL = (vIn ? 12 : 38) + (longY ? 18 : 0), mR = 18;
    const mT = 16 + (legend.length ? 22 : 0), mB = (hIn ? 12 : 24) + (longX ? 20 : 0);
    let pw = W - mL - mR, ph;
    const equal = o.equal == null ? (vIn && hIn && xb - xa <= 24 && yb - ya <= 24) : o.equal;
    if (equal) {
      let u = pw / (xb - xa); ph = u * (yb - ya);
      if (ph > 300) { u = 300 / (yb - ya); ph = 300; const w2 = u * (xb - xa); mL += (pw - w2) / 2; pw = w2; }
    } else ph = o.h || 210;
    const H = mT + ph + mB;
    const X = x => mL + (x - xa) / (xb - xa) * pw, Y = y => mT + (yb - y) / (yb - ya) * ph;
    const xs = o.xstep || niceStep(xb - xa), ys = o.ystep || niceStep(yb - ya);
    const ax = Math.max(xa, Math.min(xb, 0)), ay = Math.max(ya, Math.min(yb, 0));   // where the axes sit
    const AX = r1(X(ax)), AY = r1(Y(ay));
    let g = '';
    const tx = ticks(xa, xb, xs), ty = ticks(ya, yb, ys);
    for (const t of tx) g += '<line class="fig-grid" x1="' + r1(X(t)) + '" y1="' + r1(mT) + '" x2="' + r1(X(t)) + '" y2="' + r1(mT + ph) + '" stroke="currentColor" stroke-opacity=".24" stroke-width="1"/>';
    for (const t of ty) g += '<line class="fig-grid" x1="' + r1(mL) + '" y1="' + r1(Y(t)) + '" x2="' + r1(mL + pw) + '" y2="' + r1(Y(t)) + '" stroke="currentColor" stroke-opacity=".24" stroke-width="1"/>';
    /* axes: arrowheads only when the axis runs through the window (maths style) */
    const axisH = '<line class="fig-axis" x1="' + r1(mL - (vIn ? 4 : 0)) + '" y1="' + AY + '" x2="' + r1(mL + pw + 6) + '" y2="' + AY + '" stroke="currentColor" stroke-width="1.6"/>';
    const axisV = '<line class="fig-axis" x1="' + AX + '" y1="' + r1(mT + ph + (hIn ? 4 : 0)) + '" x2="' + AX + '" y2="' + r1(mT - 6) + '" stroke="currentColor" stroke-width="1.6"/>';
    const arrH = '<path class="fig-axis" d="M' + r1(mL + pw + 10) + ' ' + AY + 'l-7 -3.6v7.2z" fill="currentColor"/>';
    const arrV = '<path class="fig-axis" d="M' + AX + ' ' + r1(mT - 10) + 'l-3.6 7h7.2z" fill="currentColor"/>';
    g += axisH + axisV + (o.arrows === false ? '' : arrH + arrV);
    /* tick labels: every tick if there is room, otherwise every second one; the 0 at an inside crossing is left out */
    const everyX = (pw / (xb - xa)) * xs >= 21 ? 1 : 2, everyY = (ph / (yb - ya)) * ys >= 15 ? 1 : 2;
    let lab = '';
    tx.forEach(t => {
      const k = Math.round(t / xs);
      if (k % everyX || (t === 0 && vIn && hIn)) return;
      if (vIn && t === xb) return;                                 // keep clear of the arrow and the axis name
      lab += '<text class="fig-tick fig-lab" x="' + r1(X(t)) + '" y="' + r1(Y(ay) + 14) + '" text-anchor="middle" fill="currentColor">' + num(t) + '</text>';
    });
    ty.forEach(t => {
      const k = Math.round(t / ys);
      if (k % everyY || (t === 0 && vIn && hIn)) return;
      if (hIn && t === yb) return;
      lab += '<text class="fig-tick fig-lab" x="' + r1(X(ax) - 6) + '" y="' + r1(Y(t) + 4.3) + '" text-anchor="end" fill="currentColor">' + num(t) + '</text>';
    });
    /* axis names */
    if (longX) lab += '<text class="fig-axt" x="' + r1(mL + pw / 2) + '" y="' + r1(H - 5) + '" text-anchor="middle" fill="currentColor">' + xl + '</text>';
    else if (xl) lab += '<text class="fig-axt fig-lab" x="' + r1(mL + pw + 9) + '" y="' + r1(Y(ay) - 8) + '" text-anchor="end" font-style="italic" fill="currentColor">' + xl + '</text>';
    if (longY) lab += '<text class="fig-axt" transform="translate(13 ' + r1(mT + ph / 2) + ') rotate(-90)" text-anchor="middle" fill="currentColor">' + yl + '</text>';
    else if (yl) lab += '<text class="fig-axt fig-lab" x="' + r1(X(ax) + 9) + '" y="' + r1(mT - 2) + '" text-anchor="start" font-style="italic" fill="currentColor">' + yl + '</text>';
    /* legend strip above the plot: never collides with a curve */
    let lg = '', lx = mL + (longY ? 0 : 26);
    legend.forEach(l => {
      const t = plain(l.label);
      lg += '<line class="' + l.cls + '" x1="' + r1(lx) + '" y1="13" x2="' + r1(lx + 20) + '" y2="13" stroke="currentColor" stroke-width="3" stroke-linecap="round"' + (l.dash ? ' stroke-dasharray="5 4"' : '') + '/>' +
        '<text class="fig-leg" x="' + r1(lx + 26) + '" y="17.3" fill="currentColor">' + t + '</text>';
      lx += 26 + t.length * 7.1 + 18;
    });
    const clipOpen = '<svg x="' + r1(mL) + '" y="' + r1(mT) + '" width="' + r1(pw) + '" height="' + r1(ph) + '" viewBox="' + r1(mL) + ' ' + r1(mT) + ' ' + r1(pw) + ' ' + r1(ph) + '" overflow="hidden">';
    return { W, H, X, Y, mL, mT, pw, ph, grid: g, labels: lab, legend: lg, clipOpen, clipClose: '</svg>' };
  }

  /* a function as a polyline path inside the window, broken wherever it is undefined or leaves the plot by a wide margin */
  function curvePath(fr, fn, a, b, ya, yb) {
    const N = 160, pad = (yb - ya) * 3;
    let d = '', pen = false;
    for (let i = 0; i <= N; i++) {
      const x = a + (b - a) * i / N; let y;
      try { y = fn(x); } catch (err) { y = NaN; }
      if (typeof y !== 'number' || !isFinite(y) || y > yb + pad || y < ya - pad) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + r1(fr.X(x)) + ' ' + r1(fr.Y(y));
      pen = true;
    }
    return d;
  }

  /* labelled points; the label goes in the first corner (ne, nw, se, sw) that no curve runs through */
  function pointMarks(fr, pts, curves, inv) {
    let s = '';
    const crossed = (x0, x1, yTop, yBot) => (curves || []).some(c => {
      for (let i = 0; i <= 8; i++) {
        const px = x0 + (x1 - x0) * i / 8; let y;
        try { y = c.fn(inv(px)); } catch (err) { continue; }
        if (typeof y === 'number' && isFinite(y)) { const py = fr.Y(y); if (py > yTop - 3 && py < yBot + 3) return true; }
      }
      return false;
    });
    for (const p of pts || []) {
      const px = fr.X(p.x), py = fr.Y(p.y);
      s += '<circle class="fig-pt" cx="' + r1(px) + '" cy="' + r1(py) + '" r="4.3" ' + (p.open ? 'fill="none" stroke="currentColor" stroke-width="2"' : 'fill="currentColor"') + '/>';
      if (!p.label) continue;
      const t = plain(p.label), w = t.length * 7.4;
      const place = pos => { const west = pos.indexOf('w') >= 0, south = pos.indexOf('s') >= 0, x = px + (west ? -8 : 8), y = py + (south ? 18 : -8); return { west, x, y, x0: west ? x - w : x, x1: west ? x : x + w, top: y - 11, bot: y + 3 }; };
      const fits = b => b.x0 >= 2 && b.x1 <= fr.W - 2 && b.top >= 2 && b.bot <= fr.H - 2;
      let best = null;
      for (const pos of (p.pos ? [p.pos] : ['ne', 'nw', 'se', 'sw'])) {
        const b = place(pos);
        if (p.pos || (fits(b) && !crossed(b.x0, b.x1, b.top, b.bot))) { best = b; break; }
      }
      if (!best) best = ['ne', 'nw', 'se', 'sw'].map(place).filter(fits)[0] || place('ne');
      s += '<text class="fig-lab fig-ptl" x="' + r1(best.x) + '" y="' + r1(best.y) + '" text-anchor="' + (best.west ? 'end' : 'start') + '" fill="currentColor">' + t + '</text>';
    }
    return s;
  }

  function graph(e) {
    const curves = e.curves || [];
    const fr = frame({ x: e.x, y: e.y, xstep: e.xstep, ystep: e.ystep, xlabel: e.xlabel, ylabel: e.ylabel, equal: e.equal,
      legend: curves.map((c, i) => ({ cls: 'fig-curve fig-c' + (i % 3), label: c.label, dash: c.dash })) });
    let cs = '';
    curves.forEach((c, i) => {
      const a = Math.max(e.x[0], c.from == null ? -Infinity : c.from), b = Math.min(e.x[1], c.to == null ? Infinity : c.to);
      const d = curvePath(fr, c.fn, a, b, e.y[0], e.y[1]);
      if (d) cs += '<path class="fig-curve fig-c' + (i % 3) + '" d="' + d + '" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"' + (c.dash ? ' stroke-dasharray="6 5"' : '') + '/>';
    });
    return wrap('graph', svgOpen(fr.W, fr.H, 'fig-svg', 'Graph') + fr.grid + fr.clipOpen + cs + fr.clipClose + fr.labels + fr.legend + pointMarks(fr, e.points, curves, px => e.x[0] + (px - fr.mL) / fr.pw * (e.x[1] - e.x[0])) + '</svg>', e);
  }

  function scatter(e) {
    const pts = e.pts.map(p => (Array.isArray(p) ? { x: p[0], y: p[1] } : p));
    const span = (vals, given) => {
      if (given) return given;
      let lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
      if (lo === hi) { lo -= 1; hi += 1; }
      const s = niceStep((hi - lo) * 1.15);
      lo = Math.floor(lo / s) * s; hi = Math.ceil(hi / s) * s;
      if (lo > 0 && lo <= s * 2) lo = 0;                           // start at 0 when it is close anyway
      return [lo, hi];
    };
    const yv = pts.map(p => p.y), xr = span(pts.map(p => p.x), e.x);
    if (e.fit && !e.y) { yv.push(e.fit.m * xr[0] + e.fit.b, e.fit.m * xr[1] + e.fit.b); }
    const yr = span(yv, e.y);
    const fr = frame({ x: xr, y: yr, xstep: e.xstep, ystep: e.ystep, xlabel: e.xlabel == null ? 'x' : e.xlabel, ylabel: e.ylabel == null ? 'y' : e.ylabel, equal: false, arrows: false });
    let inner = '';
    if (e.fit) inner += '<line class="fig-fit fig-c0" x1="' + r1(fr.X(xr[0])) + '" y1="' + r1(fr.Y(e.fit.m * xr[0] + e.fit.b)) + '" x2="' + r1(fr.X(xr[1])) + '" y2="' + r1(fr.Y(e.fit.m * xr[1] + e.fit.b)) + '" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>';
    let dots = '';
    for (const p of pts) dots += '<circle class="fig-dot" cx="' + r1(fr.X(p.x)) + '" cy="' + r1(fr.Y(p.y)) + '" r="4" fill="currentColor"/>';
    return wrap('scatter', svgOpen(fr.W, fr.H, 'fig-svg', 'Scatterplot') + fr.grid + fr.clipOpen + inner + fr.clipClose + fr.labels + dots + '</svg>', e);
  }

  /* ---------- dot plot ---------- */
  function dot(e) {
    const sets = [e.values].concat(e.values2 ? [e.values2] : []), names = [e.label, e.label2];
    const all = [].concat.apply([], sets);
    const step = e.step || 1;
    const lo = e.min == null ? Math.min.apply(null, all) : e.min, hi = e.max == null ? Math.max.apply(null, all) : e.max;
    const n = Math.round((hi - lo) / step), W = 340, mL = 22, mR = 22, u = (W - mL - mR) / Math.max(n, 1);
    const d = Math.max(7, Math.min(17, u - 3)), rad = d / 2 - 0.6;
    const X = v => mL + (v - lo) / step * u;
    const everyLab = u >= 21 ? 1 : 2;
    let y = 4, s = '';
    sets.forEach((vals, k) => {
      const count = {}; let tall = 0;
      vals.forEach(v => { count[v] = (count[v] || 0) + 1; tall = Math.max(tall, count[v]); });
      if (names[k]) { y += 15; s += '<text class="fig-leg fig-c' + k + '" x="' + mL + '" y="' + r1(y) + '" font-weight="700" fill="currentColor">' + plain(names[k]) + '</text>'; y += 9; }
      const base = y + Math.max(tall, 2) * d + 6;
      Object.keys(count).forEach(key => {
        const v = Number(key);
        for (let i = 0; i < count[key]; i++) s += '<circle class="fig-dot fig-c' + k + '" cx="' + r1(X(v)) + '" cy="' + r1(base - 5 - d / 2 - i * d) + '" r="' + r1(rad) + '" fill="currentColor"/>';
      });
      s += '<line class="fig-axis" x1="' + r1(mL - 10) + '" y1="' + r1(base) + '" x2="' + r1(W - mR + 10) + '" y2="' + r1(base) + '" stroke="currentColor" stroke-width="1.6"/>';
      for (let i = 0; i <= n; i++) {
        const v = MP.util.round(lo + i * step, 6);
        s += '<line class="fig-axis" x1="' + r1(X(v)) + '" y1="' + r1(base) + '" x2="' + r1(X(v)) + '" y2="' + r1(base + 5) + '" stroke="currentColor" stroke-width="1.3"/>';
        if (i % everyLab === 0) s += '<text class="fig-tick" x="' + r1(X(v)) + '" y="' + r1(base + 18) + '" text-anchor="middle" fill="currentColor">' + num(v) + '</text>';
      }
      y = base + 24;
    });
    if (e.axis) { y += 12; s += '<text class="fig-axt" x="' + W / 2 + '" y="' + r1(y) + '" text-anchor="middle" fill="currentColor">' + plain(e.axis) + '</text>'; y += 4; }
    return wrap('dot', svgOpen(W, y + 4, 'fig-svg', 'Dot plot') + s + '</svg>', e);
  }

  /* ---------- right triangle (also drawn on asteroid rocks) ---------- */
  function triangle(o) {
    const p = o.p, q = o.q, flip = !!o.flip, theta = o.theta || null;
    const lab = Object.assign({ h: '', v: '', c: '' }, o.labels || {});
    const W = 200, H = 126, s = Math.min(122 / p, 80 / q), hw = p * s, vh = q * s;
    const x0 = (W - hw) / 2, y0 = 100 - (80 - vh) / 2;
    const R = flip ? [x0, y0] : [x0 + hw, y0], B = flip ? [x0 + hw, y0] : [x0, y0], T = flip ? [x0, y0 - vh] : [x0 + hw, y0 - vh];
    const side = { h: [B, R], v: [R, T], c: [B, T] }, hl = k => lab[k] === '?';
    const unit = v => { const m = Math.hypot(v[0], v[1]) || 1; return [v[0] / m, v[1] / m]; };
    const line = k => '<line class="fig-side' + (hl(k) ? ' fig-hl' : '') + '" x1="' + r1(side[k][0][0]) + '" y1="' + r1(side[k][0][1]) + '" x2="' + r1(side[k][1][0]) + '" y2="' + r1(side[k][1][1]) + '" stroke="currentColor" stroke-width="' + (hl(k) ? 4.2 : 2.5) + '" stroke-linecap="round"/>';
    const box = [Math.min(B[0], R[0]), y0 - vh, Math.max(B[0], R[0]), y0];                 // x0, y0, x1, y1 of everything drawn
    const grow = (xa, ya, xb, yb) => { box[0] = Math.min(box[0], xa); box[1] = Math.min(box[1], ya); box[2] = Math.max(box[2], xb); box[3] = Math.max(box[3], yb); };
    const txt = (k, x, y, anchor) => { const w = plain(lab[k]).length * 9.2; grow(anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x, y - 13, anchor === 'middle' ? x + w / 2 : anchor === 'end' ? x : x + w, y + 4); return tx(k, x, y, anchor); };
    const tx = (k, x, y, anchor) => '<text class="fig-tl' + (hl(k) ? ' fig-hl' : '') + '" x="' + r1(x) + '" y="' + r1(y) + '" text-anchor="' + anchor + '" font-size="15" font-weight="700" fill="currentColor">' + plain(lab[k]) + '</text>';
    let labels = '';
    if (lab.h) labels += txt('h', (B[0] + R[0]) / 2, y0 + 19, 'middle');
    if (lab.v) labels += txt('v', R[0] + (flip ? -9 : 9), y0 - vh / 2 + 5, flip ? 'end' : 'start');
    if (lab.c) {
      /* push the label off the hypotenuse along its outward normal, further for longer text */
      const dir = unit([T[0] - B[0], T[1] - B[1]]); let n = [dir[1], -dir[0]];
      const mid = [(B[0] + T[0]) / 2, (B[1] + T[1]) / 2];
      if ((mid[0] + n[0] - R[0]) * (mid[0] + n[0] - R[0]) + (mid[1] + n[1] - R[1]) * (mid[1] + n[1] - R[1]) < (mid[0] - R[0]) * (mid[0] - R[0]) + (mid[1] - R[1]) * (mid[1] - R[1])) n = [-n[0], -n[1]];
      const off = 11 + Math.abs(n[0]) * plain(lab.c).length * 4.3;
      labels += txt('c', mid[0] + n[0] * off, mid[1] + n[1] * off + 4, 'middle');
    }
    const dsg = flip ? 1 : -1, sq = 9;
    const mark = '<path class="fig-side" d="M' + r1(R[0] + dsg * sq) + ' ' + r1(y0) + 'V' + r1(y0 - sq) + 'H' + r1(R[0]) + '" fill="none" stroke="currentColor" stroke-width="1.4"/>';
    let th = '';
    if (theta === 'B' || theta === 'T') {
      const A = theta === 'B' ? B : T, O = theta === 'B' ? T : B;
      const u1 = unit([R[0] - A[0], R[1] - A[1]]), u2 = unit([O[0] - A[0], O[1] - A[1]]);
      const ang = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]))), bi = unit([u1[0] + u2[0], u1[1] + u2[1]]);
      const short = Math.min(Math.hypot(R[0] - A[0], R[1] - A[1]), Math.hypot(O[0] - A[0], O[1] - A[1]));
      const ar = Math.min(18, short * 0.35), cross = u1[0] * u2[1] - u1[1] * u2[0];
      const dd = Math.min(Math.max(ar + 11, 11 / Math.sin(ang / 2)), short * 0.8);
      th = '<path class="fig-theta" d="M' + r1(A[0] + u1[0] * ar) + ' ' + r1(A[1] + u1[1] * ar) + 'A' + r1(ar) + ' ' + r1(ar) + ' 0 0 ' + (cross > 0 ? 1 : 0) + ' ' + r1(A[0] + u2[0] * ar) + ' ' + r1(A[1] + u2[1] * ar) + '" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<text class="fig-theta" x="' + r1(A[0] + bi[0] * dd) + '" y="' + r1(A[1] + bi[1] * dd + 5) + '" text-anchor="middle" font-size="15" font-style="italic" font-weight="700" fill="currentColor">θ</text>';
    }
    const vb = o.fit ? [r1(box[0] - 5), r1(box[1] - 5), r1(box[2] - box[0] + 10), r1(box[3] - box[1] + 10)].join(' ') : '0 0 ' + W + ' ' + H;
    return '<svg class="fig-tri" viewBox="' + vb + '" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Right triangle">' + ['h', 'v', 'c'].map(line).join('') + mark + th + labels + '</svg>';
  }

  /* ---------- two parallel lines and a transversal ---------- */
  function parallel(o) {
    const deg = o.angle || 60, t = deg * Math.PI / 180, lab = o.labels || {}, W = 280, H = 150, ya = 46, yb = 108, xm = W / 2, ym = (ya + yb) / 2;
    const run = Math.cos(t) / Math.sin(t), xAt = y => xm + (ym - y) * run;                    // the transversal climbs to the right at `angle`
    const seg = (x1, y1, x2, y2, w) => '<line class="fig-side" x1="' + r1(x1) + '" y1="' + r1(y1) + '" x2="' + r1(x2) + '" y2="' + r1(y2) + '" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round"/>';
    const chevron = y => '<path class="fig-side" d="M' + (W - 44) + ' ' + (y - 5) + 'l6 5l-6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
    let s = seg(16, ya, W - 16, ya, 2.5) + seg(16, yb, W - 16, yb, 2.5) + chevron(ya) + chevron(yb) + seg(xAt(H - 10), H - 10, xAt(10), 10, 2.5);
    /* each label sits in its own quadrant, hugging the crossing: above or below the parallel line, and starting just to the
       right (or ending just to the left) of the transversal at the label's height, so it never touches either line */
    for (let k = 1; k <= 8; k++) {
      if (lab[k] == null || lab[k] === '') continue;
      const q = k > 4 ? k - 4 : k, py = k > 4 ? yb : ya, above = q <= 2, right = q === 2 || q === 4, txt = plain(lab[k]);
      const base = above ? py - 7 : py + 16, mid = above ? py - 11.5 : py + 11.5, gap = 5 + 6.5 * Math.abs(run), x = xAt(mid) + (right ? gap : -gap);   // gap: clear the slant over the text's height
      s += '<text class="fig-tl' + (lab[k] === '?' ? ' fig-hl' : '') + '" x="' + r1(x) + '" y="' + r1(base) + '" text-anchor="' + (right ? 'start' : 'end') + '" font-size="13" font-weight="700" fill="currentColor">' + txt + '</text>';
    }
    return '<svg class="fig-par" viewBox="0 0 ' + W + ' ' + H + '" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Two parallel lines cut by a transversal">' + s + '</svg>';
  }

  /* ---------- two similar triangles ---------- */
  function similar(o) {
    const A = o.angles[0] * Math.PI / 180, Bq = o.angles[1] * Math.PI / 180, k = o.k || 0.6, labs = o.labels || [{}, {}], W = 300;
    const ax = Math.tan(Bq) / (Math.tan(A) + Math.tan(Bq)), ah = ax * Math.tan(A);            // apex of a triangle with base 1
    const base = Math.min(150, 86 / ah), H = Math.max(base * ah, 40) + 44, y0 = H - 24;
    const unit = v => { const m = Math.hypot(v[0], v[1]) || 1; return [v[0] / m, v[1] / m]; };
    let s = '';
    [[14, base, labs[0] || {}], [W - 14 - base * k, base * k, labs[1] || {}]].forEach(tr => {
      const x0 = tr[0], c = tr[1], lb = tr[2], P = [x0, y0], Q = [x0 + c, y0], T = [x0 + c * ax, y0 - c * ah], cen = [(P[0] + Q[0] + T[0]) / 3, (P[1] + Q[1] + T[1]) / 3];
      const side = (U, V, text) => {
        const hl = text === '?';
        let out = '<line class="fig-side' + (hl ? ' fig-hl' : '') + '" x1="' + r1(U[0]) + '" y1="' + r1(U[1]) + '" x2="' + r1(V[0]) + '" y2="' + r1(V[1]) + '" stroke="currentColor" stroke-width="' + (hl ? 4 : 2.5) + '" stroke-linecap="round"/>';
        if (text) {
          const mid = [(U[0] + V[0]) / 2, (U[1] + V[1]) / 2], n = unit([mid[0] - cen[0], mid[1] - cen[1]]), t = plain(text), off = 10 + Math.abs(n[0]) * t.length * 4;
          out += '<text class="fig-tl' + (hl ? ' fig-hl' : '') + '" x="' + r1(mid[0] + n[0] * off) + '" y="' + r1(mid[1] + n[1] * off + 5) + '" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">' + t + '</text>';
        }
        return out;
      };
      s += side(P, T, lb.l) + side(P, Q, lb.b) + side(Q, T, lb.r);
    });
    return '<svg class="fig-sim" viewBox="0 0 ' + W + ' ' + r1(H) + '" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Two similar triangles">' + s + '</svg>';
  }

  /* ---------- default stylesheet ---------- */
  const css = [
    '.fig{color:var(--fig-ink,#f6f3ff);line-height:1.35;text-align:center;--fig-halo:var(--fig-bg,#1d163a)}',
    '.fig svg{display:block;width:100%;height:auto;margin:0 auto}',
    '.fig-note{color:var(--fig-mute,#b9b2d6);font-size:.86em;margin-top:.5em}',
    '.fig-big{font-size:1.5em;font-weight:700;line-height:1.5}',
    '.fig sup{font-size:max(.66em,14px);line-height:0}',
    '.fig-p{font-size:1.05em;text-align:left}',
    '.fig-p b,.fig-given b{color:var(--fig-c0,#ffc531);font-weight:700}',
    '.fig-title{font-weight:700;margin-bottom:.55em;text-align:left}',
    '.fig-lines{display:flex;flex-direction:column;gap:6px}',
    '.fig-line{display:flex;align-items:center;gap:.7em;min-height:44px;padding:4px 12px;border:1.5px solid var(--fig-line,#3a3160);border-radius:12px;text-align:left;font-size:1.12em;font-weight:500}',
    '.fig-n{flex:none;width:1.5em;height:1.5em;line-height:1.5em;border-radius:50%;text-align:center;font-size:.72em;font-weight:700;color:var(--fig-mute,#b9b2d6);border:1.5px solid var(--fig-line,#3a3160)}',
    '.fig-cap{color:var(--fig-mute,#b9b2d6);font-size:.9em;margin-bottom:.4em}',
    '.fig table{border-collapse:collapse;margin:0 auto;font-variant-numeric:tabular-nums}',
    '.fig th,.fig td{border:1.5px solid var(--fig-line,#3a3160);padding:.42em .7em;text-align:center}',
    '.fig th{font-weight:700;color:var(--fig-mute,#b9b2d6);font-size:.9em}',
    '.fig td{font-weight:500;font-size:1.05em}',
    '.fig th.fig-corner{border:none}',
    '.fig th.fig-span{color:var(--fig-ink,#f6f3ff)}',
    '.fig th.fig-rt{color:var(--fig-ink,#f6f3ff)}',
    '.fig .fig-tot,.fig tr.fig-tot td,.fig tr.fig-tot th{color:var(--fig-mute,#b9b2d6)}',
    '.fig tr.fig-tot td,.fig td.fig-tot{font-weight:700}',
    '.fig-q{display:inline-block;min-width:1.5em;border-radius:6px;font-weight:800;color:#120c26;background:var(--fig-hl,#ffc531)}',
    '.fig-given{font-size:1.15em;font-weight:700;margin-bottom:.6em}',
    '.fig-ab{display:flex;gap:10px}',
    '.fig-card{flex:1 1 0;min-width:0;position:relative;border:1.5px solid var(--fig-line,#3a3160);border-radius:14px;padding:1.5em .4em .9em}',
    '.fig-tag{position:absolute;top:6px;left:8px;width:1.6em;height:1.6em;line-height:1.6em;border-radius:50%;font-size:.78em;font-weight:800;color:#120c26;background:var(--fig-c1,#9fb0ff)}',
    '.fig-card[data-part="a"] .fig-tag{background:var(--fig-c0,#ffc531)}',
    '.fig-val{font-size:1.3em;font-weight:700}',
    '.fig-raw svg{max-width:280px}',
    '.fig-raw svg.fig-sim,.fig-raw svg.fig-par{max-width:330px}',
    /* svg parts */
    '.fig-grid{stroke-opacity:.24}',
    '.fig-tick{font-size:12.5px;opacity:.82}',
    '.fig-axt{font-size:12.5px;font-weight:500}',
    '.fig-leg{font-size:13px;font-weight:700}',
    '.fig-ptl{font-size:13px;font-weight:700}',
    '.fig-lab{paint-order:stroke;stroke:var(--fig-halo,#1d163a);stroke-width:3.5px;stroke-linejoin:round}',
    'line.fig-c0,path.fig-c0{stroke:var(--fig-c0,#ffc531)} circle.fig-c0,text.fig-c0{fill:var(--fig-c0,#ffc531)}',
    'line.fig-c1,path.fig-c1{stroke:var(--fig-c1,#9fb0ff)} circle.fig-c1,text.fig-c1{fill:var(--fig-c1,#9fb0ff)}',
    'line.fig-c2,path.fig-c2{stroke:var(--fig-c2,#3ddc97)} circle.fig-c2,text.fig-c2{fill:var(--fig-c2,#3ddc97)}',
    '.fig-scatter .fig-dot{fill:var(--fig-c1,#9fb0ff)}',
    'line.fig-hl{stroke:var(--fig-hl,#ffc531)} text.fig-hl{fill:var(--fig-hl,#ffc531)}',
    'path.fig-theta{stroke:var(--fig-theta,#ff8fa0)} text.fig-theta{fill:var(--fig-theta,#ff8fa0)}'
  ].join('\n');

  const R = { expr, text, work, table, twoway, graph, scatter, dot, pair, fig: raw };
  MP.fig = {
    types: Object.keys(R),
    render: e => (e && R[e.type] ? R[e.type](e) : ''),
    triangle, parallel, similar, css
  };
})(typeof window !== 'undefined' ? window : globalThis);
