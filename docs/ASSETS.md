# Assets and licensing

## Definitive Edition assets

The WebP files in `public/assets/definitive/` contain 29 new creatures, their portraits and five
arenas. The built-in ImageGen tool generated the source artwork for this project. The art brief
specified sculpted, child-friendly fantasy miniatures from an elevated three-quarter camera,
warm key light, cool rim light and clean transparent backgrounds. The Falcon brief specified
brown feathers, large black talons, green venom and wings spread for independent animation.
Arena prompts called for continuous overhead stone terraces with clear floors and decorations
around the edges. Existing icons, high-rank skins, effect sheets and the Canvas2D fallback remain
available. Runtime audio uses the project's original Web Audio synthesis.

## Early asset inventory

| Asset                                       | Location                                                  | Type                  | Notes                                                                                                      |
| ------------------------------------------- | --------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------- |
| Character/enemy portraits                   | `src/components/CreatureAvatar.tsx`                       | WebP, PNG and SVG     | New and retained original portraits, with procedural fallback |
| Battlefield creatures, effects, health bars | `src/game/rendering/scenes/BattleScene.ts`                | Phaser                | Textured rigs, animation sheets and procedural effects |
| UI chrome, icons                            | `src/styles/global.css`, `src/components/Icon.tsx`        | CSS/SVG               | Original                                                                                                   |
| App icon                                    | `public/icons/icon.svg`, `public/icons/icon-maskable.svg` | SVG                   | Original croc emblem                                                                                       |
| Sound effects                               | `src/audio/soundManager.ts`                               | Web Audio oscillators | Synthesized at runtime; no audio files                                                                     |
| Fonts                                       | System font stack                                         | System                | `Trebuchet MS`, `Segoe UI`, `Avenir Next`, `system-ui`                                                     |

## Licensing

The repository code is MIT licensed (see `LICENSE`). The original placeholder artwork, icons, and
synthesized sound definitions in this repository are distributed with the project under the same
MIT license. This does **not** grant rights to any third-party trademarks, characters, or assets
that may appear in inspiration material; none are bundled here.

If future milestones add external assets, each asset must be recorded here with:

- source and author;
- license identifier;
- attribution requirements;
- local file path;
- whether modification/redistribution is allowed.

Do not assume that a future third-party asset is MIT merely because the code is MIT.

## Replacement strategy

The rendering layers address creatures by stable IDs:

- `laser-crocodile`
- `lightning-scorpion`
- `mini-brainrot`
- `armored-slug`
- `shadow-runner`
- `mega-brainrot-gorilla`
- `green-venom-falcon` (generated provisional spritesheets; visual audit and final art spec: `docs/green-venom-falcon/ASSET_AUDIT.md`, `FINAL_ASSET_SPEC.md`; v2 reference: `visual-v2/reference-sheet.png`)

A future asset catalog can map these IDs to sprite sheets or individual textures. Domain code,
commands, saves, and combat must not change when art is replaced.

## Screenshots

Screenshots in `docs/screenshots/` were captured from the actual local production build using
Playwright. They contain only original game visuals.
