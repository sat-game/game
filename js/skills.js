/* OUTPOST skills: the curriculum spine. Metadata only; the playable forms live in content-*.js.
   One line per skill. An id is a permanent log key: never rename one, never reuse one.
   dom:   alg (SAT Algebra) · adv (SAT Advanced Math) · psd (Problem-Solving & Data Analysis) · geo (Geometry & Trig) · br (Brazil extras, off by default)
   stage: 1 = Year-10 review + core (now) · 2 = Year 11 / new content (tutor's link unlocks) · 3 = SAT-specific (2028)
   kind:  fact | proc (may be timed once fluent) · setup (Rig) · meaning (Bluff)
   fresh: not taught at school yet → gets an intro card first and needs the tutor's link
   prio:  1–3 = introduce early (the scheduler brings in higher prio first, in every game): this student's diagnosed gaps
          are setting up word problems and reading function notation, so those lead
   forms (planned): R = reflex (Asteroids) · B = brief (Rig) · C = claim (Bluff) */
(function (root) {
  'use strict';
  const S = root.MP.skill;
  const k = (id, name, dom, stage, kind, tip, more) => S(Object.assign({ id, name, dom, stage, kind, tip }, more || {}));

  /* ================= ALGEBRA ================= */
  k('alg.solve_2step',      'Two-step equation',                 'alg', 1, 'proc', 'undo the + or −, then divide', { exams: 'SEF' });                    // R
  k('alg.solve_both_sides', 'x on both sides',                   'alg', 1, 'proc', 'collect the x terms on one side first', { exams: 'SEF' });            // R C(work)
  k('alg.solve_brackets',   'Equation with brackets',            'alg', 1, 'proc', 'expand the bracket, then collect', { exams: 'SEF' });                 // R
  k('alg.target_expr',      'Answer what is asked',              'alg', 1, 'proc', 'the question wants 6x + 9, not x: look for a shortcut', { exams: 'S' }); // R + boss
  k('alg.translate',        'Words to algebra',                  'alg', 1, 'proc', '"5 less than twice x" is 2x − 5: the "less than" part comes last', { exams: 'SEF', prio: 1 }); // R B
  k('alg.fee_rate',         'Fixed fee + rate',                  'alg', 1, 'proc', 'total = fee + rate × amount', { exams: 'SE', prio: 3 });                       // R B C
  k('alg.fn_eval',          'Run the machine: f(3)',             'alg', 1, 'proc', 'f(3) means put 3 in. It is never f times 3', { exams: 'SF', notation: true, prio: 2 }); // R
  k('alg.fn_backward',      'Run it backwards: f(?) = 10',       'alg', 1, 'proc', 'you know the output; solve for the input', { exams: 'SF', notation: true, prio: 1 });  // R + boss
  k('alg.slope_2pt',        'Slope from two points',             'alg', 1, 'proc', 'rise ÷ run: change in y over change in x', { exams: 'SEF' });         // R C(work)
  k('alg.find_intercept',   'Find b in y = mx + b',              'alg', 1, 'proc', 'put the point in and solve for b', { exams: 'SF' });                  // R + boss
  k('alg.slope_std',        'Slope from Ax + By = C',            'alg', 1, 'proc', 'solve for y: the slope is −A ÷ B', { exams: 'S' });                   // R
  k('alg.intercept_std',    'Intercepts from Ax + By = C',       'alg', 1, 'proc', 'x-intercept: set y = 0. y-intercept: set x = 0', { exams: 'SF' });    // R
  k('alg.slope_perp',       'Parallel and perpendicular slopes', 'alg', 1, 'fact', 'parallel: same slope. perpendicular: flip it and change the sign', { exams: 'SF' }); // R
  k('alg.table_rate',       'Rule from a table',                 'alg', 1, 'proc', 'slope = change in y per 1 step of x; intercept = y when x is 0', { exams: 'SE' }); // R C
  k('alg.sys_elim',         'System: add or subtract',           'alg', 1, 'proc', 'add the equations to kill one letter', { exams: 'SEF' });             // R + boss
  k('alg.sys_sum_trick',    'System: find x + y directly',       'alg', 1, 'proc', 'add both equations before solving anything', { exams: 'S' });         // R
  k('alg.ineq_solve',       'Inequalities',                      'alg', 1, 'proc', 'multiply or divide by a negative: flip the sign', { exams: 'SF' });   // R C(work)
  k('alg.linear_model',     'Build a linear model',              'alg', 1, 'setup', 'start value + rate × time (minus if it shrinks)', { exams: 'SE', notation: true, prio: 1 }); // B C
  k('alg.linear_zero',      'When does it run out?',             'alg', 1, 'setup', 'write the model, set it equal to the target', { exams: 'SE' });      // B
  k('alg.ages',             'Age problems',                      'alg', 1, 'setup', 'let x = one age now; write everyone "in n years" from it', { exams: 'SEF', prio: 2 }); // B
  k('alg.consecutive',      'Consecutive numbers',               'alg', 1, 'setup', 'x, x + 1, x + 2: write them all from the first', { exams: 'SEF' });  // B
  k('alg.sys_words',        'Two unknowns in a story',           'alg', 1, 'setup', 'one equation counts things, the other counts money', { exams: 'SE', prio: 2 }); // B C
  k('alg.ineq_words',       'At most / at least',                'alg', 1, 'setup', '"at most" is ≤, "at least" is ≥', { exams: 'SE' });                  // B
  k('alg.graph_read',       'Read a graph: f(2) vs f(x) = 2',    'alg', 1, 'meaning', 'f(2): go to x = 2, read up. f(x) = 2: go to height 2, read across', { exams: 'S', notation: true, prio: 2 }); // C
  k('alg.fn_notation',      'f(x + 2) is not 3(x + 2)',          'alg', 1, 'meaning', 'brackets after a function name mean "put this in"', { exams: 'SF', notation: true, prio: 3 }); // C
  k('alg.graph_to_eq',      'Line graph to equation',            'alg', 1, 'proc', 'read the y-intercept off the graph, then count rise over run', { exams: 'SEF' });           // R C
  k('alg.ineq_2var',        'Point in a region',                 'alg', 1, 'proc', 'put the point in: does the inequality come out true?', { exams: 'S' });                    // R C
  k('alg.rearrange',        'Rearrange a formula',               'alg', 1, 'setup', 'undo what was done to the letter you want, last step first', { exams: 'SF' });            // B C
  k('alg.sys_count',        'How many solutions?',               'alg', 2, 'proc', 'same slope, different intercept: parallel, no solution', { exams: 'SFI' }); // R C
  k('alg.identity_k',       'Infinitely many solutions: find k', 'alg', 2, 'proc', 'both sides must be the same expression', { exams: 'S' });             // R

  /* ================= ADVANCED MATH ================= */
  k('adv.fn_eval_sq',       'Machines with squares: f(−3)',      'adv', 1, 'proc', 'square first: (−3)² = 9', { exams: 'SF', notation: true, prio: 2 });           // R
  k('adv.zero_product',     'Factors to roots',                  'adv', 1, 'fact', 'a product is 0 only if a factor is 0', { exams: 'SFI' });             // R C + boss
  k('adv.zero_product_x',   'The lonely x is a factor too',      'adv', 1, 'fact', 'x(x − 4) = 0 has two answers: 0 and 4', { exams: 'SFI' });            // R
  k('adv.zero_only',        'The trick only works for zero',     'adv', 1, 'meaning', '(x − 2)(x + 3) = 6 tells you nothing about each bracket', { exams: 'SF' }); // C
  k('adv.roots_sum',        'Sum of the solutions',              'adv', 1, 'proc', 'find both roots, then answer what was asked', { exams: 'S' });        // R
  k('adv.factor_complete',  'Finish the factoring',              'adv', 1, 'proc', 'two numbers that multiply to c and add to b', { exams: 'SFI' });      // R
  k('adv.expand_middle',    'Expand two brackets',               'adv', 1, 'proc', 'middle term: add the two numbers; last term: multiply them', { exams: 'SF' }); // R C
  k('adv.diff_squares',     'Difference of squares',             'adv', 1, 'fact', '(x + a)(x − a) = x² − a²', { exams: 'SFI' });                         // R C
  k('adv.vertex_from_roots','Vertex: halfway between the roots', 'adv', 1, 'proc', 'a parabola is symmetric: the vertex is halfway between the roots', { exams: 'SEF' }); // R
  k('adv.vertex_x',         'Vertex from x² + bx + c',           'adv', 1, 'proc', 'x = −b ÷ 2a', { exams: 'SEF' });                                      // R + boss
  k('adv.sq_roots',         'x² = k has two answers',            'adv', 1, 'proc', 'x² = 25 gives 5 and −5', { exams: 'SF' });                            // R
  k('adv.exp_product',      'Powers: multiply → add',            'adv', 1, 'fact', 'same base, multiply: add the powers', { exams: 'SEF' });              // R C
  k('adv.exp_quotient',     'Powers: divide → subtract',         'adv', 1, 'fact', 'same base, divide: subtract the powers', { exams: 'SEF' });           // R
  k('adv.exp_power',        'Power of a power',                  'adv', 1, 'fact', 'power of a power: multiply', { exams: 'SEF' });                       // R
  k('adv.exp_eval',         'k · bⁿ in your head',               'adv', 1, 'proc', 'know your powers of 2, 3, 5 and 10', { exams: 'SEF' });               // R
  k('adv.fn_not_linear',    'Machines do not split',             'adv', 1, 'meaning', 'f(2 + 3) is usually not f(2) + f(3)', { exams: 'SF', notation: true, prio: 3 }); // C
  k('adv.equiv_poly',       'Combine polynomials',               'adv', 1, 'proc', 'expand each product, then collect like terms', { exams: 'SF' });                           // R C
  k('adv.rational_expr',    'Algebraic fractions',               'adv', 1, 'proc', 'same denominator first, then add the tops', { exams: 'SF' });                              // R C
  k('adv.quad_words',       'Quadratic stories',                 'adv', 1, 'setup', 'write both sides from x, multiply, set equal to the area', { exams: 'SEF' });             // B C
  k('adv.vertex_form',      'Read the vertex form',              'adv', 2, 'fact', 'y = a(x − h)² + k has its vertex at (h, k)', { exams: 'SF', fresh: true }); // R C
  k('adv.complete_sq',      'Perfect squares',                   'adv', 2, 'proc', 'x² + 6x + ? : halve the 6, square it', { exams: 'SFI', fresh: true }); // R
  k('adv.disc_count',       'How many real solutions?',          'adv', 2, 'proc', 'b² − 4ac: positive 2, zero 1, negative 0', { exams: 'SFI', fresh: true }); // R
  k('adv.abs_eq',           'Absolute value equations',          'adv', 2, 'proc', '|x − 3| = 5: x is 5 away from 3', { exams: 'SFI', fresh: true });     // R C
  k('adv.exp_rational',     'Fraction powers',                   'adv', 2, 'proc', 'x^(1/2) is a square root; 8^(2/3) = (∛8)²', { exams: 'SF', fresh: true }); // R
  k('adv.growth_rate',      'Read the growth factor',            'adv', 2, 'fact', '(1.08)ᵗ grows 8% per step; (0.85)ᵗ loses 15%', { exams: 'SEF', fresh: true }); // R C
  k('adv.exp_model',        'Build an exponential model',        'adv', 2, 'setup', 'start × (growth factor)^(number of steps)', { exams: 'SEF', fresh: true, notation: true }); // B
  k('adv.lin_vs_exp',       'Adds each time or multiplies?',     'adv', 2, 'meaning', 'same amount each step: linear. same percent each step: exponential', { exams: 'SE', fresh: true }); // C
  k('adv.lin_quad_sys',     'Line meets parabola',               'adv', 2, 'proc', 'set the two rules equal, move everything to one side, factor', { exams: 'SF' });           // R C + boss
  k('adv.quad_formula',     'Roots that are not whole',          'adv', 2, 'proc', 'x = (−b ± √(b² − 4ac)) ÷ 2a', { exams: 'SFI', fresh: true });                              // R C
  k('adv.radical_eq',       'Root equations: check both',        'adv', 2, 'proc', 'squaring can invent an answer: put each one back in', { exams: 'SF', fresh: true });       // R C
  k('adv.exp_period',       'Read a · b^(t/k)',                  'adv', 2, 'proc', 'the k under t is how long one multiplication takes', { exams: 'SEF', fresh: true });       // R C
  k('adv.fn_transform',     'Shifts of a graph',                 'adv', 2, 'proc', 'f(x − 3) moves right 3; f(x) + 2 moves up 2', { exams: 'SF', fresh: true, notation: true }); // R C

  /* ================= PROBLEM-SOLVING & DATA ================= */
  k('psd.pct_of',           'Percent of a number',               'psd', 1, 'fact', '10% is ÷ 10; build the rest from it', { exams: 'SEF' });              // R
  k('psd.pct_multiplier',   'Percent change as a multiplier',    'psd', 1, 'fact', '−30% is × 0.7; +15% is × 1.15', { exams: 'SEF' });                    // R C
  k('psd.pct_successive',   'Two percent changes in a row',      'psd', 1, 'proc', 'multiply the multipliers: 1.2 × 0.8 = 0.96', { exams: 'SEF' });       // R B C
  k('psd.pct_what',         'What percent is it?',               'psd', 1, 'proc', 'part ÷ whole', { exams: 'SEF' });                                     // R
  k('psd.pct_reverse',      'Find the original',                 'psd', 1, 'proc', 'divide by the multiplier; never add the percent back', { exams: 'SEF' }); // R B C + boss
  k('psd.pct_change_words', 'Percent change in a story',         'psd', 1, 'setup', 'new = old × multiplier', { exams: 'SEF' });                          // B
  k('psd.ratio_scale',      'Scale a ratio',                     'psd', 1, 'proc', 'find what one side was multiplied by', { exams: 'SEF' });             // R
  k('psd.ratio_share',      'Share in a ratio',                  'psd', 1, 'setup', '3 : 5 means 3x and 5x', { exams: 'SEF' });                           // B
  k('psd.rate_time',        'Speed, time, distance',             'psd', 1, 'proc', 'make the units match first', { exams: 'SEF' });                       // R
  k('psd.rate_units',       'Rates with unit changes',           'psd', 1, 'setup', 'convert before you multiply', { exams: 'SE' });                      // B C(work)
  k('psd.mean_total',       'Mean × count = total',              'psd', 1, 'fact', 'the mean tells you the total', { exams: 'SEF' });                     // R
  k('psd.mean_missing',     'Missing value from the mean',       'psd', 1, 'proc', 'find the total it must reach, subtract what you have', { exams: 'SEF', prio: 2 }); // R B + boss
  k('psd.median',           'Median',                            'psd', 1, 'proc', 'put them in order first', { exams: 'SEF' });                          // R
  k('psd.outlier_effect',   'What an outlier does',              'psd', 1, 'meaning', 'an outlier drags the mean; the median barely moves', { exams: 'SEF' }); // C
  k('psd.dot_median',       'Read a dot plot',                   'psd', 1, 'meaning', 'each dot is one value: count to the middle dot', { exams: 'SE' }); // C
  k('psd.twoway_cond',      'Two-way table: "given that"',       'psd', 1, 'meaning', '"given" picks the row or column: that total is the denominator', { exams: 'SE' }); // C
  k('psd.twoway_fill',      'Two-way table: missing cell',       'psd', 1, 'meaning', 'rows and columns must add up to their totals', { exams: 'SE' });   // C
  k('psd.fit_predict',      'Line of best fit: predict',         'psd', 1, 'meaning', 'read the line, not the nearest dot', { exams: 'SE' });             // C
  k('psd.fit_slope',        'Line of best fit: what the slope means', 'psd', 1, 'meaning', 'slope = change in y for each extra 1 of x', { exams: 'SE' }); // C
  k('psd.prob_table',       'Probability from a table',          'psd', 1, 'proc', 'the group you are choosing from is the denominator', { exams: 'SE' });                     // R C
  k('psd.ballpark',         'Ballpark it',                       'psd', 1, 'meaning', 'round hard, compute easy, compare', { exams: 'SE' });              // C
  k('psd.pct_greater',      '"200% greater than"',               'psd', 2, 'fact', '200% greater means × 3, not × 2', { exams: 'S' });                    // R C
  k('psd.unit_area',        'Area and volume units',             'psd', 2, 'fact', '1 m² = 100 × 100 cm²', { exams: 'SEF' });                             // R
  k('psd.mixture',          'Mixtures',                          'psd', 2, 'setup', 'track the pure stuff: amount × concentration', { exams: 'SEF' });    // B
  k('psd.sd_compare',       'Which is more spread out?',         'psd', 2, 'meaning', 'standard deviation measures spread, not size', { exams: 'SEF', fresh: true }); // C
  k('psd.sample_claims',    'Samples and margins of error',      'psd', 2, 'meaning', 'a random sample speaks only for the group it was drawn from, give or take the margin', { exams: 'S', fresh: true }); // C

  /* ================= GEOMETRY & TRIG ================= */
  k('geo.pyth_hyp',         'Pythagoras: hypotenuse',            'geo', 1, 'proc', 'a² + b² = c²; know 3-4-5, 5-12-13, 8-15-17', { exams: 'SEF' });       // R
  k('geo.pyth_leg',         'Pythagoras: missing leg',           'geo', 1, 'proc', 'subtract: c² − a²', { exams: 'SEF' });                                // R
  k('geo.trig_ratio',       'sin, cos, tan as a ratio',          'geo', 1, 'proc', 'SOH CAH TOA: label the sides from θ first', { exams: 'SEF', notation: true }); // R
  k('geo.angle_sum',        'Angles in a triangle',              'geo', 1, 'fact', 'they add to 180°', { exams: 'SEF' });                                 // R
  k('geo.cyl_volume',       'Prism and cylinder volume',         'geo', 1, 'proc', 'base area × height', { exams: 'SEF' });                               // R
  k('geo.similar_side',     'Similar triangles',                 'geo', 1, 'proc', 'find the scale factor between matching sides', { exams: 'SEFI' });    // R
  k('geo.parallel_angles',  'Parallel-line angles',              'geo', 1, 'proc', 'corresponding and alternate angles are equal; co-interior add to 180°', { exams: 'SEF' }); // R C
  k('geo.perimeter_words',  'Rectangles in words',               'geo', 1, 'setup', 'write the length from the width, then the perimeter', { exams: 'SEF' }); // B
  k('geo.special_tri',      'Special triangles',                 'geo', 2, 'fact', '30-60-90: sides x, x√3, 2x. 45-45-90: x, x, x√2', { exams: 'SEF', fresh: true }); // R
  k('geo.cofunction',       'sin x = cos(90° − x)',              'geo', 2, 'fact', 'the sine of one acute angle is the cosine of the other', { exams: 'S', fresh: true, notation: true }); // R
  k('geo.radians',          'Radians',                           'geo', 2, 'fact', 'π radians = 180°', { exams: 'SFI', fresh: true });                    // R
  k('geo.circle_eq',        'Circle equation',                   'geo', 2, 'fact', '(x − a)² + (y − b)² = r²: centre (a, b), radius r', { exams: 'SFI', fresh: true }); // R
  k('geo.scale_area',       'Scale factor: area and volume',     'geo', 2, 'fact', 'lengths × k: areas × k², volumes × k³', { exams: 'SEF' });            // R
  k('geo.arc_len',          'Arcs and sectors',                  'geo', 2, 'proc', 'fraction of the circle = angle ÷ 360', { exams: 'SEF' });             // R
  k('geo.circle_general',   'Circle: complete the square',       'geo', 2, 'proc', 'group the x terms and the y terms, complete each square', { exams: 'SFI', fresh: true, needs: ['geo.circle_eq', 'adv.complete_sq'] }); // R (boss)

  /* ================= BRAZIL EXTRAS (ENEM / Fuvest; not on the SAT) ================= */
  k('br.factorial',         'Factorials',                        'br', 1, 'fact', 'n! = n × (n − 1) × … × 1', { exams: 'EFI' });                          // R
  k('br.comb_choose',       'Choosing a team',                   'br', 1, 'proc', 'count with order, then divide by the repeats', { exams: 'EFI' });      // R + boss
  k('br.dice_sum',          'Two dice',                          'br', 1, 'proc', '36 equally likely pairs: count the ones that work', { exams: 'EF' }); // R
  k('br.pa_nth',            'Arithmetic sequence: nth term',     'br', 1, 'proc', 'aₙ = a₁ + (n − 1)d', { exams: 'EFI' });                                // R
  k('br.log_def',           'What power?',                       'br', 2, 'fact', 'log₂ 32 asks: 2 to what power is 32?', { exams: 'EFI', fresh: true }); // R
})(typeof window !== 'undefined' ? window : globalThis);
