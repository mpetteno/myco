# What Myco calculates and saves

**Crop ideas are calculated as you use the editor.** The browser loads shared
catalogue and calendar references and the garden’s recorded history, then ranks
choices for the current draft area and the season asked about. Myco saves the resulting
planting edit if you apply a choice. The ranked list, its reasons and the chosen
season are temporary. See [Advice](suggestions.md) for the calculation and refresh
rules.

## Drafts, planning and Actual state

| What you do | What happens and where it lives |
| --- | --- |
| Create a garden or edit its settings | The garden’s identity, initial dimensions, name and location live in Supabase. Use **Garden size** in a named draft to resize the editable layout. That size belongs to the draft. |
| Edit a draft layout | Valid changes to size, beds, areas, crop and cultivar choices, row patterns, broadcast sowing, mulch and draft seedbed data autosave to the named draft. The document captures catalogue references and measurements used by the layout. |
| Preview, navigate, copy or undo | Camera, selection, open panels, unfinished fields, the editor clipboard and Undo/Redo history live in the open workspace. A valid pasted layout or a layout restored by Undo/Redo saves like any other draft edit. Geometry previews, counts, quantities and summaries are calculated for the layout on screen. |
| Open **Plan draft** | The server reviews the saved draft against recorded state and existing work. The app builds the proposals and derives timing and readiness from catalogue rules and available evidence. Opening the review creates no calendar activities. |
| Use **Save draft changes** or **Save and leave** in Plan | Unscheduled dates, instructions and planner rows are saved to Supabase with the draft, so every member of the garden sees them on any device; saving needs a connection. If you also confirm a removal that changes the draft layout or seedbed, that draft change saves first. If someone else saved the plan or its draft since you opened it, your rows are not written, and **Reload plan** shows theirs with what you typed on top. |
| Use **Schedule** or **Schedule activities** | The database saves the selected work, dates and instructions, plus the frozen draft context and changes to apply. Other authorized users can read those activities. Subsequent draft edits leave scheduled work tied to its reviewed revision. |
| Edit, check off, cancel or take back an activity | Editing or checking off instructions saves the activity’s details or progress. Cancelling leaves a cancelled calendar entry. **Move back to draft** takes draft work off the calendar and returns its review details to the rows saved with the draft. |
| Use **Record done** or record the draft directly | **Record done** saves one completed activity and its applicable dated layout or seedbed changes, from the draft planner or the activities calendar. Recording the whole draft, from the list of drafts, saves a dated record of its layout and no activity. |
| Record a picking, final harvest or plant loss | Confirmation saves the occurrence date, selected occupied positions, crop counts and any harvest weights. A final harvest clears the positions in the current recorded layout. A plant marked dead or at the end of its cycle stays where it stands, marked, until a draft removes it as work ([Spent plants](areas.md#spent-plants)). Statistics are calculated from saved outcome, seedbed and transplant records. |
| Rename a bed in Actual state | The new name replaces the old one on every recorded day, in the drafts, in planned and completed work and in the seedbed’s history. It makes no activity and no record. See [Rename a bed](actual-state.md#rename-a-bed). |
| Browse, correct or delete history | Browsing selects the effective recorded layout or a frozen activity snapshot. Correction edits stay in memory until **Save correction** writes the selected record with revision checking. Deletion soft-deletes that record. Later records and frozen plans retain their own snapshots. |
| Undo a completed activity | The activity's work leaves its record's day and every later record, its photos and completion note are deleted, and the work is to do again. Work that later work depends on is not undone. See [Undo an activity](activities.md#undo-an-activity). |

See [Saved gardens](saved-gardens.md), [Actual state and Drafts](actual-state.md), and
[Planning and recording work](activities.md) for the controls and recovery flows.

## Other workflows

| Feature | What is calculated or saved |
| --- | --- |
| Seedbed | Draft links and manual sowing counts save with the draft. The app derives linked demand from area plant counts and computes recorded balances from dated sowing, home-grown transplant, loss and discard events. Completing a home-grown batch saves its confirmed positions and seedbed deductions together. Seedbed advice is calculated from regional references. |
| Calendar and harvest guidance | Activities reads saved activities and history. **In harvest season** is calculated from recorded crops and catalogue windows. **Seasonal guidance** is a view of recurring catalogue windows. Browsing dates or filters creates no activity. |
| Care after planting | **Care to do** is calculated in the browser from the crops recorded as planted, the care rules of the catalogue, the care activities done or planned and the care the garden put aside. It is never saved, and browsing it creates no activity. **Done**, **Schedule** and **Record done** save care activities, one for each bed (`garden_activities.care` names the rule, the crops and the areas); **Skip** and **Do not follow** save a mark in `garden_care_marks`. The care of the planting day is a line of the planting work, saved with it when it is scheduled. [Care to do](activities.md#care-to-do) |
| Base dressing | The planner derives the amounts from crop guidance, material rates, the footprint of each area and what was spread before. Only the choices and lines a person changes are saved with the draft (`amendments` of its row). Scheduling freezes the lines in `garden_activities.amendments` with the numbers and the ground of their areas; completion copies them, or what was really spread, to `completed_amendments`, which `save_garden_amendments` corrects later. The history of the ground is read from these. |
| External calendar | The garden owner saves one subscription and its filters in Supabase. The feed is generated from saved work when requested. Google or Apple controls when its copy refreshes. [Calendar sync](activities.md#calendar-sync) |
| Photos of work | A photo is saved with the work it records, or later on its own, and is changed or taken away without changing the work. [Photos](activities.md#photos) |
| Notes and composters | Notes save as dated garden observations with their target and label. Note photos use private object storage. Deleting a note keeps only its id and garden, so a retried save cannot bring it back. Composters are part of the layout: a draft changes them, and its completed work records them. Fill readings save as separate dated observations. |
| Catalogues | Administrator edits save shared reference rows, including crop and cultivar guidance, relationship rules, seed mixtures, calendars, mulch and products. Translations and photo attachments have their own saves. Existing plans retain captured references and measurements. Display labels can use current translations. |
| Export and import of a garden | **Export garden** saves the open draft and downloads the garden with its photos as a file; the garden itself is not changed. **Import garden** makes a new garden from such a file, in one step or not at all. [Moving a garden](saved-gardens.md#moving-a-garden) |
| Sharing | The owner grants or revokes access in Supabase. Shared editors work on the same saved drafts and activities. Another editor’s changes load when the garden is opened again, and its lists are read again when the window gets its focus back once they are a minute old. Version checks protect against stale saves. |
| Account and interface | Supabase Auth manages the account and interface-language preference. This browser retains the sign-in session. The theme is stored in this browser and follows the device setting until you choose a theme, and again after **Same as device**. |

See the [documentation index](README.md) for the feature guides and
[Architecture](architecture.md#persistence-and-state-ownership) for implementation
details.

## Reloads and other devices

Once a database save succeeds, the saved data can be loaded on another device
with the appropriate account access. Theme preferences are specific to the
browser. After a reload the address brings
back the garden, the screen (gardens, catalogue or calendar), the page and the
saved draft.
Closing or reloading can lose pending edits, previews and Undo/Redo history
held in memory. Autosave requires a working connection, and an open editor
can retain pending changes after a failed save.
Use its retry or reload controls as appropriate. See
[Autosave and access](saved-gardens.md#autosave-and-access).
