import { createStore } from './store.js';

const NOTES_STORAGE_KEY = 'oikeeta_suomee_notes_v2';
let notesMap = {};
try { notesMap = JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) || '{}'); } catch (_) {}

function persistNote(id, text) {
  if (text && text.trim()) notesMap[id] = text.trim();
  else delete notesMap[id];
  localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notesMap));
}

function speakFinnish(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fi-FI';
  u.rate = 0.92;
  window.speechSynthesis.speak(u);
}

const ui = {
  view: 'search',
  detailEntry: null,
  pageLimit: 40,
  activeLetter: 'KAIKKI',
  quiz: { score: 0, lives: 3, current: null, options: [], answered: false, chosen: null },
  noteTargetId: null
};

const store = createStore((state) => renderApp(state));

function getFiltered(state) {
  const q = (state.searchQuery || '').trim().toLowerCase();
  return (state.entries || []).filter((item) => {
    if (state.activeFilter === 'saved' && !state.savedIds.has(item.id)) return false;
    if (state.activeFilter !== 'all' && state.activeFilter !== 'saved') {
      if ((item.register || '').toLowerCase() !== state.activeFilter.toLowerCase()) return false;
    }
    if (!q) return true;
    return (
      (item.headword || '').toLowerCase().includes(q) ||
      (item.standard || '').toLowerCase().includes(q) ||
      (item.translation_tr || '').toLowerCase().includes(q) ||
      (item.translation_en || '').toLowerCase().includes(q)
    );
  });
}

function switchView(nextView, detailItem = null) {
  ui.view = nextView;
  if (detailItem) ui.detailEntry = detailItem;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === (nextView === 'detail' ? 'search' : nextView));
  });
  const backBtn = document.getElementById('back-btn');
  const titleEl = document.getElementById('header-title');
  if (nextView === 'detail' && ui.detailEntry) {
    backBtn.classList.remove('hidden');
    titleEl.textContent = ui.detailEntry.headword;
  } else {
    backBtn.classList.add('hidden');
    titleEl.textContent = 'Oikeeta Suomee';
  }
  ['search', 'detail', 'cards', 'quiz', 'decks'].forEach((v) => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== nextView);
  });
  if (nextView === 'quiz' && !ui.quiz.current) nextQuizQuestion();
  renderApp(store.state);
}

function renderApp(state) {
  document.getElementById('stats-pill').textContent = `${state.learnedIds.size} / ${state.entries.length}`;
  if (ui.view === 'search') renderSearchView(state);
  else if (ui.view === 'detail') renderDetailView(state);
  else if (ui.view === 'cards') renderCardsView(state);
  else if (ui.view === 'quiz') renderQuizView();
  else if (ui.view === 'decks') renderDecksView(state);
}

function renderSearchView(state) {
  const q = (state.searchQuery || '').trim().toLowerCase();
  const sugPanel = document.getElementById('suggestions-panel');
  document.getElementById('clear-search').classList.toggle('hidden', !q);
  if (q.length >= 1) {
    const topMatches = state.entries.filter((e) =>
      (e.headword || '').toLowerCase().startsWith(q) ||
      (e.standard || '').toLowerCase().startsWith(q) ||
      (e.translation_tr || '').toLowerCase().includes(q)
    ).slice(0, 6);
    if (topMatches.length) {
      sugPanel.innerHTML = `<div class="suggestions-header">💡 Öneriler (${topMatches.length})</div>` +
        topMatches.map((m) => `<div class="suggestion-row" data-open-id="${m.id}"><div><span class="sug-word">${m.headword}</span><span class="sug-sub">${m.translation_tr || m.translation_en}</span></div><span class="sug-badge">${m.register || 'puhekieli'}</span></div>`).join('');
      sugPanel.classList.remove('hidden');
    } else sugPanel.classList.add('hidden');
  } else sugPanel.classList.add('hidden');

  const filtered = getFiltered(state);
  const visible = filtered.slice(0, ui.pageLimit);
  document.getElementById('entries-list').innerHTML = visible.map((item) => {
    const isSaved = state.savedIds.has(item.id);
    const isLearned = state.learnedIds.has(item.id);
    const note = notesMap[item.id];
    return `<article class="word-item" data-open-id="${item.id}"><div class="word-top"><div><div class="word-head">${item.headword}</div><div class="word-std">kirjakieli: ${item.standard}</div></div><div class="word-actions"><span class="sug-badge">${item.register || 'puhekieli'}</span><button class="mini-btn" data-speak="${encodeURIComponent(item.headword)}">🔊</button><button class="mini-btn ${isSaved ? 'active' : ''}" data-save="${item.id}">★</button><button class="mini-btn ${isLearned ? 'active' : ''}" data-learn="${item.id}">✓</button></div></div><div class="word-meanings"><div class="meaning-tr">🇹🇷 ${item.translation_tr || '—'}</div><div class="meaning-en">🇬🇧 ${item.translation_en || '—'}</div></div>${note ? `<div class="note-chip">📝 ${note}</div>` : ''}</article>`;
  }).join('');

  const loadMoreBtn = document.getElementById('load-more-btn');
  if (filtered.length > visible.length) {
    loadMoreBtn.textContent = `Näytä lisää (${visible.length} / ${filtered.length})`;
    loadMoreBtn.classList.remove('hidden');
  } else loadMoreBtn.classList.add('hidden');
}

