# Loteman Card Games
Useful card game database website

[https://cardgames.loteman.com/](https://cardgames.loteman.com/)

Game By [LotemanGames](https://games.loteman.com/)

## SEO files

The rules pages in `games/`, the Markdown copies (`*.md`), `llms.txt`, `sitemap.xml`, `_headers` and the games list in `index.html` are generated from `games.js`.
After editing `games.js`, run:

```
node tools/build-seo.mjs
```
