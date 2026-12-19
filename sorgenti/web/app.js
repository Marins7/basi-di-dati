{
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N = 10, L = 'ABCD', PDF = 'Basi_di_dati_dispensa.pdf';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('dbquiz:' + k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem('dbquiz:' + k, JSON.stringify(v)) } catch {} }
};
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const topic = id => TOPICS.find(t => t.id === id);
const pdfAt = id => `${PDF}#page=${(META[id] || {}).page || 1}`;

/* ---------- scelta delle domande: prima quelle mai viste ---------- */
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

const box = $('#quizbox'), stage = $('#stage');
let cur = null, S = null; // argomento aperto e tentativo in corso

const head = (t, n) => `<span class="tag">Parte ${n}</span><h2 id="stage-title">${esc(t.title)}</h2>`;

function intro(t, n) {
  const best = store.get('best:' + t.id, null), runs = store.get('runs:' + t.id, 0);
  const seen = store.get('seen:' + t.id, []).length;
  box.innerHTML = head(t, n) + `<p class="sub">${esc((META[t.id] || {}).desc || '')}</p>
  <div class="facts">
    <div><b>10</b>domande</div>
    <div><b>${best == null ? '–' : best + '/10'}</b>record</div>
    <div><b>${runs}</b>${runs === 1 ? 'tentativo' : 'tentativi'}</div>
    <div><b>${Math.max(0, t.q.length - seen)}</b>ancora nuove</div>
  </div>
  <p class="tip">Lezioni: ${esc(t.lessons || '')}. Puoi rispondere anche con i tasti A–D e andare avanti con Invio.</p>
  <div class="qact"><button class="btn mint big" data-act="start">Inizia il quiz</button><a class="btn line" href="${pdfAt(t.id)}" target="_blank" rel="noopener">Prima ripassa la parte ${n}</a></div>`;
}

function render() {
  const t = topic(cur), n = TOPICS.indexOf(t) + 1;
  if (!S) return intro(t, n);
  if (S.pos >= S.items.length) return finish(t, n);
  const it = S.items[S.pos], q = t.q[it.i], a = S.answers[S.pos];
  const right = a != null && it.order[a] === 0;
  const ok = S.answers.filter((x, p) => x != null && S.items[p].order[x] === 0).length;
  box.innerHTML = head(t, n) + `
  <div class="dots" aria-hidden="true">${S.items.map((it2, p) => {
    const x = S.answers[p];
    return `<i class="${x == null ? (p === S.pos ? 'now' : '') : it2.order[x] === 0 ? 'ok' : 'no'}"></i>`;
  }).join('')}</div>
  <div class="qmeta"><span>Domanda ${S.pos + 1} di ${S.items.length}</span><span>${ok} corrette</span></div>
  <p class="qtext">${esc(q[0])}</p>
  <div class="opts">${it.order.map((o, k) => {
    let c = ''; if (a != null) c = o === 0 ? 'ok' : k === a ? 'no' : 'dim';
    return `<button class="opt ${c}" data-act="ans" data-k="${k}" ${a != null ? 'disabled' : ''}><span class="k">${L[k]}</span><span>${esc(q[1][o])}</span></button>`;
  }).join('')}</div>` +
  (a != null ? `<div class="expl ${right ? 'ok' : 'no'}"><b>${right ? 'Corretto' : 'Sbagliato: la risposta giusta è la ' + L[it.order.indexOf(0)]}</b>${esc(q[2])}</div>
  <div class="qact"><button class="btn mint" data-act="next" id="nextbtn">${S.pos + 1 < S.items.length ? 'Domanda successiva' : 'Vedi il risultato'}</button></div>` : '');
}

function finish(t, n) {
  const score = S.items.filter((it, p) => it.order[S.answers[p]] === 0).length;
  if (!S.saved) {
    S.saved = true;
    const best = store.get('best:' + t.id, null);
    if (best == null || score > best) store.set('best:' + t.id, score);
    store.set('runs:' + t.id, store.get('runs:' + t.id, 0) + 1);
    renderHub();
  }
  const msg = score >= 9 ? 'Ottimo, argomento padroneggiato' : score >= 6 ? 'Buono, ripassa gli errori qui sotto' : 'Rileggi la parte e riprova';
  box.innerHTML = head(t, n) + `<div class="score"><div class="ring" style="--p:${score * 10}"><span>${score}/10</span></div><div><h3>${msg}</h3><p>Il prossimo tentativo userà domande diverse da queste.</p></div></div>
  <div class="qact"><button class="btn mint" data-act="start">Nuovo quiz con altre domande</button><a class="btn line" href="${pdfAt(t.id)}" target="_blank" rel="noopener">Rileggi la parte ${n}</a></div>
  <h4 class="rvh">Le tue risposte</h4>
  <ol class="review">${S.items.map((it, p) => {
    const q = t.q[it.i], a = S.answers[p], ok = it.order[a] === 0;
    return `<li class="${ok ? 'ok' : 'no'}"><div class="q">${p + 1}. ${esc(q[0])}</div><div class="a">${ok ? '✓ ' + esc(q[1][0]) : '✗ Hai risposto: ' + esc(q[1][it.order[a]]) + '<br>✓ Corretta: ' + esc(q[1][0])}</div><div class="e">${esc(q[2])}</div></li>`;
  }).join('')}</ol>`;
}

