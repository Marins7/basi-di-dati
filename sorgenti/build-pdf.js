// Unisce le parti, inserisce i box quiz e genera il PDF
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const URL='https://marins7.github.io/basi-di-dati/';
const names={sistemi:'Sistemi informativi e basi di dati',relazionale:'Il modello relazionale',algebra:'Algebra relazionale e join',sqlddl:'SQL: definizione dei dati e vincoli',sqlquery:'SQL: interrogazioni',sqlavanzato:'SQL: aggregati, insiemistici e nidificate',sqldml:'SQL: operazioni sui dati',viste:'Le viste'};
let html=fs.readdirSync('src').sort().map(f=>fs.readFileSync(path.join('src',f),'utf8')).join('\n');
html=html.replace(/\{\{QUIZ:(\w+)\}\}/g,(_,id)=>`<div class="quiz"><div class="disp">Quiz: ${names[id]}</div><p>10 domande a crocette su questa parte, con correzione e spiegazione. Ogni volta che completi il quiz e ne avvii un altro, le domande cambiano.</p><a href="${URL}#quiz-${id}">Apri il quiz →</a><small>${URL}#quiz-${id}</small></div>`);
fs.writeFileSync('dispensa.html',html);
(async()=>{const b=await chromium.launch();const p=await b.newPage();
await p.goto('file://'+path.resolve('dispensa.html'),{waitUntil:'networkidle'});
await p.pdf({path:'Basi_di_dati_dispensa.pdf',format:'A4',printBackground:true,displayHeaderFooter:true,headerTemplate:'<span></span>',
footerTemplate:'<div style="font:8px Inter,sans-serif;color:#888;width:100%;padding:0 17mm;display:flex;justify-content:space-between"><span>Basi di dati · Dispensa di studio</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
margin:{top:'16mm',bottom:'18mm',left:'17mm',right:'17mm'}});
await b.close();})();
