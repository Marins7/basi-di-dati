{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N = 10, L = 'ABCD';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('dbquiz:' + k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem('dbquiz:' + k, JSON.stringify(v)) } catch {} }
};
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const topic = id => TOPICS.find(t => t.id === id);

/* ---------- evidenziazione SQL leggera e pulsante Copia ---------- */
const KW = /\b(select|from|where|and|or|not|in|exists|any|all|distinct|as|join|inner|left|right|full|outer|on|group|by|having|order|asc|desc|union|intersect|except|insert|into|values|update|set|delete|create|table|schema|domain|view|alter|drop|add|column|constraint|primary|key|foreign|references|unique|check|default|null|is|like|cascade|restrict|no|action|between|count|sum|avg|max|min|char|varchar|character|varying|integer|int|smallint|numeric|decimal|float|real|double|precision|date|time|timestamp|interval|authorization)\b/gi;
for (const pre of $$('.doc pre')) {
  const raw = pre.textContent;
  const html = raw.split('\n').map(line => {
    const i = line.indexOf('--');
    const code = i >= 0 ? line.slice(0, i) : line, cm = i >= 0 ? line.slice(i) : '';
    const parts = code.split(/('[^']*')/);
    const out = parts.map((p, k) => k % 2 ? `<span class="st">${esc(p)}</span>` : esc(p).replace(KW, m => `<span class="kw">${m}</span>`)).join('');
    return out + (cm ? `<span class="cm">${esc(cm)}</span>` : '');
  }).join('\n');
  pre.innerHTML = html;
  const b = document.createElement('button');
  b.className = 'copy'; b.type = 'button'; b.textContent = 'Copia';
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(raw); b.textContent = 'Copiato' } catch { b.textContent = 'Non riuscito' }
    setTimeout(() => b.textContent = 'Copia', 1500);
  });
  pre.appendChild(b);
}

/* ---------- indice laterale ---------- */
const parts = $$('.doc .part');
$('#toc').innerHTML = '<p class="t">Indice</p>' + parts.map((p, i) => {
  const subs = [];
  let el = p.nextElementSibling;
  while (el && !el.classList.contains('part')) { if (el.tagName === 'H2') subs.push(el); el = el.nextElementSibling }
  return `<div class="grp" data-p="${p.id}"><a class="p" href="#${p.id}"><span>${i + 1}</span>${esc($('h1', p).textContent)}</a><div class="subs">${subs.map(h => `<a href="#${h.id}">${esc(h.textContent)}</a>`).join('')}</div></div>`;
}).join('');

const heads = $$('.doc .part, .doc h2');
let ticking = false;
function onScroll() {
  ticking = false;
  const y = scrollY + 110;
  let cur = null;
  for (const h of heads) { if (h.offsetTop <= y) cur = h; else break }
  const doc = $('#doc');
  const pct = Math.min(1, Math.max(0, (scrollY - doc.offsetTop + innerHeight / 2) / doc.offsetHeight));
  $('#readbar').style.width = (pct * 100) + '%';
  let part = cur && (cur.classList.contains('part') ? cur : null);
  if (cur && !part) { let e = cur; while (e && !e.classList?.contains('part')) e = e.previousElementSibling; part = e }
  for (const g of $$('#toc .grp')) {
    const on = part && g.dataset.p === part.id;
    g.classList.toggle('open', !!on);
    $('.p', g).classList.toggle('on', !!on);
  }
  for (const a of $$('#toc .subs a')) a.classList.toggle('on', cur && a.getAttribute('href') === '#' + cur.id);
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll) } }, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- quiz ---------- */
function pick(t) {
  let seen = store.get('seen:' + t.id, []).filter(i => i < t.q.length);
  const fresh = shuffle(t.q.map((_, i) => i).filter(i => !seen.includes(i)));
  let chosen = fresh.slice(0, N);
  if (chosen.length < N) {
    const last = store.get('last:' + t.id, []);
    const rest = shuffle(seen.filter(i => !chosen.includes(i) && !last.includes(i))).concat(shuffle(last.filter(i => !chosen.includes(i))));
    chosen = chosen.concat(rest.slice(0, N - chosen.length));
    seen = [];
  }
  store.set('seen:' + t.id, seen.concat(chosen));
  store.set('last:' + t.id, chosen);
  return shuffle(chosen).map(i => ({ i, order: shuffle([0, 1, 2, 3]) }));
}

const state = {}; // id -> {items,pos,answers,saved}

function head(t, n, rec = true) {
  const best = store.get('best:' + t.id, null), runs = store.get('runs:' + t.id, 0);
  return `<div class="qh"><div><span class="tag">Quiz · Parte ${n}</span><h3>${esc(t.title)}</h3><p class="sub">10 domande a crocette su questa parte. A ogni nuovo tentativo le domande cambiano.</p></div>
  ${rec ? `<div class="rec"><b>${best == null ? '–' : best + '/10'}</b>${runs ? 'record su ' + runs + (runs > 1 ? ' tentativi' : ' tentativo') : 'nessun tentativo'}</div>` : ''}</div>`;
}

