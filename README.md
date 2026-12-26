<h1 align="center">
  <a href="https://suiteball.xyz"><img src="brand/assets/logo.svg" width="480" alt="Suiteball" /></a>
</h1>

<p align="center">
  A 3D browser game about buying too much marketing software.<br />
  Roll through the office, swallow every tool that is smaller than you, and get big enough for the CMO.
</p>

<p align="center">
  <a href="https://suiteball.xyz"><img src="brand/assets/start-button.svg" width="220" alt="Start buying" /></a>
</p>

**Status:** Active. The game is complete and live at [suiteball.xyz](https://suiteball.xyz), and sizes, prices and jokes can still change.

<p align="center">
  <a href="https://suiteball.xyz"><img src="docs/gameplay.webp" width="800" alt="A pink ball rolls through an office, picks up cookies, laptops, desks and people, swallows the CMO and receives an invoice" /></a>
</p>

<p align="center">
  <a href="https://github.com/benklingeler/suiteball/actions/workflows/check.yml"><img src="https://github.com/benklingeler/suiteball/actions/workflows/check.yml/badge.svg" alt="Status of the checks" /></a>
  <a href="https://github.com/benklingeler/suiteball/releases/latest"><img src="https://img.shields.io/github/v/release/benklingeler/suiteball?label=version&labelColor=14302A&color=FFC531" alt="Latest version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-FF6B9D?labelColor=14302A" alt="MIT license" /></a>
</p>

## How to win

The quarter ends in 150 seconds. You start with 0.56 m, and the CMO needs 4.50 m.

- **Start small.** Cookies, tags and UTM links first, then newsletter tools, chatbots, desks and data silos. The office holds 836 things, and each one goes on the invoice.
- **Dash into furniture.** It shakes loose what stands on it.
- **Keep buying.** After every ten tools in a row the dash is ready again.
- **Look for the good stuff.** A lead magnet pulls small things towards you, coffee makes you faster, and a deadline extension adds 5 seconds.
- **Stay away from procurement.** The people in the red suits cancel your contracts, and you shrink. At 4.80 m you can swallow them as well.
- **Chase the CMO.** They run. Afterwards the auditors arrive, and an ERP from 1997 is still waiting in the server room.

Your score is the amount due every year. At the end you can share the invoice as a picture, with your ball on it.

## Controls

|       | Computer                                                                     | Phone          |
| ----- | ---------------------------------------------------------------------------- | -------------- |
| Roll  | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>, arrow keys or the mouse | Drag anywhere  |
| Dash  | <kbd>Space</kbd>                                                             | Dash button    |
| Pause | <kbd>Esc</kbd>                                                               | Pause button   |
| Mute  | <kbd>M</kbd>                                                                 | Speaker button |

<p align="center">
  <img src="docs/phone-goal.webp" width="23%" alt="Phone: the goal, with an arrow above the CMO" />
  <img src="docs/phone-start.webp" width="23%" alt="Phone: a small ball between the desks" />
  <img src="docs/phone-big.webp" width="23%" alt="Phone: a ball of almost four metres" />
  <img src="docs/phone-invoice.webp" width="23%" alt="Phone: the invoice at the end" />
</p>

## This is Bundle

The ball has a name, and four plans.

| <img src="brand/assets/bundle-trial.svg" width="180" alt="Bundle with one cookie" /> | <img src="brand/assets/bundle-team.svg" width="180" alt="Bundle with seven small tools" /> | <img src="brand/assets/bundle-business.svg" width="180" alt="Bundle with eleven tools and a smirk" /> | <img src="brand/assets/bundle-enterprise.svg" width="180" alt="Bundle with huge eyes, a CDP and the legs of the CMO" /> |
| :----------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------: |
|                                      **Trial**                                       |                                          **Team**                                          |                                             **Business**                                              |                                                     **Enterprise**                                                      |
|                          One cookie. Renews automatically.                           |                       Seven tools. Two of them are the same cookie.                        |                                Got a dashboard. Has not looked at it.                                 |                                  Price on request. The person you would ask is inside.                                  |

## Development

You need [Bun](https://bun.sh). A commit also needs [Gitleaks](https://github.com/gitleaks/gitleaks), and the smoke test needs Google Chrome.

```bash
git clone https://github.com/benklingeler/suiteball.git
cd suiteball
scripts/setup.sh
bun run dev
```

| Command              | What it does                                                          |
| -------------------- | --------------------------------------------------------------------- |
| `bun run dev --host` | Also serves the game to phones in the same network                    |
| `bun run test`       | Tests of the simulation and the office                                |
| `bun run check`      | Everything that has to pass: lint, documents, types, build, all tests |
| `bun run build`      | Static site in `dist`, works in any folder of any host                |
| `bun run preview`    | Serves the build                                                      |

### How it is built

There is no physics engine, no UI framework and no model, texture or sound file. Desks, chatbots, carpets and music are all made in code.

| Path          | Job                                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game`    | The simulation, in fixed steps of 1/60 s and without any rendering. Sizes, prices and names are in `catalog.ts`, the office plan is in `layout.ts`. |
| `src/render`  | Draws the game state with [Three.js](https://threejs.org) and never changes it.                                                                     |
| `src/audio`   | Music and effects, generated with Web Audio.                                                                                                        |
| `src/ui`      | Screens, readouts and the invoice in plain HTML and CSS.                                                                                            |
| `src/main.ts` | Connects all of them.                                                                                                                               |
| `brand`       | Logo, mascot and brand guide. `bun brand/build/build.ts` draws the icons and images in `public`, so change them there.                              |

Two of the tests are unusual:

- `balance.test.ts` lets bots of different skill play whole rounds, so a change to the catalog cannot make the game impossible or trivial.
- `surfaces.test.ts` fails when two colours share a plane, because such surfaces flicker. Move one of them by at least 3 mm, or end it inside the other.

## Documentation

[RUNBOOK.md](RUNBOOK.md) explains releases, the deploy and the way back. [BRAND.md](BRAND.md) has the logo, colours, typefaces and tone of voice, and [`brand/index.html`](brand/index.html) shows them all when you open it in a browser. [AGENTS.md](AGENTS.md) holds the rules and traps in the code. [CHANGELOG.md](CHANGELOG.md) lists what changed in each version.

## Contributing

New tools and better jokes are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to add them, and the [Code of Conduct](CODE_OF_CONDUCT.md) applies.

## License

[MIT](LICENSE). The typefaces [Bagel Fat One](https://github.com/JAMO-TYPEFACE/BagelFat) and [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk) are under the SIL Open Font License, see [`public/licenses`](public/licenses).

All tools in the game are invented.
