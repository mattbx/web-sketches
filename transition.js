// Page transitions between the gallery and the sketches: a random effect on every
// navigation, played by the browser's cross-document view transitions.
//
// The idea comes from Animate UI's page transition (random effect per navigation,
// forward and back directions). Written fresh here, with plain CSS keyframes and no
// framework. Load it with a blocking <script> in <head> on every page, beside
// `@view-transition { navigation: auto; }` in the page's CSS. Browsers without
// cross-document view transitions just change page.
(() => {
  const KEY = 'web-sketches:transition';
  const EFFECTS = ['fade', 'slide', 'push', 'zoom', 'iris', 'wipe', 'bands', 'stack', 'flow', 'chop'];
  // The effects a navigation picks from. Only the iris for now: every sketch has a coloured
  // page, never white, so the circle reads against the white gallery.
  const PLAYING = ['iris'];

  // Curves: arrive fast and settle, leave quickly, and an even in-out for moves.
  const OUT = 'cubic-bezier(.22,1,.36,1)';
  const LEAVE = 'cubic-bezier(.4,0,1,1)';
  const MOVE = 'cubic-bezier(.65,0,.35,1)';
  const SHAPE = 'cubic-bezier(.32,.72,0,1)';

  // Five horizontal bands that sweep in one after another.
  const bands = back => {
    const N = 5, STAGGER = 0.12, STEPS = 16, span = 1 - (N - 1) * STAGGER;
    const ease = t => 1 - (1 - t) ** 3;
    let frames = '';
    for (let f = 0; f <= STEPS; f++) {
      const t = f / STEPS, pts = [];
      for (let b = 0; b < N; b++) {
        const p = ease(Math.min(1, Math.max(0, (t - b * STAGGER) / span)));
        const edge = back ? 100 : 0, reach = back ? 100 - p * 100 : p * 100;
        const y0 = (100 * b) / N, y1 = (100 * (b + 1)) / N;
        pts.push(`${edge}% ${y0}%`, `${reach}% ${y0}%`, `${reach}% ${y1}%`, `${edge}% ${y1}%`);
      }
      frames += `${(t * 100).toFixed(2)}%{clip-path:polygon(${pts.join(',')})}`;
    }
    return frames;
  };

  // Each effect: keyframes and timing for the page that leaves (old) and the one that
  // arrives (new), forward and back. `still` keeps the old page in place underneath.
  const still = d => ['from{transform:none}to{transform:none}', `${d}s linear`];
  const effect = (name, back) => {
    const s = back ? -1 : 1;
    switch (name) {
      case 'fade': return {
        new: ['from{opacity:0;filter:blur(8px)}to{opacity:1;filter:none}', `.3s ${OUT}`],
        old: ['from{opacity:1;filter:none}to{opacity:0;filter:blur(8px)}', `.15s ${LEAVE}`] };
      case 'slide': return {
        new: [`from{opacity:0;transform:translateX(${60 * s}px)}to{opacity:1;transform:none}`, `.4s ${OUT}`],
        old: [`from{opacity:1;transform:none}to{opacity:0;transform:translateX(${-60 * s}px)}`, `.2s ${LEAVE}`] };
      case 'push': return {
        new: [`from{transform:translateX(${100 * s}%)}to{transform:none}`, `.5s ${MOVE}`],
        old: [`from{transform:none}to{transform:translateX(${-100 * s}%)}`, `.5s ${MOVE}`] };
      case 'zoom': return {
        new: ['from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}', `.4s ${OUT}`],
        old: ['from{opacity:1;transform:none}to{opacity:0;transform:scale(1.04)}', `.2s ${LEAVE}`] };
      case 'iris': return {
        new: ['from{clip-path:circle(0 at var(--vt-x,50%) var(--vt-y,50%))}to{clip-path:circle(var(--vt-r,150vmax) at var(--vt-x,50%) var(--vt-y,50%))}', `.6s ${SHAPE}`],
        old: still(.6) };
      case 'wipe': return {
        new: [`from{clip-path:${back ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)'}}to{clip-path:inset(0)}`, `.5s ${SHAPE}`],
        old: [`from{transform:none}to{transform:translateX(${-8 * s}%)}`, `.5s ${SHAPE}`] };
      case 'bands': return { new: [bands(back), '.7s linear'], old: still(.7) };
      case 'stack': return {
        new: [`from{transform:translateY(${100 * s}%)}to{transform:none}`, `.5s ${SHAPE}`],
        old: ['from{transform:none;opacity:1}to{transform:scale(.94);opacity:.6}', `.5s ${SHAPE}`] };
      case 'flow': return {
        new: [`from{opacity:0;transform:translateX(${30 * s}%);filter:blur(12px)}to{opacity:1;transform:none;filter:none}`, `.35s ${OUT}`],
        old: [`from{opacity:1;transform:none;filter:none}to{opacity:0;transform:translateX(${-30 * s}%);filter:blur(12px)}`, `.25s ${LEAVE}`] };
      case 'chop': return {
        new: [back
          ? 'from{clip-path:polygon(0% 0%,-20% 0%,0% 100%,0% 100%)}to{clip-path:polygon(0% 0%,120% 0%,100% 100%,0% 100%)}'
          : 'from{clip-path:polygon(100% 0%,100% 0%,100% 100%,120% 100%)}to{clip-path:polygon(-20% 0%,100% 0%,100% 100%,0% 100%)}', `.55s ${MOVE}`],
        old: [`from{transform:none}to{transform:translateX(${-6 * s}%)}`, `.55s ${MOVE}`] };
    }
  };

  // One stylesheet holds every effect, picked by the transition's types (effect + direction).
  let css = '@keyframes vt-in{from{opacity:0}}@keyframes vt-out{to{opacity:0}}';
  for (const name of EFFECTS) for (const back of [false, true]) {
    const e = effect(name, back), dir = back ? 'back' : 'fwd', id = `vt-${name}-${dir}`;
    const sel = `html:active-view-transition-type(${name}):active-view-transition-type(${dir})`;
    css += `@keyframes ${id}-new{${e.new[0]}}@keyframes ${id}-old{${e.old[0]}}`;
    css += `${sel}::view-transition-new(root){animation:${e.new[1]} both ${id}-new}`;
    css += `${sel}::view-transition-old(root){animation:${e.old[1]} both ${id}-old}`;
  }
  // Reduced motion: every effect becomes the plain crossfade.
  css += '@media (prefers-reduced-motion:reduce){html::view-transition-new(root){animation:.2s ease both vt-in!important}html::view-transition-old(root){animation:.2s ease both vt-out!important}}';
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  // The iris opens from the last place the visitor pressed.
  let point = null;
  addEventListener('pointerdown', e => { point = { x: e.clientX, y: e.clientY }; }, { capture: true });

  const depth = url => new URL(url, location.href).pathname.split('/').filter(Boolean).length;
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };

  // Leaving: pick an effect (never the same twice in a row) and hand it to the next page.
  addEventListener('pageswap', e => {
    if (!e.viewTransition) return;
    const to = e.activation?.entry?.url;
    const back = to ? depth(to) < depth(location.href) : e.activation?.navigationType === 'traverse';
    const prev = read().effect;
    const choices = PLAYING.length > 1 ? PLAYING.filter(n => n !== prev) : PLAYING;
    const name = choices[Math.floor(Math.random() * choices.length)];
    const plan = { effect: name, back, x: point?.x, y: point?.y, w: innerWidth, h: innerHeight, at: Date.now() };
    try { sessionStorage.setItem(KEY, JSON.stringify(plan)); } catch {}
    e.viewTransition.types.add(name);
    e.viewTransition.types.add(back ? 'back' : 'fwd');
  });

  // Arriving: play the effect the last page picked.
  addEventListener('pagereveal', e => {
    if (!e.viewTransition) return;
    const plan = read();
    if (!plan.effect || Date.now() - plan.at > 4000) { e.viewTransition.skipTransition(); return; }
    const root = document.documentElement.style;
    if (plan.x != null) {
      const x = plan.x, y = plan.y;
      root.setProperty('--vt-x', `${x}px`);
      root.setProperty('--vt-y', `${y}px`);
      root.setProperty('--vt-r', `${Math.ceil(Math.hypot(Math.max(x, plan.w - x), Math.max(y, plan.h - y)))}px`);
    }
    e.viewTransition.types.add(plan.effect);
    e.viewTransition.types.add(plan.back ? 'back' : 'fwd');
    e.viewTransition.finished.finally(() => ['--vt-x', '--vt-y', '--vt-r'].forEach(p => root.removeProperty(p)));
  });
})();
