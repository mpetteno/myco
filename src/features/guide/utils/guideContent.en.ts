/*
 * The text of the Help screen in English: the introduction and one entry per topic. A topic's
 * keywords are searched but never shown. See docs/localization.md, "Fixed frontend messages".
 */

export type GuideTopic = { title: string; summary: string; details: readonly string[]; keywords: string };

export const englishGuide = {
  intro: {
    description: 'Myco is a garden planner and work log for designing beds, growing crops and tracking seasonal work.',
    workflow: [
      'Open or create a garden. Check Actual state for the recorded layout and Calendar for work.',
      'Use Drafts to plan beds, planting areas, mulch and seedbed sowings.',
      'Choose Plan draft to schedule work. Use Record done after each activity.',
    ],
  },
  topics: {
    gardens: {
      title: 'Create and manage gardens',
      summary:
        'A garden holds your layout, drafts, seedbed and work history. Give it a location to get regional growing guidance.',
      details: [
        'Choose Create a garden and enter a name, width, length and region. Adding a city is optional. Dimensions use a 5 cm grid.',
        'In Actual state, select the garden name to switch gardens or create another. Use Refresh gardens to look for newly shared gardens, and Reload this garden to see what others changed in the open one.',
        'The owner opens Garden settings to rename the garden, change its location or share it. Change the layout dimensions under Garden size in a draft. The new boundary must contain every bed.',
        'An owner can use Delete garden in Garden settings. This permanently removes the garden for everyone who shares it, with its drafts, work, notes and photos.',
        'To move a garden or keep a copy, choose Garden settings → Export garden. It downloads one file with the drafts, work, seedbed, notes and photos. In the list of gardens, Import a garden makes a new garden of yours from that file. It never changes a garden that is already there.',
        'The file leaves out the people the garden is shared with and its calendar link. If the import names crops that are not in this catalogue, the garden still opens, without advice or care notes for them.',
      ],
      keywords:
        'new vegetable plot rename dimensions location region city delete remove export import file copy backup move',
    },
    phone: {
      title: 'Find your way around on a phone',
      summary: 'Recap opens the latest recorded garden, with its beds, composters and recent completed work.',
      details: [
        'Choose View garden map or Seedbed to inspect the recorded state. Open a bed from the list to see its areas, or choose View bed map to use the drawing.',
        'Open Activities for overdue, today and upcoming work, or switch to Completed. Open a planned activity to read instructions, preview the layout or record it when the work is done.',
        'Use Notes for the garden notebook. Drafts and Garden settings are on Recap. The full calendar is in Menu → Calendar.',
        'To open Myco like an app, add it to the home screen from the browser’s Share button or menu. It then opens full screen from its own icon. On an iPhone you sign in once more the first time.',
      ],
      keywords: 'mobile phone recap map tabs overview drafts settings agenda home screen install app icon',
    },
    sharing: {
      title: 'Share a garden and recover saves',
      summary:
        'Owners can grant editing access by email. Myco autosaves valid draft edits and asks you to review conflicts when someone else has saved a newer version.',
      details: [
        'Open Garden settings → Share garden and enter the confirmed email address of an existing Myco user. Access starts immediately. The other person can open or refresh their garden list to find it.',
        'Shared editors can change the garden’s drafts, record its work and export it. Owners rename the garden, change its location, manage the editor list and can remove access. To load someone else’s latest edits, open the list of gardens and choose Reload this garden.',
        'To stop editing a garden someone shared with you, choose Garden settings → Leave garden. It leaves your list; the drafts you made stay in it, and the owner can share it with you again.',
        'Use Retry save after a failed save. If Myco reports a newer version, reload and review it before editing again. If sharing access was removed, discard your local changes and reload the garden list.',
        'Fix or discard incomplete fields when a navigation prompt appears. Switching gardens and signing out wait for pending saves.',
      ],
      keywords: 'invite member collaborate permissions owner autosave sync error conflict offline',
    },
    drafts: {
      title: 'Create and manage drafts',
      summary:
        'A named draft is an editable garden arrangement. Use drafts to try different layouts and planting plans while Actual state shows what you have recorded.',
      details: [
        'Choose Drafts, select a draft, then choose Go to draft. Created by starts with your drafts. Choose another author or Everyone to find shared drafts. Authors show by their account email; someone who left the garden shows as Former member.',
        'New draft starts from today’s recorded layout or an empty garden. Use New draft from this version when inspecting a specific arrangement, or Duplicate draft to copy the active draft.',
        'Select the active draft name to reopen the list of drafts. From there you can rename or delete a draft, inspect its scheduled activities, or record the draft without scheduling.',
        'After recording work and finishing any pending activities, choose Close draft. Use Reopen draft under Closed drafts to work on it again.',
        'Valid edits save to the draft as you work. Scheduled activities and completed records keep their own saved arrangements when you edit or delete the source draft.',
      ],
      keywords: 'version working design plan alternative duplicate copy autosave creator',
    },
    beds: {
      title: 'Lay out beds and inspect the drawing',
      summary:
        'Beds are the rectangles that hold your planting areas. Select a bed to edit it in Drafts or inspect it in Actual state.',
      details: [
        'Use Add bed in a draft. Drag a bed to move it, or use Resize bed to reveal its handles. Beds snap to the 5 cm grid and must stay inside the garden without overlapping.',
        'Choose Edit bed to open the bed editor. Its Settings controls let you enter the bed’s name, size and position. More bed actions contains Copy bed and Delete bed. Clear the selection to use Paste bed.',
        'Scroll with two fingers or the mouse wheel to move the view. To zoom, pinch, or hold Ctrl or Cmd and turn the wheel. Pan view lets you drag the view, and Focus bed or Focus area zooms to a selection. Fit garden or Fit bed restores the full drawing. The view can rotate to fit while positions still follow the original axes.',
        'Each area shows the crop planted in it and, where there is room, its cultivar. In a small area the name is shortened: zoom in to read all of it. On the bed’s drawing, an area too narrow for a name shows its number.',
        'With the keyboard, on the drawing, Shift and the arrow keys move the view, + and - zoom, and in a draft Alt and the arrow keys move the selected bed by 5 cm.',
        'Summary shows total plants, number of beds and their footprint. Bed summary shows area sizes, plant and row counts, seed quantities, mulch and companion guidance. Totals follow the layout you are viewing.',
        'In Actual state, use Inspect bed and select an area to read its saved planting and mulch details. On desktop, double-click a bed to open it or an area to focus it.',
        'To rename a bed, select it in a draft and choose Rename bed beside the map. In Actual state, Rename bed is in the bed’s summary, or on its screen when you open it from Recap on a phone. A bed not recorded yet changes its name in that draft only. For a recorded bed, the new name replaces the old one on earlier days, in drafts and in planned work, and no activity is recorded.',
      ],
      keywords:
        'canvas plot move enlarge dimensions resize handles rotate zoom pan summary recap measurements alignment gaps',
    },
    areas: {
      title: 'Edit planting areas',
      summary:
        'Divide a bed into areas with their own planting method and optional mulch. The drawing previews how your choices fit.',
      details: [
        'Open a bed in Drafts and choose Add area. Choose your planting purpose and method, then select the area on the drawing whenever you want to reopen its controls.',
        'Drag an area to move it or use Resize area and its handles. Area position & size takes precise values relative to the original top-left corner of the bed.',
        'Split selected area divides it in two if both parts fit. Use Remove selected area for one area or Delete all areas in the bed’s Summary to remove all areas and their mulch layers, once you confirm. You can undo while the editor is open.',
        'Resizing can adjust neighbouring areas. A resize stops if the new layout would exceed the bed or leave too little room for a planting pattern or its minimum clearances.',
      ],
      keywords: 'rectangle zone plot resize split divide position remove clear planting geometry',
    },
    rows: {
      title: 'Plant rows and mix crops',
      summary:
        'Use Plant rows to lay out individual plants. Choose one crop, alternate whole rows, or alternate plants within each row.',
      details: [
        'Select Harvest crop, choose a crop and optionally a cultivar, then set the row direction and spacing. New areas start with two rows. Clear Number of rows to calculate as many rows as the chosen spacing allows.',
        'In Pattern, choose Single crop, Alternating rows or Alternating plants within rows. Use the sequence controls to order crops. Within rows you can repeat, shift or mirror the order across rows. Use separate areas for distinct crop blocks.',
        'Plant clearances sets the distance from each area edge to the outermost plants. Myco spreads the other plants and the rows evenly between them on the grid, so gaps can be wider than chosen; more rows than fit at the chosen distance stand closer. Red gap warnings flag close spacing.',
        'Use the preview and Bed summary to check actual distances and counts. Reset individual settings to their saved defaults.',
      ],
      keywords:
        'spacing border distance margins intercropping companion polyculture alternating seedling cultivar variety layout grid',
    },
    broadcast: {
      title: 'Broadcast sowing and green manure',
      summary:
        'Use Broadcast sowing to plan seed by weight over an area. Choose a harvest crop or a seed mixture for green manure.',
      details: [
        'For a Harvest crop, set Planting method to Broadcast sowing and pick a crop with an optional cultivar. For Green manure, select a seed mixture. Enter Sowing density in g/m² to calculate the total and the weight of each mixture component.',
        'In Plan draft, choose Sowing only, Autumn green manure or Spring green manure. The seasonal profiles schedule sowing and cutting together and suggest a window to check the plants.',
        'Record the sowing before the linked cut. Record the cut after the cover crop has stopped growing and you have spread the cuttings on the soil. The cut ends live growth in the recorded layout and adds a Green manure cuttings mulch layer.',
        'Take a linked cutting activity back to the draft, or cancel it, before removing its sowing.',
      ],
      keywords: 'cover crop seed mix seeding rate grams termination chop and drop mowing',
    },
    mulch: {
      title: 'Add mulch layers',
      summary: 'Attach mulch to a planting area to plan what covers the soil. Layers move and resize with the area.',
      details: [
        'Select an area and choose Add mulch layer. Pick a material and use Lower or Higher to arrange up to eight layers from bottom to top. Remove the last layer to leave the area without mulch.',
        'Myco leaves a 5 cm radius clear around each row plant. The top layer is the visible surface.',
        'Check the layer estimate. Bulk materials use depth to estimate litres, and sheet materials use square metres. The bed and garden summaries total each material.',
        'Organic and synthetic materials come from Catalogue → Mulch. Living mulch comes from eligible crops and cultivars. A living mulch layer records the cover you chose without adding plant positions or scheduling work.',
      ],
      keywords: 'straw compost leaves wood chips fabric ground cover organic synthetic living material layers order',
    },
    seedbed: {
      title: 'Sow and transplant from the seedbed',
      summary:
        'Seedbed planning in Plan draft helps you plan seedlings for garden areas. Actual state → Seedbed shows what remains from recorded work.',
      details: [
        'In Plan draft, choose Transplant for a row area. Pick each date in the same card, select its positions, and enter how many seedlings come from the seedbed. For many plants at once, choose Select a range, then press the first plant and the last.',
        'Use Plan sowing if you still need to sow the home-grown seedlings. In Seedbed planning, add a manual sowing for a crop without a destination or add extra seeds as a buffer.',
        'Use an existing sowing to link several transplant dates to the same batch. When survival guidance is available, review the suggested extra seeds before scheduling a new batch.',
        'In Record done, confirm which positions you transplanted and how many seedlings came from the seedbed. Use Record loss or discard in Actual state → Seedbed for separate stock adjustments.',
      ],
      keywords: 'nursery seedlings tray propagation germination start indoors balance inventory buffer surplus seeding',
    },
    advice: {
      title: 'Use crop and timing advice',
      summary:
        'Advice combines the garden’s regional calendar, catalogue recommendations and recorded history. Use it to compare crops and decide when to work.',
      details: [
        'In a draft, open Advice for Upcoming work and Crop ideas. In a bed, choose an area and open Advice to compare crop suggestions, their reasons, ground history and care guidance. Use a suggestion to replace a crop when it fits the area’s layout.',
        'Set the advice date when planning ahead. Rotation looks at what was recorded on the same ground. Gaps in your records leave that history unknown.',
        'Crop ideas are calculated in your browser from the current draft and the references and history it has loaded. The suggestions and advice date are temporary. Applying a crop choice saves the resulting draft edit through autosave.',
        'Plan draft shows upcoming regional planting windows and seedbed timing where available. If crops have no shared window, review each crop’s timing and choose the date manually.',
        'The planner highlights calendar dates that match the crop or cultivar’s Moon preference when data is available. You can choose a different date based on weather, soil, crop maturity and available seedlings.',
      ],
      keywords:
        'recommendations suggestions companion rotation sunlight watering feeding depth calendar lunar moon phase season',
    },
    activities: {
      title: 'Schedule and record activities',
      summary:
        'Schedule work from a draft, then record it when it happens. A scheduled activity keeps the exact arrangement you reviewed.',
      details: [
        'Choose Plan draft to review suggested work and add activities for the whole garden, a bed or an area. Give each activity its own date and review the recap and checklist. Use suggested dates gives the activities without a date the one suggested for them; Undo takes those dates away again.',
        'Choose Save draft changes to save unscheduled planner entries with the draft, for everyone in the garden. Choose Schedule activities to add reviewed work to Calendar.',
        'Open an activity in Calendar to edit its date, notes or checklist, or cancel it. To change the arrangement it applies, return to Plan draft, choose Move back to draft, then review and schedule it again.',
        'Checking off instructions saves progress. Once the work is finished, choose Record done, on the activity or on its card in the full calendar when it is due or overdue, review the actual date and quantities where required, then confirm. Care and harvest log the work. Layout, planting and mulch apply their own scheduled changes.',
        'Use the list of drafts to record an entire draft without scheduling.',
        'Take or choose up to three photos in the form that records the work, harvests and losses included. To add them later, choose Add photo on the completed entry in Calendar; Edit photos adds others or takes them away.',
      ],
      keywords:
        'tasks reminders schedule unschedule unplan completion log done watering care harvest checklist snapshot overdue photo image camera',
    },
    preparation: {
      title: 'Plan the preparation of the ground',
      summary:
        'The ground is prepared by the Layout work that creates a bed or changes its areas. Open it in Plan draft to review timing, ground history and any amendment suggestion.',
      details: [
        'There is no separate preparation activity, and the date of Layout work covers the areas it changes. Myco suggests dates 10–15 days before the earliest transplant with plants assigned in those areas, or before the earliest direct sowing with a date if they have no transplants.',
        'Review the suggested amendment and its amount for the bed or area. Use Apply suggestion to add an editable checklist item, or open Plan a product manually to choose a category and enter an amount yourself.',
      ],
      keywords: 'soil bed preparation layout work amendment compost manure fertilizer rate dose feed checklist',
    },
    calendar: {
      title: 'Browse the calendar and harvest guidance',
      summary:
        'Calendar shows dated work and lets you inspect the garden over time. Seasonal guidance shows the recurring growing windows for the region.',
      details: [
        'In Actual state, open Calendar and choose a date in the field or on the month. Select an entry to review that planned or completed version. A bed’s calendar includes whole-garden work as well as work for that bed.',
        'Use Open full calendar or Menu → Calendar. In Activities, filter by garden, bed, status or activity. Use All dates, view a month or select one day. The list shows the newest dates first. In harvest season flags crops to check for ripeness.',
        'On a computer, Menu → Today’s work lists the garden’s overdue activities and those planned for today. Choose one to open it over the full calendar.',
        'In Activities, use Plan activity to start planning for the selected date. Pick a draft if you have none open, then review the proposed work or add your own activity.',
        'In Seasonal guidance, browse the monthly or annual view and filter by crop, cultivar or activity. In this garden limits the list to its crops. If local coverage is missing, choose an available reference calendar.',
        'Garden owners can enable Calendar sync in Activities and add the read-only link to Google Calendar or Apple Calendar. On phones, find Calendar sync under Tools. Use Reset link to replace the URL or Disable sync to revoke it.',
      ],
      keywords: 'work agenda events month annual planner dates harvest season readiness ripeness growing window',
    },
    history: {
      title: 'Inspect and correct recorded history',
      summary:
        'Actual state shows the latest completed layout on or before the selected date. Drafts offers a History panel so you can compare it with your design.',
      details: [
        'Use Calendar to browse by date and open a recorded or planned arrangement. A scheduled date alone leaves Actual state as it was. Use Today to return to the latest recorded state.',
        'In Drafts, open History to see recorded crops, mulch and completed work. Select a bed to check the ground it covers, or switch to Seedbed to review recent seedbed work and the recorded balance.',
        'Choose Correct record on a recorded arrangement, make the correction and choose Save correction. This updates the selected snapshot only. Cancel correction returns to your previous work.',
        'Delete history record removes the selected snapshot after confirmation. The linked activity stays completed.',
      ],
      keywords: 'past history revise fix restore correction deletion actual dates archived snapshot inspection',
    },
    outcomes: {
      title: 'Record pickings, final harvests and plant losses',
      summary: 'Use today’s recorded bed map to log an outcome for occupied positions in a row area.',
      details: [
        'Open the recorded bed and choose Select plants. Select an area, then choose positions on the map or use Select all, a crop selector or Select by row.',
        'Use Record picking to keep the plants active. Mark harvested and Mark dead clear the selected positions from the current layout.',
        'Choose today or an earlier date and add an optional comment. For a picking or final harvest, you can enter the weight in grams for each crop.',
        'Find the completed record in Activities or Calendar. Plant statistics in garden and bed summaries and area details show recorded totals and a breakdown by crop.',
      ],
      keywords: 'yield weight grams picking harvest die dead plant survival loss statistics occupied positions',
    },
    observations: {
      title: 'Keep notes and track composters',
      summary:
        'Record dated observations with an optional photo. Place composters in a draft and record how full they are.',
      details: [
        'Open Notes or use Add note in the garden, bed, area, composter or seedbed. Choose the observation date, location and optional category. Write the note and take or choose a photo if you want one.',
        'Use the notebook filters to find saved observations. Use the edit or delete action on a note. Its saved location label stays available if that item is removed.',
        'Open a draft and choose Add composter on the garden map. Drag a composter to move it, or select it to change or remove it. Plan draft then lists each change as its own work, to schedule or to record on the day you did it.',
        'In Actual state, select a composter to see its capacity and fill history. Choose a percentage and use Save fill level.',
      ],
      keywords: 'journal notebook observations photo image camera upload filter compost bin cylinder fill volume',
    },
    catalogue: {
      title: 'Browse and manage the catalogue',
      summary:
        'Catalogue is shared across gardens. Browse Plants, Mulch and Products for references used in plans and advice. Catalogue administrators manage entries.',
      details: [
        'Open Menu → Catalogue. Search families, crops, cultivars, seed mixtures or mulch materials. Follow related entries or use Previous and Next to browse the current list.',
        'Crop entries include spacing and may include care, planting depth, companions, rotation, seasonal windows and moon preferences. Crops can inherit spacing from their family, and cultivars can inherit settings from their crop.',
        'Administrators can add, edit and remove entries with the available actions. Existing dependencies may block removal. Use the globe beside a text field to manage its English and Italian text after saving the original entry.',
        'A supported field shows the active-language preview beneath the original when they differ. Administrators can add a photo to a cultivar or product.',
        'Saved layouts and records keep the catalogue values they captured. To apply newer mulch references to a draft, choose Use current catalogue settings on the layer.',
      ],
      keywords:
        'reference catalog admin permissions botanical plant family cultivar variety companion rotation mulch translation locale',
    },
    preferences: {
      title: 'Account, language and shortcuts',
      summary:
        'Use Menu → Account to manage your password, session and interface language. The theme button and the choice of theme in Menu change the appearance on this device.',
      details: [
        'Sign in with the email and password you were given; Myco asks for a password of your own the first time. If you forget it, ask the person who gave you access. Open Account to see the signed-in email, change your password or sign out.',
        'Choose English, Italiano or Use browser language under Interface language. This choice follows your account. The theme follows your device until you choose Light or Dark in Menu or press the theme button. Same as device makes it follow your device again.',
        'On a computer, press ? or choose Menu → Keyboard shortcuts to see every key. Use Ctrl/Cmd+Z to undo and Ctrl/Cmd+Shift+Z or Ctrl+Y to redo. Garden and bed editors keep up to 20 local edits each while open. A new edit clears redo.',
        'With the drawing focused, use the arrow keys to select, Enter to open and Escape to deselect; Shift and the arrow keys move the view, + and - zoom, and Alt and the arrow keys move the selected bed. Use Ctrl/Cmd+C and Ctrl/Cmd+V to copy and paste a selected bed or area. Areas can be pasted into another bed in the same garden if there is space. Delete or Backspace removes the selected bed in the garden editor. Among the plants of a transplant, the arrow keys move from one to the next.',
      ],
      keywords:
        'login signup email forgot reset password logout settings translation Italian appearance dark light hotkeys keyboard undo redo copy paste',
    },
  } satisfies Record<string, GuideTopic>,
};
