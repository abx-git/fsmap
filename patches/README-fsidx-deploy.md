# fsidx: fsmap-Embed auf GitHub deployen

Commit `6c477f3e` (bereits mit `main` fast-forward gemergt).

Im Clone von https://github.com/abx-git/fsidx:

```bash
git checkout main
git am /pfad/zu/fsidx-fsmap-embed-6c477f3e.patch
git push origin main
```

Push auf `main` startet `.github/workflows/deploy-pages.yml` → **https://abx-git.github.io/fsidx/**

Alternativ: Patch-Inhalt aus Origin `kalibuhr/fsmap` Ordner `patches/` nach dem Pull.