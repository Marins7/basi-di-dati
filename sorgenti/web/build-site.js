// Genera il sito in ../site: pagina dei quiz + link alla dispensa PDF
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const root = path.resolve(__dirname, '..'), out = path.join(root, 'site');
const PDF = 'Basi_di_dati_dispensa.pdf';
fs.mkdirSync(out, { recursive: true });

// descrizione di ogni parte, presa dalla dispensa
const files = fs.readdirSync(path.join(root, 'src')).filter(f => /^0[1-9]_/.test(f)).sort();
const descs = files.map(f => {
  const m = fs.readFileSync(path.join(root, 'src', f), 'utf8').match(/<section class="part">[\s\S]*?<p>([\s\S]*?)<\/p>/);
  return m ? m[1].replace(/<[^>]+>/g, '').trim() : '';
});

// pagina iniziale di ogni parte nel PDF (per i link "ripassa")
const txt = execSync(`pdftotext "${path.join(root, PDF)}" -`).toString().split('\f');
const starts = {};
txt.forEach((p, i) => { const m = p.match(/PARTE (\d) DI 8/); if (m && !starts[m[1]]) starts[m[1]] = i + 1 });
const pages = txt.filter(p => p.trim()).length;

const ids = ['sistemi', 'relazionale', 'algebra', 'sqlddl', 'sqlquery', 'sqlavanzato', 'sqldml', 'viste'];
const META = {};
ids.forEach((id, i) => META[id] = { desc: descs[i], page: starts[i + 1] || 1 });

const tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
fs.writeFileSync(path.join(out, 'index.html'),
  tpl.replaceAll('{{PDF}}', PDF).replace('{{PAGES}}', pages).replace('{{META}}', JSON.stringify(META)));
for (const f of ['style.css', 'app.js']) fs.copyFileSync(path.join(__dirname, f), path.join(out, f));
fs.copyFileSync(path.join(root, 'questions.js'), path.join(out, 'questions.js'));
fs.copyFileSync(path.join(root, PDF), path.join(out, PDF));
console.log('pagine PDF', pages, META);
