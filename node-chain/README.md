# Node chain

![Node chain](screenshot.png)

An effect chain drawn as a patch: a little built-in loop goes in on the left, through a row of
effect cards, and out on the right. Drag a card to move it in the chain, tap its dot to switch it
off, + adds one. A **split** card divides the sound into highs and lows, each with its own row of
cards and its own +, and they meet again before the rest of the chain. Click a card and it opens big, as a live picture of what it does to the sound,
with the dots you drag being the settings and one line saying it back in words.

A study in effect pictures and a node-based effect chain, in a mono, slightly gritty look.

**work in progress** - the ten effects, reordering, bypass, the split and the pictures are solid;
one split per chain, no splits inside a lane.

Open `index.html` in a browser and press play, or drop any sound file on the page.

## How it works

- Every effect is the same shape in Web Audio: input to a dry gain, and input through its own
  nodes to a wet gain, both summed at the output. On is dry 0, wet 1; off is dry 1, wet 0, so an
  off card passes the sound through bit for bit. The switch is a 30 ms ramp, so no click.
- Moving a card rewires the graph behind a 15 ms dip in the output, so a reorder never clicks.
- Each card has two analysers, one before and one after, so every picture can show the sound
  going in (faint or dashed) beside the sound coming out (bright).
- The small display on each card is a quiet, scrolling envelope (thin, dim lines on purpose: the
  cards are background, the big picture is where the eye goes), not the raw wave: every 40 ms it
  keeps the loudest peak and the average RMS (quick to rise, slow to fall), and the last 3.4 s scroll
  past, mirrored around the centre. Bright outline: the peak. Dim inner line: the peak scaled by RMS /
  peak, so it sits near the edge when the sound is dense. Fine hatching inside for body. It is
  auto-ranged (quietest column at 30 %, loudest at 90 %), so a hot chain still breathes; the meter in
  the dock shows the real level.
- The pictures are drawn from the settings, not guessed: the filter's curve comes from the
  biquad's own `getFrequencyResponse`, the drive shows its real tanh curve with the music as a
  dot on it, the reverb's bold line is the -60 dB contour of its own decay, the echo draws each
  repeat at its real time and level.
- The effects:
  - **drive**: tanh soft clip, 0 to 30 dB of push, 4x oversampled, then a tone low-pass.
  - **filter**: a resonant low-pass. Web Audio's low-pass Q is in dB, the height of the peak.
  - **echo**: a delay with a darkening low-pass in its feedback. A delay inside a Web Audio
    feedback loop runs 128 samples (one render quantum) late per lap, measured in Chromium, so
    the first repeat has its own delay and the loop's delay is 128 samples shorter.
  - **ring**: out = in x (1 - depth + depth x carrier), so depth 0 is the input untouched and
    depth 1 a pure ring modulator.
  - **crush**: a staircase wave shaper, 2 to 12 bits.
  - **split**: a Linkwitz-Riley crossover, 80 Hz to 8 kHz. Each band is two Butterworth filters in
    a row (low-passes for the lows, high-passes for the highs). Each band is -6 dB at the cross and
    the two add back up to flat, so a split with empty lanes changes nothing you can hear (it only
    shifts phase). Each lane has a level, and its cards run in order before the bands are summed.
    The picture draws both bands from the maths: |low| = 1 / (1 + (f/fc)^4), |high| = (f/fc)^4 /
    (1 + (f/fc)^4).
  - **half**: half speed, an octave down, live. Two read heads take turns, half a piece apart.
    Each head's delay grows from 0 to P/2 over a piece of P seconds, so it reads the input at half
    speed, then jumps back; a sin^2 fade on each hides the jump, and the two fades always add up to
    one. So each slice of P/2 is played over P, and the next P/2 is skipped (the other head plays
    the overlap). Looping buffers drive the delay times and fades directly, sample exact.
  - **pump**: ducks on every beat of the loop, like a sidechain from the kick. Gain over each beat
    is 1 - depth x (1 - phase)^k, one beat in a looping buffer locked to the loop's beat clock;
    the release sets k (quick or slow swell back).
  - **tape**: wow, flutter and wear. Wow (slow drift, up to 1 %) and flutter (fast shiver, up to
    0.25 %) are a read head whose delay wobbles: a delay that changes by d'(t) per second plays at
    speed 1 - d'(t), so a wobble A sin(2 pi f t) gives a peak speed change of 2 pi f A. Each is two
    sines at unrelated rates (0.55 and 0.23 Hz, 8.3 and 13.1 Hz). Wear adds a soft saturation that
    keeps quiet sounds at their level, a Butterworth roll-off from 18 kHz down to 2.5 kHz, hiss and
    dropouts, both from seeded buffers. The picture's pitch line runs right across: the last 3 s,
    drawn from the same sines (cents near the middle, plain speed past the dashed band, so a stopped
    tape sits at the bottom), with a gap wherever a dropout bit. Two plain reels sit on it and turn by
    the tape actually moved; the timecode is that position. Grab a reel to put a hand on the tape:
    held still it spins down in about half a second, turned it follows your hand (backwards too), let
    go it spins back up. That is a second, long delay whose read point falls behind by lag(t), so
    the speed is 1 - lag'(t); the level follows the speed (a tape head's output does), and once the
    tape is running again the head jumps back to now under a 50 ms dip. The hand gets its own delay
    because Chromium's delay gets less exact as its buffer grows (wow through a 10 s buffer came out
    2 Hz off at 1 kHz, measured).
  - **reverb**: a convolver with a made-up impulse: two noise bands with their own exponential
    decays (lows last T, highs less), from a seeded random, so the tail is the same every load.
