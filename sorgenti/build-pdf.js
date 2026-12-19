// Genera Basi_di_dati_dispensa.pdf dalle parti in src/
// Due passaggi: il primo serve a trovare le pagine di inizio di ogni parte per l'indice.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const URL = 'https://marins7.github.io/basi-di-dati/';
const names = { sistemi: 'Sistemi informativi e basi di dati', relazionale: 'Il modello relazionale', algebra: 'Algebra relazionale e join', sqlddl: 'SQL: definizione dei dati e vincoli', sqlquery: 'SQL: interrogazioni', sqlavanzato: 'SQL: aggregati, insiemistici e nidificate', sqldml: 'SQL: operazioni sui dati', viste: 'Le viste' };
const OUT = 'Basi_di_dati_dispensa.pdf';

const KW = /\b(select|from|where|and|or|not|in|exists|any|all|distinct|as|join|inner|left|right|full|outer|on|group|by|having|order|asc|desc|union|intersect|except|insert|into|values|update|set|delete|create|table|schema|domain|view|alter|drop|add|column|constraint|primary|key|foreign|references|unique|check|default|null|is|like|cascade|restrict|no|action|between|count|sum|avg|max|min|char|varchar|character|varying|integer|int|smallint|numeric|decimal|float|real|double|precision|date|time|timestamp|interval|authorization)\b/gi;
const hl = code => code.split('\n').map(line => {
  const i = line.indexOf('--');
  const c = i >= 0 ? line.slice(0, i) : line, cm = i >= 0 ? line.slice(i) : '';
  return c.split(/('[^']*')/).map((p, k) => k % 2 ? `<span class="st">${p}</span>` : p.replace(/(&[a-z]+;)|([A-Za-z_]+)/g, (m, ent) => ent ? m : (m.match(KW) && m.replace(KW, '') === '' ? `<span class="kw">${m}</span>` : m))).join('') + (cm ? `<span class="cm">${cm}</span>` : '');
}).join('\n');

function compose(pages) {
  const head = fs.readFileSync('src/00_head.html', 'utf8');
  let body = fs.readdirSync('src').filter(f => f !== '00_head.html').sort().map(f => fs.readFileSync(path.join('src', f), 'utf8')).join('\n');
  // pagine di apertura con l'elenco delle sezioni
  const chunks = body.split(/(?=<section class="part">)/);
  const parts = [];
  body = chunks.map(ch => {
    const m = ch.match(/^<section class="part"><div class="num">(\d+)<\/div><h1>([\s\S]*?)<\/h1><p>([\s\S]*?)<\/p><\/section>/);
    if (!m) return ch;
    const [, n, title, dsc] = m;
    const secs = [...ch.matchAll(/<h2>([\d.]+)\s+([^<]*)<\/h2>/g)].map(x => `<div><b>${x[1]}</b>${x[2]}</div>`).join('');
    parts.push({ n, title, dsc });
    return `<section class="opener"><div class="ring"></div><div class="ring2"></div><div class="of">PARTE ${n} DI 8</div><div class="num">${n}</div><h1>${title}</h1><p class="dsc">${dsc}</p><div class="secs">${secs}</div></section>` + ch.slice(m[0].length);
  }).join('');
  body = body.replace(/<h2>([\d.]+)\s+/g, '<h2><span class="sn">$1</span>');
  body = body.replace(/<pre>([\s\S]*?)<\/pre>/g, (_, c) => `<pre>${hl(c)}</pre>`);
  body = body.replace(/<div style="margin-top:12mm;[^"]*">/, '<div class="refs">');
  body = body.replace(/\{\{QUIZ:(\w+)\}\}/g, (_, id) => `<div class="quiz"><div class="disp">Quiz: ${names[id]}</div><p>10 domande a crocette su questa parte, con correzione e spiegazione. Ogni volta che completi il quiz e ne avvii un altro, le domande cambiano.</p><a href="${URL}#quiz-${id}">Apri il quiz →</a><small>${URL}#quiz-${id}</small></div>`);
  const toc = parts.map(p => `<div class="row"><div class="n">${p.n}</div><div><div class="t">${p.title}</div><div class="d">${p.dsc}</div></div><div class="pg">${pages ? pages[p.n] : '00'}</div></div>`).join('');
  const grid = Array.from({ length: 32 }, (_, i) => `<i class="${[2, 5, 9, 12, 13, 18, 22, 27, 30].includes(i) ? 'on' : ''}"></i>`).join('');
  return head.replace('{{TOC}}', toc).replace('{{GRID}}', grid) + body;
}

async function render(b, html) {
  fs.writeFileSync('dispensa.html', html);
  const p = await b.newPage();
  await p.goto('file://' + path.resolve('dispensa.html'), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: OUT, preferCSSPageSize: true, printBackground: true });
  await p.close();
}

(async () => {
  const b = await chromium.launch();
  await render(b, compose(null));
  const txt = execFileSync('pdftotext', ['-layout', OUT, '-']).toString().split('\f');
  const pages = {};
  txt.forEach((t, i) => { const m = t.match(/PARTE (\d) DI 8/); if (m && !pages[m[1]]) pages[m[1]] = i + 1 });
  await render(b, compose(pages));
  await b.close();
  console.log('pagine di inizio', pages, 'totale', txt.length - 1);
})();
