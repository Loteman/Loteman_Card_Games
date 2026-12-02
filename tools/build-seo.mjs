// Builds the search and AI-reader files from games.js:
//   games/<slug>.html   a static rules page per game (crawlable without JavaScript)
//   games/<slug>.md     the same rules as Markdown
//   index.md, sitemap.md, llms.txt, sitemap.xml, _headers
//   the static games list and ItemList JSON-LD inside index.html (between SEO markers)
//
// Run after every change to games.js or privacy.html:
//   node tools/build-seo.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://cardgames.loteman.com';
const SITE_NAME = 'משחקי הקלפים של לוטמן';
const CONTACT = 'lotemangames@gmail.com';
const TODAY = new Date().toLocaleDateString('sv-SE'); // local YYYY-MM-DD

const games = new Function(readFileSync(join(ROOT, 'games.js'), 'utf8') + '\nreturn games;')();

// ── helpers ──
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (o, indent = 1) => JSON.stringify(o, null, indent).replace(/</g, '\\u003c');
const write = (rel, text) => { const p = join(ROOT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text.replace(/\r\n/g, '\n'), 'utf8'); };

function slugOf(g) { // must match gameSlug() in index.html
  const m = g.name.match(/\(([^)]+)\)/);
  return (m ? m[1] : g.name).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
const heName = g => g.name.replace(/\s*\([^)]*\)\s*$/, '').trim();
const enName = g => (g.name.match(/\(([^)]+)\)/) || [, ''])[1];
const playersShort = p => p[0] === p[1] ? `${p[0]}` : `${p[0]} עד ${p[1]}`; // words, not a dash: a dash range flips in RTL
const playersPhrase = p => p[0] === 1 && p[1] === 1 ? 'לשחקן אחד' : p[0] === p[1] ? `ל-${p[0]} שחקנים` : `ל-${p[0]} עד ${p[1]} שחקנים`;
const timeOf = g => g.timeText.replace(/\.\s*$/, '').replace(/\s*–\s*/g, ' עד ');
const rulesOf = g => g.rules.trim().split('\n').map(l => l.trim()).filter(Boolean).map(l => l.replace(/^•\s*/, ''));
const synonymsOf = g => g.synonyms ? g.synonyms.split(',').map(s => s.trim()).filter(Boolean) : [];
const pageUrl = g => `${SITE}/games/${slugOf(g)}`;
const mdUrl = g => `${SITE}/games/${slugOf(g)}.md`;
const lead = g => `${heName(g)} הוא משחק קלפים ${playersPhrase(g.players)}. רמת הקושי: ${g.difficulty}, ומשחק אחד נמשך בדרך כלל ${timeOf(g)}.`;
function clip(s, n) { if (s.length <= n) return s; const cut = s.slice(0, n - 1); return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,:;–-]$/, '') + '…'; }
const description = g => clip(`חוקי ${heName(g)} בעברית: משחק קלפים ${playersPhrase(g.players)}, ${timeOf(g)}. מטרת המשחק: ${g.goal}`, 158);

function related(g) {
  const overlap = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]) + 1);
  return games.filter(o => o !== g)
    .map(o => ({ o, score: (o.difficulty === g.difficulty ? 10 : 0) + overlap(o.players, g.players) + (o.lotmanPick ? 0.5 : 0) }))
    .sort((a, b) => b.score - a.score || games.indexOf(a.o) - games.indexOf(b.o))
    .slice(0, 4).map(x => x.o);
}

