let cleanup: (() => Promise<void>) | null = null;

export function registerActiveSessionCleanup(callback: () => Promise<void>): () => void {
  cleanup = callback;
  return () => { if (cleanup === callback) cleanup = null; };
}

export async function cleanupActiveSession(): Promise<void> {
  if (cleanup) await cleanup();
}
