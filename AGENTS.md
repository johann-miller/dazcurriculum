# Agent guide

STEAM activity sheets for elementary, middle and high school. Each activity is one
`activity.yaml`; the printed PDF, the web page and the shopping list are all built
from it. This repository holds the content and the PDF build. The website
(`curriculum.citmetric.com`) is a separate project that downloads the result.

**Read [`README.md`](README.md) before editing.** It has the field reference, the
writing and safety rules, and the reasons behind the design. This file only adds
what an agent needs on top of it.

## Where things are

| Path | |
|---|---|
| `activities/<subject>/<topic>/<slug>/` | `activity.yaml` and one `figure.tex`, `.pdf`, `.png` or `.jpg`; `companion.yaml` (background reading, its own PDF) and its `companion-*` pictures |
| `schedule/steam.yaml` | Which activity each level does each week, in `academic` and `summer` |
| `materials.yaml` | Every item an activity may use, by short name |
| `subjects.yaml` | Subjects and their topics |
| `pictures.md` | Where the pictures come from |
| `template/stemactivity.sty` | The look of every sheet, the branding and the topic icons |
| `scripts/content.mjs` | Loads and validates everything; the exact rules are here |
| `scripts/latex.mjs` | Turns an activity into LaTeX, and lists the special characters that can be printed |
| `scripts/build.mjs`, `print.mjs` | Make `dist/`, and join its sheets into `print/` |
| `test/` | Tests; `test/fixture/` is their own small set of content |
| `drafts/` | Old proposals. Not built, and out of date where they differ from an activity. `drafts/README.md` is still useful: decisions made, safety summary, and what was never tested |

`dist/` and `print/` are generated and not in git. The `published` branch is
force-pushed by CI. Never edit any of them by hand.

## Commands

```sh
npm ci
npm run check   # validates the content, in a second; also lists unscheduled activities
npm test        # also requires a picture for every activity and an icon for every STEAM topic
npm run build   # makes the PDFs; needs Tectonic and Poppler; replaces dist/
npm run print   # one PDF per level; run the build first
```

Run `check` and `test` after every change. **Neither can tell whether a sheet fits
on its one page; only `build` can.** If Tectonic isn't installed, say that the
build wasn't run, and rely on the pull request's check, which runs it.

## Common tasks

**Find an activity by the ID on its sheet:** `grep -rlE '^id: *M50\b' activities`

**Fix or reword one:** edit its `activity.yaml`, never the draft. Keep its `id` and
its folder name: the ID is printed on paper copies, and the folder name is the web
address and what the schedule refers to.

**Add one:** follow "Add an activity" in the README. Highest ID in use for a level:

```sh
grep -rhoE '^id: *E[0-9]+' activities | sort -V | tail -1   # or M, H
```

Also check `git log --all -S'E51'` (with the new ID), since IDs of deleted
activities can't be reused. Add new items to `materials.yaml`, and a picture's source
to `pictures.md`. An activity doesn't appear in any week until it is scheduled.

**Swap or move a week:** edit only `schedule/steam.yaml`. The activity's `bands` must
include the level. `npm run check` lists activities that are free to swap in.

**Print sheets:** run `build`, then `print`. Without Tectonic, download the
`activities` artifact from the latest Build run on GitHub.

**A sheet is too long:** shorten the text or use fewer answer `lines`. Don't shrink
fonts or margins in the template, which changes every sheet.

**Change the template or scripts:** this affects every sheet, so do a full build and
look at several PDFs, including a long one. The website reads
`dist/activities.json` and `dist/companions.json`: a breaking change to their shape needs a new `format` number in
`build.mjs` and a matching change in the website, which refuses formats it doesn't
know.

## When the owner is unavailable

Merging to `main` publishes to the public website, so the owner's absence is not
approval.

- **Go ahead:** answer questions from the files, build and print sheets, and prepare
  changes someone asked for on a branch, with a pull request if they want one.
- **Leave to a person with authority over the repository:** approving and merging,
  pushing to `main`, and changing repository settings, secrets, the workflow or the
  branding.
- **Safety:** don't loosen the allergen, age or waste rules, or remove a warning, to
  make something fit or pass. If an activity seems unsafe, tell the person asking
  not to use it and suggest an unscheduled one for the same level.
- **Be honest about testing:** as of 2026-12-28, no activity had been tried in a
  room; times and expected results are estimates. Tell instructors to try one first.
  `drafts/README.md` lists the riskiest.
- **In the pull request,** say what changed and why, which commands were run, what
  wasn't checked, and any decision left for the owner.

**If the website didn't update after a merge,** look at the Build run on GitHub. A
failed `build` job publishes nothing. If `publish` warns that
`CLOUDFLARE_DEPLOY_HOOK` isn't set, the `published` branch is current but the website
wasn't told to rebuild; someone with Cloudflare access has to do that.

## Always

- Everything here is public, including commits and pull requests: no names, student
  photos, contact details or secrets.
- Only use pictures there is a right to publish.
- Match the existing style: plain, short sentences, metric units, and steps written
  to the student.
