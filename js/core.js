/* OUTPOST core: save file, spaced-review scheduler, tutor report, shared UI parts, game registry + router, link parsing.
   Loads after kit.js / answers.js / skills.js / content-*.js. Loads in Node too (every DOM access is guarded).

   ============================== API REFERENCE (read this, not the code) ==============================
   Form names are 'reflex' | 'brief' | 'claim'. Game ids are 'asteroids' | 'rig' | 'bluff' | 'hub'.
   A "unit" is skill × form. Strings kept in the save (raw answers, prompts, setting values) are untrusted text, since a save can
   arrive through an import code or a link: run them through MP.util.esc before they go anywhere near innerHTML.

   ---- MP.clock ----
   MP.clock.now() → ms                       the suite's clock for dates and scheduling (not for frame timing)
   MP.clock.set(fn | null)                   tests: replace the clock

   ---- MP.store ----  (games never touch localStorage; one key, 'outpost.save')
   get() → state                             the live save object (schema in SPEC 4.4, plus away / intro / drill / lastBoss / leg); mutate, then save()
   save() → bool                             write now (false = not written).  persistent() → false when localStorage is unavailable (state lives in memory)
   status() → {persistent, saved, since}     saved:false = the last write failed (disk full); since = when the last good write happened.
                                             A failed write trims the save (log 1500, runs 100, no q/ref on old lines) and retries once; later
                                             saves keep trying. The key is never given up.
   Several tabs: every write first re-reads the key and merges another tab's writes in (log / runs united, each unit keeps the copy
       seen last, legs OR'd per day, Rep and bests = max). The 'storage' event and coming back to a hidden tab pull them in too
       (replaced on the home screen, merged while a game is mid-run) and fire a window event 'outpost-sync'. sync() does it now.
   addRep(n) → {rep, gained, rank, up}       up = true when the rank title changed
   rank(rep?) → {title, next, at, from, idx, pct, rep}     next / at = next title and the Rep it needs (null at the top)
   ranks() → [[0,'Rookie'], …]
   today(day?) → {key:'2026-12-07', a, r, b, n, done, q, need:8, stamp}   legs finished today (or on day, a key not in the future), n = how many,
                                             done = all three acts; q = real answers that day (record() lines not slow, not soft, not dry; a
                                             Today leg counts to its own day); stamp = done AND q ≥ 8 (a day saved before q existed keeps its stamp)
   markLeg('a'|'r'|'b' | gameId, day?) → today(day)         day: bank to the day the Today run began (a run that crosses midnight)
   leg() → {g, mode:'today', day, done:[skill ids], t} | null   the resume marker of a Today leg in progress (written when the leg
                                             mounts, units added as record() logs them, cleared when it banks or he quits). See opts.resume.
   week() → {days:[{key, dow:'Mon', a, r, b, n, done, q, stamp, today, future}×7], stamps, played, goal:3, need:8, legs:{a,r,b}}   Monday-first
   addRun({g, mode, secs, score, n, ok}) → {best, isBest, prev}     (MP.go's opts.bank does this for you)
   runs(gameId, k, mode?) → last k runs, newest first       [{t, g, mode, secs, score, n, ok}]
   best(gameId, mode?) → number | null
   setting(key, value?) → value              'sound' (bool) plus any small values a game wants kept: key /^[a-z][a-zA-Z0-9]{0,15}$/,
                                             value bool | number | string ≤ 40 (e.g. setting('bluffStake', 2), setting('rigCoached', true))
   export({log:300, runs:60}?) → 'O1.<base64url>.<check>'   compact URL-safe code; log / runs = how many recent entries to carry
                                             (measured on a 4-month save: ≈ 7k characters with {log:0, runs:0}, ≈ 18k by default: paste it, never link it;
                                              times inside a code are kept to the second)
   export({lite:true}) → report code           skill levels only (box, lapses, last 8 first tries, last wrong answers, median latency),
                                             this week's legs, mission, challenge: ≈ 0.9–2.3k characters, never more than 2,300 (a heavy save
                                             leaves its strongest skills out, weakest kept first), made for reply links. No log, no runs.
   decode(code) → {ok, state, lite?} | {ok:false, error}    validates and returns a clean state WITHOUT installing it (tutor reads a student's
                                             code); lite:true marks a report code (MP.report.text({state}) then gives the skill-level summary)
   import(code) → {ok} | {ok:false, error}                  validates, then REPLACES the save; refuses a report code
   migrate(anything) → state                 never throws; garbage in → fresh save out
   reset()                                   wipe (tutor panel only)

   ---- MP.sched ----  boxes 0–6, intervals [0,1,3,7,16,35,80] days
   record(id, form, {ok, ms, raw, game, err, stake, slow, q, ref, call}) → {box, moved, wasDue, first}
       ONE SCORED ATTEMPT at a unit: a rock resolved, a brief's first Run + asks, a table finished. Logs it and moves the box.
       raw = what he typed / his first equation · q = the prompt (HTML ok; kept as plain text, only when wrong) · ref = a correct
       equation (briefs) · call = true/false for a head-guess "Call it" · err = named error code · stake = 1–3 · ms = latency.
       Only the day's first record() on a unit can move its box (first:true in the result); later ones are logged and counted only.
       During a dry run (see MP.go) record() and note() write nothing; record() answers {box, moved:0, wasDue, first:false, dry:true}.
       slow:true = a timed rock landed unanswered: logged, never moves the box, still uses up the day's first attempt (the twin
       that follows the reveal cannot earn the promotion; the unit stays due, i.e. gold again next time).
       soft:true = too thin to grade (a Bluff table whose claims all happened to be true; a boss beaten with hints is a plain ok:false): logged
       (soft:1) and counted, never moves the box, does NOT use up the day's first attempt; result {box, moved:0, wasDue, first:false,
       soft:true}. A unit he has never met stays unmet, so it is dealt again as new.
       Placement (first-ever right → box 2) is for non-fresh fact/proc units only, and never for notation:true skills or claims.
   note(id, form, {ok, ms, raw, game, err, stake, q}) → undefined
       Log-only detail line (every other wrong string, every claim call). Never touches boxes or counts. Rule 7.3 = record() + note().
   Log line shape (MP.store.get().log): {t, s:skillId, f:'r'|'b'|'c', g:'a'|'r'|'b', ok:0|1, ms, a:raw, first:0|1, err?, stake?, slow?,
       soft?, d? (days since the unit was last seen, on first attempts), q?, ref?, call?:0|1}.  raw and ref keep 240 characters,
       q 160.  Runs keep the full game id in g.
   next(form, n, {exclude:[ids], boss:bool, seeded, focus}?) → [{id, form, why:'due'|'new'|'weak'|'probe'|'fill', focus, tier, gold, box}]
       Always n entries when at least one unlocked skill has content for that form (repeats skills if it must); [] when there is none.
       New units come in by skill prio (3 first), then by the SAT blueprint; the tutor's focus / fresh picks lead. The notation
       quota takes an unseen notation unit while any is left, then the least recently seen one.
       boss:true limits the pool to skills that have a boss form; next(form, 1, {boss:true}) never returns the previous sortie's
       boss skill when another exists. gold = was due (pay 3× / +1 bolt / gold table).
   plan(day?) → {acts, waves, rocks, briefs, tables, dry}  the shape of a Today run (day = the run's day key, default today): one run of
       three acts, {3, 1, 8, 1, 1, false} normally; {3, 1, 6, 2, 1, true} when the drill is running dry = more than 2 of 8 rocks would be
       fill / probes AND no new unit can come in (none left unseen, or the active cap is full). Fixed at the day's first call.
       Pass rocks / briefs / tables to the games as opts.n.
       seeded: challenge path, ignores the player's state. seeded:<number> seeds MP.rand first (you MP.unseed() later); seeded:true uses the
       current MP.rand stream. focus = patterns (defaults to the stored challenge's). Entries carry a state-independent tier: pass it to item().
   challenge({seed, focus}, n) → {rocks:[{id, form, tier, boss, item}], boss:{…}|null, focusUsed:[…], focusIgnored:[…], fellBack, bossFellBack}
       pre-generates a whole seeded sortie, then unseeds. Seeded sorties draw only from stage-1, non-fresh, non-Brazil reflex skills:
       fellBack = a focus was given and none of it matched (every such skill was used instead); focusIgnored = the patterns that
       matched nothing; bossFellBack = the boss came from outside the focus.
   challengeFocus(focus) → {focusUsed, focusIgnored, fellBack, skills:n}     the same check without generating anything (link builder)
   item(id, form, {boss, tier}?) → {id, form, tier, boss, item, twin()} | null     picks a form and calls gen(); twin() → a new item of the same form. With no tier given: about 70% from
       the unit's top tier (tier(id, form)) and 30% from the tiers below it, so the basics keep recurring; the result's tier says which.
       An explicit tier is exact. boss:true uses a boss form, falling back to the skill's hardest plain form.
   unlocked(id, state?) → bool
   tier(id, form) → 1..4 | null    the highest tier available up to 1 + floor(box / 2) for reflex and claim, 1 + box for briefs
   pace(id, form) → Cruise seconds | null (null = untimed drifter). Timed = kind fact/proc at box ≥ 2: 35 s until 3 latencies are on
       record, then clamp(3.5 × his median, 12, 50). Games multiply by MP.speed.factor(mode), then clamp to 8–150 s (Chill reaches 150).
   unit(id, form) → {seen, box, n, ok, due:bool, last, lapses}     box(id, form) → 0..6
   nextBounty(fromTomorrow?) → {inDays, key, dow:'Tuesday'} | null   when the next review comes due (never a count); inDays 0 = one is
                                             waiting now; pass true for "Done for today — next bounty Tuesday"; null = nothing scheduled yet
   stats() → { skills:[{id, name, dom, stage, kind, fresh, notation, tip, unlocked, seen, bounty,
                        forms:{reflex:{has, seen, box, n, ok, due}, brief:{…}, claim:{…}}}],     (registry order)
               doms:[{dom, name, total, unlocked, seen, solid}], totals:{total, unlocked, seen, solid} }

   ---- MP.speed ----  one global setting (setting 'speed'), read by a game each time it deals an item
   get() → 'chill' | 'cruise' | 'zoom'   (default 'cruise')        set(v) → v, fires window event 'outpost-speed' {detail:{speed}}
   factor(mode) → 3 | 1 | 0.7 (always 1 in 'challenge')          bonus(mode) → 1.25 for zoom, else 1 (always 1 in 'challenge')

   ---- MP.report ----
   text({state, days:14}?) → plain text, ≤ 15 lines          lines({…}) → the same as an array
       "Teach:" lines are per unit and quote each game in its own terms: Asteroids = the strings he typed, Rig = his first equation
       against a correct one, Bluff = the claims he believed / doubted (from the per-call note() lines; the table's q gist otherwise).
       Errors: one "Function notation:" line whenever that family shows up, then "Named errors:" with SPEC 4.6's codes by name
       (related codes folded in) and at most four of the rest. Rig's run diagnostics (rig_*, used_decoy…) go to the "Setup:" line.
       Delayed accuracy is given per game. "Never dealt yet:" names up to 4 unlocked units, highest prio first, that the queue has
       not reached. "Drill is running dry: time to unlock stage 2" appears when plan() was dry on the last 3 days played and no
       reflex unit is left unseen. With no log in the window (a quiet fortnight, or a report code) it summarises the skill levels.
   family(code) → the vocabulary code a code is counted under | 'fn_other' | null
   share({line, state}?) → score line + rank + report         the text he sends.   waLink(text) → https://wa.me/?text=…

   ---- MP.mission ----
   parse(hash?) → {kind:'mission'|'challenge'|'reply'|null, mission, challenge, reply, dev, devOpts, tutor, errors:[names]}
       Reads location.hash (or the string given), validates everything, stores a mission / challenge, clears the hash (a reply link's
       hash becomes #tutor; a string you pass in never touches the address bar). MP.mission.last = last result.
       mission link   #focus=alg.*,psd.pct_reverse&fresh=adv.vertex_form&stage=2&br=1&until=2026-12-14
       challenge link #seed=418&beat=1840&focus=alg.*            reply link #reply=1&seed=418&score=1910&save=<export code>
       A reply is never installed: read it from MP.mission.last.reply = {seed, score, state|null} and show MP.report.text({state}).
       dev link #dev=<gameId>[&mode=today][&seed=5&beat=100&focus=alg.*] → {dev, devOpts}: stored nowhere, hash left alone.
       A mission link replaces focus/until, sets stage/br when given, and only ever adds to the fresh list (nothing re-locks).
   link({focus, fresh, stage, br, until} | {seed, beat, focus} | {reply:true, seed, score, save}, base?) → url string
       reply: save:true, or any save longer than 2,000 characters, is replaced by this device's report code (export({lite:true})),
       which keeps the whole link around 1–2.4k characters.
   get() → mission      focus() → the active focus patterns ([] once `until` has passed)
   set({focus, fresh, stage, br, until}) → mission      apply locally, with a link's meaning: focus and until are replaced (left out =
       cleared), fresh only grows, stage and br keep their current values unless given
   challenge() → {seed, beat, focus, set, score} | null         clearChallenge()

   ---- MP.game / MP.go ----
   MP.game({id, name, blurb, mount(root, opts), unmount()})      MP.game.get(id) · MP.game.list() → registered games except hub and dev tools
   MP.go(id, opts?)       unmounts what is there, empties #app, sets <body data-game="id">, mounts. Unknown id → hub. No hub registered → plain launcher.
   MP.boot()              what index.html calls: MP.mission.parse(), then MP.go(the #dev target, or 'hub'). Returns the parse result.
       After boot core also handles hashchange itself (a mission / challenge / reply / #tutor / #dev link pasted into an open tab):
       same parse + go, and the event stops there, so a later hashchange listener never sees a link core has handled.
       The hub only has to read MP.mission.last when it mounts (kind, tutor, reply).
   MP.go(id, {dry:true, …})   a dry run: the game plays normally, but nothing reaches the save. opts.dry is true, bank() returns its
       summary (dry:true, gained 0) without writing rep / run / leg / challenge score, record() and note() no-op, intro cards are not
       marked seen. Ends at the next MP.go. MP.go.dry() → bool. For the tutor's own seeded sortie:
       MP.go('asteroids', {mode:'challenge', dry:true, challenge:{seed, beat:0, focus}, onDone: result => …})
   opts a game receives: { mode:'today'|'free'|'challenge', dry:bool, n?, challenge?:{seed, beat, focus}, day?, resume?, run?,
       run      (today mode) {act:1|2|3, of:3, pot: points carried in, day}. End the act with result.pot = the run pot after it
                (points: Asteroids pot + banked score · Rig pot + 10 a bolt · Bluff bankroll × 10). Left out, the hub uses
                pot + score (Asteroids) / pot + 10 × score (Rig, Bluff). Removed in every other mode.
       day      (today mode) the day key the leg banks to, fixed when it mounts; the hub passes the run's day so a run that crosses
                midnight stays on the day it began.
       resume   (today mode, optional) {done:[skill ids]} = units of this leg already recorded before a reload or a killed tab.
                Deal only the rest: leave these ids out of next() (exclude) and shorten the leg by done.length (n − done.length,
                at least 1). A game that ignores it deals a full leg; the units already recorded then only log (no box moves twice
                in a day), which is safe.
       bank(result) → {score, rep, gained, rank, rankUp, best, isBest, prev:[last 3 runs before this one], today}
           Call it the moment the run ends (before your end screen). It records the run, adds result.rep to Rep, marks today's leg in
           'today' mode, stores a challenge score. It runs once; later calls return the same summary. Do NOT call addRep/addRun/markLeg yourself.
       onDone(result) }   leave the game. Banks first if you have not. onDone() with no result = he quit: nothing is recorded.
   result = {score, n, ok, secs, rep, lines:[html…], misses:[{id, form}], pot?}. A caller's own onDone gets (result, summary); default is MP.go('hub').
       score = Asteroids points · Rig bolts · Bluff chips won. rep may be left out: bank then applies score ÷ 10 · 10 per bolt · 5 per chip.
   MP.go.current() → id      MP.go.dry() → bool

   ---- MP.ui ----
   el(tag, cls?, html?) → element
   keypad(parent, {onKey, keys?}) → {el, destroy(), lock(bool), press(k)}
       onKey(k): '0'…'9' '-' '/' '.' 'back' 'enter'. A key lights on pointerdown and types on pointerup (finger moved ≤ 10 px and
       still on the key), so a scroll that starts on the pad types nothing. Hardware keys are forwarded too while attached (',' counts as '.'); Enter belongs
       to the pad even when another button has focus, so lock(true) while a dialog is up (locked = no onKey, keys behave normally).
       keys: your own rows, e.g. [['1','2','3'],['back','0','enter']]; a key may be {k:'bank', label:'Bank', cls:'wide'}.
   toast(msg, ms?)       sfx('ok'|'no'|'boom'|'bank'|'tick'|'win'|'jam')   never throws; silent until the first tap has ended (the
                         AudioContext is made just after it, never inside it), while the page is hidden, and when sound is off
   intro(units, done)    intro cards for fresh skills he has never seen (units = next() entries or ids); calls done() (at once if none).
                         If MP.go changes the screen while cards are up, the overlay is removed and done() is NOT called.
   speedPill(parent, {mode}) → {el, destroy()}   snail / play / comet (Chill / Cruise / Zoom; drawn by js/art.js), current one lit; a tap sets MP.speed from the
                         next item on. mode 'challenge' = locked. 44 px targets. Never over the question or next to the pad's submit.
   loop(fn) → {stop(), pause(), resume()}    fn(dt, t) each frame in seconds from performance.now(); skips hidden tabs; dt ≤ 0.1
   plain(html) → text    MP.fmt HTML flattened to one line (fractions become a/b)

   ---- RECIPES ----
   Asteroids  units = MP.sched.next('reflex', 16) → MP.ui.intro(units, start). Per rock: it = MP.sched.item(u.id, 'reflex');
              MP.sched.pace(u.id, 'reflex') → fall seconds, or null = blue drifter; u.gold → 3×.
              each wrong shot   → note(id, 'reflex', {ok:false, raw, ms, err: MP.ans.trap(it.item, raw), q: it.item.p})
              rock resolved     → record(id, 'reflex', {ok: killed (not cracked open, not landed), slow: landed, ms, raw, q: it.item.p})
              (once per rock: a typo he fixes costs the jam, not the box; a twin or rematch is a later record() and cannot move it)
              boss: b = next('reflex', 1, {boss:true, exclude:ids})[0] → item(b.id, 'reflex', {boss:true}).  challenge mode:
              MP.sched.challenge(opts.challenge, 16) gives the same rocks + boss for a seed on every device (twins and the
              rematch afterwards: item(id, 'reflex', {tier}), unseeded).
   Rig        next('brief', n) → item(id, 'brief') → once per brief: record(id, 'brief', {ok: firstRunPassed && asksRight,
              raw: his first equation, ref: item.model[0], call: true|false if he called it, ms, q: the brief text}).
              MP.sched.box(id, 'brief') ≥ 3 → hand-crank step.  u.gold → returning client.
   Bluff      next('claim', n) → item(id, 'claim') → per claim: note(id, 'claim', {ok, stake, raw:'T'|'B', q: claim.says,
              err: claim.err when he fell for it}); per table: record(id, 'claim', {ok: every call + locate/repair right, ms}).
   Every game s = opts.bank(result) when the run ends → end screen (s.prev, s.best, s.rankUp…) → opts.onDone(result) to leave.
   Hub        MP.store.today() / week() / rank(), MP.sched.stats() / nextBounty(true), MP.report.share(), MP.mission.last (reply,
              tutor), MP.go('asteroids', {mode:'today', onDone: (result, summary) => next leg}).
              Reply link: MP.mission.link({reply:true, seed, score, save:true}). Reading one: MP.report.text({state: last.reply.state}).
   ===================================================================================================== */
