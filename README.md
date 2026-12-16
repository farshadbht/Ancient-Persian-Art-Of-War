# Art of War: Ancient Persia (Stage 1 prototype)

A retro 2003-mobile-style side-scrolling hack-and-slash set in Ancient Persia.
Vanilla HTML5 Canvas + ES6 JavaScript + CSS. No frameworks, no CDNs, no build step.

## Run
Open `index.html` in a browser (works from `file://`), or serve the folder:

    python3 -m http.server 8000

## Controls
| Action | Keys |
|---|---|
| Move / belt lane | A D / W S or arrows |
| Light combo (3 hits) | J or Z |
| Heavy (breaks guards) | K or X |
| Block, tap just before impact to parry | L or C |
| Roll (J out of a roll = dash cut) | Shift or Space |
| Heroic Mode (meter full) | E |
| Pause / Mute / Debug boxes | P or Esc / M / ` |

## Layout
- `src/config.js` all data and tuning (weapons, enemies, stages, traps, palette). No logic.
- `src/input.js` keyboard state and input buffering
- `src/audio.js` synthesized Web Audio sound effects (no asset files)
- `src/sprites.js`, `src/background.js`, `src/font.js` procedural pixel-art rendering
- `src/game.js` fixed-timestep loop, combat, enemy AI, traps, HUD, screens
- `assets/character-reference.jpeg` the hero design reference the sprite palette was taken from

## Status
Stage 1 (Sunken Courtyard) only: Scimitar, Sand Skirmishers, Shield-Guards, rhythmic floor spikes.
Planned next: 4-weapon arsenal, five stages, Vizier boss, save data (see the production guide).
