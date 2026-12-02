import '@testing-library/jest-dom/vitest';
import '../i18n';

// Node ≥ 25 expose un `localStorage` global inutilisable sans --localstorage-file,
// qui masque celui de jsdom : on fournit un stockage mémoire.
class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(k: string) { return this.data.has(k) ? this.data.get(k)! : null; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  removeItem(k: string) { this.data.delete(k); }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  if (!globalThis[name] || typeof globalThis[name].clear !== 'function') {
    Object.defineProperty(globalThis, name, { value: new MemoryStorage(), configurable: true });
  }
}
