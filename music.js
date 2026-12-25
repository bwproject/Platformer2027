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
  const readVolume = (key, fallback) => {
    try { const v = localStorage.getItem(key); return v === null ? fallback : Math.max(0, Math.min(1, Number(v) || 0)); } catch (_) { return fallback; }
  };
  let musicVolume = readVolume('lizarun-music-volume', 0.096);
  let effectsVolume = readVolume('lizarun-effects-volume', 1);
  audio.volume = musicVolume;
  function setVolume(kind, value) {
    value = Math.max(0, Math.min(1, Number(value) || 0));
    if (kind === 'music') { musicVolume = value; audio.volume = value; }
    else effectsVolume = value;
    try { localStorage.setItem('lizarun-' + kind + '-volume', String(value)); } catch (_) {}
    window.dispatchEvent(new Event('lizarun-audio-settings'));
  }
  let unlocked = false;

  function syncButton() {
    const button = document.querySelector('#musicButton');
    if (!button) return;
    button.textContent = enabled ? '♫' : '♪';
    button.setAttribute('aria-label', 'Настройки звука');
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
    window.dispatchEvent(new Event('lizarun-audio-settings'));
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

    document.body.appendChild(button);
    const style = document.createElement('style');
    style.textContent = '.platformer-music-button{position:fixed;z-index:10000;top:max(16px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));width:48px;height:48px;border:1px solid rgba(202,231,248,.32);border-radius:14px;background:rgba(8,24,42,.78);color:#d5f6a8;font:800 23px Manrope,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.28);backdrop-filter:blur(8px);cursor:pointer}.platformer-music-button:focus-visible{outline:2px solid #c9f58a;outline-offset:3px}';
    document.head.appendChild(style);
  }
  const panel = document.createElement('dialog');
  panel.id = 'audioSettings';
  panel.innerHTML = '<form method="dialog"><h2>Настройки звука</h2><label><input id="audioEnabled" type="checkbox"> Включить звук</label><label>Фоновая музыка <output id="musicValue"></output><input id="musicVolume" type="range" min="0" max="100"></label><label>Звуковые эффекты <output id="effectsValue"></output><input id="effectsVolume" type="range" min="0" max="100"></label><button type="submit">Готово</button></form>';
  const css = document.createElement('style');
  css.textContent = '#audioSettings{position:fixed;inset:0;margin:auto;z-index:10001;width:min(340px,85vw);box-sizing:border-box;padding:24px;border:1px solid #85b4d2;border-radius:20px;background:#10263e;color:#eef8ff;font:600 16px system-ui}#audioSettings::backdrop{background:#0009}#audioSettings form{display:grid;gap:16px}#audioSettings h2{margin:0;font-size:22px}#audioSettings label{display:block}#audioSettings input[type=range]{display:block;width:100%;margin-top:8px;accent-color:#b9edff}#audioSettings output{float:right}#audioSettings button{padding:10px;border:0;border-radius:10px;background:#b9edff;color:#10263e;cursor:pointer}';
  document.head.appendChild(css); document.body.appendChild(panel);
  const el = id => panel.querySelector('#' + id);
  function refresh() {
    el('audioEnabled').checked = enabled;
    el('musicVolume').value = Math.round(musicVolume * 100);
    el('effectsVolume').value = Math.round(effectsVolume * 100);
    el('musicValue').textContent = Math.round(musicVolume * 100) + '%';
    el('effectsValue').textContent = Math.round(effectsVolume * 100) + '%';
  }
  function openSettings() { unlock(); refresh(); if (!panel.open) panel.showModal(); }
  el('audioEnabled').addEventListener('change', e => { setEnabled(e.target.checked); refresh(); });
  el('musicVolume').addEventListener('input', e => { setVolume('music', e.target.value / 100); refresh(); });
  el('effectsVolume').addEventListener('input', e => { setVolume('effects', e.target.value / 100); refresh(); });
  panel.addEventListener('click', e => { if (e.target === panel) panel.close(); });
  const settingsButton = document.querySelector('#soundButton') || document.querySelector('#musicButton');
  if (settingsButton) {
    settingsButton.addEventListener('click', openSettings);
    settingsButton.setAttribute('aria-label', 'Настройки звука');
    settingsButton.title = 'Настройки звука';
  }
  window.PlatformerMusic = { unlock, play, pause: () => audio.pause(), setEnabled, toggle, isEnabled: () => enabled, openSettings, effectsVolume: () => effectsVolume };
  // Try autoplay during loading; a user gesture unlocks playback if blocked.
  unlock();
  syncButton();
})();