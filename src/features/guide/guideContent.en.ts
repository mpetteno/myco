export type GuideTopic = { title: string; summary: string; details: string[]; keywords: string };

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
      summary: 'A garden holds your layout, drafts, seedbed and work history. Give it a location to get regional growing guidance.',
      details: [
        'Choose Create a garden and enter a name, width, length and region. Adding a city is optional. Dimensions use a 5 cm grid.',
        'In Actual state, select the garden name to switch gardens or create another. Use Refresh gardens to look for newly shared gardens.',
        'Open Garden settings to rename the garden, change its location or share it. Change the layout dimensions under Garden size in a draft. The new boundary must contain every bed.',
        'An owner can use Delete garden in Garden settings. This permanently removes the garden, its drafts, records and sharing access.',
      ],
      keywords: 'new vegetable plot rename dimensions location region city delete remove',
    },
    sharing: {
      title: 'Share a garden and recover saves',
      summary: 'Owners can grant editing access by email. Myco autosaves valid draft edits and asks you to review conflicts when someone else has saved a newer version.',
      details: [
        'Open Garden settings → Share garden and enter the confirmed email address of an existing Myco user. Access starts immediately. The other person can open or refresh their garden list to find it.',
        'Shared editors can change the garden and its drafts. Owners manage the editor list and can remove access. Reopen a shared garden to load someone else’s latest edits.',
        'Use Retry save after a failed save. If Myco reports a newer version, reload and review it before editing again. If sharing access was removed, discard your local changes and reload the garden list.',
        'Fix or discard incomplete fields when a navigation prompt appears. Switching gardens and signing out wait for pending saves.',
      ],
      keywords: 'invite member collaborate permissions owner autosave sync error conflict offline',
    },
    drafts: {
      title: 'Create and manage drafts',
      summary: 'A named draft is an editable garden arrangement. Use drafts to try different layouts and planting plans while Actual state shows what you have recorded.',
      details: [
        'Choose Drafts, select a draft, then choose Go to draft. Created by starts with your drafts. Choose another author or Everyone to find shared drafts.',
        'New draft starts from today’s recorded layout or an empty garden. Use New draft from this version when inspecting a specific arrangement, or Duplicate draft to copy the active draft.',
        'Select the active draft name to reopen the picker. From there you can rename or delete a draft, inspect its scheduled activities, or record the draft without scheduling.',
        'Valid edits save to the draft as you work. Scheduled activities and completed records keep their own saved arrangements when you edit or delete the source draft.',
      ],
      keywords: 'version working design plan alternative duplicate copy autosave creator',
    },
    beds: {
      title: 'Lay out beds and inspect the drawing',
      summary: 'Beds are the rectangles that hold your planting areas. Select a bed to edit it in Drafts or inspect it in Actual state.',
      details: [
        'Use Add bed in a draft. Drag a bed to move it, or use Resize bed to reveal its handles. Beds snap to the 5 cm grid and must stay inside the garden without overlapping.',
        'Choose Edit bed to open the bed editor. Its Settings controls let you enter the bed’s name, size and position. More bed actions contains Copy bed and Delete bed. Clear the selection to use Paste bed.',
        'Wheel or pinch to zoom, enable Pan to move the view, and use Focus bed or Focus area to zoom to a selection. Fit garden or Fit bed restores the full drawing. The view can rotate to fit while positions still follow the original axes.',
        'Summary shows total plants, number of beds and their footprint. Bed summary shows area sizes, plant and row counts, seed quantities, mulch and companion guidance. Totals follow the layout you are viewing.',
        'In Actual state, use Inspect bed and select an area to read its saved planting and mulch details. On desktop, double-click a bed to open it or an area to focus it.',
      ],
      keywords: 'canvas plot move enlarge dimensions resize handles rotate zoom pan summary recap measurements alignment gaps',
    },
    areas: {
      title: 'Edit planting areas',
      summary: 'Divide a bed into areas with their own planting method and optional mulch. The drawing previews how your choices fit.',
      details: [
        'Open a bed in Drafts and choose Add area. Choose your planting purpose and method, then select the area on the drawing whenever you want to reopen its controls.',
        'Drag an area to move it or use Resize area and its handles. Area position & size takes precise values relative to the original top-left corner of the bed.',
        'Split selected area divides it in two if both parts fit. Use Remove selected area for one area or Clear area plan to remove all areas and their mulch layers. You can undo while the editor is open.',
        'Resizing can adjust neighbouring areas. A resize stops if the new layout would exceed the bed or leave too little room for a planting pattern or its minimum clearances.',
      ],
      keywords: 'rectangle zone plot resize split divide position remove clear planting geometry',
    },
    rows: {
      title: 'Plant rows and mix crops',
      summary: 'Use Plant rows to lay out individual plants. Choose one crop, alternate whole rows, or alternate plants within each row.',
      details: [
        'Select Harvest crop, choose a crop and optionally a cultivar, then set the row direction and spacing. New areas start with two rows. Clear Number of rows to calculate as many rows as the chosen spacing allows.',
        'In Pattern, choose Single crop, Alternating rows or Alternating plants within rows. Use the sequence controls to order crops. Within rows you can repeat, shift or mirror the order across rows. Use separate areas for distinct crop blocks.',
        'Plant clearances sets the minimum distance from each area edge to plant centres. Myco balances rows on the grid and may reduce a target row gap to keep the chosen count and clearances. Red gap warnings flag close spacing.',
        'Use the preview and Bed summary to check actual distances and counts. Reset individual settings to their saved defaults, or use the catalogue reference refresh controls to bring in current recommendations.',
      ],
      keywords: 'spacing border distance margins intercropping companion polyculture alternating seedling cultivar variety layout grid',
    },
    broadcast: {
      title: 'Broadcast sowing and green manure',
      summary: 'Use Broadcast sowing to plan seed by weight over an area. Choose a harvest crop or a seed mixture for green manure.',
      details: [
        'For a Harvest crop, set Planting method to Broadcast sowing and pick a crop with an optional cultivar. For Green manure, select a seed mixture. Enter Sowing density in g/m² to calculate the total and the weight of each mixture component.',
        'In Plan draft, choose Sowing only, Autumn green manure or Spring green manure. The seasonal profiles schedule sowing and cutting together and suggest a window to check the plants.',
        'Record the sowing before the linked cut. Record the cut after the cover crop has stopped growing and you have spread the cuttings on the soil. The cut ends live growth in the recorded layout and adds a Green manure cuttings mulch layer.',
        'Unplan or cancel a linked cutting activity before removing its sowing.',
      ],
      keywords: 'cover crop seed mix seeding rate grams termination chop and drop mowing',
    },
    mulch: {
      title: 'Add mulch layers',
      summary: 'Attach mulch to a planting area to plan what covers the soil. Layers move and resize with the area.',
      details: [
        'Select an area and choose Add mulch layer. Pick a material and use Lower or Higher to arrange up to eight layers from bottom to top. Remove the last layer to leave the area without mulch.',
        'Myco leaves a 5 cm radius clear around each row plant. The top layer is the visible surface.',
        'Organic and synthetic materials come from Catalogue → Mulch. Living mulch comes from eligible crops and cultivars. A living mulch layer records the cover you chose without adding plant positions or scheduling work.',
      ],
      keywords: 'straw compost leaves wood chips fabric ground cover organic synthetic living material layers order',
    },
    seedbed: {
      title: 'Sow and transplant from the seedbed',
      summary: 'The draft Seedbed helps you plan batches for garden areas and extra seedlings. Actual state → Seedbed shows what remains from recorded work.',
      details: [
        'In a row planting area, choose Start in seedbed for the crop or cultivar. Its plant count contributes to the draft Seedbed.',
        'In Seedbed, use Add manual sowing for a batch without a garden destination or add a buffer of extra seeds to a linked batch. Garden areas shows which destinations contribute to the quantity.',
        'Use Plan draft to schedule sowing and transplanting. Pick the supplying batch if several match. If you already have seedlings, you can remove the draft sowing from the schedule and keep the crop for transplanting.',
        'At Record done, enter the actual sown or transplanted counts. You can record losses or discards at transplanting or use Record loss or discard in the recorded Seedbed on the relevant date.',
      ],
      keywords: 'nursery seedlings tray propagation germination start indoors balance inventory buffer surplus seeding',
    },
    advice: {
      title: 'Use crop and timing advice',
      summary: 'Advice combines the garden’s regional calendar, catalogue recommendations and recorded history. Use it to compare crops and decide when to work.',
      details: [
        'In a draft, open Advice for Upcoming work and Crop ideas. In a bed, choose an area and open Advice to compare crop suggestions, their reasons, ground history and care guidance. Use a suggestion to replace a crop when it fits the area’s layout.',
        'Set the advice date when planning ahead. Rotation looks at what was recorded on the same ground. Gaps in your records leave that history unknown.',
        'Crop ideas are calculated in your browser from the current draft and the references and history it has loaded. The suggestions and advice date are temporary. Applying a crop choice saves the resulting draft edit through autosave.',
        'Plan draft shows upcoming regional planting windows and seedbed timing where available. If crops have no shared window, review each crop’s timing and choose the date manually.',
        'The planner highlights calendar dates that match the crop or cultivar’s Moon preference when data is available. You can choose a different date based on weather, soil, crop maturity and available seedlings.',
      ],
      keywords: 'recommendations suggestions companion rotation sunlight watering feeding depth calendar lunar moon phase season',
    },
    activities: {
      title: 'Schedule and record activities',
      summary: 'Schedule work from a draft, then record it when it happens. A scheduled activity keeps the exact arrangement you reviewed.',
      details: [
        'Choose Plan draft to review suggested work and add activities for the whole garden, a bed or an area. Give each activity its own date and review the recap and checklist.',
        'Choose Save draft changes to keep unscheduled planner entries in this browser. Choose Schedule activities to add reviewed work to Calendar.',
        'Open an activity in Calendar to edit its date, notes or checklist, or cancel it. To change the arrangement it applies, return to Plan draft, choose Unplan, then review and schedule it again.',
        'Checking off instructions saves progress. Once the work is finished, choose Record done, review the actual date and quantities where required, then confirm. Care and harvest log the work. Layout, planting and mulch apply their own scheduled changes.',
        'For older activities without a saved arrangement, use Attach draft to activity before recording. Use the draft picker to record an entire draft without scheduling.',
      ],
      keywords: 'tasks reminders schedule unschedule unplan completion log done watering care harvest checklist snapshot overdue',
    },
    calendar: {
      title: 'Browse the calendar and harvest guidance',
      summary: 'Calendar shows dated work and lets you inspect the garden over time. Seasonal guidance shows the recurring growing windows for the region.',
      details: [
        'In Actual state, open Calendar, choose a date or use Show month grid. Select an entry to review that planned or completed version. A bed’s calendar includes whole-garden work as well as work for that bed.',
        'Use Open full calendar or Menu → Calendar. In Work, filter by garden, bed, status or activity. Today returns to the current date. In harvest season flags crops to check for ripeness.',
        'In Seasonal guidance, browse the monthly or annual view and filter by crop, variety or activity. In this garden limits the list to its crops. If local coverage is missing, choose an available reference calendar.',
        'Garden owners can save a read-only Calendar sync subscription in Work. The feed uses saved activities. Google Calendar and Apple Calendar update their copies on their own refresh schedules.',
      ],
      keywords: 'work agenda events month annual planner dates harvest season readiness ripeness growing window',
    },
    history: {
      title: 'Inspect and correct recorded history',
      summary: 'Actual state shows the latest completed layout on or before the selected date. Drafts offers a History panel so you can compare it with your design.',
      details: [
        'Use Calendar to browse by date and open a recorded or planned arrangement. A scheduled date alone leaves Actual state as it was. Use Today to return to the latest recorded state.',
        'In Drafts, open History to see recorded crops, mulch and completed work. Select a bed to check the ground it covers, or switch to Seedbed to review recent seedbed work and the recorded balance.',
        'Choose Correct record on a recorded arrangement, make the correction and choose Save correction. This updates the selected snapshot only. Cancel correction returns to your previous work.',
        'Delete history record removes the selected snapshot after confirmation. The linked activity stays completed.',
      ],
      keywords: 'past history revise fix restore correction deletion actual dates archived snapshot inspection',
    },
    catalogue: {
      title: 'Browse and manage the catalogue',
      summary: 'Catalogue is shared across gardens. Browse Plants and Mulch for the references used in plans and advice. Catalogue administrators manage entries.',
      details: [
        'Open Menu → Catalogue. Search families, crops, cultivars, seed mixtures or mulch materials. Follow related entries or use Previous and Next to browse the current list.',
        'Crop entries include spacing and may include care, planting depth, companions, rotation, seasonal windows and moon preferences. Crops can inherit spacing from their family, and cultivars can inherit settings from their crop.',
        'Administrators can add, edit and remove entries with the available actions. Existing dependencies may block removal. Use the globe beside a text field to manage its English and Italian text after saving the original entry.',
        'Saved layouts and records keep the catalogue values they captured. To apply newer references to a draft, use the reference controls in the area editor.',
      ],
      keywords: 'reference catalog admin permissions botanical plant family cultivar variety companion rotation mulch translation locale',
    },
    preferences: {
      title: 'Account, language and shortcuts',
      summary: 'Use Menu → Account to manage your session and interface language. The theme button changes the appearance on this device.',
      details: [
        'Sign in with email and password, or choose Create an account and follow any email confirmation prompt. Open Account to see the signed-in email or sign out.',
        'Choose English, Italiano or Use browser language under Interface language. This choice follows your account. The light or dark theme follows your device until you choose a theme.',
        'Use Ctrl/Cmd+Z to undo and Ctrl/Cmd+Shift+Z or Ctrl+Y to redo. Garden and bed editors keep up to 20 local edits each while open. A new edit clears redo.',
        'With the drawing focused, use the arrow keys to select, Enter to open and Escape to deselect. Use Ctrl/Cmd+C and Ctrl/Cmd+V to copy and paste a selected bed or area. Areas can be pasted into another bed in the same garden if there is space. Delete or Backspace removes the selected bed in the garden editor.',
      ],
      keywords: 'login signup email password logout settings translation Italian appearance dark light hotkeys keyboard undo redo copy paste',
    },
  } satisfies Record<string, GuideTopic>,
};
