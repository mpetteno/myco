# Myco

Myco is a browser app for planning a vegetable garden and keeping a dated record
of what was actually done. It combines a to-scale garden and bed editor, crop
and material catalogues, a seedbed, an activities calendar, plant outcome tracking,
composters and shared observation notes.

## Run locally

Use Node.js 26 and Docker Desktop. The backend is the Supabase stack in Docker.

```sh
npm ci
npm run db:start                  # Supabase in Docker
npx supabase status               # API URL and publishable key
cp -n .env.example .env.development.local   # paste those two values in, and optionally MYCO_ADMIN_EMAIL/PASSWORD
npm run db:reset                  # empty database, every migration, a local catalogue administrator
npm run dev
```

Open http://localhost:5173 (or the port set in `MYCO_DEV_PORT`) and sign in as the administrator (by default
`admin@myco.local` / `myco-local-admin`, which you replace at first sign-in). Import a catalogue exported from
production, then create a garden. [Local development](docs/deployment.md#local-development) covers each
step, new migrations, Edge Functions and running against `myco-dev`.
`npm run dev` also listens on the LAN for phone testing; add `-- --host localhost` to bind
locally only.

```sh
npm test
npm run typecheck
npm run lint
npm run format
npm run build
npm run preview
```

Tests use isolated fixtures, including an in-memory PostgreSQL-compatible
database. They need neither Docker nor a Supabase project. Preview serves
the existing production build from `dist/`.

## How the app works

1. Sign in, then create or open a garden. The garden settings control its name,
   location, sharing and owner-only deletion. On phones, **Recap** is the
   starting point for the garden map, seedbed and **Drafts**.
2. Open **Drafts** to design a layout. Add, move and resize beds on a 5 cm grid,
   then open each bed to edit planting areas, row patterns and mulch layers.
   Valid edits autosave. **Garden / Seedbed** switches the canvas between the
   outdoor layout and seedbed. Open **Advice → Crop ideas** to compare crops.
   Suggestions are calculated in the browser. Applying one edits the draft.
3. Choose **Plan draft** to review work suggested by the differences between the
   draft and recorded state. Schedule activities with separate dates and review
   their instructions. Scheduled work keeps a snapshot of the reviewed draft and
   the change each activity will apply.
4. Use **Actual state** to inspect today's recorded garden or browse previous
   states and scheduled activities. Use **Record done** when work is performed,
   or **Record this draft without scheduling** from the list of drafts to record
   the arrangement directly. A scheduled date alone never updates actual state.
5. From a recorded bed, log pickings, final harvests and plant losses. Use
   **Notes** for dated observations with an optional photo, or open a composter
   to record its fill. **Menu → Calendar** shows work and seasonal guidance.
   **Menu → Catalogue** opens the shared references and **Menu → Account**
   manages the interface language.

## Documentation

| Start here | Use it for |
| --- | --- |
| [What Myco calculates and saves](docs/data-lifecycle.md) | Live advice, browser-local state, autosave, scheduling and dated records |
| [Architecture and handoff](docs/architecture.md) | Code entry points, data flow, invariants and verification |
| [Deployment](docs/deployment.md) | Local stack, migrations, catalogue transfer, GitHub Actions deploys (migrations, Edge Functions, Cloudflare frontend) |
| [Actual state and Drafts](docs/actual-state.md) | Phone navigation, named drafts, seedbed and historical corrections |
| [Work planning](docs/activities.md) | Scheduling, completion, preparation, maintenance and plant outcomes |
| [Planting and geometry](docs/planting.md) | Garden and bed controls, layout rules and persistence |
| [Saved gardens and Notes](docs/saved-gardens.md) | Garden identity, save behavior, notes and composters |
| [Documentation index](docs/README.md) | All feature references and historical material |

The frontend is a Vite, React and TypeScript app with Konva canvases and
Tailwind CSS. Supabase supplies Auth, PostgreSQL, Storage and the Edge Functions
for calendar sync and photo cleanup. Application code lives in `src/`, SQL in
`db/migrations/` (applied by `scripts/db/migrate.mjs`), Edge Functions in
`supabase/functions/`, and test suites in `tests/`.

## Licence

Copyright 2026 Matteo Pettenò. Myco is released under the [Apache License 2.0](LICENSE).
