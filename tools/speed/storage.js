// Before the game's own script: what it stores goes to a memory that ends with this page. Pages opened from a folder may share one store, and the saves of the game file lie there.
(() => {
  const kept = new Map();
  const store = {
    getItem: (key) => kept.get(String(key)) ?? null,
    setItem: (key, value) => void kept.set(String(key), String(value)),
    removeItem: (key) => void kept.delete(String(key)),
    clear: () => kept.clear(),
    key: (i) => [...kept.keys()][i] ?? null,
    get length() { return kept.size; },
  };
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { configurable: true, value: store });
  if (window.localStorage !== store) throw new Error('the store of the browser could not be shut off');
})();
