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
| Garden | Soil, [by season](#the-ground-of-the-garden) | Soil, by season |
| Beds | Toasted wood `#9d704d` | Chestnut `#765338` |
| Bed editor soil | Honey wood `#d7b58d` | Umber `#60452f` |
| Border guides | Lichen blue `#38616d` | Pale lichen `#9ec5c7` |
| Neighbour guides | Chanterelle brown `#7d5427` | Ochre `#e1bd76` |
| Alignment guides | Mushroom mauve `#86536d` | Dusty rose `#d7a5bd` |
| Warnings | Clay `#923f32` | Mushroom cap `#e7aa96` |
| Field outlines | Driftwood `#867662` | Driftwood `#867662` |

### The ground of the garden

The rectangle of the garden is the colour of soil, a different one in each season of today's date,
whatever day the drawing shows:

| Season | From | Light | Dark |
| --- | --- | --- | --- |
| Spring | 21 March | `#d6bc94` | `#4b3a2c` |
| Summer | 21 June | `#e4d1ac` | `#584534` |
| Autumn | 23 September | `#bf9f7c` | `#3a2d23` |
| Winter | 21 December | `#a48c70` | `#2d2520` |

It is lightest in summer and darkest in winter. In the light theme it stays lighter than the beds,
and in the dark theme darker, so that the beds, the names and the distance guides stay readable.
`src/shared/units/seasons.ts` says the season of a day.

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
- In the corner of a day of the full calendar: a sky blue ✚ for
  [care to do](activities.md#care-to-do), a violet ◆ for crops in harvest season.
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

## Logo

A lion's mane mushroom with a sprig growing over it, in two drawings, both in
`public/`, which Vite copies into the build as it is:

- `logo.svg`, the whole logo, for about 48 px and more: the cards shown before
  a garden is open and the icons of a home screen.
- `favicon.svg`, the same shape with a plain fringe and one sprig of three
  leaves, for the sizes of an icon, where the fur and the thin stems of the
  whole logo blur: the browser's tab, beside the name at the top left of a
  garden's pages on a window of 1,024 px or more, and at the top left of the
  cards' pages on a computer.

The app draws either with `<Logo>` (`src/shared/ui/Logo.tsx`). Both keep their
colours in the light and the dark theme, and write them as plain attributes:
the [security headers](deployment.md#security-headers) refuse a style inside a
file. The word "Myco" is not part of either; the app writes it as text beside
the drawing, in the green of the name.

The other files are pictures of these two, made once. Make them again when a
drawing changes:

| File | From | Size | Background | For |
| --- | --- | --- | --- | --- |
| `favicon.ico` | `favicon.svg` | 16, 32 and 48 px | none | Browsers that take no SVG icon |
| `apple-touch-icon.png` | `logo.svg` at 80% of the side | 180 px | `#fffcf6`, no transparency: iOS paints it black | The home screen of an iPhone or iPad |
| `icon-192.png`, `icon-512.png` | `logo.svg` at 80% | 192 and 512 px | `#fffcf6` | Android and an installed app on a computer |
| `icon-maskable-512.png` | `logo.svg` at 62%, inside the circle Android may crop to | 512 px | `#fffcf6` | Android's shaped icons |

The README shows the logo with the name under it, as it was first drawn:
`docs/images/myco-logo.png`, and `myco-logo-dark.png` for GitHub's dark theme,
the same picture with the name in a lighter green, since the dark green of the
first is lost there. Both are 520 px wide, twice the width they are shown at.

The README also shows the app in four pictures, `docs/images/screenshot-*.png`:
the recorded garden, a bed in a draft, a draft's plan and the phone layout. They
are taken with the interface in English from a garden with real work in it,
the first and the third in the dark theme and the other two in the light one,
at twice the points of a 1280 by 800 window (three phone screens side by side
for the last), then narrowed to 1,600 px or more and saved with a palette, so
each stays under 300 KB. The same test holds their width and weight.

`index.html` names the icons and `manifest.webmanifest`, which says that Myco
added to a home screen opens on its own, without the browser's bars. There is
no service worker: Myco needs a connection, and each opening gets the current
version. `tests/unit/shared/app-icons.test.mjs` checks that every file named
exists, has the size it is given as, and that the two drawings hold no style
or script.
