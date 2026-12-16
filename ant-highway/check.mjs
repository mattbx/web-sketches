// Ant highway check: answers stated beforehand, printed beside the measurements.
// node ant-highway/check.mjs   (needs Playwright with Chromium)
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
const pg = await b.newPage({ viewport: { width: 1200, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(page);

// The rule. From an empty floor Langton's ant builds its road at step 9,975 (known since the 1980s,
// and an independent Python run of the same rule agrees), then moves 2 cells on each axis every 104 steps.
const hw = await pg.evaluate(() => window.ant.highway(12000));
check('road starts', hw.start === 9975, hw.start, 9975);
const [sx, sy] = hw.shift.split(',').map(Number);
check('road moves 2 and 2 per 104 steps', Math.abs(sx) === 2 && Math.abs(sy) === 2, hw.shift, '+-2,+-2');

// The tune on the road: x + y is the same every lap, so the notes repeat exactly every 104 steps.
// Before the road (steps 5,000 to 6,000) they don't.
const tune = await pg.evaluate(() => {
  const A = window.ant, w = A.makeWorld(), a = A.makeAnt(); w.ants.push(a); const seq = [];
  for (let i = 0; i < 11200; i++) { const r = A.step(w, a); seq.push(A.degree(r.x, r.y) * 2 + (r.on ? 1 : 0)); }
  const same = (from, to) => { let n = 0; for (let t = from; t < to; t++) if (seq[t] === seq[t + 104]) n++; return n / (to - from); };
  const lap = seq.slice(10400, 10504);
  return { road: same(10000, 11000), mess: same(5000, 6000), notes: new Set(lap.map(v => v >> 1)).size };
});
check('road tune repeats every 104 steps', tune.road === 1, (tune.road * 100).toFixed(1) + '% of steps', '100%');
check('the mess does not', tune.mess < 0.5, (tune.mess * 100).toFixed(1) + '% of steps', 'under 50%');
check('road tune uses several notes', tune.notes >= 5, tune.notes + ' notes', 'at least 5');

// Notes: x + y folded every 20 cells into 0..10, A minor pentatonic from A3.
const f = await pg.evaluate(() => { const A = window.ant;
  return [[0, 0], [1, 0], [0, 1], [5, 0], [10, 0], [15, 0], [20, 0], [-3, 7], [3, -7]].map(([x, y]) => +A.freq(A.degree(x, y)).toFixed(2)); });
const want = [220, 261.63, 261.63, 440, 880, 440, 220, 392, 392];
check('tile notes', f.every((v, i) => Math.abs(v - want[i]) < 0.01), f.join(' '), want.join(' '));

// The two voices in tune, by autocorrelation. The pluck starts from a random noise burst, so one
// render's estimate wanders by a few cents: average 8 renders.
const pitch = await pg.evaluate(() => {
  const A = window.ant, sr = 48000, out = [];
  for (const v of ['marimba', 'pluck']) for (const f of [220, 440, 880]) {
    const runs = v === 'pluck' ? 8 : 1; let cents = 0;
    for (let r = 0; r < runs; r++) {
      const d = A.render(v, f, 1.4).slice(Math.floor(sr * 0.02));
      const ac = L => { let s = 0; for (let i = 0; i < 2048; i++) s += d[i] * d[i + L]; return s; };
      const l0 = sr / f; let best = -Infinity, bl = 0;
      for (let L = Math.floor(l0 * 0.9); L <= Math.ceil(l0 * 1.1); L++) { const s = ac(L); if (s > best) { best = s; bl = L; } }
      const a = ac(bl - 1), c = ac(bl + 1), fm = sr / (bl + 0.5 * (a - c) / (a - 2 * best + c));
      cents += 1200 * Math.log2(fm / f) / runs;
    }
    out.push([v, f, cents]);
  }
  return out;
});
for (const [v, fr, c] of pitch) check(`${v} ${fr} Hz in tune`, Math.abs(c) < 3, c.toFixed(2) + ' cents', 'within 3 cents');

// Every note ends in exact silence (no click when a buffer stops), at every rendered length.
const ends = await pg.evaluate(() => { const A = window.ant, o = [];
  for (const v of ['marimba', 'pluck']) for (const s of [1, 2, 4, 8, 16, 32, 64]) { const d = A.render(v, 440, A.noteLen(s)); o.push(d[d.length - 1]); }
  return o; });

// The slider's ends and middle: logarithmic, so 0 is 1, 0.5 is 8, 1 is 64.
const ends2 = await pg.evaluate(() => [0, 0.5, 1].map(v => +window.ant.toSpeed(v).toFixed(4)));
check('slider is logarithmic', ends2.join(' ') === '1 8 64', ends2.join(' '), '1 8 64');

// The auto slow-down: 64 until step 8,000, 1 from step 9,975, 64^0.9375 = 49.35 halfway (x = 0.5,
// 1 - x^4 = 0.9375), never speeding up on the way. Played in real time from step 0 it reaches the
// road after 36.7 s (the same sum in Python), 15.6 s of it flat out.
const au = await pg.evaluate(() => { const A = window.ant; let t = 0, t55 = 0, up = 0, prev = 99;
  for (let n = 0; n < 9975; n++) { const s = A.autoSpeed(n); if (s > prev + 1e-9) up++; prev = s; t += 1 / (8 * s); if (n === 7999) t55 = t; }
  return { at: [0, 8000, 8987.5, 9975, 20000].map(n => +A.autoSpeed(n).toFixed(2)), t: +t.toFixed(1), t55: +t55.toFixed(1), up }; });
check('auto speeds', au.at.join(' ') === '64 64 49.35 1 1', au.at.join(' '), '64 64 49.35 1 1');
check('auto never speeds up', au.up === 0, au.up + ' rises', '0');
check('auto reaches the road', Math.abs(au.t - 36.7) < 0.2 && Math.abs(au.t55 - 15.6) < 0.2, au.t + ' s (' + au.t55 + ' s flat out)', '36.7 s (15.6 s)');
check('every note ends at 0', ends.every(v => v === 0), ends.filter(v => v !== 0).length + ' not 0', 'all 0');

// Null case: before play, one ant on an empty floor, nothing has moved.
const s0 = await pg.evaluate(() => ({ lit: window.ant.world.lit.size, ants: window.ant.world.ants.length, steps: window.ant.world.ants[0].steps }));
check('empty at the start', s0.lit === 0 && s0.ants === 1 && s0.steps === 0, JSON.stringify(s0), '0 lit, 1 ant, 0 steps');
await pg.waitForTimeout(500);
const s1 = await pg.evaluate(() => window.ant.world.ants[0].steps);
check('paused ant stays put', s1 === 0, s1, 0);

// The floor fills the page: 1200 x 900 gives cells of 900 / 72 = 12.5, kept to 10 px.
const box = await pg.locator('#cv').boundingBox(), cell = await pg.evaluate(() => window.ant.cell);
check('floor fills the page', box.width === 1200 && box.height === 900 && cell === 10, `${box.width} x ${box.height}, cell ${cell}`, '1200 x 900, cell 10');
// Poking a tile: a press on cell (10, -5) lights it, a second press puts it out.
const at = (x, y) => [box.x + box.width / 2 + (x + 0.5) * cell, box.y + box.height / 2 + (y + 0.5) * cell];
await pg.mouse.click(...at(10, -5));
const lit1 = await pg.evaluate(() => window.ant.world.lit.has((10 + 32768) * 65536 + (-5 + 32768)));
await pg.mouse.click(...at(10, -5));
const lit2 = await pg.evaluate(() => window.ant.world.lit.size);
check('press lights a tile', lit1 === true, lit1, true);
check('second press puts it out', lit2 === 0, lit2 + ' lit', '0 lit');

// Play starts on auto at 64 (512 steps a second), and the speed follows the curve by step count.
await pg.click('#play'); await pg.waitForTimeout(1500);
const a1 = await pg.evaluate(() => [window.ant.auto, window.ant.speed, window.ant.autoSpeed(window.ant.world.ants[0].steps)]);
check('play starts on auto', a1[0] === true && Math.abs(a1[1] - a1[2]) < 1e-9 && a1[1] === 64, a1.join(', '), 'true, 64, 64');
// Touching the slider turns auto off and sets the speed: 2/3 along is 64^(2/3) = 16, 128 steps a second.
const setSlider = v => pg.evaluate(v => { const el = document.getElementById('speed'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
await setSlider(2 / 3); await pg.waitForTimeout(300);
const a2 = await pg.evaluate(() => [window.ant.auto, +window.ant.speed.toFixed(2), document.getElementById('speedval').textContent]);
check('slider takes over', a2[0] === false && a2[1] === 16 && a2[2] === '16', a2.join(', '), 'false, 16, 16');
const rateOf = async ms => { const a = await pg.evaluate(() => [window.ant.world.ants[0].steps, performance.now()]);
  await pg.waitForTimeout(ms); const z = await pg.evaluate(() => [window.ant.world.ants[0].steps, performance.now()]);
  return (z[0] - a[0]) / ((z[1] - a[1]) / 1000); };
const r16 = await rateOf(2000);
check('speed 16', Math.abs(r16 - 128) / 128 < 0.08, r16.toFixed(1) + ' steps/s', '128 within 8%');
await setSlider(1); await pg.waitForTimeout(200);
const r64 = await rateOf(2000);
check('speed 64', Math.abs(r64 - 512) / 512 < 0.08, r64.toFixed(1) + ' steps/s', '512 within 8%');

// Ants: up to four, then the button stops (a fifth press, forced, adds nothing).
for (let i = 0; i < 3; i++) await pg.click('#add');
await pg.evaluate(() => document.getElementById('add').click());
const ants = await pg.evaluate(() => [window.ant.world.ants.length, document.getElementById('add').disabled]);
check('four ants at most', ants[0] === 4 && ants[1] === true, ants.join(', '), '4, true');
await pg.keyboard.press('r');
const after = await pg.evaluate(() => [window.ant.world.ants.length, window.ant.world.lit.size < 20, window.ant.auto, window.ant.speed]);
check('r starts again, auto back on', after[0] === 1 && after[1] && after[2] === true && after[3] === 64, after.join(', '), '1, true, true, 64');
const voices = await pg.evaluate(() => [...document.querySelectorAll('#voice button')].map(b => b.dataset.v + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(' '));
check('voices', voices === 'marimba* pluck', voices, 'marimba* pluck');

// The default page is never white: the iris from the white gallery needs a coloured page.
const bg = await pg.evaluate(() => getComputedStyle(document.body).backgroundColor);
check('default page is dark', /oklch\(0\.244/.test(bg) || /rgb\((\d+), (\d+), (\d+)\)/.test(bg) && Math.max(...bg.match(/\d+/g).map(Number)) < 90, bg, 'oklch(0.244 ...)');

check('no page errors', errs.length === 0, errs.length ? errs.join('; ') : 'none', 'none');
await b.close();
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
