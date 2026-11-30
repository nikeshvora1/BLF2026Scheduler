# BLF 2026 — Build your festival

A mobile-first page for planning your own Bangalore Literature Festival 2026 (11–13 Dec, Freedom Park).
Browse the programme by day and venue, search or tap any person to see all their sessions, heart what
you want to attend, and get a day-by-day plan with overlap warnings, free-time gaps, Share and
"Add to calendar".

Plain HTML, CSS and JavaScript that reads three CSV files. No build step, no dependencies. Made for GitHub Pages.

## Publish on GitHub Pages

1. Create a new repository on GitHub and push these files to the `main` branch.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
4. After a minute the site is live at `https://<your-username>.github.io/<repo-name>/`.

Every push to `main` (including CSV edits made in GitHub's web editor) redeploys automatically.

Opening `index.html` by double-clicking won't work: browsers block a local page from reading the CSV
files. Use the GitHub Pages link, or any local static server if you have one.

## The data — edit these by hand

| File | What it holds |
|---|---|
| `data/schedule.csv` | One row per session |
| `data/venues.csv` | Venue code → display name and tag colours |
| `data/festival.csv` | Festival name, location, timezone, source URL, last-synced date |

You can edit them in Excel, Numbers or Google Sheets (export as CSV), or straight in GitHub's web editor.

### schedule.csv columns

| Column | Format | Notes |
|---|---|---|
| `id` | `blf26-123` | **Keep stable.** Hearts are saved by id, so changing an id drops it from people's plans. Give new sessions a new id. |
| `date` | `2026-12-12` | The festival days are worked out from the dates present. |
| `start` / `end` | 24h `16:30` | Leave `end` blank if unknown: it shows as "onwards" and counts as 30 min for overlaps. |
| `venue` | `W`, `OC`, `LB`, `RB`, `LBB` | Must exist in `venues.csv`. |
| `title` | text | Wrap in quotes if it contains a comma (spreadsheet apps do this for you). |
| `speakers` | `Name; Name` | Semicolon-separated. Each name becomes tappable and appears in People. |
| `moderators` | `Name; Name` | Shown after "with". |
| `type` | `talk` · `performance` · `prize` · `tbc` | `tbc` sessions can't be hearted. |
| `notes` | text | Optional, shown in small italics on the card. |

Spell a person's name the same way everywhere — that's what links their sessions together.

### Check your edits

Open the site with `?check` on the end, e.g. `https://<you>.github.io/<repo>/?check`.
A panel lists any problems: bad times, end before start, unknown venues, duplicate ids, commas used
instead of `;` between names, and two sessions overlapping in the same venue.

## Where the data came from

Copied from the official schedule grid at
https://bangaloreliteraturefestival.org/year-2026/schedule/ on 30 Nov 2026. Each block in that grid
spans 15-minute rows, which is where the end times come from. Three end times were inferred: Saturday's
Morning Music (9:45 am), and the last sessions on Sat/Sun run to the grid's end (7:30 pm). Friday's
Aditya Prakash Ensemble has no end time.

## Files

```
index.html     page shell and tab bar
styles.css     all styling
app.js         CSV loading, filtering, hearts, plan, share, calendar export, ?check
data/*.csv     the content
.nojekyll      tells GitHub Pages to serve the files as-is
```
