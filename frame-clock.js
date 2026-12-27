// Main-world fallback for game UI callbacks when Chrome stops drawing frames.
// Native animation frames remain the first choice. No page visibility override.
(() => {
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  const pending = new Map();
  let active = false;
  let lastFrame = performance.now();
  let lastTimestamp = 0;

  function invoke(callback, timestamp) {
    lastFrame = performance.now();
    lastTimestamp = Math.max(lastTimestamp, timestamp);
    try { callback.call(window, lastTimestamp); }
    catch (error) { window.reportError(error); }
  }

  window.requestAnimationFrame = callback => {
    if (typeof callback !== 'function') throw new TypeError('Animation callback must be a function.');
    const id = request(timestamp => {
      if (!pending.delete(id)) return;
      invoke(callback, timestamp);
    });
    pending.set(id, callback);
    return id;
  };

  window.cancelAnimationFrame = id => {
    pending.delete(Number(id));
    cancel(id);
  };

  document.addEventListener('mafia-xp-clock-start', () => {
    active = true;
    lastFrame = performance.now();
    document.dispatchEvent(new Event('mafia-xp-clock-ready'));
  });
  document.addEventListener('mafia-xp-clock-stop', () => { active = false; });
  document.addEventListener('mafia-xp-clock-pulse', () => {
    const now = performance.now();
    if (!active || !pending.size || now - lastFrame < 150) return;
    // Only callbacks queued before this frame are eligible. A callback may
    // cancel another callback or request the next frame as usual.
    for (const id of [...pending.keys()]) {
      const callback = pending.get(id);
      if (!callback) continue;
      pending.delete(id);
      cancel(id);
      invoke(callback, now);
    }
    document.dispatchEvent(new Event('mafia-xp-clock-fallback'));
  });
})();
