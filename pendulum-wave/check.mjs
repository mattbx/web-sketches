// Pendulum wave check: answers stated beforehand, printed beside the measurements.
// node pendulum-wave/check.mjs   (needs Playwright with Chromium)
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
const pg = await b.newPage();
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(page);

const pos = await pg.evaluate(() => { const P = window.pendulum, at = s => [...Array(15)].map((_, k) => +P.pos(k, s).toFixed(4));
  return { 60: at(60), 30: at(30), 20: at(20) }; });
check('all back at 60 s', pos[60].every(x => x === 1), pos[60].join(' '), 'all 1');
check('two groups at 30 s', pos[30].every((x, k) => x === (k % 2 ? 1 : -1)), pos[30].join(' '), '-1 1 -1 ...');
check('three groups at 20 s', pos[20].every((x, k) => x === (k % 3 ? -0.5 : 1)), pos[20].join(' '), '1 -0.5 -0.5 ...');

await pg.click('#play'); await pg.waitForTimeout(500);
const pitch = await pg.evaluate(() => {
  const P = window.pendulum, sr = P.ctx.sampleRate, out = [];
  for (const v of ['pluck', 'glass']) for (const f of [130.81, 440, 880]) {
    // The pluck starts from a random noise burst, so one render's estimate wanders by a few cents
    // (seen up to 3.2 at 880 Hz). Average the estimate over 8 renders; glass is the same every time.
    const runs = v === 'pluck' ? 8 : 1; let cents = 0;
    for (let r = 0; r < runs; r++) {
      const d = P.render(v, f).getChannelData(0).slice(Math.floor(sr * 0.2));
      const ac = L => { let s = 0; for (let i = 0; i < 4096; i++) s += d[i] * d[i + L]; return s; };
      const l0 = sr / f; let best = -Infinity, bl = 0;
      for (let L = Math.floor(l0 * 0.9); L <= Math.ceil(l0 * 1.1); L++) { const s = ac(L); if (s > best) { best = s; bl = L; } }
      const a = ac(bl - 1), c = ac(bl + 1), fm = sr / (bl + 0.5 * (a - c) / (a - 2 * best + c));
      cents += 1200 * Math.log2(fm / f) / runs;
    }
    out.push([v, f, cents]);
  }
  return out;
});
for (const [v, f, c] of pitch) check(`${v} ${f} Hz in tune`, Math.abs(c) < 2, c.toFixed(2) + ' cents', 'within 2 cents');

const sp = await pg.evaluate(async () => { const P = window.pendulum; P.setSpeed(0.25); const a = P.t;
  await new Promise(r => setTimeout(r, 1000)); return P.t - a; });
check('speed 1/4', Math.abs(sp - 0.25) < 0.02, sp.toFixed(3) + ' s per second', '0.25');
await pg.click('#mode button[data-v=loop]'); await pg.waitForTimeout(300);
const conga = await pg.evaluate(() => {
  const b = window.pendulum.sample, sr = b.sampleRate, d = b.getChannelData(0).slice(Math.floor(sr * 0.03), Math.floor(sr * 0.2));
  let best = 0, bf = 0;
  for (let f = 150; f <= 350; f += 0.5) { let re = 0, im = 0; for (let i = 0; i < d.length; i++) { const w = 2 * Math.PI * f * i / sr; re += d[i] * Math.cos(w); im += d[i] * Math.sin(w); }
    const m = re * re + im * im; if (m > best) { best = m; bf = f; } }
  return { dur: b.duration, f: bf };
});
check('built-in conga is a one-shot', conga.dur < 1, conga.dur.toFixed(3) + ' s', 'under 1 s (so it is pitched, not sliced)');
check('built-in conga body pitch', Math.abs(conga.f - 244) < 5, conga.f + ' Hz', '244 Hz within 5');

check('no page errors', errs.length === 0, errs.length ? errs.join('; ') : 'none', 'none');
await b.close();
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
