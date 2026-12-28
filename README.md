# Curriculum activities

The activities on the curriculum website. Each one is a small text file; the
printed PDF, the web page and the shopping list are all made from it.

**Everything here is public.** Don't add names, photos of students, or
anything else private.

## Change an activity

1. Open its `activity.yaml` on GitHub, such as
   [Paper Helicopter Drop](activities/steam/paper-helicopter-drop/activity.yaml),
   and click the pencil.
2. Make the change, click **Commit changes**, and choose **Create a new
   branch** and start a pull request.
3. Wait for the check. A red ✗ means there's a mistake: **Details** says which
   file and what to fix. With a green ✓, the PDFs are under **Artifacts** on
   the check's **Summary** page.
4. Once it's approved and merged, the website updates by itself.

## Add an activity

Make a folder in the subject's folder, named in lowercase with dashes
(`activities/steam/egg-drop/`). That name becomes the page's address. Copy an
existing `activity.yaml` into it and change what it says.

| Field | |
|---|---|
| `title`, `objective` | |
| `bands` | Any of `elementary`, `middle`, `high` |
| `program`, `week` | `academic` or `summer`, and the week it's taught |
| `minutes` | How long it takes |
| `steps` | One `- ` line each |
| `kit`, `materials` | Who one kit is for, and what's in it (below) |
| `bonus`, `questions`, `notes` | Optional. `notes` are for instructors |
| `figure` | Optional. Describes the picture for people who can't see it |

Put text in `"quotes"` if it has a colon followed by a space.

**Materials.** Quantities are for **one kit**. Each `item` is a short name from
[`materials.yaml`](materials.yaml); add it there if it's new. Mark things you
get back, such as scissors, `reusable: true`.

**Question lines.** For more than one line to write on, use
`- { ask: "Why?", lines: 3 }`.

**Picture.** Add `figure.png`, `figure.jpg` or `figure.tex` (one TikZ picture)
to the folder. Only use pictures we have the right to publish.

**Extra pages.** A `handout.tex` in the folder, a complete LaTeX document, is
added to the end of the PDF. It isn't shown on the web page.

## On your own computer (optional)

Needs Node 22.17 or newer, [Tectonic](https://tectonic-typesetting.github.io)
0.17.0 and `pdftocairo` (Poppler).

```sh
npm install
npm run check   # finds mistakes, in a second
npm run build   # makes the PDFs, in dist/
npm test
```

The look of the PDFs is in `template/stemactivity.sty`.

## Setup (once, by the owner)

- **Settings → Rules:** require a pull request, one approval, and the `build`
  check for `main`.
- **Settings → Secrets → Actions:** `CLOUDFLARE_DEPLOY_HOOK`, from the
  website's Cloudflare project.
- `published` is written by the build. Never edit it.
