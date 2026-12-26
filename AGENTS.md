# Suiteball

A 3D browser game about buying too much marketing software, for computers and phones. Static files without a server, live at <https://suiteball.xyz>.

## Commands

| Command            | Does                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------- |
| `scripts/setup.sh` | Installs the packages and turns on the Git hooks                                      |
| `bun run dev`      | Starts the game at the address it prints                                              |
| `bun run test`     | Runs the tests. One alone: `bun run test tests/geometry.test.ts`                      |
| `bun run smoke`    | Plays the build in `dist` in Chrome until the first tool is swallowed                 |
| `bun run check`    | Lint, document check, types, build, tests and smoke test. Has to pass before a commit |
| `bun run fix`      | Fixes format and simple lint errors                                                   |
| `bun run release`  | Prepares a release on a branch, see [RUNBOOK.md](RUNBOOK.md)                          |

## Structure

- `src/game`: the simulation, in fixed steps and without a browser, so tests and bots can play it. Sizes, prices and names are in `src/game/catalog.ts`, the office plan is in `src/game/layout.ts`.
- `src/render`: draws the state of the game and never changes it.
- `src/ui` and `src/audio`: screens, readouts, music and effects. `src/main.ts` connects everything.
- `brand`: logo, mascot and brand guide, and the script that draws them.

## Rules

- Everything is made in code: no model, texture or sound files, no physics engine, no UI framework.
- All tools in the game are invented. No real product names or logos. [BRAND.md](BRAND.md) has the tone.
- Commits follow Conventional Commits, because changelog and version come from them.
- Never edit by hand: released parts of `CHANGELOG.md`, the version in `package.json`, `bun.lock`, `brand/assets` except `brand/assets/linkedin.png`, and the images in `public`. `bun brand/build/build.ts` draws them and needs `rsvg-convert`.

## Traps

- `bun test` starts the test runner of Bun, which is the wrong one. The tests need Vitest: `bun run test`.
- Two colors on the same plane flicker. `tests/surfaces.test.ts` finds them. Move one by at least 3 mm, or end it inside the other.
- A change of size, growth or place in the catalog or the layout can make the game impossible or trivial. `tests/balance.test.ts` lets bots play whole rounds.
- All props share one material and one texture. A new print needs a place in `src/render/atlas.ts`.
- Signs in the office are painted onto canvases, which do not wait for web fonts. `boot` in `src/main.ts` loads the font first.
- `src/ui/storage.ts` still reads records under the old name of the game. Keep that, or players lose them.
- `base` in `vite.config.ts` is relative, so the build works in any folder. Write no absolute paths to files in `public`.
- The first key or touch of a round only skips the briefing.

## Done means

`bun run check` passes. A visible change was looked at on a computer and in a phone size, and the pictures in `docs` still match. A changed command or path is changed in the documents too.