(function (root) {
  'use strict';
  const MP = root.MP = root.MP || {};
  const U = MP.util, esc = U.esc;
  const win = typeof window !== 'undefined' ? window : null;
  const doc = typeof document !== 'undefined' ? document : null;
  MP.VERSION = '1.0';

  const DAY = 864e5, SCHEMA = 1, KEY = 'outpost.save', LOG_CAP = 4000, RUN_CAP = 400;
  const FORMS = ['reflex', 'brief', 'claim'];
  const F_LETTER = { reflex: 'r', brief: 'b', claim: 'c' };
  const G_LETTER = { asteroids: 'a', rig: 'r', bluff: 'b' };
  const G_FORM = { asteroids: 'reflex', rig: 'brief', bluff: 'claim' };
  const G_DEFAULT = { reflex: 'a', brief: 'r', claim: 'b' };
  const INTERVALS = [0, 1, 3, 7, 16, 35, 80];
  const CAPS = { reflex: 30, brief: 8, claim: 12 };       // active units (box ≤ 3) per form
  const NOTE_EVERY = { reflex: 8, claim: 4 };             // function-notation quota: at least 1 in this many
  const RANKS = [[0, 'Rookie'], [200, 'Deckhand'], [600, 'Rigger'], [1500, 'Pilot'], [3000, 'Ace'], [6000, 'Captain'], [12000, 'Legend']];
  const ID_RE = /^[a-z]{1,8}\.[a-z0-9_]{1,40}$/, PAT_RE = /^[a-z]{1,8}\.(\*|[a-z0-9_]{1,40}\*?)$/;
  const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/, ERR_RE = /^[a-z][a-z0-9_]{0,39}$/, SAFE_RE = /^[A-Za-z0-9_.,*\-]*$/;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOWS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /* ---------- small helpers ---------- */
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const arr = v => (Array.isArray(v) ? v : []);
  const fin = v => typeof v === 'number' && isFinite(v);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const int = (v, lo, hi, d) => (fin(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
  const text = (v, max) => (typeof v === 'string' || fin(v) ? String(v).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, max) : '');
  const ts = (v, d) => (fin(v) && v > 1.5e12 && v < 4.2e12 ? Math.round(v) : d);
  const nfmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const warn = e => { try { if (root.console) root.console.error(e); } catch (x) {} };

  let clockFn = null;
  MP.clock = { now: () => (clockFn ? clockFn() : Date.now()), set: fn => { clockFn = typeof fn === 'function' ? fn : null; } };
  const now = () => MP.clock.now();

  /* days are the device's local calendar days */
  const pad2 = n => (n < 10 ? '0' : '') + n;
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const dayNum = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
  const dayStart = (t, plus) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (plus || 0)).getTime(); };
  const keyTime = key => { const m = typeof key === 'string' && DAY_RE.exec(key); if (!m) return null; const t = new Date(+m[1], +m[2] - 1, +m[3]).getTime(); return isFinite(t) && dayKey(t) === key ? t : null; };
  const shortDate = t => { const d = new Date(t); return MONTHS[d.getMonth()] + ' ' + d.getDate(); };

  /* a keypad string as the report prints it: the pad's ASCII hyphen is a real minus sign */
  const keyed = a => String(a).replace(/-/g, '−');
  /* a brief's first equation against a correct one; a rig that passed but was followed by the wrong answer pick says so */
  const wrote = e => {
    const m = / → answered "(.*)"$/.exec(e.a);
    if (m) return 'built "' + cut(e.a.slice(0, m.index), 90) + '" right, then answered ' + cut(m[1], 50) + ' instead of what was asked';
    return 'wrote "' + cut(e.a, 90) + '"' + (e.ref ? ', a correct one is "' + cut(e.ref, 90) + '"' : '');
  };
  /* MP.fmt HTML → one line of plain text (for the log and the report) */
  function plain(h) {
    return String(h == null ? '' : h)
      .replace(/<sup>([^<]*)<\/sup>/g, '^$1').replace(/<sub>([^<]*)<\/sub>/g, '_$1')
      .replace(/<span class="frac"><span>([^<]*)<\/span><span>([^<]*)<\/span><\/span>/g, '$1/$2')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<br\s*\/?>|<\/(div|p|li)>/gi, ' ; ').replace(/<[^>]*>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ').replace(/^( ?; ?)+|( ?; ?)+$/g, '').trim();
  }

  /* =====================================================================================
     STORE
     ===================================================================================== */
  const freshMission = () => ({ focus: [], fresh: [], stage: 1, br: false, until: null, set: 0 });
  const freshState = () => ({ schema: SCHEMA, created: now(), settings: { sound: true }, rep: 0, sk: {}, log: [], runs: [], days: {},
    mission: freshMission(), challenge: null, best: {}, away: null, intro: {}, drill: [], lastBoss: '', leg: null });
  const newUnit = () => ({ box: 0, due: 0, last: 0, n: 0, ok: 0, ms: [], first: [], lapses: 0, errs: [], plus2: false });

  const SET_RE = /^[a-z][a-zA-Z0-9]{0,15}$/, okSetting = v => typeof v === 'boolean' || fin(v) || (typeof v === 'string' && v.length <= 40);
  const cleanPats = (v, re, max) => { const out = []; for (const p of arr(v)) { if (out.length >= max) break; if (typeof p === 'string' && p.length <= 50 && re.test(p) && out.indexOf(p) < 0) out.push(p); } return out; };
  function cleanMission(r) {
    const m = freshMission(); if (!isObj(r)) return m;
    m.focus = cleanPats(r.focus, PAT_RE, 12); m.fresh = cleanPats(r.fresh, ID_RE, 40);
    m.stage = int(r.stage, 1, 3, 1); m.br = r.br === true || r.br === 1;
    m.until = keyTime(r.until) !== null ? r.until : null; m.set = ts(r.set, 0);
    return m;
  }
  function cleanChallenge(r) {
    if (!isObj(r)) return null;
    const seed = int(r.seed, 0, 4294967295, 0); if (!seed) return null;
    return { seed, beat: int(r.beat, 0, 9999999, 0), focus: cleanPats(r.focus, PAT_RE, 12), set: ts(r.set, 0), score: r.score == null ? null : int(r.score, 0, 9999999, null) };
  }
  function cleanUnit(r) {
    if (!isObj(r)) return null;
    const u = newUnit();
    u.n = int(r.n, 0, 1e6, 0); if (!u.n) return null;
    u.box = int(r.box, 0, 6, 0); u.due = ts(r.due, 0); u.last = ts(r.last, 0); u.ok = int(r.ok, 0, u.n, 0);
    u.ms = arr(r.ms).filter(fin).map(x => int(x, 0, 6e5, 0)).slice(-8);
    u.first = arr(r.first).map(x => (x ? 1 : 0)).slice(-8);
    u.lapses = int(r.lapses, 0, 1e6, 0); u.errs = arr(r.errs).map(x => text(x, 60)).filter(Boolean).slice(-5); u.plus2 = r.plus2 === true;
    return u;
  }
  function cleanLog(e) {
    if (!isObj(e) || typeof e.s !== 'string' || !ID_RE.test(e.s)) return null;
    const t = ts(e.t, 0); if (!t) return null;
    const o = { t, s: e.s, f: e.f === 'b' || e.f === 'c' ? e.f : 'r', g: e.g === 'r' || e.g === 'b' ? e.g : 'a', ok: e.ok ? 1 : 0, ms: int(e.ms, 0, 6e5, 0), a: text(e.a, 240), first: e.first ? 1 : 0 };
    if (typeof e.err === 'string' && ERR_RE.test(e.err)) o.err = e.err;
    const stake = int(e.stake, 1, 3, 0); if (stake) o.stake = stake;
    if (e.slow) o.slow = 1;
    const d = int(e.d, 1, 9999, 0); if (d) o.d = d;
    const q = text(e.q, 160); if (q) o.q = q;
    const ref = text(e.ref, 240); if (ref) o.ref = ref;
    if (e.soft) o.soft = 1;
    if (e.call === 0 || e.call === 1) o.call = e.call;
    return o;
  }
  function cleanRun(r) {
    if (!isObj(r)) return null;
    const t = ts(r.t, 0), g = typeof r.g === 'string' && /^[a-z]{1,12}$/.test(r.g) ? r.g : null; if (!t || !g) return null;
    const n = int(r.n, 0, 1e4, 0);
    return { t, g, mode: r.mode === 'today' || r.mode === 'challenge' ? r.mode : 'free', secs: int(r.secs, 0, 86400, 0), score: int(r.score, -1e7, 1e7, 0), n, ok: int(r.ok, 0, n, 0) };
  }
  /* rebuild a save from anything, keeping only what validates */
  function sanitize(raw) {
    const S = freshState(); if (!isObj(raw)) return S;
    S.created = ts(raw.created, S.created);
    if (isObj(raw.settings)) Object.keys(raw.settings).slice(0, 40).forEach(k => { const v = raw.settings[k]; if (SET_RE.test(k) && okSetting(v) && Object.keys(S.settings).length < 24) S.settings[k] = v; });
    S.settings.sound = S.settings.sound !== false;
    S.rep = int(raw.rep, 0, 1e9, 0);
    if (isObj(raw.sk)) Object.keys(raw.sk).slice(0, 600).forEach(id => {
      if (!ID_RE.test(id) || !isObj(raw.sk[id])) return;
      const o = {}; let any = false;
      FORMS.forEach(f => { const u = cleanUnit(raw.sk[id][f]); if (u) { o[f] = u; any = true; } });
      if (any) S.sk[id] = o;
    });
    S.log = arr(raw.log).slice(-LOG_CAP).map(cleanLog).filter(Boolean);
    S.runs = arr(raw.runs).slice(-RUN_CAP).map(cleanRun).filter(Boolean);
    if (isObj(raw.days)) Object.keys(raw.days).filter(k => keyTime(k) !== null).sort().slice(-800).forEach(k => {
      const d = raw.days[k]; if (!isObj(d)) return; S.days[k] = { a: d.a ? 1 : 0, r: d.r ? 1 : 0, b: d.b ? 1 : 0 }; if (fin(d.q)) S.days[k].q = int(d.q, 0, 1e5, 0);
    });
    S.mission = cleanMission(raw.mission);
    S.challenge = cleanChallenge(raw.challenge);
    if (isObj(raw.best)) Object.keys(raw.best).slice(0, 40).forEach(k => { if (/^[a-z]{1,12}(\.[a-z]{1,12})?$/.test(k) && fin(raw.best[k])) S.best[k] = int(raw.best[k], -1e7, 1e7, 0); });
    if (isObj(raw.away) && keyTime(raw.away.day) !== null) { S.away = { day: raw.away.day, done: {} }; if (isObj(raw.away.done)) FORMS.forEach(f => { if (raw.away.done[f]) S.away.done[f] = 1; }); }
    if (isObj(raw.intro)) Object.keys(raw.intro).slice(0, 600).forEach(id => { if (ID_RE.test(id)) S.intro[id] = 1; });
    S.lastBoss = typeof raw.lastBoss === 'string' && ID_RE.test(raw.lastBoss) ? raw.lastBoss : '';
    S.drill = arr(raw.drill).filter(x => isObj(x) && keyTime(x.d) !== null).slice(-6).map(x => ({ d: x.d, dry: x.dry ? 1 : 0 }));
    S.leg = cleanLeg(raw.leg);
    return S;
  }
  /* the resume marker of a Today leg in progress: {g: gameId, mode:'today', day, done:[skill ids already recorded], t} */
  function cleanLeg(r) {
    if (!isObj(r) || !own(G_LETTER, r.g) || keyTime(r.day) === null) return null;
    const done = []; arr(r.done).forEach(id => { if (typeof id === 'string' && ID_RE.test(id) && done.indexOf(id) < 0 && done.length < 200) done.push(id); });
    return { g: r.g, mode: 'today', day: r.day, done, t: ts(r.t, 0) };
  }
  /* any older (or broken) save → the current schema. Schema steps go here: if (v < 2) { … } */
  function migrate(raw) {
    let s;
    try { s = sanitize(raw); } catch (e) { s = freshState(); }
    s.schema = SCHEMA;
    return s;
  }

  /* Several tabs can hold the same save (every WhatsApp link may open a new one). Each tab keeps the disk text it last read or
     wrote (diskText); before a write it re-reads the key and, when another tab has written since, merges that in first. The
     'storage' event and coming back to a tab pull the other tab's writes in as they happen. A save with a different `created`
     is another save altogether (reset / import in the other tab): it replaces this one. */
  let S = null, ls = null, saveTimer = null, diskText = null, savedAt = 0, saveFailed = false;
  function load() {
    let rawText = null; ls = null;
    try { ls = root.localStorage || null; if (ls) rawText = ls.getItem(KEY); } catch (e) { ls = null; }
    let parsed = null;
    if (rawText) { try { parsed = JSON.parse(rawText); } catch (e) { parsed = null; } }
    S = migrate(parsed); diskText = rawText; savedAt = now(); saveFailed = false;
    if (ls && !(isObj(parsed) && ts(parsed.created, 0))) write();     // claim the key at once, so a second tab adopts this save's identity
  }
  const get = () => { if (!S) load(); return S; };
  /* the save on disk, when it is a real one (a missing or broken key is nobody's save) */
  function readDisk() {
    let t = null; try { t = ls.getItem(KEY); } catch (e) { return null; }
    if (t == null || t === diskText) return null;
    let raw = null; try { raw = JSON.parse(t); } catch (e) { return null; }
    if (!isObj(raw) || !ts(raw.created, 0)) return null;
    return { text: t, state: migrate(raw) };
  }
  /* two copies of the same save → one: logs and runs are unions (keyed by time + skill + form / time + game, duplicates within
     one copy kept), each unit keeps the copy seen last, legs are OR'd per day, Rep and bests take the max */
  function union(mine, theirs, key, cap) {
    const have = new Map(), seen = new Map(), extra = [];
    mine.forEach(e => { const k = key(e); have.set(k, (have.get(k) || 0) + 1); });
    theirs.forEach(e => { const k = key(e), n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n > (have.get(k) || 0)) extra.push(e); });
    if (!extra.length) return mine;
    const all = mine.concat(extra).map((e, i) => [e, i]).sort((x, y) => x[0].t - y[0].t || x[1] - y[1]).map(x => x[0]);
    return all.length > cap ? all.slice(-cap) : all;
  }
  function mergeSave(a, b) {
    a.rep = Math.max(a.rep, b.rep);
    a.log = union(a.log, b.log, e => e.t + '|' + e.s + '|' + e.f, LOG_CAP);
    a.runs = union(a.runs, b.runs, r => r.t + '|' + r.g, RUN_CAP);
    Object.keys(b.sk).forEach(id => { const x = a.sk[id] || (a.sk[id] = {}); FORMS.forEach(f => { const u = b.sk[id][f]; if (u && (!x[f] || u.last > x[f].last)) x[f] = u; }); });
    Object.keys(b.days).forEach(k => { const d = b.days[k], m = a.days[k] || (a.days[k] = { a: 0, r: 0, b: 0 }); m.a |= d.a; m.r |= d.r; m.b |= d.b; if (fin(d.q)) m.q = Math.max(m.q || 0, d.q); });
    Object.keys(b.best).forEach(k => { a.best[k] = own(a.best, k) ? Math.max(a.best[k], b.best[k]) : b.best[k]; });
    Object.keys(b.intro).forEach(id => { a.intro[id] = 1; });
    Object.keys(b.settings).forEach(k => { if (!own(a.settings, k) && Object.keys(a.settings).length < 24) a.settings[k] = b.settings[k]; });
    if (b.mission.set > a.mission.set) a.mission = b.mission;
    if (b.challenge && (!a.challenge || b.challenge.set > a.challenge.set)) a.challenge = b.challenge;
    else if (b.challenge && a.challenge.seed === b.challenge.seed && b.challenge.score != null) a.challenge.score = Math.max(a.challenge.score || 0, b.challenge.score);
    const dr = a.drill.slice(); b.drill.forEach(x => { if (!dr.some(y => y.d === x.d)) dr.push(x); });
    a.drill = dr.sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0)).slice(-6);
    if (!a.away && b.away) a.away = b.away;
    if (!a.lastBoss) a.lastBoss = b.lastBoss;
    if (!a.leg) a.leg = b.leg;
    else if (b.leg && b.leg.g === a.leg.g && b.leg.day === a.leg.day) b.leg.done.forEach(id => { if (a.leg.done.indexOf(id) < 0) a.leg.done.push(id); });
    return a;
  }
  /* replace the live save's contents in place (games may hold a reference to it) */
  function adopt(next) { Object.keys(S).forEach(k => { delete S[k]; }); Object.assign(S, next); }
  const midRun = () => !!(current && current.id !== 'hub' && current.def);
  function announceSync() { try { if (win && win.dispatchEvent && typeof win.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent('outpost-sync')); } catch (e) {} }
  /* pull another tab's writes in: replaced when nothing here is pending, merged when a game is mid-run or a write is queued */
  function syncFromDisk() {
    if (!S || !ls) return false;
    const d = readDisk(); if (!d) return false;
    if (d.state.created !== S.created || (!midRun() && !saveTimer)) adopt(d.state); else mergeSave(S, d.state);
    diskText = d.text;
    announceSync();
    return true;
  }
  /* when the disk is full: keep the recent past, drop the bulk */
  function trim(st) {
    if (st.log.length > 1500) st.log = st.log.slice(-1500);
    if (st.runs.length > 100) st.runs = st.runs.slice(-100);
    const keep = st.log.length - 300; st.log.forEach((e, i) => { if (i < keep) { delete e.q; delete e.ref; } });
  }
  function write() {
    let txt = JSON.stringify(S);
    try { ls.setItem(KEY, txt); diskText = txt; savedAt = now(); saveFailed = false; return true; } catch (e) {}
    trim(S); txt = JSON.stringify(S);
    try { ls.setItem(KEY, txt); diskText = txt; savedAt = now(); saveFailed = false; return true; } catch (e) {}
    saveFailed = true;                       // keep the key and try again on the next save; the hub says what is at risk
    return false;
  }
  function flush(replace) {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!S || !ls) return false;
    if (replace !== true) {                  // reset / import write over whatever is there; everything else merges first
      const d = readDisk();
      if (d && d.state.created !== S.created) { adopt(d.state); diskText = d.text; announceSync(); return true; }
      if (d) mergeSave(S, d.state);
    }
    return write();
  }
  /* writes that happen many times a minute are batched; anything pending is flushed when the page is hidden */
  function saveSoon() { if (!doc) return flush(); if (!saveTimer) saveTimer = setTimeout(flush, 400); return true; }
  if (doc) {
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) { if (saveTimer) flush(); } else syncFromDisk(); });
    if (win) {
      win.addEventListener('pagehide', () => { if (saveTimer) flush(); });
      win.addEventListener('storage', e => { if (e && (e.key === KEY || e.key === null)) syncFromDisk(); });
    }
  }

  function rank(rep) {
    rep = fin(rep) ? rep : get().rep;
    let i = 0; while (i + 1 < RANKS.length && rep >= RANKS[i + 1][0]) i++;
    const nx = RANKS[i + 1] || null, from = RANKS[i][0];
    return { title: RANKS[i][1], next: nx ? nx[1] : null, at: nx ? nx[0] : null, from, idx: i, rep, pct: nx ? (rep - from) / (nx[0] - from) : 1 };
  }
  function addRep(n) {
    const st = get(), before = rank(st.rep).idx, gained = int(n, 0, 1e6, 0);
    st.rep = Math.min(1e9, st.rep + gained);
    const r = rank(st.rep);
    if (gained) saveSoon();
    return { rep: st.rep, gained, rank: r, up: r.idx > before };
  }
  /* a day key that may be banked to: a real calendar day, not in the future */
  const legDay = day => (keyTime(day) !== null && keyTime(day) <= now() ? day : dayKey(now()));
  /* the weekly stamp: all three acts done AND at least STAMP_Q real answers that day (record() lines that are not slow, not soft,
     not dry: counted in days[key].q). A day saved before the count existed (no q) keeps the stamp its three legs earned. */
  const STAMP_Q = 8;
  function dayRec(key, d) {
    const o = { key, a: d.a ? 1 : 0, r: d.r ? 1 : 0, b: d.b ? 1 : 0 }; o.n = o.a + o.r + o.b; o.done = o.n === 3;
    o.q = fin(d.q) ? d.q : 0; o.need = STAMP_Q; o.stamp = o.done && (!fin(d.q) || d.q >= STAMP_Q);
    return o;
  }
  function today(st, day) {
    st = st || get(); const key = day == null ? dayKey(now()) : legDay(day);
    return dayRec(key, st.days[key] || {});
  }
  /* one real answer → the day it belongs to (a Today leg's own day, so a run that crosses midnight counts where it began) */
  function countAnswer(day) {
    const st = get(), key = day && keyTime(day) !== null ? day : dayKey(now()), d = st.days[key] || (st.days[key] = { a: 0, r: 0, b: 0, q: 0 });
    d.q = Math.min(1e5, (d.q || 0) + 1);
  }
  function markLeg(leg, day) {
    const st = get(), l = G_LETTER[leg] || leg, key = day == null ? dayKey(now()) : legDay(day);
    if (l === 'a' || l === 'r' || l === 'b') { (st.days[key] || (st.days[key] = { a: 0, r: 0, b: 0, q: 0 }))[l] = 1; flush(); }
    return today(st, key);
  }
  function week(st) {
    st = st || get(); const t = now(), dow = (new Date(t).getDay() + 6) % 7, days = [], legs = { a: 0, r: 0, b: 0 };
    let stamps = 0, played = 0;
    for (let i = 0; i < 7; i++) {
      const dt = dayStart(t, i - dow), key = dayKey(dt), d = st.days[key] || {};
      const o = Object.assign(dayRec(key, d), { dow: DOWS[(i + 1) % 7].slice(0, 3), today: i === dow, future: i > dow });
      delete o.need;
      if (o.stamp) stamps++; if (o.n) played++; legs.a += o.a; legs.r += o.r; legs.b += o.b;
      days.push(o);
    }
    return { days, stamps, played, goal: 3, legs, need: STAMP_Q };
  }
  function runs(g, k, mode) { const out = [], all = get().runs; for (let i = all.length - 1; i >= 0 && out.length < (k || 3); i--) if (all[i].g === g && (!mode || all[i].mode === mode)) out.push(all[i]); return out; }
  function best(g, mode) { const b = get().best, k = mode ? g + '.' + mode : g; return own(b, k) ? b[k] : null; }
  function addRun(r) {
    const st = get(), run = cleanRun(Object.assign({}, r, { t: now() })); if (!run) return { best: null, isBest: false, prev: [] };
    const prev = runs(run.g, 3, run.mode), k = run.g + '.' + run.mode, old = own(st.best, k) ? st.best[k] : null;
    st.runs.push(run); if (st.runs.length > RUN_CAP) st.runs.splice(0, st.runs.length - RUN_CAP);
    st.best[k] = old === null ? run.score : Math.max(old, run.score);
    st.best[run.g] = own(st.best, run.g) ? Math.max(st.best[run.g], run.score) : run.score;
    if (st.away && G_FORM[run.g]) st.away.done[G_FORM[run.g]] = 1;
    flush();
    return { best: st.best[k], isBest: old !== null && run.score > old, prev };
  }
  function setting(key, value) {
    const st = get(); if (typeof key !== 'string' || !SET_RE.test(key)) return undefined;
    if (value !== undefined && okSetting(value) && (own(st.settings, key) || Object.keys(st.settings).length < 24)) { st.settings[key] = key === 'sound' ? !!value : value; flush(); }
    return own(st.settings, key) ? st.settings[key] : undefined;
  }

  /* ---------- export / import: packed JSON → LZW → base64url, with a checksum ---------- */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const B64_AT = {}; for (let i = 0; i < 64; i++) B64_AT[B64[i]] = i;
  function b64enc(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? B64[n & 63] : '');
    }
    return s;
  }
  function b64dec(s) {
    const out = []; let buf = 0, bits = 0;
    for (let i = 0; i < s.length; i++) { const v = B64_AT[s[i]]; if (v === undefined) return null; buf = (buf << 6) | v; bits += 6; if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); buf &= (1 << bits) - 1; } }
    return out;
  }
  const bitlen = x => 32 - Math.clz32(x);
  const codeWidth = n => Math.min(16, Math.max(9, bitlen(n)));
  function lzw(str) {   // str is pure ASCII
    const dict = new Map(), out = []; let nextCode = 256, w = '', buf = 0, bits = 0;
    const emit = s => { const code = s.length === 1 ? s.charCodeAt(0) : dict.get(s); buf |= code << bits; bits += codeWidth(nextCode - 1); while (bits >= 8) { out.push(buf & 255); buf >>>= 8; bits -= 8; } };
    for (let i = 0; i < str.length; i++) {
      const c = str[i], wc = w + c;
      if (w === '' || dict.has(wc)) { w = wc; continue; }
      emit(w);
      if (nextCode < 65536) dict.set(wc, nextCode++);
      w = c;
    }
    if (w !== '') emit(w);
    if (bits > 0) out.push(buf & 255);
    return out;
  }
  function unlzw(bytes, cap) {   // null on a malformed stream or when the output would pass `cap` characters
    const dict = [], out = []; let pos = 0, buf = 0, bits = 0, nextCode = 256, total = 0, w = null;
    for (;;) {
      const width = w === null ? 9 : codeWidth(nextCode);
      while (bits < width && pos < bytes.length) { buf |= bytes[pos++] << bits; bits += 8; }
      if (bits < width) break;
      const code = buf & ((1 << width) - 1); buf >>>= width; bits -= width;
      let entry;
      if (code < 256) entry = String.fromCharCode(code);
      else if (w === null) return null;
      else if (code < nextCode) entry = dict[code - 256];
      else if (code === nextCode && nextCode < 65536) entry = w + w[0];
      else return null;
      if (entry === undefined) return null;
      if (w !== null && nextCode < 65536) { dict[nextCode - 256] = w + entry[0]; nextCode++; }
      out.push(entry); total += entry.length; if (total > cap) return null;
      w = entry;
    }
    return out.join('');
  }
  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
  const ascii = s => s.replace(/[\u007f-\uffff]/g, c => '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4));

  const UNIT_KEYS = ['box', 'due', 'last', 'n', 'ok', 'ms', 'first', 'lapses', 'errs', 'plus2'];
  const LOG_EXTRA = ['err', 'stake', 'd', 'q', 'ref', 'call', 'soft'];
  const packBase = created => (fin(created) ? Math.floor(created / 60000) * 60000 : 0);
  function pack(st, nLog, nRuns) {
    const ids = [], at = new Map(), idx = id => { if (!at.has(id)) { at.set(id, ids.length); ids.push(id); } return at.get(id); };
    const base = packBase(st.created);   // unit times travel as minutes (due) and seconds (last) from the save's birth
    const sk = []; Object.keys(st.sk).forEach(id => FORMS.forEach(f => { const u = st.sk[id][f]; if (u) sk.push([idx(id), F_LETTER[f]].concat(UNIT_KEYS.map(k => (k === 'plus2' ? (u[k] ? 1 : 0) : k === 'due' ? Math.round((u.due - base) / 60000) : k === 'last' ? Math.round((u.last - base) / 1000) : u[k])))); }));
    let prev = 0;
    const lg = (nLog ? st.log.slice(-nLog) : []).map(e => {
      const dt = Math.round((e.t - prev) / 1000); prev += dt * 1000;
      const a = [dt, idx(e.s), e.f + e.g, (e.ok ? 1 : 0) | (e.first ? 2 : 0) | (e.slow ? 4 : 0), e.ms, e.a], x = {}; let any = false;
      LOG_EXTRA.forEach(k => { if (e[k] !== undefined) { x[k] = e[k]; any = true; } });
      if (any) a.push(x);
      return a;
    });
    const rest = {}; ['schema', 'created', 'settings', 'rep', 'days', 'mission', 'challenge', 'best', 'away', 'intro', 'drill', 'lastBoss'].forEach(k => { rest[k] = st[k]; });
    rest.runs = nRuns ? st.runs.slice(-nRuns) : [];
    return { k: 'outpost', v: 1, st: rest, ids, sk, lg };
  }
  function unpack(p) {
    const raw = isObj(p.st) ? Object.assign({}, p.st) : {}, ids = arr(p.ids), base = packBase(raw.created);
    raw.sk = {};
    arr(p.sk).slice(0, 2000).forEach(a => {
      if (!Array.isArray(a)) return; const id = ids[a[0]], f = FORMS.find(x => F_LETTER[x] === a[1]); if (typeof id !== 'string' || !ID_RE.test(id) || !f) return;
      const u = {}; UNIT_KEYS.forEach((k, i) => { const v = a[i + 2]; u[k] = k === 'plus2' ? v === 1 : k === 'due' && fin(v) ? base + v * 60000 : k === 'last' && fin(v) ? base + v * 1000 : v; });
      if (!own(raw.sk, id)) raw.sk[id] = {};
      raw.sk[id][f] = u;
    });
    let prev = 0;
    raw.log = arr(p.lg).slice(-LOG_CAP).map(a => {
      if (!Array.isArray(a) || !fin(a[0])) return null; prev += a[0] * 1000;
      const fg = typeof a[2] === 'string' ? a[2] : '', fl = int(a[3], 0, 7, 0);
      const e = { t: prev, s: ids[a[1]], f: fg[0], g: fg[1], ok: fl & 1, first: fl & 2, slow: fl & 4, ms: a[4], a: a[5] };
      if (isObj(a[6])) LOG_EXTRA.forEach(k => { if (own(a[6], k)) e[k] = a[6][k]; });
      return e;
    });
    return raw;
  }
  /* report-grade code: skill levels only (box, lapses, last 8 first tries, last wrong answers, median latency), this week's legs,
     mission, challenge. Small enough for a reply link; enough for MP.report to say something; NOT a save (import refuses it). */
  function packLite(st, keep) {
    const base = packBase(st.created), baseDay = dayNum(base), t = now(), doms = {}, order = [], groups = [], e = [];
    const b36 = (v, w) => ('000' + U.clamp(Math.round(v) || 0, 0, Math.pow(36, w) - 1).toString(36)).slice(-w);
    Object.keys(st.sk).filter(id => ID_RE.test(id) && isObj(st.sk[id]) && (!keep || keep.has(id))).sort().forEach(id => { const d = id.split('.')[0]; (doms[d] || (doms[d] = [])).push(id.slice(d.length + 1)); });
    Object.keys(doms).forEach(d => doms[d].forEach(nm => order.push(d + '.' + nm)));
    let seq = 0;
    order.forEach(id => {   // one 10-character record per unit: form, box, lapses, first tries (2), last day (3), median latency in 0.1 s (2)
      let g = '';
      FORMS.forEach(f => {
        const x = st.sk[id][f]; if (!x) return;
        g += F_LETTER[f] + x.box + b36(x.lapses, 1) + b36(parseInt('1' + x.first.join(''), 2), 2) + b36(dayNum(x.last) - baseDay, 3) + b36(f === 'reflex' && x.ms.length >= 3 ? U.median(x.ms) / 100 : 0, 2);
        if (f !== 'claim' && x.errs.length && (x.box <= 2 || x.first.indexOf(0) >= 0)) e.push([seq].concat(x.errs.slice(f === 'reflex' ? -2 : -1).map(w => cut(w, f === 'reflex' ? 12 : 40))));
        seq++;
      });
      groups.push(g);
    });
    const d = Object.keys(st.days).filter(k => dayNum(t) - dayNum(keyTime(k)) < 8).map(k => [dayNum(keyTime(k)) - baseDay, (st.days[k].a ? 1 : 0) | (st.days[k].r ? 2 : 0) | (st.days[k].b ? 4 : 0)].concat(fin(st.days[k].q) ? [st.days[k].q] : []));
    const m = st.mission, ch = st.challenge;
    return { k: 'outpost', v: 1, lite: 1, c: st.created, rep: st.rep, ids: Object.keys(doms).map(k => k + ':' + doms[k].join(',')).join(';'), u: groups.join(','), e, d,
      dr: arr(st.drill).slice(-3).map(x => [dayNum(keyTime(x.d)) - baseDay, x.dry ? 1 : 0]),
      m: [m.focus.join(','), m.fresh.join(','), m.stage, m.br ? 1 : 0, m.until || 0, m.set], ch: ch ? [ch.seed, ch.beat, ch.score == null ? -1 : ch.score, ch.focus.join(',')] : 0 };
  }
  function unpackLite(p) {
    const base = packBase(p.c), list = v => (typeof v === 'string' && v ? v.split(',') : []), ids = [], m = arr(p.m), ch = arr(p.ch), units = [];
    const n36 = (str, d) => { const v = parseInt(str, 36); return fin(v) ? v : d; };
    String(typeof p.ids === 'string' ? p.ids : '').split(';').slice(0, 12).forEach(g => { const i = g.indexOf(':'); if (i > 0) g.slice(i + 1).split(',').forEach(nm => ids.push(g.slice(0, i) + '.' + nm)); });
    const raw = { created: p.c, rep: p.rep, sk: {}, log: [], runs: [], days: {}, mission: { focus: list(m[0]), fresh: list(m[1]), stage: m[2], br: m[3] === 1, until: m[4] || null, set: m[5] },
      challenge: ch.length ? { seed: ch[0], beat: ch[1], score: ch[2] === -1 ? null : ch[2], focus: list(ch[3]) } : null };
    String(typeof p.u === 'string' ? p.u : '').split(',').slice(0, 600).forEach((g, gi) => {
      const id = ids[gi];
      for (let k = 0; k + 10 <= g.length && k < 30; k += 10) {
        const r = g.slice(k, k + 10), f = FORMS.find(x => F_LETTER[x] === r[0]), unitRec = { errs: [] }; units.push(unitRec);
        if (typeof id !== 'string' || !ID_RE.test(id) || !f) continue;
        const first = U.clamp(n36(r.slice(3, 5), 1), 1, 511).toString(2).slice(1).split('').map(Number), box = U.clamp(n36(r[1], 0), 0, 6);
        const last = dayStart(base, n36(r.slice(5, 8), 0)) + DAY / 2, med = n36(r.slice(8, 10), 0) * 100;
        Object.assign(unitRec, { box, due: dayStart(last, INTERVALS[box]), last, n: Math.max(1, first.length), ok: first.filter(Boolean).length, ms: med ? [med, med, med] : [], first, lapses: n36(r[2], 0), plus2: false });
        if (!own(raw.sk, id)) raw.sk[id] = {};
        raw.sk[id][f] = unitRec;
      }
    });
    arr(p.e).slice(0, 2000).forEach(x => { if (Array.isArray(x) && units[x[0]]) units[x[0]].errs = x.slice(1, 3); });
    arr(p.d).slice(0, 10).forEach(x => { if (Array.isArray(x) && fin(x[0]) && fin(x[1])) { const dd = raw.days[dayKey(dayStart(base, int(x[0], -40000, 40000, 0)))] = { a: x[1] & 1, r: x[1] & 2, b: x[1] & 4 }; if (fin(x[2])) dd.q = x[2]; } });
    raw.drill = arr(p.dr).slice(0, 6).filter(x => Array.isArray(x) && fin(x[0])).map(x => ({ d: dayKey(dayStart(base, int(x[0], -40000, 40000, 0))), dry: x[1] === 1 }));
    return raw;
  }
  const encode = obj => { const json = ascii(JSON.stringify(obj)); return 'O1.' + b64enc(lzw(json)) + '.' + fnv(json); };
  /* a report code has to fit in a reply link: past LITE_MAX characters the strongest skills are left out (the weakest ones are
     what the tutor needs), keeping as many as fit */
  const LITE_MAX = 2300;
  function liteCode(st) {
    const all = encode(packLite(st)); if (all.length <= LITE_MAX) return all;
    const weak = id => { let box = 9, lapses = 0, miss = 0; FORMS.forEach(f => { const u = st.sk[id][f]; if (u) { box = Math.min(box, u.box); lapses += u.lapses; miss += u.first.filter(x => !x).length; } }); return [box, -lapses, -miss]; };
    const ids = Object.keys(st.sk).filter(id => ID_RE.test(id) && isObj(st.sk[id])).map(id => ({ id, w: weak(id) }))
      .sort((a, b) => a.w[0] - b.w[0] || a.w[1] - b.w[1] || a.w[2] - b.w[2] || (a.id < b.id ? -1 : 1)).map(x => x.id);
    let lo = 0, hi = ids.length, best = encode(packLite(st, new Set()));
    while (lo < hi) {                                     // the largest k whose code still fits
      const k = Math.ceil((lo + hi) / 2), code = encode(packLite(st, new Set(ids.slice(0, k))));
      if (code.length <= LITE_MAX) { lo = k; best = code; } else hi = k - 1;
    }
    return best;
  }
  function exportCode(o) {
    o = o || {};
    return o.lite ? liteCode(get()) : encode(pack(get(), int(o.log, 0, LOG_CAP, 300), int(o.runs, 0, RUN_CAP, 60)));
  }
  function decode(code) {
    const fail = error => ({ ok: false, error });
    try {
      if (typeof code !== 'string') return fail('That is not a save code.');
      if (code.length > 400000) return fail('That code is too long.');
      const m = /^O1\.([A-Za-z0-9_-]+)\.([a-z0-9]{1,8})$/.exec(code.replace(/\s+/g, ''));
      if (!m) return fail('That is not an Outpost save code.');
      const bytes = b64dec(m[1]), json = bytes && unlzw(bytes, 3e6);
      if (json == null || fnv(json) !== m[2]) return fail('The code is damaged (a piece is missing or changed).');
      const obj = JSON.parse(json);
      if (!isObj(obj) || obj.k !== 'outpost') return fail('That is not an Outpost save code.');
      return obj.lite ? { ok: true, state: migrate(unpackLite(obj)), lite: true } : { ok: true, state: migrate(unpack(obj)) };
    } catch (e) { return fail('The code could not be read.'); }
  }
  function importCode(code) {
    const r = decode(code); if (!r.ok) return r;
    if (r.lite) return { ok: false, error: 'That is a report code from a reply link, not a full save.' };
    get(); adopt(r.state); flush(true); return { ok: true };
  }

  MP.store = { get, save: () => flush(), persistent: () => { get(); return !!ls; }, addRep, rank, ranks: () => RANKS.map(r => r.slice()), today: day => today(null, day), markLeg, week: () => week(),
    status: () => { get(); return { persistent: !!ls, saved: !!ls && !saveFailed, since: ls && saveFailed ? savedAt : null }; },
    leg: () => { const l = get().leg; return l ? { g: l.g, mode: l.mode, day: l.day, done: l.done.slice(), t: l.t } : null; },
    addRun, runs, best, setting, export: exportCode, decode, import: importCode, migrate, reset: () => { get(); adopt(freshState()); flush(true); return S; },
    sync: syncFromDisk, _reload: () => { S = null; return get(); } };

  /* =====================================================================================
     SCHEDULER
     ===================================================================================== */
  const unit = (id, form) => { const s = get().sk[id]; return (s && s[form]) || null; };
  const boxOf = (id, form) => { const u = unit(id, form); return u ? u.box : 0; };
  const isNotation = id => !!(MP.skills[id] && MP.skills[id].notation);
  function activeCount(form) { const sk = get().sk; let n = 0; for (const id in sk) { const u = sk[id][form]; if (u && u.box <= 3 && MP.skills[id]) n++; } return n; }
  const placeable = (skill, form) => !!skill && !skill.fresh && !skill.notation && form !== 'claim' && (skill.kind === 'fact' || skill.kind === 'proc');
  function lastActivity(st) { const l = st.log.length ? st.log[st.log.length - 1].t : 0, r = st.runs.length ? st.runs[st.runs.length - 1].t : 0; return Math.max(l, r); }
  /* ≥ 10 days since anything was played: today's first run of each form is review only */
  function noteAway(t) {
    if (dry) return;
    const st = get(), last = lastActivity(st), key = dayKey(t);
    if (last && dayNum(t) - dayNum(last) >= 10) st.away = { day: key, done: {} };
    else if (st.away && st.away.day !== key) st.away = null;
  }
  const reviewOnly = (form, t) => { const a = get().away; return !!(a && a.day === dayKey(t) && !a.done[form]); };

  function logLine(id, form, r, t, extra) {
    const st = get(), e = { t, s: id, f: F_LETTER[form], g: G_LETTER[r.game] || (r.game === 'a' || r.game === 'r' || r.game === 'b' ? r.game : G_DEFAULT[form]),
      ok: r.ok ? 1 : 0, ms: int(r.ms, 0, 6e5, 0), a: text(r.raw, 240), first: extra.first ? 1 : 0 };
    if (typeof r.err === 'string' && ERR_RE.test(r.err)) e.err = r.err;
    const stake = int(r.stake, 1, 3, 0); if (stake) e.stake = stake;
    if (r.slow) e.slow = 1;
    if (extra.gap > 0) e.d = Math.min(9999, extra.gap);
    if (!r.ok && r.q != null) { const q = text(plain(r.q), 160); if (q) e.q = q; }
    if (r.ref != null) { const ref = text(plain(r.ref), 240); if (ref) e.ref = ref; }
    if (extra.soft) e.soft = 1;
    if (r.call === true || r.call === false) e.call = r.call ? 1 : 0;
    st.log.push(e); if (st.log.length > LOG_CAP) st.log.splice(0, st.log.length - LOG_CAP);
  }

  let dry = false;   // a dry run is mounted (MP.go(id, {dry:true})): nothing it does is written to the save
  function record(id, form, r) {
    r = r || {};
    if (typeof id !== 'string' || !ID_RE.test(id) || FORMS.indexOf(form) < 0) return { box: 0, moved: 0, wasDue: false, first: false };
    if (dry) { const x = unit(id, form); return { box: x ? x.box : 0, moved: 0, wasDue: !!(x && x.box >= 1 && x.due <= now()), first: false, dry: true }; }
    if (r.soft) {   // evidence too thin to grade (an all-true table, a boss carried by hints): logged and counted, boxes and the day's first attempt untouched
      const x = unit(id, form), ts0 = now();
      noteAway(ts0);
      if (x) { x.n++; if (r.ok) x.ok++; }
      logLine(id, form, r, ts0, { first: false, gap: 0, soft: true }); legUnit(id, form); saveSoon();
      return { box: x ? x.box : 0, moved: 0, wasDue: !!(x && x.box >= 1 && x.due <= ts0), first: false, soft: true };
    }
    const st = get(), t = now(), skill = MP.skills[id];
    noteAway(t);
    const sk = st.sk[id] || (st.sk[id] = {}), u = sk[form] || (sk[form] = newUnit());
    const isNew = u.n === 0, first = isNew || dayNum(u.last) !== dayNum(t), gap = isNew ? 0 : dayNum(t) - dayNum(u.last);
    const due = isNew || u.due <= t, wasDue = !isNew && u.box >= 1 && u.due <= t;
    const ok = !!r.ok, slow = !!r.slow, from = u.box;
    let box = u.box;
    if (first && !slow) {
      if (!ok) {                                            // wrong: always down two, due or not
        box = isNew || u.box === 0 ? 0 : Math.max(1, u.box - 2);
        if (!isNew) u.lapses++;
        u.plus2 = false; u.due = dayStart(t, INTERVALS[box]);
      } else if (isNew) {                                   // placement: review skills he already knows skip the first boxes
        box = placeable(skill, form) && activeCount(form) <= CAPS[form] ? 2 : 1;   // (this unit is already counted, hence ≤)
        u.due = dayStart(t, INTERVALS[box]);
      } else if (due) {
        const far = !u.plus2 && gap >= 14 && gap >= 2 * INTERVALS[u.box];
        box = Math.min(6, u.box + (far ? 2 : 1));
        if (box === 6 && u.box < 6 && u.first.filter(Boolean).length + 1 < 5) box = 5;   // box 6 needs 5 first-try rights on record
        u.plus2 = box - u.box === 2;
        u.due = dayStart(t, INTERVALS[box]);
      }
      u.first.push(ok ? 1 : 0); if (u.first.length > 8) u.first.shift();
    }
    u.box = box; u.n++; if (ok) u.ok++;
    const ms = int(r.ms, 0, 6e5, 0);
    if ((ok || slow) && ms >= 300) { u.ms.push(ms); if (u.ms.length > 8) u.ms.shift(); }
    if (!ok && !slow) { const raw = text(r.raw, 60); if (raw) { u.errs.push(raw); if (u.errs.length > 5) u.errs.shift(); } }
    u.last = t;
    logLine(id, form, r, t, { first, gap: first ? gap : 0 });
    if (!slow) countAnswer(current && current.mode === 'today' ? current.day : null);
    legUnit(id, form);
    saveSoon();
    return { box, moved: box - from, wasDue, first };
  }
  /* a Today leg in progress keeps the units it has recorded, so a reload can deal only the rest (opts.resume) */
  function legUnit(id, form) {
    const l = get().leg;
    if (l && current && current.id === l.g && G_FORM[l.g] === form && l.done.indexOf(id) < 0 && l.done.length < 200) l.done.push(id);
  }
  function note(id, form, r) {
    if (dry || typeof id !== 'string' || !ID_RE.test(id) || FORMS.indexOf(form) < 0) return;
    logLine(id, form, r || {}, now(), { first: false, gap: 0 });
    saveSoon();
  }

  function unlocked(id, state) {
    const s = MP.skills[id]; if (!s) return false;
    const st = isObj(state) ? state : get(), m = st.mission, listed = m.fresh.indexOf(id) >= 0;
    if (s.dom === 'br' && !m.br) return false;
    if (s.fresh && !listed) return false;
    if (!(s.stage <= m.stage || listed)) return false;
    return arr(s.needs).every(need => FORMS.some(f => st.sk[need] && st.sk[need][f] && st.sk[need][f].box >= 1));
  }
  /* the tier a unit has earned: reflex and claim climb a tier every two boxes; briefs every box, so one clean tier-1 brief
     is followed by the tier-2 version (decoy chip, awkward numbers), where guessing in his head stops working */
  const wantTier = (id, form) => (form === 'brief' ? 1 + boxOf(id, form) : 1 + Math.floor(boxOf(id, form) / 2));
  function tier(id, form) {
    const s = MP.skills[id]; if (!s || !s.forms[form] || !s.forms[form].length) return null;
    const plainForms = s.forms[form].filter(f => !f.boss), src = plainForms.length ? plainForms : s.forms[form];
    return tierIn(src, wantTier(id, form));
  }
  function tierIn(src, want) { const ts = src.map(f => f.tier), under = ts.filter(x => x <= want); return under.length ? Math.max.apply(null, under) : Math.min.apply(null, ts); }
  function pace(id, form) {
    const s = MP.skills[id], u = unit(id, form);
    if (!s || !u || (s.kind !== 'fact' && s.kind !== 'proc') || u.box < 2) return null;
    if (u.ms.length < 3) return 35;   // fluent enough to be timed, too few latencies to know his pace yet: a generous default
    return U.clamp(3.5 * U.median(u.ms) / 1000, 12, 50);   // the Cruise pace; games scale it by MP.speed.factor(mode), then clamp 8–150 s
  }
  function item(id, form, o) {
    o = o || {};
    const s = MP.skills[id], all = s && s.forms[form]; if (!all || !all.length) return null;
    const plainForms = all.filter(f => !f.boss), bosses = all.filter(f => f.boss);
    let cands, boss = false;
    if (o.boss && bosses.length) { cands = bosses; boss = true; }
    else {
      const src = plainForms.length ? plainForms : bosses;
      const t = o.boss ? Math.max.apply(null, src.map(f => f.tier)) : tierIn(src, fin(o.tier) ? o.tier : wantTier(id, form));
      cands = src.filter(f => f.tier === t);
      /* no tier asked for: about 3 in 10 come from the tiers below, so the basics keep recurring once a skill has climbed.
         An explicit {tier} stays exact (the seeded challenge path depends on it) and so does the boss fallback. */
      if (!o.boss && !fin(o.tier)) { const lower = src.filter(f => f.tier < t); if (lower.length && MP.rand() < 0.3) cands = lower; }
    }
    const f = U.pick(cands);
    /* twin() = another item of the very same form, new numbers (Asteroids' "?" and its review); a function, so JSON never carries it */
    const twin = () => { for (let k = 0; k < 3; k++) { try { const it = f.gen(); if (it) return it; } catch (e) { warn(e); } } return null; };
    const it = twin();
    return it ? { id, form, tier: f.tier, boss, item: it, twin } : null;
    return null;
  }

  /* least recently seen first */
  const lrs = list => list.slice().sort((a, b) => a.last - b.last || a.i - b.i);
  const domWeight = d => MP.BLUEPRINT[d] || 0.08;
  /* take k candidates (each list already in preference order within its domain) so the domain shares track the SAT blueprint */
  function byBlueprint(cands, k, base) {
    const q = {}, got = Object.assign({}, base || {}), out = [];
    cands.forEach(c => (q[c.s.dom] || (q[c.s.dom] = [])).push(c));
    let total = 0; for (const d in got) total += got[d];
    while (out.length < k) {
      let pick = null, top = -Infinity;
      for (const d in q) { if (!q[d].length) continue; const lack = domWeight(d) * (total + 1) - (got[d] || 0); if (lack > top) { top = lack; pick = d; } }
      if (!pick) break;
      out.push(q[pick].shift()); got[pick] = (got[pick] || 0) + 1; total++;
    }
    return out;
  }
  /* alternate "lowest box" with "most overdue" */
  function dueOrder(list) {
    const a = list.slice().sort((x, y) => x.u.box - y.u.box || x.u.due - y.u.due || x.i - y.i);
    const b = list.slice().sort((x, y) => x.u.due - y.u.due || x.u.box - y.u.box || x.i - y.i);
    const out = [], seen = new Set();
    for (let k = 0; out.length < list.length; k++) { const c = (k % 2 ? b : a).find(x => !seen.has(x.id)); seen.add(c.id); out.push(c); }
    return out;
  }
  /* shuffle, then keep the same skill from coming twice running whenever that is possible */
  function spread(list) {
    const pool = U.shuffle(list), out = [];
    while (pool.length) {
      const lastId = out.length ? out[out.length - 1].id : null, count = {};
      pool.forEach(o => { count[o.id] = (count[o.id] || 0) + 1; });
      let bi = -1; pool.forEach((o, i) => { if (o.id !== lastId && (bi < 0 || count[o.id] > count[pool[bi].id])) bi = i; });
      out.push(pool.splice(bi < 0 ? 0 : bi, 1)[0]);
    }
    return out;
  }
  function repeatFill(out, n) { const base = out.slice(); for (let i = 0; out.length < n && base.length; i++) out.push(Object.assign({}, base[i % base.length], { why: 'fill', gold: false })); return out; }
  /* how many entries of this form have been logged since the last function-notation one */
  function sinceNotation(form) {
    const log = get().log, f = F_LETTER[form]; let n = 0;
    for (let i = log.length - 1; i >= 0 && n < 64; i--) { if (log[i].f !== f) continue; if (isNotation(log[i].s)) return n; n++; }
    return n;
  }
  const focusNow = t => { const m = get().mission; return m.until && dayKey(t) > m.until ? [] : m.focus; };

  /* the skills a seeded sortie can draw from: stage 1, not fresh, not Brazil, with content; narrowed to the focus when it matches any */
  function seededPool(form, focus, boss) {
    const pats = cleanPats(focus || [], PAT_RE, 12), has = s => (boss ? s.forms[form].some(f => f.boss) : s.forms[form].length > 0);
    const all = MP.skillList().filter(s => s.stage === 1 && !s.fresh && s.dom !== 'br' && has(s)).sort((a, b) => (a.id < b.id ? -1 : 1));
    const used = pats.filter(p => all.some(s => MP.matchId(p, s.id))), inFocus = all.filter(s => used.some(p => MP.matchId(p, s.id)));
    return { pool: inFocus.length ? inFocus : all, focusUsed: used, focusIgnored: pats.filter(p => used.indexOf(p) < 0), fellBack: pats.length > 0 && !inFocus.length };
  }
  function seededNext(form, n, o) {
    if (fin(o.seeded)) MP.seed(o.seeded);
    const ch = get().challenge;
    let pool = seededPool(form, o.focus || (ch && ch.focus) || [], o.boss).pool;
    if (o.exclude && o.exclude.length) { const ex = pool.filter(s => o.exclude.indexOf(s.id) < 0); if (ex.length) pool = ex; }
    if (!pool.length) return [];
    const ids = [];
    while (ids.length < n) { const bag = U.shuffle(pool); if (ids.length && bag.length > 1 && bag[0].id === ids[ids.length - 1]) { const x = bag[0]; bag[0] = bag[1]; bag[1] = x; } bag.forEach(s => ids.push(s.id)); }
    return ids.slice(0, n).map(id => {
      const fs = MP.skills[id].forms[form], plainForms = fs.filter(f => !f.boss), src = plainForms.length ? plainForms : fs;
      return { id, form, why: 'fill', focus: true, tier: tierIn(src, U.pick([1, 2])), gold: false, box: 0 };
    });
  }
  function challengeRun(ch, n) {
    const c = cleanChallenge(ch) || { seed: 1, focus: [] }, info = seededPool('reflex', c.focus, false);
    MP.seed(c.seed);
    let rocks = [], boss = null;
    try {
      rocks = seededNext('reflex', int(n, 1, 200, 16), { seeded: true, focus: c.focus }).map(u => item(u.id, 'reflex', { tier: u.tier })).filter(Boolean);
      const b = seededNext('reflex', 1, { seeded: true, focus: c.focus, boss: true })[0];
      boss = b ? item(b.id, 'reflex', { boss: true }) : null;
    } finally { MP.unseed(); }
    return { rocks, boss, focusUsed: info.focusUsed, focusIgnored: info.focusIgnored, fellBack: info.fellBack, bossFellBack: c.focus.length > 0 && seededPool('reflex', c.focus, true).fellBack };
  }

  function next(form, n, o) {
    o = o || {}; n = int(n, 0, 200, 0);
    if (FORMS.indexOf(form) < 0 || !n) return [];
    if (o.seeded) return seededNext(form, n, o);
    const st = get(), t = now();
    noteAway(t);
    const has = s => (o.boss ? s.forms[form].some(f => f.boss) : s.forms[form].length > 0);
    let pool = MP.skillList().filter(s => has(s) && unlocked(s.id));
    if (!pool.length) return [];
    if (o.exclude && o.exclude.length) { const ex = pool.filter(s => o.exclude.indexOf(s.id) < 0); if (ex.length) pool = ex; }
    if (o.boss && st.lastBoss) { const other = pool.filter(s => s.id !== st.lastBoss); if (other.length) pool = other; }   // never the same boss two sorties running
    const pats = focusNow(t), isFocus = id => pats.some(p => MP.matchId(p, id));
    const due = [], weak = [], rest = [], fresh = [];
    pool.forEach((s, i) => { const u = unit(s.id, form), c = { s, u, id: s.id, i, focus: isFocus(s.id), last: u ? u.last : 0 }; (!u ? fresh : u.box === 0 ? weak : u.due <= t ? due : rest).push(c); });
    const out = [], used = new Set();
    const make = (c, why) => ({ id: c.id, form, why, focus: c.focus, tier: tier(c.id, form), gold: why === 'due', box: c.u ? c.u.box : 0 });
    const take = (c, why) => { used.add(c.id); out.push(make(c, why)); };
    const free = c => !used.has(c.id);

    if (reviewOnly(form, t) && due.length + rest.length + weak.length) {      // back after a long gap: easiest due first, nothing new
      const easy = due.slice().sort((a, b) => b.u.box - a.u.box || a.u.lapses - b.u.lapses || a.i - b.i);
      easy.forEach(c => { if (out.length < n) take(c, 'due'); });
      lrs(rest).forEach(c => { if (out.length < n) take(c, 'fill'); });
      lrs(weak).forEach(c => { if (out.length < n) take(c, 'weak'); });
      return repeatFill(out, n);
    }

    /* new units: tutor's picks first, then by blueprint share; held back by the active cap and by "2 fresh a run" */
    const room = Math.max(0, CAPS[form] - activeCount(form));
    const wanted = c => c.focus || st.mission.fresh.indexOf(c.id) >= 0;
    const seenDom = {}; due.concat(weak, rest).forEach(c => { seenDom[c.s.dom] = (seenDom[c.s.dom] || 0) + 1; });
    const restNew = fresh.filter(c => !wanted(c));
    let nFresh = 0;
    const byPrio = (a, b) => (b.s.prio || 0) - (a.s.prio || 0) || a.i - b.i;
    let queued = fresh.filter(wanted).sort(byPrio);
    Array.from(new Set(restNew.map(c => c.s.prio || 0))).sort((a, b) => b - a).forEach(lv => {      // higher prio first; the blueprint orders each level
      const level = restNew.filter(c => (c.s.prio || 0) === lv), picked = byBlueprint(level, level.length, seenDom);
      picked.forEach(c => { seenDom[c.s.dom] = (seenDom[c.s.dom] || 0) + 1; }); queued = queued.concat(picked);
    });
    const newQueue = queued.filter(c => !c.s.fresh || ++nFresh <= 2).slice(0, room);
    const dueQueue = dueOrder(due.filter(c => c.focus)).concat(dueOrder(due.filter(c => !c.focus)));
    const probes = lrs(rest.filter(c => c.u.box >= 5));

    let kNew = Math.min(newQueue.length, n >= 3 ? Math.max(1, Math.floor(n * 0.2)) : n === 2 ? 1 : 0);
    const pr = n / 10; let kProbe = Math.min(probes.length, Math.floor(pr) + (MP.rand() < pr - Math.floor(pr) ? 1 : 0));
    let kWeak = Math.min(weak.length, Math.max(1, Math.floor(n * 0.25)));
    for (let over = kNew + kProbe + kWeak - n; over > 0; over--) { if (kProbe) kProbe--; else if (kWeak) kWeak--; else kNew--; }
    const dueMin = Math.min(due.length, Math.ceil(n * 0.3));
    let kDue = Math.min(due.length, n - kNew - kProbe - kWeak);
    while (kDue < dueMin) { if (kWeak) kWeak--; else if (kProbe) kProbe--; else if (kNew) kNew--; else break; kDue++; }

    dueQueue.slice(0, kDue).forEach(c => take(c, 'due'));
    lrs(weak).slice(0, kWeak).forEach(c => take(c, 'weak'));
    newQueue.slice(0, kNew).forEach(c => take(c, 'new'));
    probes.slice(0, kProbe).forEach(c => take(c, 'probe'));
    /* mission focus that is not due: a small extra helping, never a flood */
    const focusCap = n >= 3 ? Math.max(1, Math.floor(n * 0.2)) : 0;
    let nFocus = out.filter(x => x.why === 'probe' && x.focus).length;
    lrs(rest.filter(c => c.focus)).forEach(c => { if (out.length < n && nFocus < focusCap && free(c)) { take(c, 'fill'); nFocus++; } });
    /* fill: least recently seen, spread over the domains like the SAT */
    const label = c => (c.u.box === 0 ? 'weak' : c.u.due <= t ? 'due' : 'fill');
    if (out.length < n) {
      const domGot = {}; out.forEach(x => { const d = MP.skills[x.id].dom; domGot[d] = (domGot[d] || 0) + 1; });
      const cands = lrs(rest.concat(weak, due).filter(c => free(c) && !(c.focus && label(c) === 'fill')));
      byBlueprint(cands, n - out.length, domGot).forEach(c => take(c, label(c)));
    }
    if (out.length < n) lrs(rest.filter(free)).slice(0, n - out.length).forEach(c => take(c, 'fill'));     // focus past its cap beats a repeat
    if (out.length < n) newQueue.filter(free).slice(0, n - out.length).forEach(c => take(c, 'new'));       // nothing older left: more new ones
    if (!out.length) fresh.slice(0, n).forEach(c => take(c, 'new'));                                        // only capped new units exist: the cap yields

    /* function-notation quota */
    const every = NOTE_EVERY[form];
    if (every) {
      const need = Math.max(Math.floor(n / every), sinceNotation(form) + n >= every ? 1 : 0);
      let have = out.filter(x => isNotation(x.id)).length;
      let wantNew = need > 0 && fresh.some(c => c.s.notation) && !out.some(x => x.why === 'new' && isNotation(x.id)) ? 1 : 0;
      if (have < need || wantNew) {
        /* an unseen notation unit first, until every unlocked one of this form has been met; after that the least recently seen */
        const cand = fresh.filter(c => c.s.notation).sort(byPrio).map(c => [c, 'new']).concat(lrs(due.concat(weak, rest).filter(c => c.s.notation)).map(c => [c, label(c)])).filter(p => free(p[0]));
        for (const [c, why] of cand) {
          if (have >= need && !(wantNew && why === 'new')) { if (why === 'new') continue; break; }
          if (why === 'new' && (out.filter(x => x.why === 'new').length >= room || (c.s.fresh && out.filter(x => x.why === 'new' && MP.skills[x.id].fresh).length >= 2))) continue;
          if (why === 'new') wantNew = 0;
          if (out.length < n) { take(c, why); have++; continue; }
          let vi = -1;
          for (const w of ['fill', 'probe', 'new', 'weak', 'due']) { for (let i = out.length - 1; i >= 0; i--) if (out[i].why === w && !isNotation(out[i].id)) { vi = i; break; } if (vi >= 0) break; }
          if (vi < 0) break;
          used.delete(out[vi].id); used.add(c.id); out[vi] = make(c, why); have++;
        }
      }
    }
    const result = spread(repeatFill(out, n));
    if (o.boss && n === 1 && result.length && !dry) { st.lastBoss = result[0].id; saveSoon(); }
    return result;
  }

  /* the shape of a Today run: one run of three acts (8 rocks · 1 boss job · 1 table). When the drill pool is running dry (more
     than 2 of 8 rocks would be fill or probes) the rocks drop to 6 and Rig takes a second job. The answer is fixed at the day's first call and kept in st.drill for the report. */
  const unseenCount = (form, st) => MP.skillList().filter(s => s.forms[form].length && unlocked(s.id, st) && !(st.sk[s.id] && st.sk[s.id][form])).length;
  function plan(day) {
    const st = get(), key = day == null ? dayKey(now()) : legDay(day);
    let today = arr(st.drill).filter(x => x.d === key)[0];
    if (!today) {
      /* dry = a fill-heavy sortie that new units cannot rescue (none left to bring in, or the active cap is holding them back).
         While unseen units are still flowing in at the 20% rate the drill is doing its early placement work and stays full size. */
      let list = []; try { list = next('reflex', 8); } catch (e) { list = []; }
      const live = list.filter(x => x.why === 'due' || x.why === 'new' || x.why === 'weak').length;
      today = { d: key, dry: list.length === 8 && live < 6 && (!unseenCount('reflex', st) || activeCount('reflex') >= CAPS.reflex) ? 1 : 0 };
      if (!dry) { st.drill = arr(st.drill).concat([today]).slice(-6); saveSoon(); }
    }
    return today.dry ? { acts: 3, waves: 1, rocks: 6, briefs: 2, tables: 1, dry: true } : { acts: 3, waves: 1, rocks: 8, briefs: 1, tables: 1, dry: false };
  }
  function nextBounty(fromTomorrow) {
    const st = get(), t = now(); let bestT = null;
    for (const id in st.sk) { if (!unlocked(id)) continue; for (const f of FORMS) { const u = st.sk[id][f]; if (u && u.box >= 1 && MP.skills[id].forms[f].length && (bestT === null || u.due < bestT)) bestT = u.due; } }
    if (bestT === null) return null;
    const at = Math.max(bestT, dayStart(t, fromTomorrow ? 1 : 0));
    return { inDays: dayNum(at) - dayNum(t), key: dayKey(at), dow: DOWS[new Date(at).getDay()] };
  }
  function stats() {
    const t = now(), doms = {}, totals = { total: 0, unlocked: 0, seen: 0, solid: 0 };
    MP.DOMS.forEach(d => { doms[d] = { dom: d, name: MP.DOM_NAMES[d], total: 0, unlocked: 0, seen: 0, solid: 0 }; });
    const skills = MP.skillList().map(s => {
      const forms = {}; let seen = false, bounty = false, top = 0;
      FORMS.forEach(f => {
        const u = unit(s.id, f), has = s.forms[f].length > 0, isDue = !!(u && u.box >= 1 && u.due <= t);
        forms[f] = { has, seen: !!u, box: u ? u.box : 0, n: u ? u.n : 0, ok: u ? u.ok : 0, due: isDue };
        if (u) { seen = true; top = Math.max(top, u.box); } if (isDue && has) bounty = true;
      });
      const open = unlocked(s.id);
      [doms[s.dom], totals].forEach(c => { c.total++; if (open) c.unlocked++; if (seen) c.seen++; if (top >= 4) c.solid++; });
      return { id: s.id, name: s.name, dom: s.dom, stage: s.stage, kind: s.kind, fresh: s.fresh, notation: s.notation, tip: s.tip, unlocked: open, seen, bounty: bounty && open, forms };
    });
    return { skills, doms: MP.DOMS.map(d => doms[d]), totals };
  }

  MP.sched = { record, note, next, plan, challenge: challengeRun, challengeFocus: focus => { const x = seededPool('reflex', focus, false); return { focusUsed: x.focusUsed, focusIgnored: x.focusIgnored, fellBack: x.fellBack, skills: x.pool.length }; }, item, unlocked, tier, pace, nextBounty, stats, box: boxOf,
    unit: (id, form) => { const u = unit(id, form); return u ? { seen: true, box: u.box, n: u.n, ok: u.ok, due: u.box >= 1 && u.due <= now(), last: u.last, lapses: u.lapses } : { seen: false, box: 0, n: 0, ok: 0, due: false, last: 0, lapses: 0 }; },
    INTERVALS: INTERVALS.slice(), CAPS: Object.assign({}, CAPS) };

  /* =====================================================================================
     REPORT (for the tutor; plain text, ≤ 15 lines)
     ===================================================================================== */
  const GAME_OF = { r: 'Asteroids', b: 'Rig', c: 'Bluff' };
  /* SPEC 4.6's shared error vocabulary: these codes are reported by name */
  const VOCAB = ['fn_as_product', 'fn_splits_over_plus', 'neg_square', 'answered_x', 'add_percents', 'pct_add_back', 'pct_of_wrong_base', 'sign_flip', 'swap_fee_rate', 'rate_as_total', 'order_counted',
    'forgot_zero_root', 'slope_upside_down', 'slope_sign', 'no_flip_ineq', 'wrong_denominator', 'mean_of_frequencies', 'units_not_converted', 'read_point_not_line', 'input_output_swapped', 'linear_for_percent'];
  /* what the tutor reads instead of the code */
  const ERR_WORDS = { fn_as_product: 'read f(x) as f times x', fn_splits_over_plus: 'split f(a + b) into f(a) + f(b)', input_output_swapped: 'swapped input and output of f',
    fn_other: 'other f(x) misreadings', neg_square: '(−3)² taken as −9', answered_x: 'found x, not what was asked', add_percents: 'added percents instead of multiplying',
    pct_add_back: 'undid a % change by adding it back', pct_of_wrong_base: 'took the % of the wrong amount', sign_flip: 'sign slip', swap_fee_rate: 'swapped the fixed fee and the rate',
    rate_as_total: 'treated a rate as a total', order_counted: 'counted order when it does not matter', forgot_zero_root: 'forgot the x = 0 root',
    slope_upside_down: 'slope as run over rise', slope_sign: 'wrong sign on the slope', no_flip_ineq: 'did not flip the inequality', wrong_denominator: 'wrong denominator (table)',
    mean_of_frequencies: 'averaged the counts, not the values', units_not_converted: 'did not convert units', read_point_not_line: 'read a dot, not the fit line',
    linear_for_percent: 'treated a % change as a fixed amount',
    /* "answered a different quantity" codes that are NOT x: each keeps its own plain name instead of folding into answered_x */
    answered_mean: 'gave the mean, not the missing value', mean_for_sum: 'gave the mean, not the sum', answered_slope: 'gave the slope, not the intercept',
    answered_part: 'gave one piece, not the combination asked', answered_other_root: 'gave the other solution', answered_other_unknown: 'gave the other unknown',
    answered_original: 'gave the original amount, not the change', answered_radius: 'gave the radius, not what was asked', answered_vertex: 'gave the vertex, not the intercepts',
    answered_complement: 'gave the other angle', stopped_early: 'stopped a step short' };
  const errWords = k => ERR_WORDS[k] || k.replace(/_/g, ' ');
  /* other codes the content emits that are plainly the same mistake as a vocabulary code (read from content-reflex.js / content-claims.js / game-rig.js) */
  const FOLD = {
    fn_scale_inside: 'fn_splits_over_plus', fn_scale_outside: 'fn_splits_over_plus', fn_shift_inside: 'fn_splits_over_plus', fn_shift_outside: 'fn_splits_over_plus',   // f(2x) = 2f(x), f(x + 2) = f(x) + 2
    negated_output: 'fn_splits_over_plus', partial_negation: 'fn_splits_over_plus',                                                                                    // f(−x) = −f(x)
    composition_order: 'fn_other', looked_up_one_input: 'fn_other', partial_lookup: 'fn_other', answered_y: 'input_output_swapped',
    unary_minus_power: 'neg_square',
    answered_rate_gap: 'answered_x', asked_other_quantity: 'answered_x', wrong_ask: 'answered_x',
    added_multipliers: 'add_percents', order_ignored: 'order_counted', ignored_frequency: 'mean_of_frequencies', units_not_squared: 'units_not_converted', decimal_time: 'units_not_converted',
    percent_for_linear: 'linear_for_percent', wrong_given: 'wrong_denominator', cell_for_total: 'wrong_denominator', fee_per_unit: 'swap_fee_rate'
  };
  const FN_FAMILY = ['fn_as_product', 'fn_splits_over_plus', 'input_output_swapped', 'fn_other'];   // his known root issue: always its own line
  const SETUP_ERR = /^(rig_|crank_miss$|took_setup$|used_decoy$)/;                                  // Rig's run diagnostics belong to the Setup line
  function errFamily(code) {
    if (VOCAB.indexOf(code) >= 0) return code;
    if (own(FOLD, code)) return FOLD[code];
    if (own(ERR_WORDS, code)) return code;                       // a named mistake of its own (gave the mean, the slope, …)
    if (/^fn_/.test(code)) return /scale|shift|split|linear|distribut/.test(code) ? 'fn_splits_over_plus' : /product|times|mult/.test(code) ? 'fn_as_product' : 'fn_other';
    if (/^answered_/.test(code)) return 'answered_x';
    if (/^units_/.test(code)) return 'units_not_converted';
    return null;
  }
  function reportLines(o) {
    o = o || {};
    const st = isObj(o.state) ? o.state : get(), t = now(), span = int(o.days, 1, 365, 14), since = dayStart(t, 1 - span);
    const L = st.log.filter(e => e.t >= since), name = id => (MP.skills[id] ? MP.skills[id].name : id);
    const rk = rank(st.rep), wk = week(st), m = st.mission, lines = [];
    lines.push('OUTPOST report · ' + shortDate(t) + ' · ' + rk.title + ', ' + nfmt(st.rep) + ' Rep');
    const short = wk.days.filter(d => d.done && !d.stamp).length;   // all three acts, but under 8 real answers
    lines.push('This week: ' + wk.stamps + ' of 3 days stamped (' + wk.played + ' played' + (short ? ', ' + short + ' short of ' + wk.need + ' answers' : '') + ') · acts finished: Asteroids ' + wk.legs.a + ', Rig ' + wk.legs.r + ', Bluff ' + wk.legs.b);
    const bits = [];
    if (m.focus.length) bits.push('focus ' + m.focus.join(', '));
    if (m.fresh.length) bits.push('fresh ' + cut(m.fresh.join(', '), 60));
    if (m.stage > 1) bits.push('stage ' + m.stage);
    if (m.br) bits.push('Brazil on');
    if (m.until) { const ut = keyTime(m.until); bits.push((dayKey(t) > m.until ? 'ended ' : 'until ') + shortDate(ut)); }
    if (bits.length) {
      let s = 'Mission: ' + bits.join(' · ');
      if (m.focus.length) {
        const ids = MP.skillList().filter(k => m.focus.some(p => MP.matchId(p, k.id))).map(k => k.id);
        const touched = ids.filter(id => st.log.some(e => e.s === id && e.t >= m.set) || (st.sk[id] && FORMS.some(f => st.sk[id][f] && st.sk[id][f].last >= m.set))).length;   // a report code has no log: unit.last says it too
        const solid = ids.filter(id => st.sk[id] && FORMS.some(f => st.sk[id][f] && st.sk[id][f].box >= 3)).length;
        s += ' → ' + touched + ' of ' + ids.length + ' focus skills played since ' + (m.set ? shortDate(m.set) : 'it was set') + ', ' + solid + ' at box 3+';
      }
      lines.push(s);
    } else lines.push('Mission: none set (stage 1)');
    const dr = arr(st.drill).slice(-3);
    if (dr.length === 3 && dr.every(x => x.dry) && !unseenCount('reflex', st)) lines.push('Drill is running dry: time to unlock ' + (m.stage < 2 ? 'stage 2' : m.stage < 3 ? 'more (stage 3 or fresh skills)' : 'fresh skills'));
    const never = neverLine(st, name);
    if (!L.length) {   // nothing recent (or a report code, which carries no log): say what the skill levels say
      const last = lastActivity(st), sk = skLines(st, t, name);
      if (last) lines.push('Nothing played in the last ' + span + ' days (last seen ' + shortDate(last) + ').');
      else if (!sk.length) lines.push('No answers logged yet.');
      return lines.concat(sk, never && sk.length ? [never] : []).slice(0, 15);
    }
    /* teach these: per unit (skill × game), each quoted in its own terms */
    const per = {};
    L.forEach(e => {
      const k = e.s + '|' + e.f, p = per[k] || (per[k] = { id: e.s, f: e.f, tot: 0, fail: 0, wrong: [], calls: [], eq: null, q: '', ms: [], slow: 0 });
      if (e.first && !e.slow) { p.tot++; if (!e.ok) { p.fail++; if (e.q) p.q = e.q; if (e.f === 'b' && e.a) p.eq = e; } }
      if (!e.ok && !e.slow) {
        if (e.f === 'r' && e.a && p.wrong.indexOf(e.a) < 0) p.wrong.push(e.a);
        if (e.f === 'c' && e.stake && e.q && (e.a === 'T' || e.a === 'B')) { p.calls = p.calls.filter(c => c.q !== e.q); p.calls.push(e); }
      }
      if (e.f === 'r') { if (e.slow) p.slow++; else if (e.ok && e.ms) p.ms.push(e.ms); }
    });
    const all = Object.keys(per).map(k => per[k]);
    const teach = all.filter(p => p.fail > 0).sort((a, b) => b.fail - a.fail || b.fail / b.tot - a.fail / a.tot).slice(0, 3);
    const teachLines = teach.map(p => {
      let x = 'Teach: ' + name(p.id) + ' · ' + GAME_OF[p.f] + ' (missed ' + p.fail + ' of ' + p.tot + (p.f === 'c' ? ' tables' : p.f === 'b' ? ' first Runs' : ' first tries');
      if (p.f === 'r' && p.wrong.length) x += '; typed ' + cut(p.wrong.slice(-4).map(keyed).join(', '), 70);
      if (p.f === 'b' && p.eq) x += '; ' + wrote(p.eq);
      if (p.f === 'c') x += p.calls.length ? '; ' + p.calls.slice(-2).map(c => (c.a === 'T' ? 'believed "' : 'doubted "') + cut(c.q, 110) + '"').join(' · ') : p.q ? '; on "' + cut(p.q, 100) + '"' : '';
      return x + ')';
    });
    /* named errors: the function-notation family on its own line, then the shared vocabulary, then the commonest of the rest */
    const fam = {}, rest = {}, tally = (o, k, e) => { const x = o[k] || (o[k] = { k, n: 0, t: 0 }); x.n++; x.t = Math.max(x.t, e.t); };
    L.forEach(e => { if (!e.err || SETUP_ERR.test(e.err)) return; const f = errFamily(e.err); if (f) tally(fam, f, e); else tally(rest, e.err, e); });
    const byN = o => Object.keys(o).map(k => o[k]).sort((a, b) => b.n - a.n || b.t - a.t), show = x => errWords(x.k) + ' ×' + x.n + ' (' + shortDate(x.t) + ')';
    const fnList = byN(fam).filter(x => FN_FAMILY.indexOf(x.k) >= 0), vocab = byN(fam).filter(x => FN_FAMILY.indexOf(x.k) < 0), others = byN(rest), errLines = [];
    if (fnList.length) errLines.push('Function notation: ' + fnList.map(show).join(', '));
    if (vocab.length || others.length) {
      const more = Math.max(0, vocab.length - 6) + Math.max(0, others.length - 4);
      errLines.push('Named errors: ' + vocab.slice(0, 6).map(show).concat(others.slice(0, 4).map(x => '"' + errWords(x.k) + '" ×' + x.n)).join(', ') + (more ? ' + ' + more + ' rarer kinds' : ''));
    }
    /* setup */
    const briefs = L.filter(e => e.f === 'b' && e.first), setupLines = [];
    let setupEx = null;
    if (briefs.length) {
      const failed = briefs.filter(e => !e.ok), calls = L.filter(e => e.f === 'b' && e.call !== undefined), decoys = L.filter(e => e.f === 'b' && e.err === 'used_decoy').length;
      let x = 'Setup: ' + failed.length + ' of ' + briefs.length + ' briefs missed on the first Run';
      if (calls.length) { const right = calls.filter(e => e.call).length; x += ' · head-guesses ' + right + ' right, ' + (calls.length - right) + ' wrong'; }
      if (decoys) x += ' · used a decoy number ×' + decoys;
      setupLines.push(x);
      const ex = failed.filter(e => e.a).pop();
      if (ex && !teach.some(p => p.f === 'b')) setupEx = '  ' + name(ex.s) + ': ' + wrote(ex);
    }
    /* confident errors */
    const conf = L.filter(e => e.f === 'c' && e.stake === 3 && !e.ok), tailLines = [];
    if (conf.length) tailLines.push('Confident errors (stake 3, wrong) ×' + conf.length + ': ' + conf.slice(-2).map(e => (e.q ? '"' + cut(e.q, 110) + '"' : name(e.s))).join(' · '));
    /* delayed accuracy + slow but right */
    const late = L.filter(e => e.first && !e.slow && e.d >= 7), tail = [];
    if (late.length) tail.push('After a 7+ day gap, right first try: ' + ['r', 'b', 'c'].map(f => { const x = late.filter(e => e.f === f); return x.length ? GAME_OF[f] + ' ' + x.filter(e => e.ok).length + ' of ' + x.length : ''; }).filter(Boolean).join(', '));
    const slow = all.filter(p => p.tot >= 2 && p.fail / p.tot <= 0.25 && p.ms.length && (p.slow > 0 || U.median(p.ms) >= 12000)).sort((a, b) => U.median(b.ms) - U.median(a.ms)).slice(0, 3);
    if (slow.length) tail.push('Slow but right: ' + slow.map(p => name(p.id) + ' (' + Math.round(U.median(p.ms) / 1000) + ' s)').join(', '));
    if (tail.length) tailLines.push(tail.join(' · '));
    /* open the session with */
    const open = [];
    teach.forEach(p => { if (p.q && open.indexOf(p.q) < 0) open.push(p.q); });
    for (let i = L.length - 1; i >= 0 && open.length < 3; i--) { const e = L[i]; if (e.first && !e.ok && e.q && open.indexOf(e.q) < 0) open.push(e.q); }
    const openLines = open.slice(0, 3).map((q, i) => 'Open with ' + (i + 1) + ': ' + cut(q, 150));
    /* 15 lines at most: when there is more to say, the repeated equation goes first, then the third and second prompt */
    const drop = [setupEx, openLines[2], openLines[1]];
    let all15 = lines.concat(teachLines, errLines, setupLines, setupEx ? [setupEx] : [], tailLines, never ? [never] : [], openLines);
    for (let i = 0; all15.length > 15 && i < drop.length; i++) all15 = all15.filter(x => x !== drop[i]);
    return all15.slice(0, 15);
  }
  /* what the new-unit queue has not reached yet: unlocked, has content, never dealt; highest prio first */
  function neverLine(st, name) {
    const list = [];
    MP.skillList().forEach((s, i) => { if (!unlocked(s.id, st)) return; FORMS.forEach(f => { if (s.forms[f].length && !(st.sk[s.id] && st.sk[s.id][f])) list.push({ s, f, i }); }); });
    if (!list.length || !Object.keys(st.sk).length) return null;
    list.sort((a, b) => (b.s.prio || 0) - (a.s.prio || 0) || a.i - b.i);
    return 'Never dealt yet: ' + list.slice(0, 4).map(x => name(x.s.id) + ' (' + GAME_OF[F_LETTER[x.f]] + ')').join(', ') + (list.length > 4 ? ' + ' + (list.length - 4) + ' more' : '');
  }
  /* what the skill levels alone can tell the tutor (used when there is no recent log, e.g. the report code inside a reply link) */
  function skLines(st, t, name) {
    const units = [], out = [];
    Object.keys(st.sk).forEach(id => FORMS.forEach(f => { const u = st.sk[id][f]; if (u) units.push({ id, f: F_LETTER[f], u, miss: u.first.filter(x => !x).length }); }));
    if (!units.length) return out;
    const band = [0, 0, 0]; let last = 0;
    units.forEach(x => { band[x.u.box <= 1 ? 0 : x.u.box <= 3 ? 1 : 2]++; last = Math.max(last, x.u.last); });
    out.push('Skill levels: ' + units.length + ' units seen · ' + band[0] + ' at box 0–1, ' + band[1] + ' at 2–3, ' + band[2] + ' at 4+' + (last ? ' · last played ' + shortDate(last) : ''));
    units.filter(x => x.miss || x.u.lapses || x.u.box === 0).sort((a, b) => b.miss - a.miss || b.u.lapses - a.u.lapses || a.u.box - b.u.box || b.u.last - a.u.last).slice(0, 5).forEach(x => {
      const errs = x.f === 'c' ? [] : x.u.errs.slice(x.f === 'r' ? -3 : -1);
      out.push('Teach: ' + name(x.id) + ' · ' + GAME_OF[x.f] + ' (box ' + x.u.box + ', missed ' + x.miss + ' of his last ' + x.u.first.length + ' first tries' + (x.u.lapses ? ', slipped back ×' + x.u.lapses : '') +
        (errs.length ? (x.f === 'r' ? '; last typed ' + cut(errs.map(keyed).join(', '), 70) : '; last ' + wrote({ a: errs[0] })) : '') + ')');
    });
    const slow = units.filter(x => x.f === 'r' && x.u.ms.length >= 3 && x.miss <= x.u.first.length / 4 && U.median(x.u.ms) >= 12000).sort((a, b) => U.median(b.u.ms) - U.median(a.u.ms)).slice(0, 3);
    if (slow.length) out.push('Slow but right: ' + slow.map(x => name(x.id) + ' (' + Math.round(U.median(x.u.ms) / 1000) + ' s)').join(', '));
    const waiting = units.filter(x => x.u.box >= 1 && x.u.due <= t).sort((a, b) => a.u.due - b.u.due).slice(0, 3);
    if (waiting.length) out.push('Waiting longest for review: ' + waiting.map(x => name(x.id) + ' (' + shortDate(x.u.due) + ')').join(', '));
    const solid = units.filter(x => x.u.box >= 5).sort((a, b) => b.u.box - a.u.box).slice(0, 4);
    if (solid.length) out.push('Solid: ' + solid.map(x => name(x.id)).filter((v, i, a) => a.indexOf(v) === i).join(', '));
    return out;
  }
  function share(o) {
    o = o || {};
    const st = isObj(o.state) ? o.state : get(), rk = rank(st.rep), key = dayKey(now());
    let line = typeof o.line === 'string' ? text(o.line, 200) : '';
    if (!line) {
      const ch = st.challenge, mine = st.runs.filter(r => dayKey(r.t) === key), seen = {}, parts = [];
      for (let i = mine.length - 1; i >= 0; i--) { const r = mine[i]; if (seen[r.g]) continue; seen[r.g] = 1; parts.unshift(((MP.games[r.g] && MP.games[r.g].name) || r.g) + ' ' + nfmt(r.score)); }
      if (ch && ch.score != null && st.runs.length && st.runs[st.runs.length - 1].mode === 'challenge') line = 'Challenge #' + ch.seed + ': I got ' + nfmt(ch.score) + (ch.beat ? ' against your ' + nfmt(ch.beat) : '');
      else line = parts.length ? 'Outpost today: ' + parts.join(' · ') : 'Outpost check-in';
    }
    return line + '\n' + rk.title + ' · ' + nfmt(st.rep) + ' Rep' + (rk.next ? ' (' + nfmt(rk.at - st.rep) + ' to ' + rk.next + ')' : '') + '\n\n' + reportLines(o).join('\n');
  }
  MP.report = { family: errFamily, lines: reportLines, text: o => reportLines(o).join('\n'), share, waLink: s => 'https://wa.me/?text=' + encodeURIComponent(String(s == null ? '' : s)) };

  /* =====================================================================================
     MISSION + CHALLENGE LINKS  (everything a link supplies is validated, capped and whitelisted)
     ===================================================================================== */
  function readHash(hash) {
    let h = hash == null ? (win && win.location ? String(win.location.hash || '') : '') : String(hash);
    const i = h.indexOf('#'); if (i >= 0) h = h.slice(i + 1);
    const p = {}, errors = [];
    if (h.length > 300000) return { p, errors: ['link'] };
    h.split('&').slice(0, 16).forEach(part => {
      if (!part) return;
      const eq = part.indexOf('='), k = eq < 0 ? part : part.slice(0, eq); let v = eq < 0 ? '' : part.slice(eq + 1);
      if (!/^[a-z]{1,8}$/.test(k)) { errors.push('link'); return; }
      try { v = decodeURIComponent(v); } catch (e) { errors.push(k); return; }
      if (v.length > (k === 'save' ? 280000 : 400) || !SAFE_RE.test(v)) { errors.push(k); return; }
      if (!own(p, k)) p[k] = v;
    });
    return { p, errors };
  }
  function clearHash(keepTutor) {
    if (!win || !win.location) return;
    try { win.history.replaceState(null, '', win.location.pathname + win.location.search + (keepTutor ? '#tutor' : '')); }
    catch (e) { try { win.location.hash = keepTutor ? 'tutor' : ''; } catch (e2) {} }
  }
  function parse(hash) {
    const rd = readHash(hash), p = rd.p, errors = rd.errors, st = get();
    const res = { kind: null, mission: null, challenge: null, reply: null, dev: null, devOpts: null, tutor: own(p, 'tutor'), errors };
    const list = (k, re, max) => { if (!own(p, k)) return null; const raw = p[k].split(',').filter(Boolean).slice(0, 60), ok = cleanPats(raw, re, max); if (ok.length < raw.length) errors.push(k); return ok; };
    const num = (k, lo, hi) => { if (!own(p, k)) return null; if (/^\d{1,10}$/.test(p[k]) && +p[k] >= lo && +p[k] <= hi) return +p[k]; errors.push(k); return null; };
    const focus = list('focus', PAT_RE, 12), fresh = list('fresh', ID_RE, 24);
    const seed = num('seed', 1, 4294967295), beat = num('beat', 0, 9999999), score = num('score', 0, 9999999), stage = num('stage', 1, 3);
    let br = null; if (own(p, 'br')) { if (/^(|1|true)$/.test(p.br)) br = true; else if (/^(0|false)$/.test(p.br)) br = false; else errors.push('br'); }
    let until = null; if (own(p, 'until')) { if (keyTime(p.until) !== null) until = p.until; else errors.push('until'); }

    if (own(p, 'dev') && /^[a-z][a-z0-9_-]{0,23}$/.test(p.dev)) {                 // dev hook: nothing is stored
      res.dev = p.dev;
      res.devOpts = { mode: p.mode === 'today' || p.mode === 'challenge' ? p.mode : 'free' };
      if (seed !== null) { res.devOpts.mode = 'challenge'; res.devOpts.challenge = { seed, beat: beat || 0, focus: focus || [] }; }
      else if (res.devOpts.mode === 'challenge') res.devOpts.mode = 'free';
    } else if (own(p, 'reply')) {                                                 // his answer to a challenge: read, never installed
      const d = own(p, 'save') ? decode(p.save) : null;
      res.kind = 'reply'; res.reply = { seed, score, state: d && d.ok ? d.state : null };
      if (hash == null) clearHash(true);                                          // a reload lands on the tutor panel, not on the reply again
    } else if (seed !== null) {
      st.challenge = { seed, beat: beat || 0, focus: focus || [], set: now(), score: null };
      res.kind = 'challenge'; res.challenge = st.challenge;
      flush(); if (hash == null) clearHash(res.tutor);
    } else if ((focus && focus.length) || (fresh && fresh.length) || stage !== null || br !== null || until !== null) {
      const m = st.mission;
      m.focus = focus || [];
      (fresh || []).forEach(id => { if (m.fresh.indexOf(id) < 0 && m.fresh.length < 40) m.fresh.push(id); });   // unlocks only ever accumulate
      if (stage !== null) m.stage = stage;
      if (br !== null) m.br = br;
      m.until = until; m.set = now();
      res.kind = 'mission'; res.mission = m;
      flush(); if (hash == null) clearHash(res.tutor);
    }
    MP.mission.last = res;
    return res;
  }
  function link(obj, base) {
    obj = obj || {};
    const b = base != null ? String(base).split('#')[0] : (win && win.location ? String(win.location.href).split('#')[0] : '');
    const parts = [], focus = cleanPats(obj.focus, PAT_RE, 12);
    if (obj.reply) {
      parts.push('reply=1');
      if (int(obj.seed, 1, 4294967295, 0)) parts.push('seed=' + int(obj.seed, 1, 4294967295, 0));
      if (fin(obj.score)) parts.push('score=' + int(obj.score, 0, 9999999, 0));
      /* chat apps cut long links: a save over ~2,000 characters (or save:true) is swapped for the report-grade code of this device's save */
      const save = obj.save === true || (typeof obj.save === 'string' && obj.save.length > 2000) ? exportCode({ lite: true }) : obj.save;
      if (typeof save === 'string' && SAFE_RE.test(save) && save.length <= 280000) parts.push('save=' + save);
    } else if (obj.seed != null) {
      const c = cleanChallenge(obj); if (!c) return null;
      parts.push('seed=' + c.seed, 'beat=' + c.beat); if (focus.length) parts.push('focus=' + focus.join(','));
    } else {
      const m = cleanMission(obj);
      if (m.focus.length) parts.push('focus=' + m.focus.join(','));
      if (m.fresh.length) parts.push('fresh=' + m.fresh.slice(0, 24).join(','));
      if (obj.stage != null) parts.push('stage=' + m.stage);
      if (obj.br != null) parts.push('br=' + (m.br ? 1 : 0));
      if (m.until) parts.push('until=' + m.until);
    }
    return b + '#' + parts.join('&');
  }
  MP.mission = { parse, link, last: null, get: () => get().mission, focus: () => focusNow(now()).slice(), challenge: () => get().challenge,
    set: obj => {   // same meaning as a link: focus/until replaced, fresh only grows, stage/br kept unless given
      obj = isObj(obj) ? obj : {};
      const st = get(), old = st.mission, m = cleanMission(Object.assign({}, obj, { stage: obj.stage == null ? old.stage : obj.stage, br: obj.br == null ? old.br : obj.br }));
      old.fresh.forEach(id => { if (m.fresh.indexOf(id) < 0 && m.fresh.length < 40) m.fresh.push(id); });
      m.set = now(); st.mission = m; flush(); return m;
    },
    clearChallenge: () => { get().challenge = null; flush(); } };

  /* =====================================================================================
     UI PARTS
     ===================================================================================== */
  function el(tag, cls, html) { const e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  const PAD = [['7', '8', '9', '-', '/'], ['4', '5', '6', '.', 'back'], ['1', '2', '3', '0', 'enter']];
  const KEY_LABEL = { '-': '−', '/': '/', back: '⌫', enter: '⏎' }, KEY_ARIA = { '-': 'minus', '/': 'divide', '.': 'point', back: 'delete', enter: 'enter' };
  const KEY_ART = { back: 'key-back', enter: 'zap' };   // drawn glyphs from js/art.js (the display font has no ⌫ ⏎); the text label is the fallback
  const HARD = { Backspace: 'back', Delete: 'back', Enter: 'enter', ',': '.', '−': '-' };

  function keypad(parent, o) {
    o = o || {};
    if (!doc || !parent) return { el: null, destroy() {}, lock() {}, press() {} };
    const rows = Array.isArray(o.keys) && o.keys.length ? o.keys : PAD, pad = el('div', 'keypad'), btns = {};
    let locked = false, dead = false;
    pad.style.setProperty('--cols', Math.max.apply(null, rows.map(r => r.length)));
    pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', 'Keypad');
    const fire = k => { if (dead || locked) return; if (typeof o.onKey === 'function') { try { o.onKey(k); } catch (e) { warn(e); } } };
    const blink = k => { const b = btns[k]; if (!b) return; b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 90); };
    rows.forEach(r => r.forEach(key => {
      const k = isObj(key) ? String(key.k) : String(key), b = el('button', 'key k-' + (/^[a-z0-9]+$/.test(k) ? k : k === '-' ? 'minus' : k === '/' ? 'slash' : 'dot') + (isObj(key) && key.cls ? ' ' + key.cls : ''));
      b.type = 'button'; b.tabIndex = -1; b.dataset.k = k;
      const art = !(isObj(key) && key.label != null) && KEY_ART[k] && MP.art && MP.art.icon ? MP.art.icon(KEY_ART[k]) : '';
      if (art) b.innerHTML = art; else b.textContent = isObj(key) && key.label != null ? key.label : (KEY_LABEL[k] || k);
      if (KEY_ARIA[k]) b.setAttribute('aria-label', KEY_ARIA[k]);
      pad.appendChild(b); btns[k] = b;
    }));
    /* A key lights on pointerdown and types on pointerup, and only when the finger has not travelled more than 10 px and is still
       over the key: a scroll or swipe that starts on the pad types nothing. preventDefault on pointerdown keeps focus off the
       button (so Enter on a laptop is not doubled). The click that follows a pointer press is ignored; a click with no pointer
       behind it (switch access, a screen reader) still types. Each finger is tracked on its own, so two thumbs can overlap. */
    const SLOP = 10, keyAt = e => { const b = e.target && e.target.closest ? e.target.closest('.key') : null; return b && pad.contains(b) ? b : null; };
    const held = new Map(); let lastPointer = 0;
    const release = p => { const wait = 90 - (Date.now() - p.t); if (wait > 0) setTimeout(() => p.b.classList.remove('down'), wait); else p.b.classList.remove('down'); };
    const ptr = {
      pointerdown: e => {
        if (e.button > 0) return;
        const b = keyAt(e); if (!b) return;
        e.preventDefault(); lastPointer = Date.now();
        b.classList.add('down'); held.set(e.pointerId, { b, x: e.clientX, y: e.clientY, t: Date.now() });
        try { b.setPointerCapture(e.pointerId); } catch (x) {}
      },
      pointermove: e => { const p = held.get(e.pointerId); if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP) { held.delete(e.pointerId); release(p); } },
      pointerup: e => {
        const p = held.get(e.pointerId); if (!p) return;
        held.delete(e.pointerId); release(p); lastPointer = Date.now();
        const r = p.b.getBoundingClientRect();
        if (e.clientX >= r.left - 1 && e.clientX <= r.right + 1 && e.clientY >= r.top - 1 && e.clientY <= r.bottom + 1) fire(p.b.dataset.k);
      },
      pointercancel: e => { const p = held.get(e.pointerId); if (p) { held.delete(e.pointerId); release(p); } },
      click: e => { const b = keyAt(e); if (!b || Date.now() - lastPointer < 1000) return; blink(b.dataset.k); fire(b.dataset.k); }
    };
    const evs = win && win.PointerEvent ? Object.keys(ptr) : ['click'];
    evs.forEach(ev => pad.addEventListener(ev, ptr[ev]));
    const hard = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const tg = e.target, tag = tg && tg.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
      const k = HARD[e.key] || e.key;
      if (!own(btns, k) || locked) return;                                      // while locked (a dialog is up) keys go where they normally go
      e.preventDefault(); blink(k); fire(k);
    };
    doc.addEventListener('keydown', hard);
    parent.appendChild(pad);
    return { el: pad, press: fire, lock(on) { locked = !!on; pad.classList.toggle('locked', locked); },
      destroy() { dead = true; evs.forEach(ev => pad.removeEventListener(ev, ptr[ev])); held.clear(); doc.removeEventListener('keydown', hard); if (pad.parentNode) pad.parentNode.removeChild(pad); } };
  }

  let toastTimer = null;
  function toast(msg, ms) {
    if (!doc || !doc.body) return;
    try {
      let t = doc.querySelector('body > .toast');
      if (!t) { t = el('div', 'toast'); t.setAttribute('role', 'status'); doc.body.appendChild(t); }
      t.textContent = String(msg == null ? '' : msg);
      void t.offsetWidth; t.classList.add('on');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms || 1900);
    } catch (e) {}
  }

  /* sound: one AudioContext, made just after the first tap or key press. Creating it costs 0.2 s on a cold phone, so it is
     never done inside the press, nor ahead of what the tap shows: the first click / keydown schedules it for the frame after
     the one that tap paints (requestAnimationFrame → setTimeout(0)). A touch that never becomes a click (pointerup / touchend
     on a game field) falls back to a timer of its own. Every later tap resumes it inside the tap itself (cheap), which is what
     unlocks it where a context made outside a tap starts suspended (iOS). It is suspended while the page is hidden. */
  let ac = null, armed = false, arming = false, fallback = 0;
  const resumeAudio = () => { try { if (ac && ac.state !== 'running' && ac.state !== 'closed' && !doc.hidden) { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) {} };
  function makeAudio() {
    arming = false;
    try { const AC = win.AudioContext || win.webkitAudioContext; if (!AC) return; if (!ac) ac = new AC(); resumeAudio(); armed = true; } catch (e) {}
  }
  function arm(e) {
    if (ac) return resumeAudio();
    if (arming) return;
    if (e.type === 'click' || e.type === 'keydown') { arming = true; clearTimeout(fallback); afterPaint(makeAudio); }
    else if (!fallback) fallback = setTimeout(() => { if (!ac && !arming) { arming = true; afterPaint(makeAudio); } }, 300);
  }
  const afterPaint = fn => { if (win.requestAnimationFrame && !doc.hidden) win.requestAnimationFrame(() => setTimeout(fn, 0)); else setTimeout(fn, 0); };
  if (doc && win) {
    ['pointerup', 'touchend', 'click', 'keydown'].forEach(ev => { try { doc.addEventListener(ev, arm, { capture: true, passive: true }); } catch (e) {} });
    doc.addEventListener('visibilitychange', () => {
      if (!ac) return;
      try { if (doc.hidden) { if (ac.state === 'running') { const p = ac.suspend(); if (p && p.catch) p.catch(() => {}); } } else resumeAudio(); } catch (e) {}
    });
  }
  const SFX = {   // [wave, from Hz, to Hz, start s, length s, volume]
    ok: [['triangle', 660, 880, 0, 0.09, 0.16], ['triangle', 990, 1320, 0.07, 0.12, 0.14]],
    no: [['sawtooth', 220, 110, 0, 0.22, 0.12]],
    jam: [['square', 150, 150, 0, 0.06, 0.09], ['square', 120, 120, 0.09, 0.09, 0.09]],
    boom: [['noise', 0, 0, 0, 0.35, 0.3], ['sine', 140, 40, 0, 0.35, 0.3]],
    bank: [['triangle', 784, 784, 0, 0.07, 0.15], ['triangle', 1047, 1047, 0.07, 0.07, 0.15], ['triangle', 1319, 1319, 0.14, 0.14, 0.15]],
    tick: [['square', 1200, 1200, 0, 0.025, 0.05]],
    win: [['triangle', 523, 523, 0, 0.1, 0.16], ['triangle', 659, 659, 0.1, 0.1, 0.16], ['triangle', 784, 784, 0.2, 0.1, 0.16], ['triangle', 1047, 1047, 0.3, 0.28, 0.18]]
  };
  function sfx(name) {
    try {
      if (!armed || !ac || ac.state !== 'running' || !own(SFX, name) || !get().settings.sound) return;
      const t0 = ac.currentTime + 0.005;
      SFX[name].forEach(d => {
        const wave = d[0], at = t0 + d[3], dur = d[4], g = ac.createGain(); let src;
        g.connect(ac.destination);
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(d[5], at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        if (wave === 'noise') {
          const len = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);
          for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
          src = ac.createBufferSource(); src.buffer = buf;
        } else { src = ac.createOscillator(); src.type = wave; src.frequency.setValueAtTime(d[1], at); if (d[2] !== d[1]) src.frequency.exponentialRampToValueAtTime(d[2], at + dur); }
        src.connect(g); src.start(at); src.stop(at + dur + 0.03);
      });
    } catch (e) {}
  }

  function loop(fn) {
    if (!win || !doc || !win.requestAnimationFrame) return { stop() {}, pause() {}, resume() {} };
    let raf = 0, last = 0, total = 0, stopped = false, held = false;
    const clock = () => (win.performance && win.performance.now ? win.performance.now() : Date.now());
    const frame = () => {
      if (stopped) return;
      raf = win.requestAnimationFrame(frame);
      if (held || doc.hidden) { last = 0; return; }
      const c = clock(), dt = last ? Math.min(0.1, (c - last) / 1000) : 0; last = c; total += dt;
      fn(dt, total);
    };
    const vis = () => { last = 0; };
    doc.addEventListener('visibilitychange', vis);
    raf = win.requestAnimationFrame(frame);
    return { stop() { stopped = true; win.cancelAnimationFrame(raf); doc.removeEventListener('visibilitychange', vis); }, pause() { held = true; }, resume() { held = false; last = 0; } };
  }

  /* one worked example for an intro card, from the skill's own easiest form */
  function example(id, form) {
    const s = MP.skills[id]; if (!s) return '';
    for (const f of [form].concat(FORMS.filter(x => x !== form))) {
      if (!s.forms[f] || !s.forms[f].length) continue;
      try {
        const got = item(id, f, { tier: 1 }), it = got && got.item; if (!it) continue;
        if (f === 'reflex') return '<div class="ex-q">' + it.p + '</div>' + (it.fig || '') + '<div class="ex-a">' + MP.ans.show(it.ans) + '</div>' + (it.why ? '<div class="ex-w">' + it.why + '</div>' : '');
        if (f === 'brief') {
          /* the briefs' own renderer knows about word chips and "%" chips (worth the fraction, printed as a percent) */
          if (MP.expr && MP.expr.fillText) return '<div class="ex-q">' + MP.expr.fillText(it, 0) + '</div>' + arr(it.why).map(w => '<div class="ex-w">' + w + '</div>').join('');
          const c0 = arr(it.cases)[0] || {}, chips = it.chips || {};
          const val = k => { const ch = chips[k] || {}, v = c0[k]; if (ch.word) return esc(ch.word); if (!fin(v)) return '?'; return ch.fmt === 'R$' || ch.fmt === '$' ? MP.fmt.money(v, ch.fmt) : MP.fmt.num(v) + (ch.fmt === '%' ? '%' : ''); };
          return '<div class="ex-q">' + String(it.text || '').replace(/\{(\w+)\}/g, (m0, k) => val(k)) + '</div>' + arr(it.why).map(w => '<div class="ex-w">' + w + '</div>').join('');
        }
        const cl = arr(it.claims)[0]; if (!cl) continue;
        return (MP.fig && MP.fig.render ? '<div class="ex-fig">' + MP.fig.render(it.exhibit) + '</div>' : '') + '<div class="ex-q">“' + cl.says + '”</div><div class="ex-a">' + (cl.truth ? 'True' : 'Bluff') + '</div><div class="ex-w">' + (cl.truth ? cl.why || '' : cl.fix || '') + '</div>';
      } catch (e) { warn(e); }
    }
    return '';
  }
  let introOff = null;
  function intro(units, done) {
    const end = () => { if (typeof done === 'function') done(); };
    if (!doc || !doc.body) return end();
    const st = get(), got = {}, cards = [];
    arr(units).forEach(u => {
      const id = typeof u === 'string' ? u : u && u.id, form = (u && u.form) || 'reflex', s = MP.skills[id];
      if (!s || !s.fresh || got[id] || st.intro[id] || (st.sk[id] && FORMS.some(f => st.sk[id][f]))) return;
      got[id] = 1; cards.push({ s, form });
    });
    if (!cards.length) return end();
    if (introOff) introOff();
    const ov = el('div', 'overlay intro'); let i = 0, lastStep = 0;
    const show = () => {
      const c = cards[i], ex = example(c.s.id, c.form), p = el('div', 'panel');
      p.innerHTML = (MP.art && MP.art.glim ? '<div class="intro-glim">' + MP.art.glim('happy') + '</div>' : '') +
        '<div class="intro-body"><span class="pill new">New' + (cards.length > 1 ? ' · ' + (i + 1) + ' of ' + cards.length : '') + '</span><h2>' + esc(c.s.name) + '</h2><p class="tip">' + esc(c.s.tip) + '</p>' + (ex ? '<div class="example">' + ex + '</div>' : '') + '</div>';
      const b = el('button', 'btn go', i + 1 < cards.length ? 'Next' : 'Got it'); b.type = 'button'; b.addEventListener('click', step);
      p.appendChild(b); ov.innerHTML = ''; ov.appendChild(p);
      try { b.focus(); } catch (e) {}
    };
    const key = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); step(); } };
    function step() {
      const c = Date.now(); if (c - lastStep < 200) return; lastStep = c;
      if (!dry) st.intro[cards[i].s.id] = 1;
      i++;
      if (i < cards.length) return show();
      introOff(); flush(); end();
    }
    /* MP.go calls this when the screen changes under the cards: the overlay goes, done() is not called */
    introOff = () => { introOff = null; doc.removeEventListener('keydown', key, true); if (ov.parentNode) ov.parentNode.removeChild(ov); };
    doc.addEventListener('keydown', key, true);
    doc.body.appendChild(ov); show();
  }

  /* ---------- speed: one global setting, read by every game when it deals an item ---------- */
  const SPEEDS = ['chill', 'cruise', 'zoom'], SPEED_FACTOR = { chill: 3, cruise: 1, zoom: 0.7 };
  const speedGet = () => { const v = setting('speed'); return SPEEDS.indexOf(v) >= 0 ? v : 'cruise'; };
  MP.speed = {
    get: speedGet,
    set(v) {
      if (SPEEDS.indexOf(v) < 0) return speedGet();
      setting('speed', v);
      try { if (win && win.dispatchEvent && typeof win.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent('outpost-speed', { detail: { speed: v } })); } catch (e) {}
      return v;
    },
    factor: mode => (mode === 'challenge' ? 1 : SPEED_FACTOR[speedGet()]),
    bonus: mode => (mode !== 'challenge' && speedGet() === 'zoom' ? 1.25 : 1),
    list: () => SPEEDS.slice()
  };
  const SPEED_ICON = {
    chill: '<svg viewBox="0 0 26 20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M1.5 17.2c0-1 .7-1.7 1.7-1.7H17V10a3 3 0 0 1 6 0v6.4c0 1.4-1.1 2.6-2.6 2.6H3.3c-1 0-1.8-.8-1.8-1.8z"/><circle fill="currentColor" cx="9.5" cy="9.4" r="6.6"/><path class="sp-c" fill="none" stroke="#0d0920" stroke-width="1.7" stroke-linecap="round" d="M9.9 9.8a1.2 1.2 0 1 1-.3-2.1 2.9 2.9 0 1 1-2.9 3.6"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M18.6 8.2 17.4 3.6M21.6 8.2l1.2-4.6"/><circle fill="currentColor" cx="17.3" cy="3.3" r="1.3"/><circle fill="currentColor" cx="22.9" cy="3.3" r="1.3"/></svg>',
    cruise: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle fill="currentColor" cx="10" cy="10" r="5"/></svg>',
    zoom: '<svg viewBox="0 0 28 20" aria-hidden="true" focusable="false"><path fill="currentColor" opacity=".45" d="M2 6.5 16 8.6v2.8L2 13.5c-.9 0-.9-1.2 0-1.4l8-1.6-8-1.7c-.9-.2-.9-1.4 0-1.3z"/><circle fill="currentColor" cx="20" cy="10" r="5.6"/></svg>',
    lock: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><rect fill="currentColor" x="4" y="9" width="12" height="9" rx="2"/><path fill="none" stroke="currentColor" stroke-width="2.2" d="M6.8 9V6.6a3.2 3.2 0 0 1 6.4 0V9"/></svg>'
  };
  const SPEED_LABEL = { chill: 'Chill', cruise: 'Cruise', zoom: 'Zoom' }, SPEED_ART = { chill: 'snail', cruise: 'play', zoom: 'comet', lock: 'lock' };
  const speedIcon = v => (MP.art && MP.art.icon ? MP.art.icon(SPEED_ART[v]) : SPEED_ICON[v]);
  /* the speed pill: snail / play / comet, the current one lit (icon + its word), a tap sets it from the next item on.
     In challenge mode it is locked (everyone races the same clock). Placement is the caller's. */
  function speedPill(parent, o) {
    o = o || {};
    if (!doc || !parent) return { el: null, destroy() {} };
    const locked = o.mode === 'challenge', box = el('div', 'speed-pill' + (locked ? ' locked' : ''));
    box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', locked ? 'Speed: locked for the challenge' : 'Speed');
    const btns = {};
    SPEEDS.forEach(v => {
      const b = el('button', 'sp-' + v, speedIcon(v) + '<span>' + SPEED_LABEL[v] + '</span>');
      b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', SPEED_LABEL[v] + (v === 'zoom' ? ', pays ×1.25' : ''));
      if (locked) b.disabled = true;
      btns[v] = b; box.appendChild(b);
    });
    if (locked) box.appendChild(el('span', 'sp-lock', speedIcon('lock')));
    const draw = () => { const cur = locked ? 'cruise' : speedGet(); SPEEDS.forEach(v => { btns[v].classList.toggle('on', v === cur); btns[v].setAttribute('aria-checked', String(v === cur)); }); };
    const stop = e => { e.stopPropagation(); };
    const tap = e => {
      e.stopPropagation();
      const b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b || locked || !box.contains(b)) return;
      const v = SPEEDS.filter(x => btns[x] === b)[0]; if (!v || v === speedGet()) return;
      MP.speed.set(v); sfx('tick');                       // the lit segment is the feedback: no toast over the top bar
      try { b.blur(); } catch (x) {}
    };
    box.addEventListener('pointerdown', stop); box.addEventListener('click', tap);
    const onSpeed = () => draw();
    if (win) win.addEventListener('outpost-speed', onSpeed);
    draw(); parent.appendChild(box);
    return { el: box, destroy() { if (win) win.removeEventListener('outpost-speed', onSpeed); box.removeEventListener('pointerdown', stop); box.removeEventListener('click', tap); if (box.parentNode) box.parentNode.removeChild(box); } };
  }

  MP.ui = { el, keypad, toast, sfx, intro, loop, plain, speedPill };

  /* =====================================================================================
     GAMES + ROUTER
     ===================================================================================== */
  const games = MP.games = MP.games || {}, gameOrder = [];
  MP.game = function (def) {
    if (!def || typeof def.id !== 'string' || !/^[a-z][a-z0-9_-]{0,23}$/.test(def.id)) throw new Error('MP.game: bad id');
    if (typeof def.mount !== 'function') throw new Error('MP.game: ' + def.id + ' needs mount(root, opts)');
    if (!games[def.id]) gameOrder.push(def.id);
    games[def.id] = def;
    return def;
  };
  MP.game.get = id => (own(games, id) ? games[id] : null);
  MP.game.list = withDev => gameOrder.map(id => games[id]).filter(g => g.id !== 'hub' && (withDev || !g.dev));

  /* the one place a finished run is written down */
  function bank(id, o, result) {
    const st = get(), r = isObj(result) ? result : {}, n = int(r.n, 0, 1e4, 0);
    if (o.dry) {   // the summary he would have had, with nothing written
      const k = id + '.' + o.mode, old = own(st.best, k) ? st.best[k] : null, score = int(r.score, -1e7, 1e7, 0);
      return { score, rep: st.rep, gained: 0, rank: rank(st.rep), rankUp: false, best: old === null ? score : Math.max(old, score), isBest: old !== null && score > old, prev: runs(id, 3, o.mode), today: today(st, o.mode === 'today' ? o.day : null), dry: true };
    }
    const run = addRun({ g: id, mode: o.mode, secs: int(r.secs, 0, 86400, 0), score: int(r.score, -1e7, 1e7, 0), n, ok: int(r.ok, 0, n, 0) });
    const sc = int(r.score, 0, 1e7, 0);   // Rep rule (SPEC 4.4) when the game does not say: Asteroids score ÷ 10 · Rig 10 a bolt · Bluff 5 a chip won
    const rp = addRep(fin(r.rep) ? r.rep : id === 'asteroids' ? Math.floor(sc / 10) : id === 'rig' ? sc * 10 : id === 'bluff' ? sc * 5 : 0);
    if (o.mode === 'today' && G_LETTER[id]) { if (st.leg && st.leg.g === id) st.leg = null; markLeg(G_LETTER[id], o.day); }
    if (o.mode === 'challenge' && st.challenge && o.challenge && st.challenge.seed === o.challenge.seed) st.challenge.score = Math.max(st.challenge.score || 0, int(r.score, 0, 9999999, 0));
    flush();
    return { score: int(r.score, -1e7, 1e7, 0), rep: st.rep, gained: rp.gained, rank: rp.rank, rankUp: rp.up, best: run.best, isBest: run.isBest, prev: run.prev, today: today(st, o.mode === 'today' ? o.day : null) };
  }
  function wrapOpts(id, opts) {
    const o = Object.assign({ mode: 'free' }, isObj(opts) ? opts : {});
    if (o.mode !== 'today' && o.mode !== 'challenge') o.mode = 'free';
    if (o.mode === 'challenge') { o.challenge = cleanChallenge(o.challenge) || cleanChallenge(get().challenge); if (!o.challenge) o.mode = 'free'; }
    o.dry = o.dry === true;
    if (o.mode === 'today') {
      o.day = legDay(o.day);                 // fixed when the leg starts: a run that crosses midnight banks to the day it began
      const done = isObj(o.resume) ? cleanLeg({ g: id, day: o.day, done: o.resume.done }).done : null;
      if (done) o.resume = { done }; else delete o.resume;
      if (isObj(o.run)) o.run = { act: int(o.run.act, 1, 3, 1), of: 3, pot: int(o.run.pot, 0, 1e7, 0), day: o.day }; else delete o.run;
    } else { delete o.day; delete o.resume; delete o.run; }
    const user = typeof o.onDone === 'function' ? o.onDone : null;
    let summary = null, left = false;
    o.bank = result => summary || (summary = bank(id, o, result));
    o.onDone = result => {
      if (left) return; left = true;
      if (!result && o.mode === 'today' && !o.dry) { const st = get(); if (st.leg && st.leg.g === id) { st.leg = null; flush(); } }   // he quit: no resume
      const s = result ? o.bank(result) : summary; if (user) user(result || null, s); else go('hub');
    };
    return o;
  }
  /* a Today leg starts: write the resume marker (a resumed leg keeps the units it already has) */
  function startLeg(id, o) {
    if (o.mode !== 'today' || o.dry || !own(G_LETTER, id)) return;
    const st = get(), old = st.leg, done = o.resume ? o.resume.done.slice() : [];
    if (o.resume && old && old.g === id && old.day === o.day) old.done.forEach(x => { if (done.indexOf(x) < 0) done.push(x); });
    st.leg = { g: id, mode: 'today', day: o.day, done: done.slice(0, 200), t: now() };
    if (o.resume) o.resume.done = st.leg.done.slice();
    flush();
  }
  function launcher(rootEl) {
    const r = rank(), td = today(), all = MP.game.list(true), list = all.filter(g => !g.dev).concat(all.filter(g => g.dev)), scr = el('div', 'screen launcher'), p = el('div', 'panel');
    p.appendChild(el('h1', '', 'Out<span>post</span>'));
    p.appendChild(el('p', 'muted', esc(r.title) + ' · ' + nfmt(r.rep) + ' Rep · ' + td.n + ' of 3 legs today'));
    const stack = el('div', 'stack');
    list.forEach((g, i) => {
      const b = el('button', 'btn' + (g.dev ? ' ghost' : i === 0 ? ' go' : ''), '<b>' + esc(g.name || g.id) + '</b>' + (g.blurb ? '<small>' + esc(g.blurb) + '</small>' : ''));
      b.type = 'button'; b.addEventListener('click', () => go(g.id, { mode: 'free' })); stack.appendChild(b);
    });
    p.appendChild(stack);
    p.appendChild(el('p', 'muted small', list.some(g => !g.dev) ? 'Plain launcher: no hub is loaded.' : 'No games are loaded yet.'));
    scr.appendChild(p); rootEl.appendChild(scr);
  }
  let current = null;
  function go(id, opts) {
    if (!doc) return false;
    const rootEl = doc.getElementById('app'); if (!rootEl) return false;
    if (introOff) introOff();
    if (current && current.def && typeof current.def.unmount === 'function') { try { current.def.unmount(); } catch (e) { warn(e); } }
    current = null; dry = false;
    rootEl.innerHTML = ''; rootEl.className = '';
    try { win.scrollTo(0, 0); } catch (e) {}
    let def = MP.game.get(id);
    if (!def) { if (id !== 'hub') toast('That screen is not loaded'); id = 'hub'; def = MP.game.get('hub'); }
    doc.body.setAttribute('data-game', id);
    current = { id, def };
    if (!def) { launcher(rootEl); return true; }
    try { const o = id === 'hub' ? (isObj(opts) ? opts : {}) : wrapOpts(id, opts); dry = id !== 'hub' && o.dry === true; if (id !== 'hub') { current.mode = o.mode; current.day = o.day; startLeg(id, o); } def.mount(rootEl, o); }
    catch (e) {                                                                   // one broken screen must not brick the app
      warn(e); rootEl.innerHTML = ''; rootEl.className = '';
      try { if (typeof def.unmount === 'function') def.unmount(); } catch (e2) {}
      current = { id, def: null };
      if (id === 'hub') { launcher(rootEl); toast('Home hit an error: plain launcher'); return true; }
      const scr = el('div', 'screen launcher'), p = el('div', 'panel', '<h2>That did not load</h2><p class="muted">' + esc(def.name || id) + ' hit an error. Your progress is safe.</p>');
      const b = el('button', 'btn', 'Back'); b.type = 'button'; b.addEventListener('click', () => go('hub'));
      p.appendChild(b); scr.appendChild(p); rootEl.appendChild(scr);
    }
    return true;
  }
  go.current = () => (current ? current.id : null);
  go.dry = () => dry;
  MP.go = go;

  /* boot: read the link in the address bar, then open home or the #dev target. Hub reads MP.mission.last to act on it.
     Links pasted into a tab that is already open come through hashchange. This listener is added at load time, before the hub's
     or a game's, and when it handles a link it stops the event there, so nobody handles the same link twice. */
  const LINK_RE = /[#&](dev|seed|focus|fresh|stage|br|until|reply|tutor)\b/;
  let booted = false;
  function route() {
    const m = parse();
    if (m.dev && MP.game.get(m.dev)) go(m.dev, m.devOpts); else go('hub');
    return m;
  }
  MP.boot = () => { booted = true; return route(); };
  if (win && win.addEventListener) win.addEventListener('hashchange', e => {
    if (!booted || !win.location || !LINK_RE.test(String(win.location.hash || ''))) return;
    if (e && e.stopImmediatePropagation) e.stopImmediatePropagation();
    route();
  });

  /* dev tool: every shared part on one screen (#dev=kit) */
  MP.game({ id: 'kit', name: 'Parts bin', blurb: 'buttons, pills, keypad', dev: true,
    mount(rootEl, o) {
      const scr = el('div', 'screen kit');
      scr.innerHTML = '<div class="row"><span class="pill">Rep 1,240</span><span class="pill gold">×3 bounty</span><span class="pill blue">drifter</span><span class="pill new">New</span><span class="pill ok">right</span><span class="pill bad">wrong</span></div>' +
        '<div class="panel"><h2>Parts bin</h2><p class="muted">' + MP.fmt.frac(3, 4) + ' of ' + MP.fmt.sup('x', 2) + ' − 5x + 6 · f(−3)</p>' +
        '<div class="row"><button class="btn" type="button" data-a="toast">Toast</button><button class="btn ghost" type="button" data-a="back">Back</button><button class="btn sm" type="button" data-a="sfx">Sound</button></div></div>' +
        '<div class="grow"></div><div class="readout" aria-live="polite"><span class="muted">type an answer</span></div>';
      rootEl.appendChild(scr);
      let buf = '';
      const out = scr.querySelector('.readout'), show = () => { out.innerHTML = buf ? esc(buf.replace(/-/g, '−')) : '<span class="muted">type an answer</span>'; };
      this.pad = keypad(scr, { onKey: k => { if (k === 'back') buf = buf.slice(0, -1); else if (k === 'enter') { toast(MP.ans.isNumber(buf) ? 'Read as ' + buf : 'Not a number yet'); sfx(MP.ans.isNumber(buf) ? 'ok' : 'no'); buf = ''; } else if (buf.length < 12) { buf += k; sfx('tick'); } show(); } });
      scr.addEventListener('click', e => { const a = e.target.closest ? e.target.closest('[data-a]') : null; if (!a) return; if (a.dataset.a === 'toast') toast('Banked 120'); else if (a.dataset.a === 'sfx') sfx('win'); else o.onDone(); });
    },
    unmount() { if (this.pad) this.pad.destroy(); this.pad = null; } });
})(typeof window !== 'undefined' ? window : globalThis);
