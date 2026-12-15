# commands available

Tasks live in `mise.toml` (`mise tasks` lists them):

- `mise ts` to typecheck
- `mise lint` to lint
- `mise test` to run the tests
- `mise format` to format. Format after every task is done and the project is typechecked and linted.
- `mise dev` to run the app locally

# stack

- Cloudflare Workers + Hono, server-rendered with `hono/jsx`. Pages start all GitHub requests at once and stream in document order with `streamPage` (`src/renderer.tsx`): each `Await` slot waits for its data, so content only appends below and nothing shifts. No fallbacks or skeletons.
- Datastar (`public/datastar.js`) for interactivity. Partials live under `/_/` and return HTML that Datastar patches by id.
- Hono renders a valueless JSX attribute as `="true"`. For Datastar attributes that take a key or a value, write the value form (`data-bind="name"`, not `data-bind:name`).
- Tailwind v4 via Vite.
- The GitHub token comes from the user and lives in Postgres (`src/sessions.ts`, schema in `db/schema.sql`). `src/db.ts` opens one postgres.js connection per request through Hyperdrive (caching disabled).

# docs

- **Hono**: https://hono.dev/docs
- **Datastar**: https://data-star.dev/reference
- **Cloudflare Workers**: https://developers.cloudflare.com/workers
- **Cloudflare Vite plugin**: https://developers.cloudflare.com/workers/vite-plugin
- **GitHub REST API**: https://docs.github.com/en/rest

Use the WebFetch tool to look up specific information from these docs when needed.
