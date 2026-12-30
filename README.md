# Curriculum activities

The activities on the curriculum website. Each one is a small text file; the
printed PDF, the web page and the shopping list are all made from it.

**Everything here is public.** Don't add names, photos of students, or
anything else private.

## Change an activity

1. Open its `activity.yaml` on GitHub, such as
   [Paper Helicopter Drop](activities/steam/physics/paper-helicopter-drop/activity.yaml),
   and click the pencil.
2. Make the change, click **Commit changes**, and choose **Create a new
   branch** and start a pull request.
3. Wait for the check. A red ✗ means there's a mistake: **Details** says which
   file and what to fix. With a green ✓, the PDFs are under **Artifacts** on
   the check's **Summary** page.
4. Once it's approved and merged, the website updates by itself.

## Add an activity

Activities are in `activities/<subject>/<topic>/<activity>/`. Make a folder in
the topic's folder, named in lowercase with dashes
(`activities/steam/physics/ramp-races/`). That name becomes the page's address.
Copy an existing `activity.yaml` into it and change what it says. New topics go
in [`subjects.yaml`](subjects.yaml).

**Dummy activities** (`dummy: true`) hold a place until they are written: they
have an ID, a title and levels, no PDF, and show as "in progress". To write one, delete
the `dummy` line and fill in the fields below.

| Field | |
|---|---|
| `id` | A short code, printed on the sheet: E, M or H (elementary, middle, high school) and the next unused number, such as `E51`. It never changes, even if the title or level does, and is not reused |
| `title`, `objective` | |
| `context` | Optional. Two or three sentences at the top of the sheet: why this matters, or where it fits |
| `bands` | Any of `elementary`, `middle`, `high` |
| `minutes` | How long it takes: at most 30 |
| `steps` | One `- ` line each |
| `materials` | Optional. What's in one kit (below) |
| `results` | Optional. A table to fill in (below) |
| `bonus`, `questions`, `notes` | Optional. `notes` are for instructors, and are printed on the sheet and in the companion |
| `prepare` | Optional. Work to do before the session. On the website and in the companion; the sheet says it is there |
| `answers` | Optional. Answers and expected results. Only on the website, never on the sheet. The companion may explain them |
| `allergens` | Any of `milk`, `soy`, `wheat`, if a material contains it. Printed on the sheet |
| `figure` | Optional. Describes the picture for people who can't see it |

Put text in `"quotes"` if it has a colon followed by a space.

**Materials.** Quantities are for **one kit**. Each `item` is a short name from
[`materials.yaml`](materials.yaml); add it there if it's new. Things that come
back afterward, such as scissors, are marked `reusable: true` in that file and
listed apart from what has to be bought. For something the whole room uses once,
such as a fan, add `shared: true`: it isn't multiplied by the number of kits.

**Elementary activities must be easy.** An instructor leads them, and every step
must work for a 2nd grader, although some children will be in 5th grade.

- Write the steps to the person doing the activity, as at every level: "Cut out
  the circles", not "Children cut out the circles". Advice for the instructor goes
  in `notes`.
- An adult does anything sharp, hot or fiddly: pushpins, nails, knots, blowing up
  balloons, cutting tubes or thick card. Say so in the step ("Ask an adult to tie
  the knot"), or put it in `prepare` if it takes long.
- In `results`, prefer words ("small, medium or large?") or counting aloud to
  fine measuring.

**Rules for materials.** No peanuts, tree nuts, eggs, fish, shellfish or sesame.
Food that is eaten may contain milk but no other common allergen. No activity
that leaves waste needing special disposal or a large cleanup.

**Results table.** `columns` and `rows` are lists of labels; `label` is what's
measured, such as `Fall time (seconds)`. At most 6 columns and 10 rows. To fill in
boxes in advance, write the row as a list: `- [Dubhe, 123]`.

**Question lines.** For more than one line to write on, use
`- { ask: "Why?", lines: 3 }`.

**Picture.** Every activity has one: of the setup if that helps, or just something
related. Add `figure.tex` (one TikZ picture), `figure.pdf` (vector, already the size
to print, at most 2.5 in wide), `figure.png` or `figure.jpg` to the folder. Use
black lines on white, with no background or large dark areas, to save toner. Only
use pictures we have the right to publish, and list where they are from in
[`pictures.md`](pictures.md). (A companion's pictures are listed in its own file.)

**Companion document.** Background reading for students and instructors, in
`companion.yaml` beside `activity.yaml`. It becomes its own PDF, of at most two
pages, and part of the activity's web page. Use plain language, at the level of the
activity. Every field is a list, and all are required:

| Field | |
|---|---|
| `background` | Paragraphs: what is going on, and the science behind it. It may give answers |
| `connections` | Where this shows up in real life |
| `history` | Paragraphs. Check every date and claim against a source |
| `vocabulary` | `term` and `meaning` |
| `pictures` | At least one: `file`, `kind`, `alt` (for people who can't see it) and `caption` |

A picture's `kind` decides where it goes, in the PDF and on the web page:

- `context` explains the activity or its science, and goes in Background.
- `history` is a portrait, or a person, object, place or event from the past that the
  `history` text is about, and goes in History.

A picture's file is named `companion-` and what it shows: `.tex` for a TikZ drawing,
or `.jpg` or `.png`. One that came from somewhere else also needs `credit`, `license`
and `source` (its web page), which are printed under it. Wikimedia Commons is a good place to look, but **not
everything on Wikipedia is free to use**: check the license on the picture's own page.
Only public domain, CC0, CC BY and CC BY-SA are accepted.

**Topic icon.** The icon before the title comes from the topic's folder. The icons
are in `template/stemactivity.sty`; a new topic prints none until one is added there.

## Change the schedule

[`schedule/steam.yaml`](schedule/steam.yaml) says which activity each level does
in each week. It is separate from the activities: changing one never requires
changing the other. An activity can be on the schedule once, several times or
not at all.

## On your own computer (optional)

Needs Node 22.17 or newer, [Tectonic](https://tectonic-typesetting.github.io)
0.17.0 and Poppler (`pdftocairo`, `pdfinfo`).

```sh
npm install
npm run check   # finds mistakes, in a second
npm run build   # makes the PDFs, in dist/
npm run print   # joins them into one PDF per grade band, in print/
npm test
```

The look of the PDFs is in `template/stemactivity.sty`. The name or logo at the
bottom of every sheet is `\brand`, and the address is `\brandsite`, both at the
top of that file.

## Why it works this way

- **Activities are data files, not LaTeX documents.** The PDF, the web page and
  the shopping list all come from the same file, so they can't disagree.
  Quantities can't be read reliably out of a LaTeX document.
- **The schedule is separate from the activities,** so weeks can be rearranged
  without editing any activity.
- **Every sheet fits on one page,** instructor notes included, so an activity
  needs little preparation. The build refuses a longer one.
- **The look is in one place.** Changing the template changes every sheet.
- **Quantities are for one kit.** The website multiplies them by the number of
  kits someone enters, adds activities together, and rounds up to whole packs.
  Reusable items are counted for the week that needs the most, not added across
  weeks.
- **Nothing says who a kit is for.** Whether it serves one student or a group is
  up to staff, so there is no field for it here and no mention on the website.
- **Changes go through pull requests.** Each one is checked and approved before
  it reaches the public website.

## Setup (once, by the owner)

- **Settings → Rules:** require a pull request, one approval, and the `build`
  check for `main`.
- **Settings → Secrets → Actions:** `CLOUDFLARE_DEPLOY_HOOK`, from the
  website's Cloudflare project.
- `published` is written by the build. Never edit it.
