# Planning and recording work

Use **Drafts** to edit named garden arrangements and **Garden** to inspect actual
state and scheduled activities. Garden opens on Today with the latest completed
state. Drafts autosave valid changes quietly; errors and invalid-field feedback
retain recovery controls. Page switching preserves the active draft, unapplied
fields and Undo. See [Garden and Drafts](history.md) for history and storage.

## Schedule a draft

Choose a named draft and open **Calendar → Plan draft**. Review the date, whole-garden or bed
scope, title, activity, notes, recap and checklist. The server captures the saved
draft at that exact revision. Planning keeps Drafts open. Later source edits or
deletion cannot change the frozen arrangement.

New activity is the default. Select a related pending activity in **Plan
destination** to explicitly replace that activity's snapshot with this draft.
Its reviewed instructions remain unless you edit or regenerate them. Unapplied
bed metadata uses Save/Discard/Stay; invalid area fields block planning.

Select the activity in the garden or bed Calendar, or follow its link from the draft picker, to inspect
the frozen arrangement read-only. **Edit planned activity** changes date, metadata
and checklist without replacing the snapshot. **Cancel planned activity** asks
for confirmation and creates no completed record. Cancelled activities remain
visible on their date. To change an arrangement, edit its source draft or make
**New draft from planned arrangement**, then explicitly update/create a plan.

## Work instructions and completion

New plans generate editable recaps and checklists from the reviewed draft.
Planting uses saved counts, components and broadcast quantities; mulch uses saved
layers. Care and harvest instructions ask the user to assess what is needed.
Changing scope retains manual instructions; Generate explicitly replaces them
from the reviewed draft. Generated sentences currently use English. The editor calendar, activity forms and checklist controls support Italian.

Checking instructions records progress without completing the activity. After
implementing a scheduled arrangement, select it in Calendar and choose **Record done**.
Review the actual completion date and notes and explicitly confirm. The task's
title and checked state are retained. Completion uses the frozen snapshot,
independently of further source-draft edits. The named draft remains available.

Whole-garden completion captures the full arrangement. Bed completion merges only
its target into the recorded state at that date. Overlapping/invalid physical
scenes reject the transaction and leave the task pending. Retry identities prevent
duplicate history. A draft can also be recorded directly through **Record this draft without scheduling** in the draft picker, with scope/date/title/notes and confirmation.
Older metadata-only tasks require an explicit named-draft attachment, preserving
their reviewed instructions. Planning alone never creates completed history.

## Inspect and edit

Open Calendar from the bottom toolbar in Garden or a draft editor. It sits
beside the drawing on desktop and below it on phones. Choosing an activity or
date in the draft editor previews the selected version in place. **Go to
draft** restores the editable drawing. Select **Calendar** again to restore the previous controls. In Bed, Calendar shows that bed’s activities and whole-garden
work. **Open full calendar** provides Work and Seasonal guidance.

**Show month grid** reveals the month picker. The activities list follows the selected date, and its filters apply to the list and the month markers. Select a planned
activity to see its frozen arrangement. Today shows the actual state as of
today. Linked completions appear once and overdue status follows the local date.

Garden's inspection canvases allow bed/area selection, focus, pan/zoom, mulch and
summaries, with no layout mutations. **Correct record** opens the Drafts editor in
explicit correction mode. Save correction changes only that record; Cancel
requires confirmation for local changes. Later records and drafts stay unchanged.

On Drafts, select an area and **Focus area**, or double-click it on desktop, to
zoom within the bed. Wheel/pinch zoom follows the pointer/fingers; Pan moves the
view; Fit bed restores it. Camera changes create no saves or Undo entries.
The bed editor keeps its settings panel visible on the right on desktop. Phone
controls remain collapsible and retain unapplied fields when hidden. Other
workspace actions use the original centered desktop dialogs and phone sheets. Advice
keeps suggestions separate from editable areas and bed settings. The 5 cm grid,
measurements, clearances, patterns and mulch remain unchanged. Localized display
text never rewrites canonical catalogue snapshots.

## Database rollout

Migrations 040/041 are live and verified as of 24 November 2026. The old working
document was preserved as an ordinary named draft. Garden identity settings stay
separate from layout editing. Owners and shared editors use version-checked RPCs;
anonymous/outsider access and direct draft/task/history writes are denied.
Historical corrections/deletions retain recovery copies. The frontend has not
been deployed to hosting as part of this work.
