A faster GitHub UI. **Very alpha, heavy development.**

Runs on Cloudflare Workers: Hono renders HTML on the server and [Datastar](https://data-star.dev) handles the small interactive parts (file tree, branch switcher, loading more comments). Press `?` in the app for the keyboard shortcuts.

## Run locally

```sh
echo 'DATABASE_URL=postgres://...' > .dev.vars
mise migrate
mise dev
```

[mise](https://mise.jdx.dev) installs bun and the packages first. `mise tasks` lists the other commands.

Open the app and paste a GitHub personal access token. The page links to GitHub's token form with read-only permissions already checked.

Tokens are stored in Postgres, in the `sessions` table (`db/schema.sql`). `mise migrate` applies the schema to `DATABASE_URL`.

## Deploy

```sh
DATABASE_URL=postgres://... mise migrate
bunx wrangler hyperdrive create gitrapid --connection-string=postgres://... --caching-disabled   # put the id in cloudflare.config.ts
mise deploy
```

## License

GitRapid is released under the [O'Saasy License](./LICENSE.md).