function renderDetailView(state) {
  const item = ui.detailEntry;
  if (!item) return;
  const isSaved = state.savedIds.has(item.id);
  const isLearned = state.learnedIds.has(item.id);
  const note = notesMap[item.id];
  document.getElementById('view-detail').innerHTML = `
    <div class="detail-hero">
      <span class="sug-badge">${item.register || 'puhekieli'}</span>
      <div class="detail-word" style="margin-top:0.4rem;">${item.headword}</div>
      <div class="detail-phonetic">Kirjakieli: <strong>${item.standard}</strong></div>
      ${note ? `<div class="note-chip" style="margin-top:0.75rem;">📝 ${note}</div>` : ''}
      <div class="detail-toolbar">
        <button class="tool-btn" data-speak="${encodeURIComponent(item.headword)}">🔊 Kuuntele</button>
        <button class="tool-btn" data-open-note="${item.id}">📝 Muistiinpano</button>
        <button class="tool-btn" data-save="${item.id}">${isSaved ? '★ Tallennettu' : '☆ Tallenna'}</button>
        <button class="tool-btn" data-learn="${item.id}">${isLearned ? '✓ Opittu' : '○ Merkitse'}</button>
      </div>
    </div>
    <div class="accordion-card">
      <div class="accordion-head"><span>Merkitys & Käyttö</span><span>▾</span></div>
      <div class="accordion-body">
        <div><small class="muted">Suomeksi:</small><div style="font-weight:600;">${item.explanation_fi || item.standard}</div></div>
        <div><small class="muted">Türkçe:</small><div style="font-weight:700; color:var(--accent-amber);">${item.translation_tr || '—'}</div></div>
        <div><small class="muted">English:</small><div>${item.translation_en || '—'}</div></div>
      </div>
    </div>
    <div class="accordion-card">
      <div class="accordion-head"><span>Esimerkkilauseet (${(item.examples || []).length})</span><span>▾</span></div>
      <div class="accordion-body">
        ${(item.examples && item.examples.length) ? item.examples.map((ex) => `<div class="example-row"><div class="ex-fi">"${ex}"</div><button class="mini-btn" data-speak="${encodeURIComponent(ex)}">🔊</button></div>`).join('') : '<div class="muted">Ei esimerkkilauseita tälle sanalle.</div>'}
      </div>
    </div>`;
}

