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
        'After recording work and finishing any pending activities, choose Close draft, in the list of drafts or under the activities of Plan draft, where it waits for every activity to be completed. Use Reopen draft under Closed drafts to work on it again.',
        'When you change the areas of a draft, the open drafts created after it follow. An area you had already changed there stays as it is, and one that finds no room is named above the drawing.',
        'Open drafts also follow the garden: when you record work, a harvest or a correction, every open draft takes the change where it was still the same as the garden before. Where you had already changed it, it stays as it is. The draft the work comes from does not change, and those created after it take only the plants that went or came back. What finds no room is named above the drawing. Closed drafts do not change.',
        'Valid edits save to the draft as you work. Scheduled activities and completed records keep their own saved arrangements when you edit the source draft. When you delete it, a tick decides whether its planned activities leave the calendar too; recorded work always stays.',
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
        'Each area shows the crop planted in it and, where there is room, its cultivar. In a small area the name is shortened: zoom in to read all of it. On the bed’s drawing the names stand just outside the edge, beside their area or with a line to it: tap one to select it. A name goes back inside its area when that touches no edge or there is no room outside; an area too narrow for a name shows its number. A ↻ before the name marks an area planted in turns.',
        'The ground of the garden is the colour of soil and changes with the season it is today: lighter in spring and summer, darker in autumn and winter.',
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
        'Areas are numbered as they are drawn: from left to right, and from top to bottom when one is above the other. In a bed longer than it is wide they start from the top. If you move, add or remove an area, the numbers follow everywhere, also in work already recorded.',
        'Split selected area divides it in two if both parts fit. Use Remove selected area for one area or Delete all areas in the bed’s Summary to remove all areas and their mulch layers, once you confirm. You can undo while the editor is open.',
        'To grow the same crop again in an area already planted, select it and choose Plant this area again. It stays the same, with its distances, mulch and turns, but it is to plant again: Plan draft proposes clearing the earlier area (Remove the plants and Take off the mulch, if it still has any), then the layout work, the mulch and the planting. The history does not change. If you remove one of those from Plan draft, the earlier area comes back.',
        'To take the plants or the mulch off one or more areas without deleting them, choose Remove the plants or Take off the mulch beside the drawing, tap the areas, or open the list and tick them, and confirm with the button that counts them. Remove the plants leaves each area empty in its place, with its name and its mulch. Take off the mulch takes every layer away and leaves the plants. Only areas that have plants, or mulch, can be chosen. One Undo brings everything back.',
        'When an area you chose has plants marked dead or at the end of their cycle, Remove the plants asks Which plants: All the plants, or Only those dead or at the end of their cycle. With the second the other plants stay, the freed places stay empty in the area, and Plan draft lists the work as Remove 3 plants with the crop and the area, or with the areas when there are several.',
        'The places left empty after a harvest, or after plants were taken out, are faint rings on the drawing and make no work. To put a seedling in some of them, choose Plant empty places again beside the drawing and tap the rings, in one area or several: another tap leaves the place out. All the empty places takes those of the areas you touched, or of the whole bed if you touched none. Confirm with Plant 3 places again: one Undo takes it all back, and Plan draft proposes the transplant, or the sowing, of those places alone.',
        'Resizing can adjust neighbouring areas. A resize stops if the new layout would exceed the bed or leave too little room for a planting pattern or its clearances.',
        'To resize an area without moving its plants, tick Lock plants, beside Maximum number of plants. The plants stay where they are and only the distances from the border change; an edge stops at the outermost plants. Moving the area still takes its plants along. The lock lasts until you leave the bed.',
      ],
      keywords: 'rectangle zone plot resize split divide position remove clear planting geometry',
    },
    rows: {
      title: 'Plant rows and mix crops',
      summary:
        'Use Plant rows to lay out individual plants. Choose one crop, alternate whole rows, or alternate plants within each row.',
      details: [
        'Select Harvest crop, choose a crop and optionally a cultivar, then set the row direction and spacing. New areas start with two rows. Clear Number of rows to calculate as many rows as the chosen spacing allows.',
        'Under the crop and its cultivar, Format (optional) says which kind of seed or plant goes in the area, such as F1 or grafted. It offers the Formats the Catalogue lists for the cultivar or, when it has none of its own, for the crop. Each crop of a mixed area has its own, and so has a harvest crop sown broadcast. The format changes no distance and no count: totals, the seedbed and the statistics go by crop and cultivar.',
        'In Pattern, choose Single crop, Alternating rows or Alternating plants within rows. Use the sequence controls to order crops. Within rows you can repeat, shift or mirror the order across rows. Use separate areas for distinct crop blocks. With Alternating rows, the distance between rows shown on the drawing, and its warning, is the one between rows of the same crop.',
        'Plant clearances sets the distance from each area edge to the outermost plants: it starts from the crop’s value and can go down to 0. Myco spreads the other plants and the rows evenly between them on the grid, so gaps can be wider than chosen; more rows than fit at the chosen distance stand closer. Red gap warnings flag close spacing.',
        'Maximum number of plants, under the rows, limits how many plants the area takes. An area with room for more has that many, spread over the whole area: the outermost plants stay at the clearances and the gaps between the others widen. With several crops the maximum counts them all together and cannot be lower than the number of crops; where plants alternate within the rows, the area can end a few plants short of it. Leave the field empty to fill the area.',
        'Use the preview and Bed summary to check actual distances and counts. Reset individual settings to their saved defaults.',
        'Plant in turns puts in a part of the seedlings now and the others later in the season, a zone at a time. Choose how many turns and the days between them; the numbers on the drawing show the turn of each plant. Lay the turns the other way makes rows of one turn into columns, and back. In Plan draft every turn has its suggested date, which follows the day the turn before was planted, and a button that records it on its own.',
        'If you already recorded the area as planted all at once, choose Divide into turns on its green card in Plan draft: the work stays done on its day with the plants of the first turn, and the other turns go back to the work to do. The rest of the bed does not change.',
        'To turn it on for several areas together, choose Several areas in turns beside the drawing, tap the areas, or open the list and tick them, set the turns and the days and press Apply. The drawing shows the turns before you apply them, and an empty field uses the catalogue’s values for the crop of each area. Each area is planted in turns by itself. If you go to Mulch several areas, the areas stay chosen.',
        'The days between turns in the catalogue are indicative and do not know your climate or soil. Follow how your plants grow.',
      ],
      keywords:
        'spacing border distance margins intercropping companion polyculture alternating succession staggered turns seedling cultivar variety layout grid',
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
        'To put the same layers on several areas, choose Mulch several areas beside the drawing and tap the areas, or open the list and tick them. On a computer you can also hold Shift and click a second area on the drawing; in the list, Shift and a click also take the areas in between. Add and order the layers as in a single area, decide whether the mulch already there stays underneath or is replaced, then press Apply. A single Undo takes them off every area.',
        'In Plan draft, the areas of a bed with the same mulch (the same layers, in the same order and amounts) have one activity, for example Mulch · Areas 2–7. An area with one more layer has its own.',
        'When there are several layers, Lay the layers on different days on that activity makes one for each layer, from the bottom, each with its own date to schedule or record, also in the past. Record the layer below first. Actual state shows the layers laid so far.',
        'Myco leaves a 5 cm radius clear around each row plant. On the drawing the area has the colour of its mulch: with two layers or more, 80% that of the top layer and 20% that of the layer right under it. A material has the colour of the Look chosen for it in the catalogue.',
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
        'Row areas are planted by Transplant; if you sow in place, choose Direct sowing in How it is planted, under the crop, when you draw the area in a bed of a draft, or on the card of the area in Plan draft: it is the same choice. In an area with several crops each crop has its own method, card and date: you can sow one along its rows and transplant another. A crop that already grows in the garden has nothing to choose. Pick the day on the card: every plant is already selected. To transplant on several days, take some off and choose another date for them. Enter how many seedlings come from the seedbed. For many plants at once, choose Select a range, then press the first plant and the last.',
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
        'Advice is for planning: in a draft, open it to choose what to plant, also in an area that is still taken. Choose the season to plan (spring–summer or autumn–winter) and the bed: each area says what was there before and what to keep away. With an area chosen, What to plant lists the crops one to a line, under Recommended, To try, Fine here and Better not, with the mixtures in a Green manure group. A line says the name and the months; open it to read the reason, the dates and Before planting: seedbed, turns, years to wait, base dressing and depth.',
        'The same lines are under Advice inside a bed, where you can use a crop when it fits the area’s layout; the one the draft has there already says Already in the draft. Rotation looks at what was recorded on the same ground; green manure does not count as the preceding crop. Gaps in your records leave that history unknown.',
        'Different crops of the same family within 2 m of each other in a bed share pests and diseases. Advice says so in the reason of a crop, for example Same family (Solanaceae) within 2 m: Tomato, and lists that crop under Better not. Bed summary names them under Same family close together. Areas of the same crop, pairs the Catalogue calls good companions, other beds and green manure do not count. It is a caution: it never blocks a choice.',
        'The ideas are crops, without their cultivars: choose the cultivar afterwards in the area’s fields. A green manure is treated as one mixture, with no companions or warnings for its single crops. How to look after what is already planted or sown is read in Actual state, not in Advice.',
        'Crop ideas are calculated in your browser from the current draft and the references and history it has loaded. The suggestions and the chosen season are temporary. Applying a crop choice saves the resulting draft edit through autosave.',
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
        'Choose Plan draft to review suggested work and add activities for the whole garden, a bed or an area. Give each activity its own date and review its instructions: they follow the draft, except those you change or remove. Use suggested dates gives the activities without a date the one suggested for them; Undo takes those dates away again.',
        'Choose Save draft changes to save unscheduled planner entries with the draft, for everyone in the garden. Choose Schedule activities to add reviewed work to Calendar.',
        'Open an activity in Calendar to edit its date, notes or checklist, or cancel it. To change the arrangement it applies, return to Plan draft, choose Move back to draft, then review and schedule it again. Cancelling leaves the activity in Calendar as cancelled; Delete activity removes it for good.',
        'Checking off instructions saves progress. Once the work is finished, choose Record done, on the activity or on its card in the full calendar when it is due or overdue, review the actual date and quantities where required, then confirm. Care and harvest log the work. Layout, planting and mulch apply their own scheduled changes.',
        'To record several activities done on the same day, also in the past, tick them in Plan draft, or choose Select all in a bed, then Record selected. They are all recorded or none is. Transplants go in with all their plants, and an area in turns with its next turn. Seedbed sowings are recorded one at a time, with their quantities.',
        'Use the list of drafts to record an entire draft without scheduling.',
        'Take or choose up to three photos in the form that records the work, harvests and losses included. To add them later, choose Add photo on the completed entry in Calendar; Edit photos adds others or takes them away. When several activities were completed on a day, Calendar also takes Final photos of the day: of the whole garden, or of the bed you have open. The calendar of Plan draft has them too, with every bed worked that day.',
      ],
      keywords:
        'tasks reminders schedule unschedule unplan completion log done watering care harvest checklist snapshot overdue photo image camera',
    },
    preparation: {
      title: 'Plan the preparation of the ground',
      summary:
        'The ground is prepared by the Layout work that creates a bed or changes its areas. Open it in Plan draft to review timing and what to spread for its crops.',
      details: [
        'The areas of a bed to prepare have one Layout work activity; those already scheduled or recorded are left out. The date of Layout work covers the areas it changes. Myco suggests dates 10–15 days before the earliest transplant with plants assigned in those areas, or before the earliest direct sowing with a date if they have no transplants.',
        'Base dressing gives, for each group of areas with the same needs, the amounts of compost, manure and pelleted manure, and a suggested mix, already chosen. Choose another material, change an amount, or use Add a material. A granular fertilizer appears once its product is in the catalogue with the dose on its label.',
        'What was spread in the last 12 months is taken off the dose. Record done asks what was really spread. On work already done, choose Enter what was spread or Correct what was spread: they are on the activity in Calendar and on its green card in Plan draft. The work stays recorded on its day.',
        'When a bed is used again for new crops, Plan draft proposes a Dressing, to do before planting. Choose Not needed to put it aside.',
        'The preparation of a bed starts with Take off the mulch and Remove the plants: one for the areas the draft took the mulch off, one for the areas it took plants out of, such as Remove the plants · Areas 2, 7–8, with a line of instructions for each area and its crop. A deleted area that still has plants or mulch has both, each with its date, in either order: it stays in Actual state until both are recorded, then it goes. These two stand inside the bed’s Layout work card, with Preparing the ground, which comes last: three cards alike, each with its date and its box. The box beside the Layout work card selects them all. The closed card says how much work is still to do. If nothing is prepared in the place of the area, the Layout work card is there all the same and holds only the clearings. What is cleared from an area that stays is a card of its own, as before. Its instructions name it by the number it had. A new area in the same place is recorded afterwards, or together with Record selected, which puts the work in the right order. A deleted area with neither plants nor mulch is part of the Layout work, as before.',
      ],
      keywords:
        'soil bed preparation layout work amendment compost manure fertilizer pellets mix rate dose feed dressing checklist',
    },
    dressing: {
      title: 'How the base dressing is calculated',
      summary:
        'The amounts are indicative. Myco works them out from the crops and the surface, without knowing your soil: it has no analysis of it and does not know its texture, its fertility or what you did not record. If you have a soil test or the label of a product, follow those.',
      details: [
        'The amount of an area is the dose of its crop per square metre, times the surface of the whole area, edges included. What was spread there in the last 12 months is then taken off.',
        'The dose per square metre follows the Organic feed level of the crop in the catalogue. Abundant: 4 kg of compost, 4 kg of mature manure or 250 g of pelleted manure. Medium: 2.5 kg, 3 kg or 150 g. Low: 1 kg of compost, while manure and pellets are not suitable. Each amount is for that material used alone.',
        'If the catalogue has an amount for the crop or for the cultivar, that one is used, the cultivar’s first. 0 means that the material does not suit the crop, as manure for garlic, onions and carrots. If the catalogue gives neither an amount nor the feed level, no dose is suggested. A product or a category with its own dose starts from that one.',
        'An area with several crops takes the average of their doses, and leaves out a material that does not suit even one of them. Areas with the same needs are put together, and the amounts are rounded.',
        'The suggested mix is half the dose of one material and half of another: compost and manure for crops with an abundant level, compost and pellets for a medium one, compost alone for a low one or when manure and pellets are not suitable.',
        'Example: 6.5 m² of lettuce, with a medium level, take 6.5 × 2.5 = about 16 kg of compost alone, or a mix of 8.1 kg of compost and 490 g of pellets.',
        'What was spread counts for 12 months on that piece of ground, even if you redraw the areas, and for the other materials too: half a dose of compost halves the full dose of manure. After 12 months it is only shown. Ground already covered with compost or green manure cuttings has nothing chosen at first.',
        'The doses are a cautious summary of gardening guides and product labels, which do not agree with each other, and the proportions of the mix are an estimate of ours. You can change the amounts in each activity, and an administrator can change the doses in the catalogue.',
      ],
      keywords:
        'calculation formula dose amount kg square metre compost manure pellets fertilizer mix soil test analysis disclaimer indicative feeding',
    },
    care: {
      title: 'Care after planting',
      summary:
        'The care is indicative. Myco works out when it is due from the catalogue and from the days since planting, without knowing your weather, your soil or how your plants are doing. Look at the plants before acting. For a treatment, the label of the product decides: what it is for, the dose, the crops it may be used on and the days to wait before harvest.',
      details: [
        'In the Catalogue, each family, crop and cultivar has a list under Care after planting: top dressing, preventive treatments, protection and shading, work on the plant. A care may start a number of days after planting, repeat, end, and have its months. A crop takes the care of its family and a cultivar that of its crop; each can change a care or leave it out. Watering is advice, in the Watering notes of the crop.',
        'Care to do lists what the crops in the garden ask for now and in the next seven days. It is in Menu → Today’s work, in Activities on a phone and in the Calendar panel of Actual state. It is worked out each time from what is recorded as planted: nothing goes into the calendar by itself. A care is To do from its day on and is never overdue.',
        'One row is one care for its crops, with each bed and its areas. Done records it today or on an earlier day; Schedule plans it for a day. Either way one Care activity is saved for each bed, and you can untick the areas you leave out. Care in the calendar says its day: Record done completes it for all its beds.',
        'Some care is done in two steps, such as laying a fleece and taking it off later: it is one care with two activities. Schedule and Done on the first step offer the second too, already ticked, with its day, which you can change. When the first is done on the planting day, it is written in the instructions of the planting, and the second is listed with the care, counted from that day. Skip and Do not follow apply to both steps. In the Catalogue you write them in the same care, under Second step.',
        'When you record a care that repeats, tick Also schedule the next time to put the next one in the calendar. Without it, the care comes back in the list by itself after its days.',
        'A top dressing can take a material. Choose a product that has the dose of its label in the Catalogue and the amount is filled for the square metres of the areas ticked; you can change it. The care catalogue holds no doses.',
        'Skip puts a care aside this time: it comes back after its interval. Do not follow stops proposing it for those crops; find it again under Care not followed and choose Follow again. Undo takes the last choice back.',
        'The full calendar marks with ✚ the day of each care to do, on its next day alone, and lists the care of the day or month you choose. A selected area in Actual state, and each area of a bed on a phone, show every care of its crops with its next day. Under it, Care guidance opens to read sunlight, watering, feeding, the months of the usual harvest and what the catalogue says without a date. An area of green manure has Green manure care instead: the notes of the mixture in the catalogue or, without any, what holds for every green manure. The summary of a bed has the same indications for all the bed holds.',
        'The days count from the planting or transplant recorded for the crop in that area. Without one, only the care by months is proposed. Care of the planting day is a line of the instructions of the planting, sowing or transplant in Plan draft.',
        'In Plan draft, the card of a planting, a sowing or a transplant with a day lists under Care after planting what its crops will ask for, each on its day; the days move with the planting. Once the planting is recorded, the same card lists its Care to do with all the buttons, and Skip all puts every care listed aside at once. Care never holds a draft open: Close draft does not wait for it. A card and its bed turn green when their work is done even with care left, so a yellow label on their lines, which stays when they are folded, says how many cares are to do now or in the next seven days.',
      ],
      keywords:
        'maintenance care feeding top dressing fertilizer treatment preventive disease copper sulphur protection shading net staking pruning hoeing earthing up reminder skip follow advice label disclaimer indicative',
    },
    mulchAdvice: {
      title: 'Advice on mulching',
      summary:
        'The advice on mulching is indicative. Myco takes it from the Catalogue and counts the days from planting, without knowing your weather, your soil or how your plants are doing. Look at the ground before you cover it: warm, moist and free of weeds. Sources do not always agree: where they differ, the advice says so in its notes and Myco reminds you of nothing.',
      details: [
        'In the Catalogue, under Care after planting of a family, a crop or a cultivar, a care of the kind Mulch says whether to mulch (Advised, Optional, Better without), laid as what (Loose material around the plants, or a Sheet laid before the planting) and when: how many days after a transplant, how many after a direct sowing, until which day and in which months. Each advice has its notes and may have its source. A crop takes the advice of its family and a cultivar that of its crop; each can change it or leave it out.',
        'While you draw a bed, whether to mulch is read where the layers are laid: the line that opens the mulch of an area, and Mulch several areas, say the advice for the crops of those areas.',
        'In Plan draft, the card of the mulch lists under Mulch advice the crops of its areas, each with what the catalogue says, and the days advised for the layers it lays. The days count from the planting: the one planned in the draft, or else the one recorded in the garden. Until the planting has a date there is no advised day. A sheet is advised in the week before the planting; a loose material after its days and in its months.',
        'The calendar of the card colours the advised days and Use suggested date picks the first. Use suggested dates gives the mulch its day after the plantings have theirs. A mulch over several areas takes the day that suits all its crops: the latest of their first days.',
        'A yellow line says when the mulch does not follow the advice: it is early or late for a crop, the layers are not laid as the advice asks (a loose material in place of a sheet, or the other way round), or the crop is better without. It stops nothing: you can still schedule and record. It stays on the card when the mulch is on the calendar.',
        'In the garden, Care to do recalls the advised mulch of a crop that stands in an area without layers, from the first advised day to the end of its period. The row has Skip and Do not follow alone: a mulch is laid in a draft, by adding the layer to the area and planning it. The reminder goes when the area has a recorded layer or a mulch on the calendar. A sheet, an optional mulch and a crop that is better without are not recalled.',
        'The depth is not a number of the advice: read it in words in the notes and choose it on the layer.',
      ],
      keywords:
        'mulch advice straw sheet film loose when whether advised day warning yellow early late better without reminder source indicative disclaimer',
    },
    calendar: {
      title: 'Browse the calendar and harvest guidance',
      summary:
        'Calendar shows dated work and lets you inspect the garden over time. Seasonal guidance shows the recurring growing windows for the region.',
      details: [
        'In Actual state, open Calendar and choose a date in the field or on the month. The day shows the garden with all the work completed by then; the arrows beside Start and Today go to the previous or next date with activities. Select an entry below to review that planned or completed version. A bed’s calendar includes whole-garden work as well as work for that bed.',
        'Use Open full calendar or Menu → Calendar. In Activities, filter by garden, bed, status or activity. Use All dates, view a month or select one day. The list shows the newest dates first. In harvest season flags crops to check for ripeness.',
        'On a computer, Menu → Today’s work lists the garden’s overdue activities and those planned for today. Choose one to open it over the full calendar.',
        'In Activities, use Plan activity to start planning for the selected date. Pick a draft if you have none open, then review the proposed work or add your own activity.',
        'For work that does not change the garden, such as laying irrigation or putting up nets, use Add activity: no draft is needed. In Actual state it is in the left bar, for the bed selected or the whole garden, and in the Calendar panel; on a phone it is in the Activities tab and in each bed. If the work is already done, today or in the past, it is recorded at once, with photos if you like.',
        'In Seasonal guidance, browse the monthly or annual view and filter by crop, cultivar or activity. In this garden limits the list to its crops. If local coverage is missing, choose an available reference calendar.',
        'Garden owners can enable Calendar sync in Activities and add the read-only link to Google Calendar or Apple Calendar. On phones, find Calendar sync under Tools. Use Reset link to replace the URL or Disable sync to revoke it.',
      ],
      keywords: 'work agenda events month annual planner dates harvest season readiness ripeness growing window',
    },
    history: {
      title: 'Inspect and correct recorded history',
      summary: 'Actual state shows the latest completed layout on or before the selected date.',
      details: [
        'Use Calendar to browse by date and open a recorded or planned arrangement. A scheduled date alone leaves Actual state as it was. Use Today to return to the latest recorded state.',
        'In Actual state the drawing shows the recorded crops and mulch, the Summary their totals and the Calendar the work done. What grew on a piece of ground in earlier years is said by Advice in a draft, area by area.',
        'An area that a draft plants in turns shows them here too: a ↻ before its name, how many turns in the Bed summary and, with the area selected, the number of the turn on each place, planted or still to plant.',
        'Choose Correct record on a recorded arrangement, make the correction and choose Save correction. This updates the selected snapshot only. Cancel correction returns to your previous work.',
        'Undo activity takes back work recorded by mistake: choose the activity in Calendar, or find it on its green card in Plan draft. The work leaves that day and the later ones and is to do again, so you can record it on the right date. If later work depends on it, such as a harvest, the app says which to take away first.',
        'Delete history record removes, after confirmation, an arrangement recorded without an activity, such as a draft recorded whole.',
        'In areas planted only in part, the faint rings are the places without a plant: not planted yet, or cleared.',
      ],
      keywords:
        'undo mistake empty places past history revise fix restore correction deletion actual dates archived snapshot inspection',
    },
    outcomes: {
      title: 'Record pickings, final harvests and plant losses',
      summary: 'Use today’s recorded bed map to log an outcome for occupied positions in its row areas.',
      details: [
        'Open the recorded bed, choose Select plants and tap plants on the map, in different areas too: those already selected stay selected. Select all and the crop selectors work on the area chosen in Select in, or on the whole bed. Select by row works on one area.',
        'Use Record picking to keep the plants active. Mark harvested clears the selected positions from the current layout. They are cleared in the open drafts too, which do not propose planting them again: you decide, with Plant empty places again. Mark dead and Mark at end of cycle leave the plants where they stand, with a mark on the map: a small cross for a dead plant, a faded dot for one at the end of its cycle. Summaries count the living plants and say beside them how many are dead or at the end of their cycle.',
        'Plants at the end of their cycle can still be marked harvested, as potatoes or onions are. A dead plant cannot be selected again. To take marked plants out of the ground, use Remove the plants in a draft: it becomes work with its date. A mark made by mistake goes when you delete its record from the calendar.',
        'Choose today or an earlier date and add an optional comment. For a picking or final harvest, you can enter the weight in grams for each crop, a single one even for plants of several areas.',
        'Find the completed record in Activities or Calendar. Plant statistics in garden and bed summaries and area details show recorded totals and a breakdown by crop.',
      ],
      keywords:
        'yield weight grams picking harvest die dead end of cycle finished spent pull plant survival loss statistics occupied positions',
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
        'Beside the search, Crops has a Family filter and Cultivars a Crop filter: choose a family or a crop to narrow the list, or All families or All crops to see it whole. The filter and the search work together and stay as you left them while you open an entry. On a family, Show in the crops list opens Crops filtered by that family; on a crop, Show in the cultivars list does the same for its cultivars.',
        'Crop entries include spacing and may include care, planting depth, companions, rotation, seasonal windows and moon preferences. Crops can inherit spacing from their family, and cultivars can inherit settings from their crop.',
        'A crop and a cultivar can list their Formats: the kinds of seed or plant they come in, such as F1, standard or grafted. They are free words, up to 20 on a list, which an administrator writes on the entry. A cultivar with none of its own offers those of its crop. An area picks one of them in its Format field.',
        'Administrators can add, edit and remove entries with the available actions. Existing dependencies may block removal. Use the globe beside a text field to manage its English and Italian text once the entry is saved.',
        'An administrator’s text fields hold what is read in the app, in the interface language, and what is typed changes that text: the other language stays. Administrators can add a photo to a cultivar or product.',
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
