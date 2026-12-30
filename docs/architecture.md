# Architecture

The garden has three independent kinds of state. **Drafts** are editable
arrangements, **scheduled activities** are reviewed changes frozen against a
draft revision, and **records** store the actual arrangement of the garden
after work on specific dates. Keep these boundaries when changing persistence
or navigation. [Database](database.md) lists the tables and functions behind
each kind.

## Follow the code

The code is laid out like the app. Each area of the app has a folder in
`src/features` with its screens, hooks and repositories, and the rules about
what it saves are in `src/domain`. Paths below are from `src/`. How code is
written, and what checks it, is in [Code style](code-style.md).

Four screens are larger than the others: the garden workspace, Actual state, the
layout editor and the plan of a draft. The component of each draws what one hook
returns, and that hook puts smaller ones together around a reducer of named
events. To follow one of them, open its component, then that hook, then the
reducer. The table names them, and the hooks of the other screens.

| Area of the app | Screens start at | Rules and saved data | Backend access |
| --- | --- | --- | --- |
| Startup and account | `main.tsx` mounts `app/App.tsx` inside `app/shell/AppProviders.tsx`, under `features/account/components/AuthServiceProvider.tsx`, which supplies the account service `main.tsx` picks (`supabaseAuth`) and the one session built from it (`shared/account/sessionStore.ts`). `App.tsx` reads the session with `useSession()` and shows sign-in, a password change or the gardens. Any screen reads the signed-in user with `useSignedInUser()` (`shared/account/SessionProvider.tsx`); no component takes the user as a prop. `features/account/components/CardScreen.tsx` is the frame of the sign-in screens. | `shared/account/appUser.ts` | `features/account/api/authRepository.ts`, behind `features/account/types/authPort.ts` |
| Gardens and navigation | `app/shell/AppShell.tsx` shows the open garden, the garden picker or the catalogue. `app/shell/useWorkspaceDestination.ts` reads which screen is open from the address, gives the way back from it, and holds what the garden list shows (`openList`, `closeList`; the shell opens it on the form for a new garden while there is none). `features/gardens/hooks/useGardens.ts` holds the gardens and the open one, and `features/gardens/components/GardensPicker.tsx` lists them in a sheet of its own, with the save that opens one and the save that makes one, and one line under them for the last failure there. The shell hands the garden's workspace its actions as one value (`ShellActions`) and the full calendar's frame as another. `features/gardens/utils/workspaceSession.ts` remembers the open garden in the tab. `shared/navigation` holds the address (see "Addresses") and provides the menu and contextual Back. `features/gardens/hooks/useGardenExport.ts` exports a garden to a file and `useGardenImport.ts` imports one ([Moving a garden](saved-gardens.md#moving-a-garden)). | `domain/gardens` | `features/gardens/api/gardenRepository.ts`, `sharingRepository.ts`, `gardenTransferRepository.ts`. `features/gardens/utils/GardenDocumentSession.ts` holds a garden editor's document, its Undo history and its `GardenSaveQueue.ts`, which sends the saves one at a time. |
| Garden workspace | `features/garden-workspace/components/GardenWorkspacePage.tsx` switches between Actual state and Drafts and draws what they share. Its screens are in `components/screens/`: `WorkspaceActualState.tsx` with `WorkspaceActualStateCalendar.tsx`, `WorkspaceDrafts.tsx` with `WorkspaceDraftEditor.tsx` and `WorkspaceCorrectionEditor.tsx`, `WorkspaceFullCalendar.tsx` with `FullCalendarOverlay.tsx`, `WorkspaceDraftPlan.tsx`. `components/header/WorkspacePageHeader.tsx` is the header of every garden screen: `hooks/useWorkspaceHeader.ts` works out its view (title, line under it, way back, controls) from the page and what the screen asks, and `PhoneWorkspaceHeader.tsx` or `WideWorkspaceHeader.tsx` places it; a bed opened from a phone's recap is the phone layout without controls. On a phone, `components/phone/WorkspacePhoneRecap.tsx` shows `PhoneGardenWorkspace.tsx`, with Recap, Activities and Notes: the tabs of the first two are frames (`PhoneRecapTab.tsx`, `PhoneAgendaTab.tsx`) and the phone workspace places their parts inside; `hooks/usePhoneNavigation.ts` holds its tab and what is open over it. Where the workspace stands (the page, the view of Actual state, the day it shows, the open draft as it was opened and as it was last saved, the bed it opens on, the correction and whether it has changes, the notes panel, the open dialog, the phone's screen) is one model, `utils/workspaceModel.ts`: a reducer of named events that the moves and the screens send (`send`), with what each screen shows (`shown`) and the parts of its address (`addressParts`: the page, the view and the open draft). What a move does before it goes is `leaveSteps`, in `utils/leaveSteps.ts`. Their tests are in `tests/unit/garden-workspace/`. `hooks/useWorkspaceController.ts` puts together the hooks that hold the workspace's state (`useWorkspaceModel.ts`, which keeps the model and answers at once what it is after an event (`now`), for a request that asks, once it is answered, whether the draft it saved is still the open one; it also holds the two things of the model that talk to the browser, the question before a tab closes on a changed correction and the focus given back when the notes close; `useWorkspaceData.ts`, which reads the garden's work, seedbed and garden as last recorded from the store and offers the saves named updates of them, `useDraftList.ts`, the list of drafts, `useWorkspaceRequests.ts`, which sends the workspace's changes one at a time, `useFullCalendar.ts`, the full calendar and the entry chosen in it), the steps every action is made of (`useWorkspaceSteps.ts`), the actions (`useActualStateMoves.ts`, `useWorkspaceMoves.ts`, `useWorkspaceRefresh.ts`, whose `refresh(mode)` reads the data again and says what becomes of the day shown, `useDraftChoice.ts`, `useCorrectionFlow.ts`, `useActionSubmit.ts` with `useDraftSubmits.ts` and `useRecordSubmits.ts`, `useWorkspaceSaves.ts`, and `useWorkspaceWorkSave.ts`, the workspace's save as the page offers it to the forms of recorded work under it through `features/records/hooks/workSaveScope.ts`) and what each screen shows (`useWorkspaceDisplay.ts`); `useEditorReturn.ts` tells the shell which editor Back from the calendar or the catalogue returns to. Their shared types are in `types/workspaceTypes.ts`. The steps, the actions and `useWorkspaceDisplay.ts` each take a type of their own, `Parts`, so each file says what it reads: the steps' is picked from the state's type, and the controller hands them the state; the others' from the state's and the steps' types, and the controller hands each the same value of both. The controller gives `GardenWorkspacePage.tsx` three values: what the page draws itself (`page`: the notes and the discard sheet), the values of its screens (`screens`) and the page the headers read (`header`, which also holds the notices: the error banner the page draws on a wide screen, and the prompt to choose a draft to plan in). Every screen reads a value of its own, in up to four parts (`model`, `shown`, `data`, `commands`), typed in `types/workspaceScreens.ts` (Actual state, the phone's screens, the full calendar, the planner alone, the open dialog and the page) and `types/draftScreens.ts` (the list of drafts, the two editors and a phone's sheet of draft actions), and built from the workspace's parts in `utils/workspaceScreens.ts` (the page, its headers and the list of every screen's values), `utils/recordedScreens.ts` (Actual state and the phone's recap), `utils/workScreens.ts` (the full calendar and the dialog of a change) and `utils/draftScreens.ts`, where the model's raw events become commands named for what they do. What a screen hands to another feature's page (Actual state and its calendar, the list of drafts, the two editors, the full calendar and the dialogs) is built from that value beside it, in the shapes that page declares: `utils/actualStateProps.ts`, `utils/draftProps.ts` and `utils/dialogProps.ts`; what is drawn (a header, a panel) is handed to the builder as an argument. A larger screen's data and commands are named types, as the props budget counts the members of a part typed in place; the planner's heading is a part of its own, as the React Compiler takes an object a ref is read from for a ref. The day Actual state shows is read through `hooks/useDayRead.ts`, which the moves of Actual state own: only the newest read's answer shows, and a save asks it whether the day moved on since the save started. It, the refresh and the following of new work each keep one count of `utils/newestOnly.ts`, which tells the newest of several runs from the older ones. Everything drawn takes its day from `shared/hooks/useToday.ts`, and a request works the day out when it starts; whether a record is the latest compares its id and version (`sameRecord`, `domain/records/records.ts`). The four screens that draw a header (Actual state, the drafts list and the two editors) hand it `header` (`HeaderPage` in `types/workspaceHeader.ts`: data, commands and the notices, which `WorkspaceError.tsx` and `ChooseDraftPrompt.tsx` draw). The page provides the menu's way to the calendar, after the workspace's own steps, through `shared/navigation/CalendarOpenerScope.ts`. It provides the menu's Today's work the same way (`shared/navigation/TodaysWorkOpenerScope.ts`): `components/TodaysWork.tsx` draws the overdue activities, today's and the care to do over the garden's page. `hooks/useOpenDraftFollows.ts` reads the open draft again once work recorded in the garden has moved it a version on, and opens it on the bed its editor had open. What the care to do is worked out from, the garden as last recorded and its activities, is built once for the workspace's own screens (`utils/screenGardens.ts`); the planner's cards, which show the care of one planting, follow the store's copies of the work and of the latest record themselves (`features/calendar/hooks/useCareGarden.ts`), so they are drawn again when those change and not when the workspace does. `components/renderAreaCare.tsx` draws the care of an area for Actual state, which takes it as a function. | | The hooks call the repositories of the areas below. `useWorkspaceSaves.ts` saves the open draft. |
| Actual state | `features/actual-state/components/ActualStatePage.tsx` displays recorded or frozen snapshots. `features/actual-state/hooks/useActualStatePage.ts` builds what it shows in one render: its panels (the open panel, the selection, whether the garden pans, the bed's tool and the rest) are one state held in `useReducer` with `utils/actualStatePanels.ts`, a reducer of named events whose tests are in `tests/unit/actual-state/`. Another record, kind of state, day or view, or a composter opened from the phone's recap, starts the panel, the selection, the pan and the seedbed crop afresh; the bed's tool and its note area start afresh with another bed, area or record. `utils/actualStateCommands.ts` names what the page does: each command sends the panels' events, calls the page's props or both, and none hands out a setter; the camera's moves go through the page's camera handle, which the commands carry. The page returns two values, what it shows (`ActualStateShown`, typed in `types/actualStatePage.ts` with its props) and what it does (`ActualStateCommands`), and puts them in the two contexts of `hooks/actualStateContext.ts`, whose readers (`useActualStateShown`, `useActualStateCommands`) throw without a page above; each part reads what it draws. `GardenChangeDialog.tsx` is the dialog that copies, renames, records or removes a draft, marks planned work done, revises or cancels it, and corrects or deletes a record. `PlantOutcomeForm.tsx` records a harvest, a picking or a plant's death. Both save through `useSave`, the failure a value worded while drawing. What the dialog's check refuses comes from `utils/changeSubmission.ts` with the field it is about (`utils/changeProblems.ts`; the domain's checks of an activity and of a record answer with the field themselves): that field says it, and only what no single field explains is said above the fields. The page and the calendar's preview (`ShownStatePreview.tsx`) draw a day through one read-only body, `ShownStateBody.tsx`, fed by `utils/actualStateFocus.ts` (`actualStateWork`): completed work, a planned sowing's seedbed lines (`plannedSowing` in `utils/shownState.ts` tells one apart; the page draws them in its seedbed view only), what a transplant placed, a planned transplant's positions, the bed or the garden, or why nothing can be drawn (`missingMessage`); each fills the slots, the bed, the garden and the page's frame for the missing message, with its own. A recorded bed is one core, `hooks/useRecordedBed.ts` (the camera, the plan and its plants, the picked area's details), and two shells: the page's `ShownBed.tsx` with its outcome mode and its panel, and the preview's `ReadOnlyBed.tsx` with the area aside. The outcome mode is `hooks/usePlantOutcome.ts` over the reducer of `utils/plantOutcome.ts`, which hands out actions, not setters. `GardenCalendar.tsx` is the calendar panel beside the drawing: the version shown, the day's work, the agenda, the care to do and the crops in harvest season. `features/actual-state/hooks/useGardenCalendar.ts` works out what its parts show. A day shows the garden with all the work done by then, and `CalendarJumps.tsx` goes to the dates with activities on either side. `AddActivityDialog.tsx` adds care or other work that no draft holds, planned or already done, and says what it refuses at the field in the same way, and `RenameBed.tsx` renames a recorded bed. `utils/outcomePlants.ts` says which plants of a recorded bed can be given an outcome: a dead plant stands, marked, until work takes it out. | `domain/records`: `plantOutcomes.ts` resolves occupied positions and adds up dated statistics. | The repositories of `features/records`, in the row below. |
| Records | No screen of its own: every area that shows or changes drafts, activities or records reads and writes them here. `features/records/components/EntryPhotos.tsx` shows and changes the photos of work done in both calendars, as `features/calendar/components/DayPhotos.tsx` does the final photos of a day, and `RecordingPhotosField.tsx` is the photos in the forms that record work ([Photos](activities.md#photos)). `hooks/useWorkPhotos.ts` reads the photos of work done and holds the form that changes them (`WorkPhotoSheet.tsx`), and `useRecordingPhotos.ts` uploads the photos chosen while work is recorded, sends their paths with the recording and names the garden's photos for the `marks` of the form's save. `hooks/workSaveScope.ts` is the save of the screen a form of recorded work is drawn in (`useSaveWork`): the photos of work here, and the care and the materials spread of the calendar, are sent through it, by the garden's page as a change of the workspace and by the plan of a draft through its runner, so none of them saves beside its screen. `UndoActivityDialog.tsx` asks before a completed activity is undone, for the workspace and the planner alike, whose saves undo it. | `domain/records`, `domain/activities`; `domain/calendar/workPhotos.ts` says what photos are of: an activity done, a record no activity stands for, or a day of work. | `features/records/api`: `recordRepository.ts` reads records and `recordCorrectionRepository.ts` corrects and deletes them; `bedRenameRepository.ts` renames a bed; `draftRepository.ts` reads and saves drafts; `activityRepository.ts` reads activities and calls the functions that schedule, revise, cancel and complete them: a completion answers the activity and the record it made, so the workspace shows that record without reading it again; it also adds work that no draft holds and corrects the materials spread by work already done; `completedActivityRepository.ts` changes an activity once it is done: it undoes it, or divides a completed planting into turns; `workPhotoRepository.ts` reads the photos of a garden's work and of its days, uploads one and changes those of work done earlier; `activityListRepository.ts` reads an activity's row and the work of several gardens for the calendars, in one pass, each activity with the draft it came from and the plants its transplant set; `recordingRepository.ts` records drafts and plant outcomes. A correction starts from the record itself: its id, version and kind. Every row is read by column (`shared/supabase/rows.ts`): a stored list or object, such as a work list, an activity's changes, a cut, a transplant batch or a draft's plan rows, is checked by its shape in `domain/activities`, and a seedbed plan in `domain/seedbed`; a draft's document and a snapshot by the shape of a garden document (`validDocumentShape`); a record's scene is validated whole. The draft review alone is taken whole, as the database composes it. A retry of a completion answered after its record was deleted shows the work done. `activityErrors.ts`, `recordErrors.ts`, `activityListErrors.ts` and `workPhotoErrors.ts` turn refusal codes into errors. `queries.ts` holds the keys and the queries of a garden's history, which `hooks/useGardenRecords.ts` reads, of its work and its latest record, which the workspace reads, and of the photos of its work and the areas of an activity's bed (see "Loaded data"). |
| Drafts | `features/drafts/components/GardenDraftPage.tsx` shows the list of drafts (`DraftList.tsx`), or the editor of the chosen draft, both passed in by the workspace's `WorkspaceDrafts.tsx`. `MissedAreas.tsx` names what found no room in a draft that followed an earlier draft or the garden. | `domain/gardens/gardenDocument.ts` | `features/records/api/draftRepository.ts` |
| Layout editor | `features/layout-editor/garden/components/GardenEditor.tsx` draws what `features/layout-editor/garden/hooks/useGardenEditor.ts` returns. That hook puts together `useGardenDocument.ts` (the document, its Undo and its save), the view reducer `garden/utils/gardenView.ts` (the selection, the open panel, the bed open, the resize, the pan and the advice panel's selection, as named events) with `gardenViewActions.ts` (the actions that change the layout too, Undo and Redo, removing a bed and taking it back, and those that read it to name the event: selecting, which tells a bed from a composter, and opening a bed, which keeps a correction to its bed), and `useGardenSignOutCheck.ts`. It builds once what several parts read: the saved garden, the selected bed, the advice planning value, and what the drawing may change (`garden/utils/editorDrawing.ts`), which `GardenEditorCanvas.tsx` places around `GardenCanvas.tsx` (`garden/hooks/GardenEditingContext.ts`); Actual state does the same for its drawing, and a drawing with nothing around it is read-only. `GardenCanvas.tsx` draws the beds and the composters over the ground of `GardenCanvasStage.tsx` (the grid and the border, as the camera shows them); its keys are in `garden/utils/gardenCanvasKeyboard.ts` and what it says of itself to a screen reader in `gardenCanvasText.ts`. `garden/types/gardenEditorHost.ts` says what the editor is opened for: a draft (its settings, advice and the bed to open) or the correction of a record (the bed it is limited to, its two actions and Reload). A draft's editor tells the workspace each status of the save, and the workspace words a failure while the editor is not shown. The editor always sits under the header of the workspace screen that opens it. With a bed open, `GardenBedEditor.tsx` shows `features/layout-editor/bed/components/BedPage.tsx`. It draws what `features/layout-editor/bed/hooks/useBedPage.ts` returns, which puts together the editor, the side panel and the shortcuts. The plan and Undo are in `bed/hooks/useBedEditor.ts`, which runs the editing core's reducer `bed/utils/bedPlanState.ts` (the plan with its Undo, the plan last saved, the selected area, the area with handles and the action error), saves each new plan in the action that makes it, and puts together `useAreaChanges.ts` and `useBedLeave.ts`. `useBedPageTools.ts` runs the side panel's reducer `bed/utils/bedPanel.ts`, which picks the tool the inspector shows. The garden editor asks the bed page whether its plan is unsaved through a handle (`bed/types/bedPage.ts`), and passes the question on to the workspace through its bridge. `area`, `planting` and `mulch` hold the panels of a selected area, and `drawing` what the garden canvas draws of a bed: its shape, label, resize handles and guides; `area/components/AreaPlanCanvas.tsx` draws a bed's areas, edited or read-only, and a read-only caller passes no edit handler. The camera, its controls and the garden's viewport are in `features/canvas`, which the layout editor, Actual state and the composters draw with and which imports no other area. A screen with camera controls makes one camera handle (`canvas/hooks/useCameraControls.ts`) and its controls press it; the canvas drawn attaches to it and carries out each move, so a canvas drawn again starts fitted and no move is kept for it. Garden settings (`garden/components/GardenSettingsPanel.tsx`) shows in Actual state, in the garden editor of a draft and in the phone recap; each of these calls `garden/hooks/useSettingsSave.ts` and hands it to the panel, so its pending save holds that screen back. The bed's own drawing says what grows in each area just outside the bed (`area/components/BedAreaNames.tsx`, placed by `area/utils/areaNamePlaces.ts` and fitted to their room by `fittedAreaName.ts`), and the garden's drawing names each bed outside it (`drawing/utils/bedNamePlaces.ts`); `domain/catalogue/areaPlantNames.ts` gives the names. Several areas are changed together: `bed/hooks/useChosenTogether.ts` holds the areas chosen on the drawing or in a list (`bed/components/inspector/ChosenAreasField.tsx`) and what was entered for them, and `SharedMulch.tsx`, `SharedTurns.tsx`, `SharedClearing.tsx` and `SharedReplanting.tsx`, beside it, are the forms that mulch them, plant them in turns, clear them and plant their empty places again. `bed/hooks/useLockedPlants.ts` holds the areas whose plants stay in place while they are resized. How each crop of a row area goes in, transplanted or sown in place, is read from the draft's seedbed by `bed/utils/bedCropMethods.ts` and reaches the fields of an area through `planting/hooks/CropMethodsContext.ts`. A bed's new name is saved by `garden/hooks/useBedRename.ts`, from `garden/components/BedNameSheet.tsx` and from the **Name** of the bed's settings (`bed/components/inspector/BedForm.tsx`); `garden/utils/bedNaming.ts` says where a bed of a draft takes it. | `domain/layout`: geometry in cm and the rules of beds, areas, planting and mulch. `areaOrder.ts` gives the areas their numbers, `succession.ts` the turns of an area planted a part at a time, `plantLimit.ts` the plants an area keeps under its maximum and `lockedPlants.ts` a resize that leaves the plants in place; `spentPlants.ts`, `emptyPlaces.ts` and `standingPlants.ts` say what became of the plants of a row area. `domain/seedbed/cropMethods.ts` says how each crop goes in, and `domain/gardens/bedRename.ts` writes a bed's new name in the documents a page holds open. | The save that the page above passes in, through `features/gardens/utils/GardenDocumentSession.ts`. |
| Work planning | `features/planning/components/DraftPlanPage.tsx` reads the review of a draft and its saved rows. It shows the plan with `DraftPlanEditor.tsx`, or `RecordedPlan.tsx` once the draft is recorded. `features/planning/hooks/useDraftPlanController.ts` puts together the hooks that hold the plan's state (`usePlanModel.ts`, which keeps the plan in `useReducer` with `utils/planReducer.ts`: a reducer of named events, the edits the person makes and the answers of the requests, over the model typed in `types/planModel.ts`, and `usePlanCards.ts`, what each card shows), run its requests (`usePlanRunner.ts`: one at a time on `useSave`, each save's id kept with the person's store, the failure kept as a value and worded while rendering, a read of the review after Record done that leaves nothing to save; `usePlanWorkSave.ts` offers the runner to the forms of recorded work drawn in the plan, through `features/records/hooks/workSaveScope.ts`), derive from it (`usePlanView.ts`, one call to `domain/activities/planView.ts`), move the focus (`usePlannerFocus.ts`: the activity a change moves is state set with the change, so the render that shows the change turns its card, as `utils/cardOpening.ts` says, and the keyboard focus follows in that commit) and act on it (`useRowEdits.ts`, `useScopeEdits.ts`, `useDraftSave.ts`, `useDraftRefresh.ts`, `useActivityAdoption.ts`, `useScheduling.ts`, `useRecording.ts`, `useUnplan.ts`, `useScheduledEdits.ts`): each sends the reducer an event, and a request sends one with what it rebuilt once it is answered (`utils/refreshedPlan.ts` works out the rows a refresh keeps). Their shared types are in `features/planning/types/draftPlan.ts`. The planner takes what it is opened for and what it tells the workspace as two named parts (`PlanOpenedFor`, `DraftPlanEvents`). The controller returns one part for each component of `DraftPlanEditor.tsx` (`types/draftPlanScreen.ts`: the status, the list, the actions under it, the calendar, the seedbed, the record dialog and the leave prompt's inputs); no part holds a ref, and `DraftPlanEditor` asks for the leave guard itself. The cards in `components/cards/` (`TransplantCard.tsx`, `SowingCard.tsx`, `PlanItemCard.tsx`) and the rows in `components/rows/` (`DraftRow.tsx`) read what the plan shows and what it does from the two contexts of `hooks/plannerContext.ts` (`usePlannerView`, `usePlannerActions`), and change what they show through its named actions. The calendars group their entries with `entriesByDate` (`shared/units/days.ts`), and the date advice and the transplant cards keep their month with `hooks/useShownMonth.ts`. `api/plannedActivityRepository.ts` reads a planned activity again before the plan changes it, refused once it is no longer the draft's to plan. `hooks/useDraftPlanReading.ts` reads the review and the rows saved with the draft (`loadDraftActivities` in `records/api/draftRepository.ts`) together; the plan's model holds the rows, and `storeRows` writes them with the version it read through `saveDraftActivities`, so a list another member saved since gives a conflict. After any conflict **Reload plan** reads the draft, its review and its rows again, and opens the plan anew with what was typed in it (`utils/keptEdits.ts`). `components/BedActivityList.tsx` draws the cards of a bed's work, with the clearings of the areas that go and the bed's layout work as the steps of one card. A completed activity keeps its actions on its card (`components/cards/CompletedActions.tsx`): `hooks/useSplit.ts` divides a completed planting into turns, `useSpreadCorrection.ts` corrects what it spread and `useUndo.ts` undoes it. `hooks/useRecordTogether.ts` records the activities chosen on one day, all or none (`components/RecordTogetherDialog.tsx`). `hooks/useDressings.ts` works out the base dressing of each row that feeds the ground, for `components/rows/BaseDressing.tsx`; `components/cards/TurnList.tsx` lists the turns of an area planted a part at a time, `components/rows/MulchRowAdvice.tsx` says what the catalogue advises for a mulch, and `components/cards/PlantingCare.tsx` the care of what a card plants. | `domain/activities`: `draftProposals.ts` works out the unscheduled work from the review (its types are in `activityProposals.ts`) and `newDraftActivities.ts` makes rows from it; `planView.ts` works out what the plan shows, chaining `planCards.ts`, `planPositions.ts`, `planTransplants.ts`, `planSeedbed.ts`, `planTiming.ts` and `planReview.ts` over the rows of `draftActivities.ts`; `dressingPlan.ts` works out what to spread for the crops, from the ground and history in `preparationAmendments.ts` and the doses in `domain/catalogue/baseDressing.ts`; `workItems.ts` keeps the instructions up to date with the draft, and `proposalWork.ts` and `plantingText.ts` write them. `sharedWork.ts` makes one activity of the work the areas of a bed take together, and `mulchLayers.ts` one for each layer of a mulch laid on different days; `cropTurns.ts`, `planTurns.ts` and `turnTiming.ts` work out the turns of an area planted a part at a time, and `splitPlanting.ts` divides a completed planting into them. `activityOrder.ts` orders the work of a bed and of a day, `recordTogether.ts` says which activities can be recorded together and `waitingWork.ts` what work waits for. `amendments.ts` holds the materials spread as an activity keeps them and writes the line of one the catalogue advises, and `careLink.ts` the care a care activity carries out. | `features/records/api/activityRepository.ts`, `completedActivityRepository.ts`, `draftRepository.ts` |
| Seedbed | `features/seedbed/components/SeedbedPage.tsx`, `RecordedSeedbed.tsx` | `domain/seedbed` links destinations and records quantities. | `features/seedbed/api/recordedSeedbedRepository.ts`; `queries.ts` holds the query of a garden's seedbed events, which the workspace reads, and `hooks/useGardenSeedbed.ts` for another screen. |
| Calendar | `features/calendar/components/CalendarPage.tsx`, opened by the workspace's `WorkspaceFullCalendar.tsx`, switches between `WorkCalendar.tsx` and the seasonal `SeasonalGuidance.tsx` of `features/catalogue/seasonal-guidance`. `WorkCalendar.tsx` draws the month and the agenda: `features/calendar/hooks/useWorkCalendar.ts` reads the work and holds what is shown, its month, the agenda's range and the filters changing through one reducer (`utils/workCalendarState.ts`; a phone's filter sheet drafts them by the rule every filter sheet follows, `shared/ui/filterDraft.ts`: the notes' and Actual state's agenda's too), and `useHarvestCalendar.ts` finds the crops in season for `HarvestAgenda.tsx`. `CalendarSync.tsx` edits the feed through `useCalendarSubscription.ts`. The care a crop asks for after planting lives here too, as every area that shows it imports the calendar. `CareDueSection.tsx` is the list of care to do, which `hooks/useCareDue.ts` works out on every draw; `CareWorkDialog.tsx` plans a row of care or records it as done, with the form of `hooks/useCareWorkForm.ts` and the saves of `useCareWork.ts`, each sent through the save of the screen the dialog is drawn in (`features/records/hooks/workSaveScope.ts`). `useCalendarCare.ts` gives the full calendar the care of the garden whose workspace opened it, and `useCareCounts.ts` counts the care to do in some places of a garden. `AreaCare.tsx` says the care of one area, `PlaceGuidance.tsx` how to look after what a bed or an area has, and `PlantedCare.tsx` the care of crops where their planting is shown. `WorkAmendments.tsx` shows what an activity spreads on the ground, and `AmendmentSheet.tsx` enters or corrects it once the work is done (`hooks/useAmendmentsForm.ts`, which saves through the same scope, over the areas of `useWorkAreas.ts`). `DayPhotos.tsx` holds the final photos of a day. | `domain/calendar`: `careDue.ts` works out the care to do, from the crops that stand in the garden (`careStanding.ts`) and the day each rule is next due (`careOccurrence.ts`); `careWork.ts` makes the activities a row of care becomes, `careMarks.ts` and `careChoices.ts` hold the care put aside, `careAfterPlanting.ts` and `plantingDayCare.ts` the care a planting will ask for, and `mulchAdvice.ts` the advice on mulching a crop. | `features/calendar/api/calendarSyncRepository.ts`, read through `features/calendar/api/queries.ts` and worded by `calendarSyncErrors.ts`; `careMarkRepository.ts` reads and saves the care a garden puts aside, worded by `careMarkErrors.ts`, and care planned or done is saved as activities through `features/records/api/activityRepository.ts`; the feed is `supabase/functions/calendar-sync`. The work itself comes from `features/records/api/activityListRepository.ts`. |
| Advice | `features/advice/components/BedSuggestions.tsx` and `GardenAdvice.tsx` draw what `features/advice/hooks/useBedSuggestions.ts` loads; the garden's crop ideas of an area take it through `useCropIdeas.ts`, and both say the state of their reads with `SuggestionStatus.tsx`. Both ask for a season (`PeriodField.tsx`). `GardenAdvice.tsx` lists the areas of a bed, each with what its ground has had (`AreaOverview.tsx`, `GroundStoryPanel.tsx`), and the ideas are drawn in groups of one line each (`IdeaGroup.tsx`, `IdeaRow.tsx`). The bed editor hands its advice one value, `BedAdvice` (`advice/types/bedAdvice.ts`), so advice imports nothing of the layout editor. `suggest` returns the notices grouped by where a screen shows them (`AdviceNotices`), and no screen sorts them by code. | `domain/advice` computes advice in the browser from the catalogue, the location, the season asked about and recorded history: `advicePeriod.ts` holds the two seasons of the year, `groundStory.ts` what a piece of ground has had, `rotationReasons.ts` and `cropRelatives.ts` what the earlier crops and the relatives close by say, and `ideaGroups.ts` the groups the ideas are offered in. | The queries of the catalogue; the garden's history through `features/records/hooks/useGardenRecords.ts`. |
| Notes and composters | `features/notes/components/GardenNotes.tsx`, `features/composters/components/ComposterDetailsPanel.tsx` | `domain/notes`, `domain/layout/composter.ts`; a draft changes the composters, and `domain/activities/composterWork.ts` writes the work of each change. | `features/notes/api/noteRepository.ts`, `features/composters/api/composterRepository.ts`; each area's `queries.ts` holds the pages of its notes or fill readings (see "Loaded data"). `shared/photos` prepares, uploads, downloads and shows photos, one to a form or several (`PhotosField.tsx`, `usePhotosDraft.ts`). |
| Catalogue | `features/catalogue/components/CatalogueContent.tsx`, with one folder for each part: `plants`, `reference`, `seed-mixtures`, `mulch-materials`, `products`, `transfer`, `localization` and `photos`; `seasonal-guidance` holds the seasonal guidance, which saves nothing and reads the reference data through `features/catalogue/api/queries.ts`. `hooks/useCatalogueSections.ts` says which section is shown, and `hooks/catalogueBrowsingContext.ts` shares the trail of plant pages opened one from another and what each list is searched and filtered by (`components/CatalogueListFilter.tsx`). In `plants`, the care rules of a crop or a cultivar are rows of the crop editor's draft (`utils/careRuleDraft.ts`), and those of a family are held by `hooks/useFamilyCare.ts` and saved with it; both forms draw them with `components/CareRulesSection.tsx`, each rule with `CareRuleEditor.tsx`, and say how their fields change them, and what they inherit, as a `types/careRuleEditing.ts`; `components/FormatListField.tsx` edits the formats of a crop or a cultivar, and `FormatField.tsx` picks one for an area. In `localization`, `utils/textEdits.ts` keeps what an administrator types over a translation, and `utils/saveTexts.ts` writes it once the entry is saved; a form places its edits around its fields (`hooks/textEditsContext.ts`), and `components/TranslatedTextField.tsx` is the text field that shows a translation with the button of its languages, which `EntryTextField.tsx` draws for the name and the notes of an entry. | `domain/catalogue`: beside the catalogue's own types, `careRules.ts` gives the care rules a crop has and inherits, and those it follows, `formats.ts` the formats it comes in and `baseDressing.ts` what is spread for it. | A repository in the `api` folder of each part, read through the queries of `features/catalogue/api/queries.ts` and saved through the hooks of each part. `features/catalogue/api/` reads and saves the plant catalogue and removes entries; `plants/api/familyRepository.ts` saves a family with its care rules in one call. |
| Help | `features/guide/components/GuidePage.tsx` and its content, one file for each language: `features/guide/utils/guideContent.en.ts` and `guideContent.it.ts`. | | |
| Shared interface | `app/styles.css`; `shared/ui` for controls and panels, `shared/i18n` for English and Italian text, `shared/theme` for themes and canvas colours, `shared/keyboard` for shortcuts. | | `shared/supabase/client.ts` creates the signed-in client. |

An edit to a draft in the garden editor takes one path to the database.
`features/layout-editor/garden/hooks/useGardenDocument.ts` hands it to the
editor's `features/gardens/utils/GardenDocumentSession.ts`, which checks it with
`editGarden` (`domain/gardens/gardenEdits.ts`), keeps it in the Undo history
(`shared/undo/undoHistory.ts`, the last 20 values) and gives the document to
its `GardenSaveQueue.ts`, which sends one save at a time, each from the version
the last one returned. The save is `draftSave` in
`features/garden-workspace/hooks/useWorkspaceSaves.ts`, which calls `saveDraft`
in `features/records/api/draftRepository.ts`. The bed editor joins the
same path: `features/layout-editor/bed/hooks/useBedEditor.ts` hands each
new area plan that fits the bed to the garden layout, in the action that makes
it. Undo and Redo hand back a value that was accepted before. The garden layout
saves it as it is. The bed editor checks the plan again, as after any other
edit, before it saves it.

While a record is corrected, the same editor keeps its edits in the page
(`WorkspaceCorrectionEditor.tsx`). Nothing is saved until the correction is
confirmed in the dialog below.

Changes to drafts, planned work and records go through one dialog,
`features/actual-state/components/GardenChangeDialog.tsx`, whose texts
`useChangeDetails.ts` shows with the numbers of their areas. In the workspace,
`WorkspaceActionForm.tsx` opens it, and `useActionSubmit.ts` sends the answer
to `useRecordSubmits.ts` or `useDraftSubmits.ts`. In a plan draft,
`DraftPlanEditor.tsx` opens it through `recordDialog`, which
`WorkspaceActionForm.tsx` hands down so that planning imports nothing of Actual
state, and `features/planning/hooks/useRecording.ts` sends the answer. Both end in the repositories of `features/records/api/`.
Plant outcomes and seedbed adjustments have their own forms,
saved by `useWorkspaceSaves.ts`.

Inside a garden the page shown is React state of the workspace, which writes
it to the address (see "Addresses"). The workspace keeps draft editors mounted
while the person reads Actual state or visits other workspace screens. Hidden or
inactive editors must release shortcut handling and avoid competing for focus
or field IDs.

### Layers

`src` has four layers, and a layer imports only from the layers below it:

1. `app`: where the app is put together. `App.tsx` chooses the screen for the
   session, `shell/AppShell.tsx` shows the open garden or the
   catalogue, and `shell/AppProviders.tsx` passes the menu and the Account
   and Help screens to the shared parts that show them.
2. `features`: screens, hooks and repositories, one folder for each area of
   the app: `account`, `gardens`, `garden-workspace`, `actual-state`, `drafts`,
   `layout-editor`, `planning`, `seedbed`, `composters`, `notes`, `calendar`,
   `advice`, `catalogue`, `guide`, `canvas`, the camera every drawing moves
   with, and `records`, which has no screen: it reads and writes drafts,
   activities and records for the others. Neither imports another area. A feature never imports `app`. Inside
   an area the files sit in `api`, `components`, `hooks`, `types` and
   `utils`, as [Code style](code-style.md#files-and-names) describes.
3. `domain`: what Myco saves and the rules about it, in plain TypeScript:
   types, geometry in centimetres, validation and derived values. No React, no
   canvas, no backend, so it would survive a rewrite of the screens, and no
   clock: a rule that needs today or the time is given it. Its folders
   follow the database migrations: `layout` (the garden document: beds, areas,
   planting, mulch, composters), `catalogue`, `records`,
   `activities`, `seedbed`, `notes`, `gardens`, `calendar` and `advice`;
   `fieldLimits.ts`, beside them, holds the lengths every folder shares.
   Rectangles and points in centimetres, and the frame along and across an
   area's rows, are in one module, `layout/geometry.ts`, which `layout`,
   `gardens`, `activities` and `advice` use.
4. `shared`: the UI kit, hooks, navigation, the session, messages, theme,
   keyboard shortcuts, photos, files, the Undo history, units (lengths, areas,
   masses, volumes, percentages, seasons and days: the
   day helpers are here because the clock, `useToday`, is shared and reads
   them, as the domain does), shared types such as `AppUser`, the error type
   and the backend client. It imports no feature and no domain file.

View helpers stay with their feature, in its `utils` folder, even when they
are plain TypeScript: viewport and camera maths, keyboard handling, palette
colours, browser storage.

A screen that shows a lot from the same values gets it from one deep module in
`domain`, which chains functions that nothing else calls: `activities/planView.ts`
works out the planner's rows, list, calendar, sowings, transplants and timings
in one call. The files of those functions may also hold helpers others share,
such as the row helpers of `draftActivities.ts`. `tests/architecture/deep-modules.test.mjs`
names the functions only the deep module calls and fails when another file
under `src` imports one, by name, by namespace, by a star export or by a dynamic
import; each part keeps its unit tests.

`tests/architecture/layers.test.mjs` fails on an import that points upward, on
a component or a React, canvas or backend import inside `domain`, and on a read
of the clock or two values compared as JSON text there. It also
holds the list of which feature area imports which, each pair with its reason.
The list may only shrink: a new pair fails the test until it is added with a
reason, and a pair that disappears fails it until it is deleted. No area imports another
that leads back to it: the test fails on an import cycle and names the pairs on
it. The areas form layers, each importing only the ones below it, top to bottom:

1. `garden-workspace`, the open garden's screens;
2. `drafts`, the list of drafts and its actions;
3. `actual-state`, what was recorded on a day;
4. `layout-editor`, the garden and bed editors;
5. `advice`, the garden's and a bed's suggestions;
6. `planning`, the draft plan;
7. `calendar`, `seedbed` and `composters`;
8. the leaves, which import no other area: `records`, `canvas`, `catalogue`,
   `gardens` and `notes`, with `account` and `guide`, which no other area
   imports.

A part several areas draw lives in an area below all of them that each already
imports, or in the lowest of them: the crop and cultivar fields, which the
seedbed and the bed editor draw and which read only the plant catalogue, are
the catalogue's; an activity's work preview, which the calendar, Actual state and
the workspace draw, is the calendar's, and so are the month grid and the care
to do, which Actual state, the workspace and the planner draw; the photos of work done,
which the calendar, Actual state, the planner and the seedbed draw, are
`records`'.
When shared code has to show something a feature owns, the app passes it in.
The workspace menu is the example: every screen header draws it, so it lives in
`shared/navigation`, and `AppProviders` supplies the Account and Help
screens it opens through `WorkspacePanelsScope`. It also hands a full phone
sheet the menu through `SheetMenuScope`, because the menu opens sheets itself
and `shared/ui/Sheet.tsx` must not import it. The sheet does not know the
menu's entries either: the screen that opens Help or Account as a sheet names
its entry in `SheetPanelScope` around the sheet, and the menu reads it there. A header
that passes the menu a `helpTopic` (`helpTopics.ts`) opens Help at that topic. A screen mounted outside the
shell has a menu without those two entries, so UI tests mount through
`tests/support/shell.mjs`.

An import inside a folder is relative (`./bed`). An import that leaves its
folder names the place from `src`: `@/domain/layout/garden`. Lint refuses
`../` in `src`, so moving a folder changes a path prefix and nothing else. The
`@/` alias is declared in `config/typescript/tsconfig.app.json`, `vite.config.ts` and
`tests/support/loader.mjs`; keep the three in step.

## Persistence and state ownership

| Data | Authority and lifecycle |
| --- | --- |
| Garden identity and access | `gardens` holds name, location, owner, initial dimensions and version. It stores no layout. `garden_members` grants editor access. Layout changes go through `garden_drafts`. |
| Editable layout | `garden_drafts` stores a versioned JSON document with dimensions, beds, areas, mulch and draft seedbed data. `save_garden_draft` writes it. New drafts can start from recorded state. |
| Crop ideas | `useBedSuggestions` loads reference data and recorded history. `suggest` evaluates the current draft and season in the browser. The grouped ideas, their reasons and the season are temporary. Applying a suggestion uses the normal draft save path. |
| Scheduling review | `review_garden_draft` compares the saved draft revision with recorded state. The browser builds proposals and timing guidance from that review. Saved unscheduled dates, instructions and planner rows are stored with the draft (`garden_draft_activities`, written by `save_garden_draft_activities` with the version it read). Scheduling persists the reviewed activities and frozen arrangement. Unplanning returns work to the stored rows. |
| Scheduled and recorded work | Planned activities and their frozen snapshots live in `garden_activities`. Completion and direct recording create records through transactional RPCs. `garden_records` stores dated scenes, including bed-scoped records. A scene is the whole garden document a record holds. Inspection uses the effective scene at the selected date. |
| Plant outcomes | `garden_records.plant_outcome` holds the occurrence date and, for each crop, its count, its optional weight and its positions in each area of the bed. The record is dated the occurrence date, or the latest record's date when that is later, and builds on the latest layout. Activity lists use the occurrence date. Statistics combine active outcome records, completed transplants and seedbed events. |
| Care after planting | The catalogue's `care_rules` say what a family, a crop or a cultivar asks for once it is in the ground. The care to do is worked out in the browser on every draw, from the garden as last recorded, its activities, those rules and the care the garden put aside (`domain/calendar/careDue.ts`), and is stored nowhere. Care planned or done is a care activity in `garden_activities`, one for each bed, whose `care` names the rule, the crops and the areas (`add_garden_activity`, `complete_garden_activity`). Care skipped or no longer followed is a row of `garden_care_marks`, written by `mark_garden_care` and removed by `unmark_garden_care`. The care of the planting day is a line of the planting work, saved with it. |
| Materials spread | The planner works out the base dressing of the ground a row feeds, from the crops' guidance, the rates of the materials, the surface and what was spread there in the last twelve months (`domain/activities/dressingPlan.ts`). Only the choices and the lines a person changes are saved with the draft's row (`amendments`). Scheduling freezes the lines in `garden_activities.amendments`, with the numbers and the ground of their areas; completion copies them, or what was really spread, to `completed_amendments`, which `save_garden_amendments` corrects later while the record and its day stay. A top dressing planned or done as care carries its material as amendments too. The history of the ground is read from them. |
| Photos of work and of a day | Work done has up to three photos, kept with its activity or, when no activity stands for it, with its record (`garden_work_photos`). A day of work has final photos of its own, of the whole garden and of each bed (`garden_day_photos`). Photos chosen while work is recorded are uploaded first, and the request that records the work names them, so both are saved or neither. `save_garden_work_photos` and `save_garden_day_photos` change them later and give the work no new version. The files are in the `garden-note-images` bucket. |
| Seedbed | Draft demand is derived from linked areas plus manual sowing. Actual balances follow dated sowing, transplant, loss and discard events. Completion of a transplant records both the garden change and seedbed deductions. |
| Calendar views and sync | Activities reads saved activities and records. Harvest hints are calculated from snapshots and catalogue windows. `garden_calendar_subscriptions` stores the owner’s filters and the feed id. The Edge Function generates the feed when requested. |
| Catalogue and locale | The server stores canonical entries, language-specific translations and photo attachments. Saved plans contain canonical snapshots with stable IDs and measurements. Interface locale is user Auth metadata, exposed to the app as `AppUser.language`; theme is per device. |
| Observations | Garden Notes and composter fill readings are persisted independently of plan edits. Photos of notes and of work done use the private `garden-note-images` bucket. Catalogue photos use the private `catalogue-images` bucket. Both use the same cleanup job. |
| Editor presentation | Camera, selection, clipboard, invalid form text and Undo/Redo of the last 20 values are editor state, held in memory. Valid geometry changes and Undo/Redo travel through normal autosave. Camera changes never write layout data. |
| The garden the tab had open | `features/gardens/utils/workspaceSession.ts` keeps one thing, the garden open last, for the plain address, which names none. It uses the tab's session storage, one key for each account, removed when that garden is deleted or left and on sign-out. Everything else about where the person is lives in the address. Nothing goes to the server. |

For the actions that trigger each save, see
[What Myco calculates and saves](data-lifecycle.md).

### Hidden screens

The gardens and the catalogue behind each other, the catalogue's sections,
the workspace's pages (Drafts, Actual state, the full calendar), the draft
editor behind the list of drafts, the calendar's two views and the phone's feed stay
mounted while another screen shows, so what is typed in them, the camera and
Undo stay. `shared/ui/KeptScreen.tsx` hides them: `hidden`, `inert`, and the
ids of their fields prefixed (`FieldScope`), so the screen shown keeps its
labels. The catalogue's sections write the same three by hand
(`CatalogueContent.tsx`), each a labelled `section`; a section keeps its search
and its filter, and the entry open in it closes when another is shown.
An editor learns from its `active` prop that it is hidden and stops its
shortcuts. They are not put in React's `<Activity>`, which stops
a hidden screen's effects: the workspace needs a hidden draft editor's
bridge (it saves the draft before a move from Actual state) and its unload,
sign-out and leave checks.
`ScreenShownScope` is false for the gardens behind the catalogue, the
catalogue behind the gardens or the calendar, and a catalogue section behind
another: their reads wait and their sheets close. Every query of a garden
waits there: the workspace's, the history, the drafts, the notes, the editors,
the fill readings and a seedbed preview's.

### Addresses

The browser's address says where the person is. `shared/navigation/address.ts`
holds the addresses and the place each one names; `parseAddress` reads a path
and `addressOf` writes one.

| Address | Place |
| --- | --- |
| `/` | The start: the garden this tab had open last, else the first of the list. |
| `/g/<garden>` | The garden's Actual state. `/seedbed` after it shows its seedbed. |
| `/g/<garden>/drafts` | The garden's list of drafts. |
| `/g/<garden>/drafts/<draft>` | That draft in the editor. |
| `/g/<garden>/calendar` | The garden's calendar. |
| `/catalogue` | The catalogue. |
| `/password` | Kept for the link of a password email. It has no screen of its own yet: it shows what `/` shows, and the address stays. The app never writes it. |
| Anything else | Unknown: a place for the screen that says the page does not exist. |

`shared/navigation/addressStore.ts` is the one file that touches the browser's
history and location. It gives the place of the current address to React
through `useSyncExternalStore`, goes to a place by adding a history entry or
by taking the current entry's place, and numbers the entries so it can tell
which way a Back went. An entry it added also carries the path it was reached
from, so a screen can name where Back leads. `app/shell/AppProviders.tsx` mounts it with
`shared/navigation/AddressProvider.tsx`; a screen reads it with
`useAddress()`. The open bed, the selection, every dialog and sheet, the day
shown in Actual state and the catalogue's section are not in the address.

The open garden follows the address (`features/gardens/hooks/useGardens.ts`).
The plain address opens the garden the tab had open last, else the first of
the list, and is replaced by that garden's address. Choosing or creating a
garden while one is open adds an entry, so Back returns to the garden before;
with none open the new garden takes the entry's place. Deleting or leaving the
open garden returns the address to `/`. An address that names a garden the person cannot open opens no
other garden in its place: the gardens screen says so and offers the list
(`app/shell/NoGardenStatus.tsx`), on a link and on a reload alike. An unknown
address gets the same screen with "This page does not exist." `App.tsx` puts
the address back to `/` when the person signs out, and leaves it alone while
nobody is signed in, so a link opened signed out is still there after signing
in. A Back or Forward to an entry of another garden first takes the open
garden's steps, as choosing from its list does (the forms, the draft's save, a
correction in progress); the garden then hears the change from the store
(`useAddressChange`) and opens that garden as a reload of its address does:
no garden is open while it is read, and it opens on its calendar for a
calendar's entry. A garden chosen from the list while that read runs stays
open, and the read keeps only its list. From the catalogue kept over the open
garden, such a move shows the open garden again in the catalogue's entry, as
the catalogue's own Back does when the entry before it is another garden's:
the garden's steps could not ask behind the catalogue, and run when the person
leaves it. Pages and drafts inside a garden still take the entry's place.

Every screen reads the navigation through `useWorkspaceNavigation()`
(`shared/navigation/workspaceNavigationContext.ts`), which throws when no
provider is above it. `AppShell` provides the workspace's; the pages
before the workspace (the session check and its failure, sign-in, the password
change) are drawn inside one with no destination (`App.tsx`), so their sheets
and Help work as the workspace's and the menu offers Help alone, no place to go. Those
pages share one store of loaded data, above their navigation, whose leave
prompt saves through `useSave` as their forms do. The tests mount their
screens the same way (`tests/support/ui/navigation.mjs`); their root puts a
store over every screen, so a test of the pages before the workspace mounts
`App` on a plain root, as `src/main.tsx` does. Each
entry of the menu asks the screen, then leaves it and makes its move inside
one leave prompt (`useWorkspaceMenuActions.ts`): to another place, to the
garden's calendar through `CalendarOpenerScope.ts` (the workspace then opens
it through the navigation), to the garden picker from the gardens on a phone,
or, where the person is already, nowhere: only a sheet that fills the phone
closes. The phone's notes screen gives the menu its way out as such a sheet
does, so the menu's Calendar closes the notes first.

Before the browser's Back or Forward leaves the entry shown, the store asks
its leave check (`guardLeave`) and tells it the place the move goes to.
`shared/navigation/WorkspaceNavigationProvider.tsx` sets it: while a form has changes
it holds the move and opens the leave prompt, and while that prompt saves, a
move that would ask again is dropped; then it asks the screens' own checks,
the last added first (`useWorkspaceLeaveCheck`; a screen kept mounted behind
another adds the check it gives for that case, if any), and one of them may
hold the move too. The store then returns to the entry the person was on and
tells nobody, so the screen and the typed text stay; Save or Discard makes the
move, Stay needs nothing more. Until a held move that is let through arrives,
the person is still on the entry it leaves: an address that replaces the
current one goes there, not to the entry the move lands on. An address asked
for while the store asks its check, or returns to the entry it holds the person
on, waits until they are back, and goes there; a move let through before then is made after
it, and one let through after the person has gone on to a new entry is
dropped. The garden workspace has two such checks, through `browserLeave`: during
a correction with changes, a move to the garden's calendar asks to discard the
correction first and closes the correction's dialog with it, as the menu's
Calendar does (`useCorrectionFlow.ts`); a move to another garden saves the
open draft and gives up the correction, asking when it has changes
(`useWorkspaceMoves.ts`, the `browserGarden` row of `leaveSteps`), or says to
try again while another change is still being saved. From the catalogue, a move
to the garden's calendar opens it over the correction without asking, and a
move to another garden shows the open garden again, as above. A Back on the screen asks through the same prompt
first and then calls the store's `back()`, which is not asked again. A move
that leaves the app or reloads the page is the browser's own warning
(`beforeunload`).

On a phone Back goes back one step, as the arrow at the top of the screen does:
from a bed's map to the bed and then the recap, from the planner to the draft,
out of an open window. What is open over a page is a step
(`shared/navigation/backSteps.ts`), and whoever draws an arrow adds one with
`useBackStep(level, arrow)`: every `Sheet`, the page inside a sheet, the
workspace's phone screens, the full calendar, a note. An entry open in the
catalogue is a step too, though its arrow is the catalogue's own Back under the
sections and not the one at the top of the screen, which leaves the catalogue
(`CatalogueBackLine.tsx`). The level says which step
is above which (`backLevels`), since React runs the effects of a part before
those of the screen around it. The store keeps one history entry for each step,
all with the page's address, and Back calls the arrow of the step on top. A
form with changes asks first and stays; the person then returns to its entry.
What Back itself opened gets an entry once the person touches the page, because
Chrome on Android skips the entries a page adds untouched. The steps of a screen
kept mounted but hidden do not count (`BackStepsScope.ts`, `KeptScreen.tsx`).
Android gives its Back to an open dialog and not to the history, so on a phone
the dialog's `cancel` does what its arrow does too. On a computer nothing adds a
step: Back goes from address to address. A menu closed as the next
page opens leaves its entry between the two: Forward passes over it
(`shared/navigation/pageEntries.ts` knows where the pages are).

The screen follows the address too (`app/shell/useWorkspaceDestination.ts`):
the gardens, the catalogue or the open garden's calendar. Going to one adds a
history entry, so Back on the screen and the browser's Back return through the
same entries, and Back on the screen names the one before. When the app was
opened on the catalogue or a calendar, no entry of the app is behind it: Back
on the screen then puts the garden in its place. A calendar's address shows
the gardens while its garden is not open. The garden list has no address; when
the person leaves it for another screen, Back shows it again, on the gardens
or on the form for a new one as it was left. A Back or Forward that opens
another garden leaves the list as it is.

Inside a garden the address names the page, the open draft and, for Actual
state, the seedbed view. The workspace starts from them (`startingView` in
`features/garden-workspace/utils/workspaceModel.ts`) and opens the draft
through the read that lists the drafts (`useWorkspaceRefresh.ts`). A draft
that is closed or gone opens the list of drafts with a line saying which.
From then on the workspace leads: each change of page, draft or view replaces
the address in the same history entry (`useWorkspaceDisplay.ts`), so on a
computer Back never steps through the pages of a garden. A draft's seedbed is a panel of the
editor and has no address. Under the catalogue's or a calendar's address the
workspace starts at the page the person came from, which the entry carries,
and else at the garden's first page. On a phone the address of the seedbed
opens the seedbed's screen and any other address of Actual state the recap;
an address of the drafts opens them, as on a computer.

## Loaded data

What the app reads from the server it keeps in one store, a TanStack Query
client, and reads again by one policy. `src/app/queryClient.ts` makes the
store and sets the policy by the first word of a query's key, so no feature
has its own:

| | `garden` data | `catalogue` data | a `photo` |
| --- | --- | --- | --- |
| Trusted without asking again for | one minute | one hour; after that it is read again, behind what is shown, when a screen needs it | always: a photo never changes under its path |
| Read again when the window gets its focus back, or the connection returns | when older than that | never | never |
| Kept after its last screen closed | five minutes | the session | the session |
| A read that failed | tried once more after a second, and only when it reads as a lost connection: no answer came, or a database answer came with no code | the same | the same |
| A save that failed | never sent again | never sent again | |
| Without a connection | the read or the save fails at once | the same | the same |

A read that is made again keeps the last answer on screen, and so does one
that fails: a screen shows the full error only when it has nothing to show.
Nothing waits for the network to come back, so a save is never sent later
without the person knowing.

- **One store per person.** `App.tsx` mounts `AccountQueries` around the
  signed-in part of the app, keyed by the account: signing out, or signing in
  as someone else, drops everything the last person loaded. The screens
  before the workspace get a store of their own, which holds no data: their
  saves run through `useSave`, which needs one, and keeps its request ids
  with it until a save succeeds or is refused.
- **Keys and queries** of an area live in its `api/queries.ts`. A key starts
  with `garden` or `catalogue`, or with `photo` in
  `src/shared/photos/queries.ts`; a hook of the area reads the query, and a
  key a save marks, or a read or a write of the store names, is one of
  these. No file but the set-up says how long data is trusted, when it is
  read again or what is retried, in a call or in a query written as a plain
  object (`tests/architecture/queries.test.mjs`).
- **A photo** is downloaded the first time it is shown and kept until the
  person signs out or closes the page. The browser's own cache keeps nothing
  of it, so a photo stays out of reach once the person is out.
- **A list is read 1,000 rows at a time** (`READ_PAGE_SIZE` in
  `src/shared/supabase/paging.ts`), the most the server answers with
  (`max_rows` in `supabase/config.jsonc`, "Max rows" on a hosted project). A
  read whose rows need the check of a garden's access starts beside that
  check, not after it; the check's failure is the one that is said.
- **The advice of a bed** reads the reference tables and the history only
  while its crop ideas are on the screen, and works nothing out while they
  are not (`useBedSuggestions.ts`): typing in a bed costs nothing for advice
  nobody sees.
- **The garden's history** is the first query: `recordsQuery` in
  `features/records/api/queries.ts`, read with `useGardenRecords`. The advice
  and the planner's base dressings share it. A screen hidden behind another
  reads nothing and catches up when it is shown. The workspace marks it
  out of date when the events it shows change, their ids, versions and
  deletions compared (`followRecords` in `useWorkspaceData.ts`): a save
  (`recordSaved`, `recordRemoved`), a refresh, or the store's own read on a
  focus once the day has followed it (`showStoredWork`). A read that changed
  nothing reads no history. A mark is kept with the store, not with each
  reader: a reader that opens after a save, as a bed reopened, reads the
  history again, and readers open together read it once. A read the store
  makes on its own fails quietly.
- **The garden workspace** reads three queries while it is shown
  (`features/garden-workspace/hooks/useWorkspaceData.ts`): the garden's work
  (`workQuery`), its seedbed events (`seedbedQuery`, in
  `features/seedbed/api/queries.ts`) and the garden as its latest record
  left it (`latestRecordQuery`, keyed by that record and its version). A
  save puts what it answered in the work's copy through a named update
  (`activitiesSaved`, `activityChanged`, `activityRemoved`, `recordSaved`,
  `recordRemoved`), which leaves the copy as old as its last read; the
  refresh after it reads the rest, except after an unplan
  (`activityRemoved`), which no refresh follows. A refresh (`useWorkspaceRefresh.ts`)
  reads the three again whatever their age, and its mode says what becomes
  of the day shown: `keepDay`, `readDayAgain` (its record, its activity or
  its day) or `todaysGarden`. Every refresh whose read of the work answers
  reads the latest record again, so any of them retries a failed read of
  it. A failure the workspace asked for shows until a read answers, even
  with data on screen; a read the store makes on its own, on focus or when
  the workspace is shown again, fails quietly unless there is nothing to
  show. A failed read of the latest record alone is said by the phone's
  recap, with **Try again**; in Drafts on a computer, where nothing else
  reads it again, the workspace's message says it, with **Reload**, until a
  read of it answers (`bannerError` in `useWorkspaceDisplay.ts`). In Actual
  state a day that shows nothing though a record stands on or before it had
  its read fail: where the garden would be drawn it says that the garden
  recorded by that date could not be loaded, with **Reload**, which reads
  everything and the day again, and the calendar's card says the same; only
  a day with no record before it says that nothing was recorded (`dayUnread`
  in `utils/actualStateProps.ts`, `MissingScene.tsx`). A read the workspace asked for shows its work as it answers, with
  the read of the day that its mode asks for, so a garden opening shows its
  loading message until its first work and seedbed have answered and its
  day is drawn. When a read the store makes on its own
  brings newer work, the screen keeps the work it shows and reads the day
  again quietly, then shows both at once: nothing says a read runs, and a
  failure shows nothing. A click, a save or a refresh meanwhile shows what
  it reads, and the work held follows once it ends; after a failure, the
  next read of the work tries again. A record read as its day
  (`latestOfDay`) moves to the day's newer one and keeps its selection and
  panels while that record keeps its version (`keptStateKey` in
  `features/actual-state/utils/shownState.ts`); the plant picks and
  an open outcome form start afresh on it. A record opened from the
  calendar, or an activity, is read again as itself. Each mount reads its
  garden's copies again, joining a read the store has started, so
  "Discard changes and reload gardens" reads afresh; a garden chosen
  again, from the list or by Reload after a conflict, drops what the store
  kept of it first (`gardenKey` of `features/gardens/api/queries.ts`, dropped in `features/gardens/hooks/useGardens.ts`).
  The full calendar reads the list of the person's gardens (`gardenListQuery`
  in `features/gardens/api/queries.ts`) and one `workQuery` for each garden
  it covers, the copy the workspace reads for its own garden
  (`useWorkCalendar` in `features/calendar/hooks`), by the same rules: shown
  again within a minute it reads nothing, later it keeps the work it shows
  while it reads, and a read the store makes on its own fails quietly while
  there is work to show. **Refresh calendar** reads the list and the work
  again whatever their age and says why it failed until the next Refresh or
  an entry opened; a chosen garden no longer in the list says so, and the
  open garden is never gone. A save of the workspace's own garden reaches
  the calendar through that garden's copy; a save made from the calendar,
  which may be of another garden's entry, marks every other garden's work
  out of date (`otherWorkChanged`), so the calendar reads it again. The list
  follows the one the garden picker holds (`useGardens`): a read there puts
  its list in the calendar's copy, and a garden opened, renamed, deleted or
  left changes that copy in place. A seedbed activity it previews reads its
  garden's seedbed through the workspace's query (`useGardenSeedbed` in
  `features/seedbed/hooks`), so the workspace and the preview of the same
  garden share one read, and the preview of the garden shown reads none of
  its own.
- **The garden's drafts** are a fourth query, `draftsQuery` in
  `features/records/api/queries.ts`, read by the workspace while it is shown
  (`useDraftList` in `features/garden-workspace/hooks/useDraftList.ts`), by
  the same rules: a focus reads it once it is a minute old, quietly, and a
  refresh reads it whatever its age. A save, a rename, a copy, a close or a
  removal puts what it answered in the list's copy (`draftListed`,
  `draftUnlisted`). The draft the tab or the address names opens on the
  list's first answer, whoever read it, unless the person opened one
  meanwhile; a failed read is no answer, so the draft waits for Try again or
  the next read, and the address keeps naming it until the person opens the
  list of drafts or another page. While a read runs with nothing to show, the
  list says it is loading. A later read replaces one in flight, also before the
  list has an answer, so a copy made meanwhile is not lost to an older
  answer (`readNow` in `utils/askedReads.ts`). The open draft is held once, as it was opened and as it was
  last saved, and changes through named updates (`draftOpened`,
  `openDraftSaved`, `openDraftGone`, `bedOpened`).
- **The turns of the garden's drafts** are `gardenTurnsQuery` in the same
  file: for each area of the garden, the
  [turns](areas.md#staggered-planting) of the draft that counts for it, which
  Actual state draws on the recorded garden
  (`useDrawnInTurns` in `features/records/hooks/useDrawnInTurns.ts`). The
  query is keyed by the drafts as their list has them, each by its id, its
  version and when it was closed, so a draft saved, closed, reopened or
  deleted is a read of its own, as a newer record is for `latestRecordQuery`;
  no save marks it. The hook only looks at the list, which the workspace
  reads, and reads the turns while the drawing is on screen: a draft that
  saves itself under a hidden Actual state asks nothing, and the page reads
  them once when it is shown again. The turns read last stay drawn while a
  read runs, a garden without drafts reads nothing, and a read that fails
  draws no turns and says nothing. The turns are never put in the recorded
  garden's copy: a save and a comparison read that one.
- **The calendar feed** is a query of its garden, `calendarFeedQuery` in
  `features/calendar/api/queries.ts`, read while the Calendar sync sheet is
  open (`useCalendarSubscription`). The feed is the owner's own setting,
  not work of the garden, so its save stands apart from the save of the
  garden's page. A save, a reset or a disable marks the feed, which is read
  again before the change answers, and a read that started before gives
  way. The filters being edited are held with the feed they were
  edited from, so a read that brings another feed drops them. Reload, and
  the read again after a change refused because the feed changed, hold the
  sheet while they run and say why they failed; a read the store makes on
  its own fails quietly once the sheet has something to show.
- **The care a garden puts aside** is a query of its garden, `careMarksQuery`
  in the same file, read where the care to do is listed (`useCareDue`). The
  care to do is worked out from it on every draw and kept nowhere. A skip, a
  care no longer followed or one taken back marks the choices, which are
  read again before the save answers. Those choices, care planned or
  recorded from that list, and the materials corrected on work already done
  (`useCareDue`, `useCareWork` and `useAmendmentsForm` in
  `features/calendar/hooks`), are saved through the save of the screen they
  are drawn in (`features/records/hooks/workSaveScope.ts`): the garden's
  page sends them as changes of the workspace
  (`garden-workspace/hooks/useWorkspaceWorkSave.ts`), which puts the
  activity the save answered in the copy of the garden's work and reads the
  work again, and the plan of a draft sends them through its runner
  (`planning/hooks/usePlanWorkSave.ts`) and tells the page the activity.
  Work of another garden, changed from the full calendar, is marked out of
  date and read again before the save answers.
- **The photos of a garden's work** are one query of its garden,
  `workPhotosQuery` in `features/records/api/queries.ts`: the paths of the
  photos of every activity, record and day, read once for all the entries
  on screen (`useWorkPhotos` and `useGardenPhotos` in
  `features/records/hooks/useWorkPhotos.ts`). A save of the photos of work
  or of a day marks it out of date, through the same save of its screen,
  and so do a recording that sent photos (the `marks` of
  `useRecordingPhotos`, which the form's save takes) and the undoing of an
  activity (the `marks` of the workspace's change, or of the plan's
  request): each save answers once the photos on screen were read again.
  The files themselves are `photo` data.
- **The areas of the bed an activity was done on** are read while the form of
  its materials is open (`useWorkAreas` in `features/calendar/hooks`): the
  areas as the activity was planned, which are `plannedAreasQuery` in the
  same file, keyed by the activity's version, with the numbers of the
  recorded garden once the work is done, or those of the recorded garden
  when no draft planned it. The recorded garden is the copy the workspace
  already reads. The form offers to try again when a read fails.
- **The notes** of a garden are read a page at a time, the newest first,
  each list by its filters (`notesListQuery` in
  `features/notes/api/queries.ts`, read with `useNotesList`). **Load more**
  reads the next page; a list read again reads as many pages as it shows, so
  it keeps as many notes. A saved or deleted note, and **Refresh notes**
  beside the filters, mark every list of the garden (`notesKey`) and read
  those on screen again: a list hidden behind a form, or on the phone's
  notes tab under a note opened from the recap, is on screen for the store,
  so it shows the change when it is shown again, and one not open reads the
  notes when it opens. The notes screen holds whether such a read runs and
  whether the last one failed (`useGardenNotes`); its list says "Loading
  notes" while it runs and the error while its own read stays failed, as it
  does for the first read and for **Load more**. The list's own **Refresh
  notes**, under an error, tries again what failed: the next page after
  **Load more**, else every list of the garden. A read the store makes on
  its own, on a focus or a reconnect, keeps the notes shown and says
  nothing.
- **A garden's editors** are read by its owner while the sharing panel is
  open (`membersQuery` in `features/gardens/api/queries.ts`, read with
  `useGardenSharing`). Adding or removing an editor reads the list again
  after the change, and **Refresh access list** reads it on its own; either
  read's failure shows until a read answers, and the list on screen stays
  while it is read again. A read the store makes on its own fails quietly
  while a list is shown.
- **A composter's fill readings** are read a page at a time up to the
  day shown, the latest first (`composterReadingsQuery` in
  `features/composters/api/queries.ts`, read with `useComposterReadings`).
  **Load older readings** reads the next page. After a conflict, or a first
  read that failed, the fill section offers **Reload**, or **Try again**: it reads
  the garden first after a conflict, and then has the store read the latest
  page alone, in the place of all those shown. A saved reading marks the
  readings, which are read again before the save answers. A reading is an
  observation, as a note is, not work of the garden: its save stands apart
  from the save of the garden's page. A save that failed marks the
  readings, so the store's next read of them, from the form open on a focus
  or a reconnect or from one opened again, reads them anew. A read the
  store makes on its own fails quietly while readings are shown.
- **Not in the store.** The address the browser makes for a downloaded
  photo (`usePhotoUrl` in `shared/photos`) is made while a screen shows the
  photo and let go when it does not: such an address is no data to keep, and
  the photo itself stays in the store. The planner
  reads what a plan opens with once, as it opens (`useDraftPlanReading`), and
  again for Reload plan, and words a failure while drawing, so a language switch reads nothing.
- **The catalogue** is read once and trusted for an hour. `features/catalogue/api/queries.ts`
  has one query for each part (plants, seed mixtures, mulch materials,
  reference data, products, translations) and one for the administrator
  flag; every screen reads those copies through a hook, so a second bed, or
  Crops opened after Families, asks the server nothing. No data carries the
  flag: a section reads it beside its data and shows its list once both are
  known, and a failed check shows the list as to a reader
  (`hooks/useCatalogueSection.ts`). The mulch materials and the
  reference data keep only their own rows: a screen reads them with the
  plants query beside them and puts the two together whenever either
  answers (`features/catalogue/hooks/useWithPlantCatalogue.ts`;
  `fetchWithPlantCatalogue` outside a screen). No query keeps a copy of another's
  data, so the living choices and the reference data's crops, families and
  cultivars are always the copy the Crops list shows, a Refresh reads both,
  and a save asks for each once. The regions a garden may be in
  (`coveredRegionsQuery` in `features/gardens/api/queries.ts`) are kept under
  a catalogue key too, so a catalogue save or import reads them again.
  The flag's read names nobody: the table's row rule shows a person only
  their own row. Every catalogue save, removal and import marks the whole
  catalogue out of date and waits, with its form still busy, until the parts
  on screen were read again (`readCatalogueAgain` in
  `features/catalogue/api/queries.ts`); no list is patched by hand. The
  reads on screen, the flag among them, are read again together, each once
  (`reloadCatalogue`, which `readCatalogueAgain` and `catalogueSaved` wrap);
  a failed check fails no reload, as the page that reads it says so with its
  own Try again, and it stays known while it is read again, so what is shown
  stays (`hooks/useCatalogueAdmin.ts`).
  The family and crop, mulch material, product and seed
  mixture forms save through `features/catalogue/hooks/useCatalogueForm.ts`,
  on `useSave`, and the reference form through
  `reference/hooks/useReferenceSave.ts`, which does the same. A new entry goes
  in under an id its form names when it opens and keeps until it saves: a
  press again after a lost answer sends that id with what this press holds,
  and the database writes it over the row the first press made while that row
  is at its first version (`saveRow` in `shared/supabase/database.ts`, and
  `save_seed_mixture`); a row changed since is a conflict. A read that fails
  after a save leaves the form saved, keeping what it wrote so its next save
  starts from it, and says the catalogue could not be read again
  (`utils/saveWords.ts`); what it wrote waits in the store, apart from the
  reads, until a read succeeds, and a form opened on that entry again starts
  from it (`keepWritten` and `writtenEntry` in `api/queries.ts`). A removal
  (`hooks/useCatalogueRemoval.ts`) closes and says the same of the lists, and
  a Refresh that reads takes those words away. The crop editor
  (`plants/hooks/useCropEditor.ts`) saves on `useSave` too and reads the
  catalogue again; when that read fails its draft counts as saved and it says
  so, and its next save waits for
  **Refresh saved entry**, which its words name; meanwhile the draft is the
  one written (the reducer's `saved`: removed rows gone, changed inherited
  rows the entry's own) and the photo the one saved. A press whose answer was
  lost is kept as it was sent and goes again first, under its request id
  (`plants/hooks/useCropSave.ts`): `save_crop` answers the versions of what it
  wrote, and only what changed since is saved on top (`plants/utils/writtenCrop.ts`).
  **Discard changes** forgets it and reads the entry again. The catalogue is
  marked out of date from the lost answer on, so an entry left then opens as saved.
  Its draft changes through one reducer of named
  actions (`plants/utils/cropDraftReducer.ts`), and what each row is beside
  the draft as loaded (`rowStatus` in `plants/utils/cropEditor.ts`) decides
  the dirty check, the row badges and the changes saved. An import still says
  the catalogue was saved and asks for a refresh before saving again
  (`catalogueSaved`); the language form marks the catalogue out of date
  (`marks` of `useSave`) and says nothing of a read that fails. **Refresh catalogue** reads
  the whole catalogue again in the same way: the button says "Refreshing
  catalogue…" while it reads and, when a read fails, says why under it, and
  the section keeps what it shows (`CatalogueRefresh`).
- **Focus.** The library listens only for the page becoming visible; the
  set-up also tells it when the window gets its focus back. It is the one
  file that listens for focus to read data again
  (`tests/architecture/server-reads.test.mjs`).
- **Timing.** The library hands loaded data to the screen in the same task
  as its answer (`notifyManager.setScheduler(queueMicrotask)`), in the app as
  in the tests.

## Backend boundary

Myco runs on Supabase: Postgres with Supabase Auth, Storage, PostgREST and Edge
Functions. It supports no other backend. Supabase is still confined to a known
set of files, so a later move to another provider rewrites those and nothing
else:

- **Repositories.** Every `*Repository.ts` file takes and returns Myco types,
  such as `SavedGarden` or `CatalogueExport`, and is the only place that builds
  queries, calls RPCs, Storage or Edge Functions. Their exported signatures are
  the contract: a rewrite for another provider must keep them, and the type
  checker enforces that on every caller. Repositories have no separate
  interfaces because most behaviour lives in the database. The PGlite tests
  check that behaviour against the real SQL.
- **`src/shared/supabase/`** holds the client, the codes the database refuses
  a request with (`errorCodes.ts`) and the helpers a repository asks the
  database through. Only repositories import the client, `database.ts` and
  `paging.ts`; the codes are open to every file
  (`tests/architecture/backend-boundary.test.mjs`). Each helper throws the
  app's one error, `DataError`, in the words the caller hands it:
  - `paging.ts`: `readAll` reads a whole list page by page, `readAllAfter`
    reads one by key, so a row added meanwhile is neither skipped nor read
    twice, and `readPage` reads one page of a list a person pages through.
  - `database.ts`: `readOne` reads one row (no row is `gone`), `saveRow`
    updates a catalogue row where its version still matches or inserts a new
    one (no row back is a `conflict`), and `call` runs a database function.
    The table, the columns and the arguments stay written out at the call, so
    `tests/architecture/database-surface.test.mjs` checks them against the
    database. `dataOf` gives the data of any other database answer, and
    `resultOf` that of the account, the files and the Edge Functions, in the
    type the service declares.
  - `rows.ts`: the checked column readers. A row arrives as loose JSON; a
    reader returns a column in its type or fails with the column's name.
  - `timeZone.ts`: `browserTimeZone` names the person's time zone, which a
    write sends when the database must know their "today".
  - `address.ts`: `supabaseAddress` says where the client asks. A built app
    asks `VITE_SUPABASE_URL`; under the dev server it asks the page's own
    host, so a phone on the same network reaches the local stack.

  The client is made with the library's own read retries off: a read is asked
  once, and the app decides about a second try.

  A repository throws nothing but `DataError`: it never reads the client's
  `error` itself and never throws a plain `Error` or a bare object. The words
  of a failure are a table (`ErrorTexts`) beside the repository, in a
  `*Errors.ts` file, so a test stand-in words its failures with the same table.
  The table holds only what the operation says differently: a lost connection,
  a change someone else made and an unknown answer read the same everywhere
  (see [Error codes](database.md#error-codes)).
  A screen shows the error as it was thrown, with `errorText`.
  `tests/repository/shared/offline.test.mjs` calls every exported function of
  every repository while no answer comes and expects an `offline` `DataError`;
  `tests/architecture/backend-boundary.test.mjs` refuses a repository that
  handles a failure on its own.
- **Auth** has an explicit interface, `AuthPort` in
  `features/account/types/authPort.ts`, with Myco's `AppUser` (`id`, `email`, `language`,
  `mustChangePassword`;
  declared in `shared/account/appUser.ts` so every layer can name it)
  and `AppSession`. The UI never sees the provider's user type. `supabaseAuth`
  in `authRepository.ts` implements it; `main.tsx` hands it to `AuthServiceProvider`,
  and a test or another provider hands a different one. Changing only the auth provider means
  writing a new `AuthPort`. The provider also builds the app's one session from
  the port's `observeSession`: `shared/account/sessionStore.ts` observes while a
  screen reads it and keeps the same value while the user does not change, so
  a token refresh renders nothing. `useAuthService()` and `useSession()` throw
  outside a provider.

`tests/architecture/backend-boundary.test.mjs` fails when any other file
under `src` imports `@supabase/*`, the client, `database.ts` or `paging.ts`.

### Moving off Supabase

Nothing in the app or the scripts runs on another backend today. If Myco moves,
this is the work, in the order it would be done:

1. **The database.** The migrations use only this much of Supabase, listed in
   [`tests/support/supabase-stand-in.sql`](../tests/support/supabase-stand-in.sql):
   `auth.uid()`, the `auth.users` columns `id`, `email` and
   `email_confirmed_at`, `storage.buckets`, `storage.objects`, and the
   `anon`, `authenticated` and `service_role` roles. The stand-in holds a
   little more, for the tests: `raw_user_meta_data`, where Auth keeps a
   person's language, the role `supabase_auth_admin` that owns `auth.users`,
   and `service_role` passing the access rules. The database tests run every migration on PGlite with that file in
   place of Supabase, so a migration that needs more fails them, unless the use
   sits inside a PL/pgSQL function that no test calls. On another Postgres
   host, a platform file with the same contents would be applied before the
   first migration. Until 14 December 2026 Myco kept that path working, and
   three small pieces made it:
   - **The runner.** `scripts/db/migrate.mjs` read `MYCO_PLATFORM`, `supabase`
     or `postgres`, and stopped when it was missing beside a
     `MYCO_DATABASE_URL`. Its check of the database, which today refuses one
     without the `supabase_admin` role, went both ways: with `postgres` it
     refused a Supabase database too, because the platform file would replace
     `auth.uid()` there. For `postgres`, `up` ran the platform file just
     before the first pending migration, each time, so the file can be run
     again without harm. A connection to another host also needs its own
     certificate in place of Supabase's (`scripts/db/connection.mjs`).
   - **The platform file.** It was `db/platform/postgres.sql`, with the
     contents `supabase-stand-in.sql` has today, apart from the role
     `supabase_auth_admin` and what belongs to it, and `service_role` passing
     the access rules, which were added to the stand-in later and are needed.
   - **The check.** The CI job that ran the tests had a `postgres:17` service,
     the major version of production. With `MYCO_PLATFORM=postgres` it ran
     `npm run db:migrate`, then `npm run db:status -- --strict`, which had to
     find nothing pending and nothing to warn of. PGlite cannot take its place:
     the tests run on Postgres 18.
2. **The frontend.** Rewrite the `*Repository.ts` files and
   `src/shared/supabase/`, keeping the repositories' exported signatures, and
   write a new `AuthPort`.
3. **The Edge Functions and the account command.** Rewrite the entry points
   `supabase/functions/*/index.ts`; their logic, such as `ical.ts` and
   `token.ts`, is already provider-free. `scripts/accounts/account.mjs`
   makes accounts through Supabase's admin API.
4. **Deployment and project setup.** Replace the Supabase steps in
   `.github/workflows/deploy.yml` and [deployment](deployment.md), and the
   setup each Supabase project holds outside the code: the photo cleanup
   schedule (Supabase Cron, with its key in Vault), the Auth settings (Site
   URL, redirects, email), and the photo files in the `garden-note-images`
   and `catalogue-images` buckets.

## Invariants when making changes

- Work in centimetres through model and persistence code. Convert to pixels at
  the canvas boundary. Keep 5 cm alignment, containment, no-overlap checks,
  per-edge clearances and valid crop/row capacity across move, resize, split,
  copy and save. Update client and PostgreSQL validation together when changing a
  saved format. Saved layouts use `areaPlan` version 6 only, so a format change
  must keep stored drafts and records valid.
- Write code by the rules in [Code style](code-style.md): named numbers with
  their unit, read-only domain data, no ref read or written while rendering,
  keys that belong to the item, no effect that only copies state, named flags,
  written return types and a header on every logic file. Each names the lint
  rule or the architecture test that holds it.
- Keep catalogues separate from garden ownership. Owners and added editors can
  work in a shared garden. Owners control membership and deletion. Catalogue
  writes require separate administrator rights. Preserve RLS and RPC checks
  alongside UI gating.
- Use the existing save queue (`GardenSaveQueue.ts`), expected revisions and
  request identities, which `useSave` keeps until the save succeeds.
  Serialize writes and preserve recoverable edits after failure. Conflicts
  require reload/review. Use the latest saved revision before scheduling or
  recording. Garden metadata and draft versions protect different writes.
- Completing scheduled work uses its frozen change and applicable recorded scene.
  Keep the frozen scope stable through later draft edits. Corrections target one
  record and retain a recovery copy. Plant outcomes validate against the current
  layout revision. Their record takes the occurrence date, or the date of the layout
  it builds on when that is later; the outcome always keeps the occurrence date.
- Use stable catalogue and geometry identifiers, including in mixed patterns and
  when a catalogue row is removed. Apply translations at display time.
  A locale change should preserve current fields, selection and Undo.
- Treat draft corrections, pending form fields and committed operations as
  separate states. Check Save/Discard/Stay, focus return and failure recovery
  when changing navigation, including on phone-width layouts.

## Verify changes

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run build` from the repository root.
`npm run format` applies the one code format; the pre-commit hook does the same.
`npm run typecheck` also checks the TypeScript files under `tests/` (the `*-modules.ts` entries and the
stand-ins) through `config/typescript/tsconfig.tests.json`; the `.mjs` tests themselves are not type-checked.
`npm run test:random` runs the suite in a random order and prints the seed, as CI does: each test
makes the data it reads, so it passes alone and in any order. CI runs the files in halves, side by
side; `TEST_SHARD=1/2 npm run test:random` is the first. To repeat an order, give Node the printed seed
before the file pattern, which `npm run … --` cannot do: Node ignores an option written after the pattern.

```sh
node --test --test-global-setup=tests/support/global-setup.mjs --test-randomize \
  --test-random-seed=<seed> --test-shard=1/2 "tests/**/*.test.mjs"
```

What lint and the architecture tests hold, and how a lint count is lowered, is in [Code style](code-style.md#the-checks).

Tests are grouped by what they need to run, then by app area:

| Folder | Holds | Run alone with |
| --- | --- | --- |
| `tests/unit/` | pure functions, nothing but Node | `npm run test:unit` (all files in one process) |
| `tests/ui/` | React components and hooks in jsdom, repositories replaced by stand-ins | `npm run test:ui` |
| `tests/repository/` | repositories against a Supabase client with mocked HTTP | `npm run test:repository` |
| `tests/database/` | migrations, row security and RPCs in PGlite, in folders named after a migration | `npm run test:database` |
| `tests/architecture/` | static rules about the code and the tests | `npm run test:architecture` |
| `tests/browser/` | smoke tests of the real app in Chromium, on a computer and a phone, against the local Supabase stack | `npm run test:browser` (not part of `npm test`) |

The browser smoke tests need the local stack (`npm run db:start`, with the
migrations applied) and a catalogue whose planting calendar covers Lombardia,
where they make their gardens; `db/sample-catalogue.json` is one. The tests that
plant an area take the first crop of the catalogue, whichever it is: the one of
the base dressing needs that crop to have a feeding level, and the catalogue a
material to feed it with. The one of the care to do chooses `Tomato` by its
name: it needs a catalogue where that crop follows a care that counts its days
from the planting. The sample catalogue has all of these. They build the app with the local settings into a folder of
their own and serve it with Wrangler, so it answers with the hosted app's
[security headers](deployment.md#security-headers); a test fails when the app
does something those forbid. Each test signs in as
a new confirmed account it makes through the local stack's admin API and
deletes afterwards with its gardens; `tests/browser/support/local-stack.mjs`
refuses any stack that is not on this machine. They are run before each
release, not on every push. A phone test carries the `@phone` tag; the phone
shows a garden's recap, so a phone test does the editing in a computer's
browser first (`onComputer`). A known bug is marked with `test.fail(true,
'red: …')`, which keeps the run green and fails once the bug is fixed; none
is marked today.

`tests/architecture/test-layout.test.mjs` fails when a test file sits outside
these folders or uses another category's harness. It also checks the name of
the area folder. A unit test's area is a folder of `src/domain`, or of
`src/features` for a feature's pure module; a UI or repository test's area
is a folder of `src/features`; and either may be `shared`. A database test's folder is named after a migration:
`202612130013_activities.sql` gives `tests/database/activities/`. Beside its
tests, an area folder may hold the `*-modules.ts` files they build. To run
one file, use
`node --test tests/database/activities/draft-activity-planner.test.mjs`.
What the tests share lives in `tests/support/`:

- `loader.mjs` builds a piece of the app with Vite and imports it; every test
  that needs app code goes through it. It runs the React plugins of
  `vite.config.ts`, the React Compiler among them: both take the one list in
  `config/vite/react.ts`, so a test runs the code the app ships, and a component the
  compiler cannot compile fails the tests as it fails the build.
  `compile-cache.mjs` keeps each compiled file in `node_modules/.cache`, under
  a key made of its text, its path, the package versions and `config/vite/react.ts`;
  a clean install empties it, and the first run after one takes a few seconds
  longer. Built code never gets the real Supabase
  client: the loader swaps in a stand-in, found by the file an import leads to,
  so it holds wherever a module is moved. The stand-in hands out the client a
  test put in `globalThis.__mycoAuthClient`; without one, every call throws "No
  stand-in for this call" and is noted, so a repository a UI test forgot to
  replace fails the test instead of showing a lost connection.
  The query library is always left out of a built module, so the hooks in it
  and the store a harness provides are of one copy.
- `ui/dom.mjs` holds the test's store of loaded data (`queries()`): made by
  the app's own factory with retries off, so a failed read shows at once, a
  new one for each test and emptied after it. `render` and the shell root of
  `shell.mjs` put it above what they draw (`withQueries`); a test that mounts
  `App` hands it over as `createClient`.
- `stand-ins/` holds one stand-in per repository a UI test replaces, in
  TypeScript. Each one imports the real module's type, types every export as
  the real one and ends with `standsInFor<typeof Real>({ ... })`, so a missing,
  extra or changed export fails `npm run typecheck`. A refusal is the error the
  real repository throws: a database code (`refusal('40001')`) worded by the
  repository's own table (`wordedBy(activityTexts)` from
  `stand-ins/failures.ts`), never a plain `Error`. The stand-ins read and
  write one object, `globalThis.__fixture`, whose keys are typed in
  `stand-ins/fixture.ts`: the data each repository returns, the lists a
  write is logged in (`writes`, `draftWrites`, `removals`, ...), the
  database code a save or removal is refused with (`saveError`,
  `removalError`) and gates a test holds open or makes fail (`draftSave`,
  `saveWait`, ...). A stand-in hands out copies, so a test changes the data
  before the screen reads it. `stand-ins/plugin.mjs` is the Vite plugin a
  harness adds to swap the repositories for them. A test never fills
  `globalThis.__fixture` by hand: `stand-ins/fixtureBuilders.ts` has one
  builder per screen (`workspaceFixture`, `layoutEditorFixture`,
  `catalogueFixture`, `gardensFixture`) that lists the keys its screen's
  stand-ins read and refuses any other, so a misspelt key fails the test.
  `failing('saveDraft')` on a built fixture makes that request fail, by
  default as with no connection. The harnesses import the builders straight
  from the `.ts` file, which Node runs by stripping the types.
- `editor.mjs` loads the garden workspace with the stand-ins and, unless a
  test asks for the real one, a stand-in for the canvas. The canvas stand-in
  keeps the props it was given, grouped as the real canvas takes them, and
  `canvasProps()` returns them: `canvasProps().selection.onSelect(id)` for
  the bed's area drawing, `canvasProps('garden')` for the garden drawing on
  screen, with its `selection` and, as `handlers` and `mode`, what the screen
  placed around it to say what may be changed. It also attaches to the camera handle it is given, as the real
  canvas does, and keeps the moves that reach it from the time it is drawn:
  `cameraMoves()` lists those of the area drawing on screen,
  `cameraMoves('garden')` those of the garden drawing on screen. Its build, `editor-modules.ts`, also mounts the garden editor as
  the workspace does, under a plain header, through `garden-page.tsx`, which
  saves into the fixture's `saves`; the test mounts it inside the navigation.
- `ui/navigation.mjs` mounts a screen inside the workspace's navigation of its
  bundle (`inWorkspace`, `renderInWorkspace`), as the app mounts every screen:
  a screen with none above it fails.
- `async.mjs` holds `tick`, which waits for one turn of the event loop.
- `shell.mjs` mounts a screen inside the app shell, as the app does, and
  `session.mjs` gives a screen mounted without the account service a session
  that stays signed in as one user.
- `source-tree.mjs` reads and parses the app's source files for the
  architecture tests that need more than a text pattern, and `kept-on.mjs`
  reads from a compiled file what the React Compiler keeps between renders.
- `ui/dom.mjs` is the jsdom page every UI test runs in: the browser globals,
  what jsdom lacks (dialogs), React, the page's root (`setRoot`, `freshRoot`,
  `render`, `unmount`) and `labelled`, which finds a field by its label. After
  each test it unmounts the root, clears browser storage and fails the test if
  it reached Supabase without a stand-in, or if its page ever said the mark a
  saved text holds for the numbers of its areas (`drawnMarks`, see
  [areas](areas.md#area-numbers)): in its words, in an attribute or in a
  field. A root stored over one still mounted is refused at once: the dropped
  root would stay mounted, and its timers would keep the test file from ever
  ending. The harnesses of `ui/` open their page with `freshRoot`, which
  leaves an open page first, so a test may open the workspace or a bed twice.
  It also makes `assert.equal`,
  `deepEqual` and their kin compare page nodes themselves and report a failure
  as `<button "Plan sowing">`: left to `assert`, a failed comparison diffs the
  whole document and runs for minutes.
- `ui/` also holds what the UI tests of one screen share: the screen built
  with the stand-ins (and, for the catalogue page, stubs of the screens around
  it), and the helpers that drive it. `workspace.mjs` serves
  the garden workspace tests, `layout-editor.mjs` the layout editor tests and
  `catalogue.mjs` the catalogue page tests, in whichever area folder a test
  sits; `work-calendar.mjs` adds the full calendar over two gardens. The first two build `editor-modules.ts` through `editor.mjs`;
  `catalogue.mjs` builds `catalogue-page-modules.ts`. `workspace.mjs` opens a
  garden through the app's `AppShell`, signed in, as the app does,
  so the app's shell owns the full calendar there too; `openPageAlone` mounts
  the garden's page without the shell, for the one test that watches what the
  page reports to it. A helper does what its name says and nothing more, and
  fails naming the step that is missing: `click(label)` only clicks, and a
  test that needs more says so (`deselectBed()`,
  `openFromMenu('Catalogue')`, `showCatalogueSection('plants')`). A helper
  only one test file uses stays in that file.
- `database.mjs` builds a database from the Supabase stand-in
  (`supabase-stand-in.sql`) and every migration. `npm test` builds it once
  per run (`global-setup.mjs`, through Node's `--test-global-setup`) and
  each file opens a copy; a file run on its own builds it itself.
  `databaseCopies` does the same inside one file: it builds a prepared
  database once and gives each test its own copy. A database's `db.as(user)`
  chooses who its session acts as, and `rejectsWith(promise, code)` checks
  the SQL error a call ends with.
- `supabase-client.mjs` gives the repository tests a real Supabase client
  whose requests are answered in the test (`fakeSupabase`).
- `fixtures/` holds the beds, plans and catalogue used by
  more than one test file, the two components the loader's tests compile, and
  `garden-file-2.json`, a whole garden's file as format 2 wrote it, which
  must always import. `fixtures/activities.mjs` holds the database call helpers
  the activities and records tests share. `fixtures/function-rows.mjs` holds
  one row for each kind of row a database function returns; repository tests
  answer function calls with `functionRow`, which refuses a column the row
  lacks, and `tests/architecture/database-surface.test.mjs` checks each row's
  columns and values against the schema.
- `modules/` lists the app modules that tests of more than one category load
  together. A list only one test file loads sits beside it as `*-modules.ts`.
- `plan-corpus/` holds the plan corpus and its recorded results; see
  [Planting](planting.md).

TypeScript and bundling are separate checks from the tests.

For interaction changes, exercise a desktop and narrow browser view with an
isolated garden. Follow Drafts → bed → area → Actual state → Drafts, including
an unfinished field, Undo, and a failed save or conflict. For schema changes,
exercise a fresh migration chain and representative saved documents. Use
the local Supabase stack (`npm run db:start`), then the dev project, to verify Auth,
roles, Storage and RPCs where those services are affected. Migrations may use only the
part of Supabase in `tests/support/supabase-stand-in.sql`; the database tests
check this ([Moving off Supabase](#moving-off-supabase)). See [deployment](deployment.md) for release smoke checks.

## Starting from a clean clone

A clean clone contains the app, migrations, tests and these guides, and no
data. Migrations leave the catalogue empty: its content comes from a catalogue
file, as described in [catalogue transfer](deployment.md#catalogue-transfer).
Use `.env.example` to recreate the browser configuration for a project, and
`npm run db:status` with that project's `MYCO_DATABASE_URL` to confirm its
migration state. [Local development](deployment.md#local-development) has the
steps for the local stack.
