# Clue Sheet

A detective notes sheet for the board game Clue. Static site with no backend. Your sheet is saved in your browser's `localStorage`, so each person/device keeps its own.

## Features
- Player grid: tap a cell to mark ✓ (has), ✗ (doesn't), ? (maybe), and add numbers (1, 2, 3…) to track which suggestion a card came up in.
- Tap a card name to cycle: none → crossed out → ★ suspect. Cards a player has (✓) are crossed out automatically.
- Edit players and cards (classic set by default; works for other editions).
- Light / dark / auto theme.
- Works offline and can be installed to the home screen (PWA).
- Export / import a JSON backup.

## Run locally
```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Host on GitHub Pages
1. Push this repo to GitHub.
2. Repo **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, folder `/ (root)`.
3. Open `https://<your-username>.github.io/<repo-name>/`.

When you change app files, bump `CACHE` in `sw.js` so installed copies pick up the update.
