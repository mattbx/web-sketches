# Pendulum wave

![Pendulum wave](screenshot.png)

Fifteen pendulums of slightly different lengths, let go together. Each one plays its note as it
swings through the middle. They start as one chord, ripple, split into interlocking groups and
come back together as one chord every 60 seconds. A sample mode swaps the notes for a
conga hit, pitched per pendulum, or for your own sound.

**work in progress** - the notes, loop mode, switches and themes are solid; the tilt variant is not built.

Open `index.html` in a browser, press play (or tap the pendulums), and drop any sound file on
the page to swing your own sample.

## How it works

- Pendulum k (0 to 14) swings 51 + k times in 60 s, so its period is 60 / (51 + k) s. The first
  is about 34 cm long, from T = 2 pi sqrt(L / g).
- Because every count is a whole number in the same 60 s, all fifteen are back where they
  started at exactly 60 s, in two opposite groups at 30 s and in three at 20 s.
- No physics simulation: a bob passes the middle every half period, at T (1/4 + m/2), so every
  hit is known in advance. A timer wakes every 25 ms and queues the next 150 ms of hits on the
  audio clock, so timing never wobbles. The picture is drawn from the same formula, minus the
  output latency, so what you see is what you hear.
- Speed scales the pendulums' clock. A change re-anchors it at the present moment, so the bobs
  keep their places and only their pace changes.
- Each hit pans toward the way its bob is swinging, wider for the shorter pendulums.

## Switches

| Switch | Options | Default |
| --- | --- | --- |
| Speed | 1/4, 1/2, 1, 2 (a 60 s cycle takes 240, 120, 60 or 30 s) | 1 |
| Source | notes, loop | notes |
| Voice | pluck (Karplus-Strong, allpass-tuned), bell (struck bar, inharmonic partials), glass (sine with a quiet high partial) | glass |
| Scale | major pentatonic, minor pentatonic, partials (harmonics of C2) | major |
| Octaves | 1 to 4, like an arpeggiator's range: the pendulums spread evenly from bottom to top. 3 gives one note each. | 3 |
| Theme | Linen, Sage, Moss, Drift violet | Drift violet |

The sample source is a built-in conga hit made in the page, or any file you drop or load. A
sample under a second is a one-shot: every pendulum plays all of it, pitched to its note, with
the middle pendulum at the sample's own pitch. A longer one is a loop, cut into fifteen slices,
one per pendulum.
The extra themes are Tonalist presets built by its core (`Theme.build`); Moss's rails are
quietened by hand. Settings are kept in the browser's local storage.

Keys: Space plays and pauses, R lets all fifteen go again.

`window.pendulum` exposes the formulas, `setSpeed` and `seek(seconds)` for checks.

## UI strings

Visible: `Pendulum wave`, `what is this?`, the notes (`what`, `why`, `try` and a short
paragraph under each, in the page), `pluck`, `bell`, `glass`, `major`, `minor`, `partials`, `1` to `4`,
`1/4` and `1/2` (as fraction glyphs), the cycle seconds.
Screen-reader labels: All experiments (the back arrow), Play, Pause, Release again, Source, Notes, Loop, Voice, Scale, Octaves,
Speed, Load a sound file, Built-in sample, Theme, Linen, Sage, Moss, Drift violet,
Fifteen pendulums.

## Check

```
node pendulum-wave/check.mjs
```

It needs Playwright with Chromium. It checks, with the answers stated beforehand:
all 15 bobs at +1 at 60 s; alternating -1, +1 at 30 s; 1, -0.5, -0.5 repeating at 20 s;
pluck and glass within 2 cents of 130.81, 440 and 880 Hz; speed 1/4 runs 0.25 s of
pendulum time per second; and no page errors.

Not built yet: the "tilt the room" variant (phone tilt sets gravity). Motion sensors are
blocked when the page runs as a Claude artifact.
