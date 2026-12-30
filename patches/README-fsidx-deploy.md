# fsidx: fsmap (Embed + Karte anlegen) → GitHub deploy

GitHub `main` stand zuletzt bei **`24f60ade`**. Lokaler Stand (gemergt): **`17b41e8b`** (2 Commits).

## Einmalig auf dem Mac (mit `gh auth` / GitHub-Push)

```bash
git clone https://github.com/abx-git/fsidx.git
cd fsidx
git checkout main
git pull origin main
git am /pfad/zu/patches/fsidx-fsmap-full-24f60ade..17b41e8b.patch
git push origin main
```

Patch liegt auch im Origin-Repo **kalibuhr/fsmap** unter `patches/` (nach `git pull`).

Push auf `main` startet **Deploy GitHub Pages** → **https://abx-git.github.io/fsidx/**

Für die eingebettete Karte muss **fsmap** unter `https://abx-git.github.io/fsmap/` (oder `VITE_FSMAP_EMBED_ORIGIN`) erreichbar sein.