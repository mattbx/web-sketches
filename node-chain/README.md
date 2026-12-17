# Node chain

![Node chain](screenshot.png)

An effect chain drawn as a patch: a little built-in loop goes in on the left, through a row of
effect cards, and out on the right. Drag a card to move it in the chain, tap its dot to switch it
off, + adds one. Click a card and it opens big, as a live picture of what it does to the sound,
with the dots you drag being the settings and one line saying it back in words.

A study in effect pictures and a node-based effect chain, in a mono, slightly gritty look.

**work in progress** - the six effects, reordering, bypass and pictures are solid; no saved
chains, no parallel branches.

Open `index.html` in a browser and press play, or drop any sound file on the page.

## How it works

- Every effect is the same shape in Web Audio: input to a dry gain, and input through its own
  nodes to a wet gain, both summed at the output. On is dry 0, wet 1; off is dry 1, wet 0, so an
  off card passes the sound through bit for bit. The switch is a 30 ms ramp, so no click.
- Moving a card rewires the graph behind a 15 ms dip in the output, so a reorder never clicks.
- Each card has two analysers, one before and one after, so every picture can show the sound
  going in (faint or dashed) beside the sound coming out (bright).
- The small display on each card is a calm, scrolling envelope, not the raw wave: every 40 ms it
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
  - **reverb**: a convolver with a made-up impulse: two noise bands with their own exponential
    decays (lows last T, highs less), from a seeded random, so the tail is the same every load.
- The loop is made in the page, no samples: 92 BPM, a kick, noise snare and hats, a two-chord
  pad and a bass, queued ahead on the audio clock.

## Switches

- Themes: Graphite (default, mono), Slate, Pine, Bone (light), built by Tonalist's core.
- Source: loop or file.

## Check

```
node node-chain/check.mjs
```

It renders the page's own effects in an OfflineAudioContext, with answers stated beforehand:
all six off is bit-exact passthrough; a 4 kHz sine through a 1 kHz Butterworth low-pass comes
out at -24.48 dB (bilinear, prewarped at 1 kHz); echo repeats land at 1.250 s and 1.500 s;
300 Hz times a 1 kHz carrier gives 700 and 1300 Hz at half size and no 300 Hz; 4-bit crush
gives 17 levels; drive then filter differs from filter then drive; the reverb tail repeats
bit for bit and its low band falls 30 dB in half its decay time. Then it drives the page: play,
add two, reorder, open every card, bypass one, no page errors.

## UI strings

- Header: `Node chain`, `what is this?`, theme names `Graphite`, `Slate`, `Pine`, `Bone`
- Notes: `what`, `why`, `try` and their three short paragraphs
- Patch: `chain`, `IN`, `OUT`, `Add an effect`, `add after the last card`, `Remove`, `On or off`
- Effect names and menu lines: `Drive` soft clip, warm to hard; `Filter` low-pass with a
  ringing edge; `Echo` repeats that darken; `Ring` times a tone, metallic; `Crush` fewer bits,
  gritty steps; `Reverb` a room that lets go slowly
- Panel: `in the chain`, `off`, `press play`, each effect's legend, drag hint, rail label and
  hint, and its readback sentence (in `index.html`, `TYPES`)
- Dock: `Play`, `Pause`, `loop`, `file`, `Load a sound file`
