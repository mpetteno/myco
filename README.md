<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/myco-logo-dark.png" />
    <img src="docs/images/myco-logo.png" alt="Myco" width="220" />
  </picture>
</p>

Myco is a browser app for planning a vegetable garden and keeping a dated record
of what was actually done in it. You draw the garden and its beds to scale, plan
what grows where, turn the plan into dated work, and record the work when it is
done. The garden can then be read back as it was on any day.

There is no public instance to sign up to. Myco is invite-only: whoever runs a
deployment makes the accounts. The interface is in English and Italian, with a
layout for a computer and one for a phone. A garden's region decides its planting
calendar, and the regions on offer are those of central and northern Italy.

<p align="center">
  <img
    src="docs/images/screenshot-garden.png"
    alt="Actual state on a computer: a garden drawn to scale, with six beds, the crops growing in each area and two composters"
    width="880"
  />
</p>

## What it does

- **A garden drawn to scale.** Beds sit on a 5 cm grid. A bed is divided into
  areas, each with plant rows (one crop or a pattern of several), broadcast
  sowing or green manure, and its own layers of mulch.
- **Drafts.** A layout is edited in a named draft, which saves by itself and
  changes nothing in the record. Advice suggests crops for an area from the
  regional calendar, rotation and companion rules, and what grew on that ground
  before.
- **Work with dates.** The planner compares a draft with the garden as last
  recorded and proposes the work between the two: layout, sowing, transplanting,
  mulching. Each activity gets its own date and checklist. A seedbed plans the
  sowings behind the transplants.
- **A record of what was done.** Work becomes history only when someone records
  it as done. Pickings, final harvests and plant losses are recorded plant by
  plant, with statistics. Work can keep a photo. Notes with photos and
  composter fill levels are dated observations of their own.
- **Calendars.** One calendar shows planned and completed work across gardens,
  what is in harvest season, and the seasonal guidance of the catalogue. A
  garden's work can be subscribed to from Google Calendar or Apple Calendar.
- **A shared catalogue.** Families, crops, cultivars, seed mixtures, mulch
  materials, products and growing calendars are one catalogue for every garden,
  edited by catalogue administrators and translated entry by entry.
- **Sharing and moving.** An owner shares a garden with other accounts, who
  edit it too. A garden can be exported to one file, photos included, and
  imported elsewhere.

<p align="center">
  <img
    src="docs/images/screenshot-bed.png"
    alt="A bed open in a draft: an area of lettuce planted in three turns, with the distances between its plants and the area's settings beside the drawing"
    width="49%"
  />
  <img
    src="docs/images/screenshot-plan.png"
    alt="Plan draft: the draft's calendar on the left, and on the right the work of each bed with its dates, the work already done in green"
    width="49%"
  />
</p>
<p align="center">
  <img
    src="docs/images/screenshot-phone.png"
    alt="On a phone: the recap of the garden, the care that is due under Activities, and the map of a bed"
    width="80%"
  />
</p>

The pictures show the recorded garden, a bed in a draft, a draft's work on its
calendar, and the phone layout, by turns in the dark and the light theme.

## Working in a garden

1. Sign in, then create or open a garden. The garden settings control its name,
   location, sharing and owner-only deletion. On phones, **Recap** is the
   starting point for the garden map, seedbed and **Drafts**.
2. Open **Drafts** to design a layout. Add, move and resize beds on a 5 cm grid,
   then open each bed to edit planting areas, row patterns and mulch layers.
   Valid edits autosave. Open **Advice → Crop ideas** to compare crops.
   Suggestions are calculated in the browser. Applying one edits the draft.
3. Choose **Plan draft** to review work suggested by the differences between the
   draft and recorded state. Schedule activities with separate dates and review
   their instructions. Scheduled work keeps a snapshot of the reviewed draft and
   the change each activity will apply.
4. Use **Actual state** to inspect today's recorded garden or browse previous
   states and scheduled activities. **Garden** and **Seedbed** switch its canvas
   between the outdoor layout and the seedbed. Use **Record done** when work is
   performed, or **Record this draft without scheduling** from the list of
   drafts to record the arrangement directly. A scheduled date alone never
   updates actual state.
