# League Arena

A simple static website for tracking League of Legends champions:
- left side: champions not done
- right side: champions done
- clicking a champion toggles its state
- state is persisted in the browser via localStorage

## Generate the full champion list

Run:

```bash
python scripts/fetch_champions.py
```

This creates `data/champions.json` from Riot/Data Dragon.

## Run locally

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Deploy on GitHub Pages

- push the repository to GitHub
- enable GitHub Pages on the repository root
- the site will work as a static site without any backend