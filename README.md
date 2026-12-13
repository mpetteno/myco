# Myco

Myco is a browser app for planning a vegetable garden and keeping a dated record
of what was actually done. It combines a to-scale garden and bed editor, crop
and material catalogues, a seedbed, a work calendar, plant outcome tracking,
composters and shared observation notes.

## Run locally

Use Node.js 26. Install the locked dependencies and configure a Supabase project.

```sh
npm ci
cp -n .env.example .env.development.local
npm run dev -- --host localhost --strictPort
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.development.local`
before signing in. Use the project's public browser key. A fresh backend needs
the numbered migrations and email/password Auth setup described in
[deployment](docs/deployment.md). Frontend development uses Vite hot reload.
Open the URL Vite prints. The command above binds to localhost. Run
`npm run dev` without `--host localhost` for LAN testing.

```sh
npm test
npm run typecheck
npm run build
npm run preview
```

Tests use isolated fixtures, including an in-memory PostgreSQL-compatible
database. They can run without a configured Supabase project. Preview serves
the existing production build from `dist/`.

## How the app works

1. Sign in, then create or open a garden. The garden settings control its name,
   location, sharing and owner-only deletion. On phones, **Recap** is the
   starting point for the garden map, seedbed and **Garden actions → Drafts**.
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
   or **Record this draft without scheduling** from the draft picker to record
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
| [Deployment](docs/deployment.md) | Environment setup, migration order, Cloudflare Workers Builds and Edge Functions |
| [Actual state and Drafts](docs/history.md) | Phone navigation, named drafts, seedbed and historical corrections |
| [Work planning](docs/activities.md) | Scheduling, completion, preparation, maintenance and plant outcomes |
| [Planting and geometry](docs/planting.md) | Garden and bed controls, layout rules and persistence |
| [Saved gardens and Notes](docs/saved-gardens.md) | Garden identity, save behavior, notes and composters |
| [Documentation index](docs/README.md) | All feature references and historical material |

The frontend is a Vite, React and TypeScript app with Konva canvases and
Tailwind CSS. Supabase supplies Auth, PostgreSQL, Storage and the Edge Functions
for calendar sync and photo cleanup. Application code lives in `src/`, SQL in
`supabase/migrations/`, and test suites in `tests/`.
