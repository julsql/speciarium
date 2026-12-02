/**
 * Regroupe des mises à jour fréquentes : `fn` est appelée au plus une fois
 * toutes les `ms` millisecondes avec la dernière valeur (appel final garanti).
 */
export function throttle<T>(fn: (value: T) => void, ms = 100) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  let pending: { value: T } | null = null;
  function fire() {
    timer = null;
    if (!pending) return;
    const { value } = pending;
    pending = null;
    last = Date.now();
    fn(value);
  }
  return {
    push(value: T) {
      pending = { value };
      if (timer) return;
      const wait = Math.max(0, last + ms - Date.now());
      timer = setTimeout(fire, wait);
    },
    /** Applique immédiatement la valeur en attente. */
    flush() {
      if (timer) clearTimeout(timer);
      fire();
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}