/* ---------- apertura e chiusura del quiz ---------- */
function open(id, push = true) {
  if (!topic(id)) return;
  if (cur !== id) S = null;
  cur = id;
  $('#stage-pdf').href = pdfAt(id);
  stage.hidden = false;
  document.body.classList.add('locked');
  render();
  stage.scrollTop = 0;
  if (push && location.hash !== '#quiz-' + id) history.pushState(null, '', '#quiz-' + id);
  $('.back', stage).focus({ preventScroll: true });
}
function close(push = true) {
  if (stage.hidden) return;
  stage.hidden = true;
  document.body.classList.remove('locked');
  if (push) history.pushState(null, '', '#quiz');
  const c = document.querySelector(`.hcard[data-id="${cur}"]`);
  if (c) { c.scrollIntoView({ block: 'center' }); c.focus({ preventScroll: true }) }
}
function fromHash() {
  const m = location.hash.match(/^#quiz-(\w+)$/);
  if (m && topic(m[1])) open(m[1], false); else close(false);
}
addEventListener('popstate', fromHash);
addEventListener('hashchange', fromHash);

function answer(k) { if (S && S.pos < S.items.length && S.answers[S.pos] == null) { S.answers[S.pos] = k; render(); $('#nextbtn')?.focus({ preventScroll: true }) } }
function next() { if (S && S.pos < S.items.length && S.answers[S.pos] != null) { S.pos++; render(); stage.scrollTop = 0 } }

document.addEventListener('click', e => {
  const card = e.target.closest('.hcard');
  if (card) { e.preventDefault(); open(card.dataset.id); return }
  const btn = e.target.closest('[data-act]'); if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'close') close();
  else if (act === 'start') { S = { items: pick(topic(cur)), pos: 0, answers: [] }; render(); stage.scrollTop = 0 }
  else if (act === 'ans') answer(+btn.dataset.k);
  else if (act === 'next') next();
});
stage.addEventListener('click', e => { if (e.target === stage) close() });

document.addEventListener('keydown', e => {
  if (stage.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') return close();
  const k = 'abcd'.indexOf(e.key.toLowerCase());
  if (k >= 0 && S && S.answers[S.pos] == null) { e.preventDefault(); answer(k) }
  else if (e.key === 'Enter' && S && S.answers[S.pos] != null && document.activeElement?.id === 'nextbtn') { e.preventDefault(); next() }
});

/* ---------- elenco dei quiz ---------- */
function renderHub() {
  let done = 0, sum = 0;
  $('#hubgrid').innerHTML = TOPICS.map((t, i) => {
    const best = store.get('best:' + t.id, null), runs = store.get('runs:' + t.id, 0);
    if (best != null) { done++; sum += best }
    const lvl = best == null ? 'off' : best >= 9 ? 'top' : best >= 6 ? 'mid' : 'low';
    return `<a class="hcard" href="#quiz-${t.id}" data-id="${t.id}">
      <span class="n">${String(i + 1).padStart(2, '0')}</span>
      <h3>${esc(t.title)}</h3>
      <p>${esc((META[t.id] || {}).desc || '')}</p>
      <span class="f"><span class="pill ${lvl}">${best == null ? 'Da fare' : 'Record ' + best + '/10'}</span><span class="runs">${runs ? runs + (runs === 1 ? ' tentativo' : ' tentativi') : t.q.length + ' domande'}</span><span class="go" aria-hidden="true">→</span></span>
    </a>`;
  }).join('');
  $('#overall').innerHTML = `<div class="ov-bar"><i style="width:${done / TOPICS.length * 100}%"></i></div><span><b>${done}/${TOPICS.length}</b> quiz completati${done ? ` · media dei record ${(sum / done).toFixed(1)}/10` : ''}</span>`;
}
renderHub();
fromHash();
}
