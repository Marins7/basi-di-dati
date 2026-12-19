// Genera il sito in ../site a partire dalle parti della dispensa
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..'), out = path.join(root, 'site');
fs.mkdirSync(out, { recursive: true });
const files = fs.readdirSync(path.join(root, 'src')).filter(f => f !== '00_head.html').sort();
let n = 0, h2 = 0;
let html = files.map(f => fs.readFileSync(path.join(root, 'src', f), 'utf8')).join('\n');
html = html.replace(/<\/body><\/html>\s*$/, '');
html = html.replace(/<div style="margin-top:12mm[\s\S]*?<\/div>\s*$/, ''); // riferimenti: vanno nel footer
html = html.replace(/<section class="part">/g, () => `<section class="part" id="parte-${++n}">`);
html = html.replace(/<h2>/g, () => `<h2 id="s-${++h2}">`);
html = html.replace(/<table([\s\S]*?)<\/table>/g, m => `<div class="tw">${m}</div>`);
let p = 0;
html = html.replace(/\{\{QUIZ:(\w+)\}\}/g, (_, id) => `<div class="quizbox" id="quiz-${id}" data-topic="${id}" data-part="parte-${++p}"></div>`);
const tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
fs.writeFileSync(path.join(out, 'index.html'), tpl.replace('{{CONTENT}}', html));
for (const f of ['style.css', 'app.js']) fs.copyFileSync(path.join(__dirname, f), path.join(out, f));
fs.copyFileSync(path.join(root, 'questions.js'), path.join(out, 'questions.js'));
console.log('parti', n, 'sezioni', h2, 'quiz', p);
