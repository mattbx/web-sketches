# Ant highway

![Ant highway](screenshot.png)

One ant on a floor of tiles with no edges. On a dark tile it turns right, on a lit tile it turns
left; either way it flips the tile and steps on. Every flip is a note. For a few minutes it
wanders and plinks and leaves a mess. Then, at step 9,975, it starts building a straight
diagonal road out of the mess, and the plinking locks into a tune that loops for ever.

**work in progress** - the ant, the notes, the three voices, poking tiles and extra ants are
solid. The "many rules" idea (ants with more colours) is not built.

Open `index.html` in a browser and press play. The dial starts at 16, so the road comes after
about 80 seconds; slow down to 4 or 1 once it does to hear its tune.

## How it works

- The rule is Langton's ant (Chris Langton, 1986). From an empty floor it is chaotic for 9,975
  steps, then repeats one 104-step pattern for ever, moving 2 cells left and 2 down each time:
  the "highway". Nobody has proved that every start ends in a highway, but every one tried has.
- The floor is endless: lit tiles are kept in a map keyed by cell, so only touched tiles are
  stored. The window shows 100 x 60 cells and follows the first ant once it nears an edge, so
  the road can run off for ever. The window's edges fade out rather than cut tiles off.
- A tile's note comes from x + y, folded every 20 cells into a zigzag 0, 1 ... 10 ... 1, onto A
  minor pentatonic from A3 (0 = A3, 5 = A4, 10 = A5). The road moves 2 left and 2 down each lap,
  so x + y is the same every lap and the road plays one fixed 104-note tune instead of drifting.
  A road heading the other way (after you poke it, or from a second ant) shifts x + y by 4 a lap,
  so its tune moves a step each lap and comes back every 5 laps. The fold, unlike a wrap, keeps
  neighbouring tiles on neighbouring notes.
- A tile turning lit plays its note; a tile going dark plays the same note an octave down,
  quieter and softer.
- Speed: 1 on the dial is 8 steps a second, 64 is 512. Each speed has its own note length (1.4,
  0.6, 0.2, 0.07 s) and level, so 512 notes a second stay a texture, not a pile-up.
- Every step is queued on the audio clock 80 ms ahead, so the timing never wobbles. The picture
  flashes each flipped tile when its note is heard, not when it is queued. If the tab was hidden,
  missed steps still happen, silently; more than 2 s behind, time skips ahead.
- Every note is rendered once per voice and speed into a buffer, then played as a buffer source.

## Switches

| Switch | Options | Default |
| --- | --- | --- |
| Speed | 1, 4, 16, 64 (x 8 steps a second) | 16 |
| Voice | pluck (Karplus-Strong string, allpass-tuned), marimba (the note and its 4th harmonic, a tuned bar), blip (a sine and a little octave, very short) | pluck |
| Theme | Moss, Ember, Orchid, Night blue | Moss |

The themes sit on Drift violet's flat dark base (page L 0.244, tint 0.01), like Wet rims: Ember
and Night blue are Tonalist's presets as they are; Moss and Orchid keep their preset's accent and
move the base to the accent's hue. Lit tiles are the accent. Theme, voice and speed are kept in
the browser's local storage.

Press or drag on the floor to light or clear tiles (a drag paints every tile it crosses the same
way); with sound on, each one plays its note. The plus button adds an ant near the middle of the
window, facing any way, up to four, each further left or right in the stereo picture. The round
arrow starts again from an empty floor. Keys: Space plays and pauses, r starts again.

`window.ant` exposes the rule, the notes, the renders and a fresh-floor run, for checks.

## UI strings

Visible: `Ant highway`, `what is this?`, the notes (`what`, `why`, `try` and a short paragraph
under each, in the page), `1`, `4`, `16`, `64`, `pluck`, `marimba`, `blip`, the step count (for
example `9,975`).
Screen-reader labels: All experiments (the back arrow), Theme, Moss, Ember, Orchid, Night blue,
Play, Pause, Start again, Add an ant, Speed, Voice, Controls, Tiles and ants.

## Check

```
node ant-highway/check.mjs
```

It needs Playwright with Chromium. With the answers stated beforehand, it checks: from an empty
floor the road starts at step 9,975 and moves 2 cells on each axis every 104 steps (an independent
Python run of the rule agrees); on the road the notes repeat exactly every 104 steps (100% of steps
10,000 to 11,000) and before it they don't (under 50%; it measures about 9%); the tile notes
(A3 220, C4 261.63, A4 440, A5 880, G4 392 at chosen cells); pluck, marimba and blip within 3
cents at 220, 440 and 880 Hz; every note at every speed ends at exactly 0; the start is one ant on
an empty floor and a paused ant doesn't move; a press lights a tile and a second press clears it;
16 on the dial runs 128 steps a second and 64 runs 512 (within 8%); four ants at most; r starts
again; the default page is dark; and no page errors.

The tune check can fail: the first draft took notes from x - y, which drifts on this road, and the
check caught it (9.5% repeats).

Not built: "many rules" (more tile colours, a rule string such as LLRR) and ant traffic at scale.
