const STORAGE_KEY = 'oikeeta_suomee_state_v1';

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { savedIds: [], learnedIds: [] };
  } catch {
    return { savedIds: [], learnedIds: [] };
  }
}

const persisted = loadPersisted();

export function createStore(onChange) {
  const target = {
    entries: [],
    searchQuery: '',
    activeFilter: 'all',
    mode: 'grid',
    cardIndex: 0,
    cardFlipped: false,
    savedIds: new Set(persisted.savedIds),
    learnedIds: new Set(persisted.learnedIds),
  };

  const persist = () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        savedIds: [...target.savedIds],
        learnedIds: [...target.learnedIds],
      })
    );
  };

  const state = new Proxy(target, {
    set(obj, prop, value) {
      obj[prop] = value;
      onChange(state, prop);
      return true;
    },
  });

  return {
    state,
    toggleSaved(id) {
      if (state.savedIds.has(id)) state.savedIds.delete(id);
      else state.savedIds.add(id);
      persist();
      onChange(state, 'savedIds');
    },
    toggleLearned(id) {
      if (state.learnedIds.has(id)) state.learnedIds.delete(id);
      else state.learnedIds.add(id);
      persist();
      onChange(state, 'learnedIds');
    },
  };
}
