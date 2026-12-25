# Appearance

Use the sun/moon button in the top bar to switch between light and dark mode.
It is available in the garden, bed and focused area editors, inspection views,
sign-in and the phone workspace. **Menu** has the choice of three: **Light**, **Dark** and **Same as device**; on a
narrow window the garden's top bar leaves the button out, as the menu holds the choice.
The choice is saved in this browser, independently
of garden data. Before choosing, Myco follows the device's colour scheme;
a manual choice takes precedence over later system changes until **Same as
device** removes it. Storage being
unavailable does not prevent choosing during the current session.

An early page script sets the palette before React loads to avoid a light flash
when reopening in dark mode. The root `data-theme` attribute controls Tailwind's
`dark:` variant and native input colour scheme. The shared theme subscription
updates Konva alongside the interface; selecting a palette does not edit a plan
or record history. Another tab's theme choice also updates this tab.

## Interface and canvas palette

The palette draws from oyster mushrooms, birch, bark, moss and chanterelles.
Colours are defined in `src/app/styles.css` (Tailwind scales) and
`src/shared/theme/canvasPalette.ts` (Konva). The early page script and
`theme.ts` also set the browser's theme colour to the relevant panel colour.

| Role | Light | Dark |
| --- | --- | --- |
| Page | Oyster cream `#f7f2e9` | Deep bark `#1b1814` |
| Panels | Warm ivory `#fffcf6` | Walnut `#28221c` |
| Main text | Walnut `#28221c` | Oyster `#eee4d5` |
| Secondary text | Wood grain `#675a4b` | Mushroom gill `#ab9a83` |
| Primary action | Forest moss `#365039` | Soft sage `#6f9568` |
| Garden | Pale moss `#d7dfc1` | Forest floor `#28372a` |
| Beds | Toasted wood `#9d704d` | Chestnut `#765338` |
| Bed editor soil | Honey wood `#d7b58d` | Umber `#60452f` |
| Border guides | Lichen blue `#38616d` | Pale lichen `#9ec5c7` |
| Neighbour guides | Chanterelle brown `#7d5427` | Ochre `#e1bd76` |
| Alignment guides | Mushroom mauve `#86536d` | Dusty rose `#d7a5bd` |
| Warnings | Clay `#923f32` | Mushroom cap `#e7aa96` |
| Field outlines | Driftwood `#867662` | Driftwood `#867662` |

### Writing colours in code

- A colour written as a number goes in `src/shared/theme/canvasPalette.ts`,
  under a name for what it colours, with its light and dark value (mulch and
  the seedbed's grid have one for both). Drawing code
  asks `canvasPalette(dark)` for it.
- Everything else is coloured with Tailwind classes. A paragraph of secondary
  text is `<Hint>` (`size="sm"` for a paragraph of its own), a message about a
  failure is `<ErrorText>`, a confirmation is `<SuccessText>`, and a line that
  says what is happening is `<StatusText>`; all four are in `src/shared/ui`.
- Other class lists that set a colour and are needed in several places are
  named in `src/shared/ui/classNames.ts`, for example `mutedText`,
  `warningText` and `fieldGroup`, and used as `className={mutedText}` or
  inside a longer list: `` className={`block text-xs ${mutedText}`} ``.
- The box of a field (outline, background, focus ring, invalid outline) is
  `fieldBox`, and `selectBox` for a select; a field adds only its height and
  padding.
- Lists that only place things, such as `flex flex-wrap gap-2`, are written
  where they are used.

`tests/architecture/styling.test.mjs` refuses a hex colour in the TypeScript of
`src` outside the palette file, a colour list written out a third time, and
text in a grey too light to read (`text-stone-500`, or `text-stone-400` in the
light theme).

Planting colours use muted botanical and mushroom accents, with brighter versions
on dark soil and solid plant markers. Mulch materials retain their stable
natural colours in both modes. Planned history remains cool blue and completed
history remains moss green, preserving their distinction.

### The colours of a day

One colour means one thing on every calendar, and each calendar has its legend:

- The dots of the work: amber planned, red overdue, green completed, grey
  cancelled.
- Light blue: a possible day in the date advice; with a thick border, the
  suggested day. A thin grey border alone: inside the regional window.
- The draft's own calendar colours work by kind: cyan direct sowing, rose
  transplant, violet seedbed sowing, grey for the rest.
- Today is bold and underlined.

The moon is drawn with its pictures (🌑 🌓 🌕 🌗): the plain circles ○ and ●
mean other things. In a transplant card a sign means one thing in the calendar and
among the plants (`positionMarks.ts`): ○ free, ✓ selected, ◐ in the draft, ◷
scheduled, ● planted. A new calendar takes the looks of `toneLook` in
`src/features/calendar/utils/monthDays.ts` and explains them with `DayLegend`.

Automated checks cover system preference, switching, persistence across app
initialization, cross-tab updates, unavailable storage, pre-React startup, text
contrast and preserving in-progress bed edits. Main and small grey text and the
primary/destructive button colour pairs, hovered too, pass 4.5:1 contrast; the outline of a field, plain and
invalid, passes 3:1 against the page and the panel in both modes. Browser pixel and native device review
remain manual.
