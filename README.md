# 40k Codex — Wahapedia Mobile

An ad-free, installable, offline-capable mobile reader for Warhammer 40,000
10th edition. Data is powered by [Wahapedia](https://wahapedia.ru) via their
published CSV exports.

## Features

- Faction picker → datasheets, army rules, and detachments
- Datasheet view: stats, weapons, abilities, keywords, leaders, points
- Detachment view: detachment rule, enhancements, stratagems
- Global search (datasheets, stratagems, enhancements, abilities)
- Installable as a PWA (add to home screen on iOS/Android)
- Works fully offline after first load (service worker caches everything)

## Run locally

Any static file server works. Examples:

```bash
# Python (any modern version)
python -m http.server 8000

# Or using Node's http-server
npx http-server -p 8000
```

Then open `http://localhost:8000`.

Note: the service worker only activates over `http(s)://`, not `file://`.

## Deploy to GitHub Pages

1. Create a new GitHub repo and push this folder.
2. In repo settings → Pages, set **Source = Deploy from a branch**, **Branch = `main` / `(root)`**.
3. Wait for Pages to build (~1 min). Visit `https://<you>.github.io/<repo>/`.
4. On your phone, open that URL and choose "Add to Home Screen".

The `.github/workflows/update-data.yml` workflow runs every Monday and commits
any CSV updates automatically. Make sure repo **Actions permissions → Workflow
permissions** is set to **Read and write**, so the action can push.

## Refresh data manually

```bash
bash scripts/update-data.sh
```

This re-downloads the 18 CSV files from wahapedia.ru into `data/`.

## Icons

Ships with an SVG icon (`icons/icon.svg`). For best Android install prompts,
add PNG versions at `icons/icon-192.png` and `icons/icon-512.png`. Any image
editor or online SVG-to-PNG tool works; the manifest already references them.

## Notes

- All rules text is rendered with the HTML markup Wahapedia embeds in the data
  (bold keywords, italic flavor, `<br>` breaks). No transformation is applied.
- Some datasheets are flagged as **Legends** — older/non-matched-play units.
  They're listed but shown last in each role group.
- The service worker uses a `v1` cache key. If you change the app shell, bump
  `CACHE_VERSION` in `sw.js` so old clients pick up the update.

## Attribution

Data © their respective owners. Wahapedia is a fan-run project; all datasheet,
rule, and stratagem text originates there. When deploying your own copy,
please keep the "powered by Wahapedia" link in the footer and consider
[supporting the Wahapedia team](https://boosty.to/wahapedia).

Warhammer 40,000 and all associated marks are trademarks of Games Workshop.
This project is an unofficial fan tool, not affiliated with or endorsed by
Games Workshop or Wahapedia.