function render(box) {
  const id = box.dataset.topic, t = topic(id), n = TOPICS.indexOf(t) + 1, S = state[id];
  if (!S) {
    box.innerHTML = head(t, n) + `<div class="qact"><button class="btn mint" data-act="start">Inizia il quiz</button></div>`;
    return;
  }
  if (S.pos >= S.items.length) return finish(box, t, n, S);
  const it = S.items[S.pos], q = t.q[it.i], a = S.answers[S.pos];
  const right = a != null && it.order[a] === 0;
  box.innerHTML = `<div class="qh"><div><span class="tag">Quiz · Parte ${n}</span><h3>${esc(t.title)}</h3></div></div>
  <div class="qmeta"><span>Domanda ${S.pos + 1} di ${S.items.length}</span><span>${S.answers.filter((x, p) => x != null && S.items[p].order[x] === 0).length} corrette</span></div>
  <div class="qbar"><i style="width:${(S.pos + (a != null ? 1 : 0)) / S.items.length * 100}%"></i></div>
  <p class="qtext">${esc(q[0])}</p>
  <div class="opts">${it.order.map((o, k) => {
    let c = ''; if (a != null) c = o === 0 ? 'ok' : k === a ? 'no' : 'dim';
    return `<button class="opt ${c}" data-act="ans" data-k="${k}" ${a != null ? 'disabled' : ''}><span class="k">${L[k]}</span><span>${esc(q[1][o])}</span></button>`;
  }).join('')}</div>` +
  (a != null ? `<div class="expl"><b>${right ? 'Corretto' : 'Sbagliato: la risposta giusta è la ' + L[it.order.indexOf(0)]}</b>${esc(q[2])}</div>
  <div class="qact"><button class="btn mint" data-act="next">${S.pos + 1 < S.items.length ? 'Domanda successiva' : 'Vedi il risultato'}</button></div>` : '');
}

function finish(box, t, n, S) {
  const score = S.items.filter((it, p) => it.order[S.answers[p]] === 0).length;
  if (!S.saved) {
    S.saved = true;
    const best = store.get('best:' + t.id, null);
    if (best == null || score > best) store.set('best:' + t.id, score);
    store.set('runs:' + t.id, store.get('runs:' + t.id, 0) + 1);
    renderHub();
  }
  const msg = score >= 9 ? 'Ottimo, argomento padroneggiato' : score >= 6 ? 'Buono, ripassa gli errori qui sotto' : 'Rileggi la parte e riprova';
  box.innerHTML = head(t, n, false) + `<div class="score"><div class="ring" style="--p:${score * 10}"><span>${score}/10</span></div><div><h4>${msg}</h4><p>Il prossimo tentativo userà domande diverse da queste.</p></div></div>
  <div class="qact"><button class="btn mint" data-act="start">Nuovo quiz con altre domande</button><a class="btn line" href="#${box.dataset.part}">Rileggi la parte ${n}</a></div>
  <ol class="review">${S.items.map((it, p) => {
    const q = t.q[it.i], a = S.answers[p], ok = it.order[a] === 0;
    return `<li><div class="q">${p + 1}. ${esc(q[0])}</div><div class="a ${ok ? 'ok' : 'no'}">${ok ? '✓ ' + esc(q[1][0]) : '✗ Hai risposto: ' + esc(q[1][it.order[a]]) + ' · Corretta: ' + esc(q[1][0])}</div><div class="e">${esc(q[2])}</div></li>`;
  }).join('')}</ol>`;
}

const boxes = $$('.quizbox');
boxes.forEach(render);

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]'); if (!btn) return;
  const box = btn.closest('.quizbox'); if (!box) return;
  const id = box.dataset.topic, act = btn.dataset.act;
  if (act === 'start') { state[id] = { items: pick(topic(id)), pos: 0, answers: [] }; render(box); box.scrollIntoView({ block: 'start' }) }
  else if (act === 'ans') { const S = state[id]; if (S.answers[S.pos] == null) { S.answers[S.pos] = +btn.dataset.k; render(box) } }
  else if (act === 'next') { state[id].pos++; render(box); box.scrollIntoView({ block: 'start' }) }
});

/* ---------- elenco dei quiz in fondo ---------- */
function renderHub() {
  $('#hubgrid').innerHTML = TOPICS.map((t, i) => {
    const best = store.get('best:' + t.id, null);
    return `<a class="hcard" href="#quiz-${t.id}"><span class="n">Parte ${i + 1}</span><h3>${esc(t.title)}</h3><div class="f"><span>${t.q.length} domande</span><span class="pill ${best == null ? 'off' : ''}">${best == null ? 'Da fare' : 'Record ' + best + '/10'}</span></div></a>`;
  }).join('');
}
renderHub();
}
