# Ant highway

![Ant highway](screenshot.png)

One ant on a floor of tiles with no edges. On a dark tile it turns right, on a lit tile it turns
left; either way it flips the tile and steps on. Every flip is a note. For a few minutes it
wanders and plinks and leaves a mess. Then, at step 9,975, it starts building a straight
diagonal road out of the mess, and the plinking locks into a tune that loops for ever.

**work in progress** - the ant, the notes, both voices, the speed slider, poking tiles and extra
ants are solid. The automatic slow-down is a first try at its curve. The "many rules" idea (ants
with more colours) is not built.

Open `index.html` in a browser and press play. It races through the mess flat out, then slows
down on its own and arrives at the road, at speed 1, about 37 seconds later, so you hear the
road's tune at its slowest. Touch the slider at any time to take over.

## How it works

- The rule is Langton's ant (Chris Langton, 1986). From an empty floor it is chaotic for 9,975
  steps, then repeats one 104-step pattern for ever, moving 2 cells left and 2 down each time:
  the "highway". Nobody has proved that every start ends in a highway, but every one tried has.
- The floor is endless: lit tiles are kept in a map keyed by cell, so only touched tiles are
  stored. The floor fills the whole page, behind the header and the controls; a cell is the
  page's shorter side / 72, kept between 5 and 10 px, so the mess always fits. The view follows the
  first ant once it nears an edge, so the road can run on for ever while the old mess slides off
  the other side of the page.
- A tile's note comes from x + y, folded every 20 cells into a zigzag 0, 1 ... 10 ... 1, onto A
  minor pentatonic from A3 (0 = A3, 5 = A4, 10 = A5). The road moves 2 left and 2 down each lap,
  so x + y is the same every lap and the road plays one fixed 104-note tune instead of drifting.
  A road heading the other way (after you poke it, or from a second ant) shifts x + y by 4 a lap,
  so its tune moves a step each lap and comes back every 5 laps. The fold, unlike a wrap, keeps
  neighbouring tiles on neighbouring notes.
- A tile turning lit plays its note; a tile going dark plays the same note an octave down,
  quieter and softer.
- Speed: 1 is 8 steps a second, 64 is 512. The slider is logarithmic (its middle is 8), so every
  doubling is the same distance along it. Faster means shorter, quieter notes, so 512 notes a
  second stay a texture, not a pile-up: length 1.4 s x speed^-0.72 (1.4 s at 1, 0.07 s at 64) and
  level speed^-0.36. Notes are rendered for each doubling (1, 2, 4 ... 64) and the nearest is used.
- The automatic slow-down: flat out (64) until step 8,000, then down to 1 by step 9,975, where the
  road starts. Along the slider it falls as 1 - x^4, with x going 0 to 1 over those 1,975 steps:
  barely at first, then faster and faster. It is driven by the step count, not the clock, so it
  lands on the road at speed 1 whatever the page does. From play: about 15.6 s flat out, 36.7 s to
  the road. The first try (from step 5,500, as 1 - x^2) took 91 s and was too slow. `AUTO_FROM` and
  `CURVE` in the page are the two knobs. The slider's thumb wears the accent while it
  drives; touching the slider turns it off until you start again (round arrow or r).
- Every step is queued on the audio clock 80 ms ahead, so the timing never wobbles. The picture
  flashes each flipped tile when its note is heard, not when it is queued. If the tab was hidden,
  missed steps still happen, silently; more than 2 s behind, time skips ahead.
- Every note is rendered once per voice and speed into a buffer, then played as a buffer source.

## Switches

| Switch | Options | Default |
| --- | --- | --- |
| Speed | slider, 1 to 64 (x 8 steps a second) | the automatic slow-down, until you touch it |
| Voice | marimba (the note and its 4th harmonic, a tuned bar), pluck (Karplus-Strong string, allpass-tuned) | marimba |
| Theme | Moss, Linen, Sage, Night blue | Moss |

Moss and Night blue are dark, on Drift violet's flat dark base (page L 0.244, tint 0.01), like Wet
rims: Night blue is Tonalist's preset as it is; Moss keeps its preset's accent and moves the base
to the accent's hue, so it is green on green. Linen and Sage are the two light presets from
Pendulum wave, as built there. The default stays dark, so the iris from the white gallery reads. Lit tiles are the accent. Theme and voice are kept in the
browser's local storage.

Press or drag on the floor to light or clear tiles (a drag paints every tile it crosses the same
way); with sound on, each one plays its note. The plus button adds an ant near the middle of the
page, facing any way, up to four, each further left or right in the stereo picture. The round
arrow starts again from an empty floor. Keys: Space plays and pauses, r starts again.

`window.ant` exposes the rule, the notes, the renders and a fresh-floor run, for checks.

## UI strings

Visible: `Ant highway`, `what is this?`, the notes (`what`, `why`, `try` and a short paragraph
under each, in the page), the speed beside the slider (`64`, `22`, `1.8`...), `marimba`, `pluck`,
the step count (for example `9,975`).
Screen-reader labels: All experiments (the back arrow), Theme, Moss, Linen, Sage, Night blue,
Play, Pause, Start again, Add an ant, Speed, Voice, Controls, Tiles and ants.

## Check

```
node ant-highway/check.mjs
```

It needs Playwright with Chromium. With the answers stated beforehand, it checks: from an empty
floor the road starts at step 9,975 and moves 2 cells on each axis every 104 steps (an independent
Python run of the rule agrees); on the road the notes repeat exactly every 104 steps (100% of steps
10,000 to 11,000) and before it they don't (under 50%; it measures about 9%); the tile notes
(A3 220, C4 261.63, A4 440, A5 880, G4 392 at chosen cells); marimba and pluck within 3 cents at
220, 440 and 880 Hz; every note at every rendered length ends at exactly 0; the floor fills a 1200 x 900 page with 10 px cells; the slider gives 1, 8
and 64 at its start, middle and end; the slow-down gives 64, 64, 49.35, 1, 1 at steps 0, 8,000,
8,987.5, 9,975 and 20,000, never speeds up, and reaches the road 36.7 s after play (15.6 s flat
out); play starts on it at 64; touching the slider turns it off (2/3 along gives 16); the start is one ant on
an empty floor and a paused ant doesn't move; a press lights a tile and a second press clears it;
16 runs 128 steps a second and 64 runs 512 (within 8%); four ants at most; r starts again with
the slow-down back on; marimba is the default voice; the default page is dark; and no page errors.

The tune check can fail: the first draft took notes from x - y, which drifts on this road, and the
check caught it (9.5% repeats).

Not built: "many rules" (more tile colours, a rule string such as LLRR) and ant traffic at scale.
