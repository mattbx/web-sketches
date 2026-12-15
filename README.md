# web-sketches

browser sound toys - small Web Audio experiments, one page each, no build step.

Each sketch is a single `index.html` in its own folder: open it in a browser and play. They are
quick ideas that are fun to poke at: physics you can hear, patterns that write themselves.
`index.html` at the top is the gallery: a card per sketch (its `thumb.png`, `thumb-dark.png`,
name and a short line), from the `sketches` list in that file, under the title "web audio
experiments". It is hosted on Vercel as plain static files, with no build step.

Moving between the gallery and a sketch plays an iris: the next page opens in a circle from
where you clicked. `transition.js` does it with the browser's cross-document view transitions;
each page loads it in `<head>` beside `@view-transition { navigation: auto; }`. It holds nine
more effects (fade, slide, push, zoom, wipe, bands, stack, flow, chop) and can pick one at
random per navigation; `PLAYING` lists the ones in use (only the iris for now). Browsers without
view transitions just change page, and reduced motion gets a short crossfade.

![Pendulum wave](pendulum-wave/screenshot.png)

**work in progress** - new sketches arrive as they are made; each one's README says how solid it is.

## requirements
- a current desktop or phone browser (tested in Chromium)

## install
Nothing to install. Clone the repo, or download one sketch's `index.html`, and open it.

## sketches

| Sketch | What it is |
| --- | --- |
| [wet-rims](wet-rims/) | Six glasses on a grid of notes. Rub a rim round and round and it sings; drag the water to retune it; tap, or press play, to ping them. |
| [pendulum-wave](pendulum-wave/) | Fifteen pendulums, each plays a note as it swings through the middle. One chord, a ripple, interlocking groups, then one chord again every 60 s. |

## house style

- Lots of white space, minimal text, icons over words. Some mystery is fine.
- The gallery is white. A sketch never is: its default theme has a coloured or dark page
  (Pendulum wave opens in Drift violet), so the iris between pages reads.
- Colours and type follow Tonalist's house look: OKLCH colours, Geist and Geist Mono,
  pill tabs for one-of-a-few switches. Extra themes come from Tonalist's presets, built by its
  core, never picked by hand.
- Where a sound choice comes down to 2-3 options, the sketch gets a switch to try them all.
- Every sketch lists its UI strings in its README.
- A sketch's header: a back arrow to the gallery and its name on the left; on the right, the
  theme dots and a `what is this?` link that opens short notes (what, why, try). A click
  outside the notes or Esc closes them.

## checks

```
sh tools/guard.sh                       # personal details, em dashes, reference material
node pendulum-wave/check.mjs            # a sketch's own check, where it has one (needs Playwright)
node wet-rims/check.mjs
```

Once per clone: `sh tools/setup.sh` turns on the pre-commit hook that runs the guard on staged
files. CI runs the guard on every pull request.

## rules

- Might go public: no personal details. No names, home paths, usernames or machine names. Say
  "the maintainer" and `~/...`. The guard blocks home paths and any name listed in a gitignored
  `.guard-private` file (or the `SKETCHES_GUARD_PRIVATE` CI secret).
- Short hyphens, never em dashes.
- No third-party material (samples, manuals, screenshots of other products) in the repo.
- Every change goes through a pull request on its own branch.

## credits
- Colours and the house look come from Tonalist, the maintainer's OKLCH theme tool.
- Type: [Geist and Geist Mono](https://vercel.com/font) by Vercel, loaded from Google Fonts, SIL Open Font License 1.1.
- Icons drawn after [Lucide](https://lucide.dev), ISC licence.
- The random page transition is an idea from [Animate UI](https://animate-ui.com)'s page
  transition component, written fresh here in plain CSS and JS; none of its code is copied.
- Every sound is made in the page; there are no samples in the repo.

## licence
MIT, see `LICENSE`. The Geist fonts keep their own SIL Open Font License; they are loaded, not bundled.
