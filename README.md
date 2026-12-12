![Starblast Sector Index](images/readme.png)

# Starblast Sector Index

An unofficial, live index of [Starblast.io](https://starblast.io) sectors, with player history and long-term
trends. A static site on GitHub Pages, rebuilt automatically every 10 minutes. No server to run.

**Live site:** https://4330cfheliochrome.github.io/starblast-sector-index/

## Features

### Sectors

- A **Ship Index** button in the header (and a link in the footer) opens the sister site, the [Starblast Ship Index](https://4330cfheliochrome.github.io/starblast-ship-index/) (every ship's stats, upgrade trees and 3D models).
- A **Ship Studio** button in the header (and a link in the footer) opens the [Starblast Ship Studio](https://4330cfheliochrome.github.io/starblast-ship-studio/), a 3D editor for Starblast ship code.
- A **Mod now** cell at the top shows the modding mod running right now, the next one and the time until it starts.
- Every open sector by region: mode, mod name, players, age. A closed sector is listed too while players are still inside it, marked "(closed)" and not joinable; empty closed sectors are hidden. Custom (unlisted) games are marked "(custom)".
- Each row has a **copy link** button and a **join** arrow (opens `starblast.io/#<id>`).
- Filter by region, search by name / mode / mod, sort by any column.
- Closed sectors that are empty are left out; one that still has players is listed like any other sector.
- The top of the page shows the players online (the server's own total) and how many of them are inside listed
  sectors, per region and in total.

### History (kept for 14 days)

- **Players by region** and **busiest hours** (average by hour of day, your local time), with a switch for
  *All* (default) / *Base modes* / *Modding*. Modding mods rotate, so *Base modes* is the view to use when you
  want a trend that mod rotation cannot distort.
- The 24h view plots every snapshot as recorded (whole player counts). Longer ranges average snapshots into
  30-minute to 2-hour points so they read as a trend.
- **Mode and mod popularity**: average and peak players and average sectors, counted only while that mode or
  mod was actually running, plus a chart for the selected row.

### Long-term (kept for 20 years)

- A daily record: average, peak and lowest number of players online (the server's own total) next to the average
  inside the listed sectors, for 30 days, 90 days, 1 year or all time, plus a per-region view.
- A **by day of week** chart: average players per weekday (UTC) over the selected range, stacked by region.
- A mode / mod popularity table (average and peak players while running, average sectors, days seen) with a
  chart for the selected row. Team, survival, deathmatch and invasion are always running, so a sample or day where
  they have no players counts as 0 instead of a gap; rotating mods stay gaps when they were not running.
- CSV downloads of the whole record (daily totals, and modes).
- Data starts on the day the site first ran; nothing before that can be recovered.

### Ping

On demand: measures how long your browser takes to open a connection to each region's game server. Good for
comparing regions, not an exact ping.

### Charts and page

- Charts that split players by region are **stacked areas** (top to bottom: Asia, Europe, America, the same
  color per region everywhere). The top edge is the total, so the vertical axis reads the total directly, and
  the tooltip lists each region plus the total.
- Each section's explanation is folded behind an (i) button next to its heading and stays closed until pressed.
- Every chart marks its highest and lowest point with a small dot and a tiny triangle (▲ / ▼); hover the point
  for the value. On stacked charts the marks follow the total. All charts share the same plot area.
- Your last selections (tab, region, sort order, ranges, views, selected modes) are remembered in the browser's
  local storage. Nothing is sent anywhere.
- The layout uses the full window width on desktop. Up to 760 px wide the sector list turns into cards with a
  sort menu, and nothing overflows down to 320 px.
- Keyboard friendly (arrow keys move between tabs, visible focus), labeled for screen readers.

## How it works

GitHub Pages only serves static files, and a browser cannot call `starblast.io/simstatus.json`
directly (cross-origin). So a GitHub Actions workflow does the fetching:

1. `.github/workflows/pages.yml` runs on every push to `main`, on demand, and every 10 minutes. It has separate
   `build`, `deploy` and `keepalive` jobs. GitHub's own cron proved unreliable (hours without a run), so
   `.github/workflows/chain.yml` is the real clock: a job that sleeps, starts a build every 10 minutes for just under
   six hours, then starts itself again. Its hourly cron only restarts it if the chain ever breaks.
2. `build.js` downloads `simstatus.json` and writes `dist/data.json`: the current sectors, each region's address
   and its player total (`current_players`), and the current modding mod.
3. It downloads the previous `history.json` from the live site, appends one snapshot and keeps the
   last 14 days. History therefore lives in the deployed site itself, with no database and no extra
   commits. If the previous history cannot be fetched (anything except a 404), the build fails
   and the old site stays up, so history is never wiped by a transient error.
4. It does the same with `daily.json`, one entry per UTC day (samples; total players with peak and lowest;
   players inside listed sectors; per region; per mode and mod). An entry is a few hundred bytes, so the file
   stays small for years.
5. `dist/` (`index.html`, `style.css`, `images/`, `vendor/`, `data.json`, `history.json`, `daily.json`) is
   deployed to Pages.

The page itself only reads `data.json`, `history.json` and `daily.json` from its own origin.

Each build logs what it counted, which is the first place to look when a number seems off:

```
Current mod: ctf (next: dtm); ignoring 0 stray modding sector(s)
Player counts: current_players total 387; all sectors 254; listed sectors only 254; unlisted 0 sector(s) ...
Concurrent players: 387 via current_players, 1 day(s) recorded
Wrote 19 sectors, 22 snapshots
```

### Which modding mod counts

Only one modding mod is officially running at a time (it changes every few hours), but small leftover
sectors of other mods can still appear. `rotation.js` reads the official
`https://starblast.io/modsinfo.json` and works out the current mod: the listed mods run one after another
for `active_duration` hours each, and the cycle is anchored to the Unix epoch. This is the same method
as Bhpsngum's *Modding Space Mods – Live Statistics*. Event mods marked `featured` are kept alongside.
Sectors of any other mod are left out of all history statistics (the Sectors tab still lists them).

Older snapshots, recorded before this filter existed, are cleaned the same way: for each one the build works out
which mod was running at that moment and deletes the other mods' entries. Region totals are not split by mod, so
a snapshot that had strays is flagged and skipped by the *Modding* and *All* views. *Base modes* is unaffected.

If the file cannot be read, or none of the live modding sectors matches the computed mod, the build logs a
warning and counts all modding sectors for that snapshot instead of dropping data.

### Two player counts

The server reports its own total as `current_players`. A region can have several zone entries (separate
servers, e.g. one for modding), so the regional figure is the sum over all of them. It is larger than the sum
over the listed sectors (a real build logged 426 against 281).

- The top of the page and the Long-term tab show both ("387 online · 254 in sectors").
- The History tab counts players inside listed sectors only.
- The listed-sector daily figure has been recorded since it was added, so older days only have the server total.
- Before the fix in commit 4738867, the per-region values in the Long-term record kept only the last zone entry
  of each region. The daily totals were correct; those older per-region values cannot be recovered.

### Keeping the schedule alive

Scheduled runs themselves do not count as repository activity, so after 60 days without a commit GitHub
would switch the schedule off. The `keepalive` job in the workflow calls the "enable workflow" API
(`PUT /repos/{owner}/{repo}/actions/workflows/pages.yml/enable`) on every scheduled run, which resets that
timer without creating commits. It only needs the `actions: write` permission, which is granted to that job
alone, and its failure never blocks a deploy. Whether the timer really resets is not documented by GitHub,
so as a fallback push any commit once every month or two.

### Size

A snapshot is about 225 bytes, so `history.json` is roughly 440 KB at the normal rate (every 10 minutes for
14 days). Retention is by age only (`KEEP_SECONDS`), and a new snapshot is added only if the last one is at
least `MIN_GAP` (2 minutes) old, so frequent pushes cannot make it explode. `daily.json` grows by a few hundred
bytes a day (about 2 MB after twenty years). It is capped at `KEEP_DAYS` (7300 days); older days are dropped.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page markup and script |
| `style.css` | Styles, fonts (`@font-face`) and the chart color palette |
| `images/` | Favicon, logo and link-preview image. Everything in this folder is published with the site |
| `vendor/` | [Chart.js](https://www.chartjs.org) 4.4.1 (MIT) and [IBM Plex Sans](https://github.com/IBM/plex) (SIL OFL, Latin subsets), served from this site so there is no external dependency |
| `build.js` | Builds `dist/` (data, history, daily record, static files) |
| `rotation.js` | Works out the current modding mod from `modsinfo.json` |
| `serverload.js` | Fetches and flattens the sector list. Also a small CLI: `node serverload.js` |
| `test/` | Unit tests for the rotation logic and the build helpers (`node --test`) |
| `.github/workflows/pages.yml` | Build and deploy workflow |
| `.github/workflows/test.yml` | Runs the tests on every push and pull request |

## Run locally

Needs Node 18+.

```bash
node --test                 # run the tests
node serverload.js          # print the current sector list in the terminal
node build.js               # build dist/ (needs network access to starblast.io and the live site)
cd dist && python3 -m http.server 8000
```

`build.js` reads the live site's `history.json` and `daily.json` from `https://<owner>.github.io/<repo>/`,
derived from `GITHUB_REPOSITORY` (default `4330cfHelioChrome/starblast-sector-index`).
When working on a fork, set `GITHUB_REPOSITORY=owner/repo`.

## Deploy your own copy

1. Fork or copy this repository.
2. **Settings → Pages → Source: GitHub Actions** (not "Deploy from a branch").
3. Run the **Deploy to GitHub Pages** workflow once from the Actions tab.

If a deploy fails, start a new run with *Run workflow*. Do not re-run the failed run: it uploads a
second `github-pages` artifact and fails again.

## Customizing

- **Link preview** – `<meta property="og:image">` in `index.html` holds the absolute URL of
  `images/og.png`. Update it if the repository or site address changes.
- **Colors** – the chart palette (one color per region, plus the total/series colors) is defined once in
  `style.css` under `:root` as `--c-*`; the charts read it at start-up. It is deliberately low in saturation.
- **Font** – IBM Plex Sans, declared at the top of `style.css`; the files are in `vendor/fonts/`.
- **Mod names** – the `MODS` table near the top of the script in `index.html` maps `mod_id` to a
  display name. Unknown ids are shown as-is, so a new mod appears right away and only needs a name added.
- **History length / spacing** – `KEEP_SECONDS` and `MIN_GAP` in `build.js`.
- **Schedule** – the `600` (seconds) in `.github/workflows/chain.yml`.

## Limits

- GitHub's cron is best-effort and, for this repository, nearly absent, so builds are started by the
  self-restarting `chain.yml` job. If it ever dies, the hourly cron in that file (or a manual run of it in the
  Actions tab) starts it again. Snapshots are still not perfectly evenly spaced, and gaps from before the chain was
  added cannot be recovered.
- GitHub disables scheduled workflows after 60 days without repository activity. The `keepalive` job (see
  above) works against this, but it is not an official guarantee. If the site ever stops updating, re-enable
  the workflow in the Actions tab; any push also resets the timer.
- The rotation schedule is computed, not announced. If the official schedule changes in a way this logic does
  not follow, statistics can be off until it is updated.
- Only data from `simstatus.json` is available: player counts, mode, mod id, sector age and criminal activity.
  Player names, team scores and ECP counts need a live connection to the game servers and are not included.
- History starts when the site was first deployed. The *Base modes* and *Modding* views only use snapshots
  recorded after the modding split was added.

## Disclaimer

Not affiliated with or endorsed by Starblast.io. Data comes from its public status endpoint.

## License

[MIT](LICENSE). Chart.js and IBM Plex Sans in `vendor/` keep their own licenses (included next to the files).
