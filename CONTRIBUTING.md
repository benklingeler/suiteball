# Contributing

Bug reports, new tools for the office and jokes about them are welcome. The [Code of Conduct](CODE_OF_CONDUCT.md) applies.

## Report a bug

Open an [issue](https://github.com/benklingeler/suiteball/issues/new/choose) with your device, your browser and what happened. A screenshot helps a lot.

## Start

You need [Bun](https://bun.sh), [Gitleaks](https://github.com/gitleaks/gitleaks) and Google Chrome.

```bash
scripts/setup.sh
bun run dev
```

The setup installs the packages and turns on two Git hooks. One checks the commit message, the other uses Gitleaks to look for keys and tokens in what you commit. Chrome plays the finished build in the smoke test.

## Change something

1. Fork the repository and create a branch.
2. Make the change. For anything bigger than a fix, open an issue first.
3. Run `bun run check`. It runs lint, a check of the documents, types, build, tests and the smoke test, and the same command runs on every pull request. `bun run test` runs the tests alone, and `bun run fix` fixes the format.
4. Open the pull request, with a screenshot if the change is visible.

[AGENTS.md](AGENTS.md) lists the folders, the rules and the traps, for people as much as for coding agents.

## Commits

`<type>(<scope>): <subject>`, for example `feat(render): add a second storey`. The types are feat, fix, docs, style, refactor, perf, test, build, ci, chore and revert. A `!` before the colon marks a breaking change. The changelog and the next version come from these messages.

## Add a tool to the office

A new name for something that already exists is one line: add it to `names` in [`src/game/catalog.ts`](src/game/catalog.ts).

A new kind of thing needs three steps:

1. An entry in `src/game/catalog.ts` with its size, growth and price.
2. A model in `src/render/props.ts`, made of simple shapes in code.
3. A place in the office in `src/game/layout.ts`.

Then run the tests. The bots tell you if the game got too easy or impossible, and the surface test tells you if something will flicker.

## Tone

The game writes like an invoice that has given up: it states the absurd as a fact and gives the number. It laughs about budgets, tools and meetings, never about real vendors or the people who have to use them. Please do not add real product names or logos.

## Pictures

```bash
bun brand/build/build.ts
```

This draws the logo, the icons and the share picture in `brand/assets` and copies what the game uses to `public`. It needs `rsvg-convert`.

The recordings in `docs` show the real game. Replace them when the game looks different.

## Security problems

Do not describe the problem in a public issue, because everyone can read it. Open an issue that only says you found one, and the maintainer will arrange a private way to send the details.