5. From a recorded bed, log pickings, final harvests and plant losses. Use
   **Notes** for dated observations with an optional photo, or open a composter
   to record its fill. **Menu → Calendar** shows work and seasonal guidance.
   **Menu → Catalogue** opens the shared references. **Menu → Account** holds
   your password and the interface language.

**Menu → Help** inside the app explains each task, in the language of the
interface.

## Run locally

You need Node.js 26 and Docker Desktop. The backend is the Supabase stack in
Docker; nothing else is installed globally.

```sh
npm ci
npm run db:start                  # Supabase in Docker
npx supabase status               # API URL and publishable key
cp -n .env.example .env.development.local   # paste those two values in
npm run db:reset                  # empty database, every migration, a local catalogue administrator
npm run dev
```

Open http://localhost:5173 and sign in as the administrator, `admin@myco.local`
with the password `myco-local-admin`, which the app asks you to replace at once.
`.env.example` says how to choose another account or another port.

A new database has an empty catalogue, and no garden can be created until a
region has a planting calendar. The app says so where gardens are created and
offers to import a catalogue file: choose **Choose export file** and pick
[`db/sample-catalogue.json`](db/sample-catalogue.json), then **Replace
catalogue**. The sample holds fifteen common crops with their spacing, care and
calendar, mulch materials, product categories and a green manure mixture, in
English and Italian, and its calendar covers every region on offer. Its figures
are typical ones, there to try the app with: check them against your own
climate before you rely on them. A file exported from another Myco is imported
the same way, and **Menu → Catalogue** edits everything afterwards.

`npm run db:stop` stops the stack and keeps its data; `npm run db:reset` erases
it. [Local development](docs/deployment.md#local-development) covers each step,
more accounts, new migrations, the Edge Functions and testing on a phone.

## Check a change

```sh
npm test               # every test but the browser ones
npm run typecheck
npm run lint
npm run format:check   # npm run format rewrites
npm run build
```

The tests need neither Docker nor a Supabase project: the database tests run
the real migrations on an in-memory PostgreSQL. `npm run test:browser` drives
the real app in Chromium against the local stack, and is run before a release.
[Verify changes](docs/architecture.md#verify-changes) describes the test folders
and what they share, and [Code style](docs/code-style.md) the rules behind lint.

## What is where

| Folder | Holds |
| --- | --- |
| `src/app` | Where the app is put together: the session, the shell, the store of loaded data |
| `src/features` | Screens, hooks and backend access, one folder for each area of the app |
| `src/domain` | What Myco saves and the rules about it, in plain TypeScript |
| `src/shared` | The interface kit, navigation, messages in both languages, units, the backend client |
| `public` | The logo and the icons made from it, copied into the build as they are |
| `db` | The database's migrations (tables, access rules and the functions the app calls) and the sample catalogue |
| `supabase` | The local stack's settings and the two Edge Functions (calendar feed, photo cleanup) |
| `scripts` | The migration runner, the account command and the project's own lint rules |
| `tests` | Unit, interface, repository, database, architecture and browser tests |
| `docs` | The guides below, and the README's logo and pictures |

The frontend is a Vite, React and TypeScript app with Konva canvases, Tailwind
CSS and TanStack Query. Supabase supplies Auth, PostgreSQL, Storage and the
Edge Functions. A Cloudflare Worker serves the built app.

## Documentation

| Start here | Use it for |
| --- | --- |
| [What Myco calculates and saves](docs/data-lifecycle.md) | Which actions save, which results are worked out on the screen, and what stays in the browser |
| [Architecture](docs/architecture.md) | Where the code of each screen is, the layers, loaded data, the backend boundary and the tests |
| [Code style](docs/code-style.md) | How code is written here, and the check behind each rule |
| [Database](docs/database.md) | Schemas, tables, the functions the app calls, error codes and limits |
| [Development and deployment](docs/deployment.md) | The local stack, migrations, the catalogue file, GitHub Actions, and setting up hosted projects |
| [Accounts](docs/authentication.md) | Giving people access, passwords and the Auth settings |
| [Documentation index](docs/README.md) | Every guide, the feature guides among them |

To run a deployment of your own you need a Supabase project, a Cloudflare
account and a copy of this repository on GitHub; a second Supabase project for
trying changes before production is optional.
[Development and deployment](docs/deployment.md) has the steps.

## Licence

Copyright 2026 Matteo Pettenò. Myco is released under the [Apache License 2.0](LICENSE).
