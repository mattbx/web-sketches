// Wet rims check: answers stated beforehand, printed beside the measurements.
// node wet-rims/check.mjs   (needs Playwright with Chromium)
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
const pg = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(page);

// 1. The ring's bending modes, n (n^2 - 1) / sqrt(n^2 + 1) for n = 2..5, over the n = 2 one.
const m = await pg.evaluate(() => ({ r: window.rims.RATIOS, a: window.rims.ALPHA, half: window.rims.pitchAt(0, 0.5) / window.rims.F0[0],
  empty: window.rims.pitchAt(0, 0) / window.rims.F0[0], full: 12 * Math.log2(window.rims.pitchAt(0, window.rims.MAXFILL) / window.rims.F0[0]) }));
const want = [1, 2.8284, 5.4233, 8.7705];
check('mode ratios', m.r.every((r, j) => Math.abs(r - want[j]) < 1e-3), m.r.map(r => r.toFixed(4)).join(' '), want.join(' '));
// 2. French's rule with ALPHA 7: empty = f0, half full = 1 / sqrt(1 + 7 / 16) = 0.83406,
//    97% full = 12 log2(1 / sqrt(1 + 7 x 0.97^4)) = -17.09 semitones.
check('empty glass sings at f0', m.empty === 1, m.empty, 1);
check('half full', Math.abs(m.half - 0.83406) < 1e-5, m.half.toFixed(5), '0.83406');
check('97% full', Math.abs(m.full + 17.09) < 0.01, m.full.toFixed(3) + ' semitones', '-17.09');

// 3. Null case: a glass nobody rubs is silent, exactly.
const silent = await pg.evaluate(async () => { const d = await window.rims.render('rim', 2, 1, 0); let mx = 0; for (const v of d) mx = Math.max(mx, Math.abs(v)); return mx; });
check('unrubbed glass is silent', silent === 0, silent, 0);

// 4. Each glass at its default water sings its target note (D4 E4 F#4 A4 B4 D5), measured from a render.
//    A fine scan of the spectrum round the target; the strongest frequency within 3 cents.
//    The rim is measured with one click through its filters, not noise: a band 1.6 Hz wide fed noise
//    has its strongest moment anywhere inside the band (up to 5 cents off at E4), which says nothing
//    about where the filter is tuned.
const peaks = await pg.evaluate(async () => {
  const R = window.rims, out = [];
  const peak = (d, f, sr) => { let best = 0, bf = 0;
    for (let c = -60; c <= 60; c += 0.5) { const g = f * 2 ** (c / 1200), w = 2 * Math.PI * g / sr; let re = 0, im = 0;
      for (let i = 0; i < d.length; i++) { re += d[i] * Math.cos(w * i); im += d[i] * Math.sin(w * i); }
      const p = re * re + im * im; if (p > best) { best = p; bf = c; } } return bf; };
  for (const voice of ['rim', 'pure']) for (let i = 0; i < 6; i++) {
    const d = (await R.render(voice, i, 3, 1, R.FILLS[i], voice === 'rim')).slice(voice === 'rim' ? 0 : 48000, voice === 'rim' ? 96000 : undefined), f = R.hz(R.TARGETS[i]);
    out.push([voice, i, R.noteName(f), peak(d, f, 48000)]);
  }
  for (let i = 0; i < 6; i++) { const d = await R.renderStrike(i), f = R.hz(R.TARGETS[i]); out.push(['strike', i, R.noteName(f), peak(d.slice(0, 24000), f, 48000)]); }
  return out;
});
for (const [v, i, n, c] of peaks) check(`${v} glass ${i + 1} on ${n}`, Math.abs(c) <= 3, c + ' cents', 'within 3');

