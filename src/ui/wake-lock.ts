/** Keep the screen on while `active`. Returns the matching clean-up, so it fits into an effect. */
export function keepAwake(active: boolean): () => void {
  if (!active || !('wakeLock' in navigator)) return () => {};
  let lock: WakeLockSentinel | null = null;
  let done = false;
  const request = async (): Promise<void> => {
    if (done || document.hidden) return;
    try {
      lock = await navigator.wakeLock.request('screen');
      if (done) void lock.release();
    } catch {
      // Low battery or a strict browser. Not worth a message.
    }
  };
  const onVisible = (): void => void request();
  // The browser releases the lock whenever the page is hidden.
  document.addEventListener('visibilitychange', onVisible);
  void request();
  return () => {
    done = true;
    document.removeEventListener('visibilitychange', onVisible);
    void lock?.release();
  };
}