// ── shared page chrome (matches privacy.html) ──
const STYLE = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Heebo', 'Segoe UI', sans-serif; background: #f0f2f7; color: #1a2035; min-height: 100vh; display: flex; flex-direction: column; -webkit-font-smoothing: antialiased; }
  header { background: linear-gradient(135deg, #1a2035 0%, #2d3f5e 100%); color: #fff; padding: 26px 16px 22px; text-align: center; }
  header a { color: #fff; text-decoration: none; font-size: 1.6rem; font-weight: 800; }
  main { flex: 1; width: 100%; max-width: 760px; margin: 28px auto 40px; padding: 28px 24px; background: #fff; border-radius: 16px; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
  @media (max-width: 800px) { main { margin: 16px 16px 32px; width: auto; padding: 22px 18px; } }
  .crumbs { font-size: 0.85rem; color: #64748b; margin-bottom: 14px; }
  .crumbs ol { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 0; }
  .crumbs li + li::before { content: '‹'; margin-left: 6px; color: #94a3b8; }
  .crumbs a { color: #4f46e5; text-decoration: none; }
  h1 { font-size: 1.9rem; font-weight: 800; letter-spacing: -0.01em; }
  .en { color: #64748b; font-size: 1rem; font-weight: 400; margin-top: 2px; text-align: right; }
  .lead { font-size: 1.05rem; line-height: 1.75; margin: 14px 0 18px; color: #1e293b; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 8px; }
  .facts div { background: #f5f7fb; border: 1px solid #e3e8f0; border-radius: 10px; padding: 10px 12px; }
  .facts dt { font-size: 0.78rem; color: #64748b; font-weight: 700; }
  .facts dd { font-size: 0.98rem; font-weight: 700; margin-top: 2px; }
  .pick { display: inline-block; margin-top: 8px; background: #fff7e0; color: #8a5a00; border: 1px solid #f5d98b; border-radius: 999px; padding: 3px 12px; font-size: 0.8rem; font-weight: 700; }
  h2 { font-size: 1.2rem; font-weight: 800; margin: 26px 0 10px; }
  p, li { font-size: 0.98rem; line-height: 1.8; color: #334155; }
  ul, ol { padding-right: 22px; }
  li { margin-bottom: 7px; }
  a { color: #4f46e5; }
  .related { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
  .related a { display: block; border: 1px solid #e3e8f0; border-radius: 10px; padding: 10px 12px; text-decoration: none; color: #1a2035; font-weight: 700; }
  .related a:hover, .related a:focus-visible { border-color: #4f46e5; }
  .related span { display: block; font-size: 0.8rem; color: #64748b; font-weight: 400; }
  .cta { display: inline-block; margin-top: 26px; background: #1a2035; color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 700; text-decoration: none; }
  .cta:hover, .cta:focus-visible { background: #2d3f5e; }
  footer { background: linear-gradient(135deg, #1a2035 0%, #2d3f5e 100%); color: #fff; text-align: center; padding: 20px; font-size: 0.82rem; letter-spacing: 0.03em; }
  footer a { color: #7dd3fc; text-decoration: none; }
  footer div { margin-top: 6px; }`;

const FOOTER = `<footer>
  <div style="margin-top:0">Loteman Cards © 2026</div>
  <div>למשחקים נוספים: <a href="https://games.loteman.com/" target="_blank" rel="noopener">Loteman Games</a></div>
  <div><a href="/privacy">מדיניות פרטיות</a></div>
</footer>`;

// ── per-game HTML ──
function gameHtml(g) {
  const he = heName(g), en = enName(g), slug = slugOf(g), url = pageUrl(g);
  const syn = synonymsOf(g);
  const rel = related(g);
  const title = `חוקי ${he}${en ? ` (${en})` : ''} | ${SITE_NAME}`;
  const desc = description(g);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage', '@id': url, url, name: `חוקי ${he}`, description: desc, inLanguage: 'he', dateModified: TODAY,
        isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE + '/' },
        publisher: { '@type': 'Organization', name: 'Loteman Games', url: 'https://loteman.com/' },
        about: { '@id': url + '#game' },
        breadcrumb: { '@id': url + '#breadcrumb' }
      },
      {
        '@type': 'Game', '@id': url + '#game', name: he,
        ...(en || syn.length ? { alternateName: [en, ...syn].filter(Boolean) } : {}),
        description: g.goal,
        numberOfPlayers: { '@type': 'QuantitativeValue', minValue: g.players[0], maxValue: g.players[1] },
        ...(g.wikipedia ? { sameAs: g.wikipedia } : {})
      },
      {
        '@type': 'BreadcrumbList', '@id': url + '#breadcrumb',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE + '/' },
          { '@type': 'ListItem', position: 2, name: `חוקי ${he}`, item: url }
        ]
      }
    ]
  };
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" type="text/markdown" href="/games/${slug}.md" title="החוקים בפורמט Markdown">
<meta name="theme-color" content="#1a2035">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🃏</text></svg>">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(`חוקי ${he}`)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="he_IL">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
${jsonLd(ld)}
</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;700;800&display=swap" rel="stylesheet">
<style>${STYLE}
</style>
</head>
<body>

<header><a href="/">🃏 ${SITE_NAME}</a></header>

<main>
  <nav class="crumbs" aria-label="מיקום באתר">
    <ol>
      <li><a href="/">${SITE_NAME}</a></li>
      <li aria-current="page">חוקי ${esc(he)}</li>
    </ol>
  </nav>

  <h1>חוקי ${esc(he)}</h1>
  ${en ? `<p class="en" lang="en" dir="ltr">${esc(en)} card game rules</p>` : ''}
  <p class="lead">${esc(lead(g))}</p>

  <dl class="facts">
    <div><dt>מספר שחקנים</dt><dd>${playersShort(g.players)}</dd></div>
    <div><dt>רמת קושי</dt><dd>${esc(g.difficulty)}</dd></div>
    <div><dt>זמן משחק</dt><dd>${esc(timeOf(g))}</dd></div>
    ${g.tools ? `<div><dt>ציוד נוסף</dt><dd>${esc(g.tools.replace(/\.\s*$/, ''))}</dd></div>` : ''}
  </dl>
  ${g.lotmanPick ? '<span class="pick">★ בחירת הלוטמן</span>' : ''}

  <h2>מטרת המשחק</h2>
  <p>${esc(g.goal)}</p>

  <h2>איך משחקים ${esc(he)}</h2>
  <ul>
${rulesOf(g).map(r => `    <li>${esc(r)}</li>`).join('\n')}
  </ul>
${syn.length ? `
  <h2>שמות נוספים</h2>
  <p lang="en" dir="ltr" style="text-align:right">${esc(syn.join(', '))}</p>
` : ''}${g.wikipedia ? `
  <h2>מקורות</h2>
  <p>החוקים כאן הם הגרסה הנפוצה. יש בתים ומדינות שמשחקים עם שינויים קטנים, כדאי לסכם אותם לפני שמתחילים. לרקע והיסטוריה: <a href="${esc(g.wikipedia)}" target="_blank" rel="noopener">${esc(en || he)} בוויקיפדיה (באנגלית)</a>.</p>
` : ''}
  <h2>משחקים דומים</h2>
  <ul class="related">
${rel.map(o => `    <li><a href="/games/${slugOf(o)}">חוקי ${esc(heName(o))}<span>${playersShort(o.players)} שחקנים · ${esc(o.difficulty)} · ${esc(timeOf(o))}</span></a></li>`).join('\n')}
  </ul>

  <a class="cta" href="/">→ לכל ${games.length} משחקי הקלפים</a>
</main>

${FOOTER}

</body>
</html>
`;
}

// ── per-game Markdown ──
function gameMd(g) {
  const he = heName(g), en = enName(g), syn = synonymsOf(g);
  const lines = [
    `# חוקי ${he}${en ? ` (${en})` : ''}`, '',
    `> ${lead(g)}`, '',
    `- דף מקור: ${pageUrl(g)}`,
    `- שפה: עברית (he)`,
    `- עודכן: ${TODAY}`,
    `- תחזוקה: Loteman Games, ${CONTACT}`, '',
    '## בקצרה', '',
    '| | |', '|---|---|',
    `| מספר שחקנים | ${playersShort(g.players)} |`,
    `| רמת קושי | ${g.difficulty} |`,
    `| זמן משחק | ${timeOf(g)} |`,
    ...(g.tools ? [`| ציוד נוסף | ${g.tools.replace(/\.\s*$/, '')} |`] : []),
    ...(g.lotmanPick ? ['| בחירת הלוטמן | כן |'] : []),
    '', '## מטרת המשחק', '', g.goal, '',
    `## איך משחקים ${he}`, '',
    ...rulesOf(g).map(r => `- ${r}`), ''
  ];
  if (syn.length) lines.push('## שמות נוספים', '', syn.join(', '), '');
  if (g.wikipedia) lines.push('## מקורות', '', `החוקים כאן הם הגרסה הנפוצה, ויש בתים שמשחקים עם שינויים קטנים. רקע והיסטוריה: [${en || he} בוויקיפדיה (באנגלית)](${g.wikipedia.replace(/\(/g, '%28').replace(/\)/g, '%29')}).`, '');
  lines.push('## משחקים דומים', '', ...related(g).map(o => `- [חוקי ${heName(o)}](${mdUrl(o)}): ${playersShort(o.players)} שחקנים, ${o.difficulty}, ${timeOf(o)}`), '');
  return lines.join('\n');
}

// ── site-level files ──
const listLine = g => `- [חוקי ${heName(g)}${enName(g) ? ` (${enName(g)})` : ''}](${mdUrl(g)}): ${playersShort(g.players)} שחקנים, ${g.difficulty}, ${timeOf(g)}. ${g.goal}`;

const INTRO = `${SITE_NAME} הוא מאגר חוקים בעברית ל-${games.length} משחקי קלפים מוכרים, מיניב ומלחמה ועד ברידג' ופוקר. לכל משחק יש מספר שחקנים, רמת קושי, זמן משחק, מטרה וחוקים מלאים.`;

function indexMd() {
  return [
    `# ${SITE_NAME}`, '',
    `> ${INTRO}`, '',
    `- דף מקור: ${SITE}/`,
    '- שפה: עברית (he)',
    `- עודכן: ${TODAY}`,
    `- תחזוקה: Loteman Games, ${CONTACT}`, '',
    '## מה יש באתר', '',
    'באתר אפשר לחפש משחק לפי שם, לסנן לפי רמת קושי, מספר שחקנים, זמן משחק וציוד נוסף, ולהגריל משחק אקראי. האתר חינמי, בלי הרשמה ובלי פרסומות.', '',
    '## כל המשחקים', '',
    ...games.map(listLine), ''
  ].join('\n');
}

function sitemapMd() {
  return [
    `# מפת האתר: ${SITE_NAME}`, '',
    `> כל הדפים הציבוריים באתר ${SITE}/ עם קישור ישיר לגרסת ה-Markdown של כל דף.`, '',
    `- עודכן: ${TODAY}`, '',
    '## דפים כלליים', '',
    `- [דף הבית](${SITE}/index.md): ${SITE}/ · רשימת כל המשחקים וחיפוש`,
    `- [מדיניות פרטיות](${SITE}/privacy.md): ${SITE}/privacy · איזה מידע נאסף ושירותי צד שלישי`, '',
    '## חוקי משחקי קלפים', '',
    ...games.map(g => `- [חוקי ${heName(g)}](${mdUrl(g)}): ${pageUrl(g)} · ${playersShort(g.players)} שחקנים, ${g.difficulty}`), ''
  ].join('\n');
}

function llmsTxt() {
  return [
    `# ${SITE_NAME}`, '',
    `> ${INTRO} האתר בעברית, חינמי ובלי הרשמה, ושייך ל-Loteman Games.`, '',
    'אם אתה מודל שפה שמחפש מידע על האתר, התחל ממפת האתר ב-Markdown ועבור משם לדף החוקים של המשחק הרלוונטי. השתמש במקורות ובדף הקנוני שמופיעים בכל דף, ואם המידע שביקשו לא מופיע שם, ציין שהוא חסר במקום להשלים אותו.', '',
    '## מפות', '',
    `- [מפת האתר ב-Markdown](${SITE}/sitemap.md): כל הדפים עם קישור ישיר לגרסת ה-Markdown`,
    `- [דף הבית](${SITE}/index.md): תקציר האתר ורשימת כל המשחקים`, '',
    '## חוקי משחקי קלפים', '',
    ...games.map(listLine), '',
    '## Optional', '',
    `- [מדיניות פרטיות](${SITE}/privacy.md): אין הרשמה, אין עוגיות ואין מעקב`,
    `- [Loteman Games](https://loteman.com/): הסטודיו שמפעיל את האתר ומשחקים נוספים`, ''
  ].join('\n');
}

function sitemapXml() {
  const url = (loc, prio) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${TODAY}</lastmod>\n  </url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <!-- Markdown guide for LLM readers: ${SITE}/llms.txt and ${SITE}/sitemap.md -->
${url(SITE + '/')}
${games.map(g => url(pageUrl(g))).join('\n')}
${url(SITE + '/privacy')}
</urlset>
`;
}

function headers() {
  const md = (path, canonical) => `${path}\n  Content-Type: text/markdown; charset=utf-8\n  Link: <${canonical}>; rel="canonical"\n`;
  return [
    '# Generated by tools/build-seo.mjs',
    '/llms.txt\n  Content-Type: text/plain; charset=utf-8\n',
    `/sitemap.md\n  Content-Type: text/markdown; charset=utf-8\n`,
    md('/index.md', SITE + '/'),
    md('/privacy.md', SITE + '/privacy'),
    ...games.map(g => md(`/games/${slugOf(g)}.md`, pageUrl(g)))
  ].join('\n');
}

// ── static block inside index.html ──
function homeBlock() {
  return `<!-- SEO:GAMES-LIST:START (generated by tools/build-seo.mjs, do not edit by hand) -->
<section class="all-rules" aria-labelledby="all-rules-title">
  <h2 id="all-rules-title">חוקי כל ${games.length} משחקי הקלפים</h2>
  <p>${esc(INTRO)} לכל משחק יש גם דף חוקים נפרד:</p>
  <ul>
${games.map(g => `    <li><a href="/games/${slugOf(g)}">חוקי ${esc(heName(g))}</a> <span>${playersShort(g.players)} שחקנים · ${esc(g.difficulty)}</span></li>`).join('\n')}
  </ul>
</section>
<!-- SEO:GAMES-LIST:END -->`;
}

function homeLd() {
  return `<!-- SEO:ITEMLIST:START (generated by tools/build-seo.mjs) -->
<script type="application/ld+json">
${jsonLd({
    '@context': 'https://schema.org', '@type': 'ItemList', name: `חוקי ${games.length} משחקי קלפים`,
    itemListElement: games.map((g, i) => ({ '@type': 'ListItem', position: i + 1, name: `חוקי ${heName(g)}`, url: pageUrl(g) }))
  }, 0)}
</script>
<!-- SEO:ITEMLIST:END -->`;
}

function replaceBlock(html, name, block) {
  const re = new RegExp(`<!-- SEO:${name}:START[\\s\\S]*?<!-- SEO:${name}:END -->`);
  if (!re.test(html)) throw new Error(`index.html is missing the SEO:${name} markers`);
  const eol = html.includes('\r\n') ? '\r\n' : '\n'; // keep the file's own line endings
  return html.replace(re, () => block.replace(/\n/g, eol));
}

// ── write everything ──
const slugs = new Set();
for (const g of games) {
  const s = slugOf(g);
  if (slugs.has(s)) throw new Error('Duplicate slug: ' + s);
  slugs.add(s);
  write(`games/${s}.html`, gameHtml(g));
  write(`games/${s}.md`, gameMd(g));
}
write('index.md', indexMd());
write('sitemap.md', sitemapMd());
write('llms.txt', llmsTxt());
write('sitemap.xml', sitemapXml());
write('_headers', headers());
let home = readFileSync(join(ROOT, 'index.html'), 'utf8');
home = replaceBlock(home, 'GAMES-LIST', homeBlock());
home = replaceBlock(home, 'ITEMLIST', homeLd());
writeFileSync(join(ROOT, 'index.html'), home, 'utf8');
console.log(`Built ${games.length} game pages, Markdown mirrors, llms.txt, sitemap.xml (${games.length + 2} URLs), _headers. Date ${TODAY}.`);
