# Starblast Sector Index

An unofficial, live index of [Starblast.io](https://starblast.io) sectors, with player history.
Static site on GitHub Pages, rebuilt automatically every 10 minutes. No server to run.

**Live site:** https://4330cfheliochrome.github.io/starblast-sector-index/

## Features

- **Sectors** – every listed sector by region, with mode, mod name, players, age and a join link.
  Filter by region, search by name / mode / mod, sort by any column. Closed sectors (not accepting
  players) are hidden at once, and are not counted in the sector totals at the top; their players
  still count towards the player totals.
  Each row has a button to copy the sector's join link next to the join arrow.
- **History** – kept for 14 days. The 24h view plots every snapshot as recorded (whole player counts);
  longer ranges average snapshots into 30-minute to 2-hour points so they read as a trend:
  - players per region over time and average players by hour of day, with a switch for
    *All* (default) / *Base modes* / *Modding*. Modding mods rotate, so *Base modes* is the view to use
    when you want a trend that mod rotation cannot distort;
  - mode and mod popularity (average and peak players, average sectors), counted only
    while that mode or mod was actually running.
- **Long-term** – a daily record kept indefinitely: average, peak and lowest number of players online
  (the server's own total) next to the average inside the listed sectors, with ranges of 30 days, 90 days, 1 year or all time, plus a per-region view.
  A mode / mod popularity table (average and peak players while it was running, average sectors, days seen)
  with a chart for the selected row, and CSV downloads of the whole record (daily totals, and modes).
  Data starts on the day the site first ran; nothing before that can be recovered.
- The layout adapts to phones (tested down to 320 px wide): sectors become cards, with a sort menu in place of
  the clickable column headers, and everything stays within the screen width.
- Your last selections (tab, region, sort order, ranges, views, selected modes) are remembered in the
  browser's local storage. Nothing is sent anywhere.
- Charts that split players by region are **stacked areas**: the top edge is the total, so the vertical axis reads
  the total directly, and the tooltip lists each region plus the total.
- Each chart marks its highest and lowest point with a small dot and a tiny triangle (▲ highest, ▼ lowest);
  hover the point for the value. On stacked charts the marks follow the total.
- **Ping** – on demand, measures how long your browser takes to open a connection to each
  region's game server. Good for comparing regions, not an exact ping.

## How it works

GitHub Pages only serves static files, and a browser cannot call `starblast.io/simstatus.json`
directly (cross-origin). So a GitHub Actions workflow does the fetching:

1. `.github/workflows/pages.yml` runs on every push to `main`, every 10 minutes, and on demand.
   It has separate `build`, `deploy` and `keepalive` jobs.
2. `build.js` downloads `simstatus.json` and writes `dist/data.json` (current sectors).
3. It downloads the previous `history.json` from the live site, appends one snapshot and keeps the
   last 14 days. History therefore lives in the deployed site itself, with no database and no extra
   commits. If the previous history cannot be fetched (anything except a 404), the build fails
   and the old site stays up, so history is never wiped by a transient error.
4. It also carries over `daily.json`, a one-entry-per-day record (samples, total, peak, lowest, per region)
   that grows by a few hundred bytes a day (including per-mode and per-mod figures), and adds the current sample to today's entry (UTC).
5. `dist/` (`index.html`, `style.css`, `images/`, `vendor/`, `data.json`, `history.json`, `daily.json`) is deployed to Pages.

The page itself only reads `data.json`, `history.json` and `daily.json` from its own origin.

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

### Keeping the schedule alive

Scheduled runs themselves do not count as repository activity, so after 60 days without a commit GitHub
would switch the schedule off. The `keepalive` job in the workflow calls the "enable workflow" API
(`PUT /repos/{owner}/{repo}/actions/workflows/pages.yml/enable`) on every scheduled run, which resets that
timer without creating commits. It only needs the `actions: write` permission, which is granted to that job
alone, and its failure never blocks a deploy. Whether the timer really resets is not documented by GitHub,
so as a fallback push any commit once every month or two.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page markup and script |
| `style.css` | Styles |
| `images/` | Favicon and link-preview image. Everything in this folder is published with the site |
| `vendor/` | [Chart.js](https://www.chartjs.org) 4.4.1 (MIT) and [IBM Plex Sans](https://github.com/IBM/plex) (SIL OFL, Latin subsets), served from this site so there is no external dependency |
| `test/` | Unit tests for the rotation logic and the build helpers (`node --test`) |
| `build.js` | Builds `dist/` (data, history, static files) |
| `rotation.js` | Works out the current modding mod from `modsinfo.json` |
| `serverload.js` | Fetches and flattens the sector list. Also a small CLI: `node serverload.js` |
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

`build.js` reads the live site's `history.json` from `https://<owner>.github.io/<repo>/`,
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
- **Colours** – the chart palette (one colour per region, plus the total/series colours) is defined once in
  `style.css` under `:root` as `--c-*`; the charts read it at start-up. It is deliberately low in saturation.
- **Mod names** – the `MODS` table near the top of the script in `index.html` maps `mod_id` to a
  display name. Unknown ids are shown as-is, so a new mod appears right away and only needs a name added.
- **History length / spacing** – `KEEP_SECONDS` and `MIN_GAP` in `build.js`.
- **Schedule** – the `cron` line in the workflow.

## Limits

- Scheduled workflows are best-effort. GitHub may delay or skip runs under load, so snapshots are
  not perfectly evenly spaced.
- GitHub disables scheduled workflows after 60 days without repository activity. The workflow's
  `keepalive` job (see below) works against this, but it is not an official guarantee. If the site ever
  stops updating, re-enable the workflow in the Actions tab; any push also resets the timer.
- The rotation schedule is computed, not announced. If the official schedule changes in a way this logic does not follow, statistics can be off until it is updated.
- **Two player counts.** The server reports its own total per region (`current_players`). That is larger than the
  sum over the listed sectors (the real build logged 386 against 250), because it also counts players who are not
  in any listed sector. The top of the page and the Long-term tab show both ("386 online · 250 in sectors"); the
  History tab counts players inside listed sectors only. The listed-sector daily figure has been recorded since
  it was added, so older days only have the server total.
- Only data from `simstatus.json` is available: player counts, mode, mod id, sector age and
  criminal activity. Player names, team scores and ECP counts need a live connection to the game
  servers and are not included.
- History starts when the site was first deployed. The *Base modes* and *Modding* views only use
  snapshots recorded after that split was added.

## Disclaimer

Not affiliated with or endorsed by Starblast.io. Data comes from its public status endpoint.

## License

[MIT](LICENSE)
