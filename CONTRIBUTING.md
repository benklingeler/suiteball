# Contributing

Bug reports, new tools for the office and jokes about them are welcome.

## Report a bug

Open an [issue](https://github.com/benklingeler/suiteball/issues/new/choose) with your device, your browser and what happened. A screenshot helps a lot.

## Change something

1. Fork the repository and create a branch.
2. Run `bun install` and `bun run dev`.
3. Make the change. For anything bigger than a fix, open an issue first.
4. Run `bun run check`. The same command runs on every pull request.
5. Open the pull request, with a screenshot if the change is visible.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org): `feat(render): add a second storey`.

## Add a tool to the office

A new name for something that already exists is one line: add it to `names` in [`src/game/catalog.ts`](src/game/catalog.ts).

A new kind of thing needs three steps:

1. An entry in `src/game/catalog.ts` with its size, growth and price.
2. A model in `src/render/props.ts`, made of simple shapes in code.
3. A place in the office in `src/game/layout.ts`.

Then run the tests. The bots tell you if the game got too easy or impossible, and the surface test tells you if something will flicker.

## Tone

The game writes like an invoice that has given up: it states the absurd as a fact and gives the number. It laughs about budgets, tools and meetings, never about real vendors or the people who have to use them. Please do not add real product names or logos.
