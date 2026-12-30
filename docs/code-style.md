# Code style

How code is written in this repository, and what holds each rule.
[Architecture](architecture.md) says where code goes; this page says how it is
written. A rule names its check in brackets: the linter, or a test in
`tests/architecture/`. A rule that names none is kept in review, and applies to
new and changed code.

## The checks

| Command | What it does |
| --- | --- |
| `npm run format` | Rewrites every file into the one format (Oxfmt, `.oxfmtrc.json`). |
| `npm run format:check` | Fails when a file is not in that format. Changes nothing. |
| `npm run lint` | Runs Oxlint (`.oxlintrc.json`), including the rules that read types and the project's own rules in `scripts/lint/react-budgets.mjs` and `scripts/lint/file-layout.mjs`. |
| `npx oxlint --fix` | Fixes what a rule can fix by itself, such as the comment style and the blank lines of `file-layout`. |
| `npm run test:architecture` | Runs the rules that are written as tests. |

Two things run them, so nobody has to remember:

- The pre-commit hook (`.githooks/pre-commit`, turned on by `npm install`)
  formats the staged files and stops the commit on a lint error in them. A
  file that also has unstaged changes is not rewritten, so those changes stay
  out of the commit: its staged copy is checked for formatting instead. Lint
  reads such a file as it is on disk, so for it CI's lint has the last word.
  `git commit --no-verify` skips the hook once.
- In CI the `lint` job runs `format:check` and `lint`. The `tests` and `build`
  jobs run the tests, the type check and the build, and `validate` passes only
  when both did (`.github/workflows/deploy.yml`). Nothing deploys unless
  `lint` and `validate` pass. CI never
  rewrites code: the fix is `npm run format` on your machine.

### Every rule is an error

A lint finding fails the check: every rule that is switched on is an error,
and `npm run lint` fails on a warning too. A rule the code does not keep yet
is not switched on as a warning: clean the code first, then make the rule an
error in `.oxlintrc.json`. A test holds that file to no rule and no category
set to warn. [`lint-tooling.test.mjs`]

To switch a rule off for one line, write the reason after two dashes:
`// oxlint-disable-next-line no-magic-numbers -- months of the year`. A disable
comment that no longer silences anything is an error, and so is one with no
reason. [`documentation.test.mjs`]

## Format

The formatter decides the layout, never a person: 120 columns, two spaces,
single quotes, semicolons, trailing commas, one statement on a line. Imports
are sorted into packages, `@/` paths and relative paths, and Tailwind classes
are sorted. `db/`, `docs/`, `dist/`, Markdown, `.github/`, `index.html`,
`supabase/` outside its functions, `package-lock.json` and the generated JSON
fixtures are never formatted (`.oxfmtrc.json`).

## Files and names

- A file is named for what it holds: `PascalCase.tsx` for a component,
  `useThing.ts` for a hook, `thingRepository.ts` for backend access,
  `thingErrors.ts` for a file that turns backend errors into messages and
  `camelCase.ts` for other logic.
