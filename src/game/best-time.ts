/**
 * Remembers the fastest win in this browser.
 * Browsers can block storage entirely. The game still works, it just forgets the time.
 */

const BEST_TIME_KEY = 'treasure-hunt-best';

export function readBest(): number | null {
  try {
    const saved = Number(localStorage.getItem(BEST_TIME_KEY));
    return saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

export function saveBest(seconds: number): void {
  try {
    localStorage.setItem(BEST_TIME_KEY, String(seconds));
  } catch {
    // Nothing to do: storage is unavailable.
  }
}