function renderCardsView(state) {
  const container = document.getElementById('view-cards');
  const baseList = getFiltered(state);
  const deck = ui.activeLetter === 'KAIKKI' ? baseList : baseList.filter((x) => (x.headword || '').trim().toUpperCase().startsWith(ui.activeLetter));
  const letters = ['KAIKKI', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖ'];
  const letterBar = letters.map((l) => `<button class="letter-btn ${ui.activeLetter === l ? 'active' : ''}" data-letter="${l}">${l === 'KAIKKI' ? 'Kaikki' : l}</button>`).join('');
  if (!deck.length) {
    container.innerHTML = `<div class="letter-grid">${letterBar}</div><p class="muted" style="text-align:center; padding:2rem;">Ei kortteja tällä kirjaimella.</p>`;
    return;
  }
  const idx = ((state.cardIndex % deck.length) + deck.length) % deck.length;
  const card = deck[idx];
  const isLearned = state.learnedIds.has(card.id);
  container.innerHTML = `
    <div class="letter-grid">${letterBar}</div>
    <div class="card-controls-top">
      <span>Kortti <strong>${idx + 1}</strong> / <strong>${deck.length}</strong> (Sanakirja: ${state.entries.length})</span>
      <div class="jump-group">
        <input type="number" id="card-jump-input" class="jump-input" min="1" max="${deck.length}" placeholder="#" />
        <button class="mini-btn" id="card-jump-btn">Mene</button>
        <button class="mini-btn" id="card-random-btn">🎲 Satunnainen</button>
      </div>
    </div>
    <div class="flashcard-surface" id="flashcard-box">
      ${!state.cardFlipped ? `<span class="sug-badge" style="margin-bottom:0.75rem;">${card.register || 'puhekieli'}</span><div style="font-size:2.1rem; font-weight:800; color:var(--accent-amber);">${card.headword}</div>${card.examples && card.examples[0] ? `<p class="muted" style="margin-top:0.8rem; font-style:italic;">"${card.examples[0]}"</p>` : ''}<small class="muted" style="margin-top:1.2rem;">Napauta korttia kääntääksesi ↻</small>` : `<div style="font-size:0.9rem; color:var(--text-secondary);">kirjakieli: <strong style="color:var(--text-primary);">${card.standard}</strong></div><div style="font-size:1.35rem; font-weight:800; color:var(--accent-mint); margin:0.65rem 0;">🇹🇷 ${card.translation_tr || '—'}</div><div style="font-size:1rem; color:var(--accent-sky);">🇬🇧 ${card.translation_en || '—'}</div><p class="muted" style="margin-top:0.75rem; font-size:0.86rem;">${card.explanation_fi || ''}</p>`}
    </div>
    <div class="card-nav-grid">
      <button class="nav-action-btn" id="prev-card">← Edellinen</button>
      <button class="nav-action-btn" data-speak="${encodeURIComponent(card.headword)}">🔊 Kuuntele</button>
      <button class="nav-action-btn" data-learn="${card.id}">${isLearned ? '✓ Opittu' : 'Merkitse opituksi'}</button>
      <button class="nav-action-btn" id="next-card">Seuraava →</button>
    </div>`;
}

function nextQuizQuestion() {
  const pool = (store.state.entries || []).filter((e) => e.headword && (e.translation_tr || e.translation_en));
  if (pool.length < 4) return;
  const correct = pool[Math.floor(Math.random() * pool.length)];
  const correctAns = correct.translation_tr || correct.translation_en;
  const wrongSet = new Set();
  while (wrongSet.size < 3) {
    const r = pool[Math.floor(Math.random() * pool.length)];
    const label = r.translation_tr || r.translation_en;
    if (r.id !== correct.id && label !== correctAns) wrongSet.add(label);
  }
  ui.quiz.current = correct;
  ui.quiz.options = [correctAns, ...wrongSet].sort(() => Math.random() - 0.5);
  ui.quiz.answered = false;
  ui.quiz.chosen = null;
}

function renderQuizView() {
  const container = document.getElementById('view-quiz');
  const qState = ui.quiz;
  if (qState.lives <= 0) {
    container.innerHTML = `<div class="quiz-word-card"><div style="font-size:1.4rem; font-weight:800;">Harjoitus päättyi!</div><div style="color:var(--accent-mint); font-size:1.3rem; font-weight:800; margin:0.75rem 0;">Skor: ${qState.score}</div><button class="primary-sm-btn" id="quiz-restart">🔄 Aloita alusta</button></div>`;
    return;
  }
  if (!qState.current) nextQuizQuestion();
  const item = qState.current;
  if (!item) return;
  const correctAns = item.translation_tr || item.translation_en;
  const hearts = '❤️'.repeat(qState.lives) + '🖤'.repeat(3 - qState.lives);
  container.innerHTML = `
    <div class="quiz-topbar"><span class="quiz-score">Skor: ${qState.score}</span><span>${hearts}</span><button class="mini-btn" data-speak="${encodeURIComponent(item.headword)}">🔊 Kuuntele</button></div>
    <div class="quiz-word-card"><span class="sug-badge" style="margin-bottom:0.5rem; display:inline-block;">${item.register || 'puhekieli'}</span><div class="quiz-word-title">${item.headword}</div><div class="muted" style="font-size:0.85rem; margin-top:0.25rem;">kirjakieli: ${item.standard}</div></div>
    <div class="quiz-choices">${qState.options.map((opt) => { let cls = 'choice-btn'; if (qState.answered) { if (opt === correctAns) cls += ' correct'; else if (opt === qState.chosen) cls += ' wrong'; } return `<button class="${cls}" data-quiz-choice="${encodeURIComponent(opt)}">${opt}</button>`; }).join('')}</div>
    ${qState.answered ? `<button class="nav-action-btn" id="quiz-next" style="width:100%; border-color:var(--accent-amber);">Seuraava sana →</button>` : ''}`;
}

function renderDecksView(state) {
  const total = state.entries.length;
  const slangiCount = state.entries.filter((e) => (e.register || '').includes('slg')).length;
  const arkiCount = state.entries.filter((e) => (e.register || '').includes('arkikieli')).length;
  document.getElementById('view-decks').innerHTML = `
    <div class="deck-banner"><div style="font-size:2.4rem;">📖</div><h2 style="margin-top:0.35rem;">Oikeeta Suomee — Sanakirjapaketit</h2><p class="muted" style="font-size:0.85rem; margin-top:0.2rem;">100% Offline-sanakirja • Jarva & Nurmi (4 863 hakusanaa)</p></div>
    <div class="deck-row"><div><strong>Puhekieli ↔ Turkki & Englanti</strong><div class="muted" style="font-size:0.82rem;">Koko sanakirja (${total} sanaa)</div></div><button class="deck-status-btn" data-select-deck="all">Aktiivinen</button></div>
    <div class="deck-row"><div><strong>Stadin Slangi (slg.)</strong><div class="muted" style="font-size:0.82rem;">Helsingin slangi-ilmaukset (${slangiCount} sanaa)</div></div><button class="deck-status-btn secondary" data-select-deck="slg.">Avaa kortit</button></div>
    <div class="deck-row"><div><strong>Arkikieli & Puhekieli</strong><div class="muted" style="font-size:0.82rem;">Jokapäiväinen puhekieli (${arkiCount} sanaa)</div></div><button class="deck-status-btn secondary" data-select-deck="arkikieli">Avaa kortit</button></div>
    <div class="deck-row"><div><strong>★ Omat tallennetut sanat</strong><div class="muted" style="font-size:0.82rem;">Kirjanmerkit (${state.savedIds.size} sanaa)</div></div><button class="deck-status-btn secondary" data-select-deck="saved">Harjoittele</button></div>`;
}

document.getElementById('nav-tabs').addEventListener('click', (e) => { const tab = e.target.closest('.nav-tab'); if (tab) switchView(tab.dataset.view); });
document.getElementById('back-btn').addEventListener('click', () => switchView('search'));
document.getElementById('search-input').addEventListener('input', (e) => { ui.pageLimit = 40; store.state.searchQuery = e.target.value; });
document.getElementById('clear-search').addEventListener('click', () => { document.getElementById('search-input').value = ''; store.state.searchQuery = ''; });
document.getElementById('filter-chips').addEventListener('click', (e) => { const pill = e.target.closest('.pill'); if (!pill) return; document.querySelectorAll('.pill').forEach((p) => p.classList.remove('active')); pill.classList.add('active'); ui.pageLimit = 40; store.state.activeFilter = pill.dataset.filter; });
document.getElementById('load-more-btn').addEventListener('click', () => { ui.pageLimit += 50; renderApp(store.state); });

document.addEventListener('click', (e) => {
  const speakBtn = e.target.closest('[data-speak]'); if (speakBtn) { e.stopPropagation(); speakFinnish(decodeURIComponent(speakBtn.dataset.speak)); return; }
  const saveBtn = e.target.closest('[data-save]'); if (saveBtn) { e.stopPropagation(); store.toggleSaved(saveBtn.dataset.save); return; }
  const learnBtn = e.target.closest('[data-learn]'); if (learnBtn) { e.stopPropagation(); store.toggleLearned(learnBtn.dataset.learn); return; }
  const openNoteBtn = e.target.closest('[data-open-note]'); if (openNoteBtn) { e.stopPropagation(); const id = openNoteBtn.dataset.openNote; const item = store.state.entries.find((x) => x.id === id); ui.noteTargetId = id; document.getElementById('note-modal-word').textContent = item ? item.headword : id; document.getElementById('note-textarea').value = notesMap[id] || ''; document.getElementById('note-modal').classList.remove('hidden'); return; }
  const openEl = e.target.closest('[data-open-id]'); if (openEl) { const item = store.state.entries.find((x) => x.id === openEl.dataset.openId); if (item) switchView('detail', item); return; }
  if (e.target.closest('#flashcard-box')) { store.state.cardFlipped = !store.state.cardFlipped; return; }
  if (e.target.closest('#next-card')) { store.state.cardFlipped = false; store.state.cardIndex += 1; return; }
  if (e.target.closest('#prev-card')) { store.state.cardFlipped = false; store.state.cardIndex -= 1; return; }
  const letterBtn = e.target.closest('[data-letter]'); if (letterBtn) { ui.activeLetter = letterBtn.dataset.letter; store.state.cardIndex = 0; store.state.cardFlipped = false; renderApp(store.state); return; }
  if (e.target.closest('#card-random-btn')) { const baseList = getFiltered(store.state); const deck = ui.activeLetter === 'KAIKKI' ? baseList : baseList.filter((x) => (x.headword || '').trim().toUpperCase().startsWith(ui.activeLetter)); if (deck.length) { store.state.cardFlipped = false; store.state.cardIndex = Math.floor(Math.random() * deck.length); } return; }
  if (e.target.closest('#card-jump-btn')) { const val = parseInt(document.getElementById('card-jump-input')?.value || '', 10); if (!isNaN(val) && val >= 1) { store.state.cardFlipped = false; store.state.cardIndex = val - 1; } return; }
  const choiceBtn = e.target.closest('[data-quiz-choice]'); if (choiceBtn && !ui.quiz.answered) { const chosen = decodeURIComponent(choiceBtn.dataset.quizChoice); const correctAns = ui.quiz.current.translation_tr || ui.quiz.current.translation_en; ui.quiz.answered = true; ui.quiz.chosen = chosen; if (chosen === correctAns) ui.quiz.score += 10; else ui.quiz.lives -= 1; renderQuizView(); return; }
  if (e.target.closest('#quiz-next')) { nextQuizQuestion(); renderQuizView(); return; }
  if (e.target.closest('#quiz-restart')) { ui.quiz = { score: 0, lives: 3, current: null, options: [], answered: false, chosen: null }; nextQuizQuestion(); renderQuizView(); return; }
  const deckBtn = e.target.closest('[data-select-deck]'); if (deckBtn) { store.state.activeFilter = deckBtn.dataset.selectDeck; ui.activeLetter = 'KAIKKI'; store.state.cardIndex = 0; switchView('cards'); }
});

document.getElementById('note-save-btn').addEventListener('click', () => { if (ui.noteTargetId) persistNote(ui.noteTargetId, document.getElementById('note-textarea').value); document.getElementById('note-modal').classList.add('hidden'); renderApp(store.state); });
document.getElementById('note-cancel-btn').addEventListener('click', () => { document.getElementById('note-modal').classList.add('hidden'); });

fetch('./data/entries.json?v=6').then((r) => r.json()).then((data) => { store.state.entries = data; });
