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
  return out;
});

check('all off is bit-exact passthrough (6 effects)', r.nullDiff === 0, r.nullDiff, '0');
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

// The page itself: start, add, bypass, reorder, every picture drawn.
await pg.click('#play'); await pg.waitForTimeout(600);
const ui = await pg.evaluate(async () => {
  const N = window.nodechain, o = { running: N.ctx.state, start: N.chain.map(m => m.type).join(' ') };
  for (const t of ['ring', 'crush']) N.addType(t);
  o.after = N.chain.length;
  await new Promise(r => setTimeout(r, 200));
  N.chain.reverse(); N.rewire(); await new Promise(r => setTimeout(r, 200));
  o.rev = N.chain.map(m => m.type).join(' ');
  return o;
});
check('audio running after play', ui.running === 'running', ui.running, 'running');
check('default chain', ui.start === 'drive filter echo reverb', ui.start, 'drive filter echo reverb');
check('add two', ui.after === 6, ui.after, '6');
const cards = await pg.$$('.card');
for (const c of cards) { await c.click({ position: { x: 20, y: 30 } }); await pg.waitForTimeout(150); }
await pg.click('.card .led'); await pg.waitForTimeout(100);
const offCount = await pg.$$eval('.card.off', a => a.length);
check('bypass dot turns a card off', offCount === 1, offCount, '1');
// Real mouse drags. A dot in the picture: open each card, grab its first dot, drag it 120 px left and 60 px up; some setting must move.
for (let k = 0; k < 6; k++) {
  const c = (await pg.$$('.card'))[k]; await c.click({ position: { x: 20, y: 30 } }); await pg.waitForTimeout(100);
  const st = await pg.evaluate(k => { const N = window.nodechain, m = N.chain[k], c = document.querySelector('#big'), r = c.getBoundingClientRect();
    return { type: m.type, p: JSON.stringify(m.p), x: r.left + c.clientWidth / 2, y: r.top + c.clientHeight / 2 }; }, k);
  const hp = await pg.evaluate(() => window.nodechain.firstHandle());
  if (!hp) continue;
  await pg.mouse.move(hp.x, hp.y); await pg.mouse.down();
  for (let i = 1; i <= 12; i++) { await pg.mouse.move(hp.x - i * 10, hp.y - i * 5); await pg.waitForTimeout(10); }
  await pg.mouse.up();
  const after = await pg.evaluate(k => JSON.stringify(window.nodechain.chain[k].p), k);
  check(`drag a dot: ${st.type}`, after !== st.p, after, 'changed from ' + st.p);
}
// A card: drag the first card 300 px right; it must leave first place.
{ const c = (await pg.$$('.card'))[0], r = await c.boundingBox(), first = await pg.evaluate(() => window.nodechain.chain[0].id);
  await pg.mouse.move(r.x + 60, r.y + 60); await pg.mouse.down();
  for (let i = 1; i <= 30; i++) { await pg.mouse.move(r.x + 60 + i * 10, r.y + 60); await pg.waitForTimeout(10); }
  await pg.mouse.up(); await pg.waitForTimeout(200);
  const now = await pg.evaluate(() => window.nodechain.chain[0].id);
  check('drag a card to the right', now !== first, now, 'not ' + first); }
check('no page errors', errs.length === 0, errs.length ? errs.join(' | ') : 0, '0');

await b.close();
console.log(fails.length ? `\n${fails.length} failed` : '\nall checks pass');
process.exit(fails.length ? 1 : 0);
