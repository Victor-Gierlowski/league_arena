# League Arena

A simple static website for tracking League of Legends champions in arena:
- left side: champions not done
- right side: champions done
- clicking a champion toggles its state
- state is persisted in the browser via localStorage

## Generate the full champion list
download latest patch champion list from
`https://developer.riotgames.com/docs/lol#data-dragon`


To put in `data/champions.json`. (Stats are filters out manually to reduce the size)

## Run locally

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Deploy on GitHub Pages

`.github\workflows\static.yml`

- push the repository to GitHub
- enable GitHub Pages on the repository root
- the site will work as a static site without any backend