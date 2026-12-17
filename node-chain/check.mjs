// Node chain check: answers stated beforehand, printed beside the measurements.
// node node-chain/check.mjs   (needs Playwright with Chromium)
// The checks render the page's own effects (window.nodechain) in an OfflineAudioContext at 48 kHz.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(process.env.NODE_PATH || '', 'playwright'))); }

const page = 'file://' + path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.html');
const fails = [];
const check = (name, ok, got, want) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: got ${got}, want ${want}`); if (!ok) fails.push(name); };

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 860 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(page);
await pg.waitForTimeout(300);

const r = await pg.evaluate(async () => {
  const N = window.nodechain, SR = 48000, out = {};
  const off = s => new OfflineAudioContext(1, Math.round(SR * s), SR);
  // Set a param now and drop the page's smoothing ramps, so offline renders start settled.
  const now = (param, v) => { param.cancelScheduledValues(0); param.value = v; };
  const bufOf = (ctx, d) => { const b = ctx.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); return b; };
  const srcOf = (ctx, d) => { const s = ctx.createBufferSource(); s.buffer = bufOf(ctx, d); s.start(); return s; };
  const sine = (f, s, a = 0.5) => Float32Array.from({ length: Math.round(SR * s) }, (_, i) => a * Math.sin(2 * Math.PI * f * i / SR));
  const amp = (d, f, i0, n) => { let c = 0, s = 0; for (let i = i0; i < i0 + n; i++) { c += d[i] * Math.cos(2 * Math.PI * f * i / SR); s += d[i] * Math.sin(2 * Math.PI * f * i / SR); } return 2 * Math.hypot(c, s) / n; };
  const rms = (d, i0, n) => { let e = 0; for (let i = i0; i < i0 + n; i++) e += d[i] * d[i]; return Math.sqrt(e / n); };

  // 1. Null: every effect switched off passes noise through bit for bit (off = dry 1, wet 0).
  { const ctx = off(1), x = Float32Array.from({ length: SR }, (_, i) => Math.sin(i * 12.9898) * 0.7);
    const mods = Object.keys(N.TYPES).map(t => N.makeModule(ctx, t));
    for (const m of mods) { m.on = false; now(m.dry.gain, 1); now(m.wet.gain, 0); }
    const s = srcOf(ctx, x); N.wire(s, mods, ctx.destination);
    const y = (await ctx.startRendering()).getChannelData(0); let diff = 0; for (let i = 0; i < SR; i++) diff = Math.max(diff, Math.abs(y[i] - x[i]));
    out.nullDiff = diff; }

  // 2. Filter at 1 kHz, Butterworth (Q -3.01 dB): a 4 kHz sine comes out at -24.48 dB.
  //    By hand: the biquad is bilinear, prewarped at 1 kHz, so 4 kHz acts like tan(pi 4k/48k)/tan(pi 1k/48k) = 4.088x the corner,
  //    and |H| = 1/sqrt(1 + 4.088^4) = -24.48 dB.
  { const ctx = off(1), m = N.makeModule(ctx, 'filter'); now(m.n.bq.frequency, 1000); now(m.n.bq.Q, -3.0103);
    const s = srcOf(ctx, sine(4000, 1)); N.wire(s, [m], ctx.destination);
    const y = (await ctx.startRendering()).getChannelData(0);
    out.filterDb = 20 * Math.log10(amp(y, 4000, 24000, 19200) / 0.5); }

  // 3. Echo at 250 ms (the loop's own delay is 128 samples shorter, see the page): a click at 1.000 s repeats at 1.250 s, the next at 1.500 s, each FB = fb x 0.92 of the last.
  { const ctx = off(2), m = N.makeModule(ctx, 'echo', { fb: 0.5, tone: 1 }); now(m.n.d.delayTime, 0.25); now(m.n.dl.delayTime, 0.25 - 128 / SR); now(m.n.fb.gain, 0.46); now(m.n.lp.frequency, 16000);
    const x = new Float32Array(SR * 2); x[SR] = 1; const s = srcOf(ctx, x); N.wire(s, [m], ctx.destination);
    const y = (await ctx.startRendering()).getChannelData(0);
    const peak = (a, z) => { let bi = a, bv = 0; for (let i = a; i < z; i++) if (Math.abs(y[i]) > bv) { bv = Math.abs(y[i]); bi = i; } return [bi, bv]; };
    const [i1, v1] = peak(SR + 2400, SR + 18000), [i2, v2] = peak(SR + 14400, SR + 30000);
    out.echo = { t1: i1 / SR, t2: i2 / SR, ratio: v2 / v1 }; }

  // 4. Ring at depth 1, carrier 1 kHz, input 300 Hz: out = sin(300) sin(1000), so 700 and 1300 Hz at half the size, and no 300 Hz.
  { const ctx = off(1.5), m = N.makeModule(ctx, 'ring', { depth: 1 }); now(m.n.osc.frequency, 1000); now(m.n.dg.gain, 1); now(m.n.vca.gain, 0);
    const s = srcOf(ctx, sine(300, 1.5)); N.wire(s, [m], ctx.destination);
    const y = (await ctx.startRendering()).getChannelData(0);
    out.ring = { a300: amp(y, 300, 24000, 48000), a700: amp(y, 700, 24000, 48000), a1300: amp(y, 1300, 24000, 48000) }; }

  // 5. Crush at 4 bits (bits knob 0.2): a slow ramp from -1 to 1 comes out on 17 levels k/8, k = -8..8.
  { const ctx = off(1), m = N.makeModule(ctx, 'crush', { bits: 0.2, mix: 1 }); now(m.n.wet.gain, 1); now(m.n.dry.gain, 0);
    const s = srcOf(ctx, Float32Array.from({ length: SR }, (_, i) => -1 + 2 * i / (SR - 1))); N.wire(s, [m], ctx.destination);
    const y = (await ctx.startRendering()).getChannelData(0); const lv = new Set(); let onStep = 0;
    for (const v of y) { const k = Math.round(v * 8); if (Math.abs(v - k / 8) < 1e-6) { onStep++; lv.add(k); } }
    out.crush = { levels: lv.size, onStep: onStep / y.length, bits: N.TYPES.crush.B({ bits: 0.2 }) }; }

  // 6. Order matters: drive then filter is not filter then drive.
  { const run = async order => { const ctx = off(0.5), mods = order.map(t => N.makeModule(ctx, t, { drive: 0.8, freq: 0.3 }));
      const s = srcOf(ctx, sine(220, 0.5, 0.8)); N.wire(s, mods, ctx.destination); return (await ctx.startRendering()).getChannelData(0); };
    const a = await run(['drive', 'filter']), c = await run(['filter', 'drive']); let d = 0; for (let i = 4800; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - c[i]));
    out.orderDiff = d; }

  // 7. Reverb tail is seeded: the same settings give the same samples twice, and the length is 1.1 x T.
  { const T = N.TYPES.reverb, ctx = off(0.1), a = T.ir(ctx, 2, 0.5), c = T.ir(ctx, 2, 0.5); let same = a.length === c.length;
    for (let ch = 0; ch < 2 && same; ch++) { const x = a.getChannelData(ch), y = c.getChannelData(ch); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) { same = false; break; } }
    // Lows ring for T: from 0.1 s to 1.1 s the low band falls 60 dB x 1/2 = 30 dB (smoothed with a 1 s window... use 50 ms windows).
    const d = a.getChannelData(0), w = 2400, e1 = rms(d, Math.round(0.1 * SR), w), e2 = rms(d, Math.round(1.1 * SR), w);
    out.rev = { same, len: a.length, want: Math.ceil(SR * 2.2), drop: 20 * Math.log10(e2 / e1) }; }

  // 8. Split at 1 kHz with empty lanes: a Linkwitz-Riley pair sums to flat (allpass), so 200 Hz, 1 kHz and 5 kHz
  //    all come out at the size they went in, 0.00 dB. With the high level at 0, 1 kHz is -6.02 dB (each band is
  //    one half at the cross) and 10 kHz is below -60 dB (4th-order low-pass a decade up: about -80 dB).
  { const tri = Float32Array.from({ length: SR }, (_, i) => 0.25 * (Math.sin(2 * Math.PI * 200 * i / SR) + Math.sin(2 * Math.PI * 1000 * i / SR) + Math.sin(2 * Math.PI * 5000 * i / SR)));
    const run = async (hiG, x, f) => { const ctx = off(1), m = N.makeModule(ctx, 'split');
      for (const b of [m.n.l1, m.n.l2, m.n.h1, m.n.h2]) now(b.frequency, 1000); now(m.n.loG.gain, 1); now(m.n.hiG.gain, hiG);
      const s = srcOf(ctx, x); N.wire(s, [m], ctx.destination); const y = (await ctx.startRendering()).getChannelData(0);
      return f.map(fr => 20 * Math.log10(amp(y, fr, 24000, 24000) / 0.25)); };
    const flat = await run(1, tri, [200, 1000, 5000]);
    const lowOnly = await run(0, Float32Array.from({ length: SR }, (_, i) => 0.25 * (Math.sin(2 * Math.PI * 1000 * i / SR) + Math.sin(2 * Math.PI * 10000 * i / SR))), [1000, 10000]);
    out.split = { flat, cross: lowOnly[0], ten: lowOnly[1] }; }

  // 9. A ring mod (depth 1, 1 kHz carrier) in the low lane of a 1 kHz split: 100 Hz in the lows becomes 900 and
  //    1100 Hz, so 100 Hz is gone; 8 kHz takes the high lane and comes out untouched, 0.00 dB.
  { const ctx = off(1), m = N.makeModule(ctx, 'split'), r = N.makeModule(ctx, 'ring', { depth: 1 }); m.lanes.lo.push(r);
    for (const b of [m.n.l1, m.n.l2, m.n.h1, m.n.h2]) now(b.frequency, 1000); now(m.n.loG.gain, 1); now(m.n.hiG.gain, 1);
    now(r.n.osc.frequency, 1000); now(r.n.dg.gain, 1); now(r.n.vca.gain, 0);
    const x = Float32Array.from({ length: SR }, (_, i) => 0.25 * (Math.sin(2 * Math.PI * 100 * i / SR) + Math.sin(2 * Math.PI * 8000 * i / SR)));
    const s = srcOf(ctx, x); N.wire(s, [m], ctx.destination); const y = (await ctx.startRendering()).getChannelData(0);
    out.lane = { a100: amp(y, 100, 24000, 24000), db8k: 20 * Math.log10(amp(y, 8000, 24000, 24000) / 0.25) }; }

  // 10. Half speed: a 440 Hz sine comes out an octave down. Energy in 200-240 Hz must be over 20x the energy in 420-460 Hz.
  { const ctx = off(3), m = N.makeModule(ctx, 'half', { mix: 1 }); now(m.n.wet.gain, 1); now(m.n.dry.gain, 0);
    const s = srcOf(ctx, sine(440, 3)); N.wire(s, [m], ctx.destination); const y = (await ctx.startRendering()).getChannelData(0);
    const band = (a, z) => { let e = 0; for (let f = a; f <= z; f += 2) e += amp(y, f, 48000, 96000) ** 2; return e; };
    out.half = { lo: band(200, 240), hi: band(420, 460) }; }

  // 11. Pump on DC: the gain is 1 - depth x (1 - phase)^k over each beat. depth 0.7, k from the release knob.
  { const T = N.TYPES.pump, p = { depth: 0.7, rel: 0.45 }, k = T.k(p), BEAT = 60 / 92, n = Math.round(BEAT * SR);
    const ctx = off(2), m = N.makeModule(ctx, 'pump', p); now(m.n.dg.gain, -0.7);
    const s = srcOf(ctx, new Float32Array(SR * 2).fill(1)); N.wire(s, [m], ctx.destination); const y = (await ctx.startRendering()).getChannelData(0);
    out.pump = [0.25, 0.5, 0.75].map(ph => { const i = n + Math.round(ph * n); return { ph, got: y[i], want: 1 - 0.7 * (1 - Math.round(ph * n) / n) ** k }; }); }

  // 12. Tape wow and flutter: a delay that wobbles by d(t) plays at speed 1 - d'(t). So a 1 kHz sine must come out
  //     at 1000 x (1 - d'(t)) Hz, d'(t) worked out from the same sines. Measured by upward zero crossings.
  { const T = N.TYPES.tape, p = { wow: 1, flutter: 1, wear: 0 }, ctx = off(6), m = N.makeModule(ctx, 'tape', p);
    T.amps(p).forEach(([, a], i) => now(m.n.mods[i].gain, a)); now(m.n.lp.frequency, 18000); now(m.n.hissG.gain, 0); now(m.n.dd.gain, 0);
    const s = srcOf(ctx, sine(1000, 6)); N.wire(s, [m], ctx.destination); const y = (await ctx.startRendering()).getChannelData(0);
    const ups = []; for (let i = 4800; i < y.length - 1; i++) if (y[i] <= 0 && y[i + 1] > 0) ups.push(i + y[i] / (y[i] - y[i + 1]));
    let err = 0, pkM = 0, pkW = 0;
    for (let k = 1; k < ups.length; k++) { const f = SR / (ups[k] - ups[k - 1]), t = (ups[k] + ups[k - 1]) / 2 / SR, want = 1000 * (1 + T.speed(m, t));
      err = Math.max(err, Math.abs(f - want)); pkM = Math.max(pkM, Math.abs(f - 1000)); pkW = Math.max(pkW, Math.abs(want - 1000)); }
    out.tape = { err, pkM, pkW, limit: 1000 * (T.wowPk(p) + T.flPk(p)) }; }

  // 13. Tape wear: quiet sounds keep their level through the saturation (its slope at zero is 1), and the
  //     top rolls off with a 2.5 kHz Butterworth at full wear: 8 kHz acts like tan(pi 8k/48k)/tan(pi 2.5k/48k) = 3.489x
  //     the corner, so 1/sqrt(1 + 3.489^4) = -21.7 dB. Hiss and dropouts off for this one.
  { const run = async (f, a) => { const ctx = off(1), m = N.makeModule(ctx, 'tape', { wow: 0, flutter: 0, wear: 1 });
      for (const g of m.n.mods) now(g.gain, 0); now(m.n.lp.frequency, 2500); now(m.n.hissG.gain, 0); now(m.n.dd.gain, 0);
      const s = srcOf(ctx, sine(f, 1, a)); N.wire(s, [m], ctx.destination); const y = (await ctx.startRendering()).getChannelData(0);
      return 20 * Math.log10(amp(y, f, 24000, 19200) / a); };
    out.wear = { quiet: await run(100, 0.005), top: await run(8000, 0.005) }; }

  // 14. Worn tape is seeded: hiss and dropouts give the same samples twice. (Wow and flutter are off here: two
  //     offline renders of a modulated delay can differ in the last bit of a float in Chromium, measured.)
  { const run = async () => { const ctx = off(2), m = N.makeModule(ctx, 'tape', { wear: 1, wow: 0, flutter: 0 }); const s = srcOf(ctx, sine(300, 2)); N.wire(s, [m], ctx.destination); return (await ctx.startRendering()).getChannelData(0); };
    const a = await run(), c = await run(); let same = true; for (let i = 0; i < a.length; i++) if (a[i] !== c[i]) { same = false; break; }
    let lo = 1; for (let i = 24000; i < a.length; i += 480) { let pk = 0; for (let j = i; j < i + 480; j++) pk = Math.max(pk, Math.abs(a[j])); lo = Math.min(lo, pk); }
    out.seeded = { same, lo }; }

  // 15. A hand on the reel: the read head falls behind by lag(t) on top of the delay, so the speed is 1 - lag'(t).
  //     lag rising 0.5 s over 1 s plays a 1 kHz sine at half speed (500 Hz); then lag falling 0.5 s in 0.25 s
  //     plays it at 1 + 2 = 3x (3000 Hz).
  { const ctx = off(2.2), m = N.makeModule(ctx, 'tape', { wow: 0, flutter: 0, wear: 0 });
    for (const g of m.n.mods) now(g.gain, 0); now(m.n.lp.frequency, 18000); now(m.n.hissG.gain, 0); now(m.n.dd.gain, 0);
    const o = m.n.lag.offset; o.setValueAtTime(0, 0.5); o.linearRampToValueAtTime(0.5, 1.5); o.linearRampToValueAtTime(0, 1.75);
    const s = srcOf(ctx, sine(1000, 2.2)); N.wire(s, [m], ctx.destination); const y = (await ctx.startRendering()).getChannelData(0);
    const fAt = (a, z) => { const ups = []; for (let i = Math.round(a * SR); i < z * SR; i++) if (y[i] <= 0 && y[i + 1] > 0) ups.push(i + y[i] / (y[i] - y[i + 1]));
      return SR * (ups.length - 1) / (ups[ups.length - 1] - ups[0]); };
    out.reel = { slow: fAt(0.7, 1.3), fast: fAt(1.55, 1.7) }; }
  return out;
});

check('all off is bit-exact passthrough (10 effects)', r.nullDiff === 0, r.nullDiff, '0');
check('filter: 4 kHz through a 1 kHz Butterworth', Math.abs(r.filterDb + 24.48) < 0.3, r.filterDb.toFixed(2) + ' dB', '-24.48 dB');
check('echo: first repeat', Math.abs(r.echo.t1 - 1.25) < 0.002, r.echo.t1.toFixed(4) + ' s', '1.2500 s');
check('echo: second repeat', Math.abs(r.echo.t2 - 1.5) < 0.002, r.echo.t2.toFixed(4) + ' s', '1.5000 s');
check('echo: each repeat is FB of the last', Math.abs(r.echo.ratio - 0.46) < 0.03, r.echo.ratio.toFixed(3), '0.46');
check('ring: 300 Hz gone', r.ring.a300 < 0.001, r.ring.a300.toFixed(5), '< 0.001');
check('ring: 700 Hz at half', Math.abs(r.ring.a700 - 0.25) < 0.005, r.ring.a700.toFixed(4), '0.25 (0.5 in x 1/2)');
check('ring: 1300 Hz at half', Math.abs(r.ring.a1300 - 0.25) < 0.005, r.ring.a1300.toFixed(4), '0.25');
check('crush: bits knob 0.2', r.crush.bits === 4, r.crush.bits, '4');
check('crush: levels', r.crush.levels === 17, r.crush.levels, '17 (k/8, k = -8..8)');
check('crush: samples on a step', r.crush.onStep > 0.99, (r.crush.onStep * 100).toFixed(2) + ' %', '> 99 %');
check('order matters', r.orderDiff > 0.05, r.orderDiff.toFixed(3), '> 0.05');
check('reverb: seeded tail repeats', r.rev.same, r.rev.same, 'true');
check('reverb: tail length 1.1 x T', r.rev.len === r.rev.want, r.rev.len, r.rev.want);
check('reverb: low band falls 30 dB in T/2', Math.abs(r.rev.drop + 30) < 4, r.rev.drop.toFixed(1) + ' dB', '-30 dB (+-4, noise windows)');
r.split.flat.forEach((d, i) => check(`split: empty lanes flat at ${[200, 1000, 5000][i]} Hz`, Math.abs(d) < 0.05, d.toFixed(3) + ' dB', '0.00 dB (+-0.05)'));
check('split: low band alone at the cross', Math.abs(r.split.cross + 6.02) < 0.05, r.split.cross.toFixed(2) + ' dB', '-6.02 dB');
check('split: low band a decade up', r.split.ten < -60, r.split.ten.toFixed(1) + ' dB', '< -60 dB');
check('split: ring in the low lane takes out 100 Hz', r.lane.a100 < 0.002, r.lane.a100.toFixed(5), '< 0.002');
check('split: 8 kHz through the empty high lane', Math.abs(r.lane.db8k) < 0.05, r.lane.db8k.toFixed(3) + ' dB', '0.00 dB (+-0.05)');
check('half: 440 Hz comes out an octave down', r.half.lo > 20 * r.half.hi, (r.half.lo / r.half.hi).toFixed(1) + 'x', '> 20x more at 220 Hz than 440 Hz');
for (const q of r.pump) check(`pump: gain at ${q.ph} of a beat`, Math.abs(q.got - q.want) < 1e-3, q.got.toFixed(4), q.want.toFixed(4));
check('tape: pitch follows 1 - d\'(t)', r.tape.err < 0.1, r.tape.err.toFixed(4) + ' Hz', '< 0.1 Hz off at every period');
check('tape: biggest swing', Math.abs(r.tape.pkM - r.tape.pkW) < 0.1, r.tape.pkM.toFixed(2) + ' Hz', r.tape.pkW.toFixed(2) + ' Hz (never past ' + r.tape.limit.toFixed(1) + ')');
check('tape: quiet sound keeps its level at full wear', Math.abs(r.wear.quiet) < 0.05, r.wear.quiet.toFixed(3) + ' dB', '0.00 dB');
check('tape: top rolled off at full wear', Math.abs(r.wear.top + 21.7) < 0.2, r.wear.top.toFixed(2) + ' dB', '-21.7 dB');
check('tape: worn tape repeats', r.seeded.same, r.seeded.same, 'true');
check('tape: reel held back, half speed', Math.abs(r.reel.slow - 500) < 1, r.reel.slow.toFixed(2) + ' Hz', '500 Hz');
check('tape: reel let go, catching up at 3x', Math.abs(r.reel.fast - 3000) < 5, r.reel.fast.toFixed(1) + ' Hz', '3000 Hz');
check('tape: dropouts dip the sound', r.seeded.lo < 0.3, r.seeded.lo.toFixed(3), '< 0.3 (a 0.5 sine dipped by 0.3-0.9)');

// The page itself: start, add, bypass, lanes, reorder, every picture drawn.
await pg.click('#play'); await pg.waitForTimeout(600);
const ui = await pg.evaluate(async () => {
  const N = window.nodechain, o = { running: N.ctx.state, start: N.chain.map(m => m.type).join(' '), lanes: (() => { const s = N.chain[0]; return s.type === 'split' ? s.lanes.hi.map(m => m.type).join() + ' / ' + s.lanes.lo.map(m => m.type).join() : '-'; })() };
  for (const t of ['ring', 'crush']) N.addType(t);
  o.after = N.chain.length;
  return o;
});
check('audio running after play', ui.running === 'running', ui.running, 'running');
check('default chain', ui.start === 'split pump reverb', ui.start, 'split pump reverb');
check('default lanes', ui.lanes === 'echo / half', ui.lanes, 'echo / half');
check('add two', ui.after === 5, ui.after, '5');
// A lane's +: open the menu from the low lane and pick Crush; it must land in that lane.
{ await pg.click('.lane[data-name="low"] .add'); await pg.waitForTimeout(150); await pg.click('#menuList button[data-t="crush"]'); await pg.waitForTimeout(200);
  const lo = await pg.evaluate(() => window.nodechain.chain[0].lanes.lo.map(m => m.type).join(' '));
  check('lane + adds to that lane', lo === 'half crush', lo, 'half crush'); }
await pg.click('.card .led'); await pg.waitForTimeout(100);
const offCount = await pg.$$eval('.card.off', a => a.length);
check('bypass dot turns a card off', offCount === 1, offCount, '1');
// Real mouse drags. A dot in the picture: open each card, grab its first dot, drag it 120 px left and 60 px up; some setting must move.
const nMods = await pg.evaluate(() => window.nodechain.allMods().length);
for (let k = 0; k < nMods; k++) {
  const st = await pg.evaluate(k => { const N = window.nodechain, m = N.allMods()[k]; N.select(m); return { type: m.type, p: JSON.stringify(m.p) }; }, k);
  await pg.waitForTimeout(120);
  const hp = await pg.evaluate(() => window.nodechain.firstHandle());
  if (!hp) continue;
  await pg.mouse.move(hp.x, hp.y); await pg.mouse.down();
  for (let i = 1; i <= 12; i++) { await pg.mouse.move(hp.x - i * 10, hp.y - i * 5); await pg.waitForTimeout(10); }
  await pg.mouse.up();
  const after = await pg.evaluate(k => JSON.stringify(window.nodechain.allMods()[k].p), k);
  check(`drag a dot: ${st.type}`, after !== st.p, after, 'changed from ' + st.p);
}
// A card in a lane: drag the high lane's first card down into the low lane.
{ const c = await pg.$('.lane[data-name="high"] .card'), r = await c.boundingBox(), lo = await (await pg.$('.lane[data-name="low"]')).boundingBox();
  await pg.mouse.move(r.x + 60, r.y + 40); await pg.mouse.down();
  for (let i = 1; i <= 20; i++) { await pg.mouse.move(r.x + 60 + i * 4, r.y + 40 + (lo.y + lo.height / 2 - r.y - 40) * i / 20); await pg.waitForTimeout(10); }
  await pg.mouse.up(); await pg.waitForTimeout(200);
  const lanes = await pg.evaluate(() => { const s = window.nodechain.chain[0]; return s.lanes.hi.length + ' / ' + s.lanes.lo.length; });
  check('drag a card between lanes', lanes === '0 / 3', lanes, '0 / 3 (high / low)'); }
// The split card: drag it 300 px right; its whole block must leave first place.
{ const c = (await pg.$$('.card'))[0], r = await c.boundingBox(), first = await pg.evaluate(() => window.nodechain.chain[0].id);
  await pg.mouse.move(r.x + 60, r.y + 60); await pg.mouse.down();
  for (let i = 1; i <= 30; i++) { await pg.mouse.move(r.x + 60 + i * 10, r.y + 60); await pg.waitForTimeout(10); }
  await pg.mouse.up(); await pg.waitForTimeout(200);
  const now = await pg.evaluate(() => window.nodechain.chain[0].id);
  check('drag the split to the right', now !== first, now, 'not ' + first); }
// The tape reel: add Tape, press and hold its left reel. The tape must spin down and fall behind, and the
// head turn the sound down; let go, it must spin back up and the head jump back to now.
{ await pg.evaluate(() => { const N = window.nodechain; N.addType('tape'); N.select(N.allMods().find(m => m.type === 'tape')); scrollTo(0, 0); });
  await pg.waitForTimeout(300);
  const c = await pg.evaluate(() => { const T = window.nodechain.TYPES.tape, r = document.querySelector('#big').getBoundingClientRect(), H = r.height;
    return { x: r.left + T.reelX()[0] + T.reelR() * 0.6, y: r.top + H - 34 - (H - 44 - 34) * 0.5 }; });
  await pg.mouse.move(c.x, c.y); await pg.mouse.down(); await pg.waitForTimeout(900);
  const held = await pg.evaluate(() => { const m = window.nodechain.allMods().find(m => m.type === 'tape'); return { rs: m.reel.rs, lag: m.reel.lag, head: m.n.head.gain.value }; });
  await pg.mouse.up(); await pg.waitForTimeout(1300);
  const back = await pg.evaluate(() => { const m = window.nodechain.allMods().find(m => m.type === 'tape'); return { rs: m.reel.rs, lag: m.reel.lag, off: m.n.lag.offset.value }; });
  check('hold a tape reel', held.rs < 0.1 && held.lag > 0.4 && held.head < 0.2, `speed ${held.rs.toFixed(3)}, ${held.lag.toFixed(2)} s behind, head ${held.head.toFixed(3)}`, 'speed < 0.1, > 0.4 s behind, head < 0.2');
  check('let the reel go', back.rs === 1 && back.lag === 0 && Math.abs(back.off) < 1e-6, `speed ${back.rs}, ${back.lag} s behind`, 'speed 1, 0 s behind'); }
check('no page errors', errs.length === 0, errs.length ? errs.join(' | ') : 0, '0');

await b.close();
console.log(fails.length ? `\n${fails.length} failed` : '\nall checks pass');
process.exit(fails.length ? 1 : 0);
