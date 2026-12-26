# Runbook

|         |                                                                                                                                                                                                                               |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runs on | Cloudflare Workers, static files only, Worker `suiteball` in the account named in `wrangler.jsonc`                                                                                                                            |
| Address | <https://suiteball.xyz>                                                                                                                                                                                                       |
| Version | `curl -s https://suiteball.xyz \| grep 'name="version"'`                                                                                                                                                                      |
| Logs    | None, because no code runs on the server. Requests and deployments are in the [Cloudflare dashboard](https://dash.cloudflare.com), Workers & Pages, `suiteball`. Errors in the game appear only in the console of the browser |
| Secrets | None. The deploy uses the Cloudflare sign-in of the person who runs it                                                                                                                                                        |
| Ask     | [benklingeler](https://github.com/benklingeler)                                                                                                                                                                               |

## Release

1. `bun run check` passes on `main`, and the working copy is clean.
2. Run `bun run release`. It works out the version from the commits and writes `CHANGELOG.md` and `package.json` on a branch of its own. Read the changelog and correct it if needed.
3. Push the branch, open a pull request and merge it. The workflow `Release` then creates the tag and the release on GitHub.
4. Deploy, as below. Neither a merge nor a release does that by itself.

## Deploy

Sign in once. This opens the browser:

```bash
bunx wrangler login
```

Then, on an up-to-date `main`:

```bash
bun run deploy
```

Check: the command under Version shows the new number, and a round starts at <https://suiteball.xyz>.

To run the game under your own account, change `account_id` and `routes` in `wrangler.jsonc` and the addresses in `index.html`. The content of `dist` also works on any other host for static files.

## Go back

List the deployments, then name the version that worked:

```bash
bunx wrangler deployments list
bunx wrangler rollback <version-id>
```

This changes only what is live. Fix `main` as well, or the next deploy brings the problem back. Records of players are in their browsers and stay.

## When something breaks

| Sign                                                    | Likely cause                                              | What to do                                                   |
| ------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| The game says that it needs WebGL 2                     | The browser has hardware acceleration turned off          | Turn it on, or use another browser                           |
| `bun run deploy` asks for a login                       | The sign-in of Wrangler ran out                           | Run `bunx wrangler login`                                    |
| `bun run smoke` does not find Chrome                    | The test uses the installed Google Chrome                 | Install Chrome                                               |
| The release workflow fails with no part for the version | `CHANGELOG.md` and `package.json` name different versions | Run `bun run release` instead of editing the version by hand |