// 5. Loudness: a fully rubbed rim has an rms of LEVEL x sqrt(sum of GAINS squared) = 0.12 x 1.0549 = 0.1266,
//    and its centred panner sends a mono glass to each side at cos(45 deg) = 0.7071 (equal-power panning),
//    so one channel of the render should read 0.0895. Narrow-band noise wanders slowly: 20 s, allow 20%.
const rms = await pg.evaluate(async () => { const d = await window.rims.render('rim', 3, 20); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); });
check('rim rms at full rub', Math.abs(rms / 0.0895 - 1) < 0.2, rms.toFixed(4), '0.0895 within 20%');

// 5b. Every glass is the same, empty on E5 (659.26 Hz), and the grid holds the reachable D major
//     pentatonic notes: B3 D4 E4 F#4 A4 B4 D5 E5 (MIDI 59 62 64 66 69 71 74 76).
const same = await pg.evaluate(() => ({ f0: window.rims.F0.map(f => f.toFixed(2)), grid: window.rims.GRID }));
check('six identical glasses', same.f0.every(f => f === '659.26'), same.f0.join(' '), 'all 659.26');
check('grid notes', same.grid.join(' ') === '59 62 64 66 69 71 74 76', same.grid.join(' '), '59 62 64 66 69 71 74 76');

// 6. Snap: any water level snaps to a D major pentatonic note, in tune.
const snaps = await pg.evaluate(() => { const R = window.rims, bad = [];
  for (let i = 0; i < 6; i++) for (let k = 0; k <= 20; k++) { const n = R.noteName(R.pitchAt(i, R.snapFill(i, k / 20 * R.MAXFILL)));
    if (!/^(D|E|F#|A|B)\d$/.test(n)) bad.push(i + ':' + n); } return bad; });
check('snap lands on the scale', snaps.length === 0, snaps.length ? snaps.join(' ') : 'all 126', 'every one D, E, F#, A or B, no cents');

// 7. In the page: circling the first glass's rim makes it sing; the others stay quiet. A tap rings glass 4.
const box = await pg.locator('#cv').boundingBox();
const G = (await pg.evaluate(() => window.rims.geom))[0];
const cx = box.x + G.cx, cy = box.y + G.yT + G.bh * 0.2;
await pg.mouse.move(cx + 20, cy); await pg.mouse.down();
for (let k = 0; k < 90; k++) { const a = k / 15 * Math.PI; await pg.mouse.move(cx + 20 * Math.cos(a), cy + 8 * Math.sin(a)); await pg.waitForTimeout(8); }
const during = await pg.evaluate(() => window.rims.levels);
await pg.mouse.up();
check('circling glass 1 makes it sing', during[0] > 0.3 && during.slice(1).every(v => v === 0), during.map(v => v.toFixed(2)).join(' '), 'first above 0.3, the rest 0');
await pg.waitForTimeout(1500);
const after = await pg.evaluate(() => window.rims.levels);
check('it fades when you stop', after[0] < 0.01, after[0].toFixed(4), 'below 0.01');

// 8. The auto player: a step every 0.32 s from 0.05 s, queued 0.12 s ahead. After 3.2 s the steps up to
//    3.32 s are queued: k = 0 to 10, 11 steps, and the one rest (step 14) is not among them: 11 pings.
//    Allow 10 to 12 for the click and timer edges. Pause stops it.
await pg.click('#play');
await pg.waitForTimeout(3200);
const pings = await pg.evaluate(() => window.rims.pings);
await pg.click('#play');
const stopped = await pg.evaluate(async () => { const a = window.rims.pings; await new Promise(r => setTimeout(r, 800)); return [window.rims.playing, window.rims.pings - a]; });
check('auto player pings', pings >= 10 && pings <= 12, pings, '11 (10 to 12) in 3.2 s');
check('pause stops it', !stopped[0] && stopped[1] === 0, `playing ${stopped[0]}, ${stopped[1]} more`, 'playing false, 0 more');

check('no page errors', errs.length === 0, errs.length ? errs.join('; ') : 'none', 'none');
await b.close();
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
