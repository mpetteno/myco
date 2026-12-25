# Myco documentation

For a fresh checkout, start with the [repository README](../README.md), then
read the [architecture](architecture.md). Use
[development and deployment](deployment.md) when running the app locally,
configuring a backend or releasing the app.
[Code style](code-style.md) lists the rules code is written by and the check
behind each.

[What Myco calculates and saves](data-lifecycle.md) explains which results are
computed when you open a view, which edits stay in your browser, and which
actions write shared data or dated history.

## Accounts and operations

- [Accounts](authentication.md) covers how the owner of a deployment gives
  people access, passwords and the Auth settings. The app sends no email.
- [Saved gardens](saved-gardens.md) covers storage, save conflicts, moving a
  garden to another account or deployment, composters and Notes.
- [Sharing](sharing.md) covers owner-managed editor access.
- [Development and deployment](deployment.md) covers the local Docker stack, migrations,
  catalogue transfer, the ordered GitHub Actions deploy (migrations, Edge
  Functions, Cloudflare frontend) and release checks.
- [Database](database.md) maps the schemas, tables, the functions the app
  calls, the layout format and error codes.
- [Follow-ups](follow-ups.md) lists what is still open, and the steps of the
  fresh start in a new repository, database and deployment.

## Garden workflows

- [Actual state and Drafts](actual-state.md) covers phone navigation, named drafts,
  snapshot inspection, seedbed batches, balances and historical corrections.
- [Planning and recording work](activities.md) covers suggested activities,
  dates, unplanning, completion, preparation, plant outcomes and calendar sync.
- [Bed planting](planting.md) covers the editor, row placement, summaries and geometry.
- [Unified areas](areas.md) covers area formats, minimum clearances, resizing and persistence.
- [Mixed crop planting](mixed-crop-planting.md) covers the row patterns of
  several crops, worked geometry examples and how a pattern is saved.
- [Mulch](mulch.md) covers layers, quantities and living materials.
- [Advice](suggestions.md) covers seasonal, rotation, companion, care, seedbed
  and lunar guidance.

## Catalogues and presentation

- [Catalogues](catalogues.md) covers families, crops, cultivars, seed mixes,
  calendars, products, photos and administrator operations.
- [Localization](localization.md) covers the interface locale and catalogue translation workflow.
- [Appearance](appearance.md) covers themes and the canvas palette.

## Help inside the app

For task help inside the app, open **Menu → Help**. Its searchable topics follow
the language selected in **Account**.
