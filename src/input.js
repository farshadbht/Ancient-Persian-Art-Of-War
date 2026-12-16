/* input.js -- keyboard state with frame-accurate input buffering. */
PB.Input = (() => {
  const MAP = {
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp'],     down: ['KeyS', 'ArrowDown'],
    light: ['KeyJ', 'KeyZ'],     heavy: ['KeyK', 'KeyX'],
    block: ['KeyL', 'KeyC'],     roll: ['ShiftLeft', 'ShiftRight', 'Space'],
    heroic: ['KeyE'],            pause: ['KeyP', 'Escape'],
    confirm: ['Enter'],          mute: ['KeyM'], debug: ['Backquote'],
    w1: ['Digit1', 'Numpad1'], w2: ['Digit2', 'Numpad2'], w3: ['Digit3', 'Numpad3'], w4: ['Digit4', 'Numpad4'],
    cycle: ['KeyQ'], unlock: ['KeyU'], reset: ['KeyR'],
  };
  const codeToAction = {};
  Object.keys(MAP).forEach(a => MAP[a].forEach(c => { codeToAction[c] = a; }));

  const codesDown = new Set();
  const lastPress = {};       // action -> tick number of the latest fresh press
  let tick = 0;
  const NEVER = -99999;

  const isHeld = a => MAP[a].some(c => codesDown.has(c));

  function onKeyDown(e) {
    const a = codeToAction[e.code];
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!isHeld(a)) lastPress[a] = tick;
    codesDown.add(e.code);
    if (PB.Audio) PB.Audio.unlock();
  }
  function onKeyUp(e) {
    if (!codeToAction[e.code]) return;
    e.preventDefault();
    codesDown.delete(e.code);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => codesDown.clear());

  return {
    down: a => isHeld(a),
    /** true if `a` was freshly pressed within the last `frames` ticks */
    buffered: (a, frames = 0) => tick - (lastPress[a] ?? NEVER) <= frames,
    consume: a => { lastPress[a] = NEVER; },
    consumeAll: () => { Object.keys(MAP).forEach(a => { lastPress[a] = NEVER; }); },
    endTick: () => { tick++; },
    // test hook: lets automated tests inject key state without real events
    _press: code => onKeyDown({ code, repeat: false, preventDefault() {} }),
    _release: code => onKeyUp({ code, preventDefault() {} }),
  };
})();
