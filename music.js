(() => {
  const TRACK = 'sound/Platformer2027_Xmas_8bit_Background.wav';
  const STORAGE_KEY = 'platformer-music-enabled';
  let enabled = true;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) enabled = saved !== '0';
  } catch (_) {}
  const audio = new Audio(TRACK);
  audio.loop = true;
  audio.preload = 'auto';
  audio.volume = 0.12;
  let unlocked = false;

  function syncButton() {
    const button = document.querySelector('#musicButton');
    if (!button) return;
    button.textContent = enabled ? '♫' : '♪';
    button.setAttribute('aria-label', enabled ? 'Выключить музыку' : 'Включить музыку');
    button.setAttribute('aria-pressed', String(enabled));
  }
  function play() {
    if (!enabled || !unlocked || document.hidden) return;
    if (audio.paused) {
      const result = audio.play();
      if (result && result.catch) result.catch(() => {});
    }
  }
  function unlock() {
    unlocked = true;
    play();
  }
  function setEnabled(value) {
    enabled = Boolean(value);
    try { localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0'); } catch (_) {}
    if (enabled) play();
    else audio.pause();
    syncButton();
    return enabled;
  }
  function toggle() { return setEnabled(!enabled); }

  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.pause();
    else play();
  });

  if (!document.querySelector('#soundButton')) {
    const button = document.createElement('button');
    button.id = 'musicButton';
    button.type = 'button';
    button.className = 'platformer-music-button';
    button.addEventListener('click', toggle);
    document.body.appendChild(button);
    const style = document.createElement('style');
    style.textContent = '.platformer-music-button{position:fixed;z-index:10000;top:max(16px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));width:48px;height:48px;border:1px solid rgba(202,231,248,.32);border-radius:14px;background:rgba(8,24,42,.78);color:#d5f6a8;font:800 23px Manrope,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.28);backdrop-filter:blur(8px);cursor:pointer}.platformer-music-button:focus-visible{outline:2px solid #c9f58a;outline-offset:3px}';
    document.head.appendChild(style);
  }
  window.PlatformerMusic = { unlock, play, pause: () => audio.pause(), setEnabled, toggle, isEnabled: () => enabled };
  // Try autoplay during loading; a user gesture unlocks playback if blocked.
  unlock();
  syncButton();
})();