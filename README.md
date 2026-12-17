# Art of War: Ancient Persia (Stage 1 + 4-weapon arsenal)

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
| Switch weapon / cycle unlocked | 1-4 / Q |
| Dev: unlock all weapons (toggle) | U |
| Pause / Mute / Debug boxes | P or Esc / M / ` |
| Title screen: reset save (press twice) | R |

## Layout
- `src/config.js` all data and tuning (weapons, enemies, stages, traps, palette). No logic.
- `src/input.js` keyboard state and input buffering
- `src/audio.js` synthesized Web Audio sound effects (no asset files)
- `src/sprites.js`, `src/background.js`, `src/font.js` procedural pixel-art rendering
- `src/game.js` fixed-timestep loop, combat, enemy AI, traps, HUD, screens
- `assets/character-reference.jpeg` the hero design reference the sprite palette was taken from

## Weapons
| # | Weapon | Unlock | Feel |
|---|---|---|---|
| 1 | Persian Scimitar | start | balanced 3-hit combo, snappy parry counter |
| 2 | Bronze War-Mace | clear Stage 1 | slow, huge hit-stop and knockback, every hit shatters a shield |
| 3 | Twin Khanjars | (Stage 2, planned) | 5-hit flurry, short reach, fast Heroic gain, long dash-cut |
| 4 | Satrap Halberd | (Stage 3, planned) | long reach, wide sweeps hit the whole lane |

Switching cancels recovery frames. Swap within about half a second of landing a heavy (K) hit for a
**Switch-Strike**: a gap-closing, guard-breaking slash that can juggle a knocked-down enemy.
Unlocks and cleared stages are saved in `localStorage` (`pb_save_v1`). Press **U** to try every weapon now.

## Status
Stage 1 (Sunken Courtyard) is playable with all four weapons available through unlocks or the U key.
Planned next: five stages with the Vizier boss, weapon unlocks driven by real stage clears, stage select (see the production guide).


## Missions

| # | Stage | Highlights | Reward |
|---|-------|-----------|--------|
| 1 | Sunken Courtyard | Guards, bowmen, spike traps | Bronze War-Mace |
| 2 | Whispering Aqueduct | Arrow volleys, brutes (armor) | Twin Khanjars |
| 3 | Hall of Whirling Blades | Duelists (evade), rolling blades | Satrap Halberd |
| 4 | Sun-Dial Ramparts | Immortals, Juggernaut, censer blasts | Opens Stage 5 |
| 5 | Obsidian Sanctum | **The Vizier of Ash** boss (guard meter, 2 phases, summons) | Victory |

ENTER on the title opens **Select Mission**. Medals (Bronze/Silver/Gold) and unlocks are saved in localStorage
(`W/S` choose, `ENTER` start, `ESC` back, `R R` reset progress, `U` unlock all for testing).

Boss tips: heavy hits and parry counters drain the Vizier's guard; a broken guard staggers him for bonus damage.
Parry (`L`) reflects arrows. Roll through telegraphed slams and dashes.

## Pickups & single-file build

Defeated enemies sometimes drop a pomegranate (heals 22 HP; much likelier when you are low on health).

`node tools/build-single.js` inlines the CSS and all scripts into `dist/index.single.html` (one portable file,
handy for Google AI Studio). Game data lives in `src/config.js`; the loop lives in `src/game.js`.
