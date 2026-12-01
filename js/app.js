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
                <button class="btn-icon ${isLearned ? 'saved' : ''}" data-learn="${item.id}">✓</button><button class="btn-icon" data-note-id="${item.id}" title="Muistiinpano">📝</button>
              </div>
            </div>
            <p class="explanation" style="margin-top:0.6rem">${item.explanation_fi}</p>
            <div class="examples" style="margin-top:0.6rem">
              ${item.examples.map((ex) => `<div>“${ex}”</div>`).join('')}
            </div>
          </div>
          ${userNotes[item.id] ? `<div class="user-note-box">📝 ${userNotes[item.id]}</div>` : ""}<div class="translations">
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

fetch('./data/entries.json?v=5').then((r) => r.json()).then((data) => { store.state.entries = data; });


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


// === AUTOCOMPLETE, NOTES & QUIZ ENGINE ===
const NOTES_KEY = 'oikeeta_suomee_notes_v1';
let userNotes = {};
try { userNotes = JSON.parse(localStorage.getItem(NOTES_KEY) || '{}'); } catch (_) {}
function saveNote(id, text) {
  if (text && text.trim()) userNotes[id] = text.trim();
  else delete userNotes[id];
  localStorage.setItem(NOTES_KEY, JSON.stringify(userNotes));
}

const quizStage = document.getElementById('quiz-stage');
const quizToggle = document.getElementById('quiz-toggle');
const acList = document.getElementById('autocomplete-list');

let quizState = { active: false, score: 0, lives: 3, current: null, options: [], answered: false, chosen: null };

function generateQuizQuestion() {
  const pool = (store.state.entries || []).filter(e => e.headword && (e.translation_tr || e.translation_en));
  if (pool.length < 4) return;
  const correct = pool[Math.floor(Math.random() * pool.length)];
  const distractors = new Set();
  while (distractors.size < 3) {
    const cand = pool[Math.floor(Math.random() * pool.length)];
    const label = cand.translation_tr || cand.translation_en;
    if (cand.id !== correct.id && label !== (correct.translation_tr || correct.translation_en)) {
      distractors.add(label);
    }
  }
  const opts = [correct.translation_tr || correct.translation_en, ...distractors].sort(() => Math.random() - 0.5);
  quizState.current = correct;
  quizState.options = opts;
  quizState.answered = false;
  quizState.chosen = null;
  renderQuiz();
}

function renderQuiz() {
  if (!quizStage) return;
  if (!quizState.active) {
    quizStage.classList.add('hidden');
    return;
  }
  entriesGrid.classList.add('hidden');
  flashcardStage.classList.add('hidden');
  quizStage.classList.remove('hidden');

  if (quizState.lives <= 0) {
    quizStage.innerHTML = `
      <div class="quiz-prompt-box">
        <div style="font-size:1.4rem; margin-bottom:0.5rem;">Peli päättyi!</div>
        <div style="color:var(--accent, #f59e0b); font-size:1.2rem; font-weight:700; margin-bottom:1rem;">Lopulliset pisteet: ${quizState.score}</div>
        <button class="btn-secondary" id="quiz-restart-btn">🔄 Pelaa uudelleen</button>
      </div>`;
    return;
  }

  if (!quizState.current) { generateQuizQuestion(); return; }
  const q = quizState.current;
  const hearts = '❤️'.repeat(quizState.lives) + '🖤'.repeat(3 - quizState.lives);
  const correctLabel = q.translation_tr || q.translation_en;

  quizStage.innerHTML = `
    <div class="quiz-header">
      <span style="color:#10b981; font-weight:700;">Skor: ${quizState.score}</span>
      <span>${hearts}</span>
      <button class="btn-secondary" data-speak="${encodeURIComponent(q.headword)}" style="padding:0.25rem 0.6rem;">🔊 Kuuntele</button>
    </div>
    <div class="quiz-prompt-box">
      <span class="register-tag">${q.register || 'puhekieli'}</span>
      <div style="font-size:2rem; font-weight:800; margin:0.5rem 0;">${q.headword}</div>
      <div style="font-size:0.85rem; color:var(--text-secondary);">kirjakieli: ${q.standard}</div>
    </div>
    <div class="quiz-options">
      ${quizState.options.map((opt) => {
        let cls = 'quiz-option-btn';
        if (quizState.answered) {
          if (opt === correctLabel) cls += ' correct';
          else if (opt === quizState.chosen) cls += ' wrong';
        }
        return `<button class="${cls}" data-quiz-opt="${encodeURIComponent(opt)}">${opt}</button>`;
      }).join('')}
    </div>
    ${quizState.answered ? `<button class="btn-secondary" id="quiz-next-btn" style="margin-top:0.4rem;">Seuraava kysymys →</button>` : ''}
  `;
}

if (quizToggle) {
  quizToggle.addEventListener('click', () => {
    quizState.active = !quizState.active;
    if (quizState.active) {
      quizState.score = 0;
      quizState.lives = 3;
      quizToggle.classList.add('active');
      generateQuizQuestion();
    } else {
      quizToggle.classList.remove('active');
      quizStage.classList.add('hidden');
      render(store.state);
    }
  });
}

// Autocomplete önerileri
if (searchInput && acList) {
  searchInput.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (q.length < 1) { acList.classList.add('hidden'); return; }
    const matches = (store.state.entries || []).filter(item =>
      (item.headword || '').toLowerCase().startsWith(q) ||
      (item.standard || '').toLowerCase().startsWith(q) ||
      (item.translation_tr || '').toLowerCase().includes(q)
    ).slice(0, 8);
    if (!matches.length) { acList.classList.add('hidden'); return; }
    acList.innerHTML = matches.map(m => `
      <div class="autocomplete-item" data-ac-word="${encodeURIComponent(m.headword)}">
        <div><strong>${m.headword}</strong> <small style="color:#9ca3af;">(${m.standard})</small></div>
        <span>${m.translation_tr || m.translation_en}</span>
      </div>`).join('');
    acList.classList.remove('hidden');
  });
}

document.addEventListener('click', (e) => {
  const acItem = e.target.closest('[data-ac-word]');
  if (acItem) {
    const word = decodeURIComponent(acItem.dataset.acWord);
    searchInput.value = word;
    store.state.searchQuery = word;
    store.state.cardIndex = 0;
    acList.classList.add('hidden');
    return;
  }
  if (!e.target.closest('.search-wrapper') && acList) {
    acList.classList.add('hidden');
  }

  const noteBtn = e.target.closest('[data-note-id]');
  if (noteBtn) {
    e.stopPropagation();
    const id = noteBtn.dataset.noteId;
    const existing = userNotes[id] || '';
    const updated = prompt('Muistiinpano sanalle / Kelime notu:', existing);
    if (updated !== null) {
      saveNote(id, updated);
      render(store.state);
    }
    return;
  }

  const optBtn = e.target.closest('[data-quiz-opt]');
  if (optBtn && quizState.active && !quizState.answered) {
    const chosen = decodeURIComponent(optBtn.dataset.quizOpt);
    const correctLabel = quizState.current.translation_tr || quizState.current.translation_en;
    quizState.answered = true;
    quizState.chosen = chosen;
    if (chosen === correctLabel) quizState.score += 10;
    else quizState.lives -= 1;
    renderQuiz();
    return;
  }

  if (e.target.closest('#quiz-next-btn')) {
    generateQuizQuestion();
    return;
  }
  if (e.target.closest('#quiz-restart-btn')) {
    quizState.score = 0;
    quizState.lives = 3;
    generateQuizQuestion();
    return;
  }
});
