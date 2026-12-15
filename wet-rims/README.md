# Wet rims

![Wet rims](screenshot.png)

Six identical glasses, drawn flat like a science diagram, tuned only by their water. Rub a rim
round and round and that glass sings, louder the faster you go. Drag the dot beside a glass to
fill it or tip some out: more water, lower note. Tap a glass to ring it, or press play and the
glasses ping in a loop while you move the water around. Light grid lines run across all six,
one per note of the scale, at the water height that sings it.

**work in progress** - rubbing, filling, tapping, the auto player, the three voices and snap are solid. The "pour"
and "real friction" ideas are not built.

Open `index.html` in a browser, press on a glass and move in circles. On a phone you can rub
two glasses at once.

## How it works

- A wine glass rings the way a thin ring bends: into an oval, then three lobes, four, five. For a
  ring those modes sit at n (n^2 - 1) / sqrt(n^2 + 1) for n = 2 to 5, so the partials are
  1, 2.83, 5.42 and 8.77 times the lowest. They aren't whole-number multiples, which is why it
  sounds like glass and not like a string.
- Water lowers every mode together. The rule measured on real glasses (A. P. French, 1983) is
  f = f0 / sqrt(1 + a (h / H)^4), with h / H how full the bowl is. a depends on the glass (it
  grows as the wall gets thinner); these are thin, a = 7: half full is 17% lower, 97% full is 17
  semitones lower. The first water barely moves it, the last moves it most.
- All six glasses are the same and sing E5 empty, so a note sits at the same water height in
  every glass. The grid lines are those heights for every D major pentatonic note in reach
  (B3 to E5), and you can see French's rule in them: they crowd together near the top.
- The glasses start on D4, E4, F#4, A4, B4 and D5, left to right.
- Rubbing: the page measures how far the pointer travels on a glass each frame. Speed becomes a
  level with a soft top (1 - e^(-speed / k)): once round the rim a second gives about 0.7. The
  level rises in about 60 ms and dies away over about 200 ms, like a real glass.
- The rim voice is white noise through one very narrow band-pass filter per mode (1.6 Hz wide for
  the lowest). A filter that narrow only lets through what is near its own frequency, so the
  noise comes out as a steady tone with a slow, living waver. Each band is a fixed number of
  hertz wide and has a matching make-up gain, so every pitch is equally loud. The noise is two
  loops of 7.1 s and 11.3 s added, so its waver never audibly repeats.
- A tap plays the same modes as decaying sines, the higher ones dying faster, with a tiny click.
  Struck sounds are kept by pitch, so they are only rendered once.
- The auto player is a 16-step loop (one rest), a step every 0.32 s, queued on the audio clock
  0.12 s ahead so the timing never wobbles. Each ping plays its glass at whatever pitch its water
  gives at that moment, so moving the water while it plays changes the tune.
- Moving the water glides the filters (or oscillators) to the new pitch over about 30 ms.

## Switches

| Switch | Options | Default |
| --- | --- | --- |
| Voice | rim (noise through narrow band-pass filters), pure (one sine per mode), squeak (a sawtooth that jitters and stutters when you rub slowly, and locks in when you rub fast) | rim |
| Tuning | snap (the water snaps so every glass is on a D major pentatonic note), free (any level; glasses beat against each other) | snap |
| Theme | Tide, Forest, Orchid, Night blue | Tide |

The themes are Tonalist presets built by its core (`Theme.build`): page, text, surface and line
roles, with the accent as the water and the glow. All four are dark. Settings and water levels
are kept in the browser's local storage; the round arrow pours every glass back to its start.

Keys: Space plays and pauses, 1 to 6 tap a glass.

`window.rims` exposes the maths, the glass layout, the auto player and offline renders of one glass, for checks.

## UI strings

Visible: `Wet rims`, `what is this?`, the notes (`what`, `why`, `try` and a short paragraph under
each, in the page), `rim`, `pure`, `squeak`, `snap`, `free`, the grid's note names (`B3` to `E5`),
a note name beside a glass's water dot while it moves (for example `F#4`, with cents in free tuning).
Screen-reader labels: All experiments (the back arrow), Theme, Tide, Forest, Orchid, Night blue,
Play, Pause, Voice, Tuning, Pour back, Six wine glasses, Controls.

## Check

```
node wet-rims/check.mjs
```

It needs Playwright with Chromium. It checks, with the answers stated beforehand: the mode ratios
1, 2.8284, 5.4233, 8.7705; French's rule (half full 0.83406 of empty, 97% full -17.09 semitones);
an unrubbed glass renders exactly 0; every glass at its start is within 3 cents of its note in the
rim, pure and struck sounds (the rim measured from its filters' ring, since noise in a 1.6 Hz band
wanders by a few cents); a fully rubbed rim's rms is 0.0895 per channel within 20%; snap only ever
lands on D, E, F#, A or B in tune; all six glasses are E5 empty and the grid is B3 D4 E4 F#4 A4 B4
D5 E5; the auto player queues 11 pings in its first 3.2 s and none after pause; circling the first glass in the page makes it sing and no
other; it fades when you stop; and no page errors.

Not built: "pour" (drag one glass onto another) and "real friction" (a stick-slip model in an
AudioWorklet).
