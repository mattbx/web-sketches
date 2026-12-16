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

// The three voices in tune. Pluck and marimba by autocorrelation; the pluck starts from a random
// noise burst, so one render's estimate wanders by a few cents: average 8 renders. The blip dies in
// 70 ms, which skews an autocorrelation peak (seen: 3.9 cents at 440 Hz), so it is timed by its
// rising zero crossings instead: it has exactly one a period.
const pitch = await pg.evaluate(() => {
  const A = window.ant, sr = 48000, out = [];
  for (const v of ['pluck', 'marimba', 'blip']) for (const f of [220, 440, 880]) {
    const runs = v === 'pluck' ? 8 : 1; let cents = 0;
    for (let r = 0; r < runs; r++) {
      const d = A.render(v, f, 1.4).slice(Math.floor(sr * 0.02));
      if (v === 'blip') { const z = []; for (let i = 1; i < sr * 0.15; i++) if (d[i - 1] < 0 && d[i] >= 0) z.push(i - 1 + d[i - 1] / (d[i - 1] - d[i]));
        cents = 1200 * Math.log2((z.length - 1) * sr / (z[z.length - 1] - z[0]) / f); break; }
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

// Every note ends in exact silence (no click when a buffer stops), at every speed's length.
const ends = await pg.evaluate(() => { const A = window.ant, o = [];
  for (const v of ['pluck', 'marimba', 'blip']) for (const s of [1, 4, 16, 64]) { const d = A.render(v, 440, A.LEN[s]); o.push(d[d.length - 1]); }
  return o; });
check('every note ends at 0', ends.every(v => v === 0), ends.filter(v => v !== 0).length + ' not 0', 'all 0');

// Null case: before play, one ant on an empty floor, nothing has moved.
const s0 = await pg.evaluate(() => ({ lit: window.ant.world.lit.size, ants: window.ant.world.ants.length, steps: window.ant.world.ants[0].steps }));
check('empty at the start', s0.lit === 0 && s0.ants === 1 && s0.steps === 0, JSON.stringify(s0), '0 lit, 1 ant, 0 steps');
await pg.waitForTimeout(500);
const s1 = await pg.evaluate(() => window.ant.world.ants[0].steps);
check('paused ant stays put', s1 === 0, s1, 0);

// Poking a tile: a press on cell (10, -5) lights it, a second press puts it out.
const box = await pg.locator('#cv').boundingBox();
const at = (x, y) => [box.x + box.width / 2 + (x + 0.5) * box.width / 100, box.y + box.height / 2 + (y + 0.5) * box.width / 100];
await pg.mouse.click(...at(10, -5));
const lit1 = await pg.evaluate(() => window.ant.world.lit.has((10 + 32768) * 65536 + (-5 + 32768)));
await pg.mouse.click(...at(10, -5));
const lit2 = await pg.evaluate(() => window.ant.world.lit.size);
check('press lights a tile', lit1 === true, lit1, true);
check('second press puts it out', lit2 === 0, lit2 + ' lit', '0 lit');

// Speed: 16 on the dial is 8 x 16 = 128 steps a second, 64 is 512.
await pg.click('#speed button[data-v="16"]');
await pg.click('#play'); await pg.waitForTimeout(300);
const rateOf = async ms => { const a = await pg.evaluate(() => [window.ant.world.ants[0].steps, performance.now()]);
  await pg.waitForTimeout(ms); const z = await pg.evaluate(() => [window.ant.world.ants[0].steps, performance.now()]);
  return (z[0] - a[0]) / ((z[1] - a[1]) / 1000); };
const r16 = await rateOf(2000);
check('speed 16', Math.abs(r16 - 128) / 128 < 0.08, r16.toFixed(1) + ' steps/s', '128 within 8%');
await pg.click('#speed button[data-v="64"]'); await pg.waitForTimeout(200);
const r64 = await rateOf(2000);
check('speed 64', Math.abs(r64 - 512) / 512 < 0.08, r64.toFixed(1) + ' steps/s', '512 within 8%');

// Ants: up to four, then the button stops (a fifth press, forced, adds nothing).
for (let i = 0; i < 3; i++) await pg.click('#add');
await pg.evaluate(() => document.getElementById('add').click());
const ants = await pg.evaluate(() => [window.ant.world.ants.length, document.getElementById('add').disabled]);
check('four ants at most', ants[0] === 4 && ants[1] === true, ants.join(', '), '4, true');
await pg.keyboard.press('r');
const after = await pg.evaluate(() => [window.ant.world.ants.length, window.ant.world.lit.size < 20]);
check('r starts again', after[0] === 1 && after[1], after.join(', '), '1, true');

// The default page is never white: the iris from the white gallery needs a coloured page.
const bg = await pg.evaluate(() => getComputedStyle(document.body).backgroundColor);
check('default page is dark', /oklch\(0\.244/.test(bg) || /rgb\((\d+), (\d+), (\d+)\)/.test(bg) && Math.max(...bg.match(/\d+/g).map(Number)) < 90, bg, 'oklch(0.244 ...)');

check('no page errors', errs.length === 0, errs.length ? errs.join('; ') : 'none', 'none');
await b.close();
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
