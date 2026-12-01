import { createStore } from './store.js';

const entriesGrid = document.getElementById('entries-grid');
const flashcardStage = document.getElementById('flashcard-stage');
const searchInput = document.getElementById('search-input');
const filterChips = document.getElementById('filter-chips');
const modeToggle = document.getElementById('mode-toggle');
const statsPill = document.getElementById('stats-pill');

function speakFinnish(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'fi-FI';
  utter.rate = 0.92;
  window.speechSynthesis.speak(utter);
}

function getFilteredEntries(state) {
  const q = state.searchQuery.trim().toLowerCase();
  return state.entries.filter((item) => {
    if (state.activeFilter === 'saved' && !state.savedIds.has(item.id)) return false;
    if (state.activeFilter !== 'all' && state.activeFilter !== 'saved' && item.register !== state.activeFilter) return false;
    if (!q) return true;
    return [item.headword, item.standard, item.explanation_fi, item.translation_en, item.translation_tr, ...item.examples]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
}

function render(state) {
  statsPill.textContent = `${state.learnedIds.size} / ${state.entries.length} opittu`;
  const baseFiltered = getFilteredEntries(state);
  const filtered = (state.activeLetter && state.activeLetter !== 'KAIKKI') ? baseFiltered.filter(e => (e.headword || '').trim().toUpperCase().startsWith(state.activeLetter)) : baseFiltered;

  if (state.mode === 'grid') {
    entriesGrid.classList.remove('hidden');
    flashcardStage.classList.add('hidden');
    modeToggle.textContent = 'Korttitila';

    if (filtered.length === 0) {
      entriesGrid.innerHTML = `<p style="color:var(--text-secondary)">Ei hakutuloksia.</p>`;
      return;
    }

    entriesGrid.innerHTML = filtered.map((item) => {
      const isSaved = state.savedIds.has(item.id);
      const isLearned = state.learnedIds.has(item.id);
      const isWarn = item.register === 'vulg.' || item.register === 'halv.';
      return `
        <article class="entry-card">
          <div>
            <div class="entry-header">
              <div>
                <div class="headword">${item.headword}</div>
                <small style="color:var(--text-secondary)">kirjakieli: ${item.standard}</small>
              </div>
              <div class="card-actions">
                <span class="register-tag ${isWarn ? 'warn' : ''}">${item.register}</span>
                <button class="btn-icon" data-speak="${encodeURIComponent(item.headword)}">🔊</button>
                <button class="btn-icon ${isSaved ? 'saved' : ''}" data-save="${item.id}">★</button>
                <button class="btn-icon ${isLearned ? 'saved' : ''}" data-learn="${item.id}">✓</button>
              </div>
            </div>
            <p class="explanation" style="margin-top:0.6rem">${item.explanation_fi}</p>
            <div class="examples" style="margin-top:0.6rem">
              ${item.examples.map((ex) => `<div>“${ex}”</div>`).join('')}
            </div>
          </div>
          <div class="translations">
            <span>🇬🇧 ${item.translation_en}</span>
            <span>🇹🇷 ${item.translation_tr}</span>
          </div>
        </article>`;
    }).join('');
  } else {
    entriesGrid.classList.add('hidden');
    flashcardStage.classList.remove('hidden');
    modeToggle.textContent = 'Sanakirjatila';

    if (filtered.length === 0) {
      flashcardStage.innerHTML = `<p style="color:var(--text-secondary)">Ei kortteja.</p>`;
      return;
    }

    const safeIndex = state.cardIndex % filtered.length;
    const current = filtered[safeIndex];
    flashcardStage.innerHTML = `
      <div style="margin-bottom:0.6rem; color:var(--text-secondary); font-size:0.85rem;">
        Kortti ${safeIndex + 1} / ${filtered.length} — klikkaa korttia kääntääksesi
      </div>
      <div class="flashcard-box" id="flashcard-box">
        ${!state.cardFlipped
          ? `<span class="register-tag" style="align-self:center">${current.register}</span>
             <div class="headword" style="font-size:2rem">${current.headword}</div>
             <div style="color:var(--text-secondary)">“${current.examples[0]}”</div>`
          : `<div style="font-size:1.1rem; font-weight:700">${current.standard}</div>
             <div class="explanation">${current.explanation_fi}</div>
             <div style="color:var(--accent-amber); font-weight:600">🇹🇷 ${current.translation_tr} | 🇬🇧 ${current.translation_en}</div>`
        }
      </div>
      <div class="flashcard-controls">
        <button class="btn-secondary" id="prev-card">← Edellinen</button>
        <button class="btn-secondary" data-speak="${encodeURIComponent(current.headword)}">🔊 Kuuntele</button>
        <button class="btn-secondary" data-learn="${current.id}">${state.learnedIds.has(current.id) ? '✓ Opittu' : 'Merkitse opituksi'}</button>
        <button class="btn-secondary" id="next-card">Seuraava →</button>
      </div>`;
  }
}

const store = createStore((state) => render(state));

searchInput.addEventListener('input', (e) => {
  store.state.cardIndex = 0;
  store.state.cardFlipped = false;
  store.state.searchQuery = e.target.value;
});

filterChips.addEventListener('click', (e) => {
  const btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
  btn.classList.add('active');
  store.state.cardIndex = 0;
  store.state.cardFlipped = false;
  store.state.activeFilter = btn.dataset.filter;
});

modeToggle.addEventListener('click', () => {
  store.state.cardFlipped = false;
  store.state.mode = store.state.mode === 'grid' ? 'flashcard' : 'grid';
});

document.addEventListener('click', (e) => {
  const speakBtn = e.target.closest('[data-speak]');
  if (speakBtn) { e.stopPropagation(); speakFinnish(decodeURIComponent(speakBtn.dataset.speak)); return; }
  const saveBtn = e.target.closest('[data-save]');
  if (saveBtn) { e.stopPropagation(); store.toggleSaved(saveBtn.dataset.save); return; }
  const learnBtn = e.target.closest('[data-learn]');
  if (learnBtn) { e.stopPropagation(); store.toggleLearned(learnBtn.dataset.learn); return; }
  if (e.target.closest('#flashcard-box')) { store.state.cardFlipped = !store.state.cardFlipped; return; }
  if (e.target.closest('#next-card')) { store.state.cardFlipped = false; store.state.cardIndex += 1; return; }
  if (e.target.closest('#prev-card')) {
    const len = getFilteredEntries(store.state).length || 1;
    store.state.cardFlipped = false;
    store.state.cardIndex = (store.state.cardIndex - 1 + len) % len;
  }
});

fetch('./data/entries.json?v=3').then((r) => r.json()).then((data) => { store.state.entries = data; });


document.addEventListener('click', (e) => {
  const letterBtn = e.target.closest('[data-letter]');
  if (letterBtn) {
    store.state.cardIndex = 0;
    store.state.cardFlipped = false;
    store.state.activeLetter = letterBtn.dataset.letter;
    return;
  }
  if (e.target.closest('#random-card-btn')) {
    const base = getFilteredEntries(store.state);
    const list = (store.state.activeLetter && store.state.activeLetter !== 'KAIKKI')
      ? base.filter(x => (x.headword || '').trim().toUpperCase().startsWith(store.state.activeLetter))
      : base;
    if (list.length > 0) {
      store.state.cardFlipped = false;
      store.state.cardIndex = Math.floor(Math.random() * list.length);
    }
    return;
  }
  if (e.target.closest('#jump-card-btn')) {
    const inp = document.getElementById('jump-card-input');
    const val = parseInt(inp && inp.value, 10);
    if (!isNaN(val) && val >= 1) {
      store.state.cardFlipped = false;
      store.state.cardIndex = val - 1;
    }
    return;
  }
});