- The loop is made in the page, no samples: 92 BPM, a kick, noise snare and hats, a two-chord
  pad and a bass, queued ahead on the audio clock.

## Switches

- Default chain: split (echo on the highs, half on the lows), pump, reverb.
- Themes: Graphite (default, mono), Slate, Pine, Bone (light), built by Tonalist's core.
- Source: loop or file.

## Check

```
node node-chain/check.mjs
```

It renders the page's own effects in an OfflineAudioContext, with answers stated beforehand:
all ten off is bit-exact passthrough; a 4 kHz sine through a 1 kHz Butterworth low-pass comes
out at -24.48 dB (bilinear, prewarped at 1 kHz); echo repeats land at 1.250 s and 1.500 s;
300 Hz times a 1 kHz carrier gives 700 and 1300 Hz at half size and no 300 Hz; 4-bit crush
gives 17 levels; drive then filter differs from filter then drive; the reverb tail repeats
bit for bit and its low band falls 30 dB in half its decay time; a split at 1 kHz with empty
lanes is flat at 200 Hz, 1 kHz and 5 kHz (0.00 dB), its low band alone is -6.02 dB at the cross
and below -60 dB a decade up; a ring mod in the low lane takes out 100 Hz while 8 kHz passes
untouched; half turns 440 Hz into 220 Hz; pump on DC follows 1 - depth x (1 - phase)^k to four
decimals; through tape a 1 kHz sine comes out at 1000 x (1 - d'(t)) Hz to within 0.1 Hz at every
period, full wear keeps a quiet 100 Hz at 0.00 dB and takes 8 kHz to -21.7 dB, and worn tape (hiss,
dropouts) repeats bit for bit; a hand lag rising 0.5 s over 1 s plays 1 kHz at 500 Hz and falling 0.5 s
in 0.25 s plays it at 3000 Hz. Then it drives the page: play, add two, add to a lane with its +, bypass one, drag a
dot in every card's picture, drag a card from one lane to the other, drag the split block along
the row, hold a tape reel (it stops, falls behind and goes quiet) and let it go (back to speed
and to now), no page errors.

## UI strings

- Header: `Node chain`, `what is this?`, theme names `Graphite`, `Slate`, `Pine`, `Bone`
- Notes: `what`, `why`, `try` and their three short paragraphs
- Patch: `chain`, `IN`, `OUT`, `Add an effect`, `add after the last card`, `Remove`, `On or off`
- Split lanes: `high`, `low`, `Add to the high lane`, `Add to the low lane`, `add to the high lane`,
  `add to the low lane`
- Effect names and menu lines: `Drive` soft clip, warm to hard; `Filter` low-pass with a
  ringing edge; `Echo` repeats that darken; `Ring` times a tone, metallic; `Crush` fewer bits,
  gritty steps; `Reverb` a room that lets go slowly; `Split` highs and lows, a chain each; `Half`
  half speed, an octave down; `Pump` ducks on every beat; `Tape` wow, flutter and wear
- Panel: `in the chain`, `off`, `press play`, each effect's legend, drag hint, rail label and
  hint, and its readback sentence (in `index.html`, `TYPES`). New ones: split `faint: in   lines:
  the two bands`, `drag the cross and the levels`, `cross`, `where low ends and high begins`,
  `low:` / `high:` and `dry` in the picture; half `top: in   bottom: out, twice as long`, `drag the
  piece size`, `mix`, `how much of the slowed sound you hear`, `in`, `out`, `now`; pump `one bar of
  volume`, `drag the dip and the swell`, `depth`, `how far the volume drops on the beat`,
  `back in`; tape `line: pitch, last 3 s · gaps: dropouts`, `drag wow and flutter · hold or spin a
  reel`, `wear`, `how old and tired the tape is`, `wow`, `flutter`, `ct`, `now`, the timecode
  `00:00:00:00`
- Dock: `Play`, `Pause`, `loop`, `file`, `Load a sound file`