- A feature area keeps its files in folders named for what they hold, as in
  [Bulletproof React](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md):
  `api` (repositories, the tables of words for their failures, and
  `queries.ts`, the keys and queries of the area's loaded data),
  `components`, `hooks` (and contexts that exist to provide one), `types`
  (files that export only types) and `utils` (other plain TypeScript). An
  area has only the folders it needs. A sub-area such as `layout-editor/bed`
  has its own. Where an area has many components, `components` groups them
  one level deeper by topic: `planning/components/cards`, `rows`, `timing`
  and `work`; `garden-workspace/components/screens`, `phone` and `header`;
  `layout-editor/bed/components/inspector`. `domain` and
  `shared` are not split this way. Every file of an area sits in one of these
  folders. A `use….ts` file goes in `hooks`, a `…Repository.ts` or
  `…Errors.ts` file in `api`, only `.tsx` files go in `components`, and a file
  in `types` exports nothing but types. [`feature-folders.test.mjs`]
- One exported component to a file, named like the file; see [React](#react).
  [lint: `react-budgets/component-file`]
- No two files export the same name, whether a value, a component or a type: an
  import suggestion offers both. A name is exported where it is declared, never
  passed on from another file. [`unique-names.test.mjs`]
- Exports are named. `src` has no default export, no file that only re-exports
  others and no `console` call. [lint]
- Every file is reached from `src/main.tsx`, and every value a file exports
  is imported by another file: one that only its own file uses is not
  exported. Types are not counted, since a return type and a props type are
  exported for whoever needs to name them. A value only tests import is
  listed in the test as a seam. [`reachable.test.mjs`]
- An import inside a folder is relative; one that leaves the folder starts at
  `@/`, also between the type folders of one area
  (`@/features/planning/hooks/usePlanModel`). Which layer may import which is in
  [Architecture](architecture.md#layers). [lint; `layers.test.mjs`]
- No two files import each other, directly or through a longer circle. Move
  what both need into a third file, or pass it in. [lint: `import/no-cycle`]
- Types are written with `type` and imported with `import type`. [lint]
- A name says what the value is and carries its unit: `widthCm`,
  `GRID_SIZE_CM`. No abbreviations, except `t` for the translator, `a` and `b` for the two
  values a sort or a comparison takes, and `e` for the event of a handler on
  one line.

## Inside a file

Every file reads top down in the same order, so the place of a thing says what
it is.

1. The header, for a logic file (see [Comments](#comments)).
2. The imports, sorted by the formatter.
3. Constants and types.
4. The exports.
5. The private helpers that the exports use, below them. Function
   declarations make this work: they can be called before the line that
   defines them. [lint: `file-layout/file-order`]

By kind of file:

| File | Order |
| --- | --- |
| Component (`components/`) | constants, `type Props`, the component, private helpers |
| Hook (`hooks/`) | the option and return types, the hook, private helpers |
| Repository (`api/`) | constants and error-code tables, the types, one export for each backend call, the private functions that turn rows into values |
| Logic (`utils/`, `src/domain`) | constants, the types, the exported functions, private helpers |
| Types (`types/`) | the types only, grouped by what they describe |

Inside a component or a hook, in this order: context and other hooks, state
and refs, values worked out from them, effects, handlers, early returns, and
last the markup or the value returned. The linter checks the order of the
React hooks (state and refs, then `useMemo` and `useCallback`, then effects),
and that no hook is called below an effect; the rest is checked in review.
Moving a custom hook past an effect changes the order the effects run in, so
such a move is tested. [lint: `file-layout/hook-order`]

A blank line stands around every top-level declaration that spans several
lines, and before one that has a comment of its own. Declarations of one line
may stay together under one comment. The formatter keeps blank lines but does
not add them. [lint: `file-layout/blank-lines`, which fixes it]

## Functions and types

- A function does one thing. The budgets are 50 lines for a function and 150
  for a component or a hook (`use….ts`), 300 lines for a file, four parameters and three levels of
  nesting. Blank lines and comments are not counted. The 150 are for the
  component or hook itself: a function inside it, such as a handler or the
  callback of a list, and a plain function beside it keep the 50. Message
  catalogs and the guide's text have no file budget, and tests have none of
  these. [lint: `max-lines-per-function`, `react-budgets/max-function-lines`,
  `max-lines`, `max-params`, `max-depth`]
- No ternary inside a ternary: return early, use a small component, or look
  the value up in a table. [lint: `no-nested-ternary`]
- Name a flag where it is passed. A call with several arguments does not pass a
  bare `true` or `false`: the function takes an options object
  (`saveOutcome(plants, change, { inBanner: true })`), or there are two
  functions with two names. A flag passed alone (`setOpen(true)`) and the
  value of a setter that names its target (`onSetClosed(draft, true)`) are
  already named by the function. [`named-flags.test.mjs`]
- Write the return type of every exported function and hook, so what a caller
  gets is read from the first line and a change to it shows in review. Give a
  return type that does not fit on that line a name beside the function
  (`RowLayout`, `BedPlanEditor`) and use that name elsewhere, not
  `ReturnType<typeof …>` or `Parameters<typeof …>`. The handle of a timer is
  the one exception (`ReturnType<typeof setTimeout>`). Components are exempt.
  [lint in logic files; `return-types.test.mjs` for hooks and helpers that
  share a file with a component, and for borrowed types]
- Treat domain data as read-only and change it by building a new value, so the
  screen, the Undo history and a pending save can hold the same garden safely.
  Every field of an exported type in `src/domain` is `readonly` and every list
  is a `readonly` array; the compiler then refuses a write anywhere in the app.
  A function that only reads a list takes it as `readonly Type[]`. A function
  that fills a value in step by step holds its own working copy as
  `Mutable<Type>` from `shared/types/mutable.ts`. [`read-only.test.mjs`]
- No `any`, no cast the compiler cannot check, and no `!`. Narrow the value
  instead: a guard (`isObject`, `isOneOf`, `isFormControl`, which tells a
  form's field by what it has, as a form drawn in a test's own window has
  classes of its own), the list's own index, the list a set is defined by
  (`plantOutcomeKinds`, not `Object.keys(labels)`), a record spelled out key
  by key where its keys are few, or a value found together with what it
  belongs to. A cast that has to stay is switched off on its line, and the
  switch-off comment is where the reason goes:
  `// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- reason`.
  The ones that stay are at the database's edge, where the select or the
  function names the shape, and two more: the area plan's
  check reads a plan as the plan's type to check it, and the bed editor's
  area edit joins an area with fields of its own kind. An assertion that changes nothing
  is refused. `as const` and `satisfies` are not casts. [lint:
  `typescript/no-explicit-any`, `typescript/no-unsafe-type-assertion`,
  `typescript/no-non-null-assertion`,
  `typescript/no-unnecessary-type-assertion`; `documentation.test.mjs`
  refuses a switch-off with no reason]
- The domain is given the time. A function in `src/domain` reads no clock:
  one that needs today or the time takes it as a parameter, which a hook
  fills from `useToday()` and a handler works out when it runs. Ids are the
  one exception: a new thing's id comes from `crypto.randomUUID()` where it
  is made, as the id is that thing's identity and no test needs to know it
  in advance. [`layers.test.mjs`]
- Two values of data are compared with `sameData`
  (`shared/types/sameData.ts`): lists item by item, objects field by field in
  any order, and a field set to `undefined` as missing. Their JSON texts are
  not compared, as they differ when the same fields come in another order.
  [`layers.test.mjs`, in `src/domain`]
- A promise is awaited or handled. An `async` handler on a JSX attribute
  (`onClick`, `onSubmit`) is fine. [lint]
- A `switch` over a set of values handles every value.
  [lint: `typescript/switch-exhaustiveness-check`]
- A template string or `String()` never turns an object into text: it would
  print as `[object Object]`. [lint: `typescript/restrict-template-expressions`,
  `typescript/no-base-to-string`]
- An empty `catch` holds a comment that says why nothing needs doing.
  [lint: `no-empty`]

## React

- A `.tsx` file exports one component, named like the file. A private
  component of at most 30 lines may stay beside the one that uses it; a larger
  one, or one another file uses, gets a file of its own. What two components
  share goes to the folder of its kind: a type to `types`, a helper to
  `utils`, a hook to `hooks`. A component's own props type, or the handle it
  gives through a ref, stays in its file and is exported from there. A
  component in `memo(…)` or `forwardRef(…)`, and one exported apart from its
  declaration (`export { Small }`), counts as one too.
  [lint: `react-budgets/component-file`]
- A component takes at most eight props, and a component or a hook holds at
  most six `useState`. Past
  that, split the component or pass children, and move state that belongs
  together into a reducer with named events (see [State](#state)). A hook
  does not hand out its setters, also not through a variable or a private
  hook it returns, and no type carries one: a member or a parameter, of a
  function or a function's type, is never typed `Dispatch<SetStateAction<…>>`
  (with `React.` or without) or `(value: SetStateAction<…>) => void`. [lint:
  `react-budgets/max-props`, `react-budgets/max-use-state`;
  `setters.test.mjs`]
  - Every value counts, however it is passed: a prop typed as an object
    written in place counts as its members, a rest element as what lies
    behind it, and a props type from another file is read there. A prop is
    not an object built in the JSX (`handlers={{ … }}`): each value is a prop
    of its own. Values that belong together are one value of a named type,
    built once where its members come from: by a function of the domain
    (`writtenWork`), by the part's own hook (`useTransplantCard`), or, for
    what a screen hands to another feature's page, by a builder beside the
    screen (`actualStatePage` in the workspace's `utils/actualStateProps.ts`),
    which takes what is drawn as an argument.
    [lint: `react-budgets/no-object-literal-props`]
  - A kit control that passes a browser element's own attributes through
    (`ComponentProps<'button'>`) is measured by the props it adds. A part
    that passes on only some names them
    (`Pick<ComponentProps<'dialog'>, 'role' | 'aria-describedby'>` on
    `Sheet`).
  - A part with more to say than eight props is a frame with parts. The
    frame takes what belongs to the whole, and the screen places the rest
    inside it or in a slot: `PageHeader` takes the `BackButton` and the
    actions and has a `PageTitle` inside; `Sheet` has its `SheetTools`
    inside; `EditorSidebar` has one `header` slot, for a `SidebarSubtitle`
    or for controls (a subtitle takes its look from where the slot stands, a
    panel's header or a page's row of tools, not from the window's width); `MonthGrid` has `MonthSteps`,
    `MonthDays` and the legend inside; `GardenToolbar` has the garden's tools
    inside (`GardenEditorTools`); the phone's `PhoneRecapTab` has
    `PhoneRecapGarden`, the places and `PhoneRecapButtons` inside, and
    `PhoneAgendaTab` the agenda. A part that shows one of two sets of
    controls is two parts, and the screen draws the one it needs
    (`SelectedBedTools`, `AddBedTools`). An option nobody uses is deleted,
    not passed along.
  - The rule reads types by their text, through aliases, `@/` and relative
    imports, parts joined with `&` and alternatives written with `|` (a name
    in two parts or two branches is one prop), `Omit`, `Pick`, `Readonly`,
    `Partial`, `Required` and `ComponentProps<typeof X>`. It counts a component in `memo(…)` or
    `forwardRef(…)`, and one typed `FC<Props>` on its variable. A props type
    it cannot follow is reported: write the props as a type of the app.
- No component, and no function that returns markup, is defined inside a
  component: React would take it for a new component on every render and drop
  its state. Make it a component in its own file. A prop that takes a function
  returning markup is named `render…`.
  [lint: `react/no-unstable-nested-components`]
- A screen whose state outgrows these budgets keeps its transitions in one
  reducer with named events, and each of its parts and hooks takes only what
  it reads and the actions it calls, not one value with everything the screen
  has. How state is shared is in [State](#state).
- A ref is written only by the hook that creates it: the others call a
  function it returns (`replace` of the workspace's `useDayRead`). [lint:
  `react/immutability` reports a write through a hook argument]
- Do not read or write `ref.current` while a component renders: React may
  render without committing, and what is on screen would not follow the ref.
  What the screen shows is state. A callback that outlives its render (a
  listener, a registered action, a cleanup) reads the latest value through
  `useLatest` (`shared/hooks/useLatest.ts`), which writes the ref in a layout
  effect. [lint: `react/refs`; it says nothing about a component it cannot
  analyse, so `render-refs.test.mjs` checks the writes on its own]
- Give every item of a drawn list a key that belongs to the item: its id, or
  its text through `keyedByText` (`shared/ui/listKeys.ts`) when it has none.
  The position in the list is not a key. One exception is written where it
  applies: rows that are edited in place, have no identity and whose fields
  are all controlled keep their position, so the focus stays on the same
  control when a row is removed. [lint: `react/no-array-index-key`]
- Do not use an effect to make state follow a prop or other state: the screen
  would show one render with the old state first. Work the value out while
  rendering when that is possible. When state has to be put back because
  something else changed (a form that follows the saved size, a selection that
  belongs to one bed, a loading flag when a new read starts), ask
  `useChanged` (`shared/hooks/useChanged.ts`) while
  rendering and set the component's own state in answer; React applies it
  before anything is shown. An effect is for what lies outside React: the
  page, a listener, storage, the network.
  [lint: `react/set-state-in-effect`, `react/no-deriving-state-in-effects`]
- Hooks are called at the top of a component or hook, and an effect lists what
  it reads. [lint: `react/rules-of-hooks`, `react/exhaustive-deps`]
- When an effect needs the latest value of something that must not start it
  again, such as the translator or a callback prop, it reads the value through
  an effect event (`useEffectEvent`) instead of leaving it out of the list.
  `react/set-state-in-effect` does not see state set inside an effect event,
  or after an effect calls one, so review checks those effects.
  [lint: `react/exhaustive-deps`]
- The React Compiler memoizes every component and hook, in the app and in the
  tests alike (`config/vite/react.ts`). So no `useMemo` or `useCallback` by default.
  Add one for a cost (a canvas, text measured, every record read, a plan
  laid out or checked), or for a value whose identity an effect, a store or
  a context reads. It says which on the line above, after `Kept by hand:`,
  and lists exactly what it reads. A callback that a child's effect lists
  is read there through an effect event instead of being kept. What the
  compiler keeps, and by which values, a test reads from the compiled file
  (`tests/support/kept-on.mjs`): a list read only to find an item, or a value
  worked out beside JSX that reads the language, can be made again. [lint:
  `react/preserve-manual-memoization`; `memos.test.mjs` holds the files that
  keep one]
- Every component and hook compiles. The build and the tests stop on one the
  compiler cannot compile, with the line and the reason: write it in a shape
  the compiler takes. No function is left out with `'use no memo'` (a comment
  after the directive leaves it out all the same, and counts).
  [`compiler-opt-outs.test.mjs`, `test-loader.test.mjs`]
- The compiler keeps a value only between hook calls: a costly value read after
  a hook call is made after it. It keeps a lookup apart from what reads it only
  when it knows the reads change nothing: a `Map` or `Set` made in the
  component, read directly rather than through a function of the component's
  own. [`tests/unit/actual-state/kept-reads.test.mjs` reads the compiled cache
  checks of two such values]
- What a memo made, or a hook returned, is not changed afterwards: compiled,
  a `Map` or a list built inside a memo is made once and kept. A container
  that fills over time is state, a ref, or made whole by a function outside
  the component. A component is never called as a plain function: what a test
  wants to call directly is a plain function the component calls.
- A field of a form is one of the kit's fields (`TextField`, `NumberField`,
  `SelectField`, `TextAreaField`, `DateField`, `CountField`,
  `CheckboxField`). A day that is always set is a `DateField`: it keeps a
  day being typed and passes on only a full one, so the screen never checks
  the text itself. A control that cannot be one of them takes `plainInput`.
  The mouse wheel over a number field scrolls the page and never changes the
  number (`keepValueOnWheel`); the field keeps the focus.
  No field has text smaller than 16 px: an iPhone zooms in on one that
  has. A field's explanation and its error go in as
  `hint` and `error`: the field draws them under itself, is described by
  them and is marked invalid, so no screen writes `aria-describedby` or
  `aria-invalid` for them. A `CheckboxField` takes an `error` too, written
  under its label, and stays named by the label alone. A form that checks its own fields sets
  `noValidate`, gives each error to its field and, when it refuses a submit,
  calls `refuse` from `useInvalidFocus` (`shared/ui/focusFirstInvalid.ts`):
  focus goes to the first field in error, whose error the person is told;
  only when the app marked none, to the first field the browser would
  refuse (the two differ where the app snaps a size to its grid). Only what no single field explains
  is an `ErrorText` beside the button. A form whose fields carry their rules
  themselves (`required`, `min`, `max`, `step`), as the catalogue's do, is a
  `CheckedForm` with the `check` of `useFieldCheck`: its submit asks
  `check.passes()`, and each wrong field says why in the app's language, with
  no `error` prop of its own. A number that is taken at each key, with
  no submit, is a `LiveNumberField`: it keeps the text being typed, takes no text
  that is not a number yet, and shows and announces its error once the field is
  left and the press that left it has ended. An owner that keeps only good
  numbers says which it takes in `accepts`: one it does not take stays in the
  field as typed, marked invalid, until the field is left, and the owner never
  hears of it (`AmendmentAmountField`). A button that belongs to one field goes in as
  `after`. A number or a day that stands in a row, beside what names it, is the
  same field with `labelHidden`: its label is read out and not written, and its
  box is one step lower. Notes under a title that already names them are a
  `TextAreaField` with `labelHidden`, and a line of text among others in a
  list is one that is also `compact`: as tall as its text, where the usual box
  of four lines would be mostly empty. [`fields.test.mjs`, `number-wheel.test.mjs`, `date-field.test.mjs`,
  `live-number-field.test.mjs`]
- A select that offers a list of the app's values takes the list as `values`
  and its handler as `onChoose`, both or neither: the handler gets a value of
  the list, typed, and is not called for anything else, so no screen casts
  `event.target.value`. Where it also offers "any", the list starts with
  `''` (`['', ...workStatuses]`). A list of choices written by hand for a
  type's values is `everyValue<T>()([…])` (`shared/types/everyValue.ts`): the
  type checker refuses it with a value left out or one too many. Where a text
  must be one of a list anywhere else, `isOneOf(list, value)`
  (`shared/types/isOneOf.ts`) narrows it. A style
  object sets a CSS variable (`'--sheet-height'`) without a cast: React's
  style type knows `--name` (`src/css-variables.d.ts`). [`choice.test.mjs`,
  `fields-types.tsx`, `is-one-of.test.mjs`]
- A form that can lose what was typed registers its changes with
  `useFormLeave` (`shared/navigation/workspaceNavigationContext.ts`) and
  puts the ref it returns on its `<form>`. Leaving the screen, by a control
  of the app or the browser's Back, then asks to save, discard or stay, and
  so does the `Sheet` the form is drawn in when
  it is closed by Escape, a press outside, its X or the phone's back arrow.
  A sheet asks only about the forms inside it, and closes at once when none
  has changes. A form's own Cancel button closes without asking: the person
  chose it. A sheet also closes when the screen it is on is left, by Back or
  after the leave prompt, so its modal dialog never stays open inside a
  hidden screen (`ScreenShownScope`). [`sheet-leave.test.mjs`]
- A button that shows only an icon is the kit's `IconButton`: its `label`
  is required, and is the name a screen reader says and the tooltip, which
  adds the keys given in `shortcut`. A
  button whose action takes time gets `busy` while it runs and a
  `busyLabel` ("Saving…"): the kit's `Button` then cannot be pressed again,
  shows the label and announces it. A way to another page or section, and a
  small action inside a form, is the `Button` with `variant="link"`:
  underlined text in the colour of the text around it, as wide as its text;
  with `aria-current="page"` it is the open page, filled and bold. A button
  of a header or a toolbar that opens a panel says so with `open` (on `Button` and `CanvasControl`): it
  is announced as expanded and looks pressed, without `aria-pressed`, which is
  for a choice that is on. Each look
  of `Button` is one row of the table at the top of its file. A row of a
  list that is pressed as a whole is `ListRow`: a `title` and a line of
  `detail`, with `aria-current` and a `mark` in words on what is open now. A line that says what is
  happening or what was done is `StatusText`; with `alert` it says what went
  wrong. It stays in the page while it is empty (`empty:sr-only`, never
  `empty:hidden`), so its text is announced when it arrives: write
  `<StatusText>{saved && t(…)}</StatusText>`, not the line only once there is
  something to say. [`buttons.test.mjs`, `buttons-types.tsx`; `kit.test.mjs`
  refuses `empty:hidden`]
- What opens or moves after an awaited answer checks first that the person is
  still where they asked: `watchScreen()` (`shared/ui/screenInFront.ts`)
  before the wait, the check it returns after it. A button switched off
  during the wait loses the focus, in a browser: a `Sheet` gives it back by
  itself, and a panel whose controls go off together uses `useFocusKept`.
- A question asked before something that cannot be taken back is the kit's
  `ConfirmSheet`: an alert dialog whose title is the question and whose
  content says what the action does. The action comes first and the way
  back last; the way back says what is kept ("Keep garden") where there are
  such words, and "Cancel" otherwise. `onConfirm` returns a promise. The
  dialog runs it once at a time, shows `busyLabel` while it runs, and shows
  a rejection as the failure, so the caller keeps no busy flag and no error
  text: it closes the dialog when the action succeeded.
  [`confirm-sheet.test.mjs`]
- A side panel of a screen is the kit's `EditorSidebar`: a panel beside the
  screen on a wide window, a page on a phone. It is there while it is drawn;
  the screen that closes it stops drawing it. The bed inspector alone stays
  drawn while closed on a wide window, inside a hidden wrapper of its own,
  so that what was typed in it stays (`InspectorPanel`). A panel that
  must stay a panel on a phone uses `SidebarPanel`. Both ask first when a form
  inside has changes. A panel closes with "Close", whose spoken name adds the
  panel's title, and gives the focus back to what opened it, or to the drawing
  (`useFocusReturn`); on a phone the page has its Back. A form whose value
  changes under it, as with Undo, keeps a field that is still being typed
  (`followed` in `savedSizes.ts`). An action given to `requestLeave` may run
  after a save, in a later render: it reads what it needs then (`useLatest`),
  and closes a panel by name rather than toggling it. A screen that puts new
  content where the old was calls `scrollPanelTop(element)`, which shows the
  top of what scrolls around the element: the page, a sidebar, or a sheet
  that fills a phone. It does not find a sheet drawn as a panel. `Sheet` and
  the sidebar hand out no ref to the part of them that scrolls. A `Sheet`
  that shows several pages names the one shown in `page`, and starts each at
  its top with the focus on its title.
  [`sheet.test.mjs`, `sidebar.test.mjs`, `page-header.test.mjs`]
- A removal that can be taken back is not asked about: it happens at once
  and the screen shows the app's one Undo message with `useUndoMessage`
  (`shared/ui/undoMessages.ts`). `show` takes what was removed ("Bed
  removed"), how to take it back, and what gets the focus then. The screen
  calls `dismiss` when another change makes that Undo mean something else,
  and passes `visible` false while it is not shown: the message goes when
  its screen is left. In a list the focus goes to the item after the removed
  one, the one before it, or the Add button (`listItemFocus.ts`).
  The shell holds the message (`UndoToastHost`), and the `Sheet` opened last
  draws it, so it is never under a pop-up. [`undo-toast.test.mjs`]
- These parts are the one way to draw what they draw. A new file has no
  `<button>` outside the kit, no `<details>` outside `Disclosure`, no status
  or alert role on an element of its own (`<p>`, `<div>`, `<span>`…), no
  field whose class list sets 14 px text, and no save guard written by hand,
  which is a `finally`, or a promise's `.finally()`, that sets a pending
  flag back: that is `useSave`. A file that keeps a button, a `<details>` or
  a status line of its own is a named exception in the check, with its
  reason: a day of a month grid, a tab of the phone, an amber warning, a red
  bar. A new exception is a look agreed first. [`kit.test.mjs`]
- A page header that ends with the theme chip and the menu draws
  `shared/navigation/HeaderMenu.tsx`. Three place the two themselves: the
  sign-in shell, whose menu is optional; a phone's full sheet, whose menu
  comes from its scope; and the wide workspace header, which leaves the chip
  out on a narrow window, as the menu holds the themes.
- A component gets its data and its actions as props, or reads server data
  through a query hook. It does not import a repository: loading and saving
  follow [State](#state). [`server-reads.test.mjs`]

### State

Ask first what kind of value it is. Each kind below has one home, and only
interface state is placed by how far apart the components that read it are.

1. **Worked out, not stored.** A value that can be worked out from props,
   state or loaded data is not state: compute it while rendering. Keep the
   smallest fact, an id rather than the object, and pass one fact once.
   [lint: `react/set-state-in-effect`, `react/no-deriving-state-in-effects`]
2. **Server data is read through TanStack Query.** A copy of what the
   database owns is read with a query hook of its feature, keyed by what it
   asks for, which calls the repository. It is not copied into `useState`
   and not kept in a context. A reload keeps the last data on screen, and a
   hidden screen does not reload. Each kind of data has one reload policy,
   set once for all of its queries in `src/app/queryClient.ts`: garden data
   reloads on window focus when it is out of date; catalogue data does not;
   a photo is read once and kept while the app is open.
   An area's keys and queries live in its `api/queries.ts`, a photo's in
   `shared/photos/queries.ts`; a key starts
   with `garden`, `catalogue` or `photo`, and no query sets a retry, a fresh time or
   a focus rule of its own. No component file imports a repository, but
   `src/main.tsx`, which hands the app its account service, and no other
   file listens for window focus to reload. See
   [Loaded data](architecture.md#loaded-data).
   [`server-reads.test.mjs`, `queries.test.mjs`]
   - Today is not server data, and has one owner too: a part that shows
     today reads `useToday()` (`shared/hooks/useToday.ts`), the app's one
     clock. It moves at midnight, on window focus and when the page is shown
     again, and it looks once a minute, which catches a computer that slept
     through midnight and woke without telling the page. It is the one other
     file that listens for focus.
     [`today.test.mjs`, `server-reads.test.mjs`] A part does not call
     `localDay()` while it renders: the React Compiler may keep the answer, so
     the day would stay on yesterday. No check holds this. A request, or
     the handler of a press, works out the day when it runs.
3. **One way to save.** A save is a mutation: one at a time, with its own
   pending and error state, and a request id that stays the same while its
   arguments do. When it succeeds it marks the reads it changed as out of
   date; it does not patch copies by hand. `useSave`
   (`shared/hooks/useSave.ts`) is that mutation. It answers a press made
   while a save runs with "busy", which is not a success; it keeps the
   request ids a call asks for until the call succeeds, under the save's
   name and a key that is the arguments unless the caller names one, with
   the person's store rather than the screen, so a form closed after a lost
   answer and filled in again sends the same request, and signing out drops
   them; a refusal, which wrote nothing, drops them too (`mayHaveWritten`
   in `shared/errors/dataError.ts`); it holds the failure as a `DataError`, which the screen words while
   rendering; and it answers only once the reads it marked were read again,
   so the next save starts from the new version. A key names what the save
   sends, not the screen's copy of it: the target's id and version and the
   details, and the document where one is sent, because the database
   refuses an id sent again with other content. A form that keeps its own
   id, as Create garden does, asks for none. The garden workspace sends its
   changes (the dialogs, a plant outcome, a seedbed loss)
   one at a time through one `useSave`, so a press during any of them is
   answered "Another change is still being saved". The plan of a draft runs
   its requests one at a time through `usePlanRunner`, one `useSave` that
   asks for no ids; each save inside a run takes its ids from
   `sendWithKeptIds`, by the same rule, under a key made in the run, some
   from what it first reads again (an activity's version). A form drawn in
   both, or in several places of one (the care to do and the care put
   aside, the materials spread, the photos of work), keeps no save beside
   them: its own `useSave` holds
   its pending and failure, and sends through the save of the screen above
   it, `useSaveWork` (`features/records/hooks/workSaveScope.ts`), which the
   garden's page answers with a change of the workspace and the plan with a
   request of its runner. The open garden document
   is the exception: its session (`features/gardens/utils/GardenDocumentSession.ts`)
   saves every change it takes through its `GardenSaveQueue.ts`.
4. **A draft has one owner.** What a person is editing, a form or the open
   document, is the editor's own state: copied once from loaded data, reset
   with `key` when another thing opens, and saved through one path. Its copy
   as last saved lives in the same place, not beside it. While a save
   conflict is open, the editor accepts no edit; the camera still moves.
   Undo covers the document only.
5. **Where the person is lives in the address.** The garden, the page and the
   draft are read from and written to the URL by one navigation module,
   through the History API and `useSyncExternalStore`, so a reload, a link
   and the Back gesture bring them back. Session storage keeps only what a
   link should not carry. No other file calls `history.pushState` or reads
   `location`, `document.location` or `document.URL`. A move asked for while
   the module's own Back is on its way is made once that Back has arrived,
   and a move from an entry without an address of its own, as a note open
   on a phone, takes that entry's place. [`navigation.test.mjs`,
   `address-store.test.mjs`]
6. **Browser storage goes through one typed module per concern.** Its key
   names its owner, what it reads is checked, it is never read while
   rendering (the theme through `useSyncExternalStore`, the garden a tab had
   open when the gardens load), and it says when
   its keys are removed. The theme is the model (`shared/theme/theme.ts`).
   No other file names `localStorage` or `sessionStorage`.
   [`storage.test.mjs`]
7. **What lives outside React is read with `useSyncExternalStore`.** The
   session, a media query, the network, a save queue: one module with
   `subscribe` and `getSnapshot`, shared by every reader. No effect copies it
   into state. The session is the model (`shared/account/sessionStore.ts`):
   a component reads the signed-in user with `useSignedInUser()` and does not
   take it as a prop.
8. **Interface state stays as low as it can.** For one component, `useState`.
   For values that change together, or that several handlers change, one
   reducer with named events: a pure function, tested without rendering
   (the garden editor's view, `layout-editor/garden/utils/gardenView.ts`
   [`garden-view.test.mjs`]). An event that changes nothing gives the same
   state back. Where a request asks, once it is answered, how the screen
   stands by then, the hook that holds the reducer's state also keeps it in
   a ref, written only by the function that sends events, and offers it as
   a function (`now` of the workspace's `useWorkspaceModel`): it answers at
   once, and what is drawn still reads the state.
   Move state down again when one child is its only user.
   [lint: `react-budgets/max-use-state`]
9. **Lifted state has one owner.** The closest common parent owns it and
   passes down values and actions named for what they do, never a setter. A
   child does not copy its state up through a callback or an effect. Pass
   `children` or a slot so that layers that only forward drop out.
   [lint: `react-budgets/max-props`; `setters.test.mjs`]
10. **Context carries values that rarely change, or one screen's state and
    actions apart.** App-wide: the person, the language, the theme,
    services. For one screen: the provider sits at the top of the screen,
    state and actions are two contexts, actions keep their identity between
    renders, no setter is in either value, and each holds what its readers
    need. The hook that reads a screen's context throws when no provider is
    above it, and no component adds a fallback provider; a shared scope whose
    default means something (the language, a field prefix,
    `ScreenShownScope`) states it where the context is made. A frame may also share the
    values it is given with the parts placed inside it, through a context
    that only those parts read (`MonthGrid`, `monthGridContext.ts`): the
    screen then says each value once. A screen may likewise place around a
    drawing what may be changed on it, once, where the default means
    "nothing": `GardenCanvas` takes the garden and the selection, and is
    read-only unless `GardenEditingContext` around it says what moves, what
    opens and who hears of it.
11. **No store library without a measured need.** A store comes only where a
    profile shows readers rendering too often after the rules above. It is
    then scoped to that screen and reached through context.

Beside these:

- A ref is not state; see the rule on refs above.
- A press that asks another part to act is a call, not state: a value with
  a revision that an effect replays runs again when that part is drawn
  again. The camera handle (`features/canvas/utils/cameraHandle.ts`) is the
  model: the screen makes it and presses it, and the canvas attaches while it
  is drawn. [`camera-handle.test.mjs`]
- A load has one status, `'loading' | 'ready' | 'failed'`, with its data or
  its failure, not several flags. A save too (`GardenSaveStatus`): what
  follows from the failure, a conflict, is read from it (`conflicted`), not
  kept beside it. [`document-session.test.mjs`]
- State holds a message (`{ key, values }`), a message key or a failure, not
  translated text; the text is made while rendering. The garden view keeps
  a refused resize as a message, and the same refusal again changes
  nothing (`sameMessage`). [`garden-view.test.mjs`]
- A screen that is hidden is hidden in one place; nothing below it needs its
  own "am I visible" prop.
- The width of the window is asked with `usePhoneLayout()` or
  `useWideLayout()`. Both read `useMediaQuery` (`shared/hooks`), which keeps
  no answer of its own and one listener for each query, however many parts
  ask it, so all of them change in the same render. [`media-query.test.mjs`]

## Values

- **Text.** No sentence, label or option name is written outside the message
  files and the guide's content; logic passes a message key and the screen
  translates it. See
  [Text stays in the message files](localization.md#text-stays-in-the-message-files).
  [`text.test.mjs`, `messages.test.mjs`]
- **Sets of values.** A set is defined once, as an `as const` list with its
  type derived from the list, and a table gives each value its message. The
  list is in `src/domain`, in `shared` for a set of its own (`massUnits` in
  `shared/units`, the looks of the kit's `Button`), or beside the one screen
  that offers it (the activities calendar's `calendarScopes`). A value of a
  set is typed by the set, never `string`; a select hands one over through
  `values` and `onChoose` (see [React](#react)). No `enum`, no class of
  static members, and no literals written as a type: a type alias is never
  two or more string literals, three or more never stand in a type in place,
  and two do not stand where another type or list writes the same two. A part
  of a set is taken from it with `Extract` or `Exclude`. What is not a set
  stays as it is written: the keys that `Pick` and `Omit` name, the keys of
  messages, the states of a result written with what it holds
  (`'loading' | 'failed' | { user }`), and two values that one type alone
  writes for itself (`width?: 'full' | 'auto'`). See
  [A value names its message through a table](localization.md#a-value-names-its-message-through-a-table).
  [`value-sets.test.mjs`, `messages.test.mjs`]
- **Numbers.** Give a number with a meaning one name, with its unit, in the
  module of what it describes: the grid is `GRID_SIZE_CM` in
  `domain/layout/garden.ts`, beside the helpers that round to it. A single
  value is written in capitals; a list or a table is `camelCase`. There is no
  general `constants.ts`. In `src/domain` the linter refuses any other number
  than 0, 1, -1 and 2; a table of data states why its entries are exempt. A
  layout number used once in a component may stay inline. Limits the database
  also enforces are listed in [Limits](database.md#limits).
  [lint in `src/domain`: `no-magic-numbers`; `constants.test.mjs`]
- **Days.** A day is the text `YYYY-MM-DD`, and everything that reads, moves
  or writes one is in `shared/units/days.ts`. A day is shown with
  `formatDay(day, locale)`, a span with `formatDayRange`, a month with
  `formatMonth` and the day an instant falls on with `formatInstantDay`; no
  component builds an `Intl.DateTimeFormat` for a day. A day is moved with `addDays`,
  which answers `null` outside the years the app accepts, so the caller says
  what happens then; `addDaysOrLast` answers the last day instead, for an end
  that then stands for "no end". The first and last day are `FIRST_DAY` and
  `LAST_DAY`, and their months `FIRST_MONTH` and `LAST_MONTH`.
  The first day of a month is `monthStart(month)` from its text and
  `firstDayOfMonth(year, month)` from its numbers, and its last day is
  `lastDayOfMonth(year, month)`; no file writes `-01` after a month. The
  Monday of a day's week is `weekStart(day)`, and `isWeekendDay(day)` says
  whether a day is a Saturday or a Sunday.
  [`days.test.mjs`]
- **Lists.** Names or numbers said one after the other in a sentence are
  joined by `formatList(items, locale)` (`shared/i18n/lists.ts`), which ends
  the list as the language does ("1, 2, and 3", "1, 2 e 3"); no other file
  builds an `Intl.ListFormat`. The numbers of several areas are said with
  `areaNumberList(numbers, locale)`, lowest first. A title and the place of a
  work alone say them as runs, "2–4, 6", with `areaNumbers`, as the
  database keeps them. A saved text holds their mark, and is shown through
  `withAreaNumbers` ([Area numbers](areas.md#area-numbers)). A comma alone
  still joins what is not such a list: phrases that describe one thing (an
  area as a screen reader hears it, a day of the month calendar, when a care
  is due, how an area is planted), the plants of each turn after their total
  ("12 plants in 3 turns: 4, 4, 4"), the columns of a table in the report of
  a catalogue import, and the words a search reads. No check holds that a
  list is written with `formatList`; the page of the UI tests fails a test
  that draws the mark.
  [`list-format.test.mjs` for the one place; the functions:
  `lists.test.mjs`, `area-order.test.mjs`]
- **Sizes and weights.** A length is kept in centimetres and shown with
  `formatLength`, a width and a length with `formatSize`
  (`shared/units/length.ts`): in centimetres, or in metres from 10 m up, both
  sides in the same unit ("120 × 200 cm", "15 × 30 m"). The smallest and the
  largest of some lengths are shown with `formatLengthRange` ("30–35 cm"). A
  surface is shown with `formatArea`, the ground an amount is worked out
  from with `formatDosedArea`, which keeps a decimal from 1 m² up
  (`shared/units/area.ts`), seed and harvest with `formatGrams`,
  mulch and compost with `formatKilograms`, which keeps a decimal under 10 kg,
  and a weight kept in grams that is weighed out, as a material spread on the
  ground, with `formatMass` (`shared/units/mass.ts`): in grams under a
  kilogram, in kilograms from there ("490 g", "8.1 kg"). No component writes a
  unit after a raw number. [`length.test.mjs`, `area.test.mjs`, `mulch-estimates.test.mjs`]
- **Keys.** A key that names a thing by text is built by one function, and
  read back by its partner when it is read at all: `cropSelectionKey` and
  `selectionCropId` (a crop and its cultivar; the crop alone is read back),
  `pickerKey` and `parsePickerKey` (a picker's options
  and a suggestion's choice; a picker hands back the crop itself), `companionTargetKey` and `parseCompanionTargetKey` (a family, a crop or a cultivar of
  the catalogue, in the database's words), `areaKey` (an area of a bed),
  `plantedCropKey` (a crop choice put in an area), `plantPositionId` and
  `positionComponent` (a planted position; its crop of the pattern is read
  back), `lineKey`, `numberedLineKey` and `lineStep` (a line of work written
  from the plan; its step is read back), `photographedDay` (the final photos
  of a day, of the garden or of a bed), `gardenBedKey` and `parseGardenBedKey`
  (a bed among the beds of several gardens).
  Code that looks a thing up by such a key, compares two or reads one back
  uses these, and does not write the key with a template or cut it with
  `slice` or `split`, and a drawn list builds its React `key` with them too.
  No check holds this.
  [the functions: `identity-keys.test.mjs`, `catalogue-model.test.mjs`,
  `work-instructions.test.mjs`, `day-photo-places.test.mjs`]
- **Error codes.** A database code is named once, in
  `shared/supabase/errorCodes.ts`, and a repository maps the names to messages
  in one table. The names of tables and database functions stay literal in the
  repository that uses them. See [Error codes](database.md#error-codes).
  [`error-codes.test.mjs`, `database-surface.test.mjs`]
- **Failures.** A repository asks through the helpers of `shared/supabase`
  (`dataOf`, `resultOf`, `readOne`, `readAll`, `saveRow`, `call`) and throws
  only `DataError`. It does not read the client's `error` and does not throw
  a plain `Error` or a bare object. A screen shows what was thrown with
  `errorText`, and asks the error's `kind`, never its message key, when it
  must act on a failure. A lost connection, a change someone else made and an
  unknown answer have one text each: a table of words adds a row only to say
  more than that text does. See
  [Backend boundary](architecture.md#backend-boundary) and
  [Error codes](database.md#error-codes).
  [`backend-boundary.test.mjs`, `offline.test.mjs`]
- **Colours.** A colour written as a number lives in
  `shared/theme/canvasPalette.ts`. A class list that sets a colour and is
  needed in several places has one name: a component such as `Hint` or
  `ErrorText`, or a constant in `shared/ui/classNames.ts`. See
  [Writing colours in code](appearance.md#writing-colours-in-code).
  [`styling.test.mjs`]

## Comments

Names, types and units say what the code is, and these guides say how the app
works. A comment carries only what neither can. [`documentation.test.mjs`]

- Start every logic file with a header: one `/* … */` block that says what the
  module owns and its main rule, and `See docs/x.md, "Heading".` where a guide
  covers it. Logic files are the `.ts` files of `src`, the Edge Functions and
  the scripts; a test or a test helper that has a header writes it the same
  way. A component has no header. The header is a plain block, not `/** */`,
  so an editor never takes it for the description of the first function, and
  a blank line separates it from the code. [lint:
  `file-layout/header-comment`, which fixes it]
- Below the header, comment only what the name and the types cannot carry: a
  rule, a reason, a unit, a side effect, an error the caller must handle.
- Write `/** one sentence */` only where an editor shows it on hover: on an
  export, and on a member of a type, a class or an object (a prop, a field).
  Every other comment is `//`, private helpers and constants included.
  [lint: `file-layout/doc-comment`, which fixes it] No `@param`, no
  `@returns`: the types say both.
- In `src/shared/ui`, a prop whose effect its name does not show has such a
  sentence.
- A file or a heading that a comment names must exist. A file that moves takes
  its mentions with it.

## Code kept for old data

Code that only handles data the app cannot create and the database refuses is
deleted, not kept. When something has to stay for a while, mark it
`/** @deprecated reason. Remove when condition. */` and name its file in
[Follow-ups](follow-ups.md). [`documentation.test.mjs`]

## Tests

- A test file sits in the folder of what it needs to run, then of the app area
  it covers; see [Verify changes](architecture.md#verify-changes).
  [`test-layout.test.mjs`]
- A test checks one behaviour and its name says which. A new test starts from
  a prepared fixture rather than from the end of another scenario. An older
  test that joins several behaviours is cut at its natural steps when a change
  touches it, not all at once.
- A test compares what a person can see or a screen reader announces: a
  role, a label, `aria-pressed`, `disabled`, a labelled region. It does not
  check class names, walk the DOM tree or read attributes that exist only for
  tests; a class is checked only where it is the behaviour (`hidden`). Five
  marks are kept for the tests, where a region with a name would only add
  noise for a screen reader: `data-editor-mode`, `data-timeline-form`,
  `data-calendar-legend`, `data-selection-status` and
  `data-testid="bed-notice"`. No new one is added.
- A UI test finds a control by the label a person reads, so tests keep that
  text and are exempt from the text rule.
- A helper only one test file uses stays in that file. What the tests of one
  screen share is in `tests/support/ui/`, and fixtures used by more than one
  test file are in `tests/support/fixtures/`.
- When a rule is written as a test, add a second test that shows the check
  catching a violation ("the check catches …"), so a check that stopped
  looking fails.
- A bug fix is two commits. The first adds the test that shows the bug,
  marked `{ todo: 'red: …' }` (a browser test: `test.fail(true, 'red: …')`)
  so the suite stays green; the second removes
  `todo` and changes the code. A known bug that is not being fixed yet keeps
  its `todo` test, and an assertion never pins the wrong result.
- A new feature may come in one commit with its tests. A commit that changes
  what a person sees or what is saved, with no test, says so in an
  `Untested:` line of its message, with the reason; restructuring commits
  too. Frame timing is not backfilled with tests: lint guards it.
- A commit that deletes tests lists them in its message, each with the code
  it covered.
- Keep merge commits rather than squashing: a failing test and its fix stay
  two commits that can be read.
