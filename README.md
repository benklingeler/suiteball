# Suiteball

A 3D browser game about buying too much marketing software. Roll a ball through the office, swallow everything smaller than you, and get big enough to swallow the CMO before the quarter ends. Your score is the yearly invoice.

It runs on computers and phones, in portrait and landscape.

## Controls

|       | Computer              | Phone          |
| ----- | --------------------- | -------------- |
| Roll  | W A S D or arrow keys | Drag anywhere  |
| Dash  | Space                 | Dash button    |
| Pause | Escape                | Pause button   |
| Mute  | M                     | Speaker button |

## Development

Needs [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

| Command              | What it does                                           |
| -------------------- | ------------------------------------------------------ |
| `bun run dev --host` | Also serves the game to phones in the same network     |
| `bun run check`      | Types, lint and tests                                  |
| `bun run build`      | Static site in `dist`, works in any folder of any host |
| `bun run preview`    | Serves the build                                       |

## Structure

- `src/game`: the simulation. Fixed steps of 1/60 s, no rendering, reports what happened as events. Sizes, prices and names of all items are in `catalog.ts`, the office plan is in `layout.ts`.
- `src/render`: draws the game state with Three.js and never changes it. All models and textures are made in code.
- `src/ui`: screens, readouts and controls in plain HTML and CSS.
- `src/main.ts`: connects the three and the sound.
- `brand`: name, logo, mascot, colours and voice, shown in `brand/index.html`. The logo, icons and share image in `public` are drawn by `bun brand/build/build.ts`, so change them there.

## Tests

- `balance.test.ts` lets bots of different skill play whole rounds, so a change to the catalog cannot make the game unwinnable.
- `surfaces.test.ts` fails when two colours share a plane, because such surfaces flicker. Move one of them by at least 3 mm, or end it inside the other.
