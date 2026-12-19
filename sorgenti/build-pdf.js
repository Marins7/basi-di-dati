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

let PARTS = [];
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
    const subs = [...ch.matchAll(/<h2>([\d.]+)\s+([^<]*)<\/h2>/g)].map(x => ({ id: x[1], t: x[2] }));
    const secs = subs.map(x => `<a href="#s${x.id}"><b>${x.id}</b>${x.t}</a>`).join('');
    parts.push({ n, title, dsc, subs });
    return `<section class="opener" id="p${n}"><div class="ring"></div><div class="ring2"></div><div class="of">PARTE ${n} DI 8<span class="mk">@@P${n}@@</span></div><div class="num">${n}</div><h1>${title}</h1><p class="dsc">${dsc}</p><div class="secs">${secs}</div><a class="totoc" href="#indice">← Torna all'indice</a></section>` + ch.slice(m[0].length);
  }).join('');
  body = body.replace(/<h2>([\d.]+)\s+/g, (_, id) => `<h2 id="s${id}"><span class="mk">@@S${id}@@</span><span class="sn">${id}</span>`);
  body = body.replace(/<pre>([\s\S]*?)<\/pre>/g, (_, c) => `<pre>${hl(c)}</pre>`);
  body = body.replace(/<div style="margin-top:12mm;[^"]*">/, '<div class="refs">');
  body = body.replace(/\{\{QUIZ:(\w+)\}\}/g, (_, id) => `<div class="quiz"><div class="disp">Quiz: ${names[id]}</div><p>10 domande a crocette su questa parte, con correzione e spiegazione. Ogni volta che completi il quiz e ne avvii un altro, le domande cambiano.</p><a href="${URL}#quiz-${id}">Apri il quiz →</a><small>${URL}#quiz-${id}</small></div>`);
  PARTS = parts;
  const pg = k => pages && pages[k] ? pages[k] : '00';
  const toc = parts.map(p => `<div class="part-toc"><a class="row" href="#p${p.n}"><span class="n">${p.n}</span><span><span class="t">${p.title}</span><span class="d">${p.dsc}</span></span><span class="pg">${pg('P' + p.n)}</span></a>
  <div class="subs">${p.subs.map(x => `<a href="#s${x.id}"><b>${x.id}</b><span class="st">${x.t}</span><span class="dots"></span><span class="p">${pg('S' + x.id)}</span></a>`).join('')}</div></div>`).join('');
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
  txt.forEach((t, i) => { for (const m of t.matchAll(/@@([PS][\d.]+)@@/g)) if (!pages[m[1]]) pages[m[1]] = i + 1 });
  await render(b, compose(pages));
  await b.close();
  const un = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  fs.writeFileSync('outline.json', JSON.stringify({ toc: 2, pages, parts: PARTS.map(p => ({ n: p.n, title: un(p.title), subs: p.subs.map(x => ({ id: x.id, t: un(x.t) })) })) }));
  execFileSync('python3', ['outline.py', OUT, 'outline.json']);
  console.log('pagine di inizio', Object.fromEntries(Object.entries(pages).filter(([k]) => k[0] === 'P')), 'totale', txt.length - 1);
})();
